import React, { useEffect } from 'react';
import type { CharacterDef, EvolutionOffer, EvolutionTalentDef } from '../types/game';
import { EVOLUTION_STAGE_LABELS, getEvolutionSpritePath } from '../data/evolutions';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface EvolutionModalProps {
  character: CharacterDef;
  offer: EvolutionOffer;
  onSelect: (talent: EvolutionTalentDef) => void;
}

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  character,
  offer,
  onSelect,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;
  const isApex = offer.tier === 2;
  const stageLabel = pick(EVOLUTION_STAGE_LABELS[offer.tier]);

  // Keyboard shortcuts: 1 or 2 to choose evolution talent immediately
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key === '1' && offer.choices[0]) {
        e.preventDefault();
        soundEngine.playUiClick();
        onSelect(offer.choices[0]);
      } else if (e.key === '2' && offer.choices[1]) {
        e.preventDefault();
        soundEngine.playUiClick();
        onSelect(offer.choices[1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [offer, onSelect]);

  return (
    <div
      className="modal-backdrop modal-backdrop--evolution"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '角色進化覺醒・天賦二選一',
        en: 'Hero Evolution Awakening · Choose 1 of 2 Talents',
        ja: 'キャラクター進化覚醒・天賦二択',
      })}
    >
      <div
        className={`modal-panel evo-modal ${isApex ? 'evo-modal--apex' : 'evo-modal--stage1'}`}
        style={
          {
            '--evo-primary': character.palette.primary,
            '--evo-glow': character.palette.glow,
            '--evo-accent': character.palette.accent,
          } as React.CSSProperties
        }
      >
        <div className="evo-modal__header">
          <div className="evo-modal__portrait-badge">
            <img
              src={`${baseUrl}${getEvolutionSpritePath(character.id, offer.tier) ?? character.sprites.portrait}`}
              alt={pick(character.name)}
              className="evo-modal__portrait"
            />
            <span className="evo-modal__stage-chip">
              {isApex ? 'STAGE II · LV 40' : 'STAGE I · LV 20'}
            </span>
          </div>
          <div className="evo-modal__heading">
            <div className="evo-modal__eyebrow">
              {isApex
                ? pick({
                    'zh-TW': '👑 究極神格進化 · 固有被動永久蛻變',
                    en: '👑 APEX EVOLUTION · PERMANENT INNATE PASSIVE UPGRADE',
                    ja: '👑 究極進化 · 固有パッシブ永続覚醒',
                  })
                : pick({
                    'zh-TW': '✦ 一階成長進化 · 固有被動永久進化',
                    en: '✦ STAGE I EVOLUTION · PERMANENT INNATE PASSIVE UPGRADE',
                    ja: '✦ 第一進化 · 固有パッシブ永続進化',
                  })}
            </div>
            <h2 className="evo-modal__title">
              {pick(character.name)} · {stageLabel}
            </h2>
            <p className="evo-modal__sub">
              {pick({
                'zh-TW': `當前固有被動【${character.passiveTitle['zh-TW']}】已達成進化門檻，請從下方兩項進化天賦中擇一永久生效：`,
                en: `Innate Passive [${character.passiveTitle.en}] reached its evolution threshold. Choose 1 of 2 permanent Evolution Talents:`,
                ja: `固有パッシブ【${character.passiveTitle.ja}】が進化条件を達成！下記2つの進化天賦から1つを選択してください：`,
              })}
            </p>
          </div>
        </div>

        <div className="evo-modal__grid">
          {offer.choices.map((talent, idx) => (
            <button
              key={talent.id}
              type="button"
              className="evo-card"
              data-evo-talent-id={talent.id}
              style={
                {
                  '--card-color': talent.color,
                  '--card-accent': talent.accentColor,
                } as React.CSSProperties
              }
              onClick={() => {
                soundEngine.playUiClick();
                onSelect(talent);
              }}
            >
              <div className="evo-card__key">{idx + 1}</div>
              <div className="evo-card__icon" aria-hidden="true">
                {talent.icon}
              </div>
              <div className="evo-card__tier">
                {isApex
                  ? pick({ 'zh-TW': '究極進化天賦', en: 'APEX EVOLUTION', ja: '究極進化天賦' })
                  : pick({ 'zh-TW': '一階進化天賦', en: 'STAGE I EVOLUTION', ja: '第一進化天賦' })}
              </div>
              <div className="evo-card__name">{pick(talent.name)}</div>
              <div className="evo-card__desc">{pick(talent.passiveChange)}</div>
              <div className="evo-card__cta">
                {pick({
                  'zh-TW': '✦ 確認進化覺醒',
                  en: '✦ AWAKEN THIS FORM',
                  ja: '✦ この形態へ進化する',
                })}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
