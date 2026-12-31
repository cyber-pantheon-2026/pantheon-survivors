import React, { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';
import { GachaKeyIcon } from './GachaModal';
import '../styles/jukebox_gacha_v2.css';

export interface FirstRunGiftModalProps {
  open: boolean;
  onClaim: () => void;
}

const CONFETTI_COUNT = 32;

export const FirstRunGiftModal: React.FC<FirstRunGiftModalProps> = ({ open, onClaim }) => {
  const { pick } = useI18n();
  const [claiming, setClaiming] = useState(false);

  if (!open) return null;

  const handleClaim = () => {
    if (claiming) return;
    setClaiming(true);
    soundEngine.unlock();
    soundEngine.playLevelUp();
    soundEngine.playGold();
    window.setTimeout(() => {
      onClaim();
      setClaiming(false);
    }, 620);
  };

  return (
    <div
      className={`gift-celebration-backdrop ${claiming ? 'is-claiming' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '首次出擊新手感謝大禮包',
        en: 'First Sortie Appreciation Gift',
        ja: '初回出撃ありがとうギフト',
      })}
      data-testid="first-run-gift-modal"
    >
      {/* Ambient Starburst & Golden Confetti */}
      <div className="gift-sunburst" aria-hidden="true" />
      <div className="gift-confetti-layer" aria-hidden="true">
        {Array.from({ length: CONFETTI_COUNT }).map((_, i) => (
          <span
            key={i}
            className={`gift-confetti-piece ${claiming ? 'is-bursting' : ''}`}
            style={
              {
                '--c-left': `${(i * 3.2 + (i % 5) * 4) % 100}%`,
                '--c-delay': `${((i % 9) * 0.28).toFixed(2)}s`,
                '--c-hue': `${(i * 29) % 60 + 30}deg`,
                '--c-dx': `${((i % 2 === 0 ? 1 : -1) * (40 + (i % 7) * 28))}px`,
                '--c-dy': `${-(60 + (i % 6) * 34)}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Frameless Floating Celebration Showcase */}
      <div className="gift-stage-content">
        <div className="gift-kicker">
          ✦{' '}
          {pick({
            'zh-TW': 'CYBER PANTHEON · 新手指揮官就任慶典',
            en: 'CYBER PANTHEON · COMMANDER WELCOME CELEBRATION',
            ja: 'CYBER PANTHEON · 新任指揮官ウェルカム祝祭',
          })}{' '}
          ✦
        </div>

        <h2 className="gift-title">
          {pick({
            'zh-TW': '感謝您的首次出擊！',
            en: 'Thank You for Your First Sortie!',
            ja: '初回出撃ありがとうございます！',
          })}
        </h2>

        <p className="gift-subtitle">
          {pick({
            'zh-TW': '無論戰況如何，星界萬神殿為您獻上豪華新手補給禮包——立刻去狂抽十連與強化軍械庫吧！',
            en: 'No matter how fierce the battle was, accept this Astral Starter Gift—enjoy a full 10× Gacha pull & Armory upgrades right away!',
            ja: '初陣お疲れさまでした！豪華スターターギフトを贈呈します。今すぐ10連ガチャ＆武器庫強化を楽しみましょう！',
          })}
        </p>

        {/* Two Radiant Reward Orbs */}
        <div className="gift-rewards-row">
          <div className="gift-reward-card gift-reward-card--gold">
            <div className="gift-reward-card__icon" aria-hidden="true">🪙</div>
            <div className="gift-reward-card__amount">+20,000</div>
            <div className="gift-reward-card__label">
              {pick({
                'zh-TW': '星界金幣',
                en: 'Starlight Gold',
                ja: '星界ゴールド',
              })}
            </div>
          </div>

          <div className="gift-reward-plus" aria-hidden="true">+</div>

          <div className="gift-reward-card gift-reward-card--keys">
            <div className="gift-reward-card__icon">
              <GachaKeyIcon size={44} />
            </div>
            <div className="gift-reward-card__amount">×10</div>
            <div className="gift-reward-card__label">
              {pick({
                'zh-TW': '星界轉蛋鑰匙（直衝十連！）',
                en: 'Astral Gacha Keys (10× Pull!)',
                ja: '星界ガチャ鍵（10連分！）',
              })}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="gift-claim-btn"
          onClick={handleClaim}
          disabled={claiming}
          data-testid="first-run-gift-claim-btn"
        >
          🎁{' '}
          {claiming
            ? pick({ 'zh-TW': '星界補給入庫中…✨', en: 'Claiming Rewards…✨', ja: 'ギフト受取中…✨' })
            : pick({
                'zh-TW': '立即領取 20,000 金幣 ＋ 10 鑰匙！',
                en: 'Claim 20,000 Gold + 10 Keys Now!',
                ja: '20,000ゴールド＋鍵10本を受け取る！',
              })}
        </button>
      </div>
    </div>
  );
};
