import React from 'react';
import type { ActivePassiveSlot, ActiveWeaponSlot } from '../types/game';
import { PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';
import { ReduceEffectsToggle } from './ReduceEffectsToggle';

export interface PauseModalProps {
  muted: boolean;
  volume: number;
  reduceEffects: boolean;
  weapons: ActiveWeaponSlot[];
  passives: ActivePassiveSlot[];
  onResume: () => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleReduceEffects: () => void;
  onRetreat: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  muted,
  volume,
  reduceEffects,
  weapons,
  passives,
  onResume,
  onToggleMute,
  onChangeVolume,
  onToggleReduceEffects,
  onRetreat,
}) => {
  const { pick } = useI18n();

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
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
              {pick({ 'zh-TW': '音效控制', en: 'Audio Settings', ja: 'サウンド設定' })}
            </span>
            <div className="volume-row">
              <button
                type="button"
                className="btn-velvet"
                style={{ padding: '7px 14px', fontSize: '0.82rem' }}
                onClick={() => {
                  soundEngine.unlock();
                  onToggleMute();
                }}
              >
                {muted
                  ? `🔇 ${pick({ 'zh-TW': '已靜音', en: 'Muted', ja: 'ミュート' })}`
                  : `🔊 ${pick({ 'zh-TW': '音效開啟', en: 'Sound On', ja: 'サウンドON' })}`}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                aria-label={pick({ 'zh-TW': '音量', en: 'Volume', ja: '音量' })}
              />
              <span className="volume-row__pct">{Math.round(volume * 100)}%</span>
            </div>
            <ReduceEffectsToggle value={reduceEffects} onToggle={onToggleReduceEffects} />
          </div>

          <div className="build-overview">
            <span className="build-overview__label">
              {pick({ 'zh-TW': '目前持有武裝', en: 'Active Weapons', ja: '装備中の武装' })} ({weapons.length}/6)
            </span>
            <div className="build-chips">
              {weapons.map((slot) => {
                const def = WEAPONS[slot.id];
                return (
                  <span key={slot.id} className="build-chip">
                    <span>{def?.icon ?? '✦'}</span>
                    <span>{def ? pick(def.name) : slot.id}</span>
                    <span className="build-chip__lv">Lv {slot.level}</span>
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
