import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CharacterId,
  Locale,
  RunResult,
  SaveData,
  ScreenMode,
  StageId,
  TalentId,
} from './types/game';
import { CHARACTER_REGISTRY, getCharacterById } from './data/characters';
import { STAGES, getStageById } from './data/stages';
import { I18nProvider } from './i18n/I18nContext';
import {
  loadSave,
  persistSave,
  purchaseTalent,
  recordRunResult,
  refundAllTalents,
} from './systems/saveManager';
import { soundEngine } from './systems/soundEngine';
import { TopBar } from './components/TopBar';
import { MainMenu } from './components/MainMenu';
import { SetupScreen } from './components/SetupScreen';
import { GameScreen } from './components/GameScreen';
import { TalentShopModal } from './components/TalentShopModal';
import { SaveModal } from './components/SaveModal';

export const App: React.FC = () => {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [selectedCharacterId, setSelectedCharacterId] = useState<CharacterId>(
    CHARACTER_REGISTRY[0]?.id ?? 'gemini',
  );
  const [selectedStageId, setSelectedStageId] = useState<StageId>(
    STAGES[0]?.id ?? 'stage_1_twilight_cathedral',
  );
  const [runKey, setRunKey] = useState(1);

  const [showTalentsModal, setShowTalentsModal] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);

  // Sync audio engine with persisted settings
  useEffect(() => {
    soundEngine.setMuted(save.settings.muted);
    soundEngine.setVolume(save.settings.volume);
  }, [save.settings.muted, save.settings.volume]);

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

  const handleBuyTalent = useCallback((talentId: TalentId) => {
    setSave((prev) => purchaseTalent(prev, talentId));
  }, []);

  const handleRefundAll = useCallback(() => {
    setSave((prev) => refundAllTalents(prev));
  }, []);

  const handleEnterSetup = useCallback((preselectCharacterId?: CharacterId) => {
    if (preselectCharacterId) {
      setSelectedCharacterId(preselectCharacterId);
    }
    setScreen('setup');
  }, []);

  const handleLaunchRun = useCallback(() => {
    soundEngine.unlock();
    setRunKey((k) => k + 1);
    setScreen('playing');
  }, []);

  const handleRunComplete = useCallback((result: RunResult): boolean => {
    const { save: nextSave, isNewRecord } = recordRunResult(saveRef.current, result);
    saveRef.current = nextSave;
    setSave(nextSave);
    return isNewRecord;
  }, []);

  const handlePlayAgain = useCallback(() => {
    setRunKey((k) => k + 1);
    setScreen('playing');
  }, []);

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
      <div className={`app-root ${screen === 'playing' ? 'app-root--playing' : ''}`}>
        {screen !== 'playing' && <div className="starfield-layer" aria-hidden="true" />}

        {screen !== 'playing' && (
          <TopBar
            gold={save.gold}
            muted={save.settings.muted}
            onGoHome={() => setScreen('menu')}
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
              onPlay={handleEnterSetup}
              onOpenTalents={() => setShowTalentsModal(true)}
              onOpenSave={() => setShowSaveModal(true)}
            />
          )}

          {screen === 'setup' && (
            <SetupScreen
              save={save}
              selectedCharacterId={selectedCharacterId}
              selectedStageId={selectedStageId}
              onSelectCharacter={setSelectedCharacterId}
              onSelectStage={setSelectedStageId}
              onLaunch={handleLaunchRun}
              onBack={() => setScreen('menu')}
            />
          )}

          {screen === 'playing' && (
            <GameScreen
              character={selectedCharacter}
              stage={selectedStage}
              save={save}
              runKey={runKey}
              muted={save.settings.muted}
              volume={save.settings.volume}
              onToggleMute={handleToggleMute}
              onChangeVolume={handleChangeVolume}
              onRunComplete={handleRunComplete}
              onPlayAgain={handlePlayAgain}
              onOpenTalentsFromResult={handleOpenTalentsFromResult}
              onReturnSetup={() => setScreen('setup')}
            />
          )}
        </main>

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
