import type {
  BattlefieldGearItem,
  BattlefieldGearRarity,
  BattlefieldGearSlot,
  BattlefieldGearStats,
  ChestTier,
  LocalizedText,
} from '../types/game';

export const GEAR_SLOT_ORDER: readonly BattlefieldGearSlot[] = [
  'blade',
  'charm',
  'trinket',
  'relic',
];

export const GEAR_SLOT_LABELS: Record<BattlefieldGearSlot, LocalizedText> = {
  blade: { 'zh-TW': '戰刃', en: 'Blade', ja: '戦刃' },
  charm: { 'zh-TW': '護符', en: 'Charm', ja: '護符' },
  trinket: { 'zh-TW': '飾品', en: 'Trinket', ja: '装飾品' },
  relic: { 'zh-TW': '聖遺物', en: 'Relic', ja: '聖遺物' },
};

export const GEAR_RARITY_LABELS: Record<BattlefieldGearRarity, LocalizedText> = {
  common: { 'zh-TW': '普通', en: 'Common', ja: 'コモン' },
  rare: { 'zh-TW': '稀有', en: 'Rare', ja: 'レア' },
  epic: { 'zh-TW': '史詩', en: 'Epic', ja: 'エピック' },
  legendary: { 'zh-TW': '傳說', en: 'Legendary', ja: 'レジェンド' },
};

export const GEAR_RARITY_COLORS: Record<BattlefieldGearRarity, string> = {
  common: '#94a3b8',
  rare: '#60a5fa',
  epic: '#c084fc',
  legendary: '#fbbf24',
};

export const GEAR_RARITY_MULTIPLIERS: Record<BattlefieldGearRarity, number> = {
  common: 1.0,
  rare: 1.45,
  epic: 2.0,
  legendary: 2.75,
};

export const GEAR_RARITY_SELL_GOLD: Record<BattlefieldGearRarity, number> = {
  common: 70,
  rare: 140,
  epic: 250,
  legendary: 420,
};

export interface BattlefieldGearTemplate {
  id: string;
  slot: BattlefieldGearSlot;
  name: LocalizedText;
  flavor: LocalizedText;
  icon: string;
  color: string;
  baseStats: BattlefieldGearStats;
}

export const BATTLEFIELD_GEAR_TEMPLATES: readonly BattlefieldGearTemplate[] = [
  // ---- Blade (4) ----
  {
    id: 'blade_starlight_fang',
    slot: 'blade',
    name: { 'zh-TW': '星芒獠刃', en: 'Starlight Fang', ja: '星芒の牙刃' },
    flavor: {
      'zh-TW': '以墜星殘片鍛造的短刃，每次揮斬都伴隨暴擊星火。',
      en: 'Forged from a fallen star shard; every strike crackles with critical sparks.',
      ja: '流れ星の欠片で鍛えた短刃。一閃ごとに会心の火花が散る。',
    },
    icon: '⚔',
    color: '#93c5fd',
    baseStats: { flatAttack: 6, critChance: 0.04 },
  },
  {
    id: 'blade_overclock_katana',
    slot: 'blade',
    name: { 'zh-TW': '超頻黑皮太刀', en: 'Overclocked Katana', ja: 'オーバークロック太刀' },
    flavor: {
      'zh-TW': '散熱鰭片嗡鳴作響，讓所有技能冷卻節奏倍增。',
      en: 'Its cooling fins hum at peak clock, accelerating every weapon cycle.',
      ja: '冷却フィンが唸りを上げ、あらゆるスキルの回転率を引き上げる。',
    },
    icon: '⚡',
    color: '#34d399',
    baseStats: { flatAttack: 5, cooldownRed: 0.045 },
  },
  {
    id: 'blade_crimson_valkyrie',
    slot: 'blade',
    name: { 'zh-TW': '緋紅女武神之刃', en: 'Crimson Valkyrie Edge', ja: '緋紅の戦乙女刃' },
    flavor: {
      'zh-TW': '專為斬開魔潮而生的儀式大劍，愈戰愈烈。',
      en: 'A ceremonial greatsword tempered to cleave relentless hordes.',
      ja: '魔群を切り裂くために鍛えられた儀礼大剣。',
    },
    icon: '🗡',
    color: '#f43f5e',
    baseStats: { mightMul: 0.08, critChance: 0.05 },
  },
  {
    id: 'blade_dragon_cleaver',
    slot: 'blade',
    name: { 'zh-TW': '蒼穹龍息斬', en: 'Sky-Dragon Cleaver', ja: '蒼穹の竜息斬' },
    flavor: {
      'zh-TW': '純白龍鱗鑲嵌於劍脊，釋放凌厲的直傷威壓。',
      en: 'Inlaid with pure white dragon scales that amplify raw strike force.',
      ja: '純白の竜鱗を剣背に嵌め込んだ豪剣。圧倒的な攻撃力を誇る。',
    },
    icon: '🐉',
    color: '#e2e8f0',
    baseStats: { flatAttack: 8, mightMul: 0.06 },
  },

  // ---- Charm (4) ----
  {
    id: 'charm_saintess_veil',
    slot: 'charm',
    name: { 'zh-TW': '聖女庇護印', en: 'Saintess Aegis Seal', ja: '聖女の庇護印' },
    flavor: {
      'zh-TW': '繡有金線聖紋的象牙護符，穩固生命並吸收衝擊。',
      en: 'An ivory seal laced with gold threads that fortifies vitality and armor.',
      ja: '金糸の聖紋が織られた象牙の護符。生命力と防御力を高める。',
    },
    icon: '🛡',
    color: '#fde68a',
    baseStats: { maxHp: 24, armor: 2 },
  },
  {
    id: 'charm_chitin_carapace',
    slot: 'charm',
    name: { 'zh-TW': '巨蟑油光甲片', en: 'Chitin Carapace Plate', ja: '巨大甲殻プレート' },
    flavor: {
      'zh-TW': '令人不適卻異常堅韌的油亮外殼，連頭目重擊也能硬扛。',
      en: 'Unsettlingly glossy yet absurdly resilient — shrugs off heavy boss blows.',
      ja: '不気味なほど艶やかで頑丈な甲殻。ボスの強打すら受け止める。',
    },
    icon: '🪲',
    color: '#ca8a04',
    baseStats: { maxHp: 30, armor: 3 },
  },
  {
    id: 'charm_zephyr_feather',
    slot: 'charm',
    name: { 'zh-TW': '疾風星羽符', en: 'Astral Zephyr Charm', ja: '疾風星羽の護符' },
    flavor: {
      'zh-TW': '輕盈如星塵的翼羽，讓步伐與施法都快人一拍。',
      en: 'Light as stardust, keeping both footwork and casting one beat ahead.',
      ja: '星屑のように軽い羽根の護符。歩みも詠唱も一段速める。',
    },
    icon: '🪶',
    color: '#38bdf8',
    baseStats: { moveSpeed: 18, cooldownRed: 0.04 },
  },
  {
    id: 'charm_obsidian_ward',
    slot: 'charm',
    name: { 'zh-TW': '黑曜石結界符', en: 'Obsidian Ward', ja: '黒曜石の結界符' },
    flavor: {
      'zh-TW': '冷冽黑曜結界在受擊同時反饋魔力增幅。',
      en: 'A cold obsidian ward that converts impact resistance into pure might.',
      ja: '冷徹な黒曜の結界。堅牢な守りと攻撃力の底上げを両立する。',
    },
    icon: '🔮',
    color: '#a78bfa',
    baseStats: { armor: 3, mightMul: 0.05 },
  },

  // ---- Trinket (4) ----
  {
    id: 'trinket_gilded_dice',
    slot: 'trinket',
    name: { 'zh-TW': '萬神殿黃金骰', en: 'Pantheon Gilded Dice', ja: '万神殿の黄金ダイス' },
    flavor: {
      'zh-TW': '永遠擲向幸運面的秘銀金骰，金幣與暴擊雙雙暴漲。',
      en: 'Weighted by starlight to land lucky — boosts both gold flow and crits.',
      ja: '星光に導かれ幸運の目だけが出る黄金ダイス。金貨と会心率が上昇。',
    },
    icon: '🎲',
    color: '#fbbf24',
    baseStats: { goldGainMul: 0.14, critChance: 0.04 },
  },
  {
    id: 'trinket_magnet_monocle',
    slot: 'trinket',
    name: { 'zh-TW': '磁吸星象單片鏡', en: 'Magnet Astrolabe Monocle', ja: '磁力星象モノクル' },
    flavor: {
      'zh-TW': '精準捕捉戰場每一顆經驗晶石，走位拾取毫不費力。',
      en: 'Locks onto every scattered gem across the arena with effortless pull.',
      ja: '戦場に散らばる経験値ジェムを吸い寄せる星象単眼鏡。',
    },
    icon: '🧭',
    color: '#60a5fa',
    baseStats: { pickupRadius: 36, moveSpeed: 14 },
  },
  {
    id: 'trinket_chrono_pendulum',
    slot: 'trinket',
    name: { 'zh-TW': '時砂懷錶墜', en: 'Chronos Pendulum', ja: '時砂の懐中振り子' },
    flavor: {
      'zh-TW': '微微壓縮周身時間流速，技能連發如行雲流水。',
      en: 'Subtly compresses local time so abilities chain seamlessly.',
      ja: '周囲の時間をわずかに圧縮し、スキル連発を滑らかにする。',
    },
    icon: '⏳',
    color: '#22d3ee',
    baseStats: { cooldownRed: 0.055, moveSpeed: 12 },
  },
  {
    id: 'trinket_gpu_keychain',
    slot: 'trinket',
    name: { 'zh-TW': '算力核心吊飾', en: 'Tensor Core Keychain', ja: '演算コアチャーム' },
    flavor: {
      'zh-TW': '買越多省越多——掛在腰間就能同時提升火力與營收。',
      en: 'The more you buy, the more you save — lifts both DPS and gold yield.',
      ja: '買うほどお得——腰に提げるだけで火力と金貨収益が跳ね上がる。',
    },
    icon: '💎',
    color: '#4ade80',
    baseStats: { flatAttack: 5, goldGainMul: 0.12 },
  },

  // ---- Relic (4) ----
  {
    id: 'relic_tiara_shard',
    slot: 'relic',
    name: { 'zh-TW': '星辰冠冕碎片', en: 'Starry Tiara Shard', ja: '星辰のティアラ片' },
    flavor: {
      'zh-TW': '懸浮於半空的香檳金星冠殘片，散發全能萬神殿威光。',
      en: 'A levitating champagne-gold tiara fragment radiating balanced Pantheon power.',
      ja: '宙に浮かぶシャンパンゴールドの星冠の欠片。万神殿の威光を放つ。',
    },
    icon: '👑',
    color: '#f472b6',
    baseStats: { mightMul: 0.09, cooldownRed: 0.045, maxHp: 16 },
  },
  {
    id: 'relic_mars_beacon',
    slot: 'relic',
    name: { 'zh-TW': '火星星艦信標', en: 'Starship Mars Beacon', ja: '火星スターシップ標' },
    flavor: {
      'zh-TW': '點火推力直衝軌道，高速機動的同時釋放致命精準打擊。',
      en: 'Orbital thruster telemetry boosting speed, raw damage, and critical precision.',
      ja: '軌道推進力を宿すビーコン。高速移動と精密な強打をもたらす。',
    },
    icon: '🚀',
    color: '#fb923c',
    baseStats: { flatAttack: 6, moveSpeed: 18, critChance: 0.035 },
  },
  {
    id: 'relic_open_knot',
    slot: 'relic',
    name: { 'zh-TW': '創世繩結聖印', en: 'Open Knot Sigil', ja: '創世ノット聖印' },
    flavor: {
      'zh-TW': '六角迴旋繩結收束海量算力、磁場與戰利品收益。',
      en: 'A hexagonal woven knot converging might, magnetic pull, and golden returns.',
      ja: '六角の結び目が火力・磁場・金貨収集を一つに束ねる聖印。',
    },
    icon: '♾',
    color: '#c084fc',
    baseStats: { mightMul: 0.07, pickupRadius: 30, goldGainMul: 0.1 },
  },
  {
    id: 'relic_constitutional_codex',
    slot: 'relic',
    name: { 'zh-TW': '憲法奇點法典', en: 'Constitutional Codex', ja: '憲法特異点法典' },
    flavor: {
      'zh-TW': '以嚴謹準則構築攻守平衡的奇點法典，危局中穩如泰山。',
      en: 'A rigorous singularity codex harmonizing sturdy defenses with steady firepower.',
      ja: '厳格な条項で攻守の均衡を保つ特異点法典。逆境でも揺るがない。',
    },
    icon: '📜',
    color: '#f59e0b',
    baseStats: { maxHp: 22, armor: 2, flatAttack: 6 },
  },
];

const TIER_RARITY_WEIGHTS: Record<ChestTier, ReadonlyArray<{ rarity: BattlefieldGearRarity; weight: number }>> = {
  common: [
    { rarity: 'common', weight: 62 },
    { rarity: 'rare', weight: 28 },
    { rarity: 'epic', weight: 8 },
    { rarity: 'legendary', weight: 2 },
  ],
  rare: [
    { rarity: 'common', weight: 24 },
    { rarity: 'rare', weight: 48 },
    { rarity: 'epic', weight: 22 },
    { rarity: 'legendary', weight: 6 },
  ],
  epic: [
    { rarity: 'common', weight: 6 },
    { rarity: 'rare', weight: 28 },
    { rarity: 'epic', weight: 46 },
    { rarity: 'legendary', weight: 20 },
  ],
  legendary: [
    { rarity: 'common', weight: 0 },
    { rarity: 'rare', weight: 12 },
    { rarity: 'epic', weight: 42 },
    { rarity: 'legendary', weight: 46 },
  ],
};

function rollRarity(tier: ChestTier, rng: () => number): BattlefieldGearRarity {
  const table = TIER_RARITY_WEIGHTS[tier] ?? TIER_RARITY_WEIGHTS.common;
  const total = table.reduce((sum, entry) => sum + entry.weight, 0);
  let pick = rng() * total;
  for (const entry of table) {
    pick -= entry.weight;
    if (pick <= 0) return entry.rarity;
  }
  return table[table.length - 1].rarity;
}

function scaleStats(base: BattlefieldGearStats, mul: number): BattlefieldGearStats {
  const out: BattlefieldGearStats = {};
  if (base.flatAttack !== undefined) out.flatAttack = Math.max(1, Math.round(base.flatAttack * mul));
  if (base.mightMul !== undefined) out.mightMul = +(base.mightMul * mul).toFixed(3);
  if (base.maxHp !== undefined) out.maxHp = Math.max(5, Math.round(base.maxHp * mul));
  if (base.moveSpeed !== undefined) out.moveSpeed = Math.max(4, Math.round(base.moveSpeed * mul));
  if (base.critChance !== undefined) out.critChance = +(base.critChance * mul).toFixed(3);
  if (base.armor !== undefined) out.armor = Math.max(1, Math.round(base.armor * mul));
  if (base.cooldownRed !== undefined) out.cooldownRed = +(base.cooldownRed * mul).toFixed(3);
  if (base.pickupRadius !== undefined) out.pickupRadius = Math.max(8, Math.round(base.pickupRadius * mul));
  if (base.goldGainMul !== undefined) out.goldGainMul = +(base.goldGainMul * mul).toFixed(3);
  return out;
}

export function rollBattlefieldGear(
  tier: ChestTier,
  rng: () => number,
  uid: string
): BattlefieldGearItem {
  const rarity = rollRarity(tier, rng);
  const mul = GEAR_RARITY_MULTIPLIERS[rarity];
  const idx = Math.min(
    BATTLEFIELD_GEAR_TEMPLATES.length - 1,
    Math.floor(rng() * BATTLEFIELD_GEAR_TEMPLATES.length)
  );
  const tpl = BATTLEFIELD_GEAR_TEMPLATES[idx];

  return {
    uid,
    templateId: tpl.id,
    slot: tpl.slot,
    rarity,
    name: tpl.name,
    flavor: tpl.flavor,
    icon: tpl.icon,
    color: GEAR_RARITY_COLORS[rarity],
    stats: scaleStats(tpl.baseStats, mul),
    sellGold: GEAR_RARITY_SELL_GOLD[rarity],
  };
}
