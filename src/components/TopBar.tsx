import React from 'react';
import type { AccountProgress, Locale } from '../types/game';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';
import { AccountBadge } from './AccountMeter';

export interface TopBarProps {
  gold: number;
  account: AccountProgress;
  muted: boolean;
  onGoHome: () => void;
  onOpenAccountMeter: () => void;
  onOpenShop: () => void;
  onOpenTalents: () => void;
  onOpenSave: () => void;
  onToggleMute: () => void;
  onChangeLocale: (locale: Locale) => void;
}

const LOCALE_OPTIONS: { code: Locale; label: string }[] = [
  { code: 'zh-TW', label: '繁中' },
  { code: 'en', label: 'EN' },
  { code: 'ja', label: '日本語' },
];

export const TopBar: React.FC<TopBarProps> = ({
  gold,
  account,
  muted,
  onGoHome,
  onOpenAccountMeter,
  onOpenShop,
  onOpenTalents,
  onOpenSave,
  onToggleMute,
  onChangeLocale,
}) => {
  const { locale, pick } = useI18n();

  const gameTitle = pick({
    'zh-TW': '星界萬神殿：倖存者',
    en: 'Pantheon Survivors',
    ja: 'パンテオン・サバイバーズ',
  });

  return (
    <header className="top-bar">
      <button
        type="button"
        className="top-bar__brand"
        onClick={() => {
          soundEngine.unlock();
          soundEngine.playUiClick();
          onGoHome();
        }}
        title={gameTitle}
      >
        <span className="top-bar__emblem" aria-hidden="true">
          ✦
        </span>
        <span className="top-bar__titles">
          <span className="top-bar__eyebrow">CYBER PANTHEON</span>
          <span className="top-bar__title">{gameTitle}</span>
        </span>
      </button>

      <div className="top-bar__actions">
        <AccountBadge account={account} onClick={onOpenAccountMeter} compact />

        <div
          className="gold-pill"
          title={pick({ 'zh-TW': '持有星界金幣', en: 'Starlight Gold', ja: '所持ゴールド' })}
        >
          <span aria-hidden="true">🪙</span>
          <span>{gold.toLocaleString()}</span>
        </div>

        <button
          type="button"
          className="top-bar__btn"
          title={pick({ 'zh-TW': '星界軍械商店', en: 'Reliquary Shop', ja: '星界武器庫ショップ' })}
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            onOpenShop();
          }}
        >
          <span aria-hidden="true">⚜</span>
          <span className="top-bar__btn-label">
            {pick({ 'zh-TW': '軍械商店', en: 'Shop', ja: '武器庫ショップ' })}
          </span>
        </button>

        <button
          type="button"
          className="top-bar__btn"
          title={pick({ 'zh-TW': '天賦強化殿堂', en: 'Talent Shop', ja: '天賦強化ショップ' })}
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            onOpenTalents();
          }}
        >
          <span aria-hidden="true">✧</span>
          <span className="top-bar__btn-label">
            {pick({ 'zh-TW': '天賦殿堂', en: 'Talents', ja: '天賦強化' })}
          </span>
        </button>

        <button
          type="button"
          className="top-bar__btn"
          title={pick({ 'zh-TW': '本機與雲端存檔', en: 'Local & Cloud Save', ja: 'ローカル・クラウドセーブ' })}
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            onOpenSave();
          }}
        >
          <span aria-hidden="true">☁</span>
          <span className="top-bar__btn-label">
            {pick({ 'zh-TW': '存檔 / 雲端', en: 'Save / Cloud', ja: 'セーブ / クラウド' })}
          </span>
        </button>

        <button
          type="button"
          className="top-bar__btn top-bar__btn--icon"
          onClick={() => {
            soundEngine.unlock();
            onToggleMute();
          }}
          aria-label={
            muted
              ? pick({ 'zh-TW': '開啟音效', en: 'Unmute Audio', ja: 'ミュート解除' })
              : pick({ 'zh-TW': '靜音', en: 'Mute Audio', ja: 'ミュート' })
          }
          title={
            muted
              ? pick({ 'zh-TW': '開啟音效', en: 'Unmute Audio', ja: 'ミュート解除' })
              : pick({ 'zh-TW': '靜音', en: 'Mute Audio', ja: 'ミュート' })
          }
        >
          {muted ? '🔇' : '🔊'}
        </button>

        <div
          className="lang-switcher"
          role="group"
          aria-label={pick({ 'zh-TW': '切換語言', en: 'Language', ja: '言語切替' })}
        >
          {LOCALE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              className={`lang-switcher__btn ${
                locale === opt.code ? 'lang-switcher__btn--active' : ''
              }`}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onChangeLocale(opt.code);
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </header>
  );
};
