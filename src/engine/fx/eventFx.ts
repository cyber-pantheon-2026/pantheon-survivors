/**
 * eventFx.ts — banner-independent world VFX for run events (spec §4).
 *
 *   - EventObjectState (world.eventObjects): charge shrines, supply drops,
 *     and any other objective markers (generic fallback ring).
 *   - Event enemies by role: treasure runner (gold glow + coin sparkle trail),
 *     curse totem (obelisk with violet runes + pulsing curse aura), rift
 *     portal (swirling vortex gate).
 *   - Blood moon: drawn as a screen-space moon + crimson grade by frame.ts
 *     from world.tint.
 */
import type { EnemyEntity, EventObjectState } from '../../types/game';
import { getGlowSprite, getShadowSprite } from './canvasCache';
import { drawFourPointStar, drawRewardChest, getBeamSprite, resetWorldTransform, setLocalTransform } from '../renderer';

const TAU = Math.PI * 2;

export function drawEventObjects(ctx: CanvasRenderingContext2D, list: EventObjectState[] | undefined, time: number): void {
  if (!list || list.length === 0) return;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    switch (o.kind) {
      case 'charge_shrine':
        drawShrine(ctx, o, time);
        break;
      case 'supply_drop':
        drawSupplyDrop(ctx, o, time);
        break;
      default:
        drawGenericObjective(ctx, o, time);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function drawShrine(ctx: CanvasRenderingContext2D, o: EventObjectState, time: number): void {
  const R = o.radius;
  const col = o.color || '#fde68a';
  const p = Math.max(0, Math.min(1, o.progress));
  // ground circle
  ctx.fillStyle = col;
  ctx.globalAlpha = o.active ? 0.2 : 0.1;
  ctx.beginPath();
  ctx.ellipse(o.x, o.y, R, R * 0.6, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 4);
  ctx.setLineDash(o.active ? [] : [12, 8]);
  ctx.lineDashOffset = -time * 30;
  ctx.beginPath();
  ctx.ellipse(o.x, o.y, R, R * 0.6, 0, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  // charge arc
  ctx.lineWidth = 6;
  ctx.globalAlpha = 0.95;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(o.x, o.y, R * 0.92, R * 0.55, 0, -Math.PI / 2, -Math.PI / 2 + p * TAU);
  ctx.stroke();
  // obelisk
  ctx.fillStyle = '#2a1d3f';
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(o.x - 10, o.y + 4);
  ctx.lineTo(o.x - 6, o.y - 46);
  ctx.lineTo(o.x, o.y - 56);
  ctx.lineTo(o.x + 6, o.y - 46);
  ctx.lineTo(o.x + 10, o.y + 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = col;
  drawFourPointStar(ctx, o.x, o.y - 30, 6, 2, time * 2);
  ctx.fill();
  // light column grows with charge
  ctx.globalCompositeOperation = 'lighter';
  const bw = 20 + 50 * p;
  ctx.globalAlpha = (o.active ? 0.5 : 0.2) + 0.4 * p;
  ctx.drawImage(getBeamSprite(col), o.x - bw / 2, o.y - 420, bw, 420);
  // motes rising while charging
  if (o.active) {
    ctx.fillStyle = '#fff7d6';
    for (let k = 0; k < 10; k++) {
      const u = (time * 0.8 + k / 10) % 1;
      const a = k * 2.3;
      ctx.globalAlpha = 1 - u;
      ctx.fillRect(o.x + Math.cos(a) * R * 0.7 * (1 - u) - 1, o.y + Math.sin(a) * R * 0.4 * (1 - u) - u * 90 - 1, 2.5, 2.5);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function drawSupplyDrop(ctx: CanvasRenderingContext2D, o: EventObjectState, time: number): void {
  // progress = descent (0 = in the sky, 1 = landed)
  const p = Math.max(0, Math.min(1, o.progress));
  const col = o.color || '#7dd3fc';
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.45 + 0.15 * Math.sin(time * 5);
  ctx.drawImage(getBeamSprite(col), o.x - 26, o.y - 520, 52, 520);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  if (p < 1) {
    const sy = o.y - (1 - p) * 420;
    // parachute crate
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(o.x - 10, sy - 10);
    ctx.lineTo(o.x - 22, sy - 40);
    ctx.moveTo(o.x + 10, sy - 10);
    ctx.lineTo(o.x + 22, sy - 40);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(o.x, sy - 40, 26, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    drawRewardChest(ctx, o.x, sy, 'rare', time, o.id);
    const k = p;
    ctx.globalAlpha = 0.35 * k;
    ctx.drawImage(getShadowSprite(), o.x - 22 * k, o.y - 6 * k, 44 * k, 12 * k);
    ctx.globalAlpha = 1;
  } else {
    drawRewardChest(ctx, o.x, o.y, 'rare', time, o.id);
  }
}

function drawGenericObjective(ctx: CanvasRenderingContext2D, o: EventObjectState, time: number): void {
  const R = Math.max(24, o.radius);
  ctx.strokeStyle = o.color || '#f0abfc';
  ctx.lineWidth = 2.5;
  ctx.globalAlpha = 0.6 + 0.3 * Math.sin(time * 5 + o.id);
  ctx.beginPath();
  ctx.ellipse(o.x, o.y, R, R * 0.6, 0, 0, TAU);
  ctx.stroke();
  if (o.progress > 0) {
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(o.x, o.y, R * 0.85, R * 0.5, 0, -Math.PI / 2, -Math.PI / 2 + o.progress * TAU);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.35;
  ctx.drawImage(getGlowSprite(o.color || '#f0abfc', 0.2, 64), o.x - R, o.y - R * 0.6, R * 2, R * 1.2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ role enemies
export function drawRoleEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
  switch (e.role) {
    case 'treasure_runner':
      drawTreasureRunner(ctx, e, time);
      return;
    case 'curse_totem':
      drawCurseTotem(ctx, e, time);
      return;
    case 'rift_portal':
      drawRiftPortal(ctx, e, time);
      return;
  }
}

function hpBar(ctx: CanvasRenderingContext2D, e: EnemyEntity, color: string, yOff: number): void {
  const bw = Math.max(40, e.radius * 2);
  const ratio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
  ctx.fillStyle = 'rgba(15, 10, 28, 0.9)';
  ctx.fillRect(e.x - bw / 2 - 1, e.y + yOff - 1, bw + 2, 6);
  ctx.fillStyle = color;
  ctx.fillRect(e.x - bw / 2, e.y + yOff, bw * ratio, 4);
}

function drawTreasureRunner(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
  const r = e.radius;
  const hop = Math.abs(Math.sin(time * 12 + e.id)) * 6;
  ctx.globalAlpha = 0.5;
  ctx.drawImage(getShadowSprite(), e.x - r, e.y + r * 0.7 - 5, r * 2, 10);
  // golden aura + coin sparkle trail (behind, opposite of velocity)
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.6 + 0.2 * Math.sin(time * 8);
  const gr = r * 2.6;
  ctx.drawImage(getGlowSprite('#fbbf24', 0.2, 64), e.x - gr, e.y - gr - hop, gr * 2, gr * 2);
  const sp = Math.hypot(e.vx, e.vy) || 1;
  const bx = -e.vx / sp;
  const by = -e.vy / sp;
  ctx.fillStyle = '#fde68a';
  for (let k = 0; k < 8; k++) {
    const u = ((time * 3 + k / 8) % 1);
    ctx.globalAlpha = 1 - u;
    const px = e.x + bx * u * 70 + Math.sin(k * 7.7 + time * 9) * 6;
    const py = e.y + by * u * 70 + Math.cos(k * 3.1 + time * 7) * 6;
    drawFourPointStar(ctx, px, py, 4 * (1 - u) + 1, 1, time * 6 + k);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // loot sack critter
  const y = e.y - hop;
  ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#b45309';
  ctx.strokeStyle = '#1a0f24';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(e.x, y, r * 0.95, r * 0.85, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(e.x - r * 0.45, y - r * 0.7);
  ctx.lineTo(e.x, y - r * 1.25);
  ctx.lineTo(e.x + r * 0.45, y - r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(e.x - r * 0.3, y - r * 0.1, r * 0.13, 0, TAU);
  ctx.arc(e.x + r * 0.3, y - r * 0.1, r * 0.13, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#fde68a';
  drawFourPointStar(ctx, e.x, y + r * 0.35, r * 0.3, r * 0.1, 0);
  ctx.fill();
  hpBar(ctx, e, '#fbbf24', r + 8);
}

function drawCurseTotem(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
  const r = e.radius;
  // pulsing curse aura on the ground
  const pulse = (time * 0.8) % 1;
  ctx.strokeStyle = '#d946ef';
  ctx.lineWidth = 3 * (1 - pulse) + 1;
  ctx.globalAlpha = 0.7 * (1 - pulse);
  ctx.beginPath();
  ctx.ellipse(e.x, e.y + r * 0.6, r * (1.5 + pulse * 6), r * (0.8 + pulse * 3.2), 0, 0, TAU);
  ctx.stroke();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.55;
  const gr = r * 2.4;
  ctx.drawImage(getGlowSprite('#a21caf', 0.15, 64), e.x - gr, e.y - gr, gr * 2, gr * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.drawImage(getShadowSprite(), e.x - r * 1.2, e.y + r * 0.6, r * 2.4, r * 0.7);
  // obelisk body
  const h = r * 3;
  ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : '#1e1029';
  ctx.strokeStyle = '#f0abfc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(e.x - r * 0.7, e.y + r * 0.8);
  ctx.lineTo(e.x - r * 0.45, e.y - h + r);
  ctx.lineTo(e.x, e.y - h + r * 0.4);
  ctx.lineTo(e.x + r * 0.45, e.y - h + r);
  ctx.lineTo(e.x + r * 0.7, e.y + r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // glowing runes
  ctx.fillStyle = '#f0abfc';
  for (let k = 0; k < 3; k++) {
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 4 + k * 1.7);
    drawFourPointStar(ctx, e.x, e.y - k * r * 0.7, r * 0.22, r * 0.07, time + k);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  hpBar(ctx, e, '#d946ef', r + 10);
}

function drawRiftPortal(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
  const r = e.radius * 1.3;
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.8;
  ctx.drawImage(getGlowSprite('#05010d', 0.5, 128), e.x - r, e.y - r * 1.3, r * 2, r * 2.6);
  ctx.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 3; k++) {
    setLocalTransform(ctx, e.x, e.y, time * (1.5 + k * 0.7) * (k % 2 ? -1 : 1), 1, 1.3);
    ctx.strokeStyle = k === 1 ? '#22d3ee' : '#c084fc';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.55 + k * 0.2), 0, Math.PI * 1.4);
    ctx.stroke();
    resetWorldTransform(ctx);
  }
  ctx.globalAlpha = e.hitFlash > 0 ? 1 : 0.6;
  const gr = r * 0.9;
  ctx.drawImage(getGlowSprite(e.hitFlash > 0 ? '#ffffff' : '#a855f7', 0.2, 64), e.x - gr, e.y - gr * 1.3, gr * 2, gr * 2.6);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  hpBar(ctx, e, '#a855f7', r * 1.4 + 6);
}
