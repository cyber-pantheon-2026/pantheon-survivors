import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccountProgress,
  BattlefieldShopItemId,
  CharacterDef,
  ChestReward,
  DraftState,
  GameSpeedMultiplier,
  HudSnapshot,
  RunMode,
  RunResult,
  SaveData,
  StageDef,
  UpgradeChoice,
} from '../types/game';
import { CAMPAIGN_DURATION_SEC } from '../types/game';
import { getUnlockedGameSpeeds } from '../data/shop';
import { GameEngine, type GameEngineCallbacks } from '../engine/GameEngine';
import { bgmEngine } from '../systems/bgmEngine';
import { soundEngine } from '../systems/soundEngine';
import type { ProgressUnlock } from '../systems/saveManager';
import { BattlefieldShopModal } from './BattlefieldShopModal';
import { LevelUpModal } from './LevelUpModal';
import { PauseModal } from './PauseModal';
import { ResultModal } from './ResultModal';
import { ChestRewardModal } from './ChestRewardModal';
import { UltimateCutIn } from './UltimateCutIn';
import { GameHud } from './hud/GameHud';
import { HudStore } from './hud/hudStore';

export interface RunCompleteOutcome {
  isNewRecord: boolean;
  isNewBestClear: boolean;
  unlocks: ProgressUnlock[];
  accountXpEarned: number;
  accountLevelBefore: number;
  accountLevelAfter: number;
}

export interface GameScreenProps {
  character: CharacterDef;
  stage: StageDef;
  mode: RunMode;
  save: SaveData;
  account: AccountProgress;
  runKey: number;
  muted: boolean;
  volume: number;
  bgmMuted: boolean;
  bgmVolume: number;
  reduceEffects: boolean;
  backgroundRun: boolean;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleBgmMute: () => void;
  onChangeBgmVolume: (volume: number) => void;
  onConsumeRunConsumables?: () => void;
  onToggleReduceEffects: () => void;
  onToggleBackgroundRun: () => void;
  onRunComplete: (result: RunResult) => RunCompleteOutcome;
  onPlayAgain: () => void;
  onNextStage: (() => void) | null;
  onOpenTalentsFromResult: () => void;
  onReturnSetup: () => void;
}

function createInitialHud(
  character: CharacterDef,
  mode: RunMode,
  save: SaveData,
): HudSnapshot {
  const isEndless = mode === 'endless';
  const unlockedSpeeds: GameSpeedMultiplier[] = getUnlockedGameSpeeds(save.shop);
  return {
    hp: character.stats.maxHp,
    maxHp: character.stats.maxHp,
    xp: 0,
    xpToNext: 10,
    level: 1,
    elapsedSec: 0,
    stageDurationSec: isEndless ? 0 : CAMPAIGN_DURATION_SEC,
    isEndless,
    kills: 0,
    gold: 0,
    revivesLeft: save.talents.revival || 0,
    weapons: [{ id: character.startingWeapon, level: 1 }],
    passives: [],
    boss: null,
    bannerText: null,
    fps: 60,
    mode,
    runPhase: isEndless ? 'endless' : 'countdown',
    timerSec: isEndless ? 0 : CAMPAIGN_DURATION_SEC,
    bosses: [],
    bossWarning: null,
    event: null,
    events: [],
    gameSpeed: 1,
    unlockedSpeeds,
    lastDamageOrigin: null,
  };
}

interface ResultState {
  result: RunResult;
  outcome: RunCompleteOutcome;
}

/**
 * Hosts the canvas engine. The HUD lives in <GameHud>, which subscribes to a
 * throttled (≤10 Hz) HudStore — this component itself only re-renders on
 * discrete state changes (level-up, chest, pause, result), never per frame.
 */
export const GameScreen: React.FC<GameScreenProps> = ({
  character,
  stage,
  mode,
  save,
  account,
  runKey,
  muted,
  volume,
  bgmMuted,
  bgmVolume,
  reduceEffects,
  backgroundRun,
  onToggleMute,
  onChangeVolume,
  onToggleBgmMute,
  onChangeBgmVolume,
  onConsumeRunConsumables,
  onToggleReduceEffects,
  onToggleBackgroundRun,
  onRunComplete,
  onPlayAgain,
  onNextStage,
  onOpenTalentsFromResult,
  onReturnSetup,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const onRunCompleteRef = useRef(onRunComplete);
  onRunCompleteRef.current = onRunComplete;
  const onConsumeRunConsumablesRef = useRef(onConsumeRunConsumables);
  onConsumeRunConsumablesRef.current = onConsumeRunConsumables;
  const consumedRunRef = useRef<string | null>(null);

  // One store per run; recreated when the run identity changes.
  const runIdentity = `${runKey}|${character.id}|${stage.id}|${mode}`;
  const store = useMemo(
    () => new HudStore(createInitialHud(character, mode, save)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runIdentity],
  );
  useEffect(() => () => store.dispose(), [store]);

  const [draftState, setDraftState] = useState<DraftState | null>(null);
  const [chest, setChest] = useState<ChestReward | null>(null);
  const [paused, setPaused] = useState(false);
  const [bshopOpen, setBshopOpen] = useState(false);
  const [bshopVersion, setBshopVersion] = useState(0);
  const [speedLockedHintSeq, setSpeedLockedHintSeq] = useState(0);
  const [resultState, setResultState] = useState<ResultState | null>(null);

  const reduceEffectsRef = useRef(reduceEffects);
  reduceEffectsRef.current = reduceEffects;
  const backgroundRunRef = useRef(backgroundRun);
  backgroundRunRef.current = backgroundRun;

  // Mount & manage GameEngine lifecycle
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setDraftState(null);
    setChest(null);
    setPaused(false);
    setBshopOpen(false);
    setSpeedLockedHintSeq(0);
    setResultState(null);

    const callbacks: GameEngineCallbacks = {
      onHudUpdate: (snapshot: HudSnapshot) => {
        const prev = store.getSnapshot();
        const ultChanged =
          (snapshot.ultimate?.triggerSeq ?? 0) !== (prev.ultimate?.triggerSeq ?? 0);
        const shrineChanged =
          Boolean(snapshot.merchantNearby) !== Boolean(prev.merchantNearby);
        const speedChanged =
          (snapshot.gameSpeed ?? 1) !== (prev.gameSpeed ?? 1);
        const damageOriginChanged =
          (snapshot.lastDamageOrigin?.seq ?? 0) !== (prev.lastDamageOrigin?.seq ?? 0);
        store.push(snapshot);
        if (ultChanged || shrineChanged || speedChanged || damageOriginChanged) {
          store.flushNow();
        }
      },
      onLevelUpChoices: (choices: UpgradeChoice[]) => {
        store.flushNow();
        setBshopOpen(false);
        engineRef.current?.setBattlefieldShopOpen(false);
        const engineDraft = engineRef.current?.getDraftState();
        if (engineDraft && engineDraft.choices.length > 0) {
          setDraftState(engineDraft);
        } else {
          setDraftState({
            choices,
            rerollsLeft: 0,
            rerollsMax: 0,
            holdsLeft: 0,
            holdsMax: 0,
            heldChoiceId: null,
          });
        }
      },
      onChestOpen: (reward: ChestReward) => {
        store.flushNow();
        setBshopOpen(false);
        engineRef.current?.setBattlefieldShopOpen(false);
        setChest(reward);
      },
      onRunEnd: (result: RunResult) => {
        store.flushNow();
        const outcome = onRunCompleteRef.current(result);
        setDraftState(null);
        setChest(null);
        setPaused(false);
        setBshopOpen(false);
        setResultState({
          result: {
            ...result,
            newRecord: result.newRecord || outcome.isNewRecord,
            accountXpEarned: outcome.accountXpEarned,
            accountLevelBefore: outcome.accountLevelBefore,
            accountLevelAfter: outcome.accountLevelAfter,
          },
          outcome,
        });
      },
    };

    const engine = new GameEngine(canvas, character, stage, save, callbacks, {
      mode,
      reduceEffects: reduceEffectsRef.current,
      backgroundRun: backgroundRunRef.current,
    });

    engineRef.current = engine;
    engine.resize(window.innerWidth, window.innerHeight);
    engine.start();

    if (consumedRunRef.current !== runIdentity) {
      consumedRunRef.current = runIdentity;
      onConsumeRunConsumablesRef.current?.();
    }

    const handleResize = () => {
      engine.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      engine.destroy();
      engineRef.current = null;
    };
    // Intentionally start fresh only when the run identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  // Live-apply the reduce-effects setting.
  useEffect(() => {
    engineRef.current?.setReduceEffects(reduceEffects);
  }, [reduceEffects]);

  // Live-apply the background-run setting.
  useEffect(() => {
    engineRef.current?.setBackgroundRun(backgroundRun);
  }, [backgroundRun]);

  const blockingOverlay = Boolean(draftState || chest || resultState);

  const setBattlefieldShop = useCallback(
    (open: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (open) {
        if (blockingOverlay || paused) return;
        if (!engine.isPlayerNearMerchant()) return;
        const opened = engine.setBattlefieldShopOpen(true);
        if (!opened) return;
        store.flushNow();
        setBshopOpen(true);
        setBshopVersion((v) => v + 1);
      } else {
        engine.setBattlefieldShopOpen(false);
        store.flushNow();
        setBshopOpen(false);
      }
    },
    [blockingOverlay, paused, store],
  );

  const toggleBattlefieldShop = useCallback(() => {
    if (bshopOpen) {
      setBattlefieldShop(false);
    } else if (engineRef.current?.isPlayerNearMerchant()) {
      setBattlefieldShop(true);
    }
  }, [bshopOpen, setBattlefieldShop]);

  const togglePause = useCallback(() => {
    if (blockingOverlay) return;
    if (bshopOpen) {
      setBattlefieldShop(false);
      return;
    }
    const engine = engineRef.current;
    if (!engine) return;
    const next = !paused;
    engine.setPaused(next);
    store.flushNow();
    setPaused(next);
  }, [blockingOverlay, bshopOpen, paused, setBattlefieldShop, store]);

  const handleCycleSpeed = useCallback(() => {
    if (blockingOverlay || paused || bshopOpen) return;
    const engine = engineRef.current;
    if (!engine) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    const unlocked = engine.getUnlockedSpeeds();
    if (unlocked.length <= 1) {
      setSpeedLockedHintSeq((n) => n + 1);
      return;
    }
    engine.cycleGameSpeed();
    store.flushNow();
  }, [blockingOverlay, paused, bshopOpen, store]);

  // Esc / P pause, B Battlefield Shop & V Game Speed keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'v' || e.key === 'V') {
        if (e.repeat || blockingOverlay || paused || bshopOpen) return;
        e.preventDefault();
        handleCycleSpeed();
        return;
      }
      if (e.key === 'b' || e.key === 'B') {
        if (blockingOverlay || paused) return;
        e.preventDefault();
        toggleBattlefieldShop();
        return;
      }
      if (e.key === 'Escape') {
        if (blockingOverlay) return;
        e.preventDefault();
        if (bshopOpen) {
          setBattlefieldShop(false);
        } else {
          togglePause();
        }
        return;
      }
      if (e.key === 'p' || e.key === 'P') {
        if (blockingOverlay || bshopOpen) return;
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleCycleSpeed,
    togglePause,
    toggleBattlefieldShop,
    setBattlefieldShop,
    blockingOverlay,
    paused,
    bshopOpen,
  ]);

  const handleTriggerUltimate = useCallback(() => {
    if (blockingOverlay || paused || bshopOpen) return;
    engineRef.current?.triggerUltimate();
  }, [blockingOverlay, paused, bshopOpen]);

  const handleBuyBattlefieldItem = useCallback(
    (id: BattlefieldShopItemId) => {
      const ok = engineRef.current?.buyBattlefieldShopItem(id);
      if (ok) {
        store.flushNow();
        setBshopVersion((v) => v + 1);
      }
    },
    [store],
  );

  const handleSelectUpgrade = useCallback((choice: UpgradeChoice) => {
    setDraftState(null);
    engineRef.current?.applyUpgradeChoice(choice);
  }, []);

  const handleRerollDraft = useCallback(() => {
    const next = engineRef.current?.rerollDraft();
    if (next) {
      setDraftState(next);
    }
  }, []);

  const handleHoldDraftCard = useCallback((choiceId: string) => {
    const next = engineRef.current?.holdDraftCard(choiceId);
    if (next) {
      setDraftState(next);
    }
  }, []);

  const handleClaimChest = useCallback(() => {
    setChest(null);
    engineRef.current?.acknowledgeChest();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
    setPaused(false);
  }, []);

  const handleRetreat = useCallback(() => {
    setPaused(false);
    setBshopOpen(false);
    engineRef.current?.setBattlefieldShopOpen(false);
    engineRef.current?.abandonRun();
  }, []);

  const snap = store.getSnapshot();
  void bshopVersion;
  const bshopRunGold = bshopOpen ? (engineRef.current?.getRunGold() ?? snap.gold) : snap.gold;
  const bshopItems = bshopOpen ? (engineRef.current?.getBattlefieldShopItems() ?? []) : [];

  return (
    <div className={`game-screen ${reduceEffects ? 'fx-reduced' : ''}`}>
      <div ref={canvasHostRef} className="game-canvas-host">
        <canvas ref={canvasRef} className="game-canvas" />
      </div>

      <GameHud
        store={store}
        character={character}
        muted={muted}
        onToggleMute={onToggleMute}
        onTogglePause={togglePause}
        onCycleSpeed={handleCycleSpeed}
        speedLockedHintSeq={speedLockedHintSeq}
        onTriggerUltimate={handleTriggerUltimate}
        onOpenBattlefieldShop={toggleBattlefieldShop}
        hintKey={runIdentity}
      />

      <UltimateCutIn store={store} character={character} />

      {/* Overlays (chest first: it may arrive while a level-up is queued) */}
      {chest && !resultState && (
        <ChestRewardModal reward={chest} reduceEffects={reduceEffects} onClaim={handleClaimChest} />
      )}

      {draftState && draftState.choices.length > 0 && !chest && !resultState && (
        <LevelUpModal
          level={snap.level}
          draftState={draftState}
          onSelect={handleSelectUpgrade}
          onReroll={handleRerollDraft}
          onHold={handleHoldDraftCard}
        />
      )}

      {bshopOpen && !paused && !draftState && !chest && !resultState && (
        <BattlefieldShopModal
          runGold={bshopRunGold}
          items={bshopItems}
          merchantNearby={Boolean(snap.merchantNearby)}
          onBuy={handleBuyBattlefieldItem}
          onClose={() => setBattlefieldShop(false)}
        />
      )}

      {paused && !draftState && !chest && !resultState && (
        <PauseModal
          muted={muted}
          volume={volume}
          bgmMuted={bgmMuted}
          bgmVolume={bgmVolume}
          bgmTrack={snap.bgmTrack ?? bgmEngine.getCurrentTrack()}
          reduceEffects={reduceEffects}
          backgroundRun={backgroundRun}
          weapons={snap.weapons}
          passives={snap.passives}
          onResume={handleResume}
          onToggleMute={onToggleMute}
          onChangeVolume={onChangeVolume}
          onToggleBgmMute={onToggleBgmMute}
          onChangeBgmVolume={onChangeBgmVolume}
          onToggleReduceEffects={onToggleReduceEffects}
          onToggleBackgroundRun={onToggleBackgroundRun}
          onRetreat={handleRetreat}
        />
      )}

      {resultState && (
        <ResultModal
          result={resultState.result}
          mode={mode}
          account={account}
          unlocks={resultState.outcome.unlocks}
          isNewBestClear={resultState.outcome.isNewBestClear}
          reduceEffects={reduceEffects}
          onPlayAgain={onPlayAgain}
          onNextStage={onNextStage}
          onOpenTalents={onOpenTalentsFromResult}
          onReturnSetup={onReturnSetup}
        />
      )}
    </div>
  );
};
