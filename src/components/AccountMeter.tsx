import React, { useEffect, useMemo } from 'react';
import type { AccountProgress, SaveData, ShopItemId } from '../types/game';
import {
  ACCOUNT_MAX_LEVEL,
  ACCOUNT_UNLOCK_MILESTONES,
  getXpForAccountLevel,
} from '../data/account';
import { getShopItemById, getShopItemCost, getShopItemRank } from '../data/shop';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface AccountBadgeProps {
  account: AccountProgress;
  onClick: () => void;
  compact?: boolean;
}

export const AccountBadge: React.FC<AccountBadgeProps> = ({
  account,
  onClick,
  compact = false,
}) => {
  const { pick } = useI18n();
  const isMax = account.level >= ACCOUNT_MAX_LEVEL;
  const needed = getXpForAccountLevel(account.level);
  const ratio = isMax ? 1 : Math.max(0, Math.min(1, needed > 0 ? account.xp / needed : 0));

  const title = isMax
    ? pick({
        'zh-TW': `帳號等級 LV ${account.level}（已達上限）· 點擊查看解鎖進度`,
        en: `Account LV ${account.level} (MAX) · Click to view Unlock Meter`,
        ja: `アカウント LV ${account.level}（上限）· クリックで解放進度を確認`,
      })
    : pick({
        'zh-TW': `帳號等級 LV ${account.level}（${account.xp.toLocaleString()} / ${needed.toLocaleString()} XP）· 點擊查看解鎖進度`,
        en: `Account LV ${account.level} (${account.xp.toLocaleString()} / ${needed.toLocaleString()} XP) · Click to view Unlock Meter`,
        ja: `アカウント LV ${account.level}（${account.xp.toLocaleString()} / ${needed.toLocaleString()} XP）· クリックで解放進度を確認`,
      });

  return (
    <button
      type="button"
      className={`account-badge ${compact ? 'account-badge--compact' : ''}`}
      title={title}
      onClick={() => {
        soundEngine.unlock();
        soundEngine.playUiClick();
        onClick();
      }}
    >
      <span className="account-badge__top">
        <span className="account-badge__star" aria-hidden="true">
          ★
        </span>
        <span className="account-badge__lv">
          {pick({
            'zh-TW': `帳號 LV ${account.level}`,
            en: `AC LV ${account.level}`,
            ja: `AC LV ${account.level}`,
          })}
        </span>
      </span>
      <span className="account-badge__bar" aria-hidden="true">
        <span
          className="account-badge__fill"
          style={{ transform: `scaleX(${ratio})` }}
        />
      </span>
    </button>
  );
};

export interface AccountMeterModalProps {
  account: AccountProgress;
  save: SaveData;
  onOpenShop?: () => void;
  onClose: () => void;
}

export const AccountMeterModal: React.FC<AccountMeterModalProps> = ({
  account,
  save,
  onOpenShop,
  onClose,
}) => {
  const { pick } = useI18n();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const ownedSet = useMemo(
    () => new Set<ShopItemId>(save.shop?.owned ?? []),
    [save.shop?.owned],
  );

  const isMax = account.level >= ACCOUNT_MAX_LEVEL;
  const xpNeeded = getXpForAccountLevel(account.level);
  const xpRatio = isMax
    ? 1
    : Math.max(0, Math.min(1, xpNeeded > 0 ? account.xp / xpNeeded : 0));

  const nextMilestone = useMemo(
    () => ACCOUNT_UNLOCK_MILESTONES.find((m) => m.level > account.level) ?? null,
    [account.level],
  );

  const unlockedMilestoneCount = useMemo(
    () => ACCOUNT_UNLOCK_MILESTONES.filter((m) => account.level >= m.level).length,
    [account.level],
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '帳號等級與解鎖進度儀',
        en: 'Account Level & Unlock Meter',
        ja: 'アカウントレベル・解放進度メーター',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel modal-panel--wide account-meter-panel panel-themed panel-themed--common"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_common.webp")` }}
        data-testid="account-meter-modal"
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              ★{' '}
              {pick({
                'zh-TW': '帳號等級與超限解鎖儀',
                en: 'Account Level & Unlock Meter',
                ja: 'アカウントレベル・解放メーター',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW':
                  '透過出擊擊殺魔物、討伐頭目與通關累積帳號經驗，逐步解鎖軍械商店中的 ULTRA 超限藍圖、聖遺物與試煉契約',
                en: 'Earn Account XP from every run to unlock Ultra Blueprints, high-tier Relics, Armory Masteries, and Challenge Seals in the Reliquary Shop',
                ja: '出撃・撃破・ボス討伐でアカウントXPを獲得し、武器庫ショップのULTRA設計図や聖遺物・試練契約を段階解放しよう',
              })}
            </p>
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

        <div className="modal-body">
          <div className="account-meter-hero">
            <div className="account-meter-crest">
              <span className="account-meter-crest__eyebrow">
                {pick({ 'zh-TW': '帳號等級', en: 'ACCOUNT', ja: 'アカウント' })}
              </span>
              <span className="account-meter-crest__lv">LV {account.level}</span>
              <span className="account-meter-crest__cap">/ {ACCOUNT_MAX_LEVEL}</span>
            </div>

            <div className="account-meter-progress">
              <div className="account-meter-progress__head">
                <span className="account-meter-progress__label">
                  {isMax
                    ? pick({
                        'zh-TW': '已達最高帳號等級',
                        en: 'Maximum Account Level Reached',
                        ja: 'アカウントレベル上限到達',
                      })
                    : pick({
                        'zh-TW': `距離 LV ${account.level + 1}`,
                        en: `Progress to LV ${account.level + 1}`,
                        ja: `LV ${account.level + 1} まで`,
                      })}
                </span>
                <span className="account-meter-progress__nums">
                  {isMax
                    ? pick({
                        'zh-TW': `累計 ${account.totalXp.toLocaleString()} XP`,
                        en: `${account.totalXp.toLocaleString()} TOTAL XP`,
                        ja: `累計 ${account.totalXp.toLocaleString()} XP`,
                      })
                    : `${account.xp.toLocaleString()} / ${xpNeeded.toLocaleString()} XP`}
                </span>
              </div>

              <div className="account-meter-bar">
                <div
                  className="account-meter-bar__fill"
                  style={{ transform: `scaleX(${xpRatio})` }}
                />
              </div>

              <div className="account-meter-progress__meta">
                <span>
                  {pick({ 'zh-TW': '累計帳號經驗', en: 'Total Account XP', ja: '累計アカウントXP' })}:{' '}
                  <strong>{account.totalXp.toLocaleString()}</strong>
                </span>
                <span>·</span>
                <span>
                  {pick({ 'zh-TW': '已解鎖里程碑', en: 'Milestones Unlocked', ja: '解放済みマイルストーン' })}:{' '}
                  <strong>
                    {unlockedMilestoneCount} / {ACCOUNT_UNLOCK_MILESTONES.length}
                  </strong>
                </span>
                {nextMilestone && (
                  <>
                    <span>·</span>
                    <span className="account-meter-next">
                      {pick({ 'zh-TW': '下一解鎖', en: 'Next Unlock', ja: '次の解放' })}:{' '}
                      <strong>
                        LV {nextMilestone.level} · {pick(nextMilestone.title)}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="account-meter-track">
            {ACCOUNT_UNLOCK_MILESTONES.map((milestone) => {
              const unlocked = account.level >= milestone.level;
              const isNext = nextMilestone?.level === milestone.level;

              return (
                <div
                  key={milestone.level}
                  className={`account-meter-node ${
                    unlocked
                      ? 'account-meter-node--unlocked'
                      : isNext
                        ? 'account-meter-node--next'
                        : 'account-meter-node--locked'
                  }`}
                  style={{ '--ms-accent': milestone.accentColor } as React.CSSProperties}
                >
                  <div className="account-meter-node__rail">
                    <div className="account-meter-node__lv">LV {milestone.level}</div>
                    <div className="account-meter-node__state">
                      {unlocked
                        ? `✓ ${pick({ 'zh-TW': '已解鎖', en: 'UNLOCKED', ja: '解放済' })}`
                        : isNext
                          ? `◈ ${pick({ 'zh-TW': '下一目標', en: 'NEXT', ja: '次の目標' })}`
                          : `🔒 ${pick({ 'zh-TW': '未解鎖', en: 'LOCKED', ja: '未解放' })}`}
                    </div>
                  </div>

                  <div className="account-meter-node__body">
                    <div className="account-meter-node__head">
                      <span className="account-meter-node__icon" aria-hidden="true">
                        {milestone.icon}
                      </span>
                      <div className="account-meter-node__titles">
                        <div className="account-meter-node__title">{pick(milestone.title)}</div>
                        <div className="account-meter-node__summary">
                          {pick(milestone.summary)}
                        </div>
                      </div>
                    </div>

                    <div className="account-meter-items">
                      {milestone.shopItemIds.map((itemId) => {
                        const def = getShopItemById(itemId);
                        if (!def) return null;
                        const isMultiRank = def.category !== 'consumable' && def.maxQuantity > 1;
                        const currentRank = isMultiRank
                          ? getShopItemRank(save.shop, itemId)
                          : ownedSet.has(itemId)
                            ? 1
                            : 0;
                        const isMaxed = isMultiRank
                          ? currentRank >= def.maxQuantity
                          : ownedSet.has(itemId);
                        const nextCost = isMultiRank
                          ? getShopItemCost(def, currentRank)
                          : def.cost;
                        const isUltra = def.category === 'ultra';
                        return (
                          <div
                            key={itemId}
                            className={`account-meter-item ${
                              isUltra ? 'account-meter-item--ultra' : ''
                            } ${isMaxed ? 'account-meter-item--owned' : ''} ${
                              !unlocked ? 'account-meter-item--locked' : ''
                            }`}
                          >
                            <span className="account-meter-item__icon" aria-hidden="true">
                              {def.icon}
                            </span>
                            <span className="account-meter-item__name">{pick(def.name)}</span>
                            <span className="account-meter-item__cost">
                              {isMultiRank
                                ? isMaxed
                                  ? `✓ ${pick({
                                      'zh-TW': `已滿級 (${currentRank}/${def.maxQuantity})`,
                                      en: `MAXED (${currentRank}/${def.maxQuantity})`,
                                      ja: `最大 (${currentRank}/${def.maxQuantity})`,
                                    })}`
                                  : currentRank > 0
                                    ? `${pick({
                                        'zh-TW': `等級 ${currentRank}/${def.maxQuantity}`,
                                        en: `Rank ${currentRank}/${def.maxQuantity}`,
                                        ja: `ランク ${currentRank}/${def.maxQuantity}`,
                                      })} · 🪙 ${nextCost.toLocaleString()}`
                                    : `🪙 ${nextCost.toLocaleString()}`
                                : isMaxed
                                  ? `✓ ${pick({ 'zh-TW': '已持有', en: 'OWNED', ja: '所持' })}`
                                  : `🪙 ${def.cost.toLocaleString()}`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="modal-footer">
          <div className="shop-summary">
            <span>
              {pick({ 'zh-TW': '目前持有金幣', en: 'Current Gold', ja: '所持ゴールド' })}:{' '}
              <strong>🪙 {save.gold.toLocaleString()}</strong>
            </span>
          </div>

          <div className="save-btn-row">
            {onOpenShop && (
              <button
                type="button"
                className="btn-gold"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                  onOpenShop();
                }}
              >
                ⚜ {pick({ 'zh-TW': '前往軍械商店', en: 'Open Reliquary Shop', ja: '武器庫ショップへ' })}
              </button>
            )}
            <button
              type="button"
              className="btn-velvet"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
            >
              {pick({ 'zh-TW': '關閉', en: 'Close', ja: '閉じる' })}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
