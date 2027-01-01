import React from 'react';
import type { AccountProgress, RunMode, RunResult } from '../types/game';
import { ACCOUNT_MAX_LEVEL, getXpForAccountLevel } from '../data/account';
import { getCharacterById } from '../data/characters';
import { getStageById } from '../data/stages';
import { FUSION_RECIPES, PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { CS, fmt, formatClock } from '../i18n/campaignStrings';
import type { ProgressUnlock } from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';

export interface ResultModalProps {
  result: RunResult;
  mode: RunMode;
  account?: AccountProgress;
  unlocks: ProgressUnlock[];
  isNewBestClear: boolean;
  reduceEffects: boolean;
  onPlayAgain: () => void;
  onNextStage: (() => void) | null;
  onOpenTalents: () => void;
  onReturnSetup: () => void;
}

const formatDuration = formatClock;
const CONFETTI_COUNT = 28;
const CONFETTI_COLORS = ['#f7dfa4', '#f3b8d0', '#a78bfa', '#7dd3fc', '#6ee7b7', '#ffffff'];

export const ResultModal: React.FC<ResultModalProps> = ({
  result,
  mode,
  account,
  unlocks,
  isNewBestClear,
  reduceEffects,
  onPlayAgain,
  onNextStage,
  onOpenTalents,
  onReturnSetup,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;
  const char = getCharacterById(result.characterId);
  const stage = getStageById(result.stageId);
  const isEndless = mode === 'endless';
  const isClear = result.victory && !isEndless;
  const clearTime = result.clearTimeSec ?? result.elapsedSec;

  const accountXpEarned = result.accountXpEarned ?? 0;
  const keysEarned = result.keysEarned ?? 0;
  const starsEarnedThisRun = result.starsEarnedThisRun ?? 0;
  const newlyClaimedStarTiers = result.newlyClaimedStarTiers ?? [];
  const starBonusGold = result.starBonusGold ?? 0;
  const starBonusXp = result.starBonusXp ?? 0;
  const accountLevelBefore = result.accountLevelBefore ?? account?.level ?? 1;
  const accountLevelAfter = result.accountLevelAfter ?? account?.level ?? accountLevelBefore;
  const leveledUpAccount = accountLevelAfter > accountLevelBefore;
  const acLevel = account?.level ?? accountLevelAfter;
  const acIsMax = acLevel >= ACCOUNT_MAX_LEVEL;
  const acXpNeeded = getXpForAccountLevel(acLevel);
  const acXpCurrent = account?.xp ?? 0;
  const acXpRatio = acIsMax
    ? 1
    : Math.max(0, Math.min(1, acXpNeeded > 0 ? acXpCurrent / acXpNeeded : 0));

  const headline = isEndless
    ? fmt(pick(CS.endlessSummary), { stage: pick(stage.name) })
    : result.victory
      ? pick({ 'zh-TW': '星界凱旋・關卡制霸！', en: 'Stage Cleared!', ja: 'ステージ制覇！' })
      : pick({ 'zh-TW': '撤退結算・捲土重來', en: 'Fallen in Battle', ja: '戦闘終了・撤退' });

  return (
    <div
      className={`modal-backdrop result-backdrop ${isClear ? 'result-backdrop--clear' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={headline}
    >
      {isClear && (
        <div className="clear-celebration" aria-hidden="true">
          <div className="clear-celebration__flash" />
          <div className="clear-celebration__rays" />
          <div className="clear-celebration__stamp">{pick(CS.stageClear)}</div>
          {!reduceEffects && (
            <div className="clear-celebration__confetti">
              {Array.from({ length: CONFETTI_COUNT }).map((_, i) => (
                <span
                  key={i}
                  style={
                    {
                      left: `${(i * 37) % 100}%`,
                      background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                      animationDelay: `${(i % 7) * 120}ms`,
                      animationDuration: `${2400 + (i % 5) * 260}ms`,
                      '--confetti-drift': `${((i % 9) - 4) * 22}px`,
                      '--confetti-spin': `${(i % 2 ? 1 : -1) * (360 + (i % 4) * 180)}deg`,
                    } as React.CSSProperties
                  }
                />
              ))}
            </div>
          )}
        </div>
      )}
      <div className={`modal-panel result-modal-panel ${isClear ? 'modal-panel--clear' : ''}`} data-testid="result-modal">
        <div className="modal-body">
          <div className="result-hero">
            <div className="result-portrait">
              <img
                src={`${baseUrl}${char.sprites.portrait}`}
                alt={pick(char.name)}
              />
            </div>

            <div className="result-heading">
              {(result.newRecord || isNewBestClear) && (
                <span className="record-badge">
                  ✦{' '}
                  {isNewBestClear
                    ? pick(CS.newBestClear)
                    : pick({
                        'zh-TW': '刷新最佳紀錄！',
                        en: 'NEW RECORD!',
                        ja: '新記録達成！',
                      })}{' '}
                  ✦
                </span>
              )}
              <h2
                className={`result-title ${
                  result.victory || isEndless
                    ? 'result-title--victory'
                    : 'result-title--defeat'
                }`}
              >
                {headline}
              </h2>
              <div style={{ fontSize: '0.9rem', color: 'var(--parchment-muted)' }}>
                {pick(char.name)} · {pick(stage.name)}
              </div>
            </div>
          </div>

          <div className="result-metrics">
            <div className="result-metric result-metric--time" data-testid="result-metric-time">
              <div className="result-metric__label">
                {isClear
                  ? pick(CS.clearTime)
                  : isEndless
                    ? pick(CS.endlessSurvived)
                    : pick({ 'zh-TW': '存活時間', en: 'Time Survived', ja: '生存時間' })}
              </div>
              <div className="result-metric__val">{formatDuration(isClear ? clearTime : result.elapsedSec)}</div>
              {isClear && (result.finalBossTimeSec ?? 0) > 0 && (
                <div className="result-metric__sub">
                  {pick(CS.overtime)} +{formatDuration(result.finalBossTimeSec ?? 0)}
                </div>
              )}
            </div>

            {!isEndless && (
              <div className="result-metric result-metric--stars-mobile" data-testid="result-metric-stars-mobile">
                <div className="result-metric__label">
                  {pick({ 'zh-TW': '通關星級', en: 'Stage Stars', ja: 'クリア星' })}
                </div>
                <div className="result-metric__val result-metric__stars-val" aria-label={`${starsEarnedThisRun} / 3 Stars`}>
                  {[1, 2, 3].map((tier) => (
                    <span
                      key={tier}
                      className={`result-mini-star ${starsEarnedThisRun >= tier ? 'is-earned' : ''}`}
                    >
                      {starsEarnedThisRun >= tier ? '★' : '☆'}
                    </span>
                  ))}
                </div>
                {keysEarned > 0 && (
                  <div className="result-metric__sub result-metric__keys-sub">
                    🔑 +{keysEarned}
                  </div>
                )}
              </div>
            )}

            <div className="result-metric">
              <div className="result-metric__label">
                {pick({ 'zh-TW': '擊破魔物', en: 'Enemies Defeated', ja: '撃破数' })}
              </div>
              <div className="result-metric__val">{result.kills.toLocaleString()}</div>
            </div>

            <div className="result-metric">
              <div className="result-metric__label">
                {pick({ 'zh-TW': '達成等級', en: 'Level Reached', ja: '到達レベル' })}
              </div>
              <div className="result-metric__val">LV {result.level}</div>
            </div>
          </div>

          {!isEndless && (
            <div className="result-stars-card result-stars-card--desktop" data-testid="result-stars-card">
              <div className="result-stars-row" aria-label={`${starsEarnedThisRun} / 3 Stars`}>
                {([
                  { tier: 1, label: '10:00', keys: 5 },
                  { tier: 2, label: '20:00', keys: 5 },
                  { tier: 3, label: '30:00 CLEAR', keys: 10 },
                ] as const).map((st) => {
                  const earned = starsEarnedThisRun >= st.tier;
                  const isNew = newlyClaimedStarTiers.includes(st.tier);
                  return (
                    <div
                      key={st.tier}
                      className={`result-star-badge ${earned ? 'is-earned' : ''} ${isNew ? 'is-new' : ''}`}
                    >
                      <span className="result-star-badge__icon">{earned ? '★' : '☆'}</span>
                      <span className="result-star-badge__label">{st.label}</span>
                      {isNew && <span className="result-star-badge__new">NEW +{st.keys}🔑</span>}
                    </div>
                  );
                })}
              </div>
              {keysEarned > 0 && (
                <div className="result-stars-reward">
                  <span>🔑 +{keysEarned}</span>
                  {starBonusGold > 0 && <span>🪙 +{starBonusGold.toLocaleString()}</span>}
                  {starBonusXp > 0 && <span>★ +{starBonusXp.toLocaleString()} XP</span>}
                </div>
              )}
            </div>
          )}

          {unlocks.length > 0 && (
            <div className="unlock-reveal">
              <span className="unlock-reveal__label">✦ {pick(CS.unlockedThisRun)} ✦</span>
              <div className="unlock-reveal__list">
                {unlocks.map((u, i) => {
                  const s = getStageById(u.stageId);
                  return (
                    <div
                      key={`${u.kind}-${u.stageId}`}
                      className={`unlock-card unlock-card--${u.kind}`}
                      style={{ animationDelay: `${600 + i * 260}ms` }}
                    >
                      <span className="unlock-card__lock" aria-hidden="true">
                        <span className="unlock-card__shackle" />
                        <span className="unlock-card__body" />
                      </span>
                      <span className="unlock-card__text">
                        <span className="unlock-card__title">
                          {pick(u.kind === 'endless' ? CS.unlockEndlessTitle : CS.unlockTitle)}
                        </span>
                        <span className="unlock-card__desc">
                          {fmt(pick(u.kind === 'endless' ? CS.unlockEndless : CS.unlockCampaign), {
                            stage: pick(s.name),
                          })}
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(accountXpEarned > 0 || account) && (
            <div
              className={`result-account-card ${
                leveledUpAccount ? 'result-account-card--levelup' : ''
              }`}
            >
              {leveledUpAccount && (
                <div className="result-account-banner">
                  ★{' '}
                  {pick({
                    'zh-TW': `帳號等級提升！· LV ${accountLevelBefore} → LV ${accountLevelAfter}`,
                    en: `ACCOUNT LEVEL UP! · LV ${accountLevelBefore} → LV ${accountLevelAfter}`,
                    ja: `アカウントレベルアップ！· LV ${accountLevelBefore} → LV ${accountLevelAfter}`,
                  })}{' '}
                  ★
                </div>
              )}

              <div className="result-account-row">
                <span className="result-account-row__lv">
                  ★{' '}
                  {pick({
                    'zh-TW': `帳號 LV ${acLevel}`,
                    en: `AC LV ${acLevel}`,
                    ja: `AC LV ${acLevel}`,
                  })}
                </span>
                {accountXpEarned > 0 && (
                  <span className="result-account-row__gain">
                    +{accountXpEarned.toLocaleString()} XP
                  </span>
                )}
                <span className="result-account-row__cap">
                  {acIsMax
                    ? pick({ 'zh-TW': '已滿級', en: 'MAX', ja: '上限' })
                    : `${acXpCurrent.toLocaleString()} / ${acXpNeeded.toLocaleString()} XP`}
                </span>
              </div>

              <div className="account-meter-bar account-meter-bar--sm" aria-hidden="true">
                <div
                  className="account-meter-bar__fill"
                  style={{ transform: `scaleX(${acXpRatio})` }}
                />
              </div>
            </div>
          )}

          <div className="gold-breakdown">
            <div className="gold-breakdown__row">
              <span>
                🪙 {pick({ 'zh-TW': '戰場拾取金幣', en: 'Gold Collected', ja: '獲得ゴールド' })}
              </span>
              <span>+{result.goldCollected.toLocaleString()}</span>
            </div>

            {result.stageClearBonus > 0 && (
              <div className="gold-breakdown__row">
                <span>
                  🏆 {pick({ 'zh-TW': '關卡通關獎勵', en: 'Stage Clear Bonus', ja: 'ステージクリア報酬' })}
                </span>
                <span>+{result.stageClearBonus.toLocaleString()}</span>
              </div>
            )}

            {result.milestoneBonus > 0 && (
              <div className="gold-breakdown__row">
                <span>
                  ∞ {pick({ 'zh-TW': '無限生存里程碑獎勵', en: 'Endless Milestone Bonus', ja: '無限生存マイルストーン報酬' })}
                </span>
                <span>+{result.milestoneBonus.toLocaleString()}</span>
              </div>
            )}

            <div className="gold-breakdown__row gold-breakdown__row--total">
              <span>
                ✦ {pick({ 'zh-TW': '本次總計入帳金幣', en: 'Total Gold Earned', ja: '合計獲得ゴールド' })}
              </span>
              <span>+{result.totalGoldEarned.toLocaleString()} 🪙</span>
            </div>
          </div>

          <div className="build-overview">
            <span className="build-overview__label">
              {pick({ 'zh-TW': '最終構築一覽', en: 'Final Build', ja: '最終ビルド' })}
            </span>
            <div className="build-chips">
              {result.weapons.map((slot) => {
                const w = WEAPONS[slot.id];
                const fusion =
                  slot.isFusion && slot.fusionId ? FUSION_RECIPES[slot.fusionId] : undefined;
                const isFusion = Boolean(fusion);
                const isUltra = Boolean(slot.isUltra);
                return (
                  <span
                    key={`w-${slot.id}`}
                    className={`build-chip ${
                      isFusion
                        ? 'build-chip--ultra build-chip--fusion'
                        : isUltra
                          ? 'build-chip--ultra'
                          : ''
                    }`}
                    style={
                      isFusion
                        ? {
                            borderColor: 'rgba(251, 113, 133, 0.9)',
                            background:
                              'linear-gradient(135deg, rgba(159, 18, 57, 0.55), rgba(180, 83, 9, 0.45))',
                          }
                        : undefined
                    }
                  >
                    <span>{fusion?.icon ?? w?.icon ?? '✦'}</span>
                    <span>
                      {fusion
                        ? pick(fusion.name)
                        : w
                          ? pick(isUltra && w.evolvedName ? w.evolvedName : w.name)
                          : slot.id}
                    </span>
                    <span className="build-chip__lv">
                      {isFusion ? '★ FUSION' : isUltra ? '★ ULTRA' : `Lv ${slot.level}`}
                    </span>
                  </span>
                );
              })}
              {result.passives.map((slot) => {
                const p = PASSIVES[slot.id];
                return (
                  <span key={`p-${slot.id}`} className="build-chip">
                    <span>{p?.icon ?? '✧'}</span>
                    <span>{p ? pick(p.name) : slot.id}</span>
                    <span className="build-chip__lv">Lv {slot.level}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer result-footer">
          <button
            type="button"
            className="btn-velvet result-footer__return"
            data-testid="result-return-btn"
            onClick={() => {
              soundEngine.playUiClick();
              onReturnSetup();
            }}
          >
            ← {pick({ 'zh-TW': '返回整備室', en: 'Return to Setup', ja: '出撃準備室へ' })}
          </button>

          <div className="save-btn-row result-footer__actions">
            <button
              type="button"
              className="btn-velvet"
              data-testid="result-talents-btn"
              onClick={() => {
                soundEngine.playUiClick();
                onOpenTalents();
              }}
            >
              ✧ {pick({ 'zh-TW': '天賦強化殿堂', en: 'Talent Shop', ja: '天賦強化' })}
            </button>

            <button
              type="button"
              className={onNextStage && result.victory ? 'btn-velvet' : 'btn-gold'}
              data-testid="result-again-btn"
              onClick={() => {
                soundEngine.playUiClick();
                onPlayAgain();
              }}
            >
              ⚔ {pick({ 'zh-TW': '再戰一場', en: 'Play Again', ja: 'もう一度出撃' })}
            </button>

            {onNextStage && result.victory && (
              <button
                type="button"
                className="btn-gold result-next-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onNextStage();
                }}
              >
                ➜ {pick(CS.nextStage)}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
