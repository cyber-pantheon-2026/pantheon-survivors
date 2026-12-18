import React from 'react';
import type { CharacterId, SaveData } from '../types/game';
import { CHARACTER_REGISTRY } from '../data/characters';
import { STAGES } from '../data/stages';
import { useI18n } from '../i18n/I18nContext';
import { countClearedStages } from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';

export interface MainMenuProps {
  save: SaveData;
  onPlay: (preselectCharacterId?: CharacterId) => void;
  onOpenShop: () => void;
  onOpenTalents: () => void;
  onOpenSave: () => void;
}

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  save,
  onPlay,
  onOpenShop,
  onOpenTalents,
  onOpenSave,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;

  const showcaseCharacters = CHARACTER_REGISTRY.slice(0, 4);
  const normalStages = STAGES;
  const clearedCount = countClearedStages(save);
  const endlessBest = Math.max(
    save.endlessRecord.bestTimeSec,
    ...Object.values(save.stageProgress ?? {}).map((p) => p.endlessBestSec),
  );

  return (
    <section className="main-menu">
      <div className="hero-showcase">
        <div className="hero-stage">
          <div className="hero-cover-frame">
            <img
              className="hero-cover-frame__img"
              src={`${baseUrl}og-cover.webp`}
              alt={pick({
                'zh-TW': '星界萬神殿：倖存者主視覺封面（Claude、Gemini、ChatGPT、DeepSeek）',
                en: 'Pantheon Survivors Key Art featuring Claude, Gemini, ChatGPT & DeepSeek',
                ja: 'パンテオン・サバイバーズ キービジュアル（Claude、Gemini、ChatGPT、DeepSeek）',
              })}
              width={1600}
              height={900}
            />
            <span className="hero-cover-frame__vignette" aria-hidden="true" />
            <span className="hero-cover-frame__filigree" aria-hidden="true" />
          </div>

          <div className="hero-intro">
            <span className="hero-badge">
              ✦ {pick({
                'zh-TW': 'CYBER PANTHEON 製作委員會・星界動作倖存者',
                en: 'CYBER PANTHEON PRODUCTION COMMITTEE · ROGUELIKE ACTION',
                ja: 'CYBER PANTHEON 製作委員会・ローグライクアクション',
              })} ✦
            </span>

            <h1 className="hero-title">
              {pick({
                'zh-TW': '星界萬神殿：倖存者',
                en: 'Pantheon Survivors',
                ja: 'パンテオン・サバイバーズ',
              })}
            </h1>

            <p className="hero-subtitle">
              {pick({
                'zh-TW':
                  '化身星界萬神殿的 AI 少女們，在潮水般湧來的數據魔物與頭目彈幕中覺醒專屬武裝、累積星界金幣，在 30 分鐘倒數中擊破中頭目與最終頭目，逐一征服六大戰場，再挑戰各關的無限模式。',
                en: 'Command the heroines of Cyber Pantheon against relentless waves of corrupted constructs. Forge celestial builds, topple mid-bosses and a final boss in each 30-minute campaign, conquer 6 distinct realms, then test yourself in every realm’s Endless mode.',
                ja: '星界パンテオンのAIヒロインたちを操り、押し寄せるデータの魔物とボスを撃破せよ。専用武装を覚醒させ、30分のキャンペーンで中ボスと最終ボスを撃破し、6つのステージを制覇して各ステージの無限モードへ挑もう。',
              })}
            </p>

            <div className="hero-ctas">
              <button
                type="button"
                className="btn-gold hero-ctas__primary"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onPlay();
                }}
              >
                <span>⚔</span>
                <span>
                  {pick({
                    'zh-TW': '進入星界戰場',
                    en: 'Enter Arena',
                    ja: '星界アリーナへ出撃',
                  })}
                </span>
              </button>

              <button
                type="button"
                className="btn-velvet"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onOpenShop();
                }}
              >
                <span>⚜</span>
                <span>
                  {pick({
                    'zh-TW': '軍械商店',
                    en: 'Reliquary Shop',
                    ja: '武器庫ショップ',
                  })}
                </span>
              </button>

              <button
                type="button"
                className="btn-velvet"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onOpenTalents();
                }}
              >
                <span>✧</span>
                <span>
                  {pick({
                    'zh-TW': '天賦強化殿堂',
                    en: 'Talent Shop',
                    ja: '天賦強化ショップ',
                  })}
                </span>
              </button>

              <button
                type="button"
                className="btn-velvet hero-ctas__full"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onOpenSave();
                }}
              >
                <span>☁</span>
                <span>
                  {pick({
                    'zh-TW': '雲端與備份存檔',
                    en: 'Cloud & Backup Save',
                    ja: 'クラウド・バックアップ保存',
                  })}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="hero-cast-section">
          <div className="hero-cast-section__label">
            <span>
              {pick({
                'zh-TW': '✦ 點擊少女快速整備出擊',
                en: '✦ SELECT A HEROINE TO DEPLOY',
                ja: '✦ ヒロインを選んで出撃準備へ',
              })}
            </span>
          </div>

          <div className="hero-cast-grid">
            {showcaseCharacters.map((char) => (
              <button
                key={char.id}
                type="button"
                className="hero-cast-card"
                style={{ '--char-glow': `${char.palette.glow}38` } as React.CSSProperties}
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onPlay(char.id);
                }}
              >
                <div className="hero-cast-card__frame">
                  <img
                    className="hero-cast-card__img"
                    src={`${baseUrl}${char.sprites.portrait}`}
                    alt={pick(char.name)}
                  />
                </div>
                <div className="hero-cast-card__meta">
                  <div className="hero-cast-card__name">{pick(char.name)}</div>
                  <div className="hero-cast-card__epithet">{pick(char.epithet)}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="stats-strip">
        <div className="filigree-card stats-strip__item">
          <span className="stats-strip__label">
            {pick({ 'zh-TW': '累計出擊次數', en: 'Total Runs', ja: '総出撃回数' })}
          </span>
          <span className="stats-strip__value">{save.totalRuns.toLocaleString()}</span>
        </div>

        <div className="filigree-card stats-strip__item">
          <span className="stats-strip__label">
            {pick({ 'zh-TW': '累計擊破數', en: 'Total Kills', ja: '累計撃破数' })}
          </span>
          <span className="stats-strip__value">{save.totalKills.toLocaleString()}</span>
        </div>

        <div className="filigree-card stats-strip__item">
          <span className="stats-strip__label">
            {pick({ 'zh-TW': '已通關關卡', en: 'Stages Cleared', ja: 'クリア済みステージ' })}
          </span>
          <span className="stats-strip__value">
            {clearedCount} / {normalStages.length}
          </span>
        </div>

        <div className="filigree-card stats-strip__item">
          <span className="stats-strip__label">
            {pick({ 'zh-TW': '無限模式最佳紀錄', en: 'Endless Best Time', ja: '無限モード最長記録' })}
          </span>
          <span className="stats-strip__value">
            {endlessBest > 0 ? formatDuration(endlessBest) : '--:--'}
          </span>
        </div>
      </div>
    </section>
  );
};
