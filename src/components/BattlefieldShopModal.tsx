import React from 'react';
import type { BattlefieldShopItem, BattlefieldShopItemId } from '../types/game';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface BattlefieldShopModalProps {
  runGold: number;
  items: BattlefieldShopItem[];
  merchantNearby?: boolean;
  onBuy: (id: BattlefieldShopItemId) => void;
  onClose: () => void;
}

export const BattlefieldShopModal: React.FC<BattlefieldShopModalProps> = ({
  runGold,
  items,
  merchantNearby = false,
  onBuy,
  onClose,
}) => {
  const { pick } = useI18n();

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '戰地補給商店',
        en: 'Battlefield Stat Shop',
        ja: '戦地補給ショップ',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playUiClick();
          onClose();
        }
      }}
    >
      <div className="modal-panel modal-panel--wide bshop-panel">
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              ⚖{' '}
              {pick({
                'zh-TW': '戰地補給商店',
                en: 'Battlefield Supply Shrine',
                ja: '戦地補給ショップ',
              })}
            </h2>
            <p className="modal-header__sub">
              {merchantNearby
                ? pick({
                    'zh-TW': '✦ 已抵達商會祭壇・消耗本場金幣即刻強化戰力（按 B 或 Esc 繼續戰鬥）',
                    en: '✦ At Merchant Shrine · Spend Run Gold for instant combat upgrades (Press B or Esc to resume)',
                    ja: '✦ 商人祭壇に到着・所持ゴールドで即時強化（B または Esc で戦闘再開）',
                  })
                : pick({
                    'zh-TW': '消耗本場拾取的金幣即刻購買常數強化與緊急治療（按 B 或 Esc 繼續戰鬥）',
                    en: 'Spend Run Gold for immediate combat upgrades & emergency healing (Press B or Esc to resume)',
                    ja: '獲得ゴールドを消費して即座にステータス強化・回復（B または Esc で戦闘再開）',
                  })}
            </p>
          </div>

          <div className="bshop-header-right">
            <div
              className="gold-pill bshop-gold-pill"
              title={pick({ 'zh-TW': '本場持有金幣', en: 'Current Run Gold', ja: '現在の獲得ゴールド' })}
            >
              <span aria-hidden="true">🪙</span>
              <span>{runGold.toLocaleString()}</span>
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
          <div className="bshop-grid">
            {items.map((item) => {
              const isMaxed = item.maxPurchases > 0 && item.purchased >= item.maxPurchases;
              const canAfford = !isMaxed && runGold >= item.cost;
              const isFeatured = item.id === 'bshop_extra_slot';

              return (
                <article
                  key={item.id}
                  className={`bshop-card ${isFeatured ? 'bshop-card--featured' : ''} ${isMaxed ? 'bshop-card--maxed' : ''}`}
                  style={{ '--bshop-accent': item.accentColor } as React.CSSProperties}
                >
                  <div className="bshop-card__top">
                    <div className="bshop-card__icon" aria-hidden="true">
                      {item.icon}
                    </div>
                    <div className="bshop-card__meta">
                      <div className="bshop-card__head">
                        <span className="bshop-card__name">{pick(item.name)}</span>
                        <span className="bshop-card__count">
                          {isFeatured
                            ? `${4 + item.purchased} / 6`
                            : item.maxPurchases > 0
                              ? `x${item.purchased} / ${item.maxPurchases}`
                              : `x${item.purchased}`}
                        </span>
                      </div>
                      <p className="bshop-card__desc">{pick(item.description)}</p>
                    </div>
                  </div>

                  <div className="bshop-card__bottom">
                    <span className="bshop-card__price-hint">
                      {isMaxed
                        ? pick({ 'zh-TW': '已達上限', en: 'MAXED', ja: '上限到達' })
                        : isFeatured
                          ? pick({
                              'zh-TW': '✦ 奢華擴容・武器＋被動同時 +1',
                              en: '✦ Luxury Expansion · Weapon & Passive +1',
                              ja: '✦ 豪華拡張・武器＆パッシブ同時 +1',
                            })
                          : pick({ 'zh-TW': '即時生效', en: 'Instant', ja: '即時適用' })}
                    </span>

                    {isMaxed ? (
                      <span className="status-badge">
                        ✓ {pick({ 'zh-TW': '已滿階', en: 'MAX', ja: '最大' })}
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn-gold bshop-card__btn"
                        disabled={!canAfford}
                        onClick={() => {
                          soundEngine.unlock();
                          if (canAfford) {
                            soundEngine.playUiClick();
                            onBuy(item.id);
                          }
                        }}
                      >
                        <span aria-hidden="true">🪙</span>
                        <span>{item.cost.toLocaleString()}</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        <div className="modal-footer">
          <div className="bshop-footer-hint">
            <span className="bshop-keycap">B</span> / <span className="bshop-keycap">ESC</span>{' '}
            {pick({
              'zh-TW': '關閉戰地商店並恢復戰鬥',
              en: 'Close shop & resume battle',
              ja: 'ショップを閉じて戦闘再開',
            })}
          </div>

          <button
            type="button"
            className="btn-gold"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
          >
            ⚔ {pick({ 'zh-TW': '返回戰鬥', en: 'Resume Battle', ja: '戦闘に戻る' })}
          </button>
        </div>
      </div>
    </div>
  );
};
