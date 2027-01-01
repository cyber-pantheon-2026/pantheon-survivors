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
    id: 'lv_gold_fortune',
    tier: 'level',
    requiredAccountLevel: 6,
    name: { 'zh-TW': '黃金星庫密鑰', en: 'Golden Vault Key', ja: '黄金星庫の鍵' },
    description: {
      'zh-TW': '開啟萬神殿金庫增益，永久增加局內與結算獲得的金幣收益。',
      en: 'Permanently amplifies gold drops and clear payouts across all runs.',
      ja: '出撃中およびクリア報酬のゴールド獲得量を恒久強化する。',
    },
    icon: '💰',
    maxRank: 5,
    baseCost: 1300,
    costStep: 950,
    perRankLabel: { 'zh-TW': '+12% 金幣收益 / 級', en: '+12% Gold Gain / rank', ja: 'ゴールド獲得 +12% / ランク' },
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
    id: 'lv_magnet_flux',
    tier: 'level',
    requiredAccountLevel: 8,
    name: { 'zh-TW': '星磁引力渦流', en: 'Astral Magnet Flux', ja: '星磁引力ボルテックス' },
    description: {
      'zh-TW': '強化戰場引力場，永久擴大經驗寶石與金幣拾取半徑。',
      en: 'Expands gravitational pickup radius to sweep XP gems and gold effortlessly.',
      ja: '戦場の引力場を強化し、経験値やゴールドの回収範囲をさらに広げる。',
    },
    icon: '🧲',
    maxRank: 5,
    baseCost: 1950,
    costStep: 1350,
    perRankLabel: { 'zh-TW': '+18% 拾取半徑 / 級', en: '+18% Pickup Radius / rank', ja: '回収範囲 +18% / ランク' },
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
    id: 'lv_hp_regen',
    tier: 'level',
    requiredAccountLevel: 10,
    name: { 'zh-TW': '星泉生機脈動', en: 'Starlight Regeneration', ja: '星泉の生命脈動' },
    description: {
      'zh-TW': '引導星界生命泉源，於戰鬥中每秒持續恢復生命值。',
      en: 'Channels astral vitality for steady HP regeneration every second in battle.',
      ja: '星界の生命力を導き、戦闘中に毎秒HPを自動回復する。',
    },
    icon: '💚',
    maxRank: 5,
    baseCost: 2400,
    costStep: 1700,
    perRankLabel: { 'zh-TW': '+0.6 每秒回血 / 級', en: '+0.6 HP Regen/s / rank', ja: '毎秒HP回復 +0.6 / ランク' },
  },
  {
    id: 'lv_dash_agility',
    tier: 'level',
    requiredAccountLevel: 12,
    name: { 'zh-TW': '星躍閃避協同', en: 'Astral Dash Agility', ja: '星躍回避シナジー' },
    description: {
      'zh-TW': '優化無敵衝刺充能核心，永久縮減 [F] 衝刺冷卻時間並提升移速。',
      en: 'Compresses [F] Dash cooldown while granting nimble footwork.',
      ja: '[F]ダッシュのクールダウンを短縮し、機動力を底上げする。',
    },
    icon: '⚡',
    maxRank: 4,
    baseCost: 2900,
    costStep: 1950,
    perRankLabel: { 'zh-TW': '-7% 衝刺冷卻 & +3% 移速 / 級', en: '-7% Dash CD & +3% Speed / rank', ja: 'ダッシュCD -7%・移動 +3% / ランク' },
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
    id: 'lv_luck_clover',
    tier: 'level',
    requiredAccountLevel: 18,
    name: { 'zh-TW': '幸運星辰四葉草', en: 'Celestial Clover', ja: '幸運の星辰クローバー' },
    description: {
      'zh-TW': '大幅拉升戰地裝備高品質掉落率，讓史詩與傳說裝備更頻繁現身。',
      en: 'Strongly elevates high-rarity battlefield gear drop odds from chests and bosses.',
      ja: '宝箱・ボスからの高レア戦地装備ドロップ率をさらに引き上げる。',
    },
    icon: '🍀',
    maxRank: 5,
    baseCost: 3800,
    costStep: 2500,
    perRankLabel: { 'zh-TW': '+14% 高稀有度裝備機率 / 級', en: '+14% Gear Luck / rank', ja: '高レア装備率 +14% / ランク' },
  },
  {
    id: 'lv_vampiric_siphon',
    tier: 'level',
    requiredAccountLevel: 20,
    name: { 'zh-TW': '緋紅靈魂虹吸', en: 'Crimson Soul Siphon', ja: '緋紅ソウルサイフォン' },
    description: {
      'zh-TW': '擊敗敵人時有機率吸取星魂回復生命，長線高壓魔潮續戰神技！',
      en: 'Grants a chance to heal HP on enemy defeat for relentless sustain.',
      ja: '敵撃破時に確率でHPを吸収回復し、持久戦を支える。',
    },
    icon: '🩸',
    maxRank: 5,
    baseCost: 4200,
    costStep: 2800,
    perRankLabel: { 'zh-TW': '+2.5% 擊殺吸血機率 / 級', en: '+2.5% On-Kill Lifesteal / rank', ja: '撃破時吸血率 +2.5% / ランク' },
  },
  {
    id: 'lv_atk_tempo',
    tier: 'level',
    requiredAccountLevel: 22,
    name: { 'zh-TW': '星律連擊節拍', en: 'Astral Tempo Cadence', ja: '星律連撃テンポ' },
    description: {
      'zh-TW': '精調武器循環節奏，永久縮減所有主動武器的施放間隔。',
      en: 'Refines weapon cycling rhythm to permanently cut attack cooldowns.',
      ja: '武器の発動リズムを最適化し、攻撃クールダウンを短縮する。',
    },
    icon: '🎵',
    maxRank: 5,
    baseCost: 4500,
    costStep: 3000,
    perRankLabel: { 'zh-TW': '-3.5% 武器冷卻 / 級', en: '-3.5% Cooldown / rank', ja: '武器CD -3.5% / ランク' },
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
    id: 'lv_iron_skin',
    tier: 'level',
    requiredAccountLevel: 28,
    name: { 'zh-TW': '星鋼神鎧鍍層', en: 'Starsteel Plating', ja: '星鋼の装甲鍍金' },
    description: {
      'zh-TW': '為星界戰衣覆上高密度護甲層，大幅硬減來自後期頭目的衝擊傷害。',
      en: 'Reinforces armor plating to flat-reduce heavy late-stage boss hits.',
      ja: '高密度の星鋼装甲を纏い、終盤ボスの被ダメージを大幅に軽減する。',
    },
    icon: '🪨',
    maxRank: 5,
    baseCost: 5400,
    costStep: 3500,
    perRankLabel: { 'zh-TW': '+3 護甲 & +0.8 每秒回血 / 級', en: '+3 Armor & +0.8 HP/s / rank', ja: '防御+3・毎秒回復+0.8 / ランク' },
  },
  {
    id: 'lv_crit_damage',
    tier: 'level',
    requiredAccountLevel: 32,
    name: { 'zh-TW': '破界處決暴傷', en: 'Astral Crit Execution', ja: '破界クリティカル処刑' },
    description: {
      'zh-TW': '全面引爆暴擊破壞力，讓每次要害命中都化為毀滅性星爆傷害。',
      en: 'Elevates Critical Strike Damage multiplier and adds bonus Crit Chance.',
      ja: 'クリティカルダメージ倍率と発生率を同時に強化する。',
    },
    icon: '💥',
    maxRank: 5,
    baseCost: 5900,
    costStep: 3900,
    perRankLabel: { 'zh-TW': '+15% 暴擊傷害 & +2% 暴擊率 / 級', en: '+15% Crit DMG & +2% Crit / rank', ja: '会心ダメ+15%・会心率+2% / ランク' },
  },
  {
    id: 'lv_xp_scholars',
    tier: 'level',
    requiredAccountLevel: 35,
    name: { 'zh-TW': '星圖賢者研習', en: 'Star-Chart Scholarship', ja: '星図賢者の研鑽' },
    description: {
      'zh-TW': '加速經驗吸收與金幣收益，讓每場出擊更早突破滿級進化門檻。',
      en: 'Accelerates both XP absorption and Gold gain for ultra-fast builds.',
      ja: '経験値とゴールド獲得効率を同時に引き上げ、ビルド完成を早める。',
    },
    icon: '📜',
    maxRank: 5,
    baseCost: 6300,
    costStep: 4100,
    perRankLabel: { 'zh-TW': '+10% 經驗 & +10% 金幣 / 級', en: '+10% XP & +10% Gold / rank', ja: '経験値+10%・ゴールド+10% / ランク' },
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
    id: 'lv_dash_surge',
    tier: 'level',
    requiredAccountLevel: 45,
    name: { 'zh-TW': '超光速閃翼推進', en: 'Hyper-Dash Thrusters', ja: '超光速ダッシュ推進' },
    description: {
      'zh-TW': '進階衝刺與必殺聯動迴路，大幅壓縮衝刺與必殺技冷卻。',
      en: 'Slashes both [F] Dash and Ultimate cooldowns for hyper-aggressive kiting.',
      ja: '[F]ダッシュと必殺技のクールダウンを大幅に圧縮する。',
    },
    icon: '🚀',
    maxRank: 4,
    baseCost: 7600,
    costStep: 4900,
    perRankLabel: { 'zh-TW': '-8% 衝刺冷卻 & -4% 必殺冷卻 / 級', en: '-8% Dash CD & -4% Ult CD / rank', ja: 'ダッシュCD-8%・必殺CD-4% / ランク' },
  },
  {
    id: 'lv_treasure_hunter',
    tier: 'level',
    requiredAccountLevel: 50,
    name: { 'zh-TW': '星穹尋寶大師', en: 'Astral Treasure Master', ja: '星穹トレジャーマスター' },
    description: {
      'zh-TW': '同時提升金幣收益、裝備幸運與拾取範圍，爽快收割整張地圖資源。',
      en: 'Tri-boosts Gold Gain, Gear Rarity Luck, and Pickup Magnet radius.',
      ja: 'ゴールド・高レア運・回収範囲の3種を同時に底上げする。',
    },
    icon: '💎',
    maxRank: 5,
    baseCost: 8400,
    costStep: 5400,
    perRankLabel: { 'zh-TW': '+15% 金幣、+15% 幸運 & +15% 磁力 / 級', en: '+15% Gold, +15% Luck & +15% Magnet / rank', ja: '金幣+15%・運+15%・磁力+15% / ランク' },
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
    id: 'lv_arcane_reservoir',
    tier: 'level',
    requiredAccountLevel: 60,
    name: { 'zh-TW': '奧術星核蓄能池', en: 'Arcane Core Reservoir', ja: '奥術星核リザーバー' },
    description: {
      'zh-TW': '高階奧術共鳴：永久壓縮武器冷卻並大幅擴大技能覆蓋面積。',
      en: 'High-tier resonance compressing cooldowns while expanding AoE coverage.',
      ja: '高度な奥術共鳴によりCD短縮と攻撃範囲拡大を同時に得る。',
    },
    icon: '🔮',
    maxRank: 5,
    baseCost: 10200,
    costStep: 6300,
    perRankLabel: { 'zh-TW': '-4% 冷卻 & +7% 攻擊範圍 / 級', en: '-4% Cooldown & +7% Area / rank', ja: 'CD -4%・攻撃範囲 +7% / ランク' },
  },
  {
    id: 'lv_blood_eclipse',
    tier: 'level',
    requiredAccountLevel: 65,
    name: { 'zh-TW': '血月蝕界狂噬', en: 'Blood Eclipse Devour', ja: '血月蝕の狂噬' },
    description: {
      'zh-TW': '結合吸血續戰與暴擊處決，在極限魔潮中越戰越勇。',
      en: 'Fuses on-kill lifesteal with devastating Critical Damage escalation.',
      ja: '撃破時吸血とクリティカルダメージ強化を融合した極限の戦技。',
    },
    icon: '🌑',
    maxRank: 5,
    baseCost: 11000,
    costStep: 6800,
    perRankLabel: { 'zh-TW': '+3% 擊殺吸血 & +18% 暴傷 / 級', en: '+3% Lifesteal & +18% Crit DMG / rank', ja: '吸血+3%・会心ダメ+18% / ランク' },
  },
  {
    id: 'lv_titan_heart',
    tier: 'level',
    requiredAccountLevel: 70,
    name: { 'zh-TW': '泰坦星辰之心', en: 'Heart of the Astral Titan', ja: '泰坦星辰の心臓' },
    description: {
      'zh-TW': '賦予泰坦級體魄與強效自動回血，輕鬆硬扛終局大魔王彈幕。',
      en: 'Grants titan-class vitality and high HP regeneration for endgame raids.',
      ja: '泰坦級の最大HPと強力な自動回復で終盤ボスの弾幕を耐え抜く。',
    },
    icon: '❤',
    maxRank: 5,
    baseCost: 11800,
    costStep: 7200,
    perRankLabel: { 'zh-TW': '+60 最大生命 & +1.5 每秒回血 / 級', en: '+60 Max HP & +1.5 HP/s / rank', ja: '最大HP+60・毎秒回復+1.5 / ランク' },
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
    id: 'lv_omega_catalyst',
    tier: 'level',
    requiredAccountLevel: 82,
    name: { 'zh-TW': '歐米茄星爆催化', en: 'Omega Starburst Catalyst', ja: 'オメガ星爆カタリスト' },
    description: {
      'zh-TW': '登神前夕的終極火力增幅：巨額基礎攻擊力與全武器威力加成！',
      en: 'Pre-ascension firepower catalyst granting massive Flat Attack & Might.',
      ja: '登神直前の究極火力増幅。巨額の基礎攻撃力と全武器威力を得る。',
    },
    icon: '🌟',
    maxRank: 5,
    baseCost: 15000,
    costStep: 9000,
    perRankLabel: { 'zh-TW': '+12 基礎攻擊 & +14% 威力 / 級', en: '+12 Flat Attack & +14% Might / rank', ja: '基礎攻撃+12・威力+14% / ランク' },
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
  critDamageBonus: number;
  flatAttackBonus: number;
  areaMulBonus: number;
  xpGainBonus: number;
  ultimateCdRed: number;
  bonusProjectiles: number;
  hpRegenBonus: number;
  dashCdRedBonus: number;
  lifestealChanceBonus: number;
}

export type TalentBonuses = ComputedTalentBonuses;

export function computeTalentBonuses(
  talents: Record<TalentId, number>,
): ComputedTalentBonuses {
  const rank = (id: TalentId, max: number) =>
    Math.max(0, Math.min(max, Math.floor(talents[id] ?? 0)));

  const goldFortRank = rank('lv_gold_fortune', 5);
  const hasteRank = rank('lv_overdrive_haste', 4);
  const magnetFluxRank = rank('lv_magnet_flux', 5);
  const apexRank = rank('lv_pantheon_apex', 3);
  const regenRank = rank('lv_hp_regen', 5);
  const dashAgilRank = rank('lv_dash_agility', 4);
  const bastionRank = rank('lv_vital_bastion', 6);
  const cloverRank = rank('lv_luck_clover', 5);
  const vampRank = rank('lv_vampiric_siphon', 5);
  const tempoRank = rank('lv_atk_tempo', 5);
  const reflexRank = rank('lv_swift_reflex', 5);
  const ironSkinRank = rank('lv_iron_skin', 5);
  const critDmgRank = rank('lv_crit_damage', 5);
  const scholarRank = rank('lv_xp_scholars', 5);
  const frenzyRank = rank('lv_crimson_frenzy', 5);
  const dashSurgeRank = rank('lv_dash_surge', 4);
  const hunterRank = rank('lv_treasure_hunter', 5);
  const surgeRank = rank('lv_starlight_surge', 5);
  const arcaneRank = rank('lv_arcane_reservoir', 5);
  const bloodRank = rank('lv_blood_eclipse', 5);
  const titanRank = rank('lv_titan_heart', 5);
  const aegisRank = rank('lv_celestial_aegis', 5);
  const omegaRank = rank('lv_omega_catalyst', 5);
  const sovereignRank = rank('lv_eternal_sovereign', 3);

  return {
    maxHp:
      rank('maxHp', 5) * 15 +
      apexRank * 25 +
      bastionRank * 35 +
      titanRank * 60 +
      aegisRank * 50,
    mightMul: +(
      rank('might', 5) * 0.08 +
      apexRank * 0.12 +
      frenzyRank * 0.1 +
      omegaRank * 0.14 +
      sovereignRank * 0.2
    ).toFixed(4),
    moveSpeedMul: +(
      rank('moveSpeed', 5) * 0.06 +
      hasteRank * 0.05 +
      dashAgilRank * 0.03 +
      reflexRank * 0.05
    ).toFixed(4),
    magnetMul: +(
      rank('magnet', 5) * 0.2 +
      magnetFluxRank * 0.18 +
      hunterRank * 0.15
    ).toFixed(4),
    goldGainMul: +(
      rank('goldGain', 5) * 0.15 +
      goldFortRank * 0.12 +
      scholarRank * 0.1 +
      hunterRank * 0.15 +
      aegisRank * 0.15
    ).toFixed(4),
    cooldownRed: Math.min(
      0.65,
      +(
        rank('cooldown', 5) * 0.06 +
        tempoRank * 0.035 +
        reflexRank * 0.04 +
        arcaneRank * 0.04
      ).toFixed(4),
    ),
    armor:
      rank('armor', 5) * 2 +
      bastionRank * 2 +
      ironSkinRank * 3 +
      aegisRank * 4,
    revivals: rank('revival', 2),
    gearRarityLuck: +(
      rank('treasure_luck', 5) * 0.12 +
      cloverRank * 0.14 +
      hunterRank * 0.15
    ).toFixed(4),
    critChanceBonus: +(
      rank('lv_crit_mastery', 5) * 0.03 +
      critDmgRank * 0.02 +
      frenzyRank * 0.03
    ).toFixed(4),
    critDamageBonus: +(critDmgRank * 0.15 + bloodRank * 0.18).toFixed(4),
    flatAttackBonus:
      rank('lv_flat_power', 5) * 4 + surgeRank * 8 + omegaRank * 12,
    areaMulBonus: +(
      rank('lv_area_domain', 5) * 0.06 +
      surgeRank * 0.06 +
      arcaneRank * 0.07
    ).toFixed(4),
    xpGainBonus: +(
      rank('lv_xp_wisdom', 5) * 0.08 +
      scholarRank * 0.1
    ).toFixed(4),
    ultimateCdRed: Math.min(
      0.55,
      +(
        hasteRank * 0.05 +
        dashSurgeRank * 0.04 +
        sovereignRank * 0.06
      ).toFixed(4),
    ),
    bonusProjectiles: (apexRank >= 3 ? 1 : 0) + (sovereignRank >= 3 ? 1 : 0),
    hpRegenBonus: +(
      regenRank * 0.6 +
      ironSkinRank * 0.8 +
      titanRank * 1.5
    ).toFixed(2),
    dashCdRedBonus: Math.min(
      0.5,
      +(dashAgilRank * 0.07 + dashSurgeRank * 0.08).toFixed(4),
    ),
    lifestealChanceBonus: Math.min(
      0.35,
      +(vampRank * 0.025 + bloodRank * 0.03).toFixed(4),
    ),
  };
}
