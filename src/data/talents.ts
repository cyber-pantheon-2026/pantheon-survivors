import type { TalentDef, TalentId } from '../types/game';

export const TALENTS: TalentDef[] = [
  {
    id: 'maxHp',
    name: {
      'zh-TW': '星界生命鍛造',
      en: 'Astral Vitality',
      ja: '星界の生命鍛造',
    },
    description: {
      'zh-TW': '永久提升所有角色的最大生命值上限。',
      en: 'Permanently increases Max HP for all characters.',
      ja: '全キャラクターの最大HPを恒久的に上昇させる。',
    },
    icon: '♥',
    maxRank: 5,
    baseCost: 60,
    costStep: 50,
    perRankLabel: {
      'zh-TW': '+15 最大生命 / 級',
      en: '+15 Max HP / rank',
      ja: '最大HP +15 / ランク',
    },
  },
  {
    id: 'might',
    name: {
      'zh-TW': '萬神殿威能',
      en: 'Pantheon Might',
      ja: 'パンテオンの威能',
    },
    description: {
      'zh-TW': '永久提升所有武器的基礎傷害倍率。',
      en: 'Permanently boosts damage multiplier for all weapons.',
      ja: '全武器のダメージ倍率を恒久的に強化する。',
    },
    icon: '⚔',
    maxRank: 5,
    baseCost: 80,
    costStep: 70,
    perRankLabel: {
      'zh-TW': '+8% 攻擊威力 / 級',
      en: '+8% Might / rank',
      ja: '攻撃威力 +8% / ランク',
    },
  },
  {
    id: 'moveSpeed',
    name: {
      'zh-TW': '星軌疾步',
      en: 'Starlight Stride',
      ja: '星軌の疾歩',
    },
    description: {
      'zh-TW': '永久加快角色在戰場上的移動速度。',
      en: 'Permanently boosts character movement speed in the arena.',
      ja: '戦場での移動速度を恒久的に向上させる。',
    },
    icon: '✦',
    maxRank: 5,
    baseCost: 65,
    costStep: 55,
    perRankLabel: {
      'zh-TW': '+6% 移動速度 / 級',
      en: '+6% Move Speed / rank',
      ja: '移動速度 +6% / ランク',
    },
  },
  {
    id: 'magnet',
    name: {
      'zh-TW': '引力星環',
      en: 'Graviton Magnet',
      ja: '引力スターリング',
    },
    description: {
      'zh-TW': '永久擴大經驗晶石、金幣與道具的磁力拾取範圍。',
      en: 'Permanently expands pickup radius for XP gems, gold, and drops.',
      ja: '経験値ジェムやゴールドの回収範囲を恒久的に拡大する。',
    },
    icon: '◎',
    maxRank: 5,
    baseCost: 55,
    costStep: 45,
    perRankLabel: {
      'zh-TW': '+20% 拾取半徑 / 級',
      en: '+20% Magnet / rank',
      ja: '回収範囲 +20% / ランク',
    },
  },
  {
    id: 'goldGain',
    name: {
      'zh-TW': '皇室鑄幣術',
      en: 'Royal Minting',
      ja: '王室造幣術',
    },
    description: {
      'zh-TW': '永久增加局內拾取與結算獲得的金幣收益。',
      en: 'Permanently increases all Gold earned during runs.',
      ja: '出撃中に獲得できるゴールドを恒久的に増やす。',
    },
    icon: '🪙',
    maxRank: 5,
    baseCost: 75,
    costStep: 65,
    perRankLabel: {
      'zh-TW': '+15% 金幣收益 / 級',
      en: '+15% Gold Gain / rank',
      ja: 'ゴールド獲得 +15% / ランク',
    },
  },
  {
    id: 'cooldown',
    name: {
      'zh-TW': '時序加速紋',
      en: 'Chrono Sigil',
      ja: '時序加速の紋章',
    },
    description: {
      'zh-TW': '永久縮減所有武器的施放冷卻時間。',
      en: 'Permanently reduces cooldowns across every weapon.',
      ja: '全武器のクールダウンを恒久的に短縮する。',
    },
    icon: '⌛',
    maxRank: 5,
    baseCost: 95,
    costStep: 85,
    perRankLabel: {
      'zh-TW': '-6% 武器冷卻 / 級',
      en: '-6% Cooldown / rank',
      ja: 'クールダウン -6% / ランク',
    },
  },
  {
    id: 'armor',
    name: {
      'zh-TW': '星金庇護',
      en: 'Celestial Aegis',
      ja: '星金の庇護',
    },
    description: {
      'zh-TW': '永久增加固定護甲值，直接減免每次承受傷害。',
      en: 'Permanently adds flat Armor reducing every hit taken.',
      ja: '固定防御力を恒久的に増やし、被ダメージを軽減する。',
    },
    icon: '🛡',
    maxRank: 5,
    baseCost: 70,
    costStep: 60,
    perRankLabel: {
      'zh-TW': '+2 固定護甲 / 級',
      en: '+2 Armor / rank',
      ja: '防御力 +2 / ランク',
    },
  },
  {
    id: 'revival',
    name: {
      'zh-TW': '星界不滅恩典',
      en: 'Astral Revival',
      ja: '星界の不滅恩寵',
    },
    description: {
      'zh-TW': '生命歸零時消耗 1 次復活，回復 65% 生命並釋放擊退衝擊波。',
      en: 'Defy defeat once per rank, restoring 65% HP with a golden shockwave.',
      ja: 'HPが0になった際、65%回復＋衝撃波で蘇生する回数を増やす。',
    },
    icon: '✧',
    maxRank: 2,
    baseCost: 350,
    costStep: 450,
    perRankLabel: {
      'zh-TW': '+1 局內復活 / 級',
      en: '+1 Revive / rank',
      ja: '復活回数 +1 / ランク',
    },
  },
];

export function getTalentCost(talent: TalentDef, currentRank: number): number {
  return talent.baseCost + currentRank * talent.costStep;
}

export function getTotalSpentTalentGold(
  talents: Record<TalentId, number>,
): number {
  let total = 0;
  for (const talent of TALENTS) {
    const rank = Math.max(0, Math.min(talent.maxRank, talents[talent.id] ?? 0));
    for (let r = 0; r < rank; r++) {
      total += getTalentCost(talent, r);
    }
  }
  return total;
}

export interface ComputedTalentBonuses {
  maxHp: number;
  mightMul: number;
  moveSpeedMul: number;
  magnetMul: number;
  goldGainMul: number;
  cooldownRed: number;
  armor: number;
  revivals: number;
}

export function computeTalentBonuses(
  talents: Record<TalentId, number>,
): ComputedTalentBonuses {
  const rank = (id: TalentId, max: number) =>
    Math.max(0, Math.min(max, Math.floor(talents[id] ?? 0)));

  return {
    maxHp: rank('maxHp', 5) * 15,
    mightMul: rank('might', 5) * 0.08,
    moveSpeedMul: rank('moveSpeed', 5) * 0.06,
    magnetMul: rank('magnet', 5) * 0.2,
    goldGainMul: rank('goldGain', 5) * 0.15,
    cooldownRed: rank('cooldown', 5) * 0.06,
    armor: rank('armor', 5) * 2,
    revivals: rank('revival', 2),
  };
}
