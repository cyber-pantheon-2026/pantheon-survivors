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

/** Global playtest knob: scales every boss HP (1 = model-tuned values below). */
export const GLOBAL_BOSS_HP_MUL = 1.0;

export const MID_BOSS_HP_BY_SLOT = [12000, 58000, 64000, 84000, 88000] as const;
export const FINAL_BOSS_HP = 310000;
/** Base hit damage of a boss attack per mid slot (before stage multiplier). */
export const MID_BOSS_DAMAGE_BY_SLOT = [16, 22, 28, 34, 40] as const;
export const FINAL_BOSS_DAMAGE = 44;

/** Index 0 = Stage 1 … index 5 = Stage 6 (Astral Rift). */
export const STAGE_BOSS_HP_MUL = [0.9, 1.0, 1.06, 1.12, 1.18, 1.24] as const;
export const STAGE_BOSS_DAMAGE_MUL = [0.9, 1.0, 1.1, 1.2, 1.32, 1.45] as const;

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
      { kind: 'extra_slot', amount: 1, weight: 2 },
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
      { kind: 'extra_slot', amount: 1, weight: 1 },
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

interface BossSeed {
  id: BossId;
  name: LocalizedText;
  title: LocalizedText;
  /** Bespoke look key for render (falls back to baseArchetype/shape). */
  visual: string;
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
    hp,
    radius: seed.radius,
    speed: seed.speed,
    contactDamage: damage,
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
    name: { 'zh-TW': '鐘樓石像鬼・葛利恩', en: 'Grion, Belfry Gargoyle', ja: '鐘楼のガーゴイル・グリオン' },
    title: { 'zh-TW': '第一守門者', en: 'First Gatekeeper', ja: '第一の門番' },
    visual: 'gargoyle',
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
    name: { 'zh-TW': '玫瑰窗織光者・薇特菈', en: 'Vitra, Rose-Window Weaver', ja: '薔薇窓の織光者・ヴィトラ' },
    title: { 'zh-TW': '碎彩玻璃之主', en: 'Mistress of Shattered Glass', ja: '砕けし彩硝子の主' },
    visual: 'glass_weaver',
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
    name: { 'zh-TW': '懺悔詠唱團・聖詠者', en: 'The Penitent Choir', ja: '懺悔の聖歌隊' },
    title: { 'zh-TW': '亡魂合唱', en: 'Requiem of Echoes', ja: '亡霊の合唱' },
    visual: 'choir',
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
    name: { 'zh-TW': '聖骸騎士・巴爾德隆', en: 'Baldron, Reliquary Knight', ja: '聖骸騎士・バルドロン' },
    title: { 'zh-TW': '誓約之盾', en: 'Shield of the Oath', ja: '誓約の盾' },
    visual: 'reliquary_knight',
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
    name: { 'zh-TW': '管風琴魔像・康塔塔', en: 'Cantata, Pipe-Organ Colossus', ja: 'パイプオルガン魔像・カンタータ' },
    title: { 'zh-TW': '暮鐘交響', en: 'Vesper Symphony', ja: '晩鐘の交響' },
    visual: 'organ_colossus',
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
  name: { 'zh-TW': '黃昏守鐘者・阿爾卡納', en: 'Arcana, Twilight Bellkeeper', ja: '黄昏の鐘守・アルカナ' },
  title: { 'zh-TW': '聖堂終焉之鐘', en: 'The Cathedral’s Last Bell', ja: '聖堂終焉の鐘' },
  visual: 'bellkeeper',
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
    name: { 'zh-TW': '夾娃娃巨爪・克勞', en: 'Klaw, the Crane Crusher', ja: 'クレーンゲーム巨爪・クロウ' },
    title: { 'zh-TW': '獎品回收機', en: 'Prize Reclaimer', ja: '景品回収機' },
    visual: 'claw_machine',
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
    name: { 'zh-TW': '8 位元幽靈・比特', en: 'Bit, the 8-Bit Phantom', ja: '8ビット幽霊・ビット' },
    title: { 'zh-TW': '迷宮遊魂', en: 'Maze Wanderer', ja: '迷宮の亡霊' },
    visual: 'pixel_ghost',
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
    name: { 'zh-TW': '彈幕機台・STG-99', en: 'STG-99, Bullet-Hell Cabinet', ja: '弾幕筐体・STG-99' },
    title: { 'zh-TW': '最終關卡', en: 'Final Stage Boss', ja: 'ラスボス筐体' },
    visual: 'arcade_cabinet',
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
    name: { 'zh-TW': '節奏 DJ 無人機・BPM', en: 'BPM, Rhythm DJ Drone', ja: 'リズムDJドローン・BPM' },
    title: { 'zh-TW': '重低音支配者', en: 'Lord of the Drop', ja: '重低音の支配者' },
    visual: 'dj_drone',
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
    name: { 'zh-TW': '霓虹賽車手・尼特羅', en: 'Nitro, Neon Racer', ja: 'ネオンレーサー・ニトロ' },
    title: { 'zh-TW': '光速漂移', en: 'Light-Speed Drift', ja: '光速ドリフト' },
    visual: 'neon_racer',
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
  name: { 'zh-TW': '星光中樞哨衛・歐米茄', en: 'Omega, Starlight Sentinel', ja: '星光中枢哨衛・オメガ' },
  title: { 'zh-TW': '街機核心防火牆', en: 'Arcade Core Firewall', ja: 'アーケード中枢ファイアウォール' },
  visual: 'sentinel',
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
    name: { 'zh-TW': '燈籠鮟鱇・盧米娜', en: 'Lumina, Lantern Angler', ja: '提灯アンコウ・ルミナ' },
    title: { 'zh-TW': '深海誘光', en: 'Lure of the Deep', ja: '深海の誘い灯' },
    visual: 'angler',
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
    name: { 'zh-TW': '珊瑚數據蟹・卡拉帕斯', en: 'Carapace, Coral Data Crab', ja: '珊瑚データ蟹・カラパス' },
    title: { 'zh-TW': '礁石堡壘', en: 'Reef Fortress', ja: '岩礁の要塞' },
    visual: 'coral_crab',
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
    name: { 'zh-TW': '墨淵章魚・克拉肯', en: 'Kraken of the Ink Abyss', ja: '墨淵の大蛸・クラーケン' },
    title: { 'zh-TW': '八腕監獄', en: 'Eight-Armed Prison', ja: '八腕の牢獄' },
    visual: 'kraken',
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
    name: { 'zh-TW': '雷鳴電鰻・沃爾塔', en: 'Volta, Thunder Eel', ja: '雷鳴電鰻・ヴォルタ' },
    title: { 'zh-TW': '高壓暗流', en: 'High-Voltage Undertow', ja: '高圧の暗流' },
    visual: 'eel',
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
    name: { 'zh-TW': '沉沒主機守護者・諾德', en: 'Node, Sunken Mainframe Guardian', ja: '沈没メインフレームの守護者・ノード' },
    title: { 'zh-TW': '海溝伺服器之心', en: 'Heart of the Trench Servers', ja: '海溝サーバーの心臓' },
    visual: 'mainframe',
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
  name: { 'zh-TW': '深淵古鯨・利維坦核心', en: 'Leviathan, Abyssal Core', ja: '深淵の古鯨・リヴァイアサン' },
  title: { 'zh-TW': '資料海的沉睡王', en: 'Sleeping King of the Data Sea', ja: 'データ海の眠れる王' },
  visual: 'leviathan',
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
    name: { 'zh-TW': '月兔機甲・玉兔號', en: 'Jade Hare Mech', ja: '月兎メカ・玉兎号' },
    title: { 'zh-TW': '搗藥重錘', en: 'The Mortar Hammer', ja: '搗薬の重槌' },
    visual: 'rabbit_mech',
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
    name: { 'zh-TW': '隕石收割者・哈維斯特', en: 'Harvester of Falling Stars', ja: '流星の刈り手・ハーヴェスター' },
    title: { 'zh-TW': '天外重擊', en: 'Strike from Beyond', ja: '天外の一撃' },
    visual: 'meteor_harvester',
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
    name: { 'zh-TW': '漂流衛星陣列・阿爾忒彌斯', en: 'Artemis Drift Array', ja: '漂流衛星アレイ・アルテミス' },
    title: { 'zh-TW': '軌道聚光', en: 'Orbital Spotlight', ja: '軌道集光' },
    visual: 'satellite',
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
    name: { 'zh-TW': '月塵幻影・雷戈利斯', en: 'Regolith Phantom', ja: '月塵の幻影・レゴリス' },
    title: { 'zh-TW': '靜海之影', en: 'Shade of the Tranquil Sea', ja: '静かの海の影' },
    visual: 'regolith_phantom',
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
    name: { 'zh-TW': '銀環巨像・塞勒涅之盾', en: 'Silver-Ring Colossus', ja: '銀環の巨像' },
    title: { 'zh-TW': '方舟守衛者', en: 'Warden of the Ark', ja: '方舟の守衛' },
    visual: 'ring_colossus',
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
  name: { 'zh-TW': '月蝕觀測神・瑟琳娜', en: 'Selene, Eclipse Watcher', ja: '月蝕観測神・セレネ' },
  title: { 'zh-TW': '銀月方舟的看守', en: 'Keeper of the Silver Ark', ja: '銀月方舟の番人' },
  visual: 'eclipse',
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
    name: { 'zh-TW': '雙生仲裁者・朱斯緹亞', en: 'Justitia, Twin Arbiter', ja: '双生の仲裁者・ユスティティア' },
    title: { 'zh-TW': '神殿第一審', en: 'First Hearing of the Pantheon', ja: '神殿の第一審' },
    visual: 'arbiter',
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
    name: { 'zh-TW': '裁決天秤・利布拉', en: 'Libra, Scale of Verdict', ja: '裁決の天秤・リブラ' },
    title: { 'zh-TW': '罪與罰的砝碼', en: 'Weight of Sin and Penance', ja: '罪と罰の分銅' },
    visual: 'scales',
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
    name: { 'zh-TW': '熾翼大天使・烏列爾', en: 'Uriel, Seraphic Archangel', ja: '熾翼の大天使・ウリエル' },
    title: { 'zh-TW': '聖焰之劍', en: 'Sword of Holy Flame', ja: '聖焔の剣' },
    visual: 'archangel',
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
    name: { 'zh-TW': '星座獵手・俄里翁', en: 'Orion, Constellation Hunter', ja: '星座の狩人・オリオン' },
    title: { 'zh-TW': '獵戶之弓', en: 'Bow of the Hunter', ja: '狩人の弓' },
    visual: 'hunter',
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
    name: { 'zh-TW': '神諭之眼・普羅維登斯', en: 'Providence, the Oracle Eye', ja: '神託の眼・プロヴィデンス' },
    title: { 'zh-TW': '全知凝視', en: 'The All-Seeing Gaze', ja: '全知の凝視' },
    visual: 'oracle_eye',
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
  name: { 'zh-TW': '萬神殿裁決君王・帕拉迪姆', en: 'Paradigm, Pantheon Sovereign', ja: '万神殿の裁決君王・パラダイム' },
  title: { 'zh-TW': '最終審判', en: 'The Last Judgment', ja: '最後の審判' },
  visual: 'sovereign',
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
    name: { 'zh-TW': '裂隙行者・瓦格', en: 'Vagr, Rift Walker', ja: '裂隙の歩行者・ヴァグル' },
    title: { 'zh-TW': '維度之間的旅人', en: 'Traveler Between Dimensions', ja: '次元を渡る者' },
    visual: 'rift_walker',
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
    name: { 'zh-TW': '星雲吞噬者・格拉特尼', en: 'Gluttony, Nebula Devourer', ja: '星雲喰らい・グラトニー' },
    title: { 'zh-TW': '無底之口', en: 'The Bottomless Maw', ja: '底無しの顎' },
    visual: 'devourer',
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
    name: { 'zh-TW': '時間崩解鐘・克羅諾斯', en: 'Chronos Fracture', ja: '時間崩壊時計・クロノス' },
    title: { 'zh-TW': '倒轉的指針', en: 'The Hands Turn Back', ja: '逆巻く針' },
    visual: 'chrono_clock',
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
    name: { 'zh-TW': '反物質雙子星・卡斯托與波魯克斯', en: 'Castor & Pollux, Antimatter Binary', ja: '反物質連星・カストルとポルックス' },
    title: { 'zh-TW': '湮滅雙星', en: 'Twin Stars of Annihilation', ja: '対消滅の双星' },
    visual: 'binary_star',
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
    name: { 'zh-TW': '星界典獄長・奧布利維恩', en: 'Oblivion, Astral Warden', ja: '星界の監守者・オブリビオン' },
    title: { 'zh-TW': '裂隙封印', en: 'Seal of the Rift', ja: '裂隙の封印' },
    visual: 'warden',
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
  name: { 'zh-TW': '星界裂隙之主・奇點', en: 'Singularity, Sovereign of the Rift', ja: '星界裂隙の主・シンギュラリティ' },
  title: { 'zh-TW': '萬物歸零之處', en: 'Where All Returns to Zero', ja: '万物が零に還る場所' },
  visual: 'singularity',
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
