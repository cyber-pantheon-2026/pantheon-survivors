import React, { useEffect, useMemo, useState } from 'react';
import type { AccountProgress, SaveData, TalentDef, TalentId } from '../types/game';
import { ACCOUNT_MAX_LEVEL, getXpForAccountLevel } from '../data/account';
import {
  BASE_TALENTS,
  LEVEL_TALENTS,
  getTalentCost,
  getTotalSpentTalentGold,
} from '../data/talents';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface TalentShopModalProps {
  save: SaveData;
  account: AccountProgress;
  onBuyTalent: (talentId: TalentId) => void;
  onRefundAll: () => void;
  onClose: () => void;
}

type TalentTab = 'base' | 'level';

export const TalentShopModal: React.FC<TalentShopModalProps> = ({
  save,
  account,
  onBuyTalent,
  onRefundAll,
  onClose,
}) => {
  const { pick } = useI18n();
  const [activeTab, setActiveTab] = useState<TalentTab>('base');
  const [confirmRefund, setConfirmRefund] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const spentGold = getTotalSpentTalentGold(save.talents);

  const isAccountMax = account.level >= ACCOUNT_MAX_LEVEL;
  const nextLevelXp = getXpForAccountLevel(account.level);
  const accountXpRatio = isAccountMax
    ? 1
    : Math.max(0, Math.min(1, nextLevelXp > 0 ? account.xp / nextLevelXp : 0));

  const unlockedLevelTalentCount = useMemo(
    () =>
      LEVEL_TALENTS.filter(
        (talent) => account.level >= (talent.requiredAccountLevel ?? 1),
      ).length,
    [account.level],
  );

  const nextLockedLevelTalent = useMemo(
    () =>
      LEVEL_TALENTS.find(
        (talent) => account.level < (talent.requiredAccountLevel ?? 1),
      ) ?? null,
    [account.level],
  );

  const visibleTalents: TalentDef[] =
    activeTab === 'base' ? BASE_TALENTS : LEVEL_TALENTS;

  const renderTalentCard = (talent: TalentDef) => {
    const currentRank = Math.max(
      0,
      Math.min(talent.maxRank, save.talents[talent.id] ?? 0),
    );
    const isMaxed = currentRank >= talent.maxRank;
    const reqLv = talent.requiredAccountLevel ?? 1;
    const isLevelTier = talent.tier === 'level' || reqLv > 1;
    const isLocked = isLevelTier && account.level < reqLv;
    const nextCost = isMaxed ? 0 : getTalentCost(talent, currentRank);
    const canAfford = !isMaxed && !isLocked && save.gold >= nextCost;

    const lockLabel = pick({
      'zh-TW': `需要帳號 LV ${reqLv}`,
      en: `Requires Account LV ${reqLv}`,
      ja: `アカウント LV ${reqLv} 必要`,
    });

    const cardClass = [
      'talent-card',
      isLevelTier ? 'talent-card--level' : '',
      isMaxed ? 'talent-card--maxed' : '',
      isLocked ? 'talent-card--locked' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div key={talent.id} className={cardClass}>
        <div className="talent-card__top">
          <div className="talent-card__icon" aria-hidden="true">
            {talent.icon}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="talent-card__head-row">
              <div className="talent-card__name">{pick(talent.name)}</div>
              {isLevelTier && (
                <span
                  className={`talent-req-pill ${
                    isLocked ? 'talent-req-pill--locked' : 'talent-req-pill--unlocked'
                  }`}
                  title={lockLabel}
                >
                  {isLocked ? `🔒 LV ${reqLv}` : `★ LV ${reqLv}`}
                </span>
              )}
            </div>
            <div className="talent-card__per-rank">{pick(talent.perRankLabel)}</div>
            <p className="talent-card__desc">{pick(talent.description)}</p>
          </div>
        </div>

        {isLocked && (
          <div className="talent-lock-banner" role="status" title={lockLabel}>
            <span aria-hidden="true">🔒</span>
            <span>{lockLabel}</span>
          </div>
        )}

        <div className="talent-card__bottom">
          <div>
            <div
              className="rank-pips"
              aria-label={pick({
                'zh-TW': `等級 ${currentRank} / ${talent.maxRank}`,
                en: `Rank ${currentRank}/${talent.maxRank}`,
                ja: `ランク ${currentRank} / ${talent.maxRank}`,
              })}
            >
              {Array.from({ length: talent.maxRank }).map((_, idx) => (
                <span
                  key={idx}
                  className={`rank-pip ${
                    idx < currentRank ? 'rank-pip--filled' : ''
                  }`}
                />
              ))}
            </div>
            <div className="talent-card__rank-text">
              {pick({ 'zh-TW': '等級', en: 'Rank', ja: 'ランク' })} {currentRank} /{' '}
              {talent.maxRank}
            </div>
          </div>

          {isMaxed ? (
            <span className="status-badge">
              ✓ {pick({ 'zh-TW': '已滿級', en: 'MAXED', ja: '最大' })}
            </span>
          ) : (
            <button
              type="button"
              className={`btn-gold talent-buy-btn ${
                isLocked ? 'talent-buy-btn--locked' : ''
              }`}
              disabled={!canAfford}
              title={
                isLocked
                  ? lockLabel
                  : !canAfford
                    ? pick({
                        'zh-TW': `金幣不足（需要 ${nextCost.toLocaleString()}）`,
                        en: `Not enough Gold (needs ${nextCost.toLocaleString()})`,
                        ja: `ゴールド不足（必要：${nextCost.toLocaleString()} G）`,
                      })
                    : pick({
                        'zh-TW': `花費 ${nextCost.toLocaleString()} 金幣升級`,
                        en: `Upgrade for ${nextCost.toLocaleString()} Gold`,
                        ja: `${nextCost.toLocaleString()} G で強化`,
                      })
              }
              onClick={() => {
                soundEngine.unlock();
                if (!canAfford) return;
                soundEngine.playGold();
                setConfirmRefund(false);
                onBuyTalent(talent.id);
              }}
            >
              <span aria-hidden="true">{isLocked ? '🔒' : '🪙'}</span>
              <span>{nextCost.toLocaleString()}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '天賦強化殿堂',
        en: 'Celestial Talent Sanctum',
        ja: '天賦強化ショップ',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel modal-panel--wide panel-themed panel-themed--talents"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_gacha.webp")` }}
        data-testid="talents-modal"
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              ✧{' '}
              {pick({
                'zh-TW': '天賦強化殿堂',
                en: 'Celestial Talent Sanctum',
                ja: '天賦強化ショップ',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW': '永久強化所有角色屬性，隨時可 100% 全額重置退還金幣',
                en: 'Permanent upgrades shared across every heroine — 100% free refund anytime',
                ja: '全キャラクター共通の恒久強化。いつでも100%全額返金リセット可能',
              })}
            </p>
          </div>

          <div className="talent-header-pills" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              className="gold-pill shop-ac-pill"
              title={pick({
                'zh-TW': '目前帳號等級',
                en: 'Current Account Level',
                ja: '現在のアカウントレベル',
              })}
            >
              <span aria-hidden="true">★</span>
              <span>
                {pick({
                  'zh-TW': `帳號 LV ${account.level}`,
                  en: `AC LV ${account.level}`,
                  ja: `AC LV ${account.level}`,
                })}
              </span>
            </div>
            <div className="gold-pill">
              <span aria-hidden="true">🪙</span>
              <span>{save.gold.toLocaleString()}</span>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label={pick({ 'zh-TW': '關閉', en: 'Close', ja: '閉じる' })}
            >
              ✕
            </button>
          </div>
        </div>

        <div className="modal-body">
          <div
            className="talent-tabs"
            role="tablist"
            aria-label={pick({
              'zh-TW': '天賦分類',
              en: 'Talent Tiers',
              ja: '天賦カテゴリ',
            })}
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'base'}
              className={`talent-tab ${activeTab === 'base' ? 'talent-tab--active' : ''}`}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                setActiveTab('base');
              }}
            >
              <span>
                {pick({
                  'zh-TW': '基礎天賦',
                  en: 'Base Talents',
                  ja: '基礎天賦',
                })}
              </span>
              <span className="talent-tab__count">({BASE_TALENTS.length})</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'level'}
              className={`talent-tab talent-tab--level ${
                activeTab === 'level' ? 'talent-tab--active' : ''
              }`}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                setActiveTab('level');
              }}
            >
              <span aria-hidden="true">★</span>
              <span>
                {pick({
                  'zh-TW': '等級天賦',
                  en: 'Level Talents',
                  ja: 'レベル天賦',
                })}
              </span>
              <span className="talent-tab__count">
                ({unlockedLevelTalentCount}/{LEVEL_TALENTS.length})
              </span>
            </button>
          </div>

          {activeTab === 'level' && (
            <div className="talent-account-banner">
              <div className="talent-account-banner__crest">
                <span className="talent-account-banner__crest-eyebrow">
                  {pick({
                    'zh-TW': '星界帳號',
                    en: 'ACCOUNT',
                    ja: 'アカウント',
                  })}
                </span>
                <span className="talent-account-banner__crest-lv">
                  ★{' '}
                  {pick({
                    'zh-TW': `帳號 LV ${account.level}`,
                    en: `LV ${account.level}`,
                    ja: `LV ${account.level}`,
                  })}
                </span>
                <span className="talent-account-banner__crest-cap">
                  / {ACCOUNT_MAX_LEVEL}
                </span>
              </div>

              <div className="talent-account-banner__progress">
                <div className="talent-account-banner__head">
                  <span className="talent-account-banner__label">
                    {pick({
                      'zh-TW': '帳號等級解鎖進度（出擊結算獲得帳號經驗值）',
                      en: 'Account Level Progress (Earn Account XP from every run)',
                      ja: 'アカウントレベル解放進度（出撃リザルトでアカウントXPを獲得）',
                    })}
                  </span>
                  <span className="talent-account-banner__xp">
                    {isAccountMax
                      ? pick({
                          'zh-TW': '已達最高等級',
                          en: 'MAX LEVEL',
                          ja: '最大レベル',
                        })
                      : `${account.xp.toLocaleString()} / ${nextLevelXp.toLocaleString()} XP`}
                  </span>
                </div>

                <div
                  className="account-meter-bar"
                  role="progressbar"
                  aria-valuenow={isAccountMax ? nextLevelXp : account.xp}
                  aria-valuemin={0}
                  aria-valuemax={nextLevelXp}
                  aria-label={pick({
                    'zh-TW': '帳號經驗進度條',
                    en: 'Account XP progress bar',
                    ja: 'アカウント経験値プログレスバー',
                  })}
                >
                  <div
                    className="account-meter-bar__fill"
                    style={{ transform: `scaleX(${accountXpRatio})` }}
                  />
                </div>

                <div className="talent-account-banner__meta">
                  <span>
                    {pick({
                      'zh-TW': '累計總經驗值',
                      en: 'Total XP',
                      ja: '累計経験値',
                    })}
                    : <strong>{account.totalXp.toLocaleString()} XP</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  {nextLockedLevelTalent ? (
                    <span className="talent-account-banner__next">
                      🔒{' '}
                      {pick({
                        'zh-TW': `下一解鎖：帳號 LV ${nextLockedLevelTalent.requiredAccountLevel}「${pick(nextLockedLevelTalent.name)}」`,
                        en: `Next Unlock: Account LV ${nextLockedLevelTalent.requiredAccountLevel} — ${pick(nextLockedLevelTalent.name)}`,
                        ja: `次の解放：アカウント LV ${nextLockedLevelTalent.requiredAccountLevel}「${pick(nextLockedLevelTalent.name)}」`,
                      })}
                    </span>
                  ) : (
                    <span className="talent-account-banner__unlocked-all">
                      ✓{' '}
                      {pick({
                        'zh-TW': '所有等級天賦已全面解鎖！',
                        en: 'All Level Talents Unlocked!',
                        ja: '全てのレベル天賦が解放済み！',
                      })}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="talent-grid">{visibleTalents.map(renderTalentCard)}</div>
        </div>

        <div className="modal-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {!confirmRefund ? (
              <button
                type="button"
                className="btn-danger"
                disabled={spentGold <= 0}
                onClick={() => {
                  soundEngine.playUiClick();
                  setConfirmRefund(true);
                }}
              >
                ↺{' '}
                {pick({
                  'zh-TW': `全部重置並退還 ${spentGold.toLocaleString()} 金幣`,
                  en: `Refund All (${spentGold.toLocaleString()} Gold)`,
                  ja: `全額リセット（${spentGold.toLocaleString()} G 返還）`,
                })}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    soundEngine.playGold();
                    onRefundAll();
                    setConfirmRefund(false);
                  }}
                >
                  ✓{' '}
                  {pick({
                    'zh-TW': `確認退還 ${spentGold.toLocaleString()} 金幣`,
                    en: `Confirm 100% Refund (+${spentGold.toLocaleString()})`,
                    ja: `返還を確定（+${spentGold.toLocaleString()} G）`,
                  })}
                </button>
                <button
                  type="button"
                  className="btn-velvet"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setConfirmRefund(false);
                  }}
                >
                  {pick({ 'zh-TW': '取消', en: 'Cancel', ja: 'キャンセル' })}
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className="btn-velvet"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
          >
            {pick({ 'zh-TW': '完成並返回', en: 'Done', ja: '閉じる' })}
          </button>
        </div>
      </div>
    </div>
  );
};
