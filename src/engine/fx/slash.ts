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

  // 2) body — linear gradient across the blade from accent (outer) to color (inner)
  const g = ctx.createRadialGradient(0, 0, r - thick, 0, 0, r);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.35, ef.color);
  g.addColorStop(0.85, ef.accentColor);
  g.addColorStop(1, '#ffffff');
  ctx.globalAlpha = 0.92 * fade;
  ctx.fillStyle = g;
  crescentPath(ctx, a0, a1, r, thick, 0.82);
  ctx.fill();

  // 3) hot edge — thin additive sliver on the cutting edge only
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = fade;
  ctx.fillStyle = '#fffaf0';
  crescentPath(ctx, a0 + (a1 - a0) * 0.25, a1, r + 1, Math.max(1.5, thick * 0.18), 0.9);
  ctx.fill();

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
  // impact bloom + expanding shock ring
  const ig = ctx.createRadialGradient(ef.x, ef.y, 0, ef.x, ef.y, ef.radius * 0.8);
  ig.addColorStop(0, 'rgba(255,255,255,0.85)');
  ig.addColorStop(0.35, ef.color);
  ig.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha * (boltOn ? 0.9 : 0.35);
  ctx.fillStyle = ig;
  ctx.beginPath();
  ctx.arc(ef.x, ef.y, ef.radius * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = ef.accentColor;
  ctx.globalAlpha = alpha * 0.8;
  ctx.lineWidth = 2.5 * alpha + 0.5;
  ctx.beginPath();
  ctx.ellipse(ef.x, ef.y, ef.radius * (0.3 + 0.9 * ease.outCubic(p)), ef.radius * (0.15 + 0.45 * ease.outCubic(p)), 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
