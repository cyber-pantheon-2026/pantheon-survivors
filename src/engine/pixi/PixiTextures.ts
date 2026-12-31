/**
 * PixiTextures.ts — Centralized GPU texture atlas & cache for PixiJS v8.
 *
 * Uploads baked offscreen canvases and loaded arena/character images into GPU
 * Textures ONCE and tracks all owned Texture/TextureSource handles for clean
 * destruction on shutdown.
 */
import { CanvasSource, ImageSource, Rectangle, Texture } from 'pixi.js';
import type {
  EnemyArchetypeDef,
  PickupKind,
  PlayerProjectileKind,
  PlayerRenderState,
  ProjectileEntity,
  PropKind,
  StageTheme,
} from '../../types/game';
import { getSprite8Image, isSprite8Ready, type Dir8 } from '../../data/sprites8';
import {
  getEvoSpriteSheetImage,
  isEvoSpriteSheetReady,
  sliceEvoSheetFrame,
} from '../../data/evoSprites8';
import {
  CHEST_TIER_COLOR,
  drawEnemyBody,
  drawFourPointStar,
  drawRtx4090TiBody,
  drawSantaJensenBody,
} from '../renderer';
import { ctx2d, getOutlined, getShadowSprite, getSilhouette, makeCanvas, rgba } from '../fx/canvasCache';
import { DAMAGE_TIERS, type DamageTier } from '../fx/damageNumbers';
import { OUTLINE_COLOR } from '../fx/sprites';
import { STAGE_ART, type TileStyle } from '../fx/stageArt';

const TAU = Math.PI * 2;
const BAKE_FRAMES = 8;
const BAKE_SCALE = 1.5;
const PICKUP_SCALE = 2;
const DECAL_TILE = 256;
const GLYPH_CACHE_CAP = 512;
const FONT_STACK = `'Cinzel', 'Cormorant Garamond', 'Noto Serif TC', 'Noto Serif JP', Georgia, serif`;

const hexColorCache = new Map<string, number>();

/** Parse CSS hex/rgb/rgba color strings into 24-bit integer 0xRRGGBB (cached). */
export function parseHexColor(color: string | undefined, fallback = 0xffffff): number {
  if (!color) return fallback;
  const hit = hexColorCache.get(color);
  if (hit !== undefined) return hit;

  let result = fallback;
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    const parsed = parseInt(hex.slice(0, 6), 16);
    if (!Number.isNaN(parsed)) result = parsed & 0xffffff;
  } else if (trimmed.startsWith('rgb')) {
    const start = trimmed.indexOf('(');
    const end = trimmed.indexOf(')');
    if (start >= 0 && end > start) {
      const parts = trimmed.slice(start + 1, end).split(',');
      if (parts.length >= 3) {
        const r = Math.max(0, Math.min(255, parseInt(parts[0], 10) || 0));
        const g = Math.max(0, Math.min(255, parseInt(parts[1], 10) || 0));
        const b = Math.max(0, Math.min(255, parseInt(parts[2], 10) || 0));
        result = (r << 16) | (g << 8) | b;
      }
    }
  }

  if (hexColorCache.size > 512) hexColorCache.clear();
  hexColorCache.set(color, result);
  return result;
}

export interface BakedEnemyTexture {
  texture: Texture;
  flashTexture: Texture;
  /** World half-extent including outline padding */
  ext: number;
  rq: number;
}

export interface BakedPlayerTexture {
  texture: Texture;
  flashTexture: Texture;
  /** World draw width/height of the outlined canvas */
  outW: number;
  outH: number;
  /** World draw width/height of the raw silhouette canvas */
  rawW: number;
  rawH: number;
  /** World-space outline padding (px) */
  padS: number;
  isDir8: boolean;
}

export interface BakedPropTexture {
  texture: Texture;
  flashTexture: Texture;
  w: number;
  h: number;
}

export interface BakedProjTexture {
  texture: Texture;
  w: number;
  h: number;
}

export interface BakedGlyphTexture {
  texture: Texture;
  w: number;
  h: number;
}

export type LandmarkKind = 'pillar' | 'lantern' | 'torch_pillar' | 'arch' | 'statue' | 'bench' | 'mosaic';

export const LANDMARK_KINDS: readonly LandmarkKind[] = [
  'pillar',
  'lantern',
  'torch_pillar',
  'arch',
  'statue',
  'bench',
  'mosaic',
];

export interface BakedLandmarkTexture {
  texture: Texture;
  w: number;
  h: number;
  shadowOffsetY: number;
  shadowW: number;
  shadowH: number;
  glowTint: number;
  glowOffsetY: number;
  glowRadius: number;
  hasGlow: boolean;
  alpha: number;
}

interface LandmarkPalette {
  baseDark: string;
  baseMid: string;
  baseLight: string;
  trim: string;
  trimBright: string;
  accent: string;
  glowCore: string;
  glowMid: string;
  glowTint: number;
}

const LANDMARK_PALETTES: Record<StageTheme['tileStyle'], LandmarkPalette> = {
  cathedral: {
    baseDark: '#231c30',
    baseMid: '#3a304d',
    baseLight: '#5a4d70',
    trim: '#c9a65d',
    trimBright: '#f7dfa4',
    accent: '#a78bfa',
    glowCore: '#fffbeb',
    glowMid: '#fbbf24',
    glowTint: 0xfbbf24,
  },
  circuit: {
    baseDark: '#0f172a',
    baseMid: '#1e2942',
    baseLight: '#33486e',
    trim: '#38bdf8',
    trimBright: '#bae6fd',
    accent: '#f472b6',
    glowCore: '#f0f9ff',
    glowMid: '#22d3ee',
    glowTint: 0x38bdf8,
  },
  abyss: {
    baseDark: '#0d222d',
    baseMid: '#1a3b4a',
    baseLight: '#2f5e70',
    trim: '#2dd4bf',
    trimBright: '#a7f3d0',
    accent: '#fb7185',
    glowCore: '#ecfdf5',
    glowMid: '#2dd4bf',
    glowTint: 0x2dd4bf,
  },
  lunar: {
    baseDark: '#1f1e35',
    baseMid: '#373558',
    baseLight: '#5e5b88',
    trim: '#cbd5e1',
    trimBright: '#fef08a',
    accent: '#c4b5fd',
    glowCore: '#fffbeb',
    glowMid: '#e9d5ff',
    glowTint: 0xfde68a,
  },
  throne: {
    baseDark: '#2a1d32',
    baseMid: '#4c3852',
    baseLight: '#7b6282',
    trim: '#e6b85c',
    trimBright: '#fef08a',
    accent: '#f43f5e',
    glowCore: '#fffbeb',
    glowMid: '#fb923c',
    glowTint: 0xfbbf24,
  },
  rift: {
    baseDark: '#160d26',
    baseMid: '#2c1b47',
    baseLight: '#543582',
    trim: '#c084fc',
    trimBright: '#f5d0fe',
    accent: '#38bdf8',
    glowCore: '#faf5ff',
    glowMid: '#e879f9',
    glowTint: 0xc084fc,
  },
};

interface BossSheetEntry {
  sheet: string;
  cols?: number;
  rows?: number;
  frameWidth?: number;
  frameHeight?: number;
  fps?: number;
  /** Native horizontal facing of artwork: 1 = facing right (default), -1 = facing left (e.g. nux). */
  nativeFacing?: 1 | -1;
}

interface BossManifestShape {
  bosses?: Record<string, BossSheetEntry>;
}

interface BossAnimSheetCache {
  moveFrames: Texture[];
  attackFrames: Texture[];
  fps: number;
}

interface FanMascotSheetEntry {
  sheet: string;
  cols?: number;
  rows?: number;
  frameWidth?: number;
  frameHeight?: number;
  fps?: number;
  defaultFacing?: 'right' | 'left';
}

interface FanMascotManifestShape {
  enemies?: Record<string, FanMascotSheetEntry>;
}

interface FanMascotAnimSheetCache {
  frames: Texture[];
  flashFrames: Texture[];
  fps: number;
  nativeFacing: 1 | -1;
}

const FAN_MASCOT_BY_ARCHETYPE: Record<string, readonly string[]> = {
  glitch_wisp: ['roach_fan', 'skull_imp'],
  shadow_bat: ['dragoon_chick', 'cyber_shiba'],
  syntax_slime: ['glitch_slime', 'acorn_sprite'],
  clockwork_knight: ['safety_cultist', 'mini_gorilla'],
  neon_drone: ['gpu_cloud_gremlin', 'juicer_box'],
  abyssal_jelly: ['gold_case_mimic', 'glitch_slime'],
  void_seraph: ['juicer_box', 'safety_cultist'],
  lunar_golem: ['burger_mimic', 'mini_gorilla'],
};

interface VfxManifestShape {
  textures?: Record<string, string | boolean>;
  sprites?: Record<string, string | boolean>;
  files?: Record<string, string | boolean>;
}

export type VfxTextureKey =
  | 'aura_starlight_circle'
  | 'aura_frost_nova'
  | 'aura_crimson_storm'
  | 'proj_star_orb'
  | 'proj_arcane_blade'
  | 'proj_cyber_bolt'
  | 'proj_lotus_petal'
  | 'proj_whale_wave';

export const VFX_TEXTURE_KEYS: readonly VfxTextureKey[] = [
  'aura_starlight_circle',
  'aura_frost_nova',
  'aura_crimson_storm',
  'proj_star_orb',
  'proj_arcane_blade',
  'proj_cyber_bolt',
  'proj_lotus_petal',
  'proj_whale_wave',
];

function isFusionGlowPalette(color?: string, accent?: string): boolean {
  const check = (c?: string): boolean => {
    if (!c) return false;
    const lc = c.trim().toLowerCase();
    return (
      lc === '#fde68a' ||
      lc === '#fbbf24' ||
      lc === '#fef08a' ||
      lc === '#ffd700' ||
      lc === '#f43f5e' ||
      lc === '#fb7185' ||
      lc === '#fda4af' ||
      lc === '#ec4899' ||
      lc === '#f472b6' ||
      lc === '#e879f9' ||
      lc === '#ff6ec7' ||
      lc === '#f59e0b'
    );
  };
  return check(color) && check(accent);
}

const GEM_STYLE: Record<'xp_small' | 'xp_mid' | 'xp_large', { main: string; core: string; sz: number }> = {
  xp_small: { main: '#6fb3d9', core: '#e0f2fe', sz: 6.5 },
  xp_mid: { main: '#66c29a', core: '#d1fae5', sz: 8.5 },
  xp_large: { main: '#e8b54d', core: '#fef9c3', sz: 11 },
};

const DIR8_DRAW_H = 86;
const LEGACY_DRAW_H = 72;

export class PixiTextureBank {
  private readonly ownedTextures = new Set<Texture>();
  private readonly ownedSources = new Set<CanvasSource | ImageSource>();

  // Core utility textures (white-based for GPU tinting)
  readonly whiteGlow64: Texture;
  readonly whiteSoftCircle64: Texture;
  readonly whiteSpark16: Texture;
  readonly whiteBeam: Texture;
  readonly contactShadow: Texture;
  readonly vignetteTex: Texture;
  readonly dangerVignetteTex: Texture;
  readonly visionMaskTex: Texture;
  readonly godRayTex: Texture;
  readonly vortexTex: Texture;
  readonly runeRingTex: Texture;
  readonly fallbackPlayerTex: Texture;
  readonly fallbackEnemyTex: Texture;
  readonly merchantBadgeTex: Texture;

  // Stage & arena images (loaded asynchronously)
  private readonly stageImages = new Map<TileStyle, HTMLImageElement>();
  private readonly stageTextures = new Map<TileStyle, Texture>();
  private readonly fogImg: HTMLImageElement;
  private fogTexture: Texture | null = null;
  private readonly decalImg: HTMLImageElement;
  private decalTextures: Texture[] | null = null;
  private readonly torchPillarImg: HTMLImageElement;
  private readonly magicBrazierImg: HTMLImageElement;
  private readonly evoHeroImages = new Map<string, HTMLImageElement>();

  // Entity caches
  private readonly playerCache = new Map<string, BakedPlayerTexture>();
  private readonly enemyCache = new Map<string, BakedEnemyTexture>();
  private readonly bossCache = new Map<string, BakedEnemyTexture>();
  private readonly landmarkCache = new Map<string, BakedLandmarkTexture>();
  private readonly roleCache = new Map<string, BakedPropTexture>();
  private readonly propCache = new Map<PropKind, BakedPropTexture>();
  private readonly pickupCache = new Map<string, { texture: Texture; w: number; h: number }>();
  private readonly projCache = new Map<string, BakedProjTexture>();
  private readonly enemyBulletCache = new Map<string, Texture>();
  private readonly orbitalCache = new Map<string, Texture>();
  private readonly glyphCache = new Map<string, BakedGlyphTexture>();
  private readonly nameTagCache = new Map<string, { texture: Texture; w: number; h: number }>();

  // Humanoid 4x2 animated Boss sprite sheet manifest + GPU frame cache (0 failed network requests, ZERO circular badges!)
  private bossManifestState: 'idle' | 'loading' | 'ready' = 'idle';
  private readonly bossSheetConfigs = new Map<
    string,
    { url: string; cols: number; rows: number; fps: number; nativeFacing: 1 | -1 }
  >();
  private readonly customBossImages = new Map<string, HTMLImageElement | 'missing'>();
  private readonly customBossSheets = new Map<string, BossAnimSheetCache>();
  private readonly customBossTextures = new Map<string, Texture>();
  private readonly customBossFlashTextures = new Map<string, Texture>();

  // Fan Mascot 4x1 animated regular mob sprite sheet manifest + GPU frame cache
  private fanMascotManifestState: 'idle' | 'loading' | 'ready' = 'idle';
  private readonly fanMascotConfigs = new Map<
    string,
    { url: string; cols: number; rows: number; fps: number; nativeFacing: 1 | -1 }
  >();
  private readonly fanMascotImages = new Map<string, HTMLImageElement | 'missing'>();
  private readonly fanMascotSheets = new Map<string, FanMascotAnimSheetCache>();

  // Optional custom event sprite manifest + lazy GPU upload cache (0 failed network requests!)
  private eventManifestState: 'idle' | 'loading' | 'ready' = 'idle';
  private readonly eventManifestUrls = new Map<string, string>();
  private readonly customEventImages = new Map<string, HTMLImageElement | 'missing'>();
  private readonly customEventTextures = new Map<string, Texture>();

  // Optional custom RGBA VFX sprite manifest + lazy GPU upload cache (0 failed network requests!)
  private vfxManifestState: 'idle' | 'loading' | 'ready' = 'idle';
  private readonly vfxManifestUrls = new Map<string, string>();
  private readonly customVfxImages = new Map<string, HTMLImageElement | 'missing'>();
  private readonly customVfxTextures = new Map<string, Texture>();

  private santaJensenFallback: { texture: Texture; w: number; h: number } | null = null;
  // Double-buffered deferred destruction queue for evicted glyph textures
  private pendingDestroyA: Texture[] = [];
  private pendingDestroyB: Texture[] = [];
  private probeCtx: CanvasRenderingContext2D | null = null;
  private destroyed = false;

  constructor(private readonly baseUrl: string, initialStyle: TileStyle) {
    this.whiteGlow64 = this.fromCanvas(this.buildRadialGlow(64, 0.12));
    this.whiteSoftCircle64 = this.fromCanvas(this.buildRadialGlow(64, 0.36));
    this.whiteSpark16 = this.fromCanvas(this.buildSparkTexture(16));
    this.whiteBeam = this.fromCanvas(this.buildWhiteBeam());
    this.contactShadow = this.fromCanvas(getShadowSprite());
    this.vignetteTex = this.fromCanvas(this.buildVignette(256, 6, 3, 12, 0.42, 0.88));
    this.dangerVignetteTex = this.fromCanvas(this.buildVignette(256, 150, 12, 36, 0.5, 1.0));
    this.visionMaskTex = this.fromCanvas(this.buildVisionMask(256));
    this.godRayTex = this.fromCanvas(this.buildGodRay());
    this.vortexTex = this.fromCanvas(this.buildVortexTexture(256));
    this.runeRingTex = this.fromCanvas(this.buildRuneRingTexture(256));
    this.fallbackPlayerTex = this.fromCanvas(this.buildFallbackPlayer());
    this.fallbackEnemyTex = this.fromCanvas(this.buildFallbackEnemy());
    this.merchantBadgeTex = this.fromCanvas(this.buildMerchantBadge());

    this.fogImg = this.loadImg(`${baseUrl}arena/fog_256.png`);
    this.decalImg = this.loadImg(`${baseUrl}arena/decals_atlas.png`);
    this.torchPillarImg = this.loadImg(`${baseUrl}assets/props/prop_torch_pillar.png`);
    this.magicBrazierImg = this.loadImg(`${baseUrl}assets/props/prop_magic_brazier.png`);
    this.preloadStageTile(initialStyle);
    this.ensureBossManifest();
    this.ensureEventManifest();
    this.ensureVfxManifest();
  }

  private loadImg(src: string): HTMLImageElement {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    return img;
  }

  private fromCanvas(canvas: HTMLCanvasElement, repeat = false): Texture {
    const source = new CanvasSource({
      resource: canvas,
      addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    });
    const tex = new Texture({ source });
    this.ownedSources.add(source);
    this.ownedTextures.add(tex);
    return tex;
  }

  private fromImage(img: HTMLImageElement, repeat = false): Texture {
    const source = new ImageSource({
      resource: img,
      addressMode: repeat ? 'repeat' : 'clamp-to-edge',
    });
    const tex = new Texture({ source });
    this.ownedSources.add(source);
    this.ownedTextures.add(tex);
    return tex;
  }

  preloadStageTile(style: TileStyle): void {
    if (this.stageImages.has(style)) return;
    const art = STAGE_ART[style];
    this.stageImages.set(style, this.loadImg(`${this.baseUrl}arena/${art.tile}`));
  }

  getStageTileTexture(style: TileStyle): Texture | null {
    const cached = this.stageTextures.get(style);
    if (cached) return cached;
    this.preloadStageTile(style);
    const img = this.stageImages.get(style);
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    const tex = this.fromImage(img, true);
    this.stageTextures.set(style, tex);
    return tex;
  }

  getFogTexture(): Texture | null {
    if (this.fogTexture) return this.fogTexture;
    if (!this.fogImg.complete || this.fogImg.naturalWidth === 0) return null;
    this.fogTexture = this.fromImage(this.fogImg, true);
    return this.fogTexture;
  }

  getDecalTexture(cell: number): Texture | null {
    if (!this.decalTextures) {
      if (!this.decalImg.complete || this.decalImg.naturalWidth === 0) return null;
      const source = new ImageSource({ resource: this.decalImg });
      this.ownedSources.add(source);
      const list: Texture[] = [];
      for (let i = 0; i < 8; i++) {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const frame = new Rectangle(col * DECAL_TILE, row * DECAL_TILE, DECAL_TILE, DECAL_TILE);
        const tex = new Texture({ source, frame });
        this.ownedTextures.add(tex);
        list.push(tex);
      }
      this.decalTextures = list;
    }
    return this.decalTextures[cell & 7] ?? null;
  }

  // ------------------------------------------------------------------ Player
  getPlayerTextures(
    p: PlayerRenderState,
    dir: Dir8,
    walkFrame = 0,
  ): BakedPlayerTexture | null {
    // 3-Stage 8-Direction 4-Frame Animated Evolution Spritesheets (supports equipped Skin override!)
    const evoStage = p.evolutionStage ?? 0;
    const frameCol = ((Math.floor(walkFrame) % 4) + 4) % 4;
    const evoSheet = getEvoSpriteSheetImage(p.character.id, evoStage, p.skinId);
    if (isEvoSpriteSheetReady(evoSheet)) {
      const evoKey = `evo8|${p.character.id}|${p.skinId ?? ''}|${evoStage}|${dir}|${frameCol}`;
      const evoHit = this.playerCache.get(evoKey);
      if (evoHit) return evoHit;

      const cellCanvas = sliceEvoSheetFrame(evoSheet, dir, frameCol);
      const drawH = DIR8_DRAW_H;
      const drawW = drawH * (cellCanvas.width / Math.max(1, cellCanvas.height));
      const srcPerScreen = cellCanvas.height / drawH;
      const { canvas: outlined, pad } = getOutlined(cellCanvas, 1.4 * srcPerScreen, OUTLINE_COLOR);
      const sil = getSilhouette(cellCanvas, '#ffffff');
      const padS = pad / srcPerScreen;
      const entry: BakedPlayerTexture = {
        texture: this.fromCanvas(outlined),
        flashTexture: this.fromCanvas(sil),
        outW: drawW + padS * 2,
        outH: drawH + padS * 2,
        rawW: drawW,
        rawH: drawH,
        padS,
        isDir8: true,
      };
      this.playerCache.set(evoKey, entry);
      return entry;
    }

    // Fallback: existing 8-direction per-file sprites (`sprites/<id>/<dir>.webp`) so evolved heroes NEVER freeze to 1 direction!
    const dirImg = getSprite8Image(p.character.id, dir);
    if (isSprite8Ready(dirImg)) {
      const key = `dir8|${p.character.id}|${dir}`;
      const hit = this.playerCache.get(key);
      if (hit) return hit;

      const drawH = DIR8_DRAW_H;
      const drawW = drawH * (dirImg.naturalWidth / dirImg.naturalHeight);
      const srcPerScreen = dirImg.naturalHeight / drawH;
      const { canvas: outlined, pad } = getOutlined(dirImg, 1.5 * srcPerScreen, OUTLINE_COLOR);
      const sil = getSilhouette(dirImg, '#ffffff');
      const padS = pad / srcPerScreen;

      const entry: BakedPlayerTexture = {
        texture: this.fromCanvas(outlined),
        flashTexture: this.fromCanvas(sil),
        outW: drawW + padS * 2,
        outH: drawH + padS * 2,
        rawW: drawW,
        rawH: drawH,
        padS,
        isDir8: true,
      };
      this.playerCache.set(key, entry);
      return entry;
    }

    const legacy = p.sprite;
    if (p.spriteLoaded && legacy && legacy.naturalWidth > 0) {
      const key = `legacy|${p.character.id}`;
      const hit = this.playerCache.get(key);
      if (hit) return hit;

      const drawH = LEGACY_DRAW_H;
      const drawW = drawH * (legacy.naturalWidth / legacy.naturalHeight);
      const srcPerScreen = legacy.naturalHeight / drawH;
      const { canvas: outlined, pad } = getOutlined(legacy, 1.5 * srcPerScreen, OUTLINE_COLOR);
      const sil = getSilhouette(legacy, '#ffffff');
      const padS = pad / srcPerScreen;

      const entry: BakedPlayerTexture = {
        texture: this.fromCanvas(outlined),
        flashTexture: this.fromCanvas(sil),
        outW: drawW + padS * 2,
        outH: drawH + padS * 2,
        rawW: drawW,
        rawH: drawH,
        padS,
        isDir8: false,
      };
      this.playerCache.set(key, entry);
      return entry;
    }

    return null;
  }

  // ------------------------------------------------------------------ Enemies
  getEnemyTexture(arch: EnemyArchetypeDef, rq: number, frame: number): BakedEnemyTexture {
    const f = ((frame % BAKE_FRAMES) + BAKE_FRAMES) % BAKE_FRAMES;
    const key = `${arch.id}|${rq}|${f}`;
    const hit = this.enemyCache.get(key);
    if (hit && !hit.texture.destroyed && !hit.flashTexture.destroyed) return hit;
    if (hit) this.enemyCache.delete(key);

    const half = Math.ceil(rq * 1.65) + 4;
    const S = BAKE_SCALE;
    const c = makeCanvas(half * 2 * S, half * 2 * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.translate(half, half);
    drawEnemyBody(g, arch.shape, rq, arch.color, arch.coreColor, (f / BAKE_FRAMES) * TAU);
    const { canvas: outlined, pad } = getOutlined(c, 1.6 * S, OUTLINE_COLOR);
    const sil = getSilhouette(outlined, '#ffffff');

    const entry: BakedEnemyTexture = {
      texture: this.fromCanvas(outlined),
      flashTexture: this.fromCanvas(sil),
      ext: half + pad / S,
      rq,
    };
    this.enemyCache.set(key, entry);
    return entry;
  }

  // ------------------------------------------------------------------ Humanoid 4x2 Animated Boss Sheets
  private ensureBossManifest(): void {
    if (this.bossManifestState !== 'idle') return;
    this.bossManifestState = 'loading';
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      this.bossManifestState = 'ready';
      return;
    }

    const manifestUrl = `${this.baseUrl}assets/sprites/bosses/manifest.json`;
    try {
      void fetch(manifestUrl, { cache: 'no-cache' })
        .then(async (res) => {
          if (!res.ok || this.destroyed) return;
          const contentType = res.headers.get('content-type') ?? '';
          const text = await res.text();
          // Guard against SPA HTML fallbacks returning 200 OK
          if (!contentType.includes('json') && !text.trim().startsWith('{')) return;
          const parsed = JSON.parse(text) as BossManifestShape;
          const bosses = parsed?.bosses;
          if (bosses && typeof bosses === 'object') {
            for (const [key, cfg] of Object.entries(bosses)) {
              if (!key || !cfg || typeof cfg.sheet !== 'string') continue;
              const raw = cfg.sheet.trim().replace(/^\.\//, '');
              const url =
                raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')
                  ? raw
                  : `${this.baseUrl}${raw}`;
              this.bossSheetConfigs.set(key, {
                url,
                cols: Math.max(1, Math.floor(cfg.cols ?? 4)),
                rows: Math.max(1, Math.floor(cfg.rows ?? 2)),
                fps: Math.max(2, Math.min(24, Number(cfg.fps ?? 8))),
                nativeFacing: cfg.nativeFacing === -1 ? -1 : 1,
              });
            }
          }
        })
        .catch(() => {
          // Silently ignore network/parse errors; animated humanoid fallback remains active
        })
        .finally(() => {
          this.bossManifestState = 'ready';
        });
    } catch {
      this.bossManifestState = 'ready';
    }
  }

  /**
   * Lazily slices a 4x2 humanoid animated Boss sprite sheet into Row 0 (move/idle)
   * and Row 1 (attack) PixiJS sub-textures. Zero 404s for unlisted bosses.
   */
  getCustomBossAnimFrame(
    spriteKey: string,
    attacking: boolean,
    timeSec: number,
    phaseOffset = 0,
  ): Texture | null {
    if (!spriteKey || this.destroyed) return null;
    this.ensureBossManifest();

    let sheet = this.customBossSheets.get(spriteKey);
    if (!sheet) {
      const cfg = this.bossSheetConfigs.get(spriteKey);
      if (!cfg) return null;

      const existing = this.customBossImages.get(spriteKey);
      if (existing === 'missing') return null;

      if (!existing) {
        const img = new Image();
        img.decoding = 'async';
        img.onerror = () => {
          this.customBossImages.set(spriteKey, 'missing');
        };
        img.src = cfg.url;
        this.customBossImages.set(spriteKey, img);
        return null;
      }

      if (!existing.complete || existing.naturalWidth === 0 || existing.naturalHeight === 0) {
        return null;
      }

      const source = new ImageSource({
        resource: existing,
        scaleMode: 'linear',
        autoGenerateMipmaps: false,
      });
      this.ownedSources.add(source);

      const cols = cfg.cols;
      const rows = cfg.rows;
      const fw = Math.floor(existing.naturalWidth / cols);
      const fh = Math.floor(existing.naturalHeight / rows);
      if (fw <= 0 || fh <= 0) return null;

      const moveFrames: Texture[] = [];
      const attackFrames: Texture[] = [];
      for (let c = 0; c < cols; c += 1) {
        const mt = new Texture({ source, frame: new Rectangle(c * fw, 0, fw, fh) });
        this.ownedTextures.add(mt);
        moveFrames.push(mt);
      }
      if (rows >= 2) {
        for (let c = 0; c < cols; c += 1) {
          const at = new Texture({ source, frame: new Rectangle(c * fw, fh, fw, fh) });
          this.ownedTextures.add(at);
          attackFrames.push(at);
        }
      }
      sheet = {
        moveFrames,
        attackFrames: attackFrames.length > 0 ? attackFrames : moveFrames,
        fps: cfg.fps,
      };
      this.customBossSheets.set(spriteKey, sheet);
      if (moveFrames[0]) this.customBossTextures.set(spriteKey, moveFrames[0]);
    }

    const frames = attacking ? sheet.attackFrames : sheet.moveFrames;
    if (frames.length === 0) return null;
    const idx = Math.floor(Math.max(0, timeSec * sheet.fps + phaseOffset)) % frames.length;
    const tex = frames[idx];
    return tex && !tex.destroyed ? tex : null;
  }

  /** Returns artwork's native facing (+1 = faces right, -1 = faces left) so horizontal flip always matches movement. */
  getCustomBossNativeFacing(spriteKey: string): 1 | -1 {
    const cfg = this.bossSheetConfigs.get(spriteKey);
    if (cfg) return cfg.nativeFacing;
    return spriteKey === 'nux' ? -1 : 1;
  }

  /** Backward-compatible accessor returning frame 0 of the loaded humanoid boss sheet. */
  getCustomBossTexture(spriteKey: string): Texture | null {
    return this.getCustomBossAnimFrame(spriteKey, false, 0, 0);
  }

  /** Optional pure-white silhouette flash texture for loaded custom boss sprites. */
  getCustomBossFlashTexture(spriteKey: string): Texture | null {
    if (!spriteKey || this.destroyed) return null;
    const cached = this.customBossFlashTextures.get(spriteKey);
    if (cached) {
      if (!cached.destroyed) return cached;
      this.customBossFlashTextures.delete(spriteKey);
    }
    const img = this.customBossImages.get(spriteKey);
    if (!img || img === 'missing' || !img.complete || img.naturalWidth === 0) return null;
    const sil = getSilhouette(img, '#ffffff');
    const tex = this.fromCanvas(sil, false);
    this.customBossFlashTextures.set(spriteKey, tex);
    return tex;
  }

  // ------------------------------------------------------------------ Fan Mascot 4x1 Animated Regular Mob Sheets
  private ensureFanMascotManifest(): void {
    if (this.fanMascotManifestState !== 'idle') return;
    this.fanMascotManifestState = 'loading';
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      this.fanMascotManifestState = 'ready';
      return;
    }

    const manifestUrl = `${this.baseUrl}assets/enemies/fan_mascots/manifest.json`;
    try {
      void fetch(manifestUrl, { cache: 'no-cache' })
        .then(async (res) => {
          if (!res.ok || this.destroyed) return;
          const contentType = res.headers.get('content-type') ?? '';
          const text = await res.text();
          if (!contentType.includes('json') && !text.trim().startsWith('{')) return;
          const parsed = JSON.parse(text) as FanMascotManifestShape;
          const enemies = parsed?.enemies;
          if (!enemies || typeof enemies !== 'object') return;
          for (const [key, cfg] of Object.entries(enemies)) {
            if (!key || !cfg || typeof cfg.sheet !== 'string') continue;
            const raw = cfg.sheet.trim().replace(/^\.\//, '');
            const url =
              raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')
                ? raw
                : `${this.baseUrl}${raw}`;
            this.fanMascotConfigs.set(key, {
              url,
              cols: Math.max(1, Math.floor(cfg.cols ?? 4)),
              rows: Math.max(1, Math.floor(cfg.rows ?? 1)),
              fps: Math.max(2, Math.min(24, Number(cfg.fps ?? 8))),
              nativeFacing: cfg.defaultFacing === 'left' ? -1 : 1,
            });
          }
        })
        .catch(() => {
          // Silently ignore network/parse errors; procedural mob fallback remains active
        })
        .finally(() => {
          this.fanMascotManifestState = 'ready';
        });
    } catch {
      this.fanMascotManifestState = 'ready';
    }
  }

  /**
   * Returns a sliced 4-frame animated Fan Mascot texture (or matching white hit-flash frame)
   * for regular horde enemies, deterministically selecting across all 12 Fan Mascots.
   */
  getFanMascotAnimFrame(
    archetypeId: string,
    entityId: number,
    timeSec: number,
    phaseOffset = 0,
    hitFlash = false,
  ): { texture: Texture; nativeFacing: 1 | -1 } | null {
    if (!archetypeId || this.destroyed) return null;
    this.ensureFanMascotManifest();

    const candidates = FAN_MASCOT_BY_ARCHETYPE[archetypeId];
    if (!candidates || candidates.length === 0) return null;
    const mascotKey = candidates[Math.abs(Math.trunc(entityId)) % candidates.length];

    let sheet = this.fanMascotSheets.get(mascotKey);
    if (!sheet) {
      const cfg = this.fanMascotConfigs.get(mascotKey);
      if (!cfg) return null;

      const existing = this.fanMascotImages.get(mascotKey);
      if (existing === 'missing') return null;

      if (!existing) {
        const img = new Image();
        img.decoding = 'async';
        img.onerror = () => {
          this.fanMascotImages.set(mascotKey, 'missing');
        };
        img.src = cfg.url;
        this.fanMascotImages.set(mascotKey, img);
        return null;
      }

      if (!existing.complete || existing.naturalWidth === 0 || existing.naturalHeight === 0) {
        return null;
      }

      const source = new ImageSource({
        resource: existing,
        scaleMode: 'linear',
        autoGenerateMipmaps: false,
      });
      this.ownedSources.add(source);

      const silCanvas = getSilhouette(existing, '#ffffff');
      const flashSource = new CanvasSource({
        resource: silCanvas,
        scaleMode: 'linear',
        autoGenerateMipmaps: false,
      });
      this.ownedSources.add(flashSource);

      const cols = cfg.cols;
      const fw = Math.floor(existing.naturalWidth / cols);
      const fh = Math.floor(existing.naturalHeight / Math.max(1, cfg.rows));
      if (fw <= 0 || fh <= 0) return null;

      const frames: Texture[] = [];
      const flashFrames: Texture[] = [];
      for (let c = 0; c < cols; c += 1) {
        const rect = new Rectangle(c * fw, 0, fw, fh);
        const ft = new Texture({ source, frame: rect });
        const flt = new Texture({ source: flashSource, frame: rect });
        this.ownedTextures.add(ft);
        this.ownedTextures.add(flt);
        frames.push(ft);
        flashFrames.push(flt);
      }

      sheet = {
        frames,
        flashFrames,
        fps: cfg.fps,
        nativeFacing: cfg.nativeFacing,
      };
      this.fanMascotSheets.set(mascotKey, sheet);
    }

    const list = hitFlash ? sheet.flashFrames : sheet.frames;
    if (list.length === 0) return null;
    const idx = Math.floor(Math.max(0, timeSec * sheet.fps + phaseOffset)) % list.length;
    const tex = list[idx];
    if (!tex || tex.destroyed) return null;
    return { texture: tex, nativeFacing: sheet.nativeFacing };
  }

  // ------------------------------------------------------------------ Custom Event Sprites (Santa Jensen & RTX 4090Ti)
  private ensureEventManifest(): void {
    if (this.eventManifestState !== 'idle') return;
    this.eventManifestState = 'loading';
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      this.eventManifestState = 'ready';
      return;
    }

    const manifestUrl = `${this.baseUrl}sprites/events/manifest.json`;
    try {
      void fetch(manifestUrl, { cache: 'no-cache' })
        .then(async (res) => {
          if (!res.ok || this.destroyed) return;
          const contentType = res.headers.get('content-type') ?? '';
          const text = await res.text();
          if (!contentType.includes('json') && !text.trim().startsWith('{')) return;
          const parsed = JSON.parse(text) as { sprites?: Record<string, boolean | string> };
          const sprites = parsed?.sprites;
          if (sprites && typeof sprites === 'object') {
            for (const [rawKey, val] of Object.entries(sprites)) {
              if (!rawKey) continue;
              const canonicalKey = rawKey.replace(/-/g, '_');
              let url: string | null = null;
              if (val === true) {
                const fileStem = rawKey.replace(/_/g, '-');
                url = `${this.baseUrl}sprites/events/${fileStem}.webp`;
              } else if (typeof val === 'string' && val.trim().length > 0) {
                const raw = val.trim();
                url =
                  raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')
                    ? raw
                    : raw.startsWith('sprites/')
                      ? `${this.baseUrl}${raw}`
                      : `${this.baseUrl}sprites/events/${raw}`;
              }
              if (url) {
                this.eventManifestUrls.set(rawKey, url);
                this.eventManifestUrls.set(canonicalKey, url);
              }
            }
          }
        })
        .catch(() => {
          // Silently ignore network/parse errors; procedural event sprites remain active
        })
        .finally(() => {
          this.eventManifestState = 'ready';
        });
    } catch {
      this.eventManifestState = 'ready';
    }
  }

  /**
   * Lazily returns a GPU Texture for a custom event sprite listed in
   * `public/sprites/events/manifest.json` (zero 404s when absent; instant hot-swap
   * once `santa-jensen.webp` / `rtx-4090ti.webp` are added to the manifest).
   */
  getCustomEventTexture(key: 'santa_jensen' | 'rtx_4090ti'): Texture | null {
    if (!key || this.destroyed) return null;
    this.ensureEventManifest();

    const cached = this.customEventTextures.get(key);
    if (cached) {
      if (!cached.destroyed) return cached;
      this.customEventTextures.delete(key);
    }

    const url = this.eventManifestUrls.get(key) ?? this.eventManifestUrls.get(key.replace(/_/g, '-'));
    if (!url) return null;

    const existing = this.customEventImages.get(key);
    if (existing === 'missing') return null;

    if (!existing) {
      const img = new Image();
      img.decoding = 'async';
      img.onerror = () => {
        this.customEventImages.set(key, 'missing');
      };
      img.src = url;
      this.customEventImages.set(key, img);
      return null;
    }

    if (!existing.complete) return null;
    if (existing.naturalWidth === 0 || existing.naturalHeight === 0) {
      this.customEventImages.set(key, 'missing');
      return null;
    }

    const tex = this.fromImage(existing, false);
    this.customEventTextures.set(key, tex);
    return tex;
  }

  // ------------------------------------------------------------------ Custom RGBA VFX Textures (Zero-404)
  private ensureVfxManifest(): void {
    if (this.vfxManifestState !== 'idle') return;
    this.vfxManifestState = 'loading';
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      this.vfxManifestState = 'ready';
      return;
    }

    const manifestUrl = `${this.baseUrl}vfx/vfx_manifest.json`;
    try {
      void fetch(manifestUrl, { cache: 'no-cache' })
        .then(async (res) => {
          if (!res.ok || this.destroyed) return;
          const contentType = res.headers.get('content-type') ?? '';
          const text = await res.text();
          // Guard against SPA HTML fallbacks returning 200 OK
          if (!contentType.includes('json') && !text.trim().startsWith('{')) return;
          const parsed = JSON.parse(text) as VfxManifestShape & Record<string, unknown>;
          const entries = parsed?.textures ?? parsed?.sprites ?? parsed?.files ?? parsed;
          if (!entries || typeof entries !== 'object') return;
          for (const [key, val] of Object.entries(entries)) {
            if (!key) continue;
            let url: string | null = null;
            if (val === true) {
              url = `${this.baseUrl}vfx/${key}.png`;
            } else if (typeof val === 'string' && val.trim().length > 0) {
              const raw = val.trim();
              url =
                raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')
                  ? raw
                  : raw.startsWith('vfx/')
                    ? `${this.baseUrl}${raw}`
                    : `${this.baseUrl}vfx/${raw}`;
            }
            if (url) {
              this.vfxManifestUrls.set(key, url);
              // Pre-warm listed RGBA VFX PNGs immediately so they light up with zero pop-in
              if (!this.destroyed && !this.customVfxImages.has(key)) {
                const img = new Image();
                img.decoding = 'async';
                img.onerror = () => {
                  this.customVfxImages.set(key, 'missing');
                };
                img.src = url;
                this.customVfxImages.set(key, img);
              }
            }
          }
        })
        .catch(() => {
          // Silently ignore missing manifest; outline-free procedural VFX fallbacks remain active
        })
        .finally(() => {
          this.vfxManifestState = 'ready';
        });
    } catch {
      this.vfxManifestState = 'ready';
    }
  }

  /**
   * Lazily returns a GPU Texture for an optional custom RGBA VFX sprite listed in
   * `public/vfx/vfx_manifest.json`. Never fires network requests for unlisted keys
   * (zero 404 console errors) and returns null while loading or absent.
   */
  getCustomVfxTexture(key: VfxTextureKey): Texture | null {
    if (!key || this.destroyed) return null;
    this.ensureVfxManifest();

    const cached = this.customVfxTextures.get(key);
    if (cached) {
      if (!cached.destroyed) return cached;
      this.customVfxTextures.delete(key);
    }

    const url = this.vfxManifestUrls.get(key);
    if (!url) return null;

    const existing = this.customVfxImages.get(key);
    if (existing === 'missing') return null;

    if (!existing) {
      const img = new Image();
      img.decoding = 'async';
      img.onerror = () => {
        this.customVfxImages.set(key, 'missing');
      };
      img.src = url;
      this.customVfxImages.set(key, img);
      return null;
    }

    if (!existing.complete) return null;
    if (existing.naturalWidth === 0 || existing.naturalHeight === 0) {
      this.customVfxImages.set(key, 'missing');
      return null;
    }

    const tex = this.fromImage(existing, false);
    this.customVfxTextures.set(key, tex);
    return tex;
  }

  /** Returns custom Santa Jensen texture when available, or crisp outlined procedural sleigh fallback. */
  getSantaJensenTexture(): { texture: Texture; w: number; h: number } {
    const custom = this.getCustomEventTexture('santa_jensen');
    if (custom && custom.width > 0 && custom.height > 0) {
      const h = 104;
      const w = Math.max(48, Math.round(h * (custom.width / custom.height)));
      return { texture: custom, w, h };
    }
    if (this.santaJensenFallback && !this.santaJensenFallback.texture.destroyed) {
      return this.santaJensenFallback;
    }
    const S = 2;
    const baseW = 132;
    const baseH = 98;
    const c = makeCanvas(baseW * S, baseH * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.translate(baseW * 0.5, baseH * 0.56);
    drawSantaJensenBody(g);
    const { canvas: outlined, pad } = getOutlined(c, 1.8 * S, OUTLINE_COLOR);
    const padLogical = pad / S;
    this.santaJensenFallback = {
      texture: this.fromCanvas(outlined),
      w: baseW + padLogical * 2,
      h: baseH + padLogical * 2,
    };
    return this.santaJensenFallback;
  }

  /**
   * Enhanced bespoke procedural boss texture cache. Each named character boss
   * (`giant_cockroach`, `asmongold`, `elon_musk`, `jensen_huang`,
   * `mark_zuckerberg`, `sam_altman`, `dario_amodei`) receives an unmistakable
   * stylized silhouette & emblem badge when no custom `.webp` is listed yet.
   */
  getBossTexture(
    arch: EnemyArchetypeDef,
    rq: number,
    frame: number,
    bossSpriteKey?: string
  ): BakedEnemyTexture {
    if (!bossSpriteKey) {
      return this.getEnemyTexture(arch, rq, frame);
    }
    const f = ((frame % BAKE_FRAMES) + BAKE_FRAMES) % BAKE_FRAMES;
    const key = `boss|${bossSpriteKey}|${arch.id}|${rq}|${f}`;
    const hit = this.bossCache.get(key);
    if (hit && !hit.texture.destroyed && !hit.flashTexture.destroyed) return hit;
    if (hit) this.bossCache.delete(key);

    const half = Math.ceil(rq * 1.95) + 6;
    const S = BAKE_SCALE;
    const c = makeCanvas(half * 2 * S, half * 2 * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.translate(half, half);
    this.drawNamedBossBody(g, bossSpriteKey, rq, arch.color, arch.coreColor, (f / BAKE_FRAMES) * TAU, arch.shape);

    const { canvas: outlined, pad } = getOutlined(c, 1.8 * S, OUTLINE_COLOR);
    const sil = getSilhouette(outlined, '#ffffff');
    const entry: BakedEnemyTexture = {
      texture: this.fromCanvas(outlined),
      flashTexture: this.fromCanvas(sil),
      ext: half + pad / S,
      rq,
    };
    this.bossCache.set(key, entry);
    return entry;
  }

  private drawNamedBossBody(
    g: CanvasRenderingContext2D,
    spriteKey: string,
    r: number,
    mainCol: string,
    coreCol: string,
    ph: number,
    fallbackShape: EnemyArchetypeDef['shape']
  ): void {
    const pulse = 1 + 0.04 * Math.sin(ph);
    const wobble = Math.sin(ph);

    // Animated full-body humanoid boss fallback (ZERO circular badges!) while any new 4x2 PNG sheet is pending
    if (
      spriteKey === 'nux' ||
      spriteKey === 'harambe' ||
      spriteKey === 'alana' ||
      spriteKey === 'leaflit' ||
      spriteKey === 'nero' ||
      spriteKey === 'dokibird' ||
      spriteKey === 'caseoh' ||
      spriteKey === 'ohnepixel' ||
      spriteKey === 'xqc'
    ) {
      const isTitan = spriteKey === 'caseoh' || spriteKey === 'ohnepixel' || spriteKey === 'xqc';
      const stride = Math.sin(ph) * r * 0.22;
      const armSwing = Math.cos(ph) * r * 0.24;
      const bob = Math.abs(Math.sin(ph)) * r * 0.08;
      g.save();
      g.translate(0, -bob);

      // Flowing mantle / cape behind humanoid body
      g.fillStyle = mainCol;
      g.beginPath();
      g.moveTo(-r * 0.42, -r * 0.25);
      g.lineTo(r * 0.42, -r * 0.25);
      g.lineTo(r * (0.68 + wobble * 0.08), r * 0.92);
      g.lineTo(-r * (0.68 - wobble * 0.08), r * 0.92);
      g.closePath();
      g.fill();

      // Striding boots / legs
      g.strokeStyle = '#181426';
      g.lineWidth = Math.max(3, r * 0.22);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-r * 0.22, r * 0.42);
      g.lineTo(-r * 0.28 + stride, r * 0.98);
      g.moveTo(r * 0.22, r * 0.42);
      g.lineTo(r * 0.28 - stride, r * 0.98);
      g.stroke();

      // Armored torso / hoodie
      const torsoW = isTitan && spriteKey === 'caseoh' ? r * 1.15 : r * 0.78;
      g.fillStyle = '#1e1b2e';
      g.strokeStyle = coreCol;
      g.lineWidth = Math.max(1.8, r * 0.07);
      g.beginPath();
      g.roundRect(-torsoW * 0.5, -r * 0.34, torsoW, r * 0.84, r * 0.2);
      g.fill();
      g.stroke();

      // Core crest emblem on chest
      g.fillStyle = coreCol;
      g.beginPath();
      g.moveTo(0, -r * 0.14);
      g.lineTo(r * 0.16, r * 0.08);
      g.lineTo(0, r * 0.28);
      g.lineTo(-r * 0.16, r * 0.08);
      g.closePath();
      g.fill();

      // Left & right arms + signature weapon silhouette
      g.strokeStyle = mainCol;
      g.lineWidth = Math.max(2.6, r * 0.16);
      g.beginPath();
      g.moveTo(-torsoW * 0.48, -r * 0.18);
      g.lineTo(-torsoW * 0.78, r * 0.22 + armSwing);
      g.moveTo(torsoW * 0.48, -r * 0.18);
      g.lineTo(torsoW * 0.82, r * 0.14 - armSwing);
      g.stroke();

      // Head + anime hair / crown (no circular portrait ring!)
      g.fillStyle = '#fde4cf';
      g.beginPath();
      g.arc(0, -r * 0.64, r * 0.34, 0, TAU);
      g.fill();

      g.fillStyle = mainCol;
      g.beginPath();
      g.arc(0, -r * 0.72, r * 0.38, Math.PI * 0.92, Math.PI * 2.08);
      g.closePath();
      g.fill();

      // Glowing eyes
      g.fillStyle = coreCol;
      g.beginPath();
      g.arc(-r * 0.11, -r * 0.62, r * 0.055, 0, TAU);
      g.arc(r * 0.11, -r * 0.62, r * 0.055, 0, TAU);
      g.fill();

      if (isTitan) {
        // Crown / halo spikes for Final Bosses (CaseOh / ohnePixel / xQc)
        g.strokeStyle = '#fde047';
        g.lineWidth = Math.max(2, r * 0.08);
        g.beginPath();
        g.moveTo(-r * 0.28, -r * 0.98);
        g.lineTo(-r * 0.18, -r * 1.24);
        g.lineTo(0, -r * 1.06);
        g.lineTo(r * 0.18, -r * 1.28);
        g.lineTo(r * 0.28, -r * 0.98);
        g.stroke();
      }
      g.restore();
      return;
    }

    if (spriteKey === 'giant_cockroach') {
      g.save();
      g.scale(pulse, pulse);

      // 6 twitching jointed chitin legs
      g.strokeStyle = '#3b1507';
      g.lineWidth = Math.max(2.2, r * 0.11);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      for (let side = -1; side <= 1; side += 2) {
        for (let l = 0; l < 3; l++) {
          const ly = (l - 1) * r * 0.48;
          const twitch = Math.sin(ph * 2 + l * 1.4 + side) * r * 0.12;
          g.beginPath();
          g.moveTo(side * r * 0.48, ly);
          g.lineTo(side * r * 1.05, ly - r * 0.18 + twitch);
          g.lineTo(side * r * 1.38, ly + r * 0.25 + twitch);
          g.stroke();
        }
      }

      // Twin long curved glossy antennae sweeping upward
      g.strokeStyle = '#9a3412';
      g.lineWidth = Math.max(1.8, r * 0.075);
      for (let side = -1; side <= 1; side += 2) {
        const sway = Math.sin(ph + side * 0.6) * r * 0.16;
        g.beginPath();
        g.moveTo(side * r * 0.24, -r * 0.82);
        g.quadraticCurveTo(side * r * 0.95 + sway, -r * 1.45, side * r * 1.42 + sway, -r * 1.08);
        g.stroke();
      }

      // Glossy segmented mahogany carapace
      const bodyGrad = g.createLinearGradient(0, -r * 1.05, 0, r * 1.15);
      bodyGrad.addColorStop(0, '#7c2d12');
      bodyGrad.addColorStop(0.5, '#451a03');
      bodyGrad.addColorStop(1, '#270e02');
      g.fillStyle = bodyGrad;
      g.strokeStyle = '#c2410c';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(0, r * 0.08, r * 0.78, r * 1.08, 0, 0, TAU);
      g.fill();
      g.stroke();

      // Thoracic shield plate (pronotum)
      g.fillStyle = '#5c2109';
      g.strokeStyle = '#fb923c';
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(0, -r * 0.56, r * 0.64, r * 0.42, 0, 0, TAU);
      g.fill();
      g.stroke();

      // Carapace segment ribs & glossy specular highlight
      g.strokeStyle = 'rgba(253, 186, 116, 0.35)';
      g.lineWidth = 1.4;
      for (let s = 0; s < 3; s++) {
        const sy = -r * 0.05 + s * r * 0.34;
        g.beginPath();
        g.arc(0, sy - r * 0.3, r * 0.62, Math.PI * 0.22, Math.PI * 0.78);
        g.stroke();
      }
      g.fillStyle = 'rgba(254, 243, 199, 0.28)';
      g.beginPath();
      g.ellipse(-r * 0.22, r * 0.05, r * 0.16, r * 0.52, -0.15, 0, TAU);
      g.fill();

      // Wing-case center seam
      g.strokeStyle = '#1c0a02';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(0, -r * 0.2);
      g.lineTo(0, r * 1.12);
      g.stroke();

      // Glowing toxic-amber compound eyes & mandibles
      g.fillStyle = '#a3e635';
      g.beginPath();
      g.ellipse(-r * 0.28, -r * 0.84, r * 0.14, r * 0.1, -0.35, 0, TAU);
      g.ellipse(r * 0.28, -r * 0.84, r * 0.14, r * 0.1, 0.35, 0, TAU);
      g.fill();
      g.fillStyle = '#fef08a';
      g.beginPath();
      g.arc(-r * 0.28, -r * 0.85, r * 0.05, 0, TAU);
      g.arc(r * 0.28, -r * 0.85, r * 0.05, 0, TAU);
      g.fill();
      g.restore();
      return;
    }

    if (spriteKey === 'jensen_huang') {
      g.save();
      g.scale(pulse, pulse);

      // Emerald compute-blade aura wings
      g.fillStyle = 'rgba(118, 185, 0, 0.28)';
      g.strokeStyle = '#4ade80';
      g.lineWidth = 1.8;
      for (let side = -1; side <= 1; side += 2) {
        g.beginPath();
        g.moveTo(side * r * 0.45, -r * 0.35);
        g.lineTo(side * r * 1.42, -r * 0.72 + wobble * 3);
        g.lineTo(side * r * 1.18, r * 0.2);
        g.lineTo(side * r * 0.5, r * 0.42);
        g.closePath();
        g.fill();
        g.stroke();
      }

      // Iconic black biker leather jacket broad-shouldered torso
      const jacketGrad = g.createLinearGradient(-r, -r, r, r);
      jacketGrad.addColorStop(0, '#27272a');
      jacketGrad.addColorStop(0.5, '#111115');
      jacketGrad.addColorStop(1, '#27272a');
      g.fillStyle = jacketGrad;
      g.strokeStyle = '#a1a1aa';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-r * 0.92, -r * 0.42);
      g.lineTo(-r * 0.42, -r * 0.92);
      g.lineTo(r * 0.42, -r * 0.92);
      g.lineTo(r * 0.92, -r * 0.42);
      g.lineTo(r * 0.72, r * 0.92);
      g.lineTo(-r * 0.72, r * 0.92);
      g.closePath();
      g.fill();
      g.stroke();

      // Popped leather jacket lapels & silver zipper
      g.fillStyle = '#3f3f46';
      g.strokeStyle = '#d4d4d8';
      g.lineWidth = 1.6;
      for (let side = -1; side <= 1; side += 2) {
        g.beginPath();
        g.moveTo(side * r * 0.14, -r * 0.78);
        g.lineTo(side * r * 0.68, -r * 0.64);
        g.lineTo(side * r * 0.46, -r * 0.14);
        g.lineTo(side * r * 0.1, -r * 0.38);
        g.closePath();
        g.fill();
        g.stroke();
      }
      // Center metallic zipper
      g.strokeStyle = '#e4e4e7';
      g.lineWidth = 1.6;
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(0, -r * 0.45);
      g.lineTo(0, r * 0.88);
      g.stroke();
      g.setLineDash([]);

      // Silver-white swept hair crest
      g.fillStyle = '#e4e4e7';
      g.strokeStyle = '#18181b';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(0, -r * 0.95, r * 0.42, Math.PI, 0);
      g.quadraticCurveTo(r * 0.35, -r * 0.72, 0, -r * 0.76);
      g.quadraticCurveTo(-r * 0.35, -r * 0.72, -r * 0.42, -r * 0.95);
      g.closePath();
      g.fill();
      g.stroke();

      // Glowing NVIDIA-emerald GPU Tensor Core die at chest
      const die = r * 0.44;
      g.fillStyle = '#052e16';
      g.strokeStyle = '#4ade80';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-die, -die * 0.35, die * 2, die * 1.45, 4);
      g.fill();
      g.stroke();

      // Gold GPU pins
      g.strokeStyle = '#fde047';
      g.lineWidth = 1.5;
      for (let p = -1; p <= 1; p++) {
        g.beginPath();
        g.moveTo(-die - 5, die * 0.38 + p * die * 0.38);
        g.lineTo(-die, die * 0.38 + p * die * 0.38);
        g.moveTo(die, die * 0.38 + p * die * 0.38);
        g.lineTo(die + 5, die * 0.38 + p * die * 0.38);
        g.stroke();
      }
      g.fillStyle = '#86efac';
      g.beginPath();
      g.roundRect(-die * 0.56, die * 0.04, die * 1.12, die * 0.68, 2);
      g.fill();
      g.fillStyle = '#ffffff';
      drawFourPointStar(g, 0, die * 0.38, die * 0.42, die * 0.14, ph * 0.5);
      g.fill();
      g.restore();
      return;
    }

    if (spriteKey === 'elon_musk') {
      g.save();
      g.scale(pulse, pulse);

      // Twin swept stainless-steel Starship dorsal fins
      for (let side = -1; side <= 1; side += 2) {
        const finGrad = g.createLinearGradient(0, -r, side * r * 1.5, r * 0.6);
        finGrad.addColorStop(0, '#f1f5f9');
        finGrad.addColorStop(0.55, '#94a3b8');
        finGrad.addColorStop(1, '#334155');
        g.fillStyle = finGrad;
        g.strokeStyle = '#e2e8f0';
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(side * r * 0.42, -r * 0.72);
        g.lineTo(side * r * 1.48, -r * 0.25);
        g.lineTo(side * r * 1.32, r * 0.78);
        g.lineTo(side * r * 0.48, r * 0.42);
        g.closePath();
        g.fill();
        g.stroke();

        // Raptor thruster flare tips
        g.fillStyle = '#38bdf8';
        g.beginPath();
        g.ellipse(side * r * 1.24, r * 0.88, r * 0.14, r * 0.22 * (0.85 + 0.15 * wobble), 0, 0, TAU);
        g.fill();
      }

      // Orbital ring halo
      g.strokeStyle = 'rgba(56, 189, 248, 0.75)';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(0, -r * 0.1, r * 1.28, r * 0.32, -0.22 + wobble * 0.06, 0, TAU);
      g.stroke();

      // Matte obsidian cyber-armor body
      g.fillStyle = '#0f172a';
      g.strokeStyle = '#cbd5e1';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(0, -r * 1.18);
      g.lineTo(r * 0.78, -r * 0.52);
      g.lineTo(r * 0.64, r * 0.85);
      g.lineTo(0, r * 1.05);
      g.lineTo(-r * 0.64, r * 0.85);
      g.lineTo(-r * 0.78, -r * 0.52);
      g.closePath();
      g.fill();
      g.stroke();

      // Glowing X-visor emblem across upper faceplate & chest
      g.strokeStyle = '#38bdf8';
      g.lineWidth = Math.max(5.5, r * 0.22);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-r * 0.46, -r * 0.56);
      g.lineTo(r * 0.46, r * 0.36);
      g.moveTo(r * 0.46, -r * 0.56);
      g.lineTo(-r * 0.46, r * 0.36);
      g.stroke();

      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(2.4, r * 0.09);
      g.beginPath();
      g.moveTo(-r * 0.44, -r * 0.54);
      g.lineTo(r * 0.44, r * 0.34);
      g.moveTo(r * 0.44, -r * 0.54);
      g.lineTo(-r * 0.44, r * 0.34);
      g.stroke();
      g.restore();
      return;
    }

    if (spriteKey === 'asmongold') {
      g.save();
      g.scale(pulse, pulse);

      // Crossed iron-throne greatsword blades behind shoulders
      g.strokeStyle = '#cbd5e1';
      g.fillStyle = '#475569';
      g.lineWidth = 2;
      for (let side = -1; side <= 1; side += 2) {
        g.save();
        g.rotate(side * 0.62);
        g.beginPath();
        g.moveTo(-r * 0.11, -r * 1.48);
        g.lineTo(0, -r * 1.66);
        g.lineTo(r * 0.11, -r * 1.48);
        g.lineTo(r * 0.08, r * 1.05);
        g.lineTo(-r * 0.08, r * 1.05);
        g.closePath();
        g.fill();
        g.stroke();
        // Crossguard
        g.fillStyle = '#d97706';
        g.fillRect(-r * 0.28, -r * 0.92, r * 0.56, r * 0.11);
        g.restore();
      }

      // Regal crimson-and-obsidian throne mantle
      const cloakGrad = g.createLinearGradient(0, -r, 0, r);
      cloakGrad.addColorStop(0, '#450a0a');
      cloakGrad.addColorStop(0.55, '#1c1917');
      cloakGrad.addColorStop(1, '#292524');
      g.fillStyle = cloakGrad;
      g.strokeStyle = '#fbbf24';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(0, -r * 0.88);
      g.lineTo(r * 0.92, -r * 0.35);
      g.lineTo(r * 0.78, r * 0.96);
      g.lineTo(0, r * 1.08);
      g.lineTo(-r * 0.78, r * 0.96);
      g.lineTo(-r * 0.92, -r * 0.35);
      g.closePath();
      g.fill();
      g.stroke();

      // Ornate gold shoulder pauldrons & chest sigil
      g.fillStyle = '#f59e0b';
      drawFourPointStar(g, 0, r * 0.14, r * 0.44, r * 0.16, ph * 0.25);
      g.fill();
      g.fillStyle = '#fef08a';
      g.beginPath();
      g.arc(0, r * 0.14, r * 0.14, 0, TAU);
      g.fill();

      // Iconic jagged golden throne crown perched prominently atop
      const crownGrad = g.createLinearGradient(0, -r * 1.52, 0, -r * 0.72);
      crownGrad.addColorStop(0, '#fef08a');
      crownGrad.addColorStop(0.5, '#fbbf24');
      crownGrad.addColorStop(1, '#b45309');
      g.fillStyle = crownGrad;
      g.strokeStyle = '#fffbeb';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-r * 0.68, -r * 0.74);
      g.lineTo(-r * 0.78, -r * 1.38);
      g.lineTo(-r * 0.34, -r * 1.04);
      g.lineTo(0, -r * 1.54);
      g.lineTo(r * 0.34, -r * 1.04);
      g.lineTo(r * 0.78, -r * 1.38);
      g.lineTo(r * 0.68, -r * 0.74);
      g.closePath();
      g.fill();
      g.stroke();

      // Ruby jewel in crown center
      g.fillStyle = '#f43f5e';
      g.beginPath();
      g.arc(0, -r * 0.96, r * 0.12, 0, TAU);
      g.fill();
      g.restore();
      return;
    }

    if (spriteKey === 'mark_zuckerberg') {
      g.save();
      g.scale(pulse, pulse);

      // Floating cyan-violet holographic infinity emblem above crown
      g.strokeStyle = '#38bdf8';
      g.lineWidth = Math.max(2.6, r * 0.11);
      g.beginPath();
      g.ellipse(-r * 0.24, -r * 1.24 + wobble * 2, r * 0.24, r * 0.14, 0.2, 0, TAU);
      g.stroke();
      g.strokeStyle = '#a855f7';
      g.beginPath();
      g.ellipse(r * 0.24, -r * 1.24 + wobble * 2, r * 0.24, r * 0.14, -0.2, 0, TAU);
      g.stroke();

      // Sleek matte cyber-hoodie silhouette
      const hoodGrad = g.createLinearGradient(0, -r, 0, r);
      hoodGrad.addColorStop(0, '#1e293b');
      hoodGrad.addColorStop(0.5, '#0f172a');
      hoodGrad.addColorStop(1, '#1e1b4b');
      g.fillStyle = hoodGrad;
      g.strokeStyle = '#60a5fa';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(0, -r * 0.96);
      g.quadraticCurveTo(r * 0.82, -r * 0.82, r * 0.86, r * 0.12);
      g.lineTo(r * 0.7, r * 0.95);
      g.lineTo(-r * 0.7, r * 0.95);
      g.lineTo(-r * 0.86, r * 0.12);
      g.quadraticCurveTo(-r * 0.82, -r * 0.82, 0, -r * 0.96);
      g.closePath();
      g.fill();
      g.stroke();

      // Wide wraparound neon VR visor
      const visorGrad = g.createLinearGradient(-r * 0.78, -r * 0.34, r * 0.78, -r * 0.04);
      visorGrad.addColorStop(0, '#22d3ee');
      visorGrad.addColorStop(0.5, '#3b82f6');
      visorGrad.addColorStop(1, '#a855f7');
      g.fillStyle = visorGrad;
      g.strokeStyle = '#e0f2fe';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-r * 0.76, -r * 0.44, r * 1.52, r * 0.44, r * 0.18);
      g.fill();
      g.stroke();

      // Visor holographic scanline glint
      g.fillStyle = 'rgba(255, 255, 255, 0.78)';
      g.fillRect(-r * 0.56, -r * 0.32, r * 1.12, r * 0.07);
      g.fillStyle = '#06b6d4';
      g.beginPath();
      g.arc(0, r * 0.36, r * 0.22, 0, TAU);
      g.fill();
      g.strokeStyle = '#bae6fd';
      g.lineWidth = 1.6;
      g.stroke();
      g.restore();
      return;
    }

    if (spriteKey === 'sam_altman') {
      g.save();
      g.scale(pulse, pulse);

      // Luminous rotating 6-loop white braided knot halo behind head/shoulders
      g.save();
      g.rotate(ph * 0.35);
      g.strokeStyle = '#e0f2fe';
      g.lineWidth = Math.max(2.6, r * 0.11);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU;
        const cx = Math.cos(a) * r * 0.52;
        const cy = Math.sin(a) * r * 0.52;
        g.beginPath();
        g.ellipse(cx, cy, r * 0.58, r * 0.28, a + Math.PI / 3, 0, TAU);
        g.stroke();
      }
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(1.4, r * 0.05);
      g.beginPath();
      g.arc(0, 0, r * 1.08, 0, TAU);
      g.stroke();
      g.restore();

      // Minimalist ivory-and-slate geometric archon core
      const coreGrad = g.createRadialGradient(0, -r * 0.15, r * 0.08, 0, 0, r * 0.85);
      coreGrad.addColorStop(0, '#ffffff');
      coreGrad.addColorStop(0.55, '#cbd5e1');
      coreGrad.addColorStop(1, '#334155');
      g.fillStyle = coreGrad;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.2;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 3;
        const px = Math.cos(a) * r * 0.72;
        const py = Math.sin(a) * r * 0.72;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fill();
      g.stroke();

      // Inner serene cyan-white node
      g.fillStyle = '#0f172a';
      g.beginPath();
      g.arc(0, 0, r * 0.28, 0, TAU);
      g.fill();
      g.fillStyle = '#38bdf8';
      g.beginPath();
      g.arc(0, 0, r * 0.14, 0, TAU);
      g.fill();
      g.restore();
      return;
    }

    if (spriteKey === 'dario_amodei') {
      g.save();
      g.scale(pulse, pulse);

      // Blazing terracotta-amber asymmetric starburst crest radiating behind silhouette
      g.save();
      g.rotate(ph * 0.2);
      const rays = 10;
      for (let k = 0; k < rays; k++) {
        const a = (k / rays) * TAU;
        const longRay = k % 2 === 0;
        const len = r * (longRay ? 1.42 : 1.06);
        const w = r * (longRay ? 0.14 : 0.09);
        g.fillStyle = longRay ? '#d97757' : '#f59e0b';
        g.beginPath();
        g.moveTo(Math.cos(a) * len, Math.sin(a) * len);
        g.lineTo(Math.cos(a + 0.35) * w * 2.4, Math.sin(a + 0.35) * w * 2.4);
        g.lineTo(Math.cos(a - 0.35) * w * 2.4, Math.sin(a - 0.35) * w * 2.4);
        g.closePath();
        g.fill();
      }
      g.restore();

      // Scholarly obsidian-parchment mantle with warm terracotta trim
      const robeGrad = g.createLinearGradient(0, -r, 0, r);
      robeGrad.addColorStop(0, '#431407');
      robeGrad.addColorStop(0.5, '#1c1917');
      robeGrad.addColorStop(1, '#292524');
      g.fillStyle = robeGrad;
      g.strokeStyle = '#f59e0b';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(0, -r * 0.96);
      g.lineTo(r * 0.74, -r * 0.34);
      g.lineTo(r * 0.62, r * 0.94);
      g.lineTo(0, r * 1.06);
      g.lineTo(-r * 0.62, r * 0.94);
      g.lineTo(-r * 0.74, -r * 0.34);
      g.closePath();
      g.fill();
      g.stroke();

      // Warm cream-gold starburst crest badge inlaid on chest & brow
      g.fillStyle = '#fef3c7';
      drawFourPointStar(g, 0, -r * 0.06, r * 0.56, r * 0.18, 0);
      g.fill();
      g.fillStyle = '#d97757';
      drawFourPointStar(g, 0, -r * 0.06, r * 0.4, r * 0.13, Math.PI / 4);
      g.fill();
      g.fillStyle = '#fffbeb';
      g.beginPath();
      g.arc(0, -r * 0.06, r * 0.12, 0, TAU);
      g.fill();
      g.restore();
      return;
    }

    // Fallback for any other custom boss spriteKey: base body + gilded crest
    drawEnemyBody(g, fallbackShape, r, mainCol, coreCol, ph);
    g.fillStyle = '#fde68a';
    drawFourPointStar(g, 0, -r * 1.12, r * 0.32, r * 0.12, ph * 0.4);
    g.fill();
  }

  getRoleEnemyTexture(role: 'treasure_runner' | 'curse_totem' | 'rift_portal'): BakedPropTexture {
    const hit = this.roleCache.get(role);
    if (hit && !hit.texture.destroyed && !hit.flashTexture.destroyed) return hit;
    if (hit) this.roleCache.delete(role);

    const S = 2;
    let w = 48;
    let h = 48;
    let raw: HTMLCanvasElement;

    if (role === 'treasure_runner') {
      w = 48;
      h = 54;
      raw = makeCanvas(w * S, h * S);
      const g = ctx2d(raw);
      g.scale(S, S);
      g.translate(w * 0.5, h * 0.58);
      const r = 16;
      g.fillStyle = '#b45309';
      g.strokeStyle = OUTLINE_COLOR;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(0, 0, r * 0.95, r * 0.85, 0, 0, TAU);
      g.fill();
      g.stroke();
      g.fillStyle = '#fbbf24';
      g.beginPath();
      g.moveTo(-r * 0.45, -r * 0.7);
      g.lineTo(0, -r * 1.25);
      g.lineTo(r * 0.45, -r * 0.7);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#fef3c7';
      g.beginPath();
      g.arc(-r * 0.3, -r * 0.1, r * 0.14, 0, TAU);
      g.arc(r * 0.3, -r * 0.1, r * 0.14, 0, TAU);
      g.fill();
      g.fillStyle = '#fde68a';
      drawFourPointStar(g, 0, r * 0.32, r * 0.32, r * 0.1, 0);
      g.fill();
    } else if (role === 'curse_totem') {
      w = 46;
      h = 78;
      raw = makeCanvas(w * S, h * S);
      const g = ctx2d(raw);
      g.scale(S, S);
      g.translate(w * 0.5, h * 0.75);
      const r = 18;
      const th = r * 2.8;
      g.fillStyle = '#1e1029';
      g.strokeStyle = '#f0abfc';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-r * 0.7, r * 0.65);
      g.lineTo(-r * 0.45, -th + r);
      g.lineTo(0, -th + r * 0.35);
      g.lineTo(r * 0.45, -th + r);
      g.lineTo(r * 0.7, r * 0.65);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#f0abfc';
      for (let k = 0; k < 3; k++) {
        drawFourPointStar(g, 0, -k * r * 0.65, r * 0.22, r * 0.07, k * 0.4);
        g.fill();
      }
    } else {
      // rift_portal
      w = 68;
      h = 84;
      raw = makeCanvas(w * S, h * S);
      const g = ctx2d(raw);
      g.scale(S, S);
      g.translate(w * 0.5, h * 0.5);
      const grad = g.createRadialGradient(0, 0, 2, 0, 0, 28);
      grad.addColorStop(0, '#f5d0fe');
      grad.addColorStop(0.35, '#a855f7');
      grad.addColorStop(0.75, '#3b0764');
      grad.addColorStop(1, 'rgba(5,1,13,0)');
      g.save();
      g.scale(1, 1.25);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, 28, 0, TAU);
      g.fill();
      g.strokeStyle = '#22d3ee';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(0, 0, 18, 0.2, Math.PI * 1.5);
      g.stroke();
      g.strokeStyle = '#c084fc';
      g.beginPath();
      g.arc(0, 0, 23, Math.PI * 0.6, TAU * 0.95);
      g.stroke();
      g.restore();
    }

    const { canvas: outlined, pad } = getOutlined(raw, 1.5 * S, OUTLINE_COLOR);
    const sil = getSilhouette(outlined, '#ffffff');
    const entry: BakedPropTexture = {
      texture: this.fromCanvas(outlined),
      flashTexture: this.fromCanvas(sil),
      w: w + (pad * 2) / S,
      h: h + (pad * 2) / S,
    };
    this.roleCache.set(role, entry);
    return entry;
  }

  // ------------------------------------------------------------------ Destructible Props
  getPropTexture(kind: PropKind): BakedPropTexture {
    if (
      kind === 'gothic_brazier' &&
      this.magicBrazierImg.complete &&
      this.magicBrazierImg.naturalWidth > 0
    ) {
      const hit = this.propCache.get(kind);
      if (hit && hit.w >= 62) return hit;
      const sil = getSilhouette(this.magicBrazierImg, '#ffffff');
      const entry: BakedPropTexture = {
        texture: this.fromImage(this.magicBrazierImg),
        flashTexture: this.fromCanvas(sil),
        w: 64,
        h: 64,
      };
      this.propCache.set(kind, entry);
      return entry;
    }

    const hit = this.propCache.get(kind);
    if (hit) return hit;

    const S = 2;
    const w = 48;
    const h = 52;
    const raw = makeCanvas(w * S, h * S);
    const g = ctx2d(raw);
    g.scale(S, S);
    g.translate(w * 0.5, h * 0.54);

    if (kind === 'gilded_crate') {
      // Handcrafted reliquary iron-and-brass bound crate/chest
      g.fillStyle = '#3d2248';
      g.strokeStyle = '#dfc07b';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-16, -15, 32, 28, 3);
      g.fill();
      g.stroke();

      // Wood plank bevels
      g.fillStyle = '#281533';
      g.fillRect(-14, -7, 28, 2);
      g.fillRect(-14, 2, 28, 2);
      // Top lid sheen
      g.fillStyle = 'rgba(255, 243, 196, 0.14)';
      g.fillRect(-14, -13, 28, 5);

      // Diagonal brass cross braces
      g.strokeStyle = '#c9963f';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(-14, -12);
      g.lineTo(14, 10);
      g.moveTo(14, -12);
      g.lineTo(-14, 10);
      g.stroke();

      // Brass corner brackets
      g.fillStyle = '#f7dfa4';
      g.fillRect(-17, -16, 6, 6);
      g.fillRect(11, -16, 6, 6);
      g.fillRect(-17, 8, 6, 6);
      g.fillRect(11, 8, 6, 6);

      // Central reliquary medallion clasp
      g.fillStyle = '#fbbf24';
      g.strokeStyle = OUTLINE_COLOR;
      g.lineWidth = 1.2;
      drawFourPointStar(g, 0, -1, 7, 3, 0);
      g.fill();
      g.stroke();
      g.fillStyle = '#fffbeb';
      g.beginPath();
      g.arc(0, -1, 2.2, 0, TAU);
      g.fill();
    } else if (kind === 'luminous_flower') {
      // Soft ambient blossom halo
      const halo = g.createRadialGradient(0, -4, 2, 0, -4, 20);
      halo.addColorStop(0, 'rgba(167, 243, 208, 0.55)');
      halo.addColorStop(0.6, 'rgba(110, 231, 183, 0.18)');
      halo.addColorStop(1, 'rgba(110, 231, 183, 0)');
      g.fillStyle = halo;
      g.beginPath();
      g.arc(0, -4, 20, 0, TAU);
      g.fill();

      // Emerald calyx leaves
      g.fillStyle = '#15803d';
      g.strokeStyle = OUTLINE_COLOR;
      g.lineWidth = 1.4;
      for (let side = -1; side <= 1; side += 2) {
        g.save();
        g.translate(side * 4, 8);
        g.rotate(side * 0.55);
        g.beginPath();
        g.ellipse(side * 6, 0, 9, 4, 0, 0, TAU);
        g.fill();
        g.stroke();
        g.restore();
      }

      // Stem
      g.strokeStyle = '#34d399';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(0, 12);
      g.quadraticCurveTo(2, 2, 0, -4);
      g.stroke();

      // 6 luminous star-petals
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU - Math.PI / 2;
        g.save();
        g.translate(0, -4);
        g.rotate(a);
        const pg = g.createLinearGradient(0, 0, 14, 0);
        pg.addColorStop(0, '#fef9c3');
        pg.addColorStop(0.55, '#6ee7b7');
        pg.addColorStop(1, '#38bdf8');
        g.fillStyle = pg;
        g.strokeStyle = '#ecfdf5';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(7, -5, 14, 0);
        g.quadraticCurveTo(7, 5, 0, 0);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      }
      // Radiant pollen core
      g.fillStyle = '#fef08a';
      g.beginPath();
      g.arc(0, -4, 4.2, 0, TAU);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(0, -4, 2, 0, TAU);
      g.fill();
    } else {
      // gothic_brazier — wrought-brass cathedral tripod bowl with dancing flame
      // Outer warm flame aura
      const aura = g.createRadialGradient(0, -8, 2, 0, -8, 20);
      aura.addColorStop(0, 'rgba(254, 240, 138, 0.65)');
      aura.addColorStop(0.55, 'rgba(249, 115, 22, 0.25)');
      aura.addColorStop(1, 'rgba(249, 115, 22, 0)');
      g.fillStyle = aura;
      g.beginPath();
      g.arc(0, -8, 20, 0, TAU);
      g.fill();

      // Tripod legs
      g.strokeStyle = '#92400e';
      g.lineWidth = 3;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(-7, 4);
      g.lineTo(-12, 16);
      g.moveTo(7, 4);
      g.lineTo(12, 16);
      g.moveTo(0, 5);
      g.lineTo(0, 17);
      g.stroke();

      // Obsidian & brass bowl
      g.fillStyle = '#271734';
      g.strokeStyle = '#dfc07b';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-14, -3);
      g.quadraticCurveTo(-11, 8, 0, 8);
      g.quadraticCurveTo(11, 8, 14, -3);
      g.closePath();
      g.fill();
      g.stroke();

      // Rim band
      g.fillStyle = '#dfc07b';
      g.fillRect(-15, -5, 30, 3);

      // Flame outer tongue
      g.fillStyle = '#f97316';
      g.beginPath();
      g.moveTo(-9, -4);
      g.quadraticCurveTo(-10, -14, 0, -23);
      g.quadraticCurveTo(10, -14, 9, -4);
      g.closePath();
      g.fill();

      // Flame inner gold core
      g.fillStyle = '#fef08a';
      g.beginPath();
      g.moveTo(-5, -4);
      g.quadraticCurveTo(-5, -12, 0, -18);
      g.quadraticCurveTo(5, -12, 5, -4);
      g.closePath();
      g.fill();

      // White hot heart
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(0, -7, 2.8, 0, TAU);
      g.fill();
    }

    const { canvas: outlined, pad } = getOutlined(raw, 1.5 * S, OUTLINE_COLOR);
    const sil = getSilhouette(outlined, '#ffffff');
    const entry: BakedPropTexture = {
      texture: this.fromCanvas(outlined),
      flashTexture: this.fromCanvas(sil),
      w: w + (pad * 2) / S,
      h: h + (pad * 2) / S,
    };
    this.propCache.set(kind, entry);
    return entry;
  }

  // ------------------------------------------------------------------ Architectural Map Landmarks
  /**
   * Cached HiDPI procedural landmark texture generator themed per `tileStyle`.
   * Baked ONCE per `(tileStyle, kind)` (at most 36 GPU textures total).
   */
  getLandmarkTexture(tileStyle: StageTheme['tileStyle'], kind: LandmarkKind): BakedLandmarkTexture {
    // Use artist-painted RGBA Torch Pillar PNG once loaded (with procedural fallback while streaming)
    if (
      kind === 'torch_pillar' &&
      this.torchPillarImg.complete &&
      this.torchPillarImg.naturalWidth > 0
    ) {
      const artKey = `art|torch_pillar`;
      const artHit = this.landmarkCache.get(artKey);
      if (artHit && !artHit.texture.destroyed) return artHit;
      const entry: BakedLandmarkTexture = {
        texture: this.fromImage(this.torchPillarImg),
        w: 118,
        h: 118,
        shadowOffsetY: 46,
        shadowW: 58,
        shadowH: 22,
        glowTint: 0xffa63d,
        glowOffsetY: -34,
        glowRadius: 178,
        hasGlow: true,
        alpha: 0.98,
      };
      this.landmarkCache.set(artKey, entry);
      return entry;
    }

    const key = `${tileStyle}|${kind}`;
    const hit = this.landmarkCache.get(key);
    if (hit && !hit.texture.destroyed) return hit;
    if (hit) this.landmarkCache.delete(key);

    const pal = LANDMARK_PALETTES[tileStyle] ?? LANDMARK_PALETTES.cathedral;
    const S = 2;

    let w = 68;
    let h = 96;
    let shadowOffsetY = 34;
    let shadowW = 54;
    let shadowH = 20;
    let hasGlow = false;
    let glowOffsetY = -18;
    let glowRadius = 96;
    let alpha = 0.9;

    if (kind === 'pillar') {
      w = 68;
      h = 100;
      shadowOffsetY = 38;
      shadowW = 56;
      shadowH = 20;
    } else if (kind === 'lantern') {
      w = 56;
      h = 96;
      shadowOffsetY = 38;
      shadowW = 38;
      shadowH = 14;
      hasGlow = true;
      glowOffsetY = -20;
      glowRadius = 115;
      alpha = 0.94;
    } else if (kind === 'torch_pillar') {
      w = 72;
      h = 116;
      shadowOffsetY = 44;
      shadowW = 58;
      shadowH = 22;
      hasGlow = true;
      glowOffsetY = -30;
      glowRadius = 172;
      alpha = 0.97;
    } else if (kind === 'arch') {
      w = 118;
      h = 104;
      shadowOffsetY = 40;
      shadowW = 102;
      shadowH = 24;
      alpha = 0.88;
    } else if (kind === 'statue') {
      w = 80;
      h = 108;
      shadowOffsetY = 42;
      shadowW = 64;
      shadowH = 22;
      alpha = 0.9;
    } else if (kind === 'bench') {
      w = 88;
      h = 56;
      shadowOffsetY = 18;
      shadowW = 78;
      shadowH = 18;
      alpha = 0.88;
    } else {
      // mosaic floor inlay
      w = 128;
      h = 128;
      shadowOffsetY = 0;
      shadowW = 0;
      shadowH = 0;
      alpha = 0.62;
    }

    const c = makeCanvas(w * S, h * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.translate(w * 0.5, h * 0.5);
    this.drawLandmarkArt(g, tileStyle, kind, pal);

    const entry: BakedLandmarkTexture = {
      texture: this.fromCanvas(c),
      w,
      h,
      shadowOffsetY,
      shadowW,
      shadowH,
      glowTint: pal.glowTint,
      glowOffsetY,
      glowRadius,
      hasGlow,
      alpha,
    };
    this.landmarkCache.set(key, entry);
    return entry;
  }

  private drawLandmarkArt(
    g: CanvasRenderingContext2D,
    style: StageTheme['tileStyle'],
    kind: LandmarkKind,
    pal: LandmarkPalette
  ): void {
    const strokeDark = '#0d0716';

    if (kind === 'pillar') {
      // Stepped stone/metallic plinth base
      g.fillStyle = pal.baseDark;
      g.strokeStyle = strokeDark;
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-24, 24, 48, 16, 3);
      g.fill();
      g.stroke();
      g.fillStyle = pal.baseMid;
      g.beginPath();
      g.roundRect(-20, 18, 40, 10, 2);
      g.fill();
      g.stroke();

      if (style === 'rift') {
        // Floating fractured obsidian obelisk with hovering crystal shards
        const obGrad = g.createLinearGradient(-14, -40, 14, 16);
        obGrad.addColorStop(0, pal.baseLight);
        obGrad.addColorStop(0.5, pal.baseMid);
        obGrad.addColorStop(1, pal.baseDark);
        g.fillStyle = obGrad;
        g.beginPath();
        g.moveTo(0, -44);
        g.lineTo(15, -24);
        g.lineTo(12, 10);
        g.lineTo(0, 16);
        g.lineTo(-12, 10);
        g.lineTo(-15, -24);
        g.closePath();
        g.fill();
        g.stroke();
        // Glowing astral fissure
        g.strokeStyle = pal.trimBright;
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(0, -34);
        g.lineTo(0, 4);
        g.stroke();
        g.fillStyle = pal.accent;
        drawFourPointStar(g, 0, -14, 6.5, 2.2, 0);
        g.fill();
        // Orbiting shard
        g.fillStyle = pal.trim;
        g.beginPath();
        g.moveTo(-22, -20);
        g.lineTo(-18, -28);
        g.lineTo(-15, -18);
        g.closePath();
        g.fill();
        g.beginPath();
        g.moveTo(22, -10);
        g.lineTo(18, -18);
        g.lineTo(15, -8);
        g.closePath();
        g.fill();
      } else if (style === 'circuit') {
        // Neon server monolith rack
        g.fillStyle = pal.baseMid;
        g.beginPath();
        g.roundRect(-16, -38, 32, 60, 3);
        g.fill();
        g.stroke();
        // Side bevels & server blades
        g.fillStyle = pal.baseDark;
        g.fillRect(-12, -32, 24, 48);
        for (let row = 0; row < 6; row++) {
          const ry = -28 + row * 8;
          g.fillStyle = row % 2 === 0 ? pal.trim : pal.accent;
          g.fillRect(-9, ry, 11, 2.6);
          g.fillStyle = pal.glowCore;
          g.fillRect(5, ry, 4, 2.6);
        }
        // Top antenna fin
        g.strokeStyle = pal.trimBright;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(0, -38);
        g.lineTo(0, -46);
        g.stroke();
        g.fillStyle = pal.trimBright;
        g.beginPath();
        g.arc(0, -46, 2.5, 0, TAU);
        g.fill();
      } else if (style === 'lunar') {
        // Cryo stasis-pod pylon
        g.fillStyle = pal.baseMid;
        g.beginPath();
        g.roundRect(-16, -36, 32, 58, 6);
        g.fill();
        g.stroke();
        // Translucent cryo glass core
        const glass = g.createLinearGradient(-9, -28, 9, 12);
        glass.addColorStop(0, pal.glowCore);
        glass.addColorStop(0.5, pal.accent);
        glass.addColorStop(1, pal.baseDark);
        g.fillStyle = glass;
        g.beginPath();
        g.roundRect(-9, -26, 18, 36, 4);
        g.fill();
        // Silver ribbed bands
        g.fillStyle = pal.trim;
        g.fillRect(-18, -32, 36, 4);
        g.fillRect(-18, -8, 36, 3);
        g.fillRect(-18, 12, 36, 4);
      } else {
        // Cathedral / Abyss / Throne classical fluted column
        const colGrad = g.createLinearGradient(-15, 0, 15, 0);
        colGrad.addColorStop(0, pal.baseDark);
        colGrad.addColorStop(0.32, pal.baseLight);
        colGrad.addColorStop(0.7, pal.baseMid);
        colGrad.addColorStop(1, pal.baseDark);
        g.fillStyle = colGrad;
        g.beginPath();
        g.rect(-14, -32, 28, 52);
        g.fill();
        g.stroke();

        // Vertical stone fluting lines
        g.strokeStyle = 'rgba(13, 7, 22, 0.55)';
        g.lineWidth = 1.4;
        for (const fx of [-7, 0, 7]) {
          g.beginPath();
          g.moveTo(fx, -28);
          g.lineTo(fx, 18);
          g.stroke();
        }

        // Capital crown
        g.fillStyle = pal.baseLight;
        g.strokeStyle = strokeDark;
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(-21, -38);
        g.lineTo(21, -38);
        g.lineTo(16, -28);
        g.lineTo(-16, -28);
        g.closePath();
        g.fill();
        g.stroke();

        // Brass/coral filigree trim bands
        g.fillStyle = pal.trim;
        g.fillRect(-17, -34, 34, 3);
        g.fillRect(-16, 15, 32, 3);
        g.fillStyle = pal.trimBright;
        drawFourPointStar(g, 0, -10, 5.5, 2, 0);
        g.fill();

        if (style === 'abyss') {
          // Coral fans sprouting on ruin
          g.strokeStyle = pal.accent;
          g.lineWidth = 2.2;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(12, 8);
          g.quadraticCurveTo(22, 2, 24, -8);
          g.moveTo(16, 4);
          g.lineTo(24, 4);
          g.stroke();
        }
      }
      return;
    }

    if (kind === 'lantern') {
      // Base pedestal
      g.fillStyle = pal.baseDark;
      g.strokeStyle = strokeDark;
      g.lineWidth = 1.8;
      g.beginPath();
      g.roundRect(-14, 28, 28, 12, 3);
      g.fill();
      g.stroke();
      g.fillStyle = pal.trim;
      g.fillRect(-10, 24, 20, 4);

      // Post / stalk
      g.fillStyle = pal.baseMid;
      g.strokeStyle = strokeDark;
      g.lineWidth = 1.8;
      g.beginPath();
      g.roundRect(-4.5, -16, 9, 42, 2);
      g.fill();
      g.stroke();
      g.fillStyle = pal.trim;
      g.fillRect(-6, 4, 12, 3);

      // Lantern glow halo
      const halo = g.createRadialGradient(0, -22, 2, 0, -22, 24);
      halo.addColorStop(0, pal.glowCore);
      halo.addColorStop(0.42, pal.glowMid);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = halo;
      g.globalAlpha = 0.65;
      g.beginPath();
      g.arc(0, -22, 24, 0, TAU);
      g.fill();
      g.globalAlpha = 1;

      if (style === 'throne') {
        // Imperial brazier cup with flame
        g.fillStyle = pal.trim;
        g.strokeStyle = strokeDark;
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(-16, -14);
        g.quadraticCurveTo(-12, -2, 0, -2);
        g.quadraticCurveTo(12, -2, 16, -14);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = pal.glowMid;
        g.beginPath();
        g.moveTo(-10, -14);
        g.quadraticCurveTo(-11, -28, 0, -38);
        g.quadraticCurveTo(11, -28, 10, -14);
        g.closePath();
        g.fill();
        g.fillStyle = pal.glowCore;
        g.beginPath();
        g.arc(0, -20, 4.5, 0, TAU);
        g.fill();
      } else if (style === 'circuit' || style === 'rift') {
        // Floating holo/astrolabe beacon rings
        g.strokeStyle = pal.trim;
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(0, -22, 16, 8, style === 'rift' ? 0.35 : 0, 0, TAU);
        g.stroke();
        g.fillStyle = pal.glowMid;
        g.strokeStyle = pal.glowCore;
        g.lineWidth = 1.4;
        drawFourPointStar(g, 0, -22, 11, 4.5, 0);
        g.fill();
        g.stroke();
      } else {
        // Hexagonal cathedral brass lamp / abyssal buoy / lunar solar orb
        g.fillStyle = pal.glowMid;
        g.strokeStyle = pal.trim;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-10, -32);
        g.lineTo(10, -32);
        g.lineTo(13, -18);
        g.lineTo(8, -10);
        g.lineTo(-8, -10);
        g.lineTo(-13, -18);
        g.closePath();
        g.fill();
        g.stroke();

        // Warm core pane
        g.fillStyle = pal.glowCore;
        g.beginPath();
        g.arc(0, -22, 5.2, 0, TAU);
        g.fill();

        // Pointed gothic cap finial
        g.fillStyle = pal.baseDark;
        g.strokeStyle = pal.trimBright;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(-14, -31);
        g.lineTo(0, -44);
        g.lineTo(14, -31);
        g.closePath();
        g.fill();
        g.stroke();
      }
      return;
    }

    if (kind === 'torch_pillar') {
      // Heavy stepped stone pedestal base (solid 3D footprint)
      g.fillStyle = pal.baseDark;
      g.strokeStyle = strokeDark;
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-24, 30, 48, 16, 3);
      g.fill();
      g.stroke();
      g.fillStyle = pal.baseMid;
      g.beginPath();
      g.roundRect(-19, 22, 38, 11, 2);
      g.fill();
      g.stroke();

      // Fluted brazier stone shaft with metallic trim bands
      const colGrad = g.createLinearGradient(-13, 0, 13, 0);
      colGrad.addColorStop(0, pal.baseDark);
      colGrad.addColorStop(0.32, pal.baseLight);
      colGrad.addColorStop(0.7, pal.baseMid);
      colGrad.addColorStop(1, pal.baseDark);
      g.fillStyle = colGrad;
      g.beginPath();
      g.roundRect(-12, -14, 24, 38, 2);
      g.fill();
      g.stroke();
      g.fillStyle = pal.trim;
      g.fillRect(-14, -12, 28, 3.5);
      g.fillRect(-14, 18, 28, 3.5);

      // Ornate wrought-brass firebowl cradle atop the pillar
      g.fillStyle = pal.baseDark;
      g.strokeStyle = pal.trim;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(-20, -22);
      g.quadraticCurveTo(-15, -8, 0, -8);
      g.quadraticCurveTo(15, -8, 20, -22);
      g.closePath();
      g.fill();
      g.stroke();

      // Warm flickering radiant flame halo
      const halo = g.createRadialGradient(0, -32, 3, 0, -30, 32);
      halo.addColorStop(0, '#fffbeb');
      halo.addColorStop(0.38, '#fb923c');
      halo.addColorStop(0.75, 'rgba(249, 115, 22, 0.35)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = halo;
      g.beginPath();
      g.arc(0, -30, 32, 0, TAU);
      g.fill();

      // Outer golden-orange sculpted flame tongues
      g.fillStyle = '#f97316';
      g.beginPath();
      g.moveTo(-14, -22);
      g.quadraticCurveTo(-16, -38, -5, -45);
      g.quadraticCurveTo(0, -56, 5, -45);
      g.quadraticCurveTo(16, -38, 14, -22);
      g.closePath();
      g.fill();

      // Mid amber-gold flame core
      g.fillStyle = '#fbbf24';
      g.beginPath();
      g.moveTo(-9, -22);
      g.quadraticCurveTo(-9, -35, 0, -47);
      g.quadraticCurveTo(9, -35, 9, -22);
      g.closePath();
      g.fill();

      // White-hot inner fire kernel + rising sparks
      g.fillStyle = '#fffbeb';
      g.beginPath();
      g.ellipse(0, -28, 4.5, 7, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#fde68a';
      g.beginPath();
      g.arc(-10, -46, 1.8, 0, TAU);
      g.arc(11, -43, 1.6, 0, TAU);
      g.arc(3, -53, 1.5, 0, TAU);
      g.fill();
      return;
    }

    if (kind === 'arch') {
      // Twin flanking piers
      g.strokeStyle = strokeDark;
      g.lineWidth = 2;
      for (const side of [-1, 1]) {
        const px = side * 38;
        g.fillStyle = pal.baseMid;
        g.beginPath();
        g.roundRect(px - 12, -18, 24, 58, 2);
        g.fill();
        g.stroke();
        // Plinth footing
        g.fillStyle = pal.baseDark;
        g.beginPath();
        g.roundRect(px - 15, 32, 30, 12, 2);
        g.fill();
        g.stroke();
        // Trim band
        g.fillStyle = pal.trim;
        g.fillRect(px - 13, -14, 26, 3.2);
        g.fillRect(px - 13, 28, 26, 3);
      }

      // Archway span
      g.fillStyle = pal.baseLight;
      g.strokeStyle = strokeDark;
      g.lineWidth = 2;
      if (style === 'circuit') {
        // Cyber gantry bridge arch
        g.beginPath();
        g.moveTo(-50, -14);
        g.lineTo(-34, -40);
        g.lineTo(34, -40);
        g.lineTo(50, -14);
        g.lineTo(34, -14);
        g.lineTo(24, -28);
        g.lineTo(-24, -28);
        g.lineTo(-34, -14);
        g.closePath();
        g.fill();
        g.stroke();
        g.strokeStyle = pal.trimBright;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(-30, -34);
        g.lineTo(30, -34);
        g.stroke();
      } else {
        // Pointed gothic / triumphal / star-gate arch crown
        g.beginPath();
        g.moveTo(-50, -14);
        g.quadraticCurveTo(-44, -44, 0, -48);
        g.quadraticCurveTo(44, -44, 50, -14);
        g.lineTo(30, -14);
        g.quadraticCurveTo(26, -32, 0, -34);
        g.quadraticCurveTo(-26, -32, -30, -14);
        g.closePath();
        g.fill();
        g.stroke();

        // Brass keystone & inner filigree arc
        g.strokeStyle = pal.trim;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(-36, -16);
        g.quadraticCurveTo(-32, -38, 0, -41);
        g.quadraticCurveTo(32, -38, 36, -16);
        g.stroke();
      }

      // Keystone crest medallion
      g.fillStyle = pal.trim;
      g.strokeStyle = strokeDark;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(0, -48);
      g.lineTo(7, -38);
      g.lineTo(0, -29);
      g.lineTo(-7, -38);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = pal.glowCore;
      g.beginPath();
      g.arc(0, -38, 2.4, 0, TAU);
      g.fill();
      return;
    }

    if (kind === 'statue') {
      // Stepped monument pedestal
      g.fillStyle = pal.baseDark;
      g.strokeStyle = strokeDark;
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(-28, 26, 56, 18, 3);
      g.fill();
      g.stroke();
      g.fillStyle = pal.baseMid;
      g.beginPath();
      g.roundRect(-22, 10, 44, 18, 2);
      g.fill();
      g.stroke();
      g.fillStyle = pal.trim;
      g.fillRect(-20, 14, 40, 2.5);
      g.fillRect(-24, 30, 48, 2.5);

      if (style === 'lunar' || style === 'rift') {
        // Armillary sphere / floating prism monument
        g.strokeStyle = pal.trim;
        g.lineWidth = 2.2;
        g.beginPath();
        g.arc(0, -16, 22, 0, TAU);
        g.stroke();
        g.strokeStyle = pal.trimBright;
        g.lineWidth = 1.6;
        g.beginPath();
        g.ellipse(0, -16, 22, 9, 0.45, 0, TAU);
        g.stroke();
        g.beginPath();
        g.ellipse(0, -16, 22, 9, -0.45, 0, TAU);
        g.stroke();
        g.fillStyle = pal.accent;
        drawFourPointStar(g, 0, -16, 11, 4, 0);
        g.fill();
      } else {
        // Stylized winged reliquary saintess / guardian bust
        // Folded stone wings
        g.fillStyle = pal.baseMid;
        g.strokeStyle = strokeDark;
        g.lineWidth = 1.8;
        for (const side of [-1, 1]) {
          g.beginPath();
          g.moveTo(side * 6, -12);
          g.quadraticCurveTo(side * 30, -34, side * 26, 4);
          g.lineTo(side * 12, 10);
          g.closePath();
          g.fill();
          g.stroke();
        }
        // Draped torso & head
        g.fillStyle = pal.baseLight;
        g.beginPath();
        g.moveTo(-14, 12);
        g.lineTo(-10, -18);
        g.lineTo(10, -18);
        g.lineTo(14, 12);
        g.closePath();
        g.fill();
        g.stroke();
        g.beginPath();
        g.arc(0, -28, 9.5, 0, TAU);
        g.fill();
        g.stroke();

        // Gilded halo / crest star behind head
        g.strokeStyle = pal.trimBright;
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(0, -30, 15, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
        g.fillStyle = pal.trimBright;
        drawFourPointStar(g, 0, -45, 6, 2, 0);
        g.fill();
      }
      return;
    }

    if (kind === 'bench') {
      // Decorative stone/iron courtyard bench or console ledge
      g.strokeStyle = strokeDark;
      g.lineWidth = 1.8;
      // Legs
      g.fillStyle = pal.baseDark;
      g.fillRect(-32, 4, 10, 16);
      g.strokeRect(-32, 4, 10, 16);
      g.fillRect(22, 4, 10, 16);
      g.strokeRect(22, 4, 10, 16);

      // Backrest
      g.fillStyle = pal.baseMid;
      g.beginPath();
      g.roundRect(-36, -18, 72, 14, 4);
      g.fill();
      g.stroke();

      // Seat slab with bevel highlight
      g.fillStyle = pal.baseLight;
      g.beginPath();
      g.roundRect(-40, -4, 80, 11, 3);
      g.fill();
      g.stroke();
      g.fillStyle = 'rgba(255, 255, 255, 0.14)';
      g.fillRect(-36, -2, 72, 3);

      // Filigree armrests & center crest
      g.fillStyle = pal.trim;
      g.fillRect(-38, -12, 6, 14);
      g.fillRect(32, -12, 6, 14);
      g.fillRect(-26, -13, 52, 2.2);
      g.fillStyle = pal.trimBright;
      drawFourPointStar(g, 0, -11, 5, 1.8, 0);
      g.fill();
      return;
    }

    // 'mosaic' — flat low-contrast ornamental floor medallion (super readable under combat!)
    const R = 56;
    g.fillStyle = pal.baseDark;
    g.globalAlpha = 0.48;
    g.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + Math.PI / 8;
      const px = Math.cos(a) * R;
      const py = Math.sin(a) * R;
      if (k === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();

    g.globalAlpha = 0.72;
    g.strokeStyle = pal.trim;
    g.lineWidth = 2;
    g.stroke();

    // Inner concentric geometric rings
    g.strokeStyle = pal.baseLight;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(0, 0, R * 0.78, 0, TAU);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, R * 0.44, 0, TAU);
    g.stroke();

    // 8 radial mosaic spokes
    g.strokeStyle = pal.trim;
    g.globalAlpha = 0.52;
    g.lineWidth = 1.2;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.24, Math.sin(a) * R * 0.24);
      g.lineTo(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88);
      g.stroke();
    }

    // Inlaid diamond/star compass centerpiece
    g.globalAlpha = 0.65;
    g.fillStyle = pal.baseMid;
    g.strokeStyle = pal.trimBright;
    g.lineWidth = 1.4;
    drawFourPointStar(g, 0, 0, R * 0.42, R * 0.16, 0);
    g.fill();
    g.stroke();
    g.fillStyle = pal.accent;
    g.globalAlpha = 0.55;
    drawFourPointStar(g, 0, 0, R * 0.26, R * 0.1, Math.PI / 4);
    g.fill();
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ Pickups
  getPickupTexture(kind: PickupKind, chestTier = 'common'): { texture: Texture; w: number; h: number } {
    if (kind === 'rtx_4090ti') {
      const custom = this.getCustomEventTexture('rtx_4090ti');
      if (custom && custom.width > 0 && custom.height > 0) {
        const h = 38;
        const w = Math.max(28, Math.round(h * (custom.width / custom.height)));
        return { texture: custom, w, h };
      }
    }
    const key = kind === 'chest' ? `chest|${chestTier}` : kind;
    const hit = this.pickupCache.get(key);
    if (hit) return hit;

    const S = PICKUP_SCALE;
    const bake = (size: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const c = makeCanvas(size * S, size * S);
      const g = ctx2d(c);
      g.scale(S, S);
      g.translate(size / 2, size / 2);
      draw(g);
      return { texture: this.fromCanvas(c), w: size, h: size };
    };

    let entry: { texture: Texture; w: number; h: number };
    if (kind === 'xp_small' || kind === 'xp_mid' || kind === 'xp_large') {
      const st = GEM_STYLE[kind];
      const sz = st.sz;
      entry = bake(Math.ceil(sz * 3.2), (g) => {
        g.fillStyle = st.main;
        g.globalAlpha = 0.28;
        g.beginPath();
        g.arc(0, 0, sz * 1.45, 0, TAU);
        g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = OUTLINE_COLOR;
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
    } else if (kind === 'gold') {
      entry = bake(26, (g) => {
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
    } else if (kind === 'heal') {
      entry = bake(34, (g) => {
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
    } else if (kind === 'magnet') {
      entry = bake(28, (g) => {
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
    } else if (kind === 'nova_bomb') {
      entry = bake(36, (g) => {
        const grad = g.createRadialGradient(0, 1, 2, 0, 1, 16);
        grad.addColorStop(0, 'rgba(251, 146, 60, 0.55)');
        grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 1, 16, 0, TAU);
        g.fill();
        // Alchemical star-bomb sphere
        g.fillStyle = '#2e1036';
        g.strokeStyle = '#fbbf24';
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(0, 2, 9.5, 0, TAU);
        g.fill();
        g.stroke();
        // Volatile glowing core
        g.fillStyle = '#f43f5e';
        drawFourPointStar(g, 0, 2, 6.2, 2.2, 0);
        g.fill();
        // Fuse spark
        g.strokeStyle = '#fde68a';
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(0, -7.5);
        g.quadraticCurveTo(3, -12, 6, -12);
        g.stroke();
        g.fillStyle = '#fffbeb';
        drawFourPointStar(g, 6, -12, 4.2, 1.3, 0.4);
        g.fill();
      });
    } else if (kind === 'buff_frenzy') {
      entry = bake(34, (g) => {
        const grad = g.createRadialGradient(0, 0, 2, 0, 0, 15);
        grad.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
        grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, 15, 0, TAU);
        g.fill();
        // Radiant crimson-gold haste sigil crystal
        g.fillStyle = '#f97316';
        g.strokeStyle = '#fef08a';
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(0, -11);
        g.lineTo(9, -2);
        g.lineTo(4, 11);
        g.lineTo(-4, 11);
        g.lineTo(-9, -2);
        g.closePath();
        g.fill();
        g.stroke();
        // Lightning bolt inside
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.moveTo(2, -7);
        g.lineTo(-4, 1);
        g.lineTo(0, 1);
        g.lineTo(-2, 7);
        g.lineTo(4, -1);
        g.lineTo(0, -1);
        g.closePath();
        g.fill();
      });
    } else if (kind === 'rtx_4090ti') {
      entry = bake(56, (g) => {
        drawRtx4090TiBody(g);
      });
    } else {
      // chest
      const style = CHEST_TIER_COLOR[chestTier] ?? CHEST_TIER_COLOR.common;
      const big = chestTier === 'legendary' || chestTier === 'epic';
      entry = bake(48, (g) => {
        const w = big ? 34 : 30;
        const h = big ? 25 : 22;
        g.fillStyle = style.body;
        g.strokeStyle = style.trim;
        g.lineWidth = 2.2;
        g.beginPath();
        g.roundRect(-w / 2, -h / 2, w, h, 4);
        g.fill();
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.14)';
        g.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, h * 0.3);
        g.fillStyle = style.trim;
        g.fillRect(-w / 2, -2, w, 3.5);
        g.fillRect(-w / 2 + 5, -h / 2, 3, h);
        g.fillRect(w / 2 - 8, -h / 2, 3, h);
        g.fillStyle = '#fff7d6';
        g.fillRect(-3.5, -5, 7, 9);
        g.fillStyle = style.body;
        g.fillRect(-1, -2, 2, 4);
      });
    }

    this.pickupCache.set(key, entry);
    return entry;
  }

  // ------------------------------------------------------------------ Projectiles (Outline-Free Luminous Fallbacks)
  getProjectileTexture(p: ProjectileEntity): BakedProjTexture {
    const rq = Math.max(2, Math.round(p.radius));
    const lq = Math.max(8, Math.round(p.length / 8) * 8);
    const usesLen = p.kind === 'tidal_beam' || p.kind === 'celestial_lance' || p.kind === 'frost_shard';
    const key = `${p.kind}|${p.color}|${p.accentColor}|${rq}|${usesLen ? lq : 0}`;
    const hit = this.projCache.get(key);
    if (hit && !hit.texture.destroyed) return hit;

    const S = 2;
    let w = rq * 3.8;
    let h = rq * 3.8;
    const kind: PlayerProjectileKind = p.kind;
    if (kind === 'star_bolt') {
      w = h = rq * 4.4;
    } else if (kind === 'dragon_wave') {
      w = h = rq * 4.0;
    } else if (kind === 'tidal_beam') {
      w = Math.max(lq * 1.35, rq * 4.0);
      h = rq * 2.6;
    } else if (kind === 'celestial_lance') {
      w = Math.max(lq * 1.4, rq * 3.8);
      h = rq * 2.4;
    } else if (kind === 'crimson_scythe') {
      w = h = rq * 3.8;
    } else if (kind === 'frost_shard') {
      w = Math.max(lq * 1.3, rq * 3.8);
      h = rq * 2.5;
    } else {
      w = h = rq * 3.6;
    }

    const cv = makeCanvas(w * S, h * S);
    const g = ctx2d(cv);
    g.scale(S, S);
    g.translate(w / 2, h / 2);
    const r = rq;
    const mainCol = p.color || '#7dd3fc';
    const accCol = p.accentColor || '#fef3c7';
    const isFusion = isFusionGlowPalette(mainCol, accCol);

    // Subtle soft radial halo underneath every projectile (zero hard outline)
    const baseHaloR = Math.min(w, h) * 0.48;
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, baseHaloR);
    halo.addColorStop(0, rgba(accCol, isFusion ? 0.58 : 0.36));
    halo.addColorStop(0.55, rgba(mainCol, isFusion ? 0.32 : 0.18));
    halo.addColorStop(1, rgba(mainCol, 0));
    g.fillStyle = halo;
    g.beginPath();
    g.arc(0, 0, baseHaloR, 0, TAU);
    g.fill();

    if (kind === 'star_bolt') {
      const grad = g.createRadialGradient(0, 0, 0.5, 0, 0, r * 2.0);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.32, accCol);
      grad.addColorStop(0.62, rgba(mainCol, 0.72));
      grad.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, r * 2.0, 0, TAU);
      g.fill();
      g.fillStyle = '#ffffff';
      drawFourPointStar(g, 0, 0, r * 1.25, r * 0.32, 0);
      g.fill();
      g.fillStyle = rgba(accCol, 0.65);
      drawFourPointStar(g, 0, 0, r * 0.9, r * 0.24, Math.PI / 4);
      g.fill();
    } else if (kind === 'dragon_wave') {
      // Soft filled crescent energy wave (zero hard stroke outlines)
      const wR = r * 1.48;
      const drawArcBody = (outer: number, inner: number, offsetX: number, fill: string | CanvasGradient, alpha: number) => {
        g.save();
        g.globalAlpha = alpha;
        g.fillStyle = fill;
        g.beginPath();
        g.arc(offsetX, 0, outer, -0.95, 0.95);
        g.arc(offsetX - outer * 0.28, 0, inner, 0.85, -0.85, true);
        g.closePath();
        g.fill();
        g.restore();
      };
      const waveGrad = g.createLinearGradient(-wR * 0.5, 0, wR, 0);
      waveGrad.addColorStop(0, rgba(mainCol, 0));
      waveGrad.addColorStop(0.45, rgba(mainCol, 0.68));
      waveGrad.addColorStop(0.82, accCol);
      waveGrad.addColorStop(1, '#ffffff');
      drawArcBody(wR * 1.08, wR * 0.78, -wR * 0.35, waveGrad, 0.9);
      drawArcBody(wR * 1.02, wR * 0.9, -wR * 0.32, '#ffffff', 0.95);
    } else if (kind === 'tidal_beam') {
      const len = lq;
      const lg = g.createLinearGradient(-len * 0.62, 0, len * 0.58, 0);
      lg.addColorStop(0, rgba(mainCol, 0));
      lg.addColorStop(0.32, rgba(mainCol, 0.68));
      lg.addColorStop(0.78, accCol);
      lg.addColorStop(1, '#ffffff');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(len * 0.58, 0);
      g.quadraticCurveTo(len * 0.1, -r * 0.92, -len * 0.6, -r * 0.42);
      g.quadraticCurveTo(-len * 0.38, 0, -len * 0.6, r * 0.42);
      g.quadraticCurveTo(len * 0.1, r * 0.92, len * 0.58, 0);
      g.closePath();
      g.fill();
      // Luminous inner core ribbon
      const coreG = g.createLinearGradient(-len * 0.4, 0, len * 0.55, 0);
      coreG.addColorStop(0, 'rgba(255,255,255,0)');
      coreG.addColorStop(0.6, 'rgba(224,242,254,0.85)');
      coreG.addColorStop(1, '#ffffff');
      g.fillStyle = coreG;
      g.beginPath();
      g.ellipse(len * 0.08, 0, len * 0.46, r * 0.24, 0, 0, TAU);
      g.fill();
    } else if (kind === 'celestial_lance') {
      const len = lq;
      const aura = g.createRadialGradient(len * 0.1, 0, 1, 0, 0, len * 0.66);
      aura.addColorStop(0, rgba(accCol, 0.72));
      aura.addColorStop(0.55, rgba(mainCol, 0.36));
      aura.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = aura;
      g.beginPath();
      g.ellipse(0, 0, len * 0.66, r * 1.05, 0, 0, TAU);
      g.fill();

      const bladeGrad = g.createLinearGradient(-len * 0.58, 0, len * 0.62, 0);
      bladeGrad.addColorStop(0, rgba(mainCol, 0));
      bladeGrad.addColorStop(0.35, mainCol);
      bladeGrad.addColorStop(0.8, accCol);
      bladeGrad.addColorStop(1, '#ffffff');
      g.fillStyle = bladeGrad;
      g.beginPath();
      g.moveTo(len * 0.62, 0);
      g.lineTo(len * 0.12, -r * 0.58);
      g.lineTo(-len * 0.58, 0);
      g.lineTo(len * 0.12, r * 0.58);
      g.closePath();
      g.fill();

      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(len * 0.54, 0);
      g.lineTo(len * 0.15, -r * 0.22);
      g.lineTo(-len * 0.28, 0);
      g.lineTo(len * 0.15, r * 0.22);
      g.closePath();
      g.fill();
    } else if (kind === 'crimson_scythe') {
      // Luminous whirling plasma crescent scythe (zero dark hub or harsh outlines)
      const rimGlow = g.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.65);
      rimGlow.addColorStop(0, rgba(accCol, 0.32));
      rimGlow.addColorStop(0.65, rgba(mainCol, 0.35));
      rimGlow.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = rimGlow;
      g.beginPath();
      g.arc(0, 0, r * 1.65, 0, TAU);
      g.fill();

      for (let side = 0; side < 2; side++) {
        g.save();
        g.rotate(side * Math.PI);
        const bladeG = g.createLinearGradient(0, -r, r * 1.35, r * 0.35);
        bladeG.addColorStop(0, rgba(mainCol, 0.88));
        bladeG.addColorStop(0.55, accCol);
        bladeG.addColorStop(1, '#ffffff');
        g.fillStyle = bladeG;
        g.beginPath();
        g.moveTo(0, -r * 0.22);
        g.quadraticCurveTo(r * 1.22, -r * 1.18, r * 1.42, r * 0.32);
        g.quadraticCurveTo(r * 0.68, -r * 0.32, 0, r * 0.16);
        g.closePath();
        g.fill();

        // Hot luminous leading sliver
        g.fillStyle = 'rgba(255, 250, 250, 0.85)';
        g.beginPath();
        g.moveTo(r * 0.3, -r * 0.42);
        g.quadraticCurveTo(r * 1.15, -r * 1.05, r * 1.4, r * 0.28);
        g.quadraticCurveTo(r * 1.0, -r * 0.72, r * 0.3, -r * 0.42);
        g.closePath();
        g.fill();
        g.restore();
      }

      // Soft luminous starlight core
      const hubG = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.45);
      hubG.addColorStop(0, '#ffffff');
      hubG.addColorStop(0.55, accCol);
      hubG.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = hubG;
      g.beginPath();
      g.arc(0, 0, r * 0.45, 0, TAU);
      g.fill();
    } else if (kind === 'frost_shard') {
      // Translucent crystalline ice plasma lance (zero hard border strokes)
      const len = Math.max(lq * 0.92, r * 2.8);
      const aura = g.createRadialGradient(0, 0, 1, 0, 0, len * 0.6);
      aura.addColorStop(0, 'rgba(224, 242, 254, 0.65)');
      aura.addColorStop(0.55, rgba(mainCol, 0.32));
      aura.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = aura;
      g.beginPath();
      g.ellipse(0, 0, len * 0.6, r * 1.05, 0, 0, TAU);
      g.fill();

      const iceGrad = g.createLinearGradient(-len * 0.55, 0, len * 0.58, 0);
      iceGrad.addColorStop(0, rgba(mainCol, 0.08));
      iceGrad.addColorStop(0.42, mainCol);
      iceGrad.addColorStop(0.85, '#e0f2fe');
      iceGrad.addColorStop(1, '#ffffff');
      g.fillStyle = iceGrad;
      g.beginPath();
      g.moveTo(len * 0.58, 0);
      g.lineTo(len * 0.06, -r * 0.65);
      g.lineTo(-len * 0.54, 0);
      g.lineTo(len * 0.06, r * 0.65);
      g.closePath();
      g.fill();

      g.fillStyle = 'rgba(255, 255, 255, 0.9)';
      g.beginPath();
      g.moveTo(len * 0.44, 0);
      g.lineTo(len * 0.06, -r * 0.28);
      g.lineTo(-len * 0.24, 0);
      g.lineTo(len * 0.06, r * 0.28);
      g.closePath();
      g.fill();
    } else {
      // prism_boomerang — luminous radiant starlight chakram (zero hard circle/star strokes)
      const swirl = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.55);
      swirl.addColorStop(0, '#ffffff');
      swirl.addColorStop(0.35, rgba(accCol, 0.78));
      swirl.addColorStop(0.7, rgba(mainCol, 0.42));
      swirl.addColorStop(1, rgba(mainCol, 0));
      g.fillStyle = swirl;
      g.beginPath();
      g.arc(0, 0, r * 1.55, 0, TAU);
      g.fill();

      g.fillStyle = mainCol;
      drawFourPointStar(g, 0, 0, r * 1.32, r * 0.34, 0);
      g.fill();

      g.fillStyle = accCol;
      g.globalAlpha = 0.82;
      drawFourPointStar(g, 0, 0, r * 1.02, r * 0.26, Math.PI / 4);
      g.fill();

      g.globalAlpha = 1;
      g.fillStyle = '#ffffff';
      drawFourPointStar(g, 0, 0, r * 0.68, r * 0.2, 0);
      g.fill();
    }

    const entry: BakedProjTexture = { texture: this.fromCanvas(cv), w, h };
    this.projCache.set(key, entry);
    return entry;
  }

  getEnemyBulletTexture(color: string, coreColor: string): Texture {
    const key = `${color}|${coreColor}`;
    const hit = this.enemyBulletCache.get(key);
    if (hit) return hit;

    const S = 2;
    const size = 32;
    const c = makeCanvas(size * S, size * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.translate(size / 2, size / 2);
    const grad = g.createRadialGradient(0, 0, 1, 0, 0, 14);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, coreColor);
    grad.addColorStop(0.8, color);
    grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, 14, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(0, 0, 3.6, 0, TAU);
    g.fill();

    const tex = this.fromCanvas(c);
    this.enemyBulletCache.set(key, tex);
    return tex;
  }

  getOrbitalTexture(color: string, accentColor: string): Texture {
    const key = `${color}|${accentColor}`;
    const hit = this.orbitalCache.get(key);
    if (hit && !hit.destroyed) return hit;

    const S = 2;
    const size = 56;
    const c = makeCanvas(size * S, size * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.translate(size / 2, size / 2);

    // Layered soft luminous radial aura (zero hard outline stroke)
    const grad = g.createRadialGradient(0, 0, 1.5, 0, 0, 24);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, color);
    grad.addColorStop(0.62, rgba(accentColor, 0.55));
    grad.addColorStop(1, rgba(accentColor, 0));
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, 24, 0, TAU);
    g.fill();

    g.fillStyle = rgba(accentColor, 0.72);
    drawFourPointStar(g, 0, 0, 13.5, 3.2, Math.PI / 4);
    g.fill();

    g.fillStyle = '#ffffff';
    drawFourPointStar(g, 0, 0, 12.2, 3.4, 0);
    g.fill();

    const tex = this.fromCanvas(c);
    this.orbitalCache.set(key, tex);
    return tex;
  }

  // ------------------------------------------------------------------ Damage Glyphs
  getDamageGlyphTexture(text: string, tier: DamageTier): BakedGlyphTexture {
    const safeText = text && text.length > 0 ? text : '0';
    const key = `${tier}|${safeText}`;
    const hit = this.glyphCache.get(key);
    if (hit) {
      if (!hit.texture.destroyed) {
        // True LRU promotion: delete & re-insert at MRU tail
        this.glyphCache.delete(key);
        this.glyphCache.set(key, hit);
        return hit;
      }
      this.glyphCache.delete(key);
    }

    while (this.glyphCache.size >= GLYPH_CACHE_CAP) {
      const oldestKey = this.glyphCache.keys().next().value;
      if (oldestKey === undefined) break;
      const evicted = this.glyphCache.get(oldestKey);
      this.glyphCache.delete(oldestKey);
      if (evicted && evicted.texture && !evicted.texture.destroyed) {
        // Defer GPU destruction (double-buffered) so active pooled Sprites
        // NEVER reference a destroyed Texture mid-frame!
        this.pendingDestroyA.push(evicted.texture);
      }
    }

    const st = DAMAGE_TIERS[tier];
    const S = 2;
    const fontPx = st.size * S;
    const font = `${st.italic ? 'italic ' : ''}${st.weight} ${fontPx}px ${FONT_STACK}`;
    if (!this.probeCtx) this.probeCtx = ctx2d(makeCanvas(4, 4));
    this.probeCtx.font = font;
    const measuredW = this.probeCtx.measureText(safeText).width;
    const w = Math.max(8, Math.ceil(Number.isFinite(measuredW) ? measuredW : fontPx) + 10 * S);
    const h = Math.max(8, Math.ceil(fontPx * 1.35) + 6 * S);
    const c = makeCanvas(w, h);
    const g = ctx2d(c);
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const cx = w / 2;
    const cy = h / 2;
    g.fillStyle = st.stroke;
    g.fillText(safeText, cx + 1.5 * S, cy + 2 * S);
    g.lineJoin = 'round';
    g.lineWidth = 3.2 * S;
    g.strokeStyle = st.stroke;
    g.strokeText(safeText, cx, cy);
    const grad = g.createLinearGradient(0, cy - fontPx * 0.5, 0, cy + fontPx * 0.5);
    grad.addColorStop(0, st.fill);
    grad.addColorStop(1, st.fill2);
    g.fillStyle = grad;
    g.fillText(safeText, cx, cy);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(0, 0, w, cy - fontPx * 0.18);

    const entry: BakedGlyphTexture = {
      texture: this.fromCanvas(c),
      w: w / S,
      h: h / S,
    };
    this.glyphCache.set(key, entry);
    return entry;
  }

  /**
   * Double-buffered deferred destruction for evicted glyph textures.
   * Must be invoked at the START of PixiGameRenderer.render() AFTER hidden
   * damage sprites have been detached to Texture.EMPTY.
   */
  flushDeferredDestroys(): void {
    if (this.destroyed) return;
    if (this.pendingDestroyB.length > 0) {
      for (let i = 0; i < this.pendingDestroyB.length; i++) {
        const tex = this.pendingDestroyB[i];
        this.ownedTextures.delete(tex);
        const src = tex.source as CanvasSource | undefined;
        if (src) this.ownedSources.delete(src);
        if (!tex.destroyed) {
          try {
            tex.destroy(true);
          } catch {
            // ignore already-destroyed / context-lost errors
          }
        }
      }
      this.pendingDestroyB.length = 0;
    }
    if (this.pendingDestroyA.length > 0) {
      const tmp = this.pendingDestroyB;
      this.pendingDestroyB = this.pendingDestroyA;
      this.pendingDestroyA = tmp;
    }
  }

  // ------------------------------------------------------------------ Procedural Builders
  private buildRadialGlow(size: number, hardness: number): HTMLCanvasElement {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(Math.min(0.95, hardness), 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.32)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  private buildSparkTexture(size: number): HTMLCanvasElement {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const half = size / 2;
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.25)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    g.fillStyle = '#ffffff';
    drawFourPointStar(g, half, half, half * 0.9, half * 0.28, 0);
    g.fill();
    return c;
  }

  private buildWhiteBeam(): HTMLCanvasElement {
    const c = makeCanvas(32, 256);
    const g = ctx2d(c);
    const hg = g.createLinearGradient(0, 0, 32, 0);
    hg.addColorStop(0, 'rgba(255,255,255,0)');
    hg.addColorStop(0.5, 'rgba(255,255,255,1)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = hg;
    g.fillRect(0, 0, 32, 256);
    g.globalCompositeOperation = 'destination-in';
    const vg = g.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.7, 'rgba(0,0,0,0.72)');
    vg.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = vg;
    g.fillRect(0, 0, 32, 256);
    return c;
  }

  private buildVignette(
    size: number,
    rCol: number,
    gCol: number,
    bCol: number,
    innerFrac: number,
    outerAlpha: number
  ): HTMLCanvasElement {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const half = size * 0.5;
    const rad = Math.hypot(half, half);
    const grad = g.createRadialGradient(half, half, rad * innerFrac, half, half, rad);
    grad.addColorStop(0, `rgba(${rCol},${gCol},${bCol},0)`);
    grad.addColorStop(0.62, `rgba(${rCol},${gCol},${bCol},${(outerAlpha * 0.38).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${rCol},${gCol},${bCol},${outerAlpha.toFixed(3)})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  private buildVisionMask(size: number): HTMLCanvasElement {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const half = size * 0.5;
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(2,6,14,0)');
    grad.addColorStop(0.6, 'rgba(2,6,14,0.15)');
    grad.addColorStop(0.85, 'rgba(2,6,14,0.75)');
    grad.addColorStop(1, 'rgba(2,6,14,0.95)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }

  private buildGodRay(): HTMLCanvasElement {
    const c = makeCanvas(64, 4);
    const g = ctx2d(c);
    const lg = g.createLinearGradient(0, 0, 64, 0);
    lg.addColorStop(0, 'rgba(255,214,160,0)');
    lg.addColorStop(0.5, 'rgba(255,214,160,1)');
    lg.addColorStop(1, 'rgba(255,214,160,0)');
    g.fillStyle = lg;
    g.fillRect(0, 0, 64, 4);
    return c;
  }

  private buildVortexTexture(size: number): HTMLCanvasElement {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    g.translate(size / 2, size / 2);
    g.lineCap = 'round';
    for (let arm = 0; arm < 4; arm++) {
      g.strokeStyle = '#ffffff';
      g.beginPath();
      for (let k = 0; k <= 60; k++) {
        const u = k / 60;
        const r = 6 + u * (size * 0.46);
        const a = arm * (TAU / 4) + u * 4.2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.globalAlpha = 0.55;
      g.lineWidth = 7;
      g.stroke();
      g.globalAlpha = 0.92;
      g.lineWidth = 2;
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-in';
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, size / 2);
    rg.addColorStop(0, 'rgba(0,0,0,1)');
    rg.addColorStop(0.75, 'rgba(0,0,0,0.6)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(-size / 2, -size / 2, size, size);
    return c;
  }

  /**
   * Soft feathered translucent arcane magic circle fallback (white-based for GPU tinting).
   * Zero harsh solid circular strokes — outer perimeter dissolves smoothly into additive light.
   */
  private buildRuneRingTexture(size: number): HTMLCanvasElement {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const half = size * 0.5;
    const Rq = size * 0.46;
    g.translate(half, half);

    // 1) Soft radial light ring band (peaks near 0.84*Rq, feathers to 0 at edge)
    const band = g.createRadialGradient(0, 0, Rq * 0.22, 0, 0, Rq);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.56, 'rgba(255,255,255,0.08)');
    band.addColorStop(0.82, 'rgba(255,255,255,0.38)');
    band.addColorStop(0.92, 'rgba(255,255,255,0.22)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = band;
    g.beginPath();
    g.arc(0, 0, Rq, 0, TAU);
    g.fill();

    // 2) Inner celestial filigree petals (soft filled rays, no hard border stroke)
    g.fillStyle = 'rgba(255,255,255,0.24)';
    for (let i = 0; i < 8; i++) {
      g.save();
      g.rotate((i / 8) * TAU);
      g.beginPath();
      g.moveTo(Rq * 0.34, 0);
      g.quadraticCurveTo(Rq * 0.62, Rq * 0.072, Rq * 0.88, 0);
      g.quadraticCurveTo(Rq * 0.62, -Rq * 0.072, Rq * 0.34, 0);
      g.closePath();
      g.fill();
      g.restore();
    }

    // 3) Glowing constellation star points around the ring
    const pts = 16;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * TAU;
      const major = i % 2 === 0;
      const rr = major ? Rq * 0.84 : Rq * 0.66;
      const dotR = major ? 6.5 : 3.8;
      const dx = Math.cos(a) * rr;
      const dy = Math.sin(a) * rr;
      const dg = g.createRadialGradient(dx, dy, 0, dx, dy, dotR);
      dg.addColorStop(0, 'rgba(255,255,255,0.95)');
      dg.addColorStop(0.45, 'rgba(255,255,255,0.45)');
      dg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = dg;
      g.beginPath();
      g.arc(dx, dy, dotR, 0, TAU);
      g.fill();
    }

    // 4) Soft radial edge feather mask
    g.globalCompositeOperation = 'destination-in';
    const mask = g.createRadialGradient(0, 0, Rq * 0.64, 0, 0, half);
    mask.addColorStop(0, 'rgba(0,0,0,1)');
    mask.addColorStop(0.76, 'rgba(0,0,0,0.85)');
    mask.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = mask;
    g.fillRect(-half, -half, size, size);

    return c;
  }

  private buildFallbackPlayer(): HTMLCanvasElement {
    const c = makeCanvas(64, 64);
    const g = ctx2d(c);
    g.translate(32, 32);
    g.fillStyle = '#c4b5fd';
    g.strokeStyle = OUTLINE_COLOR;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 20, 0, TAU);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    drawFourPointStar(g, 0, 0, 12, 4, 0);
    g.fill();
    return c;
  }

  /** Crisp high-visibility fallback enemy sprite so zero hitboxes can ever turn invisible. */
  private buildFallbackEnemy(): HTMLCanvasElement {
    const c = makeCanvas(64, 64);
    const g = ctx2d(c);
    g.translate(32, 32);
    const glow = g.createRadialGradient(0, 0, 4, 0, 0, 28);
    glow.addColorStop(0, 'rgba(251, 113, 133, 0.7)');
    glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(0, 0, 28, 0, TAU);
    g.fill();

    g.fillStyle = '#f43f5e';
    g.strokeStyle = OUTLINE_COLOR;
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(0, -21);
    g.lineTo(18, 0);
    g.lineTo(0, 21);
    g.lineTo(-18, 0);
    g.closePath();
    g.fill();
    g.stroke();

    g.fillStyle = '#fff1f2';
    drawFourPointStar(g, 0, 0, 10, 3.6, 0);
    g.fill();
    return c;
  }

  /** Engraved golden-brass Merchant Shrine pedestal coin + [B] sigil badge (2x crisp). */
  private buildMerchantBadge(): HTMLCanvasElement {
    const S = 2;
    const w = 72;
    const h = 88;
    const c = makeCanvas(w * S, h * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.translate(w * 0.5, h * 0.52);

    // Warm golden pedestal halo
    const aura = g.createRadialGradient(0, -6, 3, 0, -6, 30);
    aura.addColorStop(0, 'rgba(254, 240, 138, 0.65)');
    aura.addColorStop(0.55, 'rgba(251, 191, 36, 0.24)');
    aura.addColorStop(1, 'rgba(251, 191, 36, 0)');
    g.fillStyle = aura;
    g.beginPath();
    g.arc(0, -6, 30, 0, TAU);
    g.fill();

    // Brass-and-velvet octagonal altar pedestal
    g.fillStyle = '#241436';
    g.strokeStyle = '#dfc07b';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(-18, 12);
    g.lineTo(-13, 2);
    g.lineTo(13, 2);
    g.lineTo(18, 12);
    g.lineTo(14, 20);
    g.lineTo(-14, 20);
    g.closePath();
    g.fill();
    g.stroke();

    // Pedestal brass trim line
    g.fillStyle = '#f7dfa4';
    g.fillRect(-13, 9, 26, 2.2);

    // Floating golden coin medallion above altar
    const coinY = -12;
    const coinGrad = g.createLinearGradient(-13, coinY - 13, 13, coinY + 13);
    coinGrad.addColorStop(0, '#fef9c3');
    coinGrad.addColorStop(0.45, '#fbbf24');
    coinGrad.addColorStop(1, '#b45309');
    g.fillStyle = coinGrad;
    g.strokeStyle = OUTLINE_COLOR;
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(0, coinY, 14.5, 0, TAU);
    g.fill();
    g.stroke();

    // Inner coin rim
    g.strokeStyle = '#fffbeb';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(0, coinY, 11.2, 0, TAU);
    g.stroke();

    // 4-point merchant star crest inside coin
    g.fillStyle = '#78350f';
    drawFourPointStar(g, 0, coinY, 7.6, 2.8, 0);
    g.fill();
    g.fillStyle = '#fef3c7';
    g.beginPath();
    g.arc(0, coinY, 2.2, 0, TAU);
    g.fill();

    // Crisp engraved [B] keycap plaque below pedestal
    const px = -18;
    const py = 23;
    const pw = 36;
    const ph = 15;
    g.fillStyle = '#180e28';
    g.strokeStyle = '#f7dfa4';
    g.lineWidth = 1.6;
    g.beginPath();
    g.rect(px, py, pw, ph);
    g.fill();
    g.stroke();

    g.font = `700 10px ${FONT_STACK}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fef3c7';
    g.fillText('[ B ]', 0, py + ph * 0.54);

    return c;
  }

  /** Cached crisp 2x co-op teammate name badge texture. */
  getNameTagTexture(
    name: string,
    accentColor: string,
    downed: boolean,
  ): { texture: Texture; w: number; h: number } {
    const clean = (name || 'Ally').slice(0, 18);
    const key = `${clean}|${accentColor}|${downed ? 1 : 0}`;
    const hit = this.nameTagCache.get(key);
    if (hit && !hit.texture.destroyed) return hit;

    const label = downed ? `✚ ${clean}` : clean;
    const S = 2;
    if (!this.probeCtx) {
      const probe = makeCanvas(8, 8);
      this.probeCtx = ctx2d(probe);
    }
    this.probeCtx.font = `700 11px ${FONT_STACK}`;
    const measured = this.probeCtx.measureText(label).width;
    const w = Math.min(152, Math.max(52, Math.ceil(measured) + 18));
    const h = 20;

    const c = makeCanvas(w * S, h * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.fillStyle = downed ? 'rgba(69, 10, 26, 0.92)' : 'rgba(13, 10, 28, 0.88)';
    g.strokeStyle = downed ? '#fb7185' : accentColor;
    g.lineWidth = 1.5;
    g.fillRect(0.75, 0.75, w - 1.5, h - 1.5);
    g.strokeRect(0.75, 0.75, w - 1.5, h - 1.5);

    g.font = `700 11px ${FONT_STACK}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = downed ? '#ffe4e6' : '#f8fafc';
    g.fillText(label, w * 0.5, h * 0.54, w - 10);

    const entry = { texture: this.fromCanvas(c), w, h };
    if (this.nameTagCache.size > 32) {
      // Keep cache bounded
      const firstKey = this.nameTagCache.keys().next().value;
      if (firstKey) this.nameTagCache.delete(firstKey);
    }
    this.nameTagCache.set(key, entry);
    return entry;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.pendingDestroyA.length = 0;
    this.pendingDestroyB.length = 0;
    for (const tex of this.ownedTextures) {
      if (!tex.destroyed) tex.destroy(false);
    }
    this.ownedTextures.clear();
    for (const src of this.ownedSources) {
      if (!src.destroyed) src.destroy();
    }
    this.ownedSources.clear();
    this.stageTextures.clear();
    this.stageImages.clear();
    this.playerCache.clear();
    this.enemyCache.clear();
    this.bossCache.clear();
    this.landmarkCache.clear();
    this.roleCache.clear();
    this.propCache.clear();
    this.pickupCache.clear();
    this.projCache.clear();
    this.enemyBulletCache.clear();
    this.orbitalCache.clear();
    this.glyphCache.clear();
    this.nameTagCache.clear();
    this.bossSheetConfigs.clear();
    this.customBossSheets.clear();
    this.customBossImages.clear();
    this.customBossTextures.clear();
    this.customBossFlashTextures.clear();
    this.fanMascotConfigs.clear();
    this.fanMascotImages.clear();
    this.fanMascotSheets.clear();
    this.eventManifestUrls.clear();
    this.customEventImages.clear();
    this.customEventTextures.clear();
    this.vfxManifestUrls.clear();
    this.customVfxImages.clear();
    this.customVfxTextures.clear();
    this.probeCtx = null;
    this.santaJensenFallback = null;
    this.decalTextures = null;
    this.fogTexture = null;
  }
}
