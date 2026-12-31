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
    ultimate: {
      id: 'twin_star_supernova',
      name: {
        'zh-TW': '雙星超新星',
        en: 'Twin-Star Supernova',
        ja: 'ツインスター・スーパーノヴァ',
      },
      description: {
        'zh-TW':
          '引爆星輝粉金超新星衝擊波重創並擊退周遭敵潮，同時齊射追蹤星矢並進入 8 秒【星光超頻】（攻速 +45%、全武器彈數 +2）。',
        en: 'Detonates a massive starry rose-gold supernova shockwave with homing star salvos, then grants 8s of Starlight Overdrive (+45% attack speed & +2 projectiles).',
        ja: '星輝の薔薇金スーパーノヴァ衝撃波と追尾星矢を一斉炸裂させ、8秒間【スターライト・オーバードライブ】（攻撃速度 +45%・全弾数 +2）へ突入する。',
      },
      icon: '✦',
      color: '#FB7299',
      accentColor: '#FBBF24',
      cooldownSec: 40,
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
    ultimate: {
      id: 'white_dragon_judgment',
      name: {
        'zh-TW': '白龍審判・蒼穹裁決',
        en: "White Dragon's Judgment",
        ja: '白竜の審判',
      },
      description: {
        'zh-TW':
          '橫掃蒼穹的純白龍威裁決光束與 360° 龍翼風暴，猛烈擊退並焚燒周遭敵潮，同時向八方釋放無限穿透龍息波！',
        en: 'Unleashes a sweeping draconic judgment beam & 360° wing-storm that blasts back and incinerates swarms while firing 8 radial piercing dragon waves.',
        ja: '蒼穹を切り裂く白龍の裁決光線と360°龍翼暴風を放ち、周囲の敵潮を吹き飛ばして焼き払い、8方向へ貫通龍息波を放射する。',
      },
      icon: '❖',
      color: '#E8E6F5',
      accentColor: '#93C5FD',
      cooldownSec: 45,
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
    ultimate: {
      id: 'sacred_codex_sanctuary',
      name: {
        'zh-TW': '聖典輝光聖域',
        en: 'Sacred Codex Sanctuary',
        ja: '聖典サンクチュアリ',
      },
      description: {
        'zh-TW':
          '展開金色星芒大聖堂聖域，即時回復 40% 最大生命並賦予 4.5 秒無敵庇護，同時降下神聖天罰重創、緩速並感電周遭敵群。',
        en: 'Restores 40% Max HP and grants 4.5s of invulnerability while calling down a golden starburst cathedral smite that slows and shocks nearby foes.',
        ja: '黄金星芒の大聖堂聖域を展開し、最大HPの40%を即時回復＋4.5秒間無敵化しつつ、周囲の敵へ神聖天罰と減速・感電を叩き込む。',
      },
      icon: '☀',
      color: '#EA580C',
      accentColor: '#FDE68A',
      cooldownSec: 35,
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
    ultimate: {
      id: 'abyssal_singularity',
      name: {
        'zh-TW': '深淵奇點・歸墟吞噬',
        en: 'Abyssal Singularity',
        ja: '深淵シンギュラリティ',
      },
      description: {
        'zh-TW':
          '於戰場召喚巨型量子深海黑洞，持續將周遭敵潮強行吸聚並冰蝕重創，於奇點坍縮時引爆毀滅性延遲內爆！',
        en: 'Manifests a colossal quantum black hole that relentlessly drags nearby swarms inward with freezing abyssal ticks before a devastating delayed implosion!',
        ja: '戦場に巨大な量子深海ブラックホールを召喚し、周囲の敵を容赦なく引きずり込んで氷蝕した後、崩壊時に壊滅的な遅延内爆を引き起こす！',
      },
      icon: '◉',
      color: '#38BDF8',
      accentColor: '#A855F7',
      cooldownSec: 50,
    },
    unlockCost: 0,
    tags: ['aoe', 'magnet', 'abyss'],
  },
  {
    id: 'grok',
    order: 5,
    faction: 'us-ai',
    name: {
      'zh-TW': 'Grok (哥德暗影)',
      en: 'Grok',
      ja: 'グロック (ゴシック)',
    },
    epithet: {
      'zh-TW': '金髮雙馬尾・暗夜毒舌姬',
      en: 'Gothic Twin-Tail Rebel',
      ja: '金髪ツインテ・闇夜の毒舌姫',
    },
    description: {
      'zh-TW':
        '身著黑絲絨蕾絲哥德洋裝與不對稱網襪的叛逆毒舌少女。揮舞高暴擊哥德暗影鞭高速鞭笞敵潮，以壓倒性的爆發收割全場！',
      en: 'A sharp-tongued gothic twin-tail rebel clad in black velvet lace and asymmetric fishnets. Her razor-fast shadow whips shred swarms with relentless critical strikes.',
      ja: '黒ベルベットのゴシックドレスを纏う毒舌ツインテ少女。高速の闇影ムチで敵の群れを容赦なく切り裂くクリティカル特化型。',
    },
    passiveTitle: {
      'zh-TW': '暗影叛逆',
      en: 'Unfiltered Edge',
      ja: 'アンフィルタード・エッジ',
    },
    passiveDesc: {
      'zh-TW': '攻擊威力 +18%，武器冷卻縮減 10%，移動速度 +8%。',
      en: '+18% Might, -10% Cooldown & +8% Move Speed.',
      ja: '攻撃威力 +18%、クールダウン -10%、移動速度 +8%。',
    },
    startingWeapon: 'grok_gothic_whip',
    palette: {
      primary: '#A855F7',
      secondary: '#1E1B2E',
      accent: '#F43F5E',
      glow: '#FACC15',
    },
    sprites: {
      portrait: 'sprites/grok-portrait.webp',
      chibi: 'sprites/grok-portrait.webp',
    },
    stats: {
      maxHp: 108,
      moveSpeed: 212,
      might: 1.18,
      armor: 1,
      cooldownMul: 0.9,
      areaMul: 1.08,
      pickupRadius: 118,
      hpRegen: 0.35,
      projectileBonus: 0,
    },
    ultimate: {
      id: 'gothic_phantom_eclipse',
      name: {
        'zh-TW': '暗夜幻影日蝕',
        en: 'Gothic Phantom Eclipse',
        ja: 'ゴシック・ファントムエクリプス',
      },
      description: {
        'zh-TW':
          '釋放猩紅暗紫荊棘影域瞬間斬殺範圍內敵群，附加灼燒重創並進入 7 秒【暗影超頻】（攻速大幅提升）！',
        en: 'Unleashes a crimson-violet eclipse lash that shreds all nearby foes with guaranteed crits, inflicts burn, and triggers 7s of Shadow Overdrive!',
        ja: '深紅と漆黒の日蝕斬撃で周囲の敵を確定会心で薙ぎ払い、7秒間【シャドウ・オーバードライブ】へ突入する！',
      },
      icon: '🥀',
      color: '#A855F7',
      accentColor: '#F43F5E',
      cooldownSec: 38,
    },
    unlockCost: 0,
    tags: ['crit', 'burst', 'gothic'],
  },
  {
    id: 'kimi',
    order: 6,
    faction: 'cn-ai',
    name: {
      'zh-TW': 'Kimi (月神長文)',
      en: 'Kimi',
      ja: 'Kimi (月神の長文姫)',
    },
    epithet: {
      'zh-TW': '銀月星環・萬卷星姬',
      en: 'Lunar Long-Context Oracle',
      ja: '銀月星環・万巻の星姫',
    },
    description: {
      'zh-TW':
        '掌管百萬字長文星卷的月之少女。能展開遼闊的月神長文結界持續鎮壓敵軍，並藉由超廣域磁場與冷卻優勢主宰全圖節奏。',
      en: 'Keeper of million-token lunar scrolls. She expands serene moonlight domains that continuously suppress swarms while her wide reach controls the entire arena.',
      ja: '百万トークンの月光巻物を操る銀月の少女。広大な月神結界で敵を制圧し、優れた範囲と回転率で戦場全体を支配する。',
    },
    passiveTitle: {
      'zh-TW': '百萬長文記憶',
      en: 'Long-Context Memory',
      ja: 'ロングコンテキスト記憶',
    },
    passiveDesc: {
      'zh-TW': '攻擊範圍 +22%，武器冷卻縮減 12%，拾取半徑 +30%。',
      en: '+22% Area, -12% Cooldown & +30% Pickup Radius.',
      ja: '攻撃範囲 +22%、クールダウン -12%、回収範囲 +30%。',
    },
    startingWeapon: 'kimi_moon_domain',
    palette: {
      primary: '#38BDF8',
      secondary: '#6366F1',
      accent: '#E0F2FE',
      glow: '#7DD3FC',
    },
    sprites: {
      portrait: 'sprites/kimi-portrait.webp',
      chibi: 'sprites/kimi-portrait.webp',
    },
    stats: {
      maxHp: 118,
      moveSpeed: 198,
      might: 1.05,
      armor: 2,
      cooldownMul: 0.88,
      areaMul: 1.22,
      pickupRadius: 145,
      hpRegen: 0.7,
      projectileBonus: 0,
    },
    ultimate: {
      id: 'lunar_context_cataclysm',
      name: {
        'zh-TW': '月穹萬卷天墜',
        en: 'Lunar Context Cataclysm',
        ja: '月穹万巻・星降りの儀',
      },
      description: {
        'zh-TW':
          '召喚銀月法陣凍結並緩速全場來敵，降下 10 道月華光柱轟擊並清除周遭敵方彈幕！',
        en: 'Manifests a vast silver-moon sigil that freezes and slows nearby foes while firing 10 lunar bolts and erasing enemy bullets!',
        ja: '銀月陣を展開して周囲の敵を凍結・減速させ、10条の月華光弾を放ちつつ敵弾幕を消去する！',
      },
      icon: '🌙',
      color: '#38BDF8',
      accentColor: '#E0F2FE',
      cooldownSec: 40,
    },
    unlockCost: 0,
    tags: ['domain', 'control', 'lunar'],
  },
  {
    id: 'qwen',
    order: 7,
    faction: 'cn-ai',
    name: {
      'zh-TW': 'Qwen (千問星陣)',
      en: 'Qwen',
      ja: 'Qwen (千問スター陣)',
    },
    epithet: {
      'zh-TW': '紫晶星盤・全能星算師',
      en: 'Omni-Matrix Star Tactician',
      ja: '紫晶星盤・万能星算師',
    },
    description: {
      'zh-TW':
        '駕馭紫金幾何星矩陣的均衡天才術師。以多道精準折躍的星陣光束覆蓋八方死角，各項屬性全面優秀且投射物火力密集。',
      en: 'A balanced prodigy wielding geometric indigo-violet star matrices. Her interlocking astral beams lock down every angle with dense projectile volleys.',
      ja: '紫金の幾何学星陣を操る万能戦術師。全方位をカバーする星陣光線と豊富な投射物で、隙のない火力網を築き上げる。',
    },
    passiveTitle: {
      'zh-TW': '千問矩陣演算',
      en: 'Matrix Convergence',
      ja: 'マトリクス演算',
    },
    passiveDesc: {
      'zh-TW': '所有武器投射物 +1，攻擊威力 +14%，護甲 +2。',
      en: '+1 Projectile across all weapons, +14% Might & +2 Armor.',
      ja: '全武器の弾数 +1、攻撃威力 +14%、防御 +2。',
    },
    startingWeapon: 'qwen_star_matrix',
    palette: {
      primary: '#6366F1',
      secondary: '#8B5CF6',
      accent: '#C4B5FD',
      glow: '#818CF8',
    },
    sprites: {
      portrait: 'sprites/qwen-portrait.webp',
      chibi: 'sprites/qwen-portrait.webp',
    },
    stats: {
      maxHp: 120,
      moveSpeed: 202,
      might: 1.14,
      armor: 2,
      cooldownMul: 0.92,
      areaMul: 1.1,
      pickupRadius: 125,
      hpRegen: 0.5,
      projectileBonus: 1,
    },
    ultimate: {
      id: 'star_matrix_convergence',
      name: {
        'zh-TW': '千問星矩陣・萬象收束',
        en: 'Star Matrix Convergence',
        ja: '千問星陣・万象収束',
      },
      description: {
        'zh-TW':
          '展開十二芒紫金星盤對全場敵潮降下感電雷光轟擊，同時向 12 方向齊射高穿透星矩陣光矛！',
        en: 'Opens a 12-point indigo star matrix that shocks and blasts all nearby foes while firing 12 piercing astral lances radially!',
        ja: '十二芒星マトリクスを展開し、周囲の敵へ感電雷撃を叩き込みつつ12方向へ貫通星槍を一斉射出する！',
      },
      icon: '❖',
      color: '#6366F1',
      accentColor: '#C4B5FD',
      cooldownSec: 39,
    },
    unlockCost: 0,
    tags: ['balanced', 'projectile', 'matrix'],
  },
  {
    id: 'minimax',
    order: 8,
    faction: 'cn-ai',
    name: {
      'zh-TW': 'MiniMax (海螺音姬)',
      en: 'MiniMax',
      ja: 'MiniMax (法螺の音姫)',
    },
    epithet: {
      'zh-TW': '粉彩海螺・和聲共振歌姬',
      en: 'Harmonic Conch Songstress',
      ja: '彩貝の響き・和声共振歌姫',
    },
    description: {
      'zh-TW':
        '手執粉金星螺、能以高頻聲波震碎敵陣的元氣音律歌姬。海螺共振脈衝搭配超高移動與回復節奏，讓她在槍林彈雨中如魚得水。',
      en: 'A vibrant songstress channeling radiant conch harmonics. Her resonant sonic pulses, brisk tempo, and restorative rhythm turn chaotic swarms into a grand concert.',
      ja: '桃金の星法螺で高周波共鳴波を奏でる元気な歌姫。軽快な機動力と回復リズムを併せ持ち、激戦の弾幕を華麗に舞う。',
    },
    passiveTitle: {
      'zh-TW': '海螺和聲共振',
      en: 'Conch Resonance',
      ja: '法螺の和声共振',
    },
    passiveDesc: {
      'zh-TW': '攻擊範圍 +18%，移動速度 +10%，每秒回復 +1.0 生命。',
      en: '+18% Area, +10% Move Speed & +1.0 HP/s Regeneration.',
      ja: '攻撃範囲 +18%、移動速度 +10%、毎秒 HP +1.0 持続回復。',
    },
    startingWeapon: 'minimax_conch_pulse',
    palette: {
      primary: '#EC4899',
      secondary: '#F472B6',
      accent: '#FDE68A',
      glow: '#F9A8D4',
    },
    sprites: {
      portrait: 'sprites/minimax-portrait.webp',
      chibi: 'sprites/minimax-portrait.webp',
    },
    stats: {
      maxHp: 112,
      moveSpeed: 210,
      might: 1.08,
      armor: 1,
      cooldownMul: 0.91,
      areaMul: 1.18,
      pickupRadius: 132,
      hpRegen: 1.0,
      projectileBonus: 0,
    },
    ultimate: {
      id: 'conch_harmonic_tsunami',
      name: {
        'zh-TW': '海螺共振・粉彩音嘯',
        en: 'Conch Harmonic Tsunami',
        ja: '法螺共振・パステル音嘯',
      },
      description: {
        'zh-TW':
          '吹響星海魔螺掀起粉金共振巨浪重創全場並震碎敵方彈幕，同時回復 30% 最大生命並賦予 3 秒無敵音盾！',
        en: 'Sounds the astral conch to unleash a sweeping harmonic shockwave that clears enemy bullets, blasts foes, heals 30% Max HP, and grants a 3s sonic shield!',
        ja: '星海法螺を吹き鳴らして敵弾を吹き消す桃金の共振大波を放ち、最大HP30%回復＋3秒間の無敵音盾を展開する！',
      },
      icon: '🐚',
      color: '#EC4899',
      accentColor: '#FDE68A',
      cooldownSec: 38,
    },
    unlockCost: 0,
    tags: ['sonic', 'sustain', 'agile'],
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
