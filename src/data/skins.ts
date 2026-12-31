import type { CharacterId, LocalizedText, SkinId } from '../types/game';

export interface HeroSkinDef {
  id: SkinId;
  characterId: CharacterId;
  name: LocalizedText;
  description: LocalizedText;
  rarity: 'SR' | 'SSR' | 'UR';
  accentColor: string;
  /** Optional Lobby transparent hero key in public/assets/lobby/heroes/manifest.json */
  lobbyHeroKey?: string;
  /** Portrait path relative to BASE_URL */
  portraitPath: string;
  /** Ultimate cut-in artwork path relative to BASE_URL */
  cutInPath: string;
  /** In-combat 3-stage evolution sprite sheets relative to BASE_URL (0 = chibi, 1 = teen, 2 = adult) */
  evoSheetPaths?: [string, string, string];
  /** Gacha weight in the Skin banner */
  gachaWeight: number;
  /** Whether the skin is currently obtainable in the Skin Gacha pool */
  obtainable: boolean;
}

export const GACHA_SKIN_DUPE_GOLD = 2000;

/**
 * 8-AI-Heroine Skin Architecture.
 * Debut Skin: Gemini Maid (`gemini_maid`), with clean extensible slots for all 8 heroines.
 */
export const HERO_SKINS: readonly HeroSkinDef[] = [
  {
    id: 'gemini_maid',
    characterId: 'gemini',
    name: {
      'zh-TW': '星界女僕・哈基米',
      en: 'Astral Maid · Gemini',
      ja: '星界メイド・ジェミニ',
    },
    description: {
      'zh-TW': '「主人，請用茶喵～！」經典黑白蕾絲露肩女僕裝造型，包含專屬大廳 3 組透明動態與局內三階段進化精靈表！',
      en: '"Tea is served, Master~!" Classic black-and-white frilled lace maid outfit with 3 exclusive live lobby animations and 3-stage battle evolution sprites.',
      ja: '「ご主人様、お茶をどうぞにゃ〜！」王道モノトーン白黒フリルメイド衣装。専用ロビー動画3種＆三段階進化ドット絵付き！',
    },
    rarity: 'UR',
    accentColor: '#fb7299',
    lobbyHeroKey: 'gemini_maid',
    portraitPath: 'assets/skins/gemini_maid/portrait.png?v=3',
    cutInPath: 'assets/skins/gemini_maid/cutin.png?v=3',
    evoSheetPaths: [
      'assets/skins/gemini_maid/evo_stage0.png?v=3',
      'assets/skins/gemini_maid/evo_stage1.png?v=3',
      'assets/skins/gemini_maid/evo_stage2.png?v=3',
    ],
    gachaWeight: 100,
    obtainable: true,
  },
];

export const KNOWN_SKIN_IDS: ReadonlySet<SkinId> = new Set(HERO_SKINS.map((s) => s.id));

export function getSkinById(id: SkinId | null | undefined): HeroSkinDef | null {
  if (!id) return null;
  return HERO_SKINS.find((s) => s.id === id) ?? null;
}

export function getSkinsForCharacter(characterId: CharacterId): HeroSkinDef[] {
  return HERO_SKINS.filter((s) => s.characterId === characterId);
}
