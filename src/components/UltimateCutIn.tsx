import React, { memo, useEffect, useState } from 'react';
import type { CharacterDef, SkinId } from '../types/game';
import { getUltimateCutInSpritePath } from '../data/evolutions';
import { getSkinById } from '../data/skins';
import { useI18n } from '../i18n/I18nContext';
import { useHudSelector, type HudStore } from './hud/hudStore';

export interface UltimateCutInProps {
  store: HudStore;
  character: CharacterDef;
  equippedSkinId?: SkinId | null;
}

const CUTIN_DURATION_MS = 1400;

/**
 * Overhauled Anime Ultimate Cut-In (GPU-composited, pointer-events: none):
 * - Portrait anchored at the right-side lower 1/3 with Pivot Point at Bottom
 *   (`transform-origin: bottom center`) so center gameplay stays 100% clear!
 * - Mid-lower diagonal stripe filled with high-speed dynamically animated
 *   Manga Speed Lines (layered SVG + scrolling streaks).
 * - Typography keeps ONLY the bold stylized Ultimate Title positioned cleanly
 *   near the bottom-left of the right-side character portrait.
 */
export const UltimateCutIn: React.FC<UltimateCutInProps> = memo(({ store, character, equippedSkinId }) => {
  const { pick } = useI18n();
  const triggerSeq = useHudSelector(store, (s) => s.ultimate?.triggerSeq ?? 0);
  const [activeSeq, setActiveSeq] = useState(0);

  useEffect(() => {
    if (triggerSeq <= 0) return;
    setActiveSeq(triggerSeq);
    const timer = window.setTimeout(() => {
      setActiveSeq(0);
    }, CUTIN_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [triggerSeq]);

  if (activeSeq <= 0) return null;

  const snap = store.getSnapshot();
  const ult = snap.ultimate;
  const ultName = ult?.name ?? character.ultimate?.name;
  const baseUrl = import.meta.env.BASE_URL;
  const activeSkin =
    equippedSkinId && getSkinById(equippedSkinId)?.characterId === character.id
      ? getSkinById(equippedSkinId)
      : undefined;
  const cutInPortraitSrc = activeSkin
    ? activeSkin.portraitPath
    : getUltimateCutInSpritePath(character.id, character.sprites.portrait);

  return (
    <div
      key={activeSeq}
      className="ult-cutin"
      data-ult-cutin="active"
      style={
        {
          '--cutin-primary': character.palette.primary,
          '--cutin-glow': ult?.accentColor ?? character.palette.glow,
          '--cutin-accent': ult?.color ?? character.palette.accent,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      {/* Subtle perimeter highlight flash (center stays clean) */}
      <div className="ult-cutin__flash" />

      {/* Lower-third angled diagonal slash band with high-speed dynamic Manga Speed Lines */}
      <div className="ult-cutin__band">
        <div className="ult-cutin__aura" />
        <div className="ult-cutin__speedlines" />
        <svg
          className="ult-cutin__manga-svg"
          viewBox="0 0 1600 260"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <g className="ult-cutin__manga-track ult-cutin__manga-track--fast">
            <rect x="0" y="14" width="380" height="4" fill="#ffffff" opacity="0.72" />
            <rect x="470" y="28" width="520" height="7" fill="var(--cutin-glow)" opacity="0.64" />
            <rect x="1080" y="18" width="440" height="3" fill="#ffffff" opacity="0.82" />
            <rect x="120" y="64" width="610" height="2.5" fill="#ffffff" opacity="0.58" />
            <rect x="820" y="76" width="560" height="6" fill="#ffffff" opacity="0.48" />
            <rect x="40" y="114" width="490" height="8" fill="var(--cutin-accent)" opacity="0.52" />
            <rect x="640" y="126" width="680" height="3" fill="#ffffff" opacity="0.78" />
            <rect x="190" y="168" width="540" height="5" fill="var(--cutin-glow)" opacity="0.62" />
            <rect x="860" y="182" width="620" height="3.5" fill="#ffffff" opacity="0.75" />
            <rect x="80" y="220" width="640" height="6" fill="#ffffff" opacity="0.52" />
            <rect x="920" y="232" width="540" height="4" fill="var(--cutin-glow)" opacity="0.68" />
          </g>
          <g className="ult-cutin__manga-track ult-cutin__manga-track--hyper">
            <polygon points="80,44 540,40 520,48 80,46" fill="#fffdf5" opacity="0.75" />
            <polygon points="710,98 1340,92 1320,104 710,101" fill="#fffdf5" opacity="0.66" />
            <polygon points="240,148 920,142 900,152 240,150" fill="var(--cutin-glow)" opacity="0.62" />
            <polygon points="980,204 1560,198 1540,209 980,206" fill="#fffdf5" opacity="0.78" />
          </g>
        </svg>
        <div className="ult-cutin__border ult-cutin__border--top" />
        <div className="ult-cutin__border ult-cutin__border--bottom" />
      </div>

      {/* Right-side lower 1/3 hero portrait with Pivot Point at Bottom + Title at portrait's bottom-left */}
      <div className="ult-cutin__stage">
        {ultName && (
          <div className="ult-cutin__title-anchor">
            <div className="ult-cutin__title">{pick(ultName)}</div>
          </div>
        )}

        <div className="ult-cutin__portrait-wrap">
          <img
            src={`${baseUrl}${cutInPortraitSrc}`}
            alt=""
            className="ult-cutin__portrait"
          />
        </div>
      </div>
    </div>
  );
});

UltimateCutIn.displayName = 'UltimateCutIn';
