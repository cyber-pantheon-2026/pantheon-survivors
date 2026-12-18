import type {
  ShopItemDef,
  ShopItemId,
  ShopSaveState,
  WeaponId,
} from '../types/game';

export interface ShopBonuses {
  startingXpBonus: number;
  critChanceBonus: number;
  startAtLevel2: boolean;
  propDropMul: number;
  startingGoldBonus: number;
  weaponMastery: Partial<Record<WeaponId, number>>;
  extraRevives: number;
  startMagnetDouble: boolean;
  goldRunMul: number;
  xpRunMul: number;
  enemyDensityMul: number;
}

/**
 * Handcrafted Reliquary Armory & Shop catalog for Pantheon Survivors.
 *
 * Categories:
 * - `relic`: Permanent passive blessings active on every run once owned.
 * - `armory`: Permanent +20% Might weapon masteries for the 4 arcane armory weapons.
 * - `consumable`: Stackable (max 5) run-prep provisions; toggle Armed/Disarmed before launching.
 * - `modifier`: Permanent toggleable challenge seals for high-risk, high-reward runs.
 */
export const SHOP_ITEMS: ShopItemDef[] = [
  // ------------------------------------------------------------------ Relics
  {
    id: 'relic_first_light',
    category: 'relic',
    name: {
      'zh-TW': '初光提燈',
      en: 'First Light Lantern',
      ja: '初光のランタン',
    },
    description: {
      'zh-TW': '銘刻創世餘暉的黃銅提燈，開局即指引星界經驗流向你身邊。',
      en: 'A brass lantern holding dawn starlight that accelerates early experience growth in every run.',
      ja: '創世の残光を宿す真鍮のランタン。出撃直後から経験値の獲得効率を高める。',
    },
    effectLabel: {
      'zh-TW': '初始經驗獲取 +15%',
      en: '+15% Starting XP Gain',
      ja: '初期経験値獲得 +15%',
    },
    icon: '✦',
    accentColor: '#fde047',
    cost: 220,
    maxQuantity: 1,
  },
  {
    id: 'relic_valkyrie_signet',
    category: 'relic',
    name: {
      'zh-TW': '女武神印戒',
      en: 'Valkyrie Signet',
      ja: 'ヴァルキリーの印章',
    },
    description: {
      'zh-TW': '萬神殿近衛騎士配戴的緋金戰戒，讓所有攻擊更容易命中敵陣要害。',
      en: 'A crimson-gold war signet worn by Pantheon valkyries, sharpening every strike into lethal crits.',
      ja: '万神殿の戦乙女が帯びた緋金の印章。あらゆる攻撃の急所命中率を引き上げる。',
    },
    effectLabel: {
      'zh-TW': '全武器暴擊率 +10%',
      en: '+10% Crit Chance',
      ja: 'クリティカル率 +10%',
    },
    icon: '⚔',
    accentColor: '#fb7185',
    cost: 340,
    maxQuantity: 1,
  },
  {
    id: 'relic_chrono_watch',
    category: 'relic',
    name: {
      'zh-TW': '時序懷錶',
      en: 'Chrono Pocket Watch',
      ja: 'クロノ懐中時計',
    },
    description: {
      'zh-TW': '撥快半刻時光的秘銀懷錶，出擊瞬間便以 Lv.2 姿態搶佔先機。',
      en: 'A silver timepiece wound half a beat ahead, launching every run at Level 2 with an immediate upgrade draft.',
      ja: '時を半拍進める銀の懐中時計。出撃と同時に Lv.2 から開始し先手を取る。',
    },
    effectLabel: {
      'zh-TW': '開局直接從 Lv.2 開始',
      en: 'Start Every Run at Lv.2',
      ja: '出撃時に Lv.2 から開始',
    },
    icon: '⏱',
    accentColor: '#a78bfa',
    cost: 480,
    maxQuantity: 1,
  },
  {
    id: 'relic_gilded_satchel',
    category: 'relic',
    name: {
      'zh-TW': '鎏金行囊',
      en: 'Gilded Satchel',
      ja: '金箔の行嚢',
    },
    description: {
      'zh-TW': '織入聚財絲線的聖堂商會行囊，攜帶備用軍資並提升場景箱罐與神燈掉落率。',
      en: 'A merchant relic threaded with gilded wire that grants starting gold and boosts battlefield prop drops.',
      ja: '金糸を織り込んだ聖堂商会の行嚢。初期ゴールドを増やし破壊オブジェクトのドロップ率を上げる。',
    },
    effectLabel: {
      'zh-TW': '初始金幣 +50 · 物件掉落 +25%',
      en: '+50 Starting Gold · +25% Prop Drops',
      ja: '初期ゴールド +50・オブジェクトドロップ +25%',
    },
    icon: '⚱',
    accentColor: '#f59e0b',
    cost: 300,
    maxQuantity: 1,
  },

  // --------------------------------------------------------- Armory Masteries
  {
    id: 'armory_cryo_grimoire',
    category: 'armory',
    name: {
      'zh-TW': '永凍魔典',
      en: 'Cryo Grimoire',
      ja: '永凍の魔導書',
    },
    description: {
      'zh-TW': '收錄極地冰紋術式的珍本，永久強化「極霜冰環」的冰封爆發與碎冰威力。',
      en: 'An ancient glacial treatise permanently empowering Frost Nova Ring blasts and ice-shatter damage.',
      ja: '極地の氷紋術式を記した魔導書。「フロストノヴァ・リング」の威力を永久強化する。',
    },
    effectLabel: {
      'zh-TW': '極霜冰環 威力 +20%',
      en: 'Frost Nova Ring +20% Might',
      ja: 'フロストノヴァ・リング 威力 +20%',
    },
    icon: '❄',
    accentColor: '#7dd3fc',
    cost: 360,
    maxQuantity: 1,
    weaponMasteryId: 'frost_nova_ring',
  },
  {
    id: 'armory_reaper_blueprint',
    category: 'armory',
    name: {
      'zh-TW': '緋鐮鍛造藍圖',
      en: 'Reaper Blueprint',
      ja: '緋鎌の鍛造設計図',
    },
    description: {
      'zh-TW': '以黑曜紅鋼繪製的處決兵器圖譜，永久強化「緋紅奪命鐮」的斬擊與流血處決傷害。',
      en: 'Obsidian-crimson forging schematics permanently boosting Crimson Scythe slashes and bleed executions.',
      ja: '黒曜紅鋼で描かれた処刑兵器の図面。「クリムゾン・サイズ」の斬撃と出血威力を永久強化。',
    },
    effectLabel: {
      'zh-TW': '緋紅奪命鐮 威力 +20%',
      en: 'Crimson Scythe +20% Might',
      ja: 'クリムゾン・サイズ 威力 +20%',
    },
    icon: '☽',
    accentColor: '#f43f5e',
    cost: 380,
    maxQuantity: 1,
    weaponMasteryId: 'crimson_scythe',
  },
  {
    id: 'armory_singularity_core',
    category: 'armory',
    name: {
      'zh-TW': '奇點重力核心',
      en: 'Singularity Core',
      ja: '特異点コア',
    },
    description: {
      'zh-TW': '封存微型星核的紫晶容器，永久強化「重力奇點漩渦」的引力灼燒與內爆威力。',
      en: 'An amethyst containment vessel permanently amplifying Gravity Singularity vortex burn and implosions.',
      ja: '極小の星核を封じた紫晶コア。「グラビティ・シンギュラリティ」の渦と内爆威力を永久強化。',
    },
    effectLabel: {
      'zh-TW': '重力奇點漩渦 威力 +20%',
      en: 'Gravity Singularity +20% Might',
      ja: 'グラビティ・シンギュラリティ 威力 +20%',
    },
    icon: '◉',
    accentColor: '#a855f7',
    cost: 420,
    maxQuantity: 1,
    weaponMasteryId: 'gravity_singularity',
  },
  {
    id: 'armory_aegis_codex',
    category: 'armory',
    name: {
      'zh-TW': '天盾星鏡典籍',
      en: 'Aegis Mirror Codex',
      ja: 'イージス鏡典',
    },
    description: {
      'zh-TW': '詳載星鏡折射與雷霆共鳴的黃金法典，永久強化「天盾星鏡陣」的反傷與連鎖落雷。',
      en: 'A golden codex of mirror refraction permanently enhancing Aegis Mirrors reflect and chain lightning.',
      ja: '星鏡反射と雷鳴共鳴を記した黄金法典。「イージス・ミラーズ」の反撃と連鎖雷を永久強化。',
    },
    effectLabel: {
      'zh-TW': '天盾星鏡陣 威力 +20%',
      en: 'Aegis Mirrors +20% Might',
      ja: 'イージス・ミラーズ 威力 +20%',
    },
    icon: '◈',
    accentColor: '#fbbf24',
    cost: 400,
    maxQuantity: 1,
    weaponMasteryId: 'aegis_mirrors',
  },

  // ------------------------------------------------------------- Consumables
  {
    id: 'consumable_dawn_elixir',
    category: 'consumable',
    name: {
      'zh-TW': '晨曦復甦藥水',
      en: 'Dawn Revival Elixir',
      ja: '暁の蘇生薬',
    },
    description: {
      'zh-TW': '裝備後於下場出擊時消耗 1 瓶，賦予額外 1 次戰場復活機會。',
      en: 'Arm for your next run (consumes 1 charge on deploy) to gain +1 extra Revival on the battlefield.',
      ja: '装備して出撃すると1本消費し、その挑戦中のみ復活回数を +1 追加する。',
    },
    effectLabel: {
      'zh-TW': '下場出擊 復活次數 +1',
      en: '+1 Extra Revive (Next Run)',
      ja: '次回出撃 復活回数 +1',
    },
    icon: '⚗',
    accentColor: '#34d399',
    cost: 160,
    maxQuantity: 5,
  },
  {
    id: 'consumable_magnet_scroll',
    category: 'consumable',
    name: {
      'zh-TW': '星引磁力卷軸',
      en: 'Astral Magnet Scroll',
      ja: '星引の磁力巻物',
    },
    description: {
      'zh-TW': '裝備後於下場出擊時消耗 1 卷，讓整場戰鬥的基礎拾取磁力範圍加倍。',
      en: 'Arm for your next run (consumes 1 charge on deploy) to double your starting pickup magnet radius.',
      ja: '装備して出撃すると1巻消費し、その挑戦中の基礎回収範囲を2倍にする。',
    },
    effectLabel: {
      'zh-TW': '下場出擊 拾取半徑 ×2',
      en: '2× Pickup Radius (Next Run)',
      ja: '次回出撃 回収範囲 ×2',
    },
    icon: '📜',
    accentColor: '#38bdf8',
    cost: 120,
    maxQuantity: 5,
  },
  {
    id: 'consumable_fortune_charm',
    category: 'consumable',
    name: {
      'zh-TW': '黃金幸運符',
      en: 'Golden Fortune Charm',
      ja: '黄金の幸運札',
    },
    description: {
      'zh-TW': '裝備後於下場出擊時消耗 1 枚，整場戰鬥獲得的金幣收益大幅提升 +50%。',
      en: 'Arm for your next run (consumes 1 charge on deploy) to boost all Gold earned in that run by +50%.',
      ja: '装備して出撃すると1枚消費し、その挑戦で獲得するゴールドを +50% 増加させる。',
    },
    effectLabel: {
      'zh-TW': '下場出擊 金幣收益 +50%',
      en: '+50% Gold Gain (Next Run)',
      ja: '次回出撃 ゴールド獲得 +50%',
    },
    icon: '✧',
    accentColor: '#facc15',
    cost: 180,
    maxQuantity: 5,
  },

  // ------------------------------------------------------ Challenge Modifiers
  {
    id: 'modifier_blood_oath',
    category: 'modifier',
    name: {
      'zh-TW': '血誓封印',
      en: 'Blood Oath Seal',
      ja: '血誓の封印',
    },
    description: {
      'zh-TW': '永久解鎖並可自由切換開關。開啟後敵潮密度 +35%，同時金幣與經驗獲取雙雙 +40%！',
      en: 'Permanent toggleable challenge seal. When enabled: +35% enemy density in exchange for +40% Gold & XP!',
      ja: '永久解放・いつでも切替可能な試練の封印。ONの間、敵密度 +35% の代わりにゴールドと経験値 +40%！',
    },
    effectLabel: {
      'zh-TW': '敵潮 +35% · 金幣/經驗 +40%',
      en: '+35% Enemy Density · +40% Gold & XP',
      ja: '敵密度 +35%・ゴールド/経験値 +40%',
    },
    icon: '🩸',
    accentColor: '#dc2626',
    cost: 650,
    maxQuantity: 1,
  },
];

const SHOP_ITEM_MAP: Record<ShopItemId, ShopItemDef> = SHOP_ITEMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ShopItemId, ShopItemDef>,
);

export function getShopItemById(id: ShopItemId): ShopItemDef | undefined {
  return SHOP_ITEM_MAP[id];
}

export function getDefaultShopState(): ShopSaveState {
  return {
    owned: [],
    enabled: [],
    consumables: {},
  };
}

/**
 * Computes total gold value represented by currently owned permanent shop items
 * and stockpiled consumables (used for save wealth tracking / cloud merge).
 */
export function getTotalSpentShopGold(shop?: ShopSaveState): number {
  if (!shop) return 0;
  let total = 0;
  const counted = new Set<ShopItemId>();
  for (const id of shop.owned) {
    if (counted.has(id)) continue;
    const def = SHOP_ITEM_MAP[id];
    if (def && def.category !== 'consumable') {
      counted.add(id);
      total += def.cost;
    }
  }
  for (const [rawId, qty] of Object.entries(shop.consumables)) {
    const def = SHOP_ITEM_MAP[rawId as ShopItemId];
    if (def && def.category === 'consumable' && typeof qty === 'number' && qty > 0) {
      total += def.cost * Math.min(def.maxQuantity, Math.floor(qty));
    }
  }
  return total;
}

/**
 * Aggregates all active run bonuses from owned Relics, Armory Masteries,
 * armed Consumables (with stock > 0), and enabled Challenge Modifiers.
 */
export function computeShopBonuses(shop?: ShopSaveState): ShopBonuses {
  const bonuses: ShopBonuses = {
    startingXpBonus: 0,
    critChanceBonus: 0,
    startAtLevel2: false,
    propDropMul: 1,
    startingGoldBonus: 0,
    weaponMastery: {},
    extraRevives: 0,
    startMagnetDouble: false,
    goldRunMul: 1,
    xpRunMul: 1,
    enemyDensityMul: 1,
  };

  if (!shop) return bonuses;

  const owned = new Set<ShopItemId>(shop.owned ?? []);
  const enabled = new Set<ShopItemId>(shop.enabled ?? []);
  const consumables = shop.consumables ?? {};

  // Permanent Relics (active once owned)
  if (owned.has('relic_first_light')) {
    bonuses.startingXpBonus += 0.15;
  }
  if (owned.has('relic_valkyrie_signet')) {
    bonuses.critChanceBonus += 0.1;
  }
  if (owned.has('relic_chrono_watch')) {
    bonuses.startAtLevel2 = true;
  }
  if (owned.has('relic_gilded_satchel')) {
    bonuses.startingGoldBonus += 50;
    bonuses.propDropMul *= 1.25;
  }

  // Permanent Armory Masteries (+20% Might per owned mastery)
  for (const item of SHOP_ITEMS) {
    if (item.category === 'armory' && item.weaponMasteryId && owned.has(item.id)) {
      bonuses.weaponMastery[item.weaponMasteryId] =
        (bonuses.weaponMastery[item.weaponMasteryId] ?? 0) + 0.2;
    }
  }

  // Armed Consumables (must be armed in `enabled` AND have stock > 0)
  if (
    enabled.has('consumable_dawn_elixir') &&
    (consumables.consumable_dawn_elixir ?? 0) > 0
  ) {
    bonuses.extraRevives += 1;
  }
  if (
    enabled.has('consumable_magnet_scroll') &&
    (consumables.consumable_magnet_scroll ?? 0) > 0
  ) {
    bonuses.startMagnetDouble = true;
  }
  if (
    enabled.has('consumable_fortune_charm') &&
    (consumables.consumable_fortune_charm ?? 0) > 0
  ) {
    bonuses.goldRunMul += 0.5;
  }

  // Toggleable Challenge Modifiers (must be owned AND enabled)
  if (owned.has('modifier_blood_oath') && enabled.has('modifier_blood_oath')) {
    bonuses.enemyDensityMul *= 1.35;
    bonuses.goldRunMul += 0.4;
    bonuses.xpRunMul += 0.4;
  }

  return bonuses;
}
