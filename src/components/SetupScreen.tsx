import React, { useState } from 'react';
import type { CharacterId, SaveData, StageId } from '../types/game';
import { CHARACTER_REGISTRY, getCharacterById } from '../data/characters';
import { WEAPONS } from '../data/weapons';
import { STAGES, getStageById } from '../data/stages';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface SetupScreenProps {
  save: SaveData;
  selectedCharacterId: CharacterId;
  selectedStageId: StageId;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectStage: (id: StageId) => void;
  onLaunch: () => void;
  onBack: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SetupScreen: React.FC<SetupScreenProps> = ({
  save,
  selectedCharacterId,
  selectedStageId,
  onSelectCharacter,
  onSelectStage,
  onLaunch,
  onBack,
}) => {
  const { pick } = useI18n();
  const [mobileTab, setMobileTab] = useState<'character' | 'stage'>('character');
  const baseUrl = import.meta.env.BASE_URL;

  const selectedChar = getCharacterById(selectedCharacterId);
  const selectedStage = getStageById(selectedStageId);
  const startWeapon = WEAPONS[selectedChar.startingWeapon];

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
          ⚔ {pick({ 'zh-TW': '選擇關卡', en: 'Stage / Endless', ja: 'ステージ / 無限' })}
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
            <h2>
              {pick({
                'zh-TW': '選擇戰場與模式',
                en: 'Select Stage & Mode',
                ja: 'ステージ・モード選択',
              })}
            </h2>
            <span className="setup-panel__count">
              {pick({
                'zh-TW': '5 大關卡 + 無限裂隙',
                en: '5 Stages + Endless',
                ja: '5ステージ + 無限モード',
              })}
            </span>
          </div>

          <div className="stages-list">
            {STAGES.map((stage) => {
              const isSelected = stage.id === selectedStage.id;
              const record = save.stageRecords[stage.id];
              const stars = '★'.repeat(stage.difficultyStars) + '☆'.repeat(Math.max(0, 5 - stage.difficultyStars));

              return (
                <button
                  key={stage.id}
                  type="button"
                  className={`stage-card ${stage.isEndless ? 'stage-card--endless' : ''} ${
                    isSelected ? 'stage-card--selected' : ''
                  }`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSelectStage(stage.id);
                  }}
                >
                  <div className="stage-card__top">
                    <div className="stage-card__title">
                      <span
                        className={`stage-card__num ${
                          stage.isEndless ? 'stage-card__num--endless' : ''
                        }`}
                      >
                        {stage.isEndless
                          ? pick({ 'zh-TW': '∞ 無限', en: '∞ ENDLESS', ja: '∞ 無限' })
                          : `STAGE ${stage.index}`}
                      </span>
                      <span>{pick(stage.name)}</span>
                    </div>
                    <span className="stage-card__stars" aria-label={`Difficulty ${stage.difficultyStars}`}>
                      {stars}
                    </span>
                  </div>

                  <p className="stage-card__desc">{pick(stage.description)}</p>

                  {stage.isEndless ? (
                    <div className="stage-card__meta">
                      <span className="stage-card__pill">
                        ⏱ {pick({ 'zh-TW': '最佳存活：', en: 'Best Time: ', ja: '最長生存：' })}
                        <strong>
                          {save.endlessRecord.bestTimeSec > 0
                            ? formatDuration(save.endlessRecord.bestTimeSec)
                            : '--:--'}
                        </strong>
                      </span>
                      <span className="stage-card__pill">
                        ☠ {pick({ 'zh-TW': '最高擊破：', en: 'Best Kills: ', ja: '最多撃破：' })}
                        <strong>{save.endlessRecord.bestKills.toLocaleString()}</strong>
                      </span>
                      <span className="stage-card__pill">
                        ✦ {pick({ 'zh-TW': '最高等級：', en: 'Best Lv: ', ja: '最高Lv：' })}
                        <strong>{save.endlessRecord.bestLevel || 0}</strong>
                      </span>
                    </div>
                  ) : (
                    <div className="stage-card__meta">
                      <span className="stage-card__pill">
                        ⏱ {formatDuration(stage.durationSec)}
                      </span>
                      <span className="stage-card__pill">
                        🪙 +{stage.clearGoldBonus.toLocaleString()}{' '}
                        {pick({ 'zh-TW': '通關金幣', en: 'Clear Bonus', ja: 'クリア報酬' })}
                      </span>
                      {record?.bestKills ? (
                        <span className="stage-card__pill">
                          ☠ {pick({ 'zh-TW': '最高擊破：', en: 'Best: ', ja: '最高撃破：' })}
                          {record.bestKills.toLocaleString()}
                        </span>
                      ) : null}
                      {record?.cleared ? (
                        <span className="stage-card__cleared">
                          <span>✓ {pick({ 'zh-TW': '已通關', en: 'Cleared', ja: 'クリア済' })}</span>
                          {record.clearedWith.length > 0 && (
                            <span className="stage-cleared-icons">
                              {record.clearedWith.slice(0, 5).map((cid) => {
                                const c = getCharacterById(cid);
                                return (
                                  <img
                                    key={cid}
                                    src={`${baseUrl}${c.sprites.chibi}`}
                                    alt={pick(c.name)}
                                    title={pick(c.name)}
                                  />
                                );
                              })}
                            </span>
                          )}
                        </span>
                      ) : null}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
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
                {pick(selectedChar.name)} · {pick(selectedStage.name)}
              </span>
              <span className="launch-summary__secondary">
                {startWeapon.icon} {pick(startWeapon.name)}
                {selectedStage.isEndless
                  ? ` · ${pick({ 'zh-TW': '無限波次挑戰', en: 'Endless Escalation', ja: '無限ウェーブ挑戦' })}`
                  : ` · ${formatDuration(selectedStage.durationSec)}`}
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn-gold launch-btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onLaunch();
            }}
          >
            <span>⚔</span>
            <span>
              {pick({
                'zh-TW': '開始出擊',
                en: 'Launch Run',
                ja: '出撃開始',
              })}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
