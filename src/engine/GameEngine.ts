import { ENEMY_ARCHETYPES } from '../data/stages';
import { computeTalentBonuses, type ComputedTalentBonuses } from '../data/talents';
import { PASSIVES, PASSIVE_LIST, WEAPONS, WEAPON_LIST } from '../data/weapons';
import { soundEngine } from '../systems/soundEngine';
import {
  BOSS_INTERVAL_SEC,
  CAMPAIGN_DURATION_SEC,
  type ActivePassiveSlot,
  type ActiveWeaponSlot,
  type BossDef,
  type BossWarningInfo,
  type CharacterDef,
  type ChestReward,
  type ChestRewardItem,
  type DifficultyRampDef,
  type EffectEntity,
  type EnemyArchetypeId,
  type EnemyEntity,
  type EnemyProjectileEntity,
  type EngineWorldState,
  type GameEngineOptions,
  type GameEventDef,
  type HudSnapshot,
  type LocalizedText,
  type OrbitalEntity,
  type PerfStats,
  type PickupEntity,
  type PickupKind,
  type ProjectileEntity,
  type RewardChestDef,
  type RewardChestId,
  type RewardEntry,
  type RewardKind,
  type RunMode,
  type RunResult,
  type RunTimerState,
  type SaveData,
  type StageDef,
  type StageWave,
  type UpgradeChoice,
  type WeaponDef,
  type WeaponId,
} from '../types/game';
import { FxDirector, FxPresets, emitLegacy, renderDpr, renderGameFrameFx, tierForDamage } from './fx';
import type { RenderFrameState, SanctuaryAuraState, VirtualJoystickState } from './renderer';
import { BossDirector, type BossRuntime } from './systems/bossDirector';
import {
  BOSS_WARNING_LEAD_SEC,
  autoScheduleEvents,
  bossForSlot,
  computeRamp,
  createRampValues,
  resolveRamp,
  resolveSchedule,
  sanitizeFixedSchedule,
  type ScheduledBoss,
} from './systems/campaign';
import { resolveStageContent, type ResolvedStageContent } from './systems/content';
import { endlessBossScale } from './systems/contentSource';
import { compactInPlace, createRng, normalizeAngle, Pool, SpatialHash } from './systems/core';
import { EventDirector, type EventHost } from './systems/eventDirector';
import { HazardDirector } from './systems/hazardDirector';
import type { SpecialSpawn } from './systems/host';
import { TelegraphSystem } from './systems/telegraphs';

export interface GameEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelUpChoices: (choices: UpgradeChoice[]) => void;
  onRunEnd: (result: RunResult) => void;
  /** Reward chest opened: engine pauses until acknowledgeChest(). Absent = auto-continue. */
  onChestOpen?: (reward: ChestReward) => void;
}

interface EffectiveStats {
  maxHp: number;
  moveSpeed: number;
  mightMul: number;
  armor: number;
  cooldownMul: number;
  areaMul: number;
  pickupRadius: number;
  hpRegen: number;
  goldGainMul: number;
  xpGainMul: number;
  projectileBonus: number;
}

/** Engine-internal enemy fields (never read by render). */
interface SimEnemy extends EnemyEntity {
  orbitCd: number;
  despawned: boolean;
}

interface SimProjectile extends ProjectileEntity {
  homingRef: EnemyEntity | null;
}

// ---- tuning / caps ----
const STEP_SEC = 1 / 60;
const MAX_STEPS_PER_FRAME = 3;
const BASE_WEAPON_SLOTS = 4;
const BASE_PASSIVE_SLOTS = 4;
const MAX_SLOTS = 6;
const HARD_MAX_ENEMIES = 560;
const MAX_PICKUPS = 360;
const GEM_MERGE_THRESHOLD = 160;
const MAX_PROJECTILES = 700;
const MAX_ENEMY_PROJECTILES = 520;
const MAX_EFFECTS = 180;
const HUD_INTERVAL_SEC = 0.1;
const HIT_FX_BUDGET_PER_STEP = 36;
const DAMAGE_NUMBER_BUDGET_PER_STEP = 18;
const STRESS_ENEMY_TARGET = 450;
const TRAIL_LEN = 7;


function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function xpRequiredForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return Math.round(12 + n * 9 + Math.pow(n, 1.35) * 3.5);
}

function readFlag(name: string): boolean {
  try {
    if (typeof location === 'undefined') return false;
    const v = new URLSearchParams(location.search).get(name);
    return v === '1' || v === 'true';
  } catch {
    return false;
  }
}

const L = (zh: string, en: string, ja: string): LocalizedText => ({ 'zh-TW': zh, en, ja });

const REWARD_META: Record<RewardKind, { icon: string; color: string }> = {
  multi_level_up: { icon: '⬆', color: '#a5b4fc' },
  weapon_evolution: { icon: '⚔', color: '#f472b6' },
  extra_slot: { icon: '➕', color: '#34d399' },
  big_gold: { icon: '🪙', color: '#fbbf24' },
  full_heal: { icon: '✚', color: '#6ee7b7' },
  max_hp_up: { icon: '❤', color: '#fb7185' },
  might_up: { icon: '✦', color: '#f59e0b' },
  magnet: { icon: '🧲', color: '#38bdf8' },
  revive: { icon: '☥', color: '#fde68a' },
};

export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly character: CharacterDef;
  private readonly stage: StageDef;
  private readonly save: SaveData;
  private readonly callbacks: GameEngineCallbacks;
  private readonly talentBonuses: ComputedTalentBonuses;
  private readonly fx: FxDirector;

  // Mode & flags
  private readonly mode: RunMode;
  private readonly perfEnabled: boolean;
  private readonly stress: boolean;
  private reduceEffects: boolean;
  private readonly rng: () => number;

  // Content
  private readonly content: ResolvedStageContent;
  private readonly ramp: DifficultyRampDef;
  private readonly rampNow = createRampValues();

  // Viewport
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private adaptiveScale = 1.0;
  private lowFpsTimer = 0;
  private highFpsTimer = 0;
  private realFrameMs = 16.67;
  private lastAdaptiveResizeMs = -Infinity;

  // Lifecycle & timing
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private accumulator = 0;
  private simTime = 0;
  private elapsedSec = 0;
  private hudTimer = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private userPaused = false;
  private awaitingUpgrade = false;
  private awaitingChest = false;
  private ended = false;
  private destroyed = false;

  // Player state
  private playerX = 0;
  private playerY = 0;
  private playerVx = 0;
  private playerVy = 0;
  private extVx = 0;
  private extVy = 0;
  private readonly playerRadius = 18;
  private facingX = 1;
  private faceX = 0;
  private faceY = 1;
  private walkPhase = 0;
  private hp = 100;
  private maxHp = 100;
  private hitFlashTimer = 0;
  private invulnTimer = 0;
  private regenCarry = 0;
  private xp = 0;
  private xpToNext = xpRequiredForLevel(1);
  private level = 1;
  private pendingDrafts = 0;
  private kills = 0;
  private goldCollected = 0;
  private milestoneBonus = 0;
  private revivesLeft = 0;
  private bonusMaxHp = 0;
  private bonusMight = 0;
  private weaponSlots = BASE_WEAPON_SLOTS;
  private passiveSlots = BASE_PASSIVE_SLOTS;
  private chestsOpened = 0;
  private bossesDefeated = 0;

  // Character sprite
  private playerSprite: HTMLImageElement | null = null;
  private playerSpriteLoaded = false;

  // Build state
  private weapons: ActiveWeaponSlot[] = [];
  private passives: ActivePassiveSlot[] = [];
  private weaponCooldowns: Map<WeaponId, number> = new Map();
  private orbitalAngle = 0;
  private sanctuaryTickTimer = 0;
  private statsCache: EffectiveStats | null = null;
  private readonly sanctuaryAura: SanctuaryAuraState = {
    active: false,
    radius: 0,
    pulsePhase: 0,
    color: '#f59e0b',
    accent: '#fef3c7',
  };

  // Camera & juice
  private cameraX = 0;
  private cameraY = 0;
  private readonly screenFlash = { color: '#f43f5e', alpha: 0 };
  private bannerText: LocalizedText | null = null;
  private bannerTimer = 0;

  // World entities (pooled, mutated in place; array references are stable)
  private nextEntityId = 1;
  private readonly enemies: SimEnemy[] = [];
  private readonly orbitals: OrbitalEntity[] = [];
  private readonly projectiles: SimProjectile[] = [];
  private readonly enemyProjectiles: EnemyProjectileEntity[] = [];
  private readonly effects: EffectEntity[] = [];
  private readonly pendingEffects: EffectEntity[] = [];
  private readonly pickups: PickupEntity[] = [];
  private readonly enemyPool = new Pool<SimEnemy>(() => ({}) as SimEnemy);
  private readonly projPool = new Pool<SimProjectile>(
    () => ({ hitSet: new Set<number>(), trail: [] }) as unknown as SimProjectile
  );
  private readonly eprojPool = new Pool<EnemyProjectileEntity>(() => ({}) as EnemyProjectileEntity);
  private readonly effectPool = new Pool<EffectEntity>(() => ({}) as EffectEntity);
  private readonly pickupPool = new Pool<PickupEntity>(() => ({}) as PickupEntity);
  private readonly trailPointPool: Array<{ x: number; y: number }> = [];
  private readonly hash = new SpatialHash<SimEnemy>(64, 12, 1024);
  private readonly scratchA: SimEnemy[] = [];
  private readonly scratchB: SimEnemy[] = [];
  private readonly targetsOut: SimEnemy[] = [];
  private readonly targetsScore: number[] = [];
  private readonly gemGrid = new Map<number, PickupEntity>();
  private gemMergeTimer = 0;

  // Campaign / bosses / events / hazards
  private readonly telegraphs = new TelegraphSystem(160);
  private readonly bossDirector: BossDirector;
  private readonly eventDirector: EventDirector;
  private readonly hazardDirector: HazardDirector;
  private readonly host: EventHost;
  private nextBossSlot = 1;
  private warnedSlot = 0;
  private finalBossSpawnedAtSec: number | null = null;
  private finalBossTimeSec = 0;
  private scheduledLoops = 0;
  private spawnTimer = 0.4;
  private lastEndlessMinute = 0;
  private bossWarning: BossWarningInfo | null = null;

  // Budgets & throttles
  private hitFxBudget = HIT_FX_BUDGET_PER_STEP;
  private dmgNumBudget = DAMAGE_NUMBER_BUDGET_PER_STEP;
  private lastHitSfx = -1;
  private lastKillSfx = -1;
  private lastXpSfx = -1;

  // Perf
  private perfUpdateMs = 0;
  private perfRenderMs = 0;
  private perfFrameMs = 0;
  private perfSteps = 0;
  private readonly perfStats: PerfStats = {
    fps: 0,
    frameMs: 0,
    updateMs: 0,
    renderMs: 0,
    stepsPerFrame: 0,
    enemies: 0,
    projectiles: 0,
    enemyProjectiles: 0,
    pickups: 0,
    effects: 0,
    particles: 0,
    hazards: 0,
    stress: false,
  };

  // Render state (one object reused every frame)
  private readonly timerState: RunTimerState;
  private readonly world: EngineWorldState;
  private readonly frameState: RenderFrameState & { world: EngineWorldState };

  // Input state
  private readonly keysDown: Set<string> = new Set();
  private activePointerId: number | null = null;
  private readonly joystick: VirtualJoystickState = {
    active: false,
    originX: 0,
    originY: 0,
    currX: 0,
    currY: 0,
    maxRadius: 56,
  };

  // Bound event listeners
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleBlurBound: () => void;
  private readonly handlePointerDownBound: (e: PointerEvent) => void;
  private readonly handlePointerMoveBound: (e: PointerEvent) => void;
  private readonly handlePointerUpBound: (e: PointerEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    character: CharacterDef,
    stage: StageDef,
    save: SaveData,
    callbacks: GameEngineCallbacks,
    options?: GameEngineOptions
  ) {
    this.canvas = canvas;
    const context =
      canvas.getContext('2d', { alpha: false, desynchronized: true }) ??
      canvas.getContext('2d', { alpha: false }) ??
      canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D rendering context for Pantheon Survivors');
    }
    this.ctx = context;
    this.character = character;
    this.stage = stage;
    this.save = save;
    this.callbacks = callbacks;
    this.fx = new FxDirector(import.meta.env.BASE_URL, this.stage.theme);

    this.mode = options?.mode ?? (stage.isEndless ? 'endless' : 'campaign');
    this.perfEnabled = options?.perf ?? readFlag('perf');
    this.stress = options?.stress ?? readFlag('stress');
    this.reduceEffects = options?.reduceEffects ?? !!save.settings?.reduceEffects;
    const seed = options?.seed ?? (this.stress ? 1337 : (Math.random() * 0x7fffffff) | 0);
    this.rng = createRng(seed);
    this.applyQuality();

    this.talentBonuses = computeTalentBonuses(save.talents);
    this.revivesLeft = this.talentBonuses.revivals;

    // Content & campaign systems
    this.content = resolveStageContent(stage);
    this.ramp = resolveRamp(this.content.campaign.ramp);
    const schedule = resolveSchedule(this.content.campaign.schedule);
    this.host = this.createHost();
    this.bossDirector = new BossDirector(this.telegraphs, {
      onPhase: (rt) => this.onBossPhase(rt),
    });
    this.hazardDirector = new HazardDirector(this.content.hazard, this.telegraphs);
    this.eventDirector = new EventDirector(
      this.content.events,
      this.telegraphs,
      this.hazardDirector,
      schedule.bossClearanceSec
    );
    this.scheduleEventLoop(0);

    // Starting weapon at Lv 1
    this.weapons = [{ id: character.startingWeapon, level: 1 }];
    this.weaponCooldowns.set(character.startingWeapon, 0.25);
    this.onBuildChanged();

    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;

    this.timerState = {
      mode: this.mode,
      phase: this.mode === 'endless' ? 'endless' : 'countdown',
      elapsedSec: 0,
      displaySec: this.mode === 'endless' ? 0 : CAMPAIGN_DURATION_SEC,
      countingUp: this.mode === 'endless',
      campaignDurationSec: CAMPAIGN_DURATION_SEC,
      overtimeSec: 0,
      nextBossAtSec: BOSS_INTERVAL_SEC,
    };
    this.world = {
      stageId: stage.id,
      mode: this.mode,
      runPhase: this.timerState.phase,
      timer: this.timerState,
      faceX: 0,
      faceY: 1,
      telegraphs: this.telegraphs.states,
      hazards: this.hazardDirector.states,
      eventObjects: this.eventDirector.objects,
      bosses: this.bossDirector.hud,
      visionRadius: null,
      tint: null,
      reduceEffects: this.reduceEffects,
    };
    this.frameState = {
      width: this.width,
      height: this.height,
      time: 0,
      cameraX: 0,
      cameraY: 0,
      shakeX: 0,
      shakeY: 0,
      theme: this.stage.theme,
      player: {
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: this.playerRadius,
        facingX: 1,
        faceX: 0,
        faceY: 1,
        hp: this.hp,
        maxHp: this.maxHp,
        hitFlashTimer: 0,
        invulnTimer: 0,
        walkPhase: 0,
        character: this.character,
        sprite: null,
        spriteLoaded: false,
      },
      enemies: this.enemies,
      orbitals: this.orbitals,
      projectiles: this.projectiles,
      enemyProjectiles: this.enemyProjectiles,
      effects: this.effects,
      pickups: this.pickups,
      joystick: this.joystick,
      sanctuaryAura: this.sanctuaryAura,
      screenFlash: this.screenFlash,
      world: this.world,
    };

    if (this.stress) this.setupStress();

    this.preloadCharacterSprite();

    const rect = canvas.getBoundingClientRect();
    this.resize(
      Math.max(320, Math.round(rect.width || window.innerWidth)),
      Math.max(240, Math.round(rect.height || window.innerHeight))
    );

    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleBlurBound = this.clearInputs.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);

    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleBlurBound);
    canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    window.addEventListener('pointercancel', this.handlePointerUpBound);

    canvas.style.touchAction = 'none';
  }

  private preloadCharacterSprite(): void {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      this.playerSpriteLoaded = true;
    };
    img.onerror = () => {
      this.playerSpriteLoaded = false;
    };
    img.src = `${import.meta.env.BASE_URL}${this.character.sprites.chibi}`;
    this.playerSprite = img;
  }

  // ==================== PUBLIC API ====================

  public start(): void {
    if (this.destroyed || this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    this.emitHud();
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleBlurBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('pointercancel', this.handlePointerUpBound);
  }

  public setPaused(paused: boolean): void {
    this.userPaused = paused;
    if (paused) {
      this.clearInputs();
    } else {
      this.lastFrameMs = performance.now();
    }
  }

  public isPaused(): boolean {
    return this.userPaused || this.awaitingUpgrade || this.awaitingChest;
  }

  public setReduceEffects(reduce: boolean): void {
    this.reduceEffects = reduce;
    this.world.reduceEffects = reduce;
    this.applyQuality();
    this.resize(this.width, this.height);
  }

  /** UI finished showing the chest reward screen. */
  public acknowledgeChest(): void {
    if (!this.awaitingChest) return;
    this.awaitingChest = false;
    this.lastFrameMs = performance.now();
    this.continueDrafts();
    this.emitHud();
  }

  public getPerfStats(): PerfStats {
    this.refreshPerfStats();
    return this.perfStats;
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(320, Math.floor(width));
    this.height = Math.max(240, Math.floor(height));
    this.dpr = Math.min(2, renderDpr(this.width, this.height, this.adaptiveScale));
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public abandonRun(): void {
    if (this.ended) return;
    this.finishRun(false);
  }

  public applyUpgradeChoice(choice: UpgradeChoice): void {
    if (this.ended) return;

    const prevMaxHp = this.maxHp;

    if (choice.kind === 'weapon_new' && choice.weaponId) {
      if (this.weapons.length < this.weaponSlots && !this.weapons.some((w) => w.id === choice.weaponId)) {
        this.weapons.push({ id: choice.weaponId, level: 1 });
        this.weaponCooldowns.set(choice.weaponId, 0.15);
      }
    } else if (choice.kind === 'weapon_upgrade' && choice.weaponId) {
      const slot = this.weapons.find((w) => w.id === choice.weaponId);
      const def = WEAPONS[choice.weaponId];
      if (slot && def && slot.level < def.maxLevel) {
        slot.level += 1;
        this.weaponCooldowns.set(choice.weaponId, Math.min(this.weaponCooldowns.get(choice.weaponId) ?? 0.2, 0.2));
      }
    } else if (choice.kind === 'passive_new' && choice.passiveId) {
      if (this.passives.length < this.passiveSlots && !this.passives.some((p) => p.id === choice.passiveId)) {
        this.passives.push({ id: choice.passiveId, level: 1 });
      }
    } else if (choice.kind === 'passive_upgrade' && choice.passiveId) {
      const slot = this.passives.find((p) => p.id === choice.passiveId);
      const def = PASSIVES[choice.passiveId];
      if (slot && def && slot.level < def.maxLevel) {
        slot.level += 1;
      }
    } else if (choice.kind === 'consumable_heal') {
      const healAmt = Math.round(this.maxHp * 0.4);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.fx.damage.spawn(this.playerX, this.playerY - 26, healAmt, {
        tier: 'heal',
        prefix: '+',
        suffix: ' HP',
      });
    } else if (choice.kind === 'consumable_gold') {
      const bonus = Math.round(100 * this.computeStats().goldGainMul);
      this.goldCollected += bonus;
      this.fx.damage.spawn(this.playerX, this.playerY - 26, bonus, {
        tier: 'gold',
        prefix: '+',
        suffix: ' G',
      });
      soundEngine.playGold();
    }

    this.onBuildChanged();
    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    if (this.maxHp > prevMaxHp) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp));
    }

    this.awaitingUpgrade = false;
    this.continueDrafts();
    this.emitHud();
  }

  // ==================== INPUT HANDLING ====================

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (code.startsWith('Arrow')) {
        e.preventDefault();
      }
      soundEngine.unlock();
      this.keysDown.add(code);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keysDown.delete(e.code);
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.isPaused() || this.ended) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    soundEngine.unlock();

    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    this.activePointerId = e.pointerId;
    this.joystick.active = true;
    this.joystick.originX = x;
    this.joystick.originY = y;
    this.joystick.currX = x;
    this.joystick.currY = y;
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.joystick.active || e.pointerId !== this.activePointerId) return;
    const rect = this.canvas.getBoundingClientRect();
    this.joystick.currX = e.clientX - rect.left;
    this.joystick.currY = e.clientY - rect.top;
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerId !== this.activePointerId) return;
    this.activePointerId = null;
    this.joystick.active = false;
  }

  private clearInputs(): void {
    this.keysDown.clear();
    this.activePointerId = null;
    this.joystick.active = false;
  }

  // ==================== STATS & DRAFTING ====================

  private onBuildChanged(): void {
    this.statsCache = null;
    const slot = this.weapons.find((w) => w.id === 'saintess_sanctuary');
    const a = this.sanctuaryAura;
    if (slot) {
      const def = WEAPONS.saintess_sanctuary;
      const spec = def.levels[Math.min(def.levels.length - 1, slot.level - 1)];
      a.active = true;
      a.radius = 112 * spec.area * this.character.stats.areaMul;
      a.color = def.color;
      a.accent = def.accentColor;
    } else {
      a.active = false;
      a.radius = 0;
    }
  }

  private computeStats(): EffectiveStats {
    if (this.statsCache) return this.statsCache;
    const base = this.character.stats;
    let passiveMight = 0;
    let passiveCooldownRed = 0;
    let passiveMoveSpeed = 0;
    let passivePickupMul = 0;
    let passiveMaxHpMul = 0;
    let passiveHpRegen = 0;
    let passiveGoldGain = 0;
    let passiveXpGain = 0;

    for (const slot of this.passives) {
      const def = PASSIVES[slot.id];
      if (!def) continue;
      const b = def.bonusPerLevel;
      const lv = slot.level;
      if (b.might) passiveMight += b.might * lv;
      if (b.cooldownRed) passiveCooldownRed += b.cooldownRed * lv;
      if (b.moveSpeed) passiveMoveSpeed += b.moveSpeed * lv;
      if (b.pickupMul) passivePickupMul += b.pickupMul * lv;
      if (b.maxHpMul) passiveMaxHpMul += b.maxHpMul * lv;
      if (b.hpRegen) passiveHpRegen += b.hpRegen * lv;
      if (b.goldGain) passiveGoldGain += b.goldGain * lv;
      if (b.xpGain) passiveXpGain += b.xpGain * lv;
    }

    const totalCooldownRed = clamp(this.talentBonuses.cooldownRed + passiveCooldownRed, 0, 0.65);

    this.statsCache = {
      maxHp: Math.round((base.maxHp + this.talentBonuses.maxHp + this.bonusMaxHp) * (1 + passiveMaxHpMul)),
      moveSpeed: base.moveSpeed * (1 + this.talentBonuses.moveSpeedMul + passiveMoveSpeed),
      mightMul: base.might + this.talentBonuses.mightMul + passiveMight + this.bonusMight,
      armor: base.armor + this.talentBonuses.armor,
      cooldownMul: Math.max(0.3, base.cooldownMul * (1 - totalCooldownRed)),
      areaMul: base.areaMul,
      pickupRadius: base.pickupRadius * (1 + this.talentBonuses.magnetMul + passivePickupMul),
      hpRegen: base.hpRegen + passiveHpRegen,
      goldGainMul: 1 + this.talentBonuses.goldGainMul + passiveGoldGain,
      xpGainMul: 1 + passiveXpGain,
      projectileBonus: base.projectileBonus,
    };
    return this.statsCache;
  }

  /** Opens the next queued draft if nothing else is blocking. */
  private continueDrafts(): void {
    if (this.ended || this.awaitingChest || this.awaitingUpgrade) return;
    if (this.pendingDrafts > 0) {
      this.pendingDrafts -= 1;
      this.triggerUpgradeDraft();
    } else {
      this.lastFrameMs = performance.now();
    }
  }

  private triggerUpgradeDraft(): void {
    if (this.stress) {
      this.pendingDrafts = 0;
      return;
    }
    this.awaitingUpgrade = true;
    this.clearInputs();
    const choices = this.generateUpgradeChoices();
    this.callbacks.onLevelUpChoices(choices);
    this.emitHud();
  }

  private generateUpgradeChoices(): UpgradeChoice[] {
    interface WeightedCandidate {
      choice: UpgradeChoice;
      weight: number;
      isWeapon: boolean;
    }

    const candidates: WeightedCandidate[] = [];

    for (const slot of this.weapons) {
      const def = WEAPONS[slot.id];
      if (!def || slot.level >= def.maxLevel) continue;
      const nextLv = slot.level + 1;
      const nextSpec = def.levels[nextLv - 1];
      candidates.push({
        weight: 3.2,
        isWeapon: true,
        choice: {
          id: `w_up_${def.id}_${nextLv}`,
          kind: 'weapon_upgrade',
          weaponId: def.id,
          nextLevel: nextLv,
          title: def.name,
          description: nextSpec.description,
          badge: {
            'zh-TW': `武器 Lv.${slot.level} → Lv.${nextLv}`,
            en: `Weapon Lv.${slot.level} → Lv.${nextLv}`,
            ja: `武器 Lv.${slot.level} → Lv.${nextLv}`,
          },
          icon: def.icon,
          accentColor: def.color,
        },
      });
    }

    if (this.weapons.length < this.weaponSlots) {
      for (const def of WEAPON_LIST) {
        if (this.weapons.some((w) => w.id === def.id)) continue;
        candidates.push({
          weight: 2.0,
          isWeapon: true,
          choice: {
            id: `w_new_${def.id}`,
            kind: 'weapon_new',
            weaponId: def.id,
            nextLevel: 1,
            title: def.name,
            description: def.summary,
            badge: {
              'zh-TW': '新武器 NEW',
              en: 'NEW WEAPON',
              ja: '新武器 NEW',
            },
            icon: def.icon,
            accentColor: def.color,
          },
        });
      }
    }

    for (const slot of this.passives) {
      const def = PASSIVES[slot.id];
      if (!def || slot.level >= def.maxLevel) continue;
      const nextLv = slot.level + 1;
      candidates.push({
        weight: 2.6,
        isWeapon: false,
        choice: {
          id: `p_up_${def.id}_${nextLv}`,
          kind: 'passive_upgrade',
          passiveId: def.id,
          nextLevel: nextLv,
          title: def.name,
          description: def.description,
          badge: {
            'zh-TW': `被動 Lv.${slot.level} → Lv.${nextLv}`,
            en: `Passive Lv.${slot.level} → Lv.${nextLv}`,
            ja: `パッシブ Lv.${slot.level} → Lv.${nextLv}`,
          },
          icon: def.icon,
          accentColor: def.color,
        },
      });
    }

    if (this.passives.length < this.passiveSlots) {
      for (const def of PASSIVE_LIST) {
        if (this.passives.some((p) => p.id === def.id)) continue;
        candidates.push({
          weight: 1.7,
          isWeapon: false,
          choice: {
            id: `p_new_${def.id}`,
            kind: 'passive_new',
            passiveId: def.id,
            nextLevel: 1,
            title: def.name,
            description: def.description,
            badge: {
              'zh-TW': '新被動 NEW',
              en: 'NEW PASSIVE',
              ja: '新パッシブ NEW',
            },
            icon: def.icon,
            accentColor: def.color,
          },
        });
      }
    }

    const picked: UpgradeChoice[] = [];
    const pool = [...candidates];

    const weaponPool = pool.filter((c) => c.isWeapon);
    if (weaponPool.length > 0) {
      const chosen = this.weightedPick(weaponPool);
      picked.push(chosen.choice);
      const idx = pool.indexOf(chosen);
      if (idx >= 0) pool.splice(idx, 1);
    }

    while (picked.length < 3 && pool.length > 0) {
      const chosen = this.weightedPick(pool);
      picked.push(chosen.choice);
      const idx = pool.indexOf(chosen);
      if (idx >= 0) pool.splice(idx, 1);
    }

    const fallbacks: UpgradeChoice[] = [
      {
        id: 'consumable_heal_40',
        kind: 'consumable_heal',
        title: {
          'zh-TW': '星界聖果回復',
          en: 'Celestial Starfruit Heal',
          ja: '星界の星果実回復',
        },
        description: {
          'zh-TW': '立即回復 40% 最大生命值，穩固星界戰線。',
          en: 'Immediately restores 40% of your Max HP.',
          ja: '最大HPの40%を即時回復する。',
        },
        badge: {
          'zh-TW': '消耗補給',
          en: 'SUPPLY',
          ja: '補給',
        },
        icon: '✦',
        accentColor: '#6ee7b7',
      },
      {
        id: 'consumable_gold_100',
        kind: 'consumable_gold',
        title: {
          'zh-TW': '皇室星金錢袋',
          en: 'Royal Gold Pouch',
          ja: '王室の金貨袋',
        },
        description: {
          'zh-TW': '立即獲得 +100 基礎金幣（受天賦與魔導書加成）。',
          en: 'Grants +100 base Gold (scaled by your Gold Gain bonuses).',
          ja: '基本ゴールド +100 を即時獲得（獲得倍率適用）。',
        },
        badge: {
          'zh-TW': '財富補給',
          en: 'TREASURE',
          ja: '財宝',
        },
        icon: '🪙',
        accentColor: '#f7dfa4',
      },
    ];

    for (const fb of fallbacks) {
      if (picked.length >= 3) break;
      picked.push(fb);
    }

    return picked;
  }

  private weightedPick<T extends { weight: number }>(items: T[]): T {
    let total = 0;
    for (const it of items) total += it.weight;
    let r = this.rng() * total;
    for (const it of items) {
      r -= it.weight;
      if (r <= 0) return it;
    }
    return items[items.length - 1];
  }

  // ==================== MAIN LOOP (fixed step) ====================

  private readonly loop = (nowMs: number): void => {
    if (this.destroyed) return;

    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;

    if (rawDt > 0 && rawDt < 0.5) {
      this.fpsAccum += rawDt;
      this.fpsSamples += 1;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsSamples / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsSamples = 0;
      }
    }

    // Adaptive resolution governor (active gameplay only, skip first 1.5s warmup)
    if (!this.isPaused() && !this.ended && rawDt > 0 && rawDt < 0.5) {
      this.realFrameMs = this.realFrameMs * 0.92 + rawDt * 1000 * 0.08;
      if (this.elapsedSec >= 1.5) {
        if (this.realFrameMs > 23 && this.adaptiveScale > 0.72) {
          this.lowFpsTimer += rawDt;
          this.highFpsTimer = 0;
          if (this.lowFpsTimer >= 1.5 && nowMs - this.lastAdaptiveResizeMs >= 1500) {
            this.adaptiveScale = this.adaptiveScale > 0.85 ? 0.85 : 0.72;
            this.lowFpsTimer = 0;
            this.lastAdaptiveResizeMs = nowMs;
            this.resize(this.width, this.height);
          }
        } else if (this.realFrameMs < 17.5 && this.adaptiveScale < 1.0) {
          this.highFpsTimer += rawDt;
          this.lowFpsTimer = 0;
          if (this.highFpsTimer >= 4.0 && nowMs - this.lastAdaptiveResizeMs >= 1500) {
            this.adaptiveScale = this.adaptiveScale < 0.85 ? 0.85 : 1.0;
            this.highFpsTimer = 0;
            this.lastAdaptiveResizeMs = nowMs;
            this.resize(this.width, this.height);
          }
        } else {
          this.lowFpsTimer = 0;
          this.highFpsTimer = 0;
        }
      } else {
        this.lowFpsTimer = 0;
        this.highFpsTimer = 0;
      }
    }

    // Clamp wall dt (tab switches / hitches) so the sim never spirals.
    const dt = Math.min(0.1, Math.max(0, rawDt));
    const t0 = this.perfEnabled ? performance.now() : 0;
    const steps = this.advance(dt);
    const t1 = this.perfEnabled ? performance.now() : 0;
    this.render();
    if (this.perfEnabled) {
      const t2 = performance.now();
      this.recordPerf(t1 - t0, t2 - t1, t2 - t0, steps);
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  /** Runs fixed 1/60 s simulation steps for `dt` of wall time; returns the step count. */
  private advance(dt: number): number {
    let steps = 0;
    if (this.isPaused() || this.ended) return 0;
    const simDt = this.fx.hitstop.filter(dt);
    this.accumulator = Math.min(this.accumulator + simDt, STEP_SEC * MAX_STEPS_PER_FRAME);
    while (this.accumulator >= STEP_SEC && steps < MAX_STEPS_PER_FRAME) {
      this.step(STEP_SEC);
      this.accumulator -= STEP_SEC;
      steps++;
      if (this.isPaused() || this.ended) {
        this.accumulator = 0;
        break;
      }
    }
    this.fx.update(dt);
    return steps;
  }

  private recordPerf(updateMs: number, renderMs: number, frameMs: number, steps: number): void {
    const a = 0.08;
    this.perfUpdateMs += (updateMs - this.perfUpdateMs) * a;
    this.perfRenderMs += (renderMs - this.perfRenderMs) * a;
    this.perfFrameMs += (frameMs - this.perfFrameMs) * a;
    this.perfSteps += (steps - this.perfSteps) * a;
  }

  private refreshPerfStats(): void {
    const p = this.perfStats;
    p.fps = this.currentFps;
    p.frameMs = Math.round(this.perfFrameMs * 100) / 100;
    p.updateMs = Math.round(this.perfUpdateMs * 100) / 100;
    p.renderMs = Math.round(this.perfRenderMs * 100) / 100;
    p.stepsPerFrame = Math.round(this.perfSteps * 100) / 100;
    p.enemies = this.enemies.length;
    p.projectiles = this.projectiles.length;
    p.enemyProjectiles = this.enemyProjectiles.length;
    p.pickups = this.pickups.length;
    p.effects = this.effects.length + this.telegraphs.entries.length;
    p.particles = this.fx.particles.count;
    p.hazards = this.hazardDirector.states.length;
    p.stress = this.stress;
    if (this.perfEnabled && typeof window !== 'undefined') {
      (window as unknown as { __PANTHEON_PERF__?: PerfStats }).__PANTHEON_PERF__ = p;
    }
  }

  private step(dt: number): void {
    this.simTime += dt;
    this.elapsedSec += dt;
    this.hitFxBudget = this.reduceEffects ? HIT_FX_BUDGET_PER_STEP >> 1 : HIT_FX_BUDGET_PER_STEP;
    this.dmgNumBudget = this.reduceEffects ? DAMAGE_NUMBER_BUDGET_PER_STEP >> 1 : DAMAGE_NUMBER_BUDGET_PER_STEP;

    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    computeRamp(this.ramp, this.elapsedSec, this.rampNow);

    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
      }
    }
    if (this.screenFlash.alpha > 0) {
      this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - dt * 2.2);
    }

    if (stats.hpRegen > 0 && this.hp < this.maxHp && this.hp > 0) {
      this.regenCarry += stats.hpRegen * dt;
      if (this.regenCarry >= 1) {
        const whole = Math.floor(this.regenCarry);
        this.regenCarry -= whole;
        this.hp = Math.min(this.maxHp, this.hp + whole);
      }
    }

    // 1. Player (uses external pushes accumulated last step)
    this.updatePlayerMovement(dt, stats);

    // 2. Camera
    const camLerp = 1 - Math.exp(-10 * dt);
    this.cameraX += (this.playerX - this.cameraX) * camLerp;
    this.cameraY += (this.playerY - this.cameraY) * camLerp;

    // 3. Campaign timeline: bosses, events, ambient spawns
    this.updateCampaign();
    if (this.ended) return;
    this.updateSpawning(dt);

    // 4. Spatial hash (pre-move) -> enemy movement/separation -> rebuild for combat
    this.hash.build(this.enemies);
    this.updateEnemies(dt, stats);
    this.bossDirector.update(dt, this.host);
    this.hash.build(this.enemies);

    // 5. Hazards, events, telegraphs (may push / damage the player)
    this.hazardDirector.update(dt, this.host);
    this.eventDirector.update(dt, this.host, this.timerState.phase !== 'final');
    this.telegraphs.update(dt, this.host);

    // 6. Weapons, projectiles, effects
    this.updateWeapons(dt, stats);
    this.updateProjectiles(dt);
    this.updateEffects(dt);

    // 7. Enemy projectiles, pickups
    this.updateEnemyProjectiles(dt, stats);
    this.updatePickups(dt, stats);

    // 8. Reap bosses, then compact dead enemies back into the pool
    const deadBosses = this.bossDirector.reap();
    if (deadBosses) for (const rt of deadBosses) this.onBossDefeated(rt);
    compactInPlace(
      this.enemies,
      (e) => e.hp <= 0,
      (e) => this.enemyPool.release(e)
    );

    // 9. World state for render
    this.world.runPhase = this.timerState.phase;
    this.world.faceX = this.faceX;
    this.world.faceY = this.faceY;
    this.world.visionRadius = this.hazardDirector.visionRadius;
    this.world.tint = this.eventDirector.tint;

    // 10. HUD at 10 Hz
    this.hudTimer += dt;
    if (this.hudTimer >= HUD_INTERVAL_SEC) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayerMovement(dt: number, stats: EffectiveStats): void {
    let ix = 0;
    let iy = 0;

    if (this.stress) {
      ix = Math.cos(this.simTime * 0.6);
      iy = Math.sin(this.simTime * 0.6);
    } else {
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) iy -= 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) iy += 1;
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) ix -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) ix += 1;

      if (ix === 0 && iy === 0 && this.joystick.active) {
        const dx = this.joystick.currX - this.joystick.originX;
        const dy = this.joystick.currY - this.joystick.originY;
        const dist = Math.hypot(dx, dy);
        if (dist > 6) {
          const mag = Math.min(1, dist / this.joystick.maxRadius);
          ix = (dx / dist) * mag;
          iy = (dy / dist) * mag;
        }
      } else if (ix !== 0 || iy !== 0) {
        const len = Math.hypot(ix, iy);
        ix /= len;
        iy /= len;
      }
    }

    // 8-dir sprite facing: last non-zero input vector (kept while idle)
    const imag = Math.hypot(ix, iy);
    if (imag > 0.1) {
      this.faceX = ix / imag;
      this.faceY = iy / imag;
    }

    const desiredVx = ix * stats.moveSpeed;
    const desiredVy = iy * stats.moveSpeed;
    const friction = this.hazardDirector.driftFriction;
    if (friction > 0) {
      // low gravity: inertial drift
      const k = 1 - Math.exp(-friction * dt);
      this.playerVx += (desiredVx - this.playerVx) * k;
      this.playerVy += (desiredVy - this.playerVy) * k;
    } else {
      this.playerVx = desiredVx;
      this.playerVy = desiredVy;
    }
    this.playerX += (this.playerVx + this.extVx) * dt;
    this.playerY += (this.playerVy + this.extVy) * dt;
    this.extVx = 0;
    this.extVy = 0;

    if (Math.abs(this.playerVx) > 4) {
      this.facingX = this.playerVx > 0 ? 1 : -1;
    }

    const speed = Math.hypot(this.playerVx, this.playerVy);
    if (speed > 10) {
      this.walkPhase += dt * (9.5 + (speed / 200) * 3);
    }
  }

  // ==================== CAMPAIGN TIMELINE ====================

  private scheduleEventLoop(loop: number): void {
    const c = this.content.campaign;
    const schedule = resolveSchedule(c.schedule);
    const from = loop * CAMPAIGN_DURATION_SEC;
    const list =
      c.eventSchedule && c.eventSchedule.length > 0
        ? sanitizeFixedSchedule(c.eventSchedule, schedule, from, (id) => this.content.events.has(id))
        : autoScheduleEvents(this.stage.id, this.content.eventPool, schedule, from, this.rng);
    this.eventDirector.enqueue(list);
    this.scheduledLoops = loop + 1;
  }

  private updateCampaign(): void {
    const t = this.elapsedSec;

    // Endless: schedule the next 30-min loop of events ahead of time
    if (this.mode === 'endless' && t >= this.scheduledLoops * CAMPAIGN_DURATION_SEC - 60) {
      this.scheduleEventLoop(this.scheduledLoops);
    }

    // Boss warnings & spawns
    const next = bossForSlot(this.mode, this.content.campaign, this.nextBossSlot);
    if (next) {
      const inSec = next.atSec - t;
      const def = this.content.bosses.get(next.bossId);
      if (def && inSec <= BOSS_WARNING_LEAD_SEC && inSec > 0) {
        if (this.warnedSlot !== this.nextBossSlot) {
          this.warnedSlot = this.nextBossSlot;
          soundEngine.playBossWarning();
          this.showBanner(
            next.kind === 'final'
              ? L(`⚠ 最終頭目即將降臨：${def.name['zh-TW']}`, `⚠ FINAL BOSS INCOMING: ${def.name.en}`, `⚠ 最終ボス接近：${def.name.ja}`)
              : L(`⚠ 強敵接近：${def.name['zh-TW']}`, `⚠ BOSS INCOMING: ${def.name.en}`, `⚠ 強敵接近：${def.name.ja}`),
            3.2
          );
        }
        const w =
          this.bossWarning ??
          (this.bossWarning = { bossId: def.id, name: def.name, title: def.title, kind: next.kind, inSec });
        w.bossId = def.id;
        w.name = def.name;
        w.title = def.title;
        w.kind = next.kind;
        w.inSec = Math.ceil(inSec);
      } else {
        this.bossWarning = null;
      }
      // Only consume the slot once the boss actually spawned (retry next step otherwise).
      if (t >= next.atSec && this.spawnScheduledBoss(next)) {
        this.nextBossSlot++;
        this.bossWarning = null;
      }
    } else {
      this.bossWarning = null;
    }

    // Endless minute milestones
    if (this.mode === 'endless') {
      const minute = Math.floor(t / 60);
      if (minute > this.lastEndlessMinute) {
        this.lastEndlessMinute = minute;
        const reward = 20 * minute;
        this.milestoneBonus += reward;
        soundEngine.playGold();
        this.fx.damage.spawn(this.playerX, this.playerY - 40, reward, {
          tier: 'gold',
          prefix: '+',
          suffix: ' G',
          scale: 1.15,
        });
      }
    }

    this.refreshTimer();
  }

  /** Recomputes the HUD/render timer (countdown -> final count-up, or endless count-up). */
  private refreshTimer(): void {
    const t = this.elapsedSec;
    const ts = this.timerState;
    ts.elapsedSec = t;
    if (this.mode === 'endless') {
      ts.phase = 'endless';
      ts.countingUp = true;
      ts.displaySec = t;
      ts.overtimeSec = 0;
      ts.nextBossAtSec = this.nextBossSlot * BOSS_INTERVAL_SEC;
    } else if (this.finalBossSpawnedAtSec !== null) {
      ts.phase = 'final';
      ts.countingUp = true;
      ts.overtimeSec = t - this.finalBossSpawnedAtSec;
      ts.displaySec = ts.overtimeSec;
      ts.nextBossAtSec = null;
    } else {
      ts.phase = 'countdown';
      ts.countingUp = false;
      ts.displaySec = Math.max(0, CAMPAIGN_DURATION_SEC - t);
      ts.overtimeSec = 0;
      ts.nextBossAtSec = this.nextBossSlot <= 6 ? this.nextBossSlot * BOSS_INTERVAL_SEC : null;
    }
    this.world.runPhase = ts.phase;
  }

  private spawnScheduledBoss(sb: ScheduledBoss): boolean {
    const def = this.content.bosses.get(sb.bossId);
    if (!def) return true; // unknown id: skip the slot rather than stall
    // Campaign: BossDef.hp verbatim (content tuned it to the expected DPS of that minute).
    let hpMul = 1;
    let dmgMul = 1;
    if (this.mode === 'endless' && sb.loop > 0) {
      const s = endlessBossScale(sb.loop, def);
      hpMul = s.hpMul;
      dmgMul = s.damageMul;
    }
    const rt = this.bossDirector.spawn(this.host, def, hpMul, dmgMul);
    if (!rt) return false;
    const isFinal = def.kind === 'final';
    if (isFinal && this.mode === 'campaign') {
      this.finalBossSpawnedAtSec = this.elapsedSec;
    }
    this.refreshTimer();
    soundEngine.playBossWarning();
    this.addCameraShake(isFinal ? 14 : 9);
    this.triggerScreenFlash(def.color, isFinal ? 0.4 : 0.22);
    this.fx.onBossSpawn(rt.enemy.x, rt.enemy.y, isFinal, def.color);
    this.showBanner(
      isFinal
        ? L(`⚠ 最終頭目降臨：${def.name['zh-TW']}！`, `⚠ FINAL BOSS: ${def.name.en}!`, `⚠ 最終ボス降臨：${def.name.ja}！`)
        : L(`⚠ 強敵現身：${def.name['zh-TW']}！`, `⚠ BOSS: ${def.name.en} has appeared!`, `⚠ 強敵出現：${def.name.ja}！`),
      4.2
    );
    this.emitHud();
    return true;
  }

  private onBossPhase(rt: BossRuntime): void {
    const e = rt.enemy;
    const isFinal = rt.kind === 'final';
    this.addCameraShake(isFinal ? 10 : 6);
    this.triggerScreenFlash(rt.def.color, 0.25);
    soundEngine.playBossWarning();
    this.fx.onBossPhase(e.x, e.y, isFinal, rt.def.color);
    // clear nearby bullets to give the player a breather on phase change
    for (const ep of this.enemyProjectiles) {
      const dx = ep.x - this.playerX;
      const dy = ep.y - this.playerY;
      if (dx * dx + dy * dy < 220 * 220) ep.life = 0;
    }
  }

  private onBossDefeated(rt: BossRuntime): void {
    const e = rt.enemy;
    const isFinal = rt.kind === 'final';
    this.bossesDefeated += 1;
    this.addCameraShake(isFinal ? 16 : 10);
    this.triggerScreenFlash('#f7dfa4', isFinal ? 0.5 : 0.35);
    this.fx.onBossKilled(e.x, e.y, isFinal, rt.def.color);
    for (const ep of this.enemyProjectiles) ep.life = 0;

    if (isFinal && this.mode === 'campaign') {
      this.finalBossTimeSec = this.finalBossSpawnedAtSec !== null ? this.elapsedSec - this.finalBossSpawnedAtSec : 0;
      // Final clear vault: its gold goes straight into the run's haul.
      const chest = rt.def.chestId ? this.content.chests.get(rt.def.chestId) : undefined;
      if (chest) {
        for (const r of chest.guaranteed) if (r.kind === 'big_gold') this.goldCollected += Math.round(r.amount);
      }
      this.finishRun(true);
      return;
    }
    this.spawnChestPickup(e.x, e.y + 6, rt.def.chestId ?? (isFinal ? 'legendary' : 'rare'));
    this.showBanner(
      L(`✦ 擊敗 ${rt.def.name['zh-TW']}！寶箱掉落`, `✦ ${rt.def.name.en} defeated! A chest dropped`, `✦ ${rt.def.name.ja} 撃破！宝箱ドロップ`),
      3.0
    );
    this.emitHud();
  }

  private getActiveWave(): StageWave | null {
    const waves = this.stage.waves;
    if (waves.length === 0) return null;
    const t = this.elapsedSec;
    for (let i = waves.length - 1; i >= 0; i--) {
      if (t >= waves[i].startSec && t < waves[i].endSec) return waves[i];
    }
    return t >= waves[waves.length - 1].endSec ? waves[waves.length - 1] : waves[0];
  }

  private pickAmbientId(): EnemyArchetypeId {
    const wave = this.getActiveWave();
    if (!wave || wave.enemies.length === 0) return 'glitch_wisp';
    return wave.enemies[Math.floor(this.rng() * wave.enemies.length)];
  }

  private updateSpawning(dt: number): void {
    if (this.stress) {
      this.updateStressSpawns();
      return;
    }
    const wave = this.getActiveWave();
    if (!wave) return;
    const r = this.rampNow;
    let rateMul = r.spawnRateMul * this.eventDirector.spawnMul;
    if (this.bossDirector.finalAlive) rateMul *= this.ramp.finalBossSpawnMul;
    else if (this.bossDirector.midAlive > 0) rateMul *= this.ramp.midBossSpawnMul;

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = wave.spawnInterval / Math.max(0.05, rateMul);

    const maxAlive = Math.min(
      HARD_MAX_ENEMIES - 40,
      Math.round(r.maxAlive * (this.eventDirector.spawnMul > 1 ? 1.25 : 1))
    );
    const available = maxAlive - this.enemies.length;
    const toSpawn = Math.min(wave.batchSize, available);
    const hpScale = wave.hpScale * r.hpMul;
    const speedScale = wave.speedScale * r.speedMul;
    for (let i = 0; i < toSpawn; i++) {
      const id = wave.enemies[Math.floor(this.rng() * wave.enemies.length)];
      const pos = this.edgeSpawnPoint(68);
      this.spawnEnemy(id, pos.x, pos.y, hpScale, speedScale, r.damageMul, false);
    }
  }

  private readonly spawnPoint = { x: 0, y: 0 };

  private edgeSpawnPoint(margin: number): { x: number; y: number } {
    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;
    const side = Math.floor(this.rng() * 4);
    let sx = this.cameraX;
    let sy = this.cameraY;
    if (side === 0) {
      sx += (this.rng() * 2 - 1) * (halfW + margin);
      sy -= halfH + margin;
    } else if (side === 1) {
      sx += halfW + margin;
      sy += (this.rng() * 2 - 1) * (halfH + margin);
    } else if (side === 2) {
      sx += (this.rng() * 2 - 1) * (halfW + margin);
      sy += halfH + margin;
    } else {
      sx -= halfW + margin;
      sy += (this.rng() * 2 - 1) * (halfH + margin);
    }
    this.spawnPoint.x = sx;
    this.spawnPoint.y = sy;
    return this.spawnPoint;
  }

  private acquireEnemy(): SimEnemy {
    const e = this.enemyPool.acquire();
    e.bossKind = undefined;
    e.bossId = undefined;
    e.phase = undefined;
    e.phaseCount = undefined;
    e.phaseFlash = undefined;
    e.enraged = undefined;
    e.elite = undefined;
    e.buffed = undefined;
    e.role = undefined;
    e.scale = undefined;
    e.orbitCd = 0;
    e.despawned = false;
    e.vx = 0;
    e.vy = 0;
    e.knockX = 0;
    e.knockY = 0;
    e.hitFlash = 0;
    e.slowTimer = 0;
    e.telegraphTimer = 0;
    e.telegraphMax = 0.55;
    e.isFinalBoss = false;
    return e;
  }

  private spawnEnemy(
    archetypeId: EnemyArchetypeId,
    x: number,
    y: number,
    hpScale: number,
    speedScale: number,
    damageMul: number,
    force: boolean
  ): SimEnemy | null {
    const arch = ENEMY_ARCHETYPES[archetypeId];
    if (!arch) return null;
    if (this.enemies.length >= (force ? HARD_MAX_ENEMIES : HARD_MAX_ENEMIES - 40)) return null;
    const maxHp = Math.max(1, Math.round(arch.hp * hpScale));
    const e = this.acquireEnemy();
    e.id = this.nextEntityId++;
    e.archetype = arch;
    e.x = x;
    e.y = y;
    e.radius = arch.radius;
    e.hp = maxHp;
    e.maxHp = maxHp;
    e.speed = arch.speed * speedScale;
    e.damage = Math.max(1, Math.round(arch.damage * damageMul));
    e.animPhase = this.rng() * Math.PI * 2;
    e.facingX = x < this.playerX ? 1 : -1;
    e.shootTimer = arch.firesProjectiles ? (arch.projectileCooldown ?? 3.2) * (0.6 + this.rng() * 0.5) : 999;
    e.telegraphTargetX = this.playerX;
    e.telegraphTargetY = this.playerY;
    e.xpValue = arch.xpValue;
    e.goldValue = arch.goldValue;
    e.goldChance = arch.goldChance;
    this.enemies.push(e);
    return e;
  }

  private spawnSpecialEnemy(s: SpecialSpawn): SimEnemy | null {
    if (this.enemies.length >= (s.force ? HARD_MAX_ENEMIES : HARD_MAX_ENEMIES - 40)) {
      if (!s.ignoreCap) return null;
      this.evictAmbientEnemy();
    }
    const e = this.acquireEnemy();
    e.id = this.nextEntityId++;
    e.archetype = s.archetype;
    e.x = s.x;
    e.y = s.y;
    e.radius = s.radius;
    e.hp = s.hp;
    e.maxHp = s.hp;
    e.speed = s.speed;
    e.damage = s.damage;
    e.animPhase = this.rng() * Math.PI * 2;
    e.facingX = s.x < this.playerX ? 1 : -1;
    e.shootTimer = 999;
    e.telegraphTargetX = this.playerX;
    e.telegraphTargetY = this.playerY;
    e.xpValue = s.xpValue;
    e.goldValue = s.goldValue;
    e.goldChance = s.goldChance;
    this.enemies.push(e);
    return e;
  }

  /** Frees a slot at the hard cap: despawns the farthest plain ambient enemy (no rewards). */
  private evictAmbientEnemy(): void {
    let far: SimEnemy | null = null;
    let farD2 = -1;
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.bossKind || e.role || e.elite) continue;
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const d2 = dx * dx + dy * dy;
      if (d2 > farD2) {
        farD2 = d2;
        far = e;
      }
    }
    if (far) {
      far.despawned = true;
      far.hp = 0; // compacted out at the end of the step
    }
  }

  // ==================== STRESS MODE (?stress=1) ====================

  private setupStress(): void {
    this.weapons = WEAPON_LIST.map((w) => ({ id: w.id, level: w.maxLevel }));
    this.weaponSlots = this.weapons.length;
    for (const w of this.weapons) this.weaponCooldowns.set(w.id, this.rng() * 0.5);
    this.passives = PASSIVE_LIST.map((p) => ({ id: p.id, level: Math.min(3, p.maxLevel) }));
    this.onBuildChanged();
    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;
    this.showBanner(L('壓力測試模式', 'STRESS TEST MODE', 'ストレステスト'), 3);
  }

  /** Deterministic heavy load: keeps ~450 tanky enemies around an auto-circling, invulnerable player. */
  private updateStressSpawns(): void {
    const waves = this.stage.waves;
    const wave = waves[Math.min(waves.length - 1, 2)] ?? this.getActiveWave();
    if (!wave || wave.enemies.length === 0) return;
    let n = 0;
    while (this.enemies.length < STRESS_ENEMY_TARGET && n < 30) {
      const a = this.rng() * Math.PI * 2;
      const d = 260 + this.rng() * 520;
      const id = wave.enemies[(this.nextEntityId + n) % wave.enemies.length];
      this.spawnEnemy(id, this.playerX + Math.cos(a) * d, this.playerY + Math.sin(a) * d, 12, 1, 1, true);
      n++;
    }
  }

  // ==================== HOST (systems bridge) ====================

  private createHost(): EventHost {
    return {
      rng: () => this.rng(),
      elapsed: () => this.elapsedSec,
      playerX: () => this.playerX,
      playerY: () => this.playerY,
      cameraX: () => this.cameraX,
      cameraY: () => this.cameraY,
      viewW: () => this.width,
      viewH: () => this.height,
      enemies: () => this.enemies,
      queryEnemies: (x, y, r, out) => this.hash.query(x, y, r, out as SimEnemy[]),
      spawnArchetype: (id, x, y, hpMul, speedMul, damageMul, force) =>
        this.spawnEnemy(id, x, y, hpMul, speedMul, damageMul, !!force),
      spawnSpecial: (s) => this.spawnSpecialEnemy(s),
      despawnEnemy: (e) => {
        (e as SimEnemy).despawned = true;
        e.hp = 0;
      },
      fireEnemyBullet: (x, y, angle, speed, radius, damage, color, core) =>
        this.spawnEnemyProjectile(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, radius, damage, color, core),
      hurtPlayer: (d) => this.damagePlayer(d, this.computeStats()),
      healPlayer: (a) => this.healPlayer(a),
      damageEnemy: (e, d, kx, ky, c) => this.damageEnemy(e, d, kx, ky, c),
      pushPlayer: (vx, vy) => {
        this.extVx += vx;
        this.extVy += vy;
      },
      spawnChest: (x, y, id) => this.spawnChestPickup(x, y, id),
      spawnPickup: (k, x, y, v) => {
        this.spawnPickup(k, x, y, v);
      },
      banner: (t, d) => this.showBanner(t, d),
      shake: (m) => this.addCameraShake(m),
      flash: (c, a) => this.triggerScreenFlash(c, a),
      impact: (x, y, r) => {
        this.addCameraShake(3);
        this.fx.onHazardImpact(x, y, r);
      },
      nextId: () => this.nextEntityId++,
      rampHpMul: () => this.rampNow.hpMul,
      rampDamageMul: () => this.rampNow.damageMul,
      pickAmbientId: () => this.pickAmbientId(),
      defaultEventChest: () => (this.content.chests.has('chest_event_common') ? 'chest_event_common' : 'common'),
      onEventStarted: (def: GameEventDef, x: number, y: number) => {
        soundEngine.playBossWarning();
        this.fx.onEventStart(def.kind, x, y, def.color);
        this.emitHud();
      },
    };
  }

  private healPlayer(amount: number): void {
    if (amount <= 0 || this.hp <= 0 || this.hp >= this.maxHp) return;
    const before = this.hp;
    this.hp = Math.min(this.maxHp, this.hp + amount);
    const gained = Math.round(this.hp - before);
    if (gained > 0 && this.dmgNumBudget-- > 0) {
      this.fx.damage.spawn(this.playerX, this.playerY - 24, gained, { tier: 'heal', prefix: '+' });
    }
  }

  // ==================== WEAPONS ====================

  private updateWeapons(dt: number, stats: EffectiveStats): void {
    let hasOrbit = false;
    let hasSanctuary = false;

    for (const slot of this.weapons) {
      const def = WEAPONS[slot.id];
      if (!def) continue;
      const spec = def.levels[Math.min(def.levels.length - 1, slot.level - 1)];

      if (def.id === 'twin_star_orbit') {
        hasOrbit = true;
        this.updateTwinStarOrbitals(dt, def, spec, slot.level, stats);
      } else if (def.id === 'saintess_sanctuary') {
        hasSanctuary = true;
        this.updateSaintessSanctuaryAura(dt, spec, stats);
      }

      const cd = (this.weaponCooldowns.get(slot.id) ?? 0) - dt;
      if (cd <= 0) {
        this.fireWeapon(def, spec, stats);
        this.weaponCooldowns.set(slot.id, Math.max(0.18, spec.cooldown * stats.cooldownMul));
      } else {
        this.weaponCooldowns.set(slot.id, cd);
      }
    }

    if (!hasOrbit && this.orbitals.length > 0) {
      this.orbitals.length = 0;
    }
    if (!hasSanctuary) {
      this.sanctuaryTickTimer = 0;
    }
  }

  private updateTwinStarOrbitals(
    dt: number,
    def: WeaponDef,
    spec: WeaponDef['levels'][number],
    level: number,
    stats: EffectiveStats
  ): void {
    const count = Math.max(2, spec.count + stats.projectileBonus);
    const orbitDist = 66 * spec.area * stats.areaMul;
    const orbRadius = 11 * (0.9 + spec.area * 0.14);
    const angularSpeed = 2.65 + level * 0.28;
    this.orbitalAngle += angularSpeed * dt;

    if (this.orbitals.length !== count) {
      const paletteCycle = [def.color, def.accentColor, '#FBBF24'];
      this.orbitals.length = 0;
      for (let i = 0; i < count; i++) {
        this.orbitals.push({
          index: i,
          angle: 0,
          distance: orbitDist,
          radius: orbRadius,
          x: this.playerX,
          y: this.playerY,
          color: paletteCycle[i % paletteCycle.length],
          accentColor: paletteCycle[(i + 1) % paletteCycle.length],
        });
      }
    }

    const orbDamage = Math.round(spec.damage * 0.72 * stats.mightMul);
    const out = this.scratchA;
    for (let i = 0; i < this.orbitals.length; i++) {
      const o = this.orbitals[i];
      o.distance = orbitDist;
      o.radius = orbRadius;
      o.angle = this.orbitalAngle + (i * Math.PI * 2) / count;
      o.x = this.playerX + Math.cos(o.angle) * orbitDist;
      o.y = this.playerY + Math.sin(o.angle) * orbitDist;

      const n = this.hash.query(o.x, o.y, o.radius, out);
      for (let j = 0; j < n; j++) {
        const e = out[j];
        if (e.hp <= 0 || e.orbitCd > 0) continue;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const hitR = o.radius + e.radius;
        if (dx * dx + dy * dy <= hitR * hitR) {
          e.orbitCd = 0.3;
          const dist = Math.hypot(dx, dy) || 1;
          this.damageEnemy(e, orbDamage, (dx / dist) * 110, (dy / dist) * 110, o.color);
          if (this.hitFxBudget > 0) emitLegacy(this.fx.particles, o.x, o.y, o.color, 3, 'star');
        }
      }
    }
  }

  private updateSaintessSanctuaryAura(dt: number, spec: WeaponDef['levels'][number], stats: EffectiveStats): void {
    const auraR = 112 * spec.area * stats.areaMul;
    const out = this.scratchA;
    const n = this.hash.query(this.playerX, this.playerY, auraR, out);
    this.sanctuaryTickTimer -= dt;
    const tick = this.sanctuaryTickTimer <= 0;
    if (tick) this.sanctuaryTickTimer = 0.38;
    const tickDmg = Math.max(1, Math.round(spec.damage * 0.62 * stats.mightMul));
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (e.hp <= 0) continue;
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const hitR = auraR + e.radius;
      if (dx * dx + dy * dy <= hitR * hitR) {
        e.slowTimer = Math.max(e.slowTimer, 0.45);
        if (tick) this.damageEnemy(e, tickDmg, 0, 0, '#fbbf24');
      }
    }
  }

  private acquireProjectile(): SimProjectile {
    const p = this.projPool.acquire();
    p.hitSet.clear();
    const trail = p.trail;
    for (let i = 0; i < trail.length; i++) this.trailPointPool.push(trail[i]);
    trail.length = 0;
    p.homingTargetId = undefined;
    p.homingRef = null;
    p.boomerangPhase = undefined;
    p.boomerangMaxOutTime = undefined;
    p.boomerangElapsed = undefined;
    p.boomerangSpeed = undefined;
    p.spinAngle = undefined;
    return p;
  }

  private pushProjectile(
    kind: ProjectileEntity['kind'],
    x: number,
    y: number,
    angle: number,
    speed: number,
    radius: number,
    length: number,
    damage: number,
    pierce: number,
    life: number,
    color: string,
    accentColor: string,
    knockback: number
  ): SimProjectile | null {
    if (this.projectiles.length >= MAX_PROJECTILES) return null;
    const p = this.acquireProjectile();
    p.id = this.nextEntityId++;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.angle = angle;
    p.radius = radius;
    p.length = length;
    p.damage = damage;
    p.pierceLeft = pierce;
    p.life = life;
    p.maxLife = life;
    p.color = color;
    p.accentColor = accentColor;
    p.knockback = knockback;
    this.projectiles.push(p);
    return p;
  }

  private pushEffect(
    kind: EffectEntity['kind'],
    x: number,
    y: number,
    angle: number,
    radius: number,
    arcSpan: number,
    life: number,
    color: string,
    accent: string
  ): EffectEntity | null {
    if (this.effects.length + this.pendingEffects.length >= MAX_EFFECTS) return null;
    const ef = this.effectPool.acquire();
    ef.id = this.nextEntityId++;
    ef.kind = kind;
    ef.x = x;
    ef.y = y;
    ef.angle = angle;
    ef.radius = radius;
    ef.arcSpan = arcSpan;
    ef.life = life;
    ef.maxLife = life;
    ef.color = color;
    ef.accentColor = accent;
    ef.points = undefined;
    ef.startX = undefined;
    ef.startY = undefined;
    ef.targetX = undefined;
    ef.targetY = undefined;
    ef.damage = undefined;
    ef.zoneRadius = undefined;
    ef.zoneDuration = undefined;
    ef.tickTimer = undefined;
    this.pendingEffects.push(ef);
    return ef;
  }

  private fireWeapon(def: WeaponDef, spec: WeaponDef['levels'][number], stats: EffectiveStats): void {
    const dmg = Math.max(1, Math.round(spec.damage * stats.mightMul));
    const count = Math.max(1, spec.count + stats.projectileBonus);
    const areaScale = spec.area * stats.areaMul;

    soundEngine.playAttack(def.kind);

    if (def.kind === 'orbital_and_bolt') {
      const boltCount = Math.max(2, Math.ceil(count * 0.75));
      const nT = this.findNearestEnemies(boltCount, 620);
      const targets = this.targetsOut;
      for (let i = 0; i < boltCount; i++) {
        const target = nT > 0 ? targets[i % nT] : undefined;
        const angle = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) + (i - (boltCount - 1) * 0.5) * 0.14
          : Math.atan2(this.playerVy, this.playerVx || this.facingX) + (i - (boltCount - 1) * 0.5) * 0.25;
        const p = this.pushProjectile(
          'star_bolt',
          this.playerX,
          this.playerY,
          angle,
          spec.speed,
          8 * Math.min(1.4, 0.85 + areaScale * 0.15),
          18,
          dmg,
          spec.pierce,
          spec.duration,
          i % 2 === 0 ? '#4FACFE' : '#FB7299',
          '#FBBF24',
          95
        );
        if (p && target) {
          p.homingTargetId = target.id;
          p.homingRef = target;
        }
      }
    } else if (def.kind === 'arc_and_wave') {
      const nT = this.findNearestEnemies(1, 520);
      const nearest = nT > 0 ? this.targetsOut[0] : undefined;
      const baseAngle = nearest
        ? Math.atan2(nearest.y - this.playerY, nearest.x - this.playerX)
        : this.facingX > 0
          ? 0
          : Math.PI;
      const slashRadius = 116 * areaScale;
      const arcSpan = 1.9;
      this.pushEffect('arc_slash', this.playerX, this.playerY, baseAngle, slashRadius, arcSpan, 0.26, def.color, def.accentColor);
      this.applyArcDamage(this.playerX, this.playerY, baseAngle, slashRadius, arcSpan, dmg, 190, '#93C5FD');
      const waveCount = Math.min(5, count);
      const spread = 0.24;
      for (let i = 0; i < waveCount; i++) {
        const a = baseAngle + (i - (waveCount - 1) * 0.5) * spread;
        this.pushProjectile(
          'dragon_wave',
          this.playerX + Math.cos(a) * 26,
          this.playerY + Math.sin(a) * 26,
          a,
          spec.speed,
          24 * Math.min(1.7, 0.78 + areaScale * 0.24),
          28,
          Math.round(dmg * 0.88),
          spec.pierce,
          Math.max(0.7, spec.duration),
          def.color,
          def.accentColor,
          145
        );
      }
    } else if (def.kind === 'radiant_aura') {
      const pulseRadius = 148 * areaScale;
      this.pushEffect('sanctuary_pulse', this.playerX, this.playerY, 0, pulseRadius, Math.PI * 2, 0.42, '#f59e0b', '#fef3c7');
      const pulseDmg = Math.round(dmg * 1.15);
      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, pulseRadius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy);
        if (dist <= pulseRadius + e.radius) {
          const nx = dist > 0.01 ? dx / dist : 1;
          const ny = dist > 0.01 ? dy / dist : 0;
          e.slowTimer = Math.max(e.slowTimer, 1.1);
          this.damageEnemy(e, pulseDmg, nx * 210, ny * 210, '#fde68a');
        }
      }
    } else if (def.kind === 'tidal_beam') {
      const nT = this.findNearestEnemies(1, 580);
      const nearest = nT > 0 ? this.targetsOut[0] : undefined;
      const baseAngle = nearest
        ? Math.atan2(nearest.y - this.playerY, nearest.x - this.playerX)
        : this.facingX > 0
          ? 0
          : Math.PI;
      const tideRadius = 122 * areaScale;
      const arcSpan = 2.05;
      this.pushEffect('tidal_crescent', this.playerX, this.playerY, baseAngle, tideRadius, arcSpan, 0.3, def.color, def.accentColor);
      this.applyArcDamage(this.playerX, this.playerY, baseAngle, tideRadius, arcSpan, Math.round(dmg * 0.85), 260, '#38BDF8');
      const beamCount = Math.min(5, count);
      const spread = 0.22;
      for (let i = 0; i < beamCount; i++) {
        const a = baseAngle + (i - (beamCount - 1) * 0.5) * spread;
        this.pushProjectile(
          'tidal_beam',
          this.playerX + Math.cos(a) * 20,
          this.playerY + Math.sin(a) * 20,
          a,
          spec.speed,
          15 * Math.min(1.6, 0.82 + areaScale * 0.22),
          62 * Math.min(1.5, 0.85 + areaScale * 0.18),
          dmg,
          spec.pierce,
          Math.max(0.85, spec.duration),
          def.color,
          def.accentColor,
          185
        );
      }
    } else if (def.kind === 'homing_lance') {
      const nT = this.findPriorityEnemies(count, 680);
      const targets = this.targetsOut;
      for (let i = 0; i < count; i++) {
        const target = nT > 0 ? targets[i % nT] : undefined;
        const angle = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) + (nT < count ? (i - (count - 1) * 0.5) * 0.12 : 0)
          : (i * Math.PI * 2) / count;
        this.pushProjectile(
          'celestial_lance',
          this.playerX,
          this.playerY,
          angle,
          spec.speed,
          10 * Math.min(1.45, 0.88 + areaScale * 0.15),
          44 * Math.min(1.4, 0.9 + areaScale * 0.12),
          dmg,
          spec.pierce,
          Math.max(1.0, spec.duration),
          def.color,
          def.accentColor,
          120
        );
      }
    } else if (def.kind === 'sky_lightning') {
      const strikeRadius = 70 * areaScale;
      const nPool = this.findVisibleEnemies();
      const poolArr = this.targetsOut;
      const out = this.scratchB;
      for (let i = 0; i < count; i++) {
        let tx: number;
        let ty: number;
        if (nPool > 0) {
          const picked = poolArr[Math.floor(this.rng() * nPool)];
          tx = picked.x;
          ty = picked.y;
        } else {
          const a = this.rng() * Math.PI * 2;
          const d = 90 + this.rng() * 200;
          tx = this.playerX + Math.cos(a) * d;
          ty = this.playerY + Math.sin(a) * d;
        }
        const ef = this.pushEffect('lightning_bolt', tx, ty, 0, strikeRadius, Math.PI * 2, 0.34, def.color, def.accentColor);
        if (ef) {
          const points: Array<{ x: number; y: number }> = [];
          const skyTopY = ty - Math.max(360, this.height * 0.6);
          const segments = 7;
          for (let s = 0; s <= segments; s++) {
            const frac = s / segments;
            const jitter = s === 0 || s === segments ? 0 : (this.rng() - 0.5) * 44;
            points.push({ x: tx + jitter, y: skyTopY + (ty - skyTopY) * frac });
          }
          ef.points = points;
        }
        // NB: the hash query below overwrites scratchB, but poolArr is targetsOut (separate).
        const n = this.hash.query(tx, ty, strikeRadius, out);
        for (let j = 0; j < n; j++) {
          const e = out[j];
          if (e.hp <= 0) continue;
          const dx = e.x - tx;
          const dy = e.y - ty;
          const r = strikeRadius + e.radius;
          if (dx * dx + dy * dy <= r * r) {
            const dist = Math.hypot(dx, dy) || 1;
            this.damageEnemy(e, dmg, (dx / dist) * 130, (dy / dist) * 130, '#e9d5ff');
          }
        }
        if (!this.reduceEffects) emitLegacy(this.fx.particles, tx, ty, def.accentColor, 7, 'spark');
      }
    } else if (def.kind === 'meteor_rain') {
      const nPool = this.findVisibleEnemies();
      const poolArr = this.targetsOut;
      const zoneRadius = 74 * areaScale;
      for (let i = 0; i < count; i++) {
        let tx: number;
        let ty: number;
        if (nPool > 0) {
          const target = poolArr[Math.floor(this.rng() * nPool)];
          tx = target.x + (this.rng() - 0.5) * 36;
          ty = target.y + (this.rng() - 0.5) * 36;
        } else {
          const a = this.rng() * Math.PI * 2;
          const d = 100 + this.rng() * 210;
          tx = this.playerX + Math.cos(a) * d;
          ty = this.playerY + Math.sin(a) * d;
        }
        const ef = this.pushEffect('meteor_fall', tx, ty, 0, zoneRadius, Math.PI * 2, 0.4, def.color, def.accentColor);
        if (ef) {
          ef.startX = tx + 190;
          ef.startY = ty - 340;
          ef.targetX = tx;
          ef.targetY = ty;
          ef.damage = dmg;
          ef.zoneRadius = zoneRadius;
          ef.zoneDuration = Math.max(1.8, spec.duration);
        }
      }
    } else if (def.kind === 'boomerang') {
      const nT = this.findNearestEnemies(count, 580);
      const targets = this.targetsOut;
      for (let i = 0; i < count; i++) {
        const target = nT > 0 ? targets[i % nT] : undefined;
        const angle = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) + (nT < count ? (i - (count - 1) * 0.5) * 0.35 : 0)
          : (i * Math.PI * 2) / count + this.simTime;
        const p = this.pushProjectile(
          'prism_boomerang',
          this.playerX,
          this.playerY,
          angle,
          spec.speed,
          17 * Math.min(1.65, 0.82 + areaScale * 0.22),
          20,
          dmg,
          spec.pierce,
          Math.max(2.0, spec.duration),
          def.color,
          def.accentColor,
          115
        );
        if (p) {
          p.boomerangPhase = 'out';
          p.boomerangMaxOutTime = 0.58;
          p.boomerangElapsed = 0;
          p.boomerangSpeed = spec.speed;
          p.spinAngle = 0;
        }
      }
    }
  }

  private applyArcDamage(
    cx: number,
    cy: number,
    centerAngle: number,
    radius: number,
    arcSpan: number,
    damage: number,
    knockback: number,
    textColor: string
  ): void {
    const halfSpan = arcSpan * 0.5 + 0.18;
    const out = this.scratchB;
    const n = this.hash.query(cx, cy, radius, out);
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (e.hp <= 0) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius + e.radius) continue;
      const ang = Math.atan2(dy, dx);
      if (Math.abs(normalizeAngle(ang - centerAngle)) <= halfSpan || dist < 34) {
        const nx = dist > 0.01 ? dx / dist : Math.cos(centerAngle);
        const ny = dist > 0.01 ? dy / dist : Math.sin(centerAngle);
        this.damageEnemy(e, damage, nx * knockback, ny * knockback, textColor);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const list = this.projectiles;
    const out = this.scratchA;
    let w = 0;
    for (let r = 0; r < list.length; r++) {
      const p = list[r];
      if (this.stepProjectile(p, dt, out)) list[w++] = p;
      else this.projPool.release(p);
    }
    list.length = w;
  }

  /** Returns false when the projectile should be removed. */
  private stepProjectile(p: SimProjectile, dt: number, out: SimEnemy[]): boolean {
    p.life -= dt;
    if (p.life <= 0) return false;

    if (p.kind === 'star_bolt' || p.kind === 'celestial_lance' || p.kind === 'prism_boomerang') {
      let pt: { x: number; y: number };
      if (p.trail.length >= TRAIL_LEN) {
        pt = p.trail.shift()!;
      } else {
        pt = this.trailPointPool.pop() ?? { x: 0, y: 0 };
      }
      pt.x = p.x;
      pt.y = p.y;
      p.trail.push(pt);
    }

    if (p.kind === 'star_bolt') {
      let target: EnemyEntity | null = p.homingRef;
      if (target && (target.hp <= 0 || target.id !== p.homingTargetId)) target = null;
      if (!target) {
        target = this.findNearestEnemyFrom(p.x, p.y, 340, p.hitSet);
        p.homingRef = target;
        p.homingTargetId = target?.id;
      }
      if (target) {
        const desired = Math.atan2(target.y - p.y, target.x - p.x);
        const diff = normalizeAngle(desired - p.angle);
        const turn = clamp(diff, -5.2 * dt, 5.2 * dt);
        const spd = Math.hypot(p.vx, p.vy);
        p.angle += turn;
        p.vx = Math.cos(p.angle) * spd;
        p.vy = Math.sin(p.angle) * spd;
      }
    }

    if (p.kind === 'prism_boomerang') {
      p.spinAngle = (p.spinAngle ?? 0) + 15 * dt;
      p.boomerangElapsed = (p.boomerangElapsed ?? 0) + dt;
      const maxOut = p.boomerangMaxOutTime ?? 0.58;
      const speed = p.boomerangSpeed ?? 480;
      if (p.boomerangPhase === 'out') {
        const decel = Math.max(0.18, 1 - (p.boomerangElapsed / maxOut) * 0.82);
        p.vx = Math.cos(p.angle) * speed * decel;
        p.vy = Math.sin(p.angle) * speed * decel;
        if (p.boomerangElapsed >= maxOut) {
          p.boomerangPhase = 'return';
          p.hitSet.clear();
        }
      } else {
        const dx = this.playerX - p.x;
        const dy = this.playerY - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 28) return false;
        const returnSpeed = speed * 1.18;
        p.vx = (dx / dist) * returnSpeed;
        p.vy = (dy / dist) * returnSpeed;
        p.angle = Math.atan2(dy, dx);
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const n = this.hash.query(p.x, p.y, p.radius, out);
    for (let j = 0; j < n; j++) {
      const e = out[j];
      if (e.hp <= 0 || p.hitSet.has(e.id)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const hitR = p.radius + e.radius;
      if (dx * dx + dy * dy <= hitR * hitR) {
        p.hitSet.add(e.id);
        const spd = Math.hypot(p.vx, p.vy) || 1;
        this.damageEnemy(e, p.damage, (p.vx / spd) * p.knockback, (p.vy / spd) * p.knockback, p.accentColor);
        if (this.hitFxBudget > 0 && !this.reduceEffects) emitLegacy(this.fx.particles, p.x, p.y, p.color, 3, 'spark');
        p.pierceLeft -= 1;
        if (p.pierceLeft <= 0 && p.kind !== 'prism_boomerang') return false;
      }
    }
    return true;
  }

  private updateEffects(dt: number): void {
    const list = this.effects;
    const out = this.scratchA;
    let w = 0;
    for (let r = 0; r < list.length; r++) {
      const ef = list[r];
      ef.life -= dt;

      if (ef.kind === 'meteor_fall' && ef.life <= 0) {
        const tx = ef.targetX ?? ef.x;
        const ty = ef.targetY ?? ef.y;
        const zoneR = ef.zoneRadius ?? 74;
        const impactDmg = ef.damage ?? 30;
        const n = this.hash.query(tx, ty, zoneR, out);
        for (let j = 0; j < n; j++) {
          const e = out[j];
          if (e.hp <= 0) continue;
          const dx = e.x - tx;
          const dy = e.y - ty;
          const rr = zoneR + e.radius;
          if (dx * dx + dy * dy <= rr * rr) {
            const dist = Math.hypot(dx, dy) || 1;
            this.damageEnemy(e, impactDmg, (dx / dist) * 165, (dy / dist) * 165, '#fef08a');
          }
        }
        if (!this.reduceEffects) emitLegacy(this.fx.particles, tx, ty, '#fbbf24', 10, 'star');
        this.addCameraShake(3.5);
        const zone = this.pushEffect('meteor_zone', tx, ty, 0, zoneR, Math.PI * 2, ef.zoneDuration ?? 2.4, ef.color, ef.accentColor);
        if (zone) {
          zone.damage = Math.max(1, Math.round(impactDmg * 0.42));
          zone.tickTimer = 0.42;
        }
        this.effectPool.release(ef);
        continue;
      }

      if (ef.kind === 'meteor_zone') {
        ef.tickTimer = (ef.tickTimer ?? 0.45) - dt;
        if (ef.tickTimer <= 0) {
          ef.tickTimer = 0.45;
          const burnDmg = Math.max(1, Math.round(ef.damage ?? 12));
          const n = this.hash.query(ef.x, ef.y, ef.radius, out);
          for (let j = 0; j < n; j++) {
            const e = out[j];
            if (e.hp <= 0) continue;
            const dx = e.x - ef.x;
            const dy = e.y - ef.y;
            const rr = ef.radius + e.radius;
            if (dx * dx + dy * dy <= rr * rr) {
              this.damageEnemy(e, burnDmg, 0, 0, '#fbbf24');
            }
          }
        }
      }

      if (ef.life <= 0) {
        this.effectPool.release(ef);
        continue;
      }
      list[w++] = ef;
    }
    list.length = w;
    for (let i = 0; i < this.pendingEffects.length; i++) list.push(this.pendingEffects[i]);
    this.pendingEffects.length = 0;
  }

  // ==================== ENEMIES & COMBAT ====================

  private updateEnemies(dt: number, stats: EffectiveStats): void {
    const list = this.enemies;
    const count = list.length;
    const out = this.scratchA;
    const despawnDist = Math.max(this.width, this.height) * 1.45;
    const despawnD2 = despawnDist * despawnDist;
    const buff = this.eventDirector.enemyBuffMul;
    const kbDecay = Math.exp(-8 * dt);
    const px = this.playerX;
    const py = this.playerY;

    for (let i = 0; i < count; i++) {
      const e = list[i];
      if (e.hp <= 0) continue;
      if (e.orbitCd > 0) e.orbitCd -= dt;
      e.buffed = buff > 1 && !e.role && !e.bossKind ? true : undefined;

      const dx = px - e.x;
      const dy = py - e.y;
      const d2 = dx * dx + dy * dy;

      // Bosses & event objects move under their own director
      if (e.bossKind || e.role) {
        if (e.bossKind) {
          const hitDist = e.radius + this.playerRadius * 0.85;
          if (d2 <= hitDist * hitDist) this.damagePlayer(e.damage, stats);
        } else if (e.role !== 'treasure_runner') {
          if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
          e.knockX = 0;
          e.knockY = 0;
        }
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);

      // Recycle normal enemies that drift very far away
      if (d2 > despawnD2 && !e.elite) {
        e.despawned = true;
        e.hp = 0;
        continue;
      }
      const dist = Math.sqrt(d2) || 1;

      const slowMul = e.slowTimer > 0 ? 0.68 : 1;
      const spd = e.speed * slowMul * (buff > 1 ? Math.min(1.5, buff) : 1);
      let moveX = (dx / dist) * spd;
      let moveY = (dy / dist) * spd;

      // Soft separation via spatial hash (cap neighbours checked)
      const n = this.hash.query(e.x, e.y, e.radius, out);
      if (n > 1) {
        let pushX = 0;
        let pushY = 0;
        let checked = 0;
        for (let b = 0; b < n && checked < 6; b++) {
          const other = out[b];
          if (other === e || other.hp <= 0) continue;
          checked++;
          const ox = e.x - other.x;
          const oy = e.y - other.y;
          const minDist = (e.radius + other.radius) * 0.85;
          const od2 = ox * ox + oy * oy;
          if (od2 > 0.01 && od2 < minDist * minDist) {
            const d = Math.sqrt(od2);
            const force = (minDist - d) / minDist;
            pushX += (ox / d) * force * 85;
            pushY += (oy / d) * force * 85;
          }
        }
        moveX += pushX;
        moveY += pushY;
      }

      e.vx = moveX + e.knockX;
      e.vy = moveY + e.knockY;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.knockX *= kbDecay;
      e.knockY *= kbDecay;

      if (Math.abs(dx) > 4) {
        e.facingX = dx > 0 ? 1 : -1;
      }

      if (e.archetype.firesProjectiles && dist < 560) {
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0) {
            this.fireEnemyProjectile(e);
            e.shootTimer = e.archetype.projectileCooldown ?? 3.0;
          }
        } else {
          e.shootTimer -= dt;
          if (e.shootTimer <= 0) {
            e.telegraphMax = e.archetype.isBoss ? 0.65 : 0.48;
            e.telegraphTimer = e.telegraphMax;
            e.telegraphTargetX = px;
            e.telegraphTargetY = py;
          }
        }
      }

      const hitDist = e.radius + this.playerRadius * 0.85;
      if (dist <= hitDist) {
        this.damagePlayer(buff > 1 ? e.damage * buff : e.damage, stats);
      }
    }
  }

  private spawnEnemyProjectile(
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    damage: number,
    color: string,
    core: string
  ): void {
    if (this.enemyProjectiles.length >= MAX_ENEMY_PROJECTILES) return;
    const ep = this.eprojPool.acquire();
    ep.id = this.nextEntityId++;
    ep.x = x;
    ep.y = y;
    ep.vx = vx;
    ep.vy = vy;
    ep.radius = radius;
    ep.damage = damage;
    ep.life = 3.4;
    ep.color = color;
    ep.coreColor = core;
    this.enemyProjectiles.push(ep);
  }

  private fireEnemyProjectile(e: EnemyEntity): void {
    const baseAngle = Math.atan2(e.telegraphTargetY - e.y, e.telegraphTargetX - e.x);
    const isBoss = Boolean(e.archetype.isBoss);
    const isMini = Boolean(e.archetype.isMiniBoss);
    const shots = isBoss ? 5 : isMini ? 3 : e.elite ? 3 : 1;
    const spread = isBoss ? 0.24 : 0.28;
    const speed = isBoss ? 255 : 225;
    for (let i = 0; i < shots; i++) {
      const a = baseAngle + (i - (shots - 1) * 0.5) * spread;
      this.spawnEnemyProjectile(
        e.x,
        e.y,
        Math.cos(a) * speed,
        Math.sin(a) * speed,
        isBoss ? 9 : 6.5,
        Math.max(6, Math.round(e.damage * 0.85)),
        '#f43f5e',
        '#fda4af'
      );
    }
  }

  private updateEnemyProjectiles(dt: number, stats: EffectiveStats): void {
    const list = this.enemyProjectiles;
    const hitR = this.playerRadius * 0.8;
    let w = 0;
    for (let r = 0; r < list.length; r++) {
      const ep = list[r];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;
      let alive = ep.life > 0;
      if (alive) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        const rr = ep.radius + hitR;
        if (dx * dx + dy * dy <= rr * rr) {
          this.damagePlayer(ep.damage, stats);
          if (!this.reduceEffects) emitLegacy(this.fx.particles, ep.x, ep.y, '#fb7185', 5, 'circle');
          alive = false;
        }
      }
      if (alive) list[w++] = ep;
      else this.eprojPool.release(ep);
    }
    list.length = w;
  }

  private damageEnemy(enemy: EnemyEntity, amount: number, knockX: number, knockY: number, color: string): void {
    if (enemy.hp <= 0) return;
    void color;

    enemy.hp -= amount;
    enemy.hitFlash = 0.1;

    const kbResist = enemy.bossKind
      ? enemy.bossKind === 'final'
        ? 0.05
        : 0.15
      : enemy.role
        ? enemy.role === 'treasure_runner'
          ? 0.5
          : 0
        : enemy.elite
          ? 0.4
          : 1.0;
    enemy.knockX += knockX * kbResist;
    enemy.knockY += knockY * kbResist;

    const isBig = amount >= 45;
    if (this.dmgNumBudget > 0 || enemy.bossKind) {
      this.dmgNumBudget--;
      this.fx.damage.spawn(enemy.x, enemy.y - enemy.radius * 0.6, amount, {
        tier: tierForDamage(amount),
        targetId: enemy.id,
      });
    }
    this.fx.onEnemyHit(enemy, amount, knockX, knockY, isBig);
    if (this.hitFxBudget > 0) {
      this.hitFxBudget--;
      FxPresets.hit(this.fx.particles, enemy.x, enemy.y, enemy.archetype.color, knockX || 1, knockY);
    }

    if (this.simTime - this.lastHitSfx > 0.045) {
      this.lastHitSfx = this.simTime;
      soundEngine.playHit();
    }

    if (enemy.hp <= 0) {
      this.onEnemyKilled(enemy as SimEnemy);
    }
  }

  /** Called at the moment of death (the entity is compacted out at the end of the step). */
  private onEnemyKilled(enemy: SimEnemy): void {
    this.kills += 1;
    if (this.simTime - this.lastKillSfx > 0.035) {
      this.lastKillSfx = this.simTime;
      soundEngine.playKill();
    }
    const big = !!(enemy.bossKind || enemy.elite || enemy.role);
    if (big || this.hitFxBudget > 0) {
      FxPresets.kill(
        this.fx.particles,
        enemy.x,
        enemy.y,
        enemy.archetype.shape,
        enemy.archetype.color,
        enemy.archetype.coreColor,
        !!enemy.bossKind
      );
    }

    if (enemy.role) this.eventDirector.onEnemyKilled(enemy, this.host);

    if (enemy.xpValue > 0) {
      const xpKind: PickupKind = enemy.xpValue >= 18 ? 'xp_large' : enemy.xpValue >= 8 ? 'xp_mid' : 'xp_small';
      this.spawnPickup(xpKind, enemy.x, enemy.y, enemy.xpValue);
    }
    if (this.rng() < enemy.goldChance || enemy.bossKind || enemy.elite) {
      this.spawnPickup('gold', enemy.x + 12, enemy.y - 6, enemy.goldValue);
    }

    if (!enemy.bossKind && !enemy.role) {
      const roll = this.rng();
      if (roll < (enemy.elite ? 0.12 : 0.011)) {
        this.spawnPickup('heal', enemy.x - 10, enemy.y, 0.25);
      } else if (roll < (enemy.elite ? 0.16 : 0.0145)) {
        this.spawnPickup('magnet', enemy.x + 10, enemy.y, 1);
      }
    }
    // Boss rewards / stage clear are handled in onBossDefeated (after reap).
  }

  private damagePlayer(rawDamage: number, stats: EffectiveStats): void {
    if (this.invulnTimer > 0 || this.ended || this.stress) return;

    const dmg = Math.max(1, Math.round(rawDamage - stats.armor));
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlashTimer = 0.16;
    this.invulnTimer = 0.48;
    this.fx.onPlayerHurt();
    FxPresets.playerHurt(this.fx.particles, this.playerX, this.playerY);
    this.triggerScreenFlash('#f43f5e', 0.22);
    this.fx.damage.spawn(this.playerX, this.playerY - 26, dmg, { tier: 'hurt', prefix: '-' });
    soundEngine.playPlayerHurt();

    if (this.hp <= 0) {
      if (this.revivesLeft > 0) {
        this.triggerRevive(stats);
      } else {
        this.finishRun(false);
      }
    }
  }

  private triggerRevive(stats: EffectiveStats): void {
    this.revivesLeft -= 1;
    this.hp = Math.max(1, Math.round(this.maxHp * 0.65));
    this.invulnTimer = 2.2;
    this.addCameraShake(12);
    this.triggerScreenFlash('#fef08a', 0.55);
    soundEngine.playRevive();

    const novaRadius = 330;
    this.pushEffect('revive_nova', this.playerX, this.playerY, 0, novaRadius, Math.PI * 2, 0.65, '#f7dfa4', '#ffffff');

    const novaDmg = Math.round(140 * stats.mightMul);
    const out = this.scratchB;
    const n = this.hash.query(this.playerX, this.playerY, novaRadius, out);
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (e.hp <= 0) continue;
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist <= novaRadius + e.radius) {
        this.damageEnemy(e, novaDmg, (dx / dist) * 420, (dy / dist) * 420, '#fef08a');
      }
    }

    for (const ep of this.enemyProjectiles) {
      const dx = ep.x - this.playerX;
      const dy = ep.y - this.playerY;
      if (dx * dx + dy * dy <= novaRadius * novaRadius) ep.life = 0;
    }

    FxPresets.levelUp(this.fx.particles, this.playerX, this.playerY);
    this.fx.damage.spawn(this.playerX, this.playerY - 28, this.hp, {
      tier: 'heal',
      prefix: '+',
      suffix: ' HP',
      scale: 1.15,
    });
    this.showBanner(
      {
        'zh-TW': '✦ 星界不滅恩典發動！生命回復 65%',
        en: '✦ ASTRAL REVIVAL! Restored 65% HP!',
        ja: '✦ 星界の不滅恩寵発動！HP 65%回復！',
      },
      3.0
    );
    this.emitHud();
  }

  // ==================== PICKUPS, XP & CHESTS ====================

  private spawnChestPickup(x: number, y: number, chestId: RewardChestId): void {
    const def = this.content.chests.get(chestId);
    const p = this.spawnPickup('chest', x, y, 1, true);
    if (p) {
      p.chestId = def ? def.id : chestId;
      p.chestTier = def?.tier ?? 'common';
    }
  }

  private spawnPickup(kind: PickupKind, x: number, y: number, value: number, force = false): PickupEntity | null {
    const isXp = kind === 'xp_small' || kind === 'xp_mid' || kind === 'xp_large';
    if (isXp && this.pickups.length >= GEM_MERGE_THRESHOLD) {
      // cheap merge: fold into a nearby (or, at the cap, any) idle gem
      const merged = this.mergeGemInto(x, y, value, this.pickups.length >= MAX_PICKUPS);
      if (merged) return merged;
    }
    if (this.pickups.length >= MAX_PICKUPS && !force && kind !== 'chest') return null;
    const p = this.pickupPool.acquire();
    p.id = this.nextEntityId++;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.value = value;
    p.bobPhase = this.rng() * Math.PI * 2;
    p.magnetized = false;
    p.life = kind === 'chest' ? 9999 : 65;
    p.chestId = undefined;
    p.chestTier = undefined;
    this.pickups.push(p);
    return p;
  }

  private mergeGemInto(x: number, y: number, value: number, any: boolean): PickupEntity | null {
    const list = this.pickups;
    let best: PickupEntity | null = null;
    let bestD2 = any ? Infinity : 90 * 90;
    // scan the most recent gems (recent drops cluster near the fighting)
    const start = Math.max(0, list.length - 64);
    for (let i = list.length - 1; i >= start; i--) {
      const p = list[i];
      if (p.magnetized || p.life <= 0 || (p.kind !== 'xp_small' && p.kind !== 'xp_mid' && p.kind !== 'xp_large')) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = p;
      }
    }
    if (!best) return null;
    best.value += value;
    best.kind = best.value >= 18 ? 'xp_large' : best.value >= 8 ? 'xp_mid' : 'xp_small';
    return best;
  }

  /** Periodic grid merge of idle XP gems (bounded pickup count, no per-frame churn). */
  private mergeGems(): void {
    const grid = this.gemGrid;
    grid.clear();
    const inv = 1 / 72;
    for (const p of this.pickups) {
      if (p.life <= 0 || p.magnetized) continue;
      if (p.kind !== 'xp_small' && p.kind !== 'xp_mid' && p.kind !== 'xp_large') continue;
      const key = (Math.floor(p.x * inv) & 0xffff) * 65536 + (Math.floor(p.y * inv) & 0xffff);
      const keep = grid.get(key);
      if (!keep) {
        grid.set(key, p);
      } else {
        keep.value += p.value;
        keep.kind = keep.value >= 18 ? 'xp_large' : keep.value >= 8 ? 'xp_mid' : 'xp_small';
        p.life = 0; // removed in updatePickups
      }
    }
  }

  private updatePickups(dt: number, stats: EffectiveStats): void {
    this.gemMergeTimer -= dt;
    if (this.gemMergeTimer <= 0) {
      this.gemMergeTimer = 0.5;
      if (this.pickups.length > GEM_MERGE_THRESHOLD) this.mergeGems();
    }

    const magnetR2 = stats.pickupRadius * stats.pickupRadius;
    const collectR2 = 28 * 28;
    const list = this.pickups;
    let w = 0;
    for (let r = 0; r < list.length; r++) {
      const p = list[r];
      p.life -= dt;
      let keep = p.life > 0;
      if (keep && !this.isPaused()) {
        const dx = this.playerX - p.x;
        const dy = this.playerY - p.y;
        const dist2 = dx * dx + dy * dy;
        if (p.kind === 'chest') {
          if (dist2 < 46 * 46) {
            const dist = Math.sqrt(dist2) || 1;
            p.x += (dx / dist) * 240 * dt;
            p.y += (dy / dist) * 240 * dt;
          }
        } else {
          if (!p.magnetized && dist2 <= magnetR2) p.magnetized = true;
          if (p.magnetized) {
            const dist = Math.sqrt(dist2) || 1;
            p.x += (dx / dist) * 520 * dt;
            p.y += (dy / dist) * 520 * dt;
          }
        }
        if (dist2 <= collectR2) {
          this.collectPickup(p, stats);
          keep = false;
        }
      }
      if (keep) list[w++] = p;
      else this.pickupPool.release(p);
    }
    list.length = w;
  }

  private collectPickup(p: PickupEntity, stats: EffectiveStats): void {
    if (p.kind === 'xp_small' || p.kind === 'xp_mid' || p.kind === 'xp_large') {
      const gained = p.value * stats.xpGainMul * this.eventDirector.xpMul;
      this.xp += gained;
      if (this.simTime - this.lastXpSfx > 0.04) {
        this.lastXpSfx = this.simTime;
        soundEngine.playXp();
      }
      if (this.hitFxBudget > 0) {
        FxPresets.pickup(
          this.fx.particles,
          p.x,
          p.y,
          p.kind === 'xp_small' ? '#6fb3d9' : p.kind === 'xp_mid' ? '#66c29a' : '#e8b54d'
        );
      }

      let leveled = false;
      while (this.xp >= this.xpToNext) {
        this.xp -= this.xpToNext;
        this.level += 1;
        this.xpToNext = xpRequiredForLevel(this.level);
        this.pendingDrafts += 1;
        leveled = true;
      }

      if (leveled) {
        soundEngine.playLevelUp();
        FxPresets.levelUp(this.fx.particles, this.playerX, this.playerY);
        this.continueDrafts();
      }
    } else if (p.kind === 'gold') {
      const amt = Math.max(1, Math.round(p.value * stats.goldGainMul));
      this.goldCollected += amt;
      soundEngine.playGold();
      FxPresets.pickup(this.fx.particles, p.x, p.y, '#e8b54d');
      if (this.dmgNumBudget-- > 0) {
        this.fx.damage.spawn(p.x, p.y - 10, amt, { tier: 'gold', prefix: '+', suffix: ' G', scale: 0.9 });
      }
    } else if (p.kind === 'heal') {
      const healAmt = Math.round(this.maxHp * 0.25);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      soundEngine.playXp();
      FxPresets.pickup(this.fx.particles, this.playerX, this.playerY, '#66c29a');
      this.fx.damage.spawn(this.playerX, this.playerY - 24, healAmt, { tier: 'heal', prefix: '+', suffix: ' HP' });
    } else if (p.kind === 'magnet') {
      this.magnetizeAll();
      this.showBanner(
        {
          'zh-TW': '◎ 星海引力爆發！全場經驗晶石瞬間匯聚！',
          en: '◎ MAGNET NOVA! Pulling all XP gems across the arena!',
          ja: '◎ マグネットノヴァ！全経験値ジェムを回収！',
        },
        2.5
      );
    } else if (p.kind === 'chest') {
      this.openChest(p.chestId ?? 'common', p.x, p.y);
    }
  }

  private magnetizeAll(): void {
    for (const other of this.pickups) {
      if (other.kind === 'xp_small' || other.kind === 'xp_mid' || other.kind === 'xp_large') other.magnetized = true;
    }
    soundEngine.playChest();
    this.pushEffect('chest_burst', this.playerX, this.playerY, 0, 260, Math.PI * 2, 0.5, '#38bdf8', '#a78bfa');
    emitLegacy(this.fx.particles, this.playerX, this.playerY, '#6fb3d9', 16, 'star');
  }

  private rollChest(def: RewardChestDef): RewardEntry[] {
    const out: RewardEntry[] = [...def.guaranteed];
    const pool = def.pool.slice();
    for (let i = 0; i < def.rolls && pool.length > 0; i++) {
      let total = 0;
      for (const e of pool) total += Math.max(0, e.weight);
      let r = this.rng() * total;
      let idx = pool.length - 1;
      for (let j = 0; j < pool.length; j++) {
        r -= Math.max(0, pool[j].weight);
        if (r <= 0) {
          idx = j;
          break;
        }
      }
      out.push(pool[idx]);
      pool.splice(idx, 1);
    }
    return out;
  }

  private openChest(chestId: RewardChestId, x: number, y: number): void {
    const def = this.content.chests.get(chestId) ?? this.content.chests.get('common');
    if (!def) return;
    this.chestsOpened += 1;
    const stats = this.computeStats();
    const items: ChestRewardItem[] = [];
    const prevMaxHp = this.maxHp;

    for (const r of this.rollChest(def)) {
      const meta = REWARD_META[r.kind];
      let title: LocalizedText;
      let desc: LocalizedText;
      switch (r.kind) {
        case 'multi_level_up': {
          const n = Math.max(1, Math.round(r.amount));
          this.pendingDrafts += n;
          title = L(`連續升級 ×${n}`, `Level Up ×${n}`, `連続レベルアップ ×${n}`);
          desc = L(`立即獲得 ${n} 次升級選擇。`, `Choose ${n} upgrades right away.`, `${n}回のアップグレードを即時選択。`);
          break;
        }
        case 'weapon_evolution': {
          const res = this.evolveWeapon(Math.max(1, Math.round(r.amount)));
          if (res) {
            title = L(`武器進化：${res.name['zh-TW']}`, `Weapon Evolution: ${res.name.en}`, `武器進化：${res.name.ja}`);
            desc = L(`Lv.${res.from} → Lv.${res.to}`, `Lv.${res.from} → Lv.${res.to}`, `Lv.${res.from} → Lv.${res.to}`);
          } else {
            const g = Math.round(150 * r.amount * stats.goldGainMul);
            this.goldCollected += g;
            title = L('武器已滿級：轉換為金幣', 'Weapons maxed: converted to Gold', '武器最大：ゴールドに変換');
            desc = L(`+${g} 金幣`, `+${g} Gold`, `+${g} G`);
          }
          break;
        }
        case 'extra_slot': {
          const before = this.weaponSlots + this.passiveSlots;
          const add = Math.max(1, Math.round(r.amount));
          this.weaponSlots = Math.min(MAX_SLOTS, this.weaponSlots + add);
          this.passiveSlots = Math.min(MAX_SLOTS, this.passiveSlots + add);
          if (this.weaponSlots + this.passiveSlots > before) {
            title = L('擴充欄位 +1', 'Extra Slot +1', '枠拡張 +1');
            desc = L(
              `武器欄 ${this.weaponSlots} / 被動欄 ${this.passiveSlots}`,
              `Weapon slots ${this.weaponSlots} / Passive slots ${this.passiveSlots}`,
              `武器枠 ${this.weaponSlots} / パッシブ枠 ${this.passiveSlots}`
            );
          } else {
            this.bonusMight += 0.08;
            title = L('欄位已滿：力量 +8%', 'Slots maxed: Might +8%', '枠最大：攻撃力 +8%');
            desc = L('本局傷害提升。', 'Damage increased for this run.', 'このランの与ダメージ上昇。');
          }
          break;
        }
        case 'big_gold': {
          const g = Math.round(r.amount * stats.goldGainMul);
          this.goldCollected += g;
          title = L(`星金 +${g}`, `Gold +${g}`, `ゴールド +${g}`);
          desc = L('受金幣加成影響。', 'Scaled by your Gold Gain.', 'ゴールド獲得倍率適用。');
          break;
        }
        case 'full_heal': {
          const frac = Math.min(1, r.amount);
          const amt = Math.round(this.maxHp * frac);
          this.hp = Math.min(this.maxHp, this.hp + amt);
          const pct = Math.round(frac * 100);
          title = L(`生命回復 ${pct}%`, `Heal ${pct}%`, `HP回復 ${pct}%`);
          desc = L(`+${amt} 生命值`, `+${amt} HP`, `+${amt} HP`);
          break;
        }
        case 'max_hp_up': {
          const a = Math.round(r.amount);
          this.bonusMaxHp += a;
          title = L(`最大生命 +${a}`, `Max HP +${a}`, `最大HP +${a}`);
          desc = L('本局有效。', 'For this run.', 'このラン中有効。');
          break;
        }
        case 'might_up': {
          this.bonusMight += r.amount;
          const pct = Math.round(r.amount * 100);
          title = L(`力量 +${pct}%`, `Might +${pct}%`, `攻撃力 +${pct}%`);
          desc = L('本局傷害提升。', 'Damage increased for this run.', 'このランの与ダメージ上昇。');
          break;
        }
        case 'magnet': {
          this.magnetizeAll();
          title = L('星海引力', 'Magnet Nova', 'マグネットノヴァ');
          desc = L('全場經驗晶石匯聚。', 'Pulls every XP gem on the map.', '全経験値ジェムを回収。');
          break;
        }
        case 'revive': {
          const a = Math.max(1, Math.round(r.amount));
          this.revivesLeft += a;
          title = L(`復活 +${a}`, `Revive +${a}`, `復活 +${a}`);
          desc = L('倒下時自動復活。', 'Auto-revive when you fall.', '倒れた時に自動復活。');
          break;
        }
        default: {
          title = L('神秘獎勵', 'Mystery Reward', '謎の報酬');
          desc = L('', '', '');
        }
      }
      items.push({ kind: r.kind, icon: meta?.icon ?? '✦', title, desc, color: meta?.color });
    }

    this.onBuildChanged();
    const after = this.computeStats();
    this.maxHp = after.maxHp;
    if (this.maxHp > prevMaxHp) this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp));

    soundEngine.playChest();
    this.triggerScreenFlash(def.color, 0.35);
    this.addCameraShake(6);
    this.pushEffect('chest_burst', this.playerX, this.playerY, 0, 210, Math.PI * 2, 0.55, def.color, '#fb7299');
    this.fx.onChestOpen(x, y, def.tier);

    const reward: ChestReward = { chestId: def.id, tier: def.tier, name: def.name, items };
    if (this.callbacks.onChestOpen && !this.stress) {
      this.awaitingChest = true;
      this.clearInputs();
      this.callbacks.onChestOpen(reward);
      this.emitHud();
    } else {
      this.showBanner(L(`✦ ${def.name['zh-TW']}開啟！`, `✦ ${def.name.en} opened!`, `✦ ${def.name.ja} 開封！`), 3.0);
      this.continueDrafts();
    }
  }

  /** Adds levels to the highest-level non-maxed weapon; returns what changed. */
  private evolveWeapon(levels: number): { name: LocalizedText; from: number; to: number } | null {
    let best: ActiveWeaponSlot | null = null;
    let bestDef: WeaponDef | null = null;
    for (const w of this.weapons) {
      const def = WEAPONS[w.id];
      if (!def || w.level >= def.maxLevel) continue;
      if (!best || w.level > best.level) {
        best = w;
        bestDef = def;
      }
    }
    if (!best || !bestDef) return null;
    const from = best.level;
    best.level = Math.min(bestDef.maxLevel, best.level + levels);
    return { name: bestDef.name, from, to: best.level };
  }

  // ==================== FX HELPERS ====================

  private applyQuality(): void {
    this.fx.setQuality(this.reduceEffects);
  }

  private addCameraShake(mag: number): void {
    const m = this.reduceEffects ? mag * 0.4 : mag;
    this.fx.shake.addTrauma(Math.min(1, m / 16));
  }

  private triggerScreenFlash(color: string, alpha: number): void {
    this.screenFlash.color = color;
    this.screenFlash.alpha = Math.max(this.screenFlash.alpha, this.reduceEffects ? alpha * 0.5 : alpha);
  }

  private showBanner(text: LocalizedText, durationSec: number): void {
    this.bannerText = text;
    this.bannerTimer = durationSec;
  }

  // ==================== TARGETING (spatial hash, allocation-free) ====================

  /** Top-k insertion into targetsOut/targetsScore (ascending score). Returns the new count. */
  private insertTarget(k: number, limit: number, e: SimEnemy, score: number): number {
    const res = this.targetsOut;
    const sc = this.targetsScore;
    let j: number;
    if (k < limit) {
      j = k++;
    } else {
      if (score >= sc[limit - 1]) return k;
      j = limit - 1;
    }
    while (j > 0 && sc[j - 1] > score) {
      sc[j] = sc[j - 1];
      res[j] = res[j - 1];
      j--;
    }
    sc[j] = score;
    res[j] = e;
    return k;
  }

  /** Fills targetsOut with up to `limit` nearest live enemies; returns the count. */
  private findNearestEnemies(limit: number, maxRange: number): number {
    const out = this.scratchB;
    const n = this.hash.query(this.playerX, this.playerY, maxRange, out);
    const maxR2 = maxRange * maxRange;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (e.hp <= 0) continue;
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxR2) continue;
      k = this.insertTarget(k, limit, e, d2);
    }
    return k;
  }

  /** Highest priority (final boss > mid boss > elite/objective > hp, nearer first) into targetsOut. */
  private findPriorityEnemies(limit: number, maxRange: number): number {
    const out = this.scratchB;
    const n = this.hash.query(this.playerX, this.playerY, maxRange, out);
    const maxR2 = maxRange * maxRange;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (e.hp <= 0) continue;
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const d2 = dx * dx + dy * dy;
      if (d2 > maxR2) continue;
      const bossBonus = e.bossKind === 'final' ? 10000 : e.bossKind ? 6000 : e.elite || e.role ? 3000 : 0;
      const score = -(bossBonus + Math.min(e.hp, 2000) * 2 - Math.sqrt(d2) * 1.4); // lower = better
      k = this.insertTarget(k, limit, e, score);
    }
    return k;
  }

  private findNearestEnemyFrom(x: number, y: number, maxRange: number, exclude: Set<number>): SimEnemy | null {
    const out = this.scratchB;
    const n = this.hash.query(x, y, maxRange, out);
    let best: SimEnemy | null = null;
    let bestD2 = maxRange * maxRange;
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (e.hp <= 0 || exclude.has(e.id)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  /** Live enemies inside the camera view into targetsOut; returns the count. */
  private findVisibleEnemies(): number {
    const halfW = this.width * 0.5 + 30;
    const halfH = this.height * 0.5 + 30;
    const out = this.scratchB;
    const n = this.hash.query(this.cameraX, this.cameraY, Math.hypot(halfW, halfH), out);
    const res = this.targetsOut;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (e.hp <= 0) continue;
      if (Math.abs(e.x - this.cameraX) <= halfW && Math.abs(e.y - this.cameraY) <= halfH) res[k++] = e;
    }
    return k;
  }

  // ==================== HUD & RUN END ====================

  private emitHud(): void {
    const bosses = this.bossDirector.refreshHud();
    if (this.perfEnabled) this.refreshPerfStats();
    const ts = this.timerState;
    const first = bosses[0];
    this.callbacks.onHudUpdate({
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.maxHp,
      xp: Math.round(this.xp),
      xpToNext: this.xpToNext,
      level: this.level,
      elapsedSec: this.elapsedSec,
      stageDurationSec: CAMPAIGN_DURATION_SEC,
      isEndless: this.mode === 'endless',
      kills: this.kills,
      gold: this.goldCollected + this.milestoneBonus,
      revivesLeft: this.revivesLeft,
      weapons: this.weapons.map((w) => ({ ...w })),
      passives: this.passives.map((p) => ({ ...p })),
      boss: first ? { name: first.name, hp: first.hp, maxHp: first.maxHp } : null,
      bannerText: this.bannerText,
      fps: this.currentFps,
      mode: this.mode,
      runPhase: ts.phase,
      timerSec: ts.displaySec,
      timer: { ...ts },
      bosses: bosses.map((b) => ({ ...b })),
      bossWarning: this.bossWarning ? { ...this.bossWarning } : null,
      event: this.eventDirector.latest ? { ...this.eventDirector.latest } : null,
      events: this.eventDirector.hud.map((e) => ({ ...e })),
      weaponSlots: this.weaponSlots,
      passiveSlots: this.passiveSlots,
      difficulty: Math.round(this.rampNow.hpMul * 100) / 100,
      perf: this.perfEnabled ? { ...this.perfStats } : null,
    });
  }

  private finishRun(victory: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.clearInputs();
    this.telegraphs.clear();

    if (victory) {
      soundEngine.playVictory();
    } else {
      soundEngine.playDefeat();
    }

    const isEndless = this.mode === 'endless';
    const clearBonusBase = this.content.campaign.clearGoldBonus ?? this.stage.clearGoldBonus;
    const stageClearBonus = victory && !isEndless ? clearBonusBase : 0;
    const totalGoldEarned = this.goldCollected + stageClearBonus + this.milestoneBonus;

    let newRecord = false;
    const prog = this.save.stageProgress?.[this.stage.id];
    if (isEndless) {
      newRecord = this.elapsedSec > (prog?.endlessBestSec ?? 0);
    } else if (victory) {
      newRecord = !prog || !prog.cleared || prog.bestClearTimeSec <= 0 || this.elapsedSec < prog.bestClearTimeSec;
    }

    this.emitHud();
    this.callbacks.onRunEnd({
      victory,
      isEndless,
      mode: this.mode,
      clearTimeSec: victory && !isEndless ? Math.floor(this.elapsedSec) : undefined,
      finalBossTimeSec: victory && !isEndless ? Math.floor(this.finalBossTimeSec) : undefined,
      bossesDefeated: this.bossesDefeated,
      chestsOpened: this.chestsOpened,
      stageId: this.stage.id,
      characterId: this.character.id,
      elapsedSec: Math.floor(this.elapsedSec),
      kills: this.kills,
      level: this.level,
      goldCollected: this.goldCollected,
      stageClearBonus,
      milestoneBonus: this.milestoneBonus,
      totalGoldEarned,
      newRecord,
      weapons: this.weapons.map((w) => ({ ...w })),
      passives: this.passives.map((p) => ({ ...p })),
    });
  }

  // ==================== RENDER ====================

  private render(): void {
    const s = this.frameState;
    s.width = this.width;
    s.height = this.height;
    s.time = this.simTime;
    s.cameraX = this.cameraX;
    s.cameraY = this.cameraY;
    const pl = s.player;
    pl.x = this.playerX;
    pl.y = this.playerY;
    pl.vx = this.playerVx;
    pl.vy = this.playerVy;
    pl.facingX = this.facingX;
    pl.faceX = this.faceX;
    pl.faceY = this.faceY;
    pl.hp = this.hp;
    pl.maxHp = this.maxHp;
    pl.hitFlashTimer = this.hitFlashTimer;
    pl.invulnTimer = this.invulnTimer;
    pl.walkPhase = this.walkPhase;
    pl.sprite = this.playerSprite;
    pl.spriteLoaded = this.playerSpriteLoaded;
    this.sanctuaryAura.pulsePhase = this.simTime;
    renderGameFrameFx(this.ctx, s, this.fx);
  }

  // ==================== DEBUG / VERIFICATION ====================

  /** Upcoming event schedule (for tests / tooling). */
  public debugSchedule(): ReadonlyArray<{ atSec: number; eventId: string }> {
    return this.eventDirector.schedule;
  }

  /** Bosses resolved for this run (for tests / tooling). */
  public debugBosses(): ReadonlyMap<string, BossDef> {
    return this.content.bosses;
  }

  /**
   * Headless driver for tests / benchmarks: advances the simulation by `seconds` in fixed
   * steps without rendering (auto-picks the first draft choice and acknowledges chests).
   */
  public debugAdvance(seconds: number): void {
    let left = seconds;
    while (left > 0 && !this.ended) {
      if (this.awaitingChest) this.acknowledgeChest();
      if (this.awaitingUpgrade) {
        const choices = this.generateUpgradeChoices();
        this.applyUpgradeChoice(choices[0]);
        continue;
      }
      this.step(STEP_SEC);
      this.fx.update(STEP_SEC);
      left -= STEP_SEC;
    }
  }
}
