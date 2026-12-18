import type { LocalizedText } from '../types/game';

/**
 * Campaign / Endless / Boss / Event UI strings (zh-TW / en / ja).
 * Typed as LocalizedText so every entry must provide all three locales.
 */
export const CS = {
  // Stage select
  stageSelectTitle: { 'zh-TW': '星界征途', en: 'Celestial Campaign', ja: '星界遠征' },
  stageSelectCount: {
    'zh-TW': '6 大戰場・戰役 + 無限',
    en: '6 Realms · Campaign + Endless',
    ja: '6ステージ・キャンペーン + 無限',
  },
  stageLabel: { 'zh-TW': '第 {n} 關', en: 'STAGE {n}', ja: 'STAGE {n}' },
  modeCampaign: { 'zh-TW': '戰役', en: 'Campaign', ja: 'キャンペーン' },
  modeEndless: { 'zh-TW': '無限', en: 'Endless', ja: '無限' },
  modeCampaignDesc: {
    'zh-TW': '30:00 倒數・5 名中頭目・最終頭目決戰',
    en: '30:00 countdown · 5 mid-bosses · final boss showdown',
    ja: '30:00 カウントダウン・中ボス5体・最終ボス決戦',
  },
  modeEndlessDesc: {
    'zh-TW': '無盡計時・頭目輪替・無上限強化',
    en: 'Timer counts up forever · bosses cycle · unbounded scaling',
    ja: '無限カウントアップ・ボス循環・上限なしの強化',
  },
  locked: { 'zh-TW': '未解鎖', en: 'Locked', ja: '未解放' },
  lockReasonCampaign: {
    'zh-TW': '通關「{stage}」戰役以解鎖',
    en: 'Clear "{stage}" Campaign to unlock',
    ja: '「{stage}」キャンペーンをクリアで解放',
  },
  lockReasonEndless: {
    'zh-TW': '通關本關戰役以解鎖無限模式',
    en: 'Clear this stage’s Campaign to unlock Endless',
    ja: 'このステージのキャンペーンをクリアで無限モード解放',
  },
  cleared: { 'zh-TW': '已制霸', en: 'Cleared', ja: '制覇済' },
  newBadge: { 'zh-TW': '新解鎖', en: 'NEW', ja: 'NEW' },
  bestClear: { 'zh-TW': '最速通關', en: 'Best Clear', ja: '最速クリア' },
  bestEndless: { 'zh-TW': '無限最佳', en: 'Endless Best', ja: '無限最長' },
  bestKills: { 'zh-TW': '最高擊破', en: 'Best Kills', ja: '最多撃破' },
  hazard: { 'zh-TW': '戰場機關', en: 'Hazard', ja: 'ギミック' },
  clearBonus: { 'zh-TW': '通關金幣', en: 'Clear Bonus', ja: 'クリア報酬' },
  progressLabel: { 'zh-TW': '征途進度', en: 'Campaign Progress', ja: '遠征進捗' },
  launchCampaign: { 'zh-TW': '戰役出擊', en: 'Launch Campaign', ja: 'キャンペーン出撃' },
  launchEndless: { 'zh-TW': '無限出擊', en: 'Launch Endless', ja: '無限モード出撃' },
  launchLocked: { 'zh-TW': '尚未解鎖', en: 'Locked', ja: '未解放' },

  // Stage signature hazards (by stage index 1..6)
  hazard1: { 'zh-TW': '彩窗聖光掃射', en: 'Stained-glass light beams', ja: 'ステンドグラスの光線' },
  hazard2: { 'zh-TW': '移動雷射網格', en: 'Moving laser grid', ja: '移動レーザーグリッド' },
  hazard3: { 'zh-TW': '深海洋流・視野受限', en: 'Currents & low vision', ja: '海流・視界制限' },
  hazard4: { 'zh-TW': '低重力漂移・隕石', en: 'Low-gravity drift & meteors', ja: '低重力ドリフト・隕石' },
  hazard5: { 'zh-TW': '神柱旋轉・審判之環', en: 'Divine pillars & judgment rings', ja: '神柱回転・審判の環' },
  hazard6: { 'zh-TW': '重力井', en: 'Gravity wells', ja: '重力井戸' },

  // Unlock reveal
  unlockTitle: { 'zh-TW': '新戰場解鎖！', en: 'New Realm Unlocked!', ja: '新ステージ解放！' },
  unlockEndlessTitle: { 'zh-TW': '無限模式解鎖！', en: 'Endless Unlocked!', ja: '無限モード解放！' },
  unlockCampaign: {
    'zh-TW': '戰役「{stage}」已開放',
    en: 'Campaign "{stage}" is now open',
    ja: 'キャンペーン「{stage}」が解放されました',
  },
  unlockEndless: {
    'zh-TW': '「{stage}」無限模式已開放',
    en: '"{stage}" Endless mode is now open',
    ja: '「{stage}」無限モードが解放されました',
  },
  unlockContinue: { 'zh-TW': '太棒了！', en: 'Awesome!', ja: 'やったね！' },

  // HUD
  timerFinal: { 'zh-TW': '最終決戰', en: 'FINAL BOSS', ja: '最終決戦' },
  timerEndless: { 'zh-TW': '∞ 無限', en: '∞ ENDLESS', ja: '∞ 無限' },
  timerCampaign: { 'zh-TW': '距最終頭目', en: 'UNTIL FINAL BOSS', ja: '最終ボスまで' },
  nextBoss: { 'zh-TW': '下一頭目 {t}', en: 'Next boss {t}', ja: '次のボス {t}' },
  phase: { 'zh-TW': '第 {p}/{n} 階段', en: 'Phase {p}/{n}', ja: 'フェーズ {p}/{n}' },
  enraged: { 'zh-TW': '狂暴化', en: 'ENRAGED', ja: '激昂' },
  midBoss: { 'zh-TW': '中頭目', en: 'MID-BOSS', ja: '中ボス' },
  finalBoss: { 'zh-TW': '最終頭目', en: 'FINAL BOSS', ja: '最終ボス' },
  warningIncoming: { 'zh-TW': '頭目來襲', en: 'BOSS INCOMING', ja: 'ボス接近' },
  warningFinal: { 'zh-TW': '最終頭目降臨', en: 'FINAL BOSS APPROACHES', ja: '最終ボス降臨' },
  warningIn: { 'zh-TW': '{s} 秒後抵達', en: 'Arrives in {s}s', ja: '{s}秒後に出現' },
  eventLabel: { 'zh-TW': '戰場事件', en: 'EVENT', ja: 'イベント' },
  eventRemaining: { 'zh-TW': '剩餘 {s} 秒', en: '{s}s left', ja: '残り{s}秒' },
  reduceEffects: { 'zh-TW': '減少特效', en: 'Reduce Effects', ja: 'エフェクト軽減' },
  reduceEffectsDesc: {
    'zh-TW': '關閉畫面震動、閃光與大量粒子，提升效能與舒適度',
    en: 'Disables screen shake, flashes and heavy particles for comfort and performance',
    ja: '画面揺れ・フラッシュ・大量パーティクルを抑えて快適性と性能を向上',
  },
  on: { 'zh-TW': '開', en: 'On', ja: 'オン' },
  off: { 'zh-TW': '關', en: 'Off', ja: 'オフ' },

  // Chest
  chestTitle: { 'zh-TW': '頭目寶箱開啟！', en: 'Boss Chest Opened!', ja: 'ボス宝箱オープン！' },
  chestTierCommon: { 'zh-TW': '星銅寶箱', en: 'Bronze Chest', ja: '星銅の宝箱' },
  chestTierRare: { 'zh-TW': '星銀寶箱', en: 'Silver Chest', ja: '星銀の宝箱' },
  chestTierEpic: { 'zh-TW': '星金寶箱', en: 'Golden Chest', ja: '星金の宝箱' },
  chestTierLegendary: { 'zh-TW': '神域寶箱', en: 'Divine Chest', ja: '神域の宝箱' },
  chestTap: { 'zh-TW': '點擊開啟', en: 'Tap to open', ja: 'タップで開封' },
  chestClaim: { 'zh-TW': '收下獎勵', en: 'Claim Rewards', ja: '報酬を受け取る' },

  // Results / stage clear
  stageClear: { 'zh-TW': '關卡制霸！', en: 'STAGE CLEAR!', ja: 'ステージクリア！' },
  clearTime: { 'zh-TW': '通關時間', en: 'Clear Time', ja: 'クリアタイム' },
  overtime: { 'zh-TW': '決戰加時', en: 'Final Boss Overtime', ja: '決戦延長' },
  newBestClear: { 'zh-TW': '最速紀錄！', en: 'New best clear!', ja: '最速記録！' },
  endlessSurvived: { 'zh-TW': '無限生存', en: 'Endless Survival', ja: '無限生存' },
  endlessSummary: {
    'zh-TW': '「{stage}」無限挑戰結算',
    en: '"{stage}" Endless Summary',
    ja: '「{stage}」無限モード戦果',
  },
  unlockedThisRun: { 'zh-TW': '本次解鎖', en: 'Unlocked', ja: '今回の解放' },
  nextStage: { 'zh-TW': '前往下一關', en: 'Next Stage', ja: '次のステージへ' },

  // Accessibility labels
  ariaWeapons: { 'zh-TW': '武裝', en: 'Weapons', ja: '武装' },
  ariaPassives: { 'zh-TW': '被動秘寶', en: 'Passives', ja: 'パッシブ' },
  ariaMute: { 'zh-TW': '靜音', en: 'Mute', ja: 'ミュート' },
  ariaUnmute: { 'zh-TW': '取消靜音', en: 'Unmute', ja: 'ミュート解除' },
} as const satisfies Record<string, LocalizedText>;

export type CampaignStringKey = keyof typeof CS;

/** Replace `{name}` placeholders in an already-picked string. */
export function fmt(text: string, params: Record<string, string | number>): string {
  let out = text;
  for (const [k, v] of Object.entries(params)) {
    out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}

export function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
