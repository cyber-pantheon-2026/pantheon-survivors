import React, { useEffect, useMemo, useState } from 'react';
import type {
  AccountProgress,
  LocalizedText,
  SaveData,
  ShopCategory,
  ShopItemDef,
  ShopItemId,
} from '../types/game';
import { GAME_SPEED_TIERS } from '../types/game';
import {
  SHOP_ITEMS,
  getShopItemCost,
  getShopItemRank,
  isShopItemPrerequisitesMet,
} from '../data/shop';
import { FUSION_RECIPES, PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';
import '../styles/jukebox_gacha_v2.css';

export interface ShopModalProps {
  save: SaveData;
  account?: AccountProgress;
  onPurchaseItem: (itemId: ShopItemId) => void;
  onToggleItem: (itemId: ShopItemId) => void;
  onClose: () => void;
}

type ShopFilterTab = 'all' | ShopCategory;

const FILTER_TABS: Array<{ id: ShopFilterTab; label: LocalizedText }> = [
  { id: 'all', label: { 'zh-TW': '全部', en: 'All', ja: 'すべて' } },
  { id: 'skill', label: { 'zh-TW': '新技能', en: 'Skills', ja: '新スキル' } },
  { id: 'fusion', label: { 'zh-TW': '融合秘典', en: 'Fusion', ja: '融合秘典' } },
  { id: 'ultra', label: { 'zh-TW': '超限藍圖', en: 'Ultra', ja: 'ULTRA' } },
  { id: 'relic', label: { 'zh-TW': '聖遺物', en: 'Relics', ja: '聖遺物' } },
  { id: 'armory', label: { 'zh-TW': '軍械專精', en: 'Armory', ja: '武器庫' } },
  { id: 'consumable', label: { 'zh-TW': '戰備道具', en: 'Items', ja: '消耗品' } },
  { id: 'modifier', label: { 'zh-TW': '試煉印記', en: 'Trials', ja: '試練' } },
];

const CATEGORY_LABELS: Record<ShopCategory, LocalizedText> = {
  relic: { 'zh-TW': '永久聖遺物', en: 'Relic', ja: '聖遺物' },
  skill: { 'zh-TW': '⚡ AI 娘新技能', en: '⚡ New Skill', ja: '⚡ 新スキル' },
  fusion: { 'zh-TW': '🔥 雙 ULTRA 融合', en: '🔥 Fusion Tome', ja: '🔥 融合秘典' },
  armory: { 'zh-TW': '武裝專精', en: 'Armory', ja: '武器庫' },
  ultra: { 'zh-TW': '★ 超限藍圖', en: '★ Ultra Blueprint', ja: '★ ULTRA設計図' },
  consumable: { 'zh-TW': '單場戰備', en: 'Consumable', ja: '消耗品' },
  modifier: { 'zh-TW': '試煉契約', en: 'Modifier', ja: '試練契約' },
};

export const ShopModal: React.FC<ShopModalProps> = ({
  save,
  account,
  onPurchaseItem,
  onToggleItem,
  onClose,
}) => {
  const { pick } = useI18n();
  const [activeTab, setActiveTab] = useState<ShopFilterTab>('all');

  const accountLevel = account?.level ?? save.account?.level ?? 1;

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

  const visibleShopItems = useMemo(
    () => SHOP_ITEMS.filter((item) => isShopItemPrerequisitesMet(item, ownedSet)),
    [ownedSet],
  );

  const filteredItems = useMemo(
    () =>
      activeTab === 'all'
        ? visibleShopItems
        : visibleShopItems.filter((item) => item.category === activeTab),
    [activeTab, visibleShopItems],
  );

  const hiddenByTab = useMemo(() => {
    const hidden: Record<ShopFilterTab, number> = {
      all: 0,
      skill: 0,
      fusion: 0,
      relic: 0,
      armory: 0,
      ultra: 0,
      consumable: 0,
      modifier: 0,
    };
    for (const item of SHOP_ITEMS) {
      if (!isShopItemPrerequisitesMet(item, ownedSet)) {
        hidden.all += 1;
        hidden[item.category] = (hidden[item.category] ?? 0) + 1;
      }
    }
    return hidden;
  }, [ownedSet]);

  const affordableByTab = useMemo(() => {
    const counts: Record<ShopFilterTab, number> = {
      all: 0,
      skill: 0,
      fusion: 0,
      relic: 0,
      armory: 0,
      ultra: 0,
      consumable: 0,
      modifier: 0,
    };
    for (const item of visibleShopItems) {
      const isConsumable = item.category === 'consumable';
      const isMultiRank = !isConsumable && item.maxQuantity > 1;
      const currentRank = isMultiRank
        ? getShopItemRank(save.shop, item.id)
        : ownedSet.has(item.id)
          ? 1
          : 0;
      const isOwned = isMultiRank ? currentRank > 0 : ownedSet.has(item.id);
      const isMaxRank = isMultiRank ? currentRank >= item.maxQuantity : isOwned;
      const reqLevel = item.requiredAccountLevel ?? 1;
      const isLevelLocked = !isOwned && reqLevel > accountLevel;
      const stock = isConsumable ? Math.max(0, consumables[item.id] ?? 0) : 0;
      const isMaxStock = isConsumable ? stock >= item.maxQuantity : isMaxRank;
      const nextCost = isMultiRank ? getShopItemCost(item, currentRank) : item.cost;
      if (!isMaxStock && !isLevelLocked && save.gold >= nextCost) {
        counts.all += 1;
        counts[item.category] = (counts[item.category] ?? 0) + 1;
      }
    }
    return counts;
  }, [accountLevel, consumables, ownedSet, save.gold, save.shop, visibleShopItems]);

  const ownedPermanentCount = useMemo(
    () =>
      SHOP_ITEMS.filter(
        (item) =>
          item.category !== 'consumable' &&
          (ownedSet.has(item.id) || getShopItemRank(save.shop, item.id) > 0),
      ).length,
    [ownedSet, save.shop],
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
    const isUltra = item.category === 'ultra';
    const isSkill = item.category === 'skill';
    const isFusion = item.category === 'fusion';
    const isMultiRank = !isConsumable && item.maxQuantity > 1;
    const currentRank = isMultiRank
      ? getShopItemRank(save.shop, item.id)
      : ownedSet.has(item.id)
        ? 1
        : 0;
    const isOwned = isMultiRank ? currentRank > 0 : ownedSet.has(item.id);
    const isMaxRank = isMultiRank ? currentRank >= item.maxQuantity : isOwned;
    const reqLevel = item.requiredAccountLevel ?? 1;
    const isLevelLocked = !isOwned && reqLevel > accountLevel;
    const stock = isConsumable ? Math.max(0, consumables[item.id] ?? 0) : 0;
    const isArmed = isConsumable
      ? stock > 0 && enabledSet.has(item.id)
      : isModifier
        ? isOwned && enabledSet.has(item.id)
        : false;
    const isMaxStock = isConsumable ? stock >= item.maxQuantity : isMaxRank;
    const nextCost = isMultiRank ? getShopItemCost(item, currentRank) : item.cost;
    const canAfford = !isMaxStock && !isLevelLocked && save.gold >= nextCost;

    const ultraWeapon = isUltra && item.ultraWeaponId ? WEAPONS[item.ultraWeaponId] : undefined;
    const synergyPassive =
      ultraWeapon?.synergyPassive ? PASSIVES[ultraWeapon.synergyPassive] : undefined;

    const skillWeapon =
      isSkill && item.skillUnlockWeaponId ? WEAPONS[item.skillUnlockWeaponId] : undefined;
    const skillSynergy =
      skillWeapon?.synergyPassive ? PASSIVES[skillWeapon.synergyPassive] : undefined;

    const fusionRecipe =
      isFusion && item.fusionUnlockId ? FUSION_RECIPES[item.fusionUnlockId] : undefined;
    const fusionWeaponA = fusionRecipe ? WEAPONS[fusionRecipe.weaponA] : undefined;
    const fusionWeaponB = fusionRecipe ? WEAPONS[fusionRecipe.weaponB] : undefined;

    const lockLabel = pick({
      'zh-TW': `需要帳號等級 LV ${reqLevel}`,
      en: `Requires Account LV ${reqLevel}`,
      ja: `アカウント LV ${reqLevel} が必要`,
    });

    const cardClass = [
      'shop-card',
      isUltra ? 'shop-card--ultra' : '',
      isSkill ? 'shop-card--skill' : '',
      isFusion ? 'shop-card--fusion' : '',
      !isConsumable && isMaxRank && !isArmed ? 'shop-card--owned' : '',
      isArmed ? 'shop-card--armed' : '',
      isLevelLocked ? 'shop-card--locked' : '',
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
              <span
                className={`shop-card__cat ${
                  isUltra
                    ? 'shop-card__cat--ultra'
                    : isFusion
                      ? 'shop-card__cat--fusion'
                      : isSkill
                        ? 'shop-card__cat--skill'
                        : ''
                }`}
              >
                {pick(CATEGORY_LABELS[item.category])}
              </span>
            </div>
            <span className="shop-card__effect">{pick(item.effectLabel)}</span>

            {isSkill && skillWeapon && (
              <div className="shop-card__ultra-req">
                {skillWeapon.referenceAi && (
                  <span className="shop-card__ultra-pill shop-card__ultra-pill--ai">
                    ✦ {skillWeapon.referenceAi}
                  </span>
                )}
                {skillSynergy && (
                  <span className="shop-card__ultra-pill shop-card__ultra-pill--synergy">
                    {pick({ 'zh-TW': '共鳴：', en: 'Synergy: ', ja: '共鳴：' })}
                    {skillSynergy.icon} {pick(skillSynergy.name)}
                  </span>
                )}
              </div>
            )}

            {isFusion && fusionRecipe && (
              <div className="shop-card__ultra-req">
                <span className="shop-card__ultra-pill shop-card__ultra-pill--fusion">
                  {fusionWeaponA?.icon} {fusionWeaponA ? pick(fusionWeaponA.name) : fusionRecipe.weaponA} ULTRA
                </span>
                <span className="shop-card__fusion-plus">+</span>
                <span className="shop-card__ultra-pill shop-card__ultra-pill--fusion">
                  {fusionWeaponB?.icon} {fusionWeaponB ? pick(fusionWeaponB.name) : fusionRecipe.weaponB} ULTRA
                </span>
              </div>
            )}

            {isUltra && (
              <div className="shop-card__ultra-req">
                <span className="shop-card__ultra-pill">
                  ⚔ {ultraWeapon ? pick(ultraWeapon.name) : ''} Lv 6
                </span>
                {synergyPassive && (
                  <span className="shop-card__ultra-pill shop-card__ultra-pill--synergy">
                    ✦{' '}
                    {pick({
                      'zh-TW': '搭配秘寶：',
                      en: 'Synergy: ',
                      ja: '共鳴秘宝：',
                    })}
                    {synergyPassive.icon} {pick(synergyPassive.name)}
                  </span>
                )}
              </div>
            )}

            <p className="shop-card__desc">{pick(item.description)}</p>
          </div>
        </div>

        <div className="shop-card__bottom">
          <div className="shop-card__stock">
            {isLevelLocked ? (
              <span className="shop-lock-badge" title={lockLabel}>
                🔒 {lockLabel}
              </span>
            ) : isConsumable ? (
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
            ) : isMultiRank ? (
              <div className="shop-rank-block">
                <span className="shop-rank-label">
                  {pick({
                    'zh-TW': `等級 ${currentRank} / ${item.maxQuantity}`,
                    en: `Rank ${currentRank} / ${item.maxQuantity}`,
                    ja: `ランク ${currentRank} / ${item.maxQuantity}`,
                  })}
                </span>
                <div
                  className="shop-rank-pips"
                  aria-label={pick({
                    'zh-TW': `目前等級 ${currentRank} / ${item.maxQuantity}`,
                    en: `Current Rank ${currentRank} of ${item.maxQuantity}`,
                    ja: `現在のランク ${currentRank} / ${item.maxQuantity}`,
                  })}
                >
                  {Array.from({ length: item.maxQuantity }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`shop-rank-pip ${idx < currentRank ? 'shop-rank-pip--filled' : ''}`}
                    />
                  ))}
                </div>
                {item.id === 'relic_chrono_hourglass' && (
                  <span
                    className={`shop-rank-tier-pill ${
                      isMaxRank ? 'shop-rank-tier-pill--maxed' : ''
                    }`}
                  >
                    {isMaxRank
                      ? pick({
                          'zh-TW': '⏩ 最高 3x',
                          en: '⏩ Max 3x',
                          ja: '⏩ 最大 3x',
                        })
                      : (() => {
                          const nextSpeed =
                            GAME_SPEED_TIERS[
                              Math.min(GAME_SPEED_TIERS.length - 1, currentRank + 1)
                            ];
                          return pick({
                            'zh-TW': `下一階：解鎖 ${nextSpeed}x`,
                            en: `Next: ${nextSpeed}x`,
                            ja: `次：${nextSpeed}x`,
                          });
                        })()}
                  </span>
                )}
              </div>
            ) : isModifier ? (
              isOwned ? (
                <span className="status-badge">
                  {isArmed
                    ? `✦ ${pick({ 'zh-TW': '試煉啟用中', en: 'ENABLED', ja: '試練有効' })}`
                    : `○ ${pick({ 'zh-TW': '已解鎖（關閉）', en: 'UNLOCKED (OFF)', ja: '解放済（OFF）' })}`}
                </span>
              ) : (
                <span>
                  {pick({
                    'zh-TW': '永久解鎖・可自由切換',
                    en: 'Permanent · Toggleable',
                    ja: '恒久解放・切替可能',
                  })}
                </span>
              )
            ) : isFusion ? (
              isOwned ? (
                <span className="status-badge">
                  🔥 {pick({ 'zh-TW': '已解鎖融合秘典', en: 'FUSION UNLOCKED', ja: '融合解放済' })}
                </span>
              ) : (
                <span>
                  {pick({
                    'zh-TW': `帳號 LV ${reqLevel} 可購買`,
                    en: `Requires Account LV ${reqLevel}`,
                    ja: `アカウント LV ${reqLevel} で解放`,
                  })}
                </span>
              )
            ) : isSkill ? (
              isOwned ? (
                <span className="status-badge">
                  ⚡ {pick({ 'zh-TW': '已加入戰場技能池', en: 'IN BATTLE POOL', ja: '戦場プール解放済' })}
                </span>
              ) : (
                <span>
                  {reqLevel > 1
                    ? pick({
                        'zh-TW': `帳號 LV ${reqLevel} 可購買`,
                        en: `Requires Account LV ${reqLevel}`,
                        ja: `アカウント LV ${reqLevel} で解放`,
                      })
                    : pick({
                        'zh-TW': '購買後永久加入升級抽池',
                        en: 'Permanently added to battle draft',
                        ja: '購入後に戦場抽選プールへ追加',
                      })}
                </span>
              )
            ) : isUltra ? (
              isOwned ? (
                <span className="status-badge">
                  ★ {pick({ 'zh-TW': '已解鎖超限進化', en: 'ULTRA UNLOCKED', ja: 'ULTRA解放済' })}
                </span>
              ) : (
                <span>
                  {pick({
                    'zh-TW': `帳號 LV ${reqLevel} 解鎖購買`,
                    en: `Unlocked at Account LV ${reqLevel}`,
                    ja: `アカウント LV ${reqLevel} で購入可能`,
                  })}
                </span>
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
                className={`btn-gold shop-card__btn ${
                  isLevelLocked ? 'shop-card__btn--locked' : ''
                }`}
                disabled={!canAfford}
                title={isLevelLocked ? lockLabel : undefined}
                onClick={() => {
                  soundEngine.unlock();
                  if (!canAfford) return;
                  soundEngine.playGold();
                  onPurchaseItem(item.id);
                }}
              >
                <span>{isLevelLocked ? '🔒' : '🪙'}</span>
                <span>
                  {isLevelLocked
                    ? `LV ${reqLevel}`
                    : nextCost.toLocaleString()}
                </span>
              </button>
            ) : isConsumable ? (
              <span className="status-badge">
                ✓ {pick({ 'zh-TW': '已滿倉', en: 'MAX', ja: '最大' })}
              </span>
            ) : isMultiRank ? (
              <span className="status-badge">
                ✓ {pick({ 'zh-TW': '已滿級', en: 'MAXED', ja: '最大' })}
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
      <div
        className="modal-panel modal-panel--wide panel-themed panel-themed--shop"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_shop.webp")` }}
        data-testid="shop-modal"
      >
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
                'zh-TW': '解鎖 12 種 AI 娘新技能、8 大雙 ULTRA 融合秘典、超限藍圖與永久聖遺物',
                en: 'Unlock 12 AI Heroine skills, 8 Dual-ULTRA Fusion tomes, Ultra blueprints, and permanent relics',
                ja: '12種のAIヒロイン新スキル・8種のデュアルULTRA融合秘典・ULTRA設計図・聖遺物を解放',
              })}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              className="gold-pill shop-ac-pill"
              title={pick({ 'zh-TW': '目前帳號等級', en: 'Current Account Level', ja: '現在のアカウントレベル' })}
            >
              <span aria-hidden="true">★</span>
              <span>
                {pick({
                  'zh-TW': `帳號 LV ${accountLevel}`,
                  en: `AC LV ${accountLevel}`,
                  ja: `AC LV ${accountLevel}`,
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
            className="shop-tabs shop-tabs--compact"
            role="tablist"
            aria-label={pick({ 'zh-TW': '商店分類', en: 'Shop Categories', ja: 'ショップカテゴリ' })}
            data-testid="shop-tabs-bar"
          >
            {FILTER_TABS.map((tab) => {
              const active = activeTab === tab.id;
              const badgeCount = affordableByTab[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={[
                    'shop-tab',
                    'shop-tab--compact',
                    tab.id === 'ultra' ? 'shop-tab--ultra' : '',
                    tab.id === 'skill' ? 'shop-tab--skill' : '',
                    tab.id === 'fusion' ? 'shop-tab--fusion' : '',
                    active ? 'shop-tab--active' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playUiClick();
                    setActiveTab(tab.id);
                  }}
                >
                  <span>{pick(tab.label)}</span>
                  {badgeCount > 0 && (
                    <span className="shop-tab-badge" data-testid={`shop-badge-${tab.id}`}>
                      {badgeCount > 99 ? '99+' : badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="shop-scroll-area">
            <div className="shop-grid">
              {filteredItems.map(renderCard)}
            </div>

            {hiddenByTab[activeTab] > 0 && (
              <div className="shop-tier-mystery-banner" role="status">
                <span aria-hidden="true">🔒</span>
                <span>
                  {activeTab === 'fusion'
                    ? pick({
                        'zh-TW': `尚有 ${hiddenByTab.fusion} 項雙 ULTRA 終極融合秘典尚未現身——請先於「超限藍圖」同時購得組成雙武器的 ULTRA 解鎖！`,
                        en: `${hiddenByTab.fusion} Dual-ULTRA Fusion Tomes remain hidden — purchase BOTH constituent weapons' ULTRA blueprints first!`,
                        ja: `残り ${hiddenByTab.fusion} 件の双ULTRA融合秘典が未開放——構成武器2種のULTRA設計図を先に購入すると出現します！`,
                      })
                    : activeTab === 'ultra'
                      ? pick({
                          'zh-TW': `尚有 ${hiddenByTab.ultra} 項 AI 娘專屬超限藍圖待前置解鎖——請先於「新技能」購買對應基礎武裝！`,
                          en: `${hiddenByTab.ultra} AI-Girl ULTRA Blueprints remain hidden — unlock their base skill in the New Skills tab first!`,
                          ja: `残り ${hiddenByTab.ultra} 件のAIヒロイン専用ULTRA設計図が未開放——先に「新スキル」で基礎武装を購入してください！`,
                        })
                      : pick({
                          'zh-TW': `尚有 ${hiddenByTab.all} 項高階科技（專屬 ULTRA 藍圖與雙 ULTRA 融合秘典）待前置解鎖後現身！`,
                          en: `${hiddenByTab.all} higher-tier tech items (ULTRA blueprints & Dual-ULTRA Fusions) will unlock once prerequisites are owned!`,
                          ja: `残り ${hiddenByTab.all} 件の高階テクノロジー（専用ULTRA設計図・双ULTRA融合秘典）が前提解放後に出現します！`,
                        })}
                </span>
              </div>
            )}
          </div>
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
