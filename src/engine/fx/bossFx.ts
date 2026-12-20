/**
 * bossFx.ts — bespoke-looking mid/final bosses built from the base enemy
 * body + a per-visual decoration set (36 visual keys from data/bosses.ts
 * BOSS_VISUALS map onto ~12 decoration families so every boss has a distinct
 * silhouette), phase colours, enrage flames, phase-change flash and a
 * world-space HP bar with phase pips. Bosses are few, so they are drawn as
 * vectors every frame at full quality.
 */
import type { EnemyEntity } from '../../types/game';
import { BOSS_VISUALS } from '../../data/bosses';
import { getGlowSprite, getShadowSprite } from './canvasCache';
import { drawBossPresence } from './aura';
import { drawEnemyBody, drawFourPointStar } from '../renderer';

const TAU = Math.PI * 2;

type Deco =
  | 'wings'
  | 'crown'
  | 'tentacles'
  | 'rings'
  | 'eye'
  | 'gears'
  | 'pixels'
  | 'claws'
  | 'spikes'
  | 'orbs'
  | 'halo'
  | 'shards'
  | 'scales'
  | 'void';

const VISUAL_DECOS: Record<string, Deco[]> = {
  // stage 1 — cathedral
  gargoyle: ['wings', 'spikes'],
  glass_weaver: ['shards', 'orbs'],
  choir: ['halo', 'orbs'],
  reliquary_knight: ['crown', 'spikes'],
  bellkeeper: ['rings', 'crown'],
  organ_colossus: ['spikes', 'gears'],
  archangel: ['wings', 'halo'],
  // stage 2 — arcade
  arcade_cabinet: ['pixels', 'gears'],
  claw_machine: ['claws', 'pixels'],
  dj_drone: ['rings', 'orbs'],
  neon_racer: ['shards', 'pixels'],
  pixel_ghost: ['pixels', 'eye'],
  mainframe: ['gears', 'eye'],
  // stage 3 — abyss
  angler: ['eye', 'tentacles'],
  coral_crab: ['claws', 'spikes'],
  eel: ['tentacles', 'orbs'],
  kraken: ['tentacles', 'eye'],
  leviathan: ['tentacles', 'scales'],
  hunter: ['claws', 'eye'],
  // stage 4 — lunar
  rabbit_mech: ['gears', 'orbs'],
  satellite: ['rings', 'gears'],
  regolith_phantom: ['void', 'shards'],
  meteor_harvester: ['claws', 'orbs'],
  chrono_clock: ['gears', 'rings'],
  eclipse: ['void', 'halo'],
  // stage 5 — throne
  sentinel: ['spikes', 'eye'],
  scales: ['scales', 'halo'],
  arbiter: ['crown', 'wings'],
  warden: ['spikes', 'rings'],
  oracle_eye: ['eye', 'halo'],
  sovereign: ['wings', 'crown'],
  // stage 6 — rift
  binary_star: ['orbs', 'rings'],
  rift_walker: ['void', 'shards'],
  ring_colossus: ['rings', 'spikes'],
  devourer: ['void', 'tentacles'],
  singularity: ['void', 'rings'],
};

const PHASE_COLORS = ['#fbbf24', '#fb923c', '#f43f5e', '#c026d3'];

export function bossVisualOf(e: EnemyEntity): string | undefined {
  return e.bossId ? BOSS_VISUALS[e.bossId] : undefined;
}

/** True if this enemy should take the boss draw path. */
export function isBossEntity(e: EnemyEntity): boolean {
  return !!e.bossKind || !!e.archetype.isBoss || !!e.archetype.isMiniBoss;
}

export function drawBoss(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number, squashX = 1, squashY = 1): void {
  squashX = squashX > 1.6 ? 1.6 : squashX < 0.55 ? 0.55 : squashX || 1;
  squashY = squashY > 1.6 ? 1.6 : squashY < 0.55 ? 0.55 : squashY || 1;
  const final = e.bossKind === 'final' || (!e.bossKind && !!e.archetype.isBoss);
  const r = e.radius;
  const phase = Math.max(1, e.phase ?? 1);
  const phaseCol = PHASE_COLORS[Math.min(PHASE_COLORS.length - 1, phase - 1)];
  const decos = VISUAL_DECOS[bossVisualOf(e) ?? ''] ?? (final ? (['wings', 'crown'] as Deco[]) : (['spikes'] as Deco[]));
  const main = e.archetype.color;
  const core = e.archetype.coreColor;
  const seed = e.id * 0.37;

  // ---- ground: presence ring + phase glow + shadow
  drawBossPresence(ctx, e.x, e.y, r, final, time);
  const sw = r * 2.2;
  const sh = r * 0.8;
  ctx.drawImage(getShadowSprite(), e.x - sw * 0.5, e.y + r * 0.82 - sh * 0.5, sw, sh);
  ctx.globalCompositeOperation = 'lighter';
  const gr = r * (final ? 3.2 : 2.5) * (1 + 0.06 * Math.sin(time * 3));
  ctx.globalAlpha = final ? 0.55 : 0.4;
  ctx.drawImage(getGlowSprite(e.enraged ? '#ef4444' : phaseCol, 0.12, 128), e.x - gr, e.y - gr, gr * 2, gr * 2);
  if (final) {
    // dark corona
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.35;
    const cr = r * 2.1;
    ctx.drawImage(getGlowSprite('#0b0418', 0.4, 128), e.x - cr, e.y - cr, cr * 2, cr * 2);
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(e.x, e.y + r * 0.8);
  ctx.scale(squashX * (e.facingX < 0 ? -1 : 1), squashY);
  ctx.translate(0, -r * 0.8);

  // ---- back decorations
  for (let i = 0; i < decos.length; i++) drawDeco(ctx, decos[i], 'back', r, main, core, phaseCol, time, seed, final);

  // ---- body (never white-flash bosses on hit; keep elastic squashX/squashY feedback & crisp art!)
  const shape = e.archetype.shape;
  drawEnemyBody(ctx, shape, r * 0.82, main, core, time * 5 + seed);

  // ---- front decorations
  for (let i = 0; i < decos.length; i++) drawDeco(ctx, decos[i], 'front', r, main, core, phaseCol, time, seed, final);

  // ---- phase change flash (white overdraw + ring)
  const pf = e.phaseFlash ?? 0;
  if (pf > 0.01) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, pf);
    drawEnemyBody(ctx, shape, r * 0.82, '#ffffff', '#ffffff', time * 5 + seed);
    ctx.globalAlpha = pf * 0.8;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4 * pf + 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * (1.2 + (1 - pf) * 1.8), 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // ---- enrage flames (additive glow tongues licking upward)
  if (e.enraged) {
    ctx.globalCompositeOperation = 'lighter';
    const flame = getGlowSprite('#f97316', 0.2, 64);
    for (let k = 0; k < 7; k++) {
      const u = (time * 1.6 + k / 7) % 1;
      const a = k * 0.9 + seed;
      const fx = e.x + Math.cos(a) * r * 0.75;
      const fy = e.y + Math.sin(a) * r * 0.45 - u * r * 1.3;
      const fs = r * 0.55 * (1 - u);
      ctx.globalAlpha = 0.7 * (1 - u);
      ctx.drawImage(flame, fx - fs, fy - fs, fs * 2, fs * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // ---- world HP bar with phase pips
  const bw = r * (final ? 2.6 : 2.1);
  const bh = final ? 7 : 5;
  const bx = e.x - bw * 0.5;
  const by = e.y + r + 12;
  const ratio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
  ctx.fillStyle = 'rgba(15, 10, 28, 0.9)';
  ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
  ctx.fillStyle = final ? '#f43f5e' : '#fbbf24';
  ctx.fillRect(bx, by, bw * ratio, bh);
  const pc = e.phaseCount ?? 1;
  if (pc > 1) {
    ctx.fillStyle = '#0b0614';
    for (let k = 1; k < pc; k++) ctx.fillRect(bx + (bw * k) / pc - 1, by - 2, 2, bh + 4);
  }
}

function drawDeco(
  ctx: CanvasRenderingContext2D,
  d: Deco,
  layer: 'back' | 'front',
  r: number,
  main: string,
  core: string,
  phaseCol: string,
  time: number,
  seed: number,
  final: boolean
): void {
  switch (d) {
    case 'wings': {
      if (layer !== 'back') return;
      const flap = Math.sin(time * 3.2 + seed) * 0.18;
      const span = r * (final ? 2.1 : 1.7);
      ctx.fillStyle = core;
      ctx.strokeStyle = '#1a0f24';
      ctx.lineWidth = 2;
      for (let s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.scale(s, 1);
        ctx.rotate(-flap);
        for (let f = 0; f < 3; f++) {
          ctx.globalAlpha = 0.9 - f * 0.18;
          ctx.beginPath();
          ctx.moveTo(r * 0.2, -r * 0.2);
          ctx.quadraticCurveTo(span * 0.6, -r * (1.3 - f * 0.25), span * (1 - f * 0.12), -r * (0.6 - f * 0.45));
          ctx.quadraticCurveTo(span * 0.5, r * (0.05 + f * 0.2), r * 0.25, r * 0.25);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      return;
    }
    case 'crown': {
      if (layer !== 'front') return;
      const y0 = -r * 1.05 + Math.sin(time * 2.4) * 2;
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, y0);
      for (let k = 0; k <= 4; k++) {
        const x = -r * 0.5 + (k * r) / 4;
        ctx.lineTo(x, y0 - (k % 2 === 0 ? r * 0.45 : r * 0.22));
        if (k < 4) ctx.lineTo(x + r / 8, y0 - r * 0.12);
      }
      ctx.lineTo(r * 0.5, y0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = phaseCol;
      ctx.beginPath();
      ctx.arc(0, y0 - r * 0.15, r * 0.08, 0, TAU);
      ctx.fill();
      return;
    }
    case 'tentacles': {
      if (layer !== 'back') return;
      ctx.strokeStyle = main;
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const a0 = Math.PI * 0.15 + (k / 5) * Math.PI * 0.7;
        const bx = Math.cos(a0) * r * 0.6;
        const by = Math.sin(a0) * r * 0.6;
        const wave = Math.sin(time * 3 + k * 1.3 + seed);
        ctx.lineWidth = r * 0.16;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx * 1.8 + wave * r * 0.3, by * 1.6 + r * 0.4, bx * 2.3 + wave * r * 0.5, by * 2.2 + r * 0.6);
        ctx.stroke();
        ctx.strokeStyle = core;
        ctx.lineWidth = r * 0.05;
        ctx.stroke();
        ctx.strokeStyle = main;
      }
      return;
    }
    case 'rings': {
      ctx.strokeStyle = phaseCol;
      ctx.lineWidth = 2.5;
      const tilt = 0.35;
      const a = time * 1.2 + seed;
      ctx.save();
      ctx.rotate(Math.sin(a * 0.5) * 0.3);
      ctx.beginPath();
      if (layer === 'back') ctx.ellipse(0, 0, r * 1.55, r * 1.55 * tilt, 0, Math.PI, TAU);
      else ctx.ellipse(0, 0, r * 1.55, r * 1.55 * tilt, 0, 0, Math.PI);
      ctx.stroke();
      // orbiting bead
      const bx = Math.cos(a * 2) * r * 1.55;
      const by = Math.sin(a * 2) * r * 1.55 * tilt;
      if ((Math.sin(a * 2) > 0) === (layer === 'front')) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(bx, by, r * 0.1, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    case 'eye': {
      if (layer !== 'front') return;
      const blink = Math.sin(time * 0.9 + seed) > 0.97 ? 0.15 : 1;
      ctx.fillStyle = '#fff7ed';
      ctx.strokeStyle = '#1a0f24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.05, r * 0.42, r * 0.28 * blink, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = phaseCol;
      ctx.beginPath();
      ctx.arc(Math.sin(time * 1.3) * r * 0.12, -r * 0.05, r * 0.16 * blink, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#0b0614';
      ctx.beginPath();
      ctx.arc(Math.sin(time * 1.3) * r * 0.12, -r * 0.05, r * 0.07 * blink, 0, TAU);
      ctx.fill();
      return;
    }
    case 'gears': {
      if (layer !== 'back') return;
      for (let s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.translate(s * r * 0.95, -r * 0.45);
        ctx.rotate(time * 1.5 * s);
        ctx.fillStyle = '#94a3b8';
        ctx.strokeStyle = '#1a0f24';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = 0; k < 16; k++) {
          const rr = k % 2 === 0 ? r * 0.42 : r * 0.32;
          const a = (k / 16) * TAU;
          if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = phaseCol;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.12, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      return;
    }
    case 'pixels': {
      if (layer !== 'front') return;
      const cols = ['#22d3ee', '#f472b6', '#a3e635', '#facc15'];
      for (let k = 0; k < 10; k++) {
        const a = k * 0.63 + time * 0.8;
        const d = r * (1.15 + 0.25 * Math.sin(time * 2 + k));
        const s = r * 0.14;
        ctx.fillStyle = cols[k % 4];
        ctx.globalAlpha = 0.85;
        ctx.fillRect(Math.cos(a) * d - s / 2, Math.sin(a) * d * 0.8 - s / 2, s, s);
      }
      ctx.globalAlpha = 1;
      return;
    }
    case 'claws': {
      if (layer !== 'back') return;
      const snap = Math.max(0, Math.sin(time * 2.2 + seed)) * 0.5;
      ctx.fillStyle = main;
      ctx.strokeStyle = core;
      ctx.lineWidth = 2;
      for (let s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.translate(s * r * 1.05, r * 0.15);
        ctx.scale(s, 1);
        for (let j = -1; j <= 1; j += 2) {
          ctx.save();
          ctx.rotate(j * (0.25 + snap));
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(r * 0.5, -r * 0.15 * j, r * 0.75, -r * 0.05 * j);
          ctx.lineTo(r * 0.3, r * 0.05 * j);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }
      return;
    }
    case 'spikes': {
      if (layer !== 'back') return;
      ctx.fillStyle = core;
      ctx.strokeStyle = '#1a0f24';
      ctx.lineWidth = 1.5;
      const n = 9;
      for (let k = 0; k < n; k++) {
        const a = -Math.PI + (k / (n - 1)) * Math.PI;
        const len = r * (1.35 + 0.15 * Math.sin(time * 4 + k));
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - 0.12) * r * 0.7, Math.sin(a - 0.12) * r * 0.7);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.lineTo(Math.cos(a + 0.12) * r * 0.7, Math.sin(a + 0.12) * r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      return;
    }
    case 'orbs': {
      const n = final ? 6 : 4;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU + time * 1.4 + seed;
        const front = Math.sin(a) > 0;
        if (front !== (layer === 'front')) continue;
        const ox = Math.cos(a) * r * 1.45;
        const oy = Math.sin(a) * r * 0.55 - r * 0.2;
        const gs = r * 0.45;
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(getGlowSprite(phaseCol, 0.25, 64), ox - gs, oy - gs, gs * 2, gs * 2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ox, oy, r * 0.09, 0, TAU);
        ctx.fill();
      }
      return;
    }
    case 'halo': {
      if (layer !== 'back') return;
      ctx.save();
      ctx.translate(0, -r * 0.3);
      ctx.rotate(time * 0.4);
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.35, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU;
        drawFourPointStar(ctx, Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35, r * 0.13, r * 0.04, a);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      return;
    }
    case 'shards': {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + time * 0.9 + seed;
        const front = Math.sin(a) > 0;
        if (front !== (layer === 'front')) continue;
        const ox = Math.cos(a) * r * 1.4;
        const oy = Math.sin(a) * r * 0.6 - r * 0.1;
        ctx.save();
        ctx.translate(ox, oy);
        ctx.rotate(a * 2);
        ctx.fillStyle = k % 2 ? core : phaseCol;
        ctx.strokeStyle = '#1a0f24';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.3);
        ctx.lineTo(r * 0.12, 0);
        ctx.lineTo(0, r * 0.3);
        ctx.lineTo(-r * 0.12, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      return;
    }
    case 'scales': {
      if (layer !== 'front') return;
      const tilt = Math.sin(time * 1.1 + seed) * 0.25;
      ctx.save();
      ctx.translate(0, -r * 1.1);
      ctx.rotate(tilt);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, 0);
      ctx.lineTo(r * 0.9, 0);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      for (let s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.arc(s * r * 0.9, r * 0.3, r * 0.22, 0, Math.PI);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(s * r * 0.9, 0);
        ctx.lineTo(s * r * 0.9, r * 0.3);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    case 'void': {
      if (layer !== 'back') return;
      ctx.globalAlpha = 0.75;
      const vr = r * (1.5 + 0.1 * Math.sin(time * 2));
      ctx.drawImage(getGlowSprite('#05010d', 0.5, 128), -vr, -vr, vr * 2, vr * 2);
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = phaseCol;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.25, time * 2, time * 2 + Math.PI * 1.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.05, -time * 2.6, -time * 2.6 + Math.PI);
      ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      return;
    }
  }
}
