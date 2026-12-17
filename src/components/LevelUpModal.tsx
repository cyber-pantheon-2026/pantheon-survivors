import React, { useEffect } from 'react';
import type { UpgradeChoice } from '../types/game';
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
    if (choice.kind === 'weapon_new' || choice.kind === 'passive_new') {
      return 'Lv 1';
    }
    if (
      (choice.kind === 'weapon_upgrade' || choice.kind === 'passive_upgrade') &&
      choice.nextLevel
    ) {
      return `Lv ${Math.max(1, choice.nextLevel - 1)} → Lv ${choice.nextLevel}`;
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
            return (
              <button
                key={choice.id}
                type="button"
                className="tarot-card"
                style={{ '--card-accent': choice.accentColor } as React.CSSProperties}
                onClick={() => {
                  soundEngine.playUiClick();
                  onSelect(choice);
                }}
              >
                <span className="tarot-card__key" aria-hidden="true">
                  {idx + 1}
                </span>

                <span className="tarot-card__badge">{pick(choice.badge)}</span>

                <div className="tarot-card__icon" aria-hidden="true">
                  {choice.icon}
                </div>

                <h3 className="tarot-card__title">{pick(choice.title)}</h3>

                {levelText && <span className="tarot-card__level">{levelText}</span>}

                <p className="tarot-card__desc">{pick(choice.description)}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
