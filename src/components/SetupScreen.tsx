import React, { useState } from 'react';
import type { CharacterId, RunMode, SaveData, StageId } from '../types/game';
import { CHARACTER_REGISTRY, getCharacterById } from '../data/characters';
import { WEAPONS } from '../data/weapons';
import { getStageById } from '../data/stages';
import { useI18n } from '../i18n/I18nContext';
import { CS, fmt } from '../i18n/campaignStrings';
import { isModeUnlocked } from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';
import { StageSelect } from './StageSelect';
import { ReduceEffectsToggle } from './ReduceEffectsToggle';

export interface SetupScreenProps {
  save: SaveData;
  selectedCharacterId: CharacterId;
  selectedStageId: StageId;
  selectedMode: RunMode;
  freshUnlocks: ReadonlySet<string>;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectStage: (id: StageId, mode: RunMode) => void;
  onToggleReduceEffects: () => void;
  onLaunch: () => void;
  onBack: () => void;
}

export const SetupScreen: React.FC<SetupScreenProps> = ({
  save,
  selectedCharacterId,
  selectedStageId,
  selectedMode,
  freshUnlocks,
  onSelectCharacter,
  onSelectStage,
  onToggleReduceEffects,
  onLaunch,
  onBack,
}) => {
  const { pick } = useI18n();
  const [mobileTab, setMobileTab] = useState<'character' | 'stage'>('character');
  const baseUrl = import.meta.env.BASE_URL;

  const selectedChar = getCharacterById(selectedCharacterId);
  const selectedStage = getStageById(selectedStageId);
  const startWeapon = WEAPONS[selectedChar.startingWeapon];
  const canLaunch = isModeUnlocked(save, selectedStage.id, selectedMode);

  const statRows = [
    {
      label: pick({ 'zh-TW': '生命值 HP', en: 'Max HP', ja: '最大HP' }),
      value: `${selectedChar.stats.maxHp}`,
      pct: Math.min(100, Math.round((selectedChar.stats.maxHp / 160) * 100)),
    },
    {
      label: pick({ 'zh-TW': '攻擊威力', en: 'Might', ja: '攻撃威力' }),
      value: `${Math.round(selectedChar.stats.might * 100)}%`,
      pct: Math.min(100, Math.round((selectedChar.stats.might / 1.45) * 100)),
    },
    {
      label: pick({ 'zh-TW': '移動速度', en: 'Speed', ja: '移動速度' }),
      value: `${selectedChar.stats.moveSpeed}`,
      pct: Math.min(100, Math.round((selectedChar.stats.moveSpeed / 245) * 100)),
    },
    {
      label: pick({ 'zh-TW': '攻擊範圍', en: 'Area', ja: '攻撃範囲' }),
      value: `${Math.round(selectedChar.stats.areaMul * 100)}%`,
      pct: Math.min(100, Math.round((selectedChar.stats.areaMul / 1.45) * 100)),
    },
    {
      label: pick({ 'zh-TW': '冷卻加速', en: 'Cooldown', ja: 'クールダウン' }),
      value: `${Math.round((2 - selectedChar.stats.cooldownMul) * 100)}%`,
      pct: Math.min(100, Math.round(((1.35 - selectedChar.stats.cooldownMul) / 0.65) * 100)),
    },
  ];

  return (
    <section className="setup-screen">
      <div className="setup-header">
        <div>
          <h1 className="setup-header__title">
            {pick({
              'zh-TW': '出擊整備室',
              en: 'Deployment Chamber',
              ja: '出撃準備室',
            })}
          </h1>
        </div>
        <div className="setup-header__actions">
          <ReduceEffectsToggle
            compact
            value={Boolean(save.settings.reduceEffects)}
            onToggle={onToggleReduceEffects}
          />
          <button
            type="button"
            className="btn-velvet"
            onClick={() => {
              soundEngine.playUiClick();
              onBack();
            }}
          >
            ← {pick({ 'zh-TW': '返回主選單', en: 'Back to Menu', ja: 'メニューへ戻る' })}
          </button>
        </div>
      </div>

      <div className="setup-mobile-tabs">
        <button
          type="button"
          className={`setup-mobile-tabs__btn ${
            mobileTab === 'character' ? 'setup-mobile-tabs__btn--active' : ''
          }`}
          onClick={() => {
            soundEngine.playUiClick();
            setMobileTab('character');
          }}
        >
          ✦ {pick({ 'zh-TW': '選擇角色', en: 'Heroine', ja: 'キャラクター' })}
        </button>
        <button
          type="button"
          className={`setup-mobile-tabs__btn ${
            mobileTab === 'stage' ? 'setup-mobile-tabs__btn--active' : ''
          }`}
          onClick={() => {
            soundEngine.playUiClick();
            setMobileTab('stage');
          }}
        >
          ⚔ {pick({ 'zh-TW': '選擇關卡', en: 'Stage / Mode', ja: 'ステージ / モード' })}
        </button>
      </div>

      <div className="setup-columns">
        {/* Left Column: Character Roster & Dossier */}
        <div
          className={`filigree-card setup-panel ${
            mobileTab !== 'character' ? 'setup-panel--mobile-hidden' : ''
          }`}
        >
          <div className="setup-panel__heading">
            <h2>
              {pick({
                'zh-TW': '選擇星界少女',
                en: 'Select Heroine',
                ja: 'キャラクター選択',
              })}
            </h2>
            <span className="setup-panel__count">
              {CHARACTER_REGISTRY.length}{' '}
              {pick({ 'zh-TW': '名可出擊', en: 'Available', ja: '名出撃可能' })}
            </span>
          </div>

          <div className="roster-grid">
            {CHARACTER_REGISTRY.map((char) => {
              const isSelected = char.id === selectedChar.id;
              const sigWeapon = WEAPONS[char.startingWeapon];
              return (
                <button
                  key={char.id}
                  type="button"
                  className={`roster-card ${isSelected ? 'roster-card--selected' : ''}`}
                  style={{ '--char-glow': `${char.palette.glow}40` } as React.CSSProperties}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSelectCharacter(char.id);
                  }}
                >
                  <div className="roster-card__img-wrap">
                    <img
                      className="roster-card__img"
                      src={`${baseUrl}${char.sprites.portrait}`}
                      alt={pick(char.name)}
                    />
                  </div>
                  <div className="roster-card__name">{pick(char.name)}</div>
                  <div className="roster-card__weapon">
                    {sigWeapon.icon} {pick(sigWeapon.name)}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Character Dossier */}
          <div
            className="char-dossier"
            style={{ '--char-glow': `${selectedChar.palette.glow}45` } as React.CSSProperties}
          >
            <div className="char-dossier__portrait">
              <img
                src={`${baseUrl}${selectedChar.sprites.portrait}`}
                alt={pick(selectedChar.name)}
              />
            </div>

            <div className="char-dossier__info">
              <div className="char-dossier__title-row">
                <h3 className="char-dossier__name">{pick(selectedChar.name)}</h3>
                <span className="char-dossier__epithet">{pick(selectedChar.epithet)}</span>
              </div>

              <p className="char-dossier__desc">{pick(selectedChar.description)}</p>

              <div className="char-badges">
                <span className="char-badge">
                  <span>{startWeapon.icon}</span>
                  <span>
                    {pick({ 'zh-TW': '專屬武裝：', en: 'Signature: ', ja: '専用武装：' })}
                    {pick(startWeapon.name)}
                  </span>
                </span>
                <span className="char-badge char-badge--passive">
                  <span>✧</span>
                  <span>
                    {pick(selectedChar.passiveTitle)} — {pick(selectedChar.passiveDesc)}
                  </span>
                </span>
              </div>

              <div className="stat-bars">
                {statRows.map((row) => (
                  <div key={row.label} className="stat-bar-item">
                    <div className="stat-bar-item__head">
                      <span>{row.label}</span>
                      <span className="stat-bar-item__val">{row.value}</span>
                    </div>
                    <div className="stat-bar-track">
                      <div className="stat-bar-fill" style={{ width: `${row.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Stage & Endless Mode Selector */}
        <div
          className={`filigree-card setup-panel ${
            mobileTab !== 'stage' ? 'setup-panel--mobile-hidden' : ''
          }`}
        >
          <div className="setup-panel__heading">
            <h2>{pick(CS.stageSelectTitle)}</h2>
            <span className="setup-panel__count">{pick(CS.stageSelectCount)}</span>
          </div>

          <StageSelect
            save={save}
            selectedStageId={selectedStage.id}
            selectedMode={selectedMode}
            freshUnlocks={freshUnlocks}
            onSelect={onSelectStage}
          />
        </div>
      </div>

      {/* Sticky Bottom Launch Bar */}
      <div className="launch-bar">
        <div className="launch-bar__inner">
          <div className="launch-summary">
            <img
              className="launch-summary__avatar"
              src={`${baseUrl}${selectedChar.sprites.chibi}`}
              alt={pick(selectedChar.name)}
            />
            <div className="launch-summary__text">
              <span className="launch-summary__primary">
                {pick(selectedChar.name)} · {fmt(pick(CS.stageLabel), { n: selectedStage.index })}{' '}
                {pick(selectedStage.name)}
              </span>
              <span className="launch-summary__secondary">
                {startWeapon.icon} {pick(startWeapon.name)}
                {' · '}
                {selectedMode === 'endless'
                  ? `∞ ${pick(CS.modeEndless)} — ${pick(CS.modeEndlessDesc)}`
                  : `⚔ ${pick(CS.modeCampaign)} — ${pick(CS.modeCampaignDesc)}`}
              </span>
            </div>
          </div>

          <button
            type="button"
            className={`btn-gold launch-btn ${selectedMode === 'endless' ? 'launch-btn--endless' : ''}`}
            disabled={!canLaunch}
            onClick={() => {
              if (!canLaunch) return;
              soundEngine.unlock();
              soundEngine.playUiClick();
              onLaunch();
            }}
          >
            <span>{canLaunch ? (selectedMode === 'endless' ? '∞' : '⚔') : '🔒'}</span>
            <span>
              {pick(
                !canLaunch
                  ? CS.launchLocked
                  : selectedMode === 'endless'
                    ? CS.launchEndless
                    : CS.launchCampaign,
              )}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
