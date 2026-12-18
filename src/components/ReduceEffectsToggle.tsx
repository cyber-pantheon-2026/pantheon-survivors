import React from 'react';
import { useI18n } from '../i18n/I18nContext';
import { CS } from '../i18n/campaignStrings';
import { soundEngine } from '../systems/soundEngine';

export interface ReduceEffectsToggleProps {
  value: boolean;
  onToggle: () => void;
  compact?: boolean;
}

export const ReduceEffectsToggle: React.FC<ReduceEffectsToggleProps> = ({
  value,
  onToggle,
  compact = false,
}) => {
  const { pick } = useI18n();
  return (
    <label className={`fx-toggle ${compact ? 'fx-toggle--compact' : ''}`} title={pick(CS.reduceEffectsDesc)}>
      <span className="fx-toggle__text">
        <span className="fx-toggle__title">✧ {pick(CS.reduceEffects)}</span>
        {!compact && <span className="fx-toggle__desc">{pick(CS.reduceEffectsDesc)}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        className={`fx-toggle__switch ${value ? 'fx-toggle__switch--on' : ''}`}
        onClick={() => {
          soundEngine.playUiClick();
          onToggle();
        }}
      >
        <span className="fx-toggle__knob" />
        <span className="fx-toggle__state">{pick(value ? CS.on : CS.off)}</span>
      </button>
    </label>
  );
};
