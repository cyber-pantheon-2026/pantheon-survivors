import type { LobbyBackgroundId, LocalizedText } from '../types/game';

export type LobbyBgRarity = 'sr' | 'ssr' | 'ur_live';

export interface LobbyBackgroundDef {
  id: LobbyBackgroundId;
  name: LocalizedText;
  description: LocalizedText;
  rarity: LobbyBgRarity;
  isLive: boolean;
  /** Static image path relative to BASE_URL */
  imagePath: string;
  /** Optional looping MP4 path relative to BASE_URL (for live backgrounds; falls back to imagePath if missing) */
  videoPath?: string;
  accentColor: string;
  particleTheme: 'stars' | 'sakura' | 'embers' | 'steam' | 'snow';
  defaultUnlocked?: boolean;
  gachaWeight: number;
}

export const DEFAULT_LOBBY_BG_ID: LobbyBackgroundId = 'bg_astral_temple';
export const GACHA_BG_DUPE_GOLD = 1500;
export const GACHA_BG_DUPE_GOLD_BY_RARITY: Record<LobbyBgRarity, number> = {
  sr: 1200,
  ssr: 2000,
  ur_live: 4000,
};

export const LOBBY_BACKGROUNDS: readonly LobbyBackgroundDef[] = [
  {
    id: 'bg_astral_temple',
    name: { 'zh-TW': '星空神殿', en: 'Astral Temple', ja: '星空神殿' },
    description: {
      'zh-TW': '懸浮於銀河之上的賽博神殿，星環緩緩旋轉。',
      en: 'Floating cyber sanctuary beneath swirling astral rings.',
      ja: '銀河の上に浮かぶサイバー神殿。星環が静かに回る。',
    },
    rarity: 'sr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_astral_temple.png',
    accentColor: '#8b5cf6',
    particleTheme: 'stars',
    defaultUnlocked: true,
    gachaWeight: 26,
  },
  {
    id: 'bg_sakura_shrine',
    name: { 'zh-TW': '櫻花神社', en: 'Sakura Shrine', ja: '桜神社' },
    description: {
      'zh-TW': '落櫻紛飛的朱紅鳥居參道，微風吹拂花瓣。',
      en: 'Vermilion shrine torii showered in drifting cherry blossoms.',
      ja: '桜吹雪が舞い散る朱色の鳥居参道。',
    },
    rarity: 'ssr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_sakura_shrine.png',
    accentColor: '#fb7185',
    particleTheme: 'sakura',
    gachaWeight: 18,
  },
  {
    id: 'bg_magic_classroom',
    name: { 'zh-TW': '夕陽教室', en: 'Sunset Classroom', ja: '放課後の教室' },
    description: {
      'zh-TW': '金色斜陽灑落課桌的魔法學院教室，充滿日常青春感。',
      en: 'Golden afternoon sunlight across a cozy magic academy classroom.',
      ja: '夕陽が差し込む魔法学院の放課後教室。',
    },
    rarity: 'sr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_magic_classroom.png',
    accentColor: '#fbbf24',
    particleTheme: 'stars',
    gachaWeight: 26,
  },
  {
    id: 'bg_mt_fuji',
    name: { 'zh-TW': '富士山黎明', en: 'Mt. Fuji Dawn', ja: '富士山の夜明け' },
    description: {
      'zh-TW': '破曉粉金雲海映照雪冠富士山與五重塔。',
      en: 'Snow-capped Mt. Fuji glowing above a rose-gold dawn sea of clouds.',
      ja: '朝焼けの雲海に浮かぶ雪化粧の富士山。',
    },
    rarity: 'ssr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_mt_fuji.png',
    accentColor: '#38bdf8',
    particleTheme: 'snow',
    gachaWeight: 15,
  },
  {
    id: 'bg_starlight_onsen',
    name: { 'zh-TW': '星光溫泉', en: 'Starlight Onsen', ja: '星見の露天風呂' },
    description: {
      'zh-TW': '霧氣裊裊的露天星夜溫泉，治癒出擊前的疲憊。',
      en: 'Steaming open-air hot spring beneath a tranquil starry sky.',
      ja: '湯けむり立ち上る星空の露天風呂。',
    },
    rarity: 'ssr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_starlight_onsen.png',
    accentColor: '#67e8f9',
    particleTheme: 'steam',
    gachaWeight: 12,
  },
  {
    id: 'bg_astral_library',
    name: { 'zh-TW': '星界魔法圖書館', en: 'Astral Magic Library', ja: '星界魔法図書館' },
    description: {
      'zh-TW': '典藏無數浮空法典與星象彩窗的穹頂大圖書館。',
      en: 'Grand vaulted celestial library lined with floating grimoires and zodiac stained glass.',
      ja: '宙に浮かぶ魔導書と星象ステンドグラスが輝く大図書館。',
    },
    rarity: 'ssr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_astral_library.png',
    accentColor: '#c084fc',
    particleTheme: 'stars',
    gachaWeight: 12,
  },
  {
    id: 'bg_cyber_rooftop',
    name: { 'zh-TW': '賽博雨夜天台', en: 'Neon Rain Rooftop', ja: '雨夜のサイバー屋上' },
    description: {
      'zh-TW': '雨後霓虹倒映於積水地面的未來東京高空天台。',
      en: 'Rain-slicked futuristic skyline rooftop aglow with magenta and cyan neon.',
      ja: '雨上がりのネオンが水面に映り込む未来都市の屋上。',
    },
    rarity: 'sr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_cyber_rooftop.png',
    accentColor: '#38bdf8',
    particleTheme: 'embers',
    gachaWeight: 18,
  },
  {
    id: 'bg_aurora_snow_temple',
    name: { 'zh-TW': '極光雪山聖殿', en: 'Aurora Snow Temple', ja: '極光雪山の聖殿' },
    description: {
      'zh-TW': '翡翠與紫羅蘭極光舞動於白雪大理石迴廊之上的冰晶聖殿。',
      en: 'Marble summit sanctuary bathed in dancing emerald and violet northern lights.',
      ja: 'オーロラが舞い踊る白雪と大理石の高峰聖殿。',
    },
    rarity: 'ssr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_aurora_snow_temple.png',
    accentColor: '#34d399',
    particleTheme: 'snow',
    gachaWeight: 12,
  },
  {
    id: 'bg_sakura_onsen_garden',
    name: { 'zh-TW': '暮櫻溫泉庭園', en: 'Twilight Sakura Garden', ja: '暮桜の温泉庭園' },
    description: {
      'zh-TW': '朱紅拱橋橫跨錦鯉溫泉池畔，暮色落櫻隨霧飄散的和風庭園。',
      en: 'Tranquil Kyoto twilight garden with vermilion bridge, koi waters, and drifting sakura.',
      ja: '朱塗りの太鼓橋と錦鯉の池に桜が舞う黄昏の和風庭園。',
    },
    rarity: 'ssr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_sakura_onsen_garden.png',
    accentColor: '#fb7185',
    particleTheme: 'sakura',
    gachaWeight: 12,
  },
  {
    id: 'bg_golden_sky_cathedral',
    name: { 'zh-TW': '黃金雲海天空聖堂', en: 'Golden Sky Cathedral', ja: '黄金雲海の天空聖堂' },
    description: {
      'zh-TW': '矗立於無垠黃金雲海之巔的神聖白羽大教堂露台。',
      en: 'Radiant ivory cathedral terrace soaring high above a sunlit sea of golden clouds.',
      ja: '果てなき黄金の雲海に聳え立つ白羽の天空大聖堂。',
    },
    rarity: 'ssr',
    isLive: false,
    imagePath: 'assets/backgrounds/bg_golden_sky_cathedral.png',
    accentColor: '#fbbf24',
    particleTheme: 'stars',
    gachaWeight: 11,
  },
  {
    id: 'bg_sakura_live',
    name: { 'zh-TW': '【動態】櫻吹雪庭園', en: '[LIVE] Drifting Sakura', ja: '【動画】桜吹雪の庭園' },
    description: {
      'zh-TW': '全螢幕動態櫻花流光大廳背景，花瓣隨風翩然起舞（超稀有 UR LIVE）。',
      en: 'Ultra-rare animated live-motion sakura breeze lobby backdrop.',
      ja: '花びらが舞い続ける超レア UR ライブ動画ロビー背景。',
    },
    rarity: 'ur_live',
    isLive: true,
    imagePath: 'assets/lobby/bg_sakura_poster.jpg',
    videoPath: 'assets/lobby/bg_sakura_live.mp4',
    accentColor: '#f472b6',
    particleTheme: 'sakura',
    gachaWeight: 2.5,
  },
  {
    id: 'bg_astral_live',
    name: { 'zh-TW': '【動態】星界銀河聖殿', en: '[LIVE] Astral Galaxy', ja: '【動画】星界銀河神殿' },
    description: {
      'zh-TW': '全螢幕動態星河湧動大廳背景，展現萬神殿極致光輝（超稀有 UR LIVE）。',
      en: 'Ultra-rare animated live-motion cosmic nebula sanctuary backdrop.',
      ja: '星河が煌めき続ける超レア UR ライブ動画ロビー背景。',
    },
    rarity: 'ur_live',
    isLive: true,
    imagePath: 'assets/lobby/bg_astral_poster.jpg',
    videoPath: 'assets/lobby/bg_astral_live.mp4',
    accentColor: '#a855f7',
    particleTheme: 'stars',
    gachaWeight: 2.0,
  },
  {
    id: 'bg_onsen_live',
    name: { 'zh-TW': '【動態】暮櫻星光溫泉', en: '[LIVE] Starlight Onsen', ja: '【動画】星見桜の露天風呂' },
    description: {
      'zh-TW': '60FPS 熱氣裊裊與落櫻水波交織的絕美露天溫泉大廳背景（超稀有 UR LIVE）。',
      en: 'Ultra-rare 60FPS live steaming starlight hot-spring garden backdrop.',
      ja: '60FPSの湯けむりと桜吹雪が揺らめく超レア UR ライブ動画背景。',
    },
    rarity: 'ur_live',
    isLive: true,
    imagePath: 'assets/lobby/bg_onsen_poster.jpg',
    videoPath: 'assets/lobby/bg_onsen_live.mp4',
    accentColor: '#fb7185',
    particleTheme: 'steam',
    gachaWeight: 2.0,
  },
  {
    id: 'bg_library_live',
    name: { 'zh-TW': '【動態】星界浮空圖書館', en: '[LIVE] Astral Library', ja: '【動画】星界浮遊図書館' },
    description: {
      'zh-TW': '60FPS 浮空魔導書與星象彩窗流光緩緩旋轉的大圖書館（超稀有 UR LIVE）。',
      en: 'Ultra-rare 60FPS live celestial library with drifting glowing grimoires.',
      ja: '60FPSで魔導書と星象光が舞う超レア UR ライブ動画ロビー背景。',
    },
    rarity: 'ur_live',
    isLive: true,
    imagePath: 'assets/lobby/bg_library_poster.jpg',
    videoPath: 'assets/lobby/bg_library_live.mp4',
    accentColor: '#c084fc',
    particleTheme: 'stars',
    gachaWeight: 2.0,
  },
];

export function getLobbyBackgroundById(id: string | undefined): LobbyBackgroundDef {
  return (
    LOBBY_BACKGROUNDS.find((b) => b.id === id) ??
    LOBBY_BACKGROUNDS[0]
  );
}
