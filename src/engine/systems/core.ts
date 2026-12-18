/**
 * Allocation-free building blocks for the simulation hot loop:
 * seeded RNG, object pools, a uniform-grid spatial hash and in-place compaction.
 */

/** mulberry32 — small, fast, deterministic PRNG returning [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Simple free-list pool. Objects are reset by the caller on acquire. */
export class Pool<T> {
  private readonly free: T[] = [];
  private readonly factory: () => T;

  constructor(factory: () => T) {
    this.factory = factory;
  }

  acquire(): T {
    const o = this.free.pop();
    return o !== undefined ? o : this.factory();
  }

  release(o: T): void {
    this.free.push(o);
  }

  get freeCount(): number {
    return this.free.length;
  }
}

/**
 * Removes items for which `isDead(item)` is true, in place, preserving order of the
 * survivors (O(n), no allocation). Removed items are handed to `onRemove` (e.g. pool release).
 */
export function compactInPlace<T>(arr: T[], isDead: (item: T) => boolean, onRemove?: (item: T) => void): void {
  let w = 0;
  const n = arr.length;
  for (let r = 0; r < n; r++) {
    const it = arr[r];
    if (isDead(it)) {
      if (onRemove) onRemove(it);
    } else {
      if (w !== r) arr[w] = it;
      w++;
    }
  }
  arr.length = w;
}

/** Swap-remove index i (O(1), does not preserve order). */
export function swapRemove<T>(arr: T[], i: number): T {
  const last = arr.length - 1;
  const it = arr[i];
  if (i !== last) arr[i] = arr[last];
  arr.length = last;
  return it;
}

export interface Circleish {
  x: number;
  y: number;
  radius: number;
}

/**
 * Uniform grid spatial hash backed by typed arrays (linked lists of entries per bucket).
 * Large items are inserted into every cell their bounding box overlaps, so queries only
 * need to cover the query radius. Rebuilt from scratch each step; no per-frame allocation
 * after warm-up. Query results are de-duplicated with a stamp per item index.
 */
export class SpatialHash<T extends Circleish> {
  private readonly cellSize: number;
  private readonly inv: number;
  private readonly mask: number;
  private readonly heads: Int32Array;
  private readonly headStamp: Int32Array;
  private entryItem: Int32Array;
  private entryNext: Int32Array;
  private itemStamp: Int32Array;
  private entryCount = 0;
  private buildStamp = 1;
  private queryStamp = 1;
  private items: T[] = [];
  private itemCount = 0;

  constructor(cellSize = 64, tableBits = 12, initialCapacity = 1024) {
    this.cellSize = cellSize;
    this.inv = 1 / cellSize;
    const size = 1 << tableBits;
    this.mask = size - 1;
    this.heads = new Int32Array(size);
    this.headStamp = new Int32Array(size);
    this.entryItem = new Int32Array(initialCapacity * 2);
    this.entryNext = new Int32Array(initialCapacity * 2);
    this.itemStamp = new Int32Array(initialCapacity);
  }

  private bucket(cx: number, cy: number): number {
    return (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663)) & this.mask;
  }

  build(list: readonly T[], count: number = list.length): void {
    this.buildStamp++;
    if (this.buildStamp > 0x3fffffff) {
      this.buildStamp = 1;
      this.headStamp.fill(0);
    }
    this.items = list as T[];
    this.itemCount = count;
    this.entryCount = 0;
    if (this.itemStamp.length < count) {
      this.itemStamp = new Int32Array(Math.max(count, this.itemStamp.length * 2));
      this.queryStamp = 1;
    }
    const inv = this.inv;
    for (let i = 0; i < count; i++) {
      const it = list[i];
      const r = it.radius;
      const x0 = Math.floor((it.x - r) * inv);
      const x1 = Math.floor((it.x + r) * inv);
      const y0 = Math.floor((it.y - r) * inv);
      const y1 = Math.floor((it.y + r) * inv);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          this.insert(this.bucket(cx, cy), i);
        }
      }
    }
  }

  private insert(b: number, idx: number): void {
    if (this.entryCount >= this.entryItem.length) {
      const cap = this.entryItem.length * 2;
      const ni = new Int32Array(cap);
      ni.set(this.entryItem);
      const nn = new Int32Array(cap);
      nn.set(this.entryNext);
      this.entryItem = ni;
      this.entryNext = nn;
    }
    const e = this.entryCount++;
    this.entryItem[e] = idx;
    if (this.headStamp[b] !== this.buildStamp) {
      this.headStamp[b] = this.buildStamp;
      this.entryNext[e] = -1;
    } else {
      this.entryNext[e] = this.heads[b];
    }
    this.heads[b] = e;
  }

  /**
   * Collects candidate items whose cells overlap the circle (x, y, r) into `out`
   * (caller-owned, reused). Returns the candidate count. Callers do the precise test.
   */
  query(x: number, y: number, r: number, out: T[]): number {
    this.queryStamp++;
    if (this.queryStamp > 0x3fffffff) {
      this.queryStamp = 1;
      this.itemStamp.fill(0);
    }
    const qs = this.queryStamp;
    const inv = this.inv;
    const x0 = Math.floor((x - r) * inv);
    const x1 = Math.floor((x + r) * inv);
    const y0 = Math.floor((y - r) * inv);
    const y1 = Math.floor((y + r) * inv);
    let n = 0;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const b = this.bucket(cx, cy);
        if (this.headStamp[b] !== this.buildStamp) continue;
        let e = this.heads[b];
        while (e !== -1) {
          const idx = this.entryItem[e];
          if (this.itemStamp[idx] !== qs) {
            this.itemStamp[idx] = qs;
            if (idx < this.itemCount) out[n++] = this.items[idx];
          }
          e = this.entryNext[e];
        }
      }
    }
    return n;
  }

  get size(): number {
    return this.itemCount;
  }

  get cell(): number {
    return this.cellSize;
  }
}

/** Squared distance from point (px,py) to segment (ax,ay)-(bx,by). */
export function distSqToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + abx * t - px;
  const cy = ay + aby * t - py;
  return cx * cx + cy * cy;
}

export function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}
