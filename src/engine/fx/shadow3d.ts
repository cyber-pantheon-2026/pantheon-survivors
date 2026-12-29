/**
 * shadow3d.ts — Lightweight Godot-style 3-axis (X, Y, Z) 2D soft shadow math.
 *
 * Projects height-aware soft directional & local point-light shadows from
 * (worldX, worldY, zHeight) onto the ground plane using:
 *   1. Stage ambient directional light vector (lx, ly, lz)
 *   2. Nearest active local point light (Torch Pillars, Merchant Shrine, Player lantern)
 *
 * Zero per-frame heap allocation: callers pass a reusable `ProjectedShadow3D`
 * scratch struct.
 */

export interface ShadowLight3D {
  x: number;
  y: number;
  z: number;       // light elevation above ground plane (px)
  radius: number;  // effective light reach on ground (px)
  strength: number; // 0..1 shadow cast weight
}

export interface ProjectedShadow3D {
  /** World X center of projected shadow ellipse */
  cx: number;
  /** World Y center of projected shadow ellipse */
  cy: number;
  /** Shadow major axis (along cast direction) */
  length: number;
  /** Shadow minor axis (perpendicular width) */
  width: number;
  /** Rotation angle in radians */
  rotation: number;
  /** Soft shadow opacity (0..0.7) */
  alpha: number;
}

/**
 * Default elevated moon/cathedral directional light direction (normalized X, Y, Z).
 * Light comes from upper-left-front (-0.52, -0.44, 0.73), casting soft shadows
 * down-right (+x, +y) with realistic Z-height length scaling.
 */
const AMBIENT_DIR_X = 0.52;
const AMBIENT_DIR_Y = 0.38;
const AMBIENT_Z_RATIO = 0.78;

/**
 * Computes a soft 3-axis projected ground shadow for an object at `(x, groundY)`
 * with physical height `zHeight` and base width `baseRadius`.
 */
export function computeProjectedShadow3D(
  x: number,
  groundY: number,
  zHeight: number,
  baseRadius: number,
  lights: readonly ShadowLight3D[],
  lightCount: number,
  out: ProjectedShadow3D,
): void {
  // Start with soft ambient directional light projection
  let castX = AMBIENT_DIR_X * zHeight * AMBIENT_Z_RATIO;
  let castY = AMBIENT_DIR_Y * zHeight * AMBIENT_Z_RATIO;
  let dominantWeight = 0;

  // Blend toward the strongest nearby 3D point light (e.g. Torch Pillar flame at z=68)
  for (let i = 0; i < lightCount; i++) {
    const L = lights[i];
    const dx = x - L.x;
    const dy = groundY - L.y;
    const d2 = dx * dx + dy * dy;
    const r2 = L.radius * L.radius;
    if (d2 >= r2 || d2 < 25) continue;

    const dist = Math.sqrt(d2);
    const falloff = 1 - dist / L.radius;
    const weight = falloff * falloff * L.strength;
    if (weight <= dominantWeight) continue;
    dominantWeight = weight;

    // 3-axis ray projection: shadow length = zHeight * (dist / max(24, lightZ - zHeight*0.35))
    const effLightZ = Math.max(28, L.z - zHeight * 0.25);
    const projectedLen = Math.min(zHeight * 1.45, (zHeight * dist) / effLightZ);
    const dirX = dx / dist;
    const dirY = dy / dist;

    // Smooth blend between ambient directional sun/moon & local torch light
    const t = Math.min(0.82, weight * 0.95);
    castX = castX * (1 - t) + dirX * projectedLen * t;
    castY = castY * (1 - t) + dirY * projectedLen * t;
  }

  const len = Math.hypot(castX, castY);
  const clampedLen = Math.min(Math.max(baseRadius * 1.2, len + baseRadius * 0.85), zHeight * 1.65 + baseRadius);
  const rot = len > 0.5 ? Math.atan2(castY, castX) : 0.58;

  // Center the soft shadow ellipse halfway along the cast vector from the feet
  out.cx = x + castX * 0.42;
  out.cy = groundY + castY * 0.42;
  out.length = clampedLen * 1.55;
  out.width = Math.max(12, baseRadius * 1.72);
  out.rotation = rot;
  out.alpha = Math.min(0.56, 0.26 + Math.min(0.2, zHeight / 320) + dominantWeight * 0.14);
}
