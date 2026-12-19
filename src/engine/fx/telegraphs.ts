/**
 * telegraphs.ts — readable attack telegraphs (boss attacks, event meteors,
 * hazard warnings). Classic "fill-up" language: a faint outline shows the
 * full danger area immediately; an inner fill grows with `progress`; the
 * edge flashes white right before impact (progress > 0.85).
 *
 * Danger = crimson/rose; beneficial (heal / shrine) = gold-mint.
 */
import type { TelegraphState } from '../../types/game';

const TAU = Math.PI * 2;
const DASH = [10, 8];
const NO_DASH: number[] = [];

function shapePath(ctx: CanvasRenderingContext2D, t: TelegraphState, scale: number): void {
  ctx.beginPath();
  switch (t.shape) {
    case 'circle':
      ctx.arc(t.x, t.y, t.radius * scale, 0, TAU);
      break;
    case 'ring': {
      const inner = t.innerRadius ?? t.radius * 0.6;
      const outer = inner + (t.radius - inner) * scale;
      ctx.arc(t.x, t.y, outer, 0, TAU);
      ctx.arc(t.x, t.y, inner, 0, TAU, true);
      break;
    }
    case 'cone': {
      const arc = t.arc ?? Math.PI / 3;
      const r = t.radius * scale;
      ctx.moveTo(t.x, t.y);
      ctx.arc(t.x, t.y, r, t.angle - arc / 2, t.angle + arc / 2);
      ctx.closePath();
      break;
    }
    case 'line': {
      const len = (t.length ?? t.radius) * scale;
      const hw = (t.width ?? 40) * 0.5;
      const c = Math.cos(t.angle);
      const s = Math.sin(t.angle);
      const nx = -s * hw;
      const ny = c * hw;
      ctx.moveTo(t.x + nx, t.y + ny);
      ctx.lineTo(t.x + c * len + nx, t.y + s * len + ny);
      ctx.lineTo(t.x + c * len - nx, t.y + s * len - ny);
      ctx.lineTo(t.x - nx, t.y - ny);
      ctx.closePath();
      break;
    }
  }
}

export function drawTelegraphs(ctx: CanvasRenderingContext2D, list: TelegraphState[] | undefined, time: number): void {
  if (!list || list.length === 0) return;
  ctx.save();
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    const p = Math.max(0, Math.min(1, t.progress));
    const col = t.color || (t.danger ? '#f43f5e' : '#86efac');
    const urgent = p > 0.85;
    // 1) faint full-area fill
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = col;
    ctx.globalAlpha = t.danger ? 0.1 : 0.08;
    shapePath(ctx, t, 1);
    ctx.fill('evenodd');
    // 2) growing inner fill (radial for circle/ring/cone; length-wise for lines)
    ctx.globalAlpha = (t.danger ? 0.22 : 0.18) + 0.18 * p;
    shapePath(ctx, t, Math.max(0.02, p));
    ctx.fill('evenodd');
    // 3) outline: dashed while charging, solid + flashing when urgent
    ctx.lineWidth = urgent ? 3 : 2;
    ctx.strokeStyle = urgent && Math.floor(time * 18) % 2 === 0 ? '#ffffff' : col;
    ctx.globalAlpha = 0.55 + 0.4 * p;
    if (!urgent) {
      ctx.setLineDash(DASH);
      ctx.lineDashOffset = -time * 40;
    }
    shapePath(ctx, t, 1);
    ctx.stroke();
    if (!urgent) ctx.setLineDash(NO_DASH);
    // 4) impact-point crosshair for circles (+ earthquake fissure cracks)
    if (t.shape === 'circle' && t.style === 'earthquake') {
      const crackLen = t.radius * (0.28 + 0.68 * p);
      ctx.globalAlpha = 0.45 + 0.5 * p;
      ctx.strokeStyle = urgent ? '#fef08a' : '#fb923c';
      ctx.lineWidth = 2.4;
      for (let c = 0; c < 8; c++) {
        const ca = (c * TAU) / 8 + 0.2;
        const perp = ca + Math.PI * 0.5;
        const jag = (c % 2 === 0 ? 1 : -1) * 9;
        ctx.beginPath();
        ctx.moveTo(t.x, t.y);
        ctx.lineTo(
          t.x + Math.cos(ca) * (crackLen * 0.55) + Math.cos(perp) * jag,
          t.y + Math.sin(ca) * (crackLen * 0.55) + Math.sin(perp) * jag
        );
        ctx.lineTo(t.x + Math.cos(ca) * crackLen, t.y + Math.sin(ca) * crackLen);
        ctx.stroke();
      }
    }
    if (t.shape === 'circle' && t.radius > 30) {
      const k = 10 + 6 * (1 - p);
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(t.x - k, t.y);
      ctx.lineTo(t.x + k, t.y);
      ctx.moveTo(t.x, t.y - k);
      ctx.lineTo(t.x, t.y + k);
      ctx.stroke();
    }
  }
  ctx.restore();
}
