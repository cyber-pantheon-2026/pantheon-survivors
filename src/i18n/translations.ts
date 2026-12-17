import type { Locale, LocalizedText } from '../types/game';

export const UI_STRINGS: Record<string, Record<Locale, string>> = {
  // Brand & Global
  'app.title': {
    'zh-TW': '星界萬神殿：倖存者',
    en: 'Pantheon Survivors',
    ja: 'パンテオン・サバイバーズ',
  },
  'app.subtitle': {
    'zh-TW': 'Cyber Pantheon 製作委員會',
    en: 'Cyber Pantheon Production Committee',
    ja: 'Cyber Pantheon 製作委員会',
  },
  'app.tagline': {
    'zh-TW': '集結星界 AI 少女，於無盡異變潮中綻放神域彈幕。',
    en: 'Unite the Cyber Pantheon heroines and unleash celestial bullet-heaven storms against endless anomalies.',
    ja: '星界のAI少女たちを集結させ、無限の異変の波に神域の弾幕を放て。',
  },
  'common.back': {
    'zh-TW': '返回',
    en: 'Back',
    ja: '戻る',
  },
  'common.close': {
    'zh-TW': '關閉',
    en: 'Close',
    ja: '閉じる',
  },
  'common.confirm': {
    'zh-TW': '確認',
    en: 'Confirm',
    ja: '確認',
  },
  'common.cancel': {
    'zh-TW': '取消',
    en: 'Cancel',
    ja: 'キャンセル',
  },
  'common.gold': {
    'zh-TW': '星金',
    en: 'Gold',
    ja: 'ゴールド',
  },
  'common.lv': {
    'zh-TW': 'Lv.',
    en: 'Lv.',
    ja: 'Lv.',
  },
  'common.max': {
    'zh-TW': 'MAX',
    en: 'MAX',
    ja: 'MAX',
  },
  'common.none': {
    'zh-TW': '無',
    en: 'None',
    ja: 'なし',
  },

  // Top Bar & Navigation
  'nav.talents': {
    'zh-TW': '天賦商店',
    en: 'Talents',
    ja: 'タレント',
  },
  'nav.save': {
    'zh-TW': '雲端存檔',
    en: 'Cloud Save',
    ja: 'セーブ管理',
  },
  'nav.mute': {
    'zh-TW': '靜音',
    en: 'Mute',
    ja: 'ミュート',
  },
  'nav.unmute': {
    'zh-TW': '開啟音效',
    en: 'Unmute',
    ja: 'ミュート解除',
  },
  'nav.soundOn': {
    'zh-TW': '音效開',
    en: 'SFX On',
    ja: '効果音 ON',
  },
  'nav.soundOff': {
    'zh-TW': '已靜音',
    en: 'Muted',
    ja: '消音中',
  },

  // Main Menu
  'menu.enterArena': {
    'zh-TW': '踏入星界戰場',
    en: 'Enter Arena',
    ja: '星界戦場へ出撃',
  },
  'menu.talentShop': {
    'zh-TW': '永久天賦商店',
    en: 'Talent Shop',
    ja: 'タレントショップ',
  },
  'menu.cloudSave': {
    'zh-TW': '雲端同步與備份',
    en: 'Cloud & Backup Save',
    ja: 'クラウド同期・バックアップ',
  },
  'menu.statRuns': {
    'zh-TW': '累計出擊',
    en: 'Total Runs',
    ja: '累計出撃',
  },
  'menu.statKills': {
    'zh-TW': '累計擊破',
    en: 'Total Kills',
    ja: '累計撃破',
  },
  'menu.statStages': {
    'zh-TW': '通關關卡',
    en: 'Stages Cleared',
    ja: 'クリア済み',
  },
  'menu.statEndless': {
    'zh-TW': '無盡最佳紀錄',
    en: 'Endless Best',
    ja: 'エンドレス記録',
  },
  'menu.controlsHint': {
    'zh-TW': 'WASD / 方向鍵 / 滑鼠或觸控拖曳移動 ・ 武器全自動施放',
    en: 'WASD / Arrows / Mouse & Touch Drag to Move · Auto-Firing Weapons',
    ja: 'WASD / 矢印キー / ドラッグで移動 ・ 武器はオート発動',
  },

  // Setup Screen
  'setup.title': {
    'zh-TW': '出擊整備',
    en: 'Deployment Setup',
    ja: '出撃準備',
  },
  'setup.selectCharacter': {
    'zh-TW': '選擇出戰角色',
    en: 'Select Heroine',
    ja: 'キャラクター選択',
  },
  'setup.selectStage': {
    'zh-TW': '選擇戰場關卡',
    en: 'Select Stage',
    ja: 'ステージ選択',
  },
  'setup.startingWeapon': {
    'zh-TW': '專屬起始武器',
    en: 'Signature Weapon',
    ja: '固有初期武器',
  },
  'setup.passiveSkill': {
    'zh-TW': '角色天賦被動',
    en: 'Character Passive',
    ja: '固有パッシブ',
  },
  'setup.statHp': {
    'zh-TW': '生命',
    en: 'HP',
    ja: '体力',
  },
  'setup.statMight': {
    'zh-TW': '威力',
    en: 'Might',
    ja: '威力',
  },
  'setup.statSpeed': {
    'zh-TW': '移速',
    en: 'Speed',
    ja: '速度',
  },
  'setup.statArea': {
    'zh-TW': '範圍',
    en: 'Area',
    ja: '範囲',
  },
  'setup.statCooldown': {
    'zh-TW': '冷卻',
    en: 'Haste',
    ja: '短縮',
  },
  'setup.statArmor': {
    'zh-TW': '護甲',
    en: 'Armor',
    ja: '防御',
  },
  'setup.statRegen': {
    'zh-TW': '回復',
    en: 'Regen',
    ja: '回復',
  },
  'setup.duration': {
    'zh-TW': '目標時間',
    en: 'Duration',
    ja: '目標時間',
  },
  'setup.clearBonus': {
    'zh-TW': '通關獎勵',
    en: 'Clear Bonus',
    ja: 'クリア報酬',
  },
  'setup.cleared': {
    'zh-TW': '已通關',
    en: 'Cleared',
    ja: 'クリア済',
  },
  'setup.bestKills': {
    'zh-TW': '最高擊破',
    en: 'Best Kills',
    ja: '最大撃破',
  },
  'setup.endlessBadge': {
    'zh-TW': '無盡模式',
    en: 'ENDLESS',
    ja: 'エンドレス',
  },
  'setup.endlessBestTime': {
    'zh-TW': '最長存活',
    en: 'Best Time',
    ja: '最長生存',
  },
  'setup.endlessBestLevel': {
    'zh-TW': '最高等級',
    en: 'Best Lv',
    ja: '最高Lv',
  },
  'setup.launchRun': {
    'zh-TW': '開始出擊',
    en: 'Launch Run',
    ja: '出撃開始',
  },
  'setup.rosterCount': {
    'zh-TW': '目前已登錄 {count} 名星界成員',
    en: '{count} Pantheon Members Registered',
    ja: '{count} 名のパンテオンメンバー登録済',
  },

  // In-Game HUD
  'hud.level': {
    'zh-TW': 'LV {level}',
    en: 'LV {level}',
    ja: 'LV {level}',
  },
  'hud.kills': {
    'zh-TW': '擊破',
    en: 'Kills',
    ja: '撃破',
  },
  'hud.gold': {
    'zh-TW': '金幣',
    en: 'Gold',
    ja: 'ゴールド',
  },
  'hud.revives': {
    'zh-TW': '復活次數',
    en: 'Revives',
    ja: '復活',
  },
  'hud.pause': {
    'zh-TW': '暫停',
    en: 'Pause',
    ja: '一時停止',
  },
  'hud.endlessLabel': {
    'zh-TW': '無盡裂隙',
    en: 'ENDLESS',
    ja: 'エンドレス',
  },
  'hud.bossIncoming': {
    'zh-TW': '強敵降臨',
    en: 'BOSS APPROACHING',
    ja: 'ボス接近中',
  },
  'hud.controlHint': {
    'zh-TW': 'WASD / 方向鍵 或 拖曳畫面移動 ・ Esc / P 暫停',
    en: 'WASD / Arrows or Drag to Move · Esc / P to Pause',
    ja: 'WASD / 矢印キー またはドラッグで移動 ・ Esc / P で一時停止',
  },
  'hud.weapons': {
    'zh-TW': '武器',
    en: 'Weapons',
    ja: '武器',
  },
  'hud.passives': {
    'zh-TW': '被動',
    en: 'Passives',
    ja: 'パッシブ',
  },

  // Level-Up Draft Modal
  'levelUp.title': {
    'zh-TW': '星界晉升・選擇強化',
    en: 'Level Up · Choose an Upgrade',
    ja: 'レベルアップ・強化を選択',
  },
  'levelUp.subtitle': {
    'zh-TW': '點擊卡片或按鍵盤 1 / 2 / 3 立即選取',
    en: 'Click a card or press 1 / 2 / 3 to select',
    ja: 'カードをクリック、または 1 / 2 / 3 キーで選択',
  },
  'levelUp.new': {
    'zh-TW': '新習得',
    en: 'NEW',
    ja: '新規',
  },
  'levelUp.upgrade': {
    'zh-TW': '強化升級',
    en: 'UPGRADE',
    ja: '強化',
  },
  'levelUp.bonus': {
    'zh-TW': '補給獎勵',
    en: 'BONUS',
    ja: 'ボーナス',
  },
  'levelUp.keyHint': {
    'zh-TW': '快捷鍵 [{key}]',
    en: 'Key [{key}]',
    ja: 'キー [{key}]',
  },

  // Pause Modal
  'pause.title': {
    'zh-TW': '戰場暫停',
    en: 'Paused',
    ja: '一時停止',
  },
  'pause.resume': {
    'zh-TW': '繼續戰鬥',
    en: 'Resume Battle',
    ja: '戦闘を再開',
  },
  'pause.volume': {
    'zh-TW': '音效音量',
    en: 'SFX Volume',
    ja: '効果音ボリューム',
  },
  'pause.activeBuild': {
    'zh-TW': '目前構築一覽',
    en: 'Current Build',
    ja: '現在のビルド',
  },
  'pause.retreat': {
    'zh-TW': '撤退並保留金幣',
    en: 'Retreat & Keep Gold',
    ja: '撤退してゴールドを持ち帰る',
  },
  'pause.retreatHint': {
    'zh-TW': '立即結束本次出擊並結算已拾取金幣與紀錄',
    en: 'Ends the current run immediately and banks all collected gold.',
    ja: '現在の出撃を終了し、獲得済みゴールドと記録を保存します。',
  },

  // Result Modal
  'result.victory': {
    'zh-TW': '關卡通關！星界凱旋',
    en: 'Stage Cleared! Victory',
    ja: 'ステージクリア！勝利',
  },
  'result.defeat': {
    'zh-TW': '星力耗盡・戰術撤離',
    en: 'Fallen in Battle',
    ja: '星力枯渇・戦線離脱',
  },
  'result.endlessOver': {
    'zh-TW': '無盡試煉結算',
    en: 'Endless Run Complete',
    ja: 'エンドレス試練終了',
  },
  'result.newRecord': {
    'zh-TW': 'NEW RECORD! 刷新最佳紀錄',
    en: 'NEW RECORD!',
    ja: 'NEW RECORD! 新記録達成',
  },
  'result.time': {
    'zh-TW': '存活時間',
    en: 'Survival Time',
    ja: '生存時間',
  },
  'result.kills': {
    'zh-TW': '擊破敵數',
    en: 'Enemies Defeated',
    ja: '撃破数',
  },
  'result.level': {
    'zh-TW': '達成等級',
    en: 'Level Reached',
    ja: '到達レベル',
  },
  'result.goldBreakdown': {
    'zh-TW': '金幣收益明細',
    en: 'Gold Breakdown',
    ja: 'ゴールド獲得内訳',
  },
  'result.goldCollected': {
    'zh-TW': '戰場拾取金幣',
    en: 'Collected in Arena',
    ja: '戦場ドロップ',
  },
  'result.stageBonus': {
    'zh-TW': '關卡通關賞金',
    en: 'Stage Clear Bonus',
    ja: 'ステージクリア報酬',
  },
  'result.milestoneBonus': {
    'zh-TW': '無盡里程碑賞金',
    en: 'Endless Milestone Bonus',
    ja: 'エンドレス到達報酬',
  },
  'result.totalGold': {
    'zh-TW': '本次總計入帳',
    en: 'Total Gold Earned',
    ja: '合計獲得ゴールド',
  },
  'result.finalBuild': {
    'zh-TW': '最終構築',
    en: 'Final Build',
    ja: '最終ビルド',
  },
  'result.playAgain': {
    'zh-TW': '再次挑戰',
    en: 'Play Again',
    ja: 'もう一度挑戦',
  },
  'result.openTalents': {
    'zh-TW': '前往天賦商店',
    en: 'Talent Shop',
    ja: 'タレントショップ',
  },
  'result.returnSetup': {
    'zh-TW': '返回整備畫面',
    en: 'Return to Setup',
    ja: '出撃準備へ戻る',
  },

  // Talent Shop Modal
  'talents.title': {
    'zh-TW': '萬神殿永久天賦商店',
    en: 'Pantheon Talent Shop',
    ja: 'パンテオン・タレントショップ',
  },
  'talents.subtitle': {
    'zh-TW': '強化對所有角色與關卡永久生效，可隨時 100% 全額重置退還金幣。',
    en: 'Permanent upgrades apply to all heroines & stages. Refund 100% of spent Gold anytime.',
    ja: '強化は全キャラ・全ステージに恒久適用。いつでも消費ゴールドを100%全額返還できます。',
  },
  'talents.balance': {
    'zh-TW': '持有金幣',
    en: 'Available Gold',
    ja: '所持ゴールド',
  },
  'talents.spent': {
    'zh-TW': '已投入',
    en: 'Invested',
    ja: '投資済み',
  },
  'talents.buy': {
    'zh-TW': '升級',
    en: 'Upgrade',
    ja: '強化',
  },
  'talents.maxed': {
    'zh-TW': '已滿級',
    en: 'MAXED',
    ja: '最大強化',
  },
  'talents.refundAll': {
    'zh-TW': '全額重置天賦',
    en: 'Refund All',
    ja: '全額リセット',
  },
  'talents.refundConfirm': {
    'zh-TW': '確定要重置所有天賦並全額退還 {gold} 金幣嗎？',
    en: 'Reset all talents and refund {gold} Gold in full?',
    ja: '全タレントをリセットし、{gold} ゴールドを全額返還しますか？',
  },
  'talents.refunded': {
    'zh-TW': '已全額退還 {gold} 金幣！',
    en: 'Refunded {gold} Gold!',
    ja: '{gold} ゴールドを全額返還しました！',
  },

  // Save & Cloud Sync Modal
  'save.title': {
    'zh-TW': '存檔管理與雲端同步',
    en: 'Save Data & Cloud Sync',
    ja: 'セーブデータ・クラウド同期',
  },
  'save.subtitle': {
    'zh-TW': '本機自動存檔、Google Drive 私有雲端同步，或一鍵 JSON 跨裝置轉移。',
    en: 'Automatic LocalStorage saves, Google Drive AppData sync, or instant 1-click JSON backup.',
    ja: 'ローカル自動保存、Google Drive クラウド同期、ワンクリックJSONバックアップに対応。',
  },
  'save.sectionLocal': {
    'zh-TW': '本機自動存檔 (LocalStorage)',
    en: 'Local Auto-Save (LocalStorage)',
    ja: 'ローカル自動セーブ (LocalStorage)',
  },
  'save.autoSaveBadge': {
    'zh-TW': '自動存檔運作中',
    en: 'Auto-Save Active',
    ja: '自動セーブ有効',
  },
  'save.lastSaved': {
    'zh-TW': '最後儲存時間',
    en: 'Last Saved',
    ja: '最終保存日時',
  },
  'save.sectionCloud': {
    'zh-TW': 'Google Drive 雲端同步',
    en: 'Google Drive Cloud Sync',
    ja: 'Google Drive クラウド同期',
  },
  'save.clientIdLabel': {
    'zh-TW': 'Google OAuth Web Client ID',
    en: 'Google OAuth Web Client ID',
    ja: 'Google OAuth Web Client ID',
  },
  'save.clientIdPlaceholder': {
    'zh-TW': '輸入 xxxxx.apps.googleusercontent.com',
    en: 'Enter xxxxx.apps.googleusercontent.com',
    ja: 'xxxxx.apps.googleusercontent.com を入力',
  },
  'save.connectDrive': {
    'zh-TW': '連結 Google Drive',
    en: 'Connect Google Drive',
    ja: 'Google Drive に接続',
  },
  'save.connectedBadge': {
    'zh-TW': '已授權 Drive AppData',
    en: 'Drive Connected',
    ja: 'Drive 接続済み',
  },
  'save.uploadCloud': {
    'zh-TW': '上傳目前存檔至雲端',
    en: 'Upload to Cloud',
    ja: 'クラウドへアップロード',
  },
  'save.downloadMerge': {
    'zh-TW': '下載並智慧合併雲端存檔',
    en: 'Download & Merge from Cloud',
    ja: 'クラウドから取得・統合',
  },
  'save.statusConnecting': {
    'zh-TW': '正在向 Google 請求授權...',
    en: 'Requesting Google authorization...',
    ja: 'Google 認証をリクエスト中...',
  },
  'save.statusUploading': {
    'zh-TW': '正在上傳存檔至 Google Drive...',
    en: 'Uploading save to Google Drive...',
    ja: 'Google Drive へアップロード中...',
  },
  'save.statusDownloading': {
    'zh-TW': '正在讀取雲端存檔...',
    en: 'Downloading save from Google Drive...',
    ja: 'クラウドセーブを取得中...',
  },
  'save.statusUploadOk': {
    'zh-TW': '已成功同步至 Google Drive！',
    en: 'Successfully uploaded to Google Drive!',
    ja: 'Google Drive へのアップロードが完了しました！',
  },
  'save.statusDownloadOk': {
    'zh-TW': '已下載並智慧合併雲端進度！',
    en: 'Cloud save downloaded and merged!',
    ja: 'クラウドセーブを取得し統合しました！',
  },
  'save.statusCloudEmpty': {
    'zh-TW': '雲端尚無存檔紀錄，請先點擊「上傳目前存檔」。',
    en: 'No cloud save found yet. Upload your local save first.',
    ja: 'クラウドにセーブデータが見つかりません。先にアップロードしてください。',
  },
  'save.guideToggle': {
    'zh-TW': '如何免費取得 Google Drive OAuth Client ID？',
    en: 'How to set up a free Google Drive OAuth Client ID',
    ja: 'Google Drive OAuth Client ID の取得手順',
  },
  'save.guideBody': {
    'zh-TW':
      '1. 前往 Google Cloud Console 建立專案並啟用 Google Drive API。\n2. 在「OAuth 同意畫面」加入範圍 https://www.googleapis.com/auth/drive.appdata。\n3. 建立「網頁應用程式」OAuth 用戶端 ID，並在已授權的 JavaScript 來源填入本站網址。\n4. 將取得的 Client ID 貼入上方欄位即可使用私有 AppData 雲端同步（完全不存取你的其他檔案）。',
    en: '1. Create a free project in Google Cloud Console and enable the Google Drive API.\n2. Configure the OAuth Consent Screen with scope https://www.googleapis.com/auth/drive.appdata.\n3. Create a Web Application OAuth Client ID and add this site origin under Authorized JavaScript Origins.\n4. Paste the Client ID above. Saves are stored privately in your Drive AppData folder only.',
    ja: '1. Google Cloud Console でプロジェクトを作成し、Google Drive API を有効化します。\n2. OAuth 同意画面でスコープ https://www.googleapis.com/auth/drive.appdata を追加します。\n3. ウェブアプリケーション用 OAuth クライアント ID を作成し、承認済み JavaScript 生成元にこのサイトのオリジンを登録します。\n4. 取得した Client ID を上に貼り付けると専用 AppData フォルダに安全に同期できます。',
  },
  'save.sectionBackup': {
    'zh-TW': '一鍵 JSON 存檔匯出 / 匯入',
    en: '1-Click JSON Backup & Transfer',
    ja: 'ワンクリック JSON バックアップ',
  },
  'save.exportFile': {
    'zh-TW': '匯出存檔 (.json)',
    en: 'Export Save (.json)',
    ja: 'セーブを書き出し (.json)',
  },
  'save.copyJson': {
    'zh-TW': '複製 JSON 字串',
    en: 'Copy Save JSON',
    ja: 'JSON をコピー',
  },
  'save.copied': {
    'zh-TW': '已複製到剪貼簿！',
    en: 'Copied to clipboard!',
    ja: 'クリップボードにコピーしました！',
  },
  'save.importFile': {
    'zh-TW': '從 .json 檔案匯入',
    en: 'Import .json File',
    ja: '.json ファイルから読込',
  },
  'save.importPlaceholder': {
    'zh-TW': '或將先前備份的存檔 JSON 貼在此處...',
    en: 'Or paste a previously exported Save JSON string here...',
    ja: 'またはバックアップした JSON 文字列をここに貼り付け...',
  },
  'save.importApply': {
    'zh-TW': '套用貼上的 JSON 存檔',
    en: 'Import Pasted JSON',
    ja: '貼り付けた JSON を適用',
  },
  'save.importSuccess': {
    'zh-TW': '存檔匯入成功！進度已立即套用。',
    en: 'Save imported and applied successfully!',
    ja: 'セーブデータのインポートが完了しました！',
  },
  'save.importError': {
    'zh-TW': '存檔格式無效，請確認 JSON 內容完整無損。',
    en: 'Invalid save JSON. Please check the backup contents.',
    ja: 'セーブデータの形式が不正です。JSON を確認してください。',
  },
};

export function pickLocalized(text: LocalizedText, locale: Locale): string {
  return text[locale] ?? text.en ?? text['zh-TW'] ?? '';
}
