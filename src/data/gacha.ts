import type { CharacterId, DailyQuestProgress, LocalizedText } from '../types/game';

export const GACHA_MAX_STARS = 5;
export const GACHA_FIRST_CLEAR_KEYS = 10;
export const GACHA_MAX_STAR_GOLD_CONVERT = 2500;

export interface CharacterStarBonus {
  stars: number;
  maxHpMul: number;   // +6% per star (max +30%)
  mightMul: number;   // +6% per star (max +30%)
  speedMul: number;   // +3% per star (max +15%)
  areaMul: number;    // +3% per star (max +15%)
}

export function getCharacterStarBonus(starsRaw: number | undefined): CharacterStarBonus {
  const stars = Math.max(0, Math.min(GACHA_MAX_STARS, Math.floor(starsRaw ?? 0)));
  return {
    stars,
    maxHpMul: 1 + stars * 0.06,
    mightMul: 1 + stars * 0.06,
    speedMul: 1 + stars * 0.03,
    areaMul: 1 + stars * 0.03,
  };
}

export interface DailyQuestDef {
  id: 'dq_play_run' | 'dq_slay_foes';
  kind: 'runs' | 'kills';
  target: number;
  rewardKeys: number;
  title: LocalizedText;
  description: LocalizedText;
  icon: string;
}

/** 2 Daily Quests refreshing every local day = 2 Free Summon Keys / day. */
export const DAILY_QUEST_DEFS: readonly DailyQuestDef[] = [
  {
    id: 'dq_play_run',
    kind: 'runs',
    target: 1,
    rewardKeys: 1,
    icon: '⚔',
    title: {
      'zh-TW': '每日星界巡航',
      en: 'Daily Astral Sortie',
      ja: 'デイリー星界出撃',
    },
    description: {
      'zh-TW': '完成 1 場任意關卡戰鬥（勝敗皆計）',
      en: 'Complete 1 battle run in any stage (win or defeat)',
      ja: '任意のステージで1回戦闘を完了する（勝敗不問）',
    },
  },
  {
    id: 'dq_slay_foes',
    kind: 'kills',
    target: 300,
    rewardKeys: 1,
    icon: '✦',
    title: {
      'zh-TW': '每日魔潮掃蕩',
      en: 'Daily Swarm Purge',
      ja: 'デイリー魔潮掃討',
    },
    description: {
      'zh-TW': '今日累計擊殺 300 隻敵人',
      en: 'Defeat 300 enemies in total today',
      ja: '本日累計300体の敵を撃破する',
    },
  },
];

export function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createFreshDailyQuests(dateKey: string): DailyQuestProgress[] {
  return DAILY_QUEST_DEFS.map((def) => ({
    id: def.id,
    dateKey,
    progress: 0,
    target: def.target,
    rewardKeys: def.rewardKeys,
    claimed: false,
  }));
}

export interface UpcomingHeroineSilhouette {
  id: string;
  codename: string;
  silhouetteLabel: LocalizedText;
  teaseWeapon: LocalizedText;
  accentColor: string;
  icon: string;
}

/** Future Cyber Pantheon AI heroines shown as locked black silhouettes in the Ponkbonk Roster Wall. */
export const UPCOMING_HEROINE_SILHOUETTES: readonly UpcomingHeroineSilhouette[] = [
  {
    id: 'upcoming_grok',
    codename: 'Grok',
    silhouetteLabel: { 'zh-TW': '??? (即將登場)', en: '??? (Coming Soon)', ja: '??? (近日登場)' },
    teaseWeapon: { 'zh-TW': '哥德暗影鞭', en: 'Gothic Shadow Whip', ja: 'ゴシック・シャドウウィップ' },
    accentColor: '#a855f7',
    icon: '🥀',
  },
  {
    id: 'upcoming_kimi',
    codename: 'Kimi',
    silhouetteLabel: { 'zh-TW': '??? (即將登場)', en: '??? (Coming Soon)', ja: '??? (近日登場)' },
    teaseWeapon: { 'zh-TW': '月神長文結界', en: 'Lunar Long-Context Domain', ja: '月神の長文結界' },
    accentColor: '#38bdf8',
    icon: '🌙',
  },
  {
    id: 'upcoming_qwen',
    codename: 'Qwen',
    silhouetteLabel: { 'zh-TW': '??? (即將登場)', en: '??? (Coming Soon)', ja: '??? (近日登場)' },
    teaseWeapon: { 'zh-TW': '千問星矩陣', en: 'Qwen Star Matrix', ja: '千問スターマトリクス' },
    accentColor: '#6366f1',
    icon: '❖',
  },
  {
    id: 'upcoming_minimax',
    codename: 'MiniMax',
    silhouetteLabel: { 'zh-TW': '??? (即將登場)', en: '??? (Coming Soon)', ja: '??? (近日登場)' },
    teaseWeapon: { 'zh-TW': '海螺共振波', en: 'Conch Resonance Pulse', ja: '法螺共鳴波' },
    accentColor: '#ec4899',
    icon: '🐚',
  },
  {
    id: 'upcoming_doubao',
    codename: 'Doubao',
    silhouetteLabel: { 'zh-TW': '??? (即將登場)', en: '??? (Coming Soon)', ja: '??? (近日登場)' },
    teaseWeapon: { 'zh-TW': '豆包彈跳星', en: 'Doubao Bouncing Star', ja: '豆包バウンススター' },
    accentColor: '#f472b6',
    icon: '⭐',
  },
  {
    id: 'upcoming_sora',
    codename: 'Sora',
    silhouetteLabel: { 'zh-TW': '??? (即將登場)', en: '??? (Coming Soon)', ja: '??? (近日登場)' },
    teaseWeapon: { 'zh-TW': '膠捲時空斬', en: 'Sora Chrono Film Slash', ja: '時空フィルム斬' },
    accentColor: '#f59e0b',
    icon: '🎞',
  },
];

export const PLAYABLE_GACHA_POOL: readonly CharacterId[] = [
  'gemini',
  'chatgpt',
  'claude',
  'deepseek',
];
