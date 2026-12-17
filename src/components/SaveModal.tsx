import React, { useEffect, useRef, useState } from 'react';
import type { SaveData } from '../types/game';
import { STAGES } from '../data/stages';
import { useI18n } from '../i18n/I18nContext';
import {
  exportSaveJson,
  importSaveJson,
  mergeSaveData,
} from '../systems/saveManager';
import {
  downloadSaveFromDrive,
  requestDriveToken,
  uploadSaveToDrive,
} from '../systems/cloudSave';
import { soundEngine } from '../systems/soundEngine';

export interface SaveModalProps {
  save: SaveData;
  onUpdateSave: (nextSave: SaveData) => void;
  onUpdateClientId: (clientId: string) => void;
  onClose: () => void;
}

type SaveTab = 'overview' | 'cloud' | 'backup';

export const SaveModal: React.FC<SaveModalProps> = ({
  save,
  onUpdateSave,
  onUpdateClientId,
  onClose,
}) => {
  const { locale, pick } = useI18n();
  const [activeTab, setActiveTab] = useState<SaveTab>('overview');
  const [clientIdDraft, setClientIdDraft] = useState(save.settings.googleClientId ?? '');
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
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

  const normalStages = STAGES.filter((s) => !s.isEndless);
  const clearedCount = normalStages.filter((s) => save.stageRecords[s.id]?.cleared).length;

  const formattedUpdatedAt = save.updatedAt
    ? new Date(save.updatedAt).toLocaleString(
        locale === 'zh-TW' ? 'zh-TW' : locale === 'ja' ? 'ja-JP' : 'en-US',
      )
    : '--';

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://<your-domain>';

  const handleSaveClientId = () => {
    const trimmed = clientIdDraft.trim();
    setClientIdDraft(trimmed);
    onUpdateClientId(trimmed);
  };

  const handleConnectDrive = async () => {
    const trimmed = clientIdDraft.trim();
    if (!trimmed) {
      setFeedback({
        kind: 'error',
        text: pick({
          'zh-TW': '請先填入你的 Google OAuth Web Client ID。',
          en: 'Please enter your Google OAuth Web Client ID first.',
          ja: '先に Google OAuth Web Client ID を入力してください。',
        }),
      });
      return;
    }

    onUpdateClientId(trimmed);
    setCloudBusy(true);
    setFeedback({
      kind: 'info',
      text: pick({
        'zh-TW': '正在開啟 Google 授權視窗...',
        en: 'Opening Google sign-in authorization...',
        ja: 'Google 認証ウィンドウを開いています...',
      }),
    });

    try {
      const token = await requestDriveToken(trimmed);
      setAccessToken(token);
      setFeedback({
        kind: 'ok',
        text: pick({
          'zh-TW': 'Google Drive 已成功連線！現在可以上傳或下載合併雲端存檔。',
          en: 'Connected to Google Drive! You can now upload or download & merge your save.',
          ja: 'Google Drive に接続しました！クラウドへのアップロードやダウンロードが可能です。',
        }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFeedback({
        kind: 'error',
        text: `${pick({ 'zh-TW': '連線失敗：', en: 'Connection failed: ', ja: '接続失敗：' })}${msg}`,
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
          'zh-TW': '請先點擊「連線 Google Drive」。',
          en: 'Please connect Google Drive first.',
          ja: '先に「Google Drive に接続」を押してください。',
        }),
      });
      return;
    }
    setCloudBusy(true);
    try {
      const res = await uploadSaveToDrive(accessToken, save);
      const timeStr = new Date(res.syncedAt).toLocaleTimeString();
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
          'zh-TW': '請先點擊「連線 Google Drive」。',
          en: 'Please connect Google Drive first.',
          ja: '先に「Google Drive に接続」を押してください。',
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
                    'zh-TW': 'Google Drive 私人 AppData 同步',
                    en: 'Google Drive AppData Sync',
                    ja: 'Google Drive AppData クラウド同期',
                  })}
                </span>
                {accessToken && (
                  <span className="status-badge">
                    ✓ {pick({ 'zh-TW': '已授權', en: 'Connected', ja: '接続済み' })}
                  </span>
                )}
              </h3>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--gold)' }}>
                  {pick({
                    'zh-TW': 'Google OAuth Web Client ID（儲存於本機設定）',
                    en: 'Google OAuth Web Client ID (saved locally)',
                    ja: 'Google OAuth Web Client ID（ローカル設定に保存）',
                  })}
                </span>
                <input
                  type="text"
                  value={clientIdDraft}
                  onChange={(e) => setClientIdDraft(e.target.value)}
                  onBlur={handleSaveClientId}
                  placeholder="1234567890-xxxxxxxx.apps.googleusercontent.com"
                />
              </label>

              <div className="save-btn-row">
                <button
                  type="button"
                  className="btn-gold"
                  disabled={cloudBusy}
                  onClick={handleConnectDrive}
                >
                  🔗{' '}
                  {pick({
                    'zh-TW': accessToken ? '重新授權 Google Drive' : '連線 Google Drive',
                    en: accessToken ? 'Reconnect Google Drive' : 'Connect Google Drive',
                    ja: accessToken ? 'Google Drive に再接続' : 'Google Drive に接続',
                  })}
                </button>

                <button
                  type="button"
                  className="btn-velvet"
                  disabled={cloudBusy || !accessToken}
                  onClick={handleUploadDrive}
                >
                  ⬆ {pick({ 'zh-TW': '上傳至雲端', en: 'Upload to Cloud', ja: 'クラウドへアップロード' })}
                </button>

                <button
                  type="button"
                  className="btn-velvet"
                  disabled={cloudBusy || !accessToken}
                  onClick={handleDownloadDrive}
                >
                  ⬇{' '}
                  {pick({
                    'zh-TW': '從雲端下載並合併',
                    en: 'Download & Merge from Cloud',
                    ja: 'クラウドからダウンロード＆統合',
                  })}
                </button>
              </div>

              <button
                type="button"
                className="guide-toggle"
                onClick={() => setShowGuide((v) => !v)}
              >
                <span>{showGuide ? '▾' : '▸'}</span>
                <span>
                  {pick({
                    'zh-TW': '如何免費建立 Google OAuth Client ID？（展開設定指南）',
                    en: 'How to create a free Google OAuth Client ID? (Setup Guide)',
                    ja: '無料の Google OAuth Client ID の作成手順（ガイドを開く）',
                  })}
                </span>
              </button>

              {showGuide && (
                <ol className="guide-steps">
                  <li>
                    {pick({
                      'zh-TW': '前往 Google Cloud Console → APIs & Services → 啟用「Google Drive API」。',
                      en: 'Open Google Cloud Console → APIs & Services → Enable "Google Drive API".',
                      ja: 'Google Cloud Console → APIとサービス →「Google Drive API」を有効化します。',
                    })}
                  </li>
                  <li>
                    {pick({
                      'zh-TW': '在 OAuth 同意畫面加入權限範圍：',
                      en: 'In OAuth Consent Screen, add scope:',
                      ja: 'OAuth 同意画面で次のスコープを追加します：',
                    })}{' '}
                    <code>https://www.googleapis.com/auth/drive.appdata</code>
                  </li>
                  <li>
                    {pick({
                      'zh-TW': '在「憑證」建立「OAuth 用戶端 ID（網頁應用程式）」，並將目前網址加入已授權的 JavaScript 來源：',
                      en: 'Under Credentials, create an OAuth Client ID (Web application) and add this site origin to Authorized JavaScript origins:',
                      ja: '認証情報から「OAuth クライアント ID（ウェブアプリケーション）」を作成し、承認済みの JavaScript 生成元に次を追加します：',
                    })}{' '}
                    <code>{currentOrigin}</code>
                  </li>
                  <li>
                    {pick({
                      'zh-TW': '將產生的 Client ID 貼入上方欄位並點擊「連線 Google Drive」。存檔僅儲存在你個人雲端隱藏的 appDataFolder 中，絕不會讀取其他檔案。',
                      en: 'Paste the generated Client ID above and click "Connect Google Drive". Saves are stored privately inside your personal appDataFolder only.',
                      ja: '生成された Client ID を上に入力して接続します。データはあなた専用の隠し appDataFolder のみに保存され、他のファイルには一切アクセスしません。',
                    })}
                  </li>
                </ol>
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
            Save Schema v{save.version}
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
