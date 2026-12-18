/**
 * background.ts — textured, seamless arena floor with world-anchored decals
 * and anti-tiling macro variation.
 *
 * Drop-in target: src/engine/fx/background.ts
 * Assets: copy game_assets/tiles/*.webp + decals_atlas.png + fog_256.png
 *         to public/arena/  (served at `${import.meta.env.BASE_URL}arena/...`)
 *
 * Replaces renderer.ts drawBackground (L252-509): flat bgPrimary fill + a
 * stroke-only line grid (strokeRect per 160px tile, ~60–120 path calls per
 * frame), plus screen-space twinkle motes — the "vector wireframe on a
 * gradient" look that reads as placeholder/AI-generated.
 *
 * Also fixes: drawBackground ignores shakeX/shakeY (renderGameFrame L1838
 * passes the un-shaken camera), so the floor stays still while the world
 * shakes — pass the SHAKEN camera to draw().
 */
import { ctx2d, hash2D, makeCanvas } from './canvasCache';
import { STAGE_ART, type StageArt, type TileStyle } from './stageArt';
import { renderQuality } from './quality';

function loadImage(src: string): HTMLImageElement {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  return img;
}

export class ArenaBackground {
  private art: StageArt;
  private tileImg: HTMLImageElement;
  private decalImg: HTMLImageElement;
  private fogImg: HTMLImageElement;
  private tilePattern: CanvasPattern | null = null;
  private macroPattern: CanvasPattern | null = null;
  private fallbackColor: string;

  constructor(private readonly baseUrl: string, style: TileStyle, fallbackColor = '#150e28') {
    this.art = STAGE_ART[style];
    this.fallbackColor = fallbackColor;
    this.tileImg = loadImage(`${baseUrl}arena/${this.art.tile}`);
    this.decalImg = loadImage(`${baseUrl}arena/decals_atlas.png`);
    this.fogImg = loadImage(`${baseUrl}arena/fog_256.png`);
  }

  get stageArt(): StageArt {
    return this.art;
  }

  private ensurePatterns(ctx: CanvasRenderingContext2D): void {
    if (!this.tilePattern && this.tileImg.complete && this.tileImg.naturalWidth > 0) {
      this.tilePattern = ctx.createPattern(this.tileImg, 'repeat');
    }
    if (!this.macroPattern && this.fogImg.complete && this.fogImg.naturalWidth > 0) {
      // dark blotch texture: fog alpha -> black, used with source-over at low alpha
      const c = makeCanvas(this.fogImg.naturalWidth, this.fogImg.naturalHeight);
      const g = ctx2d(c);
      g.drawImage(this.fogImg, 0, 0);
      g.globalCompositeOperation = 'source-in';
      g.fillStyle = '#05020c';
      g.fillRect(0, 0, c.width, c.height);
      this.macroPattern = ctx.createPattern(c, 'repeat');
    }
  }

  /**
   * Screen-space call (identity transform except DPR). camX/camY = SHAKEN camera.
   */
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, camX: number, camY: number): void {
    this.ensurePatterns(ctx);
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const ox = halfW - camX;
    const oy = halfH - camY;

    ctx.save();
    ctx.fillStyle = this.fallbackColor;
    ctx.fillRect(0, 0, width, height);

    if (this.tilePattern) {
      const s = this.art.tileScale;
      this.tilePattern.setTransform(this.setM(s, ox, oy));
      ctx.fillStyle = this.tilePattern;
      ctx.fillRect(0, 0, width, height);
    }

    // anti-tiling: huge, slow dark blotches (period 256*7 = 1792 world px, coprime-ish with 512 tile)
    if (this.macroPattern && this.art.macroAlpha > 0) {
      const m = 7;
      this.macroPattern.setTransform(this.setM(m, ox + 97, oy + 211));
      ctx.globalAlpha = this.art.macroAlpha;
      ctx.fillStyle = this.macroPattern;
      ctx.fillRect(0, 0, width, height);
      ctx.globalAlpha = 1;
    }

    if (renderQuality.decals) this.drawDecals(ctx, width, height, camX, camY);
    ctx.restore();
  }

  private readonly mat = new DOMMatrix();
  private setM(s: number, e: number, f: number): DOMMatrix {
    const m = this.mat;
    m.a = s;
    m.b = 0;
    m.c = 0;
    m.d = s;
    m.e = e;
    m.f = f;
    return m;
  }

  private drawDecals(ctx: CanvasRenderingContext2D, width: number, height: number, camX: number, camY: number): void {
    if (!this.decalImg.complete || this.decalImg.naturalWidth === 0) return;
    const cell = this.art.decalCell;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const c0 = Math.floor((camX - halfW - 300) / cell);
    const c1 = Math.floor((camX + halfW + 300) / cell);
    const r0 = Math.floor((camY - halfH - 300) / cell);
    const r1 = Math.floor((camY + halfH + 300) / cell);
    const S = 256;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        for (let d = 0; d < this.art.decals.length; d++) {
          const spec = this.art.decals[d];
          const h = hash2D(c * 31 + d * 7, r * 17 + d * 13);
          if (h > spec.chance) continue;
          const h2 = hash2D(c + 1013 * (d + 1), r - 77);
          const h3 = hash2D(c - 59, r + 491 * (d + 1));
          const wx = (c + 0.15 + h2 * 0.7) * cell;
          const wy = (r + 0.15 + h3 * 0.7) * cell;
          const sc = spec.scale[0] + (spec.scale[1] - spec.scale[0]) * h3;
          const sx = wx - camX + halfW;
          const sy = wy - camY + halfH;
          const half = S * sc * 0.5;
          if (sx < -half || sy < -half || sx > width + half || sy > height + half) continue;
          ctx.save();
          ctx.globalCompositeOperation = spec.blend;
          ctx.globalAlpha = spec.alpha;
          ctx.translate(sx, sy);
          ctx.rotate(h2 * Math.PI * 2);
          ctx.drawImage(this.decalImg, (spec.cell % 4) * S, Math.floor(spec.cell / 4) * S, S, S, -half, -half, half * 2, half * 2);
          ctx.restore();
        }
      }
    }
  }
}
