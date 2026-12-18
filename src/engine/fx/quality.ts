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
}

const HIGH: RenderQuality = {
  level: 'high',
  particleCap: 1400,
  damageNumberCap: 96,
  lightmapScale: 0.35,
  maxLights: 72,
  bloom: true,
  fogLayers: 2,
  ySort: true,
  trails: true,
  ambient: true,
  decals: true,
  shakeScale: 1,
  flashScale: 1,
  maxDpr: 2,
  particleScale: 1,
};

const LOW: RenderQuality = {
  level: 'low',
  particleCap: 450,
  damageNumberCap: 40,
  lightmapScale: 0.25,
  maxLights: 24,
  bloom: false,
  fogLayers: 1,
  ySort: false,
  trails: false,
  ambient: false,
  decals: true,
  shakeScale: 0.45,
  flashScale: 0.4,
  maxDpr: 1.25,
  particleScale: 0.45,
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

/** DPR the canvas should use for the current quality (≤ 2 always). */
export function renderDpr(): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  return Math.min(dpr, renderQuality.maxDpr, 2);
}

// apply URL override at module load
{
  const forced = urlOverride();
  if (forced) setRenderQuality(forced);
}
