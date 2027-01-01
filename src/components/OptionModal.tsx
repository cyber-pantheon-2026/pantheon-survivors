import React, { useEffect, useState } from 'react';
import type { CameraFovMode, Locale } from '../types/game';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';
import {
  getPwaInstallState,
  promptPwaInstall,
  subscribePwaInstall,
  type PwaInstallState,
} from '../systems/pwaInstall';
import { CameraFovToggle } from './CameraFovToggle';
import { ReduceEffectsToggle } from './ReduceEffectsToggle';

export interface OptionModalProps {
  locale: Locale;
  muted: boolean;
  volume: number;
  bgmMuted: boolean;
  bgmVolume: number;
  reduceEffects: boolean;
  backgroundRun: boolean;
  cameraFov: CameraFovMode;
  cloudConnected: boolean;
  onChangeLocale: (locale: Locale) => void;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleBgmMute: () => void;
  onChangeBgmVolume: (volume: number) => void;
  onToggleReduceEffects: () => void;
  onToggleBackgroundRun: () => void;
  onChangeCameraFov: (mode: CameraFovMode) => void;
  onOpenSaveModal: () => void;
  onClose: () => void;
}

const LOCALE_OPTIONS: Array<{ code: Locale; label: string }> = [
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'en', label: 'English' },
  { code: 'ja', label: '日本語' },
];

export const OptionModal: React.FC<OptionModalProps> = ({
  locale,
  muted,
  volume,
  bgmMuted,
  bgmVolume,
  reduceEffects,
  backgroundRun,
  cameraFov,
  cloudConnected,
  onChangeLocale,
  onToggleMute,
  onChangeVolume,
  onToggleBgmMute,
  onChangeBgmVolume,
  onToggleReduceEffects,
  onToggleBackgroundRun,
  onChangeCameraFov,
  onOpenSaveModal,
  onClose,
}) => {
  const { pick } = useI18n();
  const [pwaState, setPwaState] = useState<PwaInstallState>(() => getPwaInstallState());

  useEffect(() => {
    return subscribePwaInstall(setPwaState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const sfxPct = Math.round((muted ? 0 : volume) * 100);
  const bgmPct = Math.round((bgmMuted ? 0 : bgmVolume) * 100);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '系統設定',
        en: 'System Options',
        ja: 'システム設定',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel modal-panel--narrow option-modal panel-themed panel-themed--common"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_common.webp")` }}
        data-testid="option-modal"
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              ⚙{' '}
              {pick({
                'zh-TW': '系統設定',
                en: 'System Options',
                ja: 'システム設定',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW': '調整音效、背景音樂、效能特效、顯示語言與雲端備份存檔',
                en: 'Configure audio volumes, visual effects, language, and cloud backup saves',
                ja: '効果音・BGM・エフェクト軽量化・言語・クラウドバックアップを設定',
              })}
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
            aria-label={pick({ 'zh-TW': '關閉', en: 'Close', ja: '閉じる' })}
          >
            ✕
          </button>
        </div>

        <div className="modal-body option-modal__body">
          {/* Audio Section */}
          <section className="option-section">
            <h3 className="option-section__title">
              ♪{' '}
              {pick({
                'zh-TW': '音訊設定',
                en: 'Audio',
                ja: 'オーディオ',
              })}
            </h3>

            <div className="option-slider-row">
              <div className="option-slider-row__head">
                <span className="option-slider-row__label">
                  {pick({ 'zh-TW': '戰鬥音效 (SFX)', en: 'Sound Effects (SFX)', ja: '効果音 (SFX)' })}
                </span>
                <div className="option-slider-row__controls">
                  <span className="option-slider-row__val">{sfxPct}%</span>
                  <button
                    type="button"
                    className={`btn-velvet option-mute-btn ${muted ? 'option-mute-btn--muted' : ''}`}
                    onClick={() => {
                      soundEngine.unlock();
                      onToggleMute();
                    }}
                  >
                    {muted
                      ? `🔇 ${pick({ 'zh-TW': '已靜音', en: 'Muted', ja: 'ミュート' })}`
                      : `🔊 ${pick({ 'zh-TW': '開啟', en: 'On', ja: 'ON' })}`}
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                aria-label={pick({ 'zh-TW': '音效音量', en: 'SFX Volume', ja: 'SFX音量' })}
                onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
              />
            </div>

            <div className="option-slider-row">
              <div className="option-slider-row__head">
                <span className="option-slider-row__label">
                  {pick({ 'zh-TW': '背景音樂 (BGM)', en: 'Background Music (BGM)', ja: 'BGM 音量' })}
                </span>
                <div className="option-slider-row__controls">
                  <span className="option-slider-row__val">{bgmPct}%</span>
                  <button
                    type="button"
                    className={`btn-velvet option-mute-btn ${bgmMuted ? 'option-mute-btn--muted' : ''}`}
                    onClick={() => {
                      soundEngine.unlock();
                      onToggleBgmMute();
                    }}
                  >
                    {bgmMuted
                      ? `🔇 ${pick({ 'zh-TW': '已靜音', en: 'Muted', ja: 'ミュート' })}`
                      : `♫ ${pick({ 'zh-TW': '開啟', en: 'On', ja: 'ON' })}`}
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={bgmMuted ? 0 : bgmVolume}
                aria-label={pick({ 'zh-TW': '背景音樂音量', en: 'BGM Volume', ja: 'BGM音量' })}
                onChange={(e) => onChangeBgmVolume(parseFloat(e.target.value))}
              />
            </div>
          </section>

          {/* Visuals & Gameplay Section */}
          <section className="option-section">
            <h3 className="option-section__title">
              ✧{' '}
              {pick({
                'zh-TW': '效能與遊玩偏好',
                en: 'Performance & Gameplay',
                ja: 'パフォーマンス・ゲーム設定',
              })}
            </h3>

            <CameraFovToggle
              value={cameraFov}
              onChange={onChangeCameraFov}
            />

            <ReduceEffectsToggle
              value={reduceEffects}
              onToggle={onToggleReduceEffects}
            />

            <label className="fx-toggle">
              <span className="fx-toggle__text">
                <span className="fx-toggle__title">
                  ⏩{' '}
                  {pick({
                    'zh-TW': '分頁背景持續運行',
                    en: 'Keep Running in Background',
                    ja: 'バックグラウンド継続実行',
                  })}
                </span>
                <span className="fx-toggle__desc">
                  {pick({
                    'zh-TW': '切換瀏覽器分頁時不自動暫停戰鬥（預設會自動暫停以防暴斃）',
                    en: 'Do not auto-pause combat when switching browser tabs',
                    ja: 'タブを切り替えても戦闘を自動一時停止しない',
                  })}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={backgroundRun}
                className={`fx-toggle__switch ${backgroundRun ? 'fx-toggle__switch--on' : ''}`}
                onClick={() => {
                  soundEngine.playUiClick();
                  onToggleBackgroundRun();
                }}
              >
                <span className="fx-toggle__knob" />
                <span className="fx-toggle__state">
                  {backgroundRun
                    ? pick({ 'zh-TW': '開啟', en: 'ON', ja: 'ON' })
                    : pick({ 'zh-TW': '關閉', en: 'OFF', ja: 'OFF' })}
                </span>
              </button>
            </label>
          </section>

          {/* Language Section */}
          <section className="option-section">
            <h3 className="option-section__title">
              🌐{' '}
              {pick({
                'zh-TW': '介面語言',
                en: 'Language',
                ja: '表示言語',
              })}
            </h3>

            <div className="option-lang-grid" role="radiogroup">
              {LOCALE_OPTIONS.map((opt) => {
                const active = locale === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`option-lang-btn ${active ? 'option-lang-btn--active' : ''}`}
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playUiClick();
                      onChangeLocale(opt.code);
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Cloud & Local Backup Save */}
          <section className="option-section">
            <h3 className="option-section__title">
              ☁{' '}
              {pick({
                'zh-TW': '雲端同步與本機備份',
                en: 'Cloud Sync & Local Backup',
                ja: 'クラウド同期・ローカルバックアップ',
              })}
            </h3>

            <div className="option-cloud-row">
              <div className="option-cloud-row__text">
                <span className="option-cloud-row__status">
                  {cloudConnected
                    ? `● ${pick({ 'zh-TW': 'Google Drive 已連線', en: 'Google Drive Connected', ja: 'Google Drive 接続中' })}`
                    : `○ ${pick({ 'zh-TW': '本機自動存檔中（可連結 Google Drive）', en: 'Local Auto-Save Active (Link Google Drive)', ja: 'ローカル自動保存中（Google Drive 連携可）' })}`}
                </span>
                <span className="option-cloud-row__hint">
                  {pick({
                    'zh-TW': '匯出／匯入 JSON 備份，或同步金幣、召喚鑰匙與角色星數至雲端',
                    en: 'Export/Import JSON backups or sync Gold, Summon Keys, and Star levels to Drive',
                    ja: 'JSONエクスポート／インポートやGoogle Driveへのクラウド同期を実行',
                  })}
                </span>
              </div>
              <button
                type="button"
                className="btn-gold option-cloud-btn"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onClose();
                  onOpenSaveModal();
                }}
              >
                ☁{' '}
                {pick({
                  'zh-TW': '存檔管理',
                  en: 'Manage Save',
                  ja: 'セーブ管理',
                })}
              </button>
            </div>
          </section>

          {/* Subtle In-App PWA Install (Hidden automatically when already standalone) */}
          {!pwaState.isStandalone && (pwaState.canPrompt || pwaState.isIosSafari) && (
            <section className="option-section" data-testid="pwa-install-section">
              <h3 className="option-section__title">
                📲{' '}
                {pick({
                  'zh-TW': '安裝應用程式 (PWA)',
                  en: 'Install App (PWA)',
                  ja: 'アプリをインストール (PWA)',
                })}
              </h3>

              {pwaState.canPrompt ? (
                <div className="option-cloud-row">
                  <div className="option-cloud-row__text">
                    <span className="option-cloud-row__status">
                      {pick({
                        'zh-TW': '加入主畫面以獲得全螢幕體驗',
                        en: 'Add to Home Screen for fullscreen play',
                        ja: 'ホーム画面に追加して全画面でプレイ',
                      })}
                    </span>
                    <span className="option-cloud-row__hint">
                      {pick({
                        'zh-TW': '免下載商店安裝包，啟動更快且不顯示瀏覽器網址列',
                        en: 'Instant launch without browser chrome — feels like a native app',
                        ja: 'アドレスバーなしのネイティブアプリ感覚ですぐ起動できます',
                      })}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-gold option-cloud-btn"
                    data-testid="pwa-install-btn"
                    onClick={() => {
                      soundEngine.unlock();
                      soundEngine.playUiClick();
                      void promptPwaInstall();
                    }}
                  >
                    📲{' '}
                    {pick({
                      'zh-TW': '安裝至主畫面 (PWA)',
                      en: 'Install to Home Screen (PWA)',
                      ja: 'ホーム画面に追加 (PWA)',
                    })}
                  </button>
                </div>
              ) : (
                <div className="option-cloud-row">
                  <div className="option-cloud-row__text">
                    <span className="option-cloud-row__hint" data-testid="pwa-ios-hint">
                      {pick({
                        'zh-TW': 'iOS Safari：點擊底部「分享」按鈕 ➔ 選擇「加入主畫面」，即可全螢幕遊玩',
                        en: 'iOS Safari: Tap the Share button ➔ "Add to Home Screen" for fullscreen play',
                        ja: 'iOS Safari：下部の「共有」ボタン ➔「ホーム画面に追加」で全画面プレイ可能',
                      })}
                    </span>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        <div className="modal-footer">
          <span className="option-modal__foot-note">
            {pick({
              'zh-TW': '所有設定皆會自動儲存於瀏覽器本機',
              en: 'All preferences are automatically persisted locally',
              ja: '設定は自動的にローカルへ保存されます',
            })}
          </span>
          <button
            type="button"
            className="btn-velvet"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
          >
            {pick({ 'zh-TW': '完成', en: 'Done', ja: '閉じる' })}
          </button>
        </div>
      </div>
    </div>
  );
};
