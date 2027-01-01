/**
 * frame.ts — FxDirector (owns all FX state) + renderGameFrameFx (draw order).
 * This is the single integration seam for the engine:
 *
 *   const fx = new FxDirector(import.meta.env.BASE_URL, stage.theme);
 *   loop:   const simDt = fx.hitstop.filter(dt); step(simDt); fx.update(dt);
 *   render: renderGameFrameFx(ctx, state, fx);
 *   events: fx.onBossSpawn / onBossPhase / onBossKilled / onChestOpen /
 *           onEventStart / onHazardImpact / onEnemyHit / onPlayerHurt
 *   quality: fx.setQuality('high' | 'low'); canvas DPR = renderDpr()
 *
 * Layer order:
 *   floor -> hazards(ground) -> telegraphs -> event objects -> sanctuary ->
 *   ground FX -> pickups -> boss presence -> enemies (y-sorted) -> player ->
 *   orbitals -> projectiles -> slashes/lightning -> hazards(top) ->
 *   [LIGHTING: multiply + fog + grade + tint + vision + vignette] ->
 *   ambient motes -> shockwaves/pillars -> particles -> damage numbers ->
 *   screen overlays (rays, arrival bars, flashes) -> indicators -> joystick
 */
import type { EffectEntity, EnemyEntity, StageTheme } from '../../types/game';
import {
  drawEnemy as drawEnemyLegacy,
  drawEnemyFast,
  drawForegroundEffects,
  drawGroundEffects,
  drawOffscreenIndicators,
  drawOrbitals,
  drawPickups,
  drawPlayerHpBar,
  drawProjectiles,
  drawRemotePlayers,
  drawVirtualJoystick,
  beginWorldTransform,
  type RenderFrameState,
  type VirtualJoystickState,
} from '../renderer';
import { drawSanctuaryAuraFx } from './aura';
import { drawAmbient } from './ambient';
import { ArenaBackground } from './background';
import { drawBoss, isBossEntity } from './bossFx';
import { DamageNumberPool } from './damageNumbers';
import { drawEventObjects, drawRoleEnemy } from './eventFx';
import { drawHazardsGround, drawHazardsTop } from './hazards';
import { Hitstop, SpringBank, ScaleSpring, TraumaShake, type ShakeOffset } from './juice';
import { AtmosphereLayer } from './lighting';
import { ParticlePool } from './particles';
import { renderQuality, setRenderQuality, type RenderQualityLevel } from './quality';
import { drawCrescentSlash, drawLightning } from './slash';
import { Spectacle, explosionBurst } from './spectacle';
import { FacingTracker, drawPlayerPolished } from './sprites';
import type { StageArt } from './stageArt';
import { drawTelegraphs } from './telegraphs';

export interface ViewBoundsLike {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Optional overrides (kept for backwards compatibility; all default to renderer.ts). */
export interface LegacyDrawHooks {
  drawGroundEffects?: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
  drawPickups?: (ctx: CanvasRenderingContext2D, state: RenderFrameState, vb: ViewBoundsLike) => void;
  drawEnemy?: (ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number) => void;
  drawOrbitals?: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
  drawProjectiles?: (ctx: CanvasRenderingContext2D, state: RenderFrameState, vb: ViewBoundsLike) => void;
  drawForegroundEffects?: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
  drawOffscreenIndicators?: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
  drawVirtualJoystick?: (ctx: CanvasRenderingContext2D, j: VirtualJoystickState) => void;
  drawPlayerHpBar?: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
}

export interface RenderStats {
  /** EMA of CPU ms spent inside renderGameFrameFx */
  renderMs: number;
  /** last frame */
  lastMs: number;
  enemiesDrawn: number;
  particles: number;
  lights: number;
}

export class FxDirector {
  readonly background: ArenaBackground;
  readonly atmosphere: AtmosphereLayer;
  readonly particles = new ParticlePool(1400);
  readonly damage = new DamageNumberPool(96);
  readonly shake = new TraumaShake();
  readonly hitstop = new Hitstop();
  readonly enemySprings = new SpringBank();
  readonly playerSpring = new ScaleSpring();
  readonly spectacle = new Spectacle();
  readonly facing = new FacingTracker();
  readonly quality = renderQuality;
  readonly stats: RenderStats = { renderMs: 0, lastMs: 0, enemiesDrawn: 0, particles: 0, lights: 0 };
  shakeOffset: ShakeOffset = { x: 0, y: 0, rot: 0 };
  /** set false to A/B against an unlit frame quickly */
  lightingEnabled = true;
  readonly theme: StageTheme;

  constructor(baseUrl: string, theme: StageTheme) {
    this.theme = theme;
    this.background = new ArenaBackground(baseUrl, theme.tileStyle, theme.bgPrimary);
    this.atmosphere = new AtmosphereLayer(baseUrl);
    this.spectacle.onExplode = (x, y, size, color, core) => {
      explosionBurst(this.particles, this.spectacle, x, y, size, color, core);
      this.addTrauma(0.22 * size);
    };
  }

  get art(): StageArt {
    return this.background.stageArt;
  }

  /** 'low' = reduce effects (fewer particles/lights, no bloom/trails, DPR ≤ 1.25, softer shake/flash). */
  setQuality(level: RenderQualityLevel | boolean): void {
    setRenderQuality(typeof level === 'boolean' ? (level ? 'low' : 'high') : level);
    if (this.particles.count > renderQuality.particleCap) this.particles.count = renderQuality.particleCap;
  }

  /** Real-time update (runs during hitstop too, so sparks keep flying). */
  update(dt: number): void {
    const s = this.shake.update(dt);
    const k = renderQuality.shakeScale;
    this.shakeOffset.x = s.x * k;
    this.shakeOffset.y = s.y * k;
    this.shakeOffset.rot = s.rot * k;
    this.particles.update(dt);
    this.damage.update(dt);
    this.enemySprings.update(dt);
    this.playerSpring.update(dt);
    this.spectacle.update(dt);
  }

  addTrauma(amount: number, dirX = 0, dirY = 0): void {
    this.shake.addTrauma(amount, dirX, dirY);
  }

  // --- event helpers to call from GameEngine -------------------------------
  onEnemyHit(e: EnemyEntity, _amount: number, _kx: number, _ky: number, isBig: boolean): void {
    this.enemySprings.kick(e.id, isBig ? -5 : -3);
    if (isBig) this.hitstop.trigger(0.03);
  }

  onPlayerHurt(): void {
    this.shake.addTrauma(0.28);
    this.hitstop.trigger(0.04);
    this.playerSpring.impulse(-4.5);
    this.spectacle.flash('#ff1e3c', 0.18, 2.5);
  }

  /** Boss enters the arena. Final boss: letterbox + beacon + big quake. */
  onBossSpawn(x: number, y: number, isFinal: boolean, color = isFinal ? '#f43f5e' : '#fbbf24'): void {
    const sp = this.spectacle;
    sp.ring(x, y, 20, isFinal ? 520 : 300, isFinal ? 1.2 : 0.8, color, isFinal ? 10 : 6, 0.55);
    sp.ring(x, y, 10, isFinal ? 360 : 200, isFinal ? 0.9 : 0.6, '#ffffff', 4, 0.55);
    sp.pillar(x, y, isFinal ? 1.8 : 1.1, color, isFinal ? 140 : 80, isFinal ? 900 : 600);
    this.particles.emit({ x, y, count: isFinal ? 60 : 30, color, shape: 'ember', speed: [120, 520], life: [0.5, 1.2], size: [1.5, 3.5], drag: 2 });
    this.particles.emit({ x, y, count: isFinal ? 24 : 12, color: '#3b2a4a', shape: 'smoke', speed: [40, 160], life: [0.8, 1.4], size: [14, 26], additive: false, drag: 1.4 });
    this.addTrauma(isFinal ? 0.55 : 0.35);
    sp.flash(isFinal ? '#2a0008' : '#ffffff', isFinal ? 0.55 : 0.25, isFinal ? 1.2 : 3);
    if (isFinal) sp.startArrival(x, y, color);
  }

  /** Boss crossed a phase threshold. */
  onBossPhase(x: number, y: number, isFinal: boolean, color = '#ffffff'): void {
    const sp = this.spectacle;
    this.hitstop.trigger(0.09);
    this.addTrauma(isFinal ? 0.45 : 0.3);
    sp.ring(x, y, 30, isFinal ? 420 : 280, 0.7, color, 8, 0.55);
    sp.ring(x, y, 20, isFinal ? 300 : 200, 0.55, '#fde68a', 4, 0.55);
    sp.flash('#ffffff', isFinal ? 0.45 : 0.3, 2.6);
    this.particles.emit({ x, y, count: 40, color: '#fde68a', shape: 'spark', speed: [200, 620], life: [0.25, 0.5], size: [2, 4], drag: 3 });
    this.particles.emit({ x, y, count: 18, color, shape: 'shard', speed: [120, 420], life: [0.4, 0.8], size: [4, 9], gravity: 280, spin: 12, additive: false });
  }

  /** Boss died. Chain explosions + rays (+ whiteout for the final boss). */
  onBossKilled(x?: number, y?: number, isFinal = true, color = isFinal ? '#f43f5e' : '#fbbf24'): void {
    this.shake.addTrauma(0.65);
    this.hitstop.trigger(0.12);
    if (x === undefined || y === undefined) return;
    const sp = this.spectacle;
    sp.chain(x, y, isFinal ? 14 : 7, isFinal ? 150 : 90, isFinal ? 1.8 : 0.9, color, '#fde68a');
    sp.ring(x, y, 20, isFinal ? 900 : 480, isFinal ? 1.6 : 1.0, '#ffffff', 12, 0.6);
    sp.ring(x, y, 10, isFinal ? 640 : 340, isFinal ? 1.3 : 0.8, color, 8, 0.6);
    sp.startRays(x, y, isFinal ? '#fff1c1' : '#fde68a', isFinal ? 2.4 : 1.3);
    sp.flash('#ffffff', isFinal ? 0.95 : 0.5, isFinal ? 0.7 : 2.2);
    explosionBurst(this.particles, sp, x, y, isFinal ? 2.2 : 1.5, color, '#fde68a');
  }

  onMiniBossKilled(x?: number, y?: number): void {
    if (x !== undefined && y !== undefined) {
      this.onBossKilled(x, y, false);
      return;
    }
    this.shake.addTrauma(0.35);
    this.hitstop.trigger(0.06);
  }

  /** Reward chest opened (in world). tier: common | rare | epic | legendary */
  onChestOpen(x: number, y: number, tier: string = 'common'): void {
    const col = tier === 'legendary' ? '#fbbf24' : tier === 'epic' ? '#e879f9' : tier === 'rare' ? '#7dd3fc' : '#ffd27a';
    const big = tier === 'legendary' || tier === 'epic';
    const sp = this.spectacle;
    sp.pillar(x, y, big ? 1.8 : 1.2, col, big ? 110 : 70, big ? 900 : 600);
    sp.ring(x, y, 10, big ? 360 : 220, 0.8, col, 6, 0.55);
    sp.flash(col, big ? 0.45 : 0.25, 2);
    this.addTrauma(big ? 0.25 : 0.15);
    this.particles.emit({ x, y: y - 6, count: big ? 70 : 36, color: col, shape: 'ember', angle: -Math.PI / 2, spread: 1.4, speed: [150, 560], life: [0.6, 1.3], size: [1.5, 3.2], gravity: 120, drag: 1.4 });
    this.particles.emit({ x, y, count: big ? 24 : 12, color: '#fff7d6', shape: 'star', speed: [80, 300], life: [0.4, 0.8], size: [3, 6], spin: 6 });
  }

  /** A run event started (banner is UI's job; this is the in-world cue). */
  onEventStart(kind: string, x: number, y: number, color = '#f0abfc'): void {
    const sp = this.spectacle;
    const blood = kind === 'blood_moon';
    sp.ring(x, y, 40, 900, 1.2, blood ? '#dc2626' : color, 6, 0.6);
    sp.flash(blood ? '#7f1d1d' : color, blood ? 0.4 : 0.15, 1.5);
    this.addTrauma(blood ? 0.35 : 0.15);
  }

  /** Hazard impact (meteor, pillar slam…). */
  onHazardImpact(x: number, y: number, r = 80, color = '#fdba74'): void {
    this.spectacle.ring(x, y, r * 0.3, r * 1.8, 0.5, color, 5, 0.55);
    this.particles.emit({ x, y, count: 14, color, shape: 'ember', speed: [80, 320], life: [0.3, 0.7], size: [1.5, 3], drag: 2.5 });
    this.particles.emit({ x, y, count: 8, color: '#2a2233', shape: 'smoke', speed: [30, 120], life: [0.6, 1.1], size: [10, 18], additive: false, drag: 1.6 });
    this.addTrauma(0.22);
  }

  /** Big generic shockwave (e.g. revive, screen-clear nova). */
  onShockwave(x: number, y: number, radius: number, color = '#ffffff'): void {
    this.spectacle.ring(x, y, 10, radius, 0.7, color, 7, 0.6);
    this.addTrauma(0.3);
  }
}

// ------------------------------------------------------------ frame render
const scratchVisible: EnemyEntity[] = [];
const scratchBosses: EnemyEntity[] = [];
const byY = (a: EnemyEntity, b: EnemyEntity): number => a.y - b.y;
const vb: ViewBoundsLike = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const NO_HOOKS: LegacyDrawHooks = {};

export function renderGameFrameFx(
  ctx: CanvasRenderingContext2D,
  state: RenderFrameState,
  fx: FxDirector,
  hooks: LegacyDrawHooks = NO_HOOKS
): void {
  const t0 = performance.now();
  const { width, height, time } = state;
  const world = state.world;
  const so = fx.shakeOffset;
  const camX = state.cameraX + state.shakeX + so.x;
  const camY = state.cameraY + state.shakeY + so.y;
  const zoom = state.cameraZoom && state.cameraZoom > 0 ? state.cameraZoom : 1;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const visHalfW = halfW / zoom;
  const visHalfH = halfH / zoom;
  const m = 96;
  vb.minX = camX - visHalfW - m;
  vb.maxX = camX + visHalfW + m;
  vb.minY = camY - visHalfH - m;
  vb.maxY = camY + visHalfH + m;

  // facing for 8-dir sprites: engine vector > world vector > derived from velocity
  const p = state.player;
  const dir =
    p.faceX !== undefined && p.faceY !== undefined
      ? fx.facing.update(p.faceX, p.faceY)
      : world
        ? fx.facing.update(world.faceX, world.faceY)
        : fx.facing.update(p.vx, p.vy);

  const hasRot = Math.abs(so.rot) > 0.0002;
  if (hasRot) {
    ctx.save();
    ctx.translate(halfW, halfH);
    ctx.rotate(so.rot);
    ctx.translate(-halfW, -halfH);
  }

  // 1) floor (shaken camera)
  fx.background.draw(ctx, width, height, camX, camY);

  // 2) world
  ctx.save();
  ctx.translate(halfW, halfH);
  if (zoom !== 1) ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  beginWorldTransform(ctx);
  if (world) {
    drawHazardsGround(ctx, world.hazards, time);
    drawTelegraphs(ctx, world.telegraphs, time);
    drawEventObjects(ctx, world.eventObjects, time);
  }
  drawSanctuaryAuraFx(ctx, state.sanctuaryAura, p.x, p.y, time);
  (hooks.drawGroundEffects ?? drawGroundEffects)(ctx, state);
  (hooks.drawPickups ?? drawPickups)(ctx, state, vb);

  // enemies: culled, y-sorted (high quality) so lower sprites overlap higher; bosses on top
  scratchVisible.length = 0;
  scratchBosses.length = 0;
  const enemies = state.enemies;
  const ne = state.enemyCount ?? enemies.length;
  for (let i = 0; i < ne; i++) {
    const e = enemies[i];
    const big = isBossEntity(e) || !!e.role;
    const pad = big ? e.radius * 3 : e.radius * 2;
    if (e.x < vb.minX - pad || e.x > vb.maxX + pad || e.y < vb.minY - pad || e.y > vb.maxY + pad) continue;
    if (big) scratchBosses.push(e);
    else scratchVisible.push(e);
  }
  if (renderQuality.ySort && scratchVisible.length > 1 && scratchVisible.length <= 260) {
    scratchVisible.sort(byY);
  }
  const custom = hooks.drawEnemy && hooks.drawEnemy !== drawEnemyLegacy ? hooks.drawEnemy : null;
  const drawMobShadows = scratchVisible.length <= 160;
  for (let i = 0; i < scratchVisible.length; i++) {
    const e = scratchVisible[i];
    if (custom) {
      custom(ctx, e, time);
      continue;
    }
    const [sx, sy] = fx.enemySprings.xy(e.id);
    drawEnemyFast(ctx, e, time, sx, sy, drawMobShadows);
  }
  if (scratchBosses.length > 1) scratchBosses.sort(byY);
  for (let i = 0; i < scratchBosses.length; i++) {
    const e = scratchBosses[i];
    if (e.role) drawRoleEnemy(ctx, e, time);
    else {
      const [sx, sy] = fx.enemySprings.xy(e.id);
      drawBoss(ctx, e, time, sx, sy);
    }
  }
  fx.stats.enemiesDrawn = scratchVisible.length + scratchBosses.length;

  drawRemotePlayers(ctx, state);
  drawPlayerPolished(ctx, p, time, { squash: fx.playerSpring.xy, dir });
  (hooks.drawPlayerHpBar ?? drawPlayerHpBar)(ctx, state);
  (hooks.drawOrbitals ?? drawOrbitals)(ctx, state);
  (hooks.drawProjectiles ?? drawProjectiles)(ctx, state, vb);

  const effects: EffectEntity[] = state.effects;
  const nfx = state.effectCount ?? effects.length;
  for (let i = 0; i < nfx; i++) {
    const ef = effects[i];
    if (ef.kind === 'arc_slash' || ef.kind === 'tidal_crescent') drawCrescentSlash(ctx, ef);
    else if (ef.kind === 'lightning_bolt') drawLightning(ctx, ef, time);
  }
  (hooks.drawForegroundEffects ?? drawForegroundEffects)(ctx, state);
  if (world) drawHazardsTop(ctx, world.hazards, time);
  ctx.restore();

  // 3) atmosphere (screen space)
  if (fx.lightingEnabled) {
    fx.atmosphere.begin();
    fx.atmosphere.collect(state, fx.art, vb.minX, vb.minY, vb.maxX, vb.maxY);
    const hpRatio = p.hp / Math.max(1, p.maxHp);
    fx.atmosphere.render(ctx, width, height, camX, camY, time, fx.art, hpRatio, state);
  }
  drawAmbient(ctx, fx.theme.tileStyle, width, height, camX, camY, time);

  // 4) emissive + UI-in-world layers, unaffected by darkness
  ctx.save();
  ctx.translate(halfW - camX, halfH - camY);
  fx.spectacle.drawWorld(ctx);
  fx.particles.draw(ctx, vb.minX, vb.minY, vb.maxX, vb.maxY);
  fx.damage.draw(ctx);
  ctx.restore();
  if (hasRot) ctx.restore(); // shake rotation

  // 5) screen overlays / indicators / joystick (never shaken, never darkened)
  fx.spectacle.drawScreen(ctx, width, height, camX, camY, time);
  if (state.screenFlash.alpha > 0.005) {
    ctx.save();
    ctx.globalAlpha = state.screenFlash.alpha * renderQuality.flashScale;
    ctx.fillStyle = state.screenFlash.color;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
  if (world?.runPhase === 'final') drawFinalPhaseEdge(ctx, width, height, time);
  (hooks.drawOffscreenIndicators ?? drawOffscreenIndicators)(ctx, state);
  (hooks.drawVirtualJoystick ?? drawVirtualJoystick)(ctx, state.joystick);

  const dt = performance.now() - t0;
  fx.stats.lastMs = dt;
  fx.stats.renderMs = fx.stats.renderMs === 0 ? dt : fx.stats.renderMs * 0.92 + dt * 0.08;
  fx.stats.particles = fx.particles.count;
  fx.stats.lights = fx.lightingEnabled ? fx.atmosphere.lastLightCount : 0;
}

/** Subtle crimson pulse on the screen edges while the final boss is alive (count-up phase). */
function drawFinalPhaseEdge(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
  const a = 0.1 + 0.08 * Math.sin(time * 3);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = a * renderQuality.flashScale + 0.04;
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(0, 0, width, 4);
  ctx.fillRect(0, height - 4, width, 4);
  ctx.fillRect(0, 0, 4, height);
  ctx.fillRect(width - 4, 0, 4, height);
  ctx.restore();
}
