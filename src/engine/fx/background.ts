/**
 * background.ts — LRU chunk-cached seamless arena floor with world-anchored
 * decals and anti-tiling macro variation.
 *
 * Performance architecture:
 *   Instead of running full-screen CanvasPattern.setTransform() passes and
 *   per-frame decal loops every frame, the floor is baked on demand into
 *   world-aligned 512x512 chunks (with a 1px right/bottom overlap gutter so
 *   integer-snapped blits never show hairline seams at fractional DPR) inside
 *   a pooled LRU cache of opaque ({ alpha: false }) canvases.
 *   Each frame is simply 6–12 plain source-over drawImage() blits with ZERO
 *   CanvasPattern.setTransform(), ZERO fallback fillRect once loaded, and ZERO
 *   per-frame decal loops.
 */
import { ctx2d, hash2D, makeCanvas } from './canvasCache';
import { STAGE_ART, type StageArt, type TileStyle } from './stageArt';
import { renderQuality } from './quality';

const CHUNK_SIZE = 512;
const BAKE_SIZE = CHUNK_SIZE + 1; // 1px world-continuous gutter prevents subpixel seams
const CHUNK_CACHE_CAP = 24;
const MACRO_SCALE = 7;
const MACRO_OFF_X = 97;
const MACRO_OFF_Y = 211;
const DECAL_TILE = 256;

interface FloorChunk {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

function loadImage(src: string): HTMLImageElement {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  return img;
}

function chunkKey(cx: number, cy: number): number {
  return (cx + 0x400000) * 0x800000 + (cy + 0x400000);
}

export class ArenaBackground {
  private art: StageArt;
  private tileImg: HTMLImageElement;
  private decalImg: HTMLImageElement;
  private fogImg: HTMLImageElement;
  private macroCanvas: HTMLCanvasElement | null = null;
  private fallbackColor: string;

  /** LRU cache (Map preserves insertion order: oldest first, newest last). */
  private readonly cache = new Map<number, FloorChunk>();
  /** Recycled chunk canvases to avoid GC churn on eviction or invalidation. */
  private readonly freePool: FloorChunk[] = [];
  private cachedStateMask = -1;
  private readonly decalMargin: number;

  constructor(private readonly baseUrl: string, style: TileStyle, fallbackColor = '#150e28') {
    this.art = STAGE_ART[style];
    this.fallbackColor = fallbackColor;
    this.tileImg = loadImage(`${baseUrl}arena/${this.art.tile}`);
    this.decalImg = loadImage(`${baseUrl}arena/decals_atlas.png`);
    this.fogImg = loadImage(`${baseUrl}arena/fog_256.png`);

    let maxScale = 1.2;
    for (let i = 0; i < this.art.decals.length; i++) {
      const s = this.art.decals[i].scale[1];
      if (s > maxScale) maxScale = s;
    }
    // rotated decal half-diagonal = (256 * maxScale * 0.5) * sqrt(2)
    this.decalMargin = Math.ceil(DECAL_TILE * maxScale * 0.72) + 8;
  }

  get stageArt(): StageArt {
    return this.art;
  }

  private ensureMacroCanvas(): void {
    if (this.macroCanvas) return;
    if (!this.fogImg.complete || this.fogImg.naturalWidth === 0) return;
    // dark blotch texture: fog alpha -> deep obsidian, stamped onto chunks at macroAlpha
    const c = makeCanvas(this.fogImg.naturalWidth, this.fogImg.naturalHeight);
    const g = ctx2d(c);
    g.drawImage(this.fogImg, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#05020c';
    g.fillRect(0, 0, c.width, c.height);
    this.macroCanvas = c;
  }

  private invalidateCache(): void {
    for (const chunk of this.cache.values()) {
      this.freePool.push(chunk);
    }
    this.cache.clear();
  }

  private acquireChunk(maxCap: number): FloorChunk {
    const recycled = this.freePool.pop();
    if (recycled) return recycled;

    if (this.cache.size >= maxCap) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        const evicted = this.cache.get(oldestKey)!;
        this.cache.delete(oldestKey);
        return evicted;
      }
    }

    const canvas = makeCanvas(BAKE_SIZE, BAKE_SIZE);
    const ctx = canvas.getContext('2d', { alpha: false }) ?? ctx2d(canvas);
    return { canvas, ctx };
  }

  private bakeChunk(chunk: FloorChunk, cx: number, cy: number, fogReady: boolean, decalReady: boolean): void {
    const g = chunk.ctx;
    const worldX0 = cx * CHUNK_SIZE;
    const worldY0 = cy * CHUNK_SIZE;
    const worldX1 = worldX0 + BAKE_SIZE;
    const worldY1 = worldY0 + BAKE_SIZE;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;

    // 1) Tile base floor texture across the chunk ONCE
    const tw = this.tileImg.naturalWidth * this.art.tileScale;
    const th = this.tileImg.naturalHeight * this.art.tileScale;
    if (tw > 0 && th > 0) {
      const tx0 = Math.floor(worldX0 / tw);
      const ty0 = Math.floor(worldY0 / th);
      for (let ty = ty0; ty * th < worldY1; ty++) {
        const dy = ty * th - worldY0;
        for (let tx = tx0; tx * tw < worldX1; tx++) {
          const dx = tx * tw - worldX0;
          g.drawImage(this.tileImg, dx, dy, tw, th);
        }
      }
    } else {
      g.fillStyle = this.fallbackColor;
      g.fillRect(0, 0, BAKE_SIZE, BAKE_SIZE);
    }

    // 2) Anti-tiling macro dark blotches (period 256*7 = 1792 world px, world-aligned)
    if (fogReady && this.art.macroAlpha > 0) {
      this.ensureMacroCanvas();
      const mc = this.macroCanvas;
      if (mc) {
        const mw = mc.width * MACRO_SCALE;
        const mh = mc.height * MACRO_SCALE;
        const mx0 = Math.floor((worldX0 - MACRO_OFF_X) / mw);
        const my0 = Math.floor((worldY0 - MACRO_OFF_Y) / mh);
        g.globalAlpha = this.art.macroAlpha;
        for (let my = my0; MACRO_OFF_Y + my * mh < worldY1; my++) {
          const dy = MACRO_OFF_Y + my * mh - worldY0;
          for (let mx = mx0; MACRO_OFF_X + mx * mw < worldX1; mx++) {
            const dx = MACRO_OFF_X + mx * mw - worldX0;
            g.drawImage(mc, dx, dy, mw, mh);
          }
        }
        g.globalAlpha = 1;
      }
    }

    // 3) Deterministic world-anchored decals overlapping this chunk ONCE
    if (renderQuality.decals && decalReady && this.art.decals.length > 0) {
      const cell = this.art.decalCell;
      const margin = this.decalMargin;
      const c0 = Math.floor((worldX0 - margin) / cell);
      const c1 = Math.floor((worldX1 + margin) / cell);
      const r0 = Math.floor((worldY0 - margin) / cell);
      const r1 = Math.floor((worldY1 + margin) / cell);
      const decals = this.art.decals;
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          for (let d = 0; d < decals.length; d++) {
            const spec = decals[d];
            const h = hash2D(c * 31 + d * 7, r * 17 + d * 13);
            if (h > spec.chance) continue;
            const h2 = hash2D(c + 1013 * (d + 1), r - 77);
            const h3 = hash2D(c - 59, r + 491 * (d + 1));
            const wx = (c + 0.15 + h2 * 0.7) * cell;
            const wy = (r + 0.15 + h3 * 0.7) * cell;
            const sc = spec.scale[0] + (spec.scale[1] - spec.scale[0]) * h3;
            const lx = wx - worldX0;
            const ly = wy - worldY0;
            const half = DECAL_TILE * sc * 0.5;
            const bound = half * 1.42;
            if (lx < -bound || ly < -bound || lx > BAKE_SIZE + bound || ly > BAKE_SIZE + bound) continue;
            g.save();
            g.globalCompositeOperation = spec.blend;
            g.globalAlpha = spec.alpha;
            g.translate(lx, ly);
            g.rotate(h2 * Math.PI * 2);
            g.drawImage(
              this.decalImg,
              (spec.cell % 4) * DECAL_TILE,
              Math.floor(spec.cell / 4) * DECAL_TILE,
              DECAL_TILE,
              DECAL_TILE,
              -half,
              -half,
              half * 2,
              half * 2
            );
            g.restore();
          }
        }
      }
    }
  }

  /**
   * Screen-space call (identity transform except DPR). camX/camY = SHAKEN camera.
   */
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, camX: number, camY: number): void {
    const tileReady = this.tileImg.complete && this.tileImg.naturalWidth > 0;
    if (!tileReady) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.fallbackColor;
      ctx.fillRect(0, 0, width, height);
      return;
    }

    const fogReady = this.fogImg.complete && this.fogImg.naturalWidth > 0;
    const decalReady = this.decalImg.complete && this.decalImg.naturalWidth > 0;
    const stateMask =
      1 | (fogReady ? 2 : 0) | (decalReady ? 4 : 0) | (renderQuality.decals ? 8 : 0);

    if (stateMask !== this.cachedStateMask) {
      this.invalidateCache();
      this.cachedStateMask = stateMask;
    }

    const baseOx = Math.floor(width * 0.5 - camX);
    const baseOy = Math.floor(height * 0.5 - camY);
    const cx0 = Math.floor(-baseOx / CHUNK_SIZE);
    const cx1 = Math.floor((width - 1 - baseOx) / CHUNK_SIZE);
    const cy0 = Math.floor(-baseOy / CHUNK_SIZE);
    const cy1 = Math.floor((height - 1 - baseOy) / CHUNK_SIZE);

    const visibleCount = (cx1 - cx0 + 1) * (cy1 - cy0 + 1);
    const maxCap = Math.max(CHUNK_CACHE_CAP, visibleCount + 4);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    for (let cy = cy0; cy <= cy1; cy++) {
      const sy = cy * CHUNK_SIZE + baseOy;
      for (let cx = cx0; cx <= cx1; cx++) {
        const key = chunkKey(cx, cy);
        let chunk = this.cache.get(key);
        if (chunk) {
          // refresh LRU order
          this.cache.delete(key);
          this.cache.set(key, chunk);
        } else {
          chunk = this.acquireChunk(maxCap);
          this.bakeChunk(chunk, cx, cy, fogReady, decalReady);
          this.cache.set(key, chunk);
        }
        const sx = cx * CHUNK_SIZE + baseOx;
        ctx.drawImage(chunk.canvas, sx, sy);
      }
    }
  }
}
