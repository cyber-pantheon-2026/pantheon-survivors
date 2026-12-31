import React, { useMemo } from 'react';
import type { AccountProgress, CharacterId, SaveData } from '../types/game';
import { ACCOUNT_MAX_LEVEL, getXpForAccountLevel } from '../data/account';
import { useI18n } from '../i18n/I18nContext';
import { getGachaKeys } from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';
import { GachaKeyIcon } from './GachaModal';

export interface MainMenuProps {
  save: SaveData;
  account: AccountProgress;
  onPlay: (preselectCharacterId?: CharacterId) => void;
  onOpenCoop: () => void;
  onOpenGacha: () => void;
  onOpenAccountMeter: () => void;
  onOpenShop: () => void;
  onOpenTalents: () => void;
  onOpenGuide: () => void;
  onOpenJukebox?: () => void;
  onOpenDailyCheckIn?: () => void;
  hasUnclaimedCheckIn?: boolean;
  onOpenOption: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  save,
  account,
  onPlay,
  onOpenCoop,
  onOpenGacha,
  onOpenAccountMeter,
  onOpenShop,
  onOpenTalents,
  onOpenGuide,
  onOpenJukebox,
  onOpenDailyCheckIn,
  hasUnclaimedCheckIn,
  onOpenOption,
}) => {
  const { pick } = useI18n();

  const keys = getGachaKeys(save);

  const hasClaimableDailyQuest = useMemo(() => {
    const quests = save.gacha?.dailyQuests ?? [];
    return quests.some((q) => !q.claimed && q.progress >= q.target);
  }, [save.gacha?.dailyQuests]);

  const isAccountMax = account.level >= ACCOUNT_MAX_LEVEL;
  const xpNeeded = getXpForAccountLevel(account.level);
  const xpRatio = isAccountMax
    ? 1
    : Math.max(0, Math.min(1, xpNeeded > 0 ? account.xp / xpNeeded : 0));

  return (
    <section className="title-lobby" aria-label="Title Screen">
      <div className="title-lobby__left">
        {/* Brand Emblem & Engraved Title */}
        <header className="title-brand">
          <div className="title-brand__emblem-row">
            <span className="title-brand__diamond" aria-hidden="true">
              ✦
            </span>
            <span className="title-brand__eyebrow">
              {pick({
                'zh-TW': 'CYBER PANTHEON · 製作委員會',
                en: 'CYBER PANTHEON · PRODUCTION COMMITTEE',
                ja: 'CYBER PANTHEON · 製作委員会',
              })}
            </span>
          </div>

          <h1 className="title-brand__title">
            {pick({
              'zh-TW': '星界萬神殿：倖存者',
              en: 'Pantheon Survivors',
              ja: 'パンテオン・サバイバーズ',
            })}
          </h1>

          <p className="title-brand__sub">
            {pick({
              'zh-TW': 'Pantheon Survivors · 2D 星界動作倖存者',
              en: 'Celestial Cathedral Roguelike Action',
              ja: '星界大聖堂ローグライクアクション',
            })}
          </p>
        </header>

        {/* Classic Left-Aligned Vertical RPG Title Menu */}
        <nav
          className="title-menu"
          aria-label={pick({ 'zh-TW': '主選單', en: 'Main Menu', ja: 'メインメニュー' })}
        >
          {/* 1. Start Game (Primary Gold CTA -> Layer 2 Ponkbonk Deployment) */}
          <button
            type="button"
            className="btn-gold title-menu__btn title-menu__btn--primary"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onPlay();
            }}
          >
            <span className="title-menu__icon" aria-hidden="true">
              ⚔
            </span>
            <span className="title-menu__label">
              {pick({
                'zh-TW': '開始出擊',
                en: 'Start Game',
                ja: '出撃開始',
              })}
            </span>
            <span className="title-menu__subtag">
              {pick({ 'zh-TW': '出擊整備', en: 'DEPLOY', ja: '出撃準備' })}
            </span>
          </button>

          {/* 2. Multiplayer Co-op (Unlocked 2–4P Real-Time Socket.IO!) */}
          <button
            type="button"
            className="title-menu__btn title-menu__btn--coop"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenCoop();
            }}
          >
            <span className="title-menu__icon" aria-hidden="true">
              🌐
            </span>
            <span className="title-menu__label">
              {pick({
                'zh-TW': '多人協作連線',
                en: 'Multiplayer Co-op',
                ja: 'マルチ協力プレイ',
              })}
            </span>
            <span className="coop-live-pill">
              {pick({
                'zh-TW': '2–4人協作',
                en: '2–4P LIVE',
                ja: '2〜4人協力',
              })}
            </span>
          </button>

          {/* 3. Summon / AI Heroine Gacha (Live Free Key Badge + Daily Quest Red Dot) */}
          <button
            type="button"
            className="title-menu__btn title-menu__btn--summon"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenGacha();
            }}
          >
            <span className="title-menu__icon" aria-hidden="true">
              ✦
            </span>
            <span className="title-menu__label">
              {pick({
                'zh-TW': '轉蛋',
                en: 'Gacha',
                ja: 'ガチャ',
              })}
            </span>
            <span className="title-menu__right">
              <span className="gacha-key-badge">
                <GachaKeyIcon size={15} />
                <span>{keys.toLocaleString()}</span>
              </span>
              {hasClaimableDailyQuest && (
                <span
                  className="quest-red-dot"
                  title={pick({
                    'zh-TW': '有可領取的每日鑰匙任務！',
                    en: 'Daily Quest Key claimable!',
                    ja: '受取可能なデイリー任務あり！',
                  })}
                  aria-label={pick({
                    'zh-TW': '可領取每日任務',
                    en: 'Claimable daily quest',
                    ja: '受取可能な任務あり',
                  })}
                />
              )}
            </span>
          </button>

          {/* 4. Armory & Shop */}
          <button
            type="button"
            className="title-menu__btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenShop();
            }}
          >
            <span className="title-menu__icon" aria-hidden="true">
              ⚜
            </span>
            <span className="title-menu__label">
              {pick({
                'zh-TW': '軍械庫 / 商店',
                en: 'Armory & Shop',
                ja: '武器庫 / ショップ',
              })}
            </span>
          </button>

          {/* 5. Talents */}
          <button
            type="button"
            className="title-menu__btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenTalents();
            }}
          >
            <span className="title-menu__icon" aria-hidden="true">
              ✧
            </span>
            <span className="title-menu__label">
              {pick({
                'zh-TW': '天賦殿堂',
                en: 'Talents',
                ja: '天賦殿堂',
              })}
            </span>
          </button>

          {/* 6. Guide Encyclopedia */}
          <button
            type="button"
            className="title-menu__btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenGuide();
            }}
          >
            <span className="title-menu__icon" aria-hidden="true">
              📖
            </span>
            <span className="title-menu__label">
              {pick({
                'zh-TW': '圖鑑與指南',
                en: 'Guide',
                ja: '図鑑・ガイド',
              })}
            </span>
          </button>

          {/* 6.5 Music Jukebox */}
          {onOpenJukebox && (
            <button
              type="button"
              className="title-menu__btn"
              data-testid="menu-jukebox-btn"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onOpenJukebox();
              }}
            >
              <span className="title-menu__icon" aria-hidden="true">
                🎵
              </span>
              <span className="title-menu__label">
                {pick({
                  'zh-TW': '星界音樂盒',
                  en: 'Music Jukebox',
                  ja: '音楽ボックス',
                })}
              </span>
            </button>
          )}

          {/* 6.6 Monthly Daily Check-In Calendar */}
          {onOpenDailyCheckIn && (
            <button
              type="button"
              className="title-menu__btn"
              data-testid="menu-daily-checkin-btn"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onOpenDailyCheckIn();
              }}
            >
              <span className="title-menu__icon" aria-hidden="true">
                📅
              </span>
              <span className="title-menu__label">
                {pick({
                  'zh-TW': '每日簽到',
                  en: 'Daily Check-In',
                  ja: '毎日ログイン',
                })}
              </span>
              {hasUnclaimedCheckIn && (
                <span className="title-menu__right">
                  <span
                    className="quest-red-dot"
                    title={pick({
                      'zh-TW': '今日尚未簽到！點擊領取金幣＋3把鑰匙',
                      en: 'Daily Check-In available!',
                      ja: '本日のログインボーナス未受取！',
                    })}
                  />
                </span>
              )}
            </button>
          )}

          {/* 7. Option */}
          <button
            type="button"
            className="title-menu__btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenOption();
            }}
          >
            <span className="title-menu__icon" aria-hidden="true">
              ⚙
            </span>
            <span className="title-menu__label">
              {pick({
                'zh-TW': '系統設定',
                en: 'Option',
                ja: 'システム設定',
              })}
            </span>
          </button>
        </nav>

        {/* Compact Bottom-Left Account Level & Currency Strip */}
        <div className="title-lobby__footer">
          <button
            type="button"
            className="title-account-chip"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenAccountMeter();
            }}
            title={pick({
              'zh-TW': '點擊開啟帳號等級與解鎖儀',
              en: 'Click to open Account Level & Unlock Meter',
              ja: 'アカウントレベル・解放メーターを開く',
            })}
          >
            <span className="title-account-chip__lv">
              ★ {pick({ 'zh-TW': `帳號 LV ${account.level}`, en: `AC LV ${account.level}`, ja: `AC LV ${account.level}` })}
            </span>
            <span className="title-account-chip__bar" aria-hidden="true">
              <span
                className="title-account-chip__fill"
                style={{ transform: `scaleX(${xpRatio})` }}
              />
            </span>
          </button>

          <div
            className="title-currency-pill"
            title={pick({ 'zh-TW': '持有星界金幣', en: 'Starlight Gold', ja: '所持ゴールド' })}
          >
            <span aria-hidden="true">🪙</span>
            <span>{save.gold.toLocaleString()}</span>
          </div>

          <button
            type="button"
            className="title-currency-pill title-currency-pill--key"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenGacha();
            }}
            title={pick({ 'zh-TW': '免費召喚鑰匙', en: 'Free Summon Keys', ja: '無料召喚鍵' })}
          >
            <GachaKeyIcon size={15} />
            <span>{keys.toLocaleString()}</span>
          </button>
        </div>
      </div>
    </section>
  );
};
