import type {
  AccountProgress,
  LocalizedText,
  RunResult,
  ShopItemId,
} from '../types/game';
import { getStageById } from './stages';

export const ACCOUNT_MAX_LEVEL = 30;

export interface AccountUnlockMilestone {
  level: number;
  title: LocalizedText;
  summary: LocalizedText;
  shopItemIds: ShopItemId[];
  accentColor: string;
  icon: string;
}

export function createDefaultAccount(): AccountProgress {
  return {
    level: 1,
    xp: 0,
    totalXp: 0,
  };
}

/**
 * XP required to advance from `level` to `level + 1`.
 * Smooth escalating curve:
 * - Lv 1 → 2: 180 XP
 * - Lv 2 → 3: 502 XP
 * - Lv 5 → 6: 1,949 XP
 * - Lv 10 → 11: 5,436 XP
 */
export function getXpForAccountLevel(level: number): number {
  const safeLevel = Math.max(1, Math.min(ACCOUNT_MAX_LEVEL, Math.floor(level)));
  return Math.round(180 * Math.pow(safeLevel, 1.48));
}

/**
 * Reconstructs canonical `AccountProgress` from cumulative `totalXp`.
 */
export function accountFromTotalXp(totalXp: number): AccountProgress {
  const safeTotal = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  let level = 1;
  let remaining = safeTotal;

  while (level < ACCOUNT_MAX_LEVEL) {
    const req = getXpForAccountLevel(level);
    if (remaining < req) break;
    remaining -= req;
    level += 1;
  }

  return {
    level,
    xp: level >= ACCOUNT_MAX_LEVEL ? 0 : remaining,
    totalXp: safeTotal,
  };
}

/**
 * Computes total cumulative XP represented by an `AccountProgress` snapshot.
 */
export function getCumulativeXpForAccount(account: AccountProgress): number {
  const safeLevel = Math.max(1, Math.min(ACCOUNT_MAX_LEVEL, Math.floor(account.level)));
  let sum = 0;
  for (let lv = 1; lv < safeLevel; lv += 1) {
    sum += getXpForAccountLevel(lv);
  }
  const safeXp = Math.max(0, Math.floor(Number.isFinite(account.xp) ? account.xp : 0));
  return Math.max(
    Math.max(0, Math.floor(Number.isFinite(account.totalXp) ? account.totalXp : 0)),
    sum + (safeLevel >= ACCOUNT_MAX_LEVEL ? 0 : safeXp),
  );
}

/**
 * Computes Account XP earned from a completed or failed run.
 * Minimum 25 XP for any real run.
 */
export function computeRunAccountXp(result: RunResult): number {
  const kills = Math.max(0, Math.floor(result.kills));
  const elapsedSec = Math.max(0, Math.floor(result.elapsedSec));
  const bossesDefeated = Math.max(0, Math.floor(result.bossesDefeated ?? 0));
  const stageIndex = Math.max(1, getStageById(result.stageId).index);

  // Stage progression bonus scales cleanly from Stage 1 (+0) to Stage 6 (+275),
  // ramped over the first 30s so instant-aborts cannot farm higher stages.
  const engageFactor = Math.min(1, elapsedSec / 30);
  const stageIndexBonus = (stageIndex - 1) * 55 * engageFactor;
  const victoryBonus = result.victory ? 450 : 0;

  const rawXp =
    kills * 0.14 +
    elapsedSec * 0.45 +
    bossesDefeated * 140 +
    victoryBonus +
    stageIndexBonus;

  return Math.max(25, Math.round(rawXp));
}

/**
 * Adds earned XP to an `AccountProgress` snapshot and computes level-up transitions.
 */
export function addAccountXp(
  account: AccountProgress,
  gainedXp: number,
): { account: AccountProgress; levelBefore: number; levelAfter: number } {
  const normalized = accountFromTotalXp(getCumulativeXpForAccount(account));
  const levelBefore = normalized.level;
  const delta = Math.max(0, Math.round(Number.isFinite(gainedXp) ? gainedXp : 0));
  const next = accountFromTotalXp(normalized.totalXp + delta);

  return {
    account: next,
    levelBefore,
    levelAfter: next.level,
  };
}

const STAGE_GOLD_SCALES: readonly number[] = [0.18, 0.38, 0.62, 0.92, 1.28, 1.75];

/**
 * Economy rebalance multiplier applied to in-run gold drops across Stages 1–6.
 * Stage 1 stays lean (0.18×), while higher stages and Endless (×1.25) reward progression.
 */
export function getStageGoldScale(stageIndex: number, isEndless: boolean): number {
  const idx = Math.max(1, Math.min(STAGE_GOLD_SCALES.length, Math.floor(stageIndex))) - 1;
  const base = STAGE_GOLD_SCALES[idx] ?? 0.18;
  return isEndless ? +(base * 1.25).toFixed(4) : base;
}

/**
 * Structured Account-Level Unlock Milestones for the Account Unlock Meter UI.
 * Every gated Ultra Blueprint, high-tier Relic, Armory Mastery, and Modifier is mapped here.
 */
export const ACCOUNT_UNLOCK_MILESTONES: AccountUnlockMilestone[] = [
  {
    level: 1,
    title: {
      'zh-TW': '初階軍械與倍速遺物',
      en: 'Starter Armory & Speed Relic',
      ja: '初期武器庫＆倍速聖遺物',
    },
    summary: {
      'zh-TW': '開放初光提燈、鎏金行囊、時光加速沙漏（依階解鎖 1.5x / 2x / 3x 戰鬥倍速）與星引磁力卷軸。',
      en: 'Unlocks First Light Lantern, Gilded Satchel, Chrono Hourglass (unlocks 1.5x / 2x / 3x battle speed), and Astral Magnet Scroll.',
      ja: '初光のランタン、金箔の行嚢、クロノ砂時計（1.5x / 2x / 3x 戦闘倍速を解放）、星引の磁力巻物を解放。',
    },
    shopItemIds: [
      'relic_first_light',
      'relic_gilded_satchel',
      'relic_chrono_hourglass',
      'consumable_magnet_scroll',
    ],
    accentColor: '#38bdf8',
    icon: '⏳',
  },
  {
    level: 2,
    title: {
      'zh-TW': '星輝與真龍超限',
      en: 'Starlight & Dragon Ultras',
      ja: '星輝＆真龍ウルトラ解放',
    },
    summary: {
      'zh-TW': '解鎖雙星軌輪與白龍弧光斬 ULTRA 藍圖、女武神印戒、命運重鑄骰、時光保留書籤與晨曦復甦藥水。',
      en: 'Unlocks Twin Star & Dragon Arc ULTRA Blueprints, Valkyrie Signet, Fate Dice, Temporal Bookmark, and Dawn Revival Elixir.',
      ja: 'ツインスター＆白龍ブレスのULTRA設計図、ヴァルキリー印章、運命のダイス、時の栞、暁の蘇生薬を解放。',
    },
    shopItemIds: [
      'ultra_twin_star',
      'ultra_dragon_arc',
      'relic_valkyrie_signet',
      'relic_fate_dice',
      'relic_temporal_bookmark',
      'consumable_dawn_elixir',
    ],
    accentColor: '#fb7299',
    icon: '✦',
  },
  {
    level: 3,
    title: {
      'zh-TW': '聖域與深淵超限',
      en: 'Sanctuary & Abyssal Ultras',
      ja: '聖域＆深淵ウルトラ解放',
    },
    summary: {
      'zh-TW': '解鎖聖女輝光聖域與深淵潮汐貫流 ULTRA 藍圖、時序懷錶與永凍魔典。',
      en: 'Unlocks Saintess & Abyssal ULTRA Blueprints, Chrono Watch, Fortune Charm, and Cryo Grimoire.',
      ja: '聖女聖域＆深淵潮汐のULTRA設計図、クロノ懐中時計、幸運札、永凍の魔導書を解放。',
    },
    shopItemIds: [
      'ultra_saintess',
      'ultra_abyssal',
      'relic_chrono_watch',
      'armory_cryo_grimoire',
      'consumable_fortune_charm',
    ],
    accentColor: '#38bdf8',
    icon: '☀',
  },
  {
    level: 4,
    title: {
      'zh-TW': '天界貫星槍超限',
      en: 'Celestial Lance Ultra',
      ja: '天界貫星槍ウルトラ解放',
    },
    summary: {
      'zh-TW': '解鎖天界貫星槍 ULTRA 藍圖，以及緋鐮與天盾星鏡的武庫專精。',
      en: 'Unlocks Celestial Lance ULTRA Blueprint alongside Reaper & Aegis Armory Masteries.',
      ja: '天界の貫星槍ULTRA設計図と、緋鎌・天盾星鏡の武庫マスタリーを解放。',
    },
    shopItemIds: [
      'ultra_celestial_lance',
      'armory_reaper_blueprint',
      'armory_aegis_codex',
    ],
    accentColor: '#fbbf24',
    icon: '✧',
  },
  {
    level: 5,
    title: {
      'zh-TW': '虛空天雷超限',
      en: 'Void Lightning Ultra',
      ja: 'ヴォイド雷撃ウルトラ解放',
    },
    summary: {
      'zh-TW': '解鎖虛空天雷 ULTRA 藍圖與奇點重力核心專精。',
      en: 'Unlocks Void Lightning ULTRA Blueprint and Singularity Core Mastery.',
      ja: 'ヴォイド・ライトニングULTRA設計図と特異点コアマスタリーを解放。',
    },
    shopItemIds: ['ultra_void_lightning', 'armory_singularity_core'],
    accentColor: '#a78bfa',
    icon: '⚡',
  },
  {
    level: 6,
    title: {
      'zh-TW': '金蝶星隕與血誓封印',
      en: 'Meteor Ultra & Blood Oath',
      ja: '金蝶流星＆血誓の封印解放',
    },
    summary: {
      'zh-TW': '解鎖金蝶星隕雨 ULTRA 藍圖與高風險高報酬的【血誓封印】挑戰刻印。',
      en: 'Unlocks Meteor Butterfly ULTRA Blueprint and the high-risk Blood Oath Challenge Seal.',
      ja: '金蝶の流星雨ULTRA設計図と高難度試練【血誓の封印】を解放。',
    },
    shopItemIds: ['ultra_meteor_butterfly', 'modifier_blood_oath'],
    accentColor: '#f59e0b',
    icon: '🩸',
  },
  {
    level: 7,
    title: {
      'zh-TW': '稜鏡迴旋輪超限',
      en: 'Prism Boomerang Ultra',
      ja: 'プリズム輪ウルトラ解放',
    },
    summary: {
      'zh-TW': '解鎖稜鏡迴旋輪 ULTRA 藍圖，啟動萬華鏡斬輪的無死角高速切割。',
      en: 'Unlocks Prism Boomerang ULTRA Blueprint for relentless Kaleidoscope Chakram crossfire.',
      ja: 'プリズム・ブーメランULTRA設計図を解放し、万華鏡斬輪を解禁。',
    },
    shopItemIds: ['ultra_prism_boomerang'],
    accentColor: '#6ee7b7',
    icon: '✴',
  },
  {
    level: 8,
    title: {
      'zh-TW': '極霜冰環超限',
      en: 'Frost Nova Ultra',
      ja: '極霜氷環ウルトラ解放',
    },
    summary: {
      'zh-TW': '解鎖極霜冰環 ULTRA 藍圖，喚醒絕對零度冰獄的極寒碎冰風暴。',
      en: 'Unlocks Frost Nova Ring ULTRA Blueprint to awaken the Absolute Zero Glacier.',
      ja: 'フロストノヴァ・リングULTRA設計図を解放し、絶対零度・氷獄を解禁。',
    },
    shopItemIds: ['ultra_frost_nova'],
    accentColor: '#7dd3fc',
    icon: '❄',
  },
  {
    level: 9,
    title: {
      'zh-TW': '緋紅奪命鐮超限',
      en: 'Crimson Scythe Ultra',
      ja: '緋紅の大鎌ウルトラ解放',
    },
    summary: {
      'zh-TW': '解鎖緋紅奪命鐮 ULTRA 藍圖，讓血月處決雙鐮撕裂高階頭目防線。',
      en: 'Unlocks Crimson Scythe ULTRA Blueprint to unleash Bloodmoon Reaper executions.',
      ja: 'クリムゾン・サイズULTRA設計図を解放し、血月処刑の大鎌を解禁。',
    },
    shopItemIds: ['ultra_crimson_scythe'],
    accentColor: '#f43f5e',
    icon: '☽',
  },
  {
    level: 10,
    title: {
      'zh-TW': '重力奇點漩渦超限',
      en: 'Gravity Singularity Ultra',
      ja: '重力特異点ウルトラ解放',
    },
    summary: {
      'zh-TW': '解鎖重力奇點漩渦 ULTRA 藍圖，開啟虛無坍縮黑洞的極限控場內爆。',
      en: 'Unlocks Gravity Singularity ULTRA Blueprint for Event Horizon Collapse black holes.',
      ja: 'グラビティ・シンギュラリティULTRA設計図を解放し、事象の地平線を解禁。',
    },
    shopItemIds: ['ultra_gravity_singularity'],
    accentColor: '#a855f7',
    icon: '◉',
  },
  {
    level: 12,
    title: {
      'zh-TW': '天盾星鏡陣・終極超限',
      en: 'Aegis Mirrors Apex Ultra',
      ja: 'イージス星鏡・極限解放',
    },
    summary: {
      'zh-TW': '解鎖最高階天盾星鏡陣 ULTRA 藍圖，鑄就神輝雷鏡壁壘的絕對防禦。',
      en: 'Unlocks the apex Aegis Mirrors ULTRA Blueprint for the Celestial Thunder Aegis fortress.',
      ja: '最高峰のイージス・ミラーズULTRA設計図を解放し、神輝雷鏡の防壁を完成させる。',
    },
    shopItemIds: ['ultra_aegis_mirrors'],
    accentColor: '#fde047',
    icon: '◈',
  },
];
