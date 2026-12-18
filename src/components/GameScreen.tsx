import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CharacterDef,
  ChestReward,
  HudSnapshot,
  RunMode,
  RunResult,
  SaveData,
  StageDef,
  UpgradeChoice,
} from '../types/game';
import { CAMPAIGN_DURATION_SEC } from '../types/game';
import { GameEngine, type GameEngineCallbacks } from '../engine/GameEngine';
import { bgmEngine } from '../systems/bgmEngine';
import type { ProgressUnlock } from '../systems/saveManager';
import { LevelUpModal } from './LevelUpModal';
import { PauseModal } from './PauseModal';
import { ResultModal } from './ResultModal';
import { ChestRewardModal } from './ChestRewardModal';
import { GameHud } from './hud/GameHud';
import { HudStore } from './hud/hudStore';

export interface RunCompleteOutcome {
  isNewRecord: boolean;
  isNewBestClear: boolean;
  unlocks: ProgressUnlock[];
}

export interface GameScreenProps {
  character: CharacterDef;
  stage: StageDef;
  mode: RunMode;
  save: SaveData;
  runKey: number;
  muted: boolean;
  volume: number;
  bgmMuted: boolean;
  bgmVolume: number;
  reduceEffects: boolean;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleBgmMute: () => void;
  onChangeBgmVolume: (volume: number) => void;
  onConsumeRunConsumables?: () => void;
  onToggleReduceEffects: () => void;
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
  runKey,
  muted,
  volume,
  bgmMuted,
  bgmVolume,
  reduceEffects,
  onToggleMute,
  onChangeVolume,
  onToggleBgmMute,
  onChangeBgmVolume,
  onConsumeRunConsumables,
  onToggleReduceEffects,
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

  const [levelUpChoices, setLevelUpChoices] = useState<UpgradeChoice[] | null>(null);
  const [chest, setChest] = useState<ChestReward | null>(null);
  const [paused, setPaused] = useState(false);
  const [resultState, setResultState] = useState<ResultState | null>(null);

  const reduceEffectsRef = useRef(reduceEffects);
  reduceEffectsRef.current = reduceEffects;

  // Mount & manage GameEngine lifecycle
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setLevelUpChoices(null);
    setChest(null);
    setPaused(false);
    setResultState(null);

    const callbacks: GameEngineCallbacks = {
      onHudUpdate: (snapshot: HudSnapshot) => {
        store.push(snapshot);
      },
      onLevelUpChoices: (choices: UpgradeChoice[]) => {
        store.flushNow();
        setLevelUpChoices(choices);
      },
      onChestOpen: (reward: ChestReward) => {
        store.flushNow();
        setChest(reward);
      },
      onRunEnd: (result: RunResult) => {
        store.flushNow();
        const outcome = onRunCompleteRef.current(result);
        setLevelUpChoices(null);
        setChest(null);
        setPaused(false);
        setResultState({
          result: { ...result, newRecord: result.newRecord || outcome.isNewRecord },
          outcome,
        });
      },
    };

    const engine = new GameEngine(canvas, character, stage, save, callbacks, {
      mode,
      reduceEffects: reduceEffectsRef.current,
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

  const blockingOverlay = Boolean(levelUpChoices || chest || resultState);

  const togglePause = useCallback(() => {
    if (blockingOverlay) return;
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.isPaused();
    engine.setPaused(next);
    store.flushNow();
    setPaused(next);
  }, [blockingOverlay, store]);

  // Esc / P pause keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (blockingOverlay) return;
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePause, blockingOverlay]);

  const handleSelectUpgrade = useCallback((choice: UpgradeChoice) => {
    setLevelUpChoices(null);
    engineRef.current?.applyUpgradeChoice(choice);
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
    engineRef.current?.abandonRun();
  }, []);

  const snap = store.getSnapshot();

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
        hintKey={runIdentity}
      />

      {/* Overlays (chest first: it may arrive while a level-up is queued) */}
      {chest && !resultState && (
        <ChestRewardModal reward={chest} reduceEffects={reduceEffects} onClaim={handleClaimChest} />
      )}

      {levelUpChoices && levelUpChoices.length > 0 && !chest && !resultState && (
        <LevelUpModal level={snap.level} choices={levelUpChoices} onSelect={handleSelectUpgrade} />
      )}

      {paused && !levelUpChoices && !chest && !resultState && (
        <PauseModal
          muted={muted}
          volume={volume}
          bgmMuted={bgmMuted}
          bgmVolume={bgmVolume}
          bgmTrack={snap.bgmTrack ?? bgmEngine.getCurrentTrack()}
          reduceEffects={reduceEffects}
          weapons={snap.weapons}
          passives={snap.passives}
          onResume={handleResume}
          onToggleMute={onToggleMute}
          onChangeVolume={onChangeVolume}
          onToggleBgmMute={onToggleBgmMute}
          onChangeBgmVolume={onChangeBgmVolume}
          onToggleReduceEffects={onToggleReduceEffects}
          onRetreat={handleRetreat}
        />
      )}

      {resultState && (
        <ResultModal
          result={resultState.result}
          mode={mode}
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
