import type {
  AccountProgress,
  LocalizedText,
  RunResult,
  ShopItemId,
} from '../types/game';
import { getStageById } from './stages';

export const ACCOUNT_MAX_LEVEL = 90;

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
  return Math.round(180 * Math.pow(safeLevel, 1.38));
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

const STAGE_GOLD_SCALES: readonly number[] = [0.09, 0.18, 0.29, 0.44, 0.60, 0.82];

/**
 * Economy rebalance multiplier applied to in-run gold drops across Stages 1–6.
 * Rebalanced to ~45% of legacy inflation so Stage 2 clears award ~20k–30k G and
 * high-tier Shop Skills (2,000–4,500 G) & Dual-ULTRA Fusions (6,000–12,000 G) stay rewarding.
 */
export function getStageGoldScale(stageIndex: number, isEndless: boolean): number {
  const idx = Math.max(1, Math.min(STAGE_GOLD_SCALES.length, Math.floor(stageIndex))) - 1;
  const base = STAGE_GOLD_SCALES[idx] ?? 0.09;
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
      'zh-TW': '初階軍械・倍速與 AI 秘技 I',
      en: 'Starter Armory, Speed & AI Skills I',
      ja: '初期武器庫・倍速＆AI秘技 I',
    },
    summary: {
      'zh-TW': '開放初光提燈、時光加速沙漏，以及 DeepSeek / Kimi / Qwen 致敬秘技解鎖！',
      en: 'Unlocks starter relics, Chrono Hourglass (1.5x–3x speed), and DeepSeek / Kimi / Qwen tribute weapons!',
      ja: '初期遺物・クロノ砂時計、さらに DeepSeek / Kimi / Qwen 秘技の解放が可能に！',
    },
    shopItemIds: [
      'relic_first_light',
      'relic_gilded_satchel',
      'relic_chrono_hourglass',
      'consumable_magnet_scroll',
      'skill_deepseek_cot',
      'skill_kimi_moon',
      'skill_qwen_matrix',
    ],
    accentColor: '#38bdf8',
    icon: '⏳',
  },
  {
    level: 2,
    title: {
      'zh-TW': '星輝真龍超限＆AI 秘技 II',
      en: 'Starlight/Dragon Ultras & AI Skills II',
      ja: '星輝真龍ウルトラ＆AI秘技 II',
    },
    summary: {
      'zh-TW': '解鎖雙星/白龍 ULTRA 藍圖、女武神印戒、重抽/保留遺物，以及 Grok / MiniMax / Doubao 秘技！',
      en: 'Unlocks Twin Star & Dragon Arc ULTRA Blueprints, Fate Dice, Temporal Bookmark, and Grok / MiniMax / Doubao skills!',
      ja: '双星＆白龍ULTRA設計図、運命のダイス、時の栞、さらに Grok / MiniMax / Doubao 秘技を解放！',
    },
    shopItemIds: [
      'ultra_twin_star',
      'ultra_dragon_arc',
      'relic_valkyrie_signet',
      'relic_fate_dice',
      'relic_temporal_bookmark',
      'consumable_dawn_elixir',
      'skill_grok_whip',
      'skill_minimax_conch',
      'skill_doubao_star',
    ],
    accentColor: '#fb7299',
    icon: '✦',
  },
  {
    level: 3,
    title: {
      'zh-TW': '雙ULTRA 融合啟程・星冕真龍霸域',
      en: 'Dual-ULTRA Fusion I: Astral Sovereign',
      ja: '双ULTRA融合 I：星冠真龍の覇域',
    },
    summary: {
      'zh-TW': '解鎖首張雙ULTRA融合【星冕真龍霸域】、聖域/深淵 ULTRA、Perplexity/Midjourney/Sora 秘技與時序懷錶！',
      en: 'Unlocks first Dual-ULTRA Fusion [Astral Sovereign Dominion], Saintess/Abyssal ULTRAs, and Perplexity/Midjourney/Sora skills!',
      ja: '初の双ULTRA融合【星冠真龍の覇域】、聖域＆深淵ULTRA、Perplexity/Midjourney/Sora 秘技を解放！',
    },
    shopItemIds: [
      'fusion_recipe_astral_sovereign',
      'ultra_saintess',
      'ultra_abyssal',
      'relic_chrono_watch',
      'armory_cryo_grimoire',
      'consumable_fortune_charm',
      'skill_perplexity_arrow',
      'skill_midjourney_brush',
      'skill_sora_film',
    ],
    accentColor: '#fb7185',
    icon: '👑',
  },
  {
    level: 4,
    title: {
      'zh-TW': '雙ULTRA 融合 II・聖淵潮光＆AI 秘技 IV',
      en: 'Dual-ULTRA Fusion II & AI Skills IV',
      ja: '双ULTRA融合 II＆AI秘技 IV',
    },
    summary: {
      'zh-TW': '解鎖【聖淵潮光大聖堂】雙ULTRA融合、Cursor/Mistral/Copilot 秘技與天界貫星槍 ULTRA！',
      en: 'Unlocks [Cathedral of Abyssal Tides] Fusion, Cursor/Mistral/Copilot skills, and Celestial Lance ULTRA!',
      ja: '【聖淵潮光の大聖堂】融合、Cursor/Mistral/Copilot 秘技、天界貫星槍ULTRAを解放！',
    },
    shopItemIds: [
      'fusion_recipe_sanctuary_abyss',
      'ultra_celestial_lance',
      'armory_reaper_blueprint',
      'armory_aegis_codex',
      'skill_cursor_blade',
      'skill_mistral_gale',
      'skill_copilot_drones',
    ],
    accentColor: '#fbbf24',
    icon: '🌊',
  },
  {
    level: 5,
    title: {
      'zh-TW': '雙ULTRA 融合 III・天罰雷暴＆極星奇點',
      en: 'Dual-ULTRA Fusion III: Tempest & Singularity',
      ja: '双ULTRA融合 III：天罰雷嵐＆極星特異点',
    },
    summary: {
      'zh-TW': '同時解鎖【天罰蝶火雷暴】與【極星奇點貫滅】兩大雙ULTRA融合秘典，以及虛空天雷 ULTRA！',
      en: 'Unlocks BOTH [Cataclysmic Tempest Judgment] and [Celestial Singularity Lance] Dual-ULTRA Fusions + Void Lightning ULTRA!',
      ja: '【天罰蝶火の雷嵐】＆【極星特異点の貫滅】双ULTRA融合とヴォイド雷撃ULTRAを同時解放！',
    },
    shopItemIds: [
      'fusion_recipe_tempest_judgment',
      'fusion_recipe_celestial_singularity',
      'ultra_void_lightning',
      'armory_singularity_core',
    ],
    accentColor: '#a78bfa',
    icon: '⛈',
  },
  {
    level: 6,
    title: {
      'zh-TW': '雙ULTRA 融合 IV・永凍月蝕＆血誓封印',
      en: 'Dual-ULTRA Fusion IV: Prism Lunar Eclipse',
      ja: '双ULTRA融合 IV：永凍月蝕＆血誓の封印',
    },
    summary: {
      'zh-TW': '解鎖【永凍月蝕結界】雙ULTRA融合、金蝶星隕雨 ULTRA 與高報酬【血誓封印】！',
      en: 'Unlocks [Prism Lunar Eclipse] Dual-ULTRA Fusion, Meteor Butterfly ULTRA, and Blood Oath Seal!',
      ja: '【永凍月蝕の結界】双ULTRA融合、金蝶流星ULTRA、高難度【血誓の封印】を解放！',
    },
    shopItemIds: [
      'fusion_recipe_prism_eclipse',
      'ultra_meteor_butterfly',
      'modifier_blood_oath',
    ],
    accentColor: '#7dd3fc',
    icon: '🌒',
  },
  {
    level: 7,
    title: {
      'zh-TW': '雙ULTRA 融合 V・深思千問超算陣',
      en: 'Dual-ULTRA Fusion V: Neural Overdrive',
      ja: '双ULTRA融合 V：深思千問超算陣',
    },
    summary: {
      'zh-TW': '解鎖 DeepSeek + Qwen 終極融合【深思千問超算陣】與稜鏡迴旋輪 ULTRA 藍圖！',
      en: 'Unlocks DeepSeek + Qwen [Neural Overdrive Matrix] Dual-ULTRA Fusion and Prism Boomerang ULTRA!',
      ja: 'DeepSeek＋Qwen 究極融合【深思千問オーバークロック陣】とプリズム輪ULTRAを解放！',
    },
    shopItemIds: ['fusion_recipe_neural_overdrive', 'ultra_prism_boomerang'],
    accentColor: '#6ee7b7',
    icon: '🧠',
  },
  {
    level: 8,
    title: {
      'zh-TW': '雙ULTRA 融合 VI・哥德幻影時空劇場',
      en: 'Dual-ULTRA Fusion VI: Phantom Cinema',
      ja: '双ULTRA融合 VI：ゴシック幻影劇場',
    },
    summary: {
      'zh-TW': '解鎖 Grok + Sora 終極融合【哥德幻影時空劇場】與極霜冰環 ULTRA 藍圖！',
      en: 'Unlocks Grok + Sora [Phantom Gothic Cinema] Dual-ULTRA Fusion and Frost Nova ULTRA!',
      ja: 'Grok＋Sora 究極融合【ゴシック幻影時空劇場】と極霜氷環ULTRAを解放！',
    },
    shopItemIds: ['fusion_recipe_phantom_cinema', 'ultra_frost_nova'],
    accentColor: '#e11d48',
    icon: '🎭',
  },
  {
    level: 9,
    title: {
      'zh-TW': '雙ULTRA 融合 VII・全知架構機翼斬',
      en: 'Dual-ULTRA Fusion VII: Omni-Architect',
      ja: '双ULTRA融合 VII：全知アーキテクト',
    },
    summary: {
      'zh-TW': '解鎖 Cursor + Copilot 最高階融合【全知架構機翼斬】與緋紅奪命鐮 ULTRA 藍圖！',
      en: 'Unlocks the apex Cursor + Copilot [Omni-Architect Wing Array] Dual-ULTRA Fusion and Crimson Scythe ULTRA!',
      ja: '最高峰 Cursor＋Copilot 融合【全知アーキテクト翼刃陣】と緋紅の大鎌ULTRAを解放！',
    },
    shopItemIds: ['fusion_recipe_omni_architect', 'ultra_crimson_scythe'],
    accentColor: '#06b6d4',
    icon: '🛸',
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
  {
    level: 15,
    title: {
      'zh-TW': '星界天賦階梯 I・不朽壁壘',
      en: 'Astral Mastery Tier I · Vital Bastion',
      ja: '星界天賦階梯 I・不朽の防壁',
    },
    summary: {
      'zh-TW': '解鎖 Lv.15 進階等級天賦【不朽星辰壁壘】（最大生命＋護甲大幅強化）。',
      en: 'Unlocks the Lv.15 Level Talent [Vital Star Bastion] for heavy Max HP & Armor scaling.',
      ja: 'Lv.15 上級天賦【不朽の星辰防壁】を解放（最大HP＆防御力を大幅強化）。',
    },
    shopItemIds: [],
    accentColor: '#60a5fa',
    icon: '🛡',
  },
  {
    level: 25,
    title: {
      'zh-TW': '星界天賦階梯 II・瞬影疾風',
      en: 'Astral Mastery Tier II · Swift Reflex',
      ja: '星界天賦階梯 II・瞬影疾風',
    },
    summary: {
      'zh-TW': '解鎖 Lv.25 進階等級天賦【瞬影神經反射】（移速＋武器冷卻雙向縮減）。',
      en: 'Unlocks the Lv.25 Level Talent [Swift Neural Reflex] boosting Move Speed & Cooldown Reduction.',
      ja: 'Lv.25 上級天賦【瞬影神経反射】を解放（移動速度＆クールダウン短縮）。',
    },
    shopItemIds: [],
    accentColor: '#38bdf8',
    icon: '💨',
  },
  {
    level: 40,
    title: {
      'zh-TW': '星界天賦階梯 III・緋紅狂潮',
      en: 'Astral Mastery Tier III · Crimson Frenzy',
      ja: '星界天賦階梯 III・緋紅の狂潮',
    },
    summary: {
      'zh-TW': '解鎖 Lv.40 高階等級天賦【緋紅超頻狂潮】（暴擊率＋全武器威力爆發成長）。',
      en: 'Unlocks the Lv.40 Level Talent [Crimson Overclock Frenzy] for Crit Chance & Might surge.',
      ja: 'Lv.40 高位天賦【緋紅オーバークロック】を解放（クリ率＆全武器威力強化）。',
    },
    shopItemIds: [],
    accentColor: '#fb7185',
    icon: '🔥',
  },
  {
    level: 55,
    title: {
      'zh-TW': '星界天賦階梯 IV・星河擴張',
      en: 'Astral Mastery Tier IV · Starlight Surge',
      ja: '星界天賦階梯 IV・星河の奔流',
    },
    summary: {
      'zh-TW': '解鎖 Lv.55 高階等級天賦【星河超維奔流】（固定攻擊力＋全技能範圍擴張）。',
      en: 'Unlocks the Lv.55 Level Talent [Starlight Dimensional Surge] boosting Flat Attack & Area.',
      ja: 'Lv.55 高位天賦【星河超次元奔流】を解放（固定攻撃力＆攻撃範囲拡大）。',
    },
    shopItemIds: [],
    accentColor: '#c084fc',
    icon: '☄',
  },
  {
    level: 75,
    title: {
      'zh-TW': '星界天賦階梯 V・神域聖盾',
      en: 'Astral Mastery Tier V · Celestial Aegis',
      ja: '星界天賦階梯 V・神域の聖盾',
    },
    summary: {
      'zh-TW': '解鎖 Lv.75 傳說等級天賦【神域黃金聖盾】（生命、護甲與金幣收益全面昇華）。',
      en: 'Unlocks the Lv.75 Legendary Talent [Golden Celestial Aegis] elevating HP, Armor & Gold.',
      ja: 'Lv.75 伝説天賦【神域の黄金聖盾】を解放（HP・防御力・ゴールド獲得量を昇華）。',
    },
    shopItemIds: [],
    accentColor: '#fbbf24',
    icon: '⚜',
  },
  {
    level: 90,
    title: {
      'zh-TW': 'Lv.90 滿級巔峰・永恆萬神之主',
      en: 'Lv.90 Apex · Eternal Pantheon Sovereign',
      ja: 'Lv.90 極致・永遠なる万神の主',
    },
    summary: {
      'zh-TW': '解鎖終極 Lv.90 天賦【永恆萬神之主】！全武器威力激增、必殺急速冷卻，滿級額外 +1 全投射物！',
      en: 'Unlocks the ultimate Lv.90 Talent [Eternal Pantheon Sovereign]: massive Might, Ultimate Haste & +1 Projectile at Max Rank!',
      ja: '究極のLv.90天賦【永遠なる万神の主】を解放！圧倒的威力・必殺加速・最大で弾数+1！',
    },
    shopItemIds: [],
    accentColor: '#fef08a',
    icon: '👑',
  },
];
