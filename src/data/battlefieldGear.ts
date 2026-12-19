import type {
  BattlefieldGearItem,
  BattlefieldGearRarity,
  BattlefieldGearSlot,
  BattlefieldGearStats,
  BossLootOffer,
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

export const GEAR_RARITY_ORDER: readonly BattlefieldGearRarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythic',
];

export const GEAR_RARITY_LABELS: Record<BattlefieldGearRarity, LocalizedText> = {
  common: { 'zh-TW': '普通', en: 'Common', ja: 'コモン' },
  uncommon: { 'zh-TW': '精良', en: 'Uncommon', ja: 'アンコモン' },
  rare: { 'zh-TW': '稀有', en: 'Rare', ja: 'レア' },
  epic: { 'zh-TW': '史詩', en: 'Epic', ja: 'エピック' },
  legendary: { 'zh-TW': '傳說', en: 'Legendary', ja: 'レジェンド' },
  mythic: { 'zh-TW': '神話', en: 'Mythic', ja: 'ミシック' },
};

export const GEAR_RARITY_COLORS: Record<BattlefieldGearRarity, string> = {
  common: '#94a3b8',
  uncommon: '#4ade80',
  rare: '#38bdf8',
  epic: '#c084fc',
  legendary: '#fbbf24',
  mythic: '#fb7185',
};

export const GEAR_RARITY_MULTIPLIERS: Record<BattlefieldGearRarity, number> = {
  common: 1.0,
  uncommon: 1.35,
  rare: 1.85,
  epic: 2.5,
  legendary: 3.4,
  mythic: 4.8,
};

export const GEAR_RARITY_AFFIX_COUNTS: Record<BattlefieldGearRarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  epic: 4,
  legendary: 5,
  mythic: 6,
};

export const GEAR_RARITY_SELL_GOLD: Record<BattlefieldGearRarity, number> = {
  common: 75,
  uncommon: 135,
  rare: 230,
  epic: 380,
  legendary: 640,
  mythic: 1100,
};

export type GearArchetype =
  | 'crit_assassin'
  | 'tank_paladin'
  | 'cdr_caster'
  | 'area_nova'
  | 'barrage_volley'
  | 'speed_kiter'
  | 'greed_fortune';

export interface BattlefieldGearTemplate {
  id: string;
  slot: BattlefieldGearSlot;
  archetype: GearArchetype;
  name: LocalizedText;
  flavor: LocalizedText;
  passiveEffect: LocalizedText;
  icon: string;
  color: string;
  baseStats: BattlefieldGearStats;
}

export const BATTLEFIELD_GEAR_TEMPLATES: readonly BattlefieldGearTemplate[] = [
  // =========================================================================
  // BLADE (7 — covers all 7 build archetypes)
  // =========================================================================
  {
    id: 'blade_starlight_fang',
    slot: 'blade',
    archetype: 'crit_assassin',
    name: { 'zh-TW': '星芒獠刃', en: 'Starlight Fang', ja: '星芒の牙刃' },
    flavor: {
      'zh-TW': '以墜星殘片鍛造的短刃，每次揮斬都伴隨暴擊星火。',
      en: 'Forged from a fallen star shard; every strike crackles with critical sparks.',
      ja: '流れ星の欠片で鍛えた短刃。一閃ごとに会心の火花が散る。',
    },
    passiveEffect: {
      'zh-TW': '【刺客星火】暴擊專精刃紋，專攻高倍率要害處決流派。',
      en: '[Assassin Spark] Crit-forged edge honed for lethal precision builds.',
      ja: '【暗殺の星火】会心特化の刃紋。急所処刑ビルドの核となる。',
    },
    icon: '⚔',
    color: '#93c5fd',
    baseStats: { critChance: 0.045, flatAttack: 6 },
  },
  {
    id: 'blade_overclock_katana',
    slot: 'blade',
    archetype: 'cdr_caster',
    name: { 'zh-TW': '超頻黑皮太刀', en: 'Overclocked Katana', ja: 'オーバークロック太刀' },
    flavor: {
      'zh-TW': '散熱鰭片嗡鳴作響，讓所有技能冷卻節奏倍增。',
      en: 'Its cooling fins hum at peak clock, accelerating every weapon cycle.',
      ja: '冷却フィンが唸りを上げ、あらゆるスキルの回転率を引き上げる。',
    },
    passiveEffect: {
      'zh-TW': '【超頻循環】高頻施法導管，大幅壓縮所有武裝冷卻空窗。',
      en: '[Overclock Cycle] High-tempo conduit built for rapid-fire CDR casters.',
      ja: '【超頻サイクル】高速詠唱の導管。全武装のCD回転を極限まで高める。',
    },
    icon: '⚡',
    color: '#34d399',
    baseStats: { cooldownRed: 0.04, flatAttack: 5 },
  },
  {
    id: 'blade_crimson_valkyrie',
    slot: 'blade',
    archetype: 'tank_paladin',
    name: { 'zh-TW': '緋紅女武神之刃', en: 'Crimson Valkyrie Edge', ja: '緋紅の戦乙女刃' },
    flavor: {
      'zh-TW': '專為斬開魔潮而生的儀式大劍，以戰養戰持續回復生機。',
      en: 'A ceremonial greatsword tempered to cleave hordes while sustaining vitality.',
      ja: '魔群を切り裂きながら生命力を回復し続ける儀礼大剣。',
    },
    passiveEffect: {
      'zh-TW': '【聖血誓約】聖騎士續航劍印，在魔潮混戰中穩定維持血線。',
      en: '[Valkyrie Oath] Paladin sustain blade that anchors frontline durability.',
      ja: '【戦乙女の誓約】前線を維持し続ける聖騎士の再生剣印。',
    },
    icon: '🗡',
    color: '#f43f5e',
    baseStats: { hpRegen: 0.85, mightMul: 0.07 },
  },
  {
    id: 'blade_dragon_cleaver',
    slot: 'blade',
    archetype: 'area_nova',
    name: { 'zh-TW': '蒼穹龍息斬', en: 'Sky-Dragon Cleaver', ja: '蒼穹の竜息斬' },
    flavor: {
      'zh-TW': '純白龍鱗鑲嵌於劍脊，每一次橫掃都激起寬闊星環氣浪。',
      en: 'Inlaid with pure white dragon scales whose wide arcs engulf the battlefield.',
      ja: '純白の竜鱗を剣背に嵌め込んだ豪剣。広大な衝撃波で戦場を薙ぎ払う。',
    },
    passiveEffect: {
      'zh-TW': '【龍翼橫掃】星域爆破劍勢，讓範圍技覆蓋整片螢幕。',
      en: '[Dragon Sweep] Area-nova greatsword built for screen-wide shockwaves.',
      ja: '【竜翼掃討】広域ノヴァ特化の剣勢。攻撃範囲を劇的に広げる。',
    },
    icon: '🐉',
    color: '#e2e8f0',
    baseStats: { areaMul: 0.09, flatAttack: 7 },
  },
  {
    id: 'blade_prism_splitter',
    slot: 'blade',
    archetype: 'barrage_volley',
    name: { 'zh-TW': '稜鏡裂空刃', en: 'Prism Splitter Edge', ja: 'プリズム裂空刃' },
    flavor: {
      'zh-TW': '半透明晶體劍身會將能量折射成多道平行彈幕齊射而出。',
      en: 'A crystalline blade that refracts every attack into parallel projectile volleys.',
      ja: '透き通る結晶の刀身が攻撃を屈折させ、多重弾幕へと分裂させる。',
    },
    passiveEffect: {
      'zh-TW': '【多稜折射】彈幕齊射核心，額外增殖投射物淹沒敵陣。',
      en: '[Prism Refraction] Multi-projectile matrix multiplying volley density.',
      ja: '【多重屈折】弾幕斉射の中核。追加投射物で敵陣を制圧する。',
    },
    icon: '💎',
    color: '#67e8f9',
    baseStats: { projectileBonus: 1, mightMul: 0.055 },
  },
  {
    id: 'blade_gale_stiletto',
    slot: 'blade',
    archetype: 'speed_kiter',
    name: { 'zh-TW': '疾影星紋匕', en: 'Gale Starlight Stiletto', ja: '疾影の星紋短剣' },
    flavor: {
      'zh-TW': '輕若無物的流線細匕，專為高速拉打與穿陣閃避打造。',
      en: 'Featherweight aerodynamic stiletto crafted for relentless kiting.',
      ja: '羽のように軽い流線型の短剣。高速カイトと華麗な回避に特化。',
    },
    passiveEffect: {
      'zh-TW': '【疾風拉打】高速機動流派利刃，穿梭彈雨之間從容收割。',
      en: '[Gale Skirmish] High-mobility kiter stiletto for weaving past swarms.',
      ja: '【疾風カイト】高速機動ビルドの短剣。敵群を翻弄し続ける。',
    },
    icon: '🌪',
    color: '#38bdf8',
    baseStats: { moveSpeed: 15, critChance: 0.04 },
  },
  {
    id: 'blade_midas_rapier',
    slot: 'blade',
    archetype: 'greed_fortune',
    name: { 'zh-TW': '鎏金掠奪細劍', en: 'Gilded Plunder Rapier', ja: '金箔の掠奪細剣' },
    flavor: {
      'zh-TW': '商會大金主私藏的純金刺劍，每次斬殺皆化作滾滾財源與智慧。',
      en: 'A gilded dueling rapier that turns every defeated foe into gold and insight.',
      ja: '商会の大富豪が秘蔵した黄金細剣。撃破のたびに金貨と経験が溢れ出す。',
    },
    passiveEffect: {
      'zh-TW': '【黃金點石】貪婪農金流派專武，加速滾雪球成型。',
      en: '[Midas Touch] Greed-economy rapier built to snowball Gold & XP fast.',
      ja: '【黄金錬成】強欲ファーム特化。金貨と経験値を雪だるま式に増やす。',
    },
    icon: '⚜',
    color: '#fbbf24',
    baseStats: { goldGainMul: 0.11, xpGainMul: 0.085 },
  },

  // =========================================================================
  // CHARM (8 — covers all 7 build archetypes + Heavy Bastion)
  // =========================================================================
  {
    id: 'charm_saintess_veil',
    slot: 'charm',
    archetype: 'tank_paladin',
    name: { 'zh-TW': '聖女庇護印', en: 'Saintess Aegis Seal', ja: '聖女の庇護印' },
    flavor: {
      'zh-TW': '繡有金線聖紋的象牙護符，溫潤聖光不斷修補傷勢。',
      en: 'An ivory seal laced with gold threads radiating steady restorative grace.',
      ja: '金糸の聖紋が織られた象牙の護符。温かな聖光が傷を癒やし続ける。',
    },
    passiveEffect: {
      'zh-TW': '【聖女癒光】生命再生庇護，讓聖騎士構築越戰越穩。',
      en: '[Saintess Grace] Restorative paladin ward sustaining relentless regeneration.',
      ja: '【聖女の癒光】持続再生の加護。長期戦でも崩れない耐久力を築く。',
    },
    icon: '🛡',
    color: '#fde68a',
    baseStats: { hpRegen: 1.0, maxHp: 22 },
  },
  {
    id: 'charm_chitin_carapace',
    slot: 'charm',
    archetype: 'tank_paladin',
    name: { 'zh-TW': '巨蟑油光甲片', en: 'Chitin Carapace Plate', ja: '巨大甲殻プレート' },
    flavor: {
      'zh-TW': '令人不適卻異常堅韌的油亮外殼，連頭目重擊也能硬扛。',
      en: 'Unsettlingly glossy yet absurdly resilient — shrugs off heavy boss blows.',
      ja: '不気味なほど艶やかで頑丈な甲殻。ボスの強打すら受け止める。',
    },
    passiveEffect: {
      'zh-TW': '【不壞甲殼】重裝鐵壁護印，大幅削減頭目與魔潮接觸傷害。',
      en: '[Indestructible Shell] Heavy bastion plating engineered to tank boss slams.',
      ja: '【不壊の甲殻】重装鉄壁の護印。ボスの強打を真正面から受け止める。',
    },
    icon: '🪲',
    color: '#ca8a04',
    baseStats: { maxHp: 28, armor: 2.5 },
  },
  {
    id: 'charm_zephyr_feather',
    slot: 'charm',
    archetype: 'speed_kiter',
    name: { 'zh-TW': '疾風星羽符', en: 'Astral Zephyr Charm', ja: '疾風星羽の護符' },
    flavor: {
      'zh-TW': '輕盈如星塵的翼羽，讓步伐與施法都快人一拍。',
      en: 'Light as stardust, keeping both footwork and casting one beat ahead.',
      ja: '星屑のように軽い羽根の護符。歩みも詠唱も一段速める。',
    },
    passiveEffect: {
      'zh-TW': '【星風步法】極速走位與流暢冷卻，風箏拉打的首選護符。',
      en: '[Zephyr Tempo] Feather-light kiting charm pairing agility with brisk casts.',
      ja: '【星風の歩法】軽快な回避と詠唱回転を両立するカイト特化護符。',
    },
    icon: '🪶',
    color: '#38bdf8',
    baseStats: { moveSpeed: 16, cooldownRed: 0.035 },
  },
  {
    id: 'charm_obsidian_ward',
    slot: 'charm',
    archetype: 'crit_assassin',
    name: { 'zh-TW': '黑曜石殺意符', en: 'Obsidian Assassin Ward', ja: '黒曜石の殺意符' },
    flavor: {
      'zh-TW': '冷冽黑曜稜鏡聚焦致命殺機，專為爆發刺客打造。',
      en: 'A cold obsidian shard focusing lethal intent into razor-sharp criticals.',
      ja: '冷徹な黒曜の欠片が殺意を凝縮し、鋭い会心の一撃を引き出す。',
    },
    passiveEffect: {
      'zh-TW': '【暗影暴殺】刺客暴擊結界，全面放大高爆發連擊威能。',
      en: '[Shadow Lethality] Assassin crit talisman amplifying burst damage spikes.',
      ja: '【暗影暴殺】瞬間火力を極限まで高める暗殺者の会心結界。',
    },
    icon: '🔮',
    color: '#a78bfa',
    baseStats: { critChance: 0.045, mightMul: 0.06 },
  },
  {
    id: 'charm_supernova_talisman',
    slot: 'charm',
    archetype: 'area_nova',
    name: { 'zh-TW': '超新星擴域符', en: 'Supernova Domain Charm', ja: '超新星拡張の護符' },
    flavor: {
      'zh-TW': '封存微縮恆星脈動的星符，讓所有光環與爆炸半徑劇烈膨脹。',
      en: 'Seals a miniature stellar pulse that dramatically expands every AoE blast.',
      ja: '極小の恒星脈動を封じた星符。あらゆる範囲攻撃と爆発を拡張する。',
    },
    passiveEffect: {
      'zh-TW': '【超新星領域】範圍爆破增幅，輕鬆清場無死角。',
      en: '[Supernova Field] Area-nova amplifier turning AoE skills into screen clears.',
      ja: '【超新星領域】範囲ノヴァ増強。画面全体を焼き払う制圧力を得る。',
    },
    icon: '🌟',
    color: '#fb923c',
    baseStats: { areaMul: 0.1, mightMul: 0.055 },
  },
  {
    id: 'charm_echo_bell',
    slot: 'charm',
    archetype: 'barrage_volley',
    name: { 'zh-TW': '迴響彈幕鈴符', en: 'Echo Volley Bell', ja: '残響弾幕の鈴符' },
    flavor: {
      'zh-TW': '銀鈴輕響即生萬千迴音，讓每一輪齊射多出一發致命星彈。',
      en: 'A silver chime whose harmonic echo duplicates projectiles on every cast.',
      ja: '銀の鈴が響くたび残響が生まれ、毎回の斉射に弾丸を追加する。',
    },
    passiveEffect: {
      'zh-TW': '【鈴音迴響】多彈幕協奏，瞬間堆高同屏投射物數量。',
      en: '[Harmonic Volley] Barrage resonance charm flooding the arena with shots.',
      ja: '【鈴音の残響】弾幕共鳴の護符。画面を埋め尽くす投射物を生む。',
    },
    icon: '🔔',
    color: '#f472b6',
    baseStats: { projectileBonus: 1, cooldownRed: 0.03 },
  },
  {
    id: 'charm_akashic_seal',
    slot: 'charm',
    archetype: 'greed_fortune',
    name: { 'zh-TW': '阿卡西智慧印', en: 'Akashic Scholar Seal', ja: 'アカシック叡智印' },
    flavor: {
      'zh-TW': '記錄萬界知識的秘紋護符，強力牽引經驗晶石並放大升級速率。',
      en: 'An inscribed archive seal drawing XP gems from afar for rapid leveling.',
      ja: '万界の叡智を刻んだ護符。経験値ジェムを吸い寄せ成長を加速する。',
    },
    passiveEffect: {
      'zh-TW': '【智慧共鳴】經驗衝等專精，開局飛速解鎖超限流派。',
      en: '[Akashic Surge] XP-greed talisman accelerating early ULTRA evolution.',
      ja: '【叡智共鳴】経験値ブースト特化。ULTRA進化への到達を早める。',
    },
    icon: '📖',
    color: '#60a5fa',
    baseStats: { xpGainMul: 0.11, pickupRadius: 26 },
  },
  {
    id: 'charm_chrono_sigil',
    slot: 'charm',
    archetype: 'cdr_caster',
    name: { 'zh-TW': '時序星紋符', en: 'Chrono Weave Charm', ja: '時序星紋の護符' },
    flavor: {
      'zh-TW': '交錯的時砂紋路穩定加速法術詠唱，同時柔和回復生命。',
      en: 'Interlaced time-sand runes accelerate spell cadence while soothing wounds.',
      ja: '交差する時砂の紋様がスキル回転を早め、同時に生命力を癒やす。',
    },
    passiveEffect: {
      'zh-TW': '【時序織法】冷卻法師核心符印，連綿不絕地傾瀉技能。',
      en: '[Chrono Weave] Pure CDR caster charm built for nonstop spell loops.',
      ja: '【時序織法】CD短縮キャスターの中核。途切れぬスキル連発を支える。',
    },
    icon: '⌛',
    color: '#22d3ee',
    baseStats: { cooldownRed: 0.045, hpRegen: 0.6 },
  },

  // =========================================================================
  // TRINKET (8 — covers all 7 build archetypes + Magnet Kiter)
  // =========================================================================
  {
    id: 'trinket_gilded_dice',
    slot: 'trinket',
    archetype: 'greed_fortune',
    name: { 'zh-TW': '萬神殿黃金骰', en: 'Pantheon Gilded Dice', ja: '万神殿の黄金ダイス' },
    flavor: {
      'zh-TW': '永遠擲向幸運面的秘銀金骰，金幣與暴擊雙雙暴漲。',
      en: 'Weighted by starlight to land lucky — boosts both gold flow and crits.',
      ja: '星光に導かれ幸運の目だけが出る黄金ダイス。金貨と会心率が上昇。',
    },
    passiveEffect: {
      'zh-TW': '【幸運擲點】豪賭農金流派飾品，讓每場出擊滿載而歸。',
      en: '[Loaded Fortune] High-roller greed trinket stacking gold and lucky crits.',
      ja: '【幸運の出目】強欲ギャンブラー仕様。金貨と会心率を同時に伸ばす。',
    },
    icon: '🎲',
    color: '#fbbf24',
    baseStats: { goldGainMul: 0.13, critChance: 0.04 },
  },
  {
    id: 'trinket_magnet_monocle',
    slot: 'trinket',
    archetype: 'speed_kiter',
    name: { 'zh-TW': '磁吸星象單片鏡', en: 'Magnet Astrolabe Monocle', ja: '磁力星象モノクル' },
    flavor: {
      'zh-TW': '精準捕捉戰場每一顆經驗晶石，高速走位拾取毫不費力。',
      en: 'Locks onto every scattered gem across the arena with effortless pull.',
      ja: '戦場に散らばる経験値ジェムを吸い寄せる星象単眼鏡。',
    },
    passiveEffect: {
      'zh-TW': '【星象磁場】高速巡航與遠距吸附，拉打不漏任何掉落物。',
      en: '[Astrolabe Pull] Speed-kiter lens sweeping every gem on the move.',
      ja: '【星象磁場】高速移動しながら周囲のドロップを残さず回収する。',
    },
    icon: '🧭',
    color: '#60a5fa',
    baseStats: { pickupRadius: 34, moveSpeed: 14 },
  },
  {
    id: 'trinket_chrono_pendulum',
    slot: 'trinket',
    archetype: 'cdr_caster',
    name: { 'zh-TW': '時砂懷錶墜', en: 'Chronos Pendulum', ja: '時砂の懐中振り子' },
    flavor: {
      'zh-TW': '微微壓縮周身時間流速，技能連發如行雲流水。',
      en: 'Subtly compresses local time so abilities chain seamlessly.',
      ja: '周囲の時間をわずかに圧縮し、スキル連発を滑らかにする。',
    },
    passiveEffect: {
      'zh-TW': '【時砂共振】法師極速冷卻飾品，保持無縫爆發節奏。',
      en: '[Chronos Cadence] Temporal caster trinket smoothing cooldown cycles.',
      ja: '【時砂共振】キャスター向けの時短飾品。隙のない連撃を実現する。',
    },
    icon: '⏳',
    color: '#22d3ee',
    baseStats: { cooldownRed: 0.045, moveSpeed: 11 },
  },
  {
    id: 'trinket_gpu_keychain',
    slot: 'trinket',
    archetype: 'greed_fortune',
    name: { 'zh-TW': '算力核心吊飾', en: 'Tensor Core Keychain', ja: '演算コアチャーム' },
    flavor: {
      'zh-TW': '買越多省越多——掛在腰間就能同時飆升經驗倍率與火力。',
      en: 'The more you buy, the more you save — lifts both XP throughput and attack.',
      ja: '買うほどお得——腰に提げるだけで経験値効率と火力が跳ね上がる。',
    },
    passiveEffect: {
      'zh-TW': '【算力超頻】經驗與攻擊雙重增幅，經濟碾壓全場。',
      en: '[Tensor Yield] Greed-scaling keychain accelerating XP and raw firepower.',
      ja: '【演算ブースト】経験値効率と基礎攻撃力を同時に押し上げる。',
    },
    icon: '💻',
    color: '#4ade80',
    baseStats: { xpGainMul: 0.1, flatAttack: 5 },
  },
  {
    id: 'trinket_assassin_ring',
    slot: 'trinket',
    archetype: 'crit_assassin',
    name: { 'zh-TW': '暗影處決指環', en: 'Shadow Execution Ring', ja: '暗影処刑の指輪' },
    flavor: {
      'zh-TW': '鑲嵌紅星寶石的暗殺者指環，每一次突刺都直指致命弱點。',
      en: 'A ruby-set signet calibrated to pierce boss armor with relentless crits.',
      ja: '紅星石を嵌めた暗殺者の指輪。あらゆる攻撃が急所を貫く。',
    },
    passiveEffect: {
      'zh-TW': '【致命處決】極致暴擊與直傷疊加，頭目瞬殺核心飾品。',
      en: '[Lethal Signet] Crit-assassin ring tuned for rapid boss assassinations.',
      ja: '【致命処刑】会心率と固定攻撃力を重ね、ボスを一気に仕留める。',
    },
    icon: '💍',
    color: '#fb7185',
    baseStats: { critChance: 0.05, flatAttack: 5 },
  },
  {
    id: 'trinket_nova_prism',
    slot: 'trinket',
    archetype: 'area_nova',
    name: { 'zh-TW': '星域擴散稜鏡', en: 'Astral Nova Prism', ja: '星域拡散プリズム' },
    flavor: {
      'zh-TW': '將能量波紋向外放大數倍的多面光鏡，覆蓋全場死角。',
      en: 'A multifaceted prism that magnifies every blast ring outward across the map.',
      ja: 'エネルギー波を何倍にも広げる多面鏡。戦場の死角をなくす。',
    },
    passiveEffect: {
      'zh-TW': '【光域倍增】範圍擴張與冷卻雙修，清屏爆破流必備。',
      en: '[Nova Magnification] Area-nova prism combining vast AoE with swift cycles.',
      ja: '【光域倍増】広範囲攻撃と回転率を両立する殲滅プリズム。',
    },
    icon: '🔆',
    color: '#f59e0b',
    baseStats: { areaMul: 0.1, cooldownRed: 0.03 },
  },
  {
    id: 'trinket_barrage_brooch',
    slot: 'trinket',
    archetype: 'barrage_volley',
    name: { 'zh-TW': '彈幕連發胸針', en: 'Volley Matrix Brooch', ja: '弾幕連発ブローチ' },
    flavor: {
      'zh-TW': '微型浮游陣列胸針，為所有投射武裝追加額外同步彈道。',
      en: 'A miniature drone-array brooch appending synchronized extra projectiles.',
      ja: '小型浮遊アレイを仕込んだ胸針。全投射武器に同期弾道を追加する。',
    },
    passiveEffect: {
      'zh-TW': '【齊射矩陣】多投射物爆發飾品，化身為移動彈幕要塞。',
      en: '[Volley Matrix] Multi-projectile brooch turning you into a bullet fortress.',
      ja: '【斉射マトリクス】追加弾道で移動弾幕要塞へと変貌させる。',
    },
    icon: '🎯',
    color: '#c084fc',
    baseStats: { projectileBonus: 1, flatAttack: 4 },
  },
  {
    id: 'trinket_paladin_rosary',
    slot: 'trinket',
    archetype: 'tank_paladin',
    name: { 'zh-TW': '聖域再生念珠', en: 'Sanctuary Regen Rosary', ja: '聖域再生のロザリオ' },
    flavor: {
      'zh-TW': '以聖銀與星玉串成的祝禱念珠，不斷撫平戰損並強化防禦。',
      en: 'Sacred silver beads that continuously mend wounds and reinforce armor.',
      ja: '聖銀と星玉のロザリオ。傷を絶えず癒やし、鉄壁の守りを授ける。',
    },
    passiveEffect: {
      'zh-TW': '【不朽祝禱】高回血與護甲並進，無畏魔潮貼身包圍。',
      en: '[Undying Prayer] Tank/regen paladin rosary thriving inside enemy crowds.',
      ja: '【不朽の祈り】高再生と防御力で敵群の包囲すら耐え抜く。',
    },
    icon: '📿',
    color: '#34d399',
    baseStats: { hpRegen: 1.1, armor: 2 },
  },

  // =========================================================================
  // RELIC (8 — covers all 7 build archetypes + Titan Fortress)
  // =========================================================================
  {
    id: 'relic_tiara_shard',
    slot: 'relic',
    archetype: 'cdr_caster',
    name: { 'zh-TW': '星辰冠冕碎片', en: 'Starry Tiara Shard', ja: '星辰のティアラ片' },
    flavor: {
      'zh-TW': '懸浮於半空的香檳金星冠殘片，散發全能萬神殿施法威光。',
      en: 'A levitating champagne-gold tiara fragment radiating sovereign caster might.',
      ja: '宙に浮かぶシャンパンゴールドの星冠片。万神殿の詠唱威光を放つ。',
    },
    passiveEffect: {
      'zh-TW': '【星冠統御】高階施法聖遺物，兼具強大威力與極速冷卻。',
      en: '[Tiara Sovereignty] Sovereign caster relic uniting high might and CDR.',
      ja: '【星冠統御】高威力と高速CD短縮を併せ持つ最上位キャスター聖遺物。',
    },
    icon: '👑',
    color: '#f472b6',
    baseStats: { mightMul: 0.085, cooldownRed: 0.04 },
  },
  {
    id: 'relic_mars_beacon',
    slot: 'relic',
    archetype: 'speed_kiter',
    name: { 'zh-TW': '火星星艦信標', en: 'Starship Mars Beacon', ja: '火星スターシップ標' },
    flavor: {
      'zh-TW': '點火推力直衝軌道，高速機動的同時釋放致命精準打擊。',
      en: 'Orbital thruster telemetry boosting speed and razor-sharp critical precision.',
      ja: '軌道推進力を宿すビーコン。超高速機動と精密な会心撃をもたらす。',
    },
    passiveEffect: {
      'zh-TW': '【軌道推進】極限移速與精準暴擊，全場無傷風箏首領。',
      en: '[Orbital Burn] Rocket-speed kiter relic built to outrun any boss barrage.',
      ja: '【軌道推進】圧倒的な移動速度と会心精度でボスを翻弄する。',
    },
    icon: '🚀',
    color: '#fb923c',
    baseStats: { moveSpeed: 17, critChance: 0.045 },
  },
  {
    id: 'relic_open_knot',
    slot: 'relic',
    archetype: 'greed_fortune',
    name: { 'zh-TW': '創世繩結聖印', en: 'Open Knot Sigil', ja: '創世ノット聖印' },
    flavor: {
      'zh-TW': '六角迴旋繩結收束海量算力，將金幣與經驗收益推向極限。',
      en: 'A hexagonal woven knot converging massive Gold and XP multipliers.',
      ja: '六角の結び目が膨大な金貨と経験値の奔流を一つに束ねる聖印。',
    },
    passiveEffect: {
      'zh-TW': '【創世聚寶】金幣經驗雙倍收割，終極貪婪構築的聖遺物。',
      en: '[Genesis Hoard] Apex greed relic doubling down on Gold & XP returns.',
      ja: '【創世聚宝】金貨と経験値を同時爆増させる強欲ビルドの究極聖遺物。',
    },
    icon: '♾',
    color: '#c084fc',
    baseStats: { goldGainMul: 0.12, xpGainMul: 0.105 },
  },
  {
    id: 'relic_constitutional_codex',
    slot: 'relic',
    archetype: 'tank_paladin',
    name: { 'zh-TW': '憲法奇點法典', en: 'Constitutional Codex', ja: '憲法特異点法典' },
    flavor: {
      'zh-TW': '以嚴謹準則構築不滅生命防線，危局中穩如泰山。',
      en: 'A rigorous singularity codex harmonizing vast vitality with steady regen.',
      ja: '厳格な条項で不滅の生命防壁を築く特異点法典。逆境でも揺るがない。',
    },
    passiveEffect: {
      'zh-TW': '【奇點條款】聖騎士生命法典，構築難以擊穿的血量與再生牆。',
      en: '[Singularity Clause] Paladin codex forging an unbreakable HP & regen core.',
      ja: '【特異点条項】強固な最大HPと持続再生を約束する聖騎士の法典。',
    },
    icon: '📜',
    color: '#f59e0b',
    baseStats: { maxHp: 26, hpRegen: 0.95 },
  },
  {
    id: 'relic_starfall_astrolabe',
    slot: 'relic',
    archetype: 'area_nova',
    name: { 'zh-TW': '墜星天球儀', en: 'Starfall Astrolabe', ja: '墜星のアストロラーベ' },
    flavor: {
      'zh-TW': '旋轉的黃銅天球折射星震波，令範圍技能的毀滅半徑成倍擴張。',
      en: 'A spinning brass astrolabe amplifying AoE blast radii to celestial scale.',
      ja: '回転する真鍮天球儀が星震波を増幅し、範囲攻撃を天災規模へ拡大する。',
    },
    passiveEffect: {
      'zh-TW': '【星震擴張】天災級範圍與威力增幅，將全場化為爆破煉獄。',
      en: '[Starfall Expansion] Celestial area-nova relic saturating the entire screen.',
      ja: '【星震拡張】天災級の攻撃範囲と威力で敵群を一掃する聖遺物。',
    },
    icon: '🌌',
    color: '#818cf8',
    baseStats: { areaMul: 0.11, mightMul: 0.07 },
  },
  {
    id: 'relic_gatling_halo',
    slot: 'relic',
    archetype: 'barrage_volley',
    name: { 'zh-TW': '浮游齊射光環', en: 'Orbital Volley Halo', ja: '浮遊斉射の聖輪' },
    flavor: {
      'zh-TW': '環繞背後的星金浮游砲環，讓所有武裝同時發射額外彈幕。',
      en: 'An orbital ring of star-gold funnels adding extra salvos to every weapon.',
      ja: '背後に浮かぶ星金ファンネル環。全武器の同時発射弾数を引き上げる。',
    },
    passiveEffect: {
      'zh-TW': '【全彈齊射】彈幕核心聖遺物，兼具追加投射物與範圍擴張。',
      en: '[Full Salvo] Apex barrage relic stacking extra projectiles and blast reach.',
      ja: '【全弾斉射】追加投射物と範囲拡大を重ねる弾幕ビルドの最終聖遺物。',
    },
    icon: '☄',
    color: '#fb7185',
    baseStats: { projectileBonus: 1, areaMul: 0.065 },
  },
  {
    id: 'relic_phantom_crown',
    slot: 'relic',
    archetype: 'crit_assassin',
    name: { 'zh-TW': '幻影刺客王冠', en: 'Phantom Assassin Crown', ja: '幻影暗殺者の冠' },
    flavor: {
      'zh-TW': '隱沒於紫霧中的星冠，賜予鬼魅般移速與一擊必殺的暴擊直覺。',
      en: 'A violet-veiled crown granting phantom speed and razor-sharp crit instinct.',
      ja: '紫霧に紛れる星冠。幻影のごとき機動力と一撃必殺の会心眼を授ける。',
    },
    passiveEffect: {
      'zh-TW': '【幻影絕殺】極致暴擊刺客聖遺物，以閃電步法收割首領。',
      en: '[Phantom Coup] Apex assassin relic fusing lethal crit rate with swiftness.',
      ja: '【幻影絶殺】極限の会心率と俊足で敵将を瞬時に葬る暗殺聖遺物。',
    },
    icon: '🎭',
    color: '#e879f9',
    baseStats: { critChance: 0.055, moveSpeed: 13 },
  },
  {
    id: 'relic_titan_heart',
    slot: 'relic',
    archetype: 'tank_paladin',
    name: { 'zh-TW': '泰坦不滅星核', en: 'Titan Undying Heart', ja: 'タイタン不滅の星核' },
    flavor: {
      'zh-TW': '跳動著熔金脈衝的巨神星核，賦予鋼鐵般的生命與厚重護甲。',
      en: 'A molten-gold colossus core bestowing monumental Max HP and heavy armor.',
      ja: '熔金の脈動を刻む巨神の星核。圧倒的な最大HPと重装甲を授ける。',
    },
    passiveEffect: {
      'zh-TW': '【泰坦堡壘】鋼鐵坦克最終聖遺物，硬抗無盡模式狂暴魔潮。',
      en: '[Titan Bastion] Fortress relic forged to weather late Endless onslaughts.',
      ja: '【タイタン要塞】エンドレス終盤の猛攻すら耐え抜く鉄壁の聖遺物。',
    },
    icon: '❤',
    color: '#f43f5e',
    baseStats: { maxHp: 30, armor: 3 },
  },
];

// =========================================================================
// 6-Tier Rarity Rolling & Luck Weighting
// =========================================================================

const TIER_RARITY_WEIGHTS: Record<
  ChestTier,
  ReadonlyArray<{ rarity: BattlefieldGearRarity; weight: number }>
> = {
  common: [
    { rarity: 'common', weight: 44 },
    { rarity: 'uncommon', weight: 30 },
    { rarity: 'rare', weight: 16 },
    { rarity: 'epic', weight: 7 },
    { rarity: 'legendary', weight: 2.5 },
    { rarity: 'mythic', weight: 0.5 },
  ],
  rare: [
    { rarity: 'common', weight: 16 },
    { rarity: 'uncommon', weight: 28 },
    { rarity: 'rare', weight: 30 },
    { rarity: 'epic', weight: 17 },
    { rarity: 'legendary', weight: 7 },
    { rarity: 'mythic', weight: 2 },
  ],
  epic: [
    { rarity: 'common', weight: 4 },
    { rarity: 'uncommon', weight: 14 },
    { rarity: 'rare', weight: 28 },
    { rarity: 'epic', weight: 32 },
    { rarity: 'legendary', weight: 16 },
    { rarity: 'mythic', weight: 6 },
  ],
  legendary: [
    { rarity: 'common', weight: 0 },
    { rarity: 'uncommon', weight: 4 },
    { rarity: 'rare', weight: 14 },
    { rarity: 'epic', weight: 34 },
    { rarity: 'legendary', weight: 34 },
    { rarity: 'mythic', weight: 14 },
  ],
};

function applyRarityLuckWeight(
  rarity: BattlefieldGearRarity,
  baseWeight: number,
  luckBonus: number,
): number {
  if (baseWeight <= 0) return 0;
  const luck = Math.max(0, Number.isFinite(luckBonus) ? luckBonus : 0);
  if (luck <= 0) return baseWeight;

  switch (rarity) {
    case 'common':
      return baseWeight * Math.max(0.15, 1 / (1 + luck * 1.4));
    case 'uncommon':
      return baseWeight * Math.max(0.35, 1 / (1 + luck * 0.65));
    case 'rare':
      return baseWeight * (1 + luck * 0.45);
    case 'epic':
      return baseWeight * (1 + luck * 1.15);
    case 'legendary':
      return baseWeight * (1 + luck * 2.1);
    case 'mythic':
      return baseWeight * (1 + luck * 3.2);
  }
}

/**
 * Rolls one of the 6 battlefield gear rarities for a given chest tier.
 * `rarityLuckBonus` (typically 0.0 to +1.35 from Talent + Armory Fortune's Lens)
 * shifts drop weights meaningfully upward toward Rare / Epic / Legendary / Mythic.
 */
export function rollGearRarity(
  tier: ChestTier,
  rng: () => number,
  rarityLuckBonus = 0,
): BattlefieldGearRarity {
  const table = TIER_RARITY_WEIGHTS[tier] ?? TIER_RARITY_WEIGHTS.common;
  const weighted = table.map((entry) => ({
    rarity: entry.rarity,
    weight: applyRarityLuckWeight(entry.rarity, entry.weight, rarityLuckBonus),
  }));
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
  if (total <= 0) return 'common';

  let pick = rng() * total;
  for (const entry of weighted) {
    pick -= entry.weight;
    if (pick <= 0) return entry.rarity;
  }
  return weighted[weighted.length - 1].rarity;
}

// =========================================================================
// Stat Scaling & Bonus Random Affix Rolling
// =========================================================================

type GearStatKey = keyof BattlefieldGearStats;

interface BonusAffixSpec {
  key: GearStatKey;
  baseValue: number;
  weight: number;
  minRarity?: BattlefieldGearRarity;
}

const BONUS_AFFIX_POOL: readonly BonusAffixSpec[] = [
  { key: 'flatAttack', baseValue: 3.5, weight: 12 },
  { key: 'mightMul', baseValue: 0.04, weight: 11 },
  { key: 'maxHp', baseValue: 14, weight: 11 },
  { key: 'moveSpeed', baseValue: 9, weight: 10 },
  { key: 'critChance', baseValue: 0.024, weight: 10 },
  { key: 'armor', baseValue: 1.3, weight: 9 },
  { key: 'cooldownRed', baseValue: 0.022, weight: 9 },
  { key: 'pickupRadius', baseValue: 18, weight: 9 },
  { key: 'goldGainMul', baseValue: 0.065, weight: 8 },
  { key: 'areaMul', baseValue: 0.05, weight: 9 },
  { key: 'hpRegen', baseValue: 0.45, weight: 9 },
  { key: 'xpGainMul', baseValue: 0.06, weight: 8 },
  { key: 'projectileBonus', baseValue: 1, weight: 4, minRarity: 'legendary' },
];

const RARITY_RANK_INDEX: Record<BattlefieldGearRarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
};

function scaleSingleStat(key: GearStatKey, raw: number, mul: number): number {
  switch (key) {
    case 'flatAttack':
      return Math.max(1, Math.round(raw * mul));
    case 'maxHp':
      return Math.max(5, Math.round(raw * mul));
    case 'moveSpeed':
      return Math.max(4, Math.round(raw * mul));
    case 'armor':
      return Math.max(1, Math.round(raw * mul));
    case 'pickupRadius':
      return Math.max(8, Math.round(raw * mul));
    case 'hpRegen':
      return Math.max(0.2, +(raw * mul).toFixed(1));
    case 'projectileBonus': {
      const base = Math.max(1, Math.round(raw));
      if (mul >= 4.5) return Math.min(3, base + 2);
      if (mul >= 2.4) return Math.min(3, base + 1);
      return base;
    }
    case 'mightMul':
    case 'critChance':
    case 'cooldownRed':
    case 'goldGainMul':
    case 'areaMul':
    case 'xpGainMul':
      return +(raw * mul).toFixed(3);
  }
}

function buildGearStatsForRarity(
  baseStats: BattlefieldGearStats,
  rarity: BattlefieldGearRarity,
  rng: () => number,
): { stats: BattlefieldGearStats; affixCount: number } {
  const mul = GEAR_RARITY_MULTIPLIERS[rarity];
  const targetAffixes = GEAR_RARITY_AFFIX_COUNTS[rarity];
  const stats: BattlefieldGearStats = {};

  const baseEntries = (Object.entries(baseStats) as Array<[GearStatKey, number | undefined]>).filter(
    (entry): entry is [GearStatKey, number] => typeof entry[1] === 'number' && entry[1] !== 0,
  );

  // Common rolls 1 core affix; Uncommon+ carries all template base stats and adds random bonus affixes up to targetAffixes
  const activeBaseEntries =
    baseEntries.length > targetAffixes ? baseEntries.slice(0, targetAffixes) : baseEntries;

  const usedKeys = new Set<GearStatKey>();
  for (const [key, val] of activeBaseEntries) {
    stats[key] = scaleSingleStat(key, val, mul);
    usedKeys.add(key);
  }

  // Roll bonus random affixes on top of base template stats for Rare / Epic / Legendary / Mythic
  const rarityIdx = RARITY_RANK_INDEX[rarity];
  const bonusScaleMul = mul * 0.72;

  while (usedKeys.size < targetAffixes) {
    const candidates = BONUS_AFFIX_POOL.filter((spec) => {
      if (usedKeys.has(spec.key)) return false;
      if (spec.minRarity && rarityIdx < RARITY_RANK_INDEX[spec.minRarity]) return false;
      return true;
    });
    if (candidates.length === 0) break;

    const totalWeight = candidates.reduce((sum, c) => sum + c.weight, 0);
    let pick = rng() * totalWeight;
    let chosen = candidates[candidates.length - 1];
    for (const cand of candidates) {
      pick -= cand.weight;
      if (pick <= 0) {
        chosen = cand;
        break;
      }
    }

    if (chosen.key === 'projectileBonus') {
      stats.projectileBonus = 1;
    } else {
      stats[chosen.key] = scaleSingleStat(chosen.key, chosen.baseValue, bonusScaleMul);
    }
    usedKeys.add(chosen.key);
  }

  return { stats, affixCount: usedKeys.size };
}

let fallbackOfferSeq = 1;

export function rollBattlefieldGear(
  tier: ChestTier,
  rng: () => number,
  uid: string,
  rarityLuckBonus = 0,
): BattlefieldGearItem {
  const rarity = rollGearRarity(tier, rng, rarityLuckBonus);
  const idx = Math.min(
    BATTLEFIELD_GEAR_TEMPLATES.length - 1,
    Math.floor(rng() * BATTLEFIELD_GEAR_TEMPLATES.length),
  );
  const tpl = BATTLEFIELD_GEAR_TEMPLATES[idx];
  const { stats, affixCount } = buildGearStatsForRarity(tpl.baseStats, rarity, rng);
  const isEpicOrHigher = RARITY_RANK_INDEX[rarity] >= RARITY_RANK_INDEX.epic;

  return {
    uid,
    templateId: tpl.id,
    slot: tpl.slot,
    rarity,
    name: tpl.name,
    flavor: tpl.flavor,
    icon: tpl.icon,
    color: GEAR_RARITY_COLORS[rarity],
    stats,
    passiveEffect: isEpicOrHigher ? tpl.passiveEffect : undefined,
    affixCount,
    sellGold: GEAR_RARITY_SELL_GOLD[rarity],
  };
}

export function rollBossLootOffer(
  tier: ChestTier,
  rng: () => number,
  equippedGear?: Partial<Record<BattlefieldGearSlot, BattlefieldGearItem>>,
  sourceBossName?: LocalizedText,
  rarityLuckBonus = 0,
  bonusGold = 0,
  uid?: string,
): BossLootOffer {
  const resolvedUid = uid ?? `gear_${fallbackOfferSeq++}`;
  const gear = rollBattlefieldGear(tier, rng, resolvedUid, rarityLuckBonus);

  return {
    id: gear.uid,
    tier,
    sourceBossName,
    kind: 'gear',
    gear,
    currentlyEquipped: equippedGear?.[gear.slot] ?? null,
    bonusGold: Math.max(0, Math.round(bonusGold)),
  };
}
