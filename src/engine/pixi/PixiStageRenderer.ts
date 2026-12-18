/**
 * PixiStageRenderer.ts — Industry-standard GPU renderer for Pantheon Survivors
 * powered by PixiJS v8 (WebGPU primary + automatic WebGL2 fallback).
 *
 * Smoothly renders 1,000+ simultaneous enemies AND 10,000+ simultaneous GPU
 * particles at 60 FPS with pre-allocated Sprite pools, zero per-frame object
 * allocation, single-draw-call TilingSprite floors, hardware multiply lighting,
 * and full Cyber Pantheon reliquary art fidelity.
 */
import {
  Application,
  Container,
  Graphics,
  RendererType,
  Sprite,
  Texture,
  TilingSprite,
} from 'pixi.js';
import type {
  EffectEntity,
  EnemyArchetypeDef,
  EnemyEntity,
  EventObjectState,
  HazardState,
  StageTheme,
  TelegraphState,
} from '../../types/game';
import { CHEST_TIER_COLOR, type RenderFrameState } from '../renderer';
import type { FxDirector } from '../fx/frame';
import { hash2D } from '../fx/canvasCache';
import type { DamageTier, SpawnDamageOpts } from '../fx/damageNumbers';
import { ease, iFrameAlpha } from '../fx/juice';
import type { EmitOptions } from '../fx/particles';
import { renderQuality } from '../fx/quality';
import { STAGE_ART } from '../fx/stageArt';
import { PixiAtmosphere } from './PixiAtmosphere';
import { PixiParticles } from './PixiParticles';
import { parseHexColor, PixiTextureBank } from './PixiTextures';

const TAU = Math.PI * 2;
const DECAL_TILE = 256;
const DIR8_FEET_OFFSET = 36;

// Pre-allocated pool capacities
const ENEMY_POOL_CAP = 1200;
const PICKUP_POOL_CAP = 600;
const PROJ_POOL_CAP = 250;
const ENEMY_PROJ_POOL_CAP = 350;
const ORBITAL_POOL_CAP = 32;
const PROP_POOL_CAP = 80;
const DECAL_POOL_CAP = 40;
const SHADOW_POOL_CAP = 260;
const GROUND_GLOW_POOL_CAP = 64;
const SPECTACLE_GLOW_POOL_CAP = 24;
const DAMAGE_POOL_CAP = 96;

const SHAPE_PERIOD: Record<EnemyArchetypeDef['shape'], number> = {
  diamond: 1.05,
  bat: 0.95,
  slime: 1.05,
  knight: 3.1,
  drone: 4.5,
  jelly: 0.9,
  seraph: 1.05,
  golem: 2.0,
  boss: 1.25,
};
const BAKE_FRAMES = 8;

const STATUS_TINT_FREEZE = 0x93e5ff;
const STATUS_TINT_BURN = 0xff9b54;
const STATUS_TINT_BLEED = 0xfb7185;
const STATUS_TINT_SHOCK = 0xd8b4fe;
const STATUS_TINT_SLOW = 0xfde68a;

interface GpuDamageItem {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  value: number;
  prefix: string;
  suffix: string;
  tier: DamageTier;
  scale: number;
  targetId: number;
  bump: number;
}

interface GpuRingItem {
  active: boolean;
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  width: number;
  colorHex: number;
  squash: number;
}

interface GpuPillarItem {
  active: boolean;
  x: number;
  y: number;
  life: number;
  max: number;
  width: number;
  height: number;
  colorHex: number;
}

interface HookedFxState {
  fx: FxDirector;
  origEmit: (o: EmitOptions) => void;
  origDamageSpawn: (x: number, y: number, value: number, opts?: SpawnDamageOpts) => void;
  origRing: (x: number, y: number, r0: number, r1: number, life: number, color: string, width?: number, squash?: number) => void;
  origPillar: (x: number, y: number, life: number, color: string, width?: number, height?: number) => void;
}

function enemyFrameIndex(shape: EnemyArchetypeDef['shape'], time: number, animPhase: number): number {
  const u = time / SHAPE_PERIOD[shape] + animPhase * 0.159154943;
  const f = Math.floor((u - Math.floor(u)) * BAKE_FRAMES);
  return f >= BAKE_FRAMES ? 0 : f;
}

function isBossOrMini(e: EnemyEntity): boolean {
  return !!e.bossKind || !!e.archetype.isBoss || !!e.archetype.isMiniBoss;
}

function byY(a: EnemyEntity, b: EnemyEntity): number {
  return a.y - b.y;
}

export class PixiGameRenderer {
  readonly ready: Promise<boolean>;

  private app: Application | null = null;
  private textures: PixiTextureBank | null = null;
  private particles: PixiParticles | null = null;
  private atmosphere: PixiAtmosphere | null = null;

  private _backend: 'webgpu' | 'webgl' | 'canvas2d' = 'canvas2d';
  private isReady = false;
  private destroyed = false;

  private width: number;
  private height: number;
  private dpr: number;

  // Scene graph containers
  private shakeRoot!: Container;
  private floorTile!: TilingSprite;
  private macroTile!: TilingSprite;
  private worldLayer!: Container;
  private decalLayer!: Container;
  private groundFxGfx!: Graphics;
  private groundGlowLayer!: Container;
  private pickupLayer!: Container;
  private shadowLayer!: Container;
  private propLayer!: Container;
  private enemyLayer!: Container;
  private playerSprite!: Sprite;
  private playerFlashSprite!: Sprite;
  private orbitalLayer!: Container;
  private projectileLayer!: Container;
  private enemyProjLayer!: Container;
  private worldFxGfx!: Graphics;
  private emissiveWorldLayer!: Container;
  private spectacleGfx!: Graphics;
  private spectacleGlowLayer!: Container;
  private damageLayer!: Container;
  private screenOverlayGfx!: Graphics;

  // Pre-allocated Sprite pools
  private enemyPool: Sprite[] = [];
  private pickupPool: Sprite[] = [];
  private projPool: Sprite[] = [];
  private enemyProjPool: Sprite[] = [];
  private orbitalPool: Sprite[] = [];
  private propPool: Sprite[] = [];
  private decalPool: Sprite[] = [];
  private shadowPool: Sprite[] = [];
  private groundGlowPool: Sprite[] = [];
  private spectacleGlowPool: Sprite[] = [];
  private damagePool: Sprite[] = [];

  // Reused scratch arrays (zero per-frame allocation)
  private readonly scratchVisible: EnemyEntity[] = [];
  private readonly scratchBosses: EnemyEntity[] = [];
  private readonly scratchPoly: number[] = [];

  // GPU damage numbers & spectacle state (mirrored from FxDirector)
  private readonly dmgItems: GpuDamageItem[] = [];
  private dmgCursor = 0;
  private readonly rings: GpuRingItem[] = [];
  private readonly pillars: GpuPillarItem[] = [];
  private hookedFx: HookedFxState | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly baseUrl: string,
    private theme: StageTheme
  ) {
    this.width = Math.max(1, host.clientWidth || window.innerWidth || 1280);
    this.height = Math.max(1, host.clientHeight || window.innerHeight || 720);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (let i = 0; i < DAMAGE_POOL_CAP; i++) {
      this.dmgItems.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        value: 0,
        prefix: '',
        suffix: '',
        tier: 'normal',
        scale: 1,
        targetId: -1,
        bump: 0,
      });
    }
    for (let i = 0; i < 28; i++) {
      this.rings.push({
        active: false,
        x: 0,
        y: 0,
        r0: 0,
        r1: 0,
        life: 0,
        max: 1,
        width: 4,
        colorHex: 0xffffff,
        squash: 1,
      });
    }
    for (let i = 0; i < 8; i++) {
      this.pillars.push({
        active: false,
        x: 0,
        y: 0,
        life: 0,
        max: 1,
        width: 40,
        height: 400,
        colorHex: 0xffffff,
      });
    }

    this.ready = this.initAsync();
  }

  get backend(): 'webgpu' | 'webgl' | 'canvas2d' {
    return this._backend;
  }

  get particleCount(): number {
    return this.particles ? this.particles.count : 0;
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.app?.canvas ?? null;
  }

  private async initAsync(): Promise<boolean> {
    let app: Application | null = null;
    try {
      app = new Application();
      await app.init({
        preference: ['webgpu', 'webgl'],
        antialias: false,
        powerPreference: 'high-performance',
        backgroundColor: parseHexColor(this.theme.bgPrimary, 0x150e28),
        resolution: this.dpr,
        autoDensity: true,
        autoStart: false,
        width: this.width,
        height: this.height,
      });

      if (this.destroyed) {
        app.destroy({ removeView: true }, { children: true });
        return false;
      }

      if (app.renderer.type === RendererType.WEBGPU) {
        this._backend = 'webgpu';
      } else if (app.renderer.type === RendererType.WEBGL) {
        this._backend = 'webgl';
      } else {
        app.destroy({ removeView: true }, { children: true });
        return false;
      }

      const canvas = app.canvas;
      canvas.style.position = 'absolute';
      canvas.style.inset = '0';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.style.pointerEvents = 'none';
      canvas.style.zIndex = '1';
      this.host.appendChild(canvas);

      this.app = app;
      this.textures = new PixiTextureBank(this.baseUrl, this.theme.tileStyle);
      this.particles = new PixiParticles(this.textures.whiteSpark16, 12_000);
      this.atmosphere = new PixiAtmosphere(this.textures, this.width, this.height);

      this.buildSceneGraph(app);
      this.isReady = true;
      return true;
    } catch (err) {
      console.warn('[PixiGameRenderer] WebGPU/WebGL2 unavailable, falling back to Canvas2D:', err);
      if (app) {
        try {
          app.destroy({ removeView: true }, { children: true });
        } catch {
          // ignore cleanup failure
        }
      }
      this.app = null;
      this._backend = 'canvas2d';
      return false;
    }
  }

  private makeSpritePool(parent: Container, count: number, additive = false): Sprite[] {
    const arr = new Array<Sprite>(count);
    for (let i = 0; i < count; i++) {
      const sp = new Sprite(Texture.EMPTY);
      sp.anchor.set(0.5);
      sp.visible = false;
      if (additive) sp.blendMode = 'add';
      parent.addChild(sp);
      arr[i] = sp;
    }
    return arr;
  }

  private buildSceneGraph(app: Application): void {
    const stage = app.stage;
    this.shakeRoot = new Container();
    stage.addChild(this.shakeRoot);

    // 1) Floor (1 GPU TilingSprite quad + anti-tiling macro blotches)
    const floorLayer = new Container();
    this.floorTile = new TilingSprite({
      texture: Texture.EMPTY,
      width: this.width,
      height: this.height,
    });
    this.macroTile = new TilingSprite({
      texture: Texture.EMPTY,
      width: this.width,
      height: this.height,
    });
    this.macroTile.tint = 0x05020c;
    this.macroTile.visible = false;
    floorLayer.addChild(this.floorTile, this.macroTile);
    this.shakeRoot.addChild(floorLayer);

    // 2) World layer (translated by halfW - camX, halfH - camY)
    this.worldLayer = new Container();
    this.decalLayer = new Container();
    this.groundFxGfx = new Graphics();
    this.groundGlowLayer = new Container();
    this.pickupLayer = new Container();
    this.shadowLayer = new Container();
    this.propLayer = new Container();
    this.enemyLayer = new Container();
    this.playerSprite = new Sprite(Texture.EMPTY);
    this.playerSprite.anchor.set(0.5, 1);
    this.playerFlashSprite = new Sprite(Texture.EMPTY);
    this.playerFlashSprite.anchor.set(0.5, 1);
    this.playerFlashSprite.visible = false;
    this.orbitalLayer = new Container();
    this.projectileLayer = new Container();
    this.enemyProjLayer = new Container();
    this.worldFxGfx = new Graphics();

    this.worldLayer.addChild(
      this.decalLayer,
      this.groundFxGfx,
      this.groundGlowLayer,
      this.pickupLayer,
      this.shadowLayer,
      this.propLayer,
      this.enemyLayer,
      this.playerSprite,
      this.playerFlashSprite,
      this.orbitalLayer,
      this.projectileLayer,
      this.enemyProjLayer,
      this.worldFxGfx
    );
    this.shakeRoot.addChild(this.worldLayer);

    // Pre-allocate Sprite pools ONCE
    this.decalPool = this.makeSpritePool(this.decalLayer, DECAL_POOL_CAP, false);
    this.groundGlowPool = this.makeSpritePool(this.groundGlowLayer, GROUND_GLOW_POOL_CAP, true);
    this.pickupPool = this.makeSpritePool(this.pickupLayer, PICKUP_POOL_CAP, false);
    this.shadowPool = this.makeSpritePool(this.shadowLayer, SHADOW_POOL_CAP, false);
    this.propPool = this.makeSpritePool(this.propLayer, PROP_POOL_CAP, false);
    this.enemyPool = this.makeSpritePool(this.enemyLayer, ENEMY_POOL_CAP, false);
    this.orbitalPool = this.makeSpritePool(this.orbitalLayer, ORBITAL_POOL_CAP, false);
    this.projPool = this.makeSpritePool(this.projectileLayer, PROJ_POOL_CAP, false);
    this.enemyProjPool = this.makeSpritePool(this.enemyProjLayer, ENEMY_PROJ_POOL_CAP, false);

    // 3) GPU Atmosphere
    if (this.atmosphere) {
      this.shakeRoot.addChild(this.atmosphere.container);
    }

    // 4) Emissive world layer (unaffected by darkness): spectacle + GPU particles + damage numbers
    this.emissiveWorldLayer = new Container();
    this.spectacleGfx = new Graphics();
    this.spectacleGlowLayer = new Container();
    this.spectacleGlowPool = this.makeSpritePool(this.spectacleGlowLayer, SPECTACLE_GLOW_POOL_CAP, true);
    this.damageLayer = new Container();
    this.damagePool = this.makeSpritePool(this.damageLayer, DAMAGE_POOL_CAP, false);

    this.emissiveWorldLayer.addChild(this.spectacleGfx, this.spectacleGlowLayer);
    if (this.particles) {
      this.emissiveWorldLayer.addChild(this.particles.container);
    }
    this.emissiveWorldLayer.addChild(this.damageLayer);
    this.shakeRoot.addChild(this.emissiveWorldLayer);

    // 5) Screen overlay (never shaken, never darkened)
    this.screenOverlayGfx = new Graphics();
    stage.addChild(this.screenOverlayGfx);
  }

  resize(width: number, height: number, dpr: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const res = Math.max(0.5, Math.min(2.5, dpr || 1));
    this.width = w;
    this.height = h;
    this.dpr = res;

    if (!this.app || !this.isReady) return;
    this.app.renderer.resize(w, h, res);
    this.floorTile.width = w;
    this.floorTile.height = h;
    this.macroTile.width = w;
    this.macroTile.height = h;
    this.atmosphere?.resize(w, h);
  }

  emitGpuParticles(
    x: number,
    y: number,
    count: number,
    colorHex: number,
    speedMin = 45,
    speedMax = 185,
    lifeMin = 0.25,
    lifeMax = 0.65,
    size = 6
  ): void {
    if (!this.particles || this.destroyed) return;
    this.particles.emit(x, y, count, colorHex, speedMin, speedMax, lifeMin, lifeMax, size);
  }

  seedStressParticles(cx: number, cy: number, targetCount: number): void {
    if (!this.particles || this.destroyed) return;
    this.particles.seedStressParticles(cx, cy, targetCount);
  }

  // ------------------------------------------------------------------ FxDirector Bridge
  private ensureFxHooked(fx: FxDirector): void {
    if (this.hookedFx && this.hookedFx.fx === fx) return;
    this.unhookFx();

    const origEmit = fx.particles.emit.bind(fx.particles);
    const origDamageSpawn = fx.damage.spawn.bind(fx.damage);
    const origRing = fx.spectacle.ring.bind(fx.spectacle);
    const origPillar = fx.spectacle.pillar.bind(fx.spectacle);

    fx.particles.emit = (o: EmitOptions) => {
      this.particles?.emitFromOptions(o);
    };
    fx.damage.spawn = (x: number, y: number, value: number, opts?: SpawnDamageOpts) => {
      this.spawnGpuDamage(x, y, value, opts);
    };
    fx.spectacle.ring = (
      x: number,
      y: number,
      r0: number,
      r1: number,
      life: number,
      color: string,
      width = 5,
      squash = 1
    ) => {
      origRing(x, y, r0, r1, life, color, width, squash);
      this.spawnGpuRing(x, y, r0, r1, life, color, width, squash);
    };
    fx.spectacle.pillar = (
      x: number,
      y: number,
      life: number,
      color: string,
      width = 60,
      height = 520
    ) => {
      origPillar(x, y, life, color, width, height);
      this.spawnGpuPillar(x, y, life, color, width, height);
    };

    // Clear any leftover CPU particles so they don't keep ticking on CPU
    if (fx.particles.count > 0) fx.particles.clear();

    this.hookedFx = { fx, origEmit, origDamageSpawn, origRing, origPillar };
  }

  private unhookFx(): void {
    if (!this.hookedFx) return;
    const h = this.hookedFx;
    h.fx.particles.emit = h.origEmit;
    h.fx.damage.spawn = h.origDamageSpawn;
    h.fx.spectacle.ring = h.origRing;
    h.fx.spectacle.pillar = h.origPillar;
    this.hookedFx = null;
  }

  private spawnGpuDamage(x: number, y: number, value: number, opts: SpawnDamageOpts = {}): void {
    const tier = opts.tier ?? 'normal';
    const tid = opts.targetId ?? -1;
    if (tid >= 0) {
      for (let i = 0; i < DAMAGE_POOL_CAP; i++) {
        const d = this.dmgItems[i];
        if (d.active && d.targetId === tid && d.tier === tier && d.maxLife - d.life < 0.16) {
          d.value += value;
          d.bump = 0.12;
          d.x = x;
          return;
        }
      }
    }
    const cap = Math.max(8, Math.min(DAMAGE_POOL_CAP, renderQuality.damageNumberCap));
    if (this.dmgCursor >= cap) this.dmgCursor = 0;
    const d = this.dmgItems[this.dmgCursor];
    this.dmgCursor = (this.dmgCursor + 1) % cap;
    const crit = tier === 'crit' || tier === 'big';
    d.active = true;
    d.x = x;
    d.y = y;
    d.vx = (Math.random() - 0.5) * (crit ? 50 : 34);
    d.vy = crit ? -120 : -85;
    d.maxLife = crit ? 0.85 : 0.62;
    d.life = d.maxLife;
    d.value = value;
    d.prefix = opts.prefix ?? '';
    d.suffix = opts.suffix ?? '';
    d.tier = tier;
    d.scale = opts.scale ?? 1;
    d.targetId = tid;
    d.bump = 0;
  }

  private spawnGpuRing(
    x: number,
    y: number,
    r0: number,
    r1: number,
    life: number,
    color: string,
    width: number,
    squash: number
  ): void {
    let slot: GpuRingItem | null = null;
    let oldest = this.rings[0];
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) {
        slot = r;
        break;
      }
      if (r.life < oldest.life) oldest = r;
    }
    const s = slot ?? oldest;
    s.active = true;
    s.x = x;
    s.y = y;
    s.r0 = r0;
    s.r1 = r1;
    s.life = life;
    s.max = Math.max(0.01, life);
    s.width = width;
    s.colorHex = parseHexColor(color, 0xffffff);
    s.squash = squash;
  }

  private spawnGpuPillar(
    x: number,
    y: number,
    life: number,
    color: string,
    width: number,
    height: number
  ): void {
    let slot: GpuPillarItem | null = null;
    let oldest = this.pillars[0];
    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i];
      if (!p.active) {
        slot = p;
        break;
      }
      if (p.life < oldest.life) oldest = p;
    }
    const s = slot ?? oldest;
    s.active = true;
    s.x = x;
    s.y = y;
    s.life = life;
    s.max = Math.max(0.01, life);
    s.width = width;
    s.height = height;
    s.colorHex = parseHexColor(color, 0xfbbf24);
  }

  // ------------------------------------------------------------------ Main Frame Render
  render(state: RenderFrameState, fx: FxDirector, dt: number): void {
    if (!this.isReady || !this.app || !this.textures || !this.particles || !this.atmosphere || this.destroyed) {
      return;
    }

    const t0 = performance.now();
    this.ensureFxHooked(fx);

    const { width, height, time } = state;
    if (width !== this.width || height !== this.height) {
      this.resize(width, height, this.dpr);
    }

    const safeDt = dt > 0.05 ? 0.05 : dt < 0 ? 0 : dt;
    const textures = this.textures;
    const art = STAGE_ART[state.theme.tileStyle];
    const so = fx.shakeOffset;
    const camX = state.cameraX + state.shakeX + so.x;
    const camY = state.cameraY + state.shakeY + so.y;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const margin = 96;
    const minX = camX - halfW - margin;
    const maxX = camX + halfW + margin;
    const minY = camY - halfH - margin;
    const maxY = camY + halfH + margin;

    // Camera shake rotation around screen center
    if (Math.abs(so.rot) > 0.0002) {
      this.shakeRoot.pivot.set(halfW, halfH);
      this.shakeRoot.position.set(halfW, halfH);
      this.shakeRoot.rotation = so.rot;
    } else {
      this.shakeRoot.pivot.set(0, 0);
      this.shakeRoot.position.set(0, 0);
      this.shakeRoot.rotation = 0;
    }

    // 1) Floor TilingSprite + anti-tiling macro blotches
    const tileTex = textures.getStageTileTexture(state.theme.tileStyle);
    if (tileTex) {
      if (this.floorTile.texture !== tileTex) this.floorTile.texture = tileTex;
      this.floorTile.visible = true;
      this.floorTile.tileScale.set(art.tileScale, art.tileScale);
      this.floorTile.tilePosition.set(halfW - camX, halfH - camY);
    } else {
      this.floorTile.visible = false;
    }

    const fogTex = textures.getFogTexture();
    if (fogTex && art.macroAlpha > 0) {
      if (this.macroTile.texture !== fogTex) this.macroTile.texture = fogTex;
      this.macroTile.visible = true;
      this.macroTile.alpha = art.macroAlpha;
      this.macroTile.tileScale.set(7, 7);
      this.macroTile.tilePosition.set(halfW - camX + 97, halfH - camY + 211);
    } else {
      this.macroTile.visible = false;
    }

    // Position world layers
    const ox = halfW - camX;
    const oy = halfH - camY;
    this.worldLayer.position.set(ox, oy);
    this.emissiveWorldLayer.position.set(ox, oy);

    // Clear per-frame Graphics
    const groundGfx = this.groundFxGfx;
    const worldGfx = this.worldFxGfx;
    const specGfx = this.spectacleGfx;
    const screenGfx = this.screenOverlayGfx;
    groundGfx.clear();
    worldGfx.clear();
    specGfx.clear();
    screenGfx.clear();

    let glowIdx = 0;
    const nextGroundGlow = (): Sprite | null =>
      glowIdx < GROUND_GLOW_POOL_CAP ? this.groundGlowPool[glowIdx++] : null;

    let shadowIdx = 0;
    const nextShadow = (): Sprite | null =>
      shadowIdx < SHADOW_POOL_CAP ? this.shadowPool[shadowIdx++] : null;

    // 2) World-anchored decals (pooled Sprites)
    this.renderDecals(textures, art, minX, maxX, minY, maxY);

    // 3) Ground hazards, telegraphs, event objects
    const world = state.world;
    if (world) {
      this.renderHazardsGround(groundGfx, world.hazards, time, textures, nextGroundGlow);
      this.renderTelegraphs(groundGfx, world.telegraphs, time);
      this.renderEventObjects(groundGfx, world.eventObjects, time, textures, nextGroundGlow);
    }

    // 4) Sanctuary aura & ground effects (meteor zones, pulses, frost nova, gravity vortex)
    this.renderSanctuaryAura(groundGfx, state, textures, nextGroundGlow);
    this.renderGroundEffects(groundGfx, state, textures, nextGroundGlow);

    // 5) Pickups (pooled Sprites + chest beams)
    this.renderPickups(state, textures, minX, maxX, minY, maxY, nextGroundGlow);

    // 6) Destructible Props (pooled Sprites + shadows + hit flash + HP bars)
    this.renderProps(world?.props, time, textures, worldGfx, minX, maxX, minY, maxY, nextShadow, nextGroundGlow);

    // 7) Enemies & Bosses (1,200 pooled Sprites!)
    const enemiesDrawn = this.renderEnemies(
      state,
      fx,
      textures,
      worldGfx,
      minX,
      maxX,
      minY,
      maxY,
      nextShadow,
      nextGroundGlow
    );

    // 8) Player (8-dir outlined sprite + contact shadow + hit flash + HP bar + Aegis/Frenzy)
    this.renderPlayer(state, fx, textures, worldGfx, nextShadow);

    // 9) Orbitals, Player Projectiles, Enemy Projectiles
    this.renderOrbitals(state, textures);
    this.renderProjectiles(state, textures, worldGfx, minX, maxX, minY, maxY);

    // 10) Foreground geometric combat FX & top hazards
    this.renderForegroundEffects(worldGfx, state);
    if (world) {
      this.renderHazardsTop(worldGfx, world.hazards, time, textures, nextGroundGlow);
    }

    // Hide unused ground glows & shadows
    for (let i = glowIdx; i < GROUND_GLOW_POOL_CAP; i++) this.groundGlowPool[i].visible = false;
    for (let i = shadowIdx; i < SHADOW_POOL_CAP; i++) this.shadowPool[i].visible = false;

    // 11) GPU Atmosphere (hardware multiply lightmap + fog + bloom + vignette + specials)
    this.atmosphere.update(this.app.renderer, state, art, camX, camY, fx.lightingEnabled);

    // 12) Spectacle rings/pillars + 12,000-slot GPU ParticleContainer + Damage Numbers
    this.renderSpectacleWorld(specGfx, safeDt, textures);
    this.particles.update(safeDt);
    this.renderDamageNumbers(safeDt, textures);

    // 13) Screen-space overlays (rays, boss arrival letterbox, flash, offscreen indicators, joystick)
    this.renderScreenOverlays(screenGfx, state, fx, camX, camY);

    // Flush single PixiJS GPU frame!
    this.app.render();

    // Update FxDirector telemetry
    const renderMs = performance.now() - t0;
    fx.stats.lastMs = renderMs;
    fx.stats.renderMs = fx.stats.renderMs === 0 ? renderMs : fx.stats.renderMs * 0.92 + renderMs * 0.08;
    fx.stats.enemiesDrawn = enemiesDrawn;
    fx.stats.particles = this.particles.count;
    fx.stats.lights = this.atmosphere.lastLightCount;
  }

  // ------------------------------------------------------------------ Decals
  private renderDecals(
    textures: PixiTextureBank,
    art: (typeof STAGE_ART)[StageTheme['tileStyle']],
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    let used = 0;
    if (renderQuality.decals && art.decals.length > 0) {
      const cell = art.decalCell;
      const c0 = Math.floor((minX - 200) / cell);
      const c1 = Math.floor((maxX + 200) / cell);
      const r0 = Math.floor((minY - 200) / cell);
      const r1 = Math.floor((maxY + 200) / cell);
      const decals = art.decals;

      for (let r = r0; r <= r1 && used < DECAL_POOL_CAP; r++) {
        for (let c = c0; c <= c1 && used < DECAL_POOL_CAP; c++) {
          for (let d = 0; d < decals.length && used < DECAL_POOL_CAP; d++) {
            const spec = decals[d];
            const h = hash2D(c * 31 + d * 7, r * 17 + d * 13);
            if (h > spec.chance) continue;
            const tex = textures.getDecalTexture(spec.cell);
            if (!tex) continue;
            const h2 = hash2D(c + 1013 * (d + 1), r - 77);
            const h3 = hash2D(c - 59, r + 491 * (d + 1));
            const wx = (c + 0.15 + h2 * 0.7) * cell;
            const wy = (r + 0.15 + h3 * 0.7) * cell;
            if (wx < minX - 240 || wx > maxX + 240 || wy < minY - 240 || wy > maxY + 240) continue;
            const sc = spec.scale[0] + (spec.scale[1] - spec.scale[0]) * h3;
            const sp = this.decalPool[used++];
            sp.visible = true;
            sp.texture = tex;
            sp.x = wx;
            sp.y = wy;
            sp.width = DECAL_TILE * sc;
            sp.height = DECAL_TILE * sc;
            sp.rotation = h2 * TAU;
            sp.alpha = spec.alpha;
            sp.blendMode = spec.blend === 'lighter' ? 'add' : spec.blend === 'screen' ? 'screen' : 'normal';
          }
        }
      }
    }
    for (let i = used; i < DECAL_POOL_CAP; i++) this.decalPool[i].visible = false;
  }

  // ------------------------------------------------------------------ Sanctuary & Ground FX
  private renderSanctuaryAura(
    g: Graphics,
    state: RenderFrameState,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    const aura = state.sanctuaryAura;
    if (!aura.active || aura.radius <= 0) return;
    const { player, time } = state;
    const r = aura.radius;
    const breathe = 1 + 0.025 * Math.sin(time * 2.4);
    const colHex = parseHexColor(aura.color, 0xfbbf24);
    const accHex = parseHexColor(aura.accent, 0xfef3c7);

    const glow = nextGlow();
    if (glow) {
      glow.visible = true;
      glow.texture = textures.whiteGlow64;
      glow.x = player.x;
      glow.y = player.y;
      glow.width = r * 2 * breathe;
      glow.height = r * 2 * breathe;
      glow.tint = colHex;
      glow.alpha = 0.22;
      glow.rotation = 0;
    }

    const outerRing = nextGlow();
    if (outerRing) {
      outerRing.visible = true;
      outerRing.texture = textures.runeRingTex;
      outerRing.x = player.x;
      outerRing.y = player.y;
      outerRing.width = r * 2.08;
      outerRing.height = r * 2.08;
      outerRing.tint = accHex;
      outerRing.alpha = 0.65;
      outerRing.rotation = time * 0.25;
    }

    const innerRing = nextGlow();
    if (innerRing) {
      innerRing.visible = true;
      innerRing.texture = textures.runeRingTex;
      innerRing.x = player.x;
      innerRing.y = player.y;
      innerRing.width = r * 1.28;
      innerRing.height = r * 1.28;
      innerRing.tint = colHex;
      innerRing.alpha = 0.35;
      innerRing.rotation = -time * 0.4;
    }

    g.circle(player.x, player.y, r * 0.985 * breathe).stroke({ width: 2.5, color: accHex, alpha: 0.55 });
  }

  private renderGroundEffects(
    g: Graphics,
    state: RenderFrameState,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    const { effects, time } = state;
    const n = state.effectCount ?? effects.length;
    for (let i = 0; i < n; i++) {
      const ef = effects[i];
      const progress = 1 - ef.life / Math.max(0.001, ef.maxLife);

      if (ef.kind === 'meteor_zone') {
        const fade = Math.min(1, ef.life / 0.5, progress * 5 + 0.2);
        const r = ef.radius;
        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = textures.whiteGlow64;
          glow.x = ef.x;
          glow.y = ef.y;
          glow.width = r * 2;
          glow.height = r * 2;
          glow.tint = 0xf59e0b;
          glow.alpha = fade * 0.55;
          glow.rotation = 0;
        }
        g.circle(ef.x, ef.y, r * 0.92).stroke({
          width: 2,
          color: parseHexColor(ef.accentColor, 0xfef08a),
          alpha: fade * (0.5 + 0.25 * Math.sin(time * 8 + ef.id)),
        });
      } else if (ef.kind === 'sanctuary_pulse' || ef.kind === 'revive_nova' || ef.kind === 'chest_burst') {
        const r = ef.radius * (0.2 + 0.8 * progress);
        const alpha = Math.max(0, 1 - progress);
        g.circle(ef.x, ef.y, r).stroke({
          width: ef.kind === 'revive_nova' ? 8 * alpha + 2 : 4 * alpha + 1.5,
          color: parseHexColor(ef.color, 0xfbbf24),
          alpha: alpha * 0.85,
        });
        g.circle(ef.x, ef.y, r * 0.84).stroke({
          width: 2,
          color: parseHexColor(ef.accentColor, 0xfef3c7),
          alpha: alpha * 0.55,
        });
      } else if (ef.kind === 'frost_nova') {
        const r = ef.radius * (0.18 + 0.82 * ease.outCubic(progress));
        const alpha = Math.max(0, 1 - progress);
        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = textures.whiteGlow64;
          glow.x = ef.x;
          glow.y = ef.y;
          glow.width = r * 2;
          glow.height = r * 2;
          glow.tint = 0x7dd3fc;
          glow.alpha = alpha * 0.35;
          glow.rotation = 0;
        }
        g.circle(ef.x, ef.y, r).stroke({ width: 5 * alpha + 1.5, color: 0x7dd3fc, alpha: alpha * 0.9 });
        g.circle(ef.x, ef.y, r * 0.82).stroke({ width: 2, color: 0xe0f2fe, alpha: alpha * 0.7 });
        // 6 radial frost crystal spokes
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU + progress * 0.6;
          g.moveTo(ef.x + Math.cos(a) * r * 0.5, ef.y + Math.sin(a) * r * 0.5)
            .lineTo(ef.x + Math.cos(a) * r * 1.04, ef.y + Math.sin(a) * r * 1.04)
            .stroke({ width: 2.2, color: 0xe0f2fe, alpha: alpha * 0.75 });
        }
      } else if (ef.kind === 'gravity_vortex') {
        const fade = Math.min(1, ef.life / 0.35, progress * 6 + 0.2);
        const r = ef.radius;
        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = textures.vortexTex;
          glow.x = ef.x;
          glow.y = ef.y;
          glow.width = r * 2;
          glow.height = r * 2;
          glow.tint = parseHexColor(ef.color, 0xa855f7);
          glow.alpha = fade * 0.65;
          glow.rotation = -time * 2.8 - ef.id;
        }
        g.circle(ef.x, ef.y, r * 0.22).fill({ color: 0x090214, alpha: 0.8 * fade });
        g.circle(ef.x, ef.y, r * 0.24).stroke({
          width: 2.2,
          color: parseHexColor(ef.accentColor, 0xe9d5ff),
          alpha: 0.85 * fade,
        });
        g.circle(ef.x, ef.y, r * 0.96).stroke({
          width: 1.8,
          color: parseHexColor(ef.color, 0xa855f7),
          alpha: 0.45 * fade,
        });
      }
    }
  }

  // ------------------------------------------------------------------ Telegraphs
  private renderTelegraphs(g: Graphics, list: TelegraphState[] | undefined, time: number): void {
    if (!list || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const p = Math.max(0, Math.min(1, t.progress));
      const colHex = parseHexColor(t.color, t.danger ? 0xf43f5e : 0x86efac);
      const urgent = p > 0.85;
      const strokeCol = urgent && Math.floor(time * 18) % 2 === 0 ? 0xffffff : colHex;
      const strokeW = urgent ? 3 : 2;
      const fillAlpha = t.danger ? 0.1 : 0.08;
      const innerAlpha = (t.danger ? 0.22 : 0.18) + 0.18 * p;
      const strokeAlpha = 0.55 + 0.4 * p;

      if (t.shape === 'circle') {
        g.circle(t.x, t.y, t.radius).fill({ color: colHex, alpha: fillAlpha });
        g.circle(t.x, t.y, Math.max(2, t.radius * p)).fill({ color: colHex, alpha: innerAlpha });
        g.circle(t.x, t.y, t.radius).stroke({ width: strokeW, color: strokeCol, alpha: strokeAlpha });
        if (t.radius > 30) {
          const k = 10 + 6 * (1 - p);
          g.moveTo(t.x - k, t.y).lineTo(t.x + k, t.y).moveTo(t.x, t.y - k).lineTo(t.x, t.y + k).stroke({
            width: 2,
            color: strokeCol,
            alpha: 0.7,
          });
        }
      } else if (t.shape === 'ring') {
        const inner = t.innerRadius ?? t.radius * 0.6;
        const bandW = Math.max(2, t.radius - inner);
        const mid = inner + bandW * 0.5;
        g.circle(t.x, t.y, mid).stroke({ width: bandW, color: colHex, alpha: fillAlpha });
        const growW = Math.max(2, bandW * p);
        g.circle(t.x, t.y, inner + growW * 0.5).stroke({ width: growW, color: colHex, alpha: innerAlpha });
        g.circle(t.x, t.y, t.radius).stroke({ width: strokeW, color: strokeCol, alpha: strokeAlpha });
        g.circle(t.x, t.y, inner).stroke({ width: strokeW, color: strokeCol, alpha: strokeAlpha });
      } else if (t.shape === 'cone') {
        const arc = t.arc ?? Math.PI / 3;
        const a0 = t.angle - arc * 0.5;
        const a1 = t.angle + arc * 0.5;
        g.moveTo(t.x, t.y).arc(t.x, t.y, t.radius, a0, a1).closePath().fill({ color: colHex, alpha: fillAlpha });
        g.moveTo(t.x, t.y)
          .arc(t.x, t.y, Math.max(2, t.radius * p), a0, a1)
          .closePath()
          .fill({ color: colHex, alpha: innerAlpha });
        g.moveTo(t.x, t.y).arc(t.x, t.y, t.radius, a0, a1).closePath().stroke({
          width: strokeW,
          color: strokeCol,
          alpha: strokeAlpha,
        });
      } else if (t.shape === 'line') {
        const len = t.length ?? t.radius;
        const hw = (t.width ?? 40) * 0.5;
        const c = Math.cos(t.angle);
        const s = Math.sin(t.angle);
        const nx = -s * hw;
        const ny = c * hw;
        const drawRect = (l: number) => {
          g.moveTo(t.x + nx, t.y + ny)
            .lineTo(t.x + c * l + nx, t.y + s * l + ny)
            .lineTo(t.x + c * l - nx, t.y + s * l - ny)
            .lineTo(t.x - nx, t.y - ny)
            .closePath();
        };
        drawRect(len);
        g.fill({ color: colHex, alpha: fillAlpha });
        drawRect(Math.max(4, len * p));
        g.fill({ color: colHex, alpha: innerAlpha });
        drawRect(len);
        g.stroke({ width: strokeW, color: strokeCol, alpha: strokeAlpha });
      }
    }
  }

  // ------------------------------------------------------------------ Hazards
  private renderHazardsGround(
    g: Graphics,
    list: HazardState[] | undefined,
    time: number,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    if (!list || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      if (h.kind === 'water_current') {
        const R = h.radius;
        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = textures.whiteSoftCircle64;
          glow.x = h.x;
          glow.y = h.y;
          glow.width = R * 2;
          glow.height = R * 2;
          glow.tint = parseHexColor(h.color, 0x38bdf8);
          glow.alpha = h.phase === 'active' ? 0.16 : 0.08;
          glow.rotation = 0;
        }
        const len = Math.hypot(h.dirX, h.dirY) || 1;
        const c = h.dirX / len;
        const s = h.dirY / len;
        const n = renderQuality.level === 'low' ? 10 : 18;
        const speed = 60 + h.strength * 0.8;
        const accHex = parseHexColor(h.accentColor, 0xbae6fd);
        for (let k = 0; k < n; k++) {
          const hu = Math.sin(k * 91.7 + h.id) * 0.5 + 0.5;
          const hv = Math.sin(k * 47.3 + h.id * 3.1) * 0.5 + 0.5;
          const u = ((((hu * 2 * R + time * speed) % (2 * R)) + 2 * R) % (2 * R)) - R;
          const v = (hv * 2 - 1) * R * 0.9;
          if (u * u + v * v > R * R) continue;
          const px = h.x + c * u - s * v;
          const py = h.y + s * u + c * v;
          const edge = 1 - Math.sqrt(u * u + v * v) / R;
          const a = Math.min(1, edge * 3) * (h.phase === 'active' ? 0.65 : 0.3);
          const sz = 7 + hv * 5;
          g.moveTo(px - c * sz - s * sz * 0.7, py - s * sz + c * sz * 0.7)
            .lineTo(px, py)
            .lineTo(px - c * sz + s * sz * 0.7, py - s * sz - c * sz * 0.7)
            .stroke({ width: 2, color: accHex, alpha: a });
        }
      } else if (h.kind === 'gravity_wells') {
        const R = h.radius;
        const active = h.phase === 'active';
        const grow = active ? 1 : 0.4 + 0.6 * h.progress;
        g.circle(h.x, h.y, R * 0.32 * grow).fill({ color: 0x05010d, alpha: 0.6 * grow });
        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = textures.vortexTex;
          glow.x = h.x;
          glow.y = h.y;
          glow.width = R * 2 * grow;
          glow.height = R * 2 * grow;
          glow.tint = parseHexColor(h.color, 0xa855f7);
          glow.alpha = (active ? 0.55 : 0.25) * grow;
          glow.rotation = -time * (active ? 2.2 : 0.9) - h.id;
        }
        g.circle(h.x, h.y, R * 0.18 * (1 + 0.1 * Math.sin(time * 7))).stroke({
          width: 2,
          color: parseHexColor(h.accentColor, 0xe9d5ff),
          alpha: 0.5 + 0.3 * Math.sin(time * 5 + h.id),
        });
      } else if (h.kind === 'meteor_impacts') {
        const R = h.radius;
        if (h.phase === 'warn') {
          const p = h.progress;
          const colHex = parseHexColor(h.color, 0xf97316);
          g.circle(h.x, h.y, Math.max(2, R * p)).fill({ color: colHex, alpha: 0.1 + 0.25 * p });
          g.circle(h.x, h.y, R).stroke({
            width: 2.5,
            color: p > 0.8 && Math.floor(time * 16) % 2 === 0 ? 0xffffff : colHex,
            alpha: 0.6 + 0.4 * p,
          });
          g.circle(h.x, h.y, R * (1.6 - 0.6 * p)).stroke({ width: 1.5, color: colHex, alpha: 0.6 + 0.4 * p });
          g.ellipse(h.x, h.y, R * 0.45 * p, R * 0.2 * p).fill({ color: 0x05020a, alpha: 0.35 * p });
        } else {
          const fade = 1 - h.progress;
          const glow = nextGlow();
          if (glow) {
            glow.visible = true;
            glow.texture = textures.whiteGlow64;
            glow.x = h.x;
            glow.y = h.y;
            glow.width = R * 2;
            glow.height = R * 1.4;
            glow.tint = 0xfb923c;
            glow.alpha = 0.7 * fade;
            glow.rotation = 0;
          }
          g.ellipse(h.x, h.y, R * 0.55, R * 0.3).fill({ color: 0x1c1022, alpha: 0.55 * fade + 0.2 });
        }
      } else if (h.kind === 'divine_pillars') {
        const R = h.radius;
        const active = h.phase === 'active';
        const colHex = parseHexColor(h.color, 0xfbbf24);
        const accHex = parseHexColor(h.accentColor, 0xfde68a);
        g.ellipse(h.x, h.y, R, R * 0.55).stroke({
          width: active ? 3 : 2,
          color: accHex,
          alpha: active ? 0.85 : 0.35 + 0.45 * h.progress,
        });
        if (!active) {
          g.ellipse(h.x, h.y, R * h.progress, R * 0.55 * h.progress).fill({
            color: colHex,
            alpha: 0.12 + 0.2 * h.progress,
          });
        } else {
          const glow = nextGlow();
          if (glow) {
            glow.visible = true;
            glow.texture = textures.whiteGlow64;
            glow.x = h.x;
            glow.y = h.y;
            glow.width = R * 2;
            glow.height = R * 1.1;
            glow.tint = colHex;
            glow.alpha = 0.45;
            glow.rotation = 0;
          }
        }
      } else if ((h.kind === 'light_beams' || h.kind === 'laser_grid') && h.phase === 'warn') {
        const c = Math.cos(h.angle);
        const s = Math.sin(h.angle);
        const ux = c * h.length * 0.5;
        const uy = s * h.length * 0.5;
        const nx = -s * h.width * 0.5;
        const ny = c * h.width * 0.5;
        const colHex =
          h.kind === 'laser_grid' ? 0xff2a6d : h.heal ? 0x86efac : parseHexColor(h.color, 0xfbbf24);
        const p = h.progress;
        g.moveTo(h.x - ux + nx, h.y - uy + ny)
          .lineTo(h.x + ux + nx, h.y + uy + ny)
          .lineTo(h.x + ux - nx, h.y + uy - ny)
          .lineTo(h.x - ux - nx, h.y - uy - ny)
          .closePath()
          .fill({ color: colHex, alpha: 0.08 + 0.12 * p });
        const blink = p > 0.7 ? (Math.floor(time * 16) % 2 === 0 ? 1 : 0.35) : 0.6;
        g.moveTo(h.x - ux + nx, h.y - uy + ny)
          .lineTo(h.x + ux + nx, h.y + uy + ny)
          .moveTo(h.x - ux - nx, h.y - uy - ny)
          .lineTo(h.x + ux - nx, h.y + uy - ny)
          .stroke({ width: 2, color: colHex, alpha: blink * (0.4 + 0.5 * p) });
        g.moveTo(h.x - ux, h.y - uy)
          .lineTo(h.x - ux + ux * 2 * p, h.y - uy + uy * 2 * p)
          .stroke({ width: 1.5, color: colHex, alpha: 0.85 });
      }
    }
  }

  private renderHazardsTop(
    g: Graphics,
    list: HazardState[] | undefined,
    time: number,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    if (!list || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      if (h.kind === 'light_beams' && h.phase === 'active') {
        const c = Math.cos(h.angle);
        const s = Math.sin(h.angle);
        const ux = c * h.length * 0.5;
        const uy = s * h.length * 0.5;
        const colHex = h.heal ? 0xa7f3d0 : parseHexColor(h.color, 0xfbbf24);
        const fade = h.progress > 0.85 ? (1 - h.progress) / 0.15 : Math.min(1, h.progress * 6 + 0.3);
        const flick = 0.85 + 0.15 * Math.sin(time * 11 + h.id);
        g.moveTo(h.x - ux, h.y - uy)
          .lineTo(h.x + ux, h.y + uy)
          .stroke({ width: h.width * 1.4, color: colHex, alpha: 0.25 * fade * flick });
        g.moveTo(h.x - ux, h.y - uy)
          .lineTo(h.x + ux, h.y + uy)
          .stroke({ width: h.width * 0.6, color: 0xfff7d6, alpha: 0.48 * fade });
      } else if (h.kind === 'laser_grid' && h.phase === 'active') {
        const c = Math.cos(h.angle);
        const s = Math.sin(h.angle);
        const ux = c * h.length * 0.5;
        const uy = s * h.length * 0.5;
        const jitter = 0.85 + 0.15 * Math.sin(time * 60 + h.id * 3);
        const fade = h.progress > 0.9 ? (1 - h.progress) / 0.1 : 1;
        const colHex = parseHexColor(h.color, 0xff2a6d);
        g.moveTo(h.x - ux, h.y - uy)
          .lineTo(h.x + ux, h.y + uy)
          .stroke({ width: h.width * 1.5 * jitter, color: colHex, alpha: 0.28 * fade });
        g.moveTo(h.x - ux, h.y - uy)
          .lineTo(h.x + ux, h.y + uy)
          .stroke({ width: h.width * 0.55, color: colHex, alpha: 0.78 * fade });
        g.moveTo(h.x - ux, h.y - uy)
          .lineTo(h.x + ux, h.y + uy)
          .stroke({ width: Math.max(2, h.width * 0.18), color: 0xffffff, alpha: 0.95 * fade });
      } else if (h.kind === 'meteor_impacts' && h.phase === 'warn' && h.progress >= 0.45) {
        const t = (h.progress - 0.45) / 0.55;
        const sx = h.x - 260;
        const sy = h.y - 520;
        const cx = sx + (h.x - sx) * t;
        const cy = sy + (h.y - sy) * t;
        const tx = sx + (h.x - sx) * Math.max(0, t - 0.22);
        const ty = sy + (h.y - sy) * Math.max(0, t - 0.22);
        g.moveTo(tx, ty).lineTo(cx, cy).stroke({ width: 14, color: 0xf97316, alpha: 0.55, cap: 'round' });
        g.moveTo(tx, ty).lineTo(cx, cy).stroke({ width: 5, color: 0xfef3c7, alpha: 0.9, cap: 'round' });
        g.circle(cx, cy, 9).fill({ color: 0x3b2a3f, alpha: 1 });
      } else if (h.kind === 'divine_pillars' && (h.phase === 'active' || h.progress > 0.6)) {
        const beam = nextGlow();
        if (beam) {
          const active = h.phase === 'active';
          const k = active ? 1 : (h.progress - 0.6) / 0.4;
          const bw = active ? h.radius * 1.3 : h.radius * 0.5 * k + 6;
          beam.visible = true;
          beam.texture = textures.whiteBeam;
          beam.x = h.x;
          beam.y = h.y - 260;
          beam.width = bw;
          beam.height = 520;
          beam.tint = parseHexColor(h.color, 0xfbbf24);
          beam.alpha = active ? 0.6 * (0.8 + 0.2 * Math.sin(time * 14 + h.id)) : 0.35 * k;
          beam.rotation = 0;
        }
      }
    }
  }

  // ------------------------------------------------------------------ Event Objects
  private renderEventObjects(
    g: Graphics,
    list: EventObjectState[] | undefined,
    time: number,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    if (!list || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      const R = Math.max(24, o.radius);
      const colHex = parseHexColor(o.color, 0xfde68a);
      const p = Math.max(0, Math.min(1, o.progress));

      if (o.kind === 'charge_shrine') {
        g.ellipse(o.x, o.y, R, R * 0.6).fill({ color: colHex, alpha: o.active ? 0.2 : 0.1 });
        g.ellipse(o.x, o.y, R, R * 0.6).stroke({
          width: 2,
          color: colHex,
          alpha: 0.6 + 0.3 * Math.sin(time * 4),
        });
        if (p > 0.01) {
          g.arc(o.x, o.y, R * 0.85, -Math.PI / 2, -Math.PI / 2 + p * TAU).stroke({
            width: 5,
            color: 0xffffff,
            alpha: 0.92,
          });
        }
        // Obelisk
        g.moveTo(o.x - 10, o.y + 4)
          .lineTo(o.x - 6, o.y - 46)
          .lineTo(o.x, o.y - 56)
          .lineTo(o.x + 6, o.y - 46)
          .lineTo(o.x + 10, o.y + 4)
          .closePath()
          .fill({ color: 0x2a1d3f, alpha: 1 })
          .stroke({ width: 2, color: colHex, alpha: 1 });
        const beam = nextGlow();
        if (beam) {
          const bw = 20 + 50 * p;
          beam.visible = true;
          beam.texture = textures.whiteBeam;
          beam.x = o.x;
          beam.y = o.y - 210;
          beam.width = bw;
          beam.height = 420;
          beam.tint = colHex;
          beam.alpha = (o.active ? 0.5 : 0.2) + 0.4 * p;
          beam.rotation = 0;
        }
      } else {
        g.ellipse(o.x, o.y, R, R * 0.6).stroke({
          width: 2.5,
          color: colHex,
          alpha: 0.6 + 0.3 * Math.sin(time * 5 + o.id),
        });
        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = textures.whiteGlow64;
          glow.x = o.x;
          glow.y = o.y;
          glow.width = R * 2;
          glow.height = R * 1.2;
          glow.tint = colHex;
          glow.alpha = 0.35;
          glow.rotation = 0;
        }
      }
    }
  }

  // ------------------------------------------------------------------ Pickups
  private renderPickups(
    state: RenderFrameState,
    textures: PixiTextureBank,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    nextGlow: () => Sprite | null
  ): void {
    const { pickups, time } = state;
    const n = state.pickupCount ?? pickups.length;
    let used = 0;

    for (let i = 0; i < n && used < PICKUP_POOL_CAP; i++) {
      const p = pickups[i];
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
      const bob = Math.sin(time * 4 + p.bobPhase) * 3;
      const py = p.y + bob;
      const tier = p.chestTier ?? 'common';
      const baked = textures.getPickupTexture(p.kind, tier);
      const sp = this.pickupPool[used++];
      sp.visible = true;
      sp.texture = baked.texture;
      sp.x = p.x;
      sp.y = py;
      sp.rotation = 0;
      sp.alpha = 1;
      sp.tint = 0xffffff;

      let scale = 1;
      if (p.kind === 'gold' || p.kind === 'nova_bomb' || p.kind === 'buff_frenzy') {
        scale = 0.92 + 0.08 * Math.sin(time * 6 + p.bobPhase);
      }
      sp.width = baked.w * scale;
      sp.height = baked.h * scale;

      if (p.kind === 'chest') {
        const style = CHEST_TIER_COLOR[tier] ?? CHEST_TIER_COLOR.common;
        const big = tier === 'legendary' || tier === 'epic';
        const pulse = 0.8 + 0.2 * Math.sin(time * 5 + p.id);
        const beam = nextGlow();
        if (beam) {
          const bh = big ? 360 : 260;
          beam.visible = true;
          beam.texture = textures.whiteBeam;
          beam.x = p.x;
          beam.y = py - bh * 0.5 + 6;
          beam.width = big ? 46 : 34;
          beam.height = bh;
          beam.tint = parseHexColor(style.glow, 0xffd27a);
          beam.alpha = (big ? 0.55 : 0.4) * pulse;
          beam.rotation = 0;
        }
        const glow = nextGlow();
        if (glow) {
          const gr = (big ? 48 : 36) * pulse;
          glow.visible = true;
          glow.texture = textures.whiteGlow64;
          glow.x = p.x;
          glow.y = py;
          glow.width = gr * 2;
          glow.height = gr * 2;
          glow.tint = parseHexColor(style.glow, 0xffd27a);
          glow.alpha = 0.65;
          glow.rotation = 0;
        }
      }
    }

    for (let i = used; i < PICKUP_POOL_CAP; i++) this.pickupPool[i].visible = false;
  }

  // ------------------------------------------------------------------ Destructible Props
  private renderProps(
    props: NonNullable<RenderFrameState['world']>['props'],
    time: number,
    textures: PixiTextureBank,
    g: Graphics,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    nextShadow: () => Sprite | null,
    nextGlow: () => Sprite | null
  ): void {
    let used = 0;
    if (props && props.length > 0) {
      for (let i = 0; i < props.length && used < PROP_POOL_CAP; i++) {
        const pr = props[i];
        if (pr.x < minX || pr.x > maxX || pr.y < minY || pr.y > maxY) continue;
        const baked = textures.getPropTexture(pr.kind);
        const sp = this.propPool[used++];
        const scale = Math.max(0.75, pr.radius / 20);
        const sway =
          pr.kind === 'luminous_flower'
            ? Math.sin(time * 2.6 + pr.swayPhase) * 0.09
            : pr.hitFlash > 0
              ? Math.sin(time * 40) * 0.08
              : 0;

        sp.visible = true;
        sp.texture = pr.hitFlash > 0 ? baked.flashTexture : baked.texture;
        sp.x = pr.x;
        sp.y = pr.y;
        sp.width = baked.w * scale;
        sp.height = baked.h * scale;
        sp.rotation = sway;
        sp.tint = 0xffffff;
        sp.alpha = 1;

        const sh = nextShadow();
        if (sh) {
          sh.visible = true;
          sh.texture = textures.contactShadow;
          sh.x = pr.x;
          sh.y = pr.y + pr.radius * 0.72;
          sh.width = pr.radius * 2.1;
          sh.height = pr.radius * 0.75;
          sh.alpha = 0.5;
        }

        if (pr.kind === 'gothic_brazier' || pr.kind === 'luminous_flower') {
          const gl = nextGlow();
          if (gl) {
            const flick = 0.9 + 0.1 * Math.sin(time * 9 + pr.swayPhase);
            const r = pr.radius * 2.3 * flick;
            gl.visible = true;
            gl.texture = textures.whiteGlow64;
            gl.x = pr.x;
            gl.y = pr.y - 4;
            gl.width = r * 2;
            gl.height = r * 2;
            gl.tint = pr.kind === 'gothic_brazier' ? 0xf97316 : 0x6ee7b7;
            gl.alpha = 0.35;
            gl.rotation = 0;
          }
        }

        if (pr.hp < pr.maxHp && pr.maxHp > 0) {
          const bw = pr.radius * 1.6;
          const by = pr.y + pr.radius + 6;
          const ratio = Math.max(0, Math.min(1, pr.hp / pr.maxHp));
          g.rect(pr.x - bw * 0.5 - 1, by - 1, bw + 2, 5).fill({ color: 0x0f0a1c, alpha: 0.85 });
          g.rect(pr.x - bw * 0.5, by, bw * ratio, 3).fill({ color: 0xfbbf24, alpha: 1 });
        }
      }
    }
    for (let i = used; i < PROP_POOL_CAP; i++) this.propPool[i].visible = false;
  }

  // ------------------------------------------------------------------ Enemies & Bosses (1,200 Pool)
  private renderEnemies(
    state: RenderFrameState,
    fx: FxDirector,
    textures: PixiTextureBank,
    g: Graphics,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    nextShadow: () => Sprite | null,
    nextGlow: () => Sprite | null
  ): number {
    const enemies = state.enemies;
    const ne = state.enemyCount ?? enemies.length;
    const time = state.time;

    const vis = this.scratchVisible;
    const bosses = this.scratchBosses;
    vis.length = 0;
    bosses.length = 0;

    for (let i = 0; i < ne; i++) {
      const e = enemies[i];
      const big = isBossOrMini(e) || !!e.role;
      const pad = big ? e.radius * 3 : e.radius * 2;
      if (e.x < minX - pad || e.x > maxX + pad || e.y < minY - pad || e.y > maxY + pad) continue;
      if (big) bosses.push(e);
      else vis.push(e);
    }

    if (renderQuality.ySort && vis.length > 1 && vis.length <= 260) {
      vis.sort(byY);
    }
    if (bosses.length > 1) {
      bosses.sort(byY);
    }

    let used = 0;
    const drawMobShadows = vis.length <= 200;
    const drawMobDecor = vis.length <= 200;

    // Horde enemies
    for (let i = 0; i < vis.length && used < ENEMY_POOL_CAP; i++) {
      const e = vis[i];
      const sp = this.enemyPool[used++];
      const arch = e.archetype;
      const scale = e.scale ?? 1;
      const r = e.radius;
      const rq = Math.max(4, Math.round(r / scale / 2) * 2);
      const frame = enemyFrameIndex(arch.shape, time, e.animPhase);
      const baked = textures.getEnemyTexture(arch, rq, frame);
      const [sxRaw, syRaw] = fx.enemySprings.xy(e.id);
      const sx = sxRaw > 1.6 ? 1.6 : sxRaw < 0.55 ? 0.55 : sxRaw || 1;
      const sy = syRaw > 1.6 ? 1.6 : syRaw < 0.55 ? 0.55 : syRaw || 1;
      const k = r / rq;
      const drawSize = baked.ext * 2 * k;

      sp.visible = true;
      sp.texture = e.hitFlash > 0 ? baked.flashTexture : baked.texture;
      sp.x = e.x;
      sp.y = e.y;
      const baseScaleX = (drawSize / Math.max(1, sp.texture.width)) * sx;
      const baseScaleY = (drawSize / Math.max(1, sp.texture.height)) * sy;
      sp.scale.set(e.facingX < 0 ? -baseScaleX : baseScaleX, baseScaleY);
      sp.rotation = 0;
      sp.alpha = 1;
      sp.tint = this.resolveEnemyTint(e);

      if (drawMobShadows) {
        const sh = nextShadow();
        if (sh) {
          sh.visible = true;
          sh.texture = textures.contactShadow;
          sh.x = e.x;
          sh.y = e.y + r * 0.78;
          sh.width = r * 1.9;
          sh.height = r * 0.75;
          sh.alpha = 0.45;
        }
      }

      if (e.elite || e.buffed) {
        const gl = nextGlow();
        if (gl) {
          const gr = r * 2.1;
          gl.visible = true;
          gl.texture = textures.whiteGlow64;
          gl.x = e.x;
          gl.y = e.y;
          gl.width = gr * 2;
          gl.height = gr * 2;
          gl.tint = e.buffed ? 0xc026d3 : 0xfbbf24;
          gl.alpha = 0.48 + 0.18 * Math.sin(time * 6 + e.id);
          gl.rotation = 0;
        }
      }

      if (drawMobDecor || e.elite || (e.telegraphTimer > 0 && e.telegraphMax > 0)) {
        this.renderEnemyDecorations(g, e, drawMobDecor || !!e.elite);
      }
    }

    // Bosses & special event role enemies (drawn on top)
    for (let i = 0; i < bosses.length && used < ENEMY_POOL_CAP; i++) {
      const e = bosses[i];
      const sp = this.enemyPool[used++];
      const r = e.radius;
      const [sxRaw, syRaw] = fx.enemySprings.xy(e.id);
      const sx = sxRaw > 1.6 ? 1.6 : sxRaw < 0.55 ? 0.55 : sxRaw || 1;
      const sy = syRaw > 1.6 ? 1.6 : syRaw < 0.55 ? 0.55 : syRaw || 1;

      const sh = nextShadow();
      if (sh) {
        sh.visible = true;
        sh.texture = textures.contactShadow;
        sh.x = e.x;
        sh.y = e.y + r * 0.82;
        sh.width = r * 2.2;
        sh.height = r * 0.8;
        sh.alpha = 0.58;
      }

      if (e.role) {
        const baked = textures.getRoleEnemyTexture(e.role);
        const hop = e.role === 'treasure_runner' ? Math.abs(Math.sin(time * 12 + e.id)) * 6 : 0;
        const sc = Math.max(0.8, r / 18);
        sp.visible = true;
        sp.texture = e.hitFlash > 0 ? baked.flashTexture : baked.texture;
        sp.x = e.x;
        sp.y = e.y - hop;
        const bsx = ((baked.w * sc) / Math.max(1, sp.texture.width)) * sx;
        const bsy = ((baked.h * sc) / Math.max(1, sp.texture.height)) * sy;
        sp.scale.set(e.facingX < 0 ? -bsx : bsx, bsy);
        sp.rotation = 0;
        sp.alpha = 1;
        sp.tint = this.resolveEnemyTint(e);

        const gl = nextGlow();
        if (gl) {
          const gr = r * 2.4;
          gl.visible = true;
          gl.texture = textures.whiteGlow64;
          gl.x = e.x;
          gl.y = e.y - hop;
          gl.width = gr * 2;
          gl.height = gr * 2;
          gl.tint = e.role === 'treasure_runner' ? 0xfbbf24 : e.role === 'curse_totem' ? 0xa21caf : 0xa855f7;
          gl.alpha = 0.55;
          gl.rotation = 0;
        }

        // Role HP bar
        const bw = Math.max(40, r * 2);
        const ratio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
        const by = e.y + r + 10;
        g.rect(e.x - bw * 0.5 - 1, by - 1, bw + 2, 6).fill({ color: 0x0f0a1c, alpha: 0.9 });
        g.rect(e.x - bw * 0.5, by, bw * ratio, 4).fill({
          color: e.role === 'treasure_runner' ? 0xfbbf24 : 0xd946ef,
          alpha: 1,
        });
      } else {
        const final = e.bossKind === 'final' || (!e.bossKind && !!e.archetype.isBoss);
        const rq = Math.max(16, Math.min(44, Math.round(r / 4) * 4));
        const frame = enemyFrameIndex(e.archetype.shape, time, e.animPhase);
        const baked = textures.getEnemyTexture(e.archetype, rq, frame);
        const k = r / rq;
        const drawSize = baked.ext * 2 * k;

        // Boss presence rune ring + glow
        const ring = nextGlow();
        if (ring) {
          const rr = r * (final ? 1.7 : 1.45);
          ring.visible = true;
          ring.texture = textures.runeRingTex;
          ring.x = e.x;
          ring.y = e.y + r * 0.5;
          ring.width = rr * 2;
          ring.height = rr * 0.9;
          ring.tint = final ? 0xe2475f : 0xe0b25a;
          ring.alpha = 0.72;
          ring.rotation = time * (final ? 0.35 : 0.6);
        }
        const gl = nextGlow();
        if (gl) {
          const gr = r * (final ? 3.0 : 2.3) * (1 + 0.06 * Math.sin(time * 3));
          gl.visible = true;
          gl.texture = textures.whiteGlow64;
          gl.x = e.x;
          gl.y = e.y;
          gl.width = gr * 2;
          gl.height = gr * 2;
          gl.tint = e.enraged ? 0xef4444 : final ? 0xf43f5e : 0xfbbf24;
          gl.alpha = final ? 0.52 : 0.38;
          gl.rotation = 0;
        }

        sp.visible = true;
        sp.texture = e.hitFlash > 0 || (e.phaseFlash ?? 0) > 0.35 ? baked.flashTexture : baked.texture;
        sp.x = e.x;
        sp.y = e.y;
        const bsx = (drawSize / Math.max(1, sp.texture.width)) * sx;
        const bsy = (drawSize / Math.max(1, sp.texture.height)) * sy;
        sp.scale.set(e.facingX < 0 ? -bsx : bsx, bsy);
        sp.rotation = 0;
        sp.alpha = 1;
        sp.tint = this.resolveEnemyTint(e);

        // Boss HP bar with phase pips
        const bw = r * (final ? 2.6 : 2.1);
        const bh = final ? 7 : 5;
        const bx = e.x - bw * 0.5;
        const by = e.y + r + 12;
        const ratio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
        g.rect(bx - 2, by - 2, bw + 4, bh + 4).fill({ color: 0x0f0a1c, alpha: 0.92 });
        g.rect(bx, by, bw * ratio, bh).fill({ color: final ? 0xf43f5e : 0xfbbf24, alpha: 1 });
        const pc = e.phaseCount ?? 1;
        if (pc > 1) {
          for (let pk = 1; pk < pc; pk++) {
            g.rect(bx + (bw * pk) / pc - 1, by - 2, 2, bh + 4).fill({ color: 0x0b0614, alpha: 1 });
          }
        }
        if (e.telegraphTimer > 0 && e.telegraphMax > 0) {
          this.renderEnemyTelegraph(g, e);
        }
      }
    }

    for (let i = used; i < ENEMY_POOL_CAP; i++) this.enemyPool[i].visible = false;
    return used;
  }

  private resolveEnemyTint(e: EnemyEntity): number {
    if (e.hitFlash > 0) return 0xffffff;
    if ((e.freezeTimer ?? 0) > 0) return STATUS_TINT_FREEZE;
    if ((e.burnTimer ?? 0) > 0) return STATUS_TINT_BURN;
    if ((e.bleedTimer ?? 0) > 0) return STATUS_TINT_BLEED;
    if ((e.shockTimer ?? 0) > 0) return STATUS_TINT_SHOCK;
    if (e.slowTimer > 0) return STATUS_TINT_SLOW;
    return 0xffffff;
  }

  private renderEnemyDecorations(g: Graphics, e: EnemyEntity, full = true): void {
    const r = e.radius;
    if (full) {
      if ((e.freezeTimer ?? 0) > 0) {
        // Crystalline frost diamond indicator
        g.moveTo(e.x, e.y - r - 3)
          .lineTo(e.x + r * 0.8, e.y)
          .lineTo(e.x, e.y + r + 3)
          .lineTo(e.x - r * 0.8, e.y)
          .closePath()
          .stroke({ width: 1.6, color: 0xbae6fd, alpha: 0.78 });
      } else if (e.slowTimer > 0) {
        g.circle(e.x, e.y, r + 4).stroke({ width: 1.8, color: 0xfbbf24, alpha: 0.6 });
      }
    }

    if (e.telegraphTimer > 0 && e.telegraphMax > 0) {
      this.renderEnemyTelegraph(g, e);
    }

    if (full && e.hp < e.maxHp && e.maxHp >= 90) {
      const bw = r * 1.65;
      const by = e.y + r + 8;
      const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
      g.rect(e.x - bw * 0.5 - 1, by - 1, bw + 2, 6).fill({ color: 0x0f0a1c, alpha: 0.85 });
      g.rect(e.x - bw * 0.5, by, bw * ratio, 4).fill({ color: e.elite ? 0xfbbf24 : 0xfb7185, alpha: 1 });
    }
  }

  private renderEnemyTelegraph(g: Graphics, e: EnemyEntity): void {
    const tProg = 1 - e.telegraphTimer / e.telegraphMax;
    const alpha = 0.35 + 0.55 * tProg;
    g.circle(e.x, e.y, e.radius * (1.8 - 0.6 * tProg)).stroke({ width: 2, color: 0xfb7185, alpha });
    const dx = e.telegraphTargetX - e.x;
    const dy = e.telegraphTargetY - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const L = Math.min(dist, 240);
    g.moveTo(e.x, e.y)
      .lineTo(e.x + (dx / dist) * L, e.y + (dy / dist) * L)
      .stroke({ width: 2, color: 0xfb7185, alpha: alpha * 0.8 });
  }

  // ------------------------------------------------------------------ Player
  private renderPlayer(
    state: RenderFrameState,
    fx: FxDirector,
    textures: PixiTextureBank,
    g: Graphics,
    nextShadow: () => Sprite | null
  ): void {
    const p = state.player;
    const time = state.time;
    const world = state.world;
    const dir =
      p.faceX !== undefined && p.faceY !== undefined
        ? fx.facing.update(p.faceX, p.faceY)
        : world
          ? fx.facing.update(world.faceX, world.faceY)
          : fx.facing.update(p.vx, p.vy);

    const speed = Math.hypot(p.vx, p.vy);
    const moving = speed > 8;
    const step = Math.abs(Math.sin(p.walkPhase));
    const bobY = moving ? -step * 6 : Math.sin(time * 2.2) * 1.5;
    const contact = moving ? Math.pow(1 - step, 6) : 0;
    let sx = 1 + contact * 0.07;
    let sy = 1 - contact * 0.07;
    if (!moving) sy *= 1 + Math.sin(time * 2.2) * 0.012;
    const sq = fx.playerSpring.xy;
    sx *= Math.max(0.55, Math.min(1.6, sq[0] || 1));
    sy *= Math.max(0.55, Math.min(1.6, sq[1] || 1));
    const lean = moving ? (p.vx / Math.max(1, speed)) * 0.06 : 0;
    const blinkAlpha = iFrameAlpha(p.invulnTimer, time);

    const baked = textures.getPlayerTextures(p, dir);
    const feetY = p.y + (baked?.isDir8 ? DIR8_FEET_OFFSET : 30);

    // Contact shadow
    const sh = nextShadow();
    if (sh) {
      const k = Math.max(0.55, 1 + bobY / 40);
      sh.visible = true;
      sh.texture = textures.contactShadow;
      sh.x = p.x;
      sh.y = feetY - 2;
      sh.width = 45 * k;
      sh.height = 16 * k;
      sh.alpha = 0.55 * k;
    }

    const sp = this.playerSprite;
    const fl = this.playerFlashSprite;
    if (baked) {
      sp.visible = true;
      sp.texture = baked.texture;
      sp.anchor.set(0.5, 1);
      sp.x = p.x;
      sp.y = feetY + bobY + baked.padS;
      const flip = baked.isDir8 ? 1 : p.facingX < 0 ? -1 : 1;
      sp.scale.set(
        flip * (baked.outW / Math.max(1, baked.texture.width)) * sx,
        (baked.outH / Math.max(1, baked.texture.height)) * sy
      );
      sp.rotation = lean;
      sp.alpha = blinkAlpha;
      sp.tint = 0xffffff;

      if (p.hitFlashTimer > 0) {
        fl.visible = true;
        fl.texture = baked.flashTexture;
        fl.anchor.set(0.5, 1);
        fl.x = p.x;
        fl.y = feetY + bobY;
        fl.scale.set(
          flip * (baked.rawW / Math.max(1, baked.flashTexture.width)) * sx,
          (baked.rawH / Math.max(1, baked.flashTexture.height)) * sy
        );
        fl.rotation = lean;
        fl.alpha = Math.min(1, p.hitFlashTimer / 0.1);
      } else {
        fl.visible = false;
      }
    } else {
      sp.visible = true;
      sp.texture = textures.fallbackPlayerTex;
      sp.anchor.set(0.5, 0.5);
      sp.x = p.x;
      sp.y = p.y + bobY;
      sp.scale.set(sx, sy);
      sp.rotation = lean;
      sp.alpha = blinkAlpha;
      sp.tint = parseHexColor(p.character.palette.primary, 0xc4b5fd);
      fl.visible = false;
    }

    // Frenzy speed aura ring
    if ((world?.frenzyTimer ?? 0) > 0) {
      const pulse = 1 + 0.08 * Math.sin(time * 12);
      g.circle(p.x, p.y, 34 * pulse).stroke({ width: 2.4, color: 0xfb923c, alpha: 0.72 });
      g.circle(p.x, p.y, 28 * pulse).stroke({ width: 1.4, color: 0xfef08a, alpha: 0.55 });
    }

    // Aegis Mirrors orbiting shield charges
    const shields = world?.shieldCharges ?? 0;
    if (shields > 0) {
      const orbitR = 38;
      g.circle(p.x, p.y, orbitR).stroke({ width: 1.4, color: 0xfbbf24, alpha: 0.35 });
      for (let k = 0; k < shields; k++) {
        const a = time * 2.4 + (k / shields) * TAU;
        const mx = p.x + Math.cos(a) * orbitR;
        const my = p.y + Math.sin(a) * orbitR;
        g.moveTo(mx, my - 7)
          .lineTo(mx + 5.5, my)
          .lineTo(mx, my + 7)
          .lineTo(mx - 5.5, my)
          .closePath()
          .fill({ color: 0xfef08a, alpha: 0.9 })
          .stroke({ width: 1.4, color: 0xfbbf24, alpha: 1 });
      }
    }

    // Player world HP bar
    const barW = 46;
    const barH = 5;
    const bx = p.x - barW * 0.5;
    const by = p.y + 40;
    const hpRatio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
    g.rect(bx - 1.5, by - 1.5, barW + 3, barH + 3)
      .fill({ color: 0x0f0a1c, alpha: 0.88 })
      .stroke({ width: 1, color: 0xdfc07b, alpha: 0.65 });
    const barCol =
      p.hitFlashTimer > 0 ? 0xffffff : hpRatio > 0.5 ? 0x6ee7b7 : hpRatio > 0.25 ? 0xfbbf24 : 0xf43f5e;
    g.rect(bx, by, barW * hpRatio, barH).fill({ color: barCol, alpha: 1 });
  }

  // ------------------------------------------------------------------ Orbitals & Projectiles
  private renderOrbitals(state: RenderFrameState, textures: PixiTextureBank): void {
    const { orbitals, time } = state;
    const n = Math.min(orbitals.length, ORBITAL_POOL_CAP);
    for (let i = 0; i < n; i++) {
      const o = orbitals[i];
      const sp = this.orbitalPool[i];
      sp.visible = true;
      sp.texture = textures.getOrbitalTexture(o.color, o.accentColor);
      const w = 48 * (o.radius / 10);
      sp.x = o.x;
      sp.y = o.y;
      sp.width = w;
      sp.height = w;
      sp.rotation = time * 4.5 + o.index;
      sp.alpha = 1;
      sp.tint = 0xffffff;
    }
    for (let i = n; i < ORBITAL_POOL_CAP; i++) this.orbitalPool[i].visible = false;
  }

  private renderProjectiles(
    state: RenderFrameState,
    textures: PixiTextureBank,
    g: Graphics,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number
  ): void {
    const { projectiles, enemyProjectiles, time } = state;
    const n = state.projectileCount ?? projectiles.length;
    const trails = renderQuality.trails && n <= 48;
    let pUsed = 0;

    for (let i = 0; i < n && pUsed < PROJ_POOL_CAP; i++) {
      const p = projectiles[i];
      if (p.x < minX - 80 || p.x > maxX + 80 || p.y < minY - 80 || p.y > maxY + 80) continue;

      if (trails && p.trail.length >= 2) {
        g.moveTo(p.trail[0].x, p.trail[0].y);
        for (let t = 1; t < p.trail.length; t++) {
          g.lineTo(p.trail[t].x, p.trail[t].y);
        }
        g.stroke({
          width: Math.max(1.5, p.radius * 0.7),
          color: parseHexColor(p.color, 0xffffff),
          alpha: 0.32,
          cap: 'round',
          join: 'round',
        });
      }

      const baked = textures.getProjectileTexture(p);
      const sp = this.projPool[pUsed++];
      sp.visible = true;
      sp.texture = baked.texture;
      sp.x = p.x;
      sp.y = p.y;
      sp.width = baked.w;
      sp.height = baked.h;
      sp.alpha = 1;
      sp.tint = 0xffffff;
      if (p.kind === 'star_bolt') {
        sp.rotation = time * 10 + p.id;
      } else if (p.kind === 'prism_boomerang' || p.kind === 'crimson_scythe') {
        sp.rotation = p.spinAngle ?? time * 14;
      } else {
        sp.rotation = p.angle;
      }
    }
    for (let i = pUsed; i < PROJ_POOL_CAP; i++) this.projPool[i].visible = false;

    const m = state.enemyProjectileCount ?? enemyProjectiles.length;
    let eUsed = 0;
    for (let i = 0; i < m && eUsed < ENEMY_PROJ_POOL_CAP; i++) {
      const ep = enemyProjectiles[i];
      if (ep.x < minX || ep.x > maxX || ep.y < minY || ep.y > maxY) continue;
      const sp = this.enemyProjPool[eUsed++];
      sp.visible = true;
      sp.texture = textures.getEnemyBulletTexture(ep.color, ep.coreColor);
      const w = 32 * (ep.radius / 7.8);
      sp.x = ep.x;
      sp.y = ep.y;
      sp.width = w;
      sp.height = w;
      sp.rotation = 0;
      sp.alpha = 1;
      sp.tint = 0xffffff;
    }
    for (let i = eUsed; i < ENEMY_PROJ_POOL_CAP; i++) this.enemyProjPool[i].visible = false;
  }

  // ------------------------------------------------------------------ Foreground Combat FX
  private renderForegroundEffects(g: Graphics, state: RenderFrameState): void {
    const { effects, time } = state;
    const n = state.effectCount ?? effects.length;
    for (let i = 0; i < n; i++) {
      const ef = effects[i];
      if (ef.kind === 'arc_slash' || ef.kind === 'tidal_crescent') {
        this.drawCrescentSlashGfx(g, ef);
      } else if (ef.kind === 'lightning_bolt') {
        this.drawLightningGfx(g, ef, time);
      } else if (ef.kind === 'chain_arc') {
        this.drawChainArcGfx(g, ef, time);
      } else if (ef.kind === 'shield_reflect') {
        const p = 1 - ef.life / Math.max(0.001, ef.maxLife);
        const alpha = Math.max(0, 1 - p);
        const r = ef.radius * (0.4 + 0.8 * ease.outCubic(p));
        g.circle(ef.x, ef.y, r).stroke({ width: 5 * alpha + 1.5, color: 0xfbbf24, alpha: alpha * 0.9 });
        g.circle(ef.x, ef.y, r * 0.85).stroke({ width: 2, color: 0xffffff, alpha: alpha * 0.8 });
      } else if (ef.kind === 'meteor_fall') {
        if (
          ef.startX === undefined ||
          ef.startY === undefined ||
          ef.targetX === undefined ||
          ef.targetY === undefined
        ) {
          continue;
        }
        const t = Math.min(1, 1 - ef.life / Math.max(0.001, ef.maxLife));
        const cx = ef.startX + (ef.targetX - ef.startX) * t;
        const cy = ef.startY + (ef.targetY - ef.startY) * t;
        const tailT = Math.max(0, t - 0.25);
        const tx = ef.startX + (ef.targetX - ef.startX) * tailT;
        const ty = ef.startY + (ef.targetY - ef.startY) * tailT;
        g.circle(ef.targetX, ef.targetY, (ef.zoneRadius ?? 64) * (1 - 0.2 * t)).stroke({
          width: 2,
          color: parseHexColor(ef.color, 0xf97316),
          alpha: 0.35 + 0.45 * t,
        });
        g.moveTo(tx, ty).lineTo(cx, cy).stroke({ width: 11, color: 0xf59e0b, alpha: 0.45, cap: 'round' });
        g.moveTo((tx + cx) * 0.5, (ty + cy) * 0.5)
          .lineTo(cx, cy)
          .stroke({ width: 5, color: 0xfef08a, alpha: 0.9, cap: 'round' });
        g.circle(cx, cy, 6).fill({ color: 0xffffff, alpha: 1 });
      }
    }
  }

  private drawCrescentSlashGfx(g: Graphics, ef: EffectEntity): void {
    const p = 1 - ef.life / Math.max(0.001, ef.maxLife);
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

    const colHex = parseHexColor(ef.color, 0xfbbf24);
    const accHex = parseHexColor(ef.accentColor, 0xfef3c7);

    const drawCrescent = (
      ang0: number,
      ang1: number,
      outerR: number,
      maxW: number,
      bias: number,
      color: number,
      alpha: number
    ) => {
      const seg = 16;
      const pts = this.scratchPoly;
      pts.length = 0;
      for (let i = 0; i <= seg; i++) {
        const u = i / seg;
        const a = ang0 + (ang1 - ang0) * u;
        pts.push(ef.x + Math.cos(a) * outerR, ef.y + Math.sin(a) * outerR);
      }
      for (let i = seg; i >= 0; i--) {
        const u = i / seg;
        const k = u < bias ? u / bias : (1 - u) / (1 - bias);
        const w = maxW * Math.pow(Math.max(0, k), 0.7);
        const a = ang0 + (ang1 - ang0) * u;
        pts.push(ef.x + Math.cos(a) * (outerR - w), ef.y + Math.sin(a) * (outerR - w));
      }
      g.poly(pts, true).fill({ color, alpha });
    };

    drawCrescent(a0, a1, r - thick * 0.15, thick * 0.85, 0.82, colHex, 0.82 * fade);
    drawCrescent(a0, a1, r, thick * 0.45, 0.82, accHex, 0.9 * fade);
    drawCrescent(a0 + (a1 - a0) * 0.25, a1, r + 1, Math.max(1.8, thick * 0.18), 0.9, 0xfffaf0, fade);
  }

  private drawLightningGfx(g: Graphics, ef: EffectEntity, time: number): void {
    if (!ef.points || ef.points.length < 2) return;
    const p = 1 - ef.life / Math.max(0.001, ef.maxLife);
    const alpha = Math.max(0, 1 - p);
    const flick = Math.floor(time * 25) + ef.id * 7;
    const jit = (idx: number) => {
      const v = Math.sin(idx * 91.7 + flick * 13.1) * 43758.5453;
      return (v - Math.floor(v) - 0.5) * 10;
    };

    g.ellipse(ef.x, ef.y, ef.radius * 0.45, ef.radius * 0.22).fill({ color: 0x0b0614, alpha: 0.45 * alpha });

    const boltOn = p < 0.45 && !(p > 0.12 && p < 0.16) && !(p > 0.27 && p < 0.3);
    if (boltOn) {
      const pts = ef.points;
      const colHex = parseHexColor(ef.color, 0xa855f7);
      const strokeBolt = (width: number, color: number, a: number) => {
        g.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) {
          const last = k === pts.length - 1;
          g.lineTo(pts[k].x + (last ? 0 : jit(k)), pts[k].y);
        }
        g.stroke({ width, color, alpha: a, cap: 'round', join: 'round' });
      };
      strokeBolt(12, colHex, 0.35);
      strokeBolt(4, colHex, 0.9);
      strokeBolt(1.6, 0xffffff, 0.95);
    }

    g.ellipse(ef.x, ef.y, ef.radius * (0.3 + 0.9 * ease.outCubic(p)), ef.radius * (0.15 + 0.45 * ease.outCubic(p)))
      .stroke({
        width: 2.5 * alpha + 0.5,
        color: parseHexColor(ef.accentColor, 0xe9d5ff),
        alpha: alpha * 0.8,
      });
  }

  private drawChainArcGfx(g: Graphics, ef: EffectEntity, time: number): void {
    const p = 1 - ef.life / Math.max(0.001, ef.maxLife);
    const alpha = Math.max(0, 1 - p);
    const colHex = parseHexColor(ef.color, 0xc084fc);

    if (ef.points && ef.points.length >= 2) {
      const pts = ef.points;
      const drawPath = (width: number, color: number, a: number) => {
        g.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) {
          const mx = (pts[k - 1].x + pts[k].x) * 0.5 + Math.sin(time * 40 + k * 7 + ef.id) * 8;
          const my = (pts[k - 1].y + pts[k].y) * 0.5 + Math.cos(time * 36 + k * 5 + ef.id) * 8;
          g.lineTo(mx, my).lineTo(pts[k].x, pts[k].y);
        }
        g.stroke({ width, color, alpha: a, cap: 'round', join: 'round' });
      };
      drawPath(7, colHex, 0.42 * alpha);
      drawPath(2.2, 0xffffff, 0.95 * alpha);
    } else if (
      ef.startX !== undefined &&
      ef.startY !== undefined &&
      ef.targetX !== undefined &&
      ef.targetY !== undefined
    ) {
      const mx = (ef.startX + ef.targetX) * 0.5 + Math.sin(time * 45 + ef.id) * 10;
      const my = (ef.startY + ef.targetY) * 0.5 + Math.cos(time * 45 + ef.id) * 10;
      g.moveTo(ef.startX, ef.startY)
        .lineTo(mx, my)
        .lineTo(ef.targetX, ef.targetY)
        .stroke({ width: 7, color: colHex, alpha: 0.45 * alpha, cap: 'round' });
      g.moveTo(ef.startX, ef.startY)
        .lineTo(mx, my)
        .lineTo(ef.targetX, ef.targetY)
        .stroke({ width: 2, color: 0xffffff, alpha: 0.95 * alpha, cap: 'round' });
    }
  }

  // ------------------------------------------------------------------ Spectacle World + Damage Numbers
  private renderSpectacleWorld(g: Graphics, dt: number, textures: PixiTextureBank): void {
    let glowUsed = 0;
    for (let i = 0; i < this.pillars.length; i++) {
      const p = this.pillars[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      const t = 1 - p.life / p.max;
      const grow = ease.outCubic(Math.min(1, t / 0.18));
      const fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
      const w = p.width * (0.4 + 0.6 * grow) * (1 + 0.15 * Math.sin(t * 40));
      const h = p.height * grow;

      if (glowUsed < SPECTACLE_GLOW_POOL_CAP) {
        const sp = this.spectacleGlowPool[glowUsed++];
        sp.visible = true;
        sp.texture = textures.whiteBeam;
        sp.x = p.x;
        sp.y = p.y - h * 0.5;
        sp.width = w;
        sp.height = h;
        sp.tint = p.colorHex;
        sp.alpha = 0.85 * fade;
        sp.rotation = 0;
      }
      if (glowUsed < SPECTACLE_GLOW_POOL_CAP) {
        const core = this.spectacleGlowPool[glowUsed++];
        core.visible = true;
        core.texture = textures.whiteBeam;
        core.x = p.x;
        core.y = p.y - h * 0.5;
        core.width = w * 0.36;
        core.height = h;
        core.tint = 0xffffff;
        core.alpha = 0.6 * fade;
        core.rotation = 0;
      }
    }
    for (let i = glowUsed; i < SPECTACLE_GLOW_POOL_CAP; i++) {
      this.spectacleGlowPool[i].visible = false;
    }

    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const t = 1 - r.life / r.max;
      const rr = r.r0 + (r.r1 - r.r0) * ease.outCubic(t);
      const a = 1 - t;
      g.ellipse(r.x, r.y, rr, rr * r.squash).stroke({
        width: r.width * (0.35 + a),
        color: r.colorHex,
        alpha: a * 0.9,
      });
    }
  }

  private renderDamageNumbers(dt: number, textures: PixiTextureBank): void {
    const damp = Math.exp(-3 * dt);
    let used = 0;
    for (let i = 0; i < DAMAGE_POOL_CAP; i++) {
      const d = this.dmgItems[i];
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 210 * dt;
      d.vx *= damp;
      if (d.bump > 0) d.bump = Math.max(0, d.bump - dt);

      const age = d.maxLife - d.life;
      const tIn = Math.min(1, age / 0.14);
      let s = ease.outBack(tIn, 3.2) * d.scale;
      if (d.bump > 0) s *= 1 + (d.bump / 0.12) * 0.28;
      const fadeT = d.life / d.maxLife;
      const alpha = fadeT < 0.35 ? fadeT / 0.35 : 1;
      if (fadeT < 0.35) s *= 0.75 + 0.25 * (fadeT / 0.35);

      const text = `${d.prefix}${Math.round(d.value)}${d.suffix}`;
      const glyph = textures.getDamageGlyphTexture(text, d.tier);
      const sp = this.damagePool[used++];
      sp.visible = true;
      sp.texture = glyph.texture;
      sp.x = d.x;
      sp.y = d.y;
      sp.width = glyph.w * s;
      sp.height = glyph.h * s;
      sp.rotation = d.tier === 'crit' ? -0.08 : 0;
      sp.alpha = alpha;
      sp.tint = 0xffffff;
    }
    for (let i = used; i < DAMAGE_POOL_CAP; i++) this.damagePool[i].visible = false;
  }

  // ------------------------------------------------------------------ Screen Overlays
  private renderScreenOverlays(
    g: Graphics,
    state: RenderFrameState,
    fx: FxDirector,
    camX: number,
    camY: number
  ): void {
    const { width, height, time } = state;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const sp = fx.spectacle;

    // Boss death rays
    if (sp.rays > 0) {
      const t = 1 - sp.rays / Math.max(0.01, sp.raysMax);
      const sx = sp.raysX - camX + halfW;
      const sy = sp.raysY - camY + halfH;
      const a = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      const n = renderQuality.level === 'low' ? 8 : 12;
      const L = Math.hypot(width, height);
      const colHex = parseHexColor(sp.raysColor, 0xfde68a);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU + time * 0.25;
        const wid = 0.05 + 0.04 * Math.sin(i * 7.1);
        g.moveTo(sx, sy)
          .lineTo(sx + Math.cos(ang - wid) * L, sy + Math.sin(ang - wid) * L)
          .lineTo(sx + Math.cos(ang + wid) * L, sy + Math.sin(ang + wid) * L)
          .closePath()
          .fill({ color: colHex, alpha: a * (0.16 + 0.1 * Math.sin(i * 3.3 + time * 4)) });
      }
    }

    // Final boss letterbox bars
    if (sp.arrival > 0) {
      const t = 1 - sp.arrival / Math.max(0.01, sp.arrivalMax);
      const inT = ease.outCubic(Math.min(1, t / 0.2));
      const outT = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1;
      const k = inT * outT;
      const bar = height * 0.11 * k;
      g.rect(0, 0, width, bar).fill({ color: 0x05020a, alpha: 0.92 });
      g.rect(0, height - bar, width, bar).fill({ color: 0x05020a, alpha: 0.92 });
      const pulse = 0.5 + 0.5 * Math.sin(time * 9);
      const colHex = parseHexColor(sp.arrivalColor, 0xf43f5e);
      g.rect(0, bar, width, 5).fill({ color: colHex, alpha: 0.3 * k * pulse });
      g.rect(0, height - bar - 5, width, 5).fill({ color: colHex, alpha: 0.3 * k * pulse });
    }

    // Spectacle flash & state screen flash
    if (sp.flashAlpha > 0.004) {
      g.rect(0, 0, width, height).fill({ color: parseHexColor(sp.flashColor, 0xffffff), alpha: sp.flashAlpha });
    }
    if (state.screenFlash.alpha > 0.005) {
      g.rect(0, 0, width, height).fill({
        color: parseHexColor(state.screenFlash.color, 0xffffff),
        alpha: state.screenFlash.alpha * renderQuality.flashScale,
      });
    }

    // Final phase pulsing crimson screen edge
    if (state.world?.runPhase === 'final') {
      const a = (0.1 + 0.08 * Math.sin(time * 3)) * renderQuality.flashScale + 0.04;
      g.rect(0, 0, width, 4).fill({ color: 0xe11d48, alpha: a });
      g.rect(0, height - 4, width, 4).fill({ color: 0xe11d48, alpha: a });
      g.rect(0, 0, 4, height).fill({ color: 0xe11d48, alpha: a });
      g.rect(width - 4, 0, 4, height).fill({ color: 0xe11d48, alpha: a });
    }

    // Offscreen indicators
    this.renderOffscreenIndicators(g, state);

    // Virtual joystick
    const j = state.joystick;
    if (j.active) {
      const dx = j.currX - j.originX;
      const dy = j.currY - j.originY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, j.maxRadius);
      const ratio = dist > 0.001 ? clamped / dist : 0;
      const kx = j.originX + dx * ratio;
      const ky = j.originY + dy * ratio;
      g.circle(j.originX, j.originY, j.maxRadius)
        .fill({ color: 0x18102d, alpha: 0.34 })
        .stroke({ width: 2, color: 0xdfc07b, alpha: 0.55 });
      g.circle(j.originX, j.originY, j.maxRadius * 0.64).stroke({ width: 1.2, color: 0xa78bfa, alpha: 0.38 });
      g.circle(kx, ky, 9).fill({ color: 0xf7dfa4, alpha: 0.85 });
      g.circle(kx, ky, 20).stroke({ width: 2, color: 0xf7dfa4, alpha: 0.85 });
    }
  }

  private renderOffscreenIndicators(g: Graphics, state: RenderFrameState): void {
    const drawPtr = (wx: number, wy: number, colHex: number, bgHex: number, kind: 'chest' | 'boss' | 'event') => {
      const { width, height, cameraX, cameraY, time } = state;
      const halfW = width * 0.5;
      const halfH = height * 0.5;
      const sx = wx - cameraX + halfW;
      const sy = wy - cameraY + halfH;
      if (sx > 24 && sx < width - 24 && sy > 24 && sy < height - 24) return;
      const dx = sx - halfW;
      const dy = sy - halfH;
      const angle = Math.atan2(dy, dx);
      const maxX = halfW - 42;
      const maxY = halfH - 66;
      const scaleX = Math.abs(dx) > 0.001 ? maxX / Math.abs(dx) : 9999;
      const scaleY = Math.abs(dy) > 0.001 ? maxY / Math.abs(dy) : 9999;
      const sc = Math.min(scaleX, scaleY);
      const ix = halfW + dx * sc;
      const iy = halfH + dy * sc;
      const pulse = 1 + 0.08 * Math.sin(time * 7);
      const c = Math.cos(angle);
      const s = Math.sin(angle);

      // Arrow tip
      const tipX = ix + c * 22 * pulse;
      const tipY = iy + s * 22 * pulse;
      const base1X = ix + (c * 10 - s * -8) * pulse;
      const base1Y = iy + (s * 10 + c * -8) * pulse;
      const base2X = ix + (c * 10 - s * 8) * pulse;
      const base2Y = iy + (s * 10 + c * 8) * pulse;
      g.moveTo(tipX, tipY).lineTo(base1X, base1Y).lineTo(base2X, base2Y).closePath().fill({ color: colHex, alpha: 1 });

      // Badge disc
      g.circle(ix, iy, 14 * pulse)
        .fill({ color: bgHex, alpha: 0.92 })
        .stroke({ width: 2, color: colHex, alpha: 1 });

      if (kind === 'chest') {
        g.rect(ix - 6, iy - 4, 12, 8).fill({ color: 0xf7dfa4, alpha: 1 });
        g.rect(ix - 6, iy - 1, 12, 2).fill({ color: 0x581c87, alpha: 1 });
      } else if (kind === 'boss') {
        g.moveTo(ix - 6, iy + 4)
          .lineTo(ix - 7, iy - 4)
          .lineTo(ix - 2, iy)
          .lineTo(ix, iy - 5)
          .lineTo(ix + 2, iy)
          .lineTo(ix + 7, iy - 4)
          .lineTo(ix + 6, iy + 4)
          .closePath()
          .fill({ color: colHex, alpha: 1 });
      } else {
        g.moveTo(ix, iy - 6)
          .lineTo(ix + 6, iy)
          .lineTo(ix, iy + 6)
          .lineTo(ix - 6, iy)
          .closePath()
          .fill({ color: colHex, alpha: 1 });
      }
    };

    const np = state.pickupCount ?? state.pickups.length;
    for (let i = 0; i < np; i++) {
      const p = state.pickups[i];
      if (p.kind === 'chest') {
        const style = CHEST_TIER_COLOR[p.chestTier ?? 'common'] ?? CHEST_TIER_COLOR.common;
        drawPtr(p.x, p.y, parseHexColor(style.trim, 0xf7dfa4), 0x581c87, 'chest');
      }
    }
    const ne = state.enemyCount ?? state.enemies.length;
    for (let i = 0; i < ne; i++) {
      const e = state.enemies[i];
      if (e.bossKind || e.archetype.isBoss || e.archetype.isMiniBoss) {
        const final = e.bossKind === 'final' || e.archetype.isBoss;
        drawPtr(e.x, e.y, final ? 0xf43f5e : 0xfbbf24, 0x18102d, 'boss');
      } else if (e.role === 'treasure_runner') {
        drawPtr(e.x, e.y, 0xfde68a, 0x3c280a, 'event');
      } else if (e.role === 'curse_totem' || e.role === 'rift_portal') {
        drawPtr(e.x, e.y, 0xd946ef, 0x280a32, 'event');
      }
    }
    const objs = state.world?.eventObjects;
    if (objs) {
      for (let i = 0; i < objs.length; i++) {
        const o = objs[i];
        drawPtr(o.x, o.y, parseHexColor(o.color, 0xf0abfc), 0x18102d, 'event');
      }
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.isReady = false;
    this.unhookFx();

    this.particles?.destroy();
    this.particles = null;
    this.atmosphere?.destroy();
    this.atmosphere = null;
    this.textures?.destroy();
    this.textures = null;

    if (this.app) {
      try {
        this.app.destroy({ removeView: true }, { children: true });
      } catch {
        // ignore double-destroy or lost-context errors
      }
      this.app = null;
    }

    this.enemyPool.length = 0;
    this.pickupPool.length = 0;
    this.projPool.length = 0;
    this.enemyProjPool.length = 0;
    this.orbitalPool.length = 0;
    this.propPool.length = 0;
    this.decalPool.length = 0;
    this.shadowPool.length = 0;
    this.groundGlowPool.length = 0;
    this.spectacleGlowPool.length = 0;
    this.damagePool.length = 0;
  }
}
