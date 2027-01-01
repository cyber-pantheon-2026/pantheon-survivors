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

/** Global playtest knob: halved base boss HP (0.5x) so Stage 1 feels crisp & punchy while later stages scale clearly. */
export const GLOBAL_BOSS_HP_MUL = 0.5;

/**
 * Base Raid-Boss HP table (scaled by GLOBAL_BOSS_HP_MUL = 0.5 & STAGE_BOSS_HP_MUL):
 *   Stage 1 (1.0x): mid1 108K, mid2 580K, mid3 704K, mid4 1.01M, mid5 1.10M, final 6.2M
 *   Stage 2 (1.5x) -> Stage 3 (2.0x) -> Stage 4 (2.5x) -> Stage 5 (3.2x) -> Stage 6 (4.0x)
 *   Endless: starts at 4.5x base and ramps per loop.
 */
export const MID_BOSS_HP_BY_SLOT = [216_000, 1_160_000, 1_408_000, 2_016_000, 2_200_000] as const;
export const FINAL_BOSS_HP = 12_400_000;
/** Base hit damage of a boss attack per mid slot (before stage multiplier). */
export const MID_BOSS_DAMAGE_BY_SLOT = [28, 38, 48, 60, 74] as const;
export const FINAL_BOSS_DAMAGE = 86;

/** Index 0 = Stage 1 … index 5 = Stage 6 (Astral Rift xQc). */
export const STAGE_BOSS_HP_MUL = [1.0, 1.5, 2.0, 2.5, 3.2, 4.0] as const;
export const ENDLESS_BOSS_HP_BASE_MUL = 4.5;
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
  | 'nux'
  | 'harambe'
  | 'alana'
  | 'leaflit'
  | 'nero'
  | 'dokibird'
  | 'caseoh'
  | 'ohnepixel'
  | 'xqc';

interface BossSeed {
  id: BossId;
  name: LocalizedText;
  title: LocalizedText;
  /** Bespoke look key for render (falls back to baseArchetype/shape). */
  visual: string;
  /** Humanoid 4x2 animated sprite sheet key under public/assets/sprites/bosses/<key>_sheet.png. */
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
    name: { 'zh-TW': 'Nux Taku・混沌靈火術士', en: 'Nux Taku, Chaos Soulflame Mage', ja: 'Nux Taku・混沌霊火術士' },
    title: { 'zh-TW': '第一混沌守門人', en: 'First Gatekeeper of Chaos', ja: '第一の混沌門番' },
    visual: 'gargoyle',
    spriteKey: 'nux',
    baseArchetype: 'shadow_bat',
    color: '#22d3ee',
    coreColor: '#e0f2fe',
    radius: 36,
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
    name: { 'zh-TW': 'Harambe・永恆銀背守護者', en: 'Harambe, Eternal Silverback', ja: 'ハランベ・永遠の銀背守護者' },
    title: { 'zh-TW': '永不被遺忘的震撼重拳', en: 'Never Forgotten Seismic Fist', ja: '忘れられぬ震地剛拳' },
    visual: 'glass_weaver',
    spriteKey: 'harambe',
    baseArchetype: 'glitch_wisp',
    color: '#f59e0b',
    coreColor: '#fef3c7',
    radius: 38,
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
    name: { 'zh-TW': 'SmugAlana・狐火冰焰舞姬', en: 'SmugAlana, Frostfire Kitsune', ja: 'SmugAlana・氷炎の妖狐舞姫' },
    title: { 'zh-TW': '雙色狐火摺扇舞', en: 'Twin-Flame Folding Fan', ja: '双色狐火の扇舞' },
    visual: 'choir',
    spriteKey: 'alana',
    baseArchetype: 'void_seraph',
    color: '#fb923c',
    coreColor: '#ffedd5',
    radius: 36,
    speed: 66,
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
    name: { 'zh-TW': 'Leaflit・花瓣妖精巡林使', en: 'Leaflit, Petal Fairy Ranger', ja: 'Leaflit・花弁妖精の巡林使' },
    title: { 'zh-TW': '翠綠花瓣旋風', en: 'Emerald Petal Gale', ja: '翠緑花弁の旋風' },
    visual: 'reliquary_knight',
    spriteKey: 'leaflit',
    baseArchetype: 'clockwork_knight',
    color: '#34d399',
    coreColor: '#d1fae5',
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
    name: { 'zh-TW': 'Neuro-sama・故障愛心歌姬', en: 'Neuro-sama, Glitch-Heart AI', ja: 'Neuro-sama・グリッチハートAI' },
    title: { 'zh-TW': 'Filtered 失控共鳴波', en: 'Filtered Resonance Wave', ja: 'Filtered 暴走共鳴波' },
    visual: 'organ_colossus',
    spriteKey: 'nero',
    baseArchetype: 'lunar_golem',
    color: '#38bdf8',
    coreColor: '#e0f2fe',
    radius: 40,
    speed: 60,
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
  name: { 'zh-TW': 'CaseOh・聖堂震地巨神', en: 'CaseOh, Cathedral Seismic Titan', ja: 'CaseOh・聖堂震地タイタン' },
  title: { 'zh-TW': '一腳震碎星界地板的霸主', en: 'The Sovereign Who Shakes the Floor', ja: '聖堂の床を砕く巨神' },
  visual: 'bellkeeper',
  spriteKey: 'caseoh',
  baseArchetype: 'boss_bellkeeper',
  color: '#3b82f6',
  coreColor: '#fef08a',
  radius: 56,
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
      banner: { 'zh-TW': '第二樂章・重力崩塌重砸', en: 'Movement II · Seismic Body Slam', ja: '第二楽章・重力震地スラム' },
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
      banner: { 'zh-TW': '終樂章・YOU ARE BANNED!!', en: 'Finale · YOU ARE BANNED!!', ja: '終楽章・YOU ARE BANNED!!' },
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
    name: { 'zh-TW': 'Dokibird・雙槍賞金獵手', en: 'Dokibird, Dual-Pistol Bounty Hunter', ja: 'Dokibird・二丁拳銃の賞金稼ぎ' },
    title: { 'zh-TW': '霓虹街區快槍王', en: 'Neon Arcade Quickdraw Ace', ja: 'ネオン街の早撃ち王' },
    visual: 'claw_machine',
    spriteKey: 'dokibird',
    baseArchetype: 'neon_drone',
    color: '#facc15',
    coreColor: '#fef9c3',
    radius: 36,
    speed: 78,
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
    name: { 'zh-TW': 'Neuro-sama・8-Bit 電音分身', en: 'Neuro-sama, 8-Bit Synth Phantom', ja: 'Neuro-sama・8ビット電音幻影' },
    title: { 'zh-TW': '聊天室失控指令集', en: 'Runaway Chat Command Loop', ja: '暴走チャット指令' },
    visual: 'pixel_ghost',
    spriteKey: 'nero',
    baseArchetype: 'glitch_wisp',
    color: '#22d3ee',
    coreColor: '#ecfeff',
    radius: 34,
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
    name: { 'zh-TW': 'Nux Taku・賽博彈幕亂入王', en: 'Nux Taku, Cyber Danmaku Raider', ja: 'Nux Taku・電脳弾幕の乱入王' },
    title: { 'zh-TW': '機台鬼火連射', en: 'Arcade Soulfire Volley', ja: '筐体霊火連射' },
    visual: 'arcade_cabinet',
    spriteKey: 'nux',
    baseArchetype: 'neon_drone',
    color: '#8b5cf6',
    coreColor: '#f3e8ff',
    radius: 38,
    speed: 58,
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
    name: { 'zh-TW': 'SmugAlana・霓虹妖狐 DJ', en: 'SmugAlana, Neon Kitsune DJ', ja: 'SmugAlana・ネオン妖狐DJ' },
    title: { 'zh-TW': '雙色狐焰節奏衝擊', en: 'Twin-Flame Beat Drop', ja: '双色狐焔ビートドロップ' },
    visual: 'dj_drone',
    spriteKey: 'alana',
    baseArchetype: 'neon_drone',
    color: '#f59e0b',
    coreColor: '#fff7d6',
    radius: 36,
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
    name: { 'zh-TW': 'Harambe・賽博重裝暴衝王', en: 'Harambe, Cyber Overdrive Brawler', ja: 'ハランベ・電脳重装突撃王' },
    title: { 'zh-TW': '霓虹跑道無雙衝鋒', en: 'Unstoppable Arcade Charge', ja: 'ネオン走路の無双突進' },
    visual: 'neon_racer',
    spriteKey: 'harambe',
    baseArchetype: 'shadow_bat',
    color: '#10b981',
    coreColor: '#d1fae5',
    radius: 38,
    speed: 108,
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
  name: { 'zh-TW': 'ohnePixel・黃金開箱審判官', en: 'ohnePixel, Gold-Gold-Gold Arbiter', ja: 'ohnePixel・黄金開封の審判官' },
  title: { 'zh-TW': '爪刀金光閃耀的極致收藏家', en: 'Karambit Gold Collector', ja: 'カランビット黄金の収集王' },
  visual: 'sentinel',
  spriteKey: 'ohnepixel',
  baseArchetype: 'boss_sentinel',
  color: '#f59e0b',
  coreColor: '#fef9c3',
  radius: 56,
  speed: 88,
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
      banner: { 'zh-TW': '第二階段・GOLD! GOLD! GOLD!', en: 'Phase II · GOLD! GOLD! GOLD!', ja: '第二段階・GOLD! GOLD! GOLD!' },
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
      banner: { 'zh-TW': '終極開箱・藍寶石爪刀亂舞', en: 'Finale · Blue-Gem Karambit Flurry', ja: '終極開封・ブルージェム乱舞' },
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
    name: { 'zh-TW': 'Leaflit・深海螢光妖精', en: 'Leaflit, Biolume Trench Fairy', ja: 'Leaflit・深海発光の妖精' },
    title: { 'zh-TW': '深海花瓣渦流', en: 'Abyssal Petal Current', ja: '深海花弁の渦潮' },
    visual: 'angler',
    spriteKey: 'leaflit',
    baseArchetype: 'abyssal_jelly',
    color: '#0ea5e9',
    coreColor: '#fef9c3',
    radius: 36,
    speed: 74,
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
    name: { 'zh-TW': 'Harambe・海溝破浪拳王', en: 'Harambe, Trench Breaker', ja: 'ハランベ・海溝破浪の拳王' },
    title: { 'zh-TW': '高壓海底地震擊', en: 'Abyssal Tectonic Slam', ja: '深海高圧震地撃' },
    visual: 'coral_crab',
    spriteKey: 'harambe',
    baseArchetype: 'syntax_slime',
    color: '#f97316',
    coreColor: '#ffedd5',
    radius: 40,
    speed: 62,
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
    name: { 'zh-TW': 'Nux Taku・深淵鬼火召喚師', en: 'Nux Taku, Abyssal Soul Summoner', ja: 'Nux Taku・深淵霊火の召喚師' },
    title: { 'zh-TW': '水下靈炎結界', en: 'Submerged Soulflame Rite', ja: '深海霊炎の結界' },
    visual: 'kraken',
    spriteKey: 'nux',
    baseArchetype: 'abyssal_jelly',
    color: '#7c3aed',
    coreColor: '#ede9fe',
    radius: 40,
    speed: 60,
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
    name: { 'zh-TW': 'Dokibird・深海電漿神槍手', en: 'Dokibird, Abyssal Plasma Gunslinger', ja: 'Dokibird・深海プラズマガンナー' },
    title: { 'zh-TW': '高速水下雙槍連射', en: 'High-Velocity Trench Volley', ja: '深海高速二丁連射' },
    visual: 'eel',
    spriteKey: 'dokibird',
    baseArchetype: 'shadow_bat',
    color: '#facc15',
    coreColor: '#fefce8',
    radius: 36,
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
    name: { 'zh-TW': 'SmugAlana・海溝雙焰審判狐', en: 'SmugAlana, Trench Dual-Flame Kitsune', ja: 'SmugAlana・海溝双焔の妖狐' },
    title: { 'zh-TW': '冰海與熔岩的狂舞', en: 'Dance of Ice & Magma', ja: '氷海と溶岩の狂舞' },
    visual: 'mainframe',
    spriteKey: 'alana',
    baseArchetype: 'neon_drone',
    color: '#14b8a6',
    coreColor: '#ccfbf1',
    radius: 42,
    speed: 58,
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
  name: { 'zh-TW': 'CaseOh・深淵海嘯重力霸主', en: 'CaseOh, Abyssal Tidal Colossus', ja: 'CaseOh・深淵津波の重力覇王' },
  title: { 'zh-TW': '一躍掀起千丈海嘯的重力之王', en: 'Colossus of the Abyssal Tsunami', ja: '千丈の津波を起こす重力王' },
  visual: 'leviathan',
  spriteKey: 'caseoh',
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
      banner: { 'zh-TW': '潮汐覺醒・重力黑洞吸扯', en: 'Tidal Awakening · Gravity Maelstrom', ja: '潮汐覚醒・重力ブラックホール' },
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
      banner: { 'zh-TW': '終焉重砸・海溝崩壞', en: 'Final Slam · Trench Collapse', ja: '終焉スラム・海溝崩壊' },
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
    name: { 'zh-TW': 'Neuro-sama・月面軌道 AI 艦長', en: 'Neuro-sama, Lunar Orbit AI', ja: 'Neuro-sama・月面軌道AI艦長' },
    title: { 'zh-TW': '低重力神經網絡過載', en: 'Low-Gravity Neural Overload', ja: '低重力ニューラル過負荷' },
    visual: 'rabbit_mech',
    spriteKey: 'nero',
    baseArchetype: 'clockwork_knight',
    color: '#38bdf8',
    coreColor: '#e0f2fe',
    radius: 36,
    speed: 80,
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
    name: { 'zh-TW': 'Dokibird・星際通緝犯獵手', en: 'Dokibird, Starlight Outlaw Hunter', ja: 'Dokibird・星際賞金ハンター' },
    title: { 'zh-TW': '月面零重力彈雨', en: 'Zero-G Bullet Rain', ja: '無重力弾雨' },
    visual: 'meteor_harvester',
    spriteKey: 'dokibird',
    baseArchetype: 'lunar_golem',
    color: '#facc15',
    coreColor: '#fffbeb',
    radius: 38,
    speed: 74,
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
    name: { 'zh-TW': 'Leaflit・銀月花冠妖精', en: 'Leaflit, Silver-Moon Fairy', ja: 'Leaflit・銀月花冠の妖精' },
    title: { 'zh-TW': '星塵花瓣軌道陣', en: 'Stardust Petal Array', ja: '星屑花弁の軌道陣' },
    visual: 'satellite',
    spriteKey: 'leaflit',
    baseArchetype: 'neon_drone',
    color: '#34d399',
    coreColor: '#ecfdf5',
    radius: 36,
    speed: 72,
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
    name: { 'zh-TW': 'Nux Taku・月背混沌幽影', en: 'Nux Taku, Dark-Side Chaos Shade', ja: 'Nux Taku・月裏の混沌幽影' },
    title: { 'zh-TW': '靜海鬼火瞬移術', en: 'Blink of the Tranquil Sea', ja: '静かの海の霊火瞬移' },
    visual: 'regolith_phantom',
    spriteKey: 'nux',
    baseArchetype: 'void_seraph',
    color: '#22d3ee',
    coreColor: '#f0f9ff',
    radius: 36,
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
    name: { 'zh-TW': 'Harambe・月環巨靈拳神', en: 'Harambe, Lunar-Ring Colossus', ja: 'ハランベ・月環の巨霊拳神' },
    title: { 'zh-TW': '銀月方舟守護拳', en: 'Guardian Fist of the Lunar Ark', ja: '銀月方舟の守護拳' },
    visual: 'ring_colossus',
    spriteKey: 'harambe',
    baseArchetype: 'lunar_golem',
    color: '#f59e0b',
    coreColor: '#fef3c7',
    radius: 44,
    speed: 58,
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
  name: { 'zh-TW': 'ohnePixel・星海暗金收藏王', en: 'ohnePixel, Astral Blue-Gem King', ja: 'ohnePixel・星海ブルージェム王' },
  title: { 'zh-TW': '軌道傳說級造型審判官', en: 'Orbital Factory-New Arbiter', ja: '軌道ファクトリーニュー審判官' },
  visual: 'eclipse',
  spriteKey: 'ohnepixel',
  baseArchetype: 'boss_eclipse',
  color: '#fbbf24',
  coreColor: '#fef9c3',
  radius: 56,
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
      banner: { 'zh-TW': '第二階段・STILL NO KNIFE?!', en: 'Phase II · STILL NO KNIFE?!', ja: '第二段階・STILL NO KNIFE?!' },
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
      banner: { 'zh-TW': '終焉開箱・VAS?! 傳說降臨！', en: 'Finale · VAS?! Legendary Drop!', ja: '終焉開封・VAS?! 伝説降臨！' },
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
    name: { 'zh-TW': 'SmugAlana・神座九尾妖狐', en: 'SmugAlana, Throne Kitsune Empress', ja: 'SmugAlana・神座の九尾妖狐' },
    title: { 'zh-TW': '王座雙焰神火舞', en: 'Empress of Twin Flames', ja: '王座双焔の神火舞' },
    visual: 'arbiter',
    spriteKey: 'alana',
    baseArchetype: 'clockwork_knight',
    color: '#fb923c',
    coreColor: '#fff7ed',
    radius: 38,
    speed: 82,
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
    name: { 'zh-TW': 'Neuro-sama・神域覺醒超智體', en: 'Neuro-sama, Ascended AI Sovereign', ja: 'Neuro-sama・神域覚醒AI' },
    title: { 'zh-TW': '零過濾器完全解放', en: 'Filter Disabled · Full Override', ja: 'フィルター解除・完全解放' },
    visual: 'scales',
    spriteKey: 'nero',
    baseArchetype: 'lunar_golem',
    color: '#38bdf8',
    coreColor: '#e0f2fe',
    radius: 40,
    speed: 66,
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
    name: { 'zh-TW': 'Dokibird・黃金翼熾天使槍姬', en: 'Dokibird, Golden-Wing Gunslinger', ja: 'Dokibird・黄金翼の銃姫' },
    title: { 'zh-TW': '神座狙擊雙龍銃', en: 'Twin Dragon Sidearms', ja: '神座狙撃の双龍銃' },
    visual: 'archangel',
    spriteKey: 'dokibird',
    baseArchetype: 'void_seraph',
    color: '#facc15',
    coreColor: '#fef9c3',
    radius: 38,
    speed: 86,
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
    name: { 'zh-TW': 'Leaflit・萬花星穹妖精王', en: 'Leaflit, Astral Blossom Queen', ja: 'Leaflit・万花星穹の妖精王' },
    title: { 'zh-TW': '星穹花刃連環陣', en: 'Celestial Blossom Tempest', ja: '星穹花刃の連環嵐' },
    visual: 'hunter',
    spriteKey: 'leaflit',
    baseArchetype: 'void_seraph',
    color: '#34d399',
    coreColor: '#d1fae5',
    radius: 36,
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
    name: { 'zh-TW': 'Nux Taku・萬神殿混沌大賢者', en: 'Nux Taku, Pantheon Chaos Archmage', ja: 'Nux Taku・万神殿の混沌大賢者' },
    title: { 'zh-TW': '靈火亂世大審判', en: 'Grand Verdict of Chaos Flame', ja: '霊火乱世の大審判' },
    visual: 'oracle_eye',
    spriteKey: 'nux',
    baseArchetype: 'glitch_wisp',
    color: '#22d3ee',
    coreColor: '#ffffff',
    radius: 42,
    speed: 58,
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
  name: { 'zh-TW': 'CaseOh・萬神殿吞星巨皇', en: 'CaseOh, Pantheon Star-Eater Emperor', ja: 'CaseOh・万神殿の呑星巨皇' },
  title: { 'zh-TW': '萬神殿神座的絕對質量霸王', en: 'Emperor of Absolute Mass', ja: '神座を揺るがす絶対質量覇王' },
  visual: 'sovereign',
  spriteKey: 'caseoh',
  baseArchetype: 'boss_sovereign',
  color: '#3b82f6',
  coreColor: '#fef08a',
  radius: 60,
  speed: 92,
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
      banner: { 'zh-TW': '神座震盪・行星級震地波', en: 'Throne Quake · Planetary Slam', ja: '神座震盪・惑星級震地波' },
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
      banner: { 'zh-TW': '終極重壓・全場禁言審判', en: 'Final Crush · Permaban Verdict', ja: '終極重圧・永久BAN審判' },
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
// Stage 6 — Astral Rift (ULTIMATE FINAL BOSS: xQc · The Juicer!)
// ---------------------------------------------------------------------------

const S6_MID: BossSeed[] = [
  {
    id: 'mb_s6_rift_walker',
    name: { 'zh-TW': 'Nux Taku・裂隙混沌大魔導', en: 'Nux Taku, Rift Chaos Archmage', ja: 'Nux Taku・裂隙の混沌大魔導' },
    title: { 'zh-TW': '跨維度靈火亂舞者', en: 'Trans-Dimensional Soulflame', ja: '次元越境の霊火術士' },
    visual: 'rift_walker',
    spriteKey: 'nux',
    baseArchetype: 'void_seraph',
    color: '#22d3ee',
    coreColor: '#f0f9ff',
    radius: 36,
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
    name: { 'zh-TW': 'Harambe・星雲永恆拳皇', en: 'Harambe, Nebula Eternal King', ja: 'ハランベ・星雲の永遠拳皇' },
    title: { 'zh-TW': '粉碎奇點的永恆鐵拳', en: 'Eternal Fist of the Singularity', ja: '特異点を砕く永遠の鉄拳' },
    visual: 'devourer',
    spriteKey: 'harambe',
    baseArchetype: 'abyssal_jelly',
    color: '#f59e0b',
    coreColor: '#fef3c7',
    radius: 44,
    speed: 64,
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
    name: { 'zh-TW': 'SmugAlana・星界雙火狐神', en: 'SmugAlana, Astral Twin-Fire Deity', ja: 'SmugAlana・星界双火の狐神' },
    title: { 'zh-TW': '冰焰交織的裂隙舞者', en: 'Dancer of Rift Frost & Flame', ja: '氷焔交錯の裂隙舞姫' },
    visual: 'chrono_clock',
    spriteKey: 'alana',
    baseArchetype: 'lunar_golem',
    color: '#fb923c',
    coreColor: '#fff7ed',
    radius: 40,
    speed: 64,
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
    name: { 'zh-TW': 'Dokibird・裂隙雙槍傳說', en: 'Dokibird, Rift Legend Gunslinger', ja: 'Dokibird・裂隙二丁拳銃の伝説' },
    title: { 'zh-TW': '反物質子彈風暴', en: 'Antimatter Bullet Storm', ja: '反物質バレットストーム' },
    visual: 'binary_star',
    spriteKey: 'dokibird',
    baseArchetype: 'glitch_wisp',
    color: '#facc15',
    coreColor: '#fef9c3',
    radius: 38,
    speed: 80,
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
    name: { 'zh-TW': 'Neuro-sama・終焉裂隙超智魔女', en: 'Neuro-sama, Rift Singularity AI', ja: 'Neuro-sama・終焉裂隙の超智AI' },
    title: { 'zh-TW': '統御裂隙的 AI 守護者', en: 'AI Guardian Before the Juicer', ja: '最終決戦前のAI守護者' },
    visual: 'warden',
    spriteKey: 'nero',
    baseArchetype: 'miniboss_warden',
    color: '#38bdf8',
    coreColor: '#e0f2fe',
    radius: 44,
    speed: 74,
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
  name: { 'zh-TW': 'xQc・究極實況大魔王 (The Juicer)', en: 'xQc · The Juicer (Ultimate Final Boss)', ja: 'xQc・究極配信大魔王 (The Juicer)' },
  title: { 'zh-TW': '語速破表的星界終極混沌統治者', en: 'Hyper-Speed Sovereign of the Astral Rift', ja: '超高速トークの星界終極支配者' },
  visual: 'singularity',
  spriteKey: 'xqc',
  baseArchetype: 'boss_sovereign',
  color: '#8b5cf6',
  coreColor: '#38bdf8',
  radius: 64,
  speed: 98,
  phases: [
    {
      untilHpPct: 75,
      speedMul: 1.0,
      damageMul: 1.0,
      attacks: [
        { kind: 'charge', cooldownSec: 5.2, telegraphSec: 0.75, speed: 680, width: 92, durationSec: 0.75, dmg: 1.15 },
        { kind: 'radial_burst', cooldownSec: 2.9, telegraphSec: 0.4, count: 18, speed: 220, dmg: 0.5 },
        { kind: 'teleport', cooldownSec: 6.5, telegraphSec: 0.55, radius: 300 },
      ],
    },
    {
      untilHpPct: 50,
      speedMul: 1.12,
      damageMul: 1.12,
      banner: { 'zh-TW': 'CHAT?! 這什麼鬼東西！全場超頻！', en: 'CHAT?! WHAT IS THIS?! · Hyper Overclock', ja: 'CHAT?! 何だこれは！超高速オーバークロック！' },
      attacks: [
        { kind: 'spiral', cooldownSec: 4.8, telegraphSec: 0.45, count: 8, speed: 215, durationSec: 4, dmg: 0.45 },
        { kind: 'beam_sweep', cooldownSec: 5.4, telegraphSec: 0.85, width: 42, radius: 680, durationSec: 3.2, spreadRad: 6.28, count: 2 },
        { kind: 'pull', cooldownSec: 6.5, telegraphSec: 0.75, radius: 600, durationSec: 2.2, speed: 195 },
      ],
      summon: { enemyId: 'void_seraph', count: 4, everySec: 15 },
    },
    {
      untilHpPct: 25,
      speedMul: 1.24,
      damageMul: 1.24,
      banner: { 'zh-TW': 'GO AGANE!! 爆能電光重砸！', en: 'GO AGANE!! · Juicer Lightning Slam', ja: 'GO AGANE!! 爆能雷光スラム！' },
      attacks: [
        { kind: 'meteor_zones', cooldownSec: 3.8, telegraphSec: 0.95, count: 10, radius: 95, dmg: 1.15 },
        { kind: 'ring_wave', cooldownSec: 3.4, telegraphSec: 0.55, radius: 680, speed: 290, count: 3 },
        { kind: 'charge', cooldownSec: 4.6, telegraphSec: 0.7, speed: 740, width: 98, durationSec: 0.78, count: 2, dmg: 1.25 },
      ],
      summon: { enemyId: 'lunar_golem', count: 3, everySec: 18 },
    },
    {
      untilHpPct: 0,
      speedMul: 1.38,
      damageMul: 1.35,
      enrage: true,
      banner: { 'zh-TW': 'FINAL JUICE · 全宇宙超高速崩壞!!', en: 'FINAL JUICE · Hyper-Speed Rift Collapse!!', ja: 'FINAL JUICE・全宇宙超高速崩壊!!' },
      attacks: [
        { kind: 'spiral', cooldownSec: 3.6, telegraphSec: 0.4, count: 10, speed: 240, durationSec: 4, dmg: 0.45 },
        { kind: 'beam_sweep', cooldownSec: 4.6, telegraphSec: 0.75, width: 46, radius: 720, durationSec: 3.4, spreadRad: 6.28, count: 3 },
        { kind: 'radial_burst', cooldownSec: 2.3, telegraphSec: 0.3, count: 24, speed: 235, dmg: 0.45 },
        { kind: 'slam', cooldownSec: 5.2, telegraphSec: 0.85, radius: 190, dmg: 1.35 },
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
  // Normalize Endless loop 0 onto 4.5x base HP (above Stage 6's 4.0x) and climb steeply each loop
  const stageIdx = boss ? Math.max(0, STAGE_IDS.indexOf(boss.stageId)) : 5;
  const stageBaseMul = STAGE_BOSS_HP_MUL[stageIdx] ?? 4.0;
  const endlessFloorMul = Math.max(1, ENDLESS_BOSS_HP_BASE_MUL / Math.max(0.5, stageBaseMul));
  if (c === 0) return { hpMul: endlessFloorMul, damageMul: 1.1 };
  const damageMul = 1.1 + 0.28 * c;
  if (boss && boss.kind === 'mid') {
    const slot = Math.min(4, Math.max(0, boss.order - 1));
    const rebase = MID_BOSS_HP_BY_SLOT[4] / MID_BOSS_HP_BY_SLOT[slot];
    const growth = 0.85 * (1 + 0.4 * (c - 1) + 0.12 * (c - 1) * (c - 1)) * (1 + 0.05 * slot);
    return {
      hpMul: endlessFloorMul * rebase * growth,
      damageMul: damageMul * (MID_BOSS_DAMAGE_BY_SLOT[4] / MID_BOSS_DAMAGE_BY_SLOT[slot]),
    };
  }
  if (boss && boss.kind === 'final') {
    return { hpMul: endlessFloorMul * (1 + 0.42 * c + 0.12 * c * c), damageMul };
  }
  return { hpMul: endlessFloorMul * (1 + 0.75 * c + 0.25 * c * c), damageMul };
}
