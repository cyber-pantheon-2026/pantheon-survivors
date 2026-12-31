import type { CharacterId } from '../types/game';

/**
 * 8-direction (Age of Empires II style) facing sprites for playable characters.
 *
 * Files live at `public/sprites/<characterId>/<dir>.webp`. Every image of a
 * character shares one canvas size (`SPRITE8_CANVAS`), transparent RGBA, with
 * the feet anchored at bottom-center. Draw with the anchor at the entity's
 * ground position: `dx = x - w / 2`, `dy = y - h` (scaled as needed).
 *
 * Renderers should fall back to the legacy `sprites/<id>-chibi.webp` whenever
 * `getSprite8Url` returns `null` or the image failed to load.
 */

export type Dir8 = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

/** Clockwise from north (screen up). Index i corresponds to angle i * 45deg. */
export const DIR8_ORDER: readonly Dir8[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

/** Default facing when a character has never moved. */
export const DEFAULT_DIR8: Dir8 = 's';

/** Source canvas size (px) shared by every direction image. */
export const SPRITE8_CANVAS = { width: 192, height: 256 } as const;

/**
 * Directions available on disk per character. Characters/directions missing
 * here are not requested; render falls back to the legacy chibi.
 */
export const SPRITE8_MANIFEST: Readonly<Record<CharacterId, readonly Dir8[]>> = {
  gemini: DIR8_ORDER,
  chatgpt: DIR8_ORDER,
  claude: DIR8_ORDER,
  deepseek: DIR8_ORDER,
  grok: DIR8_ORDER,
  kimi: DIR8_ORDER,
  qwen: DIR8_ORDER,
  minimax: DIR8_ORDER,
};

export function hasSprite8(characterId: CharacterId, dir: Dir8): boolean {
  const dirs = SPRITE8_MANIFEST[characterId];
  return !!dirs && dirs.includes(dir);
}

/** Path relative to `import.meta.env.BASE_URL` (matches `CharacterDef.sprites`). */
export function getSprite8Path(characterId: CharacterId, dir: Dir8): string {
  return `sprites/${characterId}/${dir}.webp`;
}

/** Absolute URL honoring Vite's base, or `null` if that direction is unavailable. */
export function getSprite8Url(characterId: CharacterId, dir: Dir8): string | null {
  if (!hasSprite8(characterId, dir)) return null;
  return `${import.meta.env.BASE_URL}${getSprite8Path(characterId, dir)}`;
}

/**
 * Map a movement vector (screen coords, +y is down) to one of 8 directions.
 * Returns `null` for a (near-)zero vector so callers can keep the last facing.
 */
export function directionFromVector(dx: number, dy: number, epsilon = 1e-6): Dir8 | null {
  if (Math.abs(dx) < epsilon && Math.abs(dy) < epsilon) return null;
  // Angle measured clockwise from screen-up: north = 0, east = PI/2.
  const angle = Math.atan2(dx, -dy);
  const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return DIR8_ORDER[idx];
}

const imageCache = new Map<string, HTMLImageElement>();

/** Cached image for a direction (starts loading on first call), or `null` if unavailable. */
export function getSprite8Image(characterId: CharacterId, dir: Dir8): HTMLImageElement | null {
  const url = getSprite8Url(characterId, dir);
  if (!url) return null;
  let img = imageCache.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    imageCache.set(url, img);
  }
  return img;
}

/** True once the image is decoded and drawable (not broken). */
export function isSprite8Ready(img: HTMLImageElement | null): img is HTMLImageElement {
  return !!img && img.complete && img.naturalWidth > 0;
}

/**
 * Preload all available directions for a character. Resolves with the loaded
 * images keyed by direction; failed loads are omitted (never rejects).
 */
export function preloadSprites8(characterId: CharacterId): Promise<Partial<Record<Dir8, HTMLImageElement>>> {
  const dirs = SPRITE8_MANIFEST[characterId] ?? [];
  return Promise.all(
    dirs.map(
      (dir) =>
        new Promise<[Dir8, HTMLImageElement | null]>((resolve) => {
          const img = getSprite8Image(characterId, dir);
          if (!img) return resolve([dir, null]);
          if (img.complete) return resolve([dir, img.naturalWidth > 0 ? img : null]);
          const done = () => resolve([dir, isSprite8Ready(img) ? img : null]);
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        }),
    ),
  ).then((entries) => {
    const out: Partial<Record<Dir8, HTMLImageElement>> = {};
    for (const [dir, img] of entries) if (img) out[dir] = img;
    return out;
  });
}
