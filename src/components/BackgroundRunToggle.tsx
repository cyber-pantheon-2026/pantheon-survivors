import React from 'react';
import { useI18n } from '../i18n/I18nContext';
import { CS } from '../i18n/campaignStrings';
import { soundEngine } from '../systems/soundEngine';

export interface BackgroundRunToggleProps {
  value: boolean;
  onToggle: () => void;
  compact?: boolean;
}

const BG_TITLE = {
  'zh-TW': '背景運作',
  en: 'Background Run',
  ja: 'バックグラウンド実行',
} as const;

const BG_DESC = {
  'zh-TW': '切換分頁時保持戰鬥與計時繼續運作（背景時略過畫面渲染以省電）',
  en: 'Keep simulation & timer running in background tabs (skips GPU render while hidden)',
  ja: '別タブへ切替中も戦闘とタイマーを継続（非表示時は描画を停止して省電力）',
} as const;

export const BackgroundRunToggle: React.FC<BackgroundRunToggleProps> = ({
  value,
  onToggle,
  compact = false,
}) => {
  const { pick } = useI18n();
  return (
    <label
      className={`fx-toggle ${compact ? 'fx-toggle--compact' : ''}`}
      title={pick(BG_DESC)}
    >
      <span className="fx-toggle__text">
        <span className="fx-toggle__title">⚙ {pick(BG_TITLE)}</span>
        {!compact && <span className="fx-toggle__desc">{pick(BG_DESC)}</span>}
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
