/**
 * aura.ts — Saintess Sanctuary aura + boss/miniboss presence magic circles,
 * rendered with soft additive radial bloom, custom RGBA VFX sprites (zero-404
 * manifest-gated), and outline-free feathered procedural fallbacks.
 */
import type { SanctuaryAuraState } from '../renderer';
import {
  BoundedCache,
  ctx2d,
  getGlowSprite,
  makeCanvas,
  registerCanvasCacheClearer,
  rgba,
} from './canvasCache';

export type VfxAssetKey =
  | 'aura_starlight_circle'
  | 'aura_frost_nova'
  | 'aura_crimson_storm'
  | 'proj_star_orb'
  | 'proj_arcane_blade'
  | 'proj_cyber_bolt'
  | 'proj_lotus_petal'
  | 'proj_whale_wave';

interface VfxManifestShape {
  textures?: Record<string, string | boolean>;
  sprites?: Record<string, string | boolean>;
  files?: Record<string, string | boolean>;
}

const TAU = Math.PI * 2;
const ringCache = new BoundedCache<HTMLCanvasElement>(16);
registerCanvasCacheClearer(() => ringCache.clear());

// Shared zero-404 Canvas2D VFX manifest loader (never fires requests for unlisted keys)
let vfxManifestState: 'idle' | 'loading' | 'ready' = 'idle';
const vfxManifestUrls = new Map<string, string>();
const vfxImages = new Map<string, HTMLImageElement | 'missing'>();

function resolveVfxBaseUrl(): string {
  try {
    const base = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env?.BASE_URL;
    return base && typeof base === 'string' ? base : '/';
  } catch {
    return '/';
  }
}

function ensureVfxManifest2D(): void {
  if (vfxManifestState !== 'idle') return;
  vfxManifestState = 'loading';
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    vfxManifestState = 'ready';
    return;
  }
  const baseUrl = resolveVfxBaseUrl();
  const manifestUrl = `${baseUrl}vfx/vfx_manifest.json`;
  try {
    void fetch(manifestUrl, { cache: 'no-cache' })
      .then(async (res) => {
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') ?? '';
        const text = await res.text();
        if (!contentType.includes('json') && !text.trim().startsWith('{')) return;
        const parsed = JSON.parse(text) as VfxManifestShape & Record<string, unknown>;
        const mapObj = parsed?.textures ?? parsed?.sprites ?? parsed?.files ?? parsed;
        if (!mapObj || typeof mapObj !== 'object') return;
        for (const [key, val] of Object.entries(mapObj)) {
          if (!key) continue;
          let url: string | null = null;
          if (val === true) {
            url = `${baseUrl}vfx/${key}.png`;
          } else if (typeof val === 'string' && val.trim().length > 0) {
            const raw = val.trim();
            url =
              raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('/')
                ? raw
                : raw.startsWith('vfx/')
                  ? `${baseUrl}${raw}`
                  : `${baseUrl}vfx/${raw}`;
          }
          if (url) vfxManifestUrls.set(key, url);
        }
      })
      .catch(() => {
        // Silently ignore missing manifest; soft procedural fallbacks remain active
      })
      .finally(() => {
        vfxManifestState = 'ready';
      });
  } catch {
    vfxManifestState = 'ready';
  }
}

/**
 * Returns a ready HTMLImageElement for a custom RGBA VFX sprite listed in
 * `public/vfx/vfx_manifest.json`, or null while loading / unlisted (zero 404s).
 */
export function getCustomVfxImage(key: VfxAssetKey): HTMLImageElement | null {
  ensureVfxManifest2D();
  const url = vfxManifestUrls.get(key);
  if (!url) return null;
  const existing = vfxImages.get(key);
  if (existing === 'missing') return null;
  if (!existing) {
    const img = new Image();
    img.decoding = 'async';
    img.onerror = () => {
      vfxImages.set(key, 'missing');
    };
    img.src = url;
    vfxImages.set(key, img);
    return null;
  }
  if (!existing.complete || existing.naturalWidth === 0 || existing.naturalHeight === 0) return null;
  return existing;
}

/**
 * Bake a soft, outline-free luminous arcane magic circle of radius R (px).
 * Uses feathered radial glow bands + translucent filigree rays (no harsh solid border).
 */
export function getSoftMagicCircle(R: number, color: string, glyphs = 16): HTMLCanvasElement {
  const Rq = Math.max(36, Math.round(R / 10) * 10);
  const key = `soft|${Rq}|${color}|${glyphs}`;
  const hit = ringCache.get(key);
  if (hit) return hit;

  const pad = 10;
  const size = (Rq + pad) * 2;
  const c = makeCanvas(size, size);
  const g = ctx2d(c);
  const cx = size / 2;
  const cy = size / 2;
  g.translate(cx, cy);

  // 1) Soft luminous radial halo band (peaks smoothly near rim, dissolves to 0 at edge)
  const halo = g.createRadialGradient(0, 0, Rq * 0.25, 0, 0, Rq);
  halo.addColorStop(0, rgba(color, 0));
  halo.addColorStop(0.58, rgba(color, 0.08));
  halo.addColorStop(0.82, rgba(color, 0.34));
  halo.addColorStop(0.92, rgba(color, 0.22));
  halo.addColorStop(1, rgba(color, 0));
  g.fillStyle = halo;
  g.beginPath();
  g.arc(0, 0, Rq, 0, TAU);
  g.fill();

  // 2) Inner translucent celestial petals / starlight filigree (filled wedges, no hard outline)
  g.fillStyle = rgba(color, 0.24);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    g.save();
    g.rotate(a);
    g.beginPath();
    g.moveTo(Rq * 0.32, 0);
    g.quadraticCurveTo(Rq * 0.62, Rq * 0.075, Rq * 0.88, 0);
    g.quadraticCurveTo(Rq * 0.62, -Rq * 0.075, Rq * 0.32, 0);
    g.closePath();
    g.fill();
    g.restore();
  }

  // 3) Soft orbiting starlight dots along inner & outer constellations
  const dots = Math.max(8, glyphs);
  for (let i = 0; i < dots; i++) {
    const a = (i / dots) * TAU;
    const major = i % 2 === 0;
    const rr = major ? Rq * 0.84 : Rq * 0.66;
    const dotR = major ? 3.2 : 1.9;
    const dx = Math.cos(a) * rr;
    const dy = Math.sin(a) * rr;
    const dg = g.createRadialGradient(dx, dy, 0, dx, dy, dotR * 2.4);
    dg.addColorStop(0, '#ffffff');
    dg.addColorStop(0.45, rgba(color, 0.8));
    dg.addColorStop(1, rgba(color, 0));
    g.fillStyle = dg;
    g.beginPath();
    g.arc(dx, dy, dotR * 2.4, 0, TAU);
    g.fill();
  }

  // 4) Soft radial edge feather mask so outer perimeter is 100% seamless
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(0, 0, Rq * 0.65, 0, 0, Rq + pad * 0.6);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(0.75, 'rgba(0,0,0,0.85)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(-cx, -cy, size, size);

  return ringCache.set(key, c);
}

/** World-space. Soft additive arcane Sanctuary aura with zero harsh circular stroke outlines. */
export function drawSanctuaryAuraFx(
  ctx: CanvasRenderingContext2D,
  aura: SanctuaryAuraState,
  px: number,
  py: number,
  time: number
): void {
  if (!aura.active || aura.radius <= 0) return;
  const r = aura.radius;
  const breathe = 1 + 0.025 * Math.sin(time * 2.4);
  const drawR = r * breathe;
  const mainCol = aura.color.startsWith('#') ? aura.color : '#fbbf24';
  const accCol = aura.accent.startsWith('#') ? aura.accent : '#fef3c7';

  ctx.save();
  ctx.translate(px, py);
  ctx.globalCompositeOperation = 'lighter';

  // 1) Soft warm radial ground bloom (center-weighted, dissolves cleanly at edge)
  ctx.globalAlpha = 0.22;
  const glow = getGlowSprite(mainCol, 0.06, 128);
  ctx.drawImage(glow, -drawR * 1.08, -drawR * 1.08, drawR * 2.16, drawR * 2.16);

  // 2) Primary rotating translucent arcane magic circle (RGBA sprite or soft procedural fallback)
  const customCircle = getCustomVfxImage('aura_starlight_circle');
  if (customCircle) {
    ctx.globalAlpha = 0.62;
    ctx.save();
    ctx.rotate(time * 0.22);
    const sz = drawR * 2.12;
    ctx.drawImage(customCircle, -sz * 0.5, -sz * 0.5, sz, sz);
    ctx.restore();

    // Counter-rotating inner celestial filigree layer for parallax depth
    ctx.globalAlpha = 0.3;
    ctx.save();
    ctx.rotate(-time * 0.36);
    const innerSz = drawR * 1.32;
    ctx.drawImage(customCircle, -innerSz * 0.5, -innerSz * 0.5, innerSz, innerSz);
    ctx.restore();
  } else {
    const outer = getSoftMagicCircle(r, accCol, 16);
    ctx.globalAlpha = 0.65;
    ctx.save();
    ctx.rotate(time * 0.24);
    ctx.drawImage(outer, -outer.width * 0.5 * breathe, -outer.height * 0.5 * breathe, outer.width * breathe, outer.height * breathe);
    ctx.restore();

    const inner = getSoftMagicCircle(r * 0.62, mainCol, 12);
    ctx.globalAlpha = 0.36;
    ctx.save();
    ctx.rotate(-time * 0.38);
    ctx.drawImage(inner, -inner.width * 0.5, -inner.height * 0.5);
    ctx.restore();
  }

  // 3) Subtle drifting star motes around the aura perimeter (soft glow dots, zero hard stroke)
  const moteGlow = getGlowSprite(accCol, 0.3, 32);
  for (let i = 0; i < 8; i++) {
    const a = time * (0.35 + (i % 3) * 0.08) + (i * TAU) / 8;
    const dist = drawR * (0.72 + 0.22 * Math.sin(time * 1.4 + i * 2.1));
    const tw = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(time * 4.2 + i * 1.7));
    const mr = 5.5 + (i % 3) * 2.2;
    ctx.globalAlpha = tw * 0.72;
    ctx.drawImage(moteGlow, Math.cos(a) * dist - mr, Math.sin(a) * dist - mr, mr * 2, mr * 2);
  }

  ctx.restore();
}

/**
 * Boss / miniboss presence: soft additive arcane magic circle + pulsing ground bloom
 * (zero harsh dashed/solid outline). Call in drawEnemy BEFORE the body (ground layer).
 */
export function drawBossPresence(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  isBoss: boolean,
  time: number
): void {
  const col = isBoss ? '#e2475f' : '#e0b25a';
  const R = radius * (isBoss ? 1.65 : 1.45);
  const customCircle = getCustomVfxImage(isBoss ? 'aura_crimson_storm' : 'aura_starlight_circle');

  ctx.save();
  ctx.translate(x, y + radius * 0.55);
  ctx.scale(1, 0.45);
  ctx.globalCompositeOperation = 'lighter';

  // Soft pulsing ground bloom
  ctx.globalAlpha = 0.22 + 0.08 * Math.sin(time * 3);
  const glow = getGlowSprite(col, 0.1, 96);
  ctx.drawImage(glow, -R * 1.1, -R * 1.1, R * 2.2, R * 2.2);

  // Rotating arcane magic circle
  ctx.globalAlpha = isBoss ? 0.68 : 0.58;
  ctx.rotate(time * (isBoss ? -0.45 : 0.55));
  if (customCircle) {
    ctx.drawImage(customCircle, -R, -R, R * 2, R * 2);
  } else {
    const ring = getSoftMagicCircle(R, col, isBoss ? 16 : 12);
    ctx.drawImage(ring, -ring.width * 0.5, -ring.height * 0.5);
  }
  ctx.restore();
}
