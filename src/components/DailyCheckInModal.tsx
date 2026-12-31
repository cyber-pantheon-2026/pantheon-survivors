import React, { useMemo, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';
import { GachaKeyIcon } from './GachaModal';
import '../styles/jukebox_gacha_v2.css';

export interface DailyCheckInState {
  monthKey: string; // YYYY-MM
  claimedDays: number[];
  claimedMilestones?: number[];
}

export interface DailyCheckInReward {
  day: number;
  gold: number;
  keys: number;
  tier: 'normal' | 'weekend' | 'milestone';
}

export interface CheckInMilestoneDef {
  days: number;
  gold: number;
  keys: number;
  icon: string;
}

export const CHECKIN_MILESTONES: readonly CheckInMilestoneDef[] = [
  { days: 7, gold: 8000, keys: 3, icon: '🎁' },
  { days: 14, gold: 15000, keys: 5, icon: '💎' },
  { days: 21, gold: 25000, keys: 7, icon: '👑' },
  { days: 28, gold: 40000, keys: 10, icon: '🌟' },
];

export function getCurrentMonthKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getDailyCheckInReward(year: number, monthZeroIdx: number, day: number): DailyCheckInReward {
  if (day === 7 || day === 14 || day === 21 || day === 28) {
    return {
      day,
      gold: day === 28 ? 10000 : day === 21 ? 8000 : 6000,
      keys: 3,
      tier: 'milestone',
    };
  }
  const dow = new Date(year, monthZeroIdx, day).getDay();
  if (dow === 0 || dow === 6) {
    return { day, gold: 5000, keys: 3, tier: 'weekend' };
  }
  return { day, gold: 3000, keys: 3, tier: 'normal' };
}

export function hasClaimedTodayCheckIn(
  state: DailyCheckInState | undefined,
  now = new Date(),
): boolean {
  if (!state) return false;
  const monthKey = getCurrentMonthKey(now);
  if (state.monthKey !== monthKey) return false;
  return state.claimedDays.includes(now.getDate());
}

export interface DailyCheckInModalProps {
  open: boolean;
  checkInState?: DailyCheckInState;
  onClaimToday: (payload: { monthKey: string; day: number; gold: number; keys: number }) => void;
  onClaimMilestone?: (payload: { monthKey: string; milestoneDays: number; gold: number; keys: number }) => void;
  onClose: () => void;
}

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

export const DailyCheckInModal: React.FC<DailyCheckInModalProps> = ({
  open,
  checkInState,
  onClaimToday,
  onClaimMilestone,
  onClose,
}) => {
  const { locale, pick } = useI18n();
  const [justStampedDay, setJustStampedDay] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const now = useMemo(() => new Date(), [open]);
  const year = now.getFullYear();
  const monthIdx = now.getMonth();
  const todayDate = now.getDate();
  const monthKey = getCurrentMonthKey(now);

  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const firstDow = new Date(year, monthIdx, 1).getDay();

  const activeState: DailyCheckInState = useMemo(() => {
    if (checkInState && checkInState.monthKey === monthKey) {
      return checkInState;
    }
    return { monthKey, claimedDays: [], claimedMilestones: [] };
  }, [checkInState, monthKey]);

  if (!open) return null;

  const claimedSet = new Set(activeState.claimedDays);
  const claimedMilestoneSet = new Set(activeState.claimedMilestones ?? []);
  const claimedCount = claimedSet.size;
  const todayClaimed = claimedSet.has(todayDate);
  const todayReward = getDailyCheckInReward(year, monthIdx, todayDate);

  const weekdays =
    locale === 'ja' ? WEEKDAYS_JA : locale === 'en' ? WEEKDAYS_EN : WEEKDAYS_ZH;

  const monthHeading =
    locale === 'en'
      ? now.toLocaleString('en-US', { year: 'numeric', month: 'long' })
      : `${year} 年 ${monthIdx + 1} 月`;

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2800);
  };

  const handleSignInToday = () => {
    if (todayClaimed) return;
    soundEngine.unlock();
    soundEngine.playLevelUp();
    soundEngine.playGold();
    setJustStampedDay(todayDate);
    onClaimToday({
      monthKey,
      day: todayDate,
      gold: todayReward.gold,
      keys: todayReward.keys,
    });
    triggerToast(
      pick({
        'zh-TW': `✨ 簽到成功！獲得 💰 +${todayReward.gold.toLocaleString()} 金幣 ＋ 🔑 ${todayReward.keys} 把星界鑰匙！`,
        en: `✨ Checked In! Earned +${todayReward.gold.toLocaleString()} Gold + ${todayReward.keys} Keys!`,
        ja: `✨ ログイン完了！+${todayReward.gold.toLocaleString()}G ＋ 鍵×${todayReward.keys} を獲得！`,
      }),
    );
  };

  const handleClaimMilestoneClick = (m: CheckInMilestoneDef) => {
    if (!onClaimMilestone) return;
    if (claimedCount < m.days || claimedMilestoneSet.has(m.days)) return;
    soundEngine.unlock();
    soundEngine.playLevelUp();
    soundEngine.playGold();
    onClaimMilestone({
      monthKey,
      milestoneDays: m.days,
      gold: m.gold,
      keys: m.keys,
    });
    triggerToast(
      pick({
        'zh-TW': `🌟 領取 ${m.days} 天累積寶箱！💰 +${m.gold.toLocaleString()} G ＋ 🔑 ${m.keys} 把鑰匙！`,
        en: `🌟 Claimed ${m.days}-Day Chest! +${m.gold.toLocaleString()} G + ${m.keys} Keys!`,
        ja: `🌟 累計${m.days}日宝箱を獲得！+${m.gold.toLocaleString()}G ＋ 鍵×${m.keys}！`,
      }),
    );
  };

  const leadingBlanks = Array.from({ length: firstDow });
  const dayNumbers = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const progressPct = Math.min(100, (claimedCount / 28) * 100);

  return (
    <div
      className="modal-backdrop jb-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({ 'zh-TW': '星界每月簽到月曆', en: 'Astral Monthly Check-In Calendar', ja: '星界マンスリーログインカレンダー' })}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playUiClick();
          onClose();
        }
      }}
    >
      <div
        className="modal-panel modal-panel--wide cal-panel panel-themed panel-themed--common"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_common.webp")` }}
        data-testid="daily-checkin-modal"
      >
        {/* Header */}
        <header className="jb-header">
          <div className="jb-header__title-wrap">
            <span className="jb-header__icon" aria-hidden="true">📅</span>
            <div>
              <h2 className="jb-header__title">
                {pick({
                  'zh-TW': `星界每月簽到月曆 · ${monthHeading}`,
                  en: `Astral Monthly Check-In · ${monthHeading}`,
                  ja: `星界マンスリーログボ · ${monthHeading}`,
                })}
              </h2>
              <p className="jb-header__sub">
                {pick({
                  'zh-TW': '每日簽到即領 3,000～10,000 金幣 ＋ 3 把星界鑰匙，累積天數再解鎖豪華里程碑寶箱！',
                  en: 'Check in daily for 3,000–10,000 Gold + 3 Astral Keys & unlock monthly milestone chests!',
                  ja: '毎日ログインで3,000〜10,000G＋鍵3本！累計日数で豪華マイルストーン宝箱も解放！',
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="jb-close-btn"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label="Close"
          >
            ✕
          </button>
        </header>

        {/* Monthly Cumulative Progress Bar + 7 / 14 / 21 / 28 Day Chests */}
        <section className="cal-milestones-bar">
          <div className="cal-milestones-head">
            <span>
              ✦{' '}
              {pick({
                'zh-TW': `本月已累積簽到：${claimedCount} 天`,
                en: `Monthly Check-Ins: ${claimedCount} Days`,
                ja: `今月の累計ログイン：${claimedCount} 日`,
              })}
            </span>
            <div className="cal-milestones-track">
              <div className="cal-milestones-track__fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
          <div className="cal-milestones-row">
            {CHECKIN_MILESTONES.map((m) => {
              const reached = claimedCount >= m.days;
              const claimed = claimedMilestoneSet.has(m.days);
              const canClaim = reached && !claimed && Boolean(onClaimMilestone);
              return (
                <button
                  key={m.days}
                  type="button"
                  className={`cal-milestone-chip ${claimed ? 'is-claimed' : canClaim ? 'is-ready' : ''}`}
                  disabled={!canClaim}
                  onClick={() => handleClaimMilestoneClick(m)}
                >
                  <span className="cal-milestone-chip__icon">{claimed ? '✔' : m.icon}</span>
                  <div className="cal-milestone-chip__meta">
                    <strong>{m.days} {pick({ 'zh-TW': '天', en: 'Days', ja: '日' })}</strong>
                    <span>
                      {(m.gold / 1000).toFixed(0)}kG + {m.keys}🔑
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 7-Column Real Calendar Grid */}
        <div className="cal-weekdays">
          {weekdays.map((wd, i) => (
            <div key={wd} className={`cal-weekday ${i === 0 || i === 6 ? 'is-weekend' : ''}`}>
              {wd}
            </div>
          ))}
        </div>

        <div className="cal-grid" data-testid="daily-checkin-grid">
          {leadingBlanks.map((_, idx) => (
            <div key={`blank-${idx}`} className="cal-cell cal-cell--blank" aria-hidden="true" />
          ))}

          {dayNumbers.map((day) => {
            const reward = getDailyCheckInReward(year, monthIdx, day);
            const isToday = day === todayDate;
            const isClaimed = claimedSet.has(day);
            const isPastMissed = day < todayDate && !isClaimed;
            const isFuture = day > todayDate;
            const isJustStamped = justStampedDay === day;

            return (
              <button
                key={day}
                type="button"
                disabled={!isToday || isClaimed}
                onClick={() => {
                  if (isToday && !isClaimed) handleSignInToday();
                }}
                className={[
                  'cal-cell',
                  `cal-cell--${reward.tier}`,
                  isToday ? 'is-today' : '',
                  isToday && !isClaimed ? 'is-claimable' : '',
                  isClaimed ? 'is-claimed' : '',
                  isPastMissed ? 'is-missed' : '',
                  isFuture ? 'is-future' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                data-testid={isToday ? 'daily-checkin-today-cell' : undefined}
              >
                <span className="cal-cell__day">{day}</span>
                <div className="cal-cell__rewards">
                  <span className="cal-cell__gold">🪙{(reward.gold / 1000).toFixed(0)}k</span>
                  <span className="cal-cell__keys">🔑×{reward.keys}</span>
                </div>
                {isClaimed && (
                  <div className={`cal-stamp ${isJustStamped ? 'is-stamping' : ''}`}>
                    <span>★</span>
                    <small>{pick({ 'zh-TW': '已領', en: 'DONE', ja: '済' })}</small>
                  </div>
                )}
                {isToday && !isClaimed && (
                  <span className="cal-today-tag">
                    {pick({ 'zh-TW': '今日', en: 'TODAY', ja: '今日' })}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Footer CTA */}
        <footer className="cal-footer">
          <div className="cal-today-preview">
            <span>
              {pick({
                'zh-TW': `今日（${monthIdx + 1}/${todayDate}）獎勵：`,
                en: `Today (${monthIdx + 1}/${todayDate}) Reward:`,
                ja: `本日（${monthIdx + 1}/${todayDate}）の報酬：`,
              })}
            </span>
            <strong className="cal-today-preview__gold">🪙 +{todayReward.gold.toLocaleString()} G</strong>
            <strong className="cal-today-preview__keys">
              <GachaKeyIcon size={16} /> +{todayReward.keys}
            </strong>
          </div>

          <button
            type="button"
            className={`cal-signin-btn ${todayClaimed ? 'is-done' : ''}`}
            disabled={todayClaimed}
            onClick={handleSignInToday}
            data-testid="daily-checkin-claim-btn"
          >
            {todayClaimed
              ? pick({ 'zh-TW': '✔ 今日已完成星界簽到', en: '✔ Checked In Today', ja: '✔ 本日ログイン済み' })
              : pick({ 'zh-TW': '✨ 立即蓋章領取今日獎勵！', en: '✨ Check In & Claim Now!', ja: '✨ スタンプを押して受け取る！' })}
          </button>
        </footer>

        {toastMsg && (
          <div className="cal-toast" data-testid="daily-checkin-toast">
            {toastMsg}
          </div>
        )}
      </div>
    </div>
  );
};
