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

  const account = useMemo(() => getAccountProgress(save), [save]);

  const reduceEffects = Boolean(save.settings.reduceEffects);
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

  // Clear reveal flags once the player leaves the setup screen after seeing them.
  const prevScreen = useRef<ScreenMode>(screen);
  useEffect(() => {
    if (prevScreen.current === 'setup' && screen !== 'setup' && freshUnlocks.size > 0) {
      setFreshUnlocks(new Set());
    }
    prevScreen.current = screen;
  }, [screen, freshUnlocks]);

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
        {screen !== 'playing' && <div className="starfield-layer" aria-hidden="true" />}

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
              onToggleMute={handleToggleMute}
              onChangeVolume={handleChangeVolume}
              onToggleBgmMute={handleToggleBgmMute}
              onChangeBgmVolume={handleChangeBgmVolume}
              onConsumeRunConsumables={handleConsumeRunConsumables}
              onToggleReduceEffects={handleToggleReduceEffects}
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
            onBuyTalent={handleBuyTalent}
            onRefundAll={handleRefundAll}
            onClose={() => setShowTalentsModal(false)}
          />
        )}

        {showSaveModal && (
          <SaveModal
            save={save}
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
