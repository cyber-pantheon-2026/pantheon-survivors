import React, { useEffect, useState } from 'react';
import type { ChestReward, ChestTier } from '../types/game';
import { useI18n } from '../i18n/I18nContext';
import { CS } from '../i18n/campaignStrings';
import { soundEngine } from '../systems/soundEngine';

export interface ChestRewardModalProps {
  reward: ChestReward;
  reduceEffects: boolean;
  onClaim: () => void;
}

const TIER_LABEL: Record<ChestTier, keyof typeof CS> = {
  common: 'chestTierCommon',
  rare: 'chestTierRare',
  epic: 'chestTierEpic',
  legendary: 'chestTierLegendary',
};

const RAY_COUNT = 12;
const SPARK_COUNT = 18;

/**
 * Exaggerated chest-open reward screen. Stages: shaking chest → burst (flash,
 * rotating god-rays, sparks) → reward cards deal in → claim. All animation is
 * transform/opacity only (GPU-composited).
 */
export const ChestRewardModal: React.FC<ChestRewardModalProps> = ({
  reward,
  reduceEffects,
  onClaim,
}) => {
  const { pick } = useI18n();
  const [opened, setOpened] = useState(reduceEffects);

  useEffect(() => {
    if (opened) return undefined;
    const t = window.setTimeout(() => setOpened(true), 1100);
    return () => window.clearTimeout(t);
  }, [opened]);

  useEffect(() => {
    if (opened) soundEngine.playUiClick();
  }, [opened]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (!opened) setOpened(true);
      else onClaim();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [opened, onClaim]);

  const tierName = reward.name ? pick(reward.name) : pick(CS[TIER_LABEL[reward.tier]]);

  return (
    <div
      className={`chest-modal chest-modal--${reward.tier} ${opened ? 'chest-modal--open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={pick(CS.chestTitle)}
    >
      <div className="chest-modal__backdrop" />
      {opened && <div className="chest-modal__flash" aria-hidden="true" />}

      <div className="chest-modal__stage">
        <div className="chest-modal__rays" aria-hidden="true">
          {Array.from({ length: RAY_COUNT }).map((_, i) => (
            <span
              key={i}
              className="chest-modal__ray"
              style={{ transform: `rotate(${(360 / RAY_COUNT) * i}deg)` }}
            />
          ))}
        </div>

        <button
          type="button"
          className="chest-modal__chest"
          onClick={() => setOpened(true)}
          disabled={opened}
          aria-label={pick(CS.chestTap)}
        >
          <span className="chest-modal__lid" />
          <span className="chest-modal__base" />
          <span className="chest-modal__glow" />
        </button>

        {opened && (
          <div className="chest-modal__sparks" aria-hidden="true">
            {Array.from({ length: SPARK_COUNT }).map((_, i) => {
              const angle = (360 / SPARK_COUNT) * i + (i % 3) * 7;
              const dist = 140 + (i % 4) * 38;
              return (
                <span
                  key={i}
                  className="chest-modal__spark"
                  style={
                    {
                      '--spark-angle': `${angle}deg`,
                      '--spark-dist': `${dist}px`,
                      animationDelay: `${(i % 5) * 40}ms`,
                    } as React.CSSProperties
                  }
                />
              );
            })}
          </div>
        )}
      </div>

      <div className="chest-modal__panel">
        <span className="chest-modal__tier">{tierName}</span>
        <h2 className="chest-modal__title">{pick(CS.chestTitle)}</h2>

        {!opened && <span className="chest-modal__hint">{pick(CS.chestTap)}</span>}

        {opened && (
          <>
            <div className="chest-modal__items">
              {reward.items.map((item, i) => (
                <div
                  key={`${item.kind}-${i}`}
                  className="chest-item"
                  style={
                    {
                      '--item-color': item.color ?? 'var(--gold-bright)',
                      animationDelay: `${180 + i * 140}ms`,
                    } as React.CSSProperties
                  }
                >
                  <span className="chest-item__icon">{item.icon}</span>
                  <div className="chest-item__text">
                    <span className="chest-item__title">{pick(item.title)}</span>
                    <span className="chest-item__desc">{pick(item.desc)}</span>
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="btn-gold chest-modal__claim"
              style={{ animationDelay: `${260 + reward.items.length * 140}ms` }}
              onClick={() => {
                soundEngine.playUiClick();
                onClaim();
              }}
            >
              ✦ {pick(CS.chestClaim)}
            </button>
          </>
        )}
      </div>
    </div>
  );
};
