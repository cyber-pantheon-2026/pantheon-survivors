import React from 'react';
import type {
  ActivePassiveSlot,
  ActiveWeaponSlot,
  BgmTrackInfo,
  CameraFovMode,
  LocalizedText,
} from '../types/game';
import { PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { bgmEngine } from '../systems/bgmEngine';
import { soundEngine } from '../systems/soundEngine';
import { CameraFovToggle } from './CameraFovToggle';
import { ReduceEffectsToggle } from './ReduceEffectsToggle';
import { BackgroundRunToggle } from './BackgroundRunToggle';

export interface PauseModalProps {
  muted: boolean;
  volume: number;
  bgmMuted: boolean;
  bgmVolume: number;
  bgmTrack?: BgmTrackInfo | null;
  reduceEffects: boolean;
  backgroundRun: boolean;
  cameraFov: CameraFovMode;
  weapons: ActiveWeaponSlot[];
  passives: ActivePassiveSlot[];
  onResume: () => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleBgmMute: () => void;
  onChangeBgmVolume: (volume: number) => void;
  onToggleReduceEffects: () => void;
  onToggleBackgroundRun: () => void;
  onChangeCameraFov: (mode: CameraFovMode) => void;
  onRetreat: () => void;
}

const BGM_SLOT_LABELS: Record<1 | 2 | 3 | 4, LocalizedText> = {
  1: { 'zh-TW': '第 1 樂章 · 00:00–10:00', en: 'Track 1 · 00:00–10:00', ja: 'トラック 1 · 00:00–10:00' },
  2: { 'zh-TW': '第 2 樂章 · 10:00–20:00', en: 'Track 2 · 10:00–20:00', ja: 'トラック 2 · 10:00–20:00' },
  3: { 'zh-TW': '第 3 樂章 · 20:00–30:00', en: 'Track 3 · 20:00–30:00', ja: 'トラック 3 · 20:00–30:00' },
  4: { 'zh-TW': '最終頭目主題曲', en: 'Final Boss Theme', ja: '最終ボステーマ' },
};

export const PauseModal: React.FC<PauseModalProps> = ({
  muted,
  volume,
  bgmMuted,
  bgmVolume,
  bgmTrack,
  reduceEffects,
  backgroundRun,
  cameraFov,
  weapons,
  passives,
  onResume,
  onToggleMute,
  onChangeVolume,
  onToggleBgmMute,
  onChangeBgmVolume,
  onToggleReduceEffects,
  onToggleBackgroundRun,
  onChangeCameraFov,
  onRetreat,
}) => {
  const { pick } = useI18n();

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({ 'zh-TW': '戰鬥暫停', en: 'Battle Paused', ja: 'ポーズ中' })}
    >
      <div className="modal-panel modal-panel--narrow">
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              {pick({ 'zh-TW': '戰鬥暫停', en: 'Battle Paused', ja: 'ポーズ中' })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW': '按 Esc 或 P 可隨時恢復戰鬥',
                en: 'Press Esc or P at any time to resume',
                ja: 'Esc または P キーで戦闘を再開できます',
              })}
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={() => {
              soundEngine.playUiClick();
              onResume();
            }}
            aria-label={pick({ 'zh-TW': '繼續戰鬥', en: 'Resume', ja: '再開' })}
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="build-overview">
            <span className="build-overview__label">
              {pick({ 'zh-TW': '音效與配樂控制', en: 'Audio & BGM Settings', ja: 'サウンド・BGM設定' })}
            </span>

            <div className="pause-audio-rows">
              <div className="volume-row">
                <button
                  type="button"
                  className="btn-velvet pause-audio-btn"
                  onClick={() => {
                    soundEngine.unlock();
                    onToggleMute();
                  }}
                >
                  {muted
                    ? `🔇 ${pick({ 'zh-TW': '音效靜音', en: 'SFX Muted', ja: '効果音OFF' })}`
                    : `🔊 ${pick({ 'zh-TW': '音效開啟', en: 'SFX On', ja: '効果音ON' })}`}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(volume * 100)}
                  onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                  aria-label={pick({ 'zh-TW': '音效音量', en: 'SFX Volume', ja: '効果音音量' })}
                />
                <span className="volume-row__pct">{Math.round(volume * 100)}%</span>
              </div>

              <div className="volume-row">
                <button
                  type="button"
                  className="btn-velvet pause-audio-btn"
                  onClick={() => {
                    soundEngine.unlock();
                    bgmEngine.unlock();
                    onToggleBgmMute();
                  }}
                >
                  {bgmMuted
                    ? `🔇 ${pick({ 'zh-TW': '配樂靜音', en: 'BGM Muted', ja: 'BGM OFF' })}`
                    : `♪ ${pick({ 'zh-TW': '配樂開啟', en: 'BGM On', ja: 'BGM ON' })}`}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(bgmVolume * 100)}
                  onChange={(e) => {
                    bgmEngine.unlock();
                    onChangeBgmVolume(Number(e.target.value) / 100);
                  }}
                  aria-label={pick({ 'zh-TW': '背景音樂音量', en: 'BGM Volume', ja: 'BGM音量' })}
                />
                <span className="volume-row__pct">{Math.round(bgmVolume * 100)}%</span>
              </div>

              {bgmTrack && (
                <div
                  className={`pause-bgm-track ${
                    bgmTrack.isBoss ? 'pause-bgm-track--boss' : ''
                  }`}
                >
                  <div className="pause-bgm-track__left">
                    <span className="pause-bgm-track__note" aria-hidden="true">
                      ♪
                    </span>
                    <span className="pause-bgm-track__title">{pick(bgmTrack.title)}</span>
                  </div>
                  <span className="pause-bgm-track__slot">
                    {pick(BGM_SLOT_LABELS[bgmTrack.slot])} · {bgmTrack.bpm} BPM
                  </span>
                </div>
              )}
            </div>

            <CameraFovToggle value={cameraFov} onChange={onChangeCameraFov} compact />
            <ReduceEffectsToggle value={reduceEffects} onToggle={onToggleReduceEffects} />
            <BackgroundRunToggle value={backgroundRun} onToggle={onToggleBackgroundRun} />
          </div>

          <div className="build-overview">
            <span className="build-overview__label">
              {pick({ 'zh-TW': '目前持有武裝', en: 'Active Weapons', ja: '装備中の武装' })} ({weapons.length}/6)
            </span>
            <div className="build-chips">
              {weapons.map((slot) => {
                const def = WEAPONS[slot.id];
                const isUltra = Boolean(slot.isUltra);
                return (
                  <span
                    key={slot.id}
                    className={`build-chip ${isUltra ? 'build-chip--ultra' : ''}`}
                  >
                    <span>{def?.icon ?? '✦'}</span>
                    <span>
                      {def
                        ? pick(isUltra && def.evolvedName ? def.evolvedName : def.name)
                        : slot.id}
                    </span>
                    <span className="build-chip__lv">
                      {isUltra ? '★ ULTRA' : `Lv ${slot.level}`}
                    </span>
                  </span>
                );
              })}
            </div>

            <span className="build-overview__label" style={{ marginTop: 6 }}>
              {pick({ 'zh-TW': '被動秘寶', en: 'Active Passives', ja: 'パッシブ秘宝' })} ({passives.length}/6)
            </span>
            <div className="build-chips">
              {passives.length === 0 ? (
                <span style={{ fontSize: '0.8rem', color: 'var(--parchment-dim)' }}>
                  {pick({ 'zh-TW': '尚未取得被動秘寶', en: 'None equipped yet', ja: 'まだ装備していません' })}
                </span>
              ) : (
                passives.map((slot) => {
                  const def = PASSIVES[slot.id];
                  return (
                    <span key={slot.id} className="build-chip">
                      <span>{def?.icon ?? '✧'}</span>
                      <span>{def ? pick(def.name) : slot.id}</span>
                      <span className="build-chip__lv">Lv {slot.level}</span>
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              soundEngine.playUiClick();
              onRetreat();
            }}
          >
            ⚑ {pick({
              'zh-TW': '撤退並保留金幣',
              en: 'Retreat & Keep Gold',
              ja: '撤退してゴールドを保持',
            })}
          </button>

          <button
            type="button"
            className="btn-gold"
            onClick={() => {
              soundEngine.playUiClick();
              onResume();
            }}
          >
            ▶ {pick({ 'zh-TW': '繼續戰鬥', en: 'Resume Run', ja: '戦闘を再開' })}
          </button>
        </div>
      </div>
    </div>
  );
};
