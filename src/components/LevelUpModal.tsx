import React, { useEffect } from 'react';
import type { DraftState, UpgradeChoice } from '../types/game';
import { FUSION_RECIPES, PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface LevelUpModalProps {
  level: number;
  draftState: DraftState;
  inspectorOpen?: boolean;
  onOpenInspector?: () => void;
  onSelect: (choice: UpgradeChoice) => void;
  onReroll: () => void;
  onHold: (choiceId: string) => void;
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({
  level,
  draftState,
  inspectorOpen = false,
  onOpenInspector,
  onSelect,
  onReroll,
  onHold,
}) => {
  const { pick } = useI18n();
  const { choices, rerollsLeft, rerollsMax, holdsLeft, holdsMax, heldChoiceId } = draftState;

  useEffect(() => {
    if (inspectorOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '1' && choices[0]) {
        e.preventDefault();
        soundEngine.playUiClick();
        onSelect(choices[0]);
      } else if (e.key === '2' && choices[1]) {
        e.preventDefault();
        soundEngine.playUiClick();
        onSelect(choices[1]);
      } else if (e.key === '3' && choices[2]) {
        e.preventDefault();
        soundEngine.playUiClick();
        onSelect(choices[2]);
      } else if ((e.key === 'r' || e.key === 'R') && rerollsLeft > 0) {
        e.preventDefault();
        onReroll();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [choices, rerollsLeft, inspectorOpen, onSelect, onReroll]);

  const renderLevelProgress = (choice: UpgradeChoice): string | null => {
    if (choice.kind === 'weapon_fusion') {
      return '★ ULTRA + ★ ULTRA → ★ FUSION';
    }
    if (choice.kind === 'weapon_ultra') {
      return 'Lv 6 → ★ ULTRA';
    }
    if (choice.kind === 'weapon_new' || choice.kind === 'passive_new') {
      return 'Lv 1';
    }
    if (
      (choice.kind === 'weapon_upgrade' || choice.kind === 'passive_upgrade') &&
      choice.nextLevel
    ) {
      return `Lv ${Math.max(1, choice.nextLevel - 1)} → Lv ${choice.nextLevel}`;
    }
    if (choice.kind === 'endrun_flat_stat' && typeof choice.flatStatAmount === 'number') {
      return `+${choice.flatStatAmount} ${pick({
        'zh-TW': '常數強化',
        en: 'FLAT BONUS',
        ja: '固定値強化',
      })}`;
    }
    return null;
  };

  const canReroll = rerollsLeft > 0;
  const canHold = holdsLeft > 0;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': `星界昇華升級選擇 LV ${level}`,
        en: `Celestial Ascension Level ${level} Upgrade Draft`,
        ja: `星界覚醒レベル ${level} 強化選択`,
      })}
    >
      <div className="tarot-container">
        <h2 className="tarot-heading">
          ✦{' '}
          {pick({
            'zh-TW': `星界昇華 · LV ${level}`,
            en: `CELESTIAL ASCENSION · LV ${level}`,
            ja: `星界覚醒 · LV ${level}`,
          })}{' '}
          ✦
        </h2>
        <p className="tarot-sub">
          {pick({
            'zh-TW': '選擇一張星界塔羅牌強化你的武裝（按鍵 1 / 2 / 3 選擇 · R 重抽 · TAB 查看屬性與合成表）',
            en: 'Choose a tarot blessing to empower your build (1 / 2 / 3 to pick · R to Reroll · TAB for Stats & Recipes)',
            ja: 'タロットカードを1枚選んで武装を強化（1 / 2 / 3 選択・R リロール・TAB ステータス＆合成表）',
          })}
        </p>

        <div className="tarot-grid">
          {choices.map((choice, idx) => {
            const levelText = renderLevelProgress(choice);
            const isFusion = choice.kind === 'weapon_fusion';
            const isUltra = choice.kind === 'weapon_ultra';
            const isFlatStat = choice.kind === 'endrun_flat_stat';
            const isHeld = Boolean(choice.isHeld || heldChoiceId === choice.id);

            const fusionRecipe =
              isFusion && choice.fusionId ? FUSION_RECIPES[choice.fusionId] : undefined;
            const fusionWeaponA = fusionRecipe ? WEAPONS[fusionRecipe.weaponA] : undefined;
            const fusionWeaponB = fusionRecipe ? WEAPONS[fusionRecipe.weaponB] : undefined;

            const resolvedSynergyId =
              choice.synergyPassiveId ??
              (choice.weaponId ? WEAPONS[choice.weaponId]?.synergyPassive : undefined);
            const synergyPassive = resolvedSynergyId ? PASSIVES[resolvedSynergyId] : undefined;

            const cardClasses = [
              'tarot-card',
              isFusion ? 'tarot-card--ultra tarot-card--fusion' : '',
              isUltra ? 'tarot-card--ultra' : '',
              isFlatStat ? 'tarot-card--flat' : '',
              isHeld ? 'tarot-card--held' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <div
                key={choice.id}
                role="button"
                tabIndex={0}
                className={cardClasses}
                style={
                  {
                    '--card-accent': isFusion
                      ? '#fb7185'
                      : isUltra
                        ? '#f6e3ad'
                        : choice.accentColor,
                    ...(isFusion
                      ? {
                          borderColor: 'rgba(251, 113, 133, 0.95)',
                          background:
                            'linear-gradient(160deg, rgba(136, 19, 55, 0.92) 0%, rgba(30, 14, 34, 0.96) 52%, rgba(120, 53, 15, 0.88) 100%)',
                          boxShadow:
                            '0 0 28px rgba(244, 63, 94, 0.45), inset 0 0 18px rgba(253, 224, 71, 0.2)',
                        }
                      : {}),
                  } as React.CSSProperties
                }
                onClick={() => {
                  soundEngine.playUiClick();
                  onSelect(choice);
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    soundEngine.playUiClick();
                    onSelect(choice);
                  }
                }}
              >
                <span className="tarot-card__key" aria-hidden="true">
                  {idx + 1}
                </span>

                {isHeld ? (
                  <span
                    className="tarot-card__held-ribbon"
                    title={pick({
                      'zh-TW': '此牌已保留，將必定現身於下一次升級抽牌',
                      en: 'Pinned! Guaranteed to return in your next level-up draft',
                      ja: 'キープ済！次回のレベルアップ抽選に必ず再登場します',
                    })}
                  >
                    🔖{' '}
                    {pick({
                      'zh-TW': '已保留',
                      en: 'HELD',
                      ja: 'キープ中',
                    })}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="tarot-hold-btn"
                    disabled={!canHold}
                    title={
                      canHold
                        ? pick({
                            'zh-TW': '保留此牌至下一次升級抽牌（不影響本次選擇）',
                            en: 'Reserve this card for your next level-up draft',
                            ja: 'このカードを次回のレベルアップ抽選へキープする',
                          })
                        : pick({
                            'zh-TW': '無剩餘保留次數（可於軍械商店升級「時序書籤」增加次數）',
                            en: 'No Hold charges left (Upgrade Temporal Bookmark in Reliquary Shop)',
                            ja: 'キープ回数不足（武器庫ショップで「時序のしおり」を強化可能）',
                          })
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!canHold) return;
                      onHold(choice.id);
                    }}
                  >
                    <span aria-hidden="true">🔖</span>
                    <span>
                      {pick({
                        'zh-TW': '保留',
                        en: 'Hold',
                        ja: 'キープ',
                      })}
                    </span>
                  </button>
                )}

                <span
                  className="tarot-card__badge"
                  style={
                    isFusion
                      ? {
                          background:
                            'linear-gradient(90deg, rgba(225, 29, 72, 0.9), rgba(245, 158, 11, 0.9))',
                          color: '#fffbeb',
                          borderColor: '#fde047',
                        }
                      : undefined
                  }
                >
                  {isFusion
                    ? pick({
                        'zh-TW': '★ 雙ULTRA 終極融合 ★',
                        en: '★ DUAL-ULTRA FUSION ★',
                        ja: '★ 双ULTRA 究極融合 ★',
                      })
                    : isUltra
                      ? pick({
                          'zh-TW': '★ ULTRA 覺醒 ★',
                          en: '★ ULTRA EVOLUTION ★',
                          ja: '★ ULTRA 覚醒 ★',
                        })
                      : isFlatStat
                        ? pick({
                            'zh-TW': '常數強化',
                            en: 'FLAT STAT',
                            ja: '定数強化',
                          })
                        : pick(choice.badge)}
                </span>

                <div className="tarot-card__icon" aria-hidden="true">
                  {choice.icon}
                </div>

                <h3 className="tarot-card__title">{pick(choice.title)}</h3>

                {levelText && <span className="tarot-card__level">{levelText}</span>}

                <p className="tarot-card__desc">{pick(choice.description)}</p>

                {isFusion && fusionWeaponA && fusionWeaponB && (
                  <div
                    className="tarot-card__synergy tarot-card__synergy--ultra"
                    style={{
                      borderColor: 'rgba(251, 113, 133, 0.75)',
                      background: 'rgba(159, 18, 57, 0.45)',
                      color: '#ffe4e6',
                    }}
                  >
                    <span>
                      {fusionWeaponA.icon} {pick(fusionWeaponA.name)} ★ + {fusionWeaponB.icon}{' '}
                      {pick(fusionWeaponB.name)} ★ ·{' '}
                      <strong>
                        {pick({
                          'zh-TW': '空出 1 武器欄',
                          en: '+1 Free Slot',
                          ja: '武器枠+1解放',
                        })}
                      </strong>
                    </span>
                  </div>
                )}

                {isUltra && synergyPassive && (
                  <div className="tarot-card__synergy tarot-card__synergy--ultra">
                    <span aria-hidden="true">{synergyPassive.icon}</span>
                    <span>
                      {pick({ 'zh-TW': '共鳴秘寶', en: 'Synergy', ja: '共鳴秘宝' })}:{' '}
                      <strong>{pick(synergyPassive.name)}</strong>
                    </span>
                  </div>
                )}

                {!isUltra &&
                  (choice.kind === 'weapon_new' || choice.kind === 'weapon_upgrade') &&
                  synergyPassive && (
                    <div className="tarot-card__synergy">
                      <span>
                        ✦ {pick({ 'zh-TW': '共鳴秘寶', en: 'ULTRA Synergy', ja: 'ULTRA共鳴' })}:{' '}
                        {synergyPassive.icon} {pick(synergyPassive.name)}
                      </span>
                    </div>
                  )}
              </div>
            );
          })}
        </div>

        <div className="tarot-actions-bar">
          <button
            type="button"
            className="btn-velvet tarot-reroll-btn"
            disabled={!canReroll}
            title={
              canReroll
                ? pick({
                    'zh-TW': '重新抽取本次升級塔羅牌（快捷鍵 R）',
                    en: 'Reroll all unheld tarot cards (Hotkey R)',
                    ja: '今回のタロット選択肢を再抽選する（ショートカット R）',
                  })
                : pick({
                    'zh-TW': '無剩餘重抽次數（可於軍械商店升級「命運星骰」增加次數）',
                    en: 'No Reroll charges left (Upgrade Fate Dice in Reliquary Shop)',
                    ja: 'リロール回数不足（武器庫ショップで「運命の星骰」を強化可能）',
                  })
            }
            onClick={() => {
              if (!canReroll) return;
              onReroll();
            }}
          >
            <span className="tarot-reroll-btn__key" aria-hidden="true">
              R
            </span>
            <span className="tarot-reroll-btn__label">
              {pick({
                'zh-TW': '↻ 重抽',
                en: '↻ Reroll',
                ja: '↻ リロール',
              })}
            </span>
            <span className="tarot-reroll-btn__charges">
              {rerollsLeft} / {rerollsMax}
            </span>
          </button>

          <div
            className={`tarot-hold-counter ${canHold ? 'tarot-hold-counter--active' : 'tarot-hold-counter--empty'}`}
            title={pick({
              'zh-TW': '點擊卡片右上角「保留」按鈕，可將該牌鎖定至下次升級抽牌',
              en: 'Click Hold on any card to reserve it for your next level-up draft',
              ja: 'カード右上の「キープ」を押すと、次回のレベルアップ抽選へ持ち越せます',
            })}
          >
            <span aria-hidden="true">🔖</span>
            <span>
              {pick({
                'zh-TW': `保留 ${holdsLeft} / ${holdsMax}`,
                en: `Hold ${holdsLeft} / ${holdsMax}`,
                ja: `キープ ${holdsLeft} / ${holdsMax}`,
              })}
            </span>
          </div>

          {onOpenInspector && (
            <button
              type="button"
              className="btn-velvet tarot-inspector-btn"
              title={pick({
                'zh-TW': '查看目前屬性、裝備與持有武器的 ULTRA 合成配方（快捷鍵 TAB）',
                en: 'Inspect current stats, gear, and ULTRA recipes for equipped weapons (Hotkey TAB)',
                ja: '現在のステータス・装備・所持武器の ULTRA 進化レシピを確認（ショートカット TAB）',
              })}
              onClick={onOpenInspector}
            >
              <span className="tarot-reroll-btn__key" aria-hidden="true">
                TAB
              </span>
              <span className="tarot-reroll-btn__label">
                {pick({
                  'zh-TW': '屬性／合成表',
                  en: 'Stats / Recipes',
                  ja: '属性／合成表',
                })}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
