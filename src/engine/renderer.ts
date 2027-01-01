/**
 * renderer.ts — entity drawing for Pantheon Survivors (Canvas2D).
 *
 * Performance model (see fx/quality.ts for the budget knobs):
 *   - Horde enemies are BAKED: each (archetype, size, anim frame, facing) is
 *     rendered once into an outlined offscreen canvas and blitted with a
 *     single drawImage — no per-enemy save/restore, paths or gradients.
 *   - Pickups, projectile glows and enemy bullets are baked per colour.
 *   - Rotated sprites use a manual setTransform against the frame's base
 *     matrix instead of save/rotate/restore.
 *   - No per-frame gradients, shadowBlur, filters or string building on the
 *     hot path; culling against the view bounds everywhere.
 *
 * Entity types live in ../types/game.ts (owned by the engine) and are
 * re-exported here for backwards compatibility.
 */
import type {
  EffectEntity,
  EngineWorldState,
  EnemyArchetypeDef,
  EnemyEntity,
  EnemyProjectileEntity,
  OrbitalEntity,
  PickupEntity,
  PlayerRenderState,
  ProjectileEntity,
  RemotePlayerRenderState,
  StageTheme,
} from '../types/game';
import { directionFromVector, getSprite8Image, isSprite8Ready } from '../data/sprites8';
import {
  clearCanvasCaches,
  ctx2d,
  getGlowSprite,
  getKeyedSprite,
  getOutlined,
  getShadowSprite,
  getSilhouette,
  hash2D,
  makeCanvas,
  registerCanvasCacheClearer,
  rgba,
} from './fx/canvasCache';
import {
  drawSanctuaryAuraFx,
  getCustomVfxImage,
  getSoftMagicCircle,
  type VfxAssetKey,
} from './fx/aura';
import { renderQuality } from './fx/quality';

export { clearCanvasCaches };

export type {
  EffectEntity,
  EffectKind,
  EnemyEntity,
  EnemyProjectileEntity,
  OrbitalEntity,
  PickupEntity,
  PickupKind,
  PlayerProjectileKind,
  PlayerRenderState,
  ProjectileEntity,
} from '../types/game';

/** Legacy particle shape (particles are now pooled in fx/particles.ts). */
export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'star' | 'ring' | 'spark';
}

/** Legacy damage number (numbers are now pooled in fx/damageNumbers.ts). */
export interface DamageNumberEntity {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface VirtualJoystickState {
  active: boolean;
  originX: number;
  originY: number;
  currX: number;
  currY: number;
  maxRadius: number;
}

export interface SanctuaryAuraState {
  active: boolean;
  radius: number;
  pulsePhase: number;
  color: string;
  accent: string;
}

export interface RenderFrameState {
  width: number;
  height: number;
  time: number;
  cameraX: number;
  cameraY: number;
  cameraZoom?: number;
  shakeX: number;
  shakeY: number;
  theme: StageTheme;
  player: PlayerRenderState;
  enemies: EnemyEntity[];
  orbitals: OrbitalEntity[];
  projectiles: ProjectileEntity[];
  enemyProjectiles: EnemyProjectileEntity[];
  effects: EffectEntity[];
  pickups: PickupEntity[];
  /** @deprecated particles are pooled in FxDirector.particles */
  particles?: ParticleEntity[];
  /** @deprecated damage numbers are pooled in FxDirector.damage */
  damageNumbers?: DamageNumberEntity[];
  joystick: VirtualJoystickState;
  sanctuaryAura: SanctuaryAuraState;
  screenFlash: { color: string; alpha: number };
  /** directional hit indicator around player pointing toward attacker */
  damageIndicator?: { angle: number; alpha: number } | null;
  /** active RTX 4090Ti Overclock buff remaining seconds (>0 = emerald rotating player ring) */
  overclockTimer?: number;
  /** connected co-op teammates (empty/undefined in solo) */
  remotePlayers?: RemotePlayerRenderState[];
  /** local player downed state in co-op (auto-revive countdown + teammate revive progress) */
  localDowned?: { active: boolean; remainSec: number; reviveProgress: number } | null;
  /** campaign / hazard / event / boss state published by the engine */
  world?: EngineWorldState;
  /** optional live entity counts (if the engine uses pooled arrays with a live length) */
  enemyCount?: number;
  projectileCount?: number;
  enemyProjectileCount?: number;
  pickupCount?: number;
  effectCount?: number;
}

export interface ViewBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- transform helpers
// Base matrix of the current world pass (DPR * camera). Captured once per
// frame by beginWorldTransform(); rotated blits compose against it manually.
let bA = 1;
let bB = 0;
let bC = 0;
let bD = 1;
let bE = 0;
let bF = 0;

/** Capture the current transform as the world base (call after camera translate). */
export function beginWorldTransform(ctx: CanvasRenderingContext2D): void {
  const m = ctx.getTransform();
  bA = m.a;
  bB = m.b;
  bC = m.c;
  bD = m.d;
  bE = m.e;
  bF = m.f;
}

/** Restore the captured world base transform. */
export function resetWorldTransform(ctx: CanvasRenderingContext2D): void {
  ctx.setTransform(bA, bB, bC, bD, bE, bF);
}

/**
 * Set transform = base * translate(x,y) * rotate(angle) * scale(sx,sy) without
 * save/restore. Caller must call resetWorldTransform() when done.
 */
export function setLocalTransform(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  sx = 1,
  sy = 1
): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const la = c * sx;
  const lb = s * sx;
  const lc = -s * sy;
  const ld = c * sy;
  ctx.setTransform(
    bA * la + bC * lb,
    bB * la + bD * lb,
    bA * lc + bC * ld,
    bB * lc + bD * ld,
    bA * x + bC * y + bE,
    bB * x + bD * y + bF
  );
}

/** Blit `img` centred at (x,y) rotated by angle. */
export function drawRotated(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  x: number,
  y: number,
  angle: number,
  w: number,
  h: number
): void {
  setLocalTransform(ctx, x, y, angle);
  ctx.drawImage(img, -w * 0.5, -h * 0.5, w, h);
  resetWorldTransform(ctx);
}

export function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rotation: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotation + (i * Math.PI) / 4;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// ---------------------------------------------------------------- sanctuary (delegates to outline-free soft arcane FX)
export function drawSanctuaryAura(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  drawSanctuaryAuraFx(ctx, state.sanctuaryAura, state.player.x, state.player.y, state.time);
}

function isFusionGlowColors2D(color?: string, accent?: string): boolean {
  const isWarm = (hex?: string): boolean => {
    if (!hex) return false;
    const c = hex.trim().toLowerCase();
    return (
      c === '#fde68a' ||
      c === '#fbbf24' ||
      c === '#fef08a' ||
      c === '#ffd700' ||
      c === '#f7dfa4' ||
      c === '#f43f5e' ||
      c === '#fb7185' ||
      c === '#fda4af' ||
      c === '#ec4899' ||
      c === '#f472b6' ||
      c === '#e879f9' ||
      c === '#ff6ec7' ||
      c === '#fb923c' ||
      c === '#f59e0b'
    );
  };
  return isWarm(color) && isWarm(accent);
}

// ---------------------------------------------------------------- architectural landmarks (Canvas2D fallback)
const LANDMARK_CELL = 440;
const LANDMARK_PLAZA_RADIUS_SQ = 260 * 260;

const LANDMARK_2D_STYLE: Record<
  StageTheme['tileStyle'],
  { body: string; light: string; trim: string; glow: string }
> = {
  cathedral: { body: '#2f2640', light: '#54466b', trim: '#dfc07b', glow: '#fbbf24' },
  circuit: { body: '#172238', light: '#2f456b', trim: '#38bdf8', glow: '#22d3ee' },
  abyss: { body: '#13303d', light: '#285869', trim: '#2dd4bf', glow: '#2dd4bf' },
  lunar: { body: '#2d2b4a', light: '#54507d', trim: '#e2e8f0', glow: '#fde68a' },
  throne: { body: '#3e2b45', light: '#705878', trim: '#fbbf24', glow: '#fb923c' },
  rift: { body: '#23153b', light: '#4b2f78', trim: '#c084fc', glow: '#e879f9' },
};

/**
 * Lightweight deterministic Canvas2D architectural landmarks mirrored on the
 * same 440px world chunk grid as PixiStageRenderer (leaving clean 260px plazas
 * around world origin and Merchant Shrine).
 */
export function drawMapLandmarks(
  ctx: CanvasRenderingContext2D,
  state: RenderFrameState,
  pass: 'back' | 'front' = 'back'
): void {
  const halfW = state.width * 0.5;
  const halfH = state.height * 0.5;
  const camX = state.cameraX + state.shakeX;
  const camY = state.cameraY + state.shakeY;
  const minX = camX - halfW - 140;
  const maxX = camX + halfW + 140;
  const minY = camY - halfH - 140;
  const maxY = camY + halfH + 140;
  const px = state.player.x;
  const pFeetY = state.player.y + 28;

  const c0 = Math.floor((minX - 160) / LANDMARK_CELL);
  const c1 = Math.floor((maxX + 160) / LANDMARK_CELL);
  const r0 = Math.floor((minY - 160) / LANDMARK_CELL);
  const r1 = Math.floor((maxY + 160) / LANDMARK_CELL);

  const pal = LANDMARK_2D_STYLE[state.theme.tileStyle] ?? LANDMARK_2D_STYLE.cathedral;
  const shrine = state.world?.merchantShrine;
  const hasShrine = !!shrine;
  const sx = shrine?.x ?? 0;
  const sy = shrine?.y ?? 0;
  const shadow = getShadowSprite();
  const time = state.time;

  ctx.save();
  for (let cy = r0; cy <= r1; cy++) {
    for (let cx = c0; cx <= c1; cx++) {
      if (hash2D(cx, cy) > 0.72) continue;

      const h1 = hash2D(cx * 37 + 101, cy * 13 + 53);
      const h2 = hash2D(cx * 17 - 89, cy * 41 + 29);
      const wx = (cx + 0.16 + h1 * 0.68) * LANDMARK_CELL;
      const wy = (cy + 0.16 + h2 * 0.68) * LANDMARK_CELL;

      if (wx * wx + wy * wy < LANDMARK_PLAZA_RADIUS_SQ) continue;
      if (hasShrine) {
        const dx = wx - sx;
        const dy = wy - sy;
        if (dx * dx + dy * dy < LANDMARK_PLAZA_RADIUS_SQ) continue;
      }
      if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;

      const hKind = hash2D(cx * 53 + 11, cy * 29 - 67);
      const sc = 0.92 + 0.18 * hash2D(cx + 313, cy - 197);

      if (hKind >= 0.85) {
        if (pass === 'front') continue;
        // Mosaic floor inlay
        const R = 50 * sc;
        ctx.globalAlpha = 0.36;
        ctx.fillStyle = pal.body;
        ctx.strokeStyle = pal.trim;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(wx, wy, R, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.globalAlpha = 0.45;
        drawFourPointStar(ctx, wx, wy, R * 0.48, R * 0.18, 0);
        ctx.stroke();
        continue;
      }

      const baseOffsetY = hKind < 0.72 ? 38 : 18;
      const halfWEst = hKind < 0.58 && hKind >= 0.44 ? 60 : 42;
      const inFrontOfPlayer =
        wy + baseOffsetY * sc > pFeetY &&
        Math.abs(px - wx) <= halfWEst * sc + 26 &&
        pFeetY >= wy - 56 * sc - 18;
      if (pass === 'back' && inFrontOfPlayer) continue;
      if (pass === 'front' && !inFrontOfPlayer) continue;

      // Subtle contact shadow for standing landmarks
      if (pass === 'back') {
        ctx.globalAlpha = 0.35;
        ctx.drawImage(shadow, wx - 28 * sc, wy + 22 * sc, 56 * sc, 18 * sc);
      }

      ctx.globalAlpha = pass === 'front' ? 0.8 : 0.86;
      ctx.strokeStyle = '#120a1c';
      ctx.lineWidth = 1.8;

      if (hKind < 0.24) {
        // Pillar
        ctx.fillStyle = pal.body;
        ctx.fillRect(wx - 12 * sc, wy - 30 * sc, 24 * sc, 54 * sc);
        ctx.strokeRect(wx - 12 * sc, wy - 30 * sc, 24 * sc, 54 * sc);
        ctx.fillStyle = pal.light;
        ctx.fillRect(wx - 17 * sc, wy - 35 * sc, 34 * sc, 8 * sc);
        ctx.fillStyle = pal.trim;
        ctx.fillRect(wx - 14 * sc, wy - 31 * sc, 28 * sc, 3 * sc);
        ctx.fillRect(wx - 16 * sc, wy + 20 * sc, 32 * sc, 6 * sc);
      } else if (hKind < 0.44) {
        // Lantern with warm soft additive glow
        ctx.fillStyle = pal.body;
        ctx.fillRect(wx - 4 * sc, wy - 14 * sc, 8 * sc, 42 * sc);
        ctx.fillStyle = pal.trim;
        ctx.fillRect(wx - 11 * sc, wy + 24 * sc, 22 * sc, 6 * sc);
        ctx.fillStyle = pal.glow;
        ctx.beginPath();
        ctx.arc(wx, wy - 20 * sc, 8.5 * sc, 0, TAU);
        ctx.fill();
        ctx.stroke();

        const flick = 0.88 + 0.12 * Math.sin(time * 4.2 + cx * 3.1 + cy * 5.7);
        const gr = 86 * sc * flick;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.28 * flick;
        ctx.drawImage(getGlowSprite(pal.glow, 0.2, 64), wx - gr, wy - 20 * sc - gr, gr * 2, gr * 2);
        ctx.globalCompositeOperation = 'source-over';
      } else if (hKind < 0.58) {
        // Arch
        ctx.fillStyle = pal.body;
        ctx.fillRect(wx - 42 * sc, wy - 14 * sc, 18 * sc, 46 * sc);
        ctx.fillRect(wx + 24 * sc, wy - 14 * sc, 18 * sc, 46 * sc);
        ctx.strokeStyle = pal.light;
        ctx.lineWidth = 10 * sc;
        ctx.beginPath();
        ctx.arc(wx, wy - 12 * sc, 33 * sc, Math.PI, 0);
        ctx.stroke();
        ctx.strokeStyle = pal.trim;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(wx, wy - 12 * sc, 33 * sc, Math.PI, 0);
        ctx.stroke();
      } else if (hKind < 0.72) {
        // Statue
        ctx.fillStyle = pal.body;
        ctx.fillRect(wx - 20 * sc, wy + 10 * sc, 40 * sc, 22 * sc);
        ctx.strokeRect(wx - 20 * sc, wy + 10 * sc, 40 * sc, 22 * sc);
        ctx.fillStyle = pal.light;
        ctx.beginPath();
        ctx.moveTo(wx - 12 * sc, wy + 10 * sc);
        ctx.lineTo(wx, wy - 32 * sc);
        ctx.lineTo(wx + 12 * sc, wy + 10 * sc);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = pal.trim;
        drawFourPointStar(ctx, wx, wy - 36 * sc, 7 * sc, 2.5 * sc, 0);
        ctx.fill();
      } else {
        // Bench
        ctx.fillStyle = pal.body;
        ctx.fillRect(wx - 32 * sc, wy - 12 * sc, 64 * sc, 12 * sc);
        ctx.fillStyle = pal.light;
        ctx.fillRect(wx - 36 * sc, wy, 72 * sc, 9 * sc);
        ctx.strokeRect(wx - 36 * sc, wy, 72 * sc, 9 * sc);
        ctx.fillStyle = pal.trim;
        ctx.fillRect(wx - 36 * sc, wy - 8 * sc, 5 * sc, 18 * sc);
        ctx.fillRect(wx + 31 * sc, wy - 8 * sc, 5 * sc, 18 * sc);
      }
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- ground effects
const scratchMeteorZones: EffectEntity[] = [];

export function drawGroundEffects(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  drawMapLandmarks(ctx, state);
  const { effects, time } = state;
  const n = state.effectCount ?? effects.length;
  let mzCount = 0;

  // Pass 1: collect meteor zones so we toggle globalCompositeOperation at most once
  for (let i = 0; i < n; i++) {
    const ef = effects[i];
    if (ef.kind === 'meteor_zone') {
      scratchMeteorZones[mzCount++] = ef;
    }
  }

  if (mzCount > 0) {
    const glow = getGlowSprite('#f59e0b', 0.2, 128);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < mzCount; i++) {
      const ef = scratchMeteorZones[i];
      const progress = 1 - ef.life / ef.maxLife;
      const fade = Math.min(1, ef.life / 0.5, progress * 5 + 0.2);
      const r = ef.radius;
      ctx.globalAlpha = fade * 0.24;
      ctx.drawImage(glow, ef.x - r, ef.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  // Pass 2: outline-free additive ground magic circles, novas, vortexes & ember butterflies
  const starlightImg = getCustomVfxImage('aura_starlight_circle');
  const frostImg = getCustomVfxImage('aura_frost_nova');
  const crimsonImg = getCustomVfxImage('aura_crimson_storm');

  for (let i = 0; i < n; i++) {
    const ef = effects[i];
    const progress = 1 - ef.life / Math.max(0.001, ef.maxLife);

    if (ef.kind === 'meteor_zone') {
      const fade = Math.min(1, ef.life / 0.5, progress * 5 + 0.2);
      const r = ef.radius;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(ef.x, ef.y);
      ctx.rotate(time * 0.8 + ef.id);
      ctx.globalAlpha = fade * (0.28 + 0.06 * Math.sin(time * 6 + ef.id));
      if (crimsonImg) {
        ctx.drawImage(crimsonImg, -r, -r, r * 2, r * 2);
      } else {
        const ring = getSoftMagicCircle(r, ef.accentColor || '#fbbf24', 12);
        ctx.drawImage(ring, -ring.width * 0.5, -ring.height * 0.5);
      }
      ctx.restore();
      // fluttering ember butterflies
      ctx.fillStyle = '#fef08a';
      ctx.globalAlpha = fade;
      for (let b = 0; b < 3; b++) {
        const a = time * 2.4 + b * 2.1 + ef.id;
        const dist = r * (0.3 + 0.35 * Math.sin(time * 3 + b));
        const bx = ef.x + Math.cos(a) * dist;
        const by = ef.y + Math.sin(a) * dist;
        const wing = 4 + Math.abs(Math.sin(time * 12 + b)) * 3;
        ctx.beginPath();
        ctx.ellipse(bx - 2, by, wing, 2.5, -0.4, 0, TAU);
        ctx.ellipse(bx + 2, by, wing, 2.5, 0.4, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (ef.kind === 'sanctuary_pulse' || ef.kind === 'revive_nova' || ef.kind === 'chest_burst') {
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const r = ef.radius * (0.24 + 0.78 * easeOut);
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      if (ef.kind === 'sanctuary_pulse') {
        // Never stack a second heavy magic-circle texture on top of the permanent single sanctuary aura!
        ctx.globalAlpha = alpha * 0.24;
        ctx.strokeStyle = ef.color || '#d9b56a';
        ctx.lineWidth = 2.2 * (1 - progress) + 0.8;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, r, 0, TAU);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      ctx.translate(ef.x, ef.y);
      ctx.rotate(progress * 0.6 + ef.id * 0.5);
      ctx.globalAlpha = alpha * 0.42;
      if (starlightImg) {
        ctx.drawImage(starlightImg, -r * 1.04, -r * 1.04, r * 2.08, r * 2.08);
      } else {
        const ring = getSoftMagicCircle(r, ef.accentColor || ef.color || '#fef3c7', 16);
        ctx.drawImage(ring, -r * 1.04, -r * 1.04, r * 2.08, r * 2.08);
      }
      ctx.restore();
    } else if (ef.kind === 'quake_slam') {
      const easeOut = 1 - Math.pow(1 - Math.min(1, progress * 1.65), 3);
      const rMain = ef.radius * (0.28 + 1.18 * easeOut);
      const alpha = Math.max(0, 1 - progress);
      const fissureAlpha = Math.max(0, 1 - progress * 0.88);
      const reach = ef.radius * (0.45 + 0.85 * Math.min(1, progress * 3.5));
      const baseA = ef.angle || 0;
      ctx.save();
      for (let k = 0; k < 10; k++) {
        const a = baseA + (k * TAU) / 10 + Math.sin(k * 2.7) * 0.14;
        const perp = a + Math.PI * 0.5;
        const j1 = (k % 2 === 0 ? 1 : -1) * (10 + (k % 3) * 5);
        const x1 = ef.x + Math.cos(a) * (reach * 0.45) + Math.cos(perp) * j1;
        const y1 = ef.y + Math.sin(a) * (reach * 0.45) + Math.sin(perp) * j1;
        const x2 = ef.x + Math.cos(a) * reach;
        const y2 = ef.y + Math.sin(a) * reach;
        ctx.globalAlpha = fissureAlpha * 0.85;
        ctx.strokeStyle = k % 2 === 0 ? '#fb923c' : '#fde047';
        ctx.lineWidth = 3.2 * fissureAlpha + 1;
        ctx.beginPath();
        ctx.moveTo(ef.x, ef.y);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.65;
      const slamGlow = getGlowSprite(ef.accentColor || '#f59e0b', 0.18, 128);
      ctx.drawImage(slamGlow, ef.x - rMain, ef.y - rMain, rMain * 2, rMain * 2);
      if (crimsonImg) {
        ctx.globalAlpha = alpha * 0.72;
        ctx.drawImage(crimsonImg, ef.x - rMain, ef.y - rMain, rMain * 2, rMain * 2);
      }
      ctx.restore();
    } else if (ef.kind === 'frost_nova') {
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const r = ef.radius * (0.22 + 0.8 * easeOut);
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(ef.x, ef.y);
      ctx.rotate(progress * 0.45 + ef.id);
      ctx.globalAlpha = Math.min(0.38, alpha * 0.44);
      if (frostImg) {
        ctx.drawImage(frostImg, -r * 1.06, -r * 1.06, r * 2.12, r * 2.12);
      } else {
        const ring = getSoftMagicCircle(r, '#bae6fd', 12);
        ctx.drawImage(ring, -r * 1.06, -r * 1.06, r * 2.12, r * 2.12);
      }
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = alpha * 0.22;
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 2.0 * (1 - progress) + 0.8;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * 1.02, 0, TAU);
      ctx.stroke();
      ctx.restore();
    } else if (ef.kind === 'gravity_vortex') {
      const fade = Math.min(1, ef.life / 0.35, progress * 6 + 0.2);
      const r = ef.radius;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.rotate(-time * 2.0 - ef.id);
      ctx.globalAlpha = fade * 0.34;
      if (crimsonImg) {
        ctx.drawImage(crimsonImg, -r * 1.0, -r * 1.0, r * 2.0, r * 2.0);
      } else {
        const ring = getSoftMagicCircle(r, ef.accentColor || '#e9d5ff', 12);
        ctx.drawImage(ring, -r * 1.0, -r * 1.0, r * 2.0, r * 2.0);
      }
      ctx.restore();
      // Compact dark singularity dot
      ctx.fillStyle = 'rgba(9, 2, 20, 0.48)';
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * 0.14, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else if (ef.kind === 'ult_supernova') {
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const r = ef.radius * (0.15 + 0.85 * easeOut);
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(ef.x, ef.y);
      ctx.rotate(-time * 1.4);
      ctx.globalAlpha = alpha * 0.38;
      if (crimsonImg) ctx.drawImage(crimsonImg, -r * 1.06, -r * 1.06, r * 2.12, r * 2.12);
      ctx.restore();
    } else if (ef.kind === 'ult_dragon_judgment') {
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const r = ef.radius * (0.2 + 0.8 * easeOut);
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(ef.x, ef.y);
      ctx.rotate(progress * 0.6);
      ctx.globalAlpha = alpha * 0.36;
      if (starlightImg) ctx.drawImage(starlightImg, -r, -r, r * 2, r * 2);
      ctx.restore();
    } else if (ef.kind === 'ult_codex_sanctuary') {
      const fade = Math.min(1, ef.life / 0.35, progress * 5 + 0.25);
      const r = ef.radius * (0.85 + 0.15 * Math.min(1, progress * 3));
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.translate(ef.x, ef.y);
      ctx.rotate(time * 0.36);
      ctx.globalAlpha = fade * 0.38;
      if (starlightImg) {
        ctx.drawImage(starlightImg, -r * 1.05, -r * 1.05, r * 2.1, r * 2.1);
      } else {
        const ring = getSoftMagicCircle(r, '#d9b56a', 16);
        ctx.drawImage(ring, -r * 1.05, -r * 1.05, r * 2.1, r * 2.1);
      }
      ctx.restore();
    } else if (ef.kind === 'ult_abyssal_singularity') {
      const fade = Math.min(1, ef.life / 0.3, progress * 6 + 0.25);
      const r = ef.radius;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.rotate(-time * 2.1);
      ctx.globalAlpha = fade * 0.38;
      if (crimsonImg) ctx.drawImage(crimsonImg, -r * 1.06, -r * 1.06, r * 2.12, r * 2.12);
      ctx.restore();
      ctx.fillStyle = 'rgba(4, 10, 28, 0.48)';
      ctx.globalAlpha = fade;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, r * 0.16, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  // Canvas2D fallback rendering for Merchant Shrine (in-run Battlefield Shop)
  const shrine = state.world?.merchantShrine;
  if (shrine) {
    const r = shrine.radius;
    const pulse = 1 + 0.035 * Math.sin(time * (shrine.playerInside ? 6.2 : 3.2));
    const active = shrine.playerInside;

    // Warm golden radial floor aura
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = active ? 0.56 : 0.3;
    const glow = getGlowSprite(active ? '#fef08a' : '#fbbf24', 0.2, 128);
    ctx.drawImage(glow, shrine.x - r * 1.25, shrine.y - r * 1.25, r * 2.5, r * 2.5);
    ctx.globalCompositeOperation = 'source-over';

    // Filled interaction zone aura at exact shrine.radius
    ctx.fillStyle = active ? 'rgba(253, 224, 71, 0.22)' : 'rgba(251, 191, 36, 0.09)';
    ctx.beginPath();
    ctx.arc(shrine.x, shrine.y, r, 0, TAU);
    ctx.fill();

    // Exact perimeter interaction ring (dashed gold when outside; radiant double solid gold when inside)
    if (active) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.98;
      ctx.beginPath();
      ctx.arc(shrine.x, shrine.y, r, 0, TAU);
      ctx.stroke();

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.68;
      ctx.beginPath();
      ctx.arc(shrine.x, shrine.y, r + 4.5, 0, TAU);
      ctx.stroke();

      const waveT = (time * 1.15) % 1;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 2.2 * (1 - waveT * 0.6);
      ctx.globalAlpha = (1 - waveT) * 0.72;
      ctx.beginPath();
      ctx.arc(shrine.x, shrine.y, r * (1 + 0.16 * waveT), 0, TAU);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.74 + 0.18 * Math.sin(time * 3.4);
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = -time * 28;
      ctx.beginPath();
      ctx.arc(shrine.x, shrine.y, r, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineDashOffset = 0;

      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.34;
      ctx.beginPath();
      ctx.arc(shrine.x, shrine.y, r + 3, 0, TAU);
      ctx.stroke();
    }

    // Inner dashed rotating golden rune ring
    ctx.strokeStyle = active ? '#fef9c3' : '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = active ? 0.85 : 0.55;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(shrine.x, shrine.y, r * 0.74 * pulse, time * 0.7, time * 0.7 + TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center gilded lantern pedestal
    ctx.fillStyle = '#3b1d5e';
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.arc(shrine.x, shrine.y, 17, 0, TAU);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    drawFourPointStar(ctx, shrine.x, shrine.y, 10, 3.8, time * 1.4);
    ctx.fill();

    // Floating bobbing [B] SHOP golden prompt pill above the shrine when player stands inside
    if (active) {
      const bobY = shrine.y - 54 + Math.sin(time * 4.8) * 4.5;
      const pillW = 108;
      const pillH = 26;
      const px = shrine.x - pillW * 0.5;
      const py = bobY - pillH * 0.5;

      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(28, 14, 44, 0.95)';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 13);
      ctx.fill();
      ctx.stroke();

      // Downward pointer
      ctx.beginPath();
      ctx.moveTo(shrine.x - 5, py + pillH);
      ctx.lineTo(shrine.x, py + pillH + 6);
      ctx.lineTo(shrine.x + 5, py + pillH);
      ctx.closePath();
      ctx.fillStyle = '#fde047';
      ctx.fill();

      // [B] keycap
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#fffbeb';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px + 8, py + 4, 22, 18, 5);
      ctx.fill();
      ctx.stroke();

      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#1e1030';
      ctx.fillText('B', px + 19, py + 13.5);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('SHOP', px + 38, py + 13.5);
      ctx.restore();
    }

    ctx.globalAlpha = 1;
  }

  // Canvas2D fallback rendering for destructible battlefield props
  const props = state.world?.props;
  if (props && props.length > 0) {
    for (let i = 0; i < props.length; i++) {
      const pr = props[i];
      if (pr.hp <= 0) continue;
      const r = pr.radius;
      const sway = pr.kind === 'luminous_flower' ? Math.sin(time * 2.6 + pr.swayPhase) * 2.5 : 0;
      const px = pr.x + sway;
      const py = pr.y;
      ctx.fillStyle = 'rgba(10, 6, 20, 0.45)';
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y + r * 0.72, r * 0.95, r * 0.36, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pr.hitFlash > 0 ? '#ffffff' : pr.color;
      ctx.strokeStyle = pr.hitFlash > 0 ? '#fef9c3' : pr.accentColor;
      ctx.lineWidth = 2;
      if (pr.kind === 'gilded_crate') {
        ctx.beginPath();
        ctx.roundRect(px - r * 0.78, py - r * 0.72, r * 1.56, r * 1.44, 4);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#581c87';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px - r * 0.75, py);
        ctx.lineTo(px + r * 0.75, py);
        ctx.moveTo(px, py - r * 0.7);
        ctx.lineTo(px, py + r * 0.7);
        ctx.stroke();
      } else if (pr.kind === 'luminous_flower') {
        drawFourPointStar(ctx, px, py, r * 0.95, r * 0.42, time * 0.4 + pr.swayPhase);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.28, 0, TAU);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, r * 0.78, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(px, py - 2, r * 0.36, 0, TAU);
        ctx.fill();
      }
      if (pr.hp < pr.maxHp && pr.maxHp > 0) {
        const bw = r * 1.6;
        const by = pr.y + r + 6;
        const ratio = Math.max(0, Math.min(1, pr.hp / pr.maxHp));
        ctx.fillStyle = 'rgba(15, 10, 28, 0.85)';
        ctx.fillRect(pr.x - bw * 0.5 - 1, by - 1, bw + 2, 5);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(pr.x - bw * 0.5, by, bw * ratio, 3);
      }
    }
  }
}

// ---------------------------------------------------------------- pickups (baked)
type GemKind = 'xp_small' | 'xp_mid' | 'xp_large';
const GEM_STYLE: Record<GemKind, { main: string; core: string; sz: number }> = {
  xp_small: { main: '#6fb3d9', core: '#e0f2fe', sz: 6.5 },
  xp_mid: { main: '#66c29a', core: '#d1fae5', sz: 8.5 },
  xp_large: { main: '#e8b54d', core: '#fef9c3', sz: 11 },
};
const PICKUP_SPRITE_SCALE = 2; // bake at 2x for DPR 2 crispness

function bakeCentered(size: number, draw: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const S = PICKUP_SPRITE_SCALE;
  const c = makeCanvas(size * S, size * S);
  const g = ctx2d(c);
  g.scale(S, S);
  g.translate(size / 2, size / 2);
  draw(g);
  return c;
}

function getPickupSprite(kind: PickupEntity['kind']): HTMLCanvasElement {
  return getKeyedSprite('pickup', PICKUP_KIND_KEY[kind], () => {
    if (kind === 'xp_small' || kind === 'xp_mid' || kind === 'xp_large') {
      const st = GEM_STYLE[kind];
      const sz = st.sz;
      return bakeCentered(Math.ceil(sz * 3.2), (g) => {
        g.fillStyle = st.main;
        g.globalAlpha = 0.28;
        g.beginPath();
        g.arc(0, 0, sz * 1.45, 0, TAU);
        g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = '#1a0f24';
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(0, -sz);
        g.lineTo(sz * 0.72, 0);
        g.lineTo(0, sz);
        g.lineTo(-sz * 0.72, 0);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = st.core;
        g.beginPath();
        g.moveTo(0, -sz * 0.55);
        g.lineTo(sz * 0.35, 0);
        g.lineTo(0, sz * 0.55);
        g.lineTo(-sz * 0.35, 0);
        g.closePath();
        g.fill();
      });
    }
    if (kind === 'gold') {
      return bakeCentered(26, (g) => {
        g.fillStyle = 'rgba(247, 223, 164, 0.28)';
        g.beginPath();
        g.arc(0, 0, 11, 0, TAU);
        g.fill();
        g.fillStyle = '#dfc07b';
        g.strokeStyle = '#fef3c7';
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(0, 0, 7.5, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = '#92400e';
        drawFourPointStar(g, 0, 0, 4.2, 1.5, 0);
        g.fill();
      });
    }
    if (kind === 'heal') {
      return bakeCentered(34, (g) => {
        g.fillStyle = 'rgba(251, 113, 133, 0.3)';
        g.beginPath();
        g.arc(0, 0, 15, 0, TAU);
        g.fill();
        g.fillStyle = '#fb7185';
        g.strokeStyle = '#fef08a';
        g.lineWidth = 1.6;
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? 10.5 : 5;
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          if (k === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = '#ffffff';
        g.fillRect(-1.2, -4.2, 2.4, 8.4);
        g.fillRect(-4.2, -1.2, 8.4, 2.4);
      });
    }
    if (kind === 'magnet') {
      return bakeCentered(28, (g) => {
        const grad = g.createRadialGradient(0, 0, 2, 0, 0, 12);
        grad.addColorStop(0, '#f0f9ff');
        grad.addColorStop(0.5, '#a78bfa');
        grad.addColorStop(1, '#2563eb');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, 10.5, 0, TAU);
        g.fill();
        g.strokeStyle = '#ffffff';
        g.lineWidth = 2.4;
        g.beginPath();
        g.arc(0, -1, 4.8, 0, Math.PI, false);
        g.stroke();
        g.fillStyle = '#fb7185';
        g.fillRect(-6, -5, 2.5, 4);
        g.fillStyle = '#38bdf8';
        g.fillRect(3.5, -5, 2.5, 4);
      });
    }
    if (kind === 'nova_bomb') {
      return bakeCentered(34, (g) => {
        const grad = g.createRadialGradient(0, 0, 2, 0, 0, 15);
        grad.addColorStop(0, '#fef9c3');
        grad.addColorStop(0.45, '#f97316');
        grad.addColorStop(0.8, '#dc2626');
        grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, 15, 0, TAU);
        g.fill();
        g.fillStyle = '#1f1229';
        g.strokeStyle = '#fde047';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(0, 1, 8.5, 0, TAU);
        g.fill();
        g.stroke();
        g.fillStyle = '#fef08a';
        drawFourPointStar(g, 0, 1, 5.5, 2, Math.PI / 4);
        g.fill();
        // Sparking fuse tip
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(5, -8, 2.6, 0, TAU);
        g.fill();
      });
    }
    if (kind === 'buff_frenzy') {
      return bakeCentered(34, (g) => {
        const grad = g.createRadialGradient(0, 0, 2, 0, 0, 15);
        grad.addColorStop(0, '#fef9c3');
        grad.addColorStop(0.5, '#fb923c');
        grad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, 15, 0, TAU);
        g.fill();
        g.fillStyle = '#fb923c';
        g.strokeStyle = '#fef08a';
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(0, 0, 10, 0, TAU);
        g.fill();
        g.stroke();
        // Lightning bolt icon
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.moveTo(2, -7);
        g.lineTo(-4.5, 1);
        g.lineTo(0, 1);
        g.lineTo(-2, 7);
        g.lineTo(4.5, -1);
        g.lineTo(0, -1);
        g.closePath();
        g.fill();
      });
    }
    if (kind === 'rtx_4090ti') {
      return bakeCentered(54, (g) => {
        drawRtx4090TiBody(g);
      });
    }
    // chest body (glow + beam drawn live)
    return bakeCentered(40, (g) => {
      g.fillStyle = '#581c87';
      g.strokeStyle = '#f7dfa4';
      g.lineWidth = 2.2;
      g.beginPath();
      g.roundRect(-15, -11, 30, 22, 4);
      g.fill();
      g.stroke();
      g.fillStyle = '#dfc07b';
      g.fillRect(-15, -2, 30, 3.5);
      g.fillStyle = '#fef9c3';
      g.fillRect(-3.5, -5, 7, 9);
    });
  });
}

const PICKUP_KIND_KEY: Record<PickupEntity['kind'], number> = {
  xp_small: 1,
  xp_mid: 2,
  xp_large: 3,
  gold: 4,
  heal: 5,
  magnet: 6,
  chest: 7,
  nova_bomb: 8,
  buff_frenzy: 9,
  rtx_4090ti: 10,
};

/** Procedural sleek dark metallic dual-fan RTX 4090Ti GPU card with neon emerald glow. */
export function drawRtx4090TiBody(g: CanvasRenderingContext2D): void {
  // Soft emerald halo behind card
  const halo = g.createRadialGradient(0, 0, 3, 0, 0, 25);
  halo.addColorStop(0, 'rgba(74, 222, 128, 0.55)');
  halo.addColorStop(0.55, 'rgba(34, 197, 94, 0.25)');
  halo.addColorStop(1, 'rgba(34, 197, 94, 0)');
  g.fillStyle = halo;
  g.beginPath();
  g.arc(0, 0, 25, 0, TAU);
  g.fill();

  // PCIe gold edge connector pins along bottom
  g.fillStyle = '#f59e0b';
  g.strokeStyle = '#fef08a';
  g.lineWidth = 0.8;
  g.fillRect(-13, 10.5, 19, 3.5);
  g.fillStyle = '#fef08a';
  for (let px = -12; px <= 4; px += 2.5) {
    g.fillRect(px, 11.2, 1.2, 2.3);
  }

  // Dark metallic GPU shroud body
  const bodyGrad = g.createLinearGradient(-20, -12, 20, 12);
  bodyGrad.addColorStop(0, '#1e293b');
  bodyGrad.addColorStop(0.45, '#0b1120');
  bodyGrad.addColorStop(1, '#1f2937');
  g.fillStyle = bodyGrad;
  g.strokeStyle = '#22c55e';
  g.lineWidth = 1.9;
  g.beginPath();
  g.roundRect(-20, -11.5, 40, 22.5, 4);
  g.fill();
  g.stroke();

  // Metallic silver I/O bracket on left edge
  g.fillStyle = '#94a3b8';
  g.fillRect(-21.5, -10.5, 2.6, 20.5);

  // Top neon-emerald GeForce LED light bar
  g.fillStyle = '#22c55e';
  g.fillRect(-14, -10.2, 28, 2.4);
  g.fillStyle = '#bbf7d0';
  g.fillRect(-11, -9.8, 22, 1.1);

  // Dual cooling fans
  for (const fx of [-8.8, 8.8]) {
    g.fillStyle = '#050811';
    g.strokeStyle = '#4ade80';
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(fx, 1.2, 6.4, 0, TAU);
    g.fill();
    g.stroke();

    // 5 curved metallic fan blades
    g.strokeStyle = '#86efac';
    g.lineWidth = 1.2;
    for (let b = 0; b < 5; b++) {
      const a = (b * TAU) / 5 + 0.3;
      g.beginPath();
      g.moveTo(fx + Math.cos(a) * 1.5, 1.2 + Math.sin(a) * 1.5);
      g.lineTo(fx + Math.cos(a + 0.35) * 5.2, 1.2 + Math.sin(a + 0.35) * 5.2);
      g.stroke();
    }

    // Glowing emerald fan hub
    g.fillStyle = '#22c55e';
    g.beginPath();
    g.arc(fx, 1.2, 1.9, 0, TAU);
    g.fill();
    g.fillStyle = '#ecfdf5';
    g.beginPath();
    g.arc(fx, 1.2, 0.8, 0, TAU);
    g.fill();
  }

  // Crisp glowing 4090Ti badge pill on top-center
  g.fillStyle = 'rgba(5, 46, 22, 0.92)';
  g.strokeStyle = '#4ade80';
  g.lineWidth = 0.9;
  g.beginPath();
  g.roundRect(-12, -7.2, 24, 6.4, 2);
  g.fill();
  g.stroke();

  g.fillStyle = '#dcfce7';
  g.font = '900 5.4px system-ui, -apple-system, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('4090Ti', 0, -3.7);
}

/** Procedural festive Santa Jensen riding a glowing emerald GPU sleigh (facing right). */
export function drawSantaJensenBody(g: CanvasRenderingContext2D): void {
  // Emerald sleigh underglow
  const under = g.createRadialGradient(0, 10, 6, 0, 10, 48);
  under.addColorStop(0, 'rgba(34, 197, 94, 0.42)');
  under.addColorStop(1, 'rgba(34, 197, 94, 0)');
  g.fillStyle = under;
  g.beginPath();
  g.ellipse(0, 12, 48, 22, 0, 0, TAU);
  g.fill();

  // Twin emerald turbo exhaust flames behind sleigh
  g.fillStyle = '#4ade80';
  g.beginPath();
  g.moveTo(-36, 8);
  g.lineTo(-54, 4);
  g.lineTo(-47, 11);
  g.lineTo(-56, 17);
  g.lineTo(-36, 17);
  g.closePath();
  g.fill();
  g.fillStyle = '#ecfdf5';
  g.beginPath();
  g.moveTo(-36, 10);
  g.lineTo(-46, 12.5);
  g.lineTo(-36, 15);
  g.closePath();
  g.fill();

  // Golden curved sleigh runners
  g.strokeStyle = '#fbbf24';
  g.lineWidth = 3.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-34, 25);
  g.lineTo(30, 25);
  g.quadraticCurveTo(45, 25, 44, 11);
  g.stroke();
  g.strokeStyle = '#fef9c3';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(-32, 24);
  g.lineTo(29, 24);
  g.quadraticCurveTo(42, 24, 42, 12);
  g.stroke();

  // Runner struts
  g.strokeStyle = '#d97706';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(-18, 17);
  g.lineTo(-18, 25);
  g.moveTo(16, 17);
  g.lineTo(16, 25);
  g.stroke();

  // Festive crimson gift sack in back of sleigh overflowing with GPU boxes
  g.fillStyle = '#dc2626';
  g.strokeStyle = '#7f1d1d';
  g.lineWidth = 1.8;
  g.beginPath();
  g.ellipse(-20, -2, 16, 14, -0.15, 0, TAU);
  g.fill();
  g.stroke();
  // Mini green GPU boxes poking out of sack
  g.fillStyle = '#0f172a';
  g.strokeStyle = '#4ade80';
  g.lineWidth = 1.4;
  g.save();
  g.translate(-24, -14);
  g.rotate(-0.3);
  g.fillRect(-7, -5, 14, 9);
  g.strokeRect(-7, -5, 14, 9);
  g.restore();
  g.save();
  g.translate(-13, -15);
  g.rotate(0.22);
  g.fillRect(-6, -4, 12, 8);
  g.strokeRect(-6, -4, 12, 8);
  g.restore();

  // Iconic black leather biker jacket torso (Santa Jensen seated in front!)
  const jacket = g.createLinearGradient(-4, -16, 22, 12);
  jacket.addColorStop(0, '#27272a');
  jacket.addColorStop(0.5, '#09090b');
  jacket.addColorStop(1, '#3f3f46');
  g.fillStyle = jacket;
  g.strokeStyle = '#d4d4d8';
  g.lineWidth = 1.6;
  g.beginPath();
  g.roundRect(-2, -13, 24, 24, 6);
  g.fill();
  g.stroke();
  // Leather lapels & silver diagonal zipper
  g.strokeStyle = '#e4e4e7';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(6, -12);
  g.lineTo(14, -5);
  g.lineTo(10, 8);
  g.stroke();
  // Glowing emerald tie/core badge on chest
  g.fillStyle = '#22c55e';
  g.fillRect(8, -6, 6, 4);

  // Head + warm smile + rectangular glasses + silver hair
  g.fillStyle = '#fde6c8';
  g.strokeStyle = '#451a03';
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(11, -21, 9.5, 0, TAU);
  g.fill();
  g.stroke();
  // Silver swept hair sideburns
  g.fillStyle = '#e5e7eb';
  g.beginPath();
  g.arc(7, -23, 6.2, Math.PI * 0.6, Math.PI * 1.65);
  g.fill();
  // Glasses
  g.strokeStyle = '#18181b';
  g.fillStyle = 'rgba(187, 247, 208, 0.35)';
  g.lineWidth = 1.3;
  g.fillRect(10.5, -24, 5.2, 3.6);
  g.strokeRect(10.5, -24, 5.2, 3.6);
  g.fillRect(16.2, -24, 4.4, 3.6);
  g.strokeRect(16.2, -24, 4.4, 3.6);
  // Happy grin
  g.strokeStyle = '#7c2d12';
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(14.5, -18, 3.4, 0.15, Math.PI * 0.82);
  g.stroke();

  // Festive red Santa hat with white fur brim & bouncing pom-pom!
  g.fillStyle = '#ef4444';
  g.strokeStyle = '#7f1d1d';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(2, -26);
  g.quadraticCurveTo(9, -43, -4, -36);
  g.quadraticCurveTo(13, -38, 20, -26);
  g.closePath();
  g.fill();
  g.stroke();
  // White fluffy hat trim
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#cbd5e1';
  g.lineWidth = 1.1;
  g.beginPath();
  g.roundRect(0, -29.5, 22, 5.5, 3);
  g.fill();
  g.stroke();
  // White pom-pom
  g.beginPath();
  g.arc(-5, -35.5, 3.8, 0, TAU);
  g.fill();
  g.stroke();

  // Raised arm holding a glowing mini RTX 4090Ti GPU!
  g.strokeStyle = '#18181b';
  g.lineWidth = 4.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(19, -6);
  g.lineTo(29, -15);
  g.stroke();
  g.save();
  g.translate(33, -19);
  g.rotate(-0.22);
  g.fillStyle = '#0f172a';
  g.strokeStyle = '#4ade80';
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(-8, -5, 16, 10, 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#22c55e';
  g.beginPath();
  g.arc(-3.5, 0, 2.3, 0, TAU);
  g.arc(3.5, 0, 2.3, 0, TAU);
  g.fill();
  g.restore();

  // Sleek dark obsidian + neon-emerald GPU sleigh body (foreground)
  const sleighGrad = g.createLinearGradient(-34, 0, 36, 18);
  sleighGrad.addColorStop(0, '#111827');
  sleighGrad.addColorStop(0.5, '#052e16');
  sleighGrad.addColorStop(1, '#0f172a');
  g.fillStyle = sleighGrad;
  g.strokeStyle = '#22c55e';
  g.lineWidth = 2.2;
  g.beginPath();
  g.moveTo(-36, 2);
  g.lineTo(-10, 2);
  g.lineTo(-4, 7);
  g.lineTo(22, 7);
  g.quadraticCurveTo(36, 4, 38, -4);
  g.quadraticCurveTo(40, 14, 24, 18);
  g.lineTo(-28, 18);
  g.quadraticCurveTo(-37, 17, -36, 2);
  g.closePath();
  g.fill();
  g.stroke();

  // Glowing emerald racing stripe + "RTX" side emblem
  g.strokeStyle = '#86efac';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-29, 12);
  g.lineTo(25, 12);
  g.stroke();
  g.fillStyle = '#dcfce7';
  g.font = '900 6.5px system-ui, -apple-system, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('RTX 4090Ti', -2, 12);
}

export const CHEST_TIER_COLOR: Record<string, { body: string; trim: string; glow: string }> = {
  common: { body: '#4c1d95', trim: '#f7dfa4', glow: '#ffd27a' },
  rare: { body: '#1e3a8a', trim: '#bfdbfe', glow: '#7dd3fc' },
  epic: { body: '#581c87', trim: '#f0abfc', glow: '#e879f9' },
  legendary: { body: '#7c2d12', trim: '#fde68a', glow: '#fbbf24' },
};

function getChestSprite(tier: string): HTMLCanvasElement {
  const style = CHEST_TIER_COLOR[tier] ?? CHEST_TIER_COLOR.common;
  return getKeyedSprite(style, 1, () =>
    bakeCentered(48, (g) => {
      const big = tier === 'legendary' || tier === 'epic';
      const w = big ? 34 : 30;
      const h = big ? 25 : 22;
      g.fillStyle = style.body;
      g.strokeStyle = style.trim;
      g.lineWidth = 2.2;
      g.beginPath();
      g.roundRect(-w / 2, -h / 2, w, h, 4);
      g.fill();
      g.stroke();
      // domed lid highlight
      g.fillStyle = 'rgba(255,255,255,0.12)';
      g.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, h * 0.3);
      g.fillStyle = style.trim;
      g.fillRect(-w / 2, -2, w, 3.5);
      g.fillRect(-w / 2 + 5, -h / 2, 3, h);
      g.fillRect(w / 2 - 8, -h / 2, 3, h);
      g.fillStyle = '#fff7d6';
      g.fillRect(-3.5, -5, 7, 9);
      g.fillStyle = style.body;
      g.fillRect(-1, -2, 2, 4);
    })
  );
}

const scratchChests: PickupEntity[] = [];
const scratchChestY: number[] = [];

function drawRewardChestBody(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tier: string,
  time: number
): void {
  const style = CHEST_TIER_COLOR[tier] ?? CHEST_TIER_COLOR.common;
  const spr = getChestSprite(tier);
  const S = PICKUP_SPRITE_SCALE;
  const w = spr.width / S;
  const h = spr.height / S;
  ctx.drawImage(spr, x - w / 2, y - h / 2, w, h);
  ctx.fillStyle = style.trim;
  drawFourPointStar(ctx, x + 16 + Math.sin(time * 2) * 3, y - 13, 5, 1.5, time * 2);
  ctx.fill();
  drawFourPointStar(ctx, x - 16, y - 9 + Math.cos(time * 2.3) * 3, 3.5, 1.2, -time * 2.5);
  ctx.fill();
}

function drawRewardChestAdditive(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tier: string,
  time: number,
  seed: number
): void {
  const style = CHEST_TIER_COLOR[tier] ?? CHEST_TIER_COLOR.common;
  const big = tier === 'legendary' || tier === 'epic';
  const pulse = 0.8 + 0.2 * Math.sin(time * 5 + seed);
  // light beam from the sky (baked)
  const beam = getBeamSprite(style.glow);
  const bw = big ? 46 : 34;
  const bh = big ? 360 : 260;
  ctx.globalAlpha = (big ? 0.55 : 0.4) * pulse;
  ctx.drawImage(beam, x - bw * 0.5, y - bh + 6, bw, bh);
  const gr = (big ? 48 : 36) * pulse;
  ctx.globalAlpha = 0.75;
  ctx.drawImage(getGlowSprite(style.glow, 0.15, 64), x - gr, y - gr, gr * 2, gr * 2);
}

export function drawPickups(ctx: CanvasRenderingContext2D, state: RenderFrameState, viewBounds: ViewBounds): void {
  const { pickups, time } = state;
  const n = state.pickupCount ?? pickups.length;
  const S = PICKUP_SPRITE_SCALE;
  let chestCount = 0;

  const pPad = 260;
  // Pass 1: draw all pickup bodies in source-over (zero composite-mode toggling)
  for (let i = 0; i < n; i++) {
    const p = pickups[i];
    if (
      !p.magnetized &&
      (p.x < viewBounds.minX - pPad ||
        p.x > viewBounds.maxX + pPad ||
        p.y < viewBounds.minY - pPad ||
        p.y > viewBounds.maxY + pPad)
    )
      continue;
    const bob = Math.sin(time * 4 + p.bobPhase) * 3;
    const px = p.x;
    const py = p.y + bob;
    if (p.kind === 'chest') {
      drawRewardChestBody(ctx, px, py, p.chestTier ?? 'common', time);
      scratchChests[chestCount] = p;
      scratchChestY[chestCount] = py;
      chestCount++;
      continue;
    }
    const spr = getPickupSprite(p.kind);
    let w = spr.width / S;
    let h = spr.height / S;
    if (p.kind === 'gold' || p.kind === 'nova_bomb' || p.kind === 'buff_frenzy') {
      const pulse = 0.92 + 0.08 * Math.sin(time * 6 + p.bobPhase);
      w *= pulse;
      h *= pulse;
    } else if (p.kind === 'rtx_4090ti') {
      const pulse = 0.94 + 0.09 * Math.sin(time * 7 + p.bobPhase);
      w *= pulse;
      h *= pulse;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = 34 * (0.85 + 0.15 * Math.sin(time * 6 + p.id));
      ctx.globalAlpha = 0.55;
      ctx.drawImage(getGlowSprite('#22c55e', 0.2, 64), px - gr, py - gr, gr * 2, gr * 2);
      const beam = getBeamSprite('#22c55e');
      ctx.globalAlpha = 0.28 + 0.12 * Math.sin(time * 5 + p.id);
      ctx.drawImage(beam, px - 14, py - 150, 28, 156);
      ctx.restore();
    } else if (p.kind === 'magnet') {
      const ringR = 13 + ((time * 18) % 10);
      ctx.strokeStyle = '#38bdf8';
      ctx.globalAlpha = Math.max(0, 1 - (ringR - 13) / 10) * 0.7;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(px, py, ringR, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.drawImage(spr, px - w * 0.5, py - h * 0.5, w, h);
  }

  // Pass 2: switch to lighter ONCE at the end only if any chests are visible
  if (chestCount > 0) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < chestCount; i++) {
      const p = scratchChests[i];
      drawRewardChestAdditive(ctx, p.x, scratchChestY[i], p.chestTier ?? 'common', time, p.id);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}

/** Reward chest: tiered body + pulsing glow + sky light beam + sparkles. */
export function drawRewardChest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tier: string,
  time: number,
  seed: number
): void {
  ctx.globalCompositeOperation = 'lighter';
  drawRewardChestAdditive(ctx, x, y, tier, time, seed);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  drawRewardChestBody(ctx, x, y, tier, time);
}

/** Soft vertical light-column sprite (bottom bright, top fades). */
export function getBeamSprite(color: string): HTMLCanvasElement {
  return getKeyedSprite(color, 9001, () => {
    const c = makeCanvas(32, 256);
    const g = ctx2d(c);
    const hg = g.createLinearGradient(0, 0, 32, 0);
    hg.addColorStop(0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.5, color);
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg;
    g.fillRect(0, 0, 32, 256);
    g.globalCompositeOperation = 'destination-in';
    const vg = g.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.7, 'rgba(0,0,0,0.7)');
    vg.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = vg;
    g.fillRect(0, 0, 32, 256);
    return c;
  });
}

// ---------------------------------------------------------------- enemies
/**
 * Draw an enemy body centred at (0,0), facing right. `ph` is a loop phase in
 * radians; every motion is an integer multiple of `ph` so N baked frames loop
 * seamlessly.
 */
export function drawEnemyBody(
  ctx: CanvasRenderingContext2D,
  shape: EnemyArchetypeDef['shape'],
  radius: number,
  mainCol: string,
  coreCol: string,
  ph: number
): void {
  const wobble = Math.sin(ph);
  if (shape === 'diamond') {
    ctx.save();
    ctx.translate(0, wobble * 2.5);
    ctx.rotate(Math.sin(ph) * 0.25);
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#1a0f24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.15);
    ctx.lineTo(radius * 0.85, 0);
    ctx.lineTo(0, radius * 1.15);
    ctx.lineTo(-radius * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.36, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (shape === 'bat') {
    const flap = Math.sin(ph * 2) * 0.45;
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.3;
    for (let d = -1; d <= 1; d += 2) {
      ctx.save();
      ctx.scale(d, 1);
      ctx.rotate(flap);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(radius * 0.7, -radius * 0.9, radius * 1.35, -radius * 0.2);
      ctx.quadraticCurveTo(radius * 0.85, radius * 0.2, radius * 0.5, radius * 0.45);
      ctx.quadraticCurveTo(radius * 0.2, radius * 0.15, 0, radius * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(-radius * 0.18, -1, 2.1, 0, TAU);
    ctx.arc(radius * 0.18, -1, 2.1, 0, TAU);
    ctx.fill();
  } else if (shape === 'slime') {
    ctx.save();
    ctx.scale(1 + wobble * 0.12, 1 - wobble * 0.12);
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-radius, radius * 0.45);
    ctx.quadraticCurveTo(-radius * 1.05, -radius * 0.9, 0, -radius * 0.95);
    ctx.quadraticCurveTo(radius * 1.05, -radius * 0.9, radius, radius * 0.45);
    ctx.quadraticCurveTo(0, radius * 0.75, -radius, radius * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(-radius * 0.28, -radius * 0.1, 2.6, 0, TAU);
    ctx.arc(radius * 0.28, -radius * 0.1, 2.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else if (shape === 'knight') {
    ctx.save();
    ctx.rotate(ph / 6);
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.12, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#1a0f24';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(radius * 0.85, -radius * 0.35);
    ctx.lineTo(radius * 0.65, radius * 0.9);
    ctx.lineTo(0, radius * 1.1);
    ctx.lineTo(-radius * 0.65, radius * 0.9);
    ctx.lineTo(-radius * 0.85, -radius * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = coreCol;
    ctx.fillRect(-radius * 0.48, -radius * 0.25, radius * 0.96, radius * 0.26);
  } else if (shape === 'drone') {
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + ph / 6;
      if (k === 0) ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      else ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.42, 0, TAU);
    ctx.fill();
  } else if (shape === 'jelly') {
    ctx.save();
    ctx.translate(0, wobble * 3);
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.8;
    for (let t = -1; t <= 1; t++) {
      const tx = t * radius * 0.4;
      ctx.beginPath();
      ctx.moveTo(tx, radius * 0.15);
      ctx.quadraticCurveTo(tx + Math.sin(ph + t) * 6, radius * 0.75, tx + Math.cos(ph + t) * 4, radius * 1.25);
      ctx.stroke();
    }
    ctx.fillStyle = mainCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.92, Math.PI, 0);
    ctx.quadraticCurveTo(radius * 0.92, radius * 0.35, 0, radius * 0.25);
    ctx.quadraticCurveTo(-radius * 0.92, radius * 0.35, -radius * 0.92, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = coreCol;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(0, -radius * 0.25, radius * 0.35, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  } else if (shape === 'seraph') {
    const wingSpan = radius * (1.35 + wobble * 0.15);
    ctx.fillStyle = coreCol;
    ctx.globalAlpha = 0.85;
    for (let d = -1; d <= 1; d += 2) {
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.2);
      ctx.lineTo(d * wingSpan, -radius * 0.85);
      ctx.lineTo(d * radius * 0.95, radius * 0.15);
      ctx.lineTo(d * wingSpan * 0.8, radius * 0.65);
      ctx.lineTo(0, radius * 0.3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.95);
    ctx.lineTo(radius * 0.55, 0);
    ctx.lineTo(0, radius * 0.95);
    ctx.lineTo(-radius * 0.55, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (shape === 'golem') {
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      if (k === 0) ctx.moveTo(Math.cos(a) * radius, Math.sin(a) * radius);
      else ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.45, -radius * 0.15);
    ctx.lineTo(0, radius * 0.25);
    ctx.lineTo(radius * 0.45, -radius * 0.15);
    ctx.stroke();
  } else {
    // 'boss' sovereign
    const pulse = 1 + 0.05 * Math.sin(ph);
    ctx.save();
    ctx.scale(pulse, pulse);
    ctx.fillStyle = coreCol;
    ctx.globalAlpha = 0.72;
    for (let d = -1; d <= 1; d += 2) {
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.25);
      ctx.lineTo(d * radius * 1.48, -radius * 0.95);
      ctx.lineTo(d * radius * 1.15, 0);
      ctx.lineTo(d * radius * 1.38, radius * 0.75);
      ctx.lineTo(0, radius * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 === 0 ? radius * 1.05 : radius * 0.72;
      const a = -Math.PI / 2 + (k * Math.PI) / 4;
      if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    drawFourPointStar(ctx, 0, 0, radius * 0.52, radius * 0.2, ph / 4);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-radius * 0.42, -radius * 0.95);
    ctx.lineTo(-radius * 0.2, -radius * 1.32);
    ctx.lineTo(0, -radius * 1.08);
    ctx.lineTo(radius * 0.2, -radius * 1.32);
    ctx.lineTo(radius * 0.42, -radius * 0.95);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** Loop period (s) per shape for baked animation. */
const SHAPE_PERIOD: Record<EnemyArchetypeDef['shape'], number> = {
  diamond: 1.05,
  bat: 0.95,
  slime: 1.05,
  knight: 3.1,
  drone: 4.5,
  jelly: 0.9,
  seraph: 1.05,
  golem: 2,
  boss: 1.25,
};
const BAKE_FRAMES = 8;
const BAKE_SCALE = 1.5; // supersample so DPR-2 screens stay crisp-ish

interface BakedFrame {
  canvas: HTMLCanvasElement;
  /** half extent in WORLD px (canvas is (2*half*BAKE_SCALE) square + outline pad) */
  half: number;
  padW: number;
}

const bakedFrames = new WeakMap<EnemyArchetypeDef, Map<number, BakedFrame>>();
let bakedTotal = 0;

function bakeEnemyFrame(arch: EnemyArchetypeDef, rq: number, frame: number, flip: boolean): BakedFrame {
  let per = bakedFrames.get(arch);
  if (!per) {
    per = new Map();
    bakedFrames.set(arch, per);
  }
  const key = (rq << 5) | (frame << 1) | (flip ? 1 : 0);
  const hit = per.get(key);
  if (hit) return hit;
  const half = Math.ceil(rq * 1.65) + 4;
  const S = BAKE_SCALE;
  const c = makeCanvas(half * 2 * S, half * 2 * S);
  const g = ctx2d(c);
  g.scale(S, S);
  g.translate(half, half);
  if (flip) g.scale(-1, 1);
  drawEnemyBody(g, arch.shape, rq, arch.color, arch.coreColor, (frame / BAKE_FRAMES) * TAU);
  const { canvas, pad } = getOutlined(c, 1.6 * S, '#1a0f24');
  const entry: BakedFrame = { canvas, half, padW: pad / S };
  per.set(key, entry);
  bakedTotal++;
  return entry;
}

export function bakedEnemyCacheSize(): number {
  return bakedTotal;
}

function frameIndex(shape: EnemyArchetypeDef['shape'], time: number, animPhase: number): number {
  const u = time / SHAPE_PERIOD[shape] + animPhase * 0.159154943;
  const f = Math.floor((u - Math.floor(u)) * BAKE_FRAMES);
  return f >= BAKE_FRAMES ? 0 : f;
}

/**
 * Fast horde enemy draw: shadow blit + baked body blit (+ flash silhouette).
 * `sx`/`sy` = squash from FxDirector springs (1 = rest).
 */
export function drawEnemyFast(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  time: number,
  sx = 1,
  sy = 1,
  drawShadow = true
): void {
  // defensive clamp (springs are clamped too; never let a bad value smear the screen)
  sx = sx > 1.6 ? 1.6 : sx < 0.55 ? 0.55 : sx || 1;
  sy = sy > 1.6 ? 1.6 : sy < 0.55 ? 0.55 : sy || 1;
  const arch = e.archetype;
  const scale = e.scale ?? 1;
  const r = e.radius;
  const rq = Math.max(4, Math.round(r / scale / 2) * 2);
  const frame = frameIndex(arch.shape, time, e.animPhase);
  const baked = bakeEnemyFrame(arch, rq, frame, e.facingX < 0);
  const k = (r / rq) * 1;
  // contact shadow (pre-baked ellipse; skipped in dense 160+ enemy hordes where shadows occlude)
  if (drawShadow) {
    const sw = r * 1.9;
    const sh = r * 0.75;
    ctx.drawImage(getShadowSprite(), e.x - sw * 0.5, e.y + r * 0.78 - sh * 0.5, sw, sh);
  }
  // elite / buffed underglow
  if (e.elite || e.buffed) {
    const gr = r * 2.1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5 + 0.2 * Math.sin(time * 6 + e.id);
    ctx.drawImage(getGlowSprite(e.buffed ? '#c026d3' : '#fbbf24', 0.2, 64), e.x - gr, e.y - gr, gr * 2, gr * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
  const ext = (baked.half + baked.padW) * k;
  const w = ext * 2 * sx;
  const h = ext * 2 * sy;
  // squash pivots at the feet
  const feetY = e.y + r * 0.8;
  const top = feetY - (ext + r * 0.8) * sy;
  const left = e.x - w * 0.5;
  ctx.drawImage(baked.canvas, left, top, w, h);
  if (e.hitFlash > 0) {
    ctx.globalAlpha = Math.min(1, e.hitFlash / 0.06);
    ctx.drawImage(getSilhouette(baked.canvas, '#ffffff'), left, top, w, h);
    ctx.globalAlpha = 1;
  }
  if ((e.freezeTimer ?? 0) > 0) {
    ctx.strokeStyle = 'rgba(147, 229, 255, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(e.x, e.y - r - 3);
    ctx.lineTo(e.x + r * 0.8, e.y);
    ctx.lineTo(e.x, e.y + r + 3);
    ctx.lineTo(e.x - r * 0.8, e.y);
    ctx.closePath();
    ctx.stroke();
  } else if (e.slowTimer > 0) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r + 4, 0, TAU);
    ctx.stroke();
  }
  if (e.telegraphTimer > 0 && e.telegraphMax > 0) drawEnemyTelegraph(ctx, e);
  if (e.hp < e.maxHp && e.maxHp >= 90) {
    const bw = r * 1.65;
    const by = e.y + r + 8;
    const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
    ctx.fillStyle = 'rgba(15, 10, 28, 0.85)';
    ctx.fillRect(e.x - bw * 0.5 - 1, by - 1, bw + 2, 6);
    ctx.fillStyle = e.elite ? '#fbbf24' : '#fb7185';
    ctx.fillRect(e.x - bw * 0.5, by, bw * ratio, 4);
  }
}

function drawEnemyTelegraph(ctx: CanvasRenderingContext2D, e: EnemyEntity): void {
  const tProg = 1 - e.telegraphTimer / e.telegraphMax;
  ctx.strokeStyle = '#fb7185';
  ctx.globalAlpha = 0.35 + 0.55 * tProg;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(e.x, e.y, e.radius * (1.8 - 0.6 * tProg), 0, TAU);
  ctx.stroke();
  const dx = e.telegraphTargetX - e.x;
  const dy = e.telegraphTargetY - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  const L = Math.min(dist, 240);
  ctx.setLineDash(DASH_6);
  ctx.beginPath();
  ctx.moveTo(e.x, e.y);
  ctx.lineTo(e.x + (dx / dist) * L, e.y + (dy / dist) * L);
  ctx.stroke();
  ctx.setLineDash(NO_DASH);
  ctx.globalAlpha = 1;
}
const DASH_6 = [6, 6];
const NO_DASH: number[] = [];

/**
 * Legacy-compatible entry: vector draw at full quality (used for bosses /
 * special roles via fx/bossFx, and as the LegacyDrawHooks.drawEnemy).
 */
export function drawEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyEntity, time: number): void {
  if (!enemy.archetype.isBoss && !enemy.archetype.isMiniBoss && !enemy.bossKind && !enemy.role) {
    drawEnemyFast(ctx, enemy, time);
    return;
  }
  const { x, y, radius, archetype, hitFlash, facingX } = enemy;
  const isBossUnit = Boolean(archetype.isBoss || archetype.isMiniBoss || enemy.bossKind);
  const isBig = Boolean(archetype.isBoss || enemy.bossKind === 'final');
  const visualR = isBossUnit ? radius * (isBig ? 2.55 : 2.15) : radius;
  // Never white-flash bosses on hit (preserve full artwork clarity; squash animation provides hit feedback)
  const mainCol = !isBossUnit && hitFlash > 0 ? '#ffffff' : archetype.color;
  const coreCol = !isBossUnit && hitFlash > 0 ? '#fff7ed' : archetype.coreColor;
  const sw = visualR * 2.05;
  const sh = visualR * 0.62;
  ctx.drawImage(getShadowSprite(), x - sw * 0.5, y + visualR * 0.78 - sh * 0.5, sw, sh);
  if (enemy.telegraphTimer > 0 && enemy.telegraphMax > 0) drawEnemyTelegraph(ctx, enemy);
  ctx.save();
  ctx.translate(x, y);
  if (facingX < 0) ctx.scale(-1, 1);
  drawEnemyBody(ctx, archetype.shape, visualR, mainCol, coreCol, time * TAU / SHAPE_PERIOD[archetype.shape] + enemy.animPhase);
  ctx.restore();
  if (isBossUnit) {
    const bw = isBig ? visualR * 1.65 : visualR * 1.45;
    const bh = isBig ? 8 : 6;
    const by = y + visualR * 0.94 + 10;
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
    ctx.fillStyle = 'rgba(15, 10, 28, 0.85)';
    ctx.fillRect(x - bw * 0.5 - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = isBig ? '#f43f5e' : '#fbbf24';
    ctx.fillRect(x - bw * 0.5, by, bw * ratio, bh);
  }
}

// ---------------------------------------------------------------- player hp bar
export function drawPlayerHpBar(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { x, y, hp, maxHp, hitFlashTimer } = state.player;
  const barW = 46;
  const barH = 5;
  const bx = x - barW * 0.5;
  const by = y + 40;
  const hpRatio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
  ctx.fillStyle = 'rgba(15, 10, 28, 0.88)';
  ctx.fillRect(bx - 1.5, by - 1.5, barW + 3, barH + 3);
  ctx.strokeStyle = 'rgba(223, 192, 123, 0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx - 1.5, by - 1.5, barW + 3, barH + 3);
  ctx.fillStyle = hitFlashTimer > 0 ? '#ffffff' : hpRatio > 0.5 ? '#6ee7b7' : hpRatio > 0.25 ? '#fbbf24' : '#f43f5e';
  ctx.fillRect(bx, by, barW * hpRatio, barH);

  // Local player downed beacon ring in co-op
  const ld = state.localDowned;
  if (ld && ld.active) {
    const t = state.time;
    const pulse = 0.72 + 0.28 * Math.sin(t * 7);
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -t * 36;
    ctx.beginPath();
    ctx.arc(x, y, 110, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = `rgba(251, 113, 133, ${0.9 * pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 36 + 5 * pulse, 0, TAU);
    ctx.stroke();

    if (ld.reviveProgress > 0.01) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(x, y, 42, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, ld.reviveProgress));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Overhead spinning golden stars when stunned (Canvas2D fallback)
  const stunTimer = state.world?.playerStunTimer ?? 0;
  if (stunTimer > 0) {
    const t = state.time;
    const fade = Math.min(1, stunTimer * 2.5);
    const hy = y - 44;
    ctx.save();
    ctx.globalAlpha = 0.85 * fade;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(x, hy, 20, 7.5, 0, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    for (let k = 0; k < 3; k++) {
      const a = t * 6.4 + (k * TAU) / 3;
      const sx = x + Math.cos(a) * 20;
      const sy = hy + Math.sin(a) * 7.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 4.2, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  // RTX 4090Ti Overclock glowing emerald rotating ring around player (Canvas2D fallback)
  if (state.overclockTimer && state.overclockTimer > 0) {
    const t = state.time;
    const pulse = 1 + 0.05 * Math.sin(t * 10);
    const outerR = 38 * pulse;
    const innerR = 30 * pulse;
    const fade = Math.min(1, state.overclockTimer * 1.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.34 * fade;
    ctx.drawImage(getGlowSprite('#22c55e', 0.2, 64), x - 52, y - 52, 104, 104);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.8;
    ctx.globalAlpha = 0.88 * fade;
    ctx.setLineDash([14, 8]);
    ctx.lineDashOffset = -t * 52;
    ctx.beginPath();
    ctx.arc(x, y, outerR, 0, TAU);
    ctx.stroke();

    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.72 * fade;
    ctx.setLineDash([8, 10]);
    ctx.lineDashOffset = t * 44;
    ctx.beginPath();
    ctx.arc(x, y, innerR, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4 orbiting emerald overclock nodes
    ctx.fillStyle = '#bbf7d0';
    ctx.globalAlpha = 0.95 * fade;
    for (let k = 0; k < 4; k++) {
      const a = t * 3.4 + (k * TAU) / 4;
      drawFourPointStar(ctx, x + Math.cos(a) * outerR, y + Math.sin(a) * outerR, 5.2, 1.8, t * 5 + k);
      ctx.fill();
    }
    ctx.restore();
  }

  // Directional crimson impact arc pointing toward attacker
  const ind = state.damageIndicator;
  if (ind && ind.alpha > 0.01) {
    const a = Math.max(0, Math.min(1, ind.alpha));
    const ang = ind.angle;
    const r = 34;
    const span = 0.55;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const nx = -s;
    const ny = c;

    ctx.save();
    ctx.lineCap = 'round';
    // Soft outer crimson glow arc
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 7;
    ctx.globalAlpha = 0.42 * a;
    ctx.beginPath();
    ctx.arc(x, y, r, ang - span, ang + span);
    ctx.stroke();

    // Crisp crimson arc
    ctx.strokeStyle = '#ff2a55';
    ctx.lineWidth = 3.6;
    ctx.globalAlpha = 0.95 * a;
    ctx.beginPath();
    ctx.arc(x, y, r, ang - span, ang + span);
    ctx.stroke();

    // White-rose core highlight
    ctx.strokeStyle = '#ffe4e6';
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.85 * a;
    ctx.beginPath();
    ctx.arc(x, y, r, ang - span * 0.72, ang + span * 0.72);
    ctx.stroke();

    // Outward chevron arrow pointing toward attacker
    const tipX = x + c * (r + 12);
    const tipY = y + s * (r + 12);
    const base1X = x + c * (r + 1.5) + nx * 7;
    const base1Y = y + s * (r + 1.5) + ny * 7;
    const base2X = x + c * (r + 1.5) - nx * 7;
    const base2Y = y + s * (r + 1.5) - ny * 7;
    ctx.fillStyle = '#ff2a55';
    ctx.strokeStyle = '#ffe4e6';
    ctx.lineWidth = 1.4;
    ctx.globalAlpha = 0.95 * a;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(base1X, base1Y);
    ctx.lineTo(base2X, base2Y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- co-op teammates
export function drawRemotePlayers(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const mates = state.remotePlayers;
  if (!mates || mates.length === 0) return;
  const time = state.time;

  for (let i = 0; i < mates.length; i++) {
    const rp = mates[i];
    if (!rp.connected) continue;

    const downed = rp.downed || rp.hp <= 0;
    const speed = Math.hypot(rp.vx, rp.vy);
    const moving = !downed && speed > 8;
    const step = Math.abs(Math.sin(rp.walkPhase));
    const bobY = downed ? 2 : moving ? -step * 5 : Math.sin(time * 2.2 + rp.seatIndex) * 1.4;
    const accent = rp.character.palette.glow || '#67e8f9';

    ctx.save();

    // Contact shadow
    ctx.fillStyle = 'rgba(8, 4, 18, 0.48)';
    ctx.beginPath();
    ctx.ellipse(rp.x, rp.y + 28, 22, 8, 0, 0, TAU);
    ctx.fill();

    // Distinct glowing teammate aura ring underneath
    const auraR = downed ? 34 + 4 * Math.sin(time * 7) : 28;
    ctx.strokeStyle = downed ? '#fb7185' : accent;
    ctx.globalAlpha = downed ? 0.85 : 0.62;
    ctx.lineWidth = downed ? 2.8 : 2;
    ctx.beginPath();
    ctx.ellipse(rp.x, rp.y + 24, auraR, auraR * 0.42, 0, 0, TAU);
    ctx.stroke();

    // Downed 110px fast-revive ring + progress arc
    if (downed) {
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -time * 36;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, 110, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      if (rp.reviveProgress > 0.01) {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 40, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, rp.reviveProgress));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Character sprite (8-dir -> chibi -> colored glowing silhouette)
    ctx.globalAlpha = downed ? 0.55 : 0.94;
    const dir = directionFromVector(rp.faceX, rp.faceY) ?? 's';
    const dirImg = getSprite8Image(rp.characterId, dir);
    if (isSprite8Ready(dirImg)) {
      const drawH = 88;
      const drawW = drawH * (dirImg.naturalWidth / Math.max(1, dirImg.naturalHeight));
      ctx.drawImage(dirImg, rp.x - drawW * 0.5, rp.y + 30 + bobY - drawH, drawW, drawH);
    } else if (rp.spriteLoaded && rp.sprite && rp.sprite.naturalWidth > 0) {
      const drawH = 70;
      const drawW = drawH * (rp.sprite.naturalWidth / Math.max(1, rp.sprite.naturalHeight));
      ctx.save();
      ctx.translate(rp.x, rp.y + 28 + bobY);
      if (rp.facingX < 0) ctx.scale(-1, 1);
      ctx.drawImage(rp.sprite, -drawW * 0.5, -drawH, drawW, drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = rp.character.palette.primary || '#67e8f9';
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y + bobY, 18, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }

    // Teammate name tag pill above head
    ctx.globalAlpha = 1;
    const label = downed ? `✚ ${rp.name}` : rp.name;
    ctx.font = '700 11px "Cinzel", "Noto Sans TC", sans-serif';
    const tw = Math.min(140, Math.max(42, ctx.measureText(label).width + 16));
    const th = 18;
    const tx = rp.x - tw * 0.5;
    const ty = rp.y - 68;
    ctx.fillStyle = downed ? 'rgba(69, 10, 26, 0.9)' : 'rgba(13, 10, 28, 0.86)';
    ctx.strokeStyle = downed ? '#fb7185' : accent;
    ctx.lineWidth = 1.2;
    ctx.fillRect(tx, ty, tw, th);
    ctx.strokeRect(tx, ty, tw, th);
    ctx.fillStyle = downed ? '#ffe4e6' : '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rp.x, ty + th * 0.52, tw - 8);

    // Compact HP bar below feet
    const barW = 42;
    const barH = 4;
    const bx = rp.x - barW * 0.5;
    const by = rp.y + 36;
    const ratio = Math.max(0, Math.min(1, rp.hp / Math.max(1, rp.maxHp)));
    ctx.fillStyle = 'rgba(12, 8, 24, 0.88)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = downed ? '#f43f5e' : ratio > 0.45 ? '#38bdf8' : '#fbbf24';
    ctx.fillRect(bx, by, barW * ratio, barH);

    ctx.restore();
  }
}

// ---------------------------------------------------------------- orbitals
function getOrbitalSprite(color: string, accent: string): HTMLCanvasElement {
  return getKeyedSprite(color, hashStr(accent) & 0xffff, () =>
    bakeCentered(48, (g) => {
      const grad = g.createRadialGradient(0, 0, 2, 0, 0, 19);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, color);
      grad.addColorStop(0.7, accent);
      grad.addColorStop(1, 'rgba(79, 172, 254, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, 19, 0, TAU);
      g.fill();
    })
  );
}

export function drawOrbitals(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { orbitals, time } = state;
  if (orbitals.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < orbitals.length; i++) {
    const o = orbitals[i];
    const spr = getOrbitalSprite(o.color, o.accentColor);
    const s = o.radius / 10;
    const w = 52 * s;
    const isFusion = isFusionGlowColors2D(o.color, o.accentColor);
    if (isFusion) {
      const hr = w * 0.85;
      ctx.globalAlpha = 0.48;
      ctx.drawImage(getGlowSprite(o.accentColor, 0.2, 64), o.x - hr, o.y - hr, hr * 2, hr * 2);
    }
    ctx.globalAlpha = 0.95;
    ctx.drawImage(spr, o.x - w / 2, o.y - w / 2, w, w);
    ctx.fillStyle = o.accentColor;
    ctx.globalAlpha = 0.7;
    drawFourPointStar(ctx, o.x, o.y, o.radius * 1.15, o.radius * 0.28, -time * 3.5 + o.index);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.96;
    drawFourPointStar(ctx, o.x, o.y, o.radius * 1.2, o.radius * 0.34, time * 5 + o.index);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- projectiles (baked)
function hashStr(s: string): number {
  const hit = hashCache.get(s);
  if (hit !== undefined) return hit;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h >>>= 0;
  if (hashCache.size > 512) hashCache.clear();
  hashCache.set(s, h);
  return h;
}
const hashCache = new Map<string, number>();
registerCanvasCacheClearer(() => {
  hashCache.clear();
});

const PROJ_KEY: Record<ProjectileEntity['kind'], number> = {
  star_bolt: 1,
  dragon_wave: 2,
  tidal_beam: 3,
  celestial_lance: 4,
  prism_boomerang: 5,
  crimson_scythe: 6,
  frost_shard: 7,
};

// out-params of getProjectileSprite (avoid a result object per projectile)
let projW = 0;
let projH = 0;

/** Baked sprite for a projectile kind/colour/size (drawn facing +x, centred); size in projW/projH. */
function getProjectileSprite(p: ProjectileEntity): HTMLCanvasElement {
  const rq = Math.max(2, Math.round(p.radius));
  const lq = Math.max(8, Math.round(p.length / 8) * 8);
  const kindKey = PROJ_KEY[p.kind];
  const key =
    kindKey * 1_000_000 +
    rq * 1000 +
    (p.kind === 'tidal_beam' || p.kind === 'celestial_lance' || p.kind === 'frost_shard' ? lq : 0);
  const accentKey = (hashStr(p.accentColor) & 0x7) * 100_000_000;
  const S = 2;
  let w = 0;
  let h = 0;
  if (p.kind === 'star_bolt') {
    w = h = rq * 4;
  } else if (p.kind === 'dragon_wave') {
    w = rq * 3.6;
    h = rq * 3.6;
  } else if (p.kind === 'tidal_beam') {
    w = lq * 1.2;
    h = rq * 1.8;
  } else if (p.kind === 'celestial_lance') {
    w = lq * 1.3;
    h = rq * 1.8;
  } else if (p.kind === 'crimson_scythe') {
    w = h = rq * 3.2;
  } else if (p.kind === 'frost_shard') {
    w = lq * 1.35;
    h = rq * 2.2;
  } else {
    w = h = rq * 2.9;
  }
  const c = getKeyedSprite(p.color, key + accentKey, () => {
    const cv = makeCanvas(w * S, h * S);
    const g = ctx2d(cv);
    g.scale(S, S);
    g.translate(w / 2, h / 2);
    const r = rq;
    const mainCol = p.color || '#7dd3fc';
    const accCol = p.accentColor || '#fef3c7';

    // Soft additive-feel base halo underneath every projectile (zero hard outline)
    const haloR = Math.min(w, h) * 0.48;
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, haloR);
    halo.addColorStop(0, rgba(accCol, 0.42));
    halo.addColorStop(0.55, rgba(mainCol, 0.2));
    halo.addColorStop(1, rgba(mainCol, 0));
    g.fillStyle = halo;
    g.beginPath();
    g.arc(0, 0, haloR, 0, TAU);
    g.fill();

    if (p.kind === 'star_bolt') {
      const grad = g.createRadialGradient(0, 0, 0.5, 0, 0, r * 1.9);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.35, accCol);
      grad.addColorStop(0.68, rgba(mainCol, 0.72));
      grad.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, r * 1.9, 0, TAU);
      g.fill();
      g.fillStyle = '#ffffff';
      drawFourPointStar(g, 0, 0, r * 1.2, r * 0.34, 0);
      g.fill();
    } else if (p.kind === 'dragon_wave') {
      const wR = r * 1.48;
      const waveGrad = g.createLinearGradient(-wR * 0.5, 0, wR, 0);
      waveGrad.addColorStop(0, rgba(mainCol, 0));
      waveGrad.addColorStop(0.5, rgba(mainCol, 0.7));
      waveGrad.addColorStop(0.84, accCol);
      waveGrad.addColorStop(1, '#ffffff');
      g.fillStyle = waveGrad;
      g.beginPath();
      g.arc(-wR * 0.35, 0, wR * 1.05, -0.92, 0.92);
      g.arc(-wR * 0.62, 0, wR * 0.76, 0.82, -0.82, true);
      g.closePath();
      g.fill();
    } else if (p.kind === 'tidal_beam') {
      const len = lq;
      const lg = g.createLinearGradient(-len * 0.6, 0, len * 0.55, 0);
      lg.addColorStop(0, rgba(mainCol, 0));
      lg.addColorStop(0.35, rgba(mainCol, 0.72));
      lg.addColorStop(0.82, accCol);
      lg.addColorStop(1, '#ffffff');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(len * 0.56, 0);
      g.quadraticCurveTo(len * 0.08, -r * 0.85, -len * 0.56, -r * 0.4);
      g.quadraticCurveTo(-len * 0.36, 0, -len * 0.56, r * 0.4);
      g.quadraticCurveTo(len * 0.08, r * 0.85, len * 0.56, 0);
      g.closePath();
      g.fill();
    } else if (p.kind === 'celestial_lance') {
      const len = lq;
      const bladeG = g.createLinearGradient(-len * 0.55, 0, len * 0.6, 0);
      bladeG.addColorStop(0, rgba(mainCol, 0));
      bladeG.addColorStop(0.35, mainCol);
      bladeG.addColorStop(0.82, accCol);
      bladeG.addColorStop(1, '#ffffff');
      g.fillStyle = bladeG;
      g.beginPath();
      g.moveTo(len * 0.6, 0);
      g.lineTo(len * 0.1, -r * 0.58);
      g.lineTo(-len * 0.55, 0);
      g.lineTo(len * 0.1, r * 0.58);
      g.closePath();
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(len * 0.52, 0);
      g.lineTo(len * 0.14, -r * 0.22);
      g.lineTo(-len * 0.26, 0);
      g.lineTo(len * 0.14, r * 0.22);
      g.closePath();
      g.fill();
    } else if (p.kind === 'crimson_scythe') {
      // Outline-free luminous whirling crescent scythe
      for (let side = 0; side < 2; side++) {
        g.save();
        g.rotate(side * Math.PI);
        const bladeG = g.createLinearGradient(0, -r, r * 1.35, r * 0.3);
        bladeG.addColorStop(0, rgba(mainCol, 0.85));
        bladeG.addColorStop(0.6, accCol);
        bladeG.addColorStop(1, '#ffffff');
        g.fillStyle = bladeG;
        g.beginPath();
        g.moveTo(0, -r * 0.22);
        g.quadraticCurveTo(r * 1.2, -r * 1.15, r * 1.38, r * 0.3);
        g.quadraticCurveTo(r * 0.65, -r * 0.3, 0, r * 0.16);
        g.closePath();
        g.fill();
        g.restore();
      }
      const coreG = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.44);
      coreG.addColorStop(0, '#ffffff');
      coreG.addColorStop(0.55, accCol);
      coreG.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = coreG;
      g.beginPath();
      g.arc(0, 0, r * 0.44, 0, TAU);
      g.fill();
    } else if (p.kind === 'frost_shard') {
      const len = lq;
      const iceG = g.createLinearGradient(-len * 0.55, 0, len * 0.62, 0);
      iceG.addColorStop(0, rgba(mainCol, 0.08));
      iceG.addColorStop(0.45, mainCol);
      iceG.addColorStop(0.85, '#e0f2fe');
      iceG.addColorStop(1, '#ffffff');
      g.fillStyle = iceG;
      g.beginPath();
      g.moveTo(len * 0.62, 0);
      g.lineTo(0, -r * 0.65);
      g.lineTo(-len * 0.55, 0);
      g.lineTo(0, r * 0.65);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255, 255, 255, 0.88)';
      g.beginPath();
      g.moveTo(len * 0.44, 0);
      g.lineTo(0, -r * 0.26);
      g.lineTo(-len * 0.25, 0);
      g.lineTo(0, r * 0.26);
      g.closePath();
      g.fill();
    } else {
      // prism_boomerang — outline-free luminous radiant starlight chakram
      const swirl = g.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.4);
      swirl.addColorStop(0, '#ffffff');
      swirl.addColorStop(0.4, rgba(accCol, 0.78));
      swirl.addColorStop(0.75, rgba(mainCol, 0.36));
      swirl.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = swirl;
      g.beginPath();
      g.arc(0, 0, r * 1.4, 0, TAU);
      g.fill();
      g.fillStyle = mainCol;
      drawFourPointStar(g, 0, 0, r * 1.28, r * 0.34, 0);
      g.fill();
      g.fillStyle = '#ffffff';
      drawFourPointStar(g, 0, 0, r * 0.7, r * 0.2, Math.PI / 4);
      g.fill();
    }
    return cv;
  });
  projW = w;
  projH = h;
  return c;
}

function getEnemyBulletSprite(color: string, core: string): HTMLCanvasElement {
  return getKeyedSprite(color, hashStr(core) & 0xfffff, () =>
    bakeCentered(32, (g) => {
      // Subtle dark outer contrast ring so bullets pop cleanly on bright backgrounds
      g.fillStyle = 'rgba(15, 4, 18, 0.72)';
      g.beginPath();
      g.arc(0, 0, 12.2, 0, TAU);
      g.fill();
      const grad = g.createRadialGradient(0, 0, 1, 0, 0, 14);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.4, core);
      grad.addColorStop(0.8, color);
      grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, 14, 0, TAU);
      g.fill();
      g.strokeStyle = '#ffe4e6';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(0, 0, 8.2, 0, TAU);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(0, 0, 4.2, 0, TAU);
      g.fill();
    })
  );
}

export function drawProjectiles(ctx: CanvasRenderingContext2D, state: RenderFrameState, viewBounds: ViewBounds): void {
  const { projectiles, enemyProjectiles, time } = state;
  const n = state.projectileCount ?? projectiles.length;
  const trails = renderQuality.trails && n <= 40;
  const minX = viewBounds.minX - 80;
  const maxX = viewBounds.maxX + 80;
  const minY = viewBounds.minY - 80;
  const maxY = viewBounds.maxY + 80;

  // pass 1: soft tapered alpha wakes (additive blend for luminous energy trails)
  if (trails) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const p = projectiles[i];
      const tr = p.trail;
      if (tr.length < 2 || p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
      const isFusion = isFusionGlowColors2D(p.color, p.accentColor);
      ctx.strokeStyle = isFusion ? p.accentColor : p.color;
      const segs = tr.length - 1;
      for (let t = 0; t < segs; t++) {
        const frac = (t + 1) / segs;
        ctx.globalAlpha = (isFusion ? 0.36 : 0.26) * frac * frac;
        ctx.lineWidth = Math.max(1.2, p.radius * (0.28 + 0.55 * frac));
        ctx.beginPath();
        ctx.moveTo(tr[t].x, tr[t].y);
        ctx.lineTo(tr[t + 1].x, tr[t + 1].y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // pass 2: additive luminous projectile sprites (custom RGBA VFX pack -> outline-free procedural fallback)
  let transformDirty = false;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const p = projectiles[i];
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
    const isFusion = isFusionGlowColors2D(p.color, p.accentColor);

    let vfxKey: VfxAssetKey | null = null;
    if (p.kind === 'star_bolt') vfxKey = 'proj_star_orb';
    else if (p.kind === 'dragon_wave' || p.kind === 'crimson_scythe') vfxKey = 'proj_arcane_blade';
    else if (p.kind === 'tidal_beam') vfxKey = 'proj_whale_wave';
    else if (p.kind === 'celestial_lance' || p.kind === 'frost_shard') vfxKey = 'proj_cyber_bolt';
    else if (p.kind === 'prism_boomerang') vfxKey = 'proj_lotus_petal';

    const customImg = vfxKey ? getCustomVfxImage(vfxKey) : null;

    // Extra luminous soft plasma bloom for Fusion / Ultra weapons
    if (isFusion) {
      if (transformDirty) {
        resetWorldTransform(ctx);
        transformDirty = false;
      }
      const br = p.radius * 3.2 * (1 + 0.1 * Math.sin(time * 12 + p.id));
      ctx.globalAlpha = 0.5;
      ctx.drawImage(getGlowSprite(p.accentColor || p.color, 0.22, 64), p.x - br, p.y - br, br * 2, br * 2);
      ctx.globalAlpha = 0.96;
    } else {
      ctx.globalAlpha = 0.96;
    }

    if (customImg) {
      let w = Math.max(32, p.radius * 4.2);
      let h = w;
      let angle = p.angle;
      if (p.kind === 'star_bolt' || p.kind === 'prism_boomerang') {
        angle = Math.hypot(p.vx, p.vy) > 1 ? Math.atan2(p.vy, p.vx) : p.angle;
      } else if (p.kind === 'crimson_scythe') {
        angle = p.spinAngle ?? time * 14;
      } else if (p.kind === 'tidal_beam') {
        w = Math.max(46, p.length * 1.15, p.radius * 4.2);
        h = Math.max(34, p.radius * 3.4);
      } else if (p.kind === 'celestial_lance' || p.kind === 'frost_shard') {
        w = Math.max(42, p.length * 1.2, p.radius * 3.8);
        h = Math.max(24, p.radius * 2.8);
      }
      setLocalTransform(ctx, p.x, p.y, angle);
      ctx.drawImage(customImg, -w * 0.5, -h * 0.5, w, h);
      transformDirty = true;
    } else {
      const c = getProjectileSprite(p);
      const w = projW;
      const h = projH;
      if (p.kind === 'star_bolt' && renderQuality.level === 'low') {
        if (transformDirty) {
          resetWorldTransform(ctx);
          transformDirty = false;
        }
        ctx.drawImage(c, p.x - w * 0.5, p.y - h * 0.5, w, h);
      } else {
        let angle = p.angle;
        if (p.kind === 'star_bolt') angle = time * 10 + p.id;
        else if (p.kind === 'prism_boomerang' || p.kind === 'crimson_scythe') angle = p.spinAngle ?? time * 14;
        setLocalTransform(ctx, p.x, p.y, angle);
        ctx.drawImage(c, -w * 0.5, -h * 0.5, w, h);
        transformDirty = true;
      }
    }
  }
  if (transformDirty) {
    resetWorldTransform(ctx);
  }
  ctx.restore();

  // enemy bullets: one blit each (48px expanded culling margin so fast bolts never pop in late)
  const m = state.enemyProjectileCount ?? enemyProjectiles.length;
  const ebMinX = viewBounds.minX - 48;
  const ebMaxX = viewBounds.maxX + 48;
  const ebMinY = viewBounds.minY - 48;
  const ebMaxY = viewBounds.maxY + 48;
  for (let i = 0; i < m; i++) {
    const ep = enemyProjectiles[i];
    if (ep.x < ebMinX || ep.x > ebMaxX || ep.y < ebMinY || ep.y > ebMaxY) continue;
    const spr = getEnemyBulletSprite(ep.color, ep.coreColor);
    const s = ep.radius / 7.8;
    const w = 34 * s;
    ctx.drawImage(spr, ep.x - w / 2, ep.y - w / 2, w, w);
  }
}

// ---------------------------------------------------------------- foreground effects
export function drawForegroundEffects(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { effects, time } = state;
  const n = state.effectCount ?? effects.length;
  for (let i = 0; i < n; i++) {
    const ef = effects[i];
    // slashes & lightning are drawn by fx/slash.ts
    if (ef.kind === 'chain_arc') {
      const progress = 1 - ef.life / Math.max(0.001, ef.maxLife);
      const alpha = Math.max(0, 1 - progress);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (ef.points && ef.points.length >= 2) {
        const pts = ef.points;
        const strokeChain = (width: number, color: string, a: number) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let k = 1; k < pts.length; k++) {
            const mx = (pts[k - 1].x + pts[k].x) * 0.5 + Math.sin(time * 40 + k * 7 + ef.id) * 8;
            const my = (pts[k - 1].y + pts[k].y) * 0.5 + Math.cos(time * 36 + k * 5 + ef.id) * 8;
            ctx.lineTo(mx, my);
            ctx.lineTo(pts[k].x, pts[k].y);
          }
          ctx.stroke();
        };
        strokeChain(7, ef.color || '#c084fc', 0.42 * alpha);
        strokeChain(2.2, '#ffffff', 0.95 * alpha);
        ctx.globalAlpha = 1;
      } else if (
        ef.startX !== undefined &&
        ef.startY !== undefined &&
        ef.targetX !== undefined &&
        ef.targetY !== undefined
      ) {
        const mx = (ef.startX + ef.targetX) * 0.5 + Math.sin(time * 45 + ef.id) * 10;
        const my = (ef.startY + ef.targetY) * 0.5 + Math.cos(time * 45 + ef.id) * 10;
        ctx.strokeStyle = ef.color || '#c084fc';
        ctx.lineWidth = 7;
        ctx.globalAlpha = 0.45 * alpha;
        ctx.beginPath();
        ctx.moveTo(ef.startX, ef.startY);
        ctx.lineTo(mx, my);
        ctx.lineTo(ef.targetX, ef.targetY);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.95 * alpha;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      continue;
    }
    if (ef.kind === 'shield_reflect') {
      const progress = 1 - ef.life / Math.max(0.001, ef.maxLife);
      const alpha = Math.max(0, 1 - progress);
      const easeOut = 1 - Math.pow(1 - progress, 3);
      const r = ef.radius * (0.4 + 0.8 * easeOut);
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      const starCircle = getCustomVfxImage('aura_starlight_circle');
      ctx.translate(ef.x, ef.y);
      ctx.rotate(progress * 0.8);
      ctx.globalAlpha = Math.min(0.38, alpha * 0.42);
      if (starCircle) {
        ctx.drawImage(starCircle, -r * 1.05, -r * 1.05, r * 2.1, r * 2.1);
      } else {
        const soft = getSoftMagicCircle(r, '#d9b56a', 16);
        ctx.drawImage(soft, -r * 1.05, -r * 1.05, r * 2.1, r * 2.1);
      }
      ctx.restore();
      continue;
    }
    if (ef.kind !== 'meteor_fall') continue;
    if (ef.startX === undefined || ef.startY === undefined || ef.targetX === undefined || ef.targetY === undefined) continue;
    const progress = 1 - ef.life / ef.maxLife;
    const t = Math.min(1, progress);
    const cx = ef.startX + (ef.targetX - ef.startX) * t;
    const cy = ef.startY + (ef.targetY - ef.startY) * t;
    const tailT = Math.max(0, t - 0.25);
    const tx = ef.startX + (ef.targetX - ef.startX) * tailT;
    const ty = ef.startY + (ef.targetY - ef.startY) * tailT;
    // ground telegraph
    ctx.strokeStyle = ef.color;
    ctx.globalAlpha = 0.35 + 0.45 * t;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ef.targetX, ef.targetY, (ef.zoneRadius ?? 64) * (1 - 0.2 * t), 0, TAU);
    ctx.stroke();
    // comet streak (two strokes instead of a gradient)
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#f59e0b';
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo((tx + cx) * 0.5, (ty + cy) * 0.5);
    ctx.lineTo(cx, cy);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(cx - 7, cy - 3, 10, 5.5, -0.5, 0, TAU);
    ctx.ellipse(cx + 7, cy - 3, 10, 5.5, 0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, TAU);
    ctx.fill();
  }

  // Canvas2D fallback: Santa Jensen GPU Drop sleigh gliding across arena
  const objs = state.world?.eventObjects;
  if (objs && objs.length > 0) {
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      if (o.kind !== 'santa_jensen_drop') continue;
      ctx.save();
      // Ground shadow beneath flying sleigh
      ctx.globalAlpha = 0.36;
      ctx.drawImage(getShadowSprite(), o.x - 36, o.y + 38, 72, 16);
      // Pulsing emerald festive glow
      ctx.globalCompositeOperation = 'lighter';
      const gr = 68 * (0.9 + 0.1 * Math.sin(time * 7));
      ctx.globalAlpha = 0.55;
      ctx.drawImage(getGlowSprite('#22c55e', 0.2, 64), o.x - gr, o.y - gr, gr * 2, gr * 2);
      // Trailing golden-green stardust
      for (let k = 0; k < 8; k++) {
        const u = (time * 2.4 + k / 8) % 1;
        const dx = -28 - u * 90;
        const dy = Math.sin(k * 3.7 + time * 8) * 14 + u * 8;
        ctx.globalAlpha = (1 - u) * 0.9;
        ctx.fillStyle = k % 2 === 0 ? '#4ade80' : '#fde047';
        drawFourPointStar(ctx, o.x + dx, o.y + dy, 5.5 * (1 - u) + 1.2, 1.8, time * 5 + k);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      const tilt = Math.sin(time * 3.5) * 0.08;
      setLocalTransform(ctx, o.x, o.y, tilt, 1.05, 1.05);
      drawSantaJensenBody(ctx);
      resetWorldTransform(ctx);
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------- offscreen indicators
function drawPointer(
  ctx: CanvasRenderingContext2D,
  state: RenderFrameState,
  worldX: number,
  worldY: number,
  color: string,
  bgColor: string,
  iconType: 'chest' | 'boss' | 'event' | 'merchant' | 'rtx'
): void {
  const { width, height, cameraX, cameraY, time } = state;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const sx = worldX - cameraX + halfW;
  const sy = worldY - cameraY + halfH;
  if (sx > 28 && sx < width - 28 && sy > 28 && sy < height - 28) return;
  const dx = sx - halfW;
  const dy = sy - halfH;
  const angle = Math.atan2(dy, dx);
  const maxX = halfW - 58;
  const maxY = halfH - 76;
  const scaleX = Math.abs(dx) > 0.001 ? maxX / Math.abs(dx) : 9999;
  const scaleY = Math.abs(dy) > 0.001 ? maxY / Math.abs(dy) : 9999;
  const scale = Math.min(scaleX, scaleY);
  const ix = halfW + dx * scale;
  const iy = halfH + dy * scale;
  const pulse = 1 + 0.075 * Math.sin(time * 6.8);
  const badgeR = iconType === 'merchant' || iconType === 'boss' ? 28 : 26;

  ctx.save();
  ctx.translate(ix, iy);
  ctx.scale(pulse, pulse);

  // Soft outer glow halo
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, badgeR + 10, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 0.26;
  ctx.beginPath();
  ctx.arc(0, 0, badgeR + 5.5, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Larger, sharper directional triangle arrow outside the circle
  ctx.save();
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(11, 6, 20, 0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(badgeR + 19, 0);
  ctx.lineTo(badgeR + 2, -12.5);
  ctx.lineTo(badgeR + 2, 12.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.beginPath();
  ctx.moveTo(badgeR + 15.5, 0);
  ctx.lineTo(badgeR + 5.5, -5.6);
  ctx.lineTo(badgeR + 5.5, 5.6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Outer pulsing double-ring border
  ctx.save();
  ctx.strokeStyle = iconType === 'merchant' ? '#fef08a' : color;
  ctx.globalAlpha = 0.68 + 0.22 * Math.sin(time * 5.2);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, badgeR + 4.5, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // Dark backing ring + filled badge disc + bold border + crisp inner hairline
  ctx.strokeStyle = 'rgba(11, 6, 20, 0.78)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(0, 0, badgeR + 1.5, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, badgeR, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, 0, badgeR - 3.4, 0, TAU);
  ctx.stroke();

  // Enlarged inner icons
  if (iconType === 'chest') {
    ctx.fillStyle = '#f7dfa4';
    ctx.strokeStyle = '#3b0764';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-11.5, -8, 23, 16, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#581c87';
    ctx.fillRect(-11.5, -2.2, 23, 3.6);
    ctx.fillStyle = '#fffbeb';
    ctx.strokeStyle = '#581c87';
    ctx.lineWidth = 1.2;
    ctx.fillRect(-3, -4.5, 6, 8);
    ctx.strokeRect(-3, -4.5, 6, 8);
  } else if (iconType === 'boss') {
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.lineTo(-13, -7);
    ctx.lineTo(-4.5, -0.5);
    ctx.lineTo(0, -10.5);
    ctx.lineTo(4.5, -0.5);
    ctx.lineTo(13, -7);
    ctx.lineTo(11, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -10.5, 2.4, 0, TAU);
    ctx.fill();
  } else if (iconType === 'merchant') {
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#fef9c3';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 13.5, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    drawFourPointStar(ctx, 0, 0, 9.5, 3.2, time * 1.5);
    ctx.fill();
  } else if (iconType === 'rtx') {
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-12.5, -7.5, 25, 15, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#052e16';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-5.5, 0.5, 4.2, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(5.5, 0.5, 4.2, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#86efac';
    ctx.fillRect(-9, -6.2, 18, 2.2);
  } else {
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    drawFourPointStar(ctx, 0, 0, 11.5, 4, time);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawOffscreenIndicators(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { pickups, enemies } = state;
  const np = state.pickupCount ?? pickups.length;
  for (let i = 0; i < np; i++) {
    const p = pickups[i];
    if (p.kind === 'chest') {
      const style = CHEST_TIER_COLOR[p.chestTier ?? 'common'] ?? CHEST_TIER_COLOR.common;
      drawPointer(ctx, state, p.x, p.y, style.trim, 'rgba(88, 28, 135, 0.94)', 'chest');
    } else if (p.kind === 'rtx_4090ti') {
      drawPointer(ctx, state, p.x, p.y, '#4ade80', 'rgba(5, 46, 22, 0.96)', 'rtx');
    }
  }
  const ne = state.enemyCount ?? enemies.length;
  for (let i = 0; i < ne; i++) {
    const e = enemies[i];
    if (e.bossKind || e.archetype.isBoss || e.archetype.isMiniBoss) {
      const final = e.bossKind === 'final' || e.archetype.isBoss;
      drawPointer(ctx, state, e.x, e.y, final ? '#f43f5e' : '#fbbf24', 'rgba(24, 16, 45, 0.96)', 'boss');
    } else if (e.role === 'treasure_runner') {
      drawPointer(ctx, state, e.x, e.y, '#fde68a', 'rgba(60, 40, 10, 0.96)', 'event');
    } else if (e.role === 'curse_totem' || e.role === 'rift_portal') {
      drawPointer(ctx, state, e.x, e.y, '#d946ef', 'rgba(40, 10, 50, 0.96)', 'event');
    }
  }
  const objs = state.world?.eventObjects;
  if (objs) {
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i];
      if (o.kind === 'santa_jensen_drop') {
        drawPointer(ctx, state, o.x, o.y, '#4ade80', 'rgba(5, 46, 22, 0.96)', 'rtx');
      } else {
        drawPointer(ctx, state, o.x, o.y, o.color, 'rgba(24, 16, 45, 0.96)', 'event');
      }
    }
  }
  const shrine = state.world?.merchantShrine;
  if (shrine) {
    drawPointer(ctx, state, shrine.x, shrine.y, '#fde047', 'rgba(69, 26, 3, 0.96)', 'merchant');
  }
  const mates = state.remotePlayers;
  if (mates && mates.length > 0) {
    for (let i = 0; i < mates.length; i++) {
      const rp = mates[i];
      if (!rp.connected) continue;
      const downed = rp.downed || rp.hp <= 0;
      drawPointer(
        ctx,
        state,
        rp.x,
        rp.y,
        downed ? '#fb7185' : '#67e8f9',
        downed ? 'rgba(88, 12, 32, 0.95)' : 'rgba(12, 36, 56, 0.94)',
        'event',
      );
    }
  }
}

// ---------------------------------------------------------------- joystick
export function drawVirtualJoystick(ctx: CanvasRenderingContext2D, joystick: VirtualJoystickState): void {
  if (!joystick.active) return;
  const dx = joystick.currX - joystick.originX;
  const dy = joystick.currY - joystick.originY;
  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, joystick.maxRadius);
  const ratio = dist > 0.001 ? clampedDist / dist : 0;
  const knobX = joystick.originX + dx * ratio;
  const knobY = joystick.originY + dy * ratio;
  ctx.save();
  // Soft outer neon ring glow
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(joystick.originX, joystick.originY, joystick.maxRadius + 4, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = 'rgba(18, 11, 36, 0.34)';
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.62)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(joystick.originX, joystick.originY, joystick.maxRadius, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(192, 132, 252, 0.42)';
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(joystick.originX, joystick.originY, joystick.maxRadius * 0.62, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  if (clampedDist > 6) {
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(joystick.originX, joystick.originY);
    ctx.lineTo(knobX, knobY);
    ctx.stroke();
  }

  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.78;
  ctx.drawImage(getGlowSprite('#7dd3fc', 0.34, 64), knobX - 26, knobY - 26, 52, 52);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
  ctx.strokeStyle = 'rgba(247, 223, 164, 0.9)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(knobX, knobY, 22, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(254, 243, 199, 0.92)';
  ctx.beginPath();
  ctx.arc(knobX, knobY, 9, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * @deprecated kept for API compatibility — GameEngine should call
 * fx/frame.ts renderGameFrameFx(ctx, state, fx).
 */
export function renderGameFrame(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  ctx.fillStyle = state.theme.bgPrimary;
  ctx.fillRect(0, 0, state.width, state.height);
  const halfW = state.width * 0.5;
  const halfH = state.height * 0.5;
  const camX = state.cameraX + state.shakeX;
  const camY = state.cameraY + state.shakeY;
  const vb: ViewBounds = { minX: camX - halfW - 96, maxX: camX + halfW + 96, minY: camY - halfH - 96, maxY: camY + halfH + 96 };
  ctx.save();
  ctx.translate(halfW - camX, halfH - camY);
  beginWorldTransform(ctx);
  drawGroundEffects(ctx, state);
  drawPickups(ctx, state, vb);
  const ne = state.enemyCount ?? state.enemies.length;
  for (let i = 0; i < ne; i++) drawEnemy(ctx, state.enemies[i], state.time);
  drawRemotePlayers(ctx, state);
  drawOrbitals(ctx, state);
  drawProjectiles(ctx, state, vb);
  drawMapLandmarks(ctx, state, 'front');
  drawForegroundEffects(ctx, state);
  ctx.restore();
  drawOffscreenIndicators(ctx, state);
  drawVirtualJoystick(ctx, state.joystick);
}
