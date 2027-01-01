import { getStageGoldScale } from '../data/account';
import { rollBossLootOffer } from '../data/battlefieldGear';
import { getCharacterById } from '../data/characters';
import {
  EVOLUTION_LEVEL_STAGE_1,
  EVOLUTION_LEVEL_STAGE_2,
  getEvolutionChoices,
  getEvolutionTalentById,
} from '../data/evolutions';
import { GACHA_FIRST_CLEAR_KEYS, getCharacterStarBonus } from '../data/gacha';
import { computeShopBonuses, type ShopBonuses } from '../data/shop';
import { ENEMY_ARCHETYPES } from '../data/stages';
import { computeTalentBonuses, type ComputedTalentBonuses } from '../data/talents';
import {
  FUSION_RECIPES,
  FUSION_RECIPE_LIST,
  PASSIVES,
  PASSIVE_LIST,
  WEAPONS,
  WEAPON_LIST,
} from '../data/weapons';
import { getDefaultCameraFov, getEquippedSkin } from '../systems/saveManager';
import { bgmEngine } from '../systems/bgmEngine';
import { soundEngine } from '../systems/soundEngine';
import {
  BOSS_INTERVAL_SEC,
  CAMPAIGN_DURATION_SEC,
  GAME_SPEED_TIERS,
  type ActiveEvolutionTalent,
  type ActivePassiveSlot,
  type ActiveWeaponSlot,
  type BattlefieldGearItem,
  type BattlefieldGearSlot,
  type BattlefieldShopItem,
  type BattlefieldShopItemId,
  type BossDef,
  type BossLootOffer,
  type BossWarningInfo,
  type CameraFovMode,
  type CharacterDef,
  type ChestReward,
  type ChestRewardItem,
  type ChestTier,
  type CoopEngineBridge,
  type CoopHudMate,
  type CoopHudState,
  type CoopRemoteBossHpEvent,
  type CoopRemotePosEvent,
  type CoopRemoteReviveEvent,
  type CoopRemoteSkillEvent,
  type CoopRoomState,
  type DamageOriginInfo,
  type DestructiblePropEntity,
  type DifficultyRampDef,
  type DraftState,
  type EffectEntity,
  type EnemyArchetypeId,
  type EnemyEntity,
  type EnemyProjectileEntity,
  type EngineWorldState,
  type EvolutionOffer,
  type EvolutionStage,
  type EvolutionTalentTier,
  type FlatStatKind,
  type FusionRecipeDef,
  type GameEngineOptions,
  type GameEventDef,
  type GameSpeedMultiplier,
  type HudSnapshot,
  type LocalizedText,
  type MerchantShrineState,
  type OrbitalEntity,
  type PerfStats,
  type PickupEntity,
  type PickupKind,
  type PlayerStatsSnapshot,
  type ProjectileEntity,
  type PropKind,
  type RemotePlayerRenderState,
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
  type UltimateHudState,
  type UpgradeChoice,
  type WeaponDef,
  type WeaponId,
  type WeaponKind,
  type WeaponLevelSpec,
} from '../types/game';
import { FxDirector, FxPresets, emitLegacy, renderDpr, renderGameFrameFx, tierForDamage } from './fx';
import { PixiGameRenderer } from './pixi';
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
import type { DamageSourceMeta, SpecialSpawn } from './systems/host';
import { TelegraphSystem } from './systems/telegraphs';
import {
  findNearestSolidLandmark,
  resolveLandmarkCollision,
  type LandmarkCollisionOut,
} from './landmarks';

export interface GameEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelUpChoices: (choices: UpgradeChoice[]) => void;
  onRunEnd: (result: RunResult) => void;
  /** Reward chest opened: engine pauses until acknowledgeChest(). Absent = auto-continue. */
  onChestOpen?: (reward: ChestReward) => void;
  /** Boss chest gear drop offer: engine pauses until resolveBossLoot(). */
  onBossLootOffer?: (offer: BossLootOffer | null) => void;
  /** Lv.20 / Lv.40 Dual-Stage Hero Evolution 2-choose-1 modal. */
  onEvolutionOffer?: (offer: EvolutionOffer | null) => void;
}

interface EffectiveStats {
  maxHp: number;
  flatAttack: number;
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
  critChance: number;
}

/** Engine-internal enemy fields (never read by render). */
interface SimEnemy extends EnemyEntity {
  orbitCd: number;
  despawned: boolean;
  burnTick: number;
  bleedTick: number;
  baseSpeed: number;
}

interface SimProjectile extends ProjectileEntity {
  homingRef: EnemyEntity | null;
  bleedDps?: number;
  freezeDur?: number;
}

interface CoopRemotePlayer extends RemotePlayerRenderState {
  targetX: number;
  targetY: number;
  hasPos: boolean;
  lastUpdateMs: number;
}

const COOP_POS_SEND_INTERVAL = 0.05; // 20Hz volatile stream
const COOP_BOSS_EMIT_INTERVAL = 0.15;
const COOP_DOWNED_REVIVE_SEC = 12;
const COOP_FAST_REVIVE_RADIUS = 110;
const COOP_FAST_REVIVE_DURATION_SEC = 1.4;

// ---- tuning / caps ----
const STEP_SEC = 1 / 60;
const MAX_STEPS_PER_FRAME = 3;
const BASE_WEAPON_SLOTS = 4;
const BASE_PASSIVE_SLOTS = 4;
const MAX_SLOTS = 6;
/**
 * Independent low-probability bonus roll for +1 weapon & +1 passive slot (up to 6/6)
 * triggered on EVERY chest open (both 80% gear chests and 20% skill chests).
 */
const EXTRA_SLOT_DROP_CHANCE: Record<ChestTier, number> = {
  common: 0.03,
  rare: 0.06,
  epic: 0.12,
  legendary: 0.22,
};
const HARD_MAX_ENEMIES = 560;
const STRESS_MAX_ENEMIES = 1050;
const GEM_MERGE_THRESHOLD = 420;
const OFFSCREEN_GEM_MERGE_DIST = 860;
const MAX_PROJECTILES = 700;
const MAX_ENEMY_PROJECTILES = 520;
const MAX_EFFECTS = 180;
const HUD_INTERVAL_SEC = 0.1;
const HIT_FX_BUDGET_PER_STEP = 36;
const DAMAGE_NUMBER_BUDGET_PER_STEP = 18;
const STRESS_ENEMY_TARGET = 1000;
const STRESS_PARTICLE_TARGET = 10_000;
const PROP_TARGET_COUNT = 4;
const PROP_INITIAL_COUNT = 3;
const PROP_SPAWN_CD_MIN = 14;
const PROP_SPAWN_CD_MAX = 22;
const PROP_CULL_DIST = 1450;
const MERCHANT_SHRINE_DIST = 420;
const MERCHANT_SHRINE_RADIUS = 96;
const MERCHANT_RELOCATE_SEC = 90;
const MERCHANT_RELOCATE_DIST = 1600;
const TRAIL_LEN = 7;

const PROP_SPECS: Record<PropKind, { radius: number; hp: number; color: string; accentColor: string }> = {
  gilded_crate: { radius: 20, hp: 26, color: '#dfc07b', accentColor: '#fef3c7' },
  luminous_flower: { radius: 18, hp: 18, color: '#6ee7b7', accentColor: '#a7f3d0' },
  gothic_brazier: { radius: 21, hp: 32, color: '#f97316', accentColor: '#fde047' },
};
const PROP_KINDS: PropKind[] = ['gilded_crate', 'luminous_flower', 'gothic_brazier'];


function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function xpRequiredForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  const base = 12 + n * 10 + Math.pow(n, 1.55) * 4.2;
  const mid = n > 10 ? Math.pow(n - 10, 2.0) * 2.6 : 0;
  const late = n > 24 ? Math.pow(n - 24, 2.15) * 2.4 : 0;
  return Math.round(base + mid + late);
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

const ENEMY_BOLT_LABEL: LocalizedText = L('敵人彈幕', 'Enemy Bolt', '敵弾幕');
const UNKNOWN_DAMAGE_LABEL: LocalizedText = L('未知傷害', 'Unknown Source', '不明なダメージ');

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

interface FlatStatCardTemplate {
  kind: FlatStatKind;
  amount: number;
  title: LocalizedText;
  description: LocalizedText;
  badge: LocalizedText;
  icon: string;
  accentColor: string;
}

const FLAT_STAT_CARD_TEMPLATES: readonly FlatStatCardTemplate[] = [
  {
    kind: 'flat_attack',
    amount: 3,
    title: L('星界鍛刃 +3 基礎攻擊', 'Astral Edge +3 Flat Attack', '星界鍛刃 基礎攻撃 +3'),
    description: L(
      '所有武器每次命中額外增加 +3 基礎傷害（於威力倍率前計算）。',
      'Adds +3 flat base damage to every weapon hit before multipliers.',
      '全武器のヒット基礎ダメージを +3 加算（倍率適用前）。'
    ),
    badge: L('定值強化', 'FLAT STAT', '定数強化'),
    icon: '⚔',
    accentColor: '#f97316',
  },
  {
    kind: 'flat_speed',
    amount: 5,
    title: L('疾風步履 +5 移動速度', 'Zephyr Stride +5 Move Speed', '疾風歩法 移動速度 +5'),
    description: L(
      '永久提升本局移動速度 +5 px/s，更輕鬆閃避頭目彈幕。',
      'Permanently grants +5 px/s Move Speed for this run.',
      'このランの移動速度を +5 px/s 上昇させる。'
    ),
    badge: L('定值強化', 'FLAT STAT', '定数強化'),
    icon: '🪶',
    accentColor: '#38bdf8',
  },
  {
    kind: 'flat_max_hp',
    amount: 18,
    title: L('星核體魄 +18 最大生命', 'Starcore Vitality +18 Max HP', '星核体躯 最大HP +18'),
    description: L(
      '最大生命值永久 +18，並立即回復 18 點生命值。',
      'Permanently adds +18 Max HP and immediately restores 18 HP.',
      '最大HP +18、同時にHPを18即時回復する。'
    ),
    badge: L('定值強化', 'FLAT STAT', '定数強化'),
    icon: '❤',
    accentColor: '#fb7185',
  },
  {
    kind: 'flat_armor',
    amount: 2,
    title: L('聖堂護甲 +2 固定防禦', 'Sanctum Plate +2 Flat Armor', '聖堂装甲 防御 +2'),
    description: L(
      '固定防禦力 +2，每次承受傷害直接減少 2 點。',
      'Grants +2 Flat Armor, reducing every incoming hit by 2.',
      '固定防御力 +2、受けるダメージを毎回2軽減する。'
    ),
    badge: L('定值強化', 'FLAT STAT', '定数強化'),
    icon: '🛡',
    accentColor: '#a78bfa',
  },
  {
    kind: 'flat_pickup',
    amount: 15,
    title: L('星引磁場 +15 拾取半徑', 'Magnet Field +15 Pickup Radius', '星引磁場 回収半径 +15'),
    description: L(
      '拾取經驗晶石與金幣的磁力半徑增加 +15 px。',
      'Expands gem and gold pickup radius by +15 px.',
      '経験値ジェムやゴールドの回収半径を +15 px 拡大。'
    ),
    badge: L('定值強化', 'FLAT STAT', '定数強化'),
    icon: '🧲',
    accentColor: '#60a5fa',
  },
  {
    kind: 'flat_heal',
    amount: 25,
    title: L('聖露急救 +25 即時回復', 'Sacred Dew +25 Instant Heal', '聖露回復 HP +25'),
    description: L(
      '立即回復 25 點生命值，穩固星界防線。',
      'Immediately restores +25 HP.',
      'HPを即座に 25 回復する。'
    ),
    badge: L('即時補給', 'FLAT HEAL', '即時回復'),
    icon: '✚',
    accentColor: '#34d399',
  },
  {
    kind: 'flat_gold',
    amount: 40,
    title: L('商會星袋 隨機金幣', 'Guild Pouch Random Gold', '商会金袋 ランダムゴールド'),
    description: L(
      '依戰場經過時間隨機獲得金幣（開局 20–40，隨時間最高 500–1,000 G）。',
      'Grants a time-scaled random Gold pouch (20–40 early, up to 500–1,000 G late).',
      '経過時間に応じたランダムゴールドを即時獲得（序盤20–40、最大500–1,000 G）。'
    ),
    badge: L('隨機財富', 'RANDOM GOLD', 'ランダム財宝'),
    icon: '🪙',
    accentColor: '#fbbf24',
  },
];

const TIMED_GOLD_HARD_CAP = 1000;

/**
 * Time-scaled random Gold pouch range (0m: 20–40, 10m: ~140–280, 20m: ~300–600, 30m+: 500–1,000).
 * Strictly hard-capped at <= 1,000 Gold regardless of multipliers or endless overtime.
 */
function getTimedGoldPouchRange(elapsedSec: number): { min: number; max: number } {
  const t = Math.max(0, Math.min(1, elapsedSec / 1800));
  const curve = 0.62 * t + 0.38 * t * t;
  const round5 = (v: number) => Math.round(v / 5) * 5;
  const min = Math.max(20, Math.min(500, round5(20 + 480 * curve)));
  const max = Math.max(40, Math.min(TIMED_GOLD_HARD_CAP, round5(40 + 960 * curve)));
  return { min: Math.min(min, max), max };
}

interface BattlefieldShopCatalogEntry {
  id: BattlefieldShopItemId;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  accentColor: string;
  baseCost: number;
  costStep: number;
  maxPurchases: number;
}

const BATTLEFIELD_SHOP_CATALOG: readonly BattlefieldShopCatalogEntry[] = [
  {
    id: 'bshop_flat_atk',
    name: L('戰場磨鋒 +4 基礎攻擊', 'Battle Hone +4 Flat Attack', '戦場研磨 基礎攻撃 +4'),
    description: L(
      '所有武器基礎傷害 +4（於倍率前加算），立即生效。',
      'Adds +4 Flat Attack to every weapon hit before multipliers.',
      '全武器の基礎攻撃力を +4 加算（倍率適用前）。'
    ),
    icon: '⚔',
    accentColor: '#f97316',
    baseCost: 45,
    costStep: 35,
    maxPurchases: 0,
  },
  {
    id: 'bshop_max_hp',
    name: L('星血祝福 +25 最大生命', 'Starblood +25 Max HP & Heal', '星血祝福 最大HP +25'),
    description: L(
      '最大生命 +25 並立即回復 25 點生命值。',
      'Grants +25 Max HP and heals 25 HP immediately.',
      '最大HP +25、さらに25HPを即時回復する。'
    ),
    icon: '❤',
    accentColor: '#fb7185',
    baseCost: 40,
    costStep: 30,
    maxPurchases: 0,
  },
  {
    id: 'bshop_speed',
    name: L('迅捷羽翼 +10 移動速度', 'Swift Pinion +10 Move Speed', '迅捷の羽 移動速度 +10'),
    description: L(
      '移動速度永久 +10 px/s（每局最多購買 6 次）。',
      'Grants +10 px/s Move Speed (up to 6 purchases per run).',
      '移動速度 +10 px/s（1ラン最大6回まで）。'
    ),
    icon: '🪶',
    accentColor: '#38bdf8',
    baseCost: 50,
    costStep: 40,
    maxPurchases: 6,
  },
  {
    id: 'bshop_crit',
    name: L('星瞳瞄準 +4% 暴擊率', 'Starlight Sight +4% Crit', '星瞳照準 会心率 +4%'),
    description: L(
      '全武器暴擊機率 +4%（每局最多購買 8 次）。',
      'Grants +4% Crit Chance across all weapons (up to 8 purchases).',
      '全武器のクリティカル率 +4%（最大8回まで）。'
    ),
    icon: '✦',
    accentColor: '#fde047',
    baseCost: 60,
    costStep: 45,
    maxPurchases: 8,
  },
  {
    id: 'bshop_armor',
    name: L('聖銀鱗甲 +2 固定防禦', 'Argent Scale +2 Flat Armor', '聖銀鱗甲 防御 +2'),
    description: L(
      '固定防禦 +2，降低每次受擊傷害（最多購買 8 次）。',
      'Grants +2 Flat Armor to blunt incoming hits (up to 8 purchases).',
      '固定防御力 +2（最大8回まで）。'
    ),
    icon: '🛡',
    accentColor: '#a78bfa',
    baseCost: 55,
    costStep: 45,
    maxPurchases: 8,
  },
  {
    id: 'bshop_heal',
    name: L('神龕聖泉 回復 45% 生命', 'Shrine Spring 45% Heal', '神殿の聖泉 HP 45%回復'),
    description: L(
      '立即回復 45% 最大生命值，挽救危急戰局。',
      'Immediately restores 45% of your Max HP.',
      '最大HPの45%を即座に回復する。'
    ),
    icon: '✚',
    accentColor: '#34d399',
    baseCost: 35,
    costStep: 20,
    maxPurchases: 0,
  },
  {
    id: 'bshop_extra_slot',
    name: L('神域擴容・擴充欄位 +1', 'Arcane Vault · Extra Slot +1', '神域拡張・装備枠 +1'),
    description: L(
      '武器欄與被動欄同時 +1（上限 6/6，即時生效）。高階奢華解鎖，亦可於開箱時以低機率額外獲得。',
      'Expands BOTH Weapon & Passive capacity by +1 (max 6/6, instant). Luxury unlock — also a rare bonus drop from any chest.',
      '武器枠とパッシブ枠を同時に +1（上限 6/6・即時適用）。宝箱から稀に追加ドロップすることもある豪華枠拡張。'
    ),
    icon: '➕',
    accentColor: '#c084fc',
    baseCost: 5000,
    costStep: 5000,
    maxPurchases: MAX_SLOTS - BASE_WEAPON_SLOTS,
  },
];

export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly character: CharacterDef;
  private readonly stage: StageDef;
  private readonly save: SaveData;
  private readonly callbacks: GameEngineCallbacks;
  private readonly talentBonuses: ComputedTalentBonuses;
  private readonly shopBonuses: ShopBonuses;
  private readonly fx: FxDirector;
  private pixi: PixiGameRenderer | null = null;
  private pixiReady = false;
  private pixiConsecutiveErrors = 0;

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
  private awaitingEvolution = false;
  private pendingEvolutionOffer: EvolutionOffer | null = null;
  private pendingEvolutionTiers: EvolutionTalentTier[] = [];
  private evolutionTriggeredTiers = new Set<EvolutionTalentTier>();
  private evolutionStage: EvolutionStage = 0;
  private evolutionTalents: ActiveEvolutionTalent[] = [];
  private evolutionAnimTimer = 0;
  private battlefieldShopOpen = false;
  private inspectorOpen = false;
  private pendingBossLoot: BossLootOffer | null = null;
  private equippedGear: Partial<Record<BattlefieldGearSlot, BattlefieldGearItem>> = {};
  private gearUidSeq = 1;
  private lastDefeatedBossName?: LocalizedText;
  private ended = false;
  private destroyed = false;
  private speedMultiplier: GameSpeedMultiplier = 1;
  private unlockedSpeeds: GameSpeedMultiplier[] = [1];

  // Background-tab simulation (inline Blob Web Worker ticker)
  private backgroundRun = false;
  private tabHidden = false;
  private bgWorker: Worker | null = null;
  private bgWorkerUrl: string | null = null;
  private bgLastTickMs = 0;
  private bgHudAccum = 0;

  // Damage attribution & directional indicator
  private lastDamageOrigin: DamageOriginInfo | null = null;
  private damageOriginTimer = 0;
  private damageOriginSeq = 0;
  private damageIndicatorAngle = 0;
  private damageIndicatorTimer = 0;
  private readonly damageIndicatorState = { angle: 0, alpha: 0 };
  private readonly damageAuditLog: Array<
    DamageOriginInfo & { playerX: number; playerY: number; visibleOnScreen: boolean }
  > = [];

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
  private flatAttack = 0;
  private flatSpeed = 0;
  private flatMaxHp = 0;
  private flatArmor = 0;
  private flatPickup = 0;
  private flatCritBonus = 0;
  private ultimateCd = 0;
  private ultimateTriggerSeq = 0;
  private overdriveTimer = 0;
  private dashCd = 0;
  private dashTimer = 0;
  private dashDirX = 1;
  private dashDirY = 0;
  private dashSpeed = 0;
  private dashTrailAccum = 0;
  private rerollsMax = 1;
  private rerollsLeft = 1;
  private holdsMax = 1;
  private holdsLeft = 1;
  private heldChoice: UpgradeChoice | null = null;
  private currentDraftChoices: UpgradeChoice[] = [];
  private merchantShrine: MerchantShrineState | null = null;
  private readonly landmarkHit: LandmarkCollisionOut = { x: 0, y: 0, collided: false };
  private merchantRelocateTimer = MERCHANT_RELOCATE_SEC;
  private readonly battlefieldPurchases: Record<BattlefieldShopItemId, number> = {
    bshop_flat_atk: 0,
    bshop_max_hp: 0,
    bshop_speed: 0,
    bshop_crit: 0,
    bshop_armor: 0,
    bshop_heal: 0,
    bshop_extra_slot: 0,
  };
  private debugHandle: Record<string, unknown> | null = null;
  private weaponSlots = BASE_WEAPON_SLOTS;
  private passiveSlots = BASE_PASSIVE_SLOTS;
  private chestsOpened = 0;
  private bossesDefeated = 0;

  // Character sprite
  private playerSprite: HTMLImageElement | null = null;
  private playerSpriteLoaded = false;

  // Co-op multiplayer sync (inactive / null in solo)
  private coopBridge: CoopEngineBridge | null = null;
  private readonly coopUnsubs: Array<() => void> = [];
  private readonly remotePlayers = new Map<string, CoopRemotePlayer>();
  private readonly remoteRenderList: RemotePlayerRenderState[] = [];
  private readonly remoteSpriteCache = new Map<string, { img: HTMLImageElement; loaded: boolean }>();
  private coopPosAccum = 0;
  private coopBossEmitAccum = 0;
  private readonly coopBossDmgAccum = new Map<
    string,
    { damage: number; hp: number; maxHp: number; x: number; y: number; name: string }
  >();
  private localDowned = false;
  private localDownedRemainSec = 0;
  private localReviveProgress = 0;
  private localAllDownGrace = 0;
  private coopReviveEmitAccum = 0;
  private readonly localDownedRenderState = { active: false, remainSec: 0, reviveProgress: 0 };

  // Build state
  private weapons: ActiveWeaponSlot[] = [];
  private passives: ActivePassiveSlot[] = [];
  private weaponCooldowns: Map<WeaponId, number> = new Map();
  private orbitalAngle = 0;
  private sanctuaryTickTimer = 0;
  private shieldCharges = 0;
  private shieldRechargeTimer = 0;
  private frenzyTimer = 0;
  private playerStunTimer = 0;
  private playerStunImmunityTimer = 0;
  private overclock4090Timer = 0;
  private magnetBoostTimer = 0;
  private chronoStartApplied = false;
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
  private cameraFov: CameraFovMode = 'normal';
  private cameraZoom = 1.0;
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
  private readonly props: DestructiblePropEntity[] = [];
  private propSpawnTimer = 0.3;
  private readonly enemyPool = new Pool<SimEnemy>(() => ({}) as SimEnemy);
  private readonly projPool = new Pool<SimProjectile>(
    () => ({ hitSet: new Set<number>(), trail: [] }) as unknown as SimProjectile
  );
  private readonly eprojPool = new Pool<EnemyProjectileEntity>(() => ({}) as EnemyProjectileEntity);
  private readonly effectPool = new Pool<EffectEntity>(() => ({}) as EffectEntity);
  private readonly pickupPool = new Pool<PickupEntity>(() => ({}) as PickupEntity);
  private readonly trailPointPool: Array<{ x: number; y: number }> = [];
  private readonly hash = new SpatialHash<SimEnemy>(64, 12, 1200);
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
    rendererBackend: 'canvas2d',
    props: 0,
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
  private readonly handleVisibilityChangeBound: () => void;
  private readonly handlePointerDownBound: (e: PointerEvent) => void;
  private readonly handlePointerMoveBound: (e: PointerEvent) => void;
  private readonly handlePointerUpBound: (e: PointerEvent) => void;
  private readonly handleTouchMoveBound: (e: TouchEvent) => void;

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
    this.backgroundRun = options?.backgroundRun ?? !!save.settings?.backgroundRun;
    this.cameraFov = save.settings?.cameraFov ?? getDefaultCameraFov();
    this.cameraZoom = this.cameraFov === 'wide' ? 0.72 : this.cameraFov === 'narrow' ? 1.22 : 1.0;
    const seed = options?.seed ?? (this.stress ? 1337 : (Math.random() * 0x7fffffff) | 0);
    this.rng = createRng(seed);
    this.applyQuality();

    this.talentBonuses = computeTalentBonuses(save.talents);
    this.shopBonuses = computeShopBonuses(save.shop);
    const rawUnlocked = (this.shopBonuses as ShopBonuses & { unlockedSpeeds?: readonly GameSpeedMultiplier[] })
      .unlockedSpeeds;
    if (Array.isArray(rawUnlocked) && rawUnlocked.length > 0) {
      const valid = GAME_SPEED_TIERS.filter((tier) => rawUnlocked.includes(tier));
      this.unlockedSpeeds = valid.length > 0 ? valid : [1];
    } else {
      this.unlockedSpeeds = [1];
    }
    this.speedMultiplier = this.unlockedSpeeds[0] ?? 1;
    this.rerollsMax = 1 + Math.max(0, this.shopBonuses.extraRerolls ?? 0);
    this.rerollsLeft = this.rerollsMax;
    this.holdsMax = 1 + Math.max(0, this.shopBonuses.extraHolds ?? 0);
    this.holdsLeft = this.holdsMax;
    this.revivesLeft = this.talentBonuses.revivals + this.shopBonuses.extraRevives;
    this.goldCollected = this.shopBonuses.startingGoldBonus;
    this.magnetBoostTimer = this.shopBonuses.startMagnetDouble ? 90 : 0;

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
      props: this.props,
      bosses: this.bossDirector.hud,
      visionRadius: null,
      tint: null,
      reduceEffects: this.reduceEffects,
      shieldCharges: this.shieldCharges,
      frenzyTimer: this.frenzyTimer,
      playerStunTimer: this.playerStunTimer,
      merchantShrine: null,
    };
    this.frameState = {
      width: this.width,
      height: this.height,
      time: 0,
      cameraX: 0,
      cameraY: 0,
      cameraZoom: this.cameraZoom,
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
        skinId: getEquippedSkin(this.save, this.character.id),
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
      overclockTimer: 0,
      world: this.world,
    };

    this.seedInitialProps();
    this.spawnMerchantShrine();
    this.world.merchantShrine = this.merchantShrine;
    if (options?.coopBridge) {
      this.initCoop(options.coopBridge);
    }
    if (this.stress) this.setupStress();
    if (this.perfEnabled) this.installDebugHook();

    this.preloadCharacterSprite();

    const rect = canvas.getBoundingClientRect();
    this.resize(
      Math.max(320, Math.round(rect.width || window.innerWidth)),
      Math.max(240, Math.round(rect.height || window.innerHeight))
    );

    // Mount PixiJS v8 WebGPU/WebGL2 GPU Renderer underneath fallback 2D pointer canvas
    if (canvas.parentElement) {
      this.pixi = new PixiGameRenderer(canvas.parentElement, import.meta.env.BASE_URL, this.stage.theme);
      void this.pixi.ready.then((ok) => {
        if (this.destroyed) {
          this.pixi?.destroy();
          this.pixi = null;
          this.pixiReady = false;
          return;
        }
        this.pixiReady = ok;
        if (ok && this.pixi) {
          this.pixi.resize(this.width, this.height, this.dpr);
          this.canvas.style.opacity = '0';
          if (this.stress) {
            this.pixi.seedStressParticles(this.playerX, this.playerY, STRESS_PARTICLE_TARGET);
          }
        }
      });
    }

    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleBlurBound = this.clearInputs.bind(this);
    this.handleVisibilityChangeBound = this.onVisibilityChange.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);
    this.handleTouchMoveBound = this.onTouchMove.bind(this);

    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleVisibilityChangeBound);
    canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    canvas.addEventListener('touchmove', this.handleTouchMoveBound, { passive: false });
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
    bgmEngine.startStage(this.stage.id, this.elapsedSec, this.timerState.phase === 'final');
    this.emitHud();
    this.render(0);
    this.rafId = requestAnimationFrame(this.loop);

    // Chrono Pocket Watch: start every run at Level 2 with an immediate upgrade draft
    if (this.shopBonuses.startAtLevel2 && !this.stress && !this.chronoStartApplied && this.level === 1) {
      this.chronoStartApplied = true;
      this.level = 2;
      this.xp = 0;
      this.xpToNext = xpRequiredForLevel(this.level);
      this.pendingDrafts += 1;
      this.continueDrafts();
      this.emitHud();
    }
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.debugHandle && typeof window !== 'undefined') {
      const w = window as unknown as { __PANTHEON_DEBUG__?: unknown };
      if (w.__PANTHEON_DEBUG__ === this.debugHandle) {
        delete w.__PANTHEON_DEBUG__;
      }
      this.debugHandle = null;
    }
    bgmEngine.stop();
    this.pixi?.destroy();
    this.pixi = null;
    this.pixiReady = false;
    this.canvas.style.opacity = '';
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.stopBgWorker();
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleVisibilityChangeBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    this.canvas.removeEventListener('touchmove', this.handleTouchMoveBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('pointercancel', this.handlePointerUpBound);

    // Aggressively release all entity arrays, scratch buffers & directors so returning
    // to Lobby leaves zero lingering memory or tick overhead.
    this.enemies.length = 0;
    this.pickups.length = 0;
    this.projectiles.length = 0;
    this.enemyProjectiles.length = 0;
    this.effects.length = 0;
    this.pendingEffects.length = 0;
    this.orbitals.length = 0;
    this.props.length = 0;
    this.scratchA.length = 0;
    this.scratchB.length = 0;
    this.targetsOut.length = 0;
    this.targetsScore.length = 0;
    this.trailPointPool.length = 0;
    this.gemGrid.clear();
    this.weaponCooldowns.clear();
    this.keysDown.clear();
    this.damageAuditLog.length = 0;
    this.bossDirector.clear();
    this.telegraphs.clear();
    this.eventDirector.clear();
    this.hazardDirector.clear();
    this.teardownCoop();
  }

  public setPaused(paused: boolean): void {
    this.userPaused = paused;
    if (paused) {
      this.clearInputs();
      bgmEngine.pause();
    } else {
      this.lastFrameMs = performance.now();
      bgmEngine.resume();
    }
  }

  public isPaused(): boolean {
    return (
      this.userPaused ||
      this.awaitingUpgrade ||
      this.awaitingChest ||
      this.awaitingEvolution ||
      this.battlefieldShopOpen ||
      this.inspectorOpen ||
      Boolean(this.pendingBossLoot)
    );
  }

  public setInspectorOpen(open: boolean): void {
    this.inspectorOpen = Boolean(open);
    if (this.inspectorOpen) {
      this.clearInputs();
    } else {
      this.lastFrameMs = performance.now();
    }
    this.emitHud();
  }

  public getPlayerStatsSnapshot(): PlayerStatsSnapshot {
    const stats = this.computeStats();
    const gearClone: Partial<Record<BattlefieldGearSlot, BattlefieldGearItem>> = {};
    for (const slotKey in this.equippedGear) {
      const item = this.equippedGear[slotKey as BattlefieldGearSlot];
      if (item) {
        gearClone[slotKey as BattlefieldGearSlot] = { ...item, stats: { ...item.stats } };
      }
    }
    return {
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: stats.maxHp,
      flatAttack: Math.round(stats.flatAttack),
      mightPct: Math.round(stats.mightMul * 100),
      moveSpeed: Math.round(stats.moveSpeed),
      critPct: Math.round(stats.critChance * 100),
      armor: Math.round(stats.armor),
      cooldownRedPct: Math.max(0, Math.round((1 - stats.cooldownMul) * 100)),
      areaPct: Math.round(stats.areaMul * 100),
      pickupRadius: Math.round(stats.pickupRadius),
      hpRegen: Math.round(stats.hpRegen * 10) / 10,
      goldGainPct: Math.round(stats.goldGainMul * 100),
      xpGainPct: Math.round(stats.xpGainMul * 100),
      projectileBonus: stats.projectileBonus,
      equippedGear: gearClone,
      evolutionStage: this.evolutionStage,
      evolutionTalents: this.evolutionTalents.map((t) => ({ ...t })),
    };
  }

  public selectEvolutionTalent(talentId: string): boolean {
    const offer = this.pendingEvolutionOffer;
    if (!offer) return false;
    const chosen = offer.choices.find((c) => c.id === talentId) ?? offer.choices[0];
    if (!chosen) return false;

    const prevMaxHp = this.maxHp;
    this.evolutionStage = chosen.tier;
    this.evolutionTalents = [
      ...this.evolutionTalents.filter((t) => t.tier !== chosen.tier),
      { id: chosen.id, tier: chosen.tier },
    ];
    this.evolutionAnimTimer = 2.4;
    this.pendingEvolutionOffer = null;
    this.awaitingEvolution = false;
    this.callbacks.onEvolutionOffer?.(null);

    this.onBuildChanged();
    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    if (this.maxHp > prevMaxHp) {
      const diff = this.maxHp - prevMaxHp;
      this.hp = Math.min(this.maxHp, this.hp + diff);
    } else {
      // Evolution restores 25% HP as a dramatic power-up surge
      const heal = Math.round(this.maxHp * 0.25);
      this.hp = Math.min(this.maxHp, this.hp + heal);
    }

    // Dramatic evolution burst VFX & knockback shockwave
    this.addCameraShake(11);
    this.triggerScreenFlash(chosen.color || '#fbbf24', 0.45);
    this.pushEffect(
      'revive_nova',
      this.playerX,
      this.playerY,
      0,
      290,
      Math.PI * 2,
      0.7,
      chosen.color,
      chosen.accentColor,
    );
    FxPresets.levelUp(this.fx.particles, this.playerX, this.playerY);
    soundEngine.playRevive();

    this.showBanner(
      {
        'zh-TW':
          chosen.tier === 1
            ? `✦ 一階進化覺醒！【${chosen.name['zh-TW']}】`
            : `👑 二階究極進化！【${chosen.name['zh-TW']}】`,
        en:
          chosen.tier === 1
            ? `✦ STAGE I EVOLUTION! [${chosen.name.en}]`
            : `👑 STAGE II APEX EVOLUTION! [${chosen.name.en}]`,
        ja:
          chosen.tier === 1
            ? `✦ 第一進化覚醒！【${chosen.name.ja}】`
            : `👑 第二究極進化！【${chosen.name.ja}】`,
      },
      3.4,
    );

    this.lastFrameMs = performance.now();
    this.continueDrafts();
    this.emitHud();
    return true;
  }

  private checkEvolutionMilestones(): void {
    if (this.level >= EVOLUTION_LEVEL_STAGE_1 && !this.evolutionTriggeredTiers.has(1)) {
      this.evolutionTriggeredTiers.add(1);
      this.pendingEvolutionTiers.push(1);
    }
    if (this.level >= EVOLUTION_LEVEL_STAGE_2 && !this.evolutionTriggeredTiers.has(2)) {
      this.evolutionTriggeredTiers.add(2);
      this.pendingEvolutionTiers.push(2);
    }
  }

  public resolveBossLoot(action: 'equip' | 'sell'): void {
    const offer = this.pendingBossLoot;
    if (!offer) return;
    const prevMaxHp = this.maxHp;
    let totalGoldAdded = Math.max(0, Math.round(offer.bonusGold));
    this.goldCollected += totalGoldAdded;

    if (action === 'equip' && offer.gear) {
      const prev = this.equippedGear[offer.gear.slot];
      if (prev) {
        const refund = Math.round(prev.sellGold * 0.5);
        this.goldCollected += refund;
        totalGoldAdded += refund;
      }
      this.equippedGear[offer.gear.slot] = offer.gear;
      this.onBuildChanged();
      const stats = this.computeStats();
      this.maxHp = stats.maxHp;
      if (this.maxHp > prevMaxHp) {
        const diff = this.maxHp - prevMaxHp;
        this.hp = Math.min(this.maxHp, this.hp + diff);
        this.fx.damage.spawn(this.playerX, this.playerY - 26, diff, {
          tier: 'heal',
          prefix: '+',
          suffix: ' HP',
        });
      }
      soundEngine.playChest();
    } else if (action === 'sell' && offer.gear) {
      const sellAmt = Math.max(0, Math.round(offer.gear.sellGold));
      this.goldCollected += sellAmt;
      totalGoldAdded += sellAmt;
      soundEngine.playGold();
    }

    if (totalGoldAdded > 0) {
      this.fx.damage.spawn(this.playerX, this.playerY - 40, totalGoldAdded, {
        tier: 'gold',
        prefix: '+',
        suffix: ' G',
      });
    }

    this.pendingBossLoot = null;
    this.callbacks.onBossLootOffer?.(null);
    this.lastFrameMs = performance.now();
    this.continueDrafts();
    this.emitHud();
  }

  public getGameSpeed(): GameSpeedMultiplier {
    return this.speedMultiplier;
  }

  public getUnlockedSpeeds(): GameSpeedMultiplier[] {
    return [...this.unlockedSpeeds];
  }

  public setGameSpeed(speed: GameSpeedMultiplier): boolean {
    if (!this.unlockedSpeeds.includes(speed)) return false;
    this.speedMultiplier = speed;
    this.lastFrameMs = performance.now();
    this.emitHud();
    return true;
  }

  public cycleGameSpeed(): GameSpeedMultiplier {
    if (this.unlockedSpeeds.length <= 1) return this.speedMultiplier;
    const idx = this.unlockedSpeeds.indexOf(this.speedMultiplier);
    const next = this.unlockedSpeeds[(idx + 1) % this.unlockedSpeeds.length];
    this.speedMultiplier = next;
    this.lastFrameMs = performance.now();
    this.emitHud();
    return next;
  }

  public isPlayerNearMerchant(): boolean {
    return Boolean(this.merchantShrine?.playerInside);
  }

  public setBattlefieldShopOpen(open: boolean): boolean {
    if (this.ended) return false;
    if (open && !this.isPlayerNearMerchant()) {
      return false;
    }
    this.battlefieldShopOpen = open;
    if (open) {
      this.clearInputs();
    } else {
      this.lastFrameMs = performance.now();
    }
    this.emitHud();
    return true;
  }

  public getDraftState(): DraftState {
    return {
      choices: this.currentDraftChoices.map((c) => ({ ...c })),
      rerollsLeft: this.rerollsLeft,
      rerollsMax: this.rerollsMax,
      holdsLeft: this.holdsLeft,
      holdsMax: this.holdsMax,
      heldChoiceId: this.heldChoice?.id ?? null,
    };
  }

  public rerollDraft(): DraftState | null {
    if (this.ended || !this.awaitingUpgrade || this.rerollsLeft <= 0) return null;
    this.rerollsLeft -= 1;
    const excludeKeys = new Set<string>();
    for (const c of this.currentDraftChoices) {
      if (this.heldChoice && c.id === this.heldChoice.id) continue;
      excludeKeys.add(c.id);
      excludeKeys.add(this.choiceKey(c));
    }
    const nextChoices = this.buildUpgradeChoices(excludeKeys);
    soundEngine.playUiClick();
    this.callbacks.onLevelUpChoices(nextChoices);
    return this.getDraftState();
  }

  public holdDraftCard(choiceId: string): DraftState | null {
    if (this.ended || !this.awaitingUpgrade || this.holdsLeft <= 0) return null;
    const target = this.currentDraftChoices.find((c) => c.id === choiceId);
    if (!target) return null;
    if (this.heldChoice && this.heldChoice.id === target.id) return null;
    this.holdsLeft -= 1;
    this.heldChoice = { ...target, isHeld: true };
    this.currentDraftChoices = this.currentDraftChoices.map((c) => ({
      ...c,
      isHeld: c.id === target.id,
    }));
    soundEngine.playGold();
    this.callbacks.onLevelUpChoices(this.currentDraftChoices);
    return this.getDraftState();
  }

  public getRunGold(): number {
    return this.goldCollected;
  }

  private getExtraSlotsUnlocked(): number {
    const cap = Math.max(0, MAX_SLOTS - BASE_WEAPON_SLOTS);
    const current = Math.min(this.weaponSlots, this.passiveSlots) - BASE_WEAPON_SLOTS;
    return clamp(current, 0, cap);
  }

  private grantExtraSlot(add = 1): boolean {
    const before = this.weaponSlots + this.passiveSlots;
    this.weaponSlots = Math.min(MAX_SLOTS, this.weaponSlots + add);
    this.passiveSlots = Math.min(MAX_SLOTS, this.passiveSlots + add);
    if (this.weaponSlots + this.passiveSlots > before) {
      this.onBuildChanged();
      return true;
    }
    return false;
  }

  private rollIndependentExtraSlot(tier: ChestTier, force?: boolean): boolean {
    if (this.weaponSlots >= MAX_SLOTS && this.passiveSlots >= MAX_SLOTS) return false;
    if (force === false) return false;
    if (force === true) return this.grantExtraSlot(1);
    const base = EXTRA_SLOT_DROP_CHANCE[tier] ?? EXTRA_SLOT_DROP_CHANCE.common;
    const luckBoost = Math.max(0, this.getGearRarityLuckBonus()) * 0.03;
    const chance = Math.min(0.35, base + luckBoost);
    if (this.rng() < chance) {
      return this.grantExtraSlot(1);
    }
    return false;
  }

  public getBattlefieldShopItems(): BattlefieldShopItem[] {
    return BATTLEFIELD_SHOP_CATALOG.map((entry) => {
      const purchased =
        entry.id === 'bshop_extra_slot'
          ? this.getExtraSlotsUnlocked()
          : (this.battlefieldPurchases[entry.id] ?? 0);
      return {
        id: entry.id,
        name: entry.name,
        description: entry.description,
        icon: entry.icon,
        accentColor: entry.accentColor,
        cost: entry.baseCost + purchased * entry.costStep,
        purchased,
        maxPurchases: entry.maxPurchases,
      };
    });
  }

  public buyBattlefieldShopItem(id: BattlefieldShopItemId): boolean {
    if (this.ended) return false;
    const entry = BATTLEFIELD_SHOP_CATALOG.find((c) => c.id === id);
    if (!entry) return false;
    const purchased =
      id === 'bshop_extra_slot'
        ? this.getExtraSlotsUnlocked()
        : (this.battlefieldPurchases[id] ?? 0);
    if (entry.maxPurchases > 0 && purchased >= entry.maxPurchases) return false;
    const cost = entry.baseCost + purchased * entry.costStep;
    if (this.goldCollected < cost) return false;

    this.goldCollected -= cost;
    this.battlefieldPurchases[id] = (this.battlefieldPurchases[id] ?? 0) + 1;

    const prevMaxHp = this.maxHp;
    switch (id) {
      case 'bshop_flat_atk':
        this.flatAttack += 4;
        break;
      case 'bshop_max_hp':
        this.flatMaxHp += 25;
        break;
      case 'bshop_speed':
        this.flatSpeed += 10;
        break;
      case 'bshop_crit':
        this.flatCritBonus += 0.04;
        break;
      case 'bshop_armor':
        this.flatArmor += 2;
        break;
      case 'bshop_heal': {
        const healAmt = Math.max(1, Math.round(this.maxHp * 0.45));
        this.hp = Math.min(this.maxHp, this.hp + healAmt);
        this.fx.damage.spawn(this.playerX, this.playerY - 26, healAmt, {
          tier: 'heal',
          prefix: '+',
          suffix: ' HP',
        });
        break;
      }
      case 'bshop_extra_slot': {
        this.grantExtraSlot(1);
        soundEngine.playLevelUp();
        this.triggerScreenFlash('#c084fc', 0.25);
        this.showBanner(
          L(
            `➕ 神域擴容完成！武器欄 ${this.weaponSlots}/${MAX_SLOTS} · 被動欄 ${this.passiveSlots}/${MAX_SLOTS}`,
            `➕ Arcane Vault Unlocked! Weapons ${this.weaponSlots}/${MAX_SLOTS} · Passives ${this.passiveSlots}/${MAX_SLOTS}`,
            `➕ 神域拡張完了！武器枠 ${this.weaponSlots}/${MAX_SLOTS}・パッシブ枠 ${this.passiveSlots}/${MAX_SLOTS}`
          ),
          3.4
        );
        break;
      }
    }

    this.statsCache = null;
    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    if (this.maxHp > prevMaxHp) {
      const diff = this.maxHp - prevMaxHp;
      this.hp = Math.min(this.maxHp, this.hp + diff);
      this.fx.damage.spawn(this.playerX, this.playerY - 26, diff, {
        tier: 'heal',
        prefix: '+',
        suffix: ' HP',
      });
    }

    soundEngine.playGold();
    this.emitHud();
    return true;
  }

  public setCameraFov(mode: CameraFovMode): void {
    this.cameraFov = mode;
    this.cameraZoom = mode === 'wide' ? 0.72 : mode === 'narrow' ? 1.22 : 1.0;
    this.frameState.cameraZoom = this.cameraZoom;
  }

  public getCameraFov(): CameraFovMode {
    return this.cameraFov;
  }

  public getCameraZoom(): number {
    return this.cameraZoom;
  }

  public getDashCooldownSec(): number {
    const baseCd = 12.0;
    const red = (this.shopBonuses.dashCooldownRedSec ?? 0) + (this.talentBonuses.dashCdRedBonus ?? 0);
    return clamp(+(baseCd - red).toFixed(2), 4.0, 15.0);
  }

  public getDashDistancePx(): number {
    const baseDist = 185;
    const bonus = this.shopBonuses.dashDistanceBonus ?? 0;
    return Math.round(clamp(baseDist + bonus, 140, 360));
  }

  /**
   * [F] Astral Dash: high-speed directional burst with invulnerability i-frames
   * designed to dodge Boss AoE telegraphs & escape encirclement.
   */
  public triggerDash(): boolean {
    if (this.ended || this.isPaused() || this.localDowned || this.playerStunTimer > 0) return false;
    if (this.dashCd > 0 || this.dashTimer > 0) return false;

    const cdSec = this.getDashCooldownSec();
    const distPx = this.getDashDistancePx();
    const dashDur = 0.18;

    let dx = 0;
    let dy = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) dy -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) dy += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) dx -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) dx += 1;
    if (dx === 0 && dy === 0 && this.joystick.active) {
      dx = this.joystick.currX - this.joystick.originX;
      dy = this.joystick.currY - this.joystick.originY;
    }
    const len = Math.hypot(dx, dy);
    if (len > 0.05) {
      this.dashDirX = dx / len;
      this.dashDirY = dy / len;
    } else {
      const fl = Math.hypot(this.faceX, this.faceY) || 1;
      this.dashDirX = this.faceX / fl;
      this.dashDirY = this.faceY / fl;
    }

    this.dashCd = cdSec;
    this.dashTimer = dashDur;
    this.dashSpeed = distPx / dashDur;
    this.dashTrailAccum = 0;
    this.invulnTimer = Math.max(this.invulnTimer, 0.36);

    if (Math.abs(this.dashDirX) > 0.1) {
      this.facingX = this.dashDirX > 0 ? 1 : -1;
    }
    this.faceX = this.dashDirX;
    this.faceY = this.dashDirY;

    this.pushEffect(
      'sanctuary_pulse',
      this.playerX,
      this.playerY,
      Math.atan2(this.dashDirY, this.dashDirX),
      72,
      Math.PI * 2,
      0.26,
      '#38bdf8',
      '#fde68a',
    );
    if (!this.reduceEffects) {
      emitLegacy(this.fx.particles, this.playerX, this.playerY, '#7dd3fc', 10, 'star');
    }
    soundEngine.playDash();
    this.emitHud();
    return true;
  }

  public triggerUltimate(): boolean {
    if (this.ended || this.isPaused() || this.ultimateCd > 0 || this.localDowned) return false;
    const ult = this.character.ultimate;
    if (!ult) return false;

    const ultCdRed = clamp(this.talentBonuses.ultimateCdRed ?? 0, 0, 0.5);
    this.ultimateCd = Math.max(4, ult.cooldownSec * (1 - ultCdRed));
    this.ultimateTriggerSeq += 1;
    this.emitHud();
    const stats = this.computeStats();
    const powerScale = stats.mightMul * (1 + (this.rampNow.hpMul - 1) * 0.35);

    if (ult.id === 'twin_star_supernova') {
      const radius = 520;
      const blastDmg = Math.max(40, Math.round((220 + stats.flatAttack * 4) * powerScale));
      this.pushEffect('ult_supernova', this.playerX, this.playerY, 0, radius, Math.PI * 2, 0.95, ult.color, ult.accentColor);
      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, radius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= radius + e.radius) {
          this.damageEnemy(e, blastDmg, (dx / dist) * 380, (dy / dist) * 380, ult.accentColor, { forceCrit: true });
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, radius, blastDmg);

      // Radial homing star bolts burst
      const boltCount = 12;
      const boltDmg = Math.max(20, Math.round((72 + stats.flatAttack * 2) * powerScale));
      const nT = this.findNearestEnemies(boltCount, 420);
      const targets = this.targetsOut;
      for (let i = 0; i < boltCount; i++) {
        const a = (i * Math.PI * 2) / boltCount;
        const target = nT > 0 ? targets[i % nT] : undefined;
        const p = this.pushProjectile(
          'star_bolt',
          this.playerX + Math.cos(a) * 20,
          this.playerY + Math.sin(a) * 20,
          a,
          560,
          11,
          20,
          boltDmg,
          4,
          2.2,
          i % 2 === 0 ? '#4FACFE' : '#FB7299',
          '#FBBF24',
          120
        );
        if (p && target) {
          p.homingTargetId = target.id;
          p.homingRef = target;
        }
      }

      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= 280 * 280) ep.life = 0;
      }

      // 8s Starlight Overdrive (+45% attack speed & +2 projectiles)
      this.overdriveTimer = 8;
      this.statsCache = null;

      soundEngine.playLevelUp();
      this.fx.onShockwave(this.playerX, this.playerY, radius, ult.color);
      this.addCameraShake(11);
      this.triggerScreenFlash(ult.accentColor, 0.36);
      if (!this.reduceEffects) {
        emitLegacy(this.fx.particles, this.playerX, this.playerY, ult.color, 22, 'star');
        emitLegacy(this.fx.particles, this.playerX, this.playerY, ult.accentColor, 16, 'spark');
      }
      this.showBanner(
        L(
          `✦ ${ult.name['zh-TW']}！星光超頻啟動（8秒）`,
          `✦ ${ult.name.en}! Starlight Overdrive Active (8s)`,
          `✦ ${ult.name.ja}！スターライト・オーバードライブ発動（8秒）`
        ),
        2.8
      );
    } else if (ult.id === 'white_dragon_judgment') {
      const radius = 560;
      const facingAngle = Math.atan2(this.faceY, this.faceX);
      const blastDmg = Math.max(50, Math.round((260 + stats.flatAttack * 4) * powerScale));
      const burnDps = Math.max(18, Math.round((62 + stats.flatAttack * 1.5) * powerScale));

      this.pushEffect(
        'ult_dragon_judgment',
        this.playerX,
        this.playerY,
        facingAngle,
        radius,
        Math.PI * 2,
        1.05,
        ult.color,
        ult.accentColor
      );

      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, radius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= radius + e.radius) {
          this.applyBurn(e, 6.0, burnDps);
          this.damageEnemy(e, blastDmg, (dx / dist) * 420, (dy / dist) * 420, ult.accentColor, { forceCrit: true });
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, radius, blastDmg);

      // 8 piercing dragon_waves in a radial starburst
      const waveDmg = Math.max(35, Math.round((145 + stats.flatAttack * 2.5) * powerScale));
      for (let i = 0; i < 8; i++) {
        const a = facingAngle + (i * Math.PI * 2) / 8;
        this.pushProjectile(
          'dragon_wave',
          this.playerX + Math.cos(a) * 28,
          this.playerY + Math.sin(a) * 28,
          a,
          560,
          34,
          40,
          waveDmg,
          99,
          1.25,
          '#FFFFFF',
          '#93C5FD',
          260
        );
      }

      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= 360 * 360) ep.life = 0;
      }

      soundEngine.playLevelUp();
      this.fx.onShockwave(this.playerX, this.playerY, radius, ult.accentColor);
      this.addCameraShake(13);
      this.triggerScreenFlash('#E0F2FE', 0.4);
      if (!this.reduceEffects) {
        emitLegacy(this.fx.particles, this.playerX, this.playerY, '#FFFFFF', 24, 'star');
        emitLegacy(this.fx.particles, this.playerX, this.playerY, '#93C5FD', 18, 'spark');
      }
      this.showBanner(
        L(
          `◈ ${ult.name['zh-TW']}！純白龍翼淨空全場！`,
          `◈ ${ult.name.en}! Draconic Wing-Storm Unleashed!`,
          `◈ ${ult.name.ja}！白龍の審判が戦場を吹き飛ばす！`
        ),
        2.8
      );
    } else if (ult.id === 'sacred_codex_sanctuary') {
      const radius = 460;
      const smiteDmg = Math.max(40, Math.round((210 + stats.flatAttack * 3.5) * powerScale));

      this.pushEffect(
        'ult_codex_sanctuary',
        this.playerX,
        this.playerY,
        0,
        radius,
        Math.PI * 2,
        1.2,
        ult.color,
        ult.accentColor
      );

      // Heal 40% Max HP + grant 4.5s Invulnerability
      const healAmt = Math.max(1, Math.round(this.maxHp * 0.4));
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.invulnTimer = Math.max(this.invulnTimer, 4.5);
      this.fx.damage.spawn(this.playerX, this.playerY - 28, healAmt, {
        tier: 'heal',
        prefix: '+',
        suffix: ' HP',
        scale: 1.2,
      });

      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, radius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= radius + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 3.5);
          this.applyShock(e, 4.5);
          this.damageEnemy(e, smiteDmg, (dx / dist) * 280, (dy / dist) * 280, ult.color, { forceCrit: true });
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, radius, smiteDmg);

      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= radius * radius) ep.life = 0;
      }

      soundEngine.playLevelUp();
      this.fx.onShockwave(this.playerX, this.playerY, radius, ult.color);
      this.addCameraShake(10);
      this.triggerScreenFlash('#FEF3C7', 0.36);
      if (!this.reduceEffects) {
        emitLegacy(this.fx.particles, this.playerX, this.playerY, '#F59E0B', 22, 'star');
        emitLegacy(this.fx.particles, this.playerX, this.playerY, '#FEF3C7', 16, 'spark');
      }
      this.showBanner(
        L(
          `☀ ${ult.name['zh-TW']}！生命回復 40%・聖域無敵 4.5 秒！`,
          `☀ ${ult.name.en}! +40% HP & 4.5s Invulnerability!`,
          `☀ ${ult.name.ja}！HP 40%回復・4.5秒無敵展開！`
        ),
        2.8
      );
    } else if (ult.id === 'abyssal_singularity') {
      const radius = 440;
      let sx = this.playerX;
      let sy = this.playerY;
      const nT = this.findPriorityEnemies(1, 340);
      if (nT > 0) {
        sx = this.targetsOut[0].x;
        sy = this.targetsOut[0].y;
      }
      const ef = this.pushEffect(
        'ult_abyssal_singularity',
        sx,
        sy,
        0,
        radius,
        Math.PI * 2,
        3.2,
        ult.color,
        ult.accentColor
      );
      if (ef) {
        ef.damage = Math.max(40, Math.round((195 + stats.flatAttack * 3.5) * powerScale));
        ef.tickTimer = 0.2;
      }

      soundEngine.playLevelUp();
      this.fx.onShockwave(sx, sy, 280, ult.color);
      this.addCameraShake(9);
      this.triggerScreenFlash('#0EA5E9', 0.28);
      if (!this.reduceEffects) {
        emitLegacy(this.fx.particles, sx, sy, ult.color, 20, 'star');
      }
      this.showBanner(
        L(
          `〰 ${ult.name['zh-TW']}！深淵重力奇點坍縮中！`,
          `〰 ${ult.name.en}! Abyssal Singularity Collapsing!`,
          `〰 ${ult.name.ja}！深淵特異点が敵を飲み込む！`
        ),
        2.8
      );
    } else if (ult.id === 'gothic_phantom_eclipse') {
      const radius = 500;
      const blastDmg = Math.max(48, Math.round((255 + stats.flatAttack * 4.2) * powerScale));
      const burnDps = Math.max(18, Math.round((56 + stats.flatAttack * 1.4) * powerScale));
      this.pushEffect('ult_supernova', this.playerX, this.playerY, 0, radius, Math.PI * 2, 0.95, ult.color, ult.accentColor);
      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, radius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= radius + e.radius) {
          this.applyBurn(e, 5.0, burnDps);
          this.damageEnemy(e, blastDmg, 0, 0, ult.accentColor, { forceCrit: true });
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, radius, blastDmg);
      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= 340 * 340) ep.life = 0;
      }
      this.overdriveTimer = Math.max(this.overdriveTimer, 7);
      this.statsCache = null;
      soundEngine.playLevelUp();
      this.fx.onShockwave(this.playerX, this.playerY, radius, ult.accentColor);
      this.addCameraShake(12);
      this.triggerScreenFlash('#F43F5E', 0.34);
      this.showBanner(
        L(
          `🥀 ${ult.name['zh-TW']}！暗影超頻啟動（7秒）`,
          `🥀 ${ult.name.en}! Shadow Overdrive Active (7s)`,
          `🥀 ${ult.name.ja}！シャドウ・オーバードライブ発動（7秒）`
        ),
        2.8
      );
    } else if (ult.id === 'lunar_context_cataclysm') {
      const radius = 560;
      const blastDmg = Math.max(44, Math.round((225 + stats.flatAttack * 3.8) * powerScale));
      this.pushEffect('frost_nova', this.playerX, this.playerY, 0, radius, Math.PI * 2, 1.15, ult.color, ult.accentColor);
      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, radius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= radius + e.radius) {
          e.slowTimer = Math.max(e.slowTimer, 5.0);
          this.damageEnemy(e, blastDmg, 0, 0, ult.color, { forceCrit: true });
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, radius, blastDmg);
      const boltDmg = Math.max(25, Math.round((95 + stats.flatAttack * 2.2) * powerScale));
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI * 2) / 10;
        this.pushProjectile('star_bolt', this.playerX + Math.cos(a) * 24, this.playerY + Math.sin(a) * 24, a, 540, 13, 22, boltDmg, 6, 2.2, '#38BDF8', '#E0F2FE', 120);
      }
      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= radius * radius) ep.life = 0;
      }
      soundEngine.playLevelUp();
      this.fx.onShockwave(this.playerX, this.playerY, radius, ult.color);
      this.addCameraShake(11);
      this.triggerScreenFlash('#7DD3FC', 0.34);
      this.showBanner(
        L(
          `🌙 ${ult.name['zh-TW']}！銀月結界凍結全場！`,
          `🌙 ${ult.name.en}! Silver-Moon Sigil Unleashed!`,
          `🌙 ${ult.name.ja}！銀月結界が敵を凍りつかせる！`
        ),
        2.8
      );
    } else if (ult.id === 'star_matrix_convergence') {
      const radius = 530;
      const blastDmg = Math.max(46, Math.round((235 + stats.flatAttack * 4.0) * powerScale));
      this.pushEffect('ult_supernova', this.playerX, this.playerY, 0, radius, Math.PI * 2, 1.0, ult.color, ult.accentColor);
      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, radius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= radius + e.radius) {
          this.applyShock(e, 5.0);
          this.damageEnemy(e, blastDmg, 0, 0, ult.accentColor, { forceCrit: true });
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, radius, blastDmg);
      const lanceDmg = Math.max(30, Math.round((120 + stats.flatAttack * 2.4) * powerScale));
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI * 2) / 12;
        this.pushProjectile('dragon_wave', this.playerX + Math.cos(a) * 26, this.playerY + Math.sin(a) * 26, a, 580, 22, 30, lanceDmg, 99, 1.4, '#6366F1', '#C4B5FD', 200);
      }
      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= 360 * 360) ep.life = 0;
      }
      soundEngine.playLevelUp();
      this.fx.onShockwave(this.playerX, this.playerY, radius, ult.color);
      this.addCameraShake(12);
      this.triggerScreenFlash('#818CF8', 0.34);
      this.showBanner(
        L(
          `❖ ${ult.name['zh-TW']}！十二芒星陣萬象齊發！`,
          `❖ ${ult.name.en}! 12-Point Astral Matrix Firing!`,
          `❖ ${ult.name.ja}！十二芒星マトリクス全門斉射！`
        ),
        2.8
      );
    } else if (ult.id === 'conch_harmonic_tsunami') {
      const radius = 520;
      const blastDmg = Math.max(42, Math.round((215 + stats.flatAttack * 3.6) * powerScale));
      this.pushEffect('ult_codex_sanctuary', this.playerX, this.playerY, 0, radius, Math.PI * 2, 1.15, ult.color, ult.accentColor);
      const healAmt = Math.max(1, Math.round(this.maxHp * 0.3));
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.invulnTimer = Math.max(this.invulnTimer, 3.0);
      this.fx.damage.spawn(this.playerX, this.playerY - 28, healAmt, {
        tier: 'heal',
        prefix: '+',
        suffix: ' HP',
        scale: 1.2,
      });
      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, radius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= radius + e.radius) {
          this.damageEnemy(e, blastDmg, 0, 0, ult.color, { forceCrit: true });
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, radius, blastDmg);
      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= radius * radius) ep.life = 0;
      }
      soundEngine.playLevelUp();
      this.fx.onShockwave(this.playerX, this.playerY, radius, ult.color);
      this.addCameraShake(10);
      this.triggerScreenFlash('#F472B6', 0.34);
      this.showBanner(
        L(
          `🐚 ${ult.name['zh-TW']}！回復 30% 生命・音盾無敵 3 秒！`,
          `🐚 ${ult.name.en}! +30% HP & 3s Sonic Shield!`,
          `🐚 ${ult.name.ja}！HP 30%回復・3秒無敵音盾展開！`
        ),
        2.8
      );
    }

    if (this.coopBridge) {
      this.coopBridge.emitSkill({
        kind: 'ultimate',
        x: Math.round(this.playerX),
        y: Math.round(this.playerY),
        characterId: this.character.id,
        color: ult.color,
      });
    }

    this.emitHud();
    return true;
  }

  public setReduceEffects(reduce: boolean): void {
    this.reduceEffects = reduce;
    this.world.reduceEffects = reduce;
    this.applyQuality();
    this.resize(this.width, this.height);
  }

  public setBackgroundRun(enabled: boolean): void {
    this.backgroundRun = Boolean(enabled);
    if (this.tabHidden) {
      if (this.backgroundRun) {
        this.startBgWorker();
      } else {
        this.stopBgWorker();
        this.accumulator = 0;
      }
    }
  }

  public isBackgroundRunEnabled(): boolean {
    return this.backgroundRun;
  }

  private onVisibilityChange(): void {
    this.clearInputs();
    this.applyTabHidden(typeof document !== 'undefined' && document.hidden);
  }

  private applyTabHidden(hidden: boolean): void {
    this.tabHidden = hidden;
    if (hidden) {
      if (this.backgroundRun) {
        this.startBgWorker();
      } else {
        this.stopBgWorker();
        this.accumulator = 0;
      }
    } else {
      this.stopBgWorker();
      this.lastFrameMs = performance.now();
      this.accumulator = 0;
      this.emitHud();
    }
  }

  private startBgWorker(): void {
    if (this.bgWorker || this.destroyed || typeof Worker === 'undefined') return;
    try {
      const blob = new Blob(
        ['var _t = setInterval(function(){ postMessage(1); }, 50); self.onmessage = function(e){ if(e.data === "stop"){ clearInterval(_t); } };'],
        { type: 'application/javascript' }
      );
      this.bgWorkerUrl = URL.createObjectURL(blob);
      const worker = new Worker(this.bgWorkerUrl);
      this.bgLastTickMs = performance.now();
      this.bgHudAccum = 0;
      worker.onmessage = () => {
        if (this.destroyed || !this.tabHidden || !this.backgroundRun) return;
        const now = performance.now();
        const wallDt = Math.min(0.25, Math.max(0, (now - this.bgLastTickMs) / 1000));
        this.bgLastTickMs = now;
        this.lastFrameMs = now;
        if (this.isPaused() || this.ended) return;
        try {
          this.advance(wallDt, true);
          this.bgHudAccum += wallDt;
          if (this.bgHudAccum >= 0.25) {
            this.bgHudAccum = 0;
            this.emitHud();
          }
        } catch (err) {
          console.error('[GameEngine] bgWorker advance error:', err);
        }
      };
      this.bgWorker = worker;
    } catch {
      this.stopBgWorker();
    }
  }

  private stopBgWorker(): void {
    if (this.bgWorker) {
      try {
        this.bgWorker.postMessage('stop');
        this.bgWorker.terminate();
      } catch {
        // Ignore worker shutdown errors
      }
      this.bgWorker = null;
    }
    if (this.bgWorkerUrl) {
      try {
        URL.revokeObjectURL(this.bgWorkerUrl);
      } catch {
        // Ignore revoke errors
      }
      this.bgWorkerUrl = null;
    }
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
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.pixi?.resize(this.width, this.height, this.dpr);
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
    } else if (choice.kind === 'weapon_ultra' && choice.weaponId) {
      const slot = this.weapons.find((w) => w.id === choice.weaponId);
      const def = WEAPONS[choice.weaponId];
      if (slot && def && !slot.isUltra) {
        slot.level = def.maxLevel;
        slot.isUltra = true;
        this.weaponCooldowns.set(choice.weaponId, 0.1);
        soundEngine.playLevelUp();
        this.triggerScreenFlash('#fbbf24', 0.32);
        this.addCameraShake(8);
        const evolved = def.evolvedName ?? def.name;
        this.showBanner(
          L(
            `★ ULTRA 超限覺醒：${evolved['zh-TW']}！`,
            `★ ULTRA EVOLUTION: ${evolved.en}!`,
            `★ ULTRA 究極進化：${evolved.ja}！`
          ),
          3.2
        );
      }
    } else if (
      choice.kind === 'weapon_fusion' &&
      choice.weaponId &&
      choice.partnerWeaponId &&
      choice.fusionId
    ) {
      const slotA = this.weapons.find((w) => w.id === choice.weaponId);
      const slotBIdx = this.weapons.findIndex((w) => w.id === choice.partnerWeaponId);
      const recipe = FUSION_RECIPES[choice.fusionId];
      if (slotA && slotBIdx >= 0 && recipe && !slotA.isFusion) {
        slotA.level = 6;
        slotA.isUltra = true;
        slotA.isFusion = true;
        slotA.fusionId = recipe.id;
        this.weapons.splice(slotBIdx, 1);
        this.weaponCooldowns.delete(choice.partnerWeaponId);
        this.weaponCooldowns.set(slotA.id, 0.08);
        soundEngine.playLevelUp();
        this.triggerScreenFlash('#f43f5e', 0.42);
        this.addCameraShake(11);
        this.showBanner(
          L(
            `★ 雙ULTRA 終極融合：${recipe.name['zh-TW']}！（空出 1 武器欄）`,
            `★ DUAL-ULTRA FUSION: ${recipe.name.en}! (+1 Free Weapon Slot)`,
            `★ 双ULTRA 究極融合：${recipe.name.ja}！（武器枠 +1 解放）`
          ),
          3.8
        );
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
    } else if (choice.kind === 'endrun_flat_stat' && choice.flatStatKind) {
      const amt = choice.flatStatAmount ?? 0;
      switch (choice.flatStatKind) {
        case 'flat_attack':
          this.flatAttack += amt;
          break;
        case 'flat_speed':
          this.flatSpeed += amt;
          break;
        case 'flat_max_hp':
          this.flatMaxHp += amt;
          break;
        case 'flat_armor':
          this.flatArmor += amt;
          break;
        case 'flat_pickup':
          this.flatPickup += amt;
          break;
        case 'flat_heal': {
          const healAmt = Math.max(1, Math.round(amt));
          this.hp = Math.min(this.maxHp, this.hp + healAmt);
          this.fx.damage.spawn(this.playerX, this.playerY - 26, healAmt, {
            tier: 'heal',
            prefix: '+',
            suffix: ' HP',
          });
          break;
        }
        case 'flat_gold': {
          const fallbackRange = getTimedGoldPouchRange(this.elapsedSec);
          const minG = Math.max(20, Math.min(TIMED_GOLD_HARD_CAP, choice.flatStatMin ?? fallbackRange.min));
          const maxG = Math.max(minG, Math.min(TIMED_GOLD_HARD_CAP, choice.flatStatMax ?? fallbackRange.max));
          const rolled = minG + Math.floor(this.rng() * (maxG - minG + 1));
          const g = Math.max(1, Math.min(TIMED_GOLD_HARD_CAP, rolled));
          this.goldCollected += g;
          this.fx.damage.spawn(this.playerX, this.playerY - 26, g, {
            tier: 'gold',
            prefix: '+',
            suffix: ' G',
            scale: 1.25,
          });
          this.showBanner(
            L(
              `🪙 商會星袋開獎！獲得 +${g.toLocaleString()} 金幣！`,
              `🪙 Guild Pouch Rolled! +${g.toLocaleString()} Gold!`,
              `🪙 商会金袋オープン！+${g.toLocaleString()} ゴールド獲得！`
            ),
            2.4
          );
          soundEngine.playGold();
          break;
        }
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
      const range = getTimedGoldPouchRange(this.elapsedSec);
      const rolled = range.min + Math.floor(this.rng() * (range.max - range.min + 1));
      const bonus = Math.max(1, Math.min(TIMED_GOLD_HARD_CAP, rolled));
      this.goldCollected += bonus;
      this.fx.damage.spawn(this.playerX, this.playerY - 26, bonus, {
        tier: 'gold',
        prefix: '+',
        suffix: ' G',
        scale: 1.25,
      });
      this.showBanner(
        L(
          `🪙 星界財袋開獎！獲得 +${bonus.toLocaleString()} 金幣！`,
          `🪙 Astral Pouch Rolled! +${bonus.toLocaleString()} Gold!`,
          `🪙 星界金袋オープン！+${bonus.toLocaleString()} ゴールド獲得！`
        ),
        2.4
      );
      soundEngine.playGold();
    }

    if (this.heldChoice) {
      const sameId = this.heldChoice.id === choice.id;
      const sameWeapon = Boolean(
        choice.weaponId &&
          (this.heldChoice.weaponId === choice.weaponId ||
            this.heldChoice.partnerWeaponId === choice.weaponId ||
            (choice.partnerWeaponId &&
              (this.heldChoice.weaponId === choice.partnerWeaponId ||
                this.heldChoice.partnerWeaponId === choice.partnerWeaponId)))
      );
      const sameFusion = Boolean(choice.fusionId && this.heldChoice.fusionId === choice.fusionId);
      const samePassive = Boolean(choice.passiveId && this.heldChoice.passiveId === choice.passiveId);
      if (sameId || sameWeapon || sameFusion || samePassive) {
        this.heldChoice = null;
      }
    }

    this.onBuildChanged();
    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    if (this.maxHp > prevMaxHp) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp));
    }

    this.currentDraftChoices = [];
    this.awaitingUpgrade = false;
    this.continueDrafts();
    this.emitHud();
  }

  // ==================== INPUT HANDLING ====================

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (code === 'Space') {
      if (!this.isPaused() && !this.ended) {
        e.preventDefault();
        soundEngine.unlock();
        bgmEngine.unlock();
        this.triggerUltimate();
      }
      return;
    }

    if (code === 'KeyF') {
      if (!this.isPaused() && !this.ended) {
        e.preventDefault();
        soundEngine.unlock();
        bgmEngine.unlock();
        this.triggerDash();
      }
      return;
    }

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
      if (code.startsWith('Arrow')) {
        e.preventDefault();
      }
      soundEngine.unlock();
      bgmEngine.unlock();
      this.keysDown.add(code);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keysDown.delete(e.code);
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.isPaused() || this.ended) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Ignore taps originating from interactive HUD/modal controls
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('button, a, input, select, textarea, [role="button"], .modal-backdrop')) {
      return;
    }
    // Keep existing joystick finger locked so a second finger tapping Ultimate doesn't hijack movement
    if (this.joystick.active && this.activePointerId !== null) return;

    soundEngine.unlock();
    bgmEngine.unlock();

    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    this.activePointerId = e.pointerId;
    this.joystick.active = true;
    this.joystick.originX = x;
    this.joystick.originY = y;
    this.joystick.currX = x;
    this.joystick.currY = y;

    // Only capture mouse pointers (never capture touch pointers so simultaneous second-finger
    // taps on Dash/Ultimate buttons hit-test independently with zero Android/iOS pointercancel!).
    if (e.pointerType === 'mouse') {
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic/unsupported pointer capture errors
      }
    }
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.joystick.active || e.pointerId !== this.activePointerId) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this.joystick.currX = x;
    this.joystick.currY = y;

    // Gentle floating follow when finger drags far beyond maxRadius so direction reversal feels instant
    const dx = x - this.joystick.originX;
    const dy = y - this.joystick.originY;
    const dist = Math.hypot(dx, dy);
    const followThreshold = this.joystick.maxRadius * 1.55;
    if (dist > followThreshold) {
      const pull = dist - followThreshold;
      this.joystick.originX += (dx / dist) * pull;
      this.joystick.originY += (dy / dist) * pull;
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerId !== this.activePointerId) return;
    try {
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
    this.activePointerId = null;
    this.joystick.active = false;
  }

  private onTouchMove(e: TouchEvent): void {
    if (!this.isPaused() && !this.ended && e.target === this.canvas) {
      e.preventDefault();
    }
  }

  private clearInputs(): void {
    this.keysDown.clear();
    this.activePointerId = null;
    this.joystick.active = false;
  }

  // ==================== STATS & DRAFTING ====================

  private getStageGoldScale(): number {
    return getStageGoldScale(this.stage.index, this.mode === 'endless');
  }

  private getWeaponSpec(slot: ActiveWeaponSlot): WeaponLevelSpec {
    if (slot.isFusion && slot.fusionId && FUSION_RECIPES[slot.fusionId]) {
      return FUSION_RECIPES[slot.fusionId].spec;
    }
    const def = WEAPONS[slot.id];
    if (slot.isUltra && def.ultraSpec) {
      return def.ultraSpec;
    }
    return def.levels[Math.min(def.levels.length - 1, Math.max(0, slot.level - 1))];
  }

  private onBuildChanged(): void {
    this.statsCache = null;
    const stats = this.computeStats();
    const auraSlot = this.weapons.find((w) => WEAPONS[w.id]?.kind === 'radiant_aura');
    const a = this.sanctuaryAura;
    if (auraSlot) {
      const def = WEAPONS[auraSlot.id];
      const spec = this.getWeaponSpec(auraSlot);
      const fusionRecipe =
        auraSlot.isFusion && auraSlot.fusionId ? FUSION_RECIPES[auraSlot.fusionId] : undefined;
      a.active = true;
      a.radius = 112 * spec.area * stats.areaMul;
      a.color = fusionRecipe
        ? fusionRecipe.color
        : auraSlot.isUltra
          ? '#fde047'
          : def.color;
      a.accent = fusionRecipe
        ? fusionRecipe.accentColor
        : auraSlot.isUltra
          ? '#ffffff'
          : def.accentColor;
    } else {
      a.active = false;
      a.radius = 0;
    }

    const aegisSlot = this.weapons.find((w) => WEAPONS[w.id]?.kind === 'aegis_shield');
    if (aegisSlot) {
      const maxShields = aegisSlot.isFusion
        ? 5
        : aegisSlot.isUltra
          ? 4
          : Math.min(3, 1 + Math.floor(aegisSlot.level / 2));
      if (this.shieldCharges === 0 && this.shieldRechargeTimer <= 0) {
        this.shieldCharges = 1;
        this.shieldRechargeTimer = Math.max(3.5, 8.5 - aegisSlot.level * 0.7);
      } else if (this.shieldCharges > maxShields) {
        this.shieldCharges = maxShields;
      }
    } else {
      this.shieldCharges = 0;
      this.shieldRechargeTimer = 0;
    }
  }

  private getWeaponDamageMul(def: WeaponDef, stats: EffectiveStats): number {
    let mul = stats.mightMul;
    if (def.synergyPassive && this.passives.some((p) => p.id === def.synergyPassive)) {
      mul *= 1.25;
    }
    const mastery = this.shopBonuses.weaponMastery[def.id];
    if (mastery) {
      mul *= 1 + mastery;
    }
    return mul;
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
    let passiveCritChance = 0;
    let passiveAreaMul = 0;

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
      if (b.critChance) passiveCritChance += b.critChance * lv;
      if (b.areaMul) passiveAreaMul += b.areaMul * lv;
    }

    let gearFlatAttack = 0;
    let gearMightMul = 0;
    let gearMaxHp = 0;
    let gearMoveSpeed = 0;
    let gearCritChance = 0;
    let gearArmor = 0;
    let gearCooldownRed = 0;
    let gearPickupRadius = 0;
    let gearGoldGainMul = 0;
    let gearAreaMul = 0;
    let gearHpRegen = 0;
    let gearXpGainMul = 0;
    let gearProjectileBonus = 0;

    for (const slotKey in this.equippedGear) {
      const item = this.equippedGear[slotKey as BattlefieldGearSlot];
      if (!item) continue;
      const gs = item.stats;
      if (gs.flatAttack) gearFlatAttack += gs.flatAttack;
      if (gs.mightMul) gearMightMul += gs.mightMul;
      if (gs.maxHp) gearMaxHp += gs.maxHp;
      if (gs.moveSpeed) gearMoveSpeed += gs.moveSpeed;
      if (gs.critChance) gearCritChance += gs.critChance;
      if (gs.armor) gearArmor += gs.armor;
      if (gs.cooldownRed) gearCooldownRed += gs.cooldownRed;
      if (gs.pickupRadius) gearPickupRadius += gs.pickupRadius;
      if (gs.goldGainMul) gearGoldGainMul += gs.goldGainMul;
      if (gs.areaMul) gearAreaMul += gs.areaMul;
      if (gs.hpRegen) gearHpRegen += gs.hpRegen;
      if (gs.xpGainMul) gearXpGainMul += gs.xpGainMul;
      if (gs.projectileBonus) gearProjectileBonus += gs.projectileBonus;
    }

    // Evolution Talent Permanent Innate Passive Upgrades (Lv.20 Stage I & Lv.40 Stage II)
    let evoMight = 0;
    let evoCooldownRed = 0;
    let evoMoveSpeed = 0;
    let evoAreaMul = 0;
    let evoMaxHp = 0;
    let evoArmor = 0;
    let evoHpRegen = 0;
    let evoCritChance = 0;
    let evoProjBonus = 0;
    let evoPickupMul = 0;
    let evoXpGainMul = 0;
    let evoGoldGainMul = 0;

    for (const activeEvo of this.evolutionTalents) {
      const def = getEvolutionTalentById(activeEvo.id);
      if (!def) continue;
      const es = def.stats;
      if (es.mightMul) evoMight += es.mightMul;
      if (es.cooldownRed) evoCooldownRed += es.cooldownRed;
      if (es.moveSpeedMul) evoMoveSpeed += es.moveSpeedMul;
      if (es.areaMul) evoAreaMul += es.areaMul;
      if (es.maxHp) evoMaxHp += es.maxHp;
      if (es.armor) evoArmor += es.armor;
      if (es.hpRegen) evoHpRegen += es.hpRegen;
      if (es.critChance) evoCritChance += es.critChance;
      if (es.projectileBonus) evoProjBonus += es.projectileBonus;
      if (es.pickupMul) evoPickupMul += es.pickupMul;
      if (es.xpGainMul) evoXpGainMul += es.xpGainMul;
      if (es.goldGainMul) evoGoldGainMul += es.goldGainMul;
    }

    const totalCooldownRed = clamp(
      this.talentBonuses.cooldownRed + passiveCooldownRed + gearCooldownRed + evoCooldownRed,
      0,
      0.72,
    );
    const frenzyMoveMul = this.frenzyTimer > 0 ? 1.35 : 1;
    const frenzyCdMul = this.frenzyTimer > 0 ? 1 / 1.35 : 1;
    const overdriveCdMul = this.overdriveTimer > 0 ? 1 / 1.45 : 1;
    const overdriveProj = this.overdriveTimer > 0 ? 2 : 0;
    const magnetMul = this.magnetBoostTimer > 0 ? 2 : 1;

    // Level-gated Talent bonuses (safely defaulted)
    const talentFlatAttack = this.talentBonuses.flatAttackBonus ?? 0;
    const talentCritChance = this.talentBonuses.critChanceBonus ?? 0;
    const talentAreaMul = this.talentBonuses.areaMulBonus ?? 0;
    const talentXpGain = this.talentBonuses.xpGainBonus ?? 0;
    const talentBonusProj = this.talentBonuses.bonusProjectiles ?? 0;

    // RTX 4090Ti Overclock 12s Mega Boost
    const ocActive = this.overclock4090Timer > 0;
    const ocFlatAtk = ocActive ? 20 : 0;
    const ocMight = ocActive ? 0.35 : 0;
    const ocCdMul = ocActive ? 0.72 : 1;
    const ocMoveMul = ocActive ? 1.22 : 1;
    const ocCrit = ocActive ? 0.25 : 0;

    // Character Gacha 0–5★ Breakthrough Bonuses (+6% HP/Might, +3% Speed/Area per star)
    const starBonus = getCharacterStarBonus(
      this.save.gacha?.characterStars?.[this.character.id]
    );

    this.statsCache = {
      maxHp:
        Math.round(
          (base.maxHp + this.talentBonuses.maxHp + this.bonusMaxHp) *
            (1 + passiveMaxHpMul) *
            starBonus.maxHpMul
        ) +
        this.flatMaxHp +
        gearMaxHp +
        evoMaxHp,
      flatAttack: this.flatAttack + gearFlatAttack + talentFlatAttack + ocFlatAtk,
      moveSpeed:
        (base.moveSpeed *
          (1 + this.talentBonuses.moveSpeedMul + passiveMoveSpeed + evoMoveSpeed) *
          starBonus.speedMul *
          frenzyMoveMul +
          this.flatSpeed +
          gearMoveSpeed) *
        ocMoveMul,
      mightMul:
        (base.might +
          this.talentBonuses.mightMul +
          passiveMight +
          this.bonusMight +
          gearMightMul +
          evoMight +
          ocMight) *
        starBonus.mightMul,
      armor: base.armor + this.talentBonuses.armor + this.flatArmor + gearArmor + evoArmor,
      cooldownMul: Math.max(0.15, base.cooldownMul * (1 - totalCooldownRed) * frenzyCdMul * overdriveCdMul * ocCdMul),
      areaMul: (base.areaMul + passiveAreaMul + talentAreaMul + gearAreaMul + evoAreaMul) * starBonus.areaMul,
      pickupRadius:
        base.pickupRadius * (1 + this.talentBonuses.magnetMul + passivePickupMul + evoPickupMul) * magnetMul +
        this.flatPickup +
        gearPickupRadius,
      hpRegen: base.hpRegen + passiveHpRegen + gearHpRegen + evoHpRegen + (this.talentBonuses.hpRegenBonus ?? 0),
      goldGainMul:
        (1 + this.talentBonuses.goldGainMul + passiveGoldGain + gearGoldGainMul + evoGoldGainMul) *
        this.shopBonuses.goldRunMul,
      xpGainMul:
        (1 + passiveXpGain + talentXpGain + this.shopBonuses.startingXpBonus + gearXpGainMul + evoXpGainMul) *
        this.shopBonuses.xpRunMul,
      projectileBonus: base.projectileBonus + overdriveProj + talentBonusProj + gearProjectileBonus + evoProjBonus,
      critChance: clamp(
        passiveCritChance +
          talentCritChance +
          this.shopBonuses.critChanceBonus +
          this.flatCritBonus +
          gearCritChance +
          evoCritChance +
          ocCrit,
        0,
        0.95
      ),
    };
    return this.statsCache;
  }

  private getGearRarityLuckBonus(): number {
    const tLuck = (this.talentBonuses as ComputedTalentBonuses & { gearRarityLuck?: number }).gearRarityLuck ?? 0;
    const sLuck = (this.shopBonuses as ShopBonuses & { gearRarityLuck?: number }).gearRarityLuck ?? 0;
    return Math.max(0, tLuck + sLuck);
  }

  /** Opens the next queued evolution or draft if nothing else is blocking. */
  private continueDrafts(): void {
    if (
      this.ended ||
      this.awaitingChest ||
      this.awaitingUpgrade ||
      this.awaitingEvolution ||
      this.pendingBossLoot
    ) {
      return;
    }
    if (this.pendingEvolutionTiers.length > 0 && !this.stress) {
      const tier = this.pendingEvolutionTiers.shift()!;
      const offer: EvolutionOffer = {
        tier,
        levelReached: this.level,
        choices: getEvolutionChoices(this.character.id, tier),
      };
      this.awaitingEvolution = true;
      this.pendingEvolutionOffer = offer;
      this.clearInputs();
      this.callbacks.onEvolutionOffer?.(offer);
      this.emitHud();
      return;
    }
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
    const choices = this.buildUpgradeChoices();
    this.callbacks.onLevelUpChoices(choices);
    this.emitHud();
  }

  private choiceKey(c: UpgradeChoice): string {
    if (c.kind === 'weapon_fusion') {
      return `weapon_fusion:${c.fusionId ?? c.id}`;
    }
    if (c.kind === 'weapon_new' || c.kind === 'weapon_upgrade' || c.kind === 'weapon_ultra') {
      return `${c.kind}:${c.weaponId ?? c.id}`;
    }
    if (c.kind === 'passive_new' || c.kind === 'passive_upgrade') {
      return `${c.kind}:${c.passiveId ?? c.id}`;
    }
    if (c.kind === 'endrun_flat_stat') {
      return `flat:${c.flatStatKind ?? c.id}`;
    }
    return c.id;
  }

  private buildUpgradeChoices(excludeKeys?: Set<string>): UpgradeChoice[] {
    interface WeightedCandidate {
      choice: UpgradeChoice;
      weight: number;
      isWeapon: boolean;
    }

    const candidates: WeightedCandidate[] = [];

    // Highest priority: Dual-ULTRA Fusion Evolution when both ULTRA weapons & Shop Recipe are owned
    for (const recipe of FUSION_RECIPE_LIST) {
      if (!this.shopBonuses.unlockedFusions?.has(recipe.id)) continue;
      if (this.weapons.some((w) => w.fusionId === recipe.id)) continue;
      const slotA = this.weapons.find(
        (w) => w.id === recipe.weaponA && Boolean(w.isUltra) && !w.isFusion
      );
      const slotB = this.weapons.find(
        (w) => w.id === recipe.weaponB && Boolean(w.isUltra) && !w.isFusion
      );
      if (!slotA || !slotB) continue;
      candidates.push({
        weight: 22.0,
        isWeapon: true,
        choice: {
          id: `w_fusion_${recipe.id}`,
          kind: 'weapon_fusion',
          weaponId: recipe.weaponA,
          partnerWeaponId: recipe.weaponB,
          fusionId: recipe.id,
          nextLevel: 8,
          title: recipe.name,
          description: recipe.spec.description,
          badge: L('★ 雙ULTRA 終極融合', '★ DUAL-ULTRA FUSION', '★ 双ULTRA 究極融合'),
          icon: recipe.icon,
          accentColor: '#fb7185',
        },
      });
    }

    for (const slot of this.weapons) {
      const def = WEAPONS[slot.id];
      if (!def) continue;
      if (slot.level < def.maxLevel) {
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
            synergyPassiveId: def.synergyPassive,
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
      } else if (
        slot.level === 6 &&
        !slot.isUltra &&
        def.ultraSpec &&
        this.shopBonuses.unlockedUltras?.has(slot.id) &&
        def.synergyPassive &&
        this.passives.some((p) => p.id === def.synergyPassive)
      ) {
        // ULTRA evolution requires BOTH Meta-Shop Ultra Blueprint AND paired Synergy Passive!
        candidates.push({
          weight: 6.5,
          isWeapon: true,
          choice: {
            id: `w_ultra_${def.id}`,
            kind: 'weapon_ultra',
            weaponId: def.id,
            nextLevel: 7,
            synergyPassiveId: def.synergyPassive,
            title: def.evolvedName ?? def.name,
            description: def.ultraSpec.description,
            badge: L('★ Lv.6 → ULTRA 覺醒', '★ Lv.6 → ULTRA', '★ Lv.6 → ULTRA 覚醒'),
            icon: def.icon,
            accentColor: '#fbbf24',
          },
        });
      }
    }

    if (this.weapons.length < this.weaponSlots) {
      for (const def of WEAPON_LIST) {
        if (this.weapons.some((w) => w.id === def.id)) continue;
        if (def.shopUnlockId && !this.shopBonuses.unlockedSkills?.has(def.id)) continue;
        candidates.push({
          weight: 2.0,
          isWeapon: true,
          choice: {
            id: `w_new_${def.id}`,
            kind: 'weapon_new',
            weaponId: def.id,
            nextLevel: 1,
            synergyPassiveId: def.synergyPassive,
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
    const pickedKeys = new Set<string>();

    // Pin held card as the FIRST slot if still valid
    if (this.heldChoice) {
      const held = this.heldChoice;
      let matchedIdx = pool.findIndex((c) => c.choice.id === held.id);
      if (matchedIdx < 0 && held.kind === 'weapon_fusion' && held.fusionId) {
        matchedIdx = pool.findIndex(
          (c) => c.choice.kind === 'weapon_fusion' && c.choice.fusionId === held.fusionId
        );
      } else if (matchedIdx < 0 && held.weaponId) {
        if (held.kind === 'weapon_ultra') {
          matchedIdx = pool.findIndex(
            (c) => c.choice.kind === 'weapon_ultra' && c.choice.weaponId === held.weaponId
          );
        } else {
          matchedIdx = pool.findIndex((c) => c.choice.weaponId === held.weaponId);
        }
      } else if (matchedIdx < 0 && held.passiveId) {
        matchedIdx = pool.findIndex((c) => c.choice.passiveId === held.passiveId);
      }

      if (matchedIdx >= 0) {
        const matched = pool[matchedIdx];
        const pinned: UpgradeChoice = { ...matched.choice, isHeld: true };
        this.heldChoice = pinned;
        picked.push(pinned);
        pickedKeys.add(pinned.id);
        pickedKeys.add(this.choiceKey(pinned));
        pool.splice(matchedIdx, 1);
      } else if (
        held.kind === 'endrun_flat_stat' ||
        held.kind === 'consumable_heal' ||
        held.kind === 'consumable_gold'
      ) {
        const pinned: UpgradeChoice = { ...held, isHeld: true };
        this.heldChoice = pinned;
        picked.push(pinned);
        pickedKeys.add(pinned.id);
        pickedKeys.add(this.choiceKey(pinned));
      } else {
        // Held weapon/passive/ultra is no longer valid (maxed or slot filled)
        this.heldChoice = null;
      }
    }

    const isExcluded = (c: UpgradeChoice): boolean =>
      Boolean(excludeKeys && (excludeKeys.has(c.id) || excludeKeys.has(this.choiceKey(c))));

    const pickFromSubPool = (subPool: WeightedCandidate[]): WeightedCandidate => {
      if (excludeKeys && excludeKeys.size > 0) {
        const preferred = subPool.filter((c) => !isExcluded(c.choice));
        if (preferred.length > 0) return this.weightedPick(preferred);
      }
      return this.weightedPick(subPool);
    };

    const hasWeaponPicked = () =>
      picked.some(
        (c) =>
          c.kind === 'weapon_new' ||
          c.kind === 'weapon_upgrade' ||
          c.kind === 'weapon_ultra' ||
          c.kind === 'weapon_fusion'
      );

    // Always surface an available Dual-ULTRA Fusion immediately as a top-priority choice
    if (picked.length < 3 && !picked.some((c) => c.kind === 'weapon_fusion')) {
      const fusionPool = pool.filter((c) => c.choice.kind === 'weapon_fusion');
      if (fusionPool.length > 0) {
        const chosen = pickFromSubPool(fusionPool);
        const card: UpgradeChoice = { ...chosen.choice, isHeld: false };
        picked.push(card);
        pickedKeys.add(card.id);
        pickedKeys.add(this.choiceKey(card));
        const idx = pool.indexOf(chosen);
        if (idx >= 0) pool.splice(idx, 1);
      }
    }

    if (picked.length < 3 && !hasWeaponPicked()) {
      const weaponPool = pool.filter((c) => c.isWeapon);
      if (weaponPool.length > 0) {
        const chosen = pickFromSubPool(weaponPool);
        const card: UpgradeChoice = { ...chosen.choice, isHeld: false };
        picked.push(card);
        pickedKeys.add(card.id);
        pickedKeys.add(this.choiceKey(card));
        const idx = pool.indexOf(chosen);
        if (idx >= 0) pool.splice(idx, 1);
      }
    }

    while (picked.length < 3 && pool.length > 0) {
      const chosen = pickFromSubPool(pool);
      const card: UpgradeChoice = { ...chosen.choice, isHeld: false };
      picked.push(card);
      pickedKeys.add(card.id);
      pickedKeys.add(this.choiceKey(card));
      const idx = pool.indexOf(chosen);
      if (idx >= 0) pool.splice(idx, 1);
    }

    // End-run flat-stat cards (strictly constant bonuses, NO % boosts!)
    if (picked.length < 3) {
      const flatPool = [...FLAT_STAT_CARD_TEMPLATES];
      for (let i = flatPool.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        const tmp = flatPool[i];
        flatPool[i] = flatPool[j];
        flatPool[j] = tmp;
      }
      const nonExcludedFlats =
        excludeKeys && excludeKeys.size > 0
          ? flatPool.filter((tpl) => !excludeKeys.has(`flat:${tpl.kind}`))
          : flatPool;
      const excludedFlats =
        excludeKeys && excludeKeys.size > 0
          ? flatPool.filter((tpl) => excludeKeys.has(`flat:${tpl.kind}`))
          : [];
      const orderedFlats = [...nonExcludedFlats, ...excludedFlats];
      for (const tpl of orderedFlats) {
        if (picked.length >= 3) break;
        const flatKey = `flat:${tpl.kind}`;
        if (pickedKeys.has(flatKey)) continue;
        let cardTitle = tpl.title;
        let cardDesc = tpl.description;
        let flatStatMin: number | undefined;
        let flatStatMax: number | undefined;
        let flatStatAmount = tpl.amount;
        if (tpl.kind === 'flat_gold') {
          const range = getTimedGoldPouchRange(this.elapsedSec);
          flatStatMin = range.min;
          flatStatMax = range.max;
          flatStatAmount = range.max;
          cardTitle = L(
            `商會星袋 +${range.min}–${range.max} 隨機金幣`,
            `Guild Pouch +${range.min}–${range.max} Gold`,
            `商会金袋 +${range.min}–${range.max} G`
          );
          cardDesc = L(
            `依戰場時間擲骰隨機獲得 ${range.min}～${range.max} 金幣（上限 1,000 G），可用於戰場神龕即時強化。`,
            `Randomly rolls ${range.min}–${range.max} Gold scaled by run time (hard cap 1,000 G) for the Battlefield Shop.`,
            `経過時間に応じて ${range.min}〜${range.max} ゴールドをランダム獲得（上限 1,000 G・戦場ショップで使用可能）。`
          );
        }
        const card: UpgradeChoice = {
          id: `flat_${tpl.kind}_${this.level}_${picked.length}`,
          kind: 'endrun_flat_stat',
          flatStatKind: tpl.kind,
          flatStatAmount,
          flatStatMin,
          flatStatMax,
          isHeld: false,
          title: cardTitle,
          description: cardDesc,
          badge: tpl.badge,
          icon: tpl.icon,
          accentColor: tpl.accentColor,
        };
        picked.push(card);
        pickedKeys.add(card.id);
        pickedKeys.add(flatKey);
      }
    }

    this.currentDraftChoices = picked;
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
    // Always re-arm rAF first/safely so a single runtime error can NEVER freeze the game loop.
    try {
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
            if (this.lowFpsTimer >= 2.0 && nowMs - this.lastAdaptiveResizeMs >= 3000) {
              this.adaptiveScale = this.adaptiveScale > 0.85 ? 0.85 : 0.72;
              this.lowFpsTimer = 0;
              this.lastAdaptiveResizeMs = nowMs;
              this.resize(this.width, this.height);
            }
          } else if (this.realFrameMs < 17.5 && this.adaptiveScale < 1.0) {
            this.highFpsTimer += rawDt;
            this.lowFpsTimer = 0;
            if (this.highFpsTimer >= 5.0 && nowMs - this.lastAdaptiveResizeMs >= 3000) {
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

      // When tab is hidden: if Background Run is active, the Blob Web Worker drives simulation
      // and we skip GPU rendering; if Background Run is off, pause cleanly with zero catch-up jump.
      if (this.tabHidden) {
        if (!this.backgroundRun) {
          this.accumulator = 0;
        }
        return;
      }

      // Clamp wall dt (tab switches / hitches) so the sim never spirals.
      const dt = Math.min(0.1, Math.max(0, rawDt));
      const t0 = this.perfEnabled ? performance.now() : 0;
      let steps = 0;
      try {
        steps = this.advance(dt);
      } catch (err) {
        console.error('[GameEngine] advance error:', err);
      }
      const t1 = this.perfEnabled ? performance.now() : 0;
      try {
        this.render(this.isPaused() || this.ended ? dt : dt * this.speedMultiplier);
      } catch (err) {
        console.error('[GameEngine] render error:', err);
      }
      if (this.perfEnabled) {
        const t2 = performance.now();
        this.recordPerf(t1 - t0, t2 - t1, t2 - t0, steps);
      }
    } finally {
      if (!this.destroyed) {
        this.rafId = requestAnimationFrame(this.loop);
      }
    }
  };

  /** Runs fixed 1/60 s simulation steps for `dt` of wall time; returns the step count. */
  private advance(dt: number, fromBgWorker = false): number {
    let steps = 0;
    if (this.isPaused() || this.ended) return 0;
    const simDt = this.fx.hitstop.filter(dt) * this.speedMultiplier;
    const maxSteps = fromBgWorker
      ? Math.max(12, Math.ceil(simDt / STEP_SEC + 2))
      : Math.max(MAX_STEPS_PER_FRAME, Math.ceil(this.speedMultiplier * 2.5));
    this.accumulator = Math.min(this.accumulator + simDt, STEP_SEC * maxSteps);
    while (this.accumulator >= STEP_SEC && steps < maxSteps) {
      this.step(STEP_SEC);
      this.accumulator -= STEP_SEC;
      steps++;
      if (this.isPaused() || this.ended) {
        this.accumulator = 0;
        break;
      }
    }
    this.fx.update(dt * this.speedMultiplier);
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
    p.particles = this.pixiReady && this.pixi ? this.pixi.particleCount : this.fx.particles.count;
    p.hazards = this.hazardDirector.states.length;
    p.stress = this.stress;
    p.rendererBackend = this.pixiReady && this.pixi ? this.pixi.backend : 'canvas2d';
    p.props = this.props.length;
    if (this.perfEnabled && typeof window !== 'undefined') {
      (window as unknown as { __PANTHEON_PERF__?: PerfStats }).__PANTHEON_PERF__ = p;
    }
  }

  private step(dt: number): void {
    this.simTime += dt;
    this.elapsedSec += dt;
    this.hitFxBudget = this.reduceEffects ? HIT_FX_BUDGET_PER_STEP >> 1 : HIT_FX_BUDGET_PER_STEP;
    this.dmgNumBudget = this.reduceEffects ? DAMAGE_NUMBER_BUDGET_PER_STEP >> 1 : DAMAGE_NUMBER_BUDGET_PER_STEP;

    // Temporary buff, Dash & Ultimate timers (invalidate stats cache on expiry)
    if (this.dashCd > 0) {
      this.dashCd = Math.max(0, this.dashCd - dt);
    }
    if (this.ultimateCd > 0) {
      this.ultimateCd = Math.max(0, this.ultimateCd - dt);
    }
    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
      if (this.overdriveTimer === 0) this.statsCache = null;
    }
    if (this.frenzyTimer > 0) {
      this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);
      if (this.frenzyTimer === 0) this.statsCache = null;
    }
    if (this.playerStunTimer > 0) {
      this.playerStunTimer = Math.max(0, this.playerStunTimer - dt);
    }
    if (this.playerStunImmunityTimer > 0) {
      this.playerStunImmunityTimer = Math.max(0, this.playerStunImmunityTimer - dt);
    }
    if (this.overclock4090Timer > 0) {
      this.overclock4090Timer = Math.max(0, this.overclock4090Timer - dt);
      if (this.overclock4090Timer === 0) this.statsCache = null;
    }
    if (this.magnetBoostTimer > 0) {
      this.magnetBoostTimer = Math.max(0, this.magnetBoostTimer - dt);
      if (this.magnetBoostTimer === 0) this.statsCache = null;
    }
    if (this.shieldRechargeTimer > 0) {
      this.shieldRechargeTimer = Math.max(0, this.shieldRechargeTimer - dt);
    }

    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    computeRamp(this.ramp, this.elapsedSec, this.rampNow);

    // O(1) BGM progression hook (crossfades at 10m, 20m, endless loops, and Final Boss)
    bgmEngine.updateProgress(this.elapsedSec, this.timerState.phase === 'final' || this.bossDirector.finalAlive);

    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.evolutionAnimTimer > 0) this.evolutionAnimTimer = Math.max(0, this.evolutionAnimTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.damageOriginTimer > 0) this.damageOriginTimer = Math.max(0, this.damageOriginTimer - dt);
    if (this.damageIndicatorTimer > 0) this.damageIndicatorTimer = Math.max(0, this.damageIndicatorTimer - dt);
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
    this.updateCoop(dt, stats);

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

    // 6. Weapons, projectiles, effects, destructible props, merchant shrine
    this.updateProps(dt);
    this.updateMerchantShrine(dt);
    if (!this.localDowned) {
      this.updateWeapons(dt, stats);
    }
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
    this.world.shieldCharges = this.shieldCharges;
    this.world.frenzyTimer = this.frenzyTimer;
    this.world.playerStunTimer = this.playerStunTimer;
    this.world.merchantShrine = this.merchantShrine;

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

    if (this.playerStunTimer > 0 || this.localDowned) {
      // Player is stunned or downed (cannot steer)
      ix = 0;
      iy = 0;
    } else if (this.stress) {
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
        if (dist > 4) {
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

    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      this.playerVx = this.dashDirX * this.dashSpeed;
      this.playerVy = this.dashDirY * this.dashSpeed;
      this.dashTrailAccum += dt;
      if (!this.reduceEffects && this.dashTrailAccum >= 0.032) {
        this.dashTrailAccum = 0;
        emitLegacy(this.fx.particles, this.playerX, this.playerY, '#7dd3fc', 3, 'star');
      }
    } else {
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
    }
    this.playerX += (this.playerVx + this.extVx) * dt;
    this.playerY += (this.playerVy + this.extVy) * dt;
    this.extVx = 0;
    this.extVy = 0;

    // Solid 3D architectural landmark collision (smooth circular slide, zero tunneling)
    if (
      resolveLandmarkCollision(
        this.playerX,
        this.playerY,
        this.playerRadius,
        this.merchantShrine,
        this.landmarkHit,
      )
    ) {
      this.playerX = this.landmarkHit.x;
      this.playerY = this.landmarkHit.y;
    }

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
        const reward = Math.max(5, Math.round(20 * minute * this.getStageGoldScale()));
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
    if (this.mode === 'endless') {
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
    this.lastDefeatedBossName = rt.def.name;
    this.addCameraShake(isFinal ? 16 : 10);
    this.triggerScreenFlash('#f7dfa4', isFinal ? 0.5 : 0.35);
    this.fx.onBossKilled(e.x, e.y, isFinal, rt.def.color);
    for (const ep of this.enemyProjectiles) ep.life = 0;

    if (isFinal && this.mode === 'campaign') {
      this.finalBossTimeSec = this.finalBossSpawnedAtSec !== null ? this.elapsedSec - this.finalBossSpawnedAtSec : 0;
      // Final clear vault: its gold goes straight into the run's haul.
      const chest = rt.def.chestId ? this.content.chests.get(rt.def.chestId) : undefined;
      if (chest) {
        const scale = this.getStageGoldScale();
        for (const r of chest.guaranteed) {
          if (r.kind === 'big_gold') this.goldCollected += Math.max(10, Math.round(r.amount * scale));
        }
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
    const densityMul = this.shopBonuses.enemyDensityMul;
    let rateMul = r.spawnRateMul * this.eventDirector.spawnMul * densityMul;
    if (this.bossDirector.finalAlive) rateMul *= this.ramp.finalBossSpawnMul;
    else if (this.bossDirector.midAlive > 0) rateMul *= this.ramp.midBossSpawnMul;

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = wave.spawnInterval / Math.max(0.05, rateMul);

    const maxAlive = Math.min(
      HARD_MAX_ENEMIES - 40,
      Math.round(r.maxAlive * densityMul * (this.eventDirector.spawnMul > 1 ? 1.25 : 1))
    );
    const available = maxAlive - this.enemies.length;
    const batch = Math.max(1, Math.round(wave.batchSize * densityMul));
    const toSpawn = Math.min(batch, available);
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
    const invZoom = 1 / Math.max(0.5, this.cameraZoom);
    const halfW = this.width * 0.5 * invZoom;
    const halfH = this.height * 0.5 * invZoom;
    // True circular 360° spawn ring (always safely outside viewport corners/edges, never a rectangular box)
    const minOffscreenR = Math.max(halfW, halfH) + Math.max(36, margin * 0.65);
    const ringR = minOffscreenR + this.rng() * Math.max(40, margin);
    const angle = this.rng() * Math.PI * 2;
    this.spawnPoint.x = this.cameraX + Math.cos(angle) * ringR;
    this.spawnPoint.y = this.cameraY + Math.sin(angle) * ringR;
    return this.spawnPoint;
  }

  private acquireEnemy(): SimEnemy {
    const e = this.enemyPool.acquire();
    e.role = undefined;
    e.bossKind = undefined;
    e.bossId = undefined;
    (e as EnemyEntity & { bossSpriteKey?: string }).bossSpriteKey = undefined;
    e.phase = undefined;
    e.phaseCount = undefined;
    e.phaseFlash = undefined;
    e.enraged = undefined;
    e.elite = false;
    e.buffed = false;
    e.scale = 1;
    e.orbitCd = 0;
    e.despawned = false;
    e.vx = 0;
    e.vy = 0;
    e.knockX = 0;
    e.knockY = 0;
    e.hitFlash = 0;
    e.slowTimer = 0;
    e.telegraphTimer = 0;
    e.telegraphMax = 0;
    e.telegraphTargetX = 0;
    e.telegraphTargetY = 0;
    e.isFinalBoss = false;
    e.burnTimer = 0;
    e.burnDps = 0;
    e.freezeTimer = 0;
    e.bleedTimer = 0;
    e.bleedDps = 0;
    e.bleedStacks = 0;
    e.shockTimer = 0;
    e.burnTick = 0;
    e.bleedTick = 0;
    e.baseSpeed = 0;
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
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const arch = ENEMY_ARCHETYPES[archetypeId];
    if (!arch) return null;
    const hardCap = this.stress ? STRESS_MAX_ENEMIES : HARD_MAX_ENEMIES;
    if (this.enemies.length >= (force ? hardCap : hardCap - 40)) return null;
    // Progressive Stage 1-6 enemy HP & Attack scaling (makes higher stages meaningfully tougher!)
    const stageIdx = clamp((this.stage.index || 1) - 1, 0, 5);
    const stageHpScale = arch.isBoss ? 1.0 : [1.0, 1.32, 1.72, 2.22, 2.85, 3.65][stageIdx];
    const stageDmgScale = arch.isBoss ? 1.0 : [1.0, 1.22, 1.48, 1.78, 2.15, 2.6][stageIdx];
    const maxHp = Math.max(1, Math.round(arch.hp * hpScale * stageHpScale));
    const e = this.acquireEnemy();
    e.id = this.nextEntityId++;
    e.archetype = arch;
    if (resolveLandmarkCollision(x, y, arch.radius + 4, this.merchantShrine, this.landmarkHit)) {
      e.x = this.landmarkHit.x;
      e.y = this.landmarkHit.y;
    } else {
      e.x = x;
      e.y = y;
    }
    e.radius = arch.radius;
    e.hp = maxHp;
    e.maxHp = maxHp;
    e.speed = arch.speed * speedScale;
    e.baseSpeed = e.speed;
    e.damage = Math.max(1, Math.round(arch.damage * damageMul * stageDmgScale));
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
    if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) return null;
    const hardCap = this.stress ? STRESS_MAX_ENEMIES : HARD_MAX_ENEMIES;
    if (this.enemies.length >= (s.force ? hardCap : hardCap - 40)) {
      if (!s.ignoreCap) return null;
      this.evictAmbientEnemy();
    }
    const e = this.acquireEnemy();
    e.id = this.nextEntityId++;
    e.archetype = s.archetype;
    if (resolveLandmarkCollision(s.x, s.y, s.radius + 4, this.merchantShrine, this.landmarkHit)) {
      e.x = this.landmarkHit.x;
      e.y = this.landmarkHit.y;
    } else {
      e.x = s.x;
      e.y = s.y;
    }
    e.radius = s.radius;
    e.hp = s.hp;
    e.maxHp = s.hp;
    e.speed = s.speed;
    e.baseSpeed = s.speed;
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
      if (e.hp <= 0 || e.bossKind || e.role || e.elite || this.eventDirector.isWallUnit(e.id)) continue;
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

    // Pre-populate 1,000 simultaneous live enemies around the player for instant benchmark load
    const waves = this.stage.waves;
    const wave = waves[Math.min(waves.length - 1, 2)] ?? this.getActiveWave();
    if (wave && wave.enemies.length > 0) {
      let n = 0;
      while (this.enemies.length < STRESS_ENEMY_TARGET && n < STRESS_ENEMY_TARGET) {
        const a = this.rng() * Math.PI * 2;
        const d = 180 + Math.sqrt(this.rng()) * 680;
        const id = wave.enemies[n % wave.enemies.length];
        this.spawnEnemy(id, this.playerX + Math.cos(a) * d, this.playerY + Math.sin(a) * d, 24, 1, 1, true);
        n++;
      }
    }
    this.pixi?.seedStressParticles(this.playerX, this.playerY, STRESS_PARTICLE_TARGET);
    this.showBanner(
      L('壓力測試模式 (1,000敵 + 10,000粒子)', 'STRESS TEST MODE (1,000 E + 10K GPU PT)', 'ストレステスト (1,000敵 + 1万粒子)'),
      4
    );
  }

  /** Deterministic heavy load: maintains 1,000 tanky enemies + 10,000 GPU particles around player. */
  private updateStressSpawns(): void {
    const waves = this.stage.waves;
    const wave = waves[Math.min(waves.length - 1, 2)] ?? this.getActiveWave();
    if (wave && wave.enemies.length > 0) {
      let n = 0;
      while (this.enemies.length < STRESS_ENEMY_TARGET && n < 80) {
        const a = this.rng() * Math.PI * 2;
        const d = 220 + Math.sqrt(this.rng()) * 640;
        const id = wave.enemies[(this.nextEntityId + n) % wave.enemies.length];
        this.spawnEnemy(id, this.playerX + Math.cos(a) * d, this.playerY + Math.sin(a) * d, 24, 1, 1, true);
        n++;
      }
    }
    if (this.pixiReady && this.pixi) {
      this.pixi.seedStressParticles(this.playerX, this.playerY, STRESS_PARTICLE_TARGET);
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
      viewW: () => this.width / Math.max(0.5, this.cameraZoom),
      viewH: () => this.height / Math.max(0.5, this.cameraZoom),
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
      hurtPlayer: (d, source) => this.damagePlayer(d, this.computeStats(), source),
      healPlayer: (a) => this.healPlayer(a),
      stunPlayer: (dur) => this.stunPlayer(dur),
      damageEnemy: (e, d, kx, ky, c) => this.damageEnemy(e, d, kx, ky, c),
      pushPlayer: (vx, vy) => {
        this.extVx += vx;
        this.extVy += vy;
      },
      spawnChest: (x, y, id) => this.spawnChestPickup(x, y, id),
      spawnPickup: (k, x, y, v) => {
        const val = k === 'gold' ? Math.max(1, Math.round(v * this.getStageGoldScale())) : v;
        const spawned = this.spawnPickup(k, x, y, val, k === 'rtx_4090ti');
        if (spawned && k === 'rtx_4090ti') {
          soundEngine.playGold();
          if (!this.reduceEffects) {
            FxPresets.pickup(this.fx.particles, x, y, '#22c55e');
          }
        }
      },
      banner: (t, d) => this.showBanner(t, d),
      shake: (m) => this.addCameraShake(m),
      flash: (c, a) => this.triggerScreenFlash(c, a),
      impact: (x, y, r) => {
        this.fx.onHazardImpact(x, y, r);
      },
      earthquakeImpact: (x, y, r, color) => {
        this.triggerEarthquakeImpact(x, y, r, color);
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
      emitDissolveBurst: (x: number, y: number, color: string) => {
        if (!this.reduceEffects) {
          emitLegacy(this.fx.particles, x, y, color || '#f43f5e', 10, 'star');
          emitLegacy(this.fx.particles, x, y, '#ffffff', 5, 'spark');
        }
        this.pushEffect('chest_burst', x, y, 0, 48, Math.PI * 2, 0.3, color || '#f43f5e', '#ffffff');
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

  private stunPlayer(durationSec: number): boolean {
    if (this.ended || this.playerStunImmunityTimer > 0) return false;
    const dur = clamp(durationSec, 0.4, 1.3);
    this.playerStunTimer = Math.max(this.playerStunTimer, dur);
    // 4.5s post-stun immunity cooldown prevents chain-stun lockouts
    this.playerStunImmunityTimer = dur + 4.5;
    soundEngine.playPlayerStun();
    this.fx.damage.spawn(this.playerX, this.playerY - 46, 0, {
      tier: 'crit',
      prefix: '💫 STUN ',
      suffix: `${dur.toFixed(1)}s`,
      scale: 1.15,
    });
    this.showBanner(
      L(
        `💫 遭受地震重踏震暈！（${dur.toFixed(1)} 秒）`,
        `💫 STUNNED by Earthquake Slam! (${dur.toFixed(1)}s)`,
        `💫 地震スタンを受けた！（${dur.toFixed(1)}秒）`
      ),
      1.8
    );
    this.emitHud();
    return true;
  }

  private triggerEarthquakeImpact(x: number, y: number, radius: number, color: string): void {
    const accent = color || '#f59e0b';
    this.pushEffect('quake_slam', x, y, this.rng() * Math.PI * 2, radius, Math.PI * 2, 0.85, '#fb7185', accent);
    this.fx.onShockwave(x, y, Math.round(radius * 1.45), accent);
    this.fx.onShockwave(x, y, radius, '#fb7185');
    soundEngine.playEarthquakeSlam();
    this.triggerScreenFlash('#f97316', 0.16);
    // Keep camera shake very subtle (anti-dizziness) — emphasize ground fissures, rings & debris instead
    this.fx.shake.addTrauma(this.reduceEffects ? 0.05 : 0.14);
    if (!this.reduceEffects) {
      emitLegacy(this.fx.particles, x, y, '#fb923c', 26, 'spark');
      emitLegacy(this.fx.particles, x, y, '#d6c7a9', 22, 'circle');
      emitLegacy(this.fx.particles, x, y, '#fde047', 16, 'star');
    }
  }

  // ==================== DESTRUCTIBLE PROPS & MERCHANT SHRINE ====================

  private spawnMerchantShrine(): void {
    const a = this.rng() * Math.PI * 2;
    this.merchantShrine = {
      x: this.playerX + Math.cos(a) * MERCHANT_SHRINE_DIST,
      y: this.playerY + Math.sin(a) * MERCHANT_SHRINE_DIST,
      radius: MERCHANT_SHRINE_RADIUS,
      playerInside: false,
    };
    this.merchantRelocateTimer = MERCHANT_RELOCATE_SEC;
  }

  private updateMerchantShrine(dt: number): void {
    if (!this.merchantShrine) {
      this.spawnMerchantShrine();
      return;
    }
    const dx = this.playerX - this.merchantShrine.x;
    const dy = this.playerY - this.merchantShrine.y;
    const dist2 = dx * dx + dy * dy;
    const wasInside = this.merchantShrine.playerInside;
    this.merchantShrine.playerInside = dist2 <= this.merchantShrine.radius * this.merchantShrine.radius;
    if (wasInside !== this.merchantShrine.playerInside) {
      this.emitHud();
    }

    this.merchantRelocateTimer -= dt;
    if (this.merchantRelocateTimer <= 0) {
      this.merchantRelocateTimer = MERCHANT_RELOCATE_SEC;
      if (dist2 > MERCHANT_RELOCATE_DIST * MERCHANT_RELOCATE_DIST) {
        const a = this.rng() * Math.PI * 2;
        this.merchantShrine.x = this.playerX + Math.cos(a) * MERCHANT_SHRINE_DIST;
        this.merchantShrine.y = this.playerY + Math.sin(a) * MERCHANT_SHRINE_DIST;
        this.merchantShrine.playerInside = false;
      }
    }
  }

  private seedInitialProps(): void {
    this.props.length = 0;
    for (let i = 0; i < PROP_INITIAL_COUNT; i++) {
      this.spawnPropInRing(350, 920);
    }
    this.propSpawnTimer = PROP_SPAWN_CD_MIN + this.rng() * (PROP_SPAWN_CD_MAX - PROP_SPAWN_CD_MIN);
  }

  private spawnPropInRing(minDist: number, maxDist: number): void {
    for (let attempt = 0; attempt < 5; attempt++) {
      const a = this.rng() * Math.PI * 2;
      const d = minDist + this.rng() * (maxDist - minDist);
      const x = this.playerX + Math.cos(a) * d;
      const y = this.playerY + Math.sin(a) * d;
      let tooClose = false;
      for (let i = 0; i < this.props.length; i++) {
        const dx = this.props[i].x - x;
        const dy = this.props[i].y - y;
        if (dx * dx + dy * dy < 95 * 95) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      const kind = PROP_KINDS[Math.floor(this.rng() * PROP_KINDS.length)];
      const spec = PROP_SPECS[kind];
      // Skip spawning destructible props inside solid 3D landmark footprints
      if (resolveLandmarkCollision(x, y, spec.radius + 12, this.merchantShrine, this.landmarkHit)) {
        continue;
      }
      const hp = Math.max(10, Math.round(spec.hp * (1 + (this.rampNow.hpMul - 1) * 0.25)));
      this.props.push({
        id: this.nextEntityId++,
        kind,
        x,
        y,
        radius: spec.radius,
        hp,
        maxHp: hp,
        hitFlash: 0,
        swayPhase: this.rng() * Math.PI * 2,
        color: spec.color,
        accentColor: spec.accentColor,
      });
      return;
    }
  }

  private updateProps(dt: number): void {
    const cullD2 = PROP_CULL_DIST * PROP_CULL_DIST;
    const list = this.props;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const pr = list[i];
      if (pr.hp <= 0) continue;
      if (pr.hitFlash > 0) pr.hitFlash = Math.max(0, pr.hitFlash - dt);
      const dx = pr.x - this.playerX;
      const dy = pr.y - this.playerY;
      if (dx * dx + dy * dy > cullD2) continue;
      list[w++] = pr;
    }
    list.length = w;

    this.propSpawnTimer -= dt;
    if (this.propSpawnTimer <= 0) {
      if (list.length < PROP_TARGET_COUNT) {
        this.spawnPropInRing(380, 960);
      }
      this.propSpawnTimer = PROP_SPAWN_CD_MIN + this.rng() * (PROP_SPAWN_CD_MAX - PROP_SPAWN_CD_MIN);
    }
  }

  private damageProp(pr: DestructiblePropEntity, dmg: number): void {
    if (pr.hp <= 0) return;
    pr.hp -= dmg;
    pr.hitFlash = 0.1;
    if (this.hitFxBudget > 0 && !this.reduceEffects) {
      this.hitFxBudget--;
      emitLegacy(this.fx.particles, pr.x, pr.y, pr.accentColor, 3, 'spark');
    }
    if (pr.hp <= 0) {
      this.onPropBroken(pr);
    }
  }

  private damagePropsInCircle(cx: number, cy: number, radius: number, dmg: number): void {
    const list = this.props;
    for (let i = 0; i < list.length; i++) {
      const pr = list[i];
      if (pr.hp <= 0) continue;
      const dx = pr.x - cx;
      const dy = pr.y - cy;
      const rr = radius + pr.radius;
      if (dx * dx + dy * dy <= rr * rr) {
        this.damageProp(pr, dmg);
      }
    }
  }

  private damagePropsInArc(cx: number, cy: number, centerAngle: number, radius: number, arcSpan: number, dmg: number): void {
    const halfSpan = arcSpan * 0.5 + 0.18;
    const list = this.props;
    for (let i = 0; i < list.length; i++) {
      const pr = list[i];
      if (pr.hp <= 0) continue;
      const dx = pr.x - cx;
      const dy = pr.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius + pr.radius) continue;
      const ang = Math.atan2(dy, dx);
      if (Math.abs(normalizeAngle(ang - centerAngle)) <= halfSpan || dist < 34) {
        this.damageProp(pr, dmg);
      }
    }
  }

  private onPropBroken(pr: DestructiblePropEntity): void {
    if (!this.reduceEffects) {
      emitLegacy(this.fx.particles, pr.x, pr.y, pr.color, 10, 'star');
      emitLegacy(this.fx.particles, pr.x, pr.y, pr.accentColor, 6, 'spark');
    }
    soundEngine.playKill();

    const dropMul = this.shopBonuses.propDropMul;
    const dropChance = Math.min(1, 0.78 * dropMul);
    if (this.rng() < dropChance) {
      this.spawnPropLoot(pr.x, pr.y);
      // Gilded Satchel bonus drop chance
      if (dropMul > 1 && this.rng() < dropMul - 1) {
        this.spawnPropLoot(pr.x + (this.rng() - 0.5) * 24, pr.y + (this.rng() - 0.5) * 24);
      }
    }
  }

  private spawnPropLoot(x: number, y: number): void {
    const r = this.rng();
    const stageGoldScale = this.getStageGoldScale();
    if (r < 0.62) {
      const goldVal = Math.max(2, Math.round((5 + this.rng() * 7) * stageGoldScale));
      this.spawnPickup('gold', x, y, goldVal);
    } else if (r < 0.70) {
      this.spawnPickup('heal', x, y, 0.25);
    } else if (r < 0.84) {
      this.spawnPickup('magnet', x, y, 1);
    } else if (r < 0.93) {
      soundEngine.playChest();
      this.spawnPickup('buff_frenzy', x, y, 10);
    } else {
      soundEngine.playChest();
      this.spawnPickup('nova_bomb', x, y, 1);
    }
  }

  // ==================== STATUS EFFECTS ====================

  private applyBurn(e: EnemyEntity, duration: number, dps: number): void {
    if (e.hp <= 0) return;
    e.burnTimer = Math.max(e.burnTimer ?? 0, duration);
    e.burnDps = Math.max(e.burnDps ?? 0, dps);
  }

  private applyFreeze(e: EnemyEntity, duration: number): void {
    if (e.hp <= 0) return;
    const isBoss = Boolean(e.bossKind || e.archetype.isBoss || e.archetype.isMiniBoss);
    const dur = isBoss ? Math.min(duration, 0.7) : duration;
    e.freezeTimer = Math.max(e.freezeTimer ?? 0, dur);
  }

  private applyBleed(e: EnemyEntity, duration: number, baseDps: number): void {
    if (e.hp <= 0) return;
    e.bleedStacks = Math.min(5, (e.bleedStacks ?? 0) + 1);
    e.bleedTimer = Math.max(e.bleedTimer ?? 0, duration);
    e.bleedDps = Math.max(e.bleedDps ?? 0, baseDps);
  }

  private applyShock(e: EnemyEntity, duration: number): void {
    if (e.hp <= 0) return;
    e.shockTimer = Math.max(e.shockTimer ?? 0, duration);
  }

  // ==================== WEAPONS ====================

  private updateWeapons(dt: number, stats: EffectiveStats): void {
    let hasOrbit = false;
    let hasSanctuary = false;

    for (const slot of this.weapons) {
      const def = WEAPONS[slot.id];
      if (!def) continue;
      const spec = this.getWeaponSpec(slot);
      const isUltra = Boolean(slot.isUltra);
      const fusionRecipe =
        slot.isFusion && slot.fusionId ? FUSION_RECIPES[slot.fusionId] : undefined;

      if (def.kind === 'orbital_and_bolt' && !hasOrbit) {
        hasOrbit = true;
        this.updateTwinStarOrbitals(dt, def, spec, slot.level, stats, isUltra);
      } else if (def.kind === 'radiant_aura' && !hasSanctuary) {
        hasSanctuary = true;
        this.updateSaintessSanctuaryAura(dt, def, spec, stats, isUltra);
      }

      const cd = (this.weaponCooldowns.get(slot.id) ?? 0) - dt;
      if (cd <= 0) {
        this.fireWeapon(def, spec, slot.level, stats, isUltra, fusionRecipe);
        this.weaponCooldowns.set(slot.id, Math.max(0.14, spec.cooldown * stats.cooldownMul));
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
    spec: WeaponLevelSpec,
    level: number,
    stats: EffectiveStats,
    isUltra: boolean
  ): void {
    const count = Math.max(2, spec.count + stats.projectileBonus);
    const orbitDist = 66 * spec.area * stats.areaMul;
    const orbRadius = 11 * (0.9 + spec.area * 0.14) * (isUltra ? 1.12 : 1);
    const angularSpeed = 2.65 + level * 0.28 + (isUltra ? 1.15 : 0);
    this.orbitalAngle += angularSpeed * dt;

    if (this.orbitals.length !== count) {
      const paletteCycle = isUltra ? ['#fde047', def.color, def.accentColor] : [def.color, def.accentColor, '#FBBF24'];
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
          accentColor: isUltra ? '#fde047' : paletteCycle[(i + 1) % paletteCycle.length],
        });
      }
    }

    const orbDamage = Math.max(1, Math.round((spec.damage + stats.flatAttack) * 0.72 * this.getWeaponDamageMul(def, stats)));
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

      // Orbitals also smash destructible props
      for (let k = 0; k < this.props.length; k++) {
        const pr = this.props[k];
        if (pr.hp <= 0 || pr.hitFlash > 0) continue;
        const dx = pr.x - o.x;
        const dy = pr.y - o.y;
        const hitR = o.radius + pr.radius;
        if (dx * dx + dy * dy <= hitR * hitR) {
          this.damageProp(pr, orbDamage);
        }
      }
    }
  }

  private updateSaintessSanctuaryAura(
    dt: number,
    def: WeaponDef,
    spec: WeaponLevelSpec,
    stats: EffectiveStats,
    isUltra: boolean
  ): void {
    const auraR = 112 * spec.area * stats.areaMul;
    this.sanctuaryAura.radius = auraR;
    const out = this.scratchA;
    const n = this.hash.query(this.playerX, this.playerY, auraR, out);
    this.sanctuaryTickTimer -= dt;
    const tick = this.sanctuaryTickTimer <= 0;
    if (tick) this.sanctuaryTickTimer = isUltra ? 0.3 : 0.38;
    const tickDmg = Math.max(1, Math.round((spec.damage + stats.flatAttack) * 0.62 * this.getWeaponDamageMul(def, stats)));
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (!e || e.hp <= 0) continue;
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const hitR = auraR + e.radius;
      if (dx * dx + dy * dy <= hitR * hitR) {
        e.slowTimer = Math.max(e.slowTimer, isUltra ? 0.7 : 0.45);
        if (tick) {
          if (isUltra) this.applyBurn(e, 2.2, Math.max(6, Math.round(tickDmg * 0.55)));
          this.damageEnemy(e, tickDmg, 0, 0, isUltra ? '#fde047' : '#fbbf24');
        }
      }
    }
    if (tick) {
      this.damagePropsInCircle(this.playerX, this.playerY, auraR, tickDmg);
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
    p.bleedDps = undefined;
    p.freezeDur = undefined;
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

  private fireWeapon(
    def: WeaponDef,
    spec: WeaponLevelSpec,
    level: number,
    stats: EffectiveStats,
    isUltra = false,
    fusionRecipe?: FusionRecipeDef
  ): void {
    // Dual-ULTRA Fusion fires both primary weapon AND a bonus secondary burst from partner weaponB!
    if (fusionRecipe) {
      const partnerDef = WEAPONS[fusionRecipe.weaponB];
      if (partnerDef && partnerDef.id !== def.id) {
        const partnerBase =
          partnerDef.ultraSpec ?? partnerDef.levels[partnerDef.levels.length - 1];
        const partnerSpec: WeaponLevelSpec = {
          ...partnerBase,
          damage: Math.max(partnerBase.damage, Math.round(spec.damage * 0.72)),
          count: Math.max(2, Math.min(partnerBase.count + 2, Math.round(spec.count * 0.8))),
          area: Math.max(partnerBase.area, spec.area * 0.92),
        };
        this.fireWeapon(partnerDef, partnerSpec, 6, stats, true, undefined);
      }
    }

    const dmg = Math.max(1, Math.round((spec.damage + stats.flatAttack) * this.getWeaponDamageMul(def, stats)));
    const count = Math.max(1, spec.count + stats.projectileBonus);
    const areaScale = spec.area * stats.areaMul * (isUltra ? 1.1 : 1);
    const accent = fusionRecipe ? fusionRecipe.accentColor : isUltra ? '#fde047' : def.accentColor;

    const sfxKind: WeaponKind =
      def.kind === 'frost_nova'
        ? 'tidal_beam'
        : def.kind === 'crimson_scythe'
          ? 'arc_and_wave'
          : def.kind === 'gravity_vortex'
            ? 'meteor_rain'
            : def.kind === 'aegis_shield'
              ? 'sky_lightning'
              : def.kind;
    soundEngine.playAttack(sfxKind);

    if (def.kind === 'orbital_and_bolt') {
      const boltCount = Math.max(2, Math.ceil(count * 0.75)) + (isUltra ? 2 : 0);
      const nT = this.findNearestEnemies(boltCount, 380);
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
          8 * Math.min(1.45, 0.85 + areaScale * 0.15),
          18,
          dmg,
          spec.pierce,
          spec.duration,
          isUltra && i % 3 === 0 ? '#fde047' : i % 2 === 0 ? '#4FACFE' : '#FB7299',
          '#FBBF24',
          95
        );
        if (p && target) {
          p.homingTargetId = target.id;
          p.homingRef = target;
        }
      }
    } else if (def.kind === 'arc_and_wave') {
      const nT = this.findNearestEnemies(1, 320);
      const nearest = nT > 0 ? this.targetsOut[0] : undefined;
      const baseAngle = nearest
        ? Math.atan2(nearest.y - this.playerY, nearest.x - this.playerX)
        : this.facingX > 0
          ? 0
          : Math.PI;
      const slashRadius = 116 * areaScale;
      const arcSpan = isUltra ? 2.4 : 1.9;
      this.pushEffect('arc_slash', this.playerX, this.playerY, baseAngle, slashRadius, arcSpan, 0.26, def.color, accent);
      this.applyArcDamage(this.playerX, this.playerY, baseAngle, slashRadius, arcSpan, dmg, 190, isUltra ? '#fde047' : '#93C5FD');
      const waveCount = Math.min(isUltra ? 7 : 5, count);
      const spread = 0.24;
      for (let i = 0; i < waveCount; i++) {
        const a = baseAngle + (i - (waveCount - 1) * 0.5) * spread;
        this.pushProjectile(
          'dragon_wave',
          this.playerX + Math.cos(a) * 26,
          this.playerY + Math.sin(a) * 26,
          a,
          spec.speed,
          24 * Math.min(1.75, 0.78 + areaScale * 0.24),
          28,
          Math.round(dmg * 0.88),
          spec.pierce,
          Math.max(0.7, spec.duration),
          def.color,
          accent,
          145
        );
      }
      if (isUltra) {
        const rear = baseAngle + Math.PI;
        this.pushEffect('arc_slash', this.playerX, this.playerY, rear, slashRadius * 0.88, 1.8, 0.24, '#fde047', '#ffffff');
        this.applyArcDamage(this.playerX, this.playerY, rear, slashRadius * 0.88, 1.8, Math.round(dmg * 0.75), 170, '#fde047');
      }
    } else if (def.kind === 'radiant_aura') {
      const pulseRadius = 148 * areaScale * (isUltra ? 1.15 : 1);
      // Singleton refresh: never stack multiple overlapping sanctuary_pulse textures under the player!
      let existingPulse: EffectEntity | null = null;
      for (let k = 0; k < this.effects.length; k++) {
        if (this.effects[k].kind === 'sanctuary_pulse') {
          existingPulse = this.effects[k];
          break;
        }
      }
      if (existingPulse) {
        existingPulse.x = this.playerX;
        existingPulse.y = this.playerY;
        existingPulse.radius = pulseRadius;
        existingPulse.life = isUltra ? 0.32 : 0.38;
        existingPulse.maxLife = existingPulse.life;
        existingPulse.color = isUltra ? '#d9b56a' : '#f59e0b';
        existingPulse.accentColor = '#fef3c7';
      } else {
        this.pushEffect('sanctuary_pulse', this.playerX, this.playerY, 0, pulseRadius, Math.PI * 2, isUltra ? 0.32 : 0.38, isUltra ? '#d9b56a' : '#f59e0b', '#fef3c7');
      }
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
          e.slowTimer = Math.max(e.slowTimer, isUltra ? 1.6 : 1.1);
          if (isUltra) this.applyBurn(e, 2.8, Math.max(8, Math.round(pulseDmg * 0.35)));
          this.damageEnemy(e, pulseDmg, nx * 210, ny * 210, '#fde68a');
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, pulseRadius, pulseDmg);
    } else if (def.kind === 'tidal_beam') {
      const nT = this.findNearestEnemies(1, 350);
      const nearest = nT > 0 ? this.targetsOut[0] : undefined;
      const baseAngle = nearest
        ? Math.atan2(nearest.y - this.playerY, nearest.x - this.playerX)
        : this.facingX > 0
          ? 0
          : Math.PI;
      const tideRadius = 122 * areaScale;
      const arcSpan = isUltra ? 2.5 : 2.05;
      this.pushEffect('tidal_crescent', this.playerX, this.playerY, baseAngle, tideRadius, arcSpan, 0.3, def.color, accent);
      this.applyArcDamage(this.playerX, this.playerY, baseAngle, tideRadius, arcSpan, Math.round(dmg * 0.85), 260, '#38BDF8');
      const beamCount = Math.min(isUltra ? 7 : 5, count);
      const spread = 0.22;
      for (let i = 0; i < beamCount; i++) {
        const a = baseAngle + (i - (beamCount - 1) * 0.5) * spread;
        this.pushProjectile(
          'tidal_beam',
          this.playerX + Math.cos(a) * 20,
          this.playerY + Math.sin(a) * 20,
          a,
          spec.speed,
          15 * Math.min(1.65, 0.82 + areaScale * 0.22),
          62 * Math.min(1.55, 0.85 + areaScale * 0.18),
          dmg,
          spec.pierce,
          Math.max(0.85, spec.duration),
          def.color,
          accent,
          185
        );
      }
    } else if (def.kind === 'homing_lance') {
      const lanceCount = count + (isUltra ? 2 : 0);
      const nT = this.findPriorityEnemies(lanceCount, 440);
      const targets = this.targetsOut;
      for (let i = 0; i < lanceCount; i++) {
        const target = nT > 0 ? targets[i % nT] : undefined;
        const angle = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) + (nT < lanceCount ? (i - (lanceCount - 1) * 0.5) * 0.12 : 0)
          : (i * Math.PI * 2) / lanceCount;
        this.pushProjectile(
          'celestial_lance',
          this.playerX,
          this.playerY,
          angle,
          spec.speed,
          10 * Math.min(1.5, 0.88 + areaScale * 0.15),
          44 * Math.min(1.45, 0.9 + areaScale * 0.12),
          dmg,
          spec.pierce,
          Math.max(1.0, spec.duration),
          isUltra ? '#fde047' : def.color,
          accent,
          120
        );
      }
    } else if (def.kind === 'sky_lightning') {
      const strikeRadius = 70 * areaScale * (isUltra ? 1.15 : 1);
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
        const ef = this.pushEffect('lightning_bolt', tx, ty, 0, strikeRadius, Math.PI * 2, 0.34, isUltra ? '#fde047' : def.color, accent);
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
            this.applyShock(e, isUltra ? 4.0 : 3.0);
            this.damageEnemy(e, dmg, (dx / dist) * 130, (dy / dist) * 130, '#e9d5ff');
          }
        }
        this.damagePropsInCircle(tx, ty, strikeRadius, dmg);
        if (!this.reduceEffects) emitLegacy(this.fx.particles, tx, ty, accent, 7, 'spark');
      }
    } else if (def.kind === 'meteor_rain') {
      const nPool = this.findVisibleEnemies();
      const poolArr = this.targetsOut;
      const zoneRadius = 74 * areaScale * (isUltra ? 1.1 : 1);
      // Keep screen crisp and uncluttered (~50% fewer simultaneous meteor zones, capped at 8 active)
      const meteorCount = Math.min(isUltra ? 4 : 3, Math.max(1, spec.count + Math.floor(stats.projectileBonus * 0.35)));
      let activeZones = 0;
      for (let k = 0; k < this.effects.length; k++) {
        if (this.effects[k].kind === 'meteor_zone' || this.effects[k].kind === 'meteor_fall') {
          activeZones += 1;
        }
      }
      const allowedNew = Math.max(1, Math.min(meteorCount, 9 - activeZones));
      for (let i = 0; i < allowedNew; i++) {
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
        const ef = this.pushEffect('meteor_fall', tx, ty, 0, zoneRadius, Math.PI * 2, 0.4, def.color, accent);
        if (ef) {
          ef.startX = tx + 190;
          ef.startY = ty - 340;
          ef.targetX = tx;
          ef.targetY = ty;
          ef.damage = dmg;
          ef.zoneRadius = zoneRadius;
          ef.zoneDuration = Math.max(1.8, Math.min(3.4, spec.duration));
        }
      }
    } else if (def.kind === 'boomerang') {
      const boomCount = count + (isUltra ? 1 : 0);
      const nT = this.findNearestEnemies(boomCount, 350);
      const targets = this.targetsOut;
      for (let i = 0; i < boomCount; i++) {
        const target = nT > 0 ? targets[i % nT] : undefined;
        const angle = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) + (nT < boomCount ? (i - (boomCount - 1) * 0.5) * 0.35 : 0)
          : (i * Math.PI * 2) / boomCount + this.simTime;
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
          isUltra && i % 2 === 0 ? '#fde047' : def.color,
          accent,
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
    } else if (def.kind === 'frost_nova') {
      const novaRadius = 152 * areaScale * (isUltra ? 1.15 : 1);
      const freezeDur = 1.6 + Math.min(5, Math.max(0, level - 1)) * 0.16 + (isUltra ? 0.5 : 0);
      // Singleton refresh: never stack overlapping frost_nova / 絕對零度冰獄 / 永凍月蝕結界 / 海螺共振波 textures!
      let existingNova: EffectEntity | null = null;
      for (let k = 0; k < this.effects.length; k++) {
        if (this.effects[k].kind === 'frost_nova') {
          existingNova = this.effects[k];
          break;
        }
      }
      if (existingNova) {
        existingNova.x = this.playerX;
        existingNova.y = this.playerY;
        existingNova.radius = novaRadius;
        existingNova.life = 0.5;
        existingNova.maxLife = 0.5;
        existingNova.color = def.color;
        existingNova.accentColor = accent;
      } else {
        this.pushEffect('frost_nova', this.playerX, this.playerY, 0, novaRadius, Math.PI * 2, 0.5, def.color, accent);
      }
      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, novaRadius, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy);
        if (dist <= novaRadius + e.radius) {
          const wasFrozen = (e.freezeTimer ?? 0) > 0;
          const hitDmg = wasFrozen ? Math.round(dmg * 1.4) : dmg; // +40% shatter bonus
          const nx = dist > 0.01 ? dx / dist : 1;
          const ny = dist > 0.01 ? dy / dist : 0;
          this.damageEnemy(e, hitDmg, nx * 135, ny * 135, '#7dd3fc', wasFrozen ? { forceCrit: true } : undefined);
          this.applyFreeze(e, freezeDur);
          if (wasFrozen && this.hitFxBudget > 0 && !this.reduceEffects) {
            emitLegacy(this.fx.particles, e.x, e.y, '#e0f2fe', 5, 'star');
          }
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, novaRadius, dmg);
      // Radial crystalline frost shards
      const shardCount = Math.min(24, Math.max(4, count + (isUltra ? 4 : 0)));
      const baseOff = this.simTime * 0.7;
      for (let i = 0; i < shardCount; i++) {
        const a = baseOff + (i / shardCount) * Math.PI * 2;
        const p = this.pushProjectile(
          'frost_shard',
          this.playerX + Math.cos(a) * 16,
          this.playerY + Math.sin(a) * 16,
          a,
          spec.speed,
          9 * Math.min(1.45, 0.88 + areaScale * 0.16),
          24 * Math.min(1.4, 0.9 + areaScale * 0.14),
          Math.max(1, Math.round(dmg * 0.72)),
          spec.pierce,
          Math.max(0.75, spec.duration * 0.65),
          def.color,
          accent,
          90
        );
        if (p) {
          p.freezeDur = freezeDur;
        }
      }
      if (!this.reduceEffects) emitLegacy(this.fx.particles, this.playerX, this.playerY, '#7dd3fc', 10, 'star');
    } else if (def.kind === 'crimson_scythe') {
      const scytheCount = count + (isUltra ? 1 : 0);
      const nT = this.findNearestEnemies(scytheCount, 360);
      const targets = this.targetsOut;
      const bleedDps = Math.max(4, Math.round(dmg * 0.36));
      for (let i = 0; i < scytheCount; i++) {
        const target = nT > 0 ? targets[i % nT] : undefined;
        const baseA = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) + (nT < scytheCount ? (i - (scytheCount - 1) * 0.5) * 0.28 : 0)
          : Math.atan2(this.faceY, this.faceX) + (i - (scytheCount - 1) * 0.5) * 0.36;
        const p = this.pushProjectile(
          'crimson_scythe',
          this.playerX + Math.cos(baseA) * 18,
          this.playerY + Math.sin(baseA) * 18,
          baseA,
          spec.speed,
          25 * Math.min(1.8, 0.85 + areaScale * 0.22),
          30,
          dmg,
          spec.pierce,
          Math.max(1.4, spec.duration),
          def.color,
          accent,
          155
        );
        if (p) {
          p.spinAngle = 0;
          p.bleedDps = bleedDps;
        }
      }
    } else if (def.kind === 'gravity_vortex') {
      const nPool = this.findVisibleEnemies();
      const poolArr = this.targetsOut;
      const vortexRadius = 122 * areaScale * (isUltra ? 1.1 : 1);
      // Keep black holes crisp (~50% fewer on screen, hard cap of 3 active vortices at once)
      const MAX_ACTIVE_VORTICES = 3;
      const desiredSpawn = Math.min(isUltra ? 2 : 2, Math.max(1, spec.count));
      let activeVortices = 0;
      for (let k = 0; k < this.effects.length; k++) {
        if (this.effects[k].kind === 'gravity_vortex') activeVortices += 1;
      }
      // If cap would be exceeded, trim the oldest vortex cleanly so new ones stay fresh without clutter
      const overflow = activeVortices + desiredSpawn - MAX_ACTIVE_VORTICES;
      if (overflow > 0) {
        let trimmed = 0;
        for (let k = 0; k < this.effects.length && trimmed < overflow; k++) {
          if (this.effects[k].kind === 'gravity_vortex') {
            this.effects[k].life = Math.min(this.effects[k].life, 0.05);
            trimmed += 1;
          }
        }
      }
      for (let i = 0; i < desiredSpawn; i++) {
        let tx: number;
        let ty: number;
        if (nPool > 0) {
          // Pick a dense enemy cluster candidate from visible enemies
          const sample = poolArr[Math.floor(this.rng() * nPool)];
          tx = sample.x + (this.rng() - 0.5) * 40;
          ty = sample.y + (this.rng() - 0.5) * 40;
        } else {
          const a = this.rng() * Math.PI * 2;
          const d = 140 + this.rng() * 190;
          tx = this.playerX + Math.cos(a) * d;
          ty = this.playerY + Math.sin(a) * d;
        }
        const ef = this.pushEffect(
          'gravity_vortex',
          tx,
          ty,
          0,
          vortexRadius,
          Math.PI * 2,
          Math.max(2.2, Math.min(3.5, spec.duration)),
          def.color,
          accent
        );
        if (ef) {
          ef.damage = dmg;
          ef.tickTimer = 0.45;
        }
      }
    } else if (def.kind === 'aegis_shield') {
      // Recharge orbiting Aegis mirror shield charges up to min(3, 1 + floor(level / 2)) (4 for ULTRA)
      const maxShields = isUltra ? 4 : Math.min(3, 1 + Math.floor(level / 2));
      if (this.shieldCharges < maxShields && this.shieldRechargeTimer <= 0) {
        this.shieldCharges += 1;
        this.shieldRechargeTimer = Math.max(isUltra ? 3.2 : 4.0, 8.5 - level * 0.7);
      }
      // Fire Chain Lightning bouncing across (3 + level + ultra bonus) nearby enemies
      const maxBounces = 3 + level + (isUltra ? 3 : 0);
      const firstRange = 360 * Math.min(1.5, areaScale);
      const hopRange = 250 * Math.min(1.5, areaScale);
      const hitIds = new Set<number>();
      const points: Array<{ x: number; y: number }> = [{ x: this.playerX, y: this.playerY }];
      let curX = this.playerX;
      let curY = this.playerY;
      for (let b = 0; b < maxBounces; b++) {
        const next = this.findNearestEnemyFrom(curX, curY, b === 0 ? firstRange : hopRange, hitIds);
        if (!next) break;
        hitIds.add(next.id);
        points.push({ x: next.x, y: next.y });
        this.applyShock(next, isUltra ? 4.5 : 3.5);
        this.damageEnemy(next, dmg, 0, 0, '#fbbf24');
        if (this.hitFxBudget > 0 && !this.reduceEffects) {
          emitLegacy(this.fx.particles, next.x, next.y, '#fef08a', 4, 'spark');
        }
        curX = next.x;
        curY = next.y;
      }
      if (points.length >= 2) {
        const ef = this.pushEffect('chain_arc', this.playerX, this.playerY, 0, 0, 0, 0.28, isUltra ? '#fde047' : def.color, accent);
        if (ef) ef.points = points;
      }
      this.damagePropsInCircle(this.playerX, this.playerY, 160 * areaScale, dmg);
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
      if (!e || e.hp <= 0) continue;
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
    this.damagePropsInArc(cx, cy, centerAngle, radius, arcSpan, damage);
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

    if (
      p.kind === 'star_bolt' ||
      p.kind === 'celestial_lance' ||
      p.kind === 'prism_boomerang' ||
      p.kind === 'crimson_scythe' ||
      p.kind === 'frost_shard'
    ) {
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

    if (p.kind === 'crimson_scythe') {
      p.spinAngle = (p.spinAngle ?? 0) + 16 * dt;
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
        let hitDmg = p.damage;
        let forceCrit = false;
        if (p.kind === 'crimson_scythe') {
          // 2.2x Execute Crit against enemies below 35% HP + stacking Bleed (up to 5 stacks)
          if (e.hp / Math.max(1, e.maxHp) < 0.35) {
            hitDmg = Math.round(p.damage * 2.2);
            forceCrit = true;
          }
          this.applyBleed(e, 3.6, p.bleedDps ?? Math.max(4, Math.round(p.damage * 0.36)));
        } else if (p.kind === 'frost_shard') {
          if ((e.freezeTimer ?? 0) > 0) {
            hitDmg = Math.round(p.damage * 1.4); // +40% shatter bonus
            forceCrit = true;
          }
          this.applyFreeze(e, p.freezeDur ?? 1.7);
        }
        this.damageEnemy(
          e,
          hitDmg,
          (p.vx / spd) * p.knockback,
          (p.vy / spd) * p.knockback,
          p.accentColor,
          forceCrit ? { forceCrit: true } : undefined
        );
        if (this.hitFxBudget > 0 && !this.reduceEffects) emitLegacy(this.fx.particles, p.x, p.y, p.color, 3, 'spark');
        p.pierceLeft -= 1;
        if (p.pierceLeft <= 0 && p.kind !== 'prism_boomerang') return false;
      }
    }

    // Check projectile collisions against destructible battlefield props
    for (let k = 0; k < this.props.length; k++) {
      const pr = this.props[k];
      if (pr.hp <= 0 || p.hitSet.has(pr.id)) continue;
      const dx = pr.x - p.x;
      const dy = pr.y - p.y;
      const hitR = p.radius + pr.radius;
      if (dx * dx + dy * dy <= hitR * hitR) {
        p.hitSet.add(pr.id);
        this.damageProp(pr, p.damage);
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
            this.applyBurn(e, 3.0, Math.max(5, Math.round(impactDmg * 0.35)));
            this.damageEnemy(e, impactDmg, (dx / dist) * 165, (dy / dist) * 165, '#fef08a');
          }
        }
        this.damagePropsInCircle(tx, ty, zoneR, impactDmg);
        if (!this.reduceEffects) emitLegacy(this.fx.particles, tx, ty, '#fbbf24', 10, 'star');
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
              this.applyBurn(e, 2.8, Math.max(5, Math.round(burnDmg * 0.85)));
              this.damageEnemy(e, burnDmg, 0, 0, '#fbbf24');
            }
          }
          this.damagePropsInCircle(ef.x, ef.y, ef.radius, burnDmg);
        }
      }

      if (ef.kind === 'gravity_vortex') {
        const pullR = ef.radius * 1.25;
        const nPull = this.hash.query(ef.x, ef.y, pullR, out);
        // Gently, smoothly draw nearby non-boss enemies inward (crowd-control herding, no violent yanking)
        for (let j = 0; j < nPull; j++) {
          const e = out[j];
          if (e.hp <= 0 || e.bossKind || e.role || this.eventDirector.isWallUnit(e.id)) continue;
          const dx = ef.x - e.x;
          const dy = ef.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 22 && dist <= pullR + e.radius) {
            const distFactor = Math.min(1, Math.max(0.35, (dist - 20) / Math.max(40, pullR)));
            const basePull = e.elite ? 34 : 74;
            const pullStrength = basePull * distFactor * dt;
            const stepPull = Math.min(dist - 20, pullStrength);
            e.x += (dx / dist) * stepPull;
            e.y += (dy / dist) * stepPull;
          }
        }
        // Periodic modest void burn ticks (utility crowd-control + support damage)
        ef.tickTimer = (ef.tickTimer ?? 0.45) - dt;
        if (ef.tickTimer <= 0) {
          ef.tickTimer = 0.45;
          const baseDmg = ef.damage ?? 14;
          const tickDmg = Math.max(1, Math.round(baseDmg * 0.3));
          const burnDps = Math.max(3, Math.round(baseDmg * 0.25));
          for (let j = 0; j < nPull; j++) {
            const e = out[j];
            if (e.hp <= 0) continue;
            const dx = e.x - ef.x;
            const dy = e.y - ef.y;
            const rr = ef.radius + e.radius;
            if (dx * dx + dy * dy <= rr * rr) {
              this.applyBurn(e, 2.4, burnDps);
              this.damageEnemy(e, tickDmg, 0, 0, '#c084fc');
            }
          }
          this.damagePropsInCircle(ef.x, ef.y, ef.radius, tickDmg);
        }
        // Modest final implosion burst on expiry
        if (ef.life <= 0) {
          const implodeR = ef.radius * 1.1;
          const implodeDmg = Math.max(1, Math.round((ef.damage ?? 14) * 1.1));
          const nImp = this.hash.query(ef.x, ef.y, implodeR, out);
          for (let j = 0; j < nImp; j++) {
            const e = out[j];
            if (e.hp <= 0) continue;
            const dx = e.x - ef.x;
            const dy = e.y - ef.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist <= implodeR + e.radius) {
              this.applyBurn(e, 2.6, Math.max(4, Math.round(implodeDmg * 0.24)));
              this.damageEnemy(e, implodeDmg, (dx / dist) * 150, (dy / dist) * 150, '#e9d5ff');
            }
          }
          this.damagePropsInCircle(ef.x, ef.y, implodeR, implodeDmg);
          this.fx.spectacle.ring(ef.x, ef.y, 12, implodeR, 0.42, '#a855f7', 6, 0.85);
          if (!this.reduceEffects) emitLegacy(this.fx.particles, ef.x, ef.y, '#c084fc', 12, 'star');
          this.effectPool.release(ef);
          continue;
        }
      }

      if (ef.kind === 'ult_abyssal_singularity') {
        const pullR = 460;
        const nPull = this.hash.query(ef.x, ef.y, pullR, out);
        // Smoothly pull enemies within 460px toward the DeepSeek ultimate singularity core
        for (let j = 0; j < nPull; j++) {
          const e = out[j];
          if (e.hp <= 0 || e.role || this.eventDirector.isWallUnit(e.id)) continue;
          const dx = ef.x - e.x;
          const dy = ef.y - e.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 20 && dist <= pullR + e.radius) {
            const pullStrength = (e.bossKind ? 22 : e.elite ? 72 : 145) * dt;
            const stepPull = Math.min(dist - 18, pullStrength);
            e.x += (dx / dist) * stepPull;
            e.y += (dy / dist) * stepPull;
          }
        }
        // Periodic abyssal damage + freeze/chill ticks
        ef.tickTimer = (ef.tickTimer ?? 0.3) - dt;
        if (ef.tickTimer <= 0) {
          ef.tickTimer = 0.3;
          const baseDmg = ef.damage ?? 160;
          const tickDmg = Math.max(10, Math.round(baseDmg * 0.36));
          for (let j = 0; j < nPull; j++) {
            const e = out[j];
            if (e.hp <= 0) continue;
            const dx = e.x - ef.x;
            const dy = e.y - ef.y;
            const rr = pullR + e.radius;
            if (dx * dx + dy * dy <= rr * rr) {
              this.applyFreeze(e, 1.4);
              e.slowTimer = Math.max(e.slowTimer, 1.5);
              this.damageEnemy(e, tickDmg, 0, 0, '#38bdf8');
            }
          }
          this.damagePropsInCircle(ef.x, ef.y, pullR, tickDmg);
        }
        // Colossal implosion blast on expiry
        if (ef.life <= 0) {
          const implodeR = 460;
          const implodeDmg = Math.max(60, Math.round((ef.damage ?? 180) * 2.4));
          const nImp = this.hash.query(ef.x, ef.y, implodeR, out);
          for (let j = 0; j < nImp; j++) {
            const e = out[j];
            if (e.hp <= 0) continue;
            const dx = e.x - ef.x;
            const dy = e.y - ef.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist <= implodeR + e.radius) {
              this.applyFreeze(e, 2.2);
              this.damageEnemy(e, implodeDmg, (dx / dist) * 380, (dy / dist) * 380, '#7dd3fc', { forceCrit: true });
            }
          }
          this.damagePropsInCircle(ef.x, ef.y, implodeR, implodeDmg);
          this.fx.onShockwave(ef.x, ef.y, implodeR, '#38bdf8');
          this.fx.spectacle.ring(ef.x, ef.y, 16, implodeR, 0.65, '#38bdf8', 10, 0.9);
          this.triggerScreenFlash('#38bdf8', 0.36);
          this.addCameraShake(13);
          soundEngine.playRevive();
          if (!this.reduceEffects) {
            emitLegacy(this.fx.particles, ef.x, ef.y, '#38bdf8', 24, 'star');
            emitLegacy(this.fx.particles, ef.x, ef.y, '#e0f2fe', 16, 'spark');
          }
          this.effectPool.release(ef);
          continue;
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
      if (!Number.isFinite(e.x) || !Number.isFinite(e.y)) {
        e.despawned = true;
        e.hp = 0;
        continue;
      }
      if (!Number.isFinite(e.knockX)) e.knockX = 0;
      if (!Number.isFinite(e.knockY)) e.knockY = 0;
      if (e.orbitCd > 0) e.orbitCd -= dt;
      e.buffed = buff > 1 && !e.role && !e.bossKind;

      // Status effect timers & DoT ticks (applies to bosses and mobs alike)
      if ((e.shockTimer ?? 0) > 0) {
        e.shockTimer = Math.max(0, e.shockTimer! - dt);
      }
      if ((e.burnTimer ?? 0) > 0) {
        e.burnTimer = Math.max(0, e.burnTimer! - dt);
        e.burnTick -= dt;
        if (e.burnTick <= 0) {
          e.burnTick = 0.4;
          const burnTickDmg = Math.max(1, Math.round((e.burnDps ?? 6) * 0.4));
          this.damageEnemy(e, burnTickDmg, 0, 0, '#fb923c', { isDot: true });
          if (e.hp <= 0) continue;
        }
      }
      if ((e.bleedTimer ?? 0) > 0) {
        e.bleedTimer = Math.max(0, e.bleedTimer! - dt);
        e.bleedTick -= dt;
        if (e.bleedTick <= 0) {
          e.bleedTick = 0.4;
          const stacks = Math.max(1, e.bleedStacks ?? 1);
          const bleedTickDmg = Math.max(1, Math.round((e.bleedDps ?? 6) * stacks * 0.4));
          this.damageEnemy(e, bleedTickDmg, 0, 0, '#f43f5e', { isDot: true });
          if (e.hp <= 0) continue;
        }
        if (e.bleedTimer <= 0) e.bleedStacks = 0;
      }
      const isFrozen = (e.freezeTimer ?? 0) > 0;
      if (isFrozen) {
        e.freezeTimer = Math.max(0, e.freezeTimer! - dt);
      }

      const dx = px - e.x;
      const dy = py - e.y;
      const d2 = dx * dx + dy * dy;

      // Bosses & event objects move under their own director
      if (e.bossKind || e.role) {
        if (e.bossKind) {
          // Freeze chills bosses by 45% speed reduction
          if (e.baseSpeed > 0) {
            e.speed = isFrozen ? e.baseSpeed * 0.55 : e.baseSpeed;
          }
          const hitDist = e.radius + this.playerRadius * 0.85;
          if (e.hp > 0 && d2 <= hitDist * hitDist) {
            this.damagePlayer(e.damage, stats, {
              kind: 'boss',
              sourceX: e.x,
              sourceY: e.y,
              label: e.archetype.name,
            });
          }
        } else if (e.role !== 'treasure_runner') {
          if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
          e.knockX = 0;
          e.knockY = 0;
        }
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);

      // Monster Wall phalanx units march strictly along their sweep vector under EventDirector
      if (this.eventDirector.isWallUnit(e.id)) {
        const hitDist = e.radius + this.playerRadius * 0.85;
        if (e.hp > 0 && d2 <= hitDist * hitDist) {
          this.damagePlayer(buff > 1 ? e.damage * buff : e.damage, stats, {
            kind: 'enemy',
            sourceX: e.x,
            sourceY: e.y,
            label: e.archetype.name,
          });
        }
        continue;
      }

      // Recycle normal enemies that drift very far away
      if (d2 > despawnD2 && !e.elite) {
        e.despawned = true;
        e.hp = 0;
        continue;
      }
      const dist = Math.sqrt(d2) || 1;

      const slowMul = isFrozen ? 0 : e.slowTimer > 0 ? 0.68 : 1;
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
      if (resolveLandmarkCollision(e.x, e.y, e.radius * 0.85, this.merchantShrine, this.landmarkHit)) {
        e.x = this.landmarkHit.x;
        e.y = this.landmarkHit.y;
      }
      e.knockX *= kbDecay;
      e.knockY *= kbDecay;

      if (Math.abs(dx) > 4) {
        e.facingX = dx > 0 ? 1 : -1;
      }

      if (!isFrozen && e.archetype.firesProjectiles && dist < 560) {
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
      if (e.hp > 0 && dist <= hitDist) {
        this.damagePlayer(buff > 1 ? e.damage * buff : e.damage, stats, {
          kind: e.bossKind ? 'boss' : 'enemy',
          sourceX: e.x,
          sourceY: e.y,
          label: e.archetype.name,
        });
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
          this.damagePlayer(ep.damage, stats, {
            kind: 'projectile',
            sourceX: ep.x,
            sourceY: ep.y,
            label: ENEMY_BOLT_LABEL,
          });
          if (!this.reduceEffects) emitLegacy(this.fx.particles, ep.x, ep.y, '#fb7185', 5, 'circle');
          alive = false;
        }
      }
      if (alive) list[w++] = ep;
      else this.eprojPool.release(ep);
    }
    list.length = w;
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    knockX: number,
    knockY: number,
    color: string,
    opts?: { forceCrit?: boolean; isDot?: boolean; fromRemote?: boolean }
  ): void {
    if (enemy.hp <= 0) return;
    void color;

    let finalDmg = amount;
    // Shock amplifies all incoming damage by +25%
    if (!opts?.fromRemote && (enemy.shockTimer ?? 0) > 0) {
      finalDmg *= 1.25;
    }

    let isCrit = Boolean(opts?.forceCrit);
    if (!opts?.fromRemote && !opts?.isDot && !isCrit) {
      const critChance = this.computeStats().critChance;
      if (critChance > 0 && this.rng() < critChance) {
        isCrit = true;
        finalDmg *= 1.8 + (this.talentBonuses.critDamageBonus ?? 0);
      }
    }

    const dmg = Math.max(1, Math.round(finalDmg));
    enemy.hp -= dmg;
    if (!opts?.isDot) {
      enemy.hitFlash = 0.1;
    }

    if (!opts?.fromRemote && this.coopBridge && (enemy.bossKind || enemy.archetype.isBoss)) {
      const bossKey = enemy.bossId ?? enemy.archetype.id;
      const existing = this.coopBossDmgAccum.get(bossKey);
      if (existing) {
        existing.damage += dmg;
        existing.hp = Math.max(0, Math.round(enemy.hp));
        existing.maxHp = Math.round(enemy.maxHp);
        existing.x = Math.round(enemy.x);
        existing.y = Math.round(enemy.y);
      } else {
        this.coopBossDmgAccum.set(bossKey, {
          damage: dmg,
          hp: Math.max(0, Math.round(enemy.hp)),
          maxHp: Math.round(enemy.maxHp),
          x: Math.round(enemy.x),
          y: Math.round(enemy.y),
          name: enemy.archetype.name.en,
        });
      }
      if (enemy.hp <= 0) {
        this.flushCoopBossDamage();
      }
    }

    // Combat Overhaul: No Knockback on player attacks — enemies press forward relentlessly!
    void knockX;
    void knockY;

    const isBig = isCrit || dmg >= 45;
    if (this.dmgNumBudget > 0 || enemy.bossKind || isCrit) {
      if (this.dmgNumBudget > 0) this.dmgNumBudget--;
      this.fx.damage.spawn(enemy.x, enemy.y - enemy.radius * 0.6, dmg, {
        tier: isCrit ? 'crit' : tierForDamage(dmg),
        suffix: isCrit ? '!' : '',
        targetId: enemy.id,
      });
    }
    if (!opts?.isDot) {
      this.fx.onEnemyHit(enemy, dmg, knockX, knockY, isBig);
      if (this.hitFxBudget > 0) {
        this.hitFxBudget--;
        FxPresets.hit(this.fx.particles, enemy.x, enemy.y, enemy.archetype.color, knockX || 1, knockY);
      }
      if (this.simTime - this.lastHitSfx > 0.045) {
        this.lastHitSfx = this.simTime;
        soundEngine.playHit();
      }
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

    if (enemy.role || this.eventDirector.isWallUnit(enemy.id)) {
      this.eventDirector.onEnemyKilled(enemy, this.host);
    }

    if (enemy.xpValue > 0) {
      const xpKind: PickupKind = enemy.xpValue >= 18 ? 'xp_large' : enemy.xpValue >= 8 ? 'xp_mid' : 'xp_small';
      this.spawnPickup(xpKind, enemy.x, enemy.y, enemy.xpValue);
    }
    if (this.rng() < enemy.goldChance || enemy.bossKind || enemy.elite) {
      const scaledGold = Math.max(1, Math.round(enemy.goldValue * this.getStageGoldScale()));
      this.spawnPickup('gold', enemy.x + 12, enemy.y - 6, scaledGold);
    }

    if (!enemy.bossKind && !enemy.role) {
      const roll = this.rng();
      // Lowered healing drop rate for tighter survival tension (use [F] Dash & positioning!)
      if (roll < (enemy.elite ? 0.045 : 0.0045)) {
        this.spawnPickup('heal', enemy.x - 10, enemy.y, 0.25);
      } else if (roll < (enemy.elite ? 0.085 : 0.008)) {
        this.spawnPickup('magnet', enemy.x + 10, enemy.y, 1);
      }
    }
    const lsChance = this.talentBonuses.lifestealChanceBonus ?? 0;
    if (lsChance > 0 && this.hp > 0 && this.hp < this.maxHp && this.rng() < lsChance) {
      const healAmt = Math.max(1, Math.round(this.maxHp * 0.02));
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
    }
    // Boss rewards / stage clear are handled in onBossDefeated (after reap).
  }

  private damagePlayer(rawDamage: number, stats: EffectiveStats, source?: DamageSourceMeta): void {
    if (this.invulnTimer > 0 || this.ended || this.stress || this.localDowned) return;

    // Aegis Mirrors shield charge absorbs incoming hit with golden reflect shockwave + brief i-frame
    if (this.shieldCharges > 0) {
      this.shieldCharges -= 1;
      this.invulnTimer = 0.85;
      this.hitFlashTimer = 0.1;
      const aegisSlot = this.weapons.find((w) => w.id === 'aegis_mirrors');
      const aegisDef = WEAPONS.aegis_mirrors;
      const aegisLv = aegisSlot ? aegisSlot.level : 1;
      const aegisSpec = aegisSlot
        ? this.getWeaponSpec(aegisSlot)
        : aegisDef.levels[Math.min(aegisDef.levels.length - 1, aegisLv - 1)];
      const reflectR = 175 * stats.areaMul;
      const reflectDmg = Math.max(
        15,
        Math.round((aegisSpec.damage + stats.flatAttack) * 1.65 * this.getWeaponDamageMul(aegisDef, stats))
      );
      this.shieldRechargeTimer = Math.max(this.shieldRechargeTimer, Math.max(4.0, 8.5 - aegisLv * 0.7));

      this.pushEffect('shield_reflect', this.playerX, this.playerY, 0, reflectR, Math.PI * 2, 0.36, '#fbbf24', '#ffffff');
      this.addCameraShake(5);
      this.triggerScreenFlash('#fde68a', 0.18);
      soundEngine.playAttack('sky_lightning');

      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, reflectR, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= reflectR + e.radius) {
          this.applyShock(e, 3.0);
          this.damageEnemy(e, reflectDmg, (dx / dist) * 320, (dy / dist) * 320, '#fbbf24');
        }
      }
      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= 140 * 140) ep.life = 0;
      }
      if (!this.reduceEffects) emitLegacy(this.fx.particles, this.playerX, this.playerY, '#fde047', 12, 'star');
      return;
    }

    const dmg = Math.max(1, Math.round(rawDamage - stats.armor));
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlashTimer = 0.16;
    this.invulnTimer = 0.48;

    const srcX = source && Number.isFinite(source.sourceX) ? source.sourceX : this.playerX;
    const srcY = source && Number.isFinite(source.sourceY) ? source.sourceY : this.playerY - 1;
    const sdx = srcX - this.playerX;
    const sdy = srcY - this.playerY;
    const angle = sdx * sdx + sdy * sdy > 0.0001 ? Math.atan2(sdy, sdx) : -Math.PI / 2;
    const origin: DamageOriginInfo = {
      seq: ++this.damageOriginSeq,
      kind: source?.kind ?? 'enemy',
      amount: dmg,
      sourceX: Math.round(srcX * 10) / 10,
      sourceY: Math.round(srcY * 10) / 10,
      angle,
      label: source?.label ?? UNKNOWN_DAMAGE_LABEL,
      atSec: Math.round(this.elapsedSec * 100) / 100,
    };
    this.lastDamageOrigin = origin;
    this.damageOriginTimer = 1.65;
    this.damageIndicatorAngle = angle;
    this.damageIndicatorTimer = 0.65;

    const invZoom = 1 / Math.max(0.5, this.cameraZoom);
    const halfW = this.width * 0.5 * invZoom + 32;
    const halfH = this.height * 0.5 * invZoom + 32;
    const visibleOnScreen =
      Math.abs(srcX - this.cameraX) <= halfW && Math.abs(srcY - this.cameraY) <= halfH;
    this.damageAuditLog.push({
      ...origin,
      playerX: Math.round(this.playerX * 10) / 10,
      playerY: Math.round(this.playerY * 10) / 10,
      visibleOnScreen,
    });
    if (this.damageAuditLog.length > 40) {
      this.damageAuditLog.shift();
    }

    this.fx.onPlayerHurt();
    FxPresets.playerHurt(this.fx.particles, this.playerX, this.playerY);
    this.triggerScreenFlash('#f43f5e', 0.22);
    this.fx.damage.spawn(this.playerX, this.playerY - 26, dmg, { tier: 'hurt', prefix: '-' });
    soundEngine.playPlayerHurt();

    if (this.hp <= 0) {
      if (this.revivesLeft > 0) {
        this.triggerRevive(stats);
      } else if (this.hasLivingCoopTeammate()) {
        this.enterCoopDownedState();
      } else {
        this.finishRun(false);
      }
    } else {
      this.emitHud();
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
      if (!e || e.hp <= 0) continue;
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

  private spawnPickup(kind: PickupKind, x: number, y: number, value: number, _force = false): PickupEntity | null {
    const isXp = kind === 'xp_small' || kind === 'xp_mid' || kind === 'xp_large';
    if (isXp && this.pickups.length >= GEM_MERGE_THRESHOLD) {
      const dxp = x - this.playerX;
      const dyp = y - this.playerY;
      const mergeDist = OFFSCREEN_GEM_MERGE_DIST / Math.max(0.5, this.cameraZoom);
      // Only fold distant offscreen XP drops on spawn; everything in/near viewport renders with zero cap!
      if (dxp * dxp + dyp * dyp > mergeDist * mergeDist) {
        const merged = this.mergeGemInto(x, y, value, false);
        if (merged) return merged;
      }
    }
    const p = this.pickupPool.acquire();
    p.id = this.nextEntityId++;
    p.kind = kind;
    if (resolveLandmarkCollision(x, y, 14, this.merchantShrine, this.landmarkHit)) {
      p.x = this.landmarkHit.x;
      p.y = this.landmarkHit.y;
    } else {
      p.x = x;
      p.y = y;
    }
    p.value = value;
    p.bobPhase = this.rng() * Math.PI * 2;
    p.magnetized = false;
    p.life = kind === 'chest' ? 9999 : kind === 'rtx_4090ti' ? 90 : 65;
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

  /**
   * Viewport-aware offscreen XP gem consolidation:
   * Leaves every pickup in/near the player's viewport untouched & visible, while condensing
   * distant offscreen low-tier XP gems into high-value Star Crystal Mega-Gems (`xp_large`)
   * preserving 100% of total XP value for rock-solid 60FPS!
   */
  private mergeGems(): void {
    const grid = this.gemGrid;
    grid.clear();
    const inv = 1 / 180;
    const mergeDist = OFFSCREEN_GEM_MERGE_DIST / Math.max(0.5, this.cameraZoom);
    const offscreenDistSq = mergeDist * mergeDist;
    for (const p of this.pickups) {
      if (p.life <= 0 || p.magnetized) continue;
      if (p.kind !== 'xp_small' && p.kind !== 'xp_mid' && p.kind !== 'xp_large') continue;
      const dx = p.x - this.playerX;
      const dy = p.y - this.playerY;
      if (dx * dx + dy * dy <= offscreenDistSq) continue;
      const key = (Math.floor(p.x * inv) & 0xffff) * 65536 + (Math.floor(p.y * inv) & 0xffff);
      const keep = grid.get(key);
      if (!keep) {
        grid.set(key, p);
      } else {
        keep.value += p.value;
        keep.kind = keep.value >= 18 ? 'xp_large' : keep.value >= 8 ? 'xp_mid' : 'xp_small';
        p.life = 0; // released back to pickupPool in updatePickups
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
      // Magnetized pickups never expire mid-flight while streaming toward the player
      if (!p.magnetized) p.life -= dt;
      let keep = p.life > 0;
      if (keep && !this.isPaused()) {
        const dx = this.playerX - p.x;
        const dy = this.playerY - p.y;
        const dist2 = dx * dx + dy * dy;
        if (p.kind === 'chest') {
          if (dist2 < 52 * 52) {
            const dist = Math.sqrt(dist2) || 1;
            p.x += (dx / dist) * 260 * dt;
            p.y += (dy / dist) * 260 * dt;
          }
        } else {
          if (!p.magnetized && dist2 <= magnetR2) p.magnetized = true;
          if (p.magnetized) {
            const dist = Math.sqrt(dist2) || 1;
            const pullSpeed = Math.min(920, 540 + dist * 0.45);
            p.x += (dx / dist) * pullSpeed * dt;
            p.y += (dy / dist) * pullSpeed * dt;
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
        this.checkEvolutionMilestones();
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
    } else if (p.kind === 'nova_bomb') {
      const blastR = 480;
      const blastDmg = Math.round(180 * stats.mightMul * (1 + (this.rampNow.hpMul - 1) * 0.4));
      this.pushEffect('revive_nova', this.playerX, this.playerY, 0, blastR, Math.PI * 2, 0.65, '#f97316', '#fef08a');
      this.fx.onShockwave(this.playerX, this.playerY, blastR, '#fb923c');
      this.addCameraShake(11);
      this.triggerScreenFlash('#fde047', 0.35);
      soundEngine.playRevive();

      const out = this.scratchB;
      const n = this.hash.query(this.playerX, this.playerY, blastR, out);
      for (let i = 0; i < n; i++) {
        const e = out[i];
        if (e.hp <= 0) continue;
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy) || 1;
        if (dist <= blastR + e.radius) {
          this.damageEnemy(e, blastDmg, (dx / dist) * 360, (dy / dist) * 360, '#fde047');
        }
      }
      this.damagePropsInCircle(this.playerX, this.playerY, blastR, blastDmg);
      for (const ep of this.enemyProjectiles) {
        const dx = ep.x - this.playerX;
        const dy = ep.y - this.playerY;
        if (dx * dx + dy * dy <= blastR * blastR) ep.life = 0;
      }
      if (!this.reduceEffects) emitLegacy(this.fx.particles, this.playerX, this.playerY, '#fb923c', 22, 'star');
      this.showBanner(
        L('💥 新星爆破！周圍敵潮灰飛煙滅！', '💥 NOVA BOMB! Obliterating nearby swarms!', '💥 ノヴァボム！周囲の敵を一掃！'),
        2.6
      );
    } else if (p.kind === 'buff_frenzy') {
      const dur = p.value > 0 ? p.value : 10;
      this.frenzyTimer = Math.max(this.frenzyTimer, dur);
      this.statsCache = null;
      soundEngine.playLevelUp();
      this.triggerScreenFlash('#fb923c', 0.18);
      FxPresets.pickup(this.fx.particles, this.playerX, this.playerY, '#fb923c');
      this.showBanner(
        L('⚡ 狂熱加速！移速與攻速 +35%（10秒）', '⚡ FRENZY HASTE! +35% Move & Attack Speed (10s)', '⚡ 狂乱加速！移動・攻撃速度 +35%（10秒）'),
        2.6
      );
    } else if (p.kind === 'rtx_4090ti') {
      const healed = Math.max(0, Math.round(this.maxHp - this.hp));
      this.hp = this.maxHp;
      this.overclock4090Timer = 12;
      this.statsCache = null;
      soundEngine.playChest();
      soundEngine.playLevelUp();
      this.pushEffect('revive_nova', this.playerX, this.playerY, 0, 280, Math.PI * 2, 0.6, '#22c55e', '#86efac');
      this.fx.onShockwave(this.playerX, this.playerY, 280, '#22c55e');
      this.triggerScreenFlash('#22c55e', 0.24);
      if (!this.reduceEffects) {
        FxPresets.pickup(this.fx.particles, this.playerX, this.playerY, '#22c55e');
        emitLegacy(this.fx.particles, this.playerX, this.playerY, '#4ade80', 18, 'star');
      }
      this.fx.damage.spawn(this.playerX, this.playerY - 28, healed || Math.round(this.maxHp), {
        tier: 'heal',
        prefix: '+',
        suffix: ' FULL HP',
        scale: 1.25,
      });
      this.showBanner(
        {
          'zh-TW': '🟢⚡ RTX 4090Ti 超頻啟動！滿血回復 ＋ 12秒全屬性暴增！',
          en: '🟢⚡ RTX 4090Ti OVERCLOCK! Full HP + 12s Mega Boost!',
          ja: '🟢⚡ RTX 4090Ti オーバークロック！HP全回復＋12秒超強化！',
        },
        3.2
      );
      this.emitHud();
    } else if (p.kind === 'chest') {
      this.openChest(p.chestId ?? 'common', p.x, p.y);
    }
  }

  private magnetizeAll(): void {
    for (const other of this.pickups) {
      if (
        other.kind === 'xp_small' ||
        other.kind === 'xp_mid' ||
        other.kind === 'xp_large' ||
        other.kind === 'gold'
      ) {
        other.magnetized = true;
      }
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

  private openChest(
    chestId: RewardChestId,
    x: number,
    y: number,
    debugOpts?: { forceGear?: boolean; forceExtraSlot?: boolean }
  ): void {
    const def = this.content.chests.get(chestId) ?? this.content.chests.get('common');
    if (!def) return;
    this.chestsOpened += 1;
    const stats = this.computeStats();

    // Independent low-probability extra_slot check on EVERY chest open (both 80% gear & 20% skill chests)
    const extraSlotTriggered = this.rollIndependentExtraSlot(def.tier, debugOpts?.forceExtraSlot);
    if (extraSlotTriggered) {
      this.showBanner(
        L(
          `➕ 稀有彩蛋！擴充欄位 +1（武器欄 ${this.weaponSlots}/${MAX_SLOTS} · 被動欄 ${this.passiveSlots}/${MAX_SLOTS}）`,
          `➕ Rare Bonus! Extra Slot +1 (Weapons ${this.weaponSlots}/${MAX_SLOTS} · Passives ${this.passiveSlots}/${MAX_SLOTS})`,
          `➕ レアボーナス！装備枠 +1（武器枠 ${this.weaponSlots}/${MAX_SLOTS}・パッシブ枠 ${this.passiveSlots}/${MAX_SLOTS}）`
        ),
        3.8
      );
    }

    // Boss chests AND Reward chests: ~80% Temporary Battlefield Gear (6-tier rarity weighted by Luck), ~20% Direct Skill Upgrades/Evolutions
    const isGearRoll =
      debugOpts?.forceGear !== undefined ? debugOpts.forceGear : this.rng() < 0.8;
    if (this.callbacks.onBossLootOffer && !this.stress && isGearRoll) {
      const isBossChest = chestId.startsWith('chest_boss_') || def.id.startsWith('chest_boss_');
      const bonusGold = Math.round(
        (isBossChest ? 45 + this.stage.index * 15 : 28 + this.stage.index * 12) * 0.48 * stats.goldGainMul
      );
      const sourceName = isBossChest ? this.lastDefeatedBossName ?? def.name : def.name;
      const offer = rollBossLootOffer(
        def.tier,
        this.rng,
        this.equippedGear,
        sourceName,
        this.getGearRarityLuckBonus(),
        bonusGold,
        `gear_${this.gearUidSeq++}`
      );
      if (extraSlotTriggered) {
        offer.extraSlotGranted = {
          weaponSlots: this.weaponSlots,
          passiveSlots: this.passiveSlots,
        };
      }
      const flashColor = offer.gear?.color || def.color;
      this.pendingBossLoot = offer;
      soundEngine.playChest();
      if (extraSlotTriggered) soundEngine.playLevelUp();
      this.triggerScreenFlash(flashColor, 0.35);
      this.addCameraShake(6);
      this.pushEffect('chest_burst', this.playerX, this.playerY, 0, 210, Math.PI * 2, 0.55, flashColor, '#fbbf24');
      this.fx.onChestOpen(x, y, def.tier);
      this.clearInputs();
      this.callbacks.onBossLootOffer(this.pendingBossLoot);
      this.emitHud();
      return;
    }

    const items: ChestRewardItem[] = [];
    const prevMaxHp = this.maxHp;

    if (extraSlotTriggered) {
      const slotMeta = REWARD_META.extra_slot;
      items.push({
        kind: 'extra_slot',
        icon: slotMeta?.icon ?? '➕',
        title: L('稀有附贈：擴充欄位 +1', 'Rare Bonus: Extra Slot +1', 'レア追加：枠拡張 +1'),
        desc: L(
          `武器欄 ${this.weaponSlots}/${MAX_SLOTS} · 被動欄 ${this.passiveSlots}/${MAX_SLOTS}`,
          `Weapon slots ${this.weaponSlots}/${MAX_SLOTS} · Passive slots ${this.passiveSlots}/${MAX_SLOTS}`,
          `武器枠 ${this.weaponSlots}/${MAX_SLOTS}・パッシブ枠 ${this.passiveSlots}/${MAX_SLOTS}`
        ),
        color: slotMeta?.color ?? '#c084fc',
      });
    }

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
            const g = Math.max(10, Math.round(150 * r.amount * this.getStageGoldScale() * stats.goldGainMul));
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
          const g = Math.max(5, Math.round(r.amount * this.getStageGoldScale() * stats.goldGainMul));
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
    const m = this.reduceEffects ? mag * 0.35 : mag;
    if (m < 4) return;
    this.fx.shake.addTrauma(Math.min(0.75, m / 22));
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
      if (!e || e.hp <= 0) continue;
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
      if (!e || e.hp <= 0) continue;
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

  /** Live enemies within a true circular combat radius around the player (breaks rectangular viewport bias). */
  private findVisibleEnemies(): number {
    const invZoom = 1 / Math.max(0.5, this.cameraZoom);
    const radius = Math.min(540, Math.max(320, Math.hypot(this.width * 0.5 * invZoom, this.height * 0.5 * invZoom) * 0.85));
    const r2 = radius * radius;
    const out = this.scratchB;
    const n = this.hash.query(this.playerX, this.playerY, radius, out);
    const res = this.targetsOut;
    let k = 0;
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (!e || e.hp <= 0) continue;
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      if (dx * dx + dy * dy <= r2) res[k++] = e;
    }
    return k;
  }

  // ==================== HUD & RUN END ====================

  private emitHud(): void {
    const bosses = this.bossDirector.refreshHud();
    if (this.perfEnabled) this.refreshPerfStats();
    const ts = this.timerState;
    const first = bosses[0];
    const activeBuffs: Array<{ id: string; icon: string; remainingSec: number; color: string }> = [];
    if (this.overclock4090Timer > 0) {
      activeBuffs.push({ id: 'overclock_4090', icon: '🟢⚡', remainingSec: this.overclock4090Timer, color: '#22c55e' });
    }
    if (this.overdriveTimer > 0) {
      activeBuffs.push({ id: 'overdrive', icon: '✦⚡', remainingSec: this.overdriveTimer, color: '#FBBF24' });
    }
    if (this.frenzyTimer > 0) {
      activeBuffs.push({ id: 'frenzy', icon: '⚡', remainingSec: this.frenzyTimer, color: '#fb923c' });
    }
    if (this.shieldCharges > 0) {
      activeBuffs.push({ id: 'aegis', icon: `◈×${this.shieldCharges}`, remainingSec: 0, color: '#fbbf24' });
    }
    if (this.magnetBoostTimer > 0) {
      activeBuffs.push({ id: 'magnet', icon: '🧲', remainingSec: this.magnetBoostTimer, color: '#38bdf8' });
    }
    if (this.shopBonuses.enemyDensityMul > 1) {
      activeBuffs.push({ id: 'blood_oath', icon: '🩸', remainingSec: 0, color: '#dc2626' });
    }

    const ult = this.character.ultimate;
    const ultCdRed = clamp(this.talentBonuses.ultimateCdRed ?? 0, 0, 0.5);
    const ultimateHud: UltimateHudState | null = ult
      ? {
          id: ult.id,
          name: ult.name,
          icon: ult.icon,
          color: ult.color,
          accentColor: ult.accentColor,
          cooldownSec: Math.max(4, ult.cooldownSec * (1 - ultCdRed)),
          remainingSec: this.ultimateCd,
          ready: this.ultimateCd <= 0,
          triggerSeq: this.ultimateTriggerSeq,
        }
      : null;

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
      bgmTrack: bgmEngine.getCurrentTrack(),
      activeBuffs,
      ultimate: ultimateHud,
      dash: {
        cooldownSec: this.getDashCooldownSec(),
        remainingSec: this.dashCd,
        ready: this.dashCd <= 0 && this.dashTimer <= 0,
        active: this.dashTimer > 0,
        distancePx: this.getDashDistancePx(),
      },
      merchantNearby: this.isPlayerNearMerchant(),
      battlefieldShopAvailable: true,
      gameSpeed: this.speedMultiplier,
      unlockedSpeeds: [...this.unlockedSpeeds],
      lastDamageOrigin: this.damageOriginTimer > 0 && this.lastDamageOrigin ? { ...this.lastDamageOrigin } : null,
      equippedGearCount: Object.keys(this.equippedGear).length,
      evolutionStage: this.evolutionStage,
      evolutionTalents: this.evolutionTalents.map((t) => ({ ...t })),
      coop: this.buildCoopHudState(),
    });
  }

  private finishRun(victory: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.clearInputs();
    this.telegraphs.clear();
    bgmEngine.stop();

    if (victory) {
      soundEngine.playVictory();
    } else {
      soundEngine.playDefeat();
    }

    const isEndless = this.mode === 'endless';
    const clearBonusBase = Math.round(
      (this.content.campaign.clearGoldBonus ?? this.stage.clearGoldBonus) * 0.48
    );
    const stageClearBonus = victory && !isEndless ? clearBonusBase : 0;
    const totalGoldEarned = this.goldCollected + stageClearBonus + this.milestoneBonus;

    const claimedFirstClearKeys = this.save.gacha?.claimedFirstClearKeyStages ?? [];
    const firstClearKeyReward =
      victory && !isEndless && !claimedFirstClearKeys.includes(this.stage.id);
    const keysEarned = firstClearKeyReward ? GACHA_FIRST_CLEAR_KEYS : 0;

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
      keysEarned,
      firstClearKeyReward,
      weapons: this.weapons.map((w) => ({ ...w })),
      passives: this.passives.map((p) => ({ ...p })),
    });
  }

  // ==================== CO-OP MULTIPLAYER SYNC ====================

  private initCoop(bridge: CoopEngineBridge): void {
    this.coopBridge = bridge;
    this.syncCoopSeats(bridge.getRoom());

    this.coopUnsubs.push(
      bridge.onRoomUpdate((room) => {
        if (this.destroyed) return;
        this.syncCoopSeats(room);
        this.emitHud();
      }),
      bridge.onRemotePos((ev) => {
        if (this.destroyed || this.ended) return;
        this.handleRemotePos(ev);
      }),
      bridge.onRemoteSkill((ev) => {
        if (this.destroyed || this.ended) return;
        this.handleRemoteSkill(ev);
      }),
      bridge.onRemoteBossHp((ev) => {
        if (this.destroyed || this.ended) return;
        this.handleRemoteBossHp(ev);
      }),
      bridge.onRemoteRevive((ev) => {
        if (this.destroyed || this.ended) return;
        this.handleRemoteRevive(ev);
      }),
    );
  }

  private teardownCoop(): void {
    for (const unsub of this.coopUnsubs) {
      try {
        unsub();
      } catch {
        // ignore
      }
    }
    this.coopUnsubs.length = 0;
    this.remotePlayers.clear();
    this.remoteRenderList.length = 0;
    this.remoteSpriteCache.clear();
    this.coopBossDmgAccum.clear();
    this.coopBridge = null;
  }

  private ensureRemoteSprite(characterId: string): { img: HTMLImageElement; loaded: boolean } {
    const cached = this.remoteSpriteCache.get(characterId);
    if (cached) return cached;
    const def = getCharacterById(characterId);
    const img = new Image();
    img.decoding = 'async';
    const entry = { img, loaded: false };
    img.onload = () => {
      entry.loaded = true;
      for (const rp of this.remotePlayers.values()) {
        if (rp.characterId === characterId) {
          rp.sprite = img;
          rp.spriteLoaded = true;
        }
      }
    };
    img.src = `${import.meta.env.BASE_URL}${def.sprites.chibi}`;
    this.remoteSpriteCache.set(characterId, entry);
    return entry;
  }

  private syncCoopSeats(room: CoopRoomState | null): void {
    if (!room) {
      for (const rp of this.remotePlayers.values()) {
        rp.connected = false;
      }
      return;
    }
    const localId = this.coopBridge?.getSocketId() ?? null;
    const activeIds = new Set<string>();
    for (const seat of room.seats) {
      if (!seat.socketId || seat.socketId === localId || seat.isBot) continue;
      activeIds.add(seat.socketId);
      const charDef = getCharacterById(seat.characterId);
      const spEntry = this.ensureRemoteSprite(charDef.id);
      const existing = this.remotePlayers.get(seat.socketId);
      if (existing) {
        existing.seatIndex = seat.seatIndex;
        existing.name = seat.name;
        existing.characterId = charDef.id;
        existing.character = charDef;
        existing.connected = seat.connected;
        existing.sprite = spEntry.img;
        existing.spriteLoaded = spEntry.loaded;
      } else {
        const spawnAngle = ((seat.seatIndex + 1) * Math.PI * 2) / 4;
        const sx = this.playerX + Math.cos(spawnAngle) * 72;
        const sy = this.playerY + Math.sin(spawnAngle) * 72;
        this.remotePlayers.set(seat.socketId, {
          socketId: seat.socketId,
          seatIndex: seat.seatIndex,
          name: seat.name,
          characterId: charDef.id,
          x: sx,
          y: sy,
          targetX: sx,
          targetY: sy,
          vx: 0,
          vy: 0,
          facingX: 1,
          faceX: 0,
          faceY: 1,
          hp: charDef.stats.maxHp,
          maxHp: charDef.stats.maxHp,
          walkPhase: 0,
          downed: false,
          reviveProgress: 0,
          connected: seat.connected,
          character: charDef,
          sprite: spEntry.img,
          spriteLoaded: spEntry.loaded,
          hasPos: false,
          lastUpdateMs: performance.now(),
        });
      }
    }
    for (const [id, rp] of this.remotePlayers) {
      if (!activeIds.has(id)) {
        rp.connected = false;
        this.remotePlayers.delete(id);
      }
    }
  }

  private handleRemotePos(ev: CoopRemotePosEvent): void {
    let rp = this.remotePlayers.get(ev.from);
    if (!rp) {
      const room = this.coopBridge?.getRoom();
      const seat = room?.seats.find((s) => s.socketId === ev.from);
      const charDef = getCharacterById(seat?.characterId ?? 'gemini');
      const spEntry = this.ensureRemoteSprite(charDef.id);
      rp = {
        socketId: ev.from,
        seatIndex: seat?.seatIndex ?? this.remotePlayers.size + 1,
        name: seat?.name ?? 'Ally',
        characterId: charDef.id,
        x: ev.x,
        y: ev.y,
        targetX: ev.x,
        targetY: ev.y,
        vx: ev.vx,
        vy: ev.vy,
        facingX: ev.facing < 0 ? -1 : 1,
        faceX: 0,
        faceY: 1,
        hp: Math.max(0, ev.hp),
        maxHp: Math.max(charDef.stats.maxHp, ev.hp),
        walkPhase: 0,
        downed: ev.hp <= 0,
        reviveProgress: 0,
        connected: true,
        character: charDef,
        sprite: spEntry.img,
        spriteLoaded: spEntry.loaded,
        hasPos: true,
        lastUpdateMs: performance.now(),
      };
      this.remotePlayers.set(ev.from, rp);
      return;
    }

    if (!rp.hasPos || Math.hypot(ev.x - rp.x, ev.y - rp.y) > 900) {
      rp.x = ev.x;
      rp.y = ev.y;
      rp.hasPos = true;
    }
    rp.targetX = ev.x;
    rp.targetY = ev.y;
    rp.vx = ev.vx;
    rp.vy = ev.vy;
    if (ev.facing !== 0) rp.facingX = ev.facing < 0 ? -1 : 1;
    const sp = Math.hypot(ev.vx, ev.vy);
    if (sp > 6) {
      rp.faceX = ev.vx / sp;
      rp.faceY = ev.vy / sp;
    }
    rp.hp = Math.max(0, ev.hp);
    if (ev.hp > rp.maxHp) rp.maxHp = ev.hp;
    if (ev.hp > 0 && rp.downed) {
      rp.downed = false;
      rp.reviveProgress = 0;
    } else if (ev.hp <= 0) {
      rp.downed = true;
    }
    rp.connected = true;
    rp.lastUpdateMs = performance.now();
  }

  private handleRemoteSkill(ev: CoopRemoteSkillEvent): void {
    const { x, y, color, characterId, kind } = ev.payload;
    const mate = this.remotePlayers.get(ev.from);
    const charDef = getCharacterById(characterId || mate?.characterId || 'gemini');
    const fxColor = color || charDef.palette.glow || '#67e8f9';
    const radius = kind === 'ultimate' ? 380 : 210;

    this.pushEffect(
      kind === 'ultimate' ? 'ult_supernova' : 'revive_nova',
      x,
      y,
      0,
      radius,
      Math.PI * 2,
      kind === 'ultimate' ? 0.9 : 0.55,
      fxColor,
      '#ffffff',
    );
    this.fx.onShockwave(x, y, radius, fxColor);
    if (!this.reduceEffects) {
      emitLegacy(this.fx.particles, x, y, fxColor, kind === 'ultimate' ? 20 : 10, 'star');
      emitLegacy(this.fx.particles, x, y, '#ffffff', kind === 'ultimate' ? 12 : 6, 'spark');
    }
    if (kind === 'ultimate') {
      const mateName = mate?.name ?? charDef.name.en;
      this.addCameraShake(5);
      this.showBanner(
        L(
          `✦ 隊友 ${mateName} 施放必殺技！`,
          `✦ ${mateName} unleashed Ultimate!`,
          `✦ 仲間 ${mateName} が必殺技を発動！`,
        ),
        2.2,
      );
    }
  }

  private handleRemoteBossHp(ev: CoopRemoteBossHpEvent): void {
    const { bossId, damage } = ev.payload;
    if (!(damage > 0)) return;

    let target: SimEnemy | null = null;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.hp <= 0 || (!e.bossKind && !e.archetype.isBoss)) continue;
      const key = e.bossId ?? e.archetype.id;
      if (bossId && key === bossId) {
        target = e;
        break;
      }
      if (!target) target = e;
    }
    if (!target) return;

    const dmg = Math.max(1, Math.round(damage));
    this.damageEnemy(target, dmg, 0, 0, '#67e8f9', { fromRemote: true, isDot: true });
    this.fx.damage.spawn(
      target.x + (this.rng() - 0.5) * 34,
      target.y - target.radius * 0.85,
      dmg,
      { tier: 'normal', prefix: '✦' },
    );
  }

  private handleRemoteRevive(ev: CoopRemoteReviveEvent): void {
    const localId = this.coopBridge?.getSocketId();
    const { kind, targetSocketId, progress } = ev.payload;

    if (targetSocketId && targetSocketId === localId) {
      if (kind === 'revived' && this.localDowned) {
        this.completeCoopRevive(this.computeStats(), true);
      } else if (kind === 'revive_progress' && this.localDowned) {
        this.localReviveProgress = Math.max(this.localReviveProgress, clamp(progress, 0, 1));
        if (this.localReviveProgress >= 1) {
          this.completeCoopRevive(this.computeStats(), true);
        }
      }
      return;
    }

    const mate = this.remotePlayers.get(targetSocketId) ?? this.remotePlayers.get(ev.from);
    if (!mate) return;
    if (kind === 'down') {
      mate.downed = true;
      mate.hp = 0;
      mate.reviveProgress = 0;
      this.showBanner(
        L(
          `✚ 隊友 ${mate.name} 倒下！靠近可快速救援`,
          `✚ ${mate.name} is down! Approach to revive fast`,
          `✚ 仲間 ${mate.name} がダウン！近づいて即時蘇生`,
        ),
        2.8,
      );
    } else if (kind === 'revive_progress') {
      mate.downed = true;
      mate.reviveProgress = Math.max(mate.reviveProgress, clamp(progress, 0, 1));
    } else if (kind === 'revived') {
      mate.downed = false;
      mate.hp = Math.max(1, Math.round(mate.maxHp * 0.65));
      mate.reviveProgress = 0;
      this.fx.onShockwave(mate.x, mate.y, 240, '#34d399');
      this.showBanner(
        L(
          `✦ 隊友 ${mate.name} 重返戰線！`,
          `✦ ${mate.name} is back in the fight!`,
          `✦ 仲間 ${mate.name} が戦線復帰！`,
        ),
        2.2,
      );
    }
  }

  private hasLivingCoopTeammate(): boolean {
    if (!this.coopBridge) return false;
    for (const rp of this.remotePlayers.values()) {
      if (rp.connected && !rp.downed && rp.hp > 0) return true;
    }
    return false;
  }

  private enterCoopDownedState(): void {
    this.localDowned = true;
    this.localDownedRemainSec = COOP_DOWNED_REVIVE_SEC;
    this.localReviveProgress = 0;
    this.localAllDownGrace = 0;
    this.hp = 0;
    this.clearInputs();
    const localId = this.coopBridge?.getSocketId() ?? '';
    this.coopBridge?.emitRevive({
      kind: 'down',
      targetSocketId: localId,
      x: Math.round(this.playerX),
      y: Math.round(this.playerY),
      progress: 0,
    });
    this.showBanner(
      L(
        '✚ 你已倒下！等待自動復甦或隊友靠近救援',
        '✚ You are downed! Auto-reviving or wait for an ally',
        '✚ ダウン状態！自動復帰か仲間の救援を待とう',
      ),
      3.5,
    );
    this.emitHud();
  }

  private completeCoopRevive(stats: EffectiveStats, byAlly = false): void {
    this.localDowned = false;
    this.localDownedRemainSec = 0;
    this.localReviveProgress = 0;
    this.localAllDownGrace = 0;
    this.hp = Math.max(1, Math.round(this.maxHp * 0.65));
    this.invulnTimer = 2.5;
    this.addCameraShake(9);
    this.triggerScreenFlash('#6ee7b7', 0.42);
    soundEngine.playRevive();

    const novaRadius = 280;
    this.pushEffect('revive_nova', this.playerX, this.playerY, 0, novaRadius, Math.PI * 2, 0.6, '#34d399', '#ffffff');
    const novaDmg = Math.round(110 * stats.mightMul);
    const out = this.scratchB;
    const n = this.hash.query(this.playerX, this.playerY, novaRadius, out);
    for (let i = 0; i < n; i++) {
      const e = out[i];
      if (!e || e.hp <= 0) continue;
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist <= novaRadius + e.radius) {
        this.damageEnemy(e, novaDmg, (dx / dist) * 340, (dy / dist) * 340, '#6ee7b7');
      }
    }

    const localId = this.coopBridge?.getSocketId() ?? '';
    this.coopBridge?.emitRevive({
      kind: 'revived',
      targetSocketId: localId,
      x: Math.round(this.playerX),
      y: Math.round(this.playerY),
      progress: 1,
    });
    this.showBanner(
      byAlly
        ? L('✦ 隊友救援成功！生命回復 65%', '✦ Ally Revive Complete! Restored 65% HP', '✦ 仲間の蘇生完了！HP 65%回復')
        : L('✦ 星界復甦完成！生命回復 65%', '✦ Astral Recovery Complete! Restored 65% HP', '✦ 星界復帰完了！HP 65%回復'),
      2.6,
    );
    this.emitHud();
  }

  private flushCoopBossDamage(): void {
    if (!this.coopBridge || this.coopBossDmgAccum.size === 0) return;
    for (const [bossId, entry] of this.coopBossDmgAccum) {
      if (entry.damage > 0) {
        this.coopBridge.emitBossHp({
          bossId,
          damage: Math.round(entry.damage),
          hp: entry.hp,
          maxHp: entry.maxHp,
          x: entry.x,
          y: entry.y,
          name: entry.name,
        });
      }
    }
    this.coopBossDmgAccum.clear();
  }

  private updateCoop(dt: number, stats: EffectiveStats): void {
    if (!this.coopBridge) return;

    // 1. Smoothly interpolate remote teammates at 60 FPS
    const lerpAlpha = 1 - Math.exp(-14 * dt);
    let connectedCount = 0;
    let livingCount = 0;
    let allyNearbyDownedLocal = false;

    for (const rp of this.remotePlayers.values()) {
      if (!rp.connected) continue;
      connectedCount++;
      const alive = !rp.downed && rp.hp > 0;
      if (alive) livingCount++;

      // Light dead-reckoning capped to keep motion silky between 50ms packets
      const ageMs = performance.now() - rp.lastUpdateMs;
      if (ageMs < 240 && alive) {
        rp.targetX += rp.vx * dt * 0.65;
        rp.targetY += rp.vy * dt * 0.65;
      }
      const dx = rp.targetX - rp.x;
      const dy = rp.targetY - rp.y;
      rp.x += dx * lerpAlpha;
      rp.y += dy * lerpAlpha;

      const moveSpeed = Math.hypot(rp.vx, rp.vy);
      if (alive && (moveSpeed > 10 || Math.hypot(dx, dy) > 1.2)) {
        rp.walkPhase += dt * (9.5 + (Math.min(280, moveSpeed) / 200) * 3);
      }

      if (this.localDowned && alive) {
        if (Math.hypot(rp.x - this.playerX, rp.y - this.playerY) <= COOP_FAST_REVIVE_RADIUS) {
          allyNearbyDownedLocal = true;
        }
      }
    }

    // 2. Local downed state countdown / fast revive / graceful solo fallback
    if (this.localDowned) {
      if (connectedCount === 0) {
        // Everyone disconnected: never freeze — revive gracefully and continue solo
        this.completeCoopRevive(stats, false);
      } else if (livingCount === 0) {
        this.localAllDownGrace += dt;
        if (this.localAllDownGrace >= 1.5) {
          this.localDowned = false;
          this.finishRun(false);
          return;
        }
      } else {
        this.localAllDownGrace = 0;
        this.localDownedRemainSec = Math.max(0, this.localDownedRemainSec - dt);
        if (allyNearbyDownedLocal) {
          this.localReviveProgress = Math.min(1, this.localReviveProgress + dt / COOP_FAST_REVIVE_DURATION_SEC);
        }
        if (this.localDownedRemainSec <= 0 || this.localReviveProgress >= 1) {
          this.completeCoopRevive(stats, allyNearbyDownedLocal);
        }
      }
    } else if (this.hp > 0) {
      // 3. Local living player helping downed teammates within 110px
      this.coopReviveEmitAccum += dt;
      for (const rp of this.remotePlayers.values()) {
        if (!rp.connected || (!rp.downed && rp.hp > 0)) continue;
        const dist = Math.hypot(rp.x - this.playerX, rp.y - this.playerY);
        if (dist <= COOP_FAST_REVIVE_RADIUS) {
          rp.reviveProgress = Math.min(1, rp.reviveProgress + dt / COOP_FAST_REVIVE_DURATION_SEC);
          if (rp.reviveProgress >= 1) {
            rp.downed = false;
            rp.hp = Math.max(1, Math.round(rp.maxHp * 0.65));
            rp.reviveProgress = 0;
            this.fx.onShockwave(rp.x, rp.y, 240, '#34d399');
            soundEngine.playRevive();
            this.coopBridge.emitRevive({
              kind: 'revived',
              targetSocketId: rp.socketId,
              x: Math.round(rp.x),
              y: Math.round(rp.y),
              progress: 1,
            });
            this.showBanner(
              L(
                `✦ 已救起隊友 ${rp.name}！`,
                `✦ Revived ${rp.name}!`,
                `✦ 仲間 ${rp.name} を蘇生した！`,
              ),
              2.2,
            );
          } else if (this.coopReviveEmitAccum >= 0.16) {
            this.coopReviveEmitAccum = 0;
            this.coopBridge.emitRevive({
              kind: 'revive_progress',
              targetSocketId: rp.socketId,
              x: Math.round(rp.x),
              y: Math.round(rp.y),
              progress: Math.round(rp.reviveProgress * 100) / 100,
            });
          }
        }
      }
    }

    // 4. 20Hz volatile position stream
    this.coopPosAccum += dt;
    if (this.coopPosAccum >= COOP_POS_SEND_INTERVAL) {
      this.coopPosAccum = 0;
      this.coopBridge.emitPos({
        x: Math.round(this.playerX),
        y: Math.round(this.playerY),
        vx: Math.round(this.playerVx),
        vy: Math.round(this.playerVy),
        facing: this.facingX,
        hp: this.localDowned ? 0 : Math.max(0, Math.round(this.hp)),
      });
    }

    // 5. Throttled shared Raid Boss damage sync
    this.coopBossEmitAccum += dt;
    if (this.coopBossEmitAccum >= COOP_BOSS_EMIT_INTERVAL) {
      this.coopBossEmitAccum = 0;
      this.flushCoopBossDamage();
    }
  }

  private buildCoopHudState(): CoopHudState | null {
    if (!this.coopBridge) return null;
    const room = this.coopBridge.getRoom();
    if (!room) return null;
    const localId = this.coopBridge.getSocketId();
    const mates: CoopHudMate[] = [];
    for (const rp of this.remotePlayers.values()) {
      mates.push({
        socketId: rp.socketId,
        seatIndex: rp.seatIndex,
        name: rp.name,
        characterId: rp.characterId,
        hp: Math.max(0, Math.round(rp.hp)),
        maxHp: Math.max(1, Math.round(rp.maxHp)),
        downed: rp.downed || rp.hp <= 0,
        connected: rp.connected,
        isHost: room.hostId === rp.socketId,
      });
    }
    mates.sort((a, b) => a.seatIndex - b.seatIndex);
    return {
      roomCode: room.code,
      pingMs: this.coopBridge.getPingMs(),
      connected: this.coopBridge.isConnected(),
      isHost: Boolean(localId && room.hostId === localId),
      localDowned: this.localDowned,
      localDownedRemainSec: Math.ceil(this.localDownedRemainSec),
      localReviveProgress: this.localReviveProgress,
      mates,
    };
  }

  // ==================== RENDER ====================

  private render(dt = 0): void {
    const s = this.frameState;
    s.width = this.width;
    s.height = this.height;
    s.time = this.simTime;
    s.cameraX = this.cameraX;
    s.cameraY = this.cameraY;
    s.cameraZoom = this.cameraZoom;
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
    pl.evolutionStage = this.evolutionStage;
    pl.evolutionAnimTimer = this.evolutionAnimTimer;
    if (this.damageIndicatorTimer > 0) {
      this.damageIndicatorState.angle = this.damageIndicatorAngle;
      this.damageIndicatorState.alpha = Math.min(1, this.damageIndicatorTimer / 0.65);
      s.damageIndicator = this.damageIndicatorState;
    } else {
      s.damageIndicator = null;
    }
    this.sanctuaryAura.pulsePhase = this.simTime;
    s.overclockTimer = this.overclock4090Timer;
    if (this.coopBridge) {
      this.remoteRenderList.length = 0;
      for (const rp of this.remotePlayers.values()) {
        if (rp.connected) this.remoteRenderList.push(rp);
      }
      s.remotePlayers = this.remoteRenderList;
      if (this.localDowned) {
        this.localDownedRenderState.active = true;
        this.localDownedRenderState.remainSec = this.localDownedRemainSec;
        this.localDownedRenderState.reviveProgress = this.localReviveProgress;
        s.localDowned = this.localDownedRenderState;
      } else {
        s.localDowned = null;
      }
    } else {
      s.remotePlayers = undefined;
      s.localDowned = null;
    }
    if (this.pixiReady && this.pixi) {
      try {
        const ok = this.pixi.render(s, this.fx, dt);
        if (ok && !this.pixi.hasFatalError) {
          this.pixiConsecutiveErrors = 0;
          return;
        }
        throw new Error('Pixi renderer reported fatal error or context loss');
      } catch (err) {
        this.pixiConsecutiveErrors += 1;
        console.error(`[GameEngine] Pixi render error (#${this.pixiConsecutiveErrors}):`, err);
        if (this.pixiConsecutiveErrors >= 3 || this.pixi.hasFatalError) {
          console.warn('[GameEngine] Disabling Pixi renderer; falling back to Canvas2D.');
          this.pixiReady = false;
          this.canvas.style.opacity = '1';
        }
      }
    }
    try {
      renderGameFrameFx(this.ctx, s, this.fx);
    } catch (err) {
      console.error('[GameEngine] Canvas2D render error:', err);
    }
  }

  // ==================== DEBUG / VERIFICATION ====================

  private installDebugHook(): void {
    if (typeof window === 'undefined') return;
    const handle = {
      triggerEncirclementAndNova: () => {
        const encDef: GameEventDef = this.content.events.get('ev_encirclement') ?? {
          id: 'ev_encirclement',
          kind: 'encirclement',
          stages: 'all',
          name: L('異變包圍網', 'Encirclement', '包囲網'),
          description: L('敵潮形成包圍圈！', 'Enemies encircle you!', '敵が包囲網を形成！'),
          icon: '◎',
          color: '#f43f5e',
          durationSec: 18,
          weight: 1,
          params: { count: 44, radius: 360 },
        };
        this.eventDirector.start(encDef, this.host);
        this.hash.build(this.enemies);
        const bomb = this.spawnPickup('nova_bomb', this.playerX, this.playerY, 1, true);
        if (bomb) {
          this.collectPickup(bomb, this.computeStats());
          bomb.life = 0;
        }
        for (let i = 0; i < 400; i++) {
          this.fx.damage.spawn(
            this.playerX + (this.rng() - 0.5) * 420,
            this.playerY + (this.rng() - 0.5) * 320,
            80 + i,
            { tier: i % 5 === 0 ? 'crit' : 'normal' }
          );
        }
        this.emitHud();
        return { enemies: this.enemies.length, pixiReady: this.pixiReady };
      },
      triggerUltimate: () => this.triggerUltimate(),
      giveGold: (n: number) => {
        const add = Math.max(0, Math.round(Number(n) || 0));
        this.goldCollected += add;
        this.emitHud();
        return this.goldCollected;
      },
      equipWeaponForAudit: (id: WeaponId, opts?: { ultra?: boolean; fusionId?: ActiveWeaponSlot['fusionId'] }) => {
        const def = WEAPONS[id];
        if (!def) return null;
        const existing = this.weapons.find((w) => w.id === id);
        if (existing) {
          existing.level = def.maxLevel;
          existing.isUltra = Boolean(opts?.ultra || opts?.fusionId);
          existing.isFusion = Boolean(opts?.fusionId);
          existing.fusionId = opts?.fusionId;
        } else {
          this.weapons.push({
            id,
            level: def.maxLevel,
            isUltra: Boolean(opts?.ultra || opts?.fusionId),
            isFusion: Boolean(opts?.fusionId),
            fusionId: opts?.fusionId,
          });
        }
        this.weaponCooldowns.set(id, 0.05);
        this.onBuildChanged();
        this.emitHud();
        return this.weapons.map((w) => ({ ...w }));
      },
      maxBuildAndDraft: () => {
        // Max owned weapons & fill up to weaponSlots (4) at Lv 6
        for (const w of this.weapons) {
          const def = WEAPONS[w.id];
          if (def) w.level = def.maxLevel;
        }
        for (const def of WEAPON_LIST) {
          if (this.weapons.length >= this.weaponSlots) break;
          if (!this.weapons.some((w) => w.id === def.id)) {
            this.weapons.push({ id: def.id, level: def.maxLevel });
            this.weaponCooldowns.set(def.id, 0.2);
          }
        }
        // Max owned passives & fill up to passiveSlots (4), prioritizing weapon synergy passives
        for (const p of this.passives) {
          const def = PASSIVES[p.id];
          if (def) p.level = def.maxLevel;
        }
        for (const w of this.weapons) {
          if (this.passives.length >= this.passiveSlots) break;
          const syn = WEAPONS[w.id]?.synergyPassive;
          if (syn && !this.passives.some((p) => p.id === syn)) {
            this.passives.push({ id: syn, level: PASSIVES[syn].maxLevel });
          }
        }
        for (const def of PASSIVE_LIST) {
          if (this.passives.length >= this.passiveSlots) break;
          if (!this.passives.some((p) => p.id === def.id)) {
            this.passives.push({ id: def.id, level: def.maxLevel });
          }
        }
        this.onBuildChanged();
        const stats = this.computeStats();
        this.maxHp = stats.maxHp;
        this.hp = stats.maxHp;
        this.pendingDrafts = 0;
        this.awaitingUpgrade = false;
        this.triggerUpgradeDraft();
        return {
          weapons: this.weapons.map((w) => ({ ...w })),
          passives: this.passives.map((p) => ({ ...p })),
        };
      },
      moveToMerchantShrine: () => {
        if (!this.merchantShrine) this.spawnMerchantShrine();
        if (!this.merchantShrine) return null;
        this.playerX = this.merchantShrine.x;
        this.playerY = this.merchantShrine.y;
        this.cameraX = this.playerX;
        this.cameraY = this.playerY;
        this.merchantShrine.playerInside = true;
        this.world.merchantShrine = this.merchantShrine;
        this.emitHud();
        return {
          x: this.playerX,
          y: this.playerY,
          radius: this.merchantShrine.radius,
          merchantNearby: this.isPlayerNearMerchant(),
        };
      },
      moveAwayFromMerchantShrine: () => {
        if (!this.merchantShrine) this.spawnMerchantShrine();
        if (!this.merchantShrine) return null;
        this.playerX = this.merchantShrine.x + 400;
        this.playerY = this.merchantShrine.y;
        this.cameraX = this.playerX;
        this.cameraY = this.playerY;
        this.merchantShrine.playerInside = false;
        this.world.merchantShrine = this.merchantShrine;
        this.emitHud();
        return {
          x: this.playerX,
          y: this.playerY,
          merchantNearby: this.isPlayerNearMerchant(),
        };
      },
      triggerDraft: () => {
        if (this.ended) return null;
        this.pendingDrafts = 0;
        this.awaitingUpgrade = false;
        this.triggerUpgradeDraft();
        return this.getDraftState();
      },
      getDraftState: () => this.getDraftState(),
      triggerBossLoot: (tier?: ChestTier) => {
        if (this.ended) return null;
        const resolvedTier: ChestTier = tier ?? 'epic';
        const stats = this.computeStats();
        const bonusGold = Math.round((45 + this.stage.index * 15) * stats.goldGainMul);
        this.pendingBossLoot = rollBossLootOffer(
          resolvedTier,
          this.rng,
          this.equippedGear,
          this.lastDefeatedBossName,
          this.getGearRarityLuckBonus(),
          bonusGold,
          `gear_${this.gearUidSeq++}`
        );
        this.clearInputs();
        this.callbacks.onBossLootOffer?.(this.pendingBossLoot);
        this.emitHud();
        return this.pendingBossLoot;
      },
      openChest: (
        chestId: RewardChestId = 'chest_boss_epic',
        opts?: { forceGear?: boolean; forceExtraSlot?: boolean }
      ) => {
        this.openChest(chestId, this.playerX, this.playerY, opts);
        return {
          weaponSlots: this.weaponSlots,
          passiveSlots: this.passiveSlots,
          hasPendingBossLoot: Boolean(this.pendingBossLoot),
          pendingBossLoot: this.pendingBossLoot,
          awaitingChest: this.awaitingChest,
        };
      },
      addRunGold: (amount: number) => {
        this.goldCollected = Math.max(0, this.goldCollected + Math.round(amount));
        this.emitHud();
        return this.goldCollected;
      },
      getBattlefieldShopItems: () => this.getBattlefieldShopItems(),
      buyBattlefieldShopItem: (id: BattlefieldShopItemId) => this.buyBattlefieldShopItem(id),
      triggerMonsterWallEvent: () => {
        let def = this.eventDirector.triggerEventById('ev_monster_wall', this.host);
        if (!def) {
          const fallbackDef: GameEventDef = {
            id: 'ev_monster_wall',
            kind: 'monster_wall',
            stages: 'all',
            name: L('怪物牆橫掃！', 'Monster Wall Sweep!', 'モンスターウォール突進！'),
            description: L(
              '一排 10 倍血量的重裝怪物牆橫掃戰場！找準空隙繞行閃避，或集中火力轟開缺口！',
              'A phalanx wall of 10× HP monsters sweeps straight across the arena — weave past or blast a breach!',
              'HP10倍のモンスターの壁が戦場を一直線に横切る！隙間を抜けるか集中火力で突破せよ！'
            ),
            icon: '🧱',
            color: '#f43f5e',
            durationSec: 28,
            weight: 4,
            minElapsedSec: 35,
            params: { count: 15, hpMul: 10, speed: 122, damageMul: 1.25 },
          };
          this.eventDirector.start(fallbackDef, this.host);
          def = fallbackDef;
        }
        this.emitHud();
        const wallEnemies = this.enemies
          .filter((e) => e.hp > 0 && this.eventDirector.isWallUnit(e.id))
          .map((e) => ({ id: e.id, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, vx: e.vx, vy: e.vy }));
        return {
          id: def.id,
          kind: def.kind,
          name: def.name,
          durationSec: def.durationSec,
          wallCount: wallEnemies.length,
          wallEnemies,
        };
      },
      triggerRandomEvent: () => {
        const def = this.eventDirector.triggerRandomNow(this.host);
        this.emitHud();
        return def ? { id: def.id, kind: def.kind, name: def.name, durationSec: def.durationSec } : null;
      },
      triggerSantaJensenEvent: () => {
        let def = this.eventDirector.triggerEventById('ev_santa_jensen_drop', this.host);
        if (!def) {
          const fallbackDef: GameEventDef = {
            id: 'ev_santa_jensen_drop',
            kind: 'santa_jensen_drop',
            stages: 'all',
            name: L('聖誕黃仁勳灑 4090Ti！', 'Santa Jensen GPU Drop!', 'サンタ・ジェンスン 4090Ti投下！'),
            description: L(
              '聖誕黃仁勳駕著顯卡雪橇飛越戰場，沿途狂灑 RTX 4090Ti！快搶撿滿血超頻！',
              'Santa Jensen glides overhead scattering glowing RTX 4090Ti GPUs — grab them for Full HP & Overclock!',
              'サンタ・ジェンスンが戦場を滑空しRTX 4090Tiをばら撒く！拾って全回復＆オーバークロック！'
            ),
            icon: '🎅',
            color: '#22c55e',
            durationSec: 18,
            weight: 3,
            minElapsedSec: 45,
            params: { count: 7, intervalSec: 2.1, speed: 120 },
          };
          this.eventDirector.start(fallbackDef, this.host);
          def = fallbackDef;
        }
        this.emitHud();
        return {
          id: def.id,
          kind: def.kind,
          name: def.name,
          durationSec: def.durationSec,
          eventObjects: this.eventDirector.objects.map((o) => ({ ...o })),
        };
      },
      spawnRtx4090Ti: () => {
        const p = this.spawnPickup('rtx_4090ti', this.playerX + 72, this.playerY, 1, true);
        this.emitHud();
        return p ? { id: p.id, kind: p.kind, x: p.x, y: p.y } : null;
      },
      getPlayerStatsSnapshot: () => this.getPlayerStatsSnapshot(),
      spawnStageBoss: () => {
        const firstMidId = this.content.campaign.midBossIds[0];
        const def = firstMidId ? this.content.bosses.get(firstMidId) : undefined;
        if (!def) return null;
        const rt = this.bossDirector.spawn(this.host, def, 1, 1);
        if (!rt) return null;
        rt.enemy.x = this.playerX + 240;
        rt.enemy.y = this.playerY;
        this.lastDefeatedBossName = def.name;
        this.fx.onBossSpawn(rt.enemy.x, rt.enemy.y, false, def.color);
        this.emitHud();
        return {
          bossId: def.id,
          name: def.name,
          spriteKey: def.spriteKey,
          damage: rt.enemy.damage,
          hp: rt.enemy.hp,
          maxHp: rt.enemy.maxHp,
          radius: rt.enemy.radius,
          x: rt.enemy.x,
          y: rt.enemy.y,
        };
      },
      spawnFinalBoss: () => {
        const finalId = this.content.campaign.finalBossId;
        const def = finalId ? this.content.bosses.get(finalId) : undefined;
        if (!def) return null;
        const rt = this.bossDirector.spawn(this.host, def, 1, 1);
        if (!rt) return null;
        rt.enemy.x = this.playerX + 260;
        rt.enemy.y = this.playerY - 30;
        this.lastDefeatedBossName = def.name;
        this.fx.onBossSpawn(rt.enemy.x, rt.enemy.y, true, def.color);
        this.emitHud();
        return {
          bossId: def.id,
          name: def.name,
          spriteKey: def.spriteKey,
          damage: rt.enemy.damage,
          hp: rt.enemy.hp,
          maxHp: rt.enemy.maxHp,
          radius: rt.enemy.radius,
          x: rt.enemy.x,
          y: rt.enemy.y,
        };
      },
      triggerBossEarthquake: (onPlayer = true) => {
        const rt = this.bossDirector.bosses[0];
        if (!rt) return false;
        const tx = onPlayer ? this.playerX : rt.enemy.x;
        const ty = onPlayer ? this.playerY : rt.enemy.y;
        this.bossDirector.triggerEarthquakeSlam(rt, this.host, tx, ty);
        this.emitHud();
        return true;
      },
      setGameSpeed: (s: GameSpeedMultiplier) => this.setGameSpeed(s),
      cycleGameSpeed: () => this.cycleGameSpeed(),
      setBackgroundRun: (enabled: boolean) => this.setBackgroundRun(enabled),
      simulateTabHidden: (hidden: boolean) => this.applyTabHidden(Boolean(hidden)),
      getDamageAuditLog: () => this.damageAuditLog.map((entry) => ({ ...entry })),
      fastForwardToSec: (sec: number) => {
        const target = Math.max(0, Number(sec) || 0);
        this.elapsedSec = target;
        this.refreshTimer();
        this.step(STEP_SEC);
        this.emitHud();
        return {
          elapsedSec: this.elapsedSec,
          bgmTrack: bgmEngine.getCurrentTrack(),
          hazards: this.hazardDirector.states.map((h) => ({
            kind: h.kind,
            phase: h.phase,
            progress: h.progress,
            x: h.x,
            y: h.y,
            heal: h.heal,
          })),
        };
      },
      getTimedGoldPouchRange: (sec?: number) =>
        getTimedGoldPouchRange(sec !== undefined ? sec : this.elapsedSec),
      getXpCurveSample: () =>
        [1, 5, 10, 20, 30, 40, 50].map((lv) => ({
          level: lv,
          xpRequired: xpRequiredForLevel(lv),
        })),
      triggerUpgradeDraft: () => {
        this.triggerUpgradeDraft();
        return this.getDraftState();
      },
      triggerEvolution: (tier: EvolutionTalentTier = 1) => {
        const targetLv = tier === 1 ? EVOLUTION_LEVEL_STAGE_1 : EVOLUTION_LEVEL_STAGE_2;
        if (this.level < targetLv) this.level = targetLv;
        this.evolutionTriggeredTiers.add(tier);
        const offer: EvolutionOffer = {
          tier,
          levelReached: this.level,
          choices: getEvolutionChoices(this.character.id, tier),
        };
        this.awaitingEvolution = true;
        this.pendingEvolutionOffer = offer;
        this.clearInputs();
        this.callbacks.onEvolutionOffer?.(offer);
        this.emitHud();
        return offer;
      },
      selectEvolutionTalent: (id: string) => this.selectEvolutionTalent(id),
      simulatePlayerDamage: (amount = 12) => {
        this.invulnTimer = 0;
        this.damagePlayer(amount, this.computeStats(), {
          kind: 'enemy',
          sourceX: this.playerX + 120,
          sourceY: this.playerY - 40,
          label: L('測試異變體', 'Test Mob', 'テスト敵'),
        });
        return { hp: this.hp, seq: this.damageOriginSeq };
      },
      findNearestSolidLandmark: () =>
        findNearestSolidLandmark(this.playerX, this.playerY, this.merchantShrine),
      getPlayerPos: () => ({ x: this.playerX, y: this.playerY, radius: this.playerRadius }),
      setPlayerPos: (x: number, y: number) => {
        this.playerX = x;
        this.playerY = y;
        this.emitHud();
      },
      getState: () => ({
        enemies: this.enemies.length,
        visibleEnemies: this.findVisibleEnemies(),
        pixiReady: this.pixiReady,
        backend: this.pixiReady && this.pixi ? this.pixi.backend : 'canvas2d',
        ultimateCd: this.ultimateCd,
        ultimateTriggerSeq: this.ultimateTriggerSeq,
        overclock4090Timer: this.overclock4090Timer,
        merchantNearby: this.isPlayerNearMerchant(),
        flatAttack: this.computeStats().flatAttack,
        runGold: this.goldCollected,
        weaponSlots: this.weaponSlots,
        passiveSlots: this.passiveSlots,
        props: this.props.length,
        gameSpeed: this.speedMultiplier,
        unlockedSpeeds: [...this.unlockedSpeeds],
        equippedGearCount: Object.keys(this.equippedGear).length,
        inspectorOpen: this.inspectorOpen,
        hasPendingBossLoot: Boolean(this.pendingBossLoot),
        elapsedSec: this.elapsedSec,
        hp: this.hp,
        maxHp: this.maxHp,
        playerStunTimer: this.playerStunTimer,
        playerStunImmunityTimer: this.playerStunImmunityTimer,
        backgroundRun: this.backgroundRun,
        tabHidden: this.tabHidden,
        bgWorkerActive: Boolean(this.bgWorker),
        wallUnitCount: this.eventDirector.wallUnitCount,
        gearRarityLuck: this.getGearRarityLuckBonus(),
        bgmTrack: bgmEngine.getCurrentTrack(),
        cameraFov: this.cameraFov,
        cameraZoom: this.cameraZoom,
        dashCd: this.dashCd,
        dashTimer: this.dashTimer,
        joystickActive: this.joystick.active,
        activePointerId: this.activePointerId,
        playerX: Math.round(this.playerX),
        playerY: Math.round(this.playerY),
        hazards: this.hazardDirector.states.map((h) => ({
          kind: h.kind,
          phase: h.phase,
          progress: h.progress,
          x: h.x,
          y: h.y,
          heal: h.heal,
        })),
      }),
    };
    this.debugHandle = handle;
    (window as unknown as { __PANTHEON_DEBUG__?: unknown }).__PANTHEON_DEBUG__ = handle;
  }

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
      if (this.pendingBossLoot) this.resolveBossLoot('equip');
      if (this.awaitingChest) this.acknowledgeChest();
      if (this.awaitingUpgrade) {
        const nextChoice = this.currentDraftChoices[0] ?? this.buildUpgradeChoices()[0];
        this.applyUpgradeChoice(nextChoice);
        continue;
      }
      this.step(STEP_SEC);
      this.fx.update(STEP_SEC);
      left -= STEP_SEC;
    }
  }
}
