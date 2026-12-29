import React, { memo, useEffect, useState } from 'react';
import { useHudSelector, type HudStore } from './hud/hudStore';

export interface ScreenPostFxProps {
  store: HudStore;
  reduceEffects: boolean;
}

/**
 * Pure GPU-composited viewport post-processing overlay:
 *  1. Subtle Screen Edge Blur (depth-of-field ring hugging outer ~12% border, 100% crisp center)
 *  2. Radial RGB Shift (Chromatic Aberration) burst triggered on player damage,
 *     stronger toward viewport edges and zero in the center so combat stays crystal-clear.
 */
export const ScreenPostFx: React.FC<ScreenPostFxProps> = memo(({ store, reduceEffects }) => {
  const damageSeq = useHudSelector(store, (s) => s.lastDamageOrigin?.seq ?? 0);
  const [chromaKey, setChromaKey] = useState(0);

  useEffect(() => {
    if (damageSeq <= 0 || reduceEffects) return;
    setChromaKey(damageSeq);
    const timer = window.setTimeout(() => {
      setChromaKey(0);
    }, 420);
    return () => window.clearTimeout(timer);
  }, [damageSeq, reduceEffects]);

  if (reduceEffects) return null;

  return (
    <div className="screen-postfx" aria-hidden="true">
      {/* Subtle outer-edge blur frame (radial-masked so center 76% is 100% sharp) */}
      <div className="screen-postfx__edge-blur" />

      {/* Radial RGB Chromatic Aberration burst on damage (stronger toward screen edges!) */}
      {chromaKey > 0 && (
        <div key={chromaKey} className="screen-postfx__rgb-burst" data-damage-chroma="active">
          <div className="screen-postfx__rgb-ring screen-postfx__rgb-ring--r" />
          <div className="screen-postfx__rgb-ring screen-postfx__rgb-ring--g" />
          <div className="screen-postfx__rgb-ring screen-postfx__rgb-ring--b" />
          <div className="screen-postfx__rgb-vignette" />
        </div>
      )}
    </div>
  );
});

ScreenPostFx.displayName = 'ScreenPostFx';
