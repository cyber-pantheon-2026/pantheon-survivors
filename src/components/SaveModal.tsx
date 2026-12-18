import React, { useEffect, useRef, useState } from 'react';
import type { SaveData } from '../types/game';
import { STAGES } from '../data/stages';
import { useI18n } from '../i18n/I18nContext';
import {
  countClearedStages,
  exportSaveJson,
  importSaveJson,
  mergeSaveData,
} from '../systems/saveManager';
import {
  DEFAULT_GOOGLE_CLIENT_ID,
  downloadSaveFromDrive,
  requestDriveToken,
  resolveGoogleClientId,
  revokeDriveToken,
  uploadSaveToDrive,
} from '../systems/cloudSave';
import { soundEngine } from '../systems/soundEngine';

export interface SaveModalProps {
  save: SaveData;
  accessToken: string | null;
  autoSync: boolean;
  lastSyncedAt: number | null;
  onAccessTokenChange: (token: string | null) => void;
  onToggleAutoSync: () => void;
  onSyncedAt: (timestamp: number) => void;
  onUpdateSave: (nextSave: SaveData) => void;
  onUpdateClientId: (clientId: string) => void;
  onClose: () => void;
}

type SaveTab = 'overview' | 'cloud' | 'backup';

const GoogleMarkSvg: React.FC = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    aria-hidden="true"
    style={{ flexShrink: 0, verticalAlign: 'middle' }}
  >
    <path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.48 0-.72-.06-1.41-.19-2.08H12z"
    />
    <path
      fill="#34A853"
      d="M12 22c2.7 0 4.96-.9 6.62-2.42l-3.3-2.56c-.91.61-2.08.98-3.32.98-2.56 0-4.73-1.73-5.51-4.05l-3.41 2.63C4.73 19.79 8.1 22 12 22z"
    />
    <path
      fill="#4A90E2"
      d="M6.49 13.95A5.99 5.99 0 0 1 6.18 12c0-.68.12-1.34.31-1.95L3.08 7.42A9.97 9.97 0 0 0 2 12c0 1.61.39 3.14 1.08 4.58l3.41-2.63z"
    />
    <path
      fill="#FBBC05"
      d="M12 6c1.47 0 2.79.51 3.83 1.5l2.87-2.87C16.95 2.99 14.7 2 12 2 8.1 2 4.73 4.21 3.08 7.42l3.41 2.63C7.27 7.73 9.44 6 12 6z"
    />
  </svg>
);

export const SaveModal: React.FC<SaveModalProps> = ({
  save,
  accessToken,
  autoSync,
  lastSyncedAt,
  onAccessTokenChange,
  onToggleAutoSync,
  onSyncedAt,
  onUpdateSave,
  onUpdateClientId,
  onClose,
}) => {
  const { locale, pick } = useI18n();
  const [activeTab, setActiveTab] = useState<SaveTab>('overview');
  const [clientIdDraft, setClientIdDraft] = useState(save.settings.googleClientId ?? '');
  const [cloudBusy, setCloudBusy] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'error' | 'info';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const normalStages = STAGES;
  const clearedCount = countClearedStages(save);

  const localeTag = locale === 'zh-TW' ? 'zh-TW' : locale === 'ja' ? 'ja-JP' : 'en-US';
  const formattedUpdatedAt = save.updatedAt
    ? new Date(save.updatedAt).toLocaleString(localeTag)
    : '--';
  const formattedLastSync = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString(localeTag)
    : null;

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://<your-domain>';
  const customClientId = clientIdDraft.trim();
  const effectiveClientId = resolveGoogleClientId(customClientId);
  const isUsingCustomClientId =
    customClientId.length > 0 && customClientId !== DEFAULT_GOOGLE_CLIENT_ID;

  const handleSaveClientId = () => {
    const trimmed = clientIdDraft.trim();
    setClientIdDraft(trimmed);
    onUpdateClientId(trimmed);
  };

  const handleResetDefaultClientId = () => {
    setClientIdDraft('');
    onUpdateClientId('');
    setFeedback({
      kind: 'info',
      text: pick({
        'zh-TW': '已恢復使用官方預設 Google 雲端同步設定。',
        en: 'Restored official default Google Cloud Sync client.',
        ja: '公式デフォルトの Google クラウド同期設定に戻しました。',
      }),
    });
  };

  const handleSignInGoogle = async () => {
    setCloudBusy(true);
    setFeedback({
      kind: 'info',
      text: pick({
        'zh-TW': '正在開啟 Google 登入視窗...',
        en: 'Opening Google sign-in window...',
        ja: 'Google ログインウィンドウを開いています...',
      }),
    });

    try {
      const token = await requestDriveToken(effectiveClientId, {
        prompt: accessToken ? 'select_account' : '',
      });
      onAccessTokenChange(token);
      setFeedback({
        kind: 'ok',
        text: pick({
          'zh-TW': '已使用 Google 帳號登入！現在可以一鍵同步、上傳或下載合併雲端存檔。',
          en: 'Signed in with Google! You can now sync, upload, or download & merge your cloud save.',
          ja: 'Google アカウントでログインしました！クラウド同期・アップロード・ダウンロードが可能です。',
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedback({
        kind: 'error',
        text: `${pick({ 'zh-TW': '登入失敗：', en: 'Sign-in failed: ', ja: 'ログイン失敗：' })}${msg}`,
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSignOutGoogle = async () => {
    if (!accessToken) return;
    setCloudBusy(true);
    try {
      await revokeDriveToken(accessToken);
    } finally {
      onAccessTokenChange(null);
      setCloudBusy(false);
      setFeedback({
        kind: 'info',
        text: pick({
          'zh-TW': '已登出 Google 雲端同步（本機存檔不受影響）。',
          en: 'Signed out of Google Cloud Sync (your local save is unaffected).',
          ja: 'Google クラウド同期からログアウトしました（ローカルセーブはそのまま保持されます）。',
        }),
      });
    }
  };

  const handleSmartSyncDrive = async () => {
    if (!accessToken) {
      await handleSignInGoogle();
      return;
    }
    setCloudBusy(true);
    try {
      const downloaded = await downloadSaveFromDrive(accessToken);
      const merged = downloaded.save ? mergeSaveData(save, downloaded.save) : save;
      if (downloaded.save) {
        onUpdateSave(merged);
      }
      const uploaded = await uploadSaveToDrive(accessToken, merged);
      onSyncedAt(uploaded.syncedAt);
      const timeStr = new Date(uploaded.syncedAt).toLocaleTimeString(localeTag);
      setFeedback({
        kind: 'ok',
        text: pick({
          'zh-TW': downloaded.save
            ? `智慧雙向同步完成！已合併最高進度並備份至雲端（${timeStr}）。`
            : `已建立首份 Google Drive 雲端存檔（${timeStr}）。`,
          en: downloaded.save
            ? `Smart sync complete! Merged highest progress and backed up to Drive (${timeStr}).`
            : `Created your first Google Drive cloud save (${timeStr}).`,
          ja: downloaded.save
            ? `スマート同期完了！最高進捗を統合してクラウドに保存しました（${timeStr}）。`
            : `初回の Google Drive クラウドセーブを作成しました（${timeStr}）。`,
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
        onAccessTokenChange(null);
      }
      setFeedback({
        kind: 'error',
        text: `${pick({ 'zh-TW': '同步失敗：', en: 'Sync failed: ', ja: '同期失敗：' })}${msg}`,
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleUploadDrive = async () => {
    if (!accessToken) {
      setFeedback({
        kind: 'error',
        text: pick({
          'zh-TW': '請先點擊「使用 Google 登入」。',
          en: 'Please sign in with Google first.',
          ja: '先に「Googleでログイン」を押してください。',
        }),
      });
      return;
    }
    setCloudBusy(true);
    try {
      const res = await uploadSaveToDrive(accessToken, save);
      onSyncedAt(res.syncedAt);
      const timeStr = new Date(res.syncedAt).toLocaleTimeString(localeTag);
      setFeedback({
        kind: 'ok',
        text: pick({
          'zh-TW': `雲端存檔已上傳至 Google Drive AppData（${timeStr}）。`,
          en: `Save uploaded to Google Drive AppData (${timeStr}).`,
          ja: `セーブデータを Google Drive AppData にアップロードしました（${timeStr}）。`,
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
        onAccessTokenChange(null);
      }
      setFeedback({
        kind: 'error',
        text: `${pick({ 'zh-TW': '上傳失敗：', en: 'Upload failed: ', ja: 'アップロード失敗：' })}${msg}`,
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleDownloadDrive = async () => {
    if (!accessToken) {
      setFeedback({
        kind: 'error',
        text: pick({
          'zh-TW': '請先點擊「使用 Google 登入」。',
          en: 'Please sign in with Google first.',
          ja: '先に「Googleでログイン」を押してください。',
        }),
      });
      return;
    }
    setCloudBusy(true);
    try {
      const res = await downloadSaveFromDrive(accessToken);
      if (!res.save) {
        setFeedback({
          kind: 'info',
          text: pick({
            'zh-TW': '雲端尚未找到存檔，你可以先點「上傳至雲端」建立首份雲端存檔。',
            en: 'No cloud save found yet. Click "Upload to Cloud" to create one.',
            ja: 'クラウド上にセーブが見つかりませんでした。先にアップロードして作成できます。',
          }),
        });
      } else {
        const merged = mergeSaveData(save, res.save);
        onUpdateSave(merged);
        onSyncedAt(Date.now());
        setFeedback({
          kind: 'ok',
          text: pick({
            'zh-TW': '已下載並智慧合併雲端存檔（自動保留最高進度與紀錄）！',
            en: 'Downloaded & smart-merged cloud save (preserving highest progress & records)!',
            ja: 'クラウドセーブをダウンロードし、最高記録を保持して統合しました！',
          }),
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
        onAccessTokenChange(null);
      }
      setFeedback({
        kind: 'error',
        text: `${pick({ 'zh-TW': '下載失敗：', en: 'Download failed: ', ja: 'ダウンロード失敗：' })}${msg}`,
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleExportDownload = () => {
    const json = exportSaveJson(save);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `pantheon-survivors-save-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setFeedback({
      kind: 'ok',
      text: pick({
        'zh-TW': '已匯出 JSON 存檔檔案！',
        en: 'Exported save file (.json)!',
        ja: 'JSON セーブファイルをエクスポートしました！',
      }),
    });
  };

  const handleCopyJson = async () => {
    const json = exportSaveJson(save);
    try {
      await navigator.clipboard.writeText(json);
      setFeedback({
        kind: 'ok',
        text: pick({
          'zh-TW': '存檔 JSON 已複製到剪貼簿，可在其他裝置直接貼上匯入！',
          en: 'Save JSON copied to clipboard — paste it on any device to transfer!',
          ja: 'セーブJSONをクリップボードにコピーしました！他端末に貼り付けて移行できます。',
        }),
      });
    } catch {
      setImportText(json);
      setFeedback({
        kind: 'info',
        text: pick({
          'zh-TW': '瀏覽器未允許自動複製，已將存檔內容填入下方文字框供手動複製。',
          en: 'Clipboard blocked — save JSON placed in the box below for manual copy.',
          ja: 'クリップボード権限がないため、下のテキスト欄に出力しました。手動でコピーしてください。',
        }),
      });
    }
  };

  const applyImportedJson = (raw: string) => {
    const parsed = importSaveJson(raw);
    if (!parsed.ok) {
      setFeedback({
        kind: 'error',
        text: `${pick({ 'zh-TW': '存檔格式驗證失敗：', en: 'Invalid save data: ', ja: 'セーブ検証エラー：' })}${parsed.error}`,
      });
      return;
    }
    onUpdateSave(parsed.save);
    setImportText('');
    setFeedback({
      kind: 'ok',
      text: pick({
        'zh-TW': '存檔匯入成功！金幣、天賦與關卡紀錄已立即套用。',
        en: 'Save imported successfully! Gold, talents, and stage records restored.',
        ja: 'セーブをインポートしました！ゴールド・天賦・記録が復元されました。',
      }),
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        applyImportedJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              ☁ {pick({
                'zh-TW': '存檔管理與雲端同步',
                en: 'Save Data & Cloud Sync',
                ja: 'セーブ管理・クラウド同期',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW': '本機自動存檔 · Google Drive 雲端同步 · 一鍵 JSON 跨裝置備份',
                en: 'Auto LocalStorage · Google Drive AppData Sync · 1-Click JSON Backup',
                ja: 'ローカル自動保存・Google Drive クラウド同期・1クリックJSONバックアップ',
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

        <div className="modal-body">
          <div className="save-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              className={`save-tab ${activeTab === 'overview' ? 'save-tab--active' : ''}`}
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('overview');
              }}
            >
              💾 {pick({ 'zh-TW': '本機自動存檔', en: 'LocalStorage', ja: 'ローカル保存' })}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'cloud'}
              className={`save-tab ${activeTab === 'cloud' ? 'save-tab--active' : ''}`}
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('cloud');
              }}
            >
              ☁ {pick({ 'zh-TW': 'Google Drive 雲端', en: 'Google Drive Sync', ja: 'Google Drive 同期' })}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'backup'}
              className={`save-tab ${activeTab === 'backup' ? 'save-tab--active' : ''}`}
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('backup');
              }}
            >
              📋 {pick({ 'zh-TW': '一鍵 JSON 備份', en: '1-Click JSON Backup', ja: 'JSONバックアップ' })}
            </button>
          </div>

          {feedback && (
            <div className={`feedback-banner feedback-banner--${feedback.kind}`}>
              {feedback.text}
            </div>
          )}

          {activeTab === 'overview' && (
            <div className="save-box">
              <h3 className="save-box__title">
                <span>
                  {pick({
                    'zh-TW': '瀏覽器本機存檔狀態',
                    en: 'Browser LocalStorage Status',
                    ja: 'ブラウザ・ローカル保存状態',
                  })}
                </span>
                <span className="status-badge">
                  ● {pick({ 'zh-TW': '自動存檔運作中', en: 'Auto-Save Active', ja: '自動保存ON' })}
                </span>
              </h3>

              <div className="save-status-grid">
                <div className="save-stat">
                  <div className="save-stat__label">
                    {pick({ 'zh-TW': '持有金幣', en: 'Current Gold', ja: '所持ゴールド' })}
                  </div>
                  <div className="save-stat__val">🪙 {save.gold.toLocaleString()}</div>
                </div>
                <div className="save-stat">
                  <div className="save-stat__label">
                    {pick({ 'zh-TW': '累計出擊', en: 'Total Runs', ja: '総出撃数' })}
                  </div>
                  <div className="save-stat__val">{save.totalRuns.toLocaleString()}</div>
                </div>
                <div className="save-stat">
                  <div className="save-stat__label">
                    {pick({ 'zh-TW': '已通關關卡', en: 'Stages Cleared', ja: 'クリアステージ' })}
                  </div>
                  <div className="save-stat__val">
                    {clearedCount} / {normalStages.length}
                  </div>
                </div>
                <div className="save-stat">
                  <div className="save-stat__label">
                    {pick({ 'zh-TW': '最後儲存時間', en: 'Last Saved', ja: '最終保存日時' })}
                  </div>
                  <div className="save-stat__val" style={{ fontSize: '0.8rem' }}>
                    {formattedUpdatedAt}
                  </div>
                </div>
              </div>

              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--parchment-muted)' }}>
                {pick({
                  'zh-TW':
                    '每次結束戰鬥、購買/重置天賦或調整設定都會即時寫入本機瀏覽器。若要跨電腦/手機同步，建議使用 Google Drive 雲端或一鍵 JSON 備份。',
                  en: 'Progress auto-saves locally after every run, talent purchase, and setting change. Use Google Drive Sync or 1-Click JSON Backup to transfer across devices.',
                  ja: '戦闘終了・天賦強化・設定変更のたびに自動でブラウザに保存されます。別端末へ移行する場合は Google Drive 同期または JSON バックアップをご利用ください。',
                })}
              </p>
            </div>
          )}

          {activeTab === 'cloud' && (
            <div className="save-box">
              <h3 className="save-box__title">
                <span>
                  {pick({
                    'zh-TW': 'Google Drive 私人雲端同步',
                    en: 'Google Drive Cloud Sync',
                    ja: 'Google Drive クラウド同期',
                  })}
                </span>
                {accessToken ? (
                  <span className="status-badge">
                    ✓{' '}
                    {pick({
                      'zh-TW': formattedLastSync ? `已連線 · ${formattedLastSync}` : '已登入',
                      en: formattedLastSync ? `Connected · ${formattedLastSync}` : 'Signed In',
                      ja: formattedLastSync ? `接続済み · ${formattedLastSync}` : 'ログイン済み',
                    })}
                  </span>
                ) : (
                  <span className="status-badge" style={{ opacity: 0.85 }}>
                    {pick({ 'zh-TW': '一鍵登入即用', en: '1-Click Ready', ja: '1クリック対応' })}
                  </span>
                )}
              </h3>

              <p style={{ margin: 0, fontSize: '0.83rem', color: 'var(--parchment-muted)', lineHeight: 1.55 }}>
                {pick({
                  'zh-TW':
                    '存檔僅私密儲存在你個人 Google Drive 隱藏的應用程式資料夾（drive.appdata / pantheon-survivors-save.json），本遊戲完全無法存取你的其他雲端檔案。',
                  en: 'Saves are stored privately inside your personal hidden Google Drive AppData folder (pantheon-survivors-save.json). This game never accesses any other files on your Drive.',
                  ja: 'セーブはあなた専用の隠し Google Drive AppData フォルダ（pantheon-survivors-save.json）のみに保存され、他のファイルには一切アクセスしません。',
                })}
              </p>

              {!accessToken ? (
                <div className="save-btn-row" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn-gold"
                    disabled={cloudBusy}
                    onClick={() => {
                      soundEngine.playUiClick();
                      void handleSignInGoogle();
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                  >
                    <GoogleMarkSvg />
                    <span>
                      {pick({
                        'zh-TW': '使用 Google 登入',
                        en: 'Sign in with Google',
                        ja: 'Googleでログイン',
                      })}
                    </span>
                  </button>
                </div>
              ) : (
                <>
                  <div className="save-btn-row" style={{ marginTop: 4 }}>
                    <button
                      type="button"
                      className="btn-gold"
                      disabled={cloudBusy}
                      onClick={() => {
                        soundEngine.playUiClick();
                        void handleSmartSyncDrive();
                      }}
                    >
                      🔄{' '}
                      {pick({
                        'zh-TW': '智慧同步（合併並上傳）',
                        en: 'Smart Sync (Merge & Upload)',
                        ja: 'スマート同期（統合＆保存）',
                      })}
                    </button>

                    <button
                      type="button"
                      className="btn-velvet"
                      disabled={cloudBusy}
                      onClick={() => {
                        soundEngine.playUiClick();
                        void handleUploadDrive();
                      }}
                    >
                      ⬆ {pick({ 'zh-TW': '上傳至雲端', en: 'Upload to Cloud', ja: 'クラウドへアップロード' })}
                    </button>

                    <button
                      type="button"
                      className="btn-velvet"
                      disabled={cloudBusy}
                      onClick={() => {
                        soundEngine.playUiClick();
                        void handleDownloadDrive();
                      }}
                    >
                      ⬇{' '}
                      {pick({
                        'zh-TW': '下載並合併',
                        en: 'Download & Merge',
                        ja: 'ダウンロード＆統合',
                      })}
                    </button>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      paddingTop: 4,
                    }}
                  >
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 8,
                        fontSize: '0.82rem',
                        color: 'var(--parchment)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={autoSync}
                        onChange={() => {
                          soundEngine.playUiClick();
                          onToggleAutoSync();
                        }}
                      />
                      <span>
                        {pick({
                          'zh-TW': '每場戰鬥結束後自動上傳同步',
                          en: 'Auto-upload save after each run',
                          ja: '毎プレイ終了後に自動でクラウド保存',
                        })}
                      </span>
                    </label>

                    <div style={{ display: 'inline-flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn-velvet"
                        disabled={cloudBusy}
                        onClick={() => {
                          soundEngine.playUiClick();
                          void handleSignInGoogle();
                        }}
                        style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                      >
                        {pick({ 'zh-TW': '切換帳號', en: 'Switch Account', ja: 'アカウント切替' })}
                      </button>
                      <button
                        type="button"
                        className="btn-velvet"
                        disabled={cloudBusy}
                        onClick={() => {
                          soundEngine.playUiClick();
                          void handleSignOutGoogle();
                        }}
                        style={{ fontSize: '0.78rem', padding: '5px 10px' }}
                      >
                        {pick({ 'zh-TW': '登出', en: 'Sign Out', ja: 'ログアウト' })}
                      </button>
                    </div>
                  </div>
                </>
              )}

              <button
                type="button"
                className="guide-toggle"
                onClick={() => setShowAdvanced((v) => !v)}
              >
                <span>{showAdvanced ? '▾' : '▸'}</span>
                <span>
                  {pick({
                    'zh-TW': isUsingCustomClientId
                      ? '進階設定：使用自訂 OAuth Client ID（已覆寫）'
                      : '進階設定：自訂 OAuth Client ID（一般玩家無需填寫）',
                    en: isUsingCustomClientId
                      ? 'Advanced: Custom OAuth Client ID (Override Active)'
                      : 'Advanced: Custom OAuth Client ID (Optional / Self-Hosting)',
                    ja: isUsingCustomClientId
                      ? '詳細設定：カスタム OAuth Client ID（上書き中）'
                      : '詳細設定：カスタム OAuth Client ID（通常は設定不要）',
                  })}
                </span>
              </button>

              {showAdvanced && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 4 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.8rem' }}>
                    <span style={{ color: 'var(--gold)' }}>
                      {pick({
                        'zh-TW': '自訂 Google OAuth Web Client ID（留空則使用官方預設）',
                        en: 'Custom Google OAuth Web Client ID (leave blank for official default)',
                        ja: 'カスタム Google OAuth Web Client ID（空欄時は公式デフォルトを使用）',
                      })}
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        type="text"
                        value={clientIdDraft}
                        onChange={(e) => setClientIdDraft(e.target.value)}
                        onBlur={handleSaveClientId}
                        placeholder={DEFAULT_GOOGLE_CLIENT_ID}
                        style={{ flex: 1 }}
                      />
                      {isUsingCustomClientId && (
                        <button
                          type="button"
                          className="btn-velvet"
                          onClick={handleResetDefaultClientId}
                          style={{ whiteSpace: 'nowrap', fontSize: '0.78rem' }}
                        >
                          {pick({ 'zh-TW': '恢復預設', en: 'Reset Default', ja: 'デフォルトに戻す' })}
                        </button>
                      )}
                    </div>
                  </label>

                  <ol className="guide-steps">
                    <li>
                      {pick({
                        'zh-TW': '一般玩家直接點擊上方「使用 Google 登入」即可，無需手動設定。',
                        en: 'Regular players can simply click "Sign in with Google" above — no manual setup needed.',
                        ja: '通常は上の「Googleでログイン」を押すだけで利用でき、手動設定は不要です。',
                      })}
                    </li>
                    <li>
                      {pick({
                        'zh-TW': '若為自行架設站點，請在 Google Cloud Console 啟用 Google Drive API，加入權限：',
                        en: 'For self-hosted mirrors, enable Google Drive API in Google Cloud Console with scope:',
                        ja: 'セルフホスト時は Google Cloud Console で Google Drive API を有効化し、次のスコープを追加：',
                      })}{' '}
                      <code>https://www.googleapis.com/auth/drive.appdata</code>
                    </li>
                    <li>
                      {pick({
                        'zh-TW': '將目前網域加入 OAuth 網頁用戶端的已授權 JavaScript 來源：',
                        en: 'Add this site origin to your OAuth Web Client Authorized JavaScript origins:',
                        ja: '承認済み JavaScript 生成元に現在のオリジンを追加します：',
                      })}{' '}
                      <code>{currentOrigin}</code>
                    </li>
                  </ol>
                </div>
              )}
            </div>
          )}

          {activeTab === 'backup' && (
            <div className="save-box">
              <h3 className="save-box__title">
                <span>
                  {pick({
                    'zh-TW': '免設定・一鍵 JSON 跨裝置備份與還原',
                    en: 'Zero-Setup 1-Click JSON Export & Import',
                    ja: '設定不要・1クリック JSON エクスポート＆インポート',
                  })}
                </span>
              </h3>

              <div className="save-btn-row">
                <button
                  type="button"
                  className="btn-gold"
                  onClick={() => {
                    soundEngine.playUiClick();
                    handleExportDownload();
                  }}
                >
                  ⬇ {pick({ 'zh-TW': '匯出存檔 (.json)', en: 'Export Save (.json)', ja: 'セーブを書き出す (.json)' })}
                </button>

                <button
                  type="button"
                  className="btn-velvet"
                  onClick={() => {
                    soundEngine.playUiClick();
                    handleCopyJson();
                  }}
                >
                  📋 {pick({ 'zh-TW': '複製存檔 JSON', en: 'Copy Save JSON', ja: 'セーブJSONをコピー' })}
                </button>

                <button
                  type="button"
                  className="btn-velvet"
                  onClick={() => {
                    soundEngine.playUiClick();
                    fileInputRef.current?.click();
                  }}
                >
                  📂 {pick({ 'zh-TW': '從檔案匯入 (.json)', en: 'Import File (.json)', ja: 'ファイルから読込 (.json)' })}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="file-input-hidden"
                  onChange={handleFileChange}
                />
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--parchment-muted)' }}>
                  {pick({
                    'zh-TW': '或直接貼上存檔 JSON 文字並套用：',
                    en: 'Or paste exported Save JSON below to restore:',
                    ja: 'またはエクスポートした JSON を下に貼り付けて復元：',
                  })}
                </span>
                <textarea
                  rows={5}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='{"version": 1, "gold": ...}'
                />
              </label>

              <div className="save-btn-row">
                <button
                  type="button"
                  className="btn-gold"
                  disabled={!importText.trim()}
                  onClick={() => {
                    soundEngine.playUiClick();
                    applyImportedJson(importText);
                  }}
                >
                  ✓ {pick({ 'zh-TW': '驗證並匯入 JSON', en: 'Validate & Import JSON', ja: '検証してインポート' })}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <span style={{ fontSize: '0.78rem', color: 'var(--parchment-dim)' }}>
            {pick({
              'zh-TW': `存檔版本 v${save.version}`,
              en: `Save Schema v${save.version}`,
              ja: `セーブ形式 v${save.version}`,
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
            {pick({ 'zh-TW': '關閉', en: 'Close', ja: '閉じる' })}
          </button>
        </div>
      </div>
    </div>
  );
};
