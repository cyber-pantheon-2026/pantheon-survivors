import React, { useEffect, useMemo, useState } from 'react';
import type {
  LocalizedText,
  SaveData,
  ShopCategory,
  ShopItemDef,
  ShopItemId,
} from '../types/game';
import { SHOP_ITEMS } from '../data/shop';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface ShopModalProps {
  save: SaveData;
  onPurchaseItem: (itemId: ShopItemId) => void;
  onToggleItem: (itemId: ShopItemId) => void;
  onClose: () => void;
}

type ShopFilterTab = 'all' | ShopCategory;

const FILTER_TABS: Array<{ id: ShopFilterTab; label: LocalizedText }> = [
  { id: 'all', label: { 'zh-TW': '全部', en: 'All', ja: 'すべて' } },
  { id: 'relic', label: { 'zh-TW': '聖遺物', en: 'Relics', ja: '聖遺物' } },
  { id: 'armory', label: { 'zh-TW': '軍械專精', en: 'Armory', ja: '武器庫' } },
  { id: 'consumable', label: { 'zh-TW': '戰備道具', en: 'Consumables', ja: '消耗品' } },
  { id: 'modifier', label: { 'zh-TW': '試煉印記', en: 'Modifiers', ja: '試練の印' } },
];

const CATEGORY_LABELS: Record<ShopCategory, LocalizedText> = {
  relic: { 'zh-TW': '永久聖遺物', en: 'Relic', ja: '聖遺物' },
  armory: { 'zh-TW': '武裝專精', en: 'Armory', ja: '武器庫' },
  consumable: { 'zh-TW': '單場戰備', en: 'Consumable', ja: '消耗品' },
  modifier: { 'zh-TW': '試煉契約', en: 'Modifier', ja: '試練契約' },
};

export const ShopModal: React.FC<ShopModalProps> = ({
  save,
  onPurchaseItem,
  onToggleItem,
  onClose,
}) => {
  const { pick } = useI18n();
  const [activeTab, setActiveTab] = useState<ShopFilterTab>('all');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const ownedSet = useMemo(() => new Set<ShopItemId>(save.shop?.owned ?? []), [save.shop?.owned]);
  const enabledSet = useMemo(
    () => new Set<ShopItemId>(save.shop?.enabled ?? []),
    [save.shop?.enabled],
  );
  const consumables = save.shop?.consumables ?? {};

  const filteredItems = useMemo(
    () =>
      activeTab === 'all'
        ? SHOP_ITEMS
        : SHOP_ITEMS.filter((item) => item.category === activeTab),
    [activeTab],
  );

  const countByTab = useMemo(() => {
    const counts: Record<ShopFilterTab, number> = {
      all: SHOP_ITEMS.length,
      relic: 0,
      armory: 0,
      consumable: 0,
      modifier: 0,
    };
    for (const item of SHOP_ITEMS) {
      counts[item.category] += 1;
    }
    return counts;
  }, []);

  const ownedPermanentCount = useMemo(
    () =>
      SHOP_ITEMS.filter(
        (item) => item.category !== 'consumable' && ownedSet.has(item.id),
      ).length,
    [ownedSet],
  );

  const armedRunCount = useMemo(
    () =>
      SHOP_ITEMS.filter((item) => {
        if (item.category === 'consumable') {
          return (consumables[item.id] ?? 0) > 0 && enabledSet.has(item.id);
        }
        if (item.category === 'modifier') {
          return ownedSet.has(item.id) && enabledSet.has(item.id);
        }
        return false;
      }).length,
    [consumables, enabledSet, ownedSet],
  );

  const renderCard = (item: ShopItemDef) => {
    const isConsumable = item.category === 'consumable';
    const isModifier = item.category === 'modifier';
    const isOwned = ownedSet.has(item.id);
    const stock = isConsumable ? Math.max(0, consumables[item.id] ?? 0) : 0;
    const isArmed = isConsumable
      ? stock > 0 && enabledSet.has(item.id)
      : isModifier
        ? isOwned && enabledSet.has(item.id)
        : false;
    const isMaxStock = isConsumable ? stock >= item.maxQuantity : isOwned;
    const canAfford = !isMaxStock && save.gold >= item.cost;

    const cardClass = [
      'shop-card',
      !isConsumable && isOwned && !isArmed ? 'shop-card--owned' : '',
      isArmed ? 'shop-card--armed' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <article
        key={item.id}
        className={cardClass}
        style={{ '--item-accent': item.accentColor } as React.CSSProperties}
      >
        <div className="shop-card__top">
          <div className="shop-card__icon" aria-hidden="true">
            {item.icon}
          </div>
          <div className="shop-card__meta">
            <div className="shop-card__head-row">
              <div className="shop-card__name">{pick(item.name)}</div>
              <span className="shop-card__cat">{pick(CATEGORY_LABELS[item.category])}</span>
            </div>
            <span className="shop-card__effect">{pick(item.effectLabel)}</span>
            <p className="shop-card__desc">{pick(item.description)}</p>
          </div>
        </div>

        <div className="shop-card__bottom">
          <div className="shop-card__stock">
            {isConsumable ? (
              <>
                <span>
                  {pick({ 'zh-TW': '庫存', en: 'Stock', ja: '所持' })} x{stock} /{' '}
                  {item.maxQuantity}
                </span>
                {isArmed && (
                  <span className="status-badge">
                    ✦ {pick({ 'zh-TW': '已裝填', en: 'ARMED', ja: '装備中' })}
                  </span>
                )}
              </>
            ) : isModifier ? (
              isOwned ? (
                <span className="status-badge">
                  {isArmed
                    ? `✦ ${pick({ 'zh-TW': '試煉啟用中', en: 'ENABLED', ja: '試練有効' })}`
                    : `○ ${pick({ 'zh-TW': '已解鎖（關閉）', en: 'UNLOCKED (OFF)', ja: '解放済（OFF）' })}`}
                </span>
              ) : (
                <span>{pick({ 'zh-TW': '永久解鎖・可自由切換', en: 'Permanent · Toggleable', ja: '恒久解放・切替可能' })}</span>
              )
            ) : isOwned ? (
              <span className="status-badge">
                ✓ {pick({ 'zh-TW': '已持有（常駐生效）', en: 'OWNED · ACTIVE', ja: '所持済・常時有効' })}
              </span>
            ) : (
              <span>{pick({ 'zh-TW': '永久生效', en: 'Permanent', ja: '恒久効果' })}</span>
            )}
          </div>

          <div className="shop-card__actions">
            {isConsumable && stock > 0 && (
              <button
                type="button"
                className={`btn-velvet shop-toggle-btn ${
                  isArmed ? 'shop-toggle-btn--armed' : ''
                }`}
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onToggleItem(item.id);
                }}
              >
                {isArmed
                  ? `✦ ${pick({ 'zh-TW': '取消裝填', en: 'Armed', ja: '装備中' })}`
                  : `○ ${pick({ 'zh-TW': '裝填出擊', en: 'Arm for Run', ja: '出撃装備' })}`}
              </button>
            )}

            {isModifier && isOwned && (
              <button
                type="button"
                className={`btn-velvet shop-toggle-btn ${
                  isArmed ? 'shop-toggle-btn--armed' : ''
                }`}
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onToggleItem(item.id);
                }}
              >
                {isArmed
                  ? `✦ ${pick({ 'zh-TW': '啟用中', en: 'Enabled', ja: '有効' })}`
                  : `○ ${pick({ 'zh-TW': '啟用契約', en: 'Enable', ja: '有効化' })}`}
              </button>
            )}

            {!isMaxStock ? (
              <button
                type="button"
                className="btn-gold shop-card__btn"
                disabled={!canAfford}
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playGold();
                  onPurchaseItem(item.id);
                }}
              >
                <span>🪙</span>
                <span>{item.cost.toLocaleString()}</span>
              </button>
            ) : isConsumable ? (
              <span className="status-badge">
                ✓ {pick({ 'zh-TW': '已滿倉', en: 'MAX', ja: '最大' })}
              </span>
            ) : null}
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '軍械遺物商店',
        en: 'Reliquary Shop',
        ja: '武器庫ショップ',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              ⚜{' '}
              {pick({
                'zh-TW': '星界軍械商店',
                en: 'Reliquary Armory & Shop',
                ja: '星界武器庫ショップ',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW': '收藏永久聖遺物與武裝專精，或為下場出擊裝填戰備道具與試煉印記',
                en: 'Acquire permanent relics & weapon masteries, or arm consumables & challenge seals for your next run',
                ja: '恒久的な聖遺物・武装熟練を獲得し、次の出撃に向けて消耗品や試練の印を装備しよう',
              })}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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
            className="shop-tabs"
            role="tablist"
            aria-label={pick({ 'zh-TW': '商店分類', en: 'Shop Categories', ja: 'ショップカテゴリ' })}
          >
            {FILTER_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`shop-tab ${active ? 'shop-tab--active' : ''}`}
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playUiClick();
                    setActiveTab(tab.id);
                  }}
                >
                  <span>{pick(tab.label)}</span>
                  <span className="shop-tab__count">({countByTab[tab.id]})</span>
                </button>
              );
            })}
          </div>

          <div className="shop-grid">{filteredItems.map(renderCard)}</div>
        </div>

        <div className="modal-footer">
          <div className="shop-summary">
            <span>
              {pick({ 'zh-TW': '已收藏常駐', en: 'Owned Permanents', ja: '恒久所持' })}:{' '}
              <strong>{ownedPermanentCount}</strong>
            </span>
            <span>·</span>
            <span>
              {pick({ 'zh-TW': '下場已裝填/啟用', en: 'Armed for Next Run', ja: '次回出撃適用' })}:{' '}
              <strong>{armedRunCount}</strong>
            </span>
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
