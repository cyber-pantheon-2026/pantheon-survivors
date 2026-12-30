import React, { useEffect } from 'react';
import type {
  BattlefieldGearItem,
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

function getRolledStats(item: BattlefieldGearItem | null | undefined): StatMeta[] {
  if (!item) return [];
  return STAT_META_LIST.filter((meta) => {
    const val = item.stats[meta.key];
    return typeof val === 'number' && val !== 0;
  });
}

export const BossLootModal: React.FC<BossLootModalProps> = ({ offer, onResolve }) => {
  const { pick } = useI18n();
  const gear = offer.gear;
  const equipped = offer.currentlyEquipped ?? null;
  const rarity: BattlefieldGearRarity = gear?.rarity ?? offer.tier;
  const rarityColor = GEAR_RARITY_COLORS[rarity] ?? '#d9b56a';
  const equippedRarityColor = equipped
    ? (GEAR_RARITY_COLORS[equipped.rarity] ?? equipped.color ?? '#94a3b8')
    : '#64748b';
  const sellGold = gear?.sellGold ?? 0;
  const replaceRefundGold = equipped ? Math.round(equipped.sellGold * 0.5) : 0;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === '1' || key === 'z') {
        e.preventDefault();
        soundEngine.unlock();
        soundEngine.playUiClick();
        onResolve('equip');
      } else if (key === '2' || key === 'x' || key === 'c') {
        e.preventDefault();
        soundEngine.unlock();
        soundEngine.playUiClick();
        onResolve('sell');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onResolve]);

  const newStats = getRolledStats(gear);
  const equippedStats = getRolledStats(equipped);

  // Stats present ONLY on currently equipped item (will be lost if replaced!)
  const lostStats =
    gear && equipped
      ? equippedStats.filter((meta) => {
          const nextVal = gear.stats[meta.key] ?? 0;
          return nextVal === 0;
        })
      : [];

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '頭目戰利品裝備比較',
        en: 'Boss Loot Side-by-Side Comparison',
        ja: 'ボス戦利品・装備比較',
      })}
    >
      <div
        className={`modal-panel boss-loot-modal boss-loot-modal--sbs boss-loot-modal--${rarity}`}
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
                'zh-TW': '頭目戰利品・左右裝備對比',
                en: 'Boss Spoils · Side-by-Side Gear Compare',
                ja: 'ボス戦利品・装備比較',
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
          {offer.extraSlotGranted && (
            <div className="boss-loot-bonus-bar boss-loot-bonus-bar--slot" role="status">
              <span aria-hidden="true">➕</span>
              <span>
                {pick({
                  'zh-TW': `稀有彩蛋！擴充欄位 +1（武器欄 ${offer.extraSlotGranted.weaponSlots}/6 · 被動欄 ${offer.extraSlotGranted.passiveSlots}/6）`,
                  en: `Rare Bonus! Extra Slot +1 (Weapons ${offer.extraSlotGranted.weaponSlots}/6 · Passives ${offer.extraSlotGranted.passiveSlots}/6)`,
                  ja: `レアボーナス！装備枠 +1（武器枠 ${offer.extraSlotGranted.weaponSlots}/6・パッシブ枠 ${offer.extraSlotGranted.passiveSlots}/6）`,
                })}
              </span>
            </div>
          )}

          {offer.bonusGold > 0 && (
            <div className="boss-loot-bonus-bar">
              <span aria-hidden="true">🪙</span>
              <span>
                {pick({
                  'zh-TW': `寶箱額外獲得 +${offer.bonusGold.toLocaleString()} G`,
                  en: `Chest Bonus: +${offer.bonusGold.toLocaleString()} G`,
                  ja: `宝箱ボーナス：+${offer.bonusGold.toLocaleString()} G`,
                })}
              </span>
            </div>
          )}

          {gear && (
            <div className="boss-loot-sbs-grid">
              {/* LEFT PANE: Currently Equipped Gear */}
              <div
                className={`boss-loot-pane boss-loot-pane--equipped ${
                  equipped ? `boss-loot-pane--rarity-${equipped.rarity}` : 'boss-loot-pane--empty'
                }`}
                style={{ '--pane-rarity': equippedRarityColor } as React.CSSProperties}
              >
                <div className="boss-loot-pane__banner">
                  <span className="boss-loot-pane__eyebrow">
                    {pick({
                      'zh-TW': '目前裝備',
                      en: 'CURRENTLY EQUIPPED',
                      ja: '現在の装備',
                    })}
                  </span>
                  <span className="boss-loot-slot-badge">
                    {pick(GEAR_SLOT_LABELS[gear.slot])}
                  </span>
                </div>

                {equipped ? (
                  <>
                    <div className="boss-loot-card__top">
                      <div className="boss-loot-card__icon boss-loot-card__icon--equipped" aria-hidden="true">
                        {equipped.icon}
                      </div>
                      <div className="boss-loot-card__meta">
                        <div className="boss-loot-pane__badges-inline">
                          <span
                            className={`boss-loot-tier-badge boss-loot-tier-badge--${equipped.rarity}`}
                            style={{ '--loot-rarity': equippedRarityColor } as React.CSSProperties}
                          >
                            {RARITY_BADGE_GLYPH[equipped.rarity]} {pick(GEAR_RARITY_LABELS[equipped.rarity])}
                          </span>
                          {typeof equipped.affixCount === 'number' && equipped.affixCount > 0 && (
                            <span className="boss-loot-affix-badge">
                              {pick({
                                'zh-TW': `${equipped.affixCount} 詞綴`,
                                en: `${equipped.affixCount} Affix`,
                                ja: `${equipped.affixCount} 特性`,
                              })}
                            </span>
                          )}
                        </div>
                        <div className="boss-loot-card__name">{pick(equipped.name)}</div>
                        <p className="boss-loot-card__flavor">{pick(equipped.flavor)}</p>
                      </div>
                    </div>

                    <div className="boss-loot-sbs-stats">
                      {equippedStats.map((meta) => {
                        const prevVal = equipped.stats[meta.key] as number;
                        const nextVal = gear.stats[meta.key] ?? 0;
                        const isUniqueToOld = nextVal === 0;
                        return (
                          <div
                            key={meta.key}
                            className={`boss-loot-stat-row ${isUniqueToOld ? 'boss-loot-stat-row--old-only' : ''}`}
                          >
                            <span className="boss-loot-stat-row__label">{pick(meta.label)}</span>
                            <span className="boss-loot-stat-row__right">
                              <span className="boss-loot-stat-row__val">
                                {formatStatValue(meta, prevVal)}
                              </span>
                              {isUniqueToOld && (
                                <span className="boss-loot-chip boss-loot-chip--lost">
                                  {pick({ 'zh-TW': '原裝獨有', en: 'OLD ONLY', ja: '旧装備のみ' })}
                                </span>
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {equipped.passiveEffect && (
                      <div className="boss-loot-card__passive boss-loot-card__passive--equipped">
                        <span className="boss-loot-card__passive-icon" aria-hidden="true">
                          ✦
                        </span>
                        <span className="boss-loot-card__passive-text">
                          {pick(equipped.passiveEffect)}
                        </span>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="boss-loot-empty-slot">
                    <div className="boss-loot-empty-slot__icon" aria-hidden="true">
                      ◇
                    </div>
                    <div className="boss-loot-empty-slot__title">
                      {pick({
                        'zh-TW': '目前空位',
                        en: 'Empty Slot',
                        ja: '現在空きスロット',
                      })}
                    </div>
                    <p className="boss-loot-empty-slot__desc">
                      {pick({
                        'zh-TW': '該部位尚未穿戴任何戰地裝備，直接裝備即可獲得全額加成！',
                        en: 'No gear equipped in this slot yet — equip to gain every stat immediately!',
                        ja: 'この部位は未装備です。そのまま装備すれば全ステータスが即座に加算されます！',
                      })}
                    </p>
                  </div>
                )}
              </div>

              {/* CENTER DIVIDER ARROW */}
              <div className="boss-loot-sbs-arrow" aria-hidden="true">
                <span>{equipped ? '⇄' : '→'}</span>
              </div>

              {/* RIGHT PANE: Newly Dropped Gear with Inline +Δ / -Δ / NEW */}
              <div
                className={`boss-loot-pane boss-loot-pane--new boss-loot-pane--rarity-${rarity}`}
                style={{ '--pane-rarity': rarityColor } as React.CSSProperties}
              >
                <div className="boss-loot-pane__banner">
                  <span className="boss-loot-pane__eyebrow boss-loot-pane__eyebrow--new">
                    ✦{' '}
                    {pick({
                      'zh-TW': '新掉落裝備',
                      en: 'NEW DROP',
                      ja: '新ドロップ装備',
                    })}
                  </span>
                  <span className={`boss-loot-tier-badge boss-loot-tier-badge--${rarity}`}>
                    {RARITY_BADGE_GLYPH[rarity]} {pick(GEAR_RARITY_LABELS[rarity])}
                  </span>
                </div>

                <div className="boss-loot-card__top">
                  <div className="boss-loot-card__icon" aria-hidden="true">
                    {gear.icon}
                  </div>
                  <div className="boss-loot-card__meta">
                    <div className="boss-loot-card__name">{pick(gear.name)}</div>
                    <p className="boss-loot-card__flavor">{pick(gear.flavor)}</p>
                  </div>
                </div>

                <div className="boss-loot-sbs-stats">
                  {newStats.map((meta) => {
                    const nextVal = gear.stats[meta.key] as number;
                    const prevVal = equipped ? (equipped.stats[meta.key] ?? 0) : 0;
                    const delta = nextVal - prevVal;
                    const isNewAffix = Boolean(equipped) && prevVal === 0;
                    const deltaClass =
                      delta > 0
                        ? 'boss-loot-delta--up'
                        : delta < 0
                          ? 'boss-loot-delta--down'
                          : 'boss-loot-delta--flat';
                    const deltaLabel =
                      delta === 0
                        ? '='
                        : delta > 0
                          ? `▲ ${formatStatValue(meta, delta)}`
                          : `▼ ${formatStatValue(meta, delta)}`;

                    return (
                      <div key={meta.key} className="boss-loot-stat-row">
                        <span className="boss-loot-stat-row__label">{pick(meta.label)}</span>
                        <span className="boss-loot-stat-row__right">
                          <span className="boss-loot-stat-row__val">
                            {formatStatValue(meta, nextVal)}
                          </span>
                          {isNewAffix && (
                            <span className="boss-loot-chip boss-loot-chip--new">NEW</span>
                          )}
                          <span className={`boss-loot-delta ${deltaClass}`}>{deltaLabel}</span>
                        </span>
                      </div>
                    );
                  })}

                  {/* Show stats lost from old gear directly at bottom of comparison */}
                  {lostStats.map((meta) => {
                    const prevVal = equipped?.stats[meta.key] ?? 0;
                    return (
                      <div key={`lost-${meta.key}`} className="boss-loot-stat-row boss-loot-stat-row--lost">
                        <span className="boss-loot-stat-row__label">{pick(meta.label)}</span>
                        <span className="boss-loot-stat-row__right">
                          <span className="boss-loot-stat-row__val boss-loot-stat-row__val--muted">
                            0
                          </span>
                          <span className="boss-loot-delta boss-loot-delta--down">
                            ▼ {formatStatValue(meta, -prevVal)}
                          </span>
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
            </div>
          )}

          {gear && equipped && (
            <div className="boss-loot-compare__refund">
              <span aria-hidden="true">🪙</span>
              <span>
                {pick({
                  'zh-TW': `選擇替換時，左側原裝備將自動以 50% 價格出售（+${replaceRefundGold.toLocaleString()} G）`,
                  en: `Replacing auto-sells your equipped gear for 50% Gold (+${replaceRefundGold.toLocaleString()} G)`,
                  ja: `入れ替えると左の現在装備は 50% の価格で自動売却されます（+${replaceRefundGold.toLocaleString()} G）`,
                })}
              </span>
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
            <span className="boss-loot-action-btn__keys">Z / 1</span>
            <span>
              ⚔{' '}
              {equipped
                ? pick({
                    'zh-TW': `裝備替換（舊裝 +${replaceRefundGold.toLocaleString()} G）`,
                    en: `Equip & Replace (+${replaceRefundGold.toLocaleString()} G)`,
                    ja: `装備入替（旧装備 +${replaceRefundGold.toLocaleString()} G）`,
                  })
                : pick({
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
            <span className="boss-loot-action-btn__keys">X / C / 2</span>
            <span>
              🪙{' '}
              {pick({
                'zh-TW': `賣掉新裝（+${sellGold.toLocaleString()} G）`,
                en: `Sell Drop (+${sellGold.toLocaleString()} G)`,
                ja: `売却 (+${sellGold.toLocaleString()} G)`,
              })}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
