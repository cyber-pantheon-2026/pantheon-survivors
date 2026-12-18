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
} from '../../types/game';
import { getSprite8Image, isSprite8Ready, type Dir8 } from '../../data/sprites8';
import { CHEST_TIER_COLOR, drawEnemyBody, drawFourPointStar } from '../renderer';
import { ctx2d, getOutlined, getShadowSprite, getSilhouette, makeCanvas } from '../fx/canvasCache';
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

  // Entity caches
  private readonly playerCache = new Map<string, BakedPlayerTexture>();
  private readonly enemyCache = new Map<string, BakedEnemyTexture>();
  private readonly roleCache = new Map<string, BakedPropTexture>();
  private readonly propCache = new Map<PropKind, BakedPropTexture>();
  private readonly pickupCache = new Map<string, { texture: Texture; w: number; h: number }>();
  private readonly projCache = new Map<string, BakedProjTexture>();
  private readonly enemyBulletCache = new Map<string, Texture>();
  private readonly orbitalCache = new Map<string, Texture>();
  private readonly glyphCache = new Map<string, BakedGlyphTexture>();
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
    this.preloadStageTile(initialStyle);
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
  getPlayerTextures(p: PlayerRenderState, dir: Dir8): BakedPlayerTexture | null {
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

  // ------------------------------------------------------------------ Pickups
  getPickupTexture(kind: PickupKind, chestTier = 'common'): { texture: Texture; w: number; h: number } {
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

  // ------------------------------------------------------------------ Projectiles
  getProjectileTexture(p: ProjectileEntity): BakedProjTexture {
    const rq = Math.max(2, Math.round(p.radius));
    const lq = Math.max(8, Math.round(p.length / 8) * 8);
    const usesLen = p.kind === 'tidal_beam' || p.kind === 'celestial_lance' || p.kind === 'frost_shard';
    const key = `${p.kind}|${p.color}|${p.accentColor}|${rq}|${usesLen ? lq : 0}`;
    const hit = this.projCache.get(key);
    if (hit) return hit;

    const S = 2;
    let w = rq * 3;
    let h = rq * 3;
    const kind: PlayerProjectileKind = p.kind;
    if (kind === 'star_bolt') {
      w = h = rq * 4;
    } else if (kind === 'dragon_wave') {
      w = h = rq * 3.6;
    } else if (kind === 'tidal_beam') {
      w = lq * 1.2;
      h = rq * 1.8;
    } else if (kind === 'celestial_lance') {
      w = lq * 1.3;
      h = rq * 1.8;
    } else if (kind === 'crimson_scythe') {
      w = h = rq * 3.2;
    } else if (kind === 'frost_shard') {
      w = Math.max(lq * 1.15, rq * 3.4);
      h = rq * 2.2;
    } else {
      w = h = rq * 2.9;
    }

    const cv = makeCanvas(w * S, h * S);
    const g = ctx2d(cv);
    g.scale(S, S);
    g.translate(w / 2, h / 2);
    const r = rq;

    if (kind === 'star_bolt') {
      const grad = g.createRadialGradient(0, 0, 1, 0, 0, r * 1.8);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, p.color);
      grad.addColorStop(1, 'rgba(251, 114, 153, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, r * 1.8, 0, TAU);
      g.fill();
      g.fillStyle = '#ffffff';
      drawFourPointStar(g, 0, 0, r * 1.15, r * 0.35, 0);
      g.fill();
    } else if (kind === 'dragon_wave') {
      const wR = r * 1.45;
      g.lineCap = 'round';
      g.strokeStyle = p.accentColor;
      g.lineWidth = 8;
      g.globalAlpha = 0.45;
      g.beginPath();
      g.arc(-wR * 0.4, 0, wR, -0.85, 0.85);
      g.stroke();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      g.globalAlpha = 0.95;
      g.beginPath();
      g.arc(-wR * 0.4, 0, wR, -0.78, 0.78);
      g.stroke();
    } else if (kind === 'tidal_beam') {
      const len = lq;
      const lg = g.createLinearGradient(-len * 0.6, 0, len * 0.5, 0);
      lg.addColorStop(0, 'rgba(56, 189, 248, 0)');
      lg.addColorStop(0.35, p.color);
      lg.addColorStop(0.85, p.accentColor);
      lg.addColorStop(1, '#ffffff');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(len * 0.55, 0);
      g.lineTo(-len * 0.55, -r * 0.75);
      g.lineTo(-len * 0.4, 0);
      g.lineTo(-len * 0.55, r * 0.75);
      g.closePath();
      g.fill();
      g.strokeStyle = '#e0f2fe';
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-len * 0.45, 0);
      g.lineTo(len * 0.52, 0);
      g.stroke();
    } else if (kind === 'celestial_lance') {
      const len = lq;
      g.fillStyle = 'rgba(251, 191, 36, 0.35)';
      g.beginPath();
      g.ellipse(0, 0, len * 0.62, r * 0.75, 0, 0, TAU);
      g.fill();
      g.fillStyle = p.color;
      g.strokeStyle = '#fef9c3';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(len * 0.6, 0);
      g.lineTo(len * 0.1, -r * 0.62);
      g.lineTo(-len * 0.55, 0);
      g.lineTo(len * 0.1, r * 0.62);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (kind === 'crimson_scythe') {
      // Whirling obsidian-crimson crescent scythe blade
      g.strokeStyle = p.accentColor || '#fda4af';
      g.globalAlpha = 0.42;
      g.lineWidth = 3.5;
      g.beginPath();
      g.arc(0, 0, r * 1.18, 0, TAU);
      g.stroke();
      g.globalAlpha = 1;
      // Curved double reaper crescent
      for (let side = 0; side < 2; side++) {
        g.save();
        g.rotate(side * Math.PI);
        g.fillStyle = p.color || '#f43f5e';
        g.strokeStyle = '#fff1f2';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(0, -r * 0.25);
        g.quadraticCurveTo(r * 1.2, -r * 1.15, r * 1.35, r * 0.3);
        g.quadraticCurveTo(r * 0.65, -r * 0.35, 0, r * 0.2);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      }
      g.fillStyle = '#1a0f24';
      g.strokeStyle = '#fbbf24';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(0, 0, r * 0.32, 0, TAU);
      g.fill();
      g.stroke();
    } else if (kind === 'frost_shard') {
      // Faceted crystalline ice lance
      const len = Math.max(lq * 0.9, r * 2.6);
      g.fillStyle = 'rgba(125, 211, 252, 0.35)';
      g.beginPath();
      g.ellipse(0, 0, len * 0.55, r * 0.85, 0, 0, TAU);
      g.fill();
      g.fillStyle = p.color || '#7dd3fc';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(len * 0.52, 0);
      g.lineTo(len * 0.05, -r * 0.68);
      g.lineTo(-len * 0.5, 0);
      g.lineTo(len * 0.05, r * 0.68);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#f0f9ff';
      g.beginPath();
      g.moveTo(len * 0.36, 0);
      g.lineTo(len * 0.05, -r * 0.3);
      g.lineTo(-len * 0.25, 0);
      g.lineTo(len * 0.05, r * 0.3);
      g.closePath();
      g.fill();
    } else {
      // prism_boomerang
      g.strokeStyle = p.accentColor;
      g.globalAlpha = 0.55;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(0, 0, r * 0.92, 0, TAU);
      g.stroke();
      g.globalAlpha = 1;
      g.fillStyle = p.color;
      g.strokeStyle = '#ffffff';
      g.lineWidth = 1.5;
      drawFourPointStar(g, 0, 0, r * 1.25, r * 0.38, 0);
      g.fill();
      g.stroke();
      g.fillStyle = '#fef3c7';
      g.beginPath();
      g.arc(0, 0, r * 0.28, 0, TAU);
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
    if (hit) return hit;

    const S = 2;
    const size = 48;
    const c = makeCanvas(size * S, size * S);
    const g = ctx2d(c);
    g.scale(S, S);
    g.translate(size / 2, size / 2);
    const grad = g.createRadialGradient(0, 0, 2, 0, 0, 19);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, color);
    grad.addColorStop(0.7, accentColor);
    grad.addColorStop(1, 'rgba(79, 172, 254, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, 19, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    drawFourPointStar(g, 0, 0, 11.5, 3.5, 0);
    g.fill();
    g.strokeStyle = accentColor;
    g.lineWidth = 1.5;
    drawFourPointStar(g, 0, 0, 8.5, 2.5, Math.PI / 4);
    g.stroke();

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

  private buildRuneRingTexture(size: number): HTMLCanvasElement {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    const Rq = size * 0.47;
    g.translate(size / 2, size / 2);
    g.strokeStyle = '#ffffff';
    g.fillStyle = '#ffffff';
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(0, 0, Rq - 1, 0, TAU);
    g.stroke();
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(0, 0, Rq - 15, 0, TAU);
    g.stroke();
    const glyphs = 24;
    const ticks = glyphs * 4;
    for (let i = 0; i < ticks; i++) {
      const a = (i / ticks) * TAU;
      const long = i % 4 === 0;
      g.lineWidth = long ? 1.8 : 0.9;
      g.beginPath();
      g.moveTo(Math.cos(a) * (Rq - 3), Math.sin(a) * (Rq - 3));
      g.lineTo(Math.cos(a) * (Rq - (long ? 13 : 7)), Math.sin(a) * (Rq - (long ? 13 : 7)));
      g.stroke();
    }
    for (let i = 0; i < glyphs; i++) {
      const a = ((i + 0.5) / glyphs) * TAU;
      g.save();
      g.rotate(a);
      g.translate(Rq - 8, 0);
      g.rotate(Math.PI / 2);
      g.lineWidth = 1.2;
      const s = (i * 7919) % 5;
      g.beginPath();
      if (s === 0) {
        g.moveTo(-3, 3);
        g.lineTo(0, -3);
        g.lineTo(3, 3);
      } else if (s === 1) {
        g.moveTo(-3, -3);
        g.lineTo(3, -3);
        g.moveTo(0, -3);
        g.lineTo(0, 3);
      } else if (s === 2) {
        g.arc(0, 0, 2.6, 0, TAU);
      } else if (s === 3) {
        g.moveTo(-3, 0);
        g.lineTo(3, 0);
        g.moveTo(-1.5, -3);
        g.lineTo(-1.5, 3);
      } else {
        g.moveTo(-3, 3);
        g.lineTo(-3, -3);
        g.lineTo(3, 3);
        g.lineTo(3, -3);
      }
      g.stroke();
      g.restore();
    }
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
    this.roleCache.clear();
    this.propCache.clear();
    this.pickupCache.clear();
    this.projCache.clear();
    this.enemyBulletCache.clear();
    this.orbitalCache.clear();
    this.glyphCache.clear();
    this.decalTextures = null;
    this.fogTexture = null;
  }
}
