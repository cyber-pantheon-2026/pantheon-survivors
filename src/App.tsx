import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CharacterId,
  Locale,
  RunMode,
  RunResult,
  SaveData,
  ScreenMode,
  ShopItemId,
  StageId,
  TalentId,
} from './types/game';
import { CHARACTER_REGISTRY, getCharacterById } from './data/characters';
import { getStageById } from './data/stages';
import { I18nProvider } from './i18n/I18nContext';
import {
  consumeArmedConsumables,
  getAccountProgress,
  getCampaignOrder,
  isCampaignUnlocked,
  isModeUnlocked,
  loadSave,
  persistSave,
  purchaseShopItem,
  purchaseTalent,
  recordRunResult,
  refundAllTalents,
  toggleShopItemEnabled,
} from './systems/saveManager';
import { bgmEngine } from './systems/bgmEngine';
import { uploadSaveToDrive } from './systems/cloudSave';
import { soundEngine } from './systems/soundEngine';
import { AccountMeterModal } from './components/AccountMeter';
import { TopBar } from './components/TopBar';
import { MainMenu } from './components/MainMenu';
import { SetupScreen } from './components/SetupScreen';
import { GameScreen, type RunCompleteOutcome } from './components/GameScreen';
import { ShopModal } from './components/ShopModal';
import { TalentShopModal } from './components/TalentShopModal';
import { SaveModal } from './components/SaveModal';
import { unlockKey } from './components/StageSelect';

/** Furthest campaign stage the player can currently play. */
function getFrontierStageId(save: SaveData): StageId {
  const order = getCampaignOrder();
  let frontier = order[0]?.id ?? 'stage_1_twilight_cathedral';
  for (const s of order) {
    if (isCampaignUnlocked(save, s.id)) frontier = s.id;
  }
  return frontier;
}

const CLOUD_AUTOSYNC_STORAGE_KEY = 'pantheon_survivors_cloud_autosync';

function loadCloudAutoSyncPref(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(CLOUD_AUTOSYNC_STORAGE_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

function resolveAssetPath(baseUrl: string, rawPath: string): string {
  if (/^https?:\/\//i.test(rawPath) || rawPath.startsWith('/')) {
    return rawPath;
  }
  const clean = rawPath.replace(/^\.?\//, '');
  return `${baseUrl}${clean}`;
}

export const App: React.FC = () => {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [selectedCharacterId, setSelectedCharacterId] = useState<CharacterId>(
    CHARACTER_REGISTRY[0]?.id ?? 'gemini',
  );
  const [selectedStageId, setSelectedStageId] = useState<StageId>(() =>
    getFrontierStageId(save),
  );
  const [selectedMode, setSelectedMode] = useState<RunMode>('campaign');
  const [runKey, setRunKey] = useState(1);
  /** Unlock keys earned this session that still need their reveal animation. */
  const [freshUnlocks, setFreshUnlocks] = useState<Set<string>>(() => new Set());

  const [accountMeterOpen, setAccountMeterOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [showTalentsModal, setShowTalentsModal] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [cloudAccessToken, setCloudAccessToken] = useState<string | null>(null);
  const [cloudAutoSync, setCloudAutoSync] = useState<boolean>(() => loadCloudAutoSyncPref());
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<number | null>(null);
  const cloudTokenRef = useRef<string | null>(cloudAccessToken);
  cloudTokenRef.current = cloudAccessToken;
  const cloudAutoSyncRef = useRef<boolean>(cloudAutoSync);
  cloudAutoSyncRef.current = cloudAutoSync;

  const screenRef = useRef<ScreenMode>(screen);
  screenRef.current = screen;
  const audioUnlockedRef = useRef<boolean>(false);

  const [lobbyBgUrl, setLobbyBgUrl] = useState<string | null>(null);
  const [lobbyBgLoaded, setLobbyBgLoaded] = useState<boolean>(false);
  const [lobbyBgHidden, setLobbyBgHidden] = useState<boolean>(false);

  const account = useMemo(() => getAccountProgress(save), [save]);

  const reduceEffects = Boolean(save.settings.reduceEffects);
  const backgroundRun = Boolean(save.settings.backgroundRun);
  const bgmMuted = Boolean(save.settings.bgmMuted);
  const bgmVolume =
    typeof save.settings.bgmVolume === 'number' ? save.settings.bgmVolume : 0.45;

  // Never leave a locked stage/mode selected (e.g. after importing an older save).
  useEffect(() => {
    if (!isModeUnlocked(save, selectedStageId, selectedMode)) {
      if (selectedMode === 'endless' && isCampaignUnlocked(save, selectedStageId)) {
        setSelectedMode('campaign');
      } else {
        setSelectedStageId(getFrontierStageId(save));
        setSelectedMode('campaign');
      }
    }
  }, [save, selectedStageId, selectedMode]);

  // Clear reveal flags once the player leaves the setup screen after seeing them,
  // and resume atmospheric Lobby BGM when returning from gameplay to menu/setup.
  const prevScreen = useRef<ScreenMode>(screen);
  useEffect(() => {
    const previous = prevScreen.current;
    if (previous === 'setup' && screen !== 'setup' && freshUnlocks.size > 0) {
      setFreshUnlocks(new Set());
    }
    if (screen !== 'playing' && (previous === 'playing' || audioUnlockedRef.current)) {
      bgmEngine.playLobby();
    }
    prevScreen.current = screen;
  }, [screen, freshUnlocks]);

  // One-shot global user gesture listener to unlock Web Audio & start Lobby BGM cleanly
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleFirstGesture = () => {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
      audioUnlockedRef.current = true;
      bgmEngine.unlock();
      if (screenRef.current !== 'playing') {
        bgmEngine.playLobby();
      }
    };
    window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture, true);
      window.removeEventListener('keydown', handleFirstGesture, true);
    };
  }, []);

  // Load optional gothic lobby backdrop via manifest (zero 404s, instant 1-line hot-swap)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    let cancelled = false;
    const rawBase = import.meta.env.BASE_URL ?? '/';
    const baseUrl = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
    const manifestUrl = `${baseUrl}arena/lobby_manifest.json`;

    void fetch(manifestUrl, { cache: 'no-cache' })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const text = await res.text();
        if (!text.trim().startsWith('{')) return;
        const parsed = JSON.parse(text) as { lobbyBg?: string | null };
        if (cancelled) return;
        if (typeof parsed.lobbyBg === 'string' && parsed.lobbyBg.trim().length > 0) {
          setLobbyBgLoaded(false);
          setLobbyBgHidden(false);
          setLobbyBgUrl(resolveAssetPath(baseUrl, parsed.lobbyBg.trim()));
        } else {
          setLobbyBgUrl(null);
        }
      })
      .catch(() => {
        // Gracefully keep pure CSS starry cathedral gradient
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Sync audio & BGM engines with persisted settings
  useEffect(() => {
    soundEngine.setMuted(save.settings.muted);
    soundEngine.setVolume(save.settings.volume);
  }, [save.settings.muted, save.settings.volume]);

  useEffect(() => {
    bgmEngine.setMuted(bgmMuted);
    bgmEngine.setVolume(bgmVolume);
  }, [bgmMuted, bgmVolume]);

  // Persist save automatically whenever SaveData changes
  useEffect(() => {
    persistSave(save);
  }, [save]);

  const handleUpdateSave = useCallback((nextSave: SaveData) => {
    setSave(nextSave);
  }, []);

  const handleChangeLocale = useCallback((locale: Locale) => {
    setSave((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        locale,
      },
    }));
  }, []);

  const handleToggleMute = useCallback(() => {
    setSave((prev) => {
      const nextMuted = !prev.settings.muted;
      soundEngine.setMuted(nextMuted);
      if (!nextMuted) {
        soundEngine.playUiClick();
      }
      return {
        ...prev,
        updatedAt: Date.now(),
        settings: {
          ...prev.settings,
          muted: nextMuted,
        },
      };
    });
  }, []);

  const handleChangeVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    const nextMuted = clamped <= 0.001;
    soundEngine.setMuted(nextMuted);
    soundEngine.setVolume(clamped);
    setSave((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        volume: clamped,
        muted: nextMuted,
      },
    }));
  }, []);

  const handleToggleBgmMute = useCallback(() => {
    setSave((prev) => {
      const nextBgmMuted = !prev.settings.bgmMuted;
      bgmEngine.unlock();
      bgmEngine.setMuted(nextBgmMuted);
      return {
        ...prev,
        updatedAt: Date.now(),
        settings: {
          ...prev.settings,
          bgmMuted: nextBgmMuted,
        },
      };
    });
  }, []);

  const handleChangeBgmVolume = useCallback((volume: number) => {
    const clamped = Math.max(0, Math.min(1, volume));
    const nextMuted = clamped <= 0.001;
    bgmEngine.unlock();
    bgmEngine.setMuted(nextMuted);
    bgmEngine.setVolume(clamped);
    setSave((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        bgmVolume: clamped,
        bgmMuted: nextMuted,
      },
    }));
  }, []);

  const handleUpdateClientId = useCallback((googleClientId: string) => {
    setSave((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        googleClientId,
      },
    }));
  }, []);

  const handleToggleCloudAutoSync = useCallback(() => {
    setCloudAutoSync((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(CLOUD_AUTOSYNC_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors in restricted environments
      }
      return next;
    });
  }, []);

  const handleToggleReduceEffects = useCallback(() => {
    setSave((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        reduceEffects: !prev.settings.reduceEffects,
      },
    }));
  }, []);

  const handleToggleBackgroundRun = useCallback(() => {
    setSave((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        backgroundRun: !prev.settings.backgroundRun,
      },
    }));
  }, []);

  const handleBuyTalent = useCallback((talentId: TalentId) => {
    setSave((prev) => purchaseTalent(prev, talentId));
  }, []);

  const handleRefundAll = useCallback(() => {
    setSave((prev) => refundAllTalents(prev));
  }, []);

  const handlePurchaseShopItem = useCallback((itemId: ShopItemId) => {
    setSave((prev) => purchaseShopItem(prev, itemId) ?? prev);
  }, []);

  const handleToggleShopItem = useCallback((itemId: ShopItemId) => {
    setSave((prev) => toggleShopItemEnabled(prev, itemId));
  }, []);

  const handleConsumeRunConsumables = useCallback(() => {
    setSave((prev) => consumeArmedConsumables(prev));
  }, []);

  const handleEnterSetup = useCallback((preselectCharacterId?: CharacterId) => {
    if (preselectCharacterId) {
      setSelectedCharacterId(preselectCharacterId);
    }
    setScreen('setup');
  }, []);

  const handleSelectStage = useCallback((stageId: StageId, mode: RunMode) => {
    setSelectedStageId(stageId);
    setSelectedMode(mode);
  }, []);

  const handleLaunchRun = useCallback(() => {
    if (!isModeUnlocked(saveRef.current, selectedStageId, selectedMode)) return;
    soundEngine.unlock();
    bgmEngine.unlock();
    setRunKey((k) => k + 1);
    setScreen('playing');
  }, [selectedStageId, selectedMode]);

  const handleRunComplete = useCallback((result: RunResult): RunCompleteOutcome => {
    const outcome = recordRunResult(saveRef.current, result);
    saveRef.current = outcome.save;
    setSave(outcome.save);
    if (outcome.unlocks.length > 0) {
      setFreshUnlocks((prev) => {
        const next = new Set(prev);
        for (const u of outcome.unlocks) next.add(unlockKey(u.kind, u.stageId));
        return next;
      });
    }
    if (cloudTokenRef.current && cloudAutoSyncRef.current) {
      const token = cloudTokenRef.current;
      void uploadSaveToDrive(token, outcome.save)
        .then((res) => setLastCloudSyncAt(res.syncedAt))
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('401') || msg.toLowerCase().includes('expired')) {
            setCloudAccessToken(null);
          }
        });
    }
    return {
      isNewRecord: outcome.isNewRecord,
      isNewBestClear: outcome.isNewBestClear,
      unlocks: outcome.unlocks,
      accountXpEarned: outcome.accountXpEarned,
      accountLevelBefore: outcome.accountLevelBefore,
      accountLevelAfter: outcome.accountLevelAfter,
    };
  }, []);

  const handlePlayAgain = useCallback(() => {
    soundEngine.unlock();
    bgmEngine.unlock();
    setRunKey((k) => k + 1);
    setScreen('playing');
  }, []);

  // "Next Stage" from the result screen: the stage after the current one, once unlocked.
  const nextStageId = useMemo(() => {
    const order = getCampaignOrder();
    const idx = order.findIndex((s) => s.id === selectedStageId);
    const next = idx >= 0 ? order[idx + 1] : undefined;
    return next && isCampaignUnlocked(save, next.id) ? next.id : null;
  }, [save, selectedStageId]);

  const handleNextStage = useCallback(() => {
    if (!nextStageId) return;
    setSelectedStageId(nextStageId);
    setSelectedMode('campaign');
    setScreen('setup');
  }, [nextStageId]);

  const handleOpenTalentsFromResult = useCallback(() => {
    setScreen('setup');
    setShowTalentsModal(true);
  }, []);

  const selectedCharacter = getCharacterById(selectedCharacterId);
  const selectedStage = getStageById(selectedStageId);

  return (
    <I18nProvider
      locale={save.settings.locale}
      onLocaleChange={handleChangeLocale}
    >
      <div
        className={`app-root ${screen === 'playing' ? 'app-root--playing' : ''} ${
          reduceEffects ? 'fx-reduced' : ''
        }`}
      >
        {screen !== 'playing' && (
          <>
            <div
              className={`lobby-bg-layer ${screen === 'setup' ? 'lobby-bg-layer--setup' : ''}`}
              aria-hidden="true"
            >
              {lobbyBgUrl && !lobbyBgHidden && (
                <img
                  className={`lobby-bg-layer__img ${
                    lobbyBgLoaded ? 'lobby-bg-layer__img--ready' : ''
                  }`}
                  src={lobbyBgUrl}
                  alt=""
                  decoding="async"
                  onLoad={() => setLobbyBgLoaded(true)}
                  onError={() => setLobbyBgHidden(true)}
                />
              )}
              <div className="lobby-bg-layer__vignette" />
              <div className="lobby-bg-layer__stars" />
              <div className="lobby-bg-layer__crest-glow" />
            </div>
            <div className="starfield-layer" aria-hidden="true" />
          </>
        )}

        {screen !== 'playing' && (
          <TopBar
            gold={save.gold}
            account={account}
            muted={save.settings.muted}
            onGoHome={() => setScreen('menu')}
            onOpenAccountMeter={() => setAccountMeterOpen(true)}
            onOpenShop={() => setShopOpen(true)}
            onOpenTalents={() => setShowTalentsModal(true)}
            onOpenSave={() => setShowSaveModal(true)}
            onToggleMute={handleToggleMute}
            onChangeLocale={handleChangeLocale}
          />
        )}

        <main className="app-main">
          {screen === 'menu' && (
            <MainMenu
              save={save}
              account={account}
              onPlay={handleEnterSetup}
              onOpenAccountMeter={() => setAccountMeterOpen(true)}
              onOpenShop={() => setShopOpen(true)}
              onOpenTalents={() => setShowTalentsModal(true)}
              onOpenSave={() => setShowSaveModal(true)}
            />
          )}

          {screen === 'setup' && (
            <SetupScreen
              save={save}
              selectedCharacterId={selectedCharacterId}
              selectedStageId={selectedStageId}
              selectedMode={selectedMode}
              freshUnlocks={freshUnlocks}
              onSelectCharacter={setSelectedCharacterId}
              onSelectStage={handleSelectStage}
              onToggleReduceEffects={handleToggleReduceEffects}
              onLaunch={handleLaunchRun}
              onBack={() => setScreen('menu')}
            />
          )}

          {screen === 'playing' && (
            <GameScreen
              character={selectedCharacter}
              stage={selectedStage}
              mode={selectedMode}
              save={save}
              account={account}
              runKey={runKey}
              muted={save.settings.muted}
              volume={save.settings.volume}
              bgmMuted={bgmMuted}
              bgmVolume={bgmVolume}
              reduceEffects={reduceEffects}
              backgroundRun={backgroundRun}
              onToggleMute={handleToggleMute}
              onChangeVolume={handleChangeVolume}
              onToggleBgmMute={handleToggleBgmMute}
              onChangeBgmVolume={handleChangeBgmVolume}
              onConsumeRunConsumables={handleConsumeRunConsumables}
              onToggleReduceEffects={handleToggleReduceEffects}
              onToggleBackgroundRun={handleToggleBackgroundRun}
              onRunComplete={handleRunComplete}
              onPlayAgain={handlePlayAgain}
              onNextStage={selectedMode === 'campaign' && nextStageId ? handleNextStage : null}
              onOpenTalentsFromResult={handleOpenTalentsFromResult}
              onReturnSetup={() => setScreen('setup')}
            />
          )}
        </main>

        {accountMeterOpen && (
          <AccountMeterModal
            account={account}
            save={save}
            onOpenShop={() => setShopOpen(true)}
            onClose={() => setAccountMeterOpen(false)}
          />
        )}

        {shopOpen && (
          <ShopModal
            save={save}
            account={account}
            onPurchaseItem={handlePurchaseShopItem}
            onToggleItem={handleToggleShopItem}
            onClose={() => setShopOpen(false)}
          />
        )}

        {showTalentsModal && (
          <TalentShopModal
            save={save}
            account={account}
            onBuyTalent={handleBuyTalent}
            onRefundAll={handleRefundAll}
            onClose={() => setShowTalentsModal(false)}
          />
        )}

        {showSaveModal && (
          <SaveModal
            save={save}
            accessToken={cloudAccessToken}
            autoSync={cloudAutoSync}
            lastSyncedAt={lastCloudSyncAt}
            onAccessTokenChange={setCloudAccessToken}
            onToggleAutoSync={handleToggleCloudAutoSync}
            onSyncedAt={setLastCloudSyncAt}
            onUpdateSave={handleUpdateSave}
            onUpdateClientId={handleUpdateClientId}
            onClose={() => setShowSaveModal(false)}
          />
        )}
      </div>
    </I18nProvider>
  );
};

export default App;
