import type { MerchantShrineState } from '../types/game';
import { hash2D } from './fx/canvasCache';

export type LandmarkKind = 'pillar' | 'lantern' | 'arch' | 'statue' | 'bench' | 'mosaic';

/** Must match PixiStageRenderer.ts & renderer.ts deterministic landmark grid 1:1. */
export const LANDMARK_CELL = 440;
export const LANDMARK_PLAZA_RADIUS = 260;
export const LANDMARK_PLAZA_RADIUS_SQ = LANDMARK_PLAZA_RADIUS * LANDMARK_PLAZA_RADIUS;

export interface LandmarkCollisionOut {
  x: number;
  y: number;
  collided: boolean;
}

export interface SolidLandmarkCircle {
  kind: Exclude<LandmarkKind, 'mosaic'>;
  x: number;
  y: number;
  radius: number;
  landmarkX: number;
  landmarkY: number;
}

const SHRINE_SAFE_CHECK = (shrine: MerchantShrineState | null | undefined): boolean =>
  Boolean(shrine && Number.isFinite(shrine.x) && Number.isFinite(shrine.y));

/**
 * Push a circle (px, py, entityR) cleanly out of a solid circle (cx, cy, obsR).
 * Slides smoothly along the tangent with zero snagging or jitter.
 */
function pushOutCircle(
  out: LandmarkCollisionOut,
  entityR: number,
  cx: number,
  cy: number,
  obsR: number,
): void {
  const minDist = entityR + obsR;
  const dx = out.x - cx;
  const dy = out.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minDist * minDist) return;

  out.collided = true;
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    const inv = minDist / d;
    out.x = cx + dx * inv;
    out.y = cy + dy * inv;
  } else {
    // Degenerate center overlap: push gently downward-right along +x
    out.x = cx + minDist;
    out.y = cy;
  }
}

/**
 * Zero-GC deterministic circle-vs-landmark collision resolver.
 * Uses the exact same cell grid & hashes as PixiStageRenderer / Canvas2D renderer:
 * - Upright 3D landmarks (`pillar`, `lantern`, `statue`, `bench`, `arch` twin side-pillars)
 *   act as solid circular colliders aligned with their contact shadows.
 * - `mosaic` flat floor medallions remain 100% walkable.
 * - Origin spawn plaza (r=260) and Merchant Shrine plaza (r=260) are always clear.
 */
export function resolveLandmarkCollision(
  x: number,
  y: number,
  entityRadius: number,
  shrine: MerchantShrineState | null | undefined,
  out: LandmarkCollisionOut,
): boolean {
  out.x = x;
  out.y = y;
  out.collided = false;

  const hasShrine = SHRINE_SAFE_CHECK(shrine);
  const sx = hasShrine ? shrine!.x : 0;
  const sy = hasShrine ? shrine!.y : 0;

  const centerCx = Math.floor(x / LANDMARK_CELL);
  const centerCy = Math.floor(y / LANDMARK_CELL);

  // Two lightweight passes guarantee zero residual overlap even near twin-circle benches/arches
  for (let pass = 0; pass < 2; pass++) {
    let hitThisPass = false;
    for (let cy = centerCy - 1; cy <= centerCy + 1; cy++) {
      for (let cx = centerCx - 1; cx <= centerCx + 1; cx++) {
        const h0 = hash2D(cx, cy);
        if (h0 > 0.72) continue;

        const h1 = hash2D(cx * 37 + 101, cy * 13 + 53);
        const h2 = hash2D(cx * 17 - 89, cy * 41 + 29);
        const wx = (cx + 0.16 + h1 * 0.68) * LANDMARK_CELL;
        const wy = (cy + 0.16 + h2 * 0.68) * LANDMARK_CELL;

        // Exclude origin spawn plaza & Merchant Shrine plaza
        if (wx * wx + wy * wy < LANDMARK_PLAZA_RADIUS_SQ) continue;
        if (hasShrine) {
          const sdx = wx - sx;
          const sdy = wy - sy;
          if (sdx * sdx + sdy * sdy < LANDMARK_PLAZA_RADIUS_SQ) continue;
        }

        // Fast broadphase AABB reject (largest landmark footprint + entity < 120px)
        const bdx = out.x - wx;
        const bdy = out.y - wy;
        if (bdx < -120 || bdx > 120 || bdy < -120 || bdy > 120) continue;

        const hKind = hash2D(cx * 53 + 11, cy * 29 - 67);
        if (hKind >= 0.85) continue; // 'mosaic' flat floor decal — walkable!

        const sc = 0.92 + 0.18 * hash2D(cx + 313, cy - 197);
        const prevCollided: boolean = out.collided;
        out.collided = false;

        if (hKind < 0.24) {
          // 'pillar' (68×100, base at y+24)
          pushOutCircle(out, entityRadius, wx, wy + 24 * sc, 20 * sc);
        } else if (hKind < 0.44) {
          // 'lantern' (56×96, base at y+26)
          pushOutCircle(out, entityRadius, wx, wy + 26 * sc, 14 * sc);
        } else if (hKind < 0.58) {
          // 'arch' (118×104) — twin side pillars; center archway stays wide & walkable!
          pushOutCircle(out, entityRadius, wx - 42 * sc, wy + 26 * sc, 15 * sc);
          pushOutCircle(out, entityRadius, wx + 42 * sc, wy + 26 * sc, 15 * sc);
        } else if (hKind < 0.72) {
          // 'statue' (80×108, pedestal base at y+26)
          pushOutCircle(out, entityRadius, wx, wy + 26 * sc, 24 * sc);
        } else {
          // 'bench' (88×56) — twin rounded base circles matching bench footprint
          pushOutCircle(out, entityRadius, wx - 20 * sc, wy + 8 * sc, 14 * sc);
          pushOutCircle(out, entityRadius, wx + 20 * sc, wy + 8 * sc, 14 * sc);
        }

        if (out.collided) {
          hitThisPass = true;
        } else {
          out.collided = prevCollided;
        }
      }
    }
    if (!hitThisPass) break;
    out.collided = true;
  }

  return out.collided;
}

/**
 * Debug / QA helper: finds the nearest solid landmark collider circle to (x, y).
 */
export function findNearestSolidLandmark(
  x: number,
  y: number,
  shrine: MerchantShrineState | null | undefined,
): SolidLandmarkCircle | null {
  const hasShrine = SHRINE_SAFE_CHECK(shrine);
  const sx = hasShrine ? shrine!.x : 0;
  const sy = hasShrine ? shrine!.y : 0;
  const centerCx = Math.floor(x / LANDMARK_CELL);
  const centerCy = Math.floor(y / LANDMARK_CELL);

  let best: SolidLandmarkCircle | null = null;
  let bestD2 = Infinity;

  const consider = (
    kind: Exclude<LandmarkKind, 'mosaic'>,
    cx: number,
    cy: number,
    radius: number,
    landmarkX: number,
    landmarkY: number,
  ) => {
    const dx = cx - x;
    const dy = cy - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = { kind, x: cx, y: cy, radius, landmarkX, landmarkY };
    }
  };

  for (let cy = centerCy - 2; cy <= centerCy + 2; cy++) {
    for (let cx = centerCx - 2; cx <= centerCx + 2; cx++) {
      if (hash2D(cx, cy) > 0.72) continue;
      const h1 = hash2D(cx * 37 + 101, cy * 13 + 53);
      const h2 = hash2D(cx * 17 - 89, cy * 41 + 29);
      const wx = (cx + 0.16 + h1 * 0.68) * LANDMARK_CELL;
      const wy = (cy + 0.16 + h2 * 0.68) * LANDMARK_CELL;
      if (wx * wx + wy * wy < LANDMARK_PLAZA_RADIUS_SQ) continue;
      if (hasShrine) {
        const sdx = wx - sx;
        const sdy = wy - sy;
        if (sdx * sdx + sdy * sdy < LANDMARK_PLAZA_RADIUS_SQ) continue;
      }
      const hKind = hash2D(cx * 53 + 11, cy * 29 - 67);
      if (hKind >= 0.85) continue;
      const sc = 0.92 + 0.18 * hash2D(cx + 313, cy - 197);
      if (hKind < 0.24) consider('pillar', wx, wy + 24 * sc, 20 * sc, wx, wy);
      else if (hKind < 0.44) consider('lantern', wx, wy + 26 * sc, 14 * sc, wx, wy);
      else if (hKind < 0.58) {
        consider('arch', wx - 42 * sc, wy + 26 * sc, 15 * sc, wx, wy);
        consider('arch', wx + 42 * sc, wy + 26 * sc, 15 * sc, wx, wy);
      } else if (hKind < 0.72) consider('statue', wx, wy + 26 * sc, 24 * sc, wx, wy);
      else {
        consider('bench', wx - 20 * sc, wy + 8 * sc, 14 * sc, wx, wy);
        consider('bench', wx + 20 * sc, wy + 8 * sc, 14 * sc, wx, wy);
      }
    }
  }
  return best;
}
