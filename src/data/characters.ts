import type { CharacterDef, CharacterId } from '../types/game';

/**
 * Cyber Pantheon Playable Roster Registry.
 *
 * Adding a new Cyber Pantheon character requires only 2 steps:
 * 1. Drop `public/sprites/<id>-portrait.webp` and `public/sprites/<id>-chibi.webp`.
 * 2. Append a new `CharacterDef` entry to `CHARACTER_REGISTRY` below with its
 *    `id`, `order`, `faction`, localized text, `startingWeapon`, `palette`, and `stats`.
 *
 * No UI, engine, or save-system code needs to be modified.
 */
export const CHARACTER_REGISTRY: CharacterDef[] = [
  {
    id: 'gemini',
    order: 1,
    faction: 'us-ai',
    name: {
      'zh-TW': 'Gemini (哈基米)',
      en: 'Gemini',
      ja: 'ジェミニ (ハジミ)',
    },
    epithet: {
      'zh-TW': '星輝雙瞳・疾光貓娘',
      en: 'Starlight Agile Catgirl',
      ja: '星輝の双瞳・疾光の猫娘',
    },
    description: {
      'zh-TW':
        '頭頂懸浮著香檳金星冕、擁有一粉一金異色瞳的星界少女。以全場最輕盈的步伐穿梭敵陣，讓星軌光輪與追蹤星矢交織出致命彈幕。',
      en: 'Crowned by a floating champagne-gold starry tiara with heterochromatic rose-pink and amber-gold eyes. She dances effortlessly through swarms while orbiting starlight blades and twin bolts shred every flank.',
      ja: '宙に浮かぶシャンパンゴールドの星冠と、薔薇色と琥珀色のオッドアイを持つ星界の少女。最速のステップで敵陣を駆け抜け、星軌オーブと追尾星矢で弾幕を織り上げる。',
    },
    passiveTitle: {
      'zh-TW': '星輝敏捷',
      en: 'Starlight Agility',
      ja: 'スターライト・アジリティ',
    },
    passiveDesc: {
      'zh-TW': '移動速度 +12%，所有武器投射物數量 +1。',
      en: '+12% Move Speed & +1 Star Projectile across all weapons.',
      ja: '移動速度 +12%、全武器の弾数 +1。',
    },
    startingWeapon: 'twin_star_orbit',
    palette: {
      primary: '#4FACFE',
      secondary: '#8B5CF6',
      accent: '#FB7299',
      glow: '#FBBF24',
    },
    sprites: {
      portrait: 'sprites/gemini-portrait.webp',
      chibi: 'sprites/gemini-chibi.webp',
    },
    stats: {
      maxHp: 100,
      moveSpeed: 215,
      might: 1.0,
      armor: 0,
      cooldownMul: 0.96,
      areaMul: 1.0,
      pickupRadius: 115,
      hpRegen: 0.3,
      projectileBonus: 1,
    },
    unlockCost: 0,
    tags: ['agile', 'projectile', 'starlight'],
  },
  {
    id: 'chatgpt',
    order: 2,
    faction: 'us-ai',
    name: {
      'zh-TW': 'ChatGPT (龍娘)',
      en: 'ChatGPT',
      ja: 'ChatGPT (龍娘)',
    },
    epithet: {
      'zh-TW': '銀角白翼・太古龍姬',
      en: 'White Dragon Big Sister',
      ja: '銀角白翼・太古の龍姫',
    },
    description: {
      'zh-TW':
        '展開純白龍翼與銀環龍角的優雅御姐。憑藉壓倒性的龍威與寬廣斬擊範圍，每一道弧光吐息都能將整片來襲的異變潮瞬間蒸發。',
      en: 'A regal elder sister bearing pure white dragon wings and silver-ringed horns. Her overwhelming draconic might cleaves through entire waves with sweeping crescent arcs and piercing azure breath.',
      ja: '純白の龍翼と銀環の角を宿す気高きお姉さん。圧倒的な龍威と広大な攻撃範囲を誇り、一閃の弧光ブレスで迫りくる大群を一掃する。',
    },
    passiveTitle: {
      'zh-TW': '龍威霸體',
      en: 'Draconic Might',
      ja: 'ドラゴニック・マイト',
    },
    passiveDesc: {
      'zh-TW': '攻擊威力 +25%，攻擊範圍 +15%。',
      en: '+25% Might & +15% Area on all attacks.',
      ja: '攻撃威力 +25%、攻撃範囲 +15%。',
    },
    startingWeapon: 'dragon_arc_breath',
    palette: {
      primary: '#FFFFFF',
      secondary: '#E8E6F5',
      accent: '#B8AED8',
      glow: '#93C5FD',
    },
    sprites: {
      portrait: 'sprites/chatgpt-portrait.webp',
      chibi: 'sprites/chatgpt-chibi.webp',
    },
    stats: {
      maxHp: 125,
      moveSpeed: 192,
      might: 1.25,
      armor: 2,
      cooldownMul: 1.0,
      areaMul: 1.15,
      pickupRadius: 110,
      hpRegen: 0.5,
      projectileBonus: 0,
    },
    unlockCost: 0,
    tags: ['power', 'cleave', 'dragon'],
  },
  {
    id: 'claude',
    order: 3,
    faction: 'us-ai',
    name: {
      'zh-TW': 'Claude (小克)',
      en: 'Claude',
      ja: 'クロード (小克)',
    },
    epithet: {
      'zh-TW': '向日聖紗・秩序聖女',
      en: 'Saintess Scholar',
      ja: '向日葵の聖紗・秩序の聖女',
    },
    description: {
      'zh-TW':
        '身披金紋象牙聖紗的溫柔學者聖女。以無懈可擊的防禦、持續生命再生與神聖結界穩定推進戰局，是長期生存與無盡裂隙最可靠的核心。',
      en: 'A poised scholar saintess draped in a gold-laced ivory veil. Unyielding armor, steady vitality regeneration, and rapid sacred cooldowns turn her sanctuary aura into an unbreakable bastion.',
      ja: '金糸の象牙聖紗を纏う穏やかな学者聖女。盤石の防御と持続回復、そして高速回転する聖域結界により、過酷な長期戦でも揺るがぬ安定感を誇る。',
    },
    passiveTitle: {
      'zh-TW': '聖域律法',
      en: 'Sanctuary Discipline',
      ja: 'サンクチュアリ規律',
    },
    passiveDesc: {
      'zh-TW': '武器冷卻縮減 15%，每秒恢復 +1.5 生命。',
      en: '-15% Cooldown & +1.5 HP/s continuous Regeneration.',
      ja: 'クールダウン -15%、毎秒 HP +1.5 持続回復。',
    },
    startingWeapon: 'saintess_sanctuary',
    palette: {
      primary: '#C2410C',
      secondary: '#EA580C',
      accent: '#FAF5EF',
      glow: '#F59E0B',
    },
    sprites: {
      portrait: 'sprites/claude-portrait.webp',
      chibi: 'sprites/claude-chibi.webp',
    },
    stats: {
      maxHp: 140,
      moveSpeed: 186,
      might: 1.0,
      armor: 4,
      cooldownMul: 0.85,
      areaMul: 1.05,
      pickupRadius: 115,
      hpRegen: 1.5,
      projectileBonus: 0,
    },
    unlockCost: 0,
    tags: ['sustain', 'cooldown', 'tank'],
  },
  {
    id: 'deepseek',
    order: 4,
    faction: 'cn-ai',
    name: {
      'zh-TW': 'DeepSeek (鯨魚娘)',
      en: 'DeepSeek',
      ja: 'DeepSeek (クジラ娘)',
    },
    epithet: {
      'zh-TW': '蒼淵潮汐・深海女僕',
      en: 'Abyssal Whale Maid',
      ja: '蒼淵の潮汐・深海メイド',
    },
    description: {
      'zh-TW':
        '來自數據深海的蒼藍鯨魚女僕。擅長以巨幅擴張的深淵潮汐橫掃全圖，並憑藉強大磁力瞬間吞納滿地經驗晶石，讓等級滾雪球般飆升。',
      en: 'A serene abyssal whale maid risen from the deep data trench. She commands colossal sweeping hydro waves while her oceanic pull vacuums distant XP gems for explosive level scaling.',
      ja: 'データの深淵より現れた蒼海のクジラメイド。広大な深淵の潮汐で敵を押し流し、強力な磁力で遠方の経験値ジェムまで吸い上げて高速レベルアップを実現する。',
    },
    passiveTitle: {
      'zh-TW': '深淵潮汐',
      en: 'Abyssal Tide',
      ja: 'アビサル・タイド',
    },
    passiveDesc: {
      'zh-TW': '攻擊範圍 +28%，拾取磁力半徑 +45%。',
      en: '+28% Area & +45% Pickup Magnet Radius.',
      ja: '攻撃範囲 +28%、アイテム回収範囲 +45%。',
    },
    startingWeapon: 'abyssal_tidal_wave',
    palette: {
      primary: '#2E5FA8',
      secondary: '#5AA9E6',
      accent: '#1E2A4A',
      glow: '#38BDF8',
    },
    sprites: {
      portrait: 'sprites/deepseek-portrait.webp',
      chibi: 'sprites/deepseek-chibi.webp',
    },
    stats: {
      maxHp: 115,
      moveSpeed: 196,
      might: 1.08,
      armor: 1,
      cooldownMul: 0.95,
      areaMul: 1.28,
      pickupRadius: 155,
      hpRegen: 0.4,
      projectileBonus: 0,
    },
    unlockCost: 0,
    tags: ['aoe', 'magnet', 'abyss'],
  },
];

export function getCharacterById(id: CharacterId): CharacterDef {
  return (
    CHARACTER_REGISTRY.find((character) => character.id === id) ??
    CHARACTER_REGISTRY[0]
  );
}

export function getAllCharacters(): CharacterDef[] {
  return [...CHARACTER_REGISTRY].sort((a, b) => a.order - b.order);
}
