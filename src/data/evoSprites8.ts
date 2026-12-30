import type { CharacterId, EvolutionStage } from '../types/game';
import type { Dir8 } from './sprites8';

/**
 * 3-Stage 8-Direction Animated Walk Spritesheet loader (`public/assets/sprites/evo/`).
 * Sheet layout (`512x1024` RGBA):
 *   - 4 columns = 4-frame walk cycle (`128x128` per frame)
 *   - 8 rows = 8 directions starting from South clockwise:
 *       0: s, 1: sw, 2: w, 3: nw, 4: n, 5: ne, 6: e, 7: se
 */
export const EVO_SHEET_COLS = 4;
export const EVO_SHEET_ROWS = 8;
export const EVO_SHEET_CELL = 128;

export const EVO_SHEET_DIR_ROW: Readonly<Record<Dir8, number>> = {
  s: 0,
  sw: 1,
  w: 2,
  nw: 3,
  n: 4,
  ne: 5,
  e: 6,
  se: 7,
};

/**
 * Available 3-stage 8-direction sheets currently shipped in `public/assets/sprites/evo/`.
 * Characters/stages not yet exported cleanly fall back to their existing 8-dir `sprites/<id>/<dir>.webp`
 * (NEVER freezing onto a non-turning static 1-direction portrait!).
 */
const AVAILABLE_EVO_SHEETS: Readonly<Record<string, readonly EvolutionStage[]>> = {
  gemini: [0, 1, 2],
  claude: [0, 1, 2],
  chatgpt: [0, 1, 2],
  deepseek: [0, 1, 2],
};

const sheetCache = new Map<string, HTMLImageElement>();
const failedSheets = new Set<string>();

export function hasEvoSpriteSheet8(
  characterId: CharacterId | string,
  stage: EvolutionStage,
): boolean {
  const list = AVAILABLE_EVO_SHEETS[characterId];
  return !!list && list.includes(stage);
}

export function getEvoSpriteSheetPath(
  characterId: CharacterId | string,
  stage: EvolutionStage,
): string | null {
  if (!hasEvoSpriteSheet8(characterId, stage)) return null;
  return `assets/sprites/evo/${characterId}_stage${stage}.png`;
}

export function getEvoSpriteSheetImage(
  characterId: CharacterId | string,
  stage: EvolutionStage,
): HTMLImageElement | null {
  const rel = getEvoSpriteSheetPath(characterId, stage);
  if (!rel) return null;
  const url = `${import.meta.env.BASE_URL}${rel}`;
  if (failedSheets.has(url)) return null;
  let img = sheetCache.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.addEventListener(
      'error',
      () => {
        failedSheets.add(url);
      },
      { once: true },
    );
    img.src = url;
    sheetCache.set(url, img);
  }
  return img;
}

export function isEvoSpriteSheetReady(
  img: HTMLImageElement | null,
): img is HTMLImageElement {
  return !!img && img.complete && img.naturalWidth >= EVO_SHEET_CELL * EVO_SHEET_COLS && img.naturalHeight >= EVO_SHEET_CELL * EVO_SHEET_ROWS;
}

/**
 * Extracts a single `128x128` RGBA frame canvas from an 8-direction 4-frame evolution spritesheet.
 */
export function sliceEvoSheetFrame(
  sheet: HTMLImageElement,
  dir: Dir8,
  frameIndex: number,
): HTMLCanvasElement {
  const col = ((Math.floor(frameIndex) % EVO_SHEET_COLS) + EVO_SHEET_COLS) % EVO_SHEET_COLS;
  const row = EVO_SHEET_DIR_ROW[dir] ?? 0;
  const cellW = Math.floor(sheet.naturalWidth / EVO_SHEET_COLS);
  const cellH = Math.floor(sheet.naturalHeight / EVO_SHEET_ROWS);
  const cv = document.createElement('canvas');
  cv.width = cellW;
  cv.height = cellH;
  const ctx = cv.getContext('2d');
  if (ctx) {
    ctx.drawImage(sheet, col * cellW, row * cellH, cellW, cellH, 0, 0, cellW, cellH);
  }
  return cv;
}
