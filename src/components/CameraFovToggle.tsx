import React from 'react';
import type { CameraFovMode, LocalizedText } from '../types/game';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface CameraFovToggleProps {
  value: CameraFovMode;
  onChange: (mode: CameraFovMode) => void;
  compact?: boolean;
}

const FOV_OPTIONS: Array<{ mode: CameraFovMode; label: LocalizedText; hint: LocalizedText }> = [
  {
    mode: 'wide',
    label: { 'zh-TW': '廣角', en: 'Wide', ja: '広角' },
    hint: { 'zh-TW': '0.72× 寬廣視野（手機推薦）', en: '0.72× Wider Arena (Mobile Default)', ja: '0.72× 広視野（スマホ推奨）' },
  },
  {
    mode: 'normal',
    label: { 'zh-TW': '標準', en: 'Normal', ja: '標準' },
    hint: { 'zh-TW': '1.0× 標準戰場視角（PC 預設）', en: '1.0× Balanced Arena (PC Default)', ja: '1.0× 標準視野（PC標準）' },
  },
  {
    mode: 'narrow',
    label: { 'zh-TW': '近距', en: 'Narrow', ja: '近距離' },
    hint: { 'zh-TW': '1.22× 特寫近景視角', en: '1.22× Close-Up Focus', ja: '1.22× ズーム視点' },
  },
];

export const CameraFovToggle: React.FC<CameraFovToggleProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  const { pick } = useI18n();
  return (
    <div className={`fx-toggle fov-toggle ${compact ? 'fx-toggle--compact' : ''}`} data-testid="camera-fov-toggle">
      <span className="fx-toggle__text">
        <span className="fx-toggle__title">
          🔭 {pick({ 'zh-TW': '戰場視角 (FOV)', en: 'Battlefield FOV', ja: '戦場カメラ視野 (FOV)' })}
        </span>
        {!compact && (
          <span className="fx-toggle__desc">
            {pick({
              'zh-TW': '調整鏡頭遠近：廣角更容易觀察四周彈幕與怪潮（即時生效）',
              en: 'Adjust camera zoom: Wide reveals more arena & incoming hordes (instant)',
              ja: 'カメラ距離を調整：広角にすると周囲の敵や弾幕を把握しやすい（即時反映）',
            })}
          </span>
        )}
      </span>
      <div
        className="fov-segmented"
        role="radiogroup"
        aria-label={pick({ 'zh-TW': '戰場視角', en: 'Battlefield FOV', ja: '戦場視野' })}
      >
        {FOV_OPTIONS.map((opt) => {
          const active = value === opt.mode;
          return (
            <button
              key={opt.mode}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`fov-toggle-${opt.mode}`}
              title={pick(opt.hint)}
              className={`fov-segmented__btn ${active ? 'fov-segmented__btn--active' : ''}`}
              onClick={() => {
                soundEngine.playUiClick();
                onChange(opt.mode);
              }}
            >
              {pick(opt.label)}
            </button>
          );
        })}
      </div>
    </div>
  );
};
