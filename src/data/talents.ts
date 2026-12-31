import type { TalentDef, TalentId } from '../types/game';

export const BASE_TALENTS: TalentDef[] = [
  {
    id: 'maxHp',
    tier: 'base',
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
    tier: 'base',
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
    tier: 'base',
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
    tier: 'base',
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
    tier: 'base',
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
    tier: 'base',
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
    tier: 'base',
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
    tier: 'base',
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
  {
    id: 'treasure_luck',
    tier: 'base',
    name: {
      'zh-TW': '尋寶幸運',
      en: 'Treasure Luck',
      ja: 'トレジャーラック',
    },
    description: {
      'zh-TW': '永久提升寶箱與頭目掉落高稀有度（稀有／史詩／傳說／神話）戰地裝備的機率。',
      en: 'Permanently boosts the odds of rolling Rare, Epic, Legendary, and Mythic battlefield gear.',
      ja: '宝箱やボスからレア・エピック・レジェンド・ミシックの高レア戦地装備が出る確率を恒久強化する。',
    },
    icon: '🍀',
    maxRank: 5,
    baseCost: 85,
    costStep: 75,
    perRankLabel: {
      'zh-TW': '+12% 高稀有度裝備機率 / 級',
      en: '+12% High-Rarity Gear Chance / rank',
      ja: '高レア装備排出率 +12% / ランク',
    },
  },
];

export const LEVEL_TALENTS: TalentDef[] = [
  {
    id: 'lv_crit_mastery',
    tier: 'level',
    requiredAccountLevel: 2,
    name: {
      'zh-TW': '星辰狙擊',
      en: 'Astral Precision',
      ja: '星辰の狙撃',
    },
    description: {
      'zh-TW': '永久提升所有攻擊的暴擊機率，讓毀滅性一擊更頻繁觸發。',
      en: 'Permanently increases Critical Strike Chance across all attacks.',
      ja: '全ての攻撃のクリティカル率を恒久的に上昇させる。',
    },
    icon: '🎯',
    maxRank: 5,
    baseCost: 280,
    costStep: 220,
    perRankLabel: {
      'zh-TW': '+3% 暴擊率 / 級',
      en: '+3% Crit Chance / rank',
      ja: 'クリティカル率 +3% / ランク',
    },
  },
  {
    id: 'lv_flat_power',
    tier: 'level',
    requiredAccountLevel: 3,
    name: {
      'zh-TW': '超頻核心出力',
      en: 'Overclocked Core',
      ja: 'オーバークロック出力',
    },
    description: {
      'zh-TW': '永久增加所有武器的基礎固定攻擊力，直接強化每次命中傷害。',
      en: 'Permanently adds Base Flat Attack to every weapon strike.',
      ja: '全武器の基礎固定攻撃力を恒久的に加算する。',
    },
    icon: '⚡',
    maxRank: 5,
    baseCost: 480,
    costStep: 380,
    perRankLabel: {
      'zh-TW': '+4 基礎攻擊力 / 級',
      en: '+4 Base Flat Attack / rank',
      ja: '基礎攻撃力 +4 / ランク',
    },
  },
  {
    id: 'lv_area_domain',
    tier: 'level',
    requiredAccountLevel: 4,
    name: {
      'zh-TW': '星域擴張法則',
      en: 'Astral Domain',
      ja: '星域拡張の法則',
    },
    description: {
      'zh-TW': '永久擴大所有武器與技能的攻擊範圍與判定面積。',
      en: 'Permanently expands the attack area and AoE radius of all weapons.',
      ja: '全武器・スキルの攻撃範囲と効果面積を恒久的に拡大する。',
    },
    icon: '🌌',
    maxRank: 5,
    baseCost: 720,
    costStep: 560,
    perRankLabel: {
      'zh-TW': '+6% 攻擊範圍 / 級',
      en: '+6% Attack Area / rank',
      ja: '攻撃範囲 +6% / ランク',
    },
  },
  {
    id: 'lv_xp_wisdom',
    tier: 'level',
    requiredAccountLevel: 5,
    name: {
      'zh-TW': '阿卡西賢者典籍',
      en: 'Akashic Wisdom',
      ja: 'アカシックの叡智',
    },
    description: {
      'zh-TW': '永久提升局內經驗晶石獲取量，加速成型終極流派。',
      en: 'Permanently increases in-run XP gained from all gems and defeats.',
      ja: '出撃中の経験値獲得量を恒久的に増加させ、ビルド構築を加速する。',
    },
    icon: '📘',
    maxRank: 5,
    baseCost: 1050,
    costStep: 800,
    perRankLabel: {
      'zh-TW': '+8% 經驗獲取 / 級',
      en: '+8% XP Gain / rank',
      ja: '経験値獲得 +8% / ランク',
    },
  },
  {
    id: 'lv_overdrive_haste',
    tier: 'level',
    requiredAccountLevel: 7,
    name: {
      'zh-TW': '神速超載回路',
      en: 'Overdrive Haste',
      ja: 'オーバードライブ加速',
    },
    description: {
      'zh-TW': '永久縮減必殺技冷卻時間，同時大幅加快戰場移動速度。',
      en: 'Permanently reduces Ultimate cooldown while boosting movement speed.',
      ja: '必殺技のクールダウンを短縮し、同時に移動速度を恒久強化する。',
    },
    icon: '⏱',
    maxRank: 4,
    baseCost: 1650,
    costStep: 1250,
    perRankLabel: {
      'zh-TW': '-5% 必殺冷卻 & +5% 移動速度 / 級',
      en: '-5% Ultimate CD & +5% Move Speed / rank',
      ja: '必殺CD -5%・移動速度 +5% / ランク',
    },
  },
  {
    id: 'lv_pantheon_apex',
    tier: 'level',
    requiredAccountLevel: 9,
    name: {
      'zh-TW': '萬神殿至高冠冕',
      en: 'Pantheon Apex',
      ja: 'パンテオン至高の王冠',
    },
    description: {
      'zh-TW': '神域巔峰傳承：大幅強化威力與最大生命，滿級 (Lv.3) 額外 +1 投射物！',
      en: 'Apex divine mastery: boosts Might & Max HP, granting +1 Projectile at Max Rank 3!',
      ja: '神域の極致：攻撃威力と最大HPを大幅強化し、最大ランク3で弾数+1！',
    },
    icon: '👑',
    maxRank: 3,
    baseCost: 2800,
    costStep: 2200,
    perRankLabel: {
      'zh-TW': '+12% 威力、+25 生命 / 級（滿級 +1 投射物！）',
      en: '+12% Might, +25 Max HP / rank (+1 Projectile at Max Rank 3!)',
      ja: '威力+12%・最大HP+25 / ランク（最大ランク3で弾数+1！）',
    },
  },
  {
    id: 'lv_vital_bastion',
    tier: 'level',
    requiredAccountLevel: 15,
    name: {
      'zh-TW': '不朽星辰壁壘',
      en: 'Vital Star Bastion',
      ja: '不朽の星辰防壁',
    },
    description: {
      'zh-TW': '長線進階防禦鍛造：永久大幅增加最大生命值與固定護甲，從容應對高難關卡與魔王衝擊。',
      en: 'Advanced survival mastery: permanently grants heavy Max HP and flat Armor for high-tier stages.',
      ja: '高難度ステージを生き抜くための上級防御鍛造。最大HPと固定防御力を大幅強化する。',
    },
    icon: '🛡',
    maxRank: 6,
    baseCost: 3400,
    costStep: 2200,
    perRankLabel: {
      'zh-TW': '+35 最大生命 & +2 護甲 / 級',
      en: '+35 Max HP & +2 Armor / rank',
      ja: '最大HP +35・防御力 +2 / ランク',
    },
  },
  {
    id: 'lv_swift_reflex',
    tier: 'level',
    requiredAccountLevel: 25,
    name: {
      'zh-TW': '瞬影神經反射',
      en: 'Swift Neural Reflex',
      ja: '瞬影神経反射',
    },
    description: {
      'zh-TW': '強化神經迴路同步率：永久提升戰場移速並進一步壓縮武器冷卻時間。',
      en: 'Synchronizes neural reflexes to permanently boost Move Speed and compress Weapon Cooldowns.',
      ja: '神経回路の同期率を高め、移動速度上昇と武器クールダウン短縮を同時に得る。',
    },
    icon: '💨',
    maxRank: 5,
    baseCost: 4800,
    costStep: 3200,
    perRankLabel: {
      'zh-TW': '+5% 移動速度 & -4% 武器冷卻 / 級',
      en: '+5% Move Speed & -4% Cooldown / rank',
      ja: '移動速度 +5%・クールダウン -4% / ランク',
    },
  },
  {
    id: 'lv_crimson_frenzy',
    tier: 'level',
    requiredAccountLevel: 40,
    name: {
      'zh-TW': '緋紅超頻狂潮',
      en: 'Crimson Overclock Frenzy',
      ja: '緋紅オーバークロック',
    },
    description: {
      'zh-TW': '解放星核輸出限制器：永久強化暴擊率與全武器傷害倍率，橫掃後期魔潮。',
      en: 'Releases astral output limiters for permanent Critical Strike Chance and Might escalation.',
      ja: '星核リミッターを解除し、クリティカル率と全武器ダメージ倍率を恒久増幅する。',
    },
    icon: '🔥',
    maxRank: 5,
    baseCost: 6800,
    costStep: 4400,
    perRankLabel: {
      'zh-TW': '+3% 暴擊率 & +10% 攻擊威力 / 級',
      en: '+3% Crit Chance & +10% Might / rank',
      ja: 'クリティカル率 +3%・威力 +10% / ランク',
    },
  },
  {
    id: 'lv_starlight_surge',
    tier: 'level',
    requiredAccountLevel: 55,
    name: {
      'zh-TW': '星河超維奔流',
      en: 'Starlight Dimensional Surge',
      ja: '星河超次元奔流',
    },
    description: {
      'zh-TW': '引動星河超維能量：永久加算高額固定攻擊力並大幅擴張所有技能範圍。',
      en: 'Channels dimensional starlight to permanently add Base Flat Attack and expand Skill Area.',
      ja: '超次元の星光を導き、高額の基礎固定攻撃力と攻撃範囲拡大を恒久付与する。',
    },
    icon: '☄',
    maxRank: 5,
    baseCost: 9200,
    costStep: 5800,
    perRankLabel: {
      'zh-TW': '+8 基礎攻擊力 & +6% 攻擊範圍 / 級',
      en: '+8 Base Flat Attack & +6% Area / rank',
      ja: '基礎攻撃力 +8・攻撃範囲 +6% / ランク',
    },
  },
  {
    id: 'lv_celestial_aegis',
    tier: 'level',
    requiredAccountLevel: 75,
    name: {
      'zh-TW': '神域黃金聖盾',
      en: 'Golden Celestial Aegis',
      ja: '神域の黄金聖盾',
    },
    description: {
      'zh-TW': '神殿傳說級守護祝福：同步大幅提升生命上限、護甲與金幣戰利品倍率。',
      en: 'Legendary sanctuary blessing simultaneously elevating Max HP, Armor, and Gold Gain.',
      ja: '神殿の伝説的守護。最大HP・防御力・ゴールド獲得量を一気に引き上げる。',
    },
    icon: '⚜',
    maxRank: 5,
    baseCost: 12500,
    costStep: 7500,
    perRankLabel: {
      'zh-TW': '+50 最大生命、+4 護甲 & +15% 金幣 / 級',
      en: '+50 Max HP, +4 Armor & +15% Gold / rank',
      ja: '最大HP+50・防御+4・ゴールド+15% / ランク',
    },
  },
  {
    id: 'lv_eternal_sovereign',
    tier: 'level',
    requiredAccountLevel: 90,
    name: {
      'zh-TW': '永恆萬神之主',
      en: 'Eternal Pantheon Sovereign',
      ja: '永遠なる万神の主',
    },
    description: {
      'zh-TW': 'Lv.90 終極登神階梯：海量攻擊威力與必殺急速冷卻，滿級 (Lv.3) 再額外 +1 全武器投射物！',
      en: 'Lv.90 ultimate ascension: immense Might & Ultimate Haste, granting an extra +1 Projectile at Max Rank 3!',
      ja: 'Lv.90 究極の登神天賦：圧倒的な攻撃威力と必殺加速、最大ランク3でさらに全弾数+1！',
    },
    icon: '👑',
    maxRank: 3,
    baseCost: 18000,
    costStep: 12000,
    perRankLabel: {
      'zh-TW': '+20% 威力 & -6% 必殺冷卻 / 級（滿級再 +1 投射物！）',
      en: '+20% Might & -6% Ultimate CD / rank (+1 Projectile at Max Rank 3!)',
      ja: '威力+20%・必殺CD-6% / ランク（最大ランク3でさらに弾数+1！）',
    },
  },
];

export const TALENTS: TalentDef[] = [...BASE_TALENTS, ...LEVEL_TALENTS];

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
  gearRarityLuck: number;
  critChanceBonus: number;
  flatAttackBonus: number;
  areaMulBonus: number;
  xpGainBonus: number;
  ultimateCdRed: number;
  bonusProjectiles: number;
}

export type TalentBonuses = ComputedTalentBonuses;

export function computeTalentBonuses(
  talents: Record<TalentId, number>,
): ComputedTalentBonuses {
  const rank = (id: TalentId, max: number) =>
    Math.max(0, Math.min(max, Math.floor(talents[id] ?? 0)));

  const hasteRank = rank('lv_overdrive_haste', 4);
  const apexRank = rank('lv_pantheon_apex', 3);
  const bastionRank = rank('lv_vital_bastion', 6);
  const reflexRank = rank('lv_swift_reflex', 5);
  const frenzyRank = rank('lv_crimson_frenzy', 5);
  const surgeRank = rank('lv_starlight_surge', 5);
  const aegisRank = rank('lv_celestial_aegis', 5);
  const sovereignRank = rank('lv_eternal_sovereign', 3);

  return {
    maxHp:
      rank('maxHp', 5) * 15 +
      apexRank * 25 +
      bastionRank * 35 +
      aegisRank * 50,
    mightMul: +(
      rank('might', 5) * 0.08 +
      apexRank * 0.12 +
      frenzyRank * 0.1 +
      sovereignRank * 0.2
    ).toFixed(4),
    moveSpeedMul: +(
      rank('moveSpeed', 5) * 0.06 +
      hasteRank * 0.05 +
      reflexRank * 0.05
    ).toFixed(4),
    magnetMul: rank('magnet', 5) * 0.2,
    goldGainMul: +(rank('goldGain', 5) * 0.15 + aegisRank * 0.15).toFixed(4),
    cooldownRed: Math.min(
      0.55,
      +(rank('cooldown', 5) * 0.06 + reflexRank * 0.04).toFixed(4),
    ),
    armor: rank('armor', 5) * 2 + bastionRank * 2 + aegisRank * 4,
    revivals: rank('revival', 2),
    gearRarityLuck: +(rank('treasure_luck', 5) * 0.12).toFixed(4),
    critChanceBonus: +(
      rank('lv_crit_mastery', 5) * 0.03 +
      frenzyRank * 0.03
    ).toFixed(4),
    flatAttackBonus: rank('lv_flat_power', 5) * 4 + surgeRank * 8,
    areaMulBonus: +(
      rank('lv_area_domain', 5) * 0.06 +
      surgeRank * 0.06
    ).toFixed(4),
    xpGainBonus: rank('lv_xp_wisdom', 5) * 0.08,
    ultimateCdRed: Math.min(
      0.5,
      +(hasteRank * 0.05 + sovereignRank * 0.06).toFixed(4),
    ),
    bonusProjectiles: (apexRank >= 3 ? 1 : 0) + (sovereignRank >= 3 ? 1 : 0),
  };
}
