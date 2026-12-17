/**
 * stageArt.ts — per-stage art direction parameters (one source of truth for
 * floor texture, lighting mood, fog, decals and grade).
 *
 * Drop-in target: src/engine/fx/stageArt.ts
 * Keyed by StageTheme.tileStyle (types/game.ts L190) so no data/stages.ts
 * change is required; optional: move these into StageTheme later.
 */
import type { StageTheme } from '../../types/game';

export type TileStyle = StageTheme['tileStyle'];
export type AtmosSpecial = 'god_rays' | 'arcade_glow' | 'caustics' | 'starlight' | 'dust_motes' | 'rift_wisps';

export interface DecalSpec {
  /** cell index in decals_atlas.png (4 cols x 2 rows, 256px): row*4 + col */
  cell: number;
  /** probability per decal grid cell */
  chance: number;
  alpha: number;
  scale: [number, number];
  blend: GlobalCompositeOperation;
}

export interface StageArt {
  tile: string; // file under public/arena/
  tileScale: number; // world px per tile px
  ambient: string; // lightmap base (multiply) — closer to white = brighter
  playerLight: { color: string; radius: number };
  fog: { tint: string; alpha: number; scale: number; drift: [number, number] };
  vignette: number; // 0..1 corner darkness
  grade: { color: string; alpha: number; op: GlobalCompositeOperation } | null;
  special: AtmosSpecial;
  decals: DecalSpec[];
  decalCell: number; // world px grid for decal scatter
  macroAlpha: number; // low-frequency anti-tiling blotch strength
}

export const STAGE_ART: Record<TileStyle, StageArt> = {
  cathedral: {
    tile: 'stage_1_twilight_cathedral.webp',
    tileScale: 1,
    ambient: '#968aae',
    playerLight: { color: '#ffd9a0', radius: 300 },
    fog: { tint: '#6b5a8c', alpha: 0.1, scale: 3, drift: [6, -2] },
    vignette: 0.6,
    grade: { color: '#2a1840', alpha: 0.18, op: 'soft-light' },
    special: 'god_rays',
    decals: [
      { cell: 0, chance: 0.1, alpha: 0.2, scale: [1.4, 1.9], blend: 'screen' }, // stained-glass light pool
      { cell: 1, chance: 0.08, alpha: 0.28, scale: [0.35, 0.6], blend: 'source-over' }, // wax pool
      { cell: 2, chance: 0.14, alpha: 0.7, scale: [0.6, 0.9], blend: 'source-over' }, // petals
    ],
    decalCell: 360,
    macroAlpha: 0.22,
  },
  circuit: {
    tile: 'stage_2_neon_arcade.webp',
    tileScale: 1,
    ambient: '#7f86b0',
    playerLight: { color: '#bfe6ff', radius: 280 },
    fog: { tint: '#3a5ca8', alpha: 0.06, scale: 4, drift: [0, 0] },
    vignette: 0.55,
    grade: { color: '#0c2a5a', alpha: 0.16, op: 'soft-light' },
    special: 'arcade_glow',
    decals: [{ cell: 3, chance: 0.05, alpha: 0.25, scale: [0.8, 1.1], blend: 'screen' }],
    decalCell: 420,
    macroAlpha: 0.2,
  },
  abyss: {
    tile: 'stage_3_abyssal_trench.webp',
    tileScale: 1,
    ambient: '#6f8fa6',
    playerLight: { color: '#a8f0ff', radius: 260 },
    fog: { tint: '#9fe8ff', alpha: 0.07, scale: 2.2, drift: [10, 4] },
    vignette: 0.7,
    grade: { color: '#003a4a', alpha: 0.2, op: 'soft-light' },
    special: 'caustics',
    decals: [{ cell: 4, chance: 0.16, alpha: 0.6, scale: [0.8, 1.3], blend: 'source-over' }],
    decalCell: 320,
    macroAlpha: 0.28,
  },
  lunar: {
    tile: 'stage_4_lunar_ark.webp',
    tileScale: 1,
    ambient: '#9a96b8',
    playerLight: { color: '#e6dcff', radius: 300 },
    fog: { tint: '#c9c2ea', alpha: 0.05, scale: 3, drift: [3, 1] },
    vignette: 0.5,
    grade: { color: '#24204a', alpha: 0.14, op: 'soft-light' },
    special: 'starlight',
    decals: [{ cell: 5, chance: 0.14, alpha: 0.5, scale: [0.6, 1.2], blend: 'source-over' }],
    decalCell: 340,
    macroAlpha: 0.2,
  },
  throne: {
    tile: 'stage_5_pantheon_throne.webp',
    tileScale: 1,
    ambient: '#a08a9c',
    playerLight: { color: '#ffe2a8', radius: 320 },
    fog: { tint: '#f2c86b', alpha: 0.05, scale: 3, drift: [0, -6] },
    vignette: 0.55,
    grade: { color: '#3a1a10', alpha: 0.14, op: 'soft-light' },
    special: 'dust_motes',
    decals: [
      { cell: 6, chance: 0.06, alpha: 0.45, scale: [0.9, 1.2], blend: 'source-over' },
      { cell: 3, chance: 0.04, alpha: 0.35, scale: [1.0, 1.3], blend: 'source-over' },
    ],
    decalCell: 400,
    macroAlpha: 0.18,
  },
  rift: {
    tile: 'stage_endless_astral_rift.webp',
    tileScale: 1,
    ambient: '#8a7cb2',
    playerLight: { color: '#e0ccff', radius: 280 },
    fog: { tint: '#8a5cff', alpha: 0.1, scale: 2.6, drift: [-5, -9] },
    vignette: 0.72,
    grade: { color: '#1a0a3a', alpha: 0.2, op: 'soft-light' },
    special: 'rift_wisps',
    decals: [{ cell: 7, chance: 0.1, alpha: 0.55, scale: [0.5, 0.9], blend: 'lighter' }],
    decalCell: 340,
    macroAlpha: 0.25,
  },
};
