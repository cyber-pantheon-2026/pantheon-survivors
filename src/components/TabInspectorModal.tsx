import React from 'react';
import type {
  AccountProgress,
  ActivePassiveSlot,
  ActiveWeaponSlot,
  BattlefieldGearSlot,
  BattlefieldGearStats,
  CharacterDef,
  LocalizedText,
  PlayerStatsSnapshot,
  SaveData,
} from '../types/game';
import {
  GEAR_RARITY_COLORS,
  GEAR_RARITY_LABELS,
  GEAR_SLOT_LABELS,
  GEAR_SLOT_ORDER,
} from '../data/battlefieldGear';
import {
  EVOLUTION_LEVEL_STAGE_1,
  EVOLUTION_LEVEL_STAGE_2,
  EVOLUTION_STAGE_LABELS,
  getEvolutionTalentById,
} from '../data/evolutions';
import {
  FUSION_RECIPES,
  FUSION_RECIPE_LIST,
  PASSIVES,
  WEAPONS,
} from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface TabInspectorModalProps {
  character: CharacterDef;
  stats: PlayerStatsSnapshot;
  weapons: ActiveWeaponSlot[];
  passives: ActivePassiveSlot[];
  weaponSlots?: number;
  passiveSlots?: number;
  runGold: number;
  runLevel: number;
  account: AccountProgress;
  save: SaveData;
  isOverDraft?: boolean;
  onClose: () => void;
}

const SLOT_PLACEHOLDER_ICONS: Record<BattlefieldGearSlot, string> = {
  blade: '⚔',
  charm: '🧿',
  trinket: '💍',
  relic: '🏺',
};

interface GearStatEntry {
  key: keyof BattlefieldGearStats;
  label: LocalizedText;
  format: (value: number) => string;
}

const GEAR_STAT_ENTRIES: GearStatEntry[] = [
  {
    key: 'flatAttack',
    label: { 'zh-TW': '攻擊', en: 'ATK', ja: '攻撃' },
    format: (v) => `+${Math.round(v)}`,
  },
  {
    key: 'mightMul',
    label: { 'zh-TW': '威力', en: 'Might', ja: '威力' },
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  {
    key: 'maxHp',
    label: { 'zh-TW': '最大生命', en: 'Max HP', ja: '最大HP' },
    format: (v) => `+${Math.round(v)}`,
  },
  {
    key: 'hpRegen',
    label: { 'zh-TW': '回血', en: 'Regen', ja: '再生' },
    format: (v) => `+${formatOneDecimal(v)}/s`,
  },
  {
    key: 'moveSpeed',
    label: { 'zh-TW': '移速', en: 'Speed', ja: '速度' },
    format: (v) => `+${Math.round(v)}`,
  },
  {
    key: 'critChance',
    label: { 'zh-TW': '暴擊', en: 'Crit', ja: '会心' },
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  {
    key: 'armor',
    label: { 'zh-TW': '護甲', en: 'Armor', ja: '防御' },
    format: (v) => `+${Math.round(v)}`,
  },
  {
    key: 'cooldownRed',
    label: { 'zh-TW': '冷卻', en: 'CDR', ja: 'CD短縮' },
    format: (v) => `-${Math.round(v * 100)}%`,
  },
  {
    key: 'areaMul',
    label: { 'zh-TW': '範圍', en: 'Area', ja: '範囲' },
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  {
    key: 'projectileBonus',
    label: { 'zh-TW': '彈數', en: 'Proj', ja: '弾数' },
    format: (v) => `+${Math.round(v)}`,
  },
  {
    key: 'pickupRadius',
    label: { 'zh-TW': '拾取', en: 'Pickup', ja: '拾取' },
    format: (v) => `+${Math.round(v)}px`,
  },
  {
    key: 'goldGainMul',
    label: { 'zh-TW': '金幣', en: 'Gold', ja: '金貨' },
    format: (v) => `+${Math.round(v * 100)}%`,
  },
  {
    key: 'xpGainMul',
    label: { 'zh-TW': '經驗', en: 'XP', ja: '経験値' },
    format: (v) => `+${Math.round(v * 100)}%`,
  },
];

function formatOneDecimal(v: number): string {
  const rounded = Math.round(v * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}` : rounded.toFixed(1);
}

export const TabInspectorModal: React.FC<TabInspectorModalProps> = ({
  character,
  stats,
  weapons,
  passives,
  weaponSlots = 6,
  passiveSlots = 6,
  runGold,
  runLevel,
  account,
  save,
  isOverDraft = false,
  onClose,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;
  const ownedShopIds = save.shop?.owned ?? [];
  const equippedGearCount = GEAR_SLOT_ORDER.reduce(
    (acc, slot) => acc + (stats.equippedGear[slot] ? 1 : 0),
    0,
  );

  const statCards: Array<{
    id: string;
    icon: string;
    label: LocalizedText;
    value: string;
    accent?: 'gold' | 'crimson' | 'cyan' | 'emerald';
  }> = [
    {
      id: 'hp',
      icon: '♥',
      label: { 'zh-TW': '生命值', en: 'HP', ja: 'HP' },
      value: `${Math.max(0, Math.ceil(stats.hp))} / ${Math.ceil(stats.maxHp)}`,
      accent: 'crimson',
    },
    {
      id: 'flatAttack',
      icon: '⚔',
      label: { 'zh-TW': '基礎攻擊', en: 'Flat Attack', ja: '基礎攻撃力' },
      value: `+${Math.round(stats.flatAttack)}`,
      accent: 'gold',
    },
    {
      id: 'might',
      icon: '✦',
      label: { 'zh-TW': '全武器威力', en: 'Might', ja: '全武器威力' },
      value: `${Math.round(stats.mightPct)}%`,
      accent: 'gold',
    },
    {
      id: 'moveSpeed',
      icon: '🪽',
      label: { 'zh-TW': '移動速度', en: 'Move Speed', ja: '移動速度' },
      value: `${Math.round(stats.moveSpeed)}`,
      accent: 'cyan',
    },
    {
      id: 'crit',
      icon: '💥',
      label: { 'zh-TW': '暴擊機率', en: 'Crit Chance', ja: 'クリティカル率' },
      value: `${formatOneDecimal(stats.critPct)}%`,
      accent: 'crimson',
    },
    {
      id: 'armor',
      icon: '🛡',
      label: { 'zh-TW': '護甲減傷', en: 'Armor', ja: '防御力' },
      value: `${formatOneDecimal(stats.armor)}`,
    },
    {
      id: 'cdr',
      icon: '⌛',
      label: { 'zh-TW': '冷卻縮減', en: 'Cooldown Red.', ja: 'CD短縮' },
      value: `${formatOneDecimal(stats.cooldownRedPct)}%`,
      accent: 'cyan',
    },
    {
      id: 'area',
      icon: '◎',
      label: { 'zh-TW': '攻擊範圍', en: 'Attack Area', ja: '攻撃範囲' },
      value: `${Math.round(stats.areaPct)}%`,
    },
    {
      id: 'pickup',
      icon: '🧲',
      label: { 'zh-TW': '拾取半徑', en: 'Pickup Radius', ja: '拾取範囲' },
      value: `${Math.round(stats.pickupRadius)} px`,
    },
    {
      id: 'regen',
      icon: '✚',
      label: { 'zh-TW': '生命回復', en: 'HP Regen', ja: 'HP自動回復' },
      value: `${formatOneDecimal(stats.hpRegen)}/s`,
      accent: 'emerald',
    },
    {
      id: 'goldGain',
      icon: '💰',
      label: { 'zh-TW': '金幣獲取', en: 'Gold Gain', ja: 'ゴールド獲得' },
      value: `${Math.round(stats.goldGainPct)}%`,
      accent: 'gold',
    },
    {
      id: 'xpGain',
      icon: '✧',
      label: { 'zh-TW': '經驗獲取', en: 'XP Gain', ja: '経験値獲得' },
      value: `${Math.round(stats.xpGainPct)}%`,
      accent: 'cyan',
    },
    {
      id: 'projectiles',
      icon: '☄',
      label: { 'zh-TW': '額外投射物', en: 'Bonus Projectiles', ja: '追加投射物' },
      value: `+${stats.projectileBonus}`,
      accent: 'gold',
    },
    {
      id: 'runGold',
      icon: '🪙',
      label: { 'zh-TW': '本場金幣', en: 'Run Gold', ja: '所持ゴールド' },
      value: `${runGold.toLocaleString()} G`,
      accent: 'gold',
    },
    {
      id: 'accountLv',
      icon: '♛',
      label: { 'zh-TW': '帳號等級', en: 'Account LV', ja: 'アカウントLV' },
      value: `LV ${account.level}`,
      accent: 'gold',
    },
  ];

  const weaponMap = new Map(weapons.map((w) => [w.id, w]));
  const passiveMap = new Map(passives.map((p) => [p.id, p]));
  const ownedRecipeWeapons = weapons
    .map((slot) => WEAPONS[slot.id])
    .filter((w): w is NonNullable<typeof w> => Boolean(w));

  return (
    <div
      className="modal-backdrop modal-backdrop--inspector"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '戰況屬性・裝備與超限配方',
        en: 'Battle Stats, Gear & ULTRA Recipes',
        ja: 'ステータス・装備・ULTRA進化レシピ',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playUiClick();
          onClose();
        }
      }}
    >
      <div
        className="modal-panel modal-panel--wide tab-inspector panel-themed panel-themed--common"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_common.webp")` }}
        data-testid="tab-inspector-modal"
      >
        <div className="modal-header tab-inspector__header">
          <div className="tab-inspector__identity">
            <div className="tab-inspector__avatar">
              <img src={`${baseUrl}${character.sprites.chibi}`} alt={pick(character.name)} />
            </div>
            <div>
              <h2 className="modal-header__title">
                📊{' '}
                {pick({
                  'zh-TW': '戰況屬性・裝備與超限配方',
                  en: 'Character Stats, Gear & ULTRA Recipes',
                  ja: '戦況ステータス・装備・ULTRA進化レシピ',
                })}
              </h2>
              <p className="modal-header__sub">
                {pick(character.name)} · LV {runLevel} ·{' '}
                <span className="inspector-evo-stage-pill">
                  {pick(EVOLUTION_STAGE_LABELS[stats.evolutionStage ?? 0])}
                </span>{' '}
                ·{' '}
                {pick({
                  'zh-TW': '按 Tab 或 Esc 返回戰鬥',
                  en: 'Press Tab or Esc to resume battle',
                  ja: 'Tab または Esc で戦闘に戻る',
                })}
              </p>
            </div>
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

        <div className="modal-body tab-inspector__body tab-inspector__body--two-col">
          {/* LEFT COLUMN (~66%): Live Stats (Top) + Weapons/Passives & 4 Gear Cards (Bottom) */}
          <div className="tab-inspector__col-main">
          {/* Section 1: Live Character Stats Grid */}
          <section className="tab-inspector__section">
            <div className="tab-inspector__section-head">
              <h3 className="tab-inspector__section-title">
                ✦{' '}
                {pick({
                  'zh-TW': '即時角色屬性總覽',
                  en: 'Live Character Stats',
                  ja: 'リアルタイム・ステータス',
                })}
              </h3>
              <span className="tab-inspector__section-meta">
                {pick({
                  'zh-TW': '含天賦・遺物・被動・戰地裝備加成',
                  en: 'Includes Talents, Relics, Passives & Gear',
                  ja: '天賦・遺物・パッシブ・戦地装備込み',
                })}
              </span>
            </div>

            <div className="inspector-stats-grid">
              {statCards.map((card) => (
                <div
                  key={card.id}
                  className={`inspector-stat-card ${
                    card.accent ? `inspector-stat-card--${card.accent}` : ''
                  }`}
                >
                  <span className="inspector-stat-card__label">
                    <span className="inspector-stat-card__icon" aria-hidden="true">
                      {card.icon}
                    </span>
                    <span>{pick(card.label)}</span>
                  </span>
                  <span className="inspector-stat-card__value">{card.value}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Section 2: Equipped Loadout & 4 Temporary Battlefield Gear Slots */}
          <section className="tab-inspector__section">
            <div className="tab-inspector__section-head">
              <h3 className="tab-inspector__section-title">
                ⚔{' '}
                {pick({
                  'zh-TW': '目前配置與戰地臨時裝備',
                  en: 'Equipped Loadout & Temporary Battlefield Gear',
                  ja: '装備中ロードアウト＆戦地限定装備',
                })}
              </h3>
              <span className="tab-inspector__section-meta">
                {pick({
                  'zh-TW': `已裝備 ${equippedGearCount} / ${GEAR_SLOT_ORDER.length} 件（僅本場生效）`,
                  en: `${equippedGearCount} / ${GEAR_SLOT_ORDER.length} Equipped (This Run Only)`,
                  ja: `装備中 ${equippedGearCount} / ${GEAR_SLOT_ORDER.length}（今回限定）`,
                })}
              </span>
            </div>

            <div className="tab-inspector__loadout">
              <div className="tab-inspector__loadout-group">
                <span className="build-overview__label">
                  {pick({ 'zh-TW': '主動武裝', en: 'Active Weapons', ja: '装備中の武装' })} (
                  {weapons.length}/{weaponSlots})
                </span>
                <div className="build-chips">
                  {weapons.map((slot) => {
                    const def = WEAPONS[slot.id];
                    const fusion =
                      slot.isFusion && slot.fusionId ? FUSION_RECIPES[slot.fusionId] : undefined;
                    const isFusion = Boolean(fusion);
                    const isUltra = Boolean(slot.isUltra);
                    return (
                      <span
                        key={slot.id}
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
                                boxShadow: '0 0 12px rgba(251, 113, 133, 0.38)',
                              }
                            : undefined
                        }
                      >
                        <span>{fusion?.icon ?? def?.icon ?? '✦'}</span>
                        <span>
                          {fusion
                            ? pick(fusion.name)
                            : def
                              ? pick(isUltra && def.evolvedName ? def.evolvedName : def.name)
                              : slot.id}
                        </span>
                        <span className="build-chip__lv">
                          {isFusion ? '★ FUSION' : isUltra ? '★ ULTRA' : `Lv ${slot.level}`}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="tab-inspector__loadout-group">
                <span className="build-overview__label">
                  {pick({ 'zh-TW': '被動秘寶', en: 'Active Passives', ja: 'パッシブ秘宝' })} (
                  {passives.length}/{passiveSlots})
                </span>
                <div className="build-chips">
                  {passives.length === 0 ? (
                    <span className="tab-inspector__empty-inline">
                      {pick({
                        'zh-TW': '尚未取得被動秘寶',
                        en: 'None equipped yet',
                        ja: 'まだ装備していません',
                      })}
                    </span>
                  ) : (
                    passives.map((slot) => {
                      const def = PASSIVES[slot.id];
                      return (
                        <span key={slot.id} className="build-chip">
                          <span>{def?.icon ?? '✧'}</span>
                          <span>{def ? pick(def.name) : slot.id}</span>
                          <span className="build-chip__lv">Lv {slot.level}</span>
                        </span>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="tab-inspector__loadout-group tab-inspector__loadout-group--evolution">
                <span className="build-overview__label">
                  {pick({
                    'zh-TW': '角色進化天賦（固有被動進化）',
                    en: 'Evolution Talents (Innate Passive Upgrades)',
                    ja: '進化天賦（固有パッシブ強化）',
                  })}{' '}
                  ({(stats.evolutionTalents ?? []).length}/2)
                </span>
                <div className="inspector-evo-slots">
                  {([1, 2] as const).map((tier) => {
                    const active = (stats.evolutionTalents ?? []).find((t) => t.tier === tier);
                    const def = active ? getEvolutionTalentById(active.id) : undefined;
                    const unlockLv = tier === 1 ? EVOLUTION_LEVEL_STAGE_1 : EVOLUTION_LEVEL_STAGE_2;
                    if (!def) {
                      return (
                        <div key={tier} className="inspector-evo-card inspector-evo-card--locked">
                          <span className="inspector-evo-card__tier">
                            {tier === 1 ? 'STAGE I' : 'STAGE II'} · LV {unlockLv}
                          </span>
                          <span className="inspector-evo-card__locked-txt">
                            {pick({
                              'zh-TW': `達到 Lv.${unlockLv} 觸發進化二選一`,
                              en: `Reaches Lv.${unlockLv} to unlock 2-choose-1 Evolution`,
                              ja: `Lv.${unlockLv}到達で進化二択を解放`,
                            })}
                          </span>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={tier}
                        className="inspector-evo-card inspector-evo-card--unlocked"
                        style={{ borderColor: def.color }}
                      >
                        <div className="inspector-evo-card__head">
                          <span className="inspector-evo-card__icon">{def.icon}</span>
                          <span className="inspector-evo-card__name">{pick(def.name)}</span>
                          <span className="inspector-evo-card__tier">
                            {tier === 1 ? 'STAGE I' : 'STAGE II'}
                          </span>
                        </div>
                        <div className="inspector-evo-card__desc">{pick(def.passiveChange)}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="inspector-gear-grid">
              {GEAR_SLOT_ORDER.map((slot) => {
                const gear = stats.equippedGear[slot];
                const slotLabel = pick(GEAR_SLOT_LABELS[slot]);

                if (!gear) {
                  return (
                    <div key={slot} className="inspector-gear-card inspector-gear-card--empty">
                      <div className="inspector-gear-card__head">
                        <span className="inspector-gear-card__slot">{slotLabel}</span>
                        <span className="inspector-gear-card__empty-tag">
                          {pick({ 'zh-TW': '空欄位', en: 'EMPTY', ja: '未装備' })}
                        </span>
                      </div>
                      <div className="inspector-gear-card__empty-body">
                        <span className="inspector-gear-card__placeholder" aria-hidden="true">
                          {SLOT_PLACEHOLDER_ICONS[slot]}
                        </span>
                        <span className="inspector-gear-card__hint">
                          {pick({
                            'zh-TW': '擊敗頭目掉落',
                            en: 'Drop from Bosses',
                            ja: 'ボス撃破でドロップ',
                          })}
                        </span>
                      </div>
                    </div>
                  );
                }

                const rarityColor = GEAR_RARITY_COLORS[gear.rarity] ?? gear.color;
                const activeStats = GEAR_STAT_ENTRIES.filter((entry) => {
                  const val = gear.stats[entry.key];
                  return typeof val === 'number' && val !== 0;
                });

                return (
                  <div
                    key={slot}
                    className={`inspector-gear-card inspector-gear-card--${gear.rarity}`}
                    style={{ '--gear-rarity': rarityColor } as React.CSSProperties}
                  >
                    <div className="inspector-gear-card__head">
                      <span className="inspector-gear-card__slot">{slotLabel}</span>
                      <span className={`inspector-gear-card__rarity inspector-gear-card__rarity--${gear.rarity}`}>
                        {pick(GEAR_RARITY_LABELS[gear.rarity])}
                      </span>
                    </div>

                    <div className="inspector-gear-card__main">
                      <div className="inspector-gear-card__icon" aria-hidden="true">
                        {gear.icon}
                      </div>
                      <div className="inspector-gear-card__info">
                        <div className="inspector-gear-card__name">{pick(gear.name)}</div>
                        <div className="inspector-gear-card__flavor">{pick(gear.flavor)}</div>
                      </div>
                    </div>

                    {gear.passiveEffect && (
                      <div className="inspector-gear-card__passive">
                        <span className="inspector-gear-card__passive-icon" aria-hidden="true">
                          ✦
                        </span>
                        <span>{pick(gear.passiveEffect)}</span>
                      </div>
                    )}

                    <div className="inspector-gear-card__stats">
                      {activeStats.map((entry) => {
                        const val = gear.stats[entry.key] as number;
                        return (
                          <span key={entry.key} className="inspector-gear-stat-chip">
                            {pick(entry.label)} {entry.format(val)}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
          </div>

          {/* RIGHT COLUMN (~34%): Equipped Weapons ULTRA Recipes (Always visible, zero scroll!) */}
          <aside className="tab-inspector__col-recipes">
          {/* Section 3: ULTRA Evolution Recipe Matrix (Equipped Weapons Only) */}
          <section className="tab-inspector__section tab-inspector__section--recipes">
            <div className="tab-inspector__section-head">
              <h3 className="tab-inspector__section-title">
                ★{' '}
                {pick({
                  'zh-TW': `持有武器 ULTRA 超限配方 (${ownedRecipeWeapons.length})`,
                  en: `Equipped Weapons ULTRA Recipes (${ownedRecipeWeapons.length})`,
                  ja: `所持武器 ULTRA 進化レシピ (${ownedRecipeWeapons.length})`,
                })}
              </h3>
              <span className="tab-inspector__section-meta">
                {pick({
                  'zh-TW': '僅顯示目前已持有武器 · 武器 Lv.6 + 對應被動秘寶 + 軍械藍圖',
                  en: 'Equipped weapons only · Lv.6 + Synergy Passive + Shop Blueprint',
                  ja: '所持武器のみ表示 · 武器 Lv.6 + 対応パッシブ + 設計図',
                })}
              </span>
            </div>

            <div className="ultra-recipe-grid">
              {ownedRecipeWeapons.map((weapon) => {
                const ownedWeapon = weaponMap.get(weapon.id);
                const synergyDef = weapon.synergyPassive
                  ? PASSIVES[weapon.synergyPassive]
                  : undefined;
                const ownedPassive = weapon.synergyPassive
                  ? passiveMap.get(weapon.synergyPassive)
                  : undefined;
                const blueprintUnlocked = weapon.ultraBlueprintId
                  ? ownedShopIds.includes(weapon.ultraBlueprintId)
                  : true;
                const isFused = Boolean(ownedWeapon?.isFusion);
                const isEvolved = Boolean(ownedWeapon?.isUltra);
                const isReady =
                  !isEvolved &&
                  Boolean(ownedWeapon && ownedWeapon.level >= weapon.maxLevel) &&
                  Boolean(ownedPassive) &&
                  blueprintUnlocked;

                const rowStateClass = isEvolved
                  ? 'ultra-recipe-row--evolved'
                  : isReady
                    ? 'ultra-recipe-row--ready'
                    : blueprintUnlocked
                      ? 'ultra-recipe-row--unlocked'
                      : 'ultra-recipe-row--locked';

                let statusBadge: string;
                if (isFused) {
                  statusBadge = pick({
                    'zh-TW': '★ 已融合 FUSION',
                    en: '★ FUSED',
                    ja: '★ 融合済み',
                  });
                } else if (isEvolved) {
                  statusBadge = pick({
                    'zh-TW': '★ 已超限',
                    en: '★ EVOLVED',
                    ja: '★ 超限済み',
                  });
                } else if (isReady) {
                  statusBadge = pick({
                    'zh-TW': '✦ 可立即超限！',
                    en: '✦ READY TO EVOLVE!',
                    ja: '✦ 超限可能！',
                  });
                } else if (blueprintUnlocked) {
                  statusBadge = pick({
                    'zh-TW': '🔓 藍圖已解鎖',
                    en: '🔓 Blueprint Unlocked',
                    ja: '🔓 設計図解放済',
                  });
                } else {
                  statusBadge = pick({
                    'zh-TW': '🔒 需於軍械商店購買藍圖',
                    en: '🔒 Unlock Blueprint in Shop',
                    ja: '🔒 ショップで設計図購入',
                  });
                }

                return (
                  <div
                    key={weapon.id}
                    className={`ultra-recipe-row ${rowStateClass}`}
                    style={{ '--recipe-accent': weapon.color } as React.CSSProperties}
                  >
                    <div className="ultra-recipe-row__formula">
                      <span
                        className={`ultra-recipe-node ${
                          ownedWeapon ? 'ultra-recipe-node--owned' : ''
                        }`}
                      >
                        <span className="ultra-recipe-node__icon" aria-hidden="true">
                          {weapon.icon}
                        </span>
                        <span className="ultra-recipe-node__name">{pick(weapon.name)}</span>
                        {ownedWeapon && (
                          <span className="ultra-recipe-node__lv">
                            {ownedWeapon.isUltra ? '★' : `Lv.${ownedWeapon.level}`}
                          </span>
                        )}
                      </span>

                      <span className="ultra-recipe-row__op" aria-hidden="true">
                        +
                      </span>

                      <span
                        className={`ultra-recipe-node ${
                          ownedPassive ? 'ultra-recipe-node--owned' : ''
                        }`}
                      >
                        <span className="ultra-recipe-node__icon" aria-hidden="true">
                          {synergyDef?.icon ?? '✧'}
                        </span>
                        <span className="ultra-recipe-node__name">
                          {synergyDef ? pick(synergyDef.name) : '—'}
                        </span>
                        {ownedPassive && (
                          <span className="ultra-recipe-node__lv">Lv.{ownedPassive.level}</span>
                        )}
                      </span>

                      <span className="ultra-recipe-row__op ultra-recipe-row__op--arrow" aria-hidden="true">
                        →
                      </span>

                      <span className="ultra-recipe-node ultra-recipe-node--ultra">
                        <span className="ultra-recipe-node__name">
                          ★ {weapon.evolvedName ? pick(weapon.evolvedName) : pick(weapon.name)}
                        </span>
                      </span>
                    </div>

                    <span className="ultra-recipe-row__badge">{statusBadge}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 4: Dual-ULTRA Fusion Recipes (Only owned recipes relevant to this run!) */}
          {(() => {
            const relevantFusionRecipes = FUSION_RECIPE_LIST.filter(
              (r) =>
                ownedShopIds.includes(r.shopItemId) &&
                (weaponMap.has(r.weaponA) ||
                  weaponMap.has(r.weaponB) ||
                  weapons.some((w) => w.fusionId === r.id)),
            );
            if (relevantFusionRecipes.length === 0) return null;
            return (
          <section className="tab-inspector__section tab-inspector__section--recipes" style={{ marginTop: '0.55rem' }}>
            <div className="tab-inspector__section-head">
              <h3 className="tab-inspector__section-title">
                🔥{' '}
                {pick({
                  'zh-TW': `本局可觸發融合配方 (${relevantFusionRecipes.length})`,
                  en: `Active Fusion Recipes (${relevantFusionRecipes.length})`,
                  ja: `本戦の融合レシピ (${relevantFusionRecipes.length})`,
                })}
              </h3>
              <span className="tab-inspector__section-meta">
                {pick({
                  'zh-TW': '僅顯示已購秘典且持有任一前置武器 · 雙 ULTRA 融合並空出 1 欄',
                  en: 'Owned tomes w/ held component · Dual ULTRA merges & frees 1 slot',
                  ja: '所持秘典＆前提武器所持のみ表示 · 双ULTRA合体＆枠+1解放',
                })}
              </span>
            </div>

            <div className="ultra-recipe-grid">
              {relevantFusionRecipes.map((recipe) => {
                const defA = WEAPONS[recipe.weaponA];
                const defB = WEAPONS[recipe.weaponB];
                const slotA = weaponMap.get(recipe.weaponA);
                const slotB = weaponMap.get(recipe.weaponB);
                const recipeUnlocked = ownedShopIds.includes(recipe.shopItemId);
                const isFused = weapons.some((w) => w.fusionId === recipe.id);
                const isReady =
                  !isFused &&
                  recipeUnlocked &&
                  Boolean(slotA?.isUltra && !slotA.isFusion) &&
                  Boolean(slotB?.isUltra && !slotB.isFusion);

                const rowStateClass = isFused
                  ? 'ultra-recipe-row--evolved'
                  : isReady
                    ? 'ultra-recipe-row--ready'
                    : recipeUnlocked
                      ? 'ultra-recipe-row--unlocked'
                      : 'ultra-recipe-row--locked';

                let fusionBadge: string;
                if (isFused) {
                  fusionBadge = pick({
                    'zh-TW': '★ 已融合 FUSION',
                    en: '★ FUSED',
                    ja: '★ 融合済み',
                  });
                } else if (isReady) {
                  fusionBadge = pick({
                    'zh-TW': '🔥 可立即融合！',
                    en: '🔥 READY TO FUSE!',
                    ja: '🔥 融合可能！',
                  });
                } else if (recipeUnlocked) {
                  fusionBadge = pick({
                    'zh-TW': '🔓 秘典已解鎖',
                    en: '🔓 Recipe Unlocked',
                    ja: '🔓 秘典解放済',
                  });
                } else {
                  fusionBadge = pick({
                    'zh-TW': `🔒 商店解鎖 (LV ${recipe.requiredAccountLevel})`,
                    en: `🔒 Shop Unlock (LV ${recipe.requiredAccountLevel})`,
                    ja: `🔒 ショップ解放 (LV ${recipe.requiredAccountLevel})`,
                  });
                }

                return (
                  <div
                    key={recipe.id}
                    className={`ultra-recipe-row ${rowStateClass}`}
                    style={
                      {
                        '--recipe-accent': recipe.color,
                        ...(isFused || isReady
                          ? {
                              borderColor: 'rgba(251, 113, 133, 0.85)',
                              boxShadow: '0 0 12px rgba(251, 113, 133, 0.25)',
                            }
                          : {}),
                      } as React.CSSProperties
                    }
                  >
                    <div className="ultra-recipe-row__formula">
                      <span
                        className={`ultra-recipe-node ${
                          slotA?.isUltra || isFused ? 'ultra-recipe-node--owned' : ''
                        }`}
                      >
                        <span className="ultra-recipe-node__icon" aria-hidden="true">
                          {defA?.icon ?? '✦'}
                        </span>
                        <span className="ultra-recipe-node__name">
                          {defA ? pick(defA.name) : recipe.weaponA}
                        </span>
                        {(slotA || isFused) && (
                          <span className="ultra-recipe-node__lv">
                            {isFused || slotA?.isUltra ? '★' : `Lv.${slotA?.level}`}
                          </span>
                        )}
                      </span>

                      <span className="ultra-recipe-row__op" aria-hidden="true">
                        +
                      </span>

                      <span
                        className={`ultra-recipe-node ${
                          slotB?.isUltra || isFused ? 'ultra-recipe-node--owned' : ''
                        }`}
                      >
                        <span className="ultra-recipe-node__icon" aria-hidden="true">
                          {defB?.icon ?? '✦'}
                        </span>
                        <span className="ultra-recipe-node__name">
                          {defB ? pick(defB.name) : recipe.weaponB}
                        </span>
                        {(slotB || isFused) && (
                          <span className="ultra-recipe-node__lv">
                            {isFused || slotB?.isUltra ? '★' : `Lv.${slotB?.level}`}
                          </span>
                        )}
                      </span>

                      <span className="ultra-recipe-row__op ultra-recipe-row__op--arrow" aria-hidden="true">
                        →
                      </span>

                      <span
                        className="ultra-recipe-node ultra-recipe-node--ultra"
                        style={{ color: '#fda4af' }}
                      >
                        <span className="ultra-recipe-node__name">
                          {recipe.icon} {pick(recipe.name)}
                        </span>
                      </span>
                    </div>

                    <span className="ultra-recipe-row__badge">{fusionBadge}</span>
                  </div>
                );
              })}
            </div>
          </section>
            );
          })()}
          </aside>
        </div>

        <div className="modal-footer">
          <div className="bshop-footer-hint">
            <span className="bshop-keycap">TAB</span> / <span className="bshop-keycap">ESC</span>{' '}
            {isOverDraft
              ? pick({
                  'zh-TW': '關閉戰況面板並返回升級抽卡',
                  en: 'Close inspector & return to upgrade draft',
                  ja: 'ステータス画面を閉じてカード選択へ戻る',
                })
              : pick({
                  'zh-TW': '關閉戰況面板並恢復戰鬥',
                  en: 'Close inspector & resume battle',
                  ja: 'ステータス画面を閉じて戦闘再開',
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
            {isOverDraft
              ? `↩ ${pick({ 'zh-TW': '返回抽卡', en: 'Return to Draft', ja: '選択に戻る' })}`
              : `⚔ ${pick({ 'zh-TW': '返回戰鬥', en: 'Resume Battle', ja: '戦闘に戻る' })}`}
          </button>
        </div>
      </div>
    </div>
  );
};
