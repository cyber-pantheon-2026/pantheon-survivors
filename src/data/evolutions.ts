import type {
  CharacterId,
  EvolutionStage,
  EvolutionTalentDef,
  EvolutionTalentTier,
} from '../types/game';

/** Levels at which the hero undergoes visual + passive Evolution. */
export const EVOLUTION_LEVEL_STAGE_1 = 20;
export const EVOLUTION_LEVEL_STAGE_2 = 40;

/** Visual height/stature scale multipliers for Stage 0 (Q-Chibi), Stage 1 (Teen), Stage 2 (Adult). */
export const EVOLUTION_VISUAL_SCALE: Record<EvolutionStage, number> = {
  0: 1.0,
  1: 1.12,
  2: 1.22,
};

export const EVOLUTION_STAGE_LABELS: Record<
  EvolutionStage,
  { 'zh-TW': string; en: string; ja: string }
> = {
  0: { 'zh-TW': '幼體 · Q版形態', en: 'Stage 0 · Chibi Form', ja: '初期 · ちび形態' },
  1: { 'zh-TW': '一階進化 · 成長少女', en: 'Stage I · Awakened Teen', ja: '第一進化 · 成長形態' },
  2: { 'zh-TW': '二階進化 · 究極神格', en: 'Stage II · Apex Sovereign', ja: '第二進化 · 究極神格' },
};

const EVO_CATALOG: Record<string, Record<EvolutionTalentTier, [EvolutionTalentDef, EvolutionTalentDef]>> = {
  gemini: {
    1: [
      {
        id: 'gemini_t1_phantasm',
        characterId: 'gemini',
        tier: 1,
        name: {
          'zh-TW': '星輝瞬影・疾光躍遷',
          en: 'Starlight Phantasm',
          ja: '星輝瞬影・疾光躍遷',
        },
        passiveChange: {
          'zh-TW': '固有被動【星輝敏捷】進化：移動速度 +18%、暴擊率 +15%、投射物 +1。',
          en: 'Evolves Starlight Agility: +18% Move Speed, +15% Crit Chance, +1 Projectile.',
          ja: '固有パッシブ【スターライト・アジリティ】進化：移動速度 +18%、会心率 +15%、弾数 +1。',
        },
        icon: '🌠',
        color: '#4FACFE',
        accentColor: '#FB7299',
        stats: { moveSpeedMul: 0.18, critChance: 0.15, projectileBonus: 1 },
      },
      {
        id: 'gemini_t1_overclock',
        characterId: 'gemini',
        tier: 1,
        name: {
          'zh-TW': '雙子超頻・星軌齊射',
          en: 'Twin-Core Overclock',
          ja: '双子星オーバードライブ',
        },
        passiveChange: {
          'zh-TW': '固有被動【星輝敏捷】進化：冷卻縮減 +14%、攻擊威力 +22%、投射物 +1。',
          en: 'Evolves Starlight Agility: -14% Cooldown, +22% Might, +1 Projectile.',
          ja: '固有パッシブ【スターライト・アジリティ】進化：クールダウン -14%、攻撃威力 +22%、弾数 +1。',
        },
        icon: '✦',
        color: '#FBBF24',
        accentColor: '#8B5CF6',
        stats: { cooldownRed: 0.14, mightMul: 0.22, projectileBonus: 1 },
      },
    ],
    2: [
      {
        id: 'gemini_t2_empress',
        characterId: 'gemini',
        tier: 2,
        name: {
          'zh-TW': '星界女皇・雙瞳臨世',
          en: 'Astral Starlight Empress',
          ja: '星界の女皇・双瞳顕現',
        },
        passiveChange: {
          'zh-TW': '終極被動解放：全武器投射物 +2、攻擊威力 +35%、移動速度 +18%。',
          en: 'Apex Passive Awakening: +2 Projectiles, +35% Might, +18% Move Speed.',
          ja: '究極パッシブ覚醒：全弾数 +2、攻撃威力 +35%、移動速度 +18%。',
        },
        icon: '👑',
        color: '#FB7299',
        accentColor: '#FBBF24',
        stats: { projectileBonus: 2, mightMul: 0.35, moveSpeedMul: 0.18 },
      },
      {
        id: 'gemini_t2_singularity',
        characterId: 'gemini',
        tier: 2,
        name: {
          'zh-TW': '雙子奇點・星冕領域',
          en: 'Binary Star Singularity',
          ja: '連星シンギュラリティ',
        },
        passiveChange: {
          'zh-TW': '終極被動解放：冷卻縮減 +18%、暴擊率 +25%、攻擊範圍 +28%。',
          en: 'Apex Passive Awakening: -18% Cooldown, +25% Crit Chance, +28% Area.',
          ja: '究極パッシブ覚醒：クールダウン -18%、会心率 +25%、攻撃範囲 +28%。',
        },
        icon: '✧',
        color: '#8B5CF6',
        accentColor: '#4FACFE',
        stats: { cooldownRed: 0.18, critChance: 0.25, areaMul: 0.28 },
      },
    ],
  },

  chatgpt: {
    1: [
      {
        id: 'chatgpt_t1_sovereign',
        characterId: 'chatgpt',
        tier: 1,
        name: {
          'zh-TW': '蒼穹龍霸・銀角破軍',
          en: 'Skyward Dragon Sovereign',
          ja: '蒼穹龍覇・銀角破軍',
        },
        passiveChange: {
          'zh-TW': '固有被動【龍威霸體】進化：攻擊威力 +35%、攻擊範圍 +22%。',
          en: 'Evolves Draconic Might: +35% Might & +22% Attack Area.',
          ja: '固有パッシブ【ドラゴニック・マイト】進化：攻撃威力 +35%、攻撃範囲 +22%。',
        },
        icon: '🐉',
        color: '#93C5FD',
        accentColor: '#FFFFFF',
        stats: { mightMul: 0.35, areaMul: 0.22 },
      },
      {
        id: 'chatgpt_t1_aegis',
        characterId: 'chatgpt',
        tier: 1,
        name: {
          'zh-TW': '銀鱗聖鎧・白翼護主',
          en: 'Silver-Scale Aegis',
          ja: '銀鱗の聖鎧・白翼庇護',
        },
        passiveChange: {
          'zh-TW': '固有被動【龍威霸體】進化：最大生命 +65、護甲 +5、攻擊威力 +20%。',
          en: 'Evolves Draconic Might: +65 Max HP, +5 Armor, +20% Might.',
          ja: '固有パッシブ【ドラゴニック・マイト】進化：最大HP +65、防御 +5、攻撃威力 +20%。',
        },
        icon: '🛡',
        color: '#E8E6F5',
        accentColor: '#B8AED8',
        stats: { maxHp: 65, armor: 5, mightMul: 0.2 },
      },
    ],
    2: [
      {
        id: 'chatgpt_t2_deity',
        characterId: 'chatgpt',
        tier: 2,
        name: {
          'zh-TW': '太古龍神・滅世吐息',
          en: 'Primordial Dragon Deity',
          ja: '太古龍神・滅世の吐息',
        },
        passiveChange: {
          'zh-TW': '終極被動解放：攻擊威力 +55%、攻擊範圍 +30%、暴擊率 +25%。',
          en: 'Apex Passive Awakening: +55% Might, +30% Area, +25% Crit Chance.',
          ja: '究極パッシブ覚醒：攻撃威力 +55%、攻撃範囲 +30%、会心率 +25%。',
        },
        icon: '❖',
        color: '#FFFFFF',
        accentColor: '#60A5FA',
        stats: { mightMul: 0.55, areaMul: 0.3, critChance: 0.25 },
      },
      {
        id: 'chatgpt_t2_seraph',
        characterId: 'chatgpt',
        tier: 2,
        name: {
          'zh-TW': '純白神翼・天界馳騁',
          en: 'Seraphic White Wings',
          ja: '純白神翼・天界翔破',
        },
        passiveChange: {
          'zh-TW': '終極被動解放：最大生命 +120、移動速度 +22%、冷卻縮減 +16%。',
          en: 'Apex Passive Awakening: +120 Max HP, +22% Move Speed, -16% Cooldown.',
          ja: '究極パッシブ覚醒：最大HP +120、移動速度 +22%、クールダウン -16%。',
        },
        icon: '🕊',
        color: '#BAE6FD',
        accentColor: '#E8E6F5',
        stats: { maxHp: 120, moveSpeedMul: 0.22, cooldownRed: 0.16 },
      },
    ],
  },

  claude: {
    1: [
      {
        id: 'claude_t1_judgment',
        characterId: 'claude',
        tier: 1,
        name: {
          'zh-TW': '聖典審判・向日星芒',
          en: 'Codex Starburst Judgment',
          ja: '聖典審判・向日葵星芒',
        },
        passiveChange: {
          'zh-TW': '固有被動【聖域律法】進化：冷卻縮減 +16%、攻擊威力 +28%、攻擊範圍 +18%。',
          en: 'Evolves Sanctuary Discipline: -16% Cooldown, +28% Might, +18% Area.',
          ja: '固有パッシブ【サンクチュアリ規律】進化：クールダウン -16%、攻撃威力 +28%、攻撃範囲 +18%。',
        },
        icon: '☀',
        color: '#EA580C',
        accentColor: '#FDE68A',
        stats: { cooldownRed: 0.16, mightMul: 0.28, areaMul: 0.18 },
      },
      {
        id: 'claude_t1_sanctuary',
        characterId: 'claude',
        tier: 1,
        name: {
          'zh-TW': '不滅聖域・象牙聖紗',
          en: 'Eternal Ivory Sanctuary',
          ja: '不滅の象牙聖域',
        },
        passiveChange: {
          'zh-TW': '固有被動【聖域律法】進化：最大生命 +90、生命再生 +3.5/s、護甲 +6。',
          en: 'Evolves Sanctuary Discipline: +90 Max HP, +3.5 HP/s Regen, +6 Armor.',
          ja: '固有パッシブ【サンクチュアリ規律】進化：最大HP +90、HP再生 +3.5/s、防御 +6。',
        },
        icon: '✝',
        color: '#F59E0B',
        accentColor: '#FAF5EF',
        stats: { maxHp: 90, hpRegen: 3.5, armor: 6 },
      },
    ],
    2: [
      {
        id: 'claude_t2_truth',
        characterId: 'claude',
        tier: 2,
        name: {
          'zh-TW': '真理聖女・律法降臨',
          en: 'Saintess of Absolute Truth',
          ja: '真理の聖女・律法降臨',
        },
        passiveChange: {
          'zh-TW': '終極被動解放：冷卻縮減 +20%、攻擊威力 +42%、投射物 +2。',
          en: 'Apex Passive Awakening: -20% Cooldown, +42% Might, +2 Projectiles.',
          ja: '究極パッシブ覚醒：クールダウン -20%、攻撃威力 +42%、弾数 +2。',
        },
        icon: '📖',
        color: '#F97316',
        accentColor: '#FEF08A',
        stats: { cooldownRed: 0.2, mightMul: 0.42, projectileBonus: 2 },
      },
      {
        id: 'claude_t2_providence',
        characterId: 'claude',
        tier: 2,
        name: {
          'zh-TW': '神聖庇護・黃金聖殿',
          en: 'Divine Golden Providence',
          ja: '神聖庇護・黄金聖殿',
        },
        passiveChange: {
          'zh-TW': '終極被動解放：最大生命 +150、生命再生 +6/s、護甲 +8、攻擊範圍 +26%。',
          en: 'Apex Passive Awakening: +150 Max HP, +6 HP/s Regen, +8 Armor, +26% Area.',
          ja: '究極パッシブ覚醒：最大HP +150、HP再生 +6/s、防御 +8、攻撃範囲 +26%。',
        },
        icon: '🏛',
        color: '#FBBF24',
        accentColor: '#EA580C',
        stats: { maxHp: 150, hpRegen: 6, armor: 8, areaMul: 0.26 },
      },
    ],
  },

  deepseek: {
    1: [
      {
        id: 'deepseek_t1_maelstrom',
        characterId: 'deepseek',
        tier: 1,
        name: {
          'zh-TW': '深淵漩渦・海嘯狂潮',
          en: 'Abyssal Maelstrom',
          ja: '深淵メイルシュトローム',
        },
        passiveChange: {
          'zh-TW': '固有被動【深淵潮汐】進化：攻擊範圍 +34%、暴擊率 +16%、投射物 +1。',
          en: 'Evolves Abyssal Tide: +34% Area, +16% Crit Chance, +1 Projectile.',
          ja: '固有パッシブ【アビサル・タイド】進化：攻撃範囲 +34%、会心率 +16%、弾数 +1。',
        },
        icon: '🌊',
        color: '#38BDF8',
        accentColor: '#5AA9E6',
        stats: { areaMul: 0.34, critChance: 0.16, projectileBonus: 1 },
      },
      {
        id: 'deepseek_t1_harvest',
        characterId: 'deepseek',
        tier: 1,
        name: {
          'zh-TW': '歸墟吞噬・萬象汲取',
          en: 'Singularity Harvest',
          ja: '帰墟呑噬・万象吸収',
        },
        passiveChange: {
          'zh-TW': '固有被動【深淵潮汐】進化：拾取磁力 +65%、經驗倍率 +30%、攻擊威力 +24%。',
          en: 'Evolves Abyssal Tide: +65% Pickup Radius, +30% XP Gain, +24% Might.',
          ja: '固有パッシブ【アビサル・タイド】進化：回収範囲 +65%、経験値 +30%、攻撃威力 +24%。',
        },
        icon: '◉',
        color: '#A855F7',
        accentColor: '#38BDF8',
        stats: { pickupMul: 0.65, xpGainMul: 0.3, mightMul: 0.24 },
      },
    ],
    2: [
      {
        id: 'deepseek_t2_leviathan',
        characterId: 'deepseek',
        tier: 2,
        name: {
          'zh-TW': '量子海皇・滅世蒼鯨',
          en: 'Quantum Abyssal Leviathan',
          ja: '量子海皇・滅世の蒼鯨',
        },
        passiveChange: {
          'zh-TW': '終極被動解放：攻擊範圍 +48%、攻擊威力 +45%、投射物 +2。',
          en: 'Apex Passive Awakening: +48% Area, +45% Might, +2 Projectiles.',
          ja: '究極パッシブ覚醒：攻撃範囲 +48%、攻撃威力 +45%、弾数 +2。',
        },
        icon: '🐋',
        color: '#2E5FA8',
        accentColor: '#38BDF8',
        stats: { areaMul: 0.48, mightMul: 0.45, projectileBonus: 2 },
      },
      {
        id: 'deepseek_t2_trench',
        characterId: 'deepseek',
        tier: 2,
        name: {
          'zh-TW': '無盡深海・真理湧泉',
          en: 'Endless Deep Trench',
          ja: '無尽の深海・真理の泉',
        },
        passiveChange: {
          'zh-TW': '終極被動解放：拾取磁力 +90%、金幣/經驗 +40%、冷卻縮減 +18%。',
          en: 'Apex Passive Awakening: +90% Pickup, +40% Gold & XP Gain, -18% Cooldown.',
          ja: '究極パッシブ覚醒：回収範囲 +90%、金貨＆経験値 +40%、クールダウン -18%。',
        },
        icon: '🌀',
        color: '#6366F1',
        accentColor: '#A855F7',
        stats: { pickupMul: 0.9, goldGainMul: 0.4, xpGainMul: 0.4, cooldownRed: 0.18 },
      },
    ],
  },
};

const UNIVERSAL_FALLBACK: Record<EvolutionTalentTier, [EvolutionTalentDef, EvolutionTalentDef]> = {
  1: [
    {
      id: 'universal_t1_vanguard',
      characterId: 'universal',
      tier: 1,
      name: {
        'zh-TW': '星界覺醒・破軍鋒芒',
        en: 'Astral Awakening · Vanguard',
        ja: '星界覚醒・破軍の鋒',
      },
      passiveChange: {
        'zh-TW': '固有被動進化：攻擊威力 +28%、暴擊率 +15%、投射物 +1。',
        en: 'Evolves Innate Passive: +28% Might, +15% Crit Chance, +1 Projectile.',
        ja: '固有パッシブ進化：攻撃威力 +28%、会心率 +15%、弾数 +1。',
      },
      icon: '⚔',
      color: '#FBBF24',
      accentColor: '#FB7299',
      stats: { mightMul: 0.28, critChance: 0.15, projectileBonus: 1 },
    },
    {
      id: 'universal_t1_bastion',
      characterId: 'universal',
      tier: 1,
      name: {
        'zh-TW': '星界覺醒・聖輝庇護',
        en: 'Astral Awakening · Bastion',
        ja: '星界覚醒・聖輝庇護',
      },
      passiveChange: {
        'zh-TW': '固有被動進化：最大生命 +80、冷卻縮減 +14%、攻擊範圍 +20%。',
        en: 'Evolves Innate Passive: +80 Max HP, -14% Cooldown, +20% Area.',
        ja: '固有パッシブ進化：最大HP +80、クールダウン -14%、攻撃範囲 +20%。',
      },
      icon: '🛡',
      color: '#38BDF8',
      accentColor: '#8B5CF6',
      stats: { maxHp: 80, cooldownRed: 0.14, areaMul: 0.2 },
    },
  ],
  2: [
    {
      id: 'universal_t2_apex',
      characterId: 'universal',
      tier: 2,
      name: {
        'zh-TW': '究極神格・萬星齊耀',
        en: 'Apex Pantheon · Supernova',
        ja: '究極神格・万星斉耀',
      },
      passiveChange: {
        'zh-TW': '終極被動解放：攻擊威力 +45%、投射物 +2、暴擊率 +22%。',
        en: 'Apex Passive Awakening: +45% Might, +2 Projectiles, +22% Crit Chance.',
        ja: '究極パッシブ覚醒：攻撃威力 +45%、弾数 +2、会心率 +22%。',
      },
      icon: '👑',
      color: '#FB7299',
      accentColor: '#FBBF24',
      stats: { mightMul: 0.45, projectileBonus: 2, critChance: 0.22 },
    },
    {
      id: 'universal_t2_dominion',
      characterId: 'universal',
      tier: 2,
      name: {
        'zh-TW': '究極神格・永恆領域',
        en: 'Apex Pantheon · Dominion',
        ja: '究極神格・永劫領域',
      },
      passiveChange: {
        'zh-TW': '終極被動解放：冷卻縮減 +20%、攻擊範圍 +35%、最大生命 +120。',
        en: 'Apex Passive Awakening: -20% Cooldown, +35% Area, +120 Max HP.',
        ja: '究極パッシブ覚醒：クールダウン -20%、攻撃範囲 +35%、最大HP +120。',
      },
      icon: '✦',
      color: '#A855F7',
      accentColor: '#38BDF8',
      stats: { cooldownRed: 0.2, areaMul: 0.35, maxHp: 120 },
    },
  ],
};

const ALL_TALENTS_MAP = new Map<string, EvolutionTalentDef>();
for (const tiers of [...Object.values(EVO_CATALOG), UNIVERSAL_FALLBACK]) {
  for (const pair of [tiers[1], tiers[2]]) {
    for (const def of pair) {
      ALL_TALENTS_MAP.set(def.id, def);
    }
  }
}

export function getEvolutionChoices(
  characterId: CharacterId,
  tier: EvolutionTalentTier,
): [EvolutionTalentDef, EvolutionTalentDef] {
  const heroSet = EVO_CATALOG[characterId];
  return heroSet ? heroSet[tier] : UNIVERSAL_FALLBACK[tier];
}

export function getEvolutionTalentById(id: string): EvolutionTalentDef | undefined {
  return ALL_TALENTS_MAP.get(id);
}

/** Artist-delivered RGBA evolution sprites (zero 404s: only registered paths are returned). */
const EVOLUTION_SPRITE_MAP: Record<string, Partial<Record<EvolutionTalentTier, string>>> = {
  gemini: {
    1: 'assets/evolution/gemini_evo1_teen.png',
    2: 'assets/evolution/gemini_evo2_adult.png',
  },
  chatgpt: {
    1: 'assets/evolution/chatgpt_evo1_teen.png',
    2: 'assets/evolution/chatgpt_evo2_adult.png',
  },
  claude: {
    1: 'assets/evolution/claude_evo1_teen.png',
    2: 'assets/evolution/claude_evo2_adult.png',
  },
};

/** Artist-delivered RGBA dynamic action Ultimate Cut-In portraits (zero 404s). */
const ULTIMATE_CUTIN_SPRITE_MAP: Record<string, string> = {
  gemini: 'assets/ultimates/gemini_ult_cutin.png',
  chatgpt: 'assets/ultimates/chatgpt_ult_cutin.png',
  claude: 'assets/ultimates/claude_ult_cutin.png',
  grok: 'assets/ultimates/grok_ult_cutin.png',
};

export function getEvolutionSpritePath(
  characterId: CharacterId,
  stage: EvolutionStage,
): string | null {
  if (stage === 0) return null;
  return EVOLUTION_SPRITE_MAP[characterId]?.[stage] ?? null;
}

export function getUltimateCutInSpritePath(
  characterId: CharacterId,
  fallbackPortrait: string,
): string {
  return ULTIMATE_CUTIN_SPRITE_MAP[characterId] ?? fallbackPortrait;
}
