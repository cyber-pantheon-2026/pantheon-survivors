/**
 * canvasCache.ts — offscreen-canvas helpers shared by every FX module.
 *
 * Drop-in target: src/engine/fx/canvasCache.ts
 *
 * Everything expensive (silhouettes, outlines, glow sprites, text glyphs) is
 * rendered ONCE into an offscreen canvas and then blitted with drawImage,
 * which is ~10–40x cheaper than re-running shadowBlur / gradients per frame.
 */

export type Drawable = HTMLImageElement | HTMLCanvasElement;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new Error('2D context unavailable');
  return g;
}

/** Small bounded cache — evicts oldest insertion when full. */
export class BoundedCache<V> {
  private readonly map = new Map<string, V>();
  constructor(private readonly max = 256) {}
  get(key: string): V | undefined {
    return this.map.get(key);
  }
  set(key: string, v: V): V {
    if (this.map.size >= this.max) {
      const first = this.map.keys().next().value;
      if (first !== undefined) this.map.delete(first);
    }
    this.map.set(key, v);
    return v;
  }
  clear(): void {
    this.map.clear();
  }
}

// Weak identity keys for images/canvases (no string keys needed per sprite).
const silhouetteCache = new WeakMap<Drawable, Map<string, HTMLCanvasElement>>();
const outlineCache = new WeakMap<Drawable, Map<string, HTMLCanvasElement>>();

function srcSize(src: Drawable): { w: number; h: number } {
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight };
  return { w: src.width, h: src.height };
}

/**
 * Solid-colour silhouette of a sprite (alpha preserved), e.g. pure white for
 * hit flash or deep plum for a stylised drop shadow. Cached per (src,color).
 */
export function getSilhouette(src: Drawable, color = '#ffffff'): HTMLCanvasElement {
  let per = silhouetteCache.get(src);
  if (!per) {
    per = new Map();
    silhouetteCache.set(src, per);
  }
  const hit = per.get(color);
  if (hit) return hit;
  const { w, h } = srcSize(src);
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, w, h);
  per.set(color, c);
  return c;
}

/**
 * Sprite with a crisp `px`-thick outline baked around its alpha edge.
 * Returned canvas is (w + 2*pad) x (h + 2*pad); draw it offset by -pad.
 * `px` should be in SOURCE pixels (sprite art is usually 3–6x larger than
 * on-screen size, so 1.5px on screen ≈ px = 1.5 * srcH / drawH).
 */
export function getOutlined(
  src: Drawable,
  px: number,
  color = '#1a0f24'
): { canvas: HTMLCanvasElement; pad: number } {
  const key = `${px}|${color}`;
  let per = outlineCache.get(src);
  if (!per) {
    per = new Map();
    outlineCache.set(src, per);
  }
  const pad = Math.ceil(px) + 1;
  const cached = per.get(key);
  if (cached) return { canvas: cached, pad };

  const { w, h } = srcSize(src);
  const c = makeCanvas(w + pad * 2, h + pad * 2);
  const g = ctx2d(c);
  const sil = getSilhouette(src, color);
  // 16-direction stamp gives a round, even outline even at 6px+
  const steps = px > 3 ? 16 : 8;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    g.drawImage(sil, pad + Math.cos(a) * px, pad + Math.sin(a) * px);
  }
  g.drawImage(src, pad, pad);
  per.set(key, c);
  return { canvas: c, pad };
}

/**
 * Pre-rendered soft glow dot (radial falloff). Used by particles & lights
 * with globalCompositeOperation = 'lighter'. Size is fixed; scale on draw.
 */
// Two-level cache (color -> numeric key) so the per-particle / per-light hot
// path does a couple of Map lookups and never allocates a template string.
const glowCache = new Map<string, Map<number, HTMLCanvasElement>>();
let glowCount = 0;
export function getGlowSprite(color: string, hardness = 0.25, size = 64): HTMLCanvasElement {
  let per = glowCache.get(color);
  if (!per) {
    if (glowCount > 256) {
      glowCache.clear();
      glowCount = 0;
    }
    per = new Map();
    glowCache.set(color, per);
  }
  const nk = Math.round(hardness * 1000) * 8192 + size;
  const hit = per.get(nk);
  if (hit) return hit;
  glowCount++;
  const c = makeCanvas(size, size);
  const g = ctx2d(c);
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, color);
  grad.addColorStop(Math.min(0.95, hardness), color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.globalAlpha = 1;
  g.fillRect(0, 0, size, size);
  // fade the plateau so it reads as light, not a disc
  g.globalCompositeOperation = 'destination-in';
  const fall = g.createRadialGradient(r, r, 0, r, r, r);
  fall.addColorStop(0, 'rgba(0,0,0,1)');
  fall.addColorStop(0.5, 'rgba(0,0,0,0.45)');
  fall.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fall;
  g.fillRect(0, 0, size, size);
  per.set(nk, c);
  return c;
}

/**
 * Identity + numeric keyed bake cache (no string building on the hot path).
 * `owner` is any stable object/string (archetype def, colour string literal…).
 */
const keyedCache = new Map<unknown, Map<number, HTMLCanvasElement>>();
let keyedCount = 0;
export function getKeyedSprite(owner: unknown, key: number, build: () => HTMLCanvasElement): HTMLCanvasElement {
  let per = keyedCache.get(owner);
  if (!per) {
    if (keyedCount > 2048) {
      keyedCache.clear();
      keyedCount = 0;
    }
    per = new Map();
    keyedCache.set(owner, per);
  }
  let c = per.get(key);
  if (!c) {
    c = build();
    per.set(key, c);
    keyedCount++;
  }
  return c;
}

/** Pre-baked soft contact-shadow ellipse (128x44). Draw scaled. */
let shadowSprite: HTMLCanvasElement | null = null;
export function getShadowSprite(): HTMLCanvasElement {
  if (shadowSprite) return shadowSprite;
  const w = 128;
  const h = 44;
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  g.fillStyle = 'rgb(8, 4, 16)';
  g.globalAlpha = 0.55;
  g.beginPath();
  g.ellipse(w / 2, h / 2, w * 0.48, h * 0.42, 0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 0.35;
  g.beginPath();
  g.ellipse(w / 2, h / 2, w * 0.28, h * 0.24, 0, 0, Math.PI * 2);
  g.fill();
  shadowSprite = c;
  return c;
}

/** Parse '#rgb' / '#rrggbb' to [r,g,b]. Falls back to white. */
export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [255, 255, 255];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Mix two hex colours, t=0 -> a, t=1 -> b. */
export function mixHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const c = (i: number) => Math.round(A[i] + (B[i] - A[i]) * t);
  return `rgb(${c(0)}, ${c(1)}, ${c(2)})`;
}

const cacheClearers = new Set<() => void>();

/**
 * Register a module-local cache clear callback invoked by `clearCanvasCaches()`.
 */
export function registerCanvasCacheClearer(fn: () => void): void {
  cacheClearers.add(fn);
}

function releaseCanvas(c: HTMLCanvasElement): void {
  try {
    c.width = 0;
    c.height = 0;
  } catch {
    // ignore detached canvas errors
  }
}

/**
 * Release all cached offscreen canvases (glow sprites, keyed sprites, shadow sprite,
 * and registered FX caches) so no backing buffers linger when returning to Lobby.
 */
export function clearCanvasCaches(): void {
  for (const per of glowCache.values()) {
    for (const c of per.values()) releaseCanvas(c);
    per.clear();
  }
  glowCache.clear();
  glowCount = 0;

  for (const per of keyedCache.values()) {
    for (const c of per.values()) releaseCanvas(c);
    per.clear();
  }
  keyedCache.clear();
  keyedCount = 0;

  if (shadowSprite) {
    releaseCanvas(shadowSprite);
    shadowSprite = null;
  }

  for (const fn of cacheClearers) {
    try {
      fn();
    } catch {
      // ignore individual clearer failures
    }
  }
}

/** Same hash as renderer.ts hash2D — keep deterministic decal placement in sync. */
export function hash2D(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
