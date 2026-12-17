import React, { useEffect, useState } from 'react';
import type { SaveData, TalentId } from '../types/game';
import { TALENTS, getTalentCost, getTotalSpentTalentGold } from '../data/talents';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface TalentShopModalProps {
  save: SaveData;
  onBuyTalent: (talentId: TalentId) => void;
  onRefundAll: () => void;
  onClose: () => void;
}

export const TalentShopModal: React.FC<TalentShopModalProps> = ({
  save,
  onBuyTalent,
  onRefundAll,
  onClose,
}) => {
  const { pick } = useI18n();
  const [confirmRefund, setConfirmRefund] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const spentGold = getTotalSpentTalentGold(save.talents);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              ✧ {pick({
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

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="gold-pill">
              <span>🪙</span>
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
          <div className="talent-grid">
            {TALENTS.map((talent) => {
              const currentRank = Math.max(
                0,
                Math.min(talent.maxRank, save.talents[talent.id] ?? 0),
              );
              const isMaxed = currentRank >= talent.maxRank;
              const nextCost = isMaxed ? 0 : getTalentCost(talent, currentRank);
              const canAfford = !isMaxed && save.gold >= nextCost;

              return (
                <div
                  key={talent.id}
                  className={`talent-card ${isMaxed ? 'talent-card--maxed' : ''}`}
                >
                  <div className="talent-card__top">
                    <div className="talent-card__icon" aria-hidden="true">
                      {talent.icon}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="talent-card__name">{pick(talent.name)}</div>
                      <div className="talent-card__per-rank">
                        {pick(talent.perRankLabel)}
                      </div>
                      <p className="talent-card__desc">{pick(talent.description)}</p>
                    </div>
                  </div>

                  <div className="talent-card__bottom">
                    <div>
                      <div className="rank-pips" aria-label={`Rank ${currentRank}/${talent.maxRank}`}>
                        {Array.from({ length: talent.maxRank }).map((_, idx) => (
                          <span
                            key={idx}
                            className={`rank-pip ${
                              idx < currentRank ? 'rank-pip--filled' : ''
                            }`}
                          />
                        ))}
                      </div>
                      <div
                        style={{
                          fontSize: '0.7rem',
                          color: 'var(--parchment-dim)',
                          marginTop: 4,
                        }}
                      >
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
                        className="btn-gold talent-buy-btn"
                        disabled={!canAfford}
                        onClick={() => {
                          soundEngine.unlock();
                          soundEngine.playGold();
                          setConfirmRefund(false);
                          onBuyTalent(talent.id);
                        }}
                      >
                        <span>🪙</span>
                        <span>{nextCost.toLocaleString()}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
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
