import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AccountProgress,
  BattlefieldShopItemId,
  BossLootOffer,
  CameraFovMode,
  CharacterDef,
  ChestReward,
  CoopEngineBridge,
  DraftState,
  EvolutionOffer,
  EvolutionTalentDef,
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
import { getEquippedSkin } from '../systems/saveManager';
import { bgmEngine } from '../systems/bgmEngine';
import { soundEngine } from '../systems/soundEngine';
import type { ProgressUnlock } from '../systems/saveManager';
import { BattlefieldShopModal } from './BattlefieldShopModal';
import { BossLootModal } from './BossLootModal';
import { EvolutionModal } from './EvolutionModal';
import { LevelUpModal } from './LevelUpModal';
import { PauseModal } from './PauseModal';
import { ResultModal } from './ResultModal';
import { ScreenPostFx } from './ScreenPostFx';
import { ChestRewardModal } from './ChestRewardModal';
import { TabInspectorModal } from './TabInspectorModal';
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
  keysEarned?: number;
  firstClearKeyReward?: boolean;
  starsEarnedThisRun?: 0 | 1 | 2 | 3;
  newlyClaimedStarTiers?: number[];
  starBonusGold?: number;
  starBonusXp?: number;
}

export interface GameScreenProps {
  character: CharacterDef;
  stage: StageDef;
  mode: RunMode;
  save: SaveData;
  account: AccountProgress;
  runKey: number;
  coopBridge?: CoopEngineBridge | null;
  coopSeed?: number | null;
  muted: boolean;
  volume: number;
  bgmMuted: boolean;
  bgmVolume: number;
  reduceEffects: boolean;
  backgroundRun: boolean;
  cameraFov: CameraFovMode;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onToggleBgmMute: () => void;
  onChangeBgmVolume: (volume: number) => void;
  onConsumeRunConsumables?: () => void;
  onToggleReduceEffects: () => void;
  onToggleBackgroundRun: () => void;
  onChangeCameraFov: (mode: CameraFovMode) => void;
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
    evolutionStage: 0,
    evolutionTalents: [],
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
  coopBridge = null,
  coopSeed = null,
  muted,
  volume,
  bgmMuted,
  bgmVolume,
  reduceEffects,
  backgroundRun,
  cameraFov,
  onToggleMute,
  onChangeVolume,
  onToggleBgmMute,
  onChangeBgmVolume,
  onConsumeRunConsumables,
  onToggleReduceEffects,
  onToggleBackgroundRun,
  onChangeCameraFov,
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
  const runIdentity = `${runKey}|${character.id}|${stage.id}|${mode}|${coopSeed ?? 'solo'}`;
  const store = useMemo(
    () => new HudStore(createInitialHud(character, mode, save)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runIdentity],
  );
  useEffect(() => () => store.dispose(), [store]);

  const [draftState, setDraftState] = useState<DraftState | null>(null);
  const [evolutionOffer, setEvolutionOffer] = useState<EvolutionOffer | null>(null);
  const [chest, setChest] = useState<ChestReward | null>(null);
  const [bossLootOffer, setBossLootOffer] = useState<BossLootOffer | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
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
    setEvolutionOffer(null);
    setChest(null);
    setBossLootOffer(null);
    setInspectorOpen(false);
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
        const gearCountChanged =
          (snapshot.equippedGearCount ?? 0) !== (prev.equippedGearCount ?? 0);
        const evoChanged =
          (snapshot.evolutionStage ?? 0) !== (prev.evolutionStage ?? 0) ||
          (snapshot.evolutionTalents?.length ?? 0) !== (prev.evolutionTalents?.length ?? 0);
        store.push(snapshot);
        if (
          ultChanged ||
          shrineChanged ||
          speedChanged ||
          damageOriginChanged ||
          gearCountChanged ||
          evoChanged
        ) {
          store.flushNow();
        }
      },
      onLevelUpChoices: (choices: UpgradeChoice[]) => {
        store.flushNow();
        setBshopOpen(false);
        engineRef.current?.setBattlefieldShopOpen(false);
        setInspectorOpen(false);
        engineRef.current?.setInspectorOpen(false);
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
        setInspectorOpen(false);
        engineRef.current?.setInspectorOpen(false);
        setChest(reward);
      },
      onBossLootOffer: (offer: BossLootOffer | null) => {
        store.flushNow();
        if (offer) {
          setBshopOpen(false);
          engineRef.current?.setBattlefieldShopOpen(false);
          setInspectorOpen(false);
          engineRef.current?.setInspectorOpen(false);
        }
        setBossLootOffer(offer);
      },
      onEvolutionOffer: (offer: EvolutionOffer | null) => {
        store.flushNow();
        if (offer) {
          setBshopOpen(false);
          engineRef.current?.setBattlefieldShopOpen(false);
          setInspectorOpen(false);
          engineRef.current?.setInspectorOpen(false);
        }
        setEvolutionOffer(offer);
      },
      onRunEnd: (result: RunResult) => {
        store.flushNow();
        const outcome = onRunCompleteRef.current(result);
        setDraftState(null);
        setEvolutionOffer(null);
        setChest(null);
        setBossLootOffer(null);
        setInspectorOpen(false);
        setPaused(false);
        setBshopOpen(false);
        setResultState({
          result: {
            ...result,
            newRecord: result.newRecord || outcome.isNewRecord,
            accountXpEarned: outcome.accountXpEarned,
            accountLevelBefore: outcome.accountLevelBefore,
            accountLevelAfter: outcome.accountLevelAfter,
            keysEarned: outcome.keysEarned ?? 0,
            starsEarnedThisRun: outcome.starsEarnedThisRun ?? 0,
            newlyClaimedStarTiers: outcome.newlyClaimedStarTiers ?? [],
            starBonusGold: outcome.starBonusGold ?? 0,
            starBonusXp: outcome.starBonusXp ?? 0,
          },
          outcome,
        });
      },
    };

    const engine = new GameEngine(canvas, character, stage, save, callbacks, {
      mode,
      reduceEffects: reduceEffectsRef.current,
      backgroundRun: backgroundRunRef.current,
      seed: coopSeed ?? undefined,
      coopBridge: coopBridge ?? null,
    });

    const syncCanvasSize = () => {
      const host = canvasHostRef.current;
      const rect = host?.getBoundingClientRect();
      const vv = window.visualViewport;
      const w = Math.round(rect && rect.width > 0 ? rect.width : (vv?.width ?? window.innerWidth));
      const h = Math.round(rect && rect.height > 0 ? rect.height : (vv?.height ?? window.innerHeight));
      engine.resize(w, h);
    };

    engineRef.current = engine;
    syncCanvasSize();
    engine.start();

    if (consumedRunRef.current !== runIdentity) {
      consumedRunRef.current = runIdentity;
      onConsumeRunConsumablesRef.current?.();
    }

    const hostEl = canvasHostRef.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && hostEl
        ? new ResizeObserver(() => syncCanvasSize())
        : null;
    if (resizeObserver && hostEl) {
      resizeObserver.observe(hostEl);
    }

    window.addEventListener('resize', syncCanvasSize);
    window.addEventListener('orientationchange', syncCanvasSize);
    window.visualViewport?.addEventListener('resize', syncCanvasSize);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', syncCanvasSize);
      window.removeEventListener('orientationchange', syncCanvasSize);
      window.visualViewport?.removeEventListener('resize', syncCanvasSize);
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

  // Live-apply the battlefield camera FOV setting.
  useEffect(() => {
    engineRef.current?.setCameraFov(cameraFov);
  }, [cameraFov]);

  const blockingOverlay = Boolean(draftState || evolutionOffer || chest || bossLootOffer || resultState);
  const inspectorBlocked = Boolean(evolutionOffer || chest || bossLootOffer || resultState);

  const setInspector = useCallback(
    (open: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (open) {
        if (inspectorBlocked || paused || bshopOpen) return;
        engine.setInspectorOpen(true);
        store.flushNow();
        setInspectorOpen(true);
      } else {
        engine.setInspectorOpen(false);
        store.flushNow();
        setInspectorOpen(false);
      }
    },
    [inspectorBlocked, paused, bshopOpen, store],
  );

  const toggleInspector = useCallback(() => {
    setInspector(!inspectorOpen);
  }, [inspectorOpen, setInspector]);

  const setBattlefieldShop = useCallback(
    (open: boolean) => {
      const engine = engineRef.current;
      if (!engine) return;
      if (open) {
        if (blockingOverlay || paused || inspectorOpen) return;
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
    [blockingOverlay, paused, inspectorOpen, store],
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
    if (inspectorOpen) {
      setInspector(false);
      return;
    }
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
  }, [blockingOverlay, inspectorOpen, bshopOpen, paused, setInspector, setBattlefieldShop, store]);

  const handleCycleSpeed = useCallback(() => {
    if (blockingOverlay || paused || bshopOpen || inspectorOpen) return;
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
  }, [blockingOverlay, paused, bshopOpen, inspectorOpen, store]);

  // Tab Inspector, Esc / P pause, B Battlefield Shop & V Game Speed keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.repeat || inspectorBlocked || paused || bshopOpen) return;
        soundEngine.unlock();
        soundEngine.playUiClick();
        toggleInspector();
        return;
      }
      if (e.key === 'v' || e.key === 'V') {
        if (e.repeat || blockingOverlay || paused || bshopOpen || inspectorOpen) return;
        e.preventDefault();
        handleCycleSpeed();
        return;
      }
      if (e.key === 'b' || e.key === 'B') {
        if (blockingOverlay || paused || inspectorOpen) return;
        e.preventDefault();
        toggleBattlefieldShop();
        return;
      }
      if (e.key === 'Escape') {
        if (inspectorOpen) {
          e.preventDefault();
          soundEngine.playUiClick();
          setInspector(false);
          return;
        }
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
        if (blockingOverlay || bshopOpen || inspectorOpen) return;
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleCycleSpeed,
    togglePause,
    toggleInspector,
    setInspector,
    toggleBattlefieldShop,
    setBattlefieldShop,
    blockingOverlay,
    inspectorBlocked,
    paused,
    bshopOpen,
    inspectorOpen,
  ]);

  const handleTriggerUltimate = useCallback(() => {
    if (blockingOverlay || paused || bshopOpen || inspectorOpen) return;
    engineRef.current?.triggerUltimate();
  }, [blockingOverlay, paused, bshopOpen, inspectorOpen]);

  const handleTriggerDash = useCallback(() => {
    if (blockingOverlay || paused || bshopOpen || inspectorOpen) return;
    engineRef.current?.triggerDash();
  }, [blockingOverlay, paused, bshopOpen, inspectorOpen]);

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

  const handleSelectEvolution = useCallback(
    (talent: EvolutionTalentDef) => {
      setEvolutionOffer(null);
      engineRef.current?.selectEvolutionTalent(talent.id);
      store.flushNow();
    },
    [store],
  );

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

  const handleResolveBossLoot = useCallback(
    (action: 'equip' | 'sell') => {
      setBossLootOffer(null);
      engineRef.current?.resolveBossLoot(action);
      store.flushNow();
    },
    [store],
  );

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
    setPaused(false);
  }, []);

  const handleRetreat = useCallback(() => {
    setPaused(false);
    setBshopOpen(false);
    setInspectorOpen(false);
    setBossLootOffer(null);
    engineRef.current?.setBattlefieldShopOpen(false);
    engineRef.current?.setInspectorOpen(false);
    engineRef.current?.abandonRun();
  }, []);

  const snap = store.getSnapshot();
  void bshopVersion;
  const bshopRunGold = bshopOpen ? (engineRef.current?.getRunGold() ?? snap.gold) : snap.gold;
  const bshopItems = bshopOpen ? (engineRef.current?.getBattlefieldShopItems() ?? []) : [];
  const statsSnapshot = inspectorOpen
    ? (engineRef.current?.getPlayerStatsSnapshot() ?? null)
    : null;
  const inspectorRunGold = inspectorOpen ? (engineRef.current?.getRunGold() ?? snap.gold) : snap.gold;

  return (
    <div className={`game-screen ${reduceEffects ? 'fx-reduced' : ''}`}>
      <div ref={canvasHostRef} className="game-canvas-host">
        <canvas ref={canvasRef} className="game-canvas" />
      </div>

      <ScreenPostFx store={store} reduceEffects={reduceEffects} />

      <GameHud
        store={store}
        character={character}
        muted={muted}
        onToggleMute={onToggleMute}
        onTogglePause={togglePause}
        onToggleInspector={toggleInspector}
        onCycleSpeed={handleCycleSpeed}
        speedLockedHintSeq={speedLockedHintSeq}
        onTriggerUltimate={handleTriggerUltimate}
        onTriggerDash={handleTriggerDash}
        onOpenBattlefieldShop={toggleBattlefieldShop}
        hintKey={runIdentity}
      />

      <UltimateCutIn
        store={store}
        character={character}
        equippedSkinId={getEquippedSkin(save, character.id)}
      />

      {/* Overlays (chest first: it may arrive while a level-up is queued) */}
      {chest && !resultState && (
        <ChestRewardModal reward={chest} reduceEffects={reduceEffects} onClaim={handleClaimChest} />
      )}

      {bossLootOffer && !chest && !resultState && (
        <BossLootModal offer={bossLootOffer} onResolve={handleResolveBossLoot} />
      )}

      {evolutionOffer && !chest && !bossLootOffer && !resultState && (
        <EvolutionModal
          character={character}
          offer={evolutionOffer}
          onSelect={handleSelectEvolution}
        />
      )}

      {draftState && draftState.choices.length > 0 && !evolutionOffer && !chest && !bossLootOffer && !resultState && (
        <LevelUpModal
          level={snap.level}
          draftState={draftState}
          inspectorOpen={inspectorOpen}
          onOpenInspector={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            setInspector(true);
          }}
          onSelect={handleSelectUpgrade}
          onReroll={handleRerollDraft}
          onHold={handleHoldDraftCard}
        />
      )}

      {inspectorOpen && statsSnapshot && !paused && !bshopOpen && !inspectorBlocked && (
        <TabInspectorModal
          character={character}
          stats={statsSnapshot}
          weapons={snap.weapons}
          passives={snap.passives}
          weaponSlots={snap.weaponSlots}
          passiveSlots={snap.passiveSlots}
          runGold={inspectorRunGold}
          runLevel={snap.level}
          account={account}
          save={save}
          isOverDraft={Boolean(draftState && draftState.choices.length > 0)}
          onClose={() => setInspector(false)}
        />
      )}

      {bshopOpen && !paused && !inspectorOpen && !blockingOverlay && (
        <BattlefieldShopModal
          runGold={bshopRunGold}
          items={bshopItems}
          merchantNearby={Boolean(snap.merchantNearby)}
          onBuy={handleBuyBattlefieldItem}
          onClose={() => setBattlefieldShop(false)}
        />
      )}

      {paused && !blockingOverlay && (
        <PauseModal
          muted={muted}
          volume={volume}
          bgmMuted={bgmMuted}
          bgmVolume={bgmVolume}
          bgmTrack={snap.bgmTrack ?? bgmEngine.getCurrentTrack()}
          reduceEffects={reduceEffects}
          backgroundRun={backgroundRun}
          cameraFov={cameraFov}
          weapons={snap.weapons}
          passives={snap.passives}
          onResume={handleResume}
          onToggleMute={onToggleMute}
          onChangeVolume={onChangeVolume}
          onToggleBgmMute={onToggleBgmMute}
          onChangeBgmVolume={onChangeBgmVolume}
          onToggleReduceEffects={onToggleReduceEffects}
          onToggleBackgroundRun={onToggleBackgroundRun}
          onChangeCameraFov={onChangeCameraFov}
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
