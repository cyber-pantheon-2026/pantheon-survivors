import React, { useEffect } from 'react';
import type { UpgradeChoice } from '../types/game';
import { PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface LevelUpModalProps {
  level: number;
  choices: UpgradeChoice[];
  onSelect: (choice: UpgradeChoice) => void;
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({
  level,
  choices,
  onSelect,
}) => {
  const { pick } = useI18n();

  useEffect(() => {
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
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [choices, onSelect]);

  const renderLevelProgress = (choice: UpgradeChoice): string | null => {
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

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="tarot-container">
        <h2 className="tarot-heading">
          ✦ {pick({
            'zh-TW': `星界昇華 · LV ${level}`,
            en: `CELESTIAL ASCENSION · LV ${level}`,
            ja: `星界覚醒 · LV ${level}`,
          })} ✦
        </h2>
        <p className="tarot-sub">
          {pick({
            'zh-TW': '選擇一張星界塔羅牌強化你的武裝（支援按鍵 1 / 2 / 3）',
            en: 'Choose a tarot blessing to empower your build (Press 1, 2, or 3)',
            ja: 'タロットカードを1枚選んで武装を強化（キー 1 / 2 / 3 対応）',
          })}
        </p>

        <div className="tarot-grid">
          {choices.map((choice, idx) => {
            const levelText = renderLevelProgress(choice);
            const isUltra = choice.kind === 'weapon_ultra';
            const isFlatStat = choice.kind === 'endrun_flat_stat';

            const resolvedSynergyId =
              choice.synergyPassiveId ??
              (choice.weaponId ? WEAPONS[choice.weaponId]?.synergyPassive : undefined);
            const synergyPassive = resolvedSynergyId ? PASSIVES[resolvedSynergyId] : undefined;

            const cardClasses = [
              'tarot-card',
              isUltra ? 'tarot-card--ultra' : '',
              isFlatStat ? 'tarot-card--flat' : '',
            ]
              .filter(Boolean)
              .join(' ');

            return (
              <button
                key={choice.id}
                type="button"
                className={cardClasses}
                style={{ '--card-accent': isUltra ? '#f6e3ad' : choice.accentColor } as React.CSSProperties}
                onClick={() => {
                  soundEngine.playUiClick();
                  onSelect(choice);
                }}
              >
                <span className="tarot-card__key" aria-hidden="true">
                  {idx + 1}
                </span>

                <span className="tarot-card__badge">
                  {isUltra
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
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
