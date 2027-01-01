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
  CanvasSource,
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
  MerchantShrineState,
  PlayerRenderState,
  StageTheme,
  TelegraphState,
} from '../../types/game';
import { directionFromVector } from '../../data/sprites8';
import { EVOLUTION_VISUAL_SCALE } from '../../data/evolutions';
import { CHEST_TIER_COLOR, type RenderFrameState } from '../renderer';
import type { FxDirector } from '../fx/frame';
import { clearCanvasCaches, hash2D } from '../fx/canvasCache';
import type { DamageTier, SpawnDamageOpts } from '../fx/damageNumbers';
import { ease, iFrameAlpha } from '../fx/juice';
import type { EmitOptions } from '../fx/particles';
import { renderDpr, renderQuality } from '../fx/quality';
import {
  computeProjectedShadow3D,
  type ProjectedShadow3D,
  type ShadowLight3D,
} from '../fx/shadow3d';
import { STAGE_ART } from '../fx/stageArt';
import {
  classifyLandmarkKind,
  collectTorchPillarsInView,
  type TorchPillarLightPoint,
} from '../landmarks';
import { PixiAtmosphere } from './PixiAtmosphere';
import { PixiParticles } from './PixiParticles';
import { parseHexColor, PixiTextureBank, type LandmarkKind, type VfxTextureKey } from './PixiTextures';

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
const LANDMARK_POOL_CAP = 96;
const LANDMARK_CELL = 440;
const LANDMARK_PLAZA_RADIUS_SQ = 260 * 260;
const SHADOW_POOL_CAP = 260;
const GROUND_GLOW_POOL_CAP = 192;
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

function safeFin(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

function validPoint(x: number, y: number): boolean {
  return Number.isFinite(x) && Number.isFinite(y);
}

function validCircle(x: number, y: number, r: number): boolean {
  return r > 0 && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r);
}

function isUltraGoldAccent(color?: string): boolean {
  if (!color) return false;
  const c = color.toLowerCase();
  return (
    c === '#fde68a' ||
    c === '#fbbf24' ||
    c === '#fef08a' ||
    c === '#f7dfa4' ||
    c === '#ffd700' ||
    c === '#fff7d6'
  );
}

/** Detects rose-gold / crimson-gold / celestial Fusion weapon palettes for extra plasma bloom. */
function isFusionPlasmaColors(color?: string, accent?: string): boolean {
  const isWarmFusionHex = (hex?: string): boolean => {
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
  return (isWarmFusionHex(color) && isWarmFusionHex(accent)) || isUltraGoldAccent(accent);
}

export class PixiGameRenderer {
  readonly ready: Promise<boolean>;
  public onFatalError: ((err: unknown) => void) | null = null;

  private app: Application | null = null;
  private textures: PixiTextureBank | null = null;
  private particles: PixiParticles | null = null;
  private atmosphere: PixiAtmosphere | null = null;

  private _backend: 'webgpu' | 'webgl' | 'canvas2d' = 'canvas2d';
  private _hasFatalError = false;
  private consecutiveRenderErrors = 0;
  private contextLostCanvas: HTMLCanvasElement | null = null;
  private isReady = false;
  private destroyed = false;

  private readonly handleContextLost = (ev: Event): void => {
    ev.preventDefault();
    this._hasFatalError = true;
    this.isReady = false;
    this.unhookFx();
    if (this.app?.canvas) this.app.canvas.style.display = 'none';
    console.error('[PixiGameRenderer] WebGL context lost — signalling fatal error');
    this.onFatalError?.(new Error('webglcontextlost'));
  };

  private sortRefX = 0;
  private sortRefY = 0;
  private readonly byDistToPlayer = (a: EnemyEntity, b: EnemyEntity): number => {
    const dax = a.x - this.sortRefX;
    const day = a.y - this.sortRefY;
    const dbx = b.x - this.sortRefX;
    const dby = b.y - this.sortRefY;
    return dax * dax + day * day - (dbx * dbx + dby * dby);
  };

  private width: number;
  private height: number;
  private dpr: number;

  // Scene graph containers
  private shakeRoot!: Container;
  private floorTile!: TilingSprite;
  private macroTile!: TilingSprite;
  private worldLayer!: Container;
  private groundLayer!: Container;
  private decalLayer!: Container;
  private landmarkShadowLayer!: Container;
  private landmarkLayer!: Container;
  private landmarkForeLayer!: Container;
  private groundFxGfx!: Graphics;
  private groundGlowLayer!: Container;
  private pickupLayer!: Container;
  private shadowLayer!: Container;
  private propLayer!: Container;
  private merchantBadgeSprite!: Sprite;
  private merchantPromptSprite!: Sprite;
  private santaJensenSprite!: Sprite;
  private lastSantaX = Number.NaN;
  private santaFacing = 1;
  private santaDustAccum = 0;
  private merchantPromptTex: Texture | null = null;
  private merchantPromptSource: CanvasSource | null = null;
  private enemyLayer!: Container;
  private bossLayer!: Container;
  private remotePlayerLayer!: Container;
  private playerSprite!: Sprite;
  private playerFlashSprite!: Sprite;
  private playerBehindGhostSprite!: Sprite;
  private playerOccludedByLandmark = false;
  private orbitalLayer!: Container;
  private projGlowLayer!: Container;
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
  private bossPool: Sprite[] = [];
  private remoteSpritePool: Sprite[] = [];
  private remoteTagPool: Sprite[] = [];
  private pickupPool: Sprite[] = [];
  private projGlowPool: Sprite[] = [];
  private projPool: Sprite[] = [];
  private enemyProjPool: Sprite[] = [];
  private orbitalPool: Sprite[] = [];
  private propPool: Sprite[] = [];
  private decalPool: Sprite[] = [];
  private landmarkShadowPool: Sprite[] = [];
  private landmarkPool: Sprite[] = [];
  private landmarkForePool: Sprite[] = [];
  private shadowPool: Sprite[] = [];
  private groundGlowPool: Sprite[] = [];
  private spectacleGlowPool: Sprite[] = [];
  private damagePool: Sprite[] = [];

  // High-water marks for sprite pools (avoid clearing thousands of already-hidden sprites every frame)
  private prevEnemyUsed = 0;
  private prevBossUsed = 0;
  private prevPickupUsed = 0;
  private prevProjUsed = 0;
  private prevEnemyProjUsed = 0;
  private prevProjGlowUsed = 0;
  private prevGroundGlowUsed = 0;
  private prevShadowUsed = 0;
  private prevPropUsed = 0;
  private prevDecalUsed = 0;
  private prevLandmarkUsed = 0;
  private prevLandmarkForeUsed = 0;
  private prevLandmarkShadowUsed = 0;
  private prevOrbitalUsed = 0;

  // Reused scratch arrays (zero per-frame allocation)
  private readonly scratchVisible: EnemyEntity[] = [];
  private readonly scratchBosses: EnemyEntity[] = [];
  private readonly scratchPoly: number[] = [];
  private readonly shadowLights3D: ShadowLight3D[] = [];
  private shadowLightCount = 0;
  private readonly torchScratch: TorchPillarLightPoint[] = [];
  private readonly shadowProj: ProjectedShadow3D = {
    cx: 0,
    cy: 0,
    length: 40,
    width: 20,
    rotation: 0.58,
    alpha: 0.4,
  };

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
    this.dpr = renderDpr(this.width, this.height);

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

  get hasFatalError(): boolean {
    return this._hasFatalError;
  }

  get particleCount(): number {
    return this.particles ? this.particles.count : 0;
  }

  getCanvas(): HTMLCanvasElement | null {
    return this.app?.canvas ?? null;
  }

  private async initAsync(): Promise<boolean> {
    const bgHex = parseHexColor(this.theme.bgPrimary, 0x150e28);
    // Multi-tier GPU fallback ladder with a fresh <canvas> per attempt so Linux Chrome
    // ANGLE-Vulkan / Mesa rejecting `powerPreference: 'high-performance'` NEVER silently
    // drops the game down to slow CPU Canvas2D.
    const tiers: Array<{
      label: string;
      opts: () => Record<string, unknown>;
    }> = [
      {
        label: 'webgl-high-perf',
        opts: () => ({
          canvas: document.createElement('canvas'),
          preference: 'webgl',
          antialias: true,
          powerPreference: 'high-performance',
          failIfMajorPerformanceCaveat: false,
          backgroundColor: bgHex,
          resolution: this.dpr,
          autoDensity: true,
          autoStart: false,
          width: this.width,
          height: this.height,
        }),
      },
      {
        label: 'webgl-default',
        opts: () => ({
          canvas: document.createElement('canvas'),
          preference: 'webgl',
          antialias: true,
          powerPreference: 'default',
          failIfMajorPerformanceCaveat: false,
          backgroundColor: bgHex,
          resolution: this.dpr,
          autoDensity: true,
          autoStart: false,
          width: this.width,
          height: this.height,
        }),
      },
      {
        label: 'webgl-minimal',
        opts: () => ({
          canvas: document.createElement('canvas'),
          preference: 'webgl',
          antialias: true,
          backgroundColor: bgHex,
          resolution: this.dpr,
          autoDensity: true,
          autoStart: false,
          width: this.width,
          height: this.height,
        }),
      },
      {
        label: 'webgpu-fallback',
        opts: () => ({
          canvas: document.createElement('canvas'),
          preference: 'webgpu',
          antialias: true,
          backgroundColor: bgHex,
          resolution: this.dpr,
          autoDensity: true,
          autoStart: false,
          width: this.width,
          height: this.height,
        }),
      },
    ];

    let app: Application | null = null;
    let lastErr: unknown = null;

    for (const tier of tiers) {
      if (this.destroyed) return false;
      let candidate: Application | null = null;
      try {
        candidate = new Application();
        await candidate.init(tier.opts() as Parameters<Application['init']>[0]);
        if (this.destroyed) {
          candidate.destroy({ removeView: true }, { children: true });
          return false;
        }
        if (
          candidate.renderer.type === RendererType.WEBGL ||
          candidate.renderer.type === RendererType.WEBGPU
        ) {
          app = candidate;
          this._backend =
            candidate.renderer.type === RendererType.WEBGPU ? 'webgpu' : 'webgl';
          break;
        }
        candidate.destroy({ removeView: true }, { children: true });
      } catch (err) {
        lastErr = err;
        if (candidate) {
          try {
            candidate.destroy({ removeView: true }, { children: true });
          } catch {
            // ignore cleanup failure
          }
        }
      }
    }

    if (!app) {
      console.warn('[PixiGameRenderer] WebGL/WebGPU unavailable after fallback ladder, falling back to Canvas2D:', lastErr);
      this.app = null;
      this._backend = 'canvas2d';
      return false;
    }

    try {
      const canvas = app.canvas;
      canvas.style.position = 'absolute';
      canvas.style.inset = '0';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.style.pointerEvents = 'none';
      canvas.style.zIndex = '1';
      canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
      this.contextLostCanvas = canvas;
      this.host.appendChild(canvas);

      this.app = app;
      this.textures = new PixiTextureBank(this.baseUrl, this.theme.tileStyle);
      this.particles = new PixiParticles(this.textures.whiteSpark16, 12_000);
      this.atmosphere = new PixiAtmosphere(this.textures, this.width, this.height);

      this.buildSceneGraph(app);
      this.isReady = true;
      return true;
    } catch (err) {
      console.warn('[PixiGameRenderer] Scene setup failed, falling back to Canvas2D:', err);
      try {
        app.destroy({ removeView: true }, { children: true });
      } catch {
        // ignore cleanup failure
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
    this.groundLayer = new Container();
    this.decalLayer = new Container();
    this.landmarkShadowLayer = new Container();
    this.landmarkLayer = new Container();
    this.landmarkForeLayer = new Container();
    this.groundLayer.addChild(this.decalLayer, this.landmarkShadowLayer, this.landmarkLayer);
    this.groundFxGfx = new Graphics();
    this.groundGlowLayer = new Container();
    this.pickupLayer = new Container();
    this.shadowLayer = new Container();
    this.propLayer = new Container();
    this.merchantBadgeSprite = new Sprite(this.textures?.merchantBadgeTex ?? Texture.EMPTY);
    this.merchantBadgeSprite.anchor.set(0.5, 0.5);
    this.merchantBadgeSprite.visible = false;
    this.merchantPromptTex = this.buildMerchantPromptTexture();
    this.merchantPromptSprite = new Sprite(this.merchantPromptTex ?? Texture.EMPTY);
    this.merchantPromptSprite.anchor.set(0.5, 0.5);
    this.merchantPromptSprite.visible = false;
    this.santaJensenSprite = new Sprite(Texture.EMPTY);
    this.santaJensenSprite.anchor.set(0.5, 0.5);
    this.santaJensenSprite.visible = false;
    this.enemyLayer = new Container();
    this.bossLayer = new Container();
    this.remotePlayerLayer = new Container();
    this.playerSprite = new Sprite(Texture.EMPTY);
    this.playerSprite.anchor.set(0.5, 1);
    this.playerFlashSprite = new Sprite(Texture.EMPTY);
    this.playerFlashSprite.anchor.set(0.5, 1);
    this.playerFlashSprite.visible = false;
    this.playerBehindGhostSprite = new Sprite(Texture.EMPTY);
    this.playerBehindGhostSprite.anchor.set(0.5, 1);
    this.playerBehindGhostSprite.visible = false;
    this.orbitalLayer = new Container();
    this.projGlowLayer = new Container();
    this.projectileLayer = new Container();
    this.enemyProjLayer = new Container();
    this.worldFxGfx = new Graphics();

    this.worldLayer.addChild(
      this.groundLayer,
      this.groundFxGfx,
      this.groundGlowLayer,
      this.pickupLayer,
      this.shadowLayer,
      this.propLayer,
      this.merchantBadgeSprite,
      this.enemyLayer,
      this.projGlowLayer,
      this.orbitalLayer,
      this.projectileLayer,
      this.worldFxGfx,
      // Keep colossal Bosses & Player crisply ABOVE ground vortices, meteor pools & player combat FX!
      this.bossLayer,
      this.remotePlayerLayer,
      this.playerSprite,
      this.playerFlashSprite,
      this.landmarkForeLayer,
      this.playerBehindGhostSprite,
      this.enemyProjLayer,
      this.santaJensenSprite,
      this.merchantPromptSprite
    );
    this.shakeRoot.addChild(this.worldLayer);

    // Pre-allocate Sprite pools ONCE
    this.decalPool = this.makeSpritePool(this.decalLayer, DECAL_POOL_CAP, false);
    this.landmarkShadowPool = this.makeSpritePool(this.landmarkShadowLayer, LANDMARK_POOL_CAP, false);
    this.landmarkPool = this.makeSpritePool(this.landmarkLayer, LANDMARK_POOL_CAP, false);
    this.landmarkForePool = this.makeSpritePool(this.landmarkForeLayer, 24, false);
    this.groundGlowPool = this.makeSpritePool(this.groundGlowLayer, GROUND_GLOW_POOL_CAP, false);
    this.pickupPool = this.makeSpritePool(this.pickupLayer, PICKUP_POOL_CAP, false);
    this.shadowPool = this.makeSpritePool(this.shadowLayer, SHADOW_POOL_CAP, false);
    this.propPool = this.makeSpritePool(this.propLayer, PROP_POOL_CAP, false);
    this.enemyPool = this.makeSpritePool(this.enemyLayer, ENEMY_POOL_CAP, false);
    this.bossPool = this.makeSpritePool(this.bossLayer, 24, false);
    this.remoteSpritePool = this.makeSpritePool(this.remotePlayerLayer, 4, false);
    this.remoteTagPool = this.makeSpritePool(this.remotePlayerLayer, 4, false);
    this.projGlowPool = this.makeSpritePool(this.projGlowLayer, PROJ_POOL_CAP + ORBITAL_POOL_CAP, false);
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
    this.app.canvas.style.width = '100%';
    this.app.canvas.style.height = '100%';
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
    if (!validPoint(x, y) || !Number.isFinite(value)) return;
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
    if (!validPoint(x, y) || !Number.isFinite(r0) || !Number.isFinite(r1) || !Number.isFinite(life) || life <= 0) {
      return;
    }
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
    if (!validPoint(x, y) || !Number.isFinite(life) || life <= 0) return;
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
  render(state: RenderFrameState, fx: FxDirector, dt: number): boolean {
    if (
      !this.isReady ||
      !this.app ||
      !this.textures ||
      !this.particles ||
      !this.atmosphere ||
      this.destroyed ||
      this._hasFatalError
    ) {
      return false;
    }

    try {
      const t0 = performance.now();
      this.ensureFxHooked(fx);

      // Detach any hidden damagePool sprites BEFORE flushing deferred glyph destroys
      // so ZERO sprite ever holds a destroyed Texture handle!
      for (let i = 0; i < this.damagePool.length; i++) {
        const dsp = this.damagePool[i];
        if (!dsp.visible && dsp.texture !== Texture.EMPTY) {
          dsp.texture = Texture.EMPTY;
        }
      }
      this.textures.flushDeferredDestroys();

      const width = Math.max(1, safeFin(state.width, this.width));
      const height = Math.max(1, safeFin(state.height, this.height));
      const time = safeFin(state.time, 0);
      if (width !== this.width || height !== this.height) {
        this.resize(width, height, this.dpr);
      }

      const rawDt = safeFin(dt, 0.016);
      const safeDt = rawDt > 0.05 ? 0.05 : rawDt < 0 ? 0 : rawDt;
      const textures = this.textures;
      const art = STAGE_ART[state.theme.tileStyle];
      const so = fx.shakeOffset;
      const soX = safeFin(so.x, 0);
      const soY = safeFin(so.y, 0);
      const soRot = Math.max(-0.5, Math.min(0.5, safeFin(so.rot, 0)));
      const camX = safeFin(state.cameraX, 0) + safeFin(state.shakeX, 0) + soX;
      const camY = safeFin(state.cameraY, 0) + safeFin(state.shakeY, 0) + soY;
      const zoom = Math.max(0.55, Math.min(1.45, safeFin(state.cameraZoom ?? 1, 1)));
      const halfW = width * 0.5;
      const halfH = height * 0.5;
      const visHalfW = halfW / zoom;
      const visHalfH = halfH / zoom;
      const margin = 96 / zoom;
      const minX = camX - visHalfW - margin;
      const maxX = camX + visHalfW + margin;
      const minY = camY - visHalfH - margin;
      const maxY = camY + visHalfH + margin;

      // Camera shake rotation around screen center
      if (Math.abs(soRot) > 0.0002) {
        this.shakeRoot.pivot.set(halfW, halfH);
        this.shakeRoot.position.set(halfW, halfH);
        this.shakeRoot.rotation = soRot;
      } else {
        this.shakeRoot.pivot.set(0, 0);
        this.shakeRoot.position.set(0, 0);
        this.shakeRoot.rotation = 0;
      }

      // 1) Floor TilingSprite + anti-tiling macro blotches (scaled cleanly with Camera FOV zoom)
      const tileTex = textures.getStageTileTexture(state.theme.tileStyle);
      if (tileTex && !tileTex.destroyed) {
        if (this.floorTile.texture !== tileTex) this.floorTile.texture = tileTex;
        this.floorTile.visible = true;
        this.floorTile.tileScale.set(art.tileScale * zoom, art.tileScale * zoom);
        this.floorTile.tilePosition.set(halfW - camX * zoom, halfH - camY * zoom);
      } else {
        this.floorTile.visible = false;
      }

      const fogTex = textures.getFogTexture();
      if (fogTex && !fogTex.destroyed && art.macroAlpha > 0) {
        if (this.macroTile.texture !== fogTex) this.macroTile.texture = fogTex;
        this.macroTile.visible = true;
        this.macroTile.alpha = art.macroAlpha;
        this.macroTile.tileScale.set(7 * zoom, 7 * zoom);
        this.macroTile.tilePosition.set(halfW - camX * zoom + 97 * zoom, halfH - camY * zoom + 211 * zoom);
      } else {
        this.macroTile.visible = false;
      }

      // Position & scale world layers around screen center for Wide / Normal / Narrow FOV
      const ox = halfW - camX * zoom;
      const oy = halfH - camY * zoom;
      this.worldLayer.scale.set(zoom, zoom);
      this.worldLayer.position.set(ox, oy);
      this.emissiveWorldLayer.scale.set(zoom, zoom);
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

      // Gather 3-axis (X, Y, Z) shadow-casting local lights (Torch Pillars + Shrine + Player aura)
      this.collectShadowLights3D(state, minX, minY, maxX, maxY);

      // 2) World-anchored decals & architectural landmarks (pooled Sprites)
      this.renderDecals(textures, art, minX, maxX, minY, maxY);
      this.renderLandmarks(
        textures,
        state.theme.tileStyle,
        time,
        state.world?.merchantShrine,
        state.player.x,
        state.player.y + 28,
        minX,
        maxX,
        minY,
        maxY,
        nextGroundGlow
      );

      // 3) Ground hazards, telegraphs, event objects & Merchant Shrine
      const world = state.world;
      if (world) {
        this.renderHazardsGround(groundGfx, world.hazards, time, textures, nextGroundGlow);
        this.renderTelegraphs(groundGfx, world.telegraphs, time);
        this.renderEventObjects(
          groundGfx,
          worldGfx,
          world.eventObjects,
          time,
          safeDt,
          textures,
          nextGroundGlow,
          nextShadow
        );
        this.renderMerchantShrine(groundGfx, world.merchantShrine, time, textures, nextGroundGlow);
      } else {
        this.merchantBadgeSprite.visible = false;
        this.merchantPromptSprite.visible = false;
        this.santaJensenSprite.visible = false;
      }

      // 4) Sanctuary aura & ground effects (meteor zones, pulses, frost nova, gravity vortex, ultimates)
      this.renderSanctuaryAura(groundGfx, state, textures, nextGroundGlow);
      this.renderGroundEffects(groundGfx, state, textures, nextGroundGlow);

      // 5) Pickups (pooled Sprites + chest beams)
      this.renderPickups(state, textures, minX, maxX, minY, maxY, nextGroundGlow);

      // 6) Destructible Props (pooled Sprites + shadows + hit flash + HP bars)
      this.renderProps(world?.props, time, textures, worldGfx, minX, maxX, minY, maxY, nextShadow, nextGroundGlow);

      // 7) Enemies & Bosses (1,200 pooled Sprites, closest-first prioritized!)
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

      // 8) Co-op teammates & Local Player (8-dir outlined sprite + contact shadow + hit flash + HP bar + Aegis/Frenzy)
      this.renderRemotePlayers(state, textures, worldGfx, nextShadow, nextGroundGlow);
      this.renderPlayer(state, fx, textures, worldGfx, nextShadow);

      // 9) Orbitals, Player Projectiles, Enemy Projectiles
      let projGlowIdx = 0;
      const nextProjGlow = (): Sprite | null =>
        projGlowIdx < this.projGlowPool.length ? this.projGlowPool[projGlowIdx++] : null;
      this.renderOrbitals(state, textures, nextProjGlow);
      this.renderProjectiles(state, textures, worldGfx, minX, maxX, minY, maxY, nextProjGlow);
      for (let i = projGlowIdx; i < this.prevProjGlowUsed; i++) this.projGlowPool[i].visible = false;
      this.prevProjGlowUsed = projGlowIdx;

      // 10) Foreground geometric combat FX & top hazards
      this.renderForegroundEffects(worldGfx, state, textures, nextGroundGlow);
      if (world) {
        this.renderHazardsTop(worldGfx, world.hazards, time, textures, nextGroundGlow);
      }

      // Hide only previously active ground glows & shadows (high-water mark)
      for (let i = glowIdx; i < this.prevGroundGlowUsed; i++) this.groundGlowPool[i].visible = false;
      this.prevGroundGlowUsed = glowIdx;
      for (let i = shadowIdx; i < this.prevShadowUsed; i++) this.shadowPool[i].visible = false;
      this.prevShadowUsed = shadowIdx;

      // 11) GPU Atmosphere (hardware multiply lightmap + fog + bloom + vignette + specials)
      this.atmosphere.update(this.app.renderer, state, art, camX, camY, fx.lightingEnabled, zoom);

      // 12) Spectacle rings/pillars + 12,000-slot GPU ParticleContainer + Damage Numbers
      this.renderSpectacleWorld(specGfx, safeDt, textures);
      this.particles.update(safeDt);
      this.renderDamageNumbers(safeDt, textures);

      // 13) Screen-space overlays (rays, boss arrival letterbox, flash, offscreen indicators, joystick)
      this.renderScreenOverlays(screenGfx, state, fx, camX, camY);

      // Flush single PixiJS GPU frame!
      this.app.render();

      this.consecutiveRenderErrors = 0;

      // Update FxDirector telemetry
      const renderMs = performance.now() - t0;
      fx.stats.lastMs = renderMs;
      fx.stats.renderMs = fx.stats.renderMs === 0 ? renderMs : fx.stats.renderMs * 0.92 + renderMs * 0.08;
      fx.stats.enemiesDrawn = enemiesDrawn;
      fx.stats.particles = this.particles.count;
      fx.stats.lights = this.atmosphere.lastLightCount;
      return true;
    } catch (err) {
      this.consecutiveRenderErrors++;
      console.error('[PixiGameRenderer] Render frame error:', err);
      if (this.consecutiveRenderErrors >= 3) {
        this._hasFatalError = true;
        this.unhookFx();
        if (this.app?.canvas) this.app.canvas.style.display = 'none';
        this.onFatalError?.(err);
      }
      return false;
    }
  }

  // ------------------------------------------------------------------ 3-Axis Shadow Light Sources
  private collectShadowLights3D(
    state: RenderFrameState,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    let n = 0;
    const pushLight = (x: number, y: number, z: number, radius: number, strength: number) => {
      if (n < this.shadowLights3D.length) {
        const slot = this.shadowLights3D[n];
        slot.x = x;
        slot.y = y;
        slot.z = z;
        slot.radius = radius;
        slot.strength = strength;
      } else {
        this.shadowLights3D.push({ x, y, z, radius, strength });
      }
      n++;
    };

    const w = state.world;
    // 1) Visible Torch Pillars & Lanterns (strongest local dynamic 3D shadow casters!)
    const torchCount = collectTorchPillarsInView(
      minX,
      minY,
      maxX,
      maxY,
      w?.merchantShrine,
      this.torchScratch,
      16,
    );
    for (let i = 0; i < torchCount; i++) {
      const tp = this.torchScratch[i];
      const isTorch = tp.scale > 1.0;
      pushLight(tp.x, tp.y + 34, tp.z, isTorch ? 340 * tp.scale : 220 * tp.scale, isTorch ? 0.95 : 0.65);
    }

    // 2) Merchant Shrine golden lantern light
    if (w?.merchantShrine && validPoint(w.merchantShrine.x, w.merchantShrine.y)) {
      pushLight(w.merchantShrine.x, w.merchantShrine.y, 76, 300, 0.82);
    }

    // 3) Destructible braziers
    if (w?.props) {
      for (let i = 0; i < w.props.length && n < 22; i++) {
        const pr = w.props[i];
        if (pr.kind === 'gothic_brazier' && pr.x >= minX && pr.x <= maxX && pr.y >= minY && pr.y <= maxY) {
          pushLight(pr.x, pr.y, 44, 185, 0.68);
        }
      }
    }

    this.shadowLightCount = n;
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
    for (let i = used; i < this.prevDecalUsed; i++) this.decalPool[i].visible = false;
    this.prevDecalUsed = used;
  }

  // ------------------------------------------------------------------ Architectural Landmarks
  private renderLandmarks(
    textures: PixiTextureBank,
    tileStyle: StageTheme['tileStyle'],
    time: number,
    shrine: MerchantShrineState | null | undefined,
    playerX: number,
    playerFeetY: number,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    nextGlow: () => Sprite | null
  ): void {
    let used = 0;
    let foreUsed = 0;
    let shadowUsed = 0;
    this.playerOccludedByLandmark = false;

    const c0 = Math.floor((minX - 160) / LANDMARK_CELL);
    const c1 = Math.floor((maxX + 160) / LANDMARK_CELL);
    const r0 = Math.floor((minY - 160) / LANDMARK_CELL);
    const r1 = Math.floor((maxY + 160) / LANDMARK_CELL);

    const hasShrine = !!shrine && validPoint(shrine.x, shrine.y);
    const sx = hasShrine ? shrine!.x : 0;
    const sy = hasShrine ? shrine!.y : 0;

    for (let cy = r0; cy <= r1 && used < LANDMARK_POOL_CAP; cy++) {
      for (let cx = c0; cx <= c1 && used < LANDMARK_POOL_CAP; cx++) {
        const h0 = hash2D(cx, cy);
        if (h0 > 0.72) continue;

        const h1 = hash2D(cx * 37 + 101, cy * 13 + 53);
        const h2 = hash2D(cx * 17 - 89, cy * 41 + 29);
        const wx = (cx + 0.16 + h1 * 0.68) * LANDMARK_CELL;
        const wy = (cy + 0.16 + h2 * 0.68) * LANDMARK_CELL;

        // Keep a clean 260px plaza around world origin (0, 0)
        if (wx * wx + wy * wy < LANDMARK_PLAZA_RADIUS_SQ) continue;
        // Keep a clean 260px plaza around the Merchant Shrine
        if (hasShrine) {
          const dx = wx - sx;
          const dy = wy - sy;
          if (dx * dx + dy * dy < LANDMARK_PLAZA_RADIUS_SQ) continue;
        }

        if (wx < minX - 140 || wx > maxX + 140 || wy < minY - 140 || wy > maxY + 140) continue;

        const hKind = hash2D(cx * 53 + 11, cy * 29 - 67);
        const kind: LandmarkKind = classifyLandmarkKind(hKind);

        const baked = textures.getLandmarkTexture(tileStyle, kind);
        if (!baked.texture || baked.texture.destroyed) continue;

        const sc = 0.92 + 0.18 * hash2D(cx + 313, cy - 197);
        const drawW = baked.w * sc;
        const drawH = baked.h * sc;
        const baseY = wy + baked.shadowOffsetY * sc;
        const topY = wy - drawH * 0.5;
        const inFrontOfPlayer =
          kind !== 'mosaic' &&
          baseY > playerFeetY &&
          Math.abs(playerX - wx) <= drawW * 0.5 + 26 &&
          playerFeetY >= topY - 36 &&
          foreUsed < this.landmarkForePool.length;

        const sp = inFrontOfPlayer
          ? this.landmarkForePool[foreUsed++]
          : this.landmarkPool[used++];
        sp.visible = true;
        sp.texture = baked.texture;
        sp.x = wx;
        sp.y = wy;
        sp.width = drawW;
        sp.height = drawH;
        sp.rotation = kind === 'mosaic' ? Math.floor(h1 * 4) * (Math.PI * 0.25) : 0;
        sp.alpha = inFrontOfPlayer ? baked.alpha * 0.9 : baked.alpha;
        sp.tint = 0xffffff;

        if (inFrontOfPlayer) {
          this.playerOccludedByLandmark = true;
        }

        if (baked.shadowW > 0 && shadowUsed < LANDMARK_POOL_CAP) {
          const zHeight =
            kind === 'statue'
              ? 104 * sc
              : kind === 'arch'
                ? 98 * sc
                : kind === 'pillar'
                  ? 96 * sc
                  : kind === 'torch_pillar'
                    ? 90 * sc
                    : kind === 'lantern'
                      ? 84 * sc
                      : 42 * sc;
          computeProjectedShadow3D(
            wx,
            wy + baked.shadowOffsetY * sc,
            zHeight,
            baked.shadowW * 0.45 * sc,
            this.shadowLights3D,
            this.shadowLightCount,
            this.shadowProj,
          );
          const sh = this.landmarkShadowPool[shadowUsed++];
          sh.visible = true;
          sh.texture = textures.contactShadow;
          sh.x = this.shadowProj.cx;
          sh.y = this.shadowProj.cy;
          sh.width = this.shadowProj.length;
          sh.height = this.shadowProj.width;
          sh.alpha = this.shadowProj.alpha * 0.88;
          sh.rotation = this.shadowProj.rotation;
        }

        if (baked.hasGlow) {
          const gl = nextGlow();
          if (gl) {
            const isTorch = kind === 'torch_pillar';
            const flick = isTorch
              ? 0.86 + 0.14 * Math.sin(time * 9.5 + cx * 3.1 + cy * 5.7) + 0.05 * Math.sin(time * 16.3 + cx)
              : 0.88 + 0.12 * Math.sin(time * 4.2 + cx * 3.1 + cy * 5.7);
            const gr = baked.glowRadius * sc * flick;
            gl.visible = true;
            gl.texture = textures.whiteGlow64;
            gl.x = wx;
            gl.y = wy + baked.glowOffsetY * sc;
            gl.width = gr * 2;
            gl.height = gr * 2;
            gl.tint = isTorch ? 0xff9f38 : baked.glowTint;
            gl.alpha = (isTorch ? 0.52 : 0.34) * flick;
            gl.rotation = 0;
          }
        }
      }
    }

    for (let i = used; i < this.prevLandmarkUsed; i++) this.landmarkPool[i].visible = false;
    this.prevLandmarkUsed = used;
    for (let i = foreUsed; i < this.prevLandmarkForeUsed; i++) this.landmarkForePool[i].visible = false;
    this.prevLandmarkForeUsed = foreUsed;
    for (let i = shadowUsed; i < this.prevLandmarkShadowUsed; i++) this.landmarkShadowPool[i].visible = false;
    this.prevLandmarkShadowUsed = shadowUsed;
  }

  // ------------------------------------------------------------------ Sanctuary & Ground FX
  private renderSanctuaryAura(
    _g: Graphics,
    state: RenderFrameState,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    const aura = state.sanctuaryAura;
    if (!aura.active || !validCircle(state.player.x, state.player.y, aura.radius)) return;
    const { player, time } = state;
    const r = aura.radius;
    const breathe = 1 + 0.025 * Math.sin(time * 2.4);
    const drawR = r * breathe;
    const colHex = parseHexColor(aura.color, 0xd9b56a);
    const accHex = parseHexColor(aura.accent, 0xd9b56a);
    const isFusion = r >= 210 || isFusionPlasmaColors(aura.color, aura.accent);
    const isLunarCool = aura.color.toLowerCase().startsWith('#38') || aura.color.toLowerCase().startsWith('#60') || aura.color.toLowerCase().startsWith('#93') || aura.color.toLowerCase().startsWith('#a5') || aura.color.toLowerCase().startsWith('#81');
    const starlightTex = textures.getCustomVfxTexture('aura_starlight_circle');
    const circleTex = starlightTex ?? textures.runeRingTex;
    const fxAlphaMul = state.world?.reduceEffects ? 0.55 : 1;

    // Strictly ONE crisp rotating magic-circle texture (zero multi-layer texture stacking!)
    // Because only 1 texture is drawn, alpha can sit comfortably at 0.32–0.38 with rich clarity & zero glare.
    const outerRing = nextGlow();
    if (outerRing) {
      outerRing.visible = true;
      outerRing.texture = circleTex;
      outerRing.x = player.x;
      outerRing.y = player.y;
      outerRing.width = drawR * 2.1;
      outerRing.height = drawR * 2.1;
      outerRing.tint = isLunarCool ? colHex : isFusion ? 0xd9b56a : starlightTex ? 0xffffff : accHex;
      outerRing.alpha = (isFusion ? 0.34 : 0.38) * fxAlphaMul;
      outerRing.rotation = time * 0.2;
    }
  }

  private renderGroundEffects(
    g: Graphics,
    state: RenderFrameState,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    const { effects, time } = state;
    const n = state.effectCount ?? effects.length;
    const starlightTex = textures.getCustomVfxTexture('aura_starlight_circle');
    const frostTex = textures.getCustomVfxTexture('aura_frost_nova');
    const crimsonTex = textures.getCustomVfxTexture('aura_crimson_storm');
    const fxAlphaMul = state.world?.reduceEffects ? 0.48 : 1;

    for (let i = 0; i < n; i++) {
      const ef = effects[i];
      if (!validCircle(ef.x, ef.y, ef.radius)) continue;
      const maxLife = Math.max(0.001, safeFin(ef.maxLife, 1));
      const life = Math.max(0, safeFin(ef.life, 0));
      const progress = Math.max(0, Math.min(1, 1 - life / maxLife));

      if (ef.kind === 'meteor_zone') {
        const fade = Math.max(0, Math.min(1, life / 0.5, progress * 5 + 0.2)) * fxAlphaMul;
        const r = ef.radius;
        // Strictly ONE core rotating ground texture (no stacked bloom underneath, clean 0.30–0.34 alpha)
        const swirl = nextGlow();
        if (swirl) {
          swirl.visible = true;
          swirl.texture = crimsonTex ?? textures.runeRingTex;
          swirl.x = ef.x;
          swirl.y = ef.y;
          swirl.width = r * 1.88;
          swirl.height = r * 1.88;
          swirl.tint = parseHexColor(ef.accentColor, 0xfbbf24);
          swirl.alpha = fade * (0.31 + 0.04 * Math.sin(time * 6 + ef.id));
          swirl.rotation = time * 0.8 + ef.id;
        }
      } else if (ef.kind === 'sanctuary_pulse' || ef.kind === 'revive_nova' || ef.kind === 'chest_burst') {
        const expand = ease.outCubic(progress);
        const r = ef.radius * (0.24 + 0.78 * expand);
        const alpha = Math.max(0, 1 - progress) * fxAlphaMul;
        if (!validCircle(ef.x, ef.y, r)) continue;
        const colHex = parseHexColor(ef.color, 0xd9b56a);
        const accHex = parseHexColor(ef.accentColor, 0xfef3c7);

        if (ef.kind === 'sanctuary_pulse') {
          // Do NOT stack a second heavy magic-circle texture on top of the permanent single sanctuary aura!
          // Draw only a single delicate thin expanding pulse ring for crisp tick feedback.
          g.circle(ef.x, ef.y, r).stroke({
            width: 2.2 * (1 - progress) + 0.8,
            color: colHex,
            alpha: alpha * 0.24,
          });
          continue;
        }

        // Revive nova / chest burst: single clean expanding starburst circle
        const circle = nextGlow();
        if (circle) {
          circle.visible = true;
          circle.texture = starlightTex ?? textures.runeRingTex;
          circle.x = ef.x;
          circle.y = ef.y;
          circle.width = r * 2.08;
          circle.height = r * 2.08;
          circle.tint = accHex;
          circle.alpha = alpha * 0.42;
          circle.rotation = progress * 0.6 + ef.id * 0.5;
        }
      } else if (ef.kind === 'quake_slam') {
        const expand = ease.outCubic(Math.min(1, progress * 1.65));
        const rMain = ef.radius * (0.28 + 1.18 * expand);
        const rInner = ef.radius * (0.16 + 0.88 * expand);
        const alpha = Math.max(0, 1 - progress);
        const fissureAlpha = Math.max(0, 1 - progress * 0.88);
        if (!validCircle(ef.x, ef.y, rMain)) continue;

        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = textures.whiteGlow64;
          glow.x = ef.x;
          glow.y = ef.y;
          glow.width = ef.radius * 2.4;
          glow.height = ef.radius * 2.4;
          glow.tint = 0xf97316;
          glow.alpha = alpha * 0.42;
          glow.rotation = 0;
        }

        // Scorched crater core tint
        g.circle(ef.x, ef.y, ef.radius * 0.72).fill({ color: 0x450a0a, alpha: fissureAlpha * 0.24 });

        // 10 jagged radiating tectonic ground fissures with molten highlights
        const fissures = 10;
        const reach = ef.radius * (0.45 + 0.85 * Math.min(1, progress * 3.5));
        const baseA = ef.angle || 0;
        for (let k = 0; k < fissures; k++) {
          const a = baseA + (k * TAU) / fissures + Math.sin(k * 2.7) * 0.14;
          const perp = a + Math.PI * 0.5;
          const j1 = (k % 2 === 0 ? 1 : -1) * (10 + (k % 3) * 5);
          const j2 = -j1 * 0.85;
          const x1 = ef.x + Math.cos(a) * (reach * 0.36) + Math.cos(perp) * j1;
          const y1 = ef.y + Math.sin(a) * (reach * 0.36) + Math.sin(perp) * j1;
          const x2 = ef.x + Math.cos(a) * (reach * 0.72) + Math.cos(perp) * j2;
          const y2 = ef.y + Math.sin(a) * (reach * 0.72) + Math.sin(perp) * j2;
          const x3 = ef.x + Math.cos(a) * reach;
          const y3 = ef.y + Math.sin(a) * reach;
          // Dark tectonic crack shadow
          g.moveTo(ef.x, ef.y)
            .lineTo(x1, y1)
            .lineTo(x2, y2)
            .lineTo(x3, y3)
            .stroke({ width: 6.5 * fissureAlpha + 1.5, color: 0x1c0a09, alpha: fissureAlpha * 0.78 });
          // Glowing magma seam inside crack
          g.moveTo(ef.x, ef.y)
            .lineTo(x1, y1)
            .lineTo(x2, y2)
            .lineTo(x3, y3)
            .stroke({ width: 2.6 * fissureAlpha + 0.8, color: k % 2 === 0 ? 0xfb923c : 0xfde047, alpha: fissureAlpha * 0.92 });
        }

        // Expanding soft shockwave magic burst
        const wave = nextGlow();
        if (wave) {
          wave.visible = true;
          wave.texture = crimsonTex ?? textures.runeRingTex;
          wave.x = ef.x;
          wave.y = ef.y;
          wave.width = rMain * 2.1;
          wave.height = rMain * 2.1;
          wave.tint = parseHexColor(ef.accentColor, 0xf59e0b);
          wave.alpha = alpha * 0.78;
          wave.rotation = progress * 0.5;
        }
        const innerWave = nextGlow();
        if (innerWave) {
          innerWave.visible = true;
          innerWave.texture = textures.whiteGlow64;
          innerWave.x = ef.x;
          innerWave.y = ef.y;
          innerWave.width = rInner * 2.0;
          innerWave.height = rInner * 2.0;
          innerWave.tint = parseHexColor(ef.color, 0xfb7185);
          innerWave.alpha = alpha * 0.5;
          innerWave.rotation = 0;
        }
      } else if (ef.kind === 'frost_nova') {
        const r = ef.radius * (0.22 + 0.8 * ease.outCubic(progress));
        const alpha = Math.max(0, 1 - progress) * fxAlphaMul;
        if (!validCircle(ef.x, ef.y, r)) continue;
        const colHex = parseHexColor(ef.color, 0x7dd3fc);
        const isRoseConch = ef.color.toLowerCase().startsWith('#ec') || ef.color.toLowerCase().startsWith('#f4');

        // Strictly ONE crisp aura_frost_nova texture (no stacked glow/halo/sparks glare!)
        // Peak alpha sits cleanly at 0.34–0.38 so crystalline frost runes read clearly without blinding.
        const nova = nextGlow();
        if (nova) {
          nova.visible = true;
          nova.texture = frostTex ?? textures.runeRingTex;
          nova.x = ef.x;
          nova.y = ef.y;
          nova.width = r * 2.12;
          nova.height = r * 2.12;
          nova.tint = isRoseConch ? colHex : frostTex ? 0xffffff : 0xbae6fd;
          nova.alpha = Math.min(0.38, alpha * 0.44);
          nova.rotation = progress * 0.45 + ef.id;
        }
        // Single delicate thin expanding frost ripple ring
        g.circle(ef.x, ef.y, r * 1.02).stroke({
          width: 2.0 * (1 - progress) + 0.8,
          color: isRoseConch ? 0xfbcfe8 : 0xbae6fd,
          alpha: alpha * 0.22,
        });
      } else if (ef.kind === 'gravity_vortex') {
        const fade = Math.max(0, Math.min(1, life / 0.35, progress * 6 + 0.2)) * fxAlphaMul;
        const r = ef.radius;
        const isUltra = r >= 165 || isFusionPlasmaColors(ef.color, ef.accentColor);
        const colHex = parseHexColor(ef.color, 0xa855f7);

        // Strictly ONE core rotating vortex texture (zero stacked innerSwirl/coreHalo glare!)
        const outerSwirl = nextGlow();
        if (outerSwirl) {
          outerSwirl.visible = true;
          outerSwirl.texture = crimsonTex ?? textures.vortexTex;
          outerSwirl.x = ef.x;
          outerSwirl.y = ef.y;
          outerSwirl.width = r * 1.95;
          outerSwirl.height = r * 1.95;
          outerSwirl.tint = colHex;
          outerSwirl.alpha = fade * (isUltra ? 0.36 : 0.32);
          outerSwirl.rotation = -time * (isUltra ? 2.1 : 1.7) - ef.id;
        }
        // Compact dark singularity dot (no hard border stroke)
        g.circle(ef.x, ef.y, r * 0.14).fill({ color: 0x090214, alpha: 0.42 * fade });
      } else if (ef.kind === 'ult_supernova') {
        const r = ef.radius * (0.14 + 0.86 * ease.outCubic(progress));
        const fade = Math.max(0, 1 - progress) * fxAlphaMul;
        if (!validCircle(ef.x, ef.y, r)) continue;
        // Strictly ONE core rotating starburst texture (clean 0.38 peak alpha, zero whiteout stacking)
        const storm = nextGlow();
        if (storm) {
          storm.visible = true;
          storm.texture = crimsonTex ?? starlightTex ?? textures.vortexTex;
          storm.x = ef.x;
          storm.y = ef.y;
          storm.width = r * 2.12;
          storm.height = r * 2.12;
          storm.tint = 0xfb7299;
          storm.alpha = fade * 0.38;
          storm.rotation = -time * 1.4;
        }
        g.circle(ef.x, ef.y, r).stroke({ width: 2.2 * fade + 0.8, color: 0xfbbf24, alpha: fade * 0.22 });
      } else if (ef.kind === 'ult_dragon_judgment') {
        const r = ef.radius * (0.2 + 0.8 * ease.outCubic(progress));
        const fade = Math.max(0, 1 - progress) * fxAlphaMul;
        if (!validCircle(ef.x, ef.y, r)) continue;
        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = starlightTex ?? textures.runeRingTex;
          glow.x = ef.x;
          glow.y = ef.y;
          glow.width = r * 1.95;
          glow.height = r * 1.95;
          glow.tint = 0x93c5fd;
          glow.alpha = fade * 0.36;
          glow.rotation = progress * 0.6;
        }
        g.circle(ef.x, ef.y, r).stroke({ width: 2.0 * fade + 0.8, color: 0xe0f2fe, alpha: fade * 0.22 });
      } else if (ef.kind === 'ult_codex_sanctuary') {
        const expand = ease.outCubic(Math.min(1, progress * 2.6));
        const fade = (progress > 0.72 ? Math.max(0, (1 - progress) / 0.28) : 1) * fxAlphaMul;
        const R = ef.radius * (0.25 + 0.75 * expand);
        if (!validCircle(ef.x, ef.y, R)) continue;

        // Strictly ONE core rotating cathedral magic-circle texture (0.38 alpha, zero multi-layer washout)
        const outerRune = nextGlow();
        if (outerRune) {
          outerRune.visible = true;
          outerRune.texture = starlightTex ?? textures.runeRingTex;
          outerRune.x = ef.x;
          outerRune.y = ef.y;
          outerRune.width = R * 2.1;
          outerRune.height = R * 2.1;
          outerRune.tint = starlightTex ? 0xffffff : 0xd9b56a;
          outerRune.alpha = 0.38 * fade;
          outerRune.rotation = time * 0.36;
        }
        g.circle(ef.x, ef.y, R).stroke({ width: 2.0 * fade + 0.8, color: 0xd9b56a, alpha: 0.22 * fade });
        // 8 delicate smite beam pillars descending onto the star vertices
        const smitePulse = progress < 0.65 ? Math.max(0, 1 - progress / 0.65) : 0;
        if (smitePulse > 0.02) {
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * TAU + time * 0.18;
            const bx = ef.x + Math.cos(a) * R * 0.82;
            const by = ef.y + Math.sin(a) * R * 0.82;
            const beam = nextGlow();
            if (beam) {
              beam.visible = true;
              beam.texture = textures.whiteBeam;
              beam.x = bx;
              beam.y = by - 190;
              beam.width = 20 * smitePulse + 8;
              beam.height = 380;
              beam.tint = k % 2 === 0 ? 0xfde68a : 0xfb923c;
              beam.alpha = 0.36 * smitePulse * fxAlphaMul;
              beam.rotation = 0;
            }
          }
        }
      } else if (ef.kind === 'ult_abyssal_singularity') {
        const fade = Math.max(0, Math.min(1, life / 0.35, progress * 7 + 0.25)) * fxAlphaMul;
        const r = ef.radius;
        if (!validCircle(ef.x, ef.y, r)) continue;
        const spinBoost = 1 + progress * 1.8;
        // Strictly ONE core rotating abyssal vortex texture (0.38 alpha, zero double-vortex washout)
        const outerV = nextGlow();
        if (outerV) {
          outerV.visible = true;
          outerV.texture = crimsonTex ?? textures.vortexTex;
          outerV.x = ef.x;
          outerV.y = ef.y;
          outerV.width = r * 2.12;
          outerV.height = r * 2.12;
          outerV.tint = 0x7c3aed;
          outerV.alpha = 0.38 * fade;
          outerV.rotation = -time * 2.1 * spinBoost;
        }
        g.circle(ef.x, ef.y, r * 0.16).fill({ color: 0x09021a, alpha: 0.42 * fade });
      }
    }
  }

  // ------------------------------------------------------------------ Telegraphs
  private renderTelegraphs(g: Graphics, list: TelegraphState[] | undefined, time: number): void {
    if (!list || list.length === 0) return;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!validCircle(t.x, t.y, t.radius)) continue;
      const p = Math.max(0, Math.min(1, safeFin(t.progress, 0)));
      const colHex = parseHexColor(t.color, t.danger ? 0xf43f5e : 0x86efac);
      const isActive = !!t.active;
      const urgent = isActive || p > 0.85;
      const activePulse = isActive ? 0.88 + 0.12 * Math.sin(time * 22 + t.id) : 1;
      const strokeCol = isActive
        ? Math.floor(time * 20) % 2 === 0
          ? 0xffffff
          : 0xfda4af
        : urgent && Math.floor(time * 18) % 2 === 0
          ? 0xffffff
          : colHex;
      const strokeW = isActive ? 3.5 : urgent ? 3 : 2;
      const fillAlpha = isActive ? 0.42 * activePulse : t.danger ? 0.1 : 0.08;
      const innerAlpha = isActive ? 0.42 * activePulse : (t.danger ? 0.22 : 0.18) + 0.18 * p;
      const strokeAlpha = isActive ? 0.98 : 0.55 + 0.4 * p;

      if (t.shape === 'circle') {
        const isQuake = t.style === 'earthquake';
        g.circle(t.x, t.y, t.radius).fill({ color: colHex, alpha: isQuake ? fillAlpha * 1.35 : fillAlpha });
        g.circle(t.x, t.y, Math.max(2, t.radius * p)).fill({ color: colHex, alpha: innerAlpha });
        g.circle(t.x, t.y, t.radius).stroke({
          width: isQuake ? strokeW + 1.5 : strokeW,
          color: strokeCol,
          alpha: strokeAlpha,
        });
        if (isQuake) {
          // Inner danger stun ring + 8 creeping fissure cracks growing with progress
          g.circle(t.x, t.y, t.radius * 0.88).stroke({
            width: 2,
            color: 0xfde047,
            alpha: 0.45 + 0.45 * p,
          });
          const crackLen = t.radius * (0.28 + 0.68 * p);
          for (let c = 0; c < 8; c++) {
            const ca = (c * TAU) / 8 + 0.2;
            const perp = ca + Math.PI * 0.5;
            const jag = (c % 2 === 0 ? 1 : -1) * 9;
            const mx = t.x + Math.cos(ca) * (crackLen * 0.55) + Math.cos(perp) * jag;
            const my = t.y + Math.sin(ca) * (crackLen * 0.55) + Math.sin(perp) * jag;
            const ex = t.x + Math.cos(ca) * crackLen;
            const ey = t.y + Math.sin(ca) * crackLen;
            g.moveTo(t.x, t.y)
              .lineTo(mx, my)
              .lineTo(ex, ey)
              .stroke({ width: 2.4, color: urgent ? 0xfef08a : 0xfb923c, alpha: 0.4 + 0.55 * p });
          }
        }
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
      if (!validPoint(h.x, h.y)) continue;
      if (h.kind === 'water_current') {
        if (!Number.isFinite(h.radius) || h.radius <= 0) continue;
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
        if (!Number.isFinite(h.radius) || h.radius <= 0) continue;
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
        const coreR = R * 0.18 * (1 + 0.08 * Math.sin(time * 7));
        if (active) {
          g.circle(h.x, h.y, coreR).fill({ color: 0xf43f5e, alpha: 0.24 + 0.12 * Math.sin(time * 8 + h.id) });
          g.circle(h.x, h.y, coreR).stroke({
            width: 2.8,
            color: 0xf43f5e,
            alpha: 0.85,
          });
          g.circle(h.x, h.y, coreR * 0.72).stroke({
            width: 1.5,
            color: 0xfda4af,
            alpha: 0.78 + 0.18 * Math.sin(time * 10 + h.id),
          });
        } else {
          g.circle(h.x, h.y, coreR).stroke({
            width: 2,
            color: parseHexColor(h.accentColor, 0xe9d5ff),
            alpha: 0.5 + 0.3 * Math.sin(time * 5 + h.id),
          });
        }
      } else if (h.kind === 'meteor_impacts') {
        if (!Number.isFinite(h.radius) || h.radius <= 0) continue;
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
        if (!Number.isFinite(h.radius) || h.radius <= 0) continue;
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
      if (h.kind === 'meteor_impacts' && h.phase === 'warn' && h.progress >= 0.45) {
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
    worldGfx: Graphics,
    list: EventObjectState[] | undefined,
    time: number,
    dt: number,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null,
    nextShadow: () => Sprite | null
  ): void {
    let sawSanta = false;
    if (!list || list.length === 0) {
      this.santaJensenSprite.visible = false;
      this.lastSantaX = Number.NaN;
      return;
    }
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!validPoint(o.x, o.y)) continue;
      const R = Math.max(24, safeFin(o.radius, 24));
      const colHex = parseHexColor(o.color, 0xfde68a);
      const p = Math.max(0, Math.min(1, o.progress));

      if (o.kind === 'santa_jensen_drop') {
        sawSanta = true;
        if (Number.isFinite(this.lastSantaX)) {
          const dx = o.x - this.lastSantaX;
          if (Math.abs(dx) > 0.15) this.santaFacing = dx > 0 ? 1 : -1;
        }
        this.lastSantaX = o.x;

        // Ground shadow beneath flying sleigh
        const sh = nextShadow();
        if (sh) {
          sh.visible = true;
          sh.texture = textures.contactShadow;
          sh.x = o.x;
          sh.y = o.y + 48;
          sh.width = 82;
          sh.height = 20;
          sh.alpha = 0.42;
        }

        // Festive pulsing emerald sparkle glow behind sleigh
        const pulse = 0.88 + 0.12 * Math.sin(time * 7);
        const glow = nextGlow();
        if (glow) {
          glow.visible = true;
          glow.texture = textures.whiteGlow64;
          glow.x = o.x;
          glow.y = o.y;
          glow.width = 160 * pulse;
          glow.height = 128 * pulse;
          glow.tint = 0x22c55e;
          glow.alpha = 0.58;
          glow.rotation = 0;
        }
        const goldGlow = nextGlow();
        if (goldGlow) {
          goldGlow.visible = true;
          goldGlow.texture = textures.whiteGlow64;
          goldGlow.x = o.x - this.santaFacing * 28;
          goldGlow.y = o.y + 6;
          goldGlow.width = 92 * pulse;
          goldGlow.height = 68 * pulse;
          goldGlow.tint = 0xfde047;
          goldGlow.alpha = 0.34;
          goldGlow.rotation = 0;
        }

        // Santa Jensen sleigh sprite (custom manifest art or crisp procedural sleigh)
        const baked = textures.getSantaJensenTexture();
        const sp = this.santaJensenSprite;
        sp.visible = true;
        if (sp.texture !== baked.texture) sp.texture = baked.texture;
        sp.x = o.x;
        sp.y = o.y + Math.sin(time * 6.5) * 3;
        const baseScaleX = baked.w / Math.max(1, baked.texture.width);
        const baseScaleY = baked.h / Math.max(1, baked.texture.height);
        sp.scale.set(this.santaFacing * baseScaleX, baseScaleY);
        sp.rotation = Math.sin(time * 3.5) * 0.08 * this.santaFacing;
        sp.alpha = 1;
        sp.tint = 0xffffff;

        // Trailing golden-green festive stardust behind sleigh
        const trailDir = -this.santaFacing;
        for (let k = 0; k < 8; k++) {
          const u = (time * 2.5 + k / 8) % 1;
          const sx = o.x + trailDir * (34 + u * 96);
          const sy = o.y + Math.sin(k * 3.7 + time * 8) * 16 + u * 8;
          const sr = 5.5 * (1 - u) + 1.4;
          const col = k % 2 === 0 ? 0x4ade80 : 0xfde047;
          const alpha = (1 - u) * 0.92;
          worldGfx
            .moveTo(sx, sy - sr)
            .lineTo(sx + sr * 0.35, sy - sr * 0.35)
            .lineTo(sx + sr, sy)
            .lineTo(sx + sr * 0.35, sy + sr * 0.35)
            .lineTo(sx, sy + sr)
            .lineTo(sx - sr * 0.35, sy + sr * 0.35)
            .lineTo(sx - sr, sy)
            .lineTo(sx - sr * 0.35, sy - sr * 0.35)
            .closePath()
            .fill({ color: col, alpha });
        }

        // Gentle GPU stardust trail emission
        this.santaDustAccum += dt;
        if (this.santaDustAccum >= 0.05 && this.particles) {
          this.santaDustAccum = 0;
          this.particles.emit(
            o.x + trailDir * 38,
            o.y + 8,
            2,
            Math.random() < 0.6 ? 0x4ade80 : 0xfde047,
            18,
            65,
            0.35,
            0.75,
            6
          );
        }
      } else if (o.kind === 'charge_shrine') {
        g.ellipse(o.x, o.y, R, R * 0.6).fill({ color: colHex, alpha: o.active ? 0.2 : 0.1 });
        g.ellipse(o.x, o.y, R, R * 0.6).stroke({
          width: 2,
          color: colHex,
          alpha: 0.6 + 0.3 * Math.sin(time * 4),
        });
        if (p > 0.01) {
          const arcR = R * 0.85;
          const startA = -Math.PI / 2;
          g.moveTo(o.x + Math.cos(startA) * arcR, o.y + Math.sin(startA) * arcR)
            .arc(o.x, o.y, arcR, startA, startA + p * TAU)
            .stroke({
              width: 5,
              color: 0xffffff,
              alpha: 0.92,
              cap: 'round',
              join: 'round',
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
    if (!sawSanta) {
      this.santaJensenSprite.visible = false;
      this.lastSantaX = Number.NaN;
    }
  }

  // ------------------------------------------------------------------ Merchant Shrine
  private buildMerchantPromptTexture(): Texture | null {
    if (typeof document === 'undefined') return null;
    const S = 2;
    const w = 128;
    const h = 44;
    const canvas = document.createElement('canvas');
    canvas.width = w * S;
    canvas.height = h * S;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(S, S);

    const pillX = 6;
    const pillY = 4;
    const pillW = w - 12;
    const pillH = 28;
    const rad = 14;

    const roundRect = (x: number, y: number, rw: number, rh: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + rw - r, y);
      ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
      ctx.lineTo(x + rw, y + rh - r);
      ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
      ctx.lineTo(x + r, y + rh);
      ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    // Soft golden outer glow
    ctx.save();
    ctx.shadowColor = 'rgba(253, 224, 71, 0.85)';
    ctx.shadowBlur = 8;
    roundRect(pillX, pillY, pillW, pillH, rad);
    const bgGrad = ctx.createLinearGradient(0, pillY, 0, pillY + pillH);
    bgGrad.addColorStop(0, 'rgba(42, 20, 62, 0.96)');
    bgGrad.addColorStop(1, 'rgba(20, 10, 34, 0.96)');
    ctx.fillStyle = bgGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#fde047';
    ctx.stroke();
    ctx.restore();

    // Inner brass hairline
    roundRect(pillX + 2.5, pillY + 2.5, pillW - 5, pillH - 5, rad - 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
    ctx.stroke();

    // Small downward pointer triangle
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 6, pillY + pillH - 0.5);
    ctx.lineTo(w * 0.5, pillY + pillH + 7);
    ctx.lineTo(w * 0.5 + 6, pillY + pillH - 0.5);
    ctx.closePath();
    ctx.fillStyle = '#fde047';
    ctx.fill();

    // Golden [B] keycap on left
    const keyX = pillX + 10;
    const keyY = pillY + 5;
    const keyW = 24;
    const keyH = 18;
    roundRect(keyX, keyY, keyW, keyH, 5);
    const keyGrad = ctx.createLinearGradient(keyX, keyY, keyX, keyY + keyH);
    keyGrad.addColorStop(0, '#fef9c3');
    keyGrad.addColorStop(0.55, '#fbbf24');
    keyGrad.addColorStop(1, '#d97706');
    ctx.fillStyle = keyGrad;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#fffbeb';
    ctx.stroke();

    ctx.font = '800 12px "Cinzel", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#1e1030';
    ctx.fillText('B', keyX + keyW * 0.5, keyY + keyH * 0.5 + 0.5);

    // Bold golden SHOP label
    ctx.font = '800 13px "Cinzel", system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(18, 8, 30, 0.9)';
    ctx.strokeText('SHOP', keyX + keyW + 9, pillY + pillH * 0.5 + 0.5);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('SHOP', keyX + keyW + 9, pillY + pillH * 0.5 + 0.5);

    const source = new CanvasSource({ resource: canvas, addressMode: 'clamp-to-edge' });
    const tex = new Texture({ source });
    this.merchantPromptSource = source;
    return tex;
  }

  private renderMerchantShrine(
    g: Graphics,
    shrine: MerchantShrineState | null | undefined,
    time: number,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    if (!shrine || !validCircle(shrine.x, shrine.y, shrine.radius)) {
      this.merchantBadgeSprite.visible = false;
      this.merchantPromptSprite.visible = false;
      return;
    }

    const x = shrine.x;
    const y = shrine.y;
    const R = Math.max(48, shrine.radius);
    const active = shrine.playerInside;
    const pulse = 1 + 0.035 * Math.sin(time * (active ? 6.5 : 3.2));

    // 1) Interaction zone filled aura at exact shrine.radius
    g.circle(x, y, R).fill({
      color: active ? 0xfde047 : 0xfbbf24,
      alpha: active ? 0.22 + 0.05 * Math.sin(time * 5.2) : 0.08 + 0.025 * Math.sin(time * 2.8),
    });

    // 2) Unmistakable glowing golden perimeter ring at exact shrine.radius
    if (active) {
      // Bright radiant double solid golden perimeter + expanding pulse wave
      g.circle(x, y, R).stroke({ width: 4.2, color: 0xfef08a, alpha: 0.98 });
      g.circle(x, y, R + 4.5).stroke({ width: 2.2, color: 0xfbbf24, alpha: 0.68 });
      const waveT = (time * 1.15) % 1;
      g.circle(x, y, R * (1 + 0.16 * waveT)).stroke({
        width: 2.4 * (1 - waveT * 0.6),
        color: 0xfef9c3,
        alpha: (1 - waveT) * 0.72,
      });
    } else {
      // Soft pulsing dashed golden perimeter ring right at R so player sees exact trigger boundary
      const dashCount = 24;
      const rot = time * 0.28;
      const step = TAU / dashCount;
      const dashSpan = step * 0.56;
      for (let i = 0; i < dashCount; i++) {
        const a0 = rot + i * step;
        const a1 = a0 + dashSpan;
        g.moveTo(x + Math.cos(a0) * R, y + Math.sin(a0) * R);
        g.arc(x, y, R, a0, a1);
      }
      g.stroke({
        width: 3.0,
        color: 0xfde047,
        alpha: 0.72 + 0.18 * Math.sin(time * 3.4),
      });
      g.circle(x, y, R + 3).stroke({ width: 1.4, color: 0xfbbf24, alpha: 0.34 });
    }

    // 3) Inner golden-brass octagonal sanctuary inlay
    const drawOctagon = (rad: number) => {
      const pts = this.scratchPoly;
      pts.length = 0;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + Math.PI / 8;
        pts.push(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      }
      g.poly(pts, true);
    };

    drawOctagon(R * 0.78 * pulse);
    g.stroke({ width: active ? 2.4 : 1.7, color: active ? 0xfef9c3 : 0xdfc07b, alpha: active ? 0.92 : 0.62 });

    // 8 brass corner diamond studs on perimeter ring
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + Math.PI / 8;
      const vx = x + Math.cos(a) * R;
      const vy = y + Math.sin(a) * R;
      g.circle(vx, vy, active ? 4.2 : 3.0).fill({ color: active ? 0xfffbeb : 0xfde68a, alpha: 0.95 });
    }

    // Spinning golden rune circle
    const rune = nextGlow();
    if (rune) {
      rune.visible = true;
      rune.texture = textures.runeRingTex;
      rune.x = x;
      rune.y = y;
      rune.width = R * 1.92;
      rune.height = R * 1.92;
      rune.tint = active ? 0xfef08a : 0xfbbf24;
      rune.alpha = active ? 0.88 : 0.56;
      rune.rotation = time * (active ? 0.82 : 0.34);
    }

    // Warm golden radial floor beacon glow
    const glow = nextGlow();
    if (glow) {
      glow.visible = true;
      glow.texture = textures.whiteGlow64;
      glow.x = x;
      glow.y = y;
      glow.width = R * 2.6 * pulse;
      glow.height = R * 2.6 * pulse;
      glow.tint = active ? 0xfef08a : 0xfbbf24;
      glow.alpha = active ? 0.62 : 0.34;
      glow.rotation = 0;
    }

    // Rising golden beacon pillar
    const beam = nextGlow();
    if (beam) {
      const bh = active ? 360 : 250;
      beam.visible = true;
      beam.texture = textures.whiteBeam;
      beam.x = x;
      beam.y = y - bh * 0.5 + 8;
      beam.width = (active ? 58 : 36) * pulse;
      beam.height = bh;
      beam.tint = 0xfde68a;
      beam.alpha = active ? 0.6 : 0.28;
      beam.rotation = 0;
    }

    // Crisp engraved [B] / golden coin sigil pedestal sprite
    const badge = this.merchantBadgeSprite;
    if (textures.merchantBadgeTex && !textures.merchantBadgeTex.destroyed) {
      badge.visible = true;
      if (badge.texture !== textures.merchantBadgeTex) badge.texture = textures.merchantBadgeTex;
      badge.x = x;
      badge.y = y - 6 + Math.sin(time * 3.2) * 3;
      const sc = active ? 1.14 * pulse : 1.0;
      badge.width = 72 * sc;
      badge.height = 88 * sc;
      badge.alpha = active ? 1 : 0.94;
      badge.tint = active ? 0xfffbeb : 0xffffff;
    } else {
      badge.visible = false;
    }

    // Floating bobbing [B] SHOP golden prompt pill above the shrine when player stands inside
    const prompt = this.merchantPromptSprite;
    if (active && this.merchantPromptTex && !this.merchantPromptTex.destroyed) {
      prompt.visible = true;
      if (prompt.texture !== this.merchantPromptTex) prompt.texture = this.merchantPromptTex;
      prompt.x = x;
      prompt.y = y - 70 + Math.sin(time * 4.8) * 4.5;
      const pSc = 1 + 0.04 * Math.sin(time * 5.6);
      prompt.width = 128 * pSc;
      prompt.height = 44 * pSc;
      prompt.alpha = 1;
    } else {
      prompt.visible = false;
    }
  }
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

    const pPad = 140;
    for (let i = 0; i < n; i++) {
      const p = pickups[i];
      if (!p.magnetized && (p.x < minX - pPad || p.x > maxX + pPad || p.y < minY - pPad || p.y > maxY + pPad)) continue;
      const bob = Math.sin(time * 4 + p.bobPhase) * 3;
      const py = p.y + bob;
      const tier = p.chestTier ?? 'common';
      const baked = textures.getPickupTexture(p.kind, tier);
      if (used >= this.pickupPool.length) {
        const extra = new Sprite(Texture.EMPTY);
        extra.anchor.set(0.5);
        extra.visible = false;
        this.pickupLayer.addChild(extra);
        this.pickupPool.push(extra);
      }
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
      } else if (p.kind === 'rtx_4090ti') {
        scale = 0.94 + 0.09 * Math.sin(time * 7 + p.bobPhase);
      }
      sp.width = baked.w * scale;
      sp.height = baked.h * scale;

      if (p.kind === 'rtx_4090ti') {
        const pulse = 0.82 + 0.18 * Math.sin(time * 6 + p.id);
        const beam = nextGlow();
        if (beam) {
          const bh = 210;
          beam.visible = true;
          beam.texture = textures.whiteBeam;
          beam.x = p.x;
          beam.y = py - bh * 0.5 + 4;
          beam.width = 30;
          beam.height = bh;
          beam.tint = 0x22c55e;
          beam.alpha = 0.36 * pulse;
          beam.rotation = 0;
        }
        const glow = nextGlow();
        if (glow) {
          const gr = 42 * pulse;
          glow.visible = true;
          glow.texture = textures.whiteGlow64;
          glow.x = p.x;
          glow.y = py;
          glow.width = gr * 2;
          glow.height = gr * 2;
          glow.tint = 0x4ade80;
          glow.alpha = 0.72 * pulse;
          glow.rotation = 0;
        }
      } else if (p.kind === 'chest') {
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

    for (let i = used; i < this.prevPickupUsed; i++) this.pickupPool[i].visible = false;
    this.prevPickupUsed = used;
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
          computeProjectedShadow3D(
            pr.x,
            pr.y + pr.radius * 0.72,
            Math.max(30, pr.radius * 2.1),
            pr.radius * 1.05,
            this.shadowLights3D,
            this.shadowLightCount,
            this.shadowProj,
          );
          sh.visible = true;
          sh.texture = textures.contactShadow;
          sh.x = this.shadowProj.cx;
          sh.y = this.shadowProj.cy;
          sh.width = this.shadowProj.length;
          sh.height = this.shadowProj.width;
          sh.rotation = this.shadowProj.rotation;
          sh.alpha = this.shadowProj.alpha;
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
    for (let i = used; i < this.prevPropUsed; i++) this.propPool[i].visible = false;
    this.prevPropUsed = used;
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
      if (!validCircle(e.x, e.y, e.radius)) continue;
      const big = isBossOrMini(e) || !!e.role;
      const pad = big ? e.radius * 3 : e.radius * 2;
      if (e.x < minX - pad || e.x > maxX + pad || e.y < minY - pad || e.y > maxY + pad) continue;
      if (big) bosses.push(e);
      else vis.push(e);
    }

    // Reserve slots so bosses/roles are NEVER dropped by horde overflow
    const bossReserve = Math.min(bosses.length, 64);
    const hordeCap = ENEMY_POOL_CAP - bossReserve;

    if (vis.length > hordeCap) {
      // Closest enemies to the player are ALWAYS rendered first (zero invisible contact hitboxes!)
      this.sortRefX = safeFin(state.player.x, 0);
      this.sortRefY = safeFin(state.player.y, 0);
      vis.sort(this.byDistToPlayer);
      vis.length = hordeCap;
    } else if (renderQuality.ySort && vis.length > 1 && vis.length <= 260) {
      vis.sort(byY);
    }
    if (bosses.length > 1) {
      bosses.sort(byY);
    }

    let used = 0;
    const drawMobShadows = vis.length <= 200;
    const drawMobDecor = vis.length <= 200;

    // Horde enemies
    for (let i = 0; i < vis.length && used < hordeCap; i++) {
      const e = vis[i];
      const sp = this.enemyPool[used++];
      const arch = e.archetype;
      const scale = e.scale && Number.isFinite(e.scale) && e.scale > 0 ? e.scale : 1;
      const r = e.radius;
      const [sxRaw, syRaw] = fx.enemySprings.xy(e.id);
      const sx = sxRaw > 1.6 ? 1.6 : sxRaw < 0.55 ? 0.55 : safeFin(sxRaw, 1) || 1;
      const sy = syRaw > 1.6 ? 1.6 : syRaw < 0.55 ? 0.55 : safeFin(syRaw, 1) || 1;

      const mascot = textures.getFanMascotAnimFrame(
        arch.id,
        e.id,
        time,
        safeFin(e.animPhase, 0),
        e.hitFlash > 0,
      );

      let tex: Texture;
      let drawSize: number;
      let nativeFacing: 1 | -1 = 1;
      if (mascot && !mascot.texture.destroyed && mascot.texture.width > 0 && mascot.texture.height > 0) {
        tex = mascot.texture;
        nativeFacing = mascot.nativeFacing;
        drawSize = Math.max(44, r * 3.45);
      } else {
        const rq = Math.max(4, Math.round(r / scale / 2) * 2);
        const frame = enemyFrameIndex(arch.shape, time, safeFin(e.animPhase, 0));
        const baked = textures.getEnemyTexture(arch, rq, frame);
        const k = r / rq;
        drawSize = Math.max(8, baked.ext * 2 * k);
        tex = e.hitFlash > 0 ? baked.flashTexture : baked.texture;
        if (!tex || tex.destroyed || tex.width <= 0 || tex.height <= 0) {
          tex = textures.fallbackEnemyTex;
        }
      }

      sp.visible = true;
      sp.texture = tex;
      sp.x = e.x;
      sp.y = e.y;
      const baseScaleX = Math.max(0.05, (drawSize / Math.max(1, tex.width)) * sx);
      const baseScaleY = Math.max(0.05, (drawSize / Math.max(1, tex.height)) * sy);
      const flipSign = (e.facingX < 0 ? -1 : 1) * nativeFacing;
      sp.scale.set(flipSign * baseScaleX, baseScaleY);
      sp.rotation = 0;
      sp.alpha = 1;
      sp.tint = this.resolveEnemyTint(e);

      if (drawMobShadows) {
        const sh = nextShadow();
        if (sh) {
          computeProjectedShadow3D(
            e.x,
            e.y + r * 0.78,
            Math.max(24, r * 2.1),
            r * 0.95,
            this.shadowLights3D,
            this.shadowLightCount,
            this.shadowProj,
          );
          sh.visible = true;
          sh.texture = textures.contactShadow;
          sh.x = this.shadowProj.cx;
          sh.y = this.shadowProj.cy;
          sh.width = this.shadowProj.length;
          sh.height = this.shadowProj.width;
          sh.rotation = this.shadowProj.rotation;
          sh.alpha = this.shadowProj.alpha * 0.88;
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

    // Bosses (on dedicated bossLayer ABOVE ground/player FX!) & special event role enemies
    let bossUsed = 0;
    for (let i = 0; i < bosses.length; i++) {
      const e = bosses[i];
      const isBossUnit = !e.role;
      let sp: Sprite | undefined;
      if (isBossUnit) {
        if (bossUsed >= this.bossPool.length) continue;
        sp = this.bossPool[bossUsed++];
      } else {
        if (used >= ENEMY_POOL_CAP) continue;
        sp = this.enemyPool[used++];
      }
      const r = e.radius;
      const [sxRaw, syRaw] = fx.enemySprings.xy(e.id);
      const sx = sxRaw > 1.6 ? 1.6 : sxRaw < 0.55 ? 0.55 : sxRaw || 1;
      const sy = syRaw > 1.6 ? 1.6 : syRaw < 0.55 ? 0.55 : syRaw || 1;

      const isFinalUnit = e.bossKind === 'final' || (!e.bossKind && !!e.archetype.isBoss);
      // Titanic 5x-8x visual height for mid/final bosses while keeping physical hitbox fair
      const bossVisualH = isBossUnit ? r * (isFinalUnit ? 5.2 : 4.5) : r * 2.2;
      const bossHalfH = bossVisualH * 0.5;

      const sh = nextShadow();
      if (sh) {
        const footY = isBossUnit ? e.y + bossHalfH * 0.78 : e.y + r * 0.82;
        computeProjectedShadow3D(
          e.x,
          footY,
          isBossUnit ? bossVisualH * 0.72 : r * 2.4,
          isBossUnit ? bossVisualH * 0.38 : r * 1.05,
          this.shadowLights3D,
          this.shadowLightCount,
          this.shadowProj,
        );
        sh.visible = true;
        sh.texture = textures.contactShadow;
        sh.x = this.shadowProj.cx;
        sh.y = this.shadowProj.cy;
        sh.width = this.shadowProj.length;
        sh.height = this.shadowProj.width;
        sh.rotation = this.shadowProj.rotation;
        sh.alpha = isBossUnit ? Math.min(0.64, this.shadowProj.alpha * 1.15) : this.shadowProj.alpha;
      }

      if (e.role) {
        const baked = textures.getRoleEnemyTexture(e.role);
        const hop = e.role === 'treasure_runner' ? Math.abs(Math.sin(time * 12 + e.id)) * 6 : 0;
        const sc = Math.max(0.8, r / 18);
        let tex = e.hitFlash > 0 ? baked.flashTexture : baked.texture;
        if (!tex || tex.destroyed || tex.width <= 0 || tex.height <= 0) {
          tex = textures.fallbackEnemyTex;
        }
        sp.visible = true;
        sp.texture = tex;
        sp.x = e.x;
        sp.y = e.y - hop;
        const bsx = Math.max(0.05, ((baked.w * sc) / Math.max(1, tex.width)) * sx);
        const bsy = Math.max(0.05, ((baked.h * sc) / Math.max(1, tex.height)) * sy);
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
        const final = isFinalUnit;
        const bossSpriteKey = (e as EnemyEntity & { bossSpriteKey?: string }).bossSpriteKey;
        const bossAttacking = Boolean((e as EnemyEntity & { bossAttacking?: boolean }).bossAttacking);
        const customTex = bossSpriteKey
          ? textures.getCustomBossAnimFrame(bossSpriteKey, bossAttacking, time, e.animPhase)
          : null;

        // Titanic boss presence: single crisp arcane magic circle under the boss (no multi-layer glare)
        const ring = nextGlow();
        if (ring) {
          const rr = bossHalfH * (final ? 1.52 : 1.36);
          const customAura = textures.getCustomVfxTexture(final ? 'aura_crimson_storm' : 'aura_starlight_circle');
          ring.visible = true;
          ring.texture = customAura ?? textures.runeRingTex;
          ring.x = e.x;
          ring.y = e.y + bossHalfH * 0.68;
          ring.width = rr * 2;
          ring.height = rr * 0.76;
          ring.tint = customAura ? (final ? 0xff8da1 : 0xffe8a3) : final ? 0xe2475f : 0xe0b25a;
          ring.alpha = 0.38;
          ring.rotation = time * (final ? -0.38 : 0.5);
        }

        // Bosses NEVER flash pure white on hit (so multi-hit builds don't turn bosses into white silhouettes);
        // keep full-color boss artwork crisp while preserving elastic squash-and-stretch (sx/sy) hit feedback!
        if (customTex && !customTex.destroyed && customTex.width > 0 && customTex.height > 0) {
          const aspect = customTex.width / Math.max(1, customTex.height);
          const drawH = bossVisualH;
          const drawW = drawH * aspect;
          sp.visible = true;
          sp.texture = customTex;
          sp.x = e.x;
          sp.y = e.y;
          const bsx = Math.max(0.05, (drawW / Math.max(1, customTex.width)) * sx);
          const bsy = Math.max(0.05, (drawH / Math.max(1, customTex.height)) * sy);
          const nativeFacing = bossSpriteKey ? textures.getCustomBossNativeFacing(bossSpriteKey) : 1;
          const flipSign = (e.facingX < 0 ? -1 : 1) * nativeFacing;
          sp.scale.set(flipSign * bsx, bsy);
          sp.rotation = 0;
          sp.alpha = 1;
          sp.tint = this.resolveEnemyTint(e, true);
        } else {
          const rq = Math.max(16, Math.min(44, Math.round(r / 4) * 4));
          const frame = enemyFrameIndex(e.archetype.shape, time, e.animPhase);
          const baked = textures.getBossTexture(e.archetype, rq, frame, bossSpriteKey);
          const drawSize = bossVisualH * 1.05;

          let tex = baked.texture;
          if (!tex || tex.destroyed || tex.width <= 0 || tex.height <= 0) {
            tex = textures.fallbackEnemyTex;
          }
          sp.visible = true;
          sp.texture = tex;
          sp.x = e.x;
          sp.y = e.y;
          const bsx = Math.max(0.05, (drawSize / Math.max(1, tex.width)) * sx);
          const bsy = Math.max(0.05, (drawSize / Math.max(1, tex.height)) * sy);
          sp.scale.set(e.facingX < 0 ? -bsx : bsx, bsy);
          sp.rotation = 0;
          sp.alpha = 1;
          sp.tint = this.resolveEnemyTint(e, true);
        }

        // Boss HP bar positioned neatly below the colossal sprite feet
        const bw = bossHalfH * (final ? 1.55 : 1.38);
        const bh = final ? 9 : 7;
        const bx = e.x - bw * 0.5;
        const by = e.y + bossHalfH * 0.92 + 12;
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

    for (let i = used; i < this.prevEnemyUsed; i++) this.enemyPool[i].visible = false;
    this.prevEnemyUsed = used;
    for (let i = bossUsed; i < this.prevBossUsed; i++) this.bossPool[i].visible = false;
    this.prevBossUsed = bossUsed;
    return used + bossUsed;
  }

  private resolveEnemyTint(e: EnemyEntity, ignoreHitFlash = false): number {
    if (!ignoreHitFlash && e.hitFlash > 0) return 0xffffff;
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

  // ------------------------------------------------------------------ Co-op Teammates
  private renderRemotePlayers(
    state: RenderFrameState,
    textures: PixiTextureBank,
    g: Graphics,
    nextShadow: () => Sprite | null,
    nextGlow: () => Sprite | null
  ): void {
    const mates = state.remotePlayers;
    const count = mates ? Math.min(mates.length, this.remoteSpritePool.length) : 0;
    const time = state.time;
    let slot = 0;

    for (let i = 0; i < count; i++) {
      const rp = mates![i];
      if (!rp.connected) continue;
      const sp = this.remoteSpritePool[slot];
      const tagSp = this.remoteTagPool[slot];
      slot++;

      const downed = rp.downed || rp.hp <= 0;
      const speed = Math.hypot(rp.vx, rp.vy);
      const moving = !downed && speed > 8;
      const step = Math.abs(Math.sin(rp.walkPhase));
      const bobY = downed ? 2 : moving ? -step * 5 : Math.sin(time * 2.2 + rp.seatIndex) * 1.4;
      const accentHexStr = rp.character.palette.glow || '#67e8f9';
      const accentNum = parseHexColor(accentHexStr, 0x67e8f9);

      const dir = directionFromVector(rp.faceX, rp.faceY) ?? 's';
      const proxyPlayer: PlayerRenderState = {
        x: rp.x,
        y: rp.y,
        vx: rp.vx,
        vy: rp.vy,
        radius: 18,
        facingX: rp.facingX,
        faceX: rp.faceX,
        faceY: rp.faceY,
        hp: rp.hp,
        maxHp: rp.maxHp,
        hitFlashTimer: 0,
        invulnTimer: 0,
        walkPhase: rp.walkPhase,
        character: rp.character,
        sprite: rp.sprite,
        spriteLoaded: rp.spriteLoaded,
      };
      const rpWalkFrame = moving ? Math.floor(rp.walkPhase * 1.45) & 3 : 0;
      const baked = textures.getPlayerTextures(proxyPlayer, dir, rpWalkFrame);
      const feetY = rp.y + (baked?.isDir8 ? DIR8_FEET_OFFSET : 30);

      // Contact shadow
      const sh = nextShadow();
      if (sh) {
        sh.visible = true;
        sh.texture = textures.contactShadow;
        sh.x = rp.x;
        sh.y = feetY - 2;
        sh.width = 44;
        sh.height = 15;
        sh.alpha = 0.48;
      }

      // Soft teammate aura glow under feet
      const gl = nextGlow();
      if (gl) {
        gl.visible = true;
        gl.texture = textures.whiteGlow64;
        gl.x = rp.x;
        gl.y = feetY - 6;
        gl.width = downed ? 96 : 74;
        gl.height = downed ? 46 : 36;
        gl.tint = downed ? 0xf43f5e : accentNum;
        gl.alpha = downed ? 0.45 + 0.2 * Math.sin(time * 7) : 0.32;
        gl.rotation = 0;
      }

      // Distinct aura ellipse ring
      const auraR = downed ? 34 + 4 * Math.sin(time * 7) : 28;
      g.ellipse(rp.x, feetY - 6, auraR, auraR * 0.42).stroke({
        width: downed ? 2.8 : 2,
        color: downed ? 0xfb7185 : accentNum,
        alpha: downed ? 0.88 : 0.68,
      });

      // Downed 110px fast-revive ring + progress arc
      if (downed) {
        for (let k = 0; k < 14; k++) {
          const a0 = time * 0.5 + (k * TAU) / 14;
          g.moveTo(rp.x + Math.cos(a0) * 110, rp.y + Math.sin(a0) * 110)
            .arc(rp.x, rp.y, 110, a0, a0 + 0.24)
            .stroke({ width: 2, color: 0xfb7185, alpha: 0.48 });
        }
        if (rp.reviveProgress > 0.01) {
          const endA = -Math.PI * 0.5 + TAU * Math.min(1, rp.reviveProgress);
          g.moveTo(rp.x, rp.y - 40)
            .arc(rp.x, rp.y, 40, -Math.PI * 0.5, endA)
            .stroke({ width: 4.2, color: 0x34d399, alpha: 0.95 });
        }
      }

      // Sprite
      if (baked) {
        sp.visible = true;
        sp.texture = baked.texture;
        sp.anchor.set(0.5, 1);
        sp.x = rp.x;
        sp.y = feetY + bobY + baked.padS;
        const flip = baked.isDir8 ? 1 : rp.facingX < 0 ? -1 : 1;
        sp.scale.set(
          flip * (baked.outW / Math.max(1, baked.texture.width)),
          baked.outH / Math.max(1, baked.texture.height)
        );
        sp.rotation = moving ? (rp.vx / Math.max(1, speed)) * 0.05 : 0;
        sp.alpha = downed ? 0.55 : 0.95;
        sp.tint = downed ? 0xfda4af : 0xffffff;
      } else {
        sp.visible = true;
        sp.texture = textures.fallbackPlayerTex;
        sp.anchor.set(0.5, 0.5);
        sp.x = rp.x;
        sp.y = rp.y + bobY;
        sp.scale.set(1, 1);
        sp.rotation = 0;
        sp.alpha = downed ? 0.55 : 0.92;
        sp.tint = parseHexColor(rp.character.palette.primary, 0x67e8f9);
      }

      // Name tag pill above head
      const tag = textures.getNameTagTexture(rp.name, accentHexStr, downed);
      tagSp.visible = true;
      tagSp.texture = tag.texture;
      tagSp.anchor.set(0.5, 0.5);
      tagSp.x = rp.x;
      tagSp.y = rp.y - 62;
      tagSp.width = tag.w;
      tagSp.height = tag.h;
      tagSp.alpha = 0.96;

      // Compact HP bar below feet
      const bw = 42;
      const bh = 4;
      const bx = rp.x - bw * 0.5;
      const by = feetY + 6;
      const ratio = Math.max(0, Math.min(1, rp.hp / Math.max(1, rp.maxHp)));
      g.rect(bx - 1, by - 1, bw + 2, bh + 2).fill({ color: 0x0c0818, alpha: 0.9 });
      g.rect(bx, by, bw * ratio, bh).fill({
        color: downed ? 0xf43f5e : ratio > 0.45 ? 0x38bdf8 : 0xfbbf24,
        alpha: 1,
      });
    }

    for (let i = slot; i < this.remoteSpritePool.length; i++) {
      this.remoteSpritePool[i].visible = false;
      this.remoteTagPool[i].visible = false;
    }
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

    const evoStage = p.evolutionStage ?? 0;
    const evoAnim = p.evolutionAnimTimer ?? 0;
    const evoScale = EVOLUTION_VISUAL_SCALE[evoStage] ?? 1;
    const evoPulse = evoAnim > 0 ? 1 + 0.16 * Math.sin(evoAnim * 16) * Math.min(1, evoAnim) : 1;
    sx *= evoScale * evoPulse;
    sy *= evoScale * evoPulse;

    const walkFrame = moving ? (Math.floor(p.walkPhase * 1.45) & 3) : 1;
    const baked = textures.getPlayerTextures(p, dir, walkFrame);
    const feetY = p.y + (baked?.isDir8 ? DIR8_FEET_OFFSET : 30);

    // 3-Axis (X, Y, Z) Godot-style soft projected shadow responding to Torch Pillars & height
    const sh = nextShadow();
    if (sh) {
      const k = Math.max(0.55, 1 + bobY / 40);
      computeProjectedShadow3D(
        p.x,
        feetY - 2,
        58 * evoScale * k,
        22 * evoScale * k,
        this.shadowLights3D,
        this.shadowLightCount,
        this.shadowProj,
      );
      sh.visible = true;
      sh.texture = textures.contactShadow;
      sh.x = this.shadowProj.cx;
      sh.y = this.shadowProj.cy;
      sh.width = this.shadowProj.length;
      sh.height = this.shadowProj.width;
      sh.rotation = this.shadowProj.rotation;
      sh.alpha = Math.min(0.62, this.shadowProj.alpha * 1.08 * k);
    }

    // Progressive Evolution Stage Aura & Dramatic Burst Animation
    if (evoStage >= 1) {
      const auraCol = parseHexColor(p.character.palette.glow, 0xfbbf24);
      const secCol = parseHexColor(p.character.palette.accent, 0xfb7299);
      const baseR = evoStage === 2 ? 40 : 32;
      const breathe = 1 + 0.05 * Math.sin(time * (evoStage === 2 ? 5.2 : 3.4));
      g.ellipse(p.x, feetY - 4, baseR * breathe, baseR * 0.44 * breathe).stroke({
        width: evoStage === 2 ? 2.4 : 1.6,
        color: auraCol,
        alpha: evoStage === 2 ? 0.72 : 0.48,
      });
      if (evoStage === 2) {
        // Stage II Apex orbiting twin celestial starlight arcs
        const rot = time * 1.65;
        for (let k = 0; k < 4; k++) {
          const a0 = rot + (k * TAU) / 4;
          g.moveTo(p.x + Math.cos(a0) * (baseR + 7), feetY - 4 + Math.sin(a0) * (baseR * 0.44 + 3))
            .ellipse(p.x, feetY - 4, baseR + 7, baseR * 0.44 + 3)
            .stroke({ width: 1.3, color: secCol, alpha: 0.34 });
          break;
        }
      }
    }
    if (evoAnim > 0) {
      const progress = Math.max(0, Math.min(1, 1 - evoAnim / 2.4));
      const fade = Math.max(0, 1 - progress);
      const burstR = 32 + 165 * ease.outCubic(progress);
      const glowCol = parseHexColor(p.character.palette.glow, 0xfbbf24);
      const accCol = parseHexColor(p.character.palette.accent, 0xfb7299);
      g.circle(p.x, p.y, burstR).stroke({ width: 4.5 * fade + 1.2, color: glowCol, alpha: 0.88 * fade });
      g.circle(p.x, p.y, burstR * 0.72).stroke({ width: 2.6 * fade + 0.8, color: 0xffffff, alpha: 0.78 * fade });
      // Soft radial starburst rays (zero flat rectangle slab!)
      for (let k = 0; k < 8; k++) {
        const a = time * 1.4 + (k * TAU) / 8;
        const innerR = 16 + 18 * progress;
        const outerR = burstR * (k % 2 === 0 ? 1.15 : 0.82);
        g.moveTo(p.x + Math.cos(a) * innerR, p.y + Math.sin(a) * innerR)
          .lineTo(p.x + Math.cos(a) * outerR, p.y + Math.sin(a) * outerR)
          .stroke({ width: 2.4 * fade + 0.6, color: k % 2 === 0 ? 0xfffbeb : accCol, alpha: 0.68 * fade, cap: 'round' });
      }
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
      sp.alpha = this.playerOccludedByLandmark ? blinkAlpha * 0.22 : blinkAlpha;
      sp.tint = 0xffffff;

      // 2.5D X-ray translucent silhouette when standing behind a tall landmark (server rack / pillar / statue)
      const ghost = this.playerBehindGhostSprite;
      if (this.playerOccludedByLandmark) {
        ghost.visible = true;
        ghost.texture = baked.texture;
        ghost.anchor.set(0.5, 1);
        ghost.x = sp.x;
        ghost.y = sp.y;
        ghost.scale.set(sp.scale.x, sp.scale.y);
        ghost.rotation = lean;
        ghost.alpha = blinkAlpha * 0.44;
        ghost.tint = 0xd8b4fe;
      } else {
        ghost.visible = false;
      }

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
      sp.alpha = this.playerOccludedByLandmark ? blinkAlpha * 0.45 : blinkAlpha;
      sp.tint = parseHexColor(p.character.palette.primary, 0xc4b5fd);
      fl.visible = false;
      this.playerBehindGhostSprite.visible = false;
    }

    // Local player downed beacon ring in co-op
    const ld = state.localDowned;
    if (ld && ld.active) {
      const pulse = 0.72 + 0.28 * Math.sin(time * 7);
      // 110px dashed-feel revive radius ring
      for (let k = 0; k < 16; k++) {
        const a0 = time * 0.45 + (k * TAU) / 16;
        g.moveTo(p.x + Math.cos(a0) * 110, p.y + Math.sin(a0) * 110)
          .arc(p.x, p.y, 110, a0, a0 + 0.22)
          .stroke({ width: 2.2, color: 0xfb7185, alpha: 0.52 });
      }
      g.circle(p.x, p.y, 36 + 5 * pulse).stroke({ width: 3, color: 0xf43f5e, alpha: 0.9 * pulse });
      if (ld.reviveProgress > 0.01) {
        const endA = -Math.PI * 0.5 + TAU * Math.min(1, ld.reviveProgress);
        g.moveTo(p.x, p.y - 42)
          .arc(p.x, p.y, 42, -Math.PI * 0.5, endA)
          .stroke({ width: 4.5, color: 0x34d399, alpha: 0.95 });
      }
    }

    // Frenzy speed aura ring
    if ((world?.frenzyTimer ?? 0) > 0) {
      const pulse = 1 + 0.08 * Math.sin(time * 12);
      g.circle(p.x, p.y, 34 * pulse).stroke({ width: 2.4, color: 0xfb923c, alpha: 0.72 });
      g.circle(p.x, p.y, 28 * pulse).stroke({ width: 1.4, color: 0xfef08a, alpha: 0.55 });
    }

    // Overhead spinning golden stars when stunned by a Boss Earthquake Slam
    const stunTimer = world?.playerStunTimer ?? 0;
    if (stunTimer > 0) {
      const fade = Math.min(1, stunTimer * 2.5);
      const hy = p.y - 44;
      const rx = 20;
      const ry = 7.5;
      // Subtle amber dizzy halo orbit
      g.ellipse(p.x, hy, rx, ry).stroke({ width: 1.8, color: 0xfde047, alpha: 0.75 * fade });
      // 3 orbiting 4-point golden stun stars
      for (let k = 0; k < 3; k++) {
        const a = time * 6.4 + (k * TAU) / 3;
        const sxStar = p.x + Math.cos(a) * rx;
        const syStar = hy + Math.sin(a) * ry;
        const sr = 6.2;
        g.moveTo(sxStar, syStar - sr)
          .lineTo(sxStar + sr * 0.36, syStar - sr * 0.36)
          .lineTo(sxStar + sr, syStar)
          .lineTo(sxStar + sr * 0.36, syStar + sr * 0.36)
          .lineTo(sxStar, syStar + sr)
          .lineTo(sxStar - sr * 0.36, syStar + sr * 0.36)
          .lineTo(sxStar - sr, syStar)
          .lineTo(sxStar - sr * 0.36, syStar - sr * 0.36)
          .closePath()
          .fill({ color: 0xfef08a, alpha: 0.96 * fade })
          .stroke({ width: 1.2, color: 0xf59e0b, alpha: fade });
      }
    }

    // RTX 4090Ti Overclock glowing emerald rotating ring around player
    const ocTimer = state.overclockTimer ?? 0;
    if (ocTimer > 0) {
      const fade = Math.min(1, ocTimer * 1.5);
      const pulse = 1 + 0.055 * Math.sin(time * 10);
      const outerR = 39 * pulse;
      const innerR = 31 * pulse;
      // Soft emerald halo base
      g.circle(p.x, p.y, outerR + 4).fill({ color: 0x22c55e, alpha: 0.13 * fade });
      // Outer rotating emerald circuit arcs (6 segments clockwise)
      const rotOuter = time * 2.8;
      for (let k = 0; k < 6; k++) {
        const a0 = rotOuter + (k * TAU) / 6;
        g.moveTo(p.x + Math.cos(a0) * outerR, p.y + Math.sin(a0) * outerR)
          .arc(p.x, p.y, outerR, a0, a0 + 0.68)
          .stroke({
            width: 3,
            color: 0x22c55e,
            alpha: 0.92 * fade,
            cap: 'round',
          });
      }
      // Inner counter-rotating lime-emerald arcs (4 segments)
      const rotInner = -time * 3.6;
      for (let k = 0; k < 4; k++) {
        const a0 = rotInner + (k * TAU) / 4;
        g.moveTo(p.x + Math.cos(a0) * innerR, p.y + Math.sin(a0) * innerR)
          .arc(p.x, p.y, innerR, a0, a0 + 0.95)
          .stroke({
            width: 1.8,
            color: 0x86efac,
            alpha: 0.78 * fade,
            cap: 'round',
          });
      }
      // 4 orbiting bright emerald diamond overclock nodes
      for (let k = 0; k < 4; k++) {
        const a = time * 3.4 + (k * TAU) / 4;
        const nx = p.x + Math.cos(a) * outerR;
        const ny = p.y + Math.sin(a) * outerR;
        g.moveTo(nx, ny - 5.5)
          .lineTo(nx + 4.5, ny)
          .lineTo(nx, ny + 5.5)
          .lineTo(nx - 4.5, ny)
          .closePath()
          .fill({ color: 0xdcfce7, alpha: 0.95 * fade })
          .stroke({ width: 1.4, color: 0x22c55e, alpha: fade });
      }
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

    // Directional crimson impact arc pointing toward attacker
    const ind = state.damageIndicator;
    if (ind && ind.alpha > 0.01 && Number.isFinite(ind.angle)) {
      const a = Math.max(0, Math.min(1, ind.alpha));
      const ang = ind.angle;
      const r = 34;
      const span = 0.55;
      const a0 = ang - span;
      const a1 = ang + span;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const nx = -s;
      const ny = c;

      // Soft outer crimson glow arc
      g.moveTo(p.x + Math.cos(a0) * r, p.y + Math.sin(a0) * r)
        .arc(p.x, p.y, r, a0, a1)
        .stroke({ width: 7, color: 0xf43f5e, alpha: 0.42 * a, cap: 'round' });
      // Vivid crimson core arc
      g.moveTo(p.x + Math.cos(a0) * r, p.y + Math.sin(a0) * r)
        .arc(p.x, p.y, r, a0, a1)
        .stroke({ width: 3.6, color: 0xff2a55, alpha: 0.95 * a, cap: 'round' });
      // White-rose hot inner arc
      const ha0 = ang - span * 0.72;
      const ha1 = ang + span * 0.72;
      g.moveTo(p.x + Math.cos(ha0) * r, p.y + Math.sin(ha0) * r)
        .arc(p.x, p.y, r, ha0, ha1)
        .stroke({ width: 1.4, color: 0xffe4e6, alpha: 0.85 * a, cap: 'round' });

      // Outward chevron arrow pointing toward attacker
      const tipX = p.x + c * (r + 12);
      const tipY = p.y + s * (r + 12);
      const base1X = p.x + c * (r + 1.5) + nx * 7;
      const base1Y = p.y + s * (r + 1.5) + ny * 7;
      const base2X = p.x + c * (r + 1.5) - nx * 7;
      const base2Y = p.y + s * (r + 1.5) - ny * 7;
      g.moveTo(tipX, tipY)
        .lineTo(base1X, base1Y)
        .lineTo(base2X, base2Y)
        .closePath()
        .fill({ color: 0xff2a55, alpha: 0.95 * a })
        .stroke({ width: 1.4, color: 0xffe4e6, alpha: 0.9 * a });
    }
  }

  // ------------------------------------------------------------------ Orbitals & Projectiles
  private renderOrbitals(
    state: RenderFrameState,
    textures: PixiTextureBank,
    nextProjGlow: () => Sprite | null
  ): void {
    const { orbitals, time } = state;
    const n = Math.min(orbitals.length, ORBITAL_POOL_CAP);
    for (let i = 0; i < n; i++) {
      const o = orbitals[i];
      const sp = this.orbitalPool[i];
      const isFusion = isFusionPlasmaColors(o.color, o.accentColor);
      sp.visible = true;
      sp.texture = textures.getOrbitalTexture(o.color, o.accentColor);
      const w = 54 * (o.radius / 10);
      sp.x = o.x;
      sp.y = o.y;
      sp.width = w;
      sp.height = w;
      sp.rotation = time * 4.5 + o.index;
      sp.alpha = 0.96;
      sp.tint = 0xffffff;

      const halo = nextProjGlow();
      if (halo) {
        const pulse = 1 + 0.08 * Math.sin(time * 8 + o.index);
        const hw = w * (isFusion ? 1.65 : 1.25) * pulse;
        halo.visible = true;
        halo.texture = textures.whiteGlow64;
        halo.x = o.x;
        halo.y = o.y;
        halo.width = hw;
        halo.height = hw;
        halo.tint = parseHexColor(isFusion ? o.accentColor : o.color, 0x7dd3fc);
        halo.alpha = isFusion ? 0.55 : 0.32;
        halo.rotation = 0;
      }
    }
    for (let i = n; i < this.prevOrbitalUsed; i++) this.orbitalPool[i].visible = false;
    this.prevOrbitalUsed = n;
  }

  private renderProjectiles(
    state: RenderFrameState,
    textures: PixiTextureBank,
    g: Graphics,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    nextProjGlow: () => Sprite | null
  ): void {
    const { projectiles, enemyProjectiles, time } = state;
    const n = state.projectileCount ?? projectiles.length;
    const trails = renderQuality.trails && n <= 64;
    let pUsed = 0;

    for (let i = 0; i < n && pUsed < PROJ_POOL_CAP; i++) {
      const p = projectiles[i];
      if (p.x < minX - 80 || p.x > maxX + 80 || p.y < minY - 80 || p.y > maxY + 80) continue;

      const isFusion = isFusionPlasmaColors(p.color, p.accentColor);
      const colHex = parseHexColor(p.color, 0xffffff);
      const accHex = parseHexColor(p.accentColor, 0xfef3c7);

      // Soft tapered alpha wake along projectile trail (older segments thinner & softer)
      if (trails && p.trail.length >= 2) {
        const tr = p.trail;
        const segs = tr.length - 1;
        for (let t = 0; t < segs; t++) {
          const frac = (t + 1) / segs;
          g.moveTo(tr[t].x, tr[t].y)
            .lineTo(tr[t + 1].x, tr[t + 1].y)
            .stroke({
              width: Math.max(1.2, p.radius * (0.28 + 0.55 * frac)),
              color: isFusion ? accHex : colHex,
              alpha: (isFusion ? 0.34 : 0.24) * frac * frac,
              cap: 'round',
            });
        }
      }

      // Resolve optional custom RGBA VFX sprite (zero-404 manifest-gated) -> fallback to outline-free procedural art
      let vfxKey: VfxTextureKey | null = null;
      if (p.kind === 'star_bolt') vfxKey = 'proj_star_orb';
      else if (p.kind === 'dragon_wave' || p.kind === 'crimson_scythe') vfxKey = 'proj_arcane_blade';
      else if (p.kind === 'tidal_beam') vfxKey = 'proj_whale_wave';
      else if (p.kind === 'celestial_lance' || p.kind === 'frost_shard') vfxKey = 'proj_cyber_bolt';
      else if (p.kind === 'prism_boomerang') vfxKey = 'proj_lotus_petal';

      const customTex = vfxKey ? textures.getCustomVfxTexture(vfxKey) : null;
      const sp = this.projPool[pUsed++];
      sp.visible = true;
      sp.x = p.x;
      sp.y = p.y;
      sp.alpha = 0.96;

      let haloR = p.radius * 2.8;

      if (customTex && !customTex.destroyed) {
        sp.texture = customTex;
        if (p.kind === 'star_bolt') {
          const sz = Math.max(28, p.radius * 4.5);
          sp.width = sz;
          sp.height = sz;
          sp.rotation = Math.hypot(p.vx, p.vy) > 1 ? Math.atan2(p.vy, p.vx) : p.angle;
          sp.tint = isFusion ? 0xffd6e7 : 0xffffff;
          haloR = sz * 0.52;
        } else if (p.kind === 'dragon_wave') {
          const sz = Math.max(36, p.radius * 4.4);
          sp.width = sz;
          sp.height = sz;
          sp.rotation = p.angle;
          sp.tint = isFusion ? 0xffe4c4 : 0xffffff;
          haloR = sz * 0.54;
        } else if (p.kind === 'crimson_scythe') {
          const sz = Math.max(34, p.radius * 4.2);
          sp.width = sz;
          sp.height = sz;
          sp.rotation = p.spinAngle ?? time * 14;
          sp.tint = isFusion ? 0xffa6c9 : 0xff8da1;
          haloR = sz * 0.54;
        } else if (p.kind === 'tidal_beam') {
          const w = Math.max(46, p.length * 1.15, p.radius * 4.2);
          const h = Math.max(36, p.radius * 3.5);
          sp.width = w;
          sp.height = h;
          sp.rotation = p.angle;
          sp.tint = isFusion ? 0xe0f2fe : 0xffffff;
          haloR = Math.max(w, h) * 0.45;
        } else if (p.kind === 'celestial_lance') {
          const w = Math.max(44, p.length * 1.25, p.radius * 4.0);
          const h = Math.max(26, p.radius * 2.9);
          sp.width = w;
          sp.height = h;
          sp.rotation = p.angle;
          sp.tint = isFusion ? 0xffd6e7 : 0xfff3c4;
          haloR = Math.max(w, h) * 0.44;
        } else if (p.kind === 'frost_shard') {
          const w = Math.max(40, p.length * 1.2, p.radius * 3.8);
          const h = Math.max(24, p.radius * 2.7);
          sp.width = w;
          sp.height = h;
          sp.rotation = p.angle;
          sp.tint = 0xcffafe;
          haloR = Math.max(w, h) * 0.44;
        } else {
          // prism_boomerang -> proj_lotus_petal soaring along velocity vector
          const sz = Math.max(34, p.radius * 4.2);
          sp.width = sz;
          sp.height = sz;
          sp.rotation = Math.hypot(p.vx, p.vy) > 1 ? Math.atan2(p.vy, p.vx) : p.angle;
          sp.tint = isFusion ? 0xffe4b5 : 0xffffff;
          haloR = sz * 0.52;
        }
      } else {
        const baked = textures.getProjectileTexture(p);
        sp.texture = baked.texture;
        sp.width = baked.w;
        sp.height = baked.h;
        sp.tint = 0xffffff;
        haloR = Math.max(baked.w, baked.h) * 0.5;
        if (p.kind === 'star_bolt') {
          sp.rotation = time * 10 + p.id;
        } else if (p.kind === 'prism_boomerang' || p.kind === 'crimson_scythe') {
          sp.rotation = p.spinAngle ?? time * 14;
        } else {
          sp.rotation = p.angle;
        }
      }

      // Soft additive halo bloom behind every projectile (extra plasma bloom for Fusion colors!)
      const halo = nextProjGlow();
      if (halo) {
        const pulse = isFusion ? 1.15 + 0.12 * Math.sin(time * 12 + p.id) : 1;
        const hs = haloR * (isFusion ? 2.5 : 1.75) * pulse;
        halo.visible = true;
        halo.texture = textures.whiteGlow64;
        halo.x = p.x;
        halo.y = p.y;
        halo.width = hs;
        halo.height = hs;
        halo.tint = isFusion ? accHex : colHex;
        halo.alpha = isFusion ? 0.52 : 0.28;
        halo.rotation = 0;
      }
    }
    for (let i = pUsed; i < this.prevProjUsed; i++) this.projPool[i].visible = false;
    this.prevProjUsed = pUsed;

    const m = state.enemyProjectileCount ?? enemyProjectiles.length;
    const ebMinX = minX - 48;
    const ebMaxX = maxX + 48;
    const ebMinY = minY - 48;
    const ebMaxY = maxY + 48;
    let eUsed = 0;
    for (let i = 0; i < m && eUsed < ENEMY_PROJ_POOL_CAP; i++) {
      const ep = enemyProjectiles[i];
      if (ep.x < ebMinX || ep.x > ebMaxX || ep.y < ebMinY || ep.y > ebMaxY) continue;
      const sp = this.enemyProjPool[eUsed++];
      sp.visible = true;
      sp.texture = textures.getEnemyBulletTexture(ep.color, ep.coreColor);
      const w = 35 * (ep.radius / 7.8);
      sp.x = ep.x;
      sp.y = ep.y;
      sp.width = w;
      sp.height = w;
      sp.rotation = 0;
      sp.alpha = 1;
      sp.tint = 0xffffff;
      if (eUsed <= 200) {
        // Subtle dark outer contrast ring + crisp rose rim so enemy bolts pop against any ground/VFX
        g.circle(ep.x, ep.y, ep.radius + 2.2).stroke({ width: 2, color: 0x160512, alpha: 0.72 });
        g.circle(ep.x, ep.y, ep.radius + 0.6).stroke({ width: 1.1, color: 0xffe4e6, alpha: 0.78 });
      }
    }
    for (let i = eUsed; i < this.prevEnemyProjUsed; i++) this.enemyProjPool[i].visible = false;
    this.prevEnemyProjUsed = eUsed;
  }

  // ------------------------------------------------------------------ Foreground Combat FX
  private renderForegroundEffects(
    g: Graphics,
    state: RenderFrameState,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    const { effects, time } = state;
    const n = state.effectCount ?? effects.length;
    for (let i = 0; i < n; i++) {
      const ef = effects[i];
      if (!validPoint(ef.x, ef.y)) continue;
      if (ef.kind === 'arc_slash' || ef.kind === 'tidal_crescent') {
        this.drawCrescentSlashGfx(g, ef);
      } else if (ef.kind === 'lightning_bolt') {
        this.drawLightningGfx(g, ef, time, textures, nextGlow);
      } else if (ef.kind === 'chain_arc') {
        this.drawChainArcGfx(g, ef, time);
      } else if (ef.kind === 'shield_reflect') {
        if (!validCircle(ef.x, ef.y, ef.radius)) continue;
        const p = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
        const fxAlphaMul = state.world?.reduceEffects ? 0.55 : 1;
        const alpha = Math.max(0, 1 - p) * fxAlphaMul;
        const r = ef.radius * (0.4 + 0.8 * ease.outCubic(p));
        if (!validCircle(ef.x, ef.y, r)) continue;
        const isUltra = ef.radius >= 140 || isFusionPlasmaColors(ef.color, ef.accentColor);
        const circleTex = textures.getCustomVfxTexture('aura_starlight_circle') ?? textures.runeRingTex;
        // Strictly ONE clean expanding shield-reflect texture (no stacked flash bloom!)
        const gl = nextGlow();
        if (gl) {
          gl.visible = true;
          gl.texture = circleTex;
          gl.x = ef.x;
          gl.y = ef.y;
          gl.width = r * 2.1;
          gl.height = r * 2.1;
          gl.tint = isUltra ? 0xd9b56a : 0xfbbf24;
          gl.alpha = Math.min(0.38, alpha * 0.42);
          gl.rotation = p * 0.8;
        }
        g.circle(ef.x, ef.y, r).stroke({ width: 2.0 * (1 - p) + 0.8, color: 0xfef3c7, alpha: alpha * 0.22 });
      } else if (ef.kind === 'meteor_fall') {
        if (
          ef.startX === undefined ||
          ef.startY === undefined ||
          ef.targetX === undefined ||
          ef.targetY === undefined ||
          !validPoint(ef.startX, ef.startY) ||
          !validPoint(ef.targetX, ef.targetY)
        ) {
          continue;
        }
        const t = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
        const cx = ef.startX + (ef.targetX - ef.startX) * t;
        const cy = ef.startY + (ef.targetY - ef.startY) * t;
        const tailT = Math.max(0, t - 0.25);
        const tx = ef.startX + (ef.targetX - ef.startX) * tailT;
        const ty = ef.startY + (ef.targetY - ef.startY) * tailT;
        const zr = (ef.zoneRadius ?? 64) * (1 - 0.2 * t);
        if (validCircle(ef.targetX, ef.targetY, zr)) {
          // Soft translucent landing glow (no hard prototype outline!)
          g.circle(ef.targetX, ef.targetY, zr * 0.65).fill({
            color: parseHexColor(ef.color, 0xf97316),
            alpha: 0.08 + 0.12 * t,
          });
        }
        g.moveTo(tx, ty).lineTo(cx, cy).stroke({ width: 8, color: 0xf59e0b, alpha: 0.3, cap: 'round' });
        g.moveTo((tx + cx) * 0.5, (ty + cy) * 0.5)
          .lineTo(cx, cy)
          .stroke({ width: 3.5, color: 0xfef08a, alpha: 0.68, cap: 'round' });
        g.circle(cx, cy, 4.5).fill({ color: 0xffffff, alpha: 0.88 });
      } else if (ef.kind === 'ult_supernova') {
        this.drawUltSupernovaGfx(g, ef, time);
      } else if (ef.kind === 'ult_dragon_judgment') {
        this.drawUltDragonJudgmentGfx(g, ef, time);
      } else if (ef.kind === 'ult_codex_sanctuary') {
        this.drawUltCodexSanctuaryGfx(g, ef, time);
      } else if (ef.kind === 'ult_abyssal_singularity') {
        this.drawUltAbyssalSingularityGfx(g, ef, time);
      }
    }
  }

  private drawUltSupernovaGfx(g: Graphics, ef: EffectEntity, time: number): void {
    if (!validCircle(ef.x, ef.y, ef.radius)) return;
    const p = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
    const fade = Math.max(0, 1 - p);
    const r = ef.radius * (0.12 + 0.88 * ease.outCubic(p));
    if (!validCircle(ef.x, ef.y, r)) return;

    // Central supernova flash core (soft layered bloom, zero harsh stroke rings)
    const coreR = Math.max(6, r * 0.24 * (1 - p * 0.65));
    g.circle(ef.x, ef.y, coreR * 1.6).fill({ color: 0xfb7299, alpha: fade * 0.22 });
    g.circle(ef.x, ef.y, coreR).fill({ color: 0xfff7d6, alpha: fade * 0.55 });
    g.circle(ef.x, ef.y, coreR * 0.6).fill({ color: 0xffffff, alpha: fade * 0.82 });

    // 12 radiating 4-point starbeams
    const beamCols = [0xfb7299, 0x93c5fd, 0xfde68a];
    const pts = this.scratchPoly;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU + p * 0.35 + time * 0.25;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const nx = -s;
      const ny = c;
      const innerR = r * 0.14;
      const outerR = r * (k % 2 === 0 ? 1.12 : 0.92);
      const halfW = (k % 2 === 0 ? 14 : 9) * fade + 2;
      const midR = innerR + (outerR - innerR) * 0.34;
      const col = beamCols[k % 3];

      pts.length = 0;
      pts.push(
        ef.x + c * innerR,
        ef.y + s * innerR,
        ef.x + c * midR + nx * halfW,
        ef.y + s * midR + ny * halfW,
        ef.x + c * outerR,
        ef.y + s * outerR,
        ef.x + c * midR - nx * halfW,
        ef.y + s * midR - ny * halfW
      );
      g.poly(pts, true).fill({ color: col, alpha: fade * 0.62 });

      // Crisp 4-point star flare near outer tip
      const sx = ef.x + c * (outerR * 0.88);
      const sy = ef.y + s * (outerR * 0.88);
      const starR = (k % 2 === 0 ? 16 : 11) * fade + 3;
      const starIn = starR * 0.28;
      pts.length = 0;
      for (let v = 0; v < 8; v++) {
        const va = a + (v * Math.PI) / 4;
        const vr = v % 2 === 0 ? starR : starIn;
        pts.push(sx + Math.cos(va) * vr, sy + Math.sin(va) * vr);
      }
      g.poly(pts, true).fill({ color: 0xffffff, alpha: fade * 0.88 });
    }
  }

  private drawUltDragonJudgmentGfx(g: Graphics, ef: EffectEntity, _time: number): void {
    if (!validCircle(ef.x, ef.y, ef.radius)) return;
    const p = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
    const fade = p < 0.15 ? p / 0.15 : Math.max(0, 1 - (p - 0.15) / 0.85);
    const sweepAngle = safeFin(ef.angle, 0) + (p - 0.5) * 0.32;
    const beamLen = ef.radius * 1.18;
    const beamScale = 0.65 + 0.55 * Math.sin(Math.min(1, p * 2.2) * Math.PI * 0.5);
    const c = Math.cos(sweepAngle);
    const s = Math.sin(sweepAngle);
    const nx = -s;
    const ny = c;
    const ex = ef.x + c * beamLen;
    const ey = ef.y + s * beamLen;

    // 1) Colossal silver-white & azure draconic judgment beam
    g.moveTo(ef.x, ef.y).lineTo(ex, ey).stroke({ width: 112 * beamScale * fade + 8, color: 0x38bdf8, alpha: 0.34 * fade, cap: 'round' });
    g.moveTo(ef.x, ef.y).lineTo(ex, ey).stroke({ width: 64 * beamScale * fade + 5, color: 0x93c5fd, alpha: 0.72 * fade, cap: 'round' });
    g.moveTo(ef.x, ef.y).lineTo(ex, ey).stroke({ width: 26 * beamScale * fade + 3, color: 0xf8fafc, alpha: 0.96 * fade, cap: 'round' });

    // Energy rails & draconic shock chevrons along beam
    const hw = 44 * beamScale * fade + 4;
    g.moveTo(ef.x + nx * hw, ef.y + ny * hw)
      .lineTo(ex + nx * hw, ey + ny * hw)
      .moveTo(ef.x - nx * hw, ef.y - ny * hw)
      .lineTo(ex - nx * hw, ey - ny * hw)
      .stroke({ width: 2.8, color: 0xe0f2fe, alpha: 0.78 * fade });

    for (let k = 1; k <= 5; k++) {
      const dist = ((k / 5 + p * 1.5) % 1) * beamLen;
      const cx = ef.x + c * dist;
      const cy = ef.y + s * dist;
      const cw = hw * 1.15;
      g.moveTo(cx - c * 22 + nx * cw, cy - s * 22 + ny * cw)
        .lineTo(cx + c * 14, cy + s * 14)
        .lineTo(cx - c * 22 - nx * cw, cy - s * 22 - ny * cw)
        .stroke({ width: 3.2, color: 0xe8e6f5, alpha: 0.72 * fade });
    }

    // 2) Twin wing-storm shock arcs expanding 360° around origin
    const wingR = ef.radius * (0.18 + 0.82 * ease.outCubic(p));
    if (validCircle(ef.x, ef.y, wingR)) {
      const pts = this.scratchPoly;
      const drawWingArc = (centerAng: number, span: number, outerR: number, maxW: number, color: number, alpha: number) => {
        const seg = 18;
        pts.length = 0;
        const a0 = centerAng - span * 0.5;
        const a1 = centerAng + span * 0.5;
        for (let i = 0; i <= seg; i++) {
          const u = i / seg;
          const a = a0 + (a1 - a0) * u;
          pts.push(ef.x + Math.cos(a) * outerR, ef.y + Math.sin(a) * outerR);
        }
        for (let i = seg; i >= 0; i--) {
          const u = i / seg;
          const arch = Math.sin(u * Math.PI);
          const w = maxW * Math.pow(Math.max(0, arch), 0.65);
          const a = a0 + (a1 - a0) * u;
          pts.push(ef.x + Math.cos(a) * Math.max(4, outerR - w), ef.y + Math.sin(a) * Math.max(4, outerR - w));
        }
        g.poly(pts, true).fill({ color, alpha });
      };

      const span = 2.15 + p * 0.55;
      for (const side of [-1, 1]) {
        const wAng = sweepAngle + side * (Math.PI * 0.5);
        drawWingArc(wAng, span, wingR, wingR * 0.22 * fade + 8, 0x93c5fd, 0.52 * fade);
        drawWingArc(wAng, span * 0.92, wingR * 1.03, wingR * 0.11 * fade + 4, 0xf8fafc, 0.88 * fade);
      }
    }
  }

  private drawUltCodexSanctuaryGfx(g: Graphics, ef: EffectEntity, time: number): void {
    if (!validCircle(ef.x, ef.y, ef.radius)) return;
    const p = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
    const expand = ease.outCubic(Math.min(1, p * 2.6));
    const R = ef.radius * (0.25 + 0.75 * expand);
    if (!validCircle(ef.x, ef.y, R)) return;

    // Radiant 8-point starburst smite beams across foreground (no harsh outer circle border)
    const smiteFade = p < 0.7 ? Math.max(0, 1 - p / 0.7) : 0;
    if (smiteFade > 0.02) {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU + time * 0.18;
        const bx = ef.x + Math.cos(a) * R * 0.82;
        const by = ef.y + Math.sin(a) * R * 0.82;
        // Vertical cathedral smite shaft
        g.moveTo(bx, by - 360)
          .lineTo(bx, by)
          .stroke({ width: 14 * smiteFade + 3, color: 0xfbbf24, alpha: 0.42 * smiteFade, cap: 'round' });
        g.moveTo(bx, by - 360)
          .lineTo(bx, by)
          .stroke({ width: 4.5 * smiteFade + 1.2, color: 0xfffbeb, alpha: 0.88 * smiteFade, cap: 'round' });
        // Radial starburst ray connecting center to vertex
        g.moveTo(ef.x, ef.y)
          .lineTo(bx, by)
          .stroke({ width: 3 * smiteFade + 1, color: 0xfde68a, alpha: 0.48 * smiteFade });
        g.circle(bx, by, 14 * smiteFade + 4).fill({ color: 0xfef3c7, alpha: 0.35 * smiteFade });
      }
    }
  }

  private drawUltAbyssalSingularityGfx(g: Graphics, ef: EffectEntity, time: number): void {
    if (!validCircle(ef.x, ef.y, ef.radius)) return;
    const p = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
    const fade = Math.max(0, Math.min(1, safeFin(ef.life, 0) / 0.35, p * 7 + 0.25));
    const r = ef.radius;
    const pulse = 1 + 0.08 * Math.sin(time * 12);

    // Orbiting quantum accretion arcs (explicit moveTo prevents stray diagonal connecting lines!)
    for (let k = 0; k < 4; k++) {
      const a0 = time * (2.6 + p * 3.5) + (k * TAU) / 4;
      const arcR = r * (0.28 + (k % 2) * 0.12);
      g.moveTo(ef.x + Math.cos(a0) * arcR, ef.y + Math.sin(a0) * arcR)
        .arc(ef.x, ef.y, arcR, a0, a0 + 1.15)
        .stroke({
          width: 3.2,
          color: k % 2 === 0 ? 0x22d3ee : 0xe879f9,
          alpha: 0.72 * fade,
          cap: 'round',
          join: 'round',
        });
    }

    // Event-horizon core (soft feathered glow + pitch black singularity)
    const coreR = Math.max(10, r * 0.18 * pulse * (p > 0.86 ? 1 + (p - 0.86) * 5 : 1));
    g.circle(ef.x, ef.y, coreR * 1.45).fill({ color: 0x38bdf8, alpha: 0.24 * fade });
    g.circle(ef.x, ef.y, coreR * 1.15).fill({ color: 0xe0f2fe, alpha: 0.45 * fade });
    g.circle(ef.x, ef.y, coreR).fill({ color: 0x03000a, alpha: 0.94 * fade });

    // Final implosion glow flash when p > 0.84
    if (p > 0.84) {
      const impT = Math.min(1, (p - 0.84) / 0.16);
      const impR = r * (0.15 + 1.05 * ease.outCubic(impT));
      const impA = Math.max(0, 1 - impT);
      if (validCircle(ef.x, ef.y, impR)) {
        g.circle(ef.x, ef.y, impR).fill({ color: 0x38bdf8, alpha: impA * 0.22 });
        g.circle(ef.x, ef.y, impR * 0.68).fill({ color: 0xe879f9, alpha: impA * 0.28 });
      }
    }
  }

  private drawCrescentSlashGfx(g: Graphics, ef: EffectEntity): void {
    if (!validCircle(ef.x, ef.y, ef.radius) || !Number.isFinite(ef.angle) || !Number.isFinite(ef.arcSpan)) return;
    const p = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
    const tidal = ef.kind === 'tidal_crescent';
    const head = ease.outCubic(Math.min(1, p / 0.42));
    const tail = ease.inCubic(Math.max(0, (p - 0.12) / 0.88));
    if (head - tail < 0.01) return;

    const start = ef.angle - ef.arcSpan * 0.5;
    const a0 = start + ef.arcSpan * tail;
    const a1 = start + ef.arcSpan * head;
    const r = ef.radius * (0.9 + 0.14 * ease.outQuad(p));
    const isLargeArc = ef.radius >= 165;
    const rawThick = ef.radius * (tidal ? 0.18 : 0.16);
    const thick = Math.min(isLargeArc ? 34 : 42, rawThick) * (1 - p * 0.35);
    const fade = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
    const isUltra = ef.radius >= 175 || isUltraGoldAccent(ef.accentColor);

    const colHex = parseHexColor(ef.color, 0x38bdf8);
    const accHex = parseHexColor(ef.accentColor, 0xd9b56a);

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

    // Slim, translucent eye-friendly crescent ripple (alpha <= 0.22 on large arcs, zero blinding white band!)
    const arcAlphaMul = isLargeArc ? 0.24 : 0.48;
    if (isUltra) {
      drawCrescent(a0, a1, r + 3, thick * 0.3, 0.85, 0xd9b56a, 0.7 * arcAlphaMul * fade);
    }
    drawCrescent(a0, a1, r - thick * 0.12, thick * 0.72, 0.82, colHex, 0.85 * arcAlphaMul * fade);
    drawCrescent(a0, a1, r, thick * 0.32, 0.82, accHex, 0.9 * arcAlphaMul * fade);
    drawCrescent(a0 + (a1 - a0) * 0.25, a1, r + 0.5, Math.max(1.5, Math.min(4.5, thick * 0.12)), 0.9, tidal ? 0xbae6fd : 0xfef3c7, Math.min(0.22, 0.88 * arcAlphaMul) * fade);
  }

  private drawLightningGfx(
    g: Graphics,
    ef: EffectEntity,
    time: number,
    textures: PixiTextureBank,
    nextGlow: () => Sprite | null
  ): void {
    if (!ef.points || ef.points.length < 2 || !validCircle(ef.x, ef.y, ef.radius)) return;
    const p = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
    const alpha = Math.max(0, 1 - p);
    const isUltra = ef.radius >= 115 || isFusionPlasmaColors(ef.color, ef.accentColor);
    const flick = Math.floor(time * 25) + ef.id * 7;
    const jit = (idx: number) => {
      const v = Math.sin(idx * 91.7 + flick * 13.1) * 43758.5453;
      return (v - Math.floor(v) - 0.5) * 10;
    };

    g.ellipse(ef.x, ef.y, ef.radius * 0.45, ef.radius * 0.22).fill({ color: 0x0b0614, alpha: 0.4 * alpha });

    const boltOn = p < 0.45 && !(p > 0.12 && p < 0.16) && !(p > 0.27 && p < 0.3);
    const colHex = parseHexColor(ef.color, 0xa855f7);
    const accHex = parseHexColor(ef.accentColor, 0xe9d5ff);
    if (boltOn) {
      const pts = ef.points;
      const strokeBolt = (width: number, color: number, a: number) => {
        if (!validPoint(pts[0].x, pts[0].y)) return;
        g.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) {
          if (!validPoint(pts[k].x, pts[k].y)) continue;
          const last = k === pts.length - 1;
          g.lineTo(pts[k].x + (last ? 0 : jit(k)), pts[k].y);
        }
        g.stroke({ width, color, alpha: a, cap: 'round', join: 'round' });
      };
      if (isUltra) strokeBolt(16, 0xfde68a, 0.32);
      strokeBolt(12, colHex, 0.35);
      strokeBolt(4, colHex, 0.9);
      strokeBolt(1.6, 0xffffff, 0.95);
    }

    // Soft additive impact bloom (zero harsh solid stroke ellipse)
    const rx = ef.radius * (0.35 + 0.85 * ease.outCubic(p));
    const ry = ef.radius * (0.18 + 0.42 * ease.outCubic(p));
    if (rx > 0 && ry > 0) {
      const gl = nextGlow();
      if (gl) {
        gl.visible = true;
        gl.texture = textures.whiteGlow64;
        gl.x = ef.x;
        gl.y = ef.y;
        gl.width = rx * 2.1;
        gl.height = ry * 2.1;
        gl.tint = isUltra ? 0xfde68a : accHex;
        gl.alpha = alpha * (boltOn ? 0.78 : 0.42);
        gl.rotation = 0;
      }
    }
  }

  private drawChainArcGfx(g: Graphics, ef: EffectEntity, time: number): void {
    const p = Math.max(0, Math.min(1, 1 - safeFin(ef.life, 0) / Math.max(0.001, safeFin(ef.maxLife, 1))));
    const alpha = Math.max(0, 1 - p);
    const colHex = parseHexColor(ef.color, 0xc084fc);
    const isUltra =
      ef.radius >= 160 || (ef.points && ef.points.length >= 6) || isUltraGoldAccent(ef.accentColor);

    if (ef.points && ef.points.length >= 2) {
      const pts = ef.points;
      const drawPath = (width: number, color: number, a: number) => {
        if (!validPoint(pts[0].x, pts[0].y)) return;
        g.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) {
          if (!validPoint(pts[k].x, pts[k].y)) continue;
          const mx = (pts[k - 1].x + pts[k].x) * 0.5 + Math.sin(time * 40 + k * 7 + ef.id) * 8;
          const my = (pts[k - 1].y + pts[k].y) * 0.5 + Math.cos(time * 36 + k * 5 + ef.id) * 8;
          g.lineTo(mx, my).lineTo(pts[k].x, pts[k].y);
        }
        g.stroke({ width, color, alpha: a, cap: 'round', join: 'round' });
      };
      if (isUltra) {
        drawPath(11.5, 0xfbbf24, 0.36 * alpha);
        for (let k = 0; k < pts.length; k++) {
          if (validPoint(pts[k].x, pts[k].y)) {
            g.circle(pts[k].x, pts[k].y, 9 * alpha + 3).stroke({ width: 1.8, color: 0xfde68a, alpha: 0.8 * alpha });
          }
        }
      }
      drawPath(7, colHex, 0.42 * alpha);
      drawPath(2.2, 0xffffff, 0.95 * alpha);
    } else if (
      ef.startX !== undefined &&
      ef.startY !== undefined &&
      ef.targetX !== undefined &&
      ef.targetY !== undefined &&
      validPoint(ef.startX, ef.startY) &&
      validPoint(ef.targetX, ef.targetY)
    ) {
      const mx = (ef.startX + ef.targetX) * 0.5 + Math.sin(time * 45 + ef.id) * 10;
      const my = (ef.startY + ef.targetY) * 0.5 + Math.cos(time * 45 + ef.id) * 10;
      if (isUltra) {
        g.moveTo(ef.startX, ef.startY)
          .lineTo(mx, my)
          .lineTo(ef.targetX, ef.targetY)
          .stroke({ width: 11, color: 0xfbbf24, alpha: 0.36 * alpha, cap: 'round' });
        g.circle(ef.targetX, ef.targetY, 10 * alpha + 3).stroke({ width: 2, color: 0xfde68a, alpha: 0.85 * alpha });
      }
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
      if (!validPoint(p.x, p.y) || !Number.isFinite(p.width) || !Number.isFinite(p.height) || p.width <= 0 || p.height <= 0) {
        p.active = false;
        continue;
      }
      const t = Math.max(0, Math.min(1, 1 - p.life / Math.max(0.01, p.max)));
      const grow = ease.outCubic(Math.min(1, t / 0.18));
      const fade = t > 0.6 ? Math.max(0, 1 - (t - 0.6) / 0.4) : 1;
      const w = Math.max(1, p.width * (0.4 + 0.6 * grow) * (1 + 0.15 * Math.sin(t * 40)));
      const h = Math.max(1, p.height * grow);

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
      const t = Math.max(0, Math.min(1, 1 - r.life / Math.max(0.01, r.max)));
      const rr = r.r0 + (r.r1 - r.r0) * ease.outCubic(t);
      const sq = Number.isFinite(r.squash) && r.squash > 0 ? r.squash : 1;
      if (!validCircle(r.x, r.y, rr)) continue;
      const a = Math.max(0, 1 - t);
      const sw = Math.max(0.5, safeFin(r.width, 4) * (0.35 + a));
      g.ellipse(r.x, r.y, rr, rr * sq).stroke({
        width: sw,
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

      if (used >= DAMAGE_POOL_CAP) break;

      const age = Math.max(0, d.maxLife - d.life);
      const tIn = Math.min(1, age / 0.14);
      let s = ease.outBack(tIn, 3.2) * safeFin(d.scale, 1);
      if (d.bump > 0) s *= 1 + (d.bump / 0.12) * 0.28;
      const fadeT = Math.max(0, Math.min(1, d.life / Math.max(0.01, d.maxLife)));
      const alpha = fadeT < 0.35 ? fadeT / 0.35 : 1;
      if (fadeT < 0.35) s *= 0.75 + 0.25 * (fadeT / 0.35);

      if (!validPoint(d.x, d.y) || !Number.isFinite(s) || s <= 0.01) continue;

      const val = Number.isFinite(d.value) ? Math.round(d.value) : 0;
      const text = `${d.prefix}${val}${d.suffix}`;
      const glyph = textures.getDamageGlyphTexture(text, d.tier);
      if (!glyph.texture || glyph.texture.destroyed) continue;

      const sp = this.damagePool[used++];
      sp.visible = true;
      sp.texture = glyph.texture;
      sp.x = d.x;
      sp.y = d.y;
      sp.width = Math.max(1, glyph.w * s);
      sp.height = Math.max(1, glyph.h * s);
      sp.rotation = d.tier === 'crit' ? -0.08 : 0;
      sp.alpha = alpha;
      sp.tint = 0xffffff;
    }
    // Detach ALL unused damage sprites to Texture.EMPTY so evicted glyph textures are never pinned!
    for (let i = used; i < DAMAGE_POOL_CAP; i++) {
      const sp = this.damagePool[i];
      sp.visible = false;
      if (sp.texture !== Texture.EMPTY) sp.texture = Texture.EMPTY;
    }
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
    const zoom = Math.max(0.55, Math.min(1.45, safeFin(state.cameraZoom ?? 1, 1)));
    if (sp.rays > 0) {
      const t = 1 - sp.rays / Math.max(0.01, sp.raysMax);
      const sx = (sp.raysX - camX) * zoom + halfW;
      const sy = (sp.raysY - camY) * zoom + halfH;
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

    // Virtual joystick — translucent neon celestial ring indicator
    const j = state.joystick;
    if (j.active) {
      const dx = j.currX - j.originX;
      const dy = j.currY - j.originY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, j.maxRadius);
      const ratio = dist > 0.001 ? clamped / dist : 0;
      const kx = j.originX + dx * ratio;
      const ky = j.originY + dy * ratio;

      // Soft outer neon halo + translucent base disk
      g.circle(j.originX, j.originY, j.maxRadius + 5).stroke({ width: 5, color: 0x38bdf8, alpha: 0.14 });
      g.circle(j.originX, j.originY, j.maxRadius)
        .fill({ color: 0x120b24, alpha: 0.34 })
        .stroke({ width: 2.2, color: 0x7dd3fc, alpha: 0.62 });
      g.circle(j.originX, j.originY, j.maxRadius * 0.62).stroke({ width: 1.2, color: 0xc084fc, alpha: 0.42 });

      // Subtle directional tether from origin to thumb knob
      if (clamped > 6) {
        g.moveTo(j.originX, j.originY)
          .lineTo(kx, ky)
          .stroke({ width: 2.5, color: 0x7dd3fc, alpha: 0.42 });
      }

      // Glowing thumb ring + bright core dot
      g.circle(kx, ky, 22)
        .fill({ color: 0x38bdf8, alpha: 0.18 })
        .stroke({ width: 2.2, color: 0xf7dfa4, alpha: 0.9 });
      g.circle(kx, ky, 9).fill({ color: 0xfef3c7, alpha: 0.92 });
    }
  }

  private renderOffscreenIndicators(g: Graphics, state: RenderFrameState): void {
    const drawPtr = (
      wx: number,
      wy: number,
      colHex: number,
      bgHex: number,
      kind: 'chest' | 'boss' | 'event' | 'merchant' | 'rtx'
    ) => {
      if (!validPoint(wx, wy)) return;
      const { width, height, cameraX, cameraY, time } = state;
      const zoom = Math.max(0.55, Math.min(1.45, safeFin(state.cameraZoom ?? 1, 1)));
      const halfW = width * 0.5;
      const halfH = height * 0.5;
      const sx = (wx - cameraX) * zoom + halfW;
      const sy = (wy - cameraY) * zoom + halfH;
      if (sx > 28 && sx < width - 28 && sy > 28 && sy < height - 28) return;
      const dx = sx - halfW;
      const dy = sy - halfH;
      const angle = Math.atan2(dy, dx);
      const maxX = halfW - 58;
      const maxY = halfH - 76;
      const scaleX = Math.abs(dx) > 0.001 ? maxX / Math.abs(dx) : 9999;
      const scaleY = Math.abs(dy) > 0.001 ? maxY / Math.abs(dy) : 9999;
      const sc = Math.min(scaleX, scaleY);
      const ix = halfW + dx * sc;
      const iy = halfH + dy * sc;
      const pulse = 1 + 0.075 * Math.sin(time * 6.8);
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      const nx = -s;
      const ny = c;

      // Enlarged badge geometry (~1.65x vs legacy 14-15px -> 26-28px radius!)
      const badgeR = (kind === 'merchant' || kind === 'boss' ? 28 : 26) * pulse;

      // Soft ambient outer glow halo
      g.circle(ix, iy, badgeR + 10).fill({ color: colHex, alpha: 0.16 });
      g.circle(ix, iy, badgeR + 5.5).fill({ color: colHex, alpha: 0.22 });

      // Crisp larger & sharper directional triangle arrow outside the badge
      const tipDist = badgeR + 19;
      const baseDist = badgeR + 2;
      const halfArrowW = 12.5 * pulse;
      const tipX = ix + c * tipDist;
      const tipY = iy + s * tipDist;
      const base1X = ix + c * baseDist + nx * halfArrowW;
      const base1Y = iy + s * baseDist + ny * halfArrowW;
      const base2X = ix + c * baseDist - nx * halfArrowW;
      const base2Y = iy + s * baseDist - ny * halfArrowW;

      g.moveTo(tipX, tipY)
        .lineTo(base1X, base1Y)
        .lineTo(base2X, base2Y)
        .closePath()
        .fill({ color: colHex, alpha: 1 })
        .stroke({ width: 2.2, color: 0x0b0614, alpha: 0.85 });

      // Sharp inner highlight on arrow tip
      const hiTipX = ix + c * (tipDist - 3.5);
      const hiTipY = iy + s * (tipDist - 3.5);
      const hiB1X = ix + c * (baseDist + 3.5) + nx * (halfArrowW * 0.45);
      const hiB1Y = iy + s * (baseDist + 3.5) + ny * (halfArrowW * 0.45);
      const hiB2X = ix + c * (baseDist + 3.5) - nx * (halfArrowW * 0.45);
      const hiB2Y = iy + s * (baseDist + 3.5) - ny * (halfArrowW * 0.45);
      g.moveTo(hiTipX, hiTipY)
        .lineTo(hiB1X, hiB1Y)
        .lineTo(hiB2X, hiB2Y)
        .closePath()
        .fill({ color: 0xffffff, alpha: 0.65 });

      // Outer pulsing ring (double-ring border)
      g.circle(ix, iy, badgeR + 4.5).stroke({
        width: 2.2,
        color: kind === 'merchant' ? 0xfef08a : colHex,
        alpha: 0.68 + 0.22 * Math.sin(time * 5.2),
      });

      // Main badge disc + crisp dark outer shadow + bold colored ring + inner bright hairline
      g.circle(ix, iy, badgeR + 1.5).stroke({ width: 3.5, color: 0x0b0614, alpha: 0.78 });
      g.circle(ix, iy, badgeR)
        .fill({ color: bgHex, alpha: 0.96 })
        .stroke({ width: 3.2, color: colHex, alpha: 1 });
      g.circle(ix, iy, badgeR - 3.4).stroke({ width: 1.3, color: 0xffffff, alpha: 0.42 });

      // Enlarged crisp inner glyphs
      if (kind === 'chest') {
        // Ornate treasure chest glyph
        g.roundRect(ix - 11.5, iy - 8, 23, 16, 3)
          .fill({ color: 0xf7dfa4, alpha: 1 })
          .stroke({ width: 1.8, color: 0x3b0764, alpha: 0.95 });
        g.rect(ix - 11.5, iy - 2.2, 23, 3.6).fill({ color: 0x581c87, alpha: 1 });
        g.rect(ix - 3, iy - 4.5, 6, 8)
          .fill({ color: 0xfffbeb, alpha: 1 })
          .stroke({ width: 1.2, color: 0x581c87, alpha: 0.9 });
      } else if (kind === 'merchant') {
        // Radiant golden coin + four-point merchant star
        g.circle(ix, iy, 13.5)
          .fill({ color: 0xfbbf24, alpha: 0.98 })
          .stroke({ width: 2.2, color: 0xfef9c3, alpha: 1 });
        g.moveTo(ix, iy - 9.5)
          .lineTo(ix + 3.2, iy - 3.2)
          .lineTo(ix + 9.5, iy)
          .lineTo(ix + 3.2, iy + 3.2)
          .lineTo(ix, iy + 9.5)
          .lineTo(ix - 3.2, iy + 3.2)
          .lineTo(ix - 9.5, iy)
          .lineTo(ix - 3.2, iy - 3.2)
          .closePath()
          .fill({ color: 0xfffbeb, alpha: 1 });
      } else if (kind === 'boss') {
        // Bold royal boss crown
        g.moveTo(ix - 11, iy + 8)
          .lineTo(ix - 13, iy - 7)
          .lineTo(ix - 4.5, iy - 0.5)
          .lineTo(ix, iy - 10.5)
          .lineTo(ix + 4.5, iy - 0.5)
          .lineTo(ix + 13, iy - 7)
          .lineTo(ix + 11, iy + 8)
          .closePath()
          .fill({ color: colHex, alpha: 1 })
          .stroke({ width: 1.6, color: 0xfffbeb, alpha: 0.9 });
        g.circle(ix, iy - 10.5, 2.4).fill({ color: 0xffffff, alpha: 1 });
      } else if (kind === 'rtx') {
        // Sleek glowing emerald GPU / Overclock lightning badge (4090Ti / Santa Jensen)
        g.roundRect(ix - 12.5, iy - 7.5, 25, 15, 3)
          .fill({ color: 0x0f172a, alpha: 1 })
          .stroke({ width: 2, color: 0x4ade80, alpha: 1 });
        g.circle(ix - 5.5, iy + 0.5, 4.2)
          .fill({ color: 0x052e16, alpha: 1 })
          .stroke({ width: 1.5, color: 0x4ade80, alpha: 1 });
        g.circle(ix + 5.5, iy + 0.5, 4.2)
          .fill({ color: 0x052e16, alpha: 1 })
          .stroke({ width: 1.5, color: 0x4ade80, alpha: 1 });
        g.rect(ix - 9, iy - 6.2, 18, 2.2).fill({ color: 0x86efac, alpha: 1 });
      } else {
        // Bold 4-point event objective star
        g.moveTo(ix, iy - 11.5)
          .lineTo(ix + 4, iy - 4)
          .lineTo(ix + 11.5, iy)
          .lineTo(ix + 4, iy + 4)
          .lineTo(ix, iy + 11.5)
          .lineTo(ix - 4, iy + 4)
          .lineTo(ix - 11.5, iy)
          .lineTo(ix - 4, iy - 4)
          .closePath()
          .fill({ color: colHex, alpha: 1 })
          .stroke({ width: 1.5, color: 0xffffff, alpha: 0.85 });
      }
    };

    const np = state.pickupCount ?? state.pickups.length;
    for (let i = 0; i < np; i++) {
      const p = state.pickups[i];
      if (p.kind === 'chest') {
        const style = CHEST_TIER_COLOR[p.chestTier ?? 'common'] ?? CHEST_TIER_COLOR.common;
        drawPtr(p.x, p.y, parseHexColor(style.trim, 0xf7dfa4), 0x581c87, 'chest');
      } else if (p.kind === 'rtx_4090ti') {
        drawPtr(p.x, p.y, 0x4ade80, 0x052e16, 'rtx');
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
        if (o.kind === 'santa_jensen_drop') {
          drawPtr(o.x, o.y, 0x4ade80, 0x052e16, 'rtx');
        } else {
          drawPtr(o.x, o.y, parseHexColor(o.color, 0xf0abfc), 0x18102d, 'event');
        }
      }
    }
    const shrine = state.world?.merchantShrine;
    if (shrine && validPoint(shrine.x, shrine.y)) {
      drawPtr(shrine.x, shrine.y, 0xfde047, 0x451a03, 'merchant');
    }
    const mates = state.remotePlayers;
    if (mates && mates.length > 0) {
      for (let i = 0; i < mates.length; i++) {
        const rp = mates[i];
        if (!rp.connected || !validPoint(rp.x, rp.y)) continue;
        const downed = rp.downed || rp.hp <= 0;
        drawPtr(
          rp.x,
          rp.y,
          downed ? 0xfb7185 : 0x67e8f9,
          downed ? 0x580c20 : 0x0c2438,
          'event'
        );
      }
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.isReady = false;

    // 1) Immediately halt Pixi ticker BEFORE destroying any GPU resources
    try {
      this.app?.ticker?.stop();
    } catch {
      // ignore
    }

    // 2) Immediately detach Pixi <canvas> from DOM so WebGPU/WebGL compositor
    //    stops holding stale swapchains while transitioning back to Lobby
    const liveCanvas = this.app?.canvas ?? this.contextLostCanvas;
    if (this.contextLostCanvas) {
      try {
        this.contextLostCanvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
      } catch {
        // ignore
      }
      this.contextLostCanvas = null;
    }
    if (liveCanvas && liveCanvas.parentNode) {
      try {
        liveCanvas.parentNode.removeChild(liveCanvas);
      } catch {
        // ignore
      }
    }

    this.unhookFx();

    // 3) Destroy particles, atmosphere render targets, prompt textures & texture bank cleanly
    try {
      this.particles?.destroy();
    } catch {
      // ignore
    }
    this.particles = null;

    try {
      this.atmosphere?.destroy();
    } catch {
      // ignore
    }
    this.atmosphere = null;

    try {
      this.merchantPromptTex?.destroy(false);
    } catch {
      // ignore
    }
    this.merchantPromptTex = null;

    try {
      this.merchantPromptSource?.destroy();
    } catch {
      // ignore
    }
    this.merchantPromptSource = null;

    try {
      this.textures?.destroy();
    } catch {
      // ignore
    }
    this.textures = null;

    // 4) Destroy Pixi Application with full child + texture + textureSource release
    if (this.app) {
      try {
        this.app.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
      } catch {
        // ignore double-destroy or lost-context errors
      }
      this.app = null;
    }

    // 5) Clear all pools, scratch buffers, GPU FX items & offscreen canvas caches
    this.enemyPool.length = 0;
    this.bossPool.length = 0;
    this.remoteSpritePool.length = 0;
    this.remoteTagPool.length = 0;
    this.pickupPool.length = 0;
    this.projGlowPool.length = 0;
    this.projPool.length = 0;
    this.enemyProjPool.length = 0;
    this.orbitalPool.length = 0;
    this.propPool.length = 0;
    this.decalPool.length = 0;
    this.landmarkShadowPool.length = 0;
    this.landmarkPool.length = 0;
    this.landmarkForePool.length = 0;
    this.shadowPool.length = 0;
    this.groundGlowPool.length = 0;
    this.spectacleGlowPool.length = 0;
    this.damagePool.length = 0;
    this.scratchVisible.length = 0;
    this.scratchBosses.length = 0;
    this.scratchPoly.length = 0;
    for (let i = 0; i < this.dmgItems.length; i++) this.dmgItems[i].active = false;
    for (let i = 0; i < this.rings.length; i++) this.rings[i].active = false;
    for (let i = 0; i < this.pillars.length; i++) this.pillars[i].active = false;
    this.onFatalError = null;

    clearCanvasCaches();
  }
}
