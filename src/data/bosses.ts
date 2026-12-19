import type {
  BossAttackDef,
  BossAttackKind,
  BossDef,
  BossId,
  BossPhaseDef,
  ChestTier,
  EnemyArchetypeDef,
  EnemyArchetypeId,
  LocalizedText,
  RewardChestDef,
  RewardChestId,
  StageId,
} from '../types/game';

/**
 * Boss roster + reward chests for the 6-stage campaign.
 *
 * Each stage owns 5 themed mid-bosses (spawned at elapsed 5/10/15/20/25 min) and
 * 1 multi-phase final boss (spawned at elapsed 30:00, when the HUD flips to count-up).
 *
 * HP tuning (`MID_BOSS_HP_BY_SLOT` / `FINAL_BOSS_HP`) was calibrated against the real
 * engine in a headless harness (natural auto-pick progression, kiting bot, 6 stages ×
 * 3 seeds). Targets: mid-bosses 45–90 s, final boss 2–4 min summed over its phases.
 * Ambient density rises sharply after 5:00 (see DEFAULT_RAMP in stages.ts), so later
 * bosses are partly shielded by the crowd — that is why slots 3–5 need far less HP growth
 * than raw player DPS would suggest. Base HP per slot (before stage mul and BOSS_HP_TUNE):
 *
 *   slot  spawn   base HP   measured median TTK (24 runs, all stages)
 *   mid1   5:00    12 000    ~66 s
 *   mid2  10:00    58 000    ~62 s
 *   mid3  15:00    64 000    ~64 s
 *   mid4  20:00    84 000    ~60 s
 *   mid5  25:00    88 000    ~66 s
 *   final 30:00   310 000    ~114 s (max ~240 s)
 *
 * Stage multipliers then raise HP/damage gently per stage (the player starts every
 * stage fresh, so later stages get harder mostly through damage, density and hazards).
 * HP values are FINAL for campaign (engine should not rescale them by player power);
 * endless applies `endlessBossScale(loop)`.
 */

export const MID_BOSS_SPAWN_SEC = [300, 600, 900, 1200, 1500] as const;
export const FINAL_BOSS_SPAWN_SEC = 1800;

/** Global playtest knob: scales every boss HP (1 = titanic raid-boss values below). */
export const GLOBAL_BOSS_HP_MUL = 1.0;

/**
 * Titanic Raid-Boss HP table (18x-25x mid-bosses, 40x final boss vs baseline):
 *   mid1 (5m):  216K  (18x)
 *   mid2 (10m): 1.16M (20x)
 *   mid3 (15m): 1.41M (22x)
 *   mid4 (20m): 2.02M (24x)
 *   mid5 (25m): 2.20M (25x)
 *   final(30m): 12.4M (40x)
 */
export const MID_BOSS_HP_BY_SLOT = [216_000, 1_160_000, 1_408_000, 2_016_000, 2_200_000] as const;
export const FINAL_BOSS_HP = 12_400_000;
/** Base hit damage of a boss attack per mid slot (before stage multiplier). */
export const MID_BOSS_DAMAGE_BY_SLOT = [28, 38, 48, 60, 74] as const;
export const FINAL_BOSS_DAMAGE = 86;

/** Index 0 = Stage 1 … index 5 = Stage 6 (Astral Rift). */
export const STAGE_BOSS_HP_MUL = [0.9, 1.0, 1.06, 1.12, 1.18, 1.24] as const;
export const STAGE_BOSS_DAMAGE_MUL = [1.0, 1.15, 1.32, 1.5, 1.72, 1.95] as const;

const STAGE_IDS: StageId[] = [
  'stage_1_twilight_cathedral',
  'stage_2_neon_arcade',
  'stage_3_abyssal_trench',
  'stage_4_lunar_ark',
  'stage_5_pantheon_throne',
  'endless_astral_rift',
];

// ---------------------------------------------------------------------------
// Reward chests
// ---------------------------------------------------------------------------

export const REWARD_CHESTS: Record<RewardChestId, RewardChestDef> = {
  chest_event_common: {
    id: 'chest_event_common',
    tier: 'common',
    name: { 'zh-TW': '星芒補給箱', en: 'Starlight Supply Cache', ja: '星芒の補給箱' },
    color: '#93c5fd',
    guaranteed: [{ kind: 'multi_level_up', amount: 1, weight: 1 }],
    rolls: 1,
    pool: [
      { kind: 'big_gold', amount: 60, weight: 3 },
      { kind: 'full_heal', amount: 0.5, weight: 2 },
      { kind: 'magnet', amount: 1, weight: 2 },
      { kind: 'max_hp_up', amount: 15, weight: 1 },
    ],
  },
  chest_event_rare: {
    id: 'chest_event_rare',
    tier: 'rare',
    name: { 'zh-TW': '神諭祝福箱', en: 'Oracle’s Blessing Chest', ja: '神託の祝福箱' },
    color: '#a78bfa',
    guaranteed: [{ kind: 'multi_level_up', amount: 2, weight: 1 }],
    rolls: 1,
    pool: [
      { kind: 'big_gold', amount: 120, weight: 3 },
      { kind: 'weapon_evolution', amount: 1, weight: 2 },
      { kind: 'might_up', amount: 0.05, weight: 2 },
      { kind: 'full_heal', amount: 1, weight: 2 },
    ],
  },
  chest_boss_rare: {
    id: 'chest_boss_rare',
    tier: 'rare',
    name: { 'zh-TW': '守門者的寶箱', en: 'Gatekeeper’s Chest', ja: '門番の宝箱' },
    color: '#60a5fa',
    guaranteed: [{ kind: 'multi_level_up', amount: 2, weight: 1 }],
    rolls: 2,
    pool: [
      { kind: 'weapon_evolution', amount: 1, weight: 3 },
      { kind: 'big_gold', amount: 150, weight: 3 },
      { kind: 'full_heal', amount: 1, weight: 2 },
      { kind: 'max_hp_up', amount: 20, weight: 2 },
      { kind: 'might_up', amount: 0.08, weight: 2 },
      { kind: 'magnet', amount: 1, weight: 1 },
    ],
  },
  chest_boss_epic: {
    id: 'chest_boss_epic',
    tier: 'epic',
    name: { 'zh-TW': '神域秘寶箱', en: 'Divine Relic Chest', ja: '神域の秘宝箱' },
    color: '#c084fc',
    guaranteed: [
      { kind: 'multi_level_up', amount: 3, weight: 1 },
      { kind: 'weapon_evolution', amount: 1, weight: 1 },
    ],
    rolls: 2,
    pool: [
      { kind: 'big_gold', amount: 260, weight: 3 },
      { kind: 'might_up', amount: 0.12, weight: 3 },
      { kind: 'max_hp_up', amount: 30, weight: 2 },
      { kind: 'full_heal', amount: 1, weight: 2 },
      { kind: 'revive', amount: 1, weight: 1 },
    ],
  },
  chest_boss_legendary: {
    id: 'chest_boss_legendary',
    tier: 'legendary',
    name: { 'zh-TW': '萬神殿傳說寶箱', en: 'Pantheon Legendary Chest', ja: '万神殿の伝説宝箱' },
    color: '#fbbf24',
    guaranteed: [
      { kind: 'multi_level_up', amount: 4, weight: 1 },
      { kind: 'weapon_evolution', amount: 2, weight: 1 },
      { kind: 'full_heal', amount: 1, weight: 1 },
    ],
    rolls: 2,
    pool: [
      { kind: 'might_up', amount: 0.2, weight: 3 },
      { kind: 'big_gold', amount: 500, weight: 3 },
      { kind: 'revive', amount: 1, weight: 2 },
      { kind: 'max_hp_up', amount: 50, weight: 2 },
    ],
  },
  chest_final_clear: {
    id: 'chest_final_clear',
    tier: 'legendary',
    name: { 'zh-TW': '終焉王冠寶庫', en: 'Crown Vault of the Finale', ja: '終焉の王冠宝庫' },
    color: '#fde68a',
    guaranteed: [{ kind: 'big_gold', amount: 1000, weight: 1 }],
    rolls: 0,
    pool: [],
  },
};

/** Chest dropped by each mid-boss slot (index 0 = 5 min). */
export const MID_BOSS_CHEST_BY_SLOT: readonly RewardChestId[] = [
  'chest_boss_rare',
  'chest_boss_rare',
  'chest_boss_epic',
  'chest_boss_epic',
  'chest_boss_legendary',
];

export function getChestTier(id: RewardChestId): ChestTier {
  return REWARD_CHESTS[id]?.tier ?? 'common';
}

// ---------------------------------------------------------------------------
// Seed format (compact authoring) -> BossDef
// ---------------------------------------------------------------------------

/** Authoring-side attack kinds; mapped to engine `BossAttackKind` in `toAttack`. */
type SeedAttackKind =
  | 'radial_burst'
  | 'aimed_fan'
  | 'spiral'
  | 'charge'
  | 'slam'
  | 'beam_sweep'
  | 'ring_wave'
  | 'meteor_zones'
  | 'summon'
  | 'teleport'
  | 'pull';

interface AttackSpec {
  kind: SeedAttackKind;
  cooldownSec: number;
  telegraphSec: number;
  /** Damage multiplier relative to the boss's base hit damage (default 1). */
  dmg?: number;
  count?: number;
  speed?: number;
  radius?: number;
  /** Beam width (beam_sweep) or hit width (charge). */
  width?: number;
  durationSec?: number;
  spreadRad?: number;
  enemyId?: EnemyArchetypeId;
}

interface PhaseSpec {
  /** Phase is active once hp% <= the previous phase's untilHpPct (first phase = 100). */
  untilHpPct: number;
  speedMul: number;
  damageMul: number;
  attacks: AttackSpec[];
  summon?: { enemyId: EnemyArchetypeId; count: number; everySec: number };
  enrage?: boolean;
  banner?: LocalizedText;
}

export type BossSpriteKey =
  | 'giant_cockroach'
  | 'asmongold'
  | 'elon_musk'
  | 'jensen_huang'
  | 'mark_zuckerberg'
  | 'sam_altman'
  | 'dario_amodei';

interface BossSeed {
  id: BossId;
  name: LocalizedText;
  title: LocalizedText;
  /** Bespoke look key for render (falls back to baseArchetype/shape). */
  visual: string;
  /** Custom sprite key under public/sprites/bosses/<key>.webp (auto-fallback if absent). */
  spriteKey: BossSpriteKey;
  baseArchetype: EnemyArchetypeId;
  shape?: EnemyArchetypeDef['shape'];
  color: string;
  coreColor: string;
  radius: number;
  speed: number;
  phases: PhaseSpec[];
}

const KIND_MAP: Record<SeedAttackKind, BossAttackKind> = {
  radial_burst: 'radial_burst',
  aimed_fan: 'aimed_spread',
  spiral: 'spiral',
  charge: 'charge',
  slam: 'slam',
  beam_sweep: 'laser_sweep',
  ring_wave: 'nova',
  meteor_zones: 'meteor_rain',
  summon: 'summon',
  teleport: 'teleport',
  pull: 'pull',
};

function toAttack(a: AttackSpec, baseDamage: number): BossAttackDef {
  const out: BossAttackDef = {
    kind: KIND_MAP[a.kind],
    cooldownSec: a.cooldownSec,
    telegraphSec: a.telegraphSec,
    damage: a.kind === 'summon' || a.kind === 'teleport' || a.kind === 'pull' ? 0 : Math.round(baseDamage * (a.dmg ?? 1)),
  };
  if (a.count !== undefined) out.count = a.count;
  if (a.spreadRad !== undefined) out.spreadRad = a.spreadRad;
  if (a.durationSec !== undefined) out.durationSec = a.durationSec;
  switch (a.kind) {
    case 'beam_sweep':
      // laser: length = reach, radius = beam width
      out.length = a.radius ?? 560;
      out.radius = a.width ?? 36;
      break;
    case 'charge':
      // dash: radius = hit width, length = dash distance
      out.speed = a.speed;
      out.radius = a.width ?? 64;
      out.length = Math.round((a.speed ?? 560) * (a.durationSec ?? 0.7));
      break;
    case 'ring_wave':
      // nova: expanding ring centred on the boss out to radius, at speed px/s
      out.radius = a.radius;
      out.speed = a.speed;
      break;
    case 'summon':
      out.summonId = a.enemyId;
      break;
    default:
      if (a.speed !== undefined) out.speed = a.speed;
      if (a.radius !== undefined) out.radius = a.radius;
  }
  return out;
}

/**
 * Per-boss HP correction measured in the headless engine harness (median of 5 seeds,
 * invulnerable kiting bot). Attack kits change uptime a lot (blink/charge bosses run away
 * from the crowd, slow AoE bosses sit in it), so each boss gets a fitted factor towards
 * ~65 s (mid) / ~110 s (final), then hand-trimmed on fresh seeds so weak-build outliers
 * stay inside ~2x of the median (final max <= ~240 s at full uptime).
 */
export const BOSS_HP_TUNE: Record<BossId, number> = {
  // Stage 1
  mb_s1_belfry_gargoyle: 0.97,
  mb_s1_rosewindow_weaver: 1.2,
  mb_s1_penitent_choir: 1.25,
  mb_s1_reliquary_knight: 1.15,
  mb_s1_organ_colossus: 0.95,
  fb_s1_arcana_bellkeeper: 0.95,
  // Stage 2
  mb_s2_claw_crusher: 0.92,
  mb_s2_pixel_phantom: 1.04,
  mb_s2_bullet_cabinet: 1.0,
  mb_s2_rhythm_dj: 0.8,
  mb_s2_neon_racer: 1.1,
  fb_s2_omega_sentinel: 0.65,
  // Stage 3
  mb_s3_lantern_angler: 0.84,
  mb_s3_coral_crab: 1.29,
  mb_s3_kraken_sprawl: 1.0,
  mb_s3_voltaic_eel: 0.87,
  mb_s3_sunken_mainframe: 0.76,
  fb_s3_leviathan_core: 0.9,
  // Stage 4
  mb_s4_moon_rabbit_mech: 0.96,
  mb_s4_meteor_harvester: 0.97,
  mb_s4_drift_satellite: 0.72,
  mb_s4_regolith_phantom: 1.1,
  mb_s4_silver_ring_colossus: 0.85,
  fb_s4_selene_eclipse: 0.7,
  // Stage 5
  mb_s5_twin_arbiter: 0.59,
  mb_s5_scale_of_verdict: 0.63,
  mb_s5_seraphic_archangel: 0.79,
  mb_s5_constellation_hunter: 1.05,
  mb_s5_oracle_eye: 0.54,
  fb_s5_paradigm_sovereign: 0.7,
  // Stage 6
  mb_s6_rift_walker: 0.81,
  mb_s6_nebula_devourer: 0.71,
  mb_s6_chrono_fracture: 0.65,
  mb_s6_antimatter_binary: 0.7,
  mb_s6_void_warden: 0.75,
  fb_s6_singularity: 0.5,
};

function round(n: number, step: number): number {
  return Math.round(n / step) * step;
}

function buildBoss(seed: BossSeed, kind: 'mid' | 'final', stageIdx: number, slot: number): BossDef {
  const hpBase = kind === 'final' ? FINAL_BOSS_HP : MID_BOSS_HP_BY_SLOT[slot];
  const dmgBase = kind === 'final' ? FINAL_BOSS_DAMAGE : MID_BOSS_DAMAGE_BY_SLOT[slot];
  const hp = round(hpBase * STAGE_BOSS_HP_MUL[stageIdx] * (BOSS_HP_TUNE[seed.id] ?? 1) * GLOBAL_BOSS_HP_MUL, 500);
  const damage = Math.round(dmgBase * STAGE_BOSS_DAMAGE_MUL[stageIdx]);
  let threshold = 1;
  const phases: BossPhaseDef[] = seed.phases.map((p) => {
    const attacks = p.attacks.map((a) => toAttack(a, damage));
    if (p.summon) {
      attacks.push({
        kind: 'summon',
        cooldownSec: p.summon.everySec,
        telegraphSec: 0.6,
        damage: 0,
        count: p.summon.count,
        summonId: p.summon.enemyId,
        weight: 0.6,
      });
    }
    const phase: BossPhaseDef = {
      hpThreshold: threshold,
      speedMul: p.speedMul,
      damageMul: p.damageMul,
      attacks,
    };
    if (p.banner) phase.name = p.banner;
    if (p.enrage) phase.enraged = true;
    threshold = p.untilHpPct / 100;
    return phase;
  });
  return {
    id: seed.id,
    stageId: STAGE_IDS[stageIdx],
    kind,
    order: kind === 'final' ? 6 : slot + 1,
    name: seed.name,
    title: seed.title,
    baseArchetype: seed.baseArchetype,
    shape: seed.shape ?? (kind === 'final' ? 'boss' : undefined),
    spriteKey: seed.spriteKey,
    hp,
    radius: seed.radius,
    speed: seed.speed,
    contactDamage: Math.round(damage * 1.15),
    color: seed.color,
    coreColor: seed.coreColor,
    xpValue: kind === 'final' ? 1200 : 120 + slot * 90,
    goldValue: kind === 'final' ? 900 + stageIdx * 250 : 60 + slot * 45 + stageIdx * 15,
    phases,
    chestId: kind === 'final' ? 'chest_final_clear' : MID_BOSS_CHEST_BY_SLOT[slot],
    sprite: undefined,
  };
}

/** Bespoke render look key per boss id (render may switch on it; falls back to shape). */
export const BOSS_VISUALS: Record<BossId, string> = {};

const ENRAGE_BANNER: LocalizedText = {
  'zh-TW': '狂暴化！',
  en: 'Enraged!',
  ja: '激昂！',
};

/** Two-phase mid-boss: phase 2 below 50 % HP is faster, hits harder and adds an attack. */
function midPhases(p1: AttackSpec[], p2extra: AttackSpec[], summon?: PhaseSpec['summon']): PhaseSpec[] {
  return [
    { untilHpPct: 50, speedMul: 1.0, damageMul: 1.0, attacks: p1, summon },
    {
      untilHpPct: 0,
      speedMul: 1.18,
      damageMul: 1.15,
      enrage: true,
      banner: ENRAGE_BANNER,
      attacks: [...p1.map((a) => ({ ...a, cooldownSec: +(a.cooldownSec * 0.8).toFixed(2) })), ...p2extra],
      summon,
    },
  ];
}

// ---------------------------------------------------------------------------
// Stage 1 — Twilight Cathedral
// ---------------------------------------------------------------------------

const S1_MID: BossSeed[] = [
  {
    id: 'mb_s1_belfry_gargoyle',
    name: { 'zh-TW': '巨型蟑螂・油光突襲者', en: 'Giant Cockroach, Glossy Raider', ja: '巨大ゴキブリ・油光襲撃者' },
    title: { 'zh-TW': '第一守門蟲', en: 'First Gatekeeper Roach', ja: '第一の門番' },
    visual: 'gargoyle',
    spriteKey: 'giant_cockroach',
    baseArchetype: 'shadow_bat',
    color: '#6b6584',
    coreColor: '#e9d9ff',
    radius: 34,
    speed: 74,
    phases: midPhases(
      [
        { kind: 'charge', cooldownSec: 5.5, telegraphSec: 0.9, speed: 520, width: 56, durationSec: 0.7 },
        { kind: 'slam', cooldownSec: 7, telegraphSec: 1.0, radius: 120, dmg: 1.2 },
      ],
      [{ kind: 'radial_burst', cooldownSec: 6, telegraphSec: 0.5, count: 10, speed: 190, dmg: 0.6 }]
    ),
  },
  {
    id: 'mb_s1_rosewindow_weaver',
    name: { 'zh-TW': '阿斯蒙・禿頂審判者', en: 'Asmongold, Bald Arbiter', ja: 'アスモンゴールド・禿頭の審判者' },
    title: { 'zh-TW': '實況垃圾山之王', en: 'King of the Stream Hoard', ja: '配信ゴミ山の王' },
    visual: 'glass_weaver',
    spriteKey: 'asmongold',
    baseArchetype: 'glitch_wisp',
    color: '#b14d8c',
    coreColor: '#ffe1f1',
    radius: 32,
    speed: 68,
    phases: midPhases(
      [
        { kind: 'radial_burst', cooldownSec: 3.6, telegraphSec: 0.5, count: 14, speed: 200, dmg: 0.6 },
        { kind: 'aimed_fan', cooldownSec: 4.2, telegraphSec: 0.4, count: 5, speed: 260, spreadRad: 0.7, dmg: 0.7 },
      ],
      [{ kind: 'spiral', cooldownSec: 8, telegraphSec: 0.6, count: 4, speed: 170, durationSec: 3, dmg: 0.5 }]
    ),
  },
  {
    id: 'mb_s1_penitent_choir',
    name: { 'zh-TW': '馬斯克分身・星鏈先鋒', en: 'Elon Musk Clone, Starlink Vanguard', ja: 'イーロン・マスク分身・スターリンク先鋒' },
    title: { 'zh-TW': '第一性原理投影', en: 'First-Principles Projection', ja: '第一原理の投影' },
    visual: 'choir',
    spriteKey: 'elon_musk',
    baseArchetype: 'void_seraph',
    color: '#8d7ac2',
    coreColor: '#f6efff',
    radius: 36,
    speed: 60,
    phases: midPhases(
      [
        { kind: 'ring_wave', cooldownSec: 5, telegraphSec: 0.8, radius: 420, speed: 220, count: 1 },
        { kind: 'summon', cooldownSec: 9, telegraphSec: 0.6, enemyId: 'glitch_wisp', count: 8 },
      ],
      [{ kind: 'teleport', cooldownSec: 7, telegraphSec: 0.7, radius: 260 }]
    ),
  },
  {
    id: 'mb_s1_reliquary_knight',
    name: { 'zh-TW': '黃仁勳投影・顯卡騎士', en: 'Jensen Huang Hologram, GPU Knight', ja: 'ジェンスン・フアン投影・GPU騎士' },
    title: { 'zh-TW': '買越多省越多', en: 'The More You Buy, The More You Save', ja: '買うほどお得' },
    visual: 'reliquary_knight',
    spriteKey: 'jensen_huang',
    baseArchetype: 'clockwork_knight',
    color: '#b0802c',
    coreColor: '#fff0c2',
    radius: 36,
    speed: 82,
    phases: midPhases(
      [
        { kind: 'charge', cooldownSec: 4.8, telegraphSec: 0.8, speed: 560, width: 64, durationSec: 0.8 },
        { kind: 'aimed_fan', cooldownSec: 3.8, telegraphSec: 0.4, count: 3, speed: 300, spreadRad: 0.4, dmg: 0.8 },
      ],
      [{ kind: 'slam', cooldownSec: 6, telegraphSec: 0.9, radius: 140, dmg: 1.3 }],
      { enemyId: 'clockwork_knight', count: 3, everySec: 14 }
    ),
  },
  {
    id: 'mb_s1_organ_colossus',
    name: { 'zh-TW': '祖克柏投影・演算法門衛', en: 'Mark Zuckerberg Hologram, Feed Gatekeeper', ja: 'マーク・ザッカーバーグ投影・アルゴリズム門衛' },
    title: { 'zh-TW': '烤肉醬與隱私條款', en: 'Sweet Baby Rays & ToS', ja: 'BBQソースと利用規約' },
    visual: 'organ_colossus',
    spriteKey: 'mark_zuckerberg',
    baseArchetype: 'lunar_golem',
    color: '#9a6a34',
    coreColor: '#ffe9b8',
    radius: 42,
    speed: 54,
    phases: midPhases(
      [
        { kind: 'spiral', cooldownSec: 6, telegraphSec: 0.6, count: 5, speed: 190, durationSec: 3.5, dmg: 0.55 },
        { kind: 'beam_sweep', cooldownSec: 8, telegraphSec: 1.1, width: 34, radius: 520, durationSec: 2.4, spreadRad: 2.4 },
      ],
      [{ kind: 'ring_wave', cooldownSec: 5.5, telegraphSec: 0.7, radius: 460, speed: 240, count: 2 }]
    ),
  },
];

const S1_FINAL: BossSeed = {
  id: 'fb_s1_arcana_bellkeeper',
  name: { 'zh-TW': '巨型蟑螂王・喀拉克斯', en: 'Giant Cockroach King, Karax', ja: '巨大ゴキブリ王・カラックス' },
  title: { 'zh-TW': '聖堂終焉油光霸主', en: 'Chitin Sovereign of the Cathedral', ja: '聖堂終焉の甲殻覇王' },
  visual: 'bellkeeper',
  spriteKey: 'giant_cockroach',
  baseArchetype: 'boss_bellkeeper',
  color: '#c98a2e',
  coreColor: '#fffbeb',
  radius: 52,
  speed: 80,
  phases: [
    {
      untilHpPct: 66,
      speedMul: 1.0,
      damageMul: 1.0,
      attacks: [
        { kind: 'ring_wave', cooldownSec: 4.5, telegraphSec: 0.8, radius: 520, speed: 230, count: 1 },
        { kind: 'aimed_fan', cooldownSec: 3.2, telegraphSec: 0.4, count: 5, speed: 280, spreadRad: 0.8, dmg: 0.6 },
        { kind: 'slam', cooldownSec: 7, telegraphSec: 1.0, radius: 150, dmg: 1.3 },
      ],
    },
    {
      untilHpPct: 33,
      speedMul: 1.12,
      damageMul: 1.12,
      banner: { 'zh-TW': '第二樂章・喪鐘齊鳴', en: 'Movement II · The Knell Tolls', ja: '第二楽章・弔鐘斉鳴' },
      attacks: [
        { kind: 'ring_wave', cooldownSec: 3.8, telegraphSec: 0.7, radius: 560, speed: 250, count: 2 },
        { kind: 'spiral', cooldownSec: 7, telegraphSec: 0.6, count: 6, speed: 200, durationSec: 4, dmg: 0.5 },
        { kind: 'charge', cooldownSec: 6, telegraphSec: 0.9, speed: 600, width: 80, durationSec: 0.8, dmg: 1.2 },
      ],
      summon: { enemyId: 'shadow_bat', count: 10, everySec: 18 },
    },
    {
      untilHpPct: 0,
      speedMul: 1.25,
      damageMul: 1.25,
      enrage: true,
      banner: { 'zh-TW': '終樂章・黃昏崩落', en: 'Finale · Twilight Collapse', ja: '終楽章・黄昏崩落' },
      attacks: [
        { kind: 'ring_wave', cooldownSec: 3.2, telegraphSec: 0.6, radius: 600, speed: 270, count: 3 },
        { kind: 'beam_sweep', cooldownSec: 7, telegraphSec: 1.1, width: 40, radius: 620, durationSec: 3, spreadRad: 3.6 },
        { kind: 'meteor_zones', cooldownSec: 6, telegraphSec: 1.2, count: 6, radius: 90, dmg: 1.1 },
        { kind: 'aimed_fan', cooldownSec: 2.8, telegraphSec: 0.35, count: 7, speed: 300, spreadRad: 1.0, dmg: 0.6 },
      ],
      summon: { enemyId: 'clockwork_knight', count: 4, everySec: 20 },
    },
  ],
};

// ---------------------------------------------------------------------------
// Stage 2 — Neon Arcade
// ---------------------------------------------------------------------------

const S2_MID: BossSeed[] = [
  {
    id: 'mb_s2_claw_crusher',
    name: { 'zh-TW': '機台蟑螂・電競油蟲', en: 'Arcade Roach, RGB Scuttler', ja: '筐体ゴキブリ・RGB這い虫' },
    title: { 'zh-TW': '主機板寄生者', en: 'Motherboard Parasite', ja: '基板の寄生虫' },
    visual: 'claw_machine',
    spriteKey: 'giant_cockroach',
    baseArchetype: 'neon_drone',
    color: '#ec4899',
    coreColor: '#fde7f3',
    radius: 36,
    speed: 70,
    phases: midPhases(
      [
        { kind: 'pull', cooldownSec: 7, telegraphSec: 0.8, radius: 380, durationSec: 1.6, speed: 140 },
        { kind: 'slam', cooldownSec: 5, telegraphSec: 0.9, radius: 125, dmg: 1.25 },
      ],
      [{ kind: 'radial_burst', cooldownSec: 5, telegraphSec: 0.5, count: 12, speed: 210, dmg: 0.6 }]
    ),
  },
  {
    id: 'mb_s2_pixel_phantom',
    name: { 'zh-TW': '阿斯蒙・8 位元死靈法師', en: 'Asmongold, 8-Bit React Necromancer', ja: 'アスモンゴールド・8ビット反応死霊術師' },
    title: { 'zh-TW': '零洗頭耐久實況', en: 'Unwashed Marathon Stream', ja: '不眠耐久配信' },
    visual: 'pixel_ghost',
    spriteKey: 'asmongold',
    baseArchetype: 'glitch_wisp',
    color: '#22d3ee',
    coreColor: '#ecfeff',
    radius: 32,
    speed: 92,
    phases: midPhases(
      [
        { kind: 'teleport', cooldownSec: 5, telegraphSec: 0.6, radius: 240 },
        { kind: 'aimed_fan', cooldownSec: 3, telegraphSec: 0.35, count: 4, speed: 300, spreadRad: 0.5, dmg: 0.7 },
      ],
      [{ kind: 'summon', cooldownSec: 10, telegraphSec: 0.6, enemyId: 'glitch_wisp', count: 10 }]
    ),
  },
  {
    id: 'mb_s2_bullet_cabinet',
    name: { 'zh-TW': '奧特曼分身・算力彈幕機', en: 'Sam Altman Proxy, Token Bullet Cabinet', ja: 'サム・アルトマン分身・トークン弾幕筐体' },
    title: { 'zh-TW': '高階方案限速器', en: 'Pro-Tier Rate Limiter', ja: 'プロプラン制限機' },
    visual: 'arcade_cabinet',
    spriteKey: 'sam_altman',
    baseArchetype: 'neon_drone',
    color: '#8b5cf6',
    coreColor: '#f3e8ff',
    radius: 38,
    speed: 50,
    phases: midPhases(
      [
        { kind: 'spiral', cooldownSec: 5, telegraphSec: 0.5, count: 6, speed: 180, durationSec: 3.5, dmg: 0.45 },
        { kind: 'radial_burst', cooldownSec: 4, telegraphSec: 0.4, count: 18, speed: 170, dmg: 0.45 },
      ],
      [{ kind: 'aimed_fan', cooldownSec: 2.6, telegraphSec: 0.3, count: 7, speed: 320, spreadRad: 0.9, dmg: 0.5 }]
    ),
  },
  {
    id: 'mb_s2_rhythm_dj',
    name: { 'zh-TW': '祖克柏・VR 節奏狂人', en: 'Mark Zuckerberg, VR Rhythm Phantom', ja: 'マーク・ザッカーバーグ・VRリズム狂' },
    title: { 'zh-TW': '無腿虛擬化身', en: 'Legless Avatar Drop', ja: '脚なしアバター重低音' },
    visual: 'dj_drone',
    spriteKey: 'mark_zuckerberg',
    baseArchetype: 'neon_drone',
    color: '#f59e0b',
    coreColor: '#fff7d6',
    radius: 34,
    speed: 76,
    phases: midPhases(
      [
        { kind: 'ring_wave', cooldownSec: 2.4, telegraphSec: 0.5, radius: 440, speed: 260, count: 1, dmg: 0.7 },
        { kind: 'beam_sweep', cooldownSec: 8, telegraphSec: 1.0, width: 30, radius: 520, durationSec: 2.6, spreadRad: 3.2 },
      ],
      [{ kind: 'charge', cooldownSec: 5, telegraphSec: 0.7, speed: 560, width: 60, durationSec: 0.7 }],
      { enemyId: 'neon_drone', count: 3, everySec: 12 }
    ),
  },
  {
    id: 'mb_s2_neon_racer',
    name: { 'zh-TW': '馬斯克・賽博卡車漂移手', en: 'Elon Musk, Cybertruck Drift Racer', ja: 'イーロン・マスク・サイバートラック走者' },
    title: { 'zh-TW': '不鏽鋼防彈衝刺', en: 'Bulletproof Steel Overdrive', ja: '防弾ステンレス突進' },
    visual: 'neon_racer',
    spriteKey: 'elon_musk',
    baseArchetype: 'shadow_bat',
    color: '#10b981',
    coreColor: '#d1fae5',
    radius: 34,
    speed: 110,
    phases: midPhases(
      [
        { kind: 'charge', cooldownSec: 3.4, telegraphSec: 0.7, speed: 680, width: 58, durationSec: 0.6, count: 2 },
        { kind: 'aimed_fan', cooldownSec: 4, telegraphSec: 0.4, count: 5, speed: 300, spreadRad: 0.6, dmg: 0.6 },
      ],
      [{ kind: 'meteor_zones', cooldownSec: 6, telegraphSec: 1.0, count: 5, radius: 80 }]
    ),
  },
];

const S2_FINAL: BossSeed = {
  id: 'fb_s2_omega_sentinel',
  name: { 'zh-TW': '黃仁勳・黑皮衣算力暴君', en: 'Jensen Huang, Leather-Jacket Tyrant', ja: 'ジェンスン・フアン・黒革の演算暴君' },
  title: { 'zh-TW': '千億算力核心防火牆', en: 'Blackwell Compute Firewall', ja: '演算クラスタ中枢暴君' },
  visual: 'sentinel',
  spriteKey: 'jensen_huang',
  baseArchetype: 'boss_sentinel',
  color: '#3a9db0',
  coreColor: '#ecfeff',
  radius: 54,
  speed: 86,
  phases: [
    {
      untilHpPct: 66,
      speedMul: 1.0,
      damageMul: 1.0,
      attacks: [
        { kind: 'beam_sweep', cooldownSec: 6, telegraphSec: 1.0, width: 36, radius: 600, durationSec: 2.8, spreadRad: 3.0 },
        { kind: 'radial_burst', cooldownSec: 3.4, telegraphSec: 0.4, count: 16, speed: 200, dmg: 0.5 },
        { kind: 'summon', cooldownSec: 12, telegraphSec: 0.6, enemyId: 'neon_drone', count: 4 },
      ],
    },
    {
      untilHpPct: 33,
      speedMul: 1.12,
      damageMul: 1.12,
      banner: { 'zh-TW': '協定 Ω-2・超頻模式', en: 'Protocol Ω-2 · Overclock', ja: 'プロトコルΩ-2・オーバークロック' },
      attacks: [
        { kind: 'beam_sweep', cooldownSec: 5.2, telegraphSec: 0.9, width: 40, radius: 640, durationSec: 3, spreadRad: 4.0, count: 2 },
        { kind: 'spiral', cooldownSec: 6, telegraphSec: 0.5, count: 6, speed: 210, durationSec: 4, dmg: 0.45 },
        { kind: 'teleport', cooldownSec: 8, telegraphSec: 0.7, radius: 280 },
      ],
    },
    {
      untilHpPct: 0,
      speedMul: 1.25,
      damageMul: 1.25,
      enrage: true,
      banner: { 'zh-TW': '協定 Ω-∞・系統崩潰', en: 'Protocol Ω-∞ · System Meltdown', ja: 'プロトコルΩ-∞・システム崩壊' },
      attacks: [
        { kind: 'beam_sweep', cooldownSec: 4.6, telegraphSec: 0.8, width: 44, radius: 680, durationSec: 3.2, spreadRad: 6.28, count: 3 },
        { kind: 'radial_burst', cooldownSec: 2.6, telegraphSec: 0.35, count: 22, speed: 220, dmg: 0.45 },
        { kind: 'charge', cooldownSec: 6, telegraphSec: 0.8, speed: 640, width: 84, durationSec: 0.8, dmg: 1.2 },
        { kind: 'meteor_zones', cooldownSec: 7, telegraphSec: 1.1, count: 6, radius: 90 },
      ],
      summon: { enemyId: 'neon_drone', count: 4, everySec: 16 },
    },
  ],
};

// ---------------------------------------------------------------------------
// Stage 3 — Abyssal Trench
// ---------------------------------------------------------------------------

const S3_MID: BossSeed[] = [
  {
    id: 'mb_s3_lantern_angler',
    name: { 'zh-TW': '深海巨蟑・螢光觸鬚怪', en: 'Abyssal Giant Roach, Biolume Scuttler', ja: '深海巨大ゴキブリ・発光触角' },
    title: { 'zh-TW': '高壓不滅甲殼', en: 'Crush-Proof Carapace', ja: '水圧不滅の甲殻' },
    visual: 'angler',
    spriteKey: 'giant_cockroach',
    baseArchetype: 'abyssal_jelly',
    color: '#0ea5e9',
    coreColor: '#fef9c3',
    radius: 36,
    speed: 70,
    phases: midPhases(
      [
        { kind: 'pull', cooldownSec: 6.5, telegraphSec: 0.9, radius: 420, durationSec: 1.8, speed: 150 },
        { kind: 'charge', cooldownSec: 5, telegraphSec: 0.8, speed: 540, width: 70, durationSec: 0.7, dmg: 1.2 },
      ],
      [{ kind: 'radial_burst', cooldownSec: 4.5, telegraphSec: 0.5, count: 12, speed: 180, dmg: 0.6 }]
    ),
  },
  {
    id: 'mb_s3_coral_crab',
    name: { 'zh-TW': '阿莫代伊投影・護欄重蟹', en: 'Dario Amodei Proxy, Guardrail Crab', ja: 'ダリオ・アモデイ投影・安全柵の巨蟹' },
    title: { 'zh-TW': '紅隊測試堡壘', en: 'Red-Team Reef Fortress', ja: 'レッドチーム岩礁要塞' },
    visual: 'coral_crab',
    spriteKey: 'dario_amodei',
    baseArchetype: 'syntax_slime',
    color: '#f97316',
    coreColor: '#ffedd5',
    radius: 40,
    speed: 58,
    phases: midPhases(
      [
        { kind: 'slam', cooldownSec: 4.5, telegraphSec: 0.9, radius: 135, dmg: 1.3 },
        { kind: 'aimed_fan', cooldownSec: 3.6, telegraphSec: 0.4, count: 3, speed: 260, spreadRad: 0.35, dmg: 0.8 },
      ],
      [{ kind: 'charge', cooldownSec: 5.5, telegraphSec: 0.8, speed: 480, width: 80, durationSec: 0.8 }]
    ),
  },
  {
    id: 'mb_s3_kraken_sprawl',
    name: { 'zh-TW': '阿斯蒙・深淵蟑螂召喚師', en: 'Asmongold, Abyssal Roach Summoner', ja: 'アスモンゴールド・深淵ゴキブリ召喚師' },
    title: { 'zh-TW': '沉沒桌面的怨念巢穴', en: 'Lair of the Sunken Desk', ja: '沈没部屋の呪縛' },
    visual: 'kraken',
    spriteKey: 'asmongold',
    baseArchetype: 'abyssal_jelly',
    color: '#7c3aed',
    coreColor: '#ede9fe',
    radius: 42,
    speed: 56,
    phases: midPhases(
      [
        { kind: 'beam_sweep', cooldownSec: 7, telegraphSec: 1.0, width: 38, radius: 480, durationSec: 2.6, spreadRad: 2.6 },
        { kind: 'summon', cooldownSec: 10, telegraphSec: 0.6, enemyId: 'abyssal_jelly', count: 4 },
      ],
      [{ kind: 'spiral', cooldownSec: 6, telegraphSec: 0.5, count: 8, speed: 170, durationSec: 3, dmg: 0.5 }]
    ),
  },
  {
    id: 'mb_s3_voltaic_eel',
    name: { 'zh-TW': '黃仁勳・液冷高壓超頻影', en: 'Jensen Huang, Liquid-Cooled Overclocker', ja: 'ジェンスン・フアン・液冷高圧オーバークロッカー' },
    title: { 'zh-TW': '千瓦級深海散熱流', en: 'Megawatt Trench Coolant', ja: 'メガワット深海冷却流' },
    visual: 'eel',
    spriteKey: 'jensen_huang',
    baseArchetype: 'shadow_bat',
    color: '#facc15',
    coreColor: '#fefce8',
    radius: 32,
    speed: 104,
    phases: midPhases(
      [
        { kind: 'charge', cooldownSec: 3.2, telegraphSec: 0.7, speed: 640, width: 52, durationSec: 0.6, count: 3 },
        { kind: 'ring_wave', cooldownSec: 6, telegraphSec: 0.7, radius: 360, speed: 240, count: 1 },
      ],
      [{ kind: 'meteor_zones', cooldownSec: 5.5, telegraphSec: 1.0, count: 6, radius: 70, dmg: 0.9 }]
    ),
  },
  {
    id: 'mb_s3_sunken_mainframe',
    name: { 'zh-TW': '奧特曼・沉沒資料中心核', en: 'Sam Altman, Sunken Datacenter Core', ja: 'サム・アルトマン・沈没データセンター核' },
    title: { 'zh-TW': '海底七兆美元機房', en: 'Seven-Trillion Trench Server', ja: '海底七兆ドルサーバー' },
    visual: 'mainframe',
    spriteKey: 'sam_altman',
    baseArchetype: 'neon_drone',
    color: '#14b8a6',
    coreColor: '#ccfbf1',
    radius: 44,
    speed: 48,
    phases: midPhases(
      [
        { kind: 'spiral', cooldownSec: 5.5, telegraphSec: 0.5, count: 6, speed: 175, durationSec: 4, dmg: 0.5 },
        { kind: 'radial_burst', cooldownSec: 4, telegraphSec: 0.4, count: 16, speed: 170, dmg: 0.5 },
      ],
      [{ kind: 'beam_sweep', cooldownSec: 7, telegraphSec: 1.0, width: 36, radius: 540, durationSec: 3, spreadRad: 6.28 }],
      { enemyId: 'neon_drone', count: 3, everySec: 13 }
    ),
  },
];

const S3_FINAL: BossSeed = {
  id: 'fb_s3_leviathan_core',
  name: { 'zh-TW': '祖克柏・蜥蜴元宇宙領主', en: 'Mark Zuckerberg, Metaverse Overlord', ja: 'マーク・ザッカーバーグ・メタバース爬虫類領主' },
  title: { 'zh-TW': '深淵資料海的冷血統治者', en: 'Cold-Blooded Lord of the Data Sea', ja: 'データ深海の冷血支配者' },
  visual: 'leviathan',
  spriteKey: 'mark_zuckerberg',
  baseArchetype: 'boss_leviathan',
  color: '#4d78c4',
  coreColor: '#e0f2fe',
  radius: 58,
  speed: 82,
  phases: [
    {
      untilHpPct: 66,
      speedMul: 1.0,
      damageMul: 1.0,
      attacks: [
        { kind: 'charge', cooldownSec: 5.5, telegraphSec: 1.0, speed: 560, width: 96, durationSec: 0.9, dmg: 1.2 },
        { kind: 'radial_burst', cooldownSec: 3.6, telegraphSec: 0.45, count: 16, speed: 190, dmg: 0.5 },
        { kind: 'pull', cooldownSec: 9, telegraphSec: 0.9, radius: 480, durationSec: 2, speed: 160 },
      ],
    },
    {
      untilHpPct: 33,
      speedMul: 1.12,
      damageMul: 1.12,
      banner: { 'zh-TW': '潮汐覺醒・深淵漩渦', en: 'Tidal Awakening · Abyssal Maelstrom', ja: '潮汐覚醒・深淵の渦' },
      attacks: [
        { kind: 'spiral', cooldownSec: 6, telegraphSec: 0.5, count: 8, speed: 190, durationSec: 4, dmg: 0.45 },
        { kind: 'pull', cooldownSec: 7.5, telegraphSec: 0.8, radius: 520, durationSec: 2.2, speed: 180 },
        { kind: 'slam', cooldownSec: 6, telegraphSec: 1.0, radius: 170, dmg: 1.3 },
      ],
      summon: { enemyId: 'abyssal_jelly', count: 5, everySec: 16 },
    },
    {
      untilHpPct: 0,
      speedMul: 1.25,
      damageMul: 1.25,
      enrage: true,
      banner: { 'zh-TW': '終焉鯨歌・海溝崩壞', en: 'Final Whalesong · Trench Collapse', ja: '終焉の鯨歌・海溝崩壊' },
      attacks: [
        { kind: 'charge', cooldownSec: 4.2, telegraphSec: 0.8, speed: 640, width: 104, durationSec: 0.9, count: 2, dmg: 1.2 },
        { kind: 'ring_wave', cooldownSec: 4, telegraphSec: 0.6, radius: 620, speed: 260, count: 2 },
        { kind: 'meteor_zones', cooldownSec: 6.5, telegraphSec: 1.1, count: 7, radius: 95 },
        { kind: 'radial_burst', cooldownSec: 2.8, telegraphSec: 0.35, count: 20, speed: 210, dmg: 0.45 },
      ],
      summon: { enemyId: 'lunar_golem', count: 2, everySec: 20 },
    },
  ],
};

// ---------------------------------------------------------------------------
// Stage 4 — Lunar Ark
// ---------------------------------------------------------------------------

const S4_MID: BossSeed[] = [
  {
    id: 'mb_s4_moon_rabbit_mech',
    name: { 'zh-TW': '阿斯蒙・月面生鏽機甲', en: 'Asmongold, Lunar Scrap Mech', ja: 'アスモンゴールド・月面廃材メカ' },
    title: { 'zh-TW': '低重力評論重錘', en: 'Low-Gravity Hot-Take Hammer', ja: '低重力ツッコミ重槌' },
    visual: 'rabbit_mech',
    spriteKey: 'asmongold',
    baseArchetype: 'clockwork_knight',
    color: '#e5e7eb',
    coreColor: '#fda4af',
    radius: 36,
    speed: 78,
    phases: midPhases(
      [
        { kind: 'slam', cooldownSec: 4, telegraphSec: 1.0, radius: 140, dmg: 1.3 },
        { kind: 'teleport', cooldownSec: 6, telegraphSec: 0.7, radius: 300 },
      ],
      [{ kind: 'radial_burst', cooldownSec: 4.5, telegraphSec: 0.5, count: 14, speed: 190, dmg: 0.55 }]
    ),
  },
  {
    id: 'mb_s4_meteor_harvester',
    name: { 'zh-TW': '黃仁勳・軌道晶圓收割機', en: 'Jensen Huang, Orbital Wafer Harvester', ja: 'ジェンスン・フアン・軌道ウェハー刈り手' },
    title: { 'zh-TW': '滿天飛舞的算力晶片', en: 'Rain of Silicon Dies', ja: '降り注ぐシリコン隕石' },
    visual: 'meteor_harvester',
    spriteKey: 'jensen_huang',
    baseArchetype: 'lunar_golem',
    color: '#f97316',
    coreColor: '#fff7ed',
    radius: 38,
    speed: 62,
    phases: midPhases(
      [
        { kind: 'meteor_zones', cooldownSec: 4.5, telegraphSec: 1.2, count: 6, radius: 85, dmg: 1.1 },
        { kind: 'aimed_fan', cooldownSec: 3.4, telegraphSec: 0.4, count: 4, speed: 280, spreadRad: 0.5, dmg: 0.7 },
      ],
      [{ kind: 'ring_wave', cooldownSec: 5.5, telegraphSec: 0.7, radius: 460, speed: 240, count: 1 }]
    ),
  },
  {
    id: 'mb_s4_drift_satellite',
    name: { 'zh-TW': '祖克柏・軌道社群衛星陣', en: 'Mark Zuckerberg, Orbital Social Array', ja: 'マーク・ザッカーバーグ・軌道SNS衛星陣' },
    title: { 'zh-TW': '全軌道精準廣告雷射', en: 'Targeted Ad Spotlight', ja: '軌道ターゲティング集光' },
    visual: 'satellite',
    spriteKey: 'mark_zuckerberg',
    baseArchetype: 'neon_drone',
    color: '#a5b4fc',
    coreColor: '#eef2ff',
    radius: 34,
    speed: 66,
    phases: midPhases(
      [
        { kind: 'beam_sweep', cooldownSec: 6, telegraphSec: 1.0, width: 32, radius: 560, durationSec: 3, spreadRad: 3.4, count: 2 },
        { kind: 'radial_burst', cooldownSec: 4, telegraphSec: 0.4, count: 12, speed: 200, dmg: 0.55 },
      ],
      [{ kind: 'summon', cooldownSec: 10, telegraphSec: 0.6, enemyId: 'neon_drone', count: 4 }]
    ),
  },
  {
    id: 'mb_s4_regolith_phantom',
    name: { 'zh-TW': '阿莫代伊・月塵對齊幽影', en: 'Dario Amodei, Regolith Alignment Shade', ja: 'ダリオ・アモデイ・月塵アライメント影' },
    title: { 'zh-TW': '靜海安全邊界', en: 'Boundary of the Tranquil Sea', ja: '静かの海の安全境界' },
    visual: 'regolith_phantom',
    spriteKey: 'dario_amodei',
    baseArchetype: 'void_seraph',
    color: '#94a3b8',
    coreColor: '#f8fafc',
    radius: 34,
    speed: 88,
    phases: midPhases(
      [
        { kind: 'teleport', cooldownSec: 4.2, telegraphSec: 0.6, radius: 220 },
        { kind: 'radial_burst', cooldownSec: 3.4, telegraphSec: 0.4, count: 14, speed: 200, dmg: 0.55 },
      ],
      [{ kind: 'spiral', cooldownSec: 6.5, telegraphSec: 0.5, count: 6, speed: 180, durationSec: 3.5, dmg: 0.5 }]
    ),
  },
  {
    id: 'mb_s4_silver_ring_colossus',
    name: { 'zh-TW': '奧特曼・銀環星門巨像', en: 'Sam Altman, Silver Stargate Colossus', ja: 'サム・アルトマン・銀環スターゲート巨像' },
    title: { 'zh-TW': '軌道方舟資金庫', en: 'Warden of the Stargate Ark', ja: 'スターゲート方舟の守衛' },
    visual: 'ring_colossus',
    spriteKey: 'sam_altman',
    baseArchetype: 'lunar_golem',
    color: '#8a8aa3',
    coreColor: '#f4f1ff',
    radius: 46,
    speed: 50,
    phases: midPhases(
      [
        { kind: 'ring_wave', cooldownSec: 4, telegraphSec: 0.7, radius: 500, speed: 230, count: 2 },
        { kind: 'slam', cooldownSec: 6, telegraphSec: 1.0, radius: 160, dmg: 1.3 },
      ],
      [{ kind: 'meteor_zones', cooldownSec: 6, telegraphSec: 1.1, count: 6, radius: 90 }],
      { enemyId: 'lunar_golem', count: 2, everySec: 15 }
    ),
  },
];

const S4_FINAL: BossSeed = {
  id: 'fb_s4_selene_eclipse',
  name: { 'zh-TW': '馬斯克・星艦火星統帥', en: 'Elon Musk, Starship Marshal', ja: 'イーロン・マスク・スターシップ火星統帥' },
  title: { 'zh-TW': '銀月軌道星艦總指揮', en: 'Supreme Commander of Mars Orbit', ja: '銀月軌道スターシップ総司令' },
  visual: 'eclipse',
  spriteKey: 'elon_musk',
  baseArchetype: 'boss_eclipse',
  color: '#9a6cc8',
  coreColor: '#faf5ff',
  radius: 54,
  speed: 90,
  phases: [
    {
      untilHpPct: 66,
      speedMul: 1.0,
      damageMul: 1.0,
      attacks: [
        { kind: 'meteor_zones', cooldownSec: 4.5, telegraphSec: 1.2, count: 7, radius: 90, dmg: 1.1 },
        { kind: 'aimed_fan', cooldownSec: 3, telegraphSec: 0.4, count: 5, speed: 290, spreadRad: 0.7, dmg: 0.6 },
        { kind: 'teleport', cooldownSec: 8, telegraphSec: 0.7, radius: 300 },
      ],
    },
    {
      untilHpPct: 33,
      speedMul: 1.12,
      damageMul: 1.12,
      banner: { 'zh-TW': '半影・月相反轉', en: 'Penumbra · Phase Inversion', ja: '半影・月相反転' },
      attacks: [
        { kind: 'beam_sweep', cooldownSec: 5.5, telegraphSec: 1.0, width: 40, radius: 640, durationSec: 3.2, spreadRad: 6.28, count: 2 },
        { kind: 'spiral', cooldownSec: 6, telegraphSec: 0.5, count: 6, speed: 200, durationSec: 4, dmg: 0.45 },
        { kind: 'meteor_zones', cooldownSec: 5, telegraphSec: 1.1, count: 8, radius: 90 },
      ],
      summon: { enemyId: 'void_seraph', count: 3, everySec: 16 },
    },
    {
      untilHpPct: 0,
      speedMul: 1.25,
      damageMul: 1.25,
      enrage: true,
      banner: { 'zh-TW': '皆既月蝕・銀月墜落', en: 'Total Eclipse · Moonfall', ja: '皆既月蝕・月墜' },
      attacks: [
        { kind: 'meteor_zones', cooldownSec: 3.6, telegraphSec: 1.0, count: 10, radius: 95, dmg: 1.1 },
        { kind: 'ring_wave', cooldownSec: 4, telegraphSec: 0.6, radius: 640, speed: 270, count: 2 },
        { kind: 'radial_burst', cooldownSec: 2.6, telegraphSec: 0.35, count: 20, speed: 220, dmg: 0.45 },
        { kind: 'pull', cooldownSec: 8, telegraphSec: 0.8, radius: 560, durationSec: 2, speed: 170 },
      ],
      summon: { enemyId: 'lunar_golem', count: 2, everySec: 18 },
    },
  ],
};

// ---------------------------------------------------------------------------
// Stage 5 — Pantheon Throne
// ---------------------------------------------------------------------------

const S5_MID: BossSeed[] = [
  {
    id: 'mb_s5_twin_arbiter',
    name: { 'zh-TW': '阿莫代伊・憲法雙生仲裁官', en: 'Dario Amodei, Constitutional Arbiter Proxy', ja: 'ダリオ・アモデイ・憲法双生仲裁官' },
    title: { 'zh-TW': '萬神殿第一對齊審', en: 'First Alignment Hearing', ja: '万神殿の第一整合審' },
    visual: 'arbiter',
    spriteKey: 'dario_amodei',
    baseArchetype: 'clockwork_knight',
    color: '#e2b553',
    coreColor: '#fffbeb',
    radius: 36,
    speed: 80,
    phases: midPhases(
      [
        { kind: 'aimed_fan', cooldownSec: 2.8, telegraphSec: 0.35, count: 5, speed: 310, spreadRad: 0.6, dmg: 0.6 },
        { kind: 'charge', cooldownSec: 5, telegraphSec: 0.8, speed: 600, width: 64, durationSec: 0.7 },
      ],
      [{ kind: 'teleport', cooldownSec: 6, telegraphSec: 0.6, radius: 260 }]
    ),
  },
  {
    id: 'mb_s5_scale_of_verdict',
    name: { 'zh-TW': '黃仁勳・市值裁決天秤', en: 'Jensen Huang, Market-Cap Scales', ja: 'ジェンスン・フアン・時価総額の天秤' },
    title: { 'zh-TW': '三兆美元的砝碼', en: 'Weight of Three Trillion', ja: '三兆ドルの分銅' },
    visual: 'scales',
    spriteKey: 'jensen_huang',
    baseArchetype: 'lunar_golem',
    color: '#c9a14a',
    coreColor: '#fef3c7',
    radius: 40,
    speed: 56,
    phases: midPhases(
      [
        { kind: 'slam', cooldownSec: 3.8, telegraphSec: 1.0, radius: 150, dmg: 1.3, count: 2 },
        { kind: 'ring_wave', cooldownSec: 5, telegraphSec: 0.7, radius: 480, speed: 240, count: 1 },
      ],
      [{ kind: 'meteor_zones', cooldownSec: 5.5, telegraphSec: 1.1, count: 7, radius: 85 }]
    ),
  },
  {
    id: 'mb_s5_seraphic_archangel',
    name: { 'zh-TW': '馬斯克・X 熾翼先鋒官', en: 'Elon Musk, X-Winged Seraph', ja: 'イーロン・マスク・X熾翼の大天使' },
    title: { 'zh-TW': '藍勾勾聖焰之劍', en: 'Blade of the Verified Flame', ja: '認証バッジの聖焔剣' },
    visual: 'archangel',
    spriteKey: 'elon_musk',
    baseArchetype: 'void_seraph',
    color: '#fb923c',
    coreColor: '#fff7ed',
    radius: 38,
    speed: 84,
    phases: midPhases(
      [
        { kind: 'beam_sweep', cooldownSec: 6, telegraphSec: 1.0, width: 40, radius: 580, durationSec: 2.8, spreadRad: 3.0 },
        { kind: 'aimed_fan', cooldownSec: 3, telegraphSec: 0.35, count: 6, speed: 300, spreadRad: 0.8, dmg: 0.55 },
      ],
      [{ kind: 'summon', cooldownSec: 10, telegraphSec: 0.6, enemyId: 'void_seraph', count: 3 }]
    ),
  },
  {
    id: 'mb_s5_constellation_hunter',
    name: { 'zh-TW': '祖克柏・開源羊駝獵手', en: 'Mark Zuckerberg, Open-Weights Hunter', ja: 'マーク・ザッカーバーグ・開放重み狩人' },
    title: { 'zh-TW': '社群星圖獵弓', en: 'Bow of the Social Graph', ja: 'ソーシャルグラフの狩弓' },
    visual: 'hunter',
    spriteKey: 'mark_zuckerberg',
    baseArchetype: 'void_seraph',
    color: '#60a5fa',
    coreColor: '#eff6ff',
    radius: 34,
    speed: 96,
    phases: midPhases(
      [
        { kind: 'spiral', cooldownSec: 5, telegraphSec: 0.5, count: 7, speed: 200, durationSec: 3.5, dmg: 0.45 },
        { kind: 'charge', cooldownSec: 4, telegraphSec: 0.7, speed: 660, width: 56, durationSec: 0.6, count: 2 },
      ],
      [{ kind: 'aimed_fan', cooldownSec: 2.4, telegraphSec: 0.3, count: 3, speed: 420, spreadRad: 0.2, dmg: 0.9 }]
    ),
  },
  {
    id: 'mb_s5_oracle_eye',
    name: { 'zh-TW': '阿斯蒙・全知直播神諭眼', en: 'Asmongold, All-Seeing Chat Oracle', ja: 'アスモンゴールド・全知チャット神託眼' },
    title: { 'zh-TW': '十萬觀眾同步凝視', en: 'Gaze of 100k Live Viewers', ja: '十万視聴者の凝視' },
    visual: 'oracle_eye',
    spriteKey: 'asmongold',
    baseArchetype: 'glitch_wisp',
    color: '#f7dfa4',
    coreColor: '#ffffff',
    radius: 42,
    speed: 46,
    phases: midPhases(
      [
        { kind: 'beam_sweep', cooldownSec: 5, telegraphSec: 1.0, width: 42, radius: 620, durationSec: 3.2, spreadRad: 6.28, count: 2 },
        { kind: 'ring_wave', cooldownSec: 4.5, telegraphSec: 0.7, radius: 520, speed: 250, count: 2 },
      ],
      [{ kind: 'radial_burst', cooldownSec: 3.2, telegraphSec: 0.4, count: 20, speed: 200, dmg: 0.45 }],
      { enemyId: 'void_seraph', count: 2, everySec: 14 }
    ),
  },
];

const S5_FINAL: BossSeed = {
  id: 'fb_s5_paradigm_sovereign',
  name: { 'zh-TW': '奧特曼・創世繩結執政官', en: 'Sam Altman, Open Knot Archon', ja: 'サム・アルトマン・創世ノット執政官' },
  title: { 'zh-TW': '萬神殿 AGI 最終審判', en: 'Archon of the AGI Verdict', ja: '万神殿AGI最終審判' },
  visual: 'sovereign',
  spriteKey: 'sam_altman',
  baseArchetype: 'boss_sovereign',
  color: '#d4a03c',
  coreColor: '#ffffff',
  radius: 58,
  speed: 94,
  phases: [
    {
      untilHpPct: 66,
      speedMul: 1.0,
      damageMul: 1.0,
      attacks: [
        { kind: 'ring_wave', cooldownSec: 4, telegraphSec: 0.7, radius: 560, speed: 250, count: 2 },
        { kind: 'aimed_fan', cooldownSec: 2.8, telegraphSec: 0.35, count: 7, speed: 300, spreadRad: 0.9, dmg: 0.55 },
        { kind: 'slam', cooldownSec: 6, telegraphSec: 1.0, radius: 170, dmg: 1.3 },
      ],
    },
    {
      untilHpPct: 33,
      speedMul: 1.12,
      damageMul: 1.12,
      banner: { 'zh-TW': '神權顯現・審判之環', en: 'Divine Right · Rings of Judgment', ja: '神権顕現・審判の環' },
      attacks: [
        { kind: 'beam_sweep', cooldownSec: 5, telegraphSec: 0.9, width: 44, radius: 680, durationSec: 3.2, spreadRad: 6.28, count: 3 },
        { kind: 'meteor_zones', cooldownSec: 5, telegraphSec: 1.1, count: 8, radius: 95 },
        { kind: 'charge', cooldownSec: 6, telegraphSec: 0.8, speed: 660, width: 90, durationSec: 0.8, dmg: 1.2 },
      ],
      summon: { enemyId: 'void_seraph', count: 4, everySec: 16 },
    },
    {
      untilHpPct: 0,
      speedMul: 1.28,
      damageMul: 1.28,
      enrage: true,
      banner: { 'zh-TW': '終審・萬神歸一', en: 'Final Verdict · All Gods Become One', ja: '終審・万神帰一' },
      attacks: [
        { kind: 'spiral', cooldownSec: 4.5, telegraphSec: 0.45, count: 8, speed: 220, durationSec: 4, dmg: 0.45 },
        { kind: 'ring_wave', cooldownSec: 3.4, telegraphSec: 0.6, radius: 680, speed: 280, count: 3 },
        { kind: 'meteor_zones', cooldownSec: 4.5, telegraphSec: 1.0, count: 10, radius: 95, dmg: 1.1 },
        { kind: 'teleport', cooldownSec: 7, telegraphSec: 0.6, radius: 300 },
      ],
      summon: { enemyId: 'lunar_golem', count: 3, everySec: 18 },
    },
  ],
};

// ---------------------------------------------------------------------------
// Stage 6 — Astral Rift
// ---------------------------------------------------------------------------

const S6_MID: BossSeed[] = [
  {
    id: 'mb_s6_rift_walker',
    name: { 'zh-TW': '馬斯克・超維星艦行者', en: 'Elon Musk, Rift-Warp Starship Walker', ja: 'イーロン・マスク・裂隙ワープ行者' },
    title: { 'zh-TW': '跨維度火箭推演者', en: 'Trans-Dimensional Booster', ja: '次元越境ブースター' },
    visual: 'rift_walker',
    spriteKey: 'elon_musk',
    baseArchetype: 'void_seraph',
    color: '#a78bfa',
    coreColor: '#f5f3ff',
    radius: 34,
    speed: 92,
    phases: midPhases(
      [
        { kind: 'teleport', cooldownSec: 3.8, telegraphSec: 0.55, radius: 240 },
        { kind: 'aimed_fan', cooldownSec: 2.8, telegraphSec: 0.35, count: 6, speed: 310, spreadRad: 0.7, dmg: 0.55 },
      ],
      [{ kind: 'radial_burst', cooldownSec: 3.6, telegraphSec: 0.4, count: 16, speed: 210, dmg: 0.5 }]
    ),
  },
  {
    id: 'mb_s6_nebula_devourer',
    name: { 'zh-TW': '虛空巨蟑皇・星雲吞噬者', en: 'Void Giant Roach, Nebula Devourer', ja: '虚空巨大ゴキブリ・星雲喰らい' },
    title: { 'zh-TW': '連黑洞也殺不死', en: 'Survives Even the Singularity', ja: '特異点すら生き延びる甲殻' },
    visual: 'devourer',
    spriteKey: 'giant_cockroach',
    baseArchetype: 'abyssal_jelly',
    color: '#c026d3',
    coreColor: '#fae8ff',
    radius: 42,
    speed: 58,
    phases: midPhases(
      [
        { kind: 'pull', cooldownSec: 5.5, telegraphSec: 0.8, radius: 500, durationSec: 2, speed: 170 },
        { kind: 'slam', cooldownSec: 4.5, telegraphSec: 0.9, radius: 150, dmg: 1.3 },
      ],
      [{ kind: 'summon', cooldownSec: 9, telegraphSec: 0.6, enemyId: 'void_seraph', count: 3 }]
    ),
  },
  {
    id: 'mb_s6_chrono_fracture',
    name: { 'zh-TW': '黃仁勳・超頻時鐘崩解者', en: 'Jensen Huang, Clock-Speed Fracture', ja: 'ジェンスン・フアン・時間周波数崩壊者' },
    title: { 'zh-TW': '摩爾定律已死之鐘', en: 'Hands Beyond Moore’s Law', ja: 'ムーアの法則を超える針' },
    visual: 'chrono_clock',
    spriteKey: 'jensen_huang',
    baseArchetype: 'lunar_golem',
    color: '#38bdf8',
    coreColor: '#f0f9ff',
    radius: 40,
    speed: 52,
    phases: midPhases(
      [
        { kind: 'spiral', cooldownSec: 4.8, telegraphSec: 0.5, count: 8, speed: 190, durationSec: 4, dmg: 0.45 },
        { kind: 'ring_wave', cooldownSec: 4.2, telegraphSec: 0.7, radius: 520, speed: 230, count: 2 },
      ],
      [{ kind: 'beam_sweep', cooldownSec: 6, telegraphSec: 1.0, width: 36, radius: 600, durationSec: 3, spreadRad: 6.28, count: 2 }]
    ),
  },
  {
    id: 'mb_s6_antimatter_binary',
    name: { 'zh-TW': '祖克柏・正反元宇宙雙子星', en: 'Mark Zuckerberg, Antimatter Metaverse Binary', ja: 'マーク・ザッカーバーグ・反物質メタバース連星' },
    title: { 'zh-TW': '虛實湮滅雙星', en: 'Twin Worlds of Annihilation', ja: '虚実対消滅の双星' },
    visual: 'binary_star',
    spriteKey: 'mark_zuckerberg',
    baseArchetype: 'glitch_wisp',
    color: '#f43f5e',
    coreColor: '#e0f2fe',
    radius: 38,
    speed: 74,
    phases: midPhases(
      [
        { kind: 'radial_burst', cooldownSec: 3, telegraphSec: 0.4, count: 18, speed: 200, dmg: 0.45 },
        { kind: 'charge', cooldownSec: 4.5, telegraphSec: 0.7, speed: 620, width: 70, durationSec: 0.7, count: 2 },
      ],
      [{ kind: 'meteor_zones', cooldownSec: 5, telegraphSec: 1.0, count: 8, radius: 90 }]
    ),
  },
  {
    id: 'mb_s6_void_warden',
    name: { 'zh-TW': '奧特曼・裂隙典獄執政官', en: 'Sam Altman, Rift Warden Archon', ja: 'サム・アルトマン・裂隙監守執政官' },
    title: { 'zh-TW': '通用奇點封印者', en: 'Keeper of the AGI Seal', ja: 'AGI裂隙の封印者' },
    visual: 'warden',
    spriteKey: 'sam_altman',
    baseArchetype: 'miniboss_warden',
    color: '#c98a2e',
    coreColor: '#fef3c7',
    radius: 46,
    speed: 70,
    phases: midPhases(
      [
        { kind: 'charge', cooldownSec: 4.2, telegraphSec: 0.8, speed: 600, width: 80, durationSec: 0.8, dmg: 1.2 },
        { kind: 'slam', cooldownSec: 5, telegraphSec: 1.0, radius: 165, dmg: 1.3 },
        { kind: 'aimed_fan', cooldownSec: 3, telegraphSec: 0.35, count: 5, speed: 300, spreadRad: 0.6, dmg: 0.55 },
      ],
      [{ kind: 'pull', cooldownSec: 7, telegraphSec: 0.8, radius: 520, durationSec: 2, speed: 180 }],
      { enemyId: 'lunar_golem', count: 2, everySec: 14 }
    ),
  },
];

const S6_FINAL: BossSeed = {
  id: 'fb_s6_singularity',
  name: { 'zh-TW': '阿莫代伊・憲法奇點裁決者', en: 'Dario Amodei, Constitutional Arbiter', ja: 'ダリオ・アモデイ・憲法特異点の裁決者' },
  title: { 'zh-TW': '萬物歸零的終極對齊裁決', en: 'Ultimate Arbiter of Point Zero', ja: '万物を零へ整列させる裁決者' },
  visual: 'singularity',
  spriteKey: 'dario_amodei',
  baseArchetype: 'boss_sovereign',
  color: '#7c3aed',
  coreColor: '#ffffff',
  radius: 62,
  speed: 90,
  phases: [
    {
      untilHpPct: 75,
      speedMul: 1.0,
      damageMul: 1.0,
      attacks: [
        { kind: 'pull', cooldownSec: 7, telegraphSec: 0.8, radius: 560, durationSec: 2, speed: 170 },
        { kind: 'radial_burst', cooldownSec: 3, telegraphSec: 0.4, count: 18, speed: 210, dmg: 0.5 },
        { kind: 'teleport', cooldownSec: 7, telegraphSec: 0.6, radius: 300 },
      ],
    },
    {
      untilHpPct: 50,
      speedMul: 1.1,
      damageMul: 1.1,
      banner: { 'zh-TW': '事件視界・光也無法逃脫', en: 'Event Horizon · Not Even Light Escapes', ja: '事象の地平線・光さえ逃れられぬ' },
      attacks: [
        { kind: 'spiral', cooldownSec: 5, telegraphSec: 0.5, count: 8, speed: 200, durationSec: 4, dmg: 0.45 },
        { kind: 'beam_sweep', cooldownSec: 5.5, telegraphSec: 0.9, width: 42, radius: 680, durationSec: 3.2, spreadRad: 6.28, count: 2 },
        { kind: 'pull', cooldownSec: 6.5, telegraphSec: 0.8, radius: 600, durationSec: 2.2, speed: 190 },
      ],
      summon: { enemyId: 'void_seraph', count: 4, everySec: 15 },
    },
    {
      untilHpPct: 25,
      speedMul: 1.2,
      damageMul: 1.2,
      banner: { 'zh-TW': '潮汐撕裂・星辰坍縮', en: 'Spaghettification · Stellar Collapse', ja: '潮汐破壊・星々の崩落' },
      attacks: [
        { kind: 'meteor_zones', cooldownSec: 4, telegraphSec: 1.0, count: 10, radius: 95, dmg: 1.1 },
        { kind: 'ring_wave', cooldownSec: 3.6, telegraphSec: 0.6, radius: 680, speed: 280, count: 3 },
        { kind: 'charge', cooldownSec: 5, telegraphSec: 0.8, speed: 700, width: 96, durationSec: 0.8, count: 2, dmg: 1.2 },
      ],
      summon: { enemyId: 'lunar_golem', count: 3, everySec: 18 },
    },
    {
      untilHpPct: 0,
      speedMul: 1.32,
      damageMul: 1.32,
      enrage: true,
      banner: { 'zh-TW': '零點・宇宙重啟', en: 'Point Zero · Universe Reboot', ja: '零点・宇宙再起動' },
      attacks: [
        { kind: 'spiral', cooldownSec: 3.8, telegraphSec: 0.4, count: 10, speed: 230, durationSec: 4, dmg: 0.45 },
        { kind: 'beam_sweep', cooldownSec: 4.8, telegraphSec: 0.8, width: 46, radius: 720, durationSec: 3.4, spreadRad: 6.28, count: 3 },
        { kind: 'radial_burst', cooldownSec: 2.4, telegraphSec: 0.3, count: 24, speed: 230, dmg: 0.45 },
        { kind: 'pull', cooldownSec: 6, telegraphSec: 0.7, radius: 640, durationSec: 2.4, speed: 210 },
      ],
      summon: { enemyId: 'void_seraph', count: 4, everySec: 14 },
    },
  ],
};

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

const STAGE_SEEDS: Array<{ mid: BossSeed[]; final: BossSeed }> = [
  { mid: S1_MID, final: S1_FINAL },
  { mid: S2_MID, final: S2_FINAL },
  { mid: S3_MID, final: S3_FINAL },
  { mid: S4_MID, final: S4_FINAL },
  { mid: S5_MID, final: S5_FINAL },
  { mid: S6_MID, final: S6_FINAL },
];

function buildAll(): Record<BossId, BossDef> {
  const out: Record<BossId, BossDef> = {};
  STAGE_SEEDS.forEach((s, stageIdx) => {
    s.mid.forEach((seed, slot) => {
      out[seed.id] = buildBoss(seed, 'mid', stageIdx, slot);
      BOSS_VISUALS[seed.id] = seed.visual;
    });
    out[s.final.id] = buildBoss(s.final, 'final', stageIdx, 0);
    BOSS_VISUALS[s.final.id] = s.final.visual;
  });
  return out;
}

export const BOSSES: Record<BossId, BossDef> = buildAll();

/** Mid-boss ids per stage index (0-based), in spawn order (5/10/15/20/25 min). */
export const STAGE_MID_BOSSES: BossId[][] = STAGE_SEEDS.map((s) => s.mid.map((m) => m.id));
/** Final boss id per stage index (0-based). */
export const STAGE_FINAL_BOSS: BossId[] = STAGE_SEEDS.map((s) => s.final.id);

export function getBossById(id: BossId): BossDef | undefined {
  return BOSSES[id];
}

/**
 * Extra boss multipliers for Endless loop >= 1 (loop 0 = campaign values, unchanged).
 * Endless repeats the 5 mids every 30 min; a loop-1 mid at 35:00 would otherwise keep its
 * 5-min HP and melt. With `boss` given, mids are rebased onto the slot-5 (25-min) HP of their
 * stage and grow with loop + order; finals grow per loop. Without `boss` (legacy call) a
 * flat loop curve is used.
 */
export function endlessBossScale(loop: number, boss?: BossDef): { hpMul: number; damageMul: number } {
  const c = Math.max(0, Math.floor(loop));
  if (c === 0) return { hpMul: 1, damageMul: 1 };
  const damageMul = 1 + 0.25 * c;
  if (boss && boss.kind === 'mid') {
    const slot = Math.min(4, Math.max(0, boss.order - 1));
    const rebase = MID_BOSS_HP_BY_SLOT[4] / MID_BOSS_HP_BY_SLOT[slot];
    const growth = 0.75 * (1 + 0.35 * (c - 1) + 0.1 * (c - 1) * (c - 1)) * (1 + 0.05 * slot);
    return { hpMul: rebase * growth, damageMul: damageMul * (MID_BOSS_DAMAGE_BY_SLOT[4] / MID_BOSS_DAMAGE_BY_SLOT[slot]) };
  }
  if (boss && boss.kind === 'final') {
    return { hpMul: 1 + 0.35 * c + 0.1 * c * c, damageMul };
  }
  return { hpMul: 1 + 0.75 * c + 0.25 * c * c, damageMul };
}
