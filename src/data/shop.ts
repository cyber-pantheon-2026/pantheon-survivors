import {
  GAME_SPEED_TIERS,
  type FusionId,
  type GameSpeedMultiplier,
  type ShopItemDef,
  type ShopItemId,
  type ShopSaveState,
  type WeaponId,
} from '../types/game';

export interface ShopBonuses {
  startingXpBonus: number;
  critChanceBonus: number;
  startAtLevel2: boolean;
  propDropMul: number;
  startingGoldBonus: number;
  extraRerolls: number;
  extraHolds: number;
  gearRarityLuck: number;
  unlockedSpeeds: GameSpeedMultiplier[];
  maxGameSpeed: GameSpeedMultiplier;
  weaponMastery: Partial<Record<WeaponId, number>>;
  unlockedUltras: Set<WeaponId>;
  unlockedSkills: Set<WeaponId>;
  unlockedFusions: Set<FusionId>;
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
 * - `ultra`: Permanent Lv 6 → ULTRA Weapon Evolution Blueprints gated by Account Level.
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
    cost: 280,
    maxQuantity: 1,
    requiredAccountLevel: 1,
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
    cost: 360,
    maxQuantity: 1,
    requiredAccountLevel: 1,
  },
  {
    id: 'relic_chrono_hourglass',
    category: 'relic',
    name: {
      'zh-TW': '時光加速沙漏',
      en: 'Chrono Hourglass',
      ja: 'クロノ砂時計',
    },
    description: {
      'zh-TW': '注入星界加速流沙的雙頭沙漏。Lv.1 解鎖 1.5x、Lv.2 解鎖 2x、Lv.3 解鎖 3x 戰鬥速度（場內按 V 或點擊倍速鈕切換）。',
      en: 'An astral twin-bulb hourglass infused with accelerating sands. Rank 1 unlocks 1.5x, Rank 2 unlocks 2x, Rank 3 unlocks 3x game speed (toggle in-game with V or HUD button).',
      ja: '星界の加速砂を封じた双頭砂時計。ランク1で1.5x、ランク2で2x、ランク3で3xの戦闘倍速を解放（戦闘中 V キーまたはHUDで切替）。',
    },
    effectLabel: {
      'zh-TW': '依階解鎖 1.5x / 2x / 3x 戰鬥倍速',
      en: 'Unlocks 1.5x / 2x / 3x Game Speed by rank',
      ja: 'ランク毎に 1.5x / 2x / 3x 戦闘倍速を解放',
    },
    icon: '⏳',
    accentColor: '#38bdf8',
    cost: 350,
    costStep: 350,
    maxQuantity: 3,
    requiredAccountLevel: 1,
  },
  {
    id: 'relic_fortune_lens',
    category: 'relic',
    name: {
      'zh-TW': '尋寶星鏡',
      en: "Fortune's Lens",
      ja: '幸運の星鏡',
    },
    description: {
      'zh-TW': '鑲嵌星運棱鏡的古董目鏡，可強化至 5 級，大幅提高寶箱與頭目掉落稀有／史詩／傳說／神話裝備的機率。',
      en: 'An antique prism-cut monocle upgradeable up to 5 ranks that strongly shifts battlefield gear drops toward Rare, Epic, Legendary, and Mythic tiers.',
      ja: '星運プリズムを嵌めた古董の単眼鏡。最大5段階強化でき、戦地装備の高レアリティ排出率を大幅に引き上げる。',
    },
    effectLabel: {
      'zh-TW': '+15% 高稀有度裝備掉落機率 / 級（最高 +75%）',
      en: '+15% High-Rarity Gear Drop Chance / rank (Max +75%)',
      ja: '高レア装備ドロップ確率 +15% / ランク（最大 +75%）',
    },
    icon: '🔍',
    accentColor: '#4ade80',
    cost: 240,
    costStep: 180,
    maxQuantity: 5,
    requiredAccountLevel: 1,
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
    cost: 540,
    maxQuantity: 1,
    requiredAccountLevel: 2,
  },
  {
    id: 'relic_fate_dice',
    category: 'relic',
    name: {
      'zh-TW': '命運重鑄骰',
      en: 'Fate Dice',
      ja: '運命のダイス',
    },
    description: {
      'zh-TW': '刻有星界秘紋的象牙命運骰，永久增加每場戰鬥升級選卡時的重抽次數。',
      en: 'An astral-carved ivory die that permanently grants extra Level-Up card Rerolls in every run.',
      ja: '星界の秘紋を刻んだ運命のダイス。毎プレイのレベルアップ時のカードリロール回数を永久に増やす。',
    },
    effectLabel: {
      'zh-TW': '每級每場 +1 重抽次數（最高 +3）',
      en: '+1 Draft Reroll / run per rank (Max +3)',
      ja: '毎ランク1プレイにつきリロール +1（最大 +3）',
    },
    icon: '🎲',
    accentColor: '#f59e0b',
    cost: 420,
    costStep: 380,
    maxQuantity: 3,
    requiredAccountLevel: 2,
  },
  {
    id: 'relic_temporal_bookmark',
    category: 'relic',
    name: {
      'zh-TW': '時光保留書籤',
      en: 'Temporal Bookmark',
      ja: '時の栞',
    },
    description: {
      'zh-TW': '夾在星界典籍中的湛藍秘銀書籤，永久增加每場戰鬥升級選卡時的保留鎖定次數。',
      en: 'A cerulean mithril bookmark pressed between astral pages, permanently granting extra Level-Up card Hold charges every run.',
      ja: '星界の典籍に挟まれた蒼銀の栞。毎プレイのレベルアップ時のカードキープ回数を永久に増やす。',
    },
    effectLabel: {
      'zh-TW': '每級每場 +1 保留次數（最高 +3）',
      en: '+1 Draft Hold / run per rank (Max +3)',
      ja: '毎ランク1プレイにつきキープ +1（最大 +3）',
    },
    icon: '🔖',
    accentColor: '#38bdf8',
    cost: 420,
    costStep: 380,
    maxQuantity: 3,
    requiredAccountLevel: 2,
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
    cost: 750,
    maxQuantity: 1,
    requiredAccountLevel: 3,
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
    cost: 650,
    maxQuantity: 1,
    weaponMasteryId: 'frost_nova_ring',
    requiredAccountLevel: 3,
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
    cost: 820,
    maxQuantity: 1,
    weaponMasteryId: 'crimson_scythe',
    requiredAccountLevel: 4,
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
    cost: 960,
    maxQuantity: 1,
    weaponMasteryId: 'aegis_mirrors',
    requiredAccountLevel: 4,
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
    cost: 1200,
    maxQuantity: 1,
    weaponMasteryId: 'gravity_singularity',
    requiredAccountLevel: 5,
  },

  // ------------------------------------------------ Weapon Ultra Blueprints
  {
    id: 'ultra_twin_star',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：星冕極光陣',
      en: 'ULTRA Blueprint: Astral Crown Constellation',
      ja: 'ULTRA設計図：星冠極光陣',
    },
    description: {
      'zh-TW': '解鎖「雙星軌輪」Lv.6 → ULTRA 終極覺醒！局內達成雙星軌輪 Lv.6 並持有「星輝王冠」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Twin Star Orbit! Reach Lv.6 and own Starlight Crown in-run to evolve.',
      ja: '「ツインスター・オービット」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「スターライトクラウン」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖雙星軌輪 ULTRA · 需搭配星輝王冠',
      en: 'Unlocks Twin Star ULTRA · Pairs w/ Starlight Crown',
      ja: '双星軌輪 ULTRA 解放・共鳴：星輝王冠',
    },
    icon: '✦',
    accentColor: '#fb7299',
    cost: 650,
    maxQuantity: 1,
    ultraWeaponId: 'twin_star_orbit',
    requiredAccountLevel: 2,
  },
  {
    id: 'ultra_dragon_arc',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：真龍蒼穹破',
      en: 'ULTRA Blueprint: Sovereign Dragon Cleave',
      ja: 'ULTRA設計図：真龍蒼穹破',
    },
    description: {
      'zh-TW': '解鎖「白龍弧光斬」Lv.6 → ULTRA 終極覺醒！局內達成白龍弧光斬 Lv.6 並持有「熾焰餘燼」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Dragon Arc Breath! Reach Lv.6 and own Inferno Ember in-run to evolve.',
      ja: '「白龍の弧光ブレス」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「インフェルノ・エンバー」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖白龍弧光斬 ULTRA · 需搭配熾焰餘燼',
      en: 'Unlocks Dragon Arc ULTRA · Pairs w/ Inferno Ember',
      ja: '白龍弧光斬 ULTRA 解放・共鳴：熾焰餘燼',
    },
    icon: '◈',
    accentColor: '#93c5fd',
    cost: 650,
    maxQuantity: 1,
    ultraWeaponId: 'dragon_arc_breath',
    requiredAccountLevel: 2,
  },
  {
    id: 'ultra_saintess',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：神聖大聖堂',
      en: 'ULTRA Blueprint: Cathedral of Radiance',
      ja: 'ULTRA設計図：神聖大聖堂',
    },
    description: {
      'zh-TW': '解鎖「聖女輝光聖域」Lv.6 → ULTRA 終極覺醒！局內達成聖女輝光聖域 Lv.6 並持有「聖盾聖杯」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Saintess Sanctuary! Reach Lv.6 and own Aegis Chalice in-run to evolve.',
      ja: '「聖女の輝光聖域」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「イージスの聖杯」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖聖女輝光聖域 ULTRA · 需搭配聖盾聖杯',
      en: 'Unlocks Saintess ULTRA · Pairs w/ Aegis Chalice',
      ja: '聖女聖域 ULTRA 解放・共鳴：聖盾聖杯',
    },
    icon: '☀',
    accentColor: '#f59e0b',
    cost: 900,
    maxQuantity: 1,
    ultraWeaponId: 'saintess_sanctuary',
    requiredAccountLevel: 3,
  },
  {
    id: 'ultra_abyssal',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：蒼淵冰海嘯',
      en: 'ULTRA Blueprint: Abyssal Leviathan Surge',
      ja: 'ULTRA設計図：蒼淵氷海嘯',
    },
    description: {
      'zh-TW': '解鎖「深淵潮汐貫流」Lv.6 → ULTRA 終極覺醒！局內達成深淵潮汐貫流 Lv.6 並持有「永凍稜晶」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Abyssal Tidal Wave! Reach Lv.6 and own Frost Crystal in-run to evolve.',
      ja: '「深淵の潮汐ビーム」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「フロスト・クリスタル」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖深淵潮汐貫流 ULTRA · 需搭配永凍稜晶',
      en: 'Unlocks Abyssal Wave ULTRA · Pairs w/ Frost Crystal',
      ja: '深淵潮汐 ULTRA 解放・共鳴：永凍稜晶',
    },
    icon: '〰',
    accentColor: '#38bdf8',
    cost: 900,
    maxQuantity: 1,
    ultraWeaponId: 'abyssal_tidal_wave',
    requiredAccountLevel: 3,
  },
  {
    id: 'ultra_celestial_lance',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：極星貫穹槍',
      en: 'ULTRA Blueprint: Hyperion Star Lance',
      ja: 'ULTRA設計図：極星貫穹槍',
    },
    description: {
      'zh-TW': '解鎖「天界貫星槍」Lv.6 → ULTRA 終極覺醒！局內達成天界貫星槍 Lv.6 並持有「時光沙漏」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Celestial Lance! Reach Lv.6 and own Chrono Hourglass in-run to evolve.',
      ja: '「天界の貫星槍」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「クロノ・アワーグラス」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖天界貫星槍 ULTRA · 需搭配時光沙漏',
      en: 'Unlocks Celestial Lance ULTRA · Pairs w/ Chrono Hourglass',
      ja: '貫星槍 ULTRA 解放・共鳴：時光沙漏',
    },
    icon: '✧',
    accentColor: '#fbbf24',
    cost: 1300,
    maxQuantity: 1,
    ultraWeaponId: 'celestial_lance',
    requiredAccountLevel: 4,
  },
  {
    id: 'ultra_void_lightning',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：雷霆天罰柱',
      en: 'ULTRA Blueprint: Cataclysmic Void Tempest',
      ja: 'ULTRA設計図：雷霆天罰柱',
    },
    description: {
      'zh-TW': '解鎖「虛空天雷」Lv.6 → ULTRA 終極覺醒！局內達成虛空天雷 Lv.6 並持有「時光沙漏」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Void Lightning! Reach Lv.6 and own Chrono Hourglass in-run to evolve.',
      ja: '「ヴォイド・ライトニング」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「クロノ・アワーグラス」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖虛空天雷 ULTRA · 需搭配時光沙漏',
      en: 'Unlocks Void Lightning ULTRA · Pairs w/ Chrono Hourglass',
      ja: '虚空天雷 ULTRA 解放・共鳴：時光沙漏',
    },
    icon: '⚡',
    accentColor: '#a78bfa',
    cost: 1750,
    maxQuantity: 1,
    ultraWeaponId: 'void_lightning',
    requiredAccountLevel: 5,
  },
  {
    id: 'ultra_meteor_butterfly',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：蝶火焚星雨',
      en: 'ULTRA Blueprint: Starfire Seraphim Rain',
      ja: 'ULTRA設計図：蝶火焚星雨',
    },
    description: {
      'zh-TW': '解鎖「金蝶星隕雨」Lv.6 → ULTRA 終極覺醒！局內達成金蝶星隕雨 Lv.6 並持有「熾焰餘燼」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Meteor Butterfly! Reach Lv.6 and own Inferno Ember in-run to evolve.',
      ja: '「金蝶の流星雨」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「インフェルノ・エンバー」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖金蝶星隕雨 ULTRA · 需搭配熾焰餘燼',
      en: 'Unlocks Meteor Butterfly ULTRA · Pairs w/ Inferno Ember',
      ja: '金蝶星隕雨 ULTRA 解放・共鳴：熾焰餘燼',
    },
    icon: '❖',
    accentColor: '#f59e0b',
    cost: 2300,
    maxQuantity: 1,
    ultraWeaponId: 'meteor_butterfly',
    requiredAccountLevel: 6,
  },
  {
    id: 'ultra_prism_boomerang',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：萬華鏡斬輪',
      en: 'ULTRA Blueprint: Kaleidoscope Chakram',
      ja: 'ULTRA設計図：万華鏡斬輪',
    },
    description: {
      'zh-TW': '解鎖「稜鏡迴旋輪」Lv.6 → ULTRA 終極覺醒！局內達成稜鏡迴旋輪 Lv.6 並持有「疾風羽翼」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Prism Boomerang! Reach Lv.6 and own Hermes Wings in-run to evolve.',
      ja: '「プリズム・ブーメラン」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「ヘルメスの翼」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖稜鏡迴旋輪 ULTRA · 需搭配疾風羽翼',
      en: 'Unlocks Prism Boomerang ULTRA · Pairs w/ Hermes Wings',
      ja: '稜鏡輪 ULTRA 解放・共鳴：疾風羽翼',
    },
    icon: '✴',
    accentColor: '#6ee7b7',
    cost: 2900,
    maxQuantity: 1,
    ultraWeaponId: 'prism_boomerang',
    requiredAccountLevel: 7,
  },
  {
    id: 'ultra_frost_nova',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：絕對零度冰獄',
      en: 'ULTRA Blueprint: Absolute Zero Glacier',
      ja: 'ULTRA設計図：絶対零度・氷獄',
    },
    description: {
      'zh-TW': '解鎖「極霜冰環」Lv.6 → ULTRA 終極覺醒！局內達成極霜冰環 Lv.6 並持有「永凍稜晶」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Frost Nova Ring! Reach Lv.6 and own Frost Crystal in-run to evolve.',
      ja: '「フロストノヴァ・リング」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「フロスト・クリスタル」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖極霜冰環 ULTRA · 需搭配永凍稜晶',
      en: 'Unlocks Frost Nova ULTRA · Pairs w/ Frost Crystal',
      ja: '極霜冰環 ULTRA 解放・共鳴：永凍稜晶',
    },
    icon: '❄',
    accentColor: '#7dd3fc',
    cost: 3400,
    maxQuantity: 1,
    ultraWeaponId: 'frost_nova_ring',
    requiredAccountLevel: 8,
  },
  {
    id: 'ultra_crimson_scythe',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：血月處決雙鐮',
      en: 'ULTRA Blueprint: Bloodmoon Reaper Scythe',
      ja: 'ULTRA設計図：血月処刑の大鎌',
    },
    description: {
      'zh-TW': '解鎖「緋紅奪命鐮」Lv.6 → ULTRA 終極覺醒！局內達成緋紅奪命鐮 Lv.6 並持有「熾焰餘燼」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Crimson Scythe! Reach Lv.6 and own Inferno Ember in-run to evolve.',
      ja: '「クリムゾン・サイズ」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「インフェルノ・エンバー」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖緋紅奪命鐮 ULTRA · 需搭配熾焰餘燼',
      en: 'Unlocks Crimson Scythe ULTRA · Pairs w/ Inferno Ember',
      ja: '緋紅奪命鐮 ULTRA 解放・共鳴：熾焰餘燼',
    },
    icon: '☽',
    accentColor: '#f43f5e',
    cost: 4000,
    maxQuantity: 1,
    ultraWeaponId: 'crimson_scythe',
    requiredAccountLevel: 9,
  },
  {
    id: 'ultra_gravity_singularity',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：虛無坍縮黑洞',
      en: 'ULTRA Blueprint: Event Horizon Collapse',
      ja: 'ULTRA設計図：事象の地平線・崩壊',
    },
    description: {
      'zh-TW': '解鎖「重力奇點漩渦」Lv.6 → ULTRA 終極覺醒！局內達成重力奇點漩渦 Lv.6 並持有「星海羅盤」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Gravity Singularity! Reach Lv.6 and own Magnet Compass in-run to evolve.',
      ja: '「グラビティ・シンギュラリティ」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「星海コンパス」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖重力奇點漩渦 ULTRA · 需搭配星海羅盤',
      en: 'Unlocks Gravity Singularity ULTRA · Pairs w/ Magnet Compass',
      ja: '重力奇點 ULTRA 解放・共鳴：星海羅盤',
    },
    icon: '◉',
    accentColor: '#a855f7',
    cost: 4800,
    maxQuantity: 1,
    ultraWeaponId: 'gravity_singularity',
    requiredAccountLevel: 10,
  },
  {
    id: 'ultra_aegis_mirrors',
    category: 'ultra',
    name: {
      'zh-TW': '超限藍圖：神輝雷鏡壁壘',
      en: 'ULTRA Blueprint: Celestial Thunder Aegis',
      ja: 'ULTRA設計図：神輝雷鏡の防壁',
    },
    description: {
      'zh-TW': '解鎖「天盾星鏡陣」Lv.6 → ULTRA 終極覺醒！局內達成天盾星鏡陣 Lv.6 並持有「聖盾聖杯」即可觸發超限進化。',
      en: 'Unlocks Lv.6 → ULTRA Evolution for Aegis Mirrors! Reach Lv.6 and own Aegis Chalice in-run to evolve.',
      ja: '「イージス・ミラーズ」の Lv.6 → ULTRA 覚醒を解放！戦闘中にLv.6＋「イージスの聖杯」所持で進化。',
    },
    effectLabel: {
      'zh-TW': '解鎖天盾星鏡陣 ULTRA · 需搭配聖盾聖杯',
      en: 'Unlocks Aegis Mirrors ULTRA · Pairs w/ Aegis Chalice',
      ja: '天盾星鏡陣 ULTRA 解放・共鳴：聖盾聖杯',
    },
    icon: '◈',
    accentColor: '#fde047',
    cost: 5800,
    maxQuantity: 1,
    ultraWeaponId: 'aegis_mirrors',
    requiredAccountLevel: 12,
  },

  // ----------------------------------------- 12 AI-Girl Reference Skills
  {
    id: 'skill_deepseek_cot',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：DeepSeek 鯨靈思考鏈',
      en: 'Skill Unlock: DeepSeek CoT Whale Wave',
      ja: '秘技解放：DeepSeek 鯨霊思考チェーン',
    },
    description: {
      'zh-TW': '永久解鎖 DeepSeek 致敬武裝「鯨靈思考鏈」加入戰場抽牌庫，並自帶 ULTRA 覺醒資格！',
      en: 'Permanently unlocks DeepSeek tribute weapon "DeepSeek CoT Whale Wave" in battle drafts with built-in ULTRA access!',
      ja: 'DeepSeek オマージュ武装「鯨霊思考チェーン」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 深海推理雷柱 · 含 ULTRA',
      en: 'Unlocks Weapon · Shock Surge · Incl. ULTRA',
      ja: '新武器解放・深海推論雷柱・ULTRA対応',
    },
    icon: '🐋',
    accentColor: '#38bdf8',
    cost: 2000,
    maxQuantity: 1,
    skillUnlockWeaponId: 'deepseek_cot_wave',
    requiredAccountLevel: 1,
  },
  {
    id: 'skill_kimi_moon',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Kimi 月神長文結界',
      en: 'Skill Unlock: Kimi Lunar Long-Context Domain',
      ja: '秘技解放：Kimi 月神の長文結界',
    },
    description: {
      'zh-TW': '永久解鎖 Kimi 致敬武裝「月神長文結界」加入戰場抽牌庫，展開超廣域銀月淨化光環！',
      en: 'Permanently unlocks Kimi tribute weapon "Kimi Lunar Long-Context Domain" in battle drafts with built-in ULTRA access!',
      ja: 'Kimi オマージュ武装「月神の長文結界」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 超巨幅銀月聖域 · 含 ULTRA',
      en: 'Unlocks Weapon · Massive Lunar Aura · Incl. ULTRA',
      ja: '新武器解放・広域銀月結界・ULTRA対応',
    },
    icon: '🌙',
    accentColor: '#60a5fa',
    cost: 2200,
    maxQuantity: 1,
    skillUnlockWeaponId: 'kimi_moon_domain',
    requiredAccountLevel: 1,
  },
  {
    id: 'skill_qwen_matrix',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Qwen 千問星矩陣',
      en: 'Skill Unlock: Qwen Star Matrix',
      ja: '秘技解放：Qwen 千問スターマトリクス',
    },
    description: {
      'zh-TW': '永久解鎖 Qwen 致敬武裝「千問星矩陣」加入戰場抽牌庫，召喚環繞星核與多軌追蹤星彈！',
      en: 'Permanently unlocks Qwen tribute weapon "Qwen Star Matrix" in battle drafts with built-in ULTRA access!',
      ja: 'Qwen オマージュ武装「千問スターマトリクス」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 星曜環繞矩陣 · 含 ULTRA',
      en: 'Unlocks Weapon · Orbital Matrix · Incl. ULTRA',
      ja: '新武器解放・星曜周回陣・ULTRA対応',
    },
    icon: '❖',
    accentColor: '#6366f1',
    cost: 2400,
    maxQuantity: 1,
    skillUnlockWeaponId: 'qwen_star_matrix',
    requiredAccountLevel: 1,
  },
  {
    id: 'skill_grok_whip',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Grok 哥德暗影鞭',
      en: 'Skill Unlock: Grok Gothic Shadow Whip',
      ja: '秘技解放：Grok ゴシック・シャドウウィップ',
    },
    description: {
      'zh-TW': '永久解鎖 Grok 致敬武裝「哥德暗影鞭」加入戰場抽牌庫，揮灑紫紅薔薇巨鞭與穿透緋刃波！',
      en: 'Permanently unlocks Grok tribute weapon "Grok Gothic Shadow Whip" in battle drafts with built-in ULTRA access!',
      ja: 'Grok オマージュ武装「ゴシック・シャドウウィップ」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 紫紅暗影弧鞭 · 含 ULTRA',
      en: 'Unlocks Weapon · Gothic Arc Whip · Incl. ULTRA',
      ja: '新武器解放・紫紅暗影弧鞭・ULTRA対応',
    },
    icon: '🥀',
    accentColor: '#a855f7',
    cost: 2600,
    maxQuantity: 1,
    skillUnlockWeaponId: 'grok_gothic_whip',
    requiredAccountLevel: 2,
  },
  {
    id: 'skill_minimax_conch',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：MiniMax 海螺共振波',
      en: 'Skill Unlock: MiniMax Conch Resonance Pulse',
      ja: '秘技解放：MiniMax 法螺共鳴波',
    },
    description: {
      'zh-TW': '永久解鎖 MiniMax 致敬武裝「海螺共振波」加入戰場抽牌庫，釋放凍結共振新星與環狀音晶！',
      en: 'Permanently unlocks MiniMax tribute weapon "MiniMax Conch Resonance Pulse" in battle drafts with built-in ULTRA access!',
      ja: 'MiniMax オマージュ武装「法螺共鳴波」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 凍結共振新星 · 含 ULTRA',
      en: 'Unlocks Weapon · Sonic Freeze Nova · Incl. ULTRA',
      ja: '新武器解放・凍結共鳴ノヴァ・ULTRA対応',
    },
    icon: '🐚',
    accentColor: '#ec4899',
    cost: 2800,
    maxQuantity: 1,
    skillUnlockWeaponId: 'minimax_conch_pulse',
    requiredAccountLevel: 2,
  },
  {
    id: 'skill_doubao_star',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Doubao 豆包彈跳星',
      en: 'Skill Unlock: Doubao Bouncing Star',
      ja: '秘技解放：Doubao 豆包バウンススター',
    },
    description: {
      'zh-TW': '永久解鎖 Doubao 致敬武裝「豆包彈跳星」加入戰場抽牌庫，拋出往復高速切割的粉金星輪！',
      en: 'Permanently unlocks Doubao tribute weapon "Doubao Bouncing Star" in battle drafts with built-in ULTRA access!',
      ja: 'Doubao オマージュ武装「豆包バウンススター」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 往復迴旋星輪 · 含 ULTRA',
      en: 'Unlocks Weapon · Return Star-Wheel · Incl. ULTRA',
      ja: '新武器解放・往復星輪・ULTRA対応',
    },
    icon: '⭐',
    accentColor: '#f472b6',
    cost: 3000,
    maxQuantity: 1,
    skillUnlockWeaponId: 'doubao_bounce_star',
    requiredAccountLevel: 2,
  },
  {
    id: 'skill_perplexity_arrow',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Perplexity 檢索鎖定箭',
      en: 'Skill Unlock: Perplexity Seeker Arrow',
      ja: '秘技解放：Perplexity 検索ロックオン矢',
    },
    description: {
      'zh-TW': '永久解鎖 Perplexity 致敬武裝「檢索鎖定箭」加入戰場抽牌庫，極速鎖定強敵貫穿狙殺！',
      en: 'Permanently unlocks Perplexity tribute weapon "Perplexity Seeker Arrow" in battle drafts with built-in ULTRA access!',
      ja: 'Perplexity オマージュ武装「検索ロックオン矢」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 精準鎖敵貫穿箭 · 含 ULTRA',
      en: 'Unlocks Weapon · Priority Piercer · Incl. ULTRA',
      ja: '新武器解放・精密追尾貫通矢・ULTRA対応',
    },
    icon: '🏹',
    accentColor: '#2dd4bf',
    cost: 3200,
    maxQuantity: 1,
    skillUnlockWeaponId: 'perplexity_seeker_arrow',
    requiredAccountLevel: 3,
  },
  {
    id: 'skill_midjourney_brush',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Midjourney 幻光畫筆',
      en: 'Skill Unlock: Midjourney Prism Brush',
      ja: '秘技解放：Midjourney 幻光プリズム筆',
    },
    description: {
      'zh-TW': '永久解鎖 Midjourney 致敬武裝「幻光畫筆」加入戰場抽牌庫，揮灑極彩光束橫掃全場！',
      en: 'Permanently unlocks Midjourney tribute weapon "Midjourney Prism Brush" in battle drafts with built-in ULTRA access!',
      ja: 'Midjourney オマージュ武装「幻光プリズム筆」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 極彩穿透光束 · 含 ULTRA',
      en: 'Unlocks Weapon · Prismatic Beam · Incl. ULTRA',
      ja: '新武器解放・極彩貫通ビーム・ULTRA対応',
    },
    icon: '🖌',
    accentColor: '#f59e0b',
    cost: 3500,
    maxQuantity: 1,
    skillUnlockWeaponId: 'midjourney_prism_brush',
    requiredAccountLevel: 3,
  },
  {
    id: 'skill_sora_film',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Sora 膠捲時空斬',
      en: 'Skill Unlock: Sora Chrono Film Slash',
      ja: '秘技解放：Sora 時空フィルム斬',
    },
    description: {
      'zh-TW': '永久解鎖 Sora 致敬武裝「膠捲時空斬」加入戰場抽牌庫，自高空降下燃燒時空影格星隕！',
      en: 'Permanently unlocks Sora tribute weapon "Sora Chrono Film Slash" in battle drafts with built-in ULTRA access!',
      ja: 'Sora オマージュ武装「時空フィルム斬」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 時空膠捲火隕 · 含 ULTRA',
      en: 'Unlocks Weapon · Chrono Reel Rain · Incl. ULTRA',
      ja: '新武器解放・時空フィルム流星・ULTRA対応',
    },
    icon: '🎞',
    accentColor: '#fb923c',
    cost: 3800,
    maxQuantity: 1,
    skillUnlockWeaponId: 'sora_film_slash',
    requiredAccountLevel: 3,
  },
  {
    id: 'skill_cursor_blade',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Cursor 游標斬擊',
      en: 'Skill Unlock: Cursor Blade Strike',
      ja: '秘技解放：Cursor カーソル斬撃',
    },
    description: {
      'zh-TW': '永久解鎖 Cursor 致敬武裝「游標斬擊」加入戰場抽牌庫，多游標瞬時鎖定並降下青光電漿斬！',
      en: 'Permanently unlocks Cursor tribute weapon "Cursor Blade Strike" in battle drafts with built-in ULTRA access!',
      ja: 'Cursor オマージュ武装「カーソル斬撃」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 多游標電漿斬 · 含 ULTRA',
      en: 'Unlocks Weapon · Multi-Cursor Plasma · Incl. ULTRA',
      ja: '新武器解放・多カーソル電漿斬・ULTRA対応',
    },
    icon: '⚡',
    accentColor: '#22d3ee',
    cost: 4000,
    maxQuantity: 1,
    skillUnlockWeaponId: 'cursor_blade_strike',
    requiredAccountLevel: 4,
  },
  {
    id: 'skill_mistral_gale',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Mistral 疾風法環',
      en: 'Skill Unlock: Mistral Gale Ring',
      ja: '秘技解放：Mistral 疾風法環',
    },
    description: {
      'zh-TW': '永久解鎖 Mistral 致敬武裝「疾風法環」加入戰場抽牌庫，強力捲聚敵群並觸發烈風爆裂！',
      en: 'Permanently unlocks Mistral tribute weapon "Mistral Gale Ring" in battle drafts with built-in ULTRA access!',
      ja: 'Mistral オマージュ武装「疾風法環」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 緋橙烈風漩渦 · 含 ULTRA',
      en: 'Unlocks Weapon · Gale Vortex · Incl. ULTRA',
      ja: '新武器解放・緋橙烈風渦・ULTRA対応',
    },
    icon: '🌀',
    accentColor: '#fb7185',
    cost: 4200,
    maxQuantity: 1,
    skillUnlockWeaponId: 'mistral_gale_ring',
    requiredAccountLevel: 4,
  },
  {
    id: 'skill_copilot_drones',
    category: 'skill',
    name: {
      'zh-TW': '秘技解鎖：Copilot 翼刃無人機',
      en: 'Skill Unlock: Copilot Wing Drones',
      ja: '秘技解放：Copilot 翼刃ドローン',
    },
    description: {
      'zh-TW': '永久解鎖 Copilot 致敬武裝「翼刃無人機」加入戰場抽牌庫，自律護盾格擋並齊射連鎖雷網！',
      en: 'Permanently unlocks Copilot tribute weapon "Copilot Wing Drones" in battle drafts with built-in ULTRA access!',
      ja: 'Copilot オマージュ武装「翼刃ドローン」を戦闘抽選プールへ永久追加（ULTRA進化資格込み）！',
    },
    effectLabel: {
      'zh-TW': '解鎖新武器 · 自律護航連鎖雷 · 含 ULTRA',
      en: 'Unlocks Weapon · Escort Shield Chain · Incl. ULTRA',
      ja: '新武器解放・自律護衛連鎖雷・ULTRA対応',
    },
    icon: '✈',
    accentColor: '#34d399',
    cost: 4500,
    maxQuantity: 1,
    skillUnlockWeaponId: 'copilot_wing_drones',
    requiredAccountLevel: 4,
  },

  // ----------------------------------------- 8 Dual-ULTRA Fusion Recipes
  {
    id: 'fusion_recipe_astral_sovereign',
    category: 'fusion',
    name: {
      'zh-TW': '雙ULTRA 融合秘典：星冕真龍霸域',
      en: 'Dual-ULTRA Fusion: Astral Sovereign Dominion',
      ja: '双ULTRA融合秘典：星冠真龍の覇域',
    },
    description: {
      'zh-TW': '解鎖【雙星軌輪 ULTRA】+【白龍弧光斬 ULTRA】終極融合！局內融為一體後爆發毀滅雙重連擊並空出 1 武器欄。',
      en: 'Unlocks Dual-ULTRA Fusion of Twin Star Orbit ULTRA + Dragon Arc Breath ULTRA! Merges both & frees 1 active weapon slot.',
      ja: '【双星軌輪 ULTRA】＋【白龍弧光斬 ULTRA】の究極融合を解放！合体して1武器枠を解放しつつ圧倒的火力を発揮。',
    },
    effectLabel: {
      'zh-TW': '雙星 ULTRA + 白龍 ULTRA → 空出 1 欄',
      en: 'Twin Star ULTRA + Dragon Arc ULTRA → Frees 1 Slot',
      ja: '双星 ULTRA＋白龍 ULTRA → 武器枠 +1 空き',
    },
    icon: '👑',
    accentColor: '#fb7185',
    cost: 6000,
    maxQuantity: 1,
    fusionUnlockId: 'fusion_astral_sovereign',
    requiredAccountLevel: 3,
  },
  {
    id: 'fusion_recipe_sanctuary_abyss',
    category: 'fusion',
    name: {
      'zh-TW': '雙ULTRA 融合秘典：聖淵潮光大聖堂',
      en: 'Dual-ULTRA Fusion: Cathedral of Abyssal Tides',
      ja: '双ULTRA融合秘典：聖淵潮光の大聖堂',
    },
    description: {
      'zh-TW': '解鎖【聖女輝光聖域 ULTRA】+【深淵潮汐貫流 ULTRA】終極融合！展開聖海領域並七向貫射巨浪，空出 1 武器欄。',
      en: 'Unlocks Dual-ULTRA Fusion of Saintess Sanctuary ULTRA + Abyssal Tidal Wave ULTRA! Merges both & frees 1 weapon slot.',
      ja: '【聖女輝光聖域 ULTRA】＋【深淵潮汐貫流 ULTRA】の究極融合を解放！聖海大聖堂を展開し武器枠を1つ解放。',
    },
    effectLabel: {
      'zh-TW': '聖域 ULTRA + 深淵 ULTRA → 空出 1 欄',
      en: 'Sanctuary ULTRA + Abyssal ULTRA → Frees 1 Slot',
      ja: '聖域 ULTRA＋深淵 ULTRA → 武器枠 +1 空き',
    },
    icon: '🌊',
    accentColor: '#f59e0b',
    cost: 6500,
    maxQuantity: 1,
    fusionUnlockId: 'fusion_sanctuary_abyss',
    requiredAccountLevel: 4,
  },
  {
    id: 'fusion_recipe_tempest_judgment',
    category: 'fusion',
    name: {
      'zh-TW': '雙ULTRA 融合秘典：天罰蝶火雷暴',
      en: 'Dual-ULTRA Fusion: Cataclysmic Tempest Judgment',
      ja: '双ULTRA融合秘典：天罰蝶火の雷嵐',
    },
    description: {
      'zh-TW': '解鎖【虛空天雷 ULTRA】+【金蝶星隕雨 ULTRA】終極融合！12 道滅世雷柱伴隨焚星蝶火齊降，空出 1 武器欄。',
      en: 'Unlocks Dual-ULTRA Fusion of Void Lightning ULTRA + Meteor Butterfly ULTRA! Apocalyptic thunder-meteor storm & frees 1 slot.',
      ja: '【虚空天雷 ULTRA】＋【金蝶流星雨 ULTRA】の究極融合を解放！滅世雷柱と蝶火流星を同時発動し武器枠を1つ解放。',
    },
    effectLabel: {
      'zh-TW': '天雷 ULTRA + 金蝶 ULTRA → 空出 1 欄',
      en: 'Lightning ULTRA + Meteor ULTRA → Frees 1 Slot',
      ja: '天雷 ULTRA＋金蝶 ULTRA → 武器枠 +1 空き',
    },
    icon: '⛈',
    accentColor: '#c084fc',
    cost: 7500,
    maxQuantity: 1,
    fusionUnlockId: 'fusion_tempest_judgment',
    requiredAccountLevel: 5,
  },
  {
    id: 'fusion_recipe_celestial_singularity',
    category: 'fusion',
    name: {
      'zh-TW': '雙ULTRA 融合秘典：極星奇點貫滅',
      en: 'Dual-ULTRA Fusion: Celestial Singularity Lance',
      ja: '双ULTRA融合秘典：極星特異点の貫滅',
    },
    description: {
      'zh-TW': '解鎖【天界貫星槍 ULTRA】+【重力奇點漩渦 ULTRA】終極融合！黑洞坍縮配超光速無限穿透星槍，空出 1 武器欄。',
      en: 'Unlocks Dual-ULTRA Fusion of Celestial Lance ULTRA + Gravity Singularity ULTRA! Black holes + hyper-lances & frees 1 slot.',
      ja: '【天界貫星槍 ULTRA】＋【重力特異点 ULTRA】の究極融合を解放！黒洞と極星槍を連動させ武器枠を1つ解放。',
    },
    effectLabel: {
      'zh-TW': '貫星槍 ULTRA + 奇點 ULTRA → 空出 1 欄',
      en: 'Lance ULTRA + Singularity ULTRA → Frees 1 Slot',
      ja: '星槍 ULTRA＋特異点 ULTRA → 武器枠 +1 空き',
    },
    icon: '☄',
    accentColor: '#fbbf24',
    cost: 8000,
    maxQuantity: 1,
    fusionUnlockId: 'fusion_celestial_singularity',
    requiredAccountLevel: 5,
  },
  {
    id: 'fusion_recipe_prism_eclipse',
    category: 'fusion',
    name: {
      'zh-TW': '雙ULTRA 融合秘典：永凍月蝕結界',
      en: 'Dual-ULTRA Fusion: Prism Lunar Eclipse',
      ja: '双ULTRA融合秘典：永凍月蝕の結界',
    },
    description: {
      'zh-TW': '解鎖【極霜冰環 ULTRA】+【Kimi 月神長文結界 ULTRA】終極融合！全圖月蝕絕對零度冰爆並空出 1 武器欄。',
      en: 'Unlocks Dual-ULTRA Fusion of Frost Nova ULTRA + Kimi Lunar Domain ULTRA! Screen-wide glacial eclipse & frees 1 slot.',
      ja: '【極霜氷環 ULTRA】＋【Kimi 月神結界 ULTRA】の究極融合を解放！全画面月蝕氷獄を展開し武器枠を1つ解放。',
    },
    effectLabel: {
      'zh-TW': '極霜 ULTRA + Kimi 月神 ULTRA → 空出 1 欄',
      en: 'Frost Nova ULTRA + Kimi ULTRA → Frees 1 Slot',
      ja: '極霜 ULTRA＋Kimi ULTRA → 武器枠 +1 空き',
    },
    icon: '🌒',
    accentColor: '#7dd3fc',
    cost: 9000,
    maxQuantity: 1,
    fusionUnlockId: 'fusion_prism_eclipse',
    requiredAccountLevel: 6,
  },
  {
    id: 'fusion_recipe_neural_overdrive',
    category: 'fusion',
    name: {
      'zh-TW': '雙ULTRA 融合秘典：深思千問超算陣',
      en: 'Dual-ULTRA Fusion: Neural Overdrive Matrix',
      ja: '双ULTRA融合秘典：深思千問オーバークロック陣',
    },
    description: {
      'zh-TW': '解鎖【DeepSeek 鯨靈思考鏈 ULTRA】+【Qwen 千問星矩陣 ULTRA】終極融合！深藍推理雷網配超算星核並空出 1 欄。',
      en: 'Unlocks Dual-ULTRA Fusion of DeepSeek CoT ULTRA + Qwen Star Matrix ULTRA! Reasoning surges + tensor salvos & frees 1 slot.',
      ja: '【DeepSeek 鯨霊思考鏈 ULTRA】＋【Qwen 千問星矩陣 ULTRA】の究極融合を解放！超算雷網を発動し武器枠を1つ解放。',
    },
    effectLabel: {
      'zh-TW': 'DeepSeek ULTRA + Qwen ULTRA → 空出 1 欄',
      en: 'DeepSeek ULTRA + Qwen ULTRA → Frees 1 Slot',
      ja: 'DeepSeek ULTRA＋Qwen ULTRA → 武器枠 +1 空き',
    },
    icon: '🧠',
    accentColor: '#38bdf8',
    cost: 9500,
    maxQuantity: 1,
    fusionUnlockId: 'fusion_neural_overdrive',
    requiredAccountLevel: 7,
  },
  {
    id: 'fusion_recipe_phantom_cinema',
    category: 'fusion',
    name: {
      'zh-TW': '雙ULTRA 融合秘典：哥德幻影時空劇場',
      en: 'Dual-ULTRA Fusion: Phantom Gothic Cinema',
      ja: '双ULTRA融合秘典：ゴシック幻影時空劇場',
    },
    description: {
      'zh-TW': '解鎖【Grok 哥德暗影鞭 ULTRA】+【Sora 膠捲時空斬 ULTRA】終極融合！黑薔薇魔鞭與時空火隕雙重收割並空出 1 欄。',
      en: 'Unlocks Dual-ULTRA Fusion of Grok Gothic Whip ULTRA + Sora Film Slash ULTRA! Velvet lashes + film meteors & frees 1 slot.',
      ja: '【Grok 暗影鞭 ULTRA】＋【Sora 時空斬 ULTRA】の究極融合を解放！黒薔薇魔鞭と時空流星を同時解放し武器枠を1つ解放。',
    },
    effectLabel: {
      'zh-TW': 'Grok ULTRA + Sora ULTRA → 空出 1 欄',
      en: 'Grok ULTRA + Sora ULTRA → Frees 1 Slot',
      ja: 'Grok ULTRA＋Sora ULTRA → 武器枠 +1 空き',
    },
    icon: '🎭',
    accentColor: '#e11d48',
    cost: 10500,
    maxQuantity: 1,
    fusionUnlockId: 'fusion_phantom_cinema',
    requiredAccountLevel: 8,
  },
  {
    id: 'fusion_recipe_omni_architect',
    category: 'fusion',
    name: {
      'zh-TW': '雙ULTRA 融合秘典：全知架構機翼斬',
      en: 'Dual-ULTRA Fusion: Omni-Architect Wing Array',
      ja: '双ULTRA融合秘典：全知アーキテクト翼刃陣',
    },
    description: {
      'zh-TW': '解鎖【Cursor 游標斬擊 ULTRA】+【Copilot 翼刃無人機 ULTRA】終極融合！量子游標電漿與自律雷翼艦隊並空出 1 欄。',
      en: 'Unlocks Dual-ULTRA Fusion of Cursor Blade ULTRA + Copilot Drones ULTRA! Quantum strikes + drone thunder fleet & frees 1 slot.',
      ja: '【Cursor 游標斬 ULTRA】＋【Copilot 無人機 ULTRA】の究極融合を解放！量子斬と自律雷翼艦隊を展開し武器枠を1つ解放。',
    },
    effectLabel: {
      'zh-TW': 'Cursor ULTRA + Copilot ULTRA → 空出 1 欄',
      en: 'Cursor ULTRA + Copilot ULTRA → Frees 1 Slot',
      ja: 'Cursor ULTRA＋Copilot ULTRA → 武器枠 +1 空き',
    },
    icon: '🛸',
    accentColor: '#06b6d4',
    cost: 12000,
    maxQuantity: 1,
    fusionUnlockId: 'fusion_omni_architect',
    requiredAccountLevel: 9,
  },

  // ------------------------------------------------------------- Consumables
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
    cost: 240,
    maxQuantity: 5,
    requiredAccountLevel: 1,
  },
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
    cost: 320,
    maxQuantity: 5,
    requiredAccountLevel: 2,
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
    cost: 420,
    maxQuantity: 5,
    requiredAccountLevel: 3,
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
    cost: 1800,
    maxQuantity: 1,
    requiredAccountLevel: 6,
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

export function getShopItemRank(
  shop: ShopSaveState | undefined,
  itemId: ShopItemId,
): number {
  if (!shop) return 0;
  const def = SHOP_ITEM_MAP[itemId];
  if (def?.category === 'consumable') {
    const qty = Math.max(0, Math.floor(shop.consumables?.[itemId] ?? 0));
    return Math.min(def.maxQuantity, qty);
  }
  const rawRank = shop.ranks?.[itemId];
  const resolved =
    typeof rawRank === 'number' && Number.isFinite(rawRank) && rawRank > 0
      ? Math.floor(rawRank)
      : shop.owned?.includes(itemId)
        ? 1
        : 0;
  return def ? Math.min(def.maxQuantity, resolved) : resolved;
}

export function getShopItemCost(def: ShopItemDef, currentRank: number): number {
  return def.cost + (def.costStep ?? 0) * Math.max(0, Math.floor(currentRank));
}

export function getUnlockedGameSpeeds(shop?: ShopSaveState): GameSpeedMultiplier[] {
  const rank = getShopItemRank(shop, 'relic_chrono_hourglass');
  const count = Math.min(GAME_SPEED_TIERS.length, Math.max(1, rank + 1));
  return GAME_SPEED_TIERS.slice(0, count);
}

export function getDefaultShopState(): ShopSaveState {
  return {
    owned: [],
    enabled: [],
    consumables: {},
    ranks: {},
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
  const permanentIds = new Set<ShopItemId>([
    ...(shop.owned ?? []),
    ...(Object.keys(shop.ranks ?? {}) as ShopItemId[]),
  ]);
  for (const id of permanentIds) {
    if (counted.has(id)) continue;
    const def = SHOP_ITEM_MAP[id];
    if (def && def.category !== 'consumable') {
      counted.add(id);
      const rank = getShopItemRank(shop, id);
      for (let r = 0; r < rank; r += 1) {
        total += getShopItemCost(def, r);
      }
    }
  }
  for (const [rawId, qty] of Object.entries(shop.consumables ?? {})) {
    const def = SHOP_ITEM_MAP[rawId as ShopItemId];
    if (def && def.category === 'consumable' && typeof qty === 'number' && qty > 0) {
      total += def.cost * Math.min(def.maxQuantity, Math.floor(qty));
    }
  }
  return total;
}

/**
 * Aggregates all active run bonuses from owned Relics, Armory Masteries,
 * ULTRA Blueprints, armed Consumables (with stock > 0), and enabled Challenge Modifiers.
 */
export function computeShopBonuses(shop?: ShopSaveState): ShopBonuses {
  const bonuses: ShopBonuses = {
    startingXpBonus: 0,
    critChanceBonus: 0,
    startAtLevel2: false,
    propDropMul: 1,
    startingGoldBonus: 0,
    extraRerolls: 0,
    extraHolds: 0,
    gearRarityLuck: 0,
    unlockedSpeeds: [1],
    maxGameSpeed: 1,
    weaponMastery: {},
    unlockedUltras: new Set<WeaponId>(),
    unlockedSkills: new Set<WeaponId>(),
    unlockedFusions: new Set<FusionId>(),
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
  bonuses.extraRerolls += getShopItemRank(shop, 'relic_fate_dice');
  bonuses.extraHolds += getShopItemRank(shop, 'relic_temporal_bookmark');
  bonuses.gearRarityLuck += +(getShopItemRank(shop, 'relic_fortune_lens') * 0.15).toFixed(4);
  const unlockedSpeeds = getUnlockedGameSpeeds(shop);
  bonuses.unlockedSpeeds = unlockedSpeeds;
  bonuses.maxGameSpeed = unlockedSpeeds[unlockedSpeeds.length - 1] ?? 1;

  // Permanent Armory Masteries (+20% Might), ULTRA Blueprints, AI-Girl Skills & Dual-ULTRA Fusions
  for (const item of SHOP_ITEMS) {
    if (!owned.has(item.id)) continue;
    if (item.category === 'armory' && item.weaponMasteryId) {
      bonuses.weaponMastery[item.weaponMasteryId] =
        (bonuses.weaponMastery[item.weaponMasteryId] ?? 0) + 0.2;
    } else if (item.category === 'ultra' && item.ultraWeaponId) {
      bonuses.unlockedUltras.add(item.ultraWeaponId);
    } else if (item.category === 'skill' && item.skillUnlockWeaponId) {
      bonuses.unlockedSkills.add(item.skillUnlockWeaponId);
      // Shop-unlocked AI-Girl weapons include built-in ULTRA access without a separate ultra_* blueprint.
      bonuses.unlockedUltras.add(item.skillUnlockWeaponId);
    } else if (item.category === 'fusion' && item.fusionUnlockId) {
      bonuses.unlockedFusions.add(item.fusionUnlockId);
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
