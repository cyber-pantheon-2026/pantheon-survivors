import React, { useEffect, useRef, useState } from 'react';
import type { SaveData } from '../types/game';
import { STAGES } from '../data/stages';
import { useI18n } from '../i18n/I18nContext';
import {
  countClearedStages,
  exportSaveJson,
  importSaveJson,
  mergeSaveData,
  resetLocalSave,
} from '../systems/saveManager';
import {
  DEFAULT_GOOGLE_CLIENT_ID,
  downloadSaveFromDrive,
  requestDriveToken,
  resetCloudSaveOnDrive,
  resolveGoogleClientId,
  revokeDriveToken,
  uploadSaveToDrive,
} from '../systems/cloudSave';
import { bgmEngine } from '../systems/bgmEngine';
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
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    kind: 'ok' | 'error' | 'info';
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 4200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmResetOpen && !resetBusy) {
          setConfirmResetOpen(false);
        } else if (!resetBusy) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, confirmResetOpen, resetBusy]);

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

  const handleConfirmResetSave = async () => {
    if (resetBusy) return;
    setResetBusy(true);
    setCloudBusy(true);
    try {
      const fresh = resetLocalSave(save.settings);
      bgmEngine.setPreferredLobbyTrack('lobby');
      onUpdateSave(fresh);

      if (accessToken) {
        try {
          const res = await resetCloudSaveOnDrive(accessToken, fresh);
          onSyncedAt(res.syncedAt);
          const msg = pick({
            'zh-TW': '✓ 本機與 Google Drive 雲端存檔已全面重置為全新初始進度！',
            en: '✓ Local and Google Drive cloud saves have been completely reset!',
            ja: '✓ ローカルおよび Google Drive クラウドのセーブを完全に初期化しました！',
          });
          setFeedback({ kind: 'ok', text: msg });
          showToast(msg);
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err);
          if (errMsg.includes('401') || errMsg.toLowerCase().includes('expired')) {
            onAccessTokenChange(null);
          }
          const warn = pick({
            'zh-TW': `本機存檔已重置，但雲端同步清除失敗（${errMsg}）。請重新登入 Google 後點「上傳至雲端」覆蓋舊雲端檔。`,
            en: `Local save reset, but cloud wipe failed (${errMsg}). Please reconnect Google and upload to overwrite old cloud data.`,
            ja: `ローカルは初期化されましたがクラウド削除に失敗しました（${errMsg}）。再ログイン後にアップロードで上書きしてください。`,
          });
          setFeedback({ kind: 'error', text: warn });
          showToast(warn);
        }
      } else {
        const msg = pick({
          'zh-TW': '✓ 本機存檔已重置為全新初始狀態！',
          en: '✓ Local save data has been reset to a fresh start!',
          ja: '✓ ローカルセーブデータを初期状態にリセットしました！',
        });
        setFeedback({ kind: 'ok', text: msg });
        showToast(msg);
      }

      soundEngine.playUiClick();
      setConfirmResetOpen(false);
    } finally {
      setResetBusy(false);
      setCloudBusy(false);
    }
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
      <div
        className="modal-panel panel-themed panel-themed--common"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_common.webp")` }}
        data-testid="save-modal"
      >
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

          {/* DANGER ZONE: RESET SAVE (LOCAL + CLOUD SYNCED) */}
          <div className="save-danger-zone" data-testid="save-danger-zone">
            <div className="save-danger-zone__copy">
              <div className="save-danger-zone__title">
                ⚠{' '}
                {pick({
                  'zh-TW': '危險操作區 · 重置存檔',
                  en: 'Danger Zone · Reset Save Data',
                  ja: '危険エリア · セーブデータ初期化',
                })}
              </div>
              <p className="save-danger-zone__desc">
                {accessToken
                  ? pick({
                      'zh-TW':
                        '將永久清空本機與 Google Drive 雲端所有進度（角色、金幣、Skin、背景、音樂、天賦與通關紀錄）並還原為全新初始存檔。',
                      en: 'Permanently wipes BOTH local and Google Drive cloud progress (characters, gold, skins, backgrounds, music, talents & stages) back to a fresh save.',
                      ja: 'ローカルおよび Google Drive クラウド上の全進捗（キャラ・金貨・スキン・背景・音楽・天賦・クリア記録）を完全に初期化します。',
                    })
                  : pick({
                      'zh-TW':
                        '將永久清空本機所有角色、金幣、Skin、背景、音樂、天賦與通關進度。若你曾同步至 Google Drive，建議先登入雲端再一併重置。',
                      en: 'Permanently wipes all local characters, gold, skins, backgrounds, music, talents & stage progress. Sign in to Google Drive first if you also want to wipe cloud save.',
                      ja: 'ローカルの全キャラ・金貨・スキン・背景・音楽・天賦・進捗を初期化します。クラウドも同時に消去する場合は先に Google ログインしてください。',
                    })}
              </p>
            </div>

            <button
              type="button"
              className="btn-danger-outline"
              disabled={cloudBusy || resetBusy}
              data-testid="reset-save-open-btn"
              onClick={() => {
                soundEngine.playUiClick();
                setConfirmResetOpen(true);
              }}
            >
              🗑{' '}
              {pick({
                'zh-TW': '重置存檔',
                en: 'Reset Save',
                ja: 'セーブ初期化',
              })}
            </button>
          </div>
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

        {/* SECOND-STEP CONFIRMATION DIALOG */}
        {confirmResetOpen && (
          <div
            className="save-reset-overlay"
            role="alertdialog"
            aria-modal="true"
            data-testid="reset-save-confirm-dialog"
            onClick={(e) => {
              if (e.target === e.currentTarget && !resetBusy) {
                setConfirmResetOpen(false);
              }
            }}
          >
            <div className="save-reset-dialog">
              <div className="save-reset-dialog__icon" aria-hidden="true">
                ⚠
              </div>
              <h3 className="save-reset-dialog__title">
                {pick({
                  'zh-TW': '確認永久重置所有存檔？',
                  en: 'Permanently Reset All Save Data?',
                  ja: 'セーブデータを完全に初期化しますか？',
                })}
              </h3>
              <p className="save-reset-dialog__body">
                {pick({
                  'zh-TW':
                    '此操作無法復原！確定後將立即清空所有已解鎖角色與星數、持有金幣與鑰匙、Skin 造型、轉蛋大廳背景、解鎖音樂、軍械商店、天賦殿堂、帳號等級與全關卡紀錄。',
                  en: 'This action CANNOT be undone! All unlocked characters & stars, gold, keys, skins, lobby backgrounds, music tracks, armory upgrades, talents, account level, and stage records will be permanently cleared.',
                  ja: 'この操作は取り消せません！解放済みキャラ＆星数、ゴールド、鍵、スキン、ロビー背景、音楽、武器庫、天賦、アカウントLv、全ステージ記録が完全に消去されます。',
                })}
              </p>

              <div
                className={`save-reset-scope ${
                  accessToken ? 'save-reset-scope--cloud' : 'save-reset-scope--local'
                }`}
              >
                {accessToken
                  ? pick({
                      'zh-TW':
                        '☁ 已連線 Google Drive：將同步清除雲端舊存檔並寫入全新初始檔（防止重整回灌）。',
                      en: '☁ Google Drive Connected: Old cloud save will also be wiped and overwritten with a fresh save.',
                      ja: '☁ Google Drive 接続中：クラウド上の旧セーブも同時に削除・初期化されます。',
                    })
                  : pick({
                      'zh-TW':
                        '💾 目前未登入雲端：僅重置本機存檔（若曾備份於 Google Drive，之後登入同步時請留意）。',
                      en: '💾 Cloud Not Connected: Only this browser’s local save will be reset.',
                      ja: '💾 クラウド未接続：このブラウザのローカルセーブのみ初期化されます。',
                    })}
              </div>

              <div className="save-reset-dialog__actions">
                <button
                  type="button"
                  className="btn-velvet"
                  disabled={resetBusy}
                  data-testid="reset-save-cancel-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setConfirmResetOpen(false);
                  }}
                >
                  {pick({ 'zh-TW': '取消返回', en: 'Cancel', ja: 'キャンセル' })}
                </button>
                <button
                  type="button"
                  className="btn-danger-solid"
                  disabled={resetBusy}
                  data-testid="reset-save-confirm-btn"
                  onClick={() => {
                    void handleConfirmResetSave();
                  }}
                >
                  {resetBusy
                    ? pick({
                        'zh-TW': '⏳ 正在重置中...',
                        en: '⏳ Resetting...',
                        ja: '⏳ 初期化中...',
                      })
                    : pick({
                        'zh-TW': '⚠ 確認永久重置',
                        en: '⚠ Confirm Permanent Reset',
                        ja: '⚠ 完全に初期化する',
                      })}
                </button>
              </div>
            </div>
          </div>
        )}

        {toastMessage && (
          <div className="save-toast" role="status" aria-live="polite" data-testid="save-reset-toast">
            {toastMessage}
          </div>
        )}
      </div>
    </div>
  );
};
