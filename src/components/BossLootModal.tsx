import React, { useEffect } from 'react';
import type {
  BattlefieldGearRarity,
  BattlefieldGearStats,
  BossLootOffer,
  LocalizedText,
} from '../types/game';
import {
  GEAR_RARITY_COLORS,
  GEAR_RARITY_LABELS,
  GEAR_SLOT_LABELS,
} from '../data/battlefieldGear';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface BossLootModalProps {
  offer: BossLootOffer;
  onResolve: (action: 'equip' | 'sell') => void;
}

interface StatMeta {
  key: keyof BattlefieldGearStats;
  label: LocalizedText;
  isPct?: boolean;
  decimals?: number;
  unit?: string;
}

const STAT_META_LIST: StatMeta[] = [
  { key: 'flatAttack', label: { 'zh-TW': '基礎攻擊', en: 'Flat Attack', ja: '基礎攻撃力' } },
  { key: 'mightMul', label: { 'zh-TW': '全武器威力', en: 'Might', ja: '全武器威力' }, isPct: true },
  { key: 'maxHp', label: { 'zh-TW': '最大生命', en: 'Max HP', ja: '最大HP' } },
  { key: 'hpRegen', label: { 'zh-TW': '生命回復', en: 'HP Regen', ja: 'HP自動回復' }, decimals: 1, unit: '/s' },
  { key: 'moveSpeed', label: { 'zh-TW': '移動速度', en: 'Move Speed', ja: '移動速度' } },
  { key: 'critChance', label: { 'zh-TW': '暴擊機率', en: 'Crit Chance', ja: 'クリティカル率' }, isPct: true },
  { key: 'armor', label: { 'zh-TW': '護甲減傷', en: 'Armor', ja: '防御力' } },
  { key: 'cooldownRed', label: { 'zh-TW': '冷卻縮減', en: 'Cooldown Red.', ja: 'CD短縮' }, isPct: true },
  { key: 'areaMul', label: { 'zh-TW': '攻擊範圍', en: 'Attack Area', ja: '攻撃範囲' }, isPct: true },
  { key: 'projectileBonus', label: { 'zh-TW': '額外投射物', en: 'Bonus Projectiles', ja: '追加投射物' } },
  { key: 'pickupRadius', label: { 'zh-TW': '拾取半徑', en: 'Pickup Radius', ja: '拾取範囲' }, unit: ' px' },
  { key: 'goldGainMul', label: { 'zh-TW': '金幣獲取', en: 'Gold Gain', ja: 'ゴールド獲得' }, isPct: true },
  { key: 'xpGainMul', label: { 'zh-TW': '經驗獲取', en: 'XP Gain', ja: '経験値獲得' }, isPct: true },
];

const RARITY_BADGE_GLYPH: Record<BattlefieldGearRarity, string> = {
  common: '•',
  uncommon: '◆',
  rare: '★',
  epic: '✦',
  legendary: '♛',
  mythic: '❖',
};

function formatStatValue(meta: StatMeta, value: number): string {
  const sign = value > 0 ? '+' : '';
  if (meta.isPct) {
    return `${sign}${Math.round(value * 100)}%`;
  }
  if (meta.decimals) {
    const factor = 10 ** meta.decimals;
    const rounded = Math.round(value * factor) / factor;
    const text = Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(meta.decimals);
    return `${sign}${text}${meta.unit ?? ''}`;
  }
  return `${sign}${Math.round(value)}${meta.unit ?? ''}`;
}

export const BossLootModal: React.FC<BossLootModalProps> = ({ offer, onResolve }) => {
  const { pick } = useI18n();
  const gear = offer.gear;
  const equipped = offer.currentlyEquipped ?? null;
  const rarity: BattlefieldGearRarity = gear?.rarity ?? offer.tier;
  const rarityColor = GEAR_RARITY_COLORS[rarity] ?? '#d9b56a';
  const sellGold = gear?.sellGold ?? 0;
  const replaceRefundGold = equipped ? Math.round(equipped.sellGold * 0.5) : 0;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === '1' || key === 'e') {
        e.preventDefault();
        soundEngine.unlock();
        soundEngine.playUiClick();
        onResolve('equip');
      } else if (key === '2' || key === 's') {
        e.preventDefault();
        soundEngine.unlock();
        soundEngine.playUiClick();
        onResolve('sell');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onResolve]);

  const rolledStats = gear
    ? STAT_META_LIST.filter((meta) => {
        const val = gear.stats[meta.key];
        return typeof val === 'number' && val !== 0;
      })
    : [];

  const comparisonRows =
    gear && equipped
      ? STAT_META_LIST.map((meta) => {
          const nextVal = gear.stats[meta.key] ?? 0;
          const prevVal = equipped.stats[meta.key] ?? 0;
          const delta = nextVal - prevVal;
          return { meta, nextVal, prevVal, delta };
        }).filter((row) => row.nextVal !== 0 || row.prevVal !== 0)
      : [];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '頭目戰利品掉落',
        en: 'Boss Loot Drop',
        ja: 'ボス戦利品ドロップ',
      })}
    >
      <div
        className={`modal-panel modal-panel--narrow boss-loot-modal boss-loot-modal--${rarity}`}
        style={{ '--loot-rarity': rarityColor } as React.CSSProperties}
      >
        <div className="modal-header boss-loot-modal__header">
          <div className="boss-loot-modal__title-wrap">
            <div className="boss-loot-modal__badges">
              <span className={`boss-loot-tier-badge boss-loot-tier-badge--${rarity}`}>
                {RARITY_BADGE_GLYPH[rarity]} {pick(GEAR_RARITY_LABELS[rarity])}
              </span>
              {gear && (
                <span className="boss-loot-slot-badge">
                  {pick(GEAR_SLOT_LABELS[gear.slot])}
                </span>
              )}
              {gear && typeof gear.affixCount === 'number' && gear.affixCount > 0 && (
                <span className="boss-loot-affix-badge">
                  {pick({
                    'zh-TW': `${gear.affixCount} 詞綴`,
                    en: `${gear.affixCount} ${gear.affixCount === 1 ? 'Affix' : 'Affixes'}`,
                    ja: `${gear.affixCount} 特性`,
                  })}
                </span>
              )}
              <span className="boss-loot-temp-badge">
                {pick({
                  'zh-TW': '本場限定',
                  en: 'THIS RUN ONLY',
                  ja: '今回限定',
                })}
              </span>
            </div>

            <h2 className="modal-header__title">
              🏆{' '}
              {pick({
                'zh-TW': '頭目戰利品・戰地神裝',
                en: 'Boss Spoils · Battlefield Gear',
                ja: 'ボス戦利品・戦地装備',
              })}
            </h2>

            {offer.sourceBossName && (
              <p className="modal-header__sub">
                {pick({
                  'zh-TW': `討伐「${pick(offer.sourceBossName)}」獲得`,
                  en: `Dropped by ${pick(offer.sourceBossName)}`,
                  ja: `「${pick(offer.sourceBossName)}」撃破報酬`,
                })}
              </p>
            )}
          </div>
        </div>

        <div className="modal-body boss-loot-modal__body">
          {offer.bonusGold > 0 && (
            <div className="boss-loot-bonus-bar">
              <span aria-hidden="true">🪙</span>
              <span>
                {pick({
                  'zh-TW': `頭目寶箱額外獲得 +${offer.bonusGold.toLocaleString()} G`,
                  en: `Boss Chest Bonus: +${offer.bonusGold.toLocaleString()} G`,
                  ja: `ボス宝箱ボーナス：+${offer.bonusGold.toLocaleString()} G`,
                })}
              </span>
            </div>
          )}

          {gear && (
            <div className="boss-loot-card">
              <div className="boss-loot-card__top">
                <div className="boss-loot-card__icon" aria-hidden="true">
                  {gear.icon}
                </div>
                <div className="boss-loot-card__meta">
                  <div className="boss-loot-card__name">{pick(gear.name)}</div>
                  <p className="boss-loot-card__flavor">{pick(gear.flavor)}</p>
                </div>
              </div>

              <div className="boss-loot-card__stats">
                {rolledStats.map((meta) => {
                  const val = gear.stats[meta.key] as number;
                  return (
                    <div key={meta.key} className="boss-loot-stat-row">
                      <span className="boss-loot-stat-row__label">{pick(meta.label)}</span>
                      <span className="boss-loot-stat-row__val">
                        {formatStatValue(meta, val)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {gear.passiveEffect && (
                <div className="boss-loot-card__passive">
                  <span className="boss-loot-card__passive-icon" aria-hidden="true">
                    ✦
                  </span>
                  <span className="boss-loot-card__passive-text">
                    {pick(gear.passiveEffect)}
                  </span>
                </div>
              )}
            </div>
          )}

          {gear && equipped && (
            <div
              className="boss-loot-compare"
              style={
                {
                  '--equipped-rarity': GEAR_RARITY_COLORS[equipped.rarity] ?? equipped.color,
                } as React.CSSProperties
              }
            >
              <div className="boss-loot-compare__head">
                <span className="boss-loot-compare__title">
                  ⇄{' '}
                  {pick({
                    'zh-TW': '與目前裝備對比',
                    en: 'Compare vs. Currently Equipped',
                    ja: '現在装備中のアイテムと比較',
                  })}
                </span>
                <span className="boss-loot-compare__current">
                  <span>{equipped.icon}</span>
                  <span>{pick(equipped.name)}</span>
                  <span className={`boss-loot-compare__rarity boss-loot-compare__rarity--${equipped.rarity}`}>
                    {pick(GEAR_RARITY_LABELS[equipped.rarity])}
                  </span>
                </span>
              </div>

              <div className="boss-loot-compare__deltas">
                {comparisonRows.map(({ meta, prevVal, nextVal, delta }) => {
                  const deltaClass =
                    delta > 0
                      ? 'boss-loot-delta--up'
                      : delta < 0
                        ? 'boss-loot-delta--down'
                        : 'boss-loot-delta--flat';
                  const deltaText =
                    delta === 0
                      ? '='
                      : formatStatValue(meta, delta);

                  return (
                    <div key={meta.key} className="boss-loot-compare__row">
                      <span className="boss-loot-compare__label">{pick(meta.label)}</span>
                      <span className="boss-loot-compare__values">
                        <span className="boss-loot-compare__old">
                          {prevVal === 0 ? '0' : formatStatValue(meta, prevVal)}
                        </span>
                        <span className="boss-loot-compare__arrow" aria-hidden="true">
                          →
                        </span>
                        <span className="boss-loot-compare__new">
                          {nextVal === 0 ? '0' : formatStatValue(meta, nextVal)}
                        </span>
                      </span>
                      <span className={`boss-loot-delta ${deltaClass}`}>{deltaText}</span>
                    </div>
                  );
                })}
              </div>

              <div className="boss-loot-compare__refund">
                <span aria-hidden="true">🪙</span>
                <span>
                  {pick({
                    'zh-TW': `替換後原裝備將自動以 50% 價格出售（+${replaceRefundGold.toLocaleString()} G）`,
                    en: `Replaced gear auto-sells for 50% Gold (+${replaceRefundGold.toLocaleString()} G)`,
                    ja: `入れ替えた装備は 50% の価格で自動売却されます（+${replaceRefundGold.toLocaleString()} G）`,
                  })}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer boss-loot-modal__footer">
          <button
            type="button"
            className="btn-gold boss-loot-action-btn boss-loot-action-btn--equip"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onResolve('equip');
            }}
          >
            <span className="boss-loot-action-btn__keys">1 / E</span>
            <span>
              ⚔{' '}
              {pick({
                'zh-TW': '裝備（本場生效）',
                en: 'Equip (This Run)',
                ja: '装備する（今回限定）',
              })}
            </span>
          </button>

          <button
            type="button"
            className="btn-velvet boss-loot-action-btn boss-loot-action-btn--sell"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onResolve('sell');
            }}
          >
            <span className="boss-loot-action-btn__keys">2 / S</span>
            <span>
              🪙{' '}
              {pick({
                'zh-TW': `賣掉（+${sellGold.toLocaleString()} G）`,
                en: `Sell (+${sellGold.toLocaleString()} G)`,
                ja: `売却 (+${sellGold.toLocaleString()} G)`,
              })}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
