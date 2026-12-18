/**
 * sprites.ts — sprite polish: contact shadows, baked outlines, white-silhouette
 * hit flash, squash/stretch, i-frame blink, and an enemy bake cache.
 *
 * Drop-in target: src/engine/fx/sprites.ts
 *
 * Replaces in renderer.ts drawPlayer (~L1162-1274):
 *   - glowing radial "celestial shadow" (L1170-1180)  -> grounded dark contact ellipse
 *   - `lighter` pink circle hit-flash (L1216-1224)      -> true white silhouette of the sprite
 *   - 0.65-alpha 20Hz flicker (L1205-1207)              -> iFrameAlpha() 12Hz hard blink
 *   - no outline (chibi melts into busy floors)         -> 1.5px baked plum outline
 * And in drawEnemy (~L800-1160): `mainCol = hitFlash>0 ? '#ffffff'` flat
 * recolour -> squash kick + additive white overlay of the baked silhouette.
 */
import type { EnemyEntity, PlayerRenderState } from '../renderer';
import { BoundedCache, ctx2d, getOutlined, getSilhouette, makeCanvas } from './canvasCache';
import { iFrameAlpha } from './juice';
import { DEFAULT_DIR8, directionFromVector, getSprite8Image, isSprite8Ready, type Dir8 } from '../../data/sprites8';

export const OUTLINE_COLOR = '#1a0f24'; // deep plum-black; never pure #000 (looks pasted-on)
export const SHADOW_COLOR = 'rgba(8, 4, 16, 0.5)';

/** Grounded contact shadow; shrinks & fades as the sprite bobs up (sells weight). */
export function drawContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  lift = 0, // px above ground (positive = higher)
  alpha = 0.5
): void {
  const k = Math.max(0.55, 1 - lift / 40);
  ctx.save();
  ctx.globalAlpha = alpha * k;
  ctx.fillStyle = 'rgb(8, 4, 16)';
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.5 * k, w * 0.17 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  // tighter core = ambient occlusion right under the feet
  ctx.globalAlpha = alpha * 0.6 * k;
  ctx.beginPath();
  ctx.ellipse(x, y, w * 0.28 * k, w * 0.09 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface PlayerPolishOptions {
  targetH?: number; // on-screen sprite height (renderer uses 72)
  outlinePx?: number; // on-screen outline thickness
  squash?: [number, number]; // from ScaleSpring.xy (landing / hurt kick)
  /** 8-direction facing; when its image is ready it replaces the legacy chibi */
  dir?: Dir8;
}

/** On-screen height of the 8-dir canvas (192x256, feet at bottom-centre). */
const DIR8_DRAW_H = 86;
/** feet sit this far below the entity centre (matches the legacy chibi's footing) */
const DIR8_FEET_OFFSET = 36;

/** Tracks the last non-zero movement direction (keeps facing when idle). */
export class FacingTracker {
  dir: Dir8 = DEFAULT_DIR8;
  update(dx: number, dy: number): Dir8 {
    if (dx * dx + dy * dy > 1e-4) {
      const d = directionFromVector(dx, dy);
      if (d) this.dir = d;
    }
    return this.dir;
  }
}

/**
 * Full player draw (shadow + sprite + outline + flash + blink). World space.
 * Keep the existing HP bar code after calling this.
 */
export function drawPlayerPolished(
  ctx: CanvasRenderingContext2D,
  p: PlayerRenderState,
  time: number,
  opts: PlayerPolishOptions = {}
): void {
  const targetH = opts.targetH ?? 72;
  const moving = Math.hypot(p.vx, p.vy) > 8;
  // gait: a bounce with a contact "squash" at the bottom of each step
  const step = Math.abs(Math.sin(p.walkPhase));
  const bobY = moving ? -step * 6 : Math.sin(time * 2.2) * 1.5;
  const contact = moving ? Math.pow(1 - step, 6) : 0; // spikes at foot-plant
  let sx = 1 + contact * 0.07;
  let sy = 1 - contact * 0.07;
  if (!moving) {
    // idle breathing: subtle vertical only
    sy *= 1 + Math.sin(time * 2.2) * 0.012;
  }
  if (opts.squash) {
    sx *= Math.max(0.55, Math.min(1.6, opts.squash[0] || 1));
    sy *= Math.max(0.55, Math.min(1.6, opts.squash[1] || 1));
  }
  const lean = moving ? (p.vx / Math.max(1, Math.hypot(p.vx, p.vy))) * 0.06 : 0;

  // ---- 8-direction sprite path (AoE2-style facings; no mirroring)
  const dirImg = opts.dir ? getSprite8Image(p.character.id, opts.dir) : null;
  if (isSprite8Ready(dirImg)) {
    // keep the body visually centred on the hitbox (p.x, p.y)
    const feetY = p.y + DIR8_FEET_OFFSET;
    drawContactShadow(ctx, p.x, feetY - 2, targetH * 0.62, -bobY, 0.55);
    const drawH = DIR8_DRAW_H;
    const drawW = drawH * (dirImg.naturalWidth / dirImg.naturalHeight);
    const srcPerScreen = dirImg.naturalHeight / drawH;
    ctx.save();
    ctx.translate(p.x, feetY);
    ctx.rotate(lean);
    ctx.scale(sx, sy);
    ctx.translate(0, bobY);
    ctx.globalAlpha = iFrameAlpha(p.invulnTimer, time);
    const { canvas, pad } = getOutlined(dirImg, (opts.outlinePx ?? 1.5) * srcPerScreen, OUTLINE_COLOR);
    const padS = pad / srcPerScreen;
    ctx.drawImage(canvas, -drawW * 0.5 - padS, -drawH - padS, drawW + padS * 2, drawH + padS * 2);
    if (p.hitFlashTimer > 0) {
      ctx.globalAlpha = Math.min(1, p.hitFlashTimer / 0.1);
      ctx.drawImage(getSilhouette(dirImg, '#ffffff'), -drawW * 0.5, -drawH, drawW, drawH);
    }
    ctx.restore();
    return;
  }

  drawContactShadow(ctx, p.x, p.y + targetH * 0.42, targetH * 0.62, -bobY, 0.55);
  ctx.save();
  ctx.translate(p.x, p.y + targetH * 0.42); // pivot at feet so squash plants on the ground
  ctx.rotate(lean);
  ctx.scale(p.facingX * sx, sy);
  ctx.translate(0, bobY - targetH * 0.42);
  ctx.globalAlpha = iFrameAlpha(p.invulnTimer, time);

  const img = p.sprite;
  if (p.spriteLoaded && img && img.naturalWidth > 0) {
    const aspect = img.naturalWidth / img.naturalHeight;
    const drawH = targetH;
    const drawW = drawH * aspect;
    const srcPerScreen = img.naturalHeight / drawH;
    const { canvas, pad } = getOutlined(img, (opts.outlinePx ?? 1.5) * srcPerScreen, OUTLINE_COLOR);
    const padS = pad / srcPerScreen;
    const dx = -drawW * 0.5;
    const dy = -drawH * 0.54;
    ctx.drawImage(canvas, dx - padS, dy - padS, drawW + padS * 2, drawH + padS * 2);
    if (p.hitFlashTimer > 0) {
      // full white for the first 60ms, then fade — the classic arcade hit read
      const f = Math.min(1, p.hitFlashTimer / 0.1);
      ctx.globalAlpha = f;
      ctx.drawImage(getSilhouette(img, '#ffffff'), dx, dy, drawW, drawH);
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- enemies
/**
 * Enemy bake cache: renders a vector enemy ONCE per (archetype, frame) into
 * an offscreen canvas, so outline + white-flash silhouette come for free and
 * 300+ mobs cost one drawImage each instead of 6–20 path ops.
 *
 * `drawBody` should be the shape-drawing part of renderer.ts drawEnemy
 * (the `if (shape === 'diamond') ... else boss` block, L868-1141) refactored
 * to `(ctx, enemyLike, time) => void` drawing centred at (0,0).
 */
export type EnemyBodyDrawer = (ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number) => void;

const bakeCache = new BoundedCache<{ canvas: HTMLCanvasElement; pad: number; half: number }>(512);

export function getBakedEnemyFrame(
  e: EnemyEntity,
  time: number,
  drawBody: EnemyBodyDrawer,
  frames = 8,
  animHz = 1.0
): { canvas: HTMLCanvasElement; pad: number; half: number } {
  // quantise animation phase into N looped frames
  const phase = ((time * animHz + e.animPhase / (Math.PI * 2)) % 1 + 1) % 1;
  const f = Math.floor(phase * frames);
  const key = `${e.archetype.id}|${Math.round(e.radius)}|${f}`;
  const hit = bakeCache.get(key);
  if (hit) return hit;
  const half = Math.ceil(e.radius * 1.8) + 4;
  const c = makeCanvas(half * 2, half * 2);
  const g = ctx2d(c);
  g.translate(half, half);
  const fakeTime = (f / frames) / animHz;
  const proxy: EnemyEntity = { ...e, hitFlash: 0, slowTimer: 0, animPhase: 0, facingX: 1, telegraphTimer: 0 };
  drawBody(g, proxy, fakeTime);
  const { canvas, pad } = getOutlined(c, 1.5, OUTLINE_COLOR);
  return bakeCache.set(key, { canvas, pad, half });
}

/** Blit a baked enemy with facing, hit squash and white flash. */
export function drawBakedEnemy(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  time: number,
  drawBody: EnemyBodyDrawer,
  squash: [number, number] = [1, 1]
): void {
  const { canvas, pad, half } = getBakedEnemyFrame(e, time, drawBody);
  drawContactShadow(ctx, e.x, e.y + e.radius * 0.85, e.radius * 2, 0, 0.42);
  ctx.save();
  ctx.translate(e.x, e.y + e.radius * 0.85);
  ctx.scale((e.facingX < 0 ? -1 : 1) * squash[0], squash[1]);
  ctx.translate(0, -e.radius * 0.85);
  ctx.drawImage(canvas, -half - pad, -half - pad);
  if (e.hitFlash > 0) {
    ctx.globalAlpha = Math.min(1, e.hitFlash / 0.06);
    ctx.drawImage(getSilhouette(canvas, '#ffffff'), -half - pad, -half - pad);
  }
  ctx.restore();
}
