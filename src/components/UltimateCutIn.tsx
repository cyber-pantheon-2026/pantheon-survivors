import React, { memo, useEffect, useRef, useState } from 'react';
import type { CharacterDef } from '../types/game';
import { useI18n } from '../i18n/I18nContext';
import { useHudSelector, type HudStore } from './hud/hudStore';

const CUTIN_DURATION_MS = 1350;

export interface UltimateCutInProps {
  store: HudStore;
  character: CharacterDef;
}

/**
 * Semi-transparent anime diagonal slash-band cut-in triggered whenever
 * `snap.ultimate.triggerSeq` increments (> 0). Strictly `pointer-events: none`
 * and GPU-composited (`transform`/`opacity` only) so live WebGPU combat stays
 * clearly visible and unobstructed throughout the ~1.35s animation.
 */
export const UltimateCutIn = memo(function UltimateCutIn({
  store,
  character,
}: UltimateCutInProps) {
  const { pick } = useI18n();
  const triggerSeq = useHudSelector(store, (s) => s.ultimate?.triggerSeq ?? 0);
  const lastSeqRef = useRef<number>(triggerSeq);
  const [activeSeq, setActiveSeq] = useState<number | null>(null);

  useEffect(() => {
    // Reset baseline when a new run's store is mounted
    lastSeqRef.current = store.getSnapshot().ultimate?.triggerSeq ?? 0;
    setActiveSeq(null);
  }, [store]);

  useEffect(() => {
    if (triggerSeq > 0 && triggerSeq !== lastSeqRef.current) {
      lastSeqRef.current = triggerSeq;
      setActiveSeq(triggerSeq);
      const timer = window.setTimeout(() => {
        setActiveSeq((cur) => (cur === triggerSeq ? null : cur));
      }, CUTIN_DURATION_MS);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [triggerSeq]);

  if (!activeSeq) return null;

  const snapUlt = store.getSnapshot().ultimate;
  const fallbackUlt = character.ultimate;
  const ultName = snapUlt?.name ?? fallbackUlt?.name;
  const ultIcon = snapUlt?.icon ?? fallbackUlt?.icon ?? '✦';
  const baseUrl = import.meta.env.BASE_URL;

  const styleVars = {
    '--cutin-primary': character.palette.primary,
    '--cutin-glow': character.palette.glow,
    '--cutin-accent': character.palette.accent,
  } as React.CSSProperties;

  return (
    <div
      key={activeSeq}
      className="ult-cutin"
      style={styleVars}
      aria-hidden="true"
    >
      <div className="ult-cutin__flash" />

      <div className="ult-cutin__band">
        <div className="ult-cutin__aura" />
        <div className="ult-cutin__speedlines" />
        <div className="ult-cutin__border ult-cutin__border--top" />
        <div className="ult-cutin__border ult-cutin__border--bottom" />

        <div className="ult-cutin__inner">
          <div className="ult-cutin__portrait-wrap">
            <img
              className="ult-cutin__portrait"
              src={`${baseUrl}${character.sprites.portrait}`}
              alt=""
              draggable={false}
            />
          </div>

          <div className="ult-cutin__text">
            <span className="ult-cutin__eyebrow">
              <span className="ult-cutin__eyebrow-icon">{ultIcon}</span>
              <span>
                {pick({
                  'zh-TW': '必殺奧義',
                  en: 'ULTIMATE BURST',
                  ja: '必殺奥義',
                })}
              </span>
              <span className="ult-cutin__eyebrow-icon">{ultIcon}</span>
            </span>

            {ultName && (
              <div className="ult-cutin__title">{pick(ultName)}</div>
            )}

            <div className="ult-cutin__epithet">
              <span className="ult-cutin__char-name">{pick(character.name)}</span>
              <span className="ult-cutin__sep">◆</span>
              <span>{pick(character.epithet)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
