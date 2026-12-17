/**
 * aura.ts — Saintess Sanctuary aura + boss/miniboss presence rings, rendered
 * from cached textures.
 *
 * Drop-in target: src/engine/fx/aura.ts
 *
 * Replaces renderer.ts drawSanctuaryAura (~L511-563) and the dashed
 * boss ring inside drawEnemy (~L816-829).
 *
 * Why: current aura = radial gradient + dashed `setLineDash([12,10])` ring +
 * 8 identical 4-point stars, rebuilt from scratch every frame. Dashed
 * circles are the #1 "default canvas demo" tell. Here the ring is a baked
 * engraved rune band (tick marks, glyph blocks, double rule), rotated as one
 * bitmap; the fill is a soft ground light, and the edge "breathes".
 */
import type { SanctuaryAuraState } from '../renderer';
import { BoundedCache, ctx2d, getGlowSprite, makeCanvas, rgba } from './canvasCache';

const ringCache = new BoundedCache<HTMLCanvasElement>(16);

/** Bake an engraved rune band of outer radius R (px). */
function getRuneRing(R: number, color: string, glyphs = 24): HTMLCanvasElement {
  const Rq = Math.max(32, Math.round(R / 8) * 8); // quantise so level-ups don't thrash the cache
  const key = `${Rq}|${color}|${glyphs}`;
  const hit = ringCache.get(key);
  if (hit) return hit;
  const pad = 6;
  const size = (Rq + pad) * 2;
  const c = makeCanvas(size, size);
  const g = ctx2d(c);
  g.translate(size / 2, size / 2);
  g.strokeStyle = color;
  g.fillStyle = color;
  // double rule
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, 0, Rq - 1, 0, Math.PI * 2);
  g.stroke();
  g.lineWidth = 1;
  g.beginPath();
  g.arc(0, 0, Rq - 15, 0, Math.PI * 2);
  g.stroke();
  // tick marks
  const ticks = glyphs * 4;
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * Math.PI * 2;
    const long = i % 4 === 0;
    g.lineWidth = long ? 1.6 : 0.8;
    g.beginPath();
    g.moveTo(Math.cos(a) * (Rq - 3), Math.sin(a) * (Rq - 3));
    g.lineTo(Math.cos(a) * (Rq - (long ? 13 : 7)), Math.sin(a) * (Rq - (long ? 13 : 7)));
    g.stroke();
  }
  // pseudo-runes: deterministic little strokes between ticks
  for (let i = 0; i < glyphs; i++) {
    const a = ((i + 0.5) / glyphs) * Math.PI * 2;
    g.save();
    g.rotate(a);
    g.translate(Rq - 8, 0);
    g.rotate(Math.PI / 2);
    g.lineWidth = 1.1;
    const s = (i * 7919) % 5;
    g.beginPath();
    if (s === 0) {
      g.moveTo(-3, 3); g.lineTo(0, -3); g.lineTo(3, 3);
    } else if (s === 1) {
      g.moveTo(-3, -3); g.lineTo(3, -3); g.moveTo(0, -3); g.lineTo(0, 3);
    } else if (s === 2) {
      g.arc(0, 0, 2.6, 0, Math.PI * 2);
    } else if (s === 3) {
      g.moveTo(-3, 0); g.lineTo(3, 0); g.moveTo(-1.5, -3); g.lineTo(-1.5, 3);
    } else {
      g.moveTo(-3, 3); g.lineTo(-3, -3); g.lineTo(3, 3); g.lineTo(3, -3);
    }
    g.stroke();
    g.restore();
  }
  return ringCache.set(key, c);
}

/** World-space. Call where renderer.ts calls drawSanctuaryAura(ctx, state). */
export function drawSanctuaryAuraFx(
  ctx: CanvasRenderingContext2D,
  aura: SanctuaryAuraState,
  px: number,
  py: number,
  time: number
): void {
  if (!aura.active || aura.radius <= 0) return;
  const r = aura.radius;
  const breathe = 1 + 0.025 * Math.sin(time * 2.4);

  ctx.save();
  ctx.translate(px, py);
  // NOTE: kept circular on purpose — the damage check is a true circle
  // (GameEngine.updateSaintessSanctuaryAura); never perspective-squash a hitbox visual.

  // 1) soft ground light (additive) — warm, centre-weighted
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.22;
  const glow = getGlowSprite(aura.color, 0.05, 128);
  ctx.drawImage(glow, -r * breathe, -r * breathe, r * 2 * breathe, r * 2 * breathe);

  // 2) rim light band (thin, brighter)
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = rgba(aura.accent.startsWith('#') ? aura.accent : '#fef3c7', 0.55);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.985 * breathe, 0, Math.PI * 2);
  ctx.stroke();

  // 3) engraved rune ring, slow counter-rotations (two layers = parallax depth)
  ctx.globalCompositeOperation = 'source-over';
  const ring = getRuneRing(r, aura.accent);
  ctx.globalAlpha = 0.7;
  ctx.save();
  ctx.rotate(time * 0.25);
  ctx.drawImage(ring, -ring.width / 2, -ring.height / 2);
  ctx.restore();
  const inner = getRuneRing(r * 0.62, aura.color, 16);
  ctx.globalAlpha = 0.35;
  ctx.save();
  ctx.rotate(-time * 0.4);
  ctx.drawImage(inner, -inner.width / 2, -inner.height / 2);
  ctx.restore();
  ctx.restore();
}

/**
 * Boss / miniboss presence: a ground-plane rune ring + slow pulse instead of
 * the dashed circle. Call in drawEnemy BEFORE the body (ground layer).
 */
export function drawBossPresence(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  isBoss: boolean,
  time: number
): void {
  const col = isBoss ? '#e2475f' : '#e0b25a';
  const R = radius * (isBoss ? 1.6 : 1.4);
  const ring = getRuneRing(R, col, isBoss ? 20 : 12);
  ctx.save();
  ctx.translate(x, y + radius * 0.55);
  ctx.scale(1, 0.45);
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.18 + 0.08 * Math.sin(time * 3);
  const glow = getGlowSprite(col, 0.1, 96);
  ctx.drawImage(glow, -R, -R, R * 2, R * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.75;
  ctx.rotate(time * (isBoss ? 0.35 : 0.6));
  ctx.drawImage(ring, -ring.width / 2, -ring.height / 2);
  ctx.restore();
}
