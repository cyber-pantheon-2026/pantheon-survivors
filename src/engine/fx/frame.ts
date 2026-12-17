/**
 * frame.ts — FxDirector (owns all FX state) + renderGameFrameFx (new draw
 * order). This is the single integration seam for Game Dev.
 *
 * Drop-in target: src/engine/fx/frame.ts
 *
 * Integration (summary — full steps in pantheon_survivors_art_direction.md §8):
 *   1. renderer.ts: add `export` to drawSanctuaryAura, drawGroundEffects,
 *      drawPickups, drawEnemy, drawOrbitals, drawProjectiles,
 *      drawForegroundEffects, drawOffscreenIndicators, drawVirtualJoystick,
 *      and export `interface ViewBounds`.
 *   2. GameEngine: `private fx = new FxDirector(import.meta.env.BASE_URL, this.stage.theme)`
 *   3. GameEngine.loop: `const simDt = this.fx.hitstop.filter(dt); if (simDt>0) this.step(simDt); this.fx.update(dt);`
 *   4. GameEngine.render(): call `renderGameFrameFx(this.ctx, state, this.fx, hooks)`
 *      instead of `renderGameFrame(this.ctx, state)`.
 */
import type { StageTheme } from '../../types/game';
import type { EffectEntity, EnemyEntity, RenderFrameState, VirtualJoystickState } from '../renderer';
import { drawBossPresence, drawSanctuaryAuraFx } from './aura';
import { ArenaBackground } from './background';
import { DamageNumberPool } from './damageNumbers';
import { Hitstop, SpringBank, ScaleSpring, TraumaShake, type ShakeOffset } from './juice';
import { AtmosphereLayer } from './lighting';
import { ParticlePool } from './particles';
import { drawCrescentSlash, drawLightning } from './slash';
import { drawPlayerPolished } from './sprites';
import type { StageArt } from './stageArt';

export interface ViewBoundsLike {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Existing renderer.ts functions, passed in once they are exported. */
export interface LegacyDrawHooks {
  drawGroundEffects: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
  drawPickups: (ctx: CanvasRenderingContext2D, state: RenderFrameState, vb: ViewBoundsLike) => void;
  drawEnemy: (ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number) => void;
  drawOrbitals: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
  drawProjectiles: (ctx: CanvasRenderingContext2D, state: RenderFrameState, vb: ViewBoundsLike) => void;
  /** legacy foreground effects; receives a filtered state WITHOUT slash/lightning kinds */
  drawForegroundEffects: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
  drawOffscreenIndicators: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
  drawVirtualJoystick: (ctx: CanvasRenderingContext2D, j: VirtualJoystickState) => void;
  /** optional: HP bar under the player (extract lines L1252-1271 of drawPlayer) */
  drawPlayerHpBar?: (ctx: CanvasRenderingContext2D, state: RenderFrameState) => void;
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
  shakeOffset: ShakeOffset = { x: 0, y: 0, rot: 0 };
  /** set false to A/B against the legacy renderer quickly */
  lightingEnabled = true;

  constructor(baseUrl: string, theme: StageTheme) {
    this.background = new ArenaBackground(baseUrl, theme.tileStyle, theme.bgPrimary);
    this.atmosphere = new AtmosphereLayer(baseUrl);
  }

  get art(): StageArt {
    return this.background.stageArt;
  }

  /** Real-time update (runs during hitstop too, so sparks keep flying). */
  update(dt: number): void {
    this.shakeOffset = this.shake.update(dt);
    this.particles.update(dt);
    this.damage.update(dt);
    this.enemySprings.update(dt);
    this.playerSpring.update(dt);
  }

  // --- event helpers to call from GameEngine -------------------------------
  onEnemyHit(e: EnemyEntity, amount: number, kx: number, ky: number, isBig: boolean): void {
    this.enemySprings.kick(e.id, isBig ? -5 : -3);
    if (isBig) this.hitstop.trigger(0.03);
  }
  onPlayerHurt(): void {
    this.shake.addTrauma(0.38);
    this.hitstop.trigger(0.05);
    this.playerSpring.impulse(-4.5);
  }
  onBossKilled(): void {
    this.shake.addTrauma(0.85);
    this.hitstop.trigger(0.1);
  }
  onMiniBossKilled(): void {
    this.shake.addTrauma(0.5);
    this.hitstop.trigger(0.06);
  }
}

const SLASH_KINDS = new Set<EffectEntity['kind']>(['arc_slash', 'tidal_crescent', 'lightning_bolt']);

/**
 * Replacement for renderer.ts renderGameFrame (L1834-1925) with the new
 * layer order:
 *   floor -> ground FX -> pickups -> enemies -> player -> weapons
 *   -> slashes/lightning -> [LIGHTING: multiply + fog + grade + vignette]
 *   -> additive particles -> damage numbers -> flash -> indicators -> joystick
 */
export function renderGameFrameFx(
  ctx: CanvasRenderingContext2D,
  state: RenderFrameState,
  fx: FxDirector,
  hooks: LegacyDrawHooks
): void {
  const { width, height, time } = state;
  const so = fx.shakeOffset;
  // legacy shake (GameEngine.shakeX/Y) + trauma shake, so migration can be gradual
  const camX = state.cameraX + state.shakeX + so.x;
  const camY = state.cameraY + state.shakeY + so.y;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const m = 96;
  const vb: ViewBoundsLike = { minX: camX - halfW - m, maxX: camX + halfW + m, minY: camY - halfH - m, maxY: camY + halfH + m };

  ctx.save();
  if (so.rot !== 0) {
    ctx.translate(halfW, halfH);
    ctx.rotate(so.rot);
    ctx.translate(-halfW, -halfH);
  }

  // 1) floor (shaken camera — fixes floor not shaking)
  fx.background.draw(ctx, width, height, camX, camY);

  // 2) world
  ctx.save();
  ctx.translate(halfW - camX, halfH - camY);
  drawSanctuaryAuraFx(ctx, state.sanctuaryAura, state.player.x, state.player.y, time);
  hooks.drawGroundEffects(ctx, state);
  hooks.drawPickups(ctx, state, vb);

  // enemies: y-sorted so lower sprites overlap higher ones (depth!), bosses on top
  const visible: EnemyEntity[] = [];
  const bosses: EnemyEntity[] = [];
  for (const e of state.enemies) {
    if (e.x < vb.minX - 60 || e.x > vb.maxX + 60 || e.y < vb.minY - 60 || e.y > vb.maxY + 60) continue;
    (e.archetype.isBoss || e.archetype.isMiniBoss ? bosses : visible).push(e);
  }
  visible.sort((a, b) => a.y - b.y);
  for (const e of bosses) drawBossPresence(ctx, e.x, e.y, e.radius, !!e.archetype.isBoss, time);
  for (const e of visible) drawEnemyWithSquash(ctx, e, time, fx, hooks);
  for (const e of bosses) drawEnemyWithSquash(ctx, e, time, fx, hooks);

  drawPlayerPolished(ctx, state.player, time, { squash: fx.playerSpring.xy });
  hooks.drawPlayerHpBar?.(ctx, state);
  hooks.drawOrbitals(ctx, state);
  hooks.drawProjectiles(ctx, state, vb);

  for (const ef of state.effects) {
    if (ef.kind === 'arc_slash' || ef.kind === 'tidal_crescent') drawCrescentSlash(ctx, ef);
    else if (ef.kind === 'lightning_bolt') drawLightning(ctx, ef, time);
  }
  hooks.drawForegroundEffects(ctx, { ...state, effects: state.effects.filter((e) => !SLASH_KINDS.has(e.kind)) });
  ctx.restore();

  // 3) atmosphere (screen space)
  if (fx.lightingEnabled) {
    fx.atmosphere.begin();
    fx.atmosphere.collect(state, fx.art);
    const hpRatio = state.player.hp / Math.max(1, state.player.maxHp);
    fx.atmosphere.render(ctx, width, height, camX, camY, time, fx.art, hpRatio);
  }

  // 4) emissive + UI-in-world layers, unaffected by darkness
  ctx.save();
  ctx.translate(halfW - camX, halfH - camY);
  fx.particles.draw(ctx, vb.minX, vb.minY, vb.maxX, vb.maxY);
  fx.damage.draw(ctx);
  ctx.restore();
  ctx.restore(); // shake rotation

  // 5) flash / indicators / joystick (never shaken, never darkened)
  if (state.screenFlash.alpha > 0.005) {
    ctx.save();
    ctx.globalAlpha = state.screenFlash.alpha;
    ctx.fillStyle = state.screenFlash.color;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
  hooks.drawOffscreenIndicators(ctx, state);
  hooks.drawVirtualJoystick(ctx, state.joystick);
}

function drawEnemyWithSquash(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  time: number,
  fx: FxDirector,
  hooks: LegacyDrawHooks
): void {
  const [sx, sy] = fx.enemySprings.xy(e.id);
  if (sx === 1 && sy === 1) {
    hooks.drawEnemy(ctx, e, time);
    return;
  }
  // squash around the enemy's feet
  const fy = e.y + e.radius * 0.8;
  ctx.save();
  ctx.translate(e.x, fy);
  ctx.scale(sx, sy);
  ctx.translate(-e.x, -fy);
  hooks.drawEnemy(ctx, e, time);
  ctx.restore();
}
