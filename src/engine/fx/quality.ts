/**
 * quality.ts — render quality budget ("reduce effects" flag).
 *
 * One mutable singleton read by every FX module on the hot path (no per-frame
 * allocation, no prop drilling). GameEngine / UI call `setRenderQuality()`
 * when the user toggles "reduce effects"; `?fx=low` / `?fx=high` in the URL
 * overrides for testing.
 */

export type RenderQualityLevel = 'high' | 'low';

export interface RenderQuality {
  level: RenderQualityLevel;
  /** hard cap on live particles (pool capacity is the max of both levels) */
  particleCap: number;
  /** live damage numbers on screen */
  damageNumberCap: number;
  /** lightmap resolution relative to the CSS-pixel viewport */
  lightmapScale: number;
  maxLights: number;
  /** additive bloom re-pass of bright lights */
  bloom: boolean;
  /** drifting fog layers (0..2) */
  fogLayers: number;
  /** y-sort the horde for depth (costs a sort per frame) */
  ySort: boolean;
  /** projectile ribbon trails */
  trails: boolean;
  /** stage ambient motes / specials */
  ambient: boolean;
  /** world-anchored floor decals */
  decals: boolean;
  /** multiplier on screen shake trauma */
  shakeScale: number;
  /** multiplier on full-screen flash alpha */
  flashScale: number;
  /** max device-pixel-ratio the canvas backing store should use */
  maxDpr: number;
  /** particle count multiplier for presets */
  particleScale: number;
  /** hard backing-store pixel budget (width * height * dpr^2) */
  maxPixels: number;
}

const HIGH: RenderQuality = {
  level: 'high',
  particleCap: 420,
  damageNumberCap: 64,
  lightmapScale: 0.25,
  maxLights: 32,
  bloom: true,
  fogLayers: 1,
  ySort: true,
  trails: true,
  ambient: true,
  decals: true,
  shakeScale: 1,
  flashScale: 1,
  maxDpr: 1.25,
  particleScale: 0.75,
  maxPixels: 1_250_000,
};

const LOW: RenderQuality = {
  level: 'low',
  particleCap: 260,
  damageNumberCap: 36,
  lightmapScale: 0.2,
  maxLights: 16,
  bloom: false,
  fogLayers: 0,
  ySort: false,
  trails: false,
  ambient: false,
  decals: true,
  shakeScale: 0.45,
  flashScale: 0.4,
  maxDpr: 1.0,
  particleScale: 0.4,
  maxPixels: 920_000,
};

/** Live settings object (mutated in place — safe to cache the reference). */
export const renderQuality: RenderQuality = { ...HIGH };

function urlOverride(): RenderQualityLevel | null {
  try {
    if (typeof window === 'undefined') return null;
    const v = new URLSearchParams(window.location.search).get('fx');
    return v === 'low' || v === 'high' ? v : null;
  } catch {
    return null;
  }
}

export function setRenderQuality(level: RenderQualityLevel): void {
  const forced = urlOverride();
  Object.assign(renderQuality, (forced ?? level) === 'low' ? LOW : HIGH);
}

/** Convenience for UI: boolean "reduce effects" flag. */
export function setReduceEffects(reduce: boolean): void {
  setRenderQuality(reduce ? 'low' : 'high');
}

/**
 * DPR the canvas should use for the current quality (bounded by maxDpr, 1.5,
 * optional adaptive scaleMul, and maxPixels when viewport dimensions are given).
 */
export function renderDpr(width?: number, height?: number, scaleMul = 1): number {
  const deviceDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  let dpr = Math.min(deviceDpr, renderQuality.maxDpr, 1.5) * scaleMul;
  if (width && height && width > 0 && height > 0) {
    const pixelCapDpr = Math.sqrt(renderQuality.maxPixels / (width * height));
    if (pixelCapDpr < dpr) dpr = pixelCapDpr;
  }
  return Math.max(0.65, dpr);
}

// apply URL override at module load
{
  const forced = urlOverride();
  if (forced) setRenderQuality(forced);
}
