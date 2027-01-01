import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BackgroundGachaPullResult,
  CameraFovMode,
  CharacterId,
  GachaPullResult,
  LobbyBackgroundId,
  Locale,
  MusicGachaPullResult,
  RunMode,
  RunResult,
  SaveData,
  ScreenMode,
  ShopItemId,
  SkinGachaPullResult,
  SkinId,
  StageId,
  TalentId,
} from './types/game';
import { CHARACTER_REGISTRY, getCharacterById } from './data/characters';
import { MUSIC_GACHA_TRACKS } from './data/bgmTracks';
import { getStageById } from './data/stages';
import { I18nProvider } from './i18n/I18nContext';
import {
  claimAllDailyQuests,
  claimDailyCheckInDay,
  claimDailyCheckInMilestone,
  claimDailyQuest,
  claimStarterGift,
  consumeArmedConsumables,
  getAccountProgress,
  getCampaignOrder,
  getDefaultCameraFov,
  getEquippedMenuBgm,
  getGachaKeys,
  getUnlockedBgms,
  isCampaignUnlocked,
  isModeUnlocked,
  loadSave,
  performBackgroundGachaPull,
  performGachaPull,
  performMusicGachaPull,
  performSkinGachaPull,
  persistSave,
  purchaseShopItem,
  purchaseTalent,
  recordRunResult,
  refundAllTalents,
  setEquippedLobbyBackground,
  setEquippedMenuBgm,
  setEquippedSkin,
  syncDailyQuests,
  toggleShopItemEnabled,
} from './systems/saveManager';
import { bgmEngine } from './systems/bgmEngine';
import { uploadSaveToDrive } from './systems/cloudSave';
import { soundEngine } from './systems/soundEngine';
import { voicePlayer } from './systems/voicePlayer';
import { AccountMeterModal } from './components/AccountMeter';
import { CoopLobbyModal } from './components/CoopLobbyModal';
import { DailyCheckInModal, hasClaimedTodayCheckIn } from './components/DailyCheckInModal';
import { FirstRunGiftModal } from './components/FirstRunGiftModal';
import { TopBar } from './components/TopBar';
import { MainMenu } from './components/MainMenu';
import { SetupScreen } from './components/SetupScreen';
import { GameScreen, type RunCompleteOutcome } from './components/GameScreen';
import { GachaModal } from './components/GachaModal';
import { GuideModal } from './components/GuideModal';
import { JukeboxModal } from './components/JukeboxModal';
import { OptionModal } from './components/OptionModal';
import { ShopModal } from './components/ShopModal';
import { TalentShopModal } from './components/TalentShopModal';
import { SaveModal } from './components/SaveModal';
import { unlockKey } from './components/StageSelect';
import { survivorsRealtime } from './net/survivorsRealtime';

/** Furthest campaign stage the player can currently play. */
function getFrontierStageId(save: SaveData): StageId {
  const order = getCampaignOrder();
  let frontier = order[0]?.id ?? 'stage_1_twilight_cathedral';
  for (const s of order) {
    if (isCampaignUnlocked(save, s.id)) frontier = s.id;
  }
  return frontier;
}

function getFallbackUnlockedCharacter(save: SaveData): CharacterId {
  const unlocked = save.unlockedCharacters ?? [];
  if (unlocked.includes('gemini')) return 'gemini';
  if (unlocked.length > 0) return unlocked[0];
  return CHARACTER_REGISTRY[0]?.id ?? 'gemini';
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
  const [save, setSave] = useState<SaveData>(() => syncDailyQuests(loadSave()));
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [selectedCharacterId, setSelectedCharacterId] = useState<CharacterId>(() =>
    getFallbackUnlockedCharacter(save),
  );
  const [selectedStageId, setSelectedStageId] = useState<StageId>(() =>
    getFrontierStageId(save),
  );
  const [selectedMode, setSelectedMode] = useState<RunMode>('campaign');
  const [runKey, setRunKey] = useState(1);
  /** Unlock keys earned this session that still need their reveal animation. */
  const [freshUnlocks, setFreshUnlocks] = useState<Set<string>>(() => new Set());

  const [accountMeterOpen, setAccountMeterOpen] = useState(false);
  const [coopOpen, setCoopOpen] = useState(false);
  const [coopKickedNotice, setCoopKickedNotice] = useState(false);
  const [activeCoopRun, setActiveCoopRun] = useState<{ seed: number } | null>(null);
  const [gachaOpen, setGachaOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [jukeboxOpen, setJukeboxOpen] = useState(false);
  const [dailyCheckInOpen, setDailyCheckInOpen] = useState(false);
  const [firstRunGiftOpen, setFirstRunGiftOpen] = useState(false);
  const [optionOpen, setOptionOpen] = useState(false);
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
  const gachaOpenRef = useRef<boolean>(gachaOpen);
  gachaOpenRef.current = gachaOpen;
  const audioUnlockedRef = useRef<boolean>(false);

  const [lobbyBgUrl, setLobbyBgUrl] = useState<string | null>(null);
  const [lobbyBgLoaded, setLobbyBgLoaded] = useState<boolean>(false);
  const [lobbyBgHidden, setLobbyBgHidden] = useState<boolean>(false);
  const [titleVideoUrl, setTitleVideoUrl] = useState<string | null>(null);
  const [titleVideoReady, setTitleVideoReady] = useState<boolean>(false);
  const [titleVideoFailed, setTitleVideoFailed] = useState<boolean>(false);
  const titleVideoRef = useRef<HTMLVideoElement | null>(null);

  const account = useMemo(() => getAccountProgress(save), [save]);
  const gachaKeys = useMemo(() => getGachaKeys(save), [save]);

  const reduceEffects = Boolean(save.settings.reduceEffects);
  const backgroundRun = Boolean(save.settings.backgroundRun);
  const cameraFov: CameraFovMode = save.settings.cameraFov ?? getDefaultCameraFov();
  const bgmMuted = Boolean(save.settings.bgmMuted);
  const bgmVolume =
    typeof save.settings.bgmVolume === 'number' ? save.settings.bgmVolume : 0.45;

  const anyModalOpen =
    accountMeterOpen ||
    coopOpen ||
    dailyCheckInOpen ||
    firstRunGiftOpen ||
    gachaOpen ||
    guideOpen ||
    jukeboxOpen ||
    optionOpen ||
    shopOpen ||
    showTalentsModal ||
    showSaveModal;

  const masterMuted = Boolean(save.settings.muted && bgmMuted);
  const hasUnclaimedCheckIn = useMemo(
    () => !hasClaimedTodayCheckIn(save.dailyCheckIn),
    [save.dailyCheckIn],
  );

  const equippedMenuBgm = useMemo(() => getEquippedMenuBgm(save), [save]);
  const unlockedBgms = useMemo(() => getUnlockedBgms(save), [save]);

  useEffect(() => {
    bgmEngine.setPreferredLobbyTrack(equippedMenuBgm);
  }, [equippedMenuBgm]);

  // Always ensure selectedCharacterId falls back to an unlocked character ('gemini') if locked
  useEffect(() => {
    if (!save.unlockedCharacters.includes(selectedCharacterId)) {
      setSelectedCharacterId(getFallbackUnlockedCharacter(save));
    }
  }, [save, selectedCharacterId]);

  // Never leave a locked stage/mode selected (e.g. after importing an older save).
  useEffect(() => {
    if (activeCoopRun) return;
    if (!isModeUnlocked(save, selectedStageId, selectedMode)) {
      if (selectedMode === 'endless' && isCampaignUnlocked(save, selectedStageId)) {
        setSelectedMode('campaign');
      } else {
        setSelectedStageId(getFrontierStageId(save));
        setSelectedMode('campaign');
      }
    }
  }, [save, selectedStageId, selectedMode, activeCoopRun]);

  // Listen for Host launching a synchronized 2–4P Co-op run
  useEffect(() => {
    return survivorsRealtime.onGameStarted((ev) => {
      soundEngine.unlock();
      bgmEngine.unlock();
      setSelectedStageId(ev.stageId);
      setSelectedMode('campaign');
      setActiveCoopRun({ seed: ev.seed });
      setCoopKickedNotice(false);
      setCoopOpen(false);
      setRunKey((k) => k + 1);
      setScreen('playing');
    });
  }, []);

  // Handle host kick even if modal was closed or while in a co-op run
  useEffect(() => {
    return survivorsRealtime.onKicked(() => {
      setActiveCoopRun(null);
      setCoopKickedNotice(true);
      if (screenRef.current === 'playing') {
        setScreen('menu');
        setCoopOpen(true);
      }
    });
  }, []);

  // Clear reveal flags once the player leaves the setup screen,
  // sync daily quests when returning to menu/setup, and resume Lobby BGM.
  const prevScreen = useRef<ScreenMode>(screen);
  useEffect(() => {
    const previous = prevScreen.current;
    if (previous === 'setup' && screen !== 'setup' && freshUnlocks.size > 0) {
      setFreshUnlocks(new Set());
    }
    if (screen === 'menu' && previous !== 'menu') {
      setSave((prev) => syncDailyQuests(prev));
    }
    if (screen !== 'playing' && !gachaOpenRef.current && (previous === 'playing' || audioUnlockedRef.current)) {
      bgmEngine.playLobby();
    }
    prevScreen.current = screen;
  }, [screen, freshUnlocks]);

  // Pause/mute lobby BGM while Gacha is open so summon audio & voices never overlap with lobby music,
  // and cleanly restore lobby BGM when Gacha closes.
  useEffect(() => {
    if (screen === 'playing') return;
    if (gachaOpen) {
      bgmEngine.pause();
    } else {
      bgmEngine.resume();
      bgmEngine.playLobby();
    }
  }, [gachaOpen, screen]);

  // Immediately attempt Lobby BGM autoplay on initial page load!
  // If browser Autoplay Policy suspends AudioContext (common on mobile Safari/Chrome),
  // bgmEngine automatically arms persistent capture listeners (pointerdown/touchstart/touchend/click/keydown)
  // so the user's VERY FIRST tap anywhere wakes up BGM immediately without ever needing Mute->Unmute!
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (screenRef.current !== 'playing' && !gachaOpenRef.current) {
      bgmEngine.playLobby();
    }
    const handleFirstGesture = () => {
      audioUnlockedRef.current = true;
      bgmEngine.unlock();
      if (screenRef.current !== 'playing' && !gachaOpenRef.current) {
        bgmEngine.playLobby();
      }
    };
    const events: ReadonlyArray<keyof WindowEventMap> = ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'];
    for (const ev of events) {
      window.addEventListener(ev, handleFirstGesture, { capture: true, passive: true, once: true });
    }
    return () => {
      for (const ev of events) {
        window.removeEventListener(ev, handleFirstGesture, true);
      }
    };
  }, []);

  // Load gothic cathedral lobby backdrop via manifest (supports arena/survivors_lobby_bg.webp)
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
        const parsed = JSON.parse(text) as { lobbyBg?: string | null; titleVideo?: string | null };
        if (cancelled) return;
        if (typeof parsed.lobbyBg === 'string' && parsed.lobbyBg.trim().length > 0) {
          setLobbyBgLoaded(false);
          setLobbyBgHidden(false);
          setLobbyBgUrl(resolveAssetPath(baseUrl, parsed.lobbyBg.trim()));
        } else {
          setLobbyBgUrl(null);
        }
        if (typeof parsed.titleVideo === 'string' && parsed.titleVideo.trim().length > 0) {
          setTitleVideoReady(false);
          setTitleVideoFailed(false);
          setTitleVideoUrl(resolveAssetPath(baseUrl, parsed.titleVideo.trim()));
        } else {
          setTitleVideoUrl(null);
        }
      })
      .catch(() => {
        // Gracefully keep pure CSS starry cathedral gradient
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Ensure Title Screen seamless loop video reliably autoplays muted across Chromium/React
  useEffect(() => {
    if (screen !== 'menu' || !titleVideoUrl || titleVideoFailed) return;
    const vid = titleVideoRef.current;
    if (!vid) return;
    vid.muted = true;
    vid.defaultMuted = true;
    void vid.play().catch(() => {});
  }, [screen, titleVideoUrl, titleVideoFailed]);

  // Sync audio, voice & BGM engines with persisted settings
  useEffect(() => {
    soundEngine.setMuted(save.settings.muted);
    soundEngine.setVolume(save.settings.volume);
    voicePlayer.setMuted(save.settings.muted);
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
    setSave(syncDailyQuests(nextSave));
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

  // Unified Master Audio Mute Toggle (SFX + BGM + Voice together)
  const handleToggleMute = useCallback(() => {
    setSave((prev) => {
      const prevBgmMuted = Boolean(prev.settings.bgmMuted);
      const isAllMuted = prev.settings.muted && prevBgmMuted;
      const nextMuted = !isAllMuted;
      soundEngine.unlock();
      bgmEngine.unlock();
      soundEngine.setMuted(nextMuted);
      bgmEngine.setMuted(nextMuted);
      voicePlayer.setMuted(nextMuted);
      if (!nextMuted) {
        soundEngine.playUiClick();
      }
      return {
        ...prev,
        updatedAt: Date.now(),
        settings: {
          ...prev.settings,
          muted: nextMuted,
          bgmMuted: nextMuted,
        },
      };
    });
  }, []);

  // Global [M] hotkey for Unified Master Audio Mute (SFX + BGM + Voice)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code !== 'KeyM') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      handleToggleMute();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleMute]);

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

  const handleChangeCameraFov = useCallback((mode: CameraFovMode) => {
    setSave((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        cameraFov: mode,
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

  const handleGachaPull = useCallback(
    (
      count: 1 | 10,
    ): { results: GachaPullResult[]; totalGoldConverted: number } | null => {
      const res = performGachaPull(saveRef.current, count);
      if (!res) return null;
      saveRef.current = res.save;
      setSave(res.save);
      return {
        results: res.results,
        totalGoldConverted: res.totalGoldConverted,
      };
    },
    [],
  );

  const handleBackgroundGachaPull = useCallback(
    (
      count: 1 | 10,
    ): { results: BackgroundGachaPullResult[]; totalGoldConverted: number } | null => {
      const res = performBackgroundGachaPull(saveRef.current, count);
      if (!res) return null;
      saveRef.current = res.save;
      setSave(res.save);
      return {
        results: res.results,
        totalGoldConverted: res.totalGoldConverted,
      };
    },
    [],
  );

  const handleEquipLobbyBackground = useCallback((bgId: LobbyBackgroundId) => {
    setSave((prev) => {
      const next = setEquippedLobbyBackground(prev, bgId);
      saveRef.current = next;
      return next;
    });
  }, []);

  const handleSkinGachaPull = useCallback(
    (
      count: 1 | 10,
    ): { results: SkinGachaPullResult[]; totalGoldConverted: number } | null => {
      const res = performSkinGachaPull(saveRef.current, count);
      if (!res) return null;
      saveRef.current = res.save;
      setSave(res.save);
      return {
        results: res.results,
        totalGoldConverted: res.totalGoldConverted,
      };
    },
    [],
  );

  const handleMusicGachaPull = useCallback(
    (
      count: 1 | 10,
    ): { results: MusicGachaPullResult[]; totalGoldConverted: number } | null => {
      const res = performMusicGachaPull(saveRef.current, count, MUSIC_GACHA_TRACKS);
      if (!res) return null;
      saveRef.current = res.save;
      setSave(res.save);
      return {
        results: res.results,
        totalGoldConverted: res.totalGoldConverted,
      };
    },
    [],
  );

  const handleEquipSkin = useCallback(
    (characterId: CharacterId, skinId: SkinId | null) => {
      setSave((prev) => {
        const next = setEquippedSkin(prev, characterId, skinId);
        saveRef.current = next;
        return next;
      });
    },
    [],
  );

  const handleEquipMenuBgm = useCallback((trackId: string) => {
    bgmEngine.setPreferredLobbyTrack(trackId);
    setSave((prev) => {
      const next = setEquippedMenuBgm(prev, trackId);
      saveRef.current = next;
      return next;
    });
  }, []);

  const handleClaimDailyQuest = useCallback((questId: string) => {
    setSave((prev) => claimDailyQuest(prev, questId).save);
  }, []);

  const handleClaimAllDailyQuests = useCallback(() => {
    setSave((prev) => claimAllDailyQuests(prev).save);
  }, []);

  const handleEnterSetup = useCallback((preselectCharacterId?: CharacterId) => {
    if (
      preselectCharacterId &&
      saveRef.current.unlockedCharacters.includes(preselectCharacterId)
    ) {
      setSelectedCharacterId(preselectCharacterId);
    }
    setSave((prev) => syncDailyQuests(prev));
    setScreen('setup');
  }, []);

  const handleSelectCharacter = useCallback((id: CharacterId) => {
    if (saveRef.current.unlockedCharacters.includes(id)) {
      setSelectedCharacterId(id);
    }
  }, []);

  const handleSelectStage = useCallback((stageId: StageId, mode: RunMode) => {
    setSelectedStageId(stageId);
    setSelectedMode(mode);
  }, []);

  const handleLaunchRun = useCallback(() => {
    const current = saveRef.current;
    if (!current.unlockedCharacters.includes(selectedCharacterId)) return;
    if (!isModeUnlocked(current, selectedStageId, selectedMode)) return;
    soundEngine.unlock();
    bgmEngine.unlock();
    setActiveCoopRun(null);
    setRunKey((k) => k + 1);
    setScreen('playing');
  }, [selectedCharacterId, selectedStageId, selectedMode]);

  const handleClaimStarterGift = useCallback(() => {
    setSave((prev) => {
      const next = claimStarterGift(prev);
      saveRef.current = next;
      return next;
    });
    setFirstRunGiftOpen(false);
  }, []);

  const handleClaimDailyCheckInDay = useCallback(
    (payload: { monthKey: string; day: number; gold: number; keys: number }) => {
      setSave((prev) => {
        const next = claimDailyCheckInDay(prev, payload);
        saveRef.current = next;
        return next;
      });
    },
    [],
  );

  const handleClaimDailyCheckInMilestone = useCallback(
    (payload: { monthKey: string; milestoneDays: number; gold: number; keys: number }) => {
      setSave((prev) => {
        const next = claimDailyCheckInMilestone(prev, payload);
        saveRef.current = next;
        return next;
      });
    },
    [],
  );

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
      keysEarned: outcome.keysEarned,
      firstClearKeyReward: outcome.firstClearKeyReward,
      starsEarnedThisRun: outcome.starsEarnedThisRun,
      newlyClaimedStarTiers: outcome.newlyClaimedStarTiers,
      starBonusGold: outcome.starBonusGold,
      starBonusXp: outcome.starBonusXp,
    };
  }, []);

  const handlePlayAgain = useCallback(() => {
    soundEngine.unlock();
    bgmEngine.unlock();
    if (activeCoopRun && survivorsRealtime.getRoom()) {
      setScreen('menu');
      setCoopOpen(true);
      return;
    }
    setActiveCoopRun(null);
    setRunKey((k) => k + 1);
    setScreen('playing');
  }, [activeCoopRun]);

  const handleReturnFromRun = useCallback(() => {
    if (activeCoopRun) {
      setActiveCoopRun(null);
      void survivorsRealtime.leaveRoom();
    }
    setScreen('setup');
    if (saveRef.current.totalRuns >= 1 && !saveRef.current.starterGiftClaimed) {
      setFirstRunGiftOpen(true);
    }
  }, [activeCoopRun]);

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
    if (activeCoopRun) {
      setActiveCoopRun(null);
      void survivorsRealtime.leaveRoom();
    }
    setScreen('setup');
    setShowTalentsModal(true);
  }, [activeCoopRun]);

  const selectedCharacter = getCharacterById(selectedCharacterId);
  const selectedStage = getStageById(selectedStageId);

  return (
    <I18nProvider
      locale={save.settings.locale}
      onLocaleChange={handleChangeLocale}
    >
      <div
        className={`app-root ${screen === 'playing' ? 'app-root--playing' : ''} ${
          screen === 'menu' ? 'app-root--title' : ''
        } ${reduceEffects ? 'fx-reduced' : ''}`}
      >
        {screen !== 'playing' && (
          <div
            className={`lobby-bg-layer ${screen === 'setup' ? 'lobby-bg-layer--setup' : 'lobby-bg-layer--title'}`}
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
            {screen === 'menu' && titleVideoUrl && !titleVideoFailed && !reduceEffects && (
              <video
                ref={titleVideoRef}
                className={`lobby-bg-layer__img ${
                  titleVideoReady ? 'lobby-bg-layer__img--ready' : ''
                }`}
                src={titleVideoUrl}
                poster={lobbyBgUrl ?? undefined}
                autoPlay
                loop
                muted
                playsInline
                data-testid="title-bg-live-video"
                onCanPlay={(e) => {
                  setTitleVideoReady(true);
                  e.currentTarget.muted = true;
                  if (e.currentTarget.paused) {
                    void e.currentTarget.play().catch(() => {});
                  }
                }}
                onError={() => setTitleVideoFailed(true)}
              />
            )}
            <div className="lobby-bg-layer__vignette" />
            <div className="lobby-bg-layer__crest-glow" />
          </div>
        )}

        {/* Ultra-clean minimal top-right Audio/Lang controls on Layer 1 Title Lobby; hidden on Setup (uses Ponkbonk header) & Playing */}
        {screen === 'menu' && (
          <TopBar
            minimal
            gold={save.gold}
            keys={gachaKeys}
            account={account}
            muted={masterMuted}
            onGoHome={() => setScreen('menu')}
            onOpenAccountMeter={() => setAccountMeterOpen(true)}
            onOpenGacha={() => setGachaOpen(true)}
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
              onOpenCoop={() => setCoopOpen(true)}
              onOpenGacha={() => setGachaOpen(true)}
              onOpenDailyCheckIn={() => setDailyCheckInOpen(true)}
              hasUnclaimedCheckIn={hasUnclaimedCheckIn}
              onOpenAccountMeter={() => setAccountMeterOpen(true)}
              onOpenShop={() => setShopOpen(true)}
              onOpenTalents={() => setShowTalentsModal(true)}
              onOpenGuide={() => setGuideOpen(true)}
              onOpenJukebox={() => setJukeboxOpen(true)}
              onOpenOption={() => setOptionOpen(true)}
            />
          )}

          {screen === 'setup' && (
            <SetupScreen
              save={save}
              selectedCharacterId={selectedCharacterId}
              selectedStageId={selectedStageId}
              selectedMode={selectedMode}
              freshUnlocks={freshUnlocks}
              hasModalOpen={anyModalOpen}
              onSelectCharacter={handleSelectCharacter}
              onSelectStage={handleSelectStage}
              onEquipLobbyBackground={handleEquipLobbyBackground}
              onEquipSkin={handleEquipSkin}
              onOpenCoop={() => setCoopOpen(true)}
              onOpenGacha={() => setGachaOpen(true)}
              onOpenGuide={() => setGuideOpen(true)}
              onOpenJukebox={() => setJukeboxOpen(true)}
              onOpenShop={() => setShopOpen(true)}
              onOpenTalents={() => setShowTalentsModal(true)}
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
              coopBridge={activeCoopRun ? survivorsRealtime : null}
              coopSeed={activeCoopRun ? activeCoopRun.seed : null}
              muted={masterMuted}
              volume={save.settings.volume}
              bgmMuted={bgmMuted}
              bgmVolume={bgmVolume}
              reduceEffects={reduceEffects}
              backgroundRun={backgroundRun}
              cameraFov={cameraFov}
              onToggleMute={handleToggleMute}
              onChangeVolume={handleChangeVolume}
              onToggleBgmMute={handleToggleBgmMute}
              onChangeBgmVolume={handleChangeBgmVolume}
              onConsumeRunConsumables={handleConsumeRunConsumables}
              onToggleReduceEffects={handleToggleReduceEffects}
              onToggleBackgroundRun={handleToggleBackgroundRun}
              onChangeCameraFov={handleChangeCameraFov}
              onRunComplete={handleRunComplete}
              onPlayAgain={handlePlayAgain}
              onNextStage={selectedMode === 'campaign' && nextStageId && !activeCoopRun ? handleNextStage : null}
              onOpenTalentsFromResult={handleOpenTalentsFromResult}
              onReturnSetup={handleReturnFromRun}
            />
          )}
        </main>

        {coopOpen && (
          <CoopLobbyModal
            save={save}
            selectedCharacterId={selectedCharacterId}
            selectedStageId={selectedStageId}
            initialKickedNotice={coopKickedNotice}
            onClearKickedNotice={() => setCoopKickedNotice(false)}
            onSelectCharacter={handleSelectCharacter}
            onSelectStage={(stageId) => setSelectedStageId(stageId)}
            onFallbackSolo={() => {
              setCoopOpen(false);
              setCoopKickedNotice(false);
              setActiveCoopRun(null);
              setScreen('setup');
            }}
            onClose={() => {
              setCoopOpen(false);
              setCoopKickedNotice(false);
            }}
          />
        )}

        {accountMeterOpen && (
          <AccountMeterModal
            account={account}
            save={save}
            onOpenShop={() => setShopOpen(true)}
            onClose={() => setAccountMeterOpen(false)}
          />
        )}

        {gachaOpen && (
          <GachaModal
            save={save}
            onPull={handleGachaPull}
            onPullBackground={handleBackgroundGachaPull}
            onPullSkin={handleSkinGachaPull}
            onPullMusic={handleMusicGachaPull}
            onEquipLobbyBackground={handleEquipLobbyBackground}
            onEquipSkin={handleEquipSkin}
            onEquipMenuBgm={handleEquipMenuBgm}
            onClaimDailyQuest={handleClaimDailyQuest}
            onClaimAllDailyQuests={handleClaimAllDailyQuests}
            onClose={() => setGachaOpen(false)}
          />
        )}

        {jukeboxOpen && (
          <JukeboxModal
            save={save}
            equippedMenuBgm={equippedMenuBgm}
            unlockedBgms={unlockedBgms}
            onEquipMenuBgm={handleEquipMenuBgm}
            onClose={() => setJukeboxOpen(false)}
          />
        )}

        <DailyCheckInModal
          open={dailyCheckInOpen}
          checkInState={save.dailyCheckIn}
          onClaimToday={handleClaimDailyCheckInDay}
          onClaimMilestone={handleClaimDailyCheckInMilestone}
          onClose={() => setDailyCheckInOpen(false)}
        />

        <FirstRunGiftModal
          open={firstRunGiftOpen}
          onClaim={handleClaimStarterGift}
        />

        {guideOpen && (
          <GuideModal
            save={save}
            account={account}
            onOpenShop={() => setShopOpen(true)}
            onOpenGacha={() => setGachaOpen(true)}
            onClose={() => setGuideOpen(false)}
          />
        )}

        {optionOpen && (
          <OptionModal
            locale={save.settings.locale}
            muted={save.settings.muted}
            volume={save.settings.volume}
            bgmMuted={bgmMuted}
            bgmVolume={bgmVolume}
            reduceEffects={reduceEffects}
            backgroundRun={backgroundRun}
            cameraFov={cameraFov}
            cloudConnected={Boolean(cloudAccessToken)}
            onChangeLocale={handleChangeLocale}
            onToggleMute={handleToggleMute}
            onChangeVolume={handleChangeVolume}
            onToggleBgmMute={handleToggleBgmMute}
            onChangeBgmVolume={handleChangeBgmVolume}
            onToggleReduceEffects={handleToggleReduceEffects}
            onToggleBackgroundRun={handleToggleBackgroundRun}
            onChangeCameraFov={handleChangeCameraFov}
            onOpenSaveModal={() => setShowSaveModal(true)}
            onClose={() => setOptionOpen(false)}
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
