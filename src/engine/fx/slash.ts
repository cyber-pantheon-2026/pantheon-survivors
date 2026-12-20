/**
 * slash.ts — tapered crescent smear for melee arcs (dragon_arc_breath ->
 * EffectKind 'arc_slash', abyssal_tidal_wave -> 'tidal_crescent'), plus an
 * upgraded lightning renderer.
 *
 * Drop-in target: src/engine/fx/slash.ts
 *
 * Replaces renderer.ts drawForegroundEffects branches:
 *   - 'arc_slash' | 'tidal_crescent'  (~L1493-1527)
 *   - 'lightning_bolt'                (~L1528-1574)
 *
 * Why: current arcs are three concentric `ctx.arc` strokes with lineCap
 * 'round' and constant width -> reads as a rainbow/sausage, not a blade.
 * A real smear is a FILLED crescent: razor-thin at both tips, fattest just
 * behind the leading edge, head runs ahead (ease-out) and tail chases
 * (ease-in), leaving a short-lived afterimage.
 */
import type { EffectEntity } from '../renderer';
import { ease } from './juice';
import { getGlowSprite } from './canvasCache';

const SEG = 28;

function crescentPath(
  ctx: CanvasRenderingContext2D,
  a0: number,
  a1: number,
  r: number,
  maxW: number,
  headBias: number
): void {
  ctx.beginPath();
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    const a = a0 + (a1 - a0) * u;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  for (let i = SEG; i >= 0; i--) {
    const u = i / SEG;
    // asymmetric taper: thickness peaks near the head (u≈headBias)
    const k = u < headBias ? u / headBias : (1 - u) / (1 - headBias);
    const w = maxW * Math.pow(Math.max(0, k), 0.7);
    const a = a0 + (a1 - a0) * u;
    ctx.lineTo(Math.cos(a) * (r - w), Math.sin(a) * (r - w));
  }
  ctx.closePath();
}

/**
 * Draw one arc_slash / tidal_crescent effect in WORLD space.
 * Uses ef.x, ef.y, ef.angle, ef.arcSpan, ef.radius, ef.life/maxLife,
 * ef.color (body), ef.accentColor (edge).
 */
export function drawCrescentSlash(ctx: CanvasRenderingContext2D, ef: EffectEntity): void {
  const p = 1 - ef.life / ef.maxLife; // 0 -> 1
  const tidal = ef.kind === 'tidal_crescent';
  const head = ease.outCubic(Math.min(1, p / 0.42));
  const tail = ease.inCubic(Math.max(0, (p - 0.12) / 0.88));
  if (head - tail < 0.01) return;

  const start = ef.angle - ef.arcSpan * 0.5;
  const a0 = start + ef.arcSpan * tail;
  const a1 = start + ef.arcSpan * head;
  const r = ef.radius * (0.9 + 0.14 * ease.outQuad(p));
  const thick = ef.radius * (tidal ? 0.34 : 0.26) * (1 - p * 0.35);
  const fade = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;

  ctx.save();
  ctx.translate(ef.x, ef.y);

  // 1) afterimage ghost — wider, faint, lags behind (normal blend, gives volume)
  ctx.globalAlpha = 0.22 * fade;
  ctx.fillStyle = ef.color;
  crescentPath(ctx, start + ef.arcSpan * Math.max(0, tail - 0.08), a1 - ef.arcSpan * 0.04, r * 0.96, thick * 1.5, 0.78);
  ctx.fill();

  // 2) body — two flat fills (colour body + accent toward the edge); no per-frame gradient
  ctx.globalAlpha = 0.85 * fade;
  ctx.fillStyle = ef.color;
  crescentPath(ctx, a0, a1, r - thick * 0.15, thick * 0.85, 0.82);
  ctx.fill();
  ctx.globalAlpha = 0.92 * fade;
  ctx.fillStyle = ef.accentColor;
  crescentPath(ctx, a0, a1, r, thick * 0.45, 0.82);
  ctx.fill();

  // 3) hot edge — thin additive sliver on the cutting edge only + soft luminous bloom
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = fade;
  ctx.fillStyle = '#fffaf0';
  crescentPath(ctx, a0 + (a1 - a0) * 0.25, a1, r + 1, Math.max(1.5, thick * 0.18), 0.9);
  ctx.fill();

  // Soft additive glow bloom along the leading tip
  const tipX = Math.cos(a1) * (r - thick * 0.25);
  const tipY = Math.sin(a1) * (r - thick * 0.25);
  const tipGlowR = Math.max(18, thick * 1.45);
  ctx.globalAlpha = 0.55 * fade;
  ctx.drawImage(getGlowSprite(ef.accentColor || ef.color, 0.22, 64), tipX - tipGlowR, tipY - tipGlowR, tipGlowR * 2, tipGlowR * 2);

  // 4) tidal: trailing foam droplets along the inner rim
  if (tidal) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#e6f6ff';
    for (let i = 0; i < 7; i++) {
      const u = (i + 0.5) / 7;
      const a = a0 + (a1 - a0) * u;
      const rr = r - thick * (0.6 + 0.5 * Math.sin(i * 12.9898 + ef.id));
      ctx.globalAlpha = 0.55 * fade * u;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, 1.4 + 1.6 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Lightning: branching, re-jittered every ~40ms (lightning flickers, it does
 * not hold still), with a ground scorch that outlives the bolt.
 * Uses ef.points (sky -> ground), ef.x/y (impact), ef.color, ef.accentColor.
 */
export function drawLightning(ctx: CanvasRenderingContext2D, ef: EffectEntity, time: number): void {
  if (!ef.points || ef.points.length < 2) return;
  const p = 1 - ef.life / ef.maxLife;
  const alpha = Math.max(0, 1 - p);
  const flick = Math.floor(time * 25) + ef.id * 7;
  const jit = (i: number) => {
    const v = Math.sin(i * 91.7 + flick * 13.1) * 43758.5453;
    return (v - Math.floor(v) - 0.5) * 10;
  };

  ctx.save();
  // scorch decal (normal blend, dark) — stays for the whole effect life
  ctx.globalAlpha = 0.45 * alpha;
  ctx.fillStyle = '#0b0614';
  ctx.beginPath();
  ctx.ellipse(ef.x, ef.y, ef.radius * 0.45, ef.radius * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  // bolt visible only in first 45% of life, with 2 strobe dips
  const boltOn = p < 0.45 && !(p > 0.12 && p < 0.16) && !(p > 0.27 && p < 0.3);
  ctx.globalCompositeOperation = 'lighter';
  if (boltOn) {
    const pts = ef.points;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) {
        const last = k === pts.length - 1;
        ctx.lineTo(pts[k].x + (last ? 0 : jit(k)), pts[k].y);
      }
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ef.color;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 14;
    path();
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 4;
    path();
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    path();
    ctx.stroke();
    // one side branch from a mid vertex
    const mid = pts[Math.floor(pts.length * 0.55)];
    ctx.strokeStyle = ef.accentColor;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(mid.x, mid.y);
    ctx.lineTo(mid.x + 18 + jit(3), mid.y + 14);
    ctx.lineTo(mid.x + 30 + jit(5), mid.y + 34);
    ctx.stroke();
  }
  // impact bloom (baked glow sprites) + soft additive energy ripple (no harsh stroke border)
  ctx.globalAlpha = alpha * (boltOn ? 0.9 : 0.35);
  const br = ef.radius * 0.85;
  ctx.drawImage(getGlowSprite(ef.color, 0.2, 64), ef.x - br, ef.y - br, br * 2, br * 2);
  const wr = br * 0.48;
  ctx.drawImage(getGlowSprite('#ffffff', 0.3, 64), ef.x - wr, ef.y - wr, wr * 2, wr * 2);
  const rippleR = ef.radius * (0.35 + 0.85 * ease.outCubic(p));
  ctx.globalAlpha = alpha * 0.45;
  ctx.drawImage(
    getGlowSprite(ef.accentColor || ef.color, 0.15, 64),
    ef.x - rippleR,
    ef.y - rippleR * 0.5,
    rippleR * 2,
    rippleR
  );
  ctx.restore();
}
