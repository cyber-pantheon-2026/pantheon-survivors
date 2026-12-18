import type {
  DifficultyRampDef,
  EnemyArchetypeDef,
  EnemyArchetypeId,
  StageDef,
  StageId,
  StageWave,
} from '../types/game';
import { STAGE_FINAL_BOSS, STAGE_MID_BOSSES } from './bosses';
import { STAGE_EVENT_SCHEDULES, getStageEventPool } from './events';

export const ENEMY_ARCHETYPES: Record<EnemyArchetypeId, EnemyArchetypeDef> = {
  glitch_wisp: {
    id: 'glitch_wisp',
    name: {
      'zh-TW': '錯位靈火',
      en: 'Glitch Wisp',
      ja: 'グリッチ・ウィスプ',
    },
    hp: 26,
    speed: 78,
    damage: 7,
    radius: 13,
    xpValue: 1.5,
    goldChance: 0.08,
    goldValue: 4,
    color: '#7d62c9',
    coreColor: '#efe2ff',
    shape: 'diamond',
  },
  shadow_bat: {
    id: 'shadow_bat',
    name: {
      'zh-TW': '幽影蝠群',
      en: 'Shadow Bat',
      ja: 'シャドウバット',
    },
    hp: 34,
    speed: 108,
    damage: 9,
    radius: 14,
    xpValue: 1.5,
    goldChance: 0.1,
    goldValue: 5,
    color: '#b8457a',
    coreColor: '#ffd3e6',
    shape: 'bat',
  },
  syntax_slime: {
    id: 'syntax_slime',
    name: {
      'zh-TW': '語法史萊姆',
      en: 'Syntax Slime',
      ja: 'シンタックス・スライム',
    },
    hp: 58,
    speed: 66,
    damage: 11,
    radius: 16,
    xpValue: 1,
    goldChance: 0.12,
    goldValue: 6,
    color: '#4f9e78',
    coreColor: '#c9f2da',
    shape: 'slime',
  },
  clockwork_knight: {
    id: 'clockwork_knight',
    name: {
      'zh-TW': '發條聖騎士',
      en: 'Clockwork Knight',
      ja: 'クロックワーク騎士',
    },
    hp: 112,
    speed: 64,
    damage: 15,
    radius: 19,
    xpValue: 0.6,
    goldChance: 0.16,
    goldValue: 10,
    color: '#b07a2a',
    coreColor: '#ffe6a3',
    shape: 'knight',
  },
  neon_drone: {
    id: 'neon_drone',
    name: {
      'zh-TW': '霓虹哨機',
      en: 'Neon Drone',
      ja: 'ネオンドローン',
    },
    hp: 76,
    speed: 88,
    damage: 13,
    radius: 15,
    xpValue: 0.6,
    goldChance: 0.15,
    goldValue: 9,
    color: '#3a9db0',
    coreColor: '#d8f7fb',
    shape: 'drone',
    firesProjectiles: true,
    projectileCooldown: 3.6,
  },
  abyssal_jelly: {
    id: 'abyssal_jelly',
    name: {
      'zh-TW': '深淵水母',
      en: 'Abyssal Jelly',
      ja: 'アビサル・ジェリー',
    },
    hp: 128,
    speed: 74,
    damage: 16,
    radius: 18,
    xpValue: 0.6,
    goldChance: 0.16,
    goldValue: 11,
    color: '#4d78c4',
    coreColor: '#cfe9ff',
    shape: 'jelly',
  },
  void_seraph: {
    id: 'void_seraph',
    name: {
      'zh-TW': '虛空熾天使',
      en: 'Void Seraph',
      ja: 'ヴォイド・セラフ',
    },
    hp: 150,
    speed: 96,
    damage: 19,
    radius: 20,
    xpValue: 0.7,
    goldChance: 0.2,
    goldValue: 14,
    color: '#8f5bc0',
    coreColor: '#fff0b0',
    shape: 'seraph',
    firesProjectiles: true,
    projectileCooldown: 3.0,
  },
  lunar_golem: {
    id: 'lunar_golem',
    name: {
      'zh-TW': '月面巨像',
      en: 'Lunar Golem',
      ja: 'ルナ・ゴーレム',
    },
    hp: 230,
    speed: 56,
    damage: 24,
    radius: 24,
    xpValue: 0.8,
    goldChance: 0.22,
    goldValue: 16,
    color: '#8a8aa3',
    coreColor: '#f4f1ff',
    shape: 'golem',
  },
  miniboss_warden: {
    id: 'miniboss_warden',
    name: {
      'zh-TW': '星界典獄長',
      en: 'Astral Warden',
      ja: '星界の監守者',
    },
    hp: 920,
    speed: 76,
    damage: 24,
    radius: 30,
    xpValue: 75,
    goldChance: 1.0,
    goldValue: 65,
    color: '#c98a2e',
    coreColor: '#fef3c7',
    shape: 'knight',
    isMiniBoss: true,
    firesProjectiles: true,
    projectileCooldown: 3.4,
  },
  boss_bellkeeper: {
    id: 'boss_bellkeeper',
    name: {
      'zh-TW': '黃昏守鐘者・阿爾卡納',
      en: 'Arcana, Twilight Bellkeeper',
      ja: '黄昏の鐘守・アルカナ',
    },
    hp: 2400,
    speed: 82,
    damage: 26,
    radius: 38,
    xpValue: 220,
    goldChance: 1.0,
    goldValue: 150,
    color: '#c98a2e',
    coreColor: '#fffbeb',
    shape: 'boss',
    isBoss: true,
    firesProjectiles: true,
    projectileCooldown: 2.8,
  },
  boss_sentinel: {
    id: 'boss_sentinel',
    name: {
      'zh-TW': '星光中樞哨衛・歐米茄',
      en: 'Omega, Starlight Sentinel',
      ja: '星光中枢哨衛・オメガ',
    },
    hp: 3600,
    speed: 92,
    damage: 30,
    radius: 40,
    xpValue: 280,
    goldChance: 1.0,
    goldValue: 220,
    color: '#3a9db0',
    coreColor: '#ecfeff',
    shape: 'boss',
    isBoss: true,
    firesProjectiles: true,
    projectileCooldown: 2.4,
  },
  boss_leviathan: {
    id: 'boss_leviathan',
    name: {
      'zh-TW': '深淵古鯨・利維坦核心',
      en: 'Leviathan, Abyssal Core',
      ja: '深淵の古鯨・リヴァイアサン',
    },
    hp: 5200,
    speed: 88,
    damage: 34,
    radius: 44,
    xpValue: 350,
    goldChance: 1.0,
    goldValue: 300,
    color: '#4d78c4',
    coreColor: '#e0f2fe',
    shape: 'boss',
    isBoss: true,
    firesProjectiles: true,
    projectileCooldown: 2.2,
  },
  boss_eclipse: {
    id: 'boss_eclipse',
    name: {
      'zh-TW': '月蝕觀測神・瑟琳娜',
      en: 'Selene, Eclipse Watcher',
      ja: '月蝕観測神・セレネ',
    },
    hp: 7000,
    speed: 96,
    damage: 38,
    radius: 44,
    xpValue: 440,
    goldChance: 1.0,
    goldValue: 420,
    color: '#9a6cc8',
    coreColor: '#faf5ff',
    shape: 'boss',
    isBoss: true,
    firesProjectiles: true,
    projectileCooldown: 1.95,
  },
  boss_sovereign: {
    id: 'boss_sovereign',
    name: {
      'zh-TW': '萬神殿裁決君王・帕拉迪姆',
      en: 'Paradigm, Pantheon Sovereign',
      ja: '万神殿の裁決君王・パラダイム',
    },
    hp: 9600,
    speed: 102,
    damage: 44,
    radius: 48,
    xpValue: 600,
    goldChance: 1.0,
    goldValue: 600,
    color: '#d4a03c',
    coreColor: '#ffffff',
    shape: 'boss',
    isBoss: true,
    firesProjectiles: true,
    projectileCooldown: 1.7,
  },
};

// =====================================================================
// Campaign difficulty ramp
// =====================================================================

/**
 * Default ambient ramp (see DifficultyRampDef in types/game.ts).
 * t = minutes past 5:00 elapsed. Flat for the first 5 minutes, then continuous:
 *
 *   elapsed   t    hpMul  dmgMul  spawnRate  maxAlive
 *    5:00     0    1.00   1.00     1.0         50
 *   10:00     5    1.60   1.15     1.5        130
 *   15:00    10    2.40   1.30     2.0        210
 *   20:00    15    3.40   1.45     2.5        290
 *   25:00    20    4.60   1.60     3.0 (cap)  370
 *   30:00    25    6.00   1.75     3.0        420 (cap)
 *  +5:00     30    7.60   1.90     3.0        420      (final-boss count-up keeps ramping)
 *
 * Combined with the per-block waves (0–2 min fodder opener ~2.3/s, 2–5 min ~2.5/s, then
 * 30–40 spawns/s base after 5:00) the arena goes from a handful of enemies at 5:00 to
 * ~50 at 10:00, ~200+ at 20:00 and the 420 cap around 30:00 / count-up.
 */
export const DEFAULT_RAMP: DifficultyRampDef = {
  flatUntilSec: 300,
  hpPerMin: 0.1,
  hpQuadPerMin2: 0.004,
  damagePerMin: 0.03,
  speedPerMin: 0.008,
  speedCap: 1.35,
  spawnRatePerMin: 0.1,
  spawnRateCap: 3.0,
  maxAliveBase: 50,
  maxAlivePerMin: 16,
  maxAliveCap: 420,
  midBossSpawnMul: 0.3,
  finalBossSpawnMul: 0.45,
  endlessLoopBossMul: 0.75,
};

/** Per-stage ramp: later stages ramp slightly steeper and start a bit denser. */
function stageRamp(stageIndex: number): Partial<DifficultyRampDef> {
  const k = stageIndex - 1;
  return {
    hpPerMin: +(DEFAULT_RAMP.hpPerMin + 0.005 * k).toFixed(3),
    damagePerMin: +(DEFAULT_RAMP.damagePerMin + 0.004 * k).toFixed(3),
    maxAliveBase: DEFAULT_RAMP.maxAliveBase + 3 * k,
  };
}

/**
 * Builds 6 ambient waves (one per 5-minute block, elapsed 0..1800). Numeric scaling over
 * time comes from DEFAULT_RAMP; `hpScale` here only carries the per-stage multiplier, and
 * spawn interval/batch tighten mildly per block. The last wave is reused after 30:00.
 * Repeating an id in a roster list weights it.
 */
function buildWaves(
  stageIndex: number,
  rosters: EnemyArchetypeId[][],
  speedBase = 1.0
): StageWave[] {
  const hpMul = [1.0, 1.08, 1.16, 1.25, 1.35, 1.45][stageIndex - 1];
  const intervals = [1.2, 0.6, 0.55, 0.5, 0.5, 0.5];
  const batches = [3, 18, 18, 20, 20, 20];
  // 0:00–2:00 opener on every stage: only fodder, so a level-1 build can always get going.
  const opener: StageWave = {
    startSec: 0,
    endSec: 120,
    spawnInterval: 1.3,
    batchSize: 3,
    enemies: ['glitch_wisp', 'glitch_wisp', 'shadow_bat'],
    hpScale: 1.0,
    speedScale: 1.0,
  };
  const blocks = rosters.map((enemies, i) => ({
    startSec: i === 0 ? 120 : i * 300,
    endSec: (i + 1) * 300,
    spawnInterval: intervals[i],
    batchSize: batches[i],
    enemies,
    // 0–5 min stays gentle on every stage; the stage multiplier applies in full after 5:00.
    hpScale: i === 0 ? +(1 + (hpMul - 1) * 0.4).toFixed(2) : hpMul,
    speedScale: i === 0 ? 1.0 : +(speedBase + i * 0.01).toFixed(2),
  }));
  return [opener, ...blocks];
}

function campaignFor(stageId: StageId, stageIndex: number, clearGoldBonus: number): StageDef['campaign'] {
  return {
    midBossIds: STAGE_MID_BOSSES[stageIndex - 1],
    finalBossId: STAGE_FINAL_BOSS[stageIndex - 1],
    eventIds: getStageEventPool(stageId),
    eventSchedule: STAGE_EVENT_SCHEDULES[stageId],
    ramp: stageRamp(stageIndex),
    schedule: { minPerBlock: 2, maxPerBlock: 3, blockSec: 300, bossClearanceSec: 25, minGapSec: 40 },
    clearGoldBonus,
  };
}

// =====================================================================
// Stages
// =====================================================================

export const STAGES: StageDef[] = [
  {
    id: 'stage_1_twilight_cathedral',
    index: 1,
    isEndless: false,
    durationSec: 1800,
    difficultyStars: 1,
    clearGoldBonus: 600,
    name: {
      'zh-TW': '黃昏聖堂中庭',
      en: 'Twilight Cathedral',
      ja: '黄昏の聖堂中庭',
    },
    subtitle: {
      'zh-TW': '第一幕・殘鐘迴響',
      en: 'Act I · Echoes of the Bell',
      ja: '第一幕・残鐘の残響',
    },
    description: {
      'zh-TW':
        '沐浴在紫金暮色下的古老聖堂石庭。彩繪玻璃投下的光束緩緩掃過地面——金光治癒、緋光灼燒。撐過 30 分鐘，迎戰黃昏守鐘者・阿爾卡納。',
      en: 'An ancient gothic courtyard bathed in violet-gold dusk. Stained-glass light beams sweep the flagstones — gold light heals, crimson light burns. Survive 30 minutes and face Arcana, the Twilight Bellkeeper.',
      ja: '紫金の黄昏に包まれた古の聖堂中庭。ステンドグラスの光が床を掃く——金の光は癒し、緋の光は焼く。30分を生き抜き、黄昏の鐘守アルカナに挑め。',
    },
    theme: {
      bgPrimary: '#150e28',
      bgSecondary: '#1f1538',
      gridColor: 'rgba(223, 192, 123, 0.14)',
      accentGlow: '#dfc07b',
      tileStyle: 'cathedral',
    },
    waves: buildWaves(1, [
      ['glitch_wisp', 'glitch_wisp', 'shadow_bat'],
      ['glitch_wisp', 'shadow_bat', 'syntax_slime'],
      ['shadow_bat', 'syntax_slime', 'clockwork_knight'],
      ['syntax_slime', 'clockwork_knight', 'shadow_bat', 'void_seraph'],
      ['clockwork_knight', 'void_seraph', 'shadow_bat'],
      ['clockwork_knight', 'void_seraph', 'lunar_golem', 'shadow_bat'],
    ]),
    bossSpawns: [],
    campaign: campaignFor('stage_1_twilight_cathedral', 1, 600),
    hazard: {
      kind: 'light_beams',
      name: { 'zh-TW': '彩窗光束', en: 'Stained-Glass Beams', ja: 'ステンドグラスの光' },
      description: {
        'zh-TW': '玫瑰窗投下的光束掃過中庭：金光治癒，緋光灼傷。',
        en: 'Rose-window beams sweep the courtyard: gold light heals, crimson light burns.',
        ja: '薔薇窓の光が中庭を掃く。金の光は癒し、緋の光は焼く。',
      },
      color: '#f472b6',
      accentColor: '#fde68a',
      startSec: 90,
      rampPerBlock: 0.3,
      params: { count: 3, width: 64, length: 1100, speed: 0.3, damage: 3, heal: 4, tickSec: 0.5, healRatio: 0.4 },
    },
    environment: {
      ambient: 'dust_motes',
      palette: { ground: '#1d1433', groundAlt: '#2a1d47', fog: 'rgba(76, 52, 120, 0.35)', light: '#f6d9a0', accent: '#dfc07b' },
      vignette: 0.45,
    },
  },

  {
    id: 'stage_2_neon_arcade',
    index: 2,
    isEndless: false,
    durationSec: 1800,
    difficultyStars: 2,
    clearGoldBonus: 900,
    name: {
      'zh-TW': '霓虹街機迴廊',
      en: 'Neon Arcade',
      ja: 'ネオン・アーケード回廊',
    },
    subtitle: {
      'zh-TW': '第二幕・超頻脈衝',
      en: 'Act II · Overclocked Pulse',
      ja: '第二幕・オーバークロック',
    },
    description: {
      'zh-TW':
        '無盡延伸的霓虹街機與高速數據管線。地面上的雷射軌道會在預警後啟動並來回平移，遠程霓虹哨機交織火力網，考驗走位與清場節奏。',
      en: 'An endless neon arcade threaded with data pipelines. Laser lanes arm after a warning flash and slide across the floor while Neon Drones weave crossfire — positioning is everything.',
      ja: '果てしなく続くネオンのアーケード。予告の後にレーザーレーンが起動して床を横切り、ネオンドローンが弾幕を張る。立ち回りがすべて。',
    },
    theme: {
      bgPrimary: '#0c1528',
      bgSecondary: '#12213d',
      gridColor: 'rgba(56, 189, 248, 0.16)',
      accentGlow: '#38bdf8',
      tileStyle: 'circuit',
    },
    waves: buildWaves(2, [
      ['glitch_wisp', 'glitch_wisp', 'glitch_wisp', 'shadow_bat', 'shadow_bat', 'neon_drone'],
      ['glitch_wisp', 'syntax_slime', 'neon_drone'],
      ['syntax_slime', 'neon_drone', 'clockwork_knight'],
      ['neon_drone', 'clockwork_knight', 'shadow_bat', 'abyssal_jelly'],
      ['neon_drone', 'clockwork_knight', 'void_seraph'],
      ['neon_drone', 'void_seraph', 'lunar_golem', 'clockwork_knight'],
    ], 1.02),
    bossSpawns: [],
    campaign: campaignFor('stage_2_neon_arcade', 2, 900),
    hazard: {
      kind: 'laser_grid',
      name: { 'zh-TW': '雷射網格', en: 'Laser Grid', ja: 'レーザーグリッド' },
      description: {
        'zh-TW': '預警閃爍後啟動的移動雷射軌道，會同時灼傷玩家與敵人。',
        en: 'Moving laser lanes that arm after a warning flash — they burn you and enemies alike.',
        ja: '予告の点滅後に起動する移動レーザー。プレイヤーも敵も焼き払う。',
      },
      color: '#22d3ee',
      accentColor: '#f0abfc',
      startSec: 90,
      rampPerBlock: 0.3,
      params: { count: 3, width: 30, length: 1600, speed: 60, damage: 5, tickSec: 0.5, intervalSec: 7, telegraphSec: 1.3, activeSec: 2.0, affectsEnemies: true },
    },
    environment: {
      ambient: 'neon_sparks',
      palette: { ground: '#0b1426', groundAlt: '#111f3a', fog: 'rgba(14, 116, 144, 0.28)', light: '#7dd3fc', accent: '#f0abfc' },
      vignette: 0.4,
    },
  },

  {
    id: 'stage_3_abyssal_trench',
    index: 3,
    isEndless: false,
    durationSec: 1800,
    difficultyStars: 3,
    clearGoldBonus: 1250,
    name: {
      'zh-TW': '深淵數據海溝',
      en: 'Abyssal Trench',
      ja: '深淵データ海溝',
    },
    subtitle: {
      'zh-TW': '第三幕・蒼藍脈動',
      en: 'Act III · Bioluminescent Deep',
      ja: '第三幕・蒼藍の脈動',
    },
    description: {
      'zh-TW':
        '沉睡在萬米資料海洋底部的發光海溝。周期轉向的洋流會推動你的身體，視野被深海黑暗壓縮，水母與巨像從暗處湧來，直到古鯨核心甦醒。',
      en: 'A bioluminescent trench fathoms below the data ocean. Shifting currents shove you around and the darkness shrinks your vision as jellies and golems drift in — until the Leviathan wakes.',
      ja: 'データ深海の底に眠る発光海溝。向きを変える海流が体を押し流し、闇が視界を狭める。水母と巨像が迫り、やがて古鯨が目覚める。',
    },
    theme: {
      bgPrimary: '#081829',
      bgSecondary: '#0f2742',
      gridColor: 'rgba(90, 169, 230, 0.16)',
      accentGlow: '#5aa9e6',
      tileStyle: 'abyss',
    },
    waves: buildWaves(3, [
      ['glitch_wisp', 'glitch_wisp', 'glitch_wisp', 'shadow_bat', 'shadow_bat', 'abyssal_jelly'],
      ['syntax_slime', 'abyssal_jelly', 'shadow_bat'],
      ['abyssal_jelly', 'syntax_slime', 'neon_drone'],
      ['abyssal_jelly', 'clockwork_knight', 'neon_drone'],
      ['abyssal_jelly', 'lunar_golem', 'void_seraph'],
      ['abyssal_jelly', 'lunar_golem', 'void_seraph', 'neon_drone'],
    ], 0.98),
    bossSpawns: [],
    campaign: campaignFor('stage_3_abyssal_trench', 3, 1250),
    hazard: {
      kind: 'water_current',
      name: { 'zh-TW': '深淵洋流', en: 'Abyssal Currents', ja: '深淵の海流' },
      description: {
        'zh-TW': '每隔數秒轉向的洋流推動你與敵人，深海黑暗限制了視野。',
        en: 'Currents that shift direction every few seconds push you and enemies; the dark limits your vision.',
        ja: '数秒ごとに向きを変える海流があなたと敵を押し流し、闇が視界を奪う。',
      },
      color: '#38bdf8',
      accentColor: '#0ea5e9',
      startSec: 90,
      rampPerBlock: 0.25,
      params: { strength: 60, intervalSec: 10, telegraphSec: 2, visionRadius: 420, affectsEnemies: true },
    },
    environment: {
      ambient: 'bubbles',
      palette: { ground: '#071a2c', groundAlt: '#0c2a45', fog: 'rgba(8, 47, 73, 0.5)', light: '#67e8f9', accent: '#5aa9e6' },
      vignette: 0.6,
    },
  },

  {
    id: 'stage_4_lunar_ark',
    index: 4,
    isEndless: false,
    durationSec: 1800,
    difficultyStars: 4,
    clearGoldBonus: 1650,
    name: {
      'zh-TW': '月面方舟觀測站',
      en: 'Lunar Ark',
      ja: '月面方舟観測ステーション',
    },
    subtitle: {
      'zh-TW': '第四幕・銀月蝕刻',
      en: 'Act IV · Silver Eclipse',
      ja: '第四幕・銀月の蝕',
    },
    description: {
      'zh-TW':
        '高懸於寂靜星海之上的銀色環狀方舟。低重力讓每一步都帶著慣性漂移，隕石不時砸落月面，月蝕觀測神在軌道上靜靜凝視。',
      en: 'A silent silver ring-ark suspended above the stars. Low gravity turns every step into a drift, meteors pound the regolith, and the Eclipse Watcher gazes down from orbit.',
      ja: '静寂の星海に浮かぶ銀の環状方舟。低重力で一歩ごとに慣性が残り、隕石が月面を打つ。月蝕観測神が軌道から見下ろしている。',
    },
    theme: {
      bgPrimary: '#131326',
      bgSecondary: '#1e1d3b',
      gridColor: 'rgba(196, 181, 253, 0.16)',
      accentGlow: '#c084fc',
      tileStyle: 'lunar',
    },
    waves: buildWaves(4, [
      ['glitch_wisp', 'glitch_wisp', 'shadow_bat', 'shadow_bat', 'shadow_bat', 'syntax_slime'],
      ['shadow_bat', 'syntax_slime', 'clockwork_knight'],
      ['clockwork_knight', 'lunar_golem', 'shadow_bat'],
      ['lunar_golem', 'void_seraph', 'neon_drone'],
      ['lunar_golem', 'void_seraph', 'abyssal_jelly'],
      ['lunar_golem', 'lunar_golem', 'void_seraph', 'neon_drone'],
    ], 1.0),
    bossSpawns: [],
    campaign: campaignFor('stage_4_lunar_ark', 4, 1650),
    hazard: {
      kind: 'meteor_impacts',
      name: { 'zh-TW': '低重力隕擊', en: 'Low-Gravity Meteors', ja: '低重力隕石' },
      description: {
        'zh-TW': '低重力讓移動帶有慣性漂移；注意地面的隕石落點預警。',
        en: 'Low gravity makes movement drift; watch for meteor impact warnings on the ground.',
        ja: '低重力で移動が滑る。地面の隕石落下予告に注意。',
      },
      color: '#cbd5e1',
      accentColor: '#fb923c',
      startSec: 90,
      rampPerBlock: 0.3,
      params: { count: 2, radius: 85, damage: 11, intervalSec: 4.5, telegraphSec: 1.5, driftFriction: 4, affectsEnemies: true },
    },
    environment: {
      ambient: 'moon_dust',
      palette: { ground: '#17172b', groundAlt: '#232241', fog: 'rgba(148, 163, 184, 0.18)', light: '#e2e8f0', accent: '#c084fc' },
      vignette: 0.5,
    },
  },

  {
    id: 'stage_5_pantheon_throne',
    index: 5,
    isEndless: false,
    durationSec: 1800,
    difficultyStars: 5,
    clearGoldBonus: 2100,
    name: {
      'zh-TW': '星界萬神殿王座',
      en: 'Pantheon Throne',
      ja: '星界パンテオン王座',
    },
    subtitle: {
      'zh-TW': '第五幕・神域加冕',
      en: 'Act V · Crown of the Pantheon',
      ja: '第五幕・神域の戴冠',
    },
    description: {
      'zh-TW':
        '群星交會的萬神殿最高大理石神座。神柱環繞旋轉、審判之環接連落下，唯有擊敗裁決君王・帕拉迪姆，方能贏得星界最高榮耀。',
      en: 'The marble apex where all constellations converge. Divine pillars orbit the throne and judgment rings fall in sequence — defeat Paradigm, the Pantheon Sovereign, to claim the highest glory.',
      ja: '全星座が交わる万神殿の玉座。神柱が周回し審判の環が次々と落ちる。裁決君王パラダイムを倒し、星界最高の栄誉を掴め。',
    },
    theme: {
      bgPrimary: '#1a1026',
      bgSecondary: '#2a1a3d',
      gridColor: 'rgba(247, 223, 164, 0.18)',
      accentGlow: '#f7dfa4',
      tileStyle: 'throne',
    },
    waves: buildWaves(5, [
      ['glitch_wisp', 'glitch_wisp', 'glitch_wisp', 'shadow_bat', 'shadow_bat', 'syntax_slime'],
      ['syntax_slime', 'clockwork_knight', 'void_seraph'],
      ['clockwork_knight', 'void_seraph', 'neon_drone'],
      ['void_seraph', 'lunar_golem', 'clockwork_knight'],
      ['void_seraph', 'lunar_golem', 'abyssal_jelly', 'neon_drone'],
      ['void_seraph', 'lunar_golem', 'lunar_golem', 'clockwork_knight'],
    ], 1.03),
    bossSpawns: [],
    campaign: campaignFor('stage_5_pantheon_throne', 5, 2100),
    hazard: {
      kind: 'divine_pillars',
      name: { 'zh-TW': '神罰之柱', en: 'Divine Pillars', ja: '神罰の柱' },
      description: {
        'zh-TW': '環繞旋轉的神柱碰觸即傷，審判之環會在預警後落下。',
        en: 'Orbiting divine pillars burn on contact; judgment rings slam down after a warning.',
        ja: '周回する神柱は触れると傷を負う。審判の環は予告の後に落ちる。',
      },
      color: '#fde68a',
      accentColor: '#f59e0b',
      startSec: 90,
      rampPerBlock: 0.3,
      params: { count: 4, radius: 32, length: 320, width: 70, speed: 0.55, damage: 7, tickSec: 0.5, intervalSec: 8, telegraphSec: 1.5, activeSec: 0.8 },
    },
    environment: {
      ambient: 'gold_petals',
      palette: { ground: '#1d122b', groundAlt: '#2c1c42', fog: 'rgba(120, 90, 40, 0.22)', light: '#fde68a', accent: '#f7dfa4' },
      vignette: 0.4,
    },
  },

  {
    id: 'endless_astral_rift',
    index: 6,
    isEndless: false,
    durationSec: 1800,
    difficultyStars: 6,
    clearGoldBonus: 2700,
    name: {
      'zh-TW': '星界裂隙',
      en: 'Astral Rift',
      ja: '星界裂隙',
    },
    subtitle: {
      'zh-TW': '第六幕・奇點彼方',
      en: 'Act VI · Beyond the Singularity',
      ja: '第六幕・特異点の彼方',
    },
    description: {
      'zh-TW':
        '萬神殿之外、時空崩解的星雲裂隙。重力井在場上游移，同時拉扯你與敵人——善用它聚怪，或被它吞噬。裂隙之主・奇點在終點等待。',
      en: 'Beyond the Pantheon lies a nebula where spacetime unravels. Drifting gravity wells drag you and enemies alike — use them to clump foes, or be swallowed. Singularity awaits at the end.',
      ja: '万神殿の彼方、時空が崩れる星雲の裂け目。漂う重力井戸があなたも敵も引き寄せる——敵をまとめるか、呑まれるか。裂隙の主シンギュラリティが待つ。',
    },
    theme: {
      bgPrimary: '#110a24',
      bgSecondary: '#201140',
      gridColor: 'rgba(167, 139, 250, 0.18)',
      accentGlow: '#a78bfa',
      tileStyle: 'rift',
    },
    waves: buildWaves(6, [
      ['glitch_wisp', 'glitch_wisp', 'shadow_bat', 'shadow_bat', 'syntax_slime', 'neon_drone'],
      ['shadow_bat', 'syntax_slime', 'neon_drone', 'clockwork_knight'],
      ['clockwork_knight', 'abyssal_jelly', 'void_seraph'],
      ['void_seraph', 'lunar_golem', 'abyssal_jelly', 'neon_drone'],
      ['void_seraph', 'lunar_golem', 'clockwork_knight', 'neon_drone'],
      ['void_seraph', 'lunar_golem', 'abyssal_jelly', 'lunar_golem'],
    ], 1.05),
    bossSpawns: [],
    campaign: campaignFor('endless_astral_rift', 6, 2700),
    hazard: {
      kind: 'gravity_wells',
      name: { 'zh-TW': '重力井', en: 'Gravity Wells', ja: '重力井戸' },
      description: {
        'zh-TW': '游移的重力井吸引你與敵人，核心會造成傷害。',
        en: 'Drifting gravity wells pull in you and enemies; their cores deal damage.',
        ja: '漂う重力井戸があなたと敵を引き寄せ、中心はダメージを与える。',
      },
      color: '#a78bfa',
      accentColor: '#1e1b4b',
      startSec: 90,
      rampPerBlock: 0.3,
      params: { count: 2, radius: 280, strength: 70, damage: 4, tickSec: 0.5, intervalSec: 14, speed: 40, affectsEnemies: true },
    },
    environment: {
      ambient: 'star_motes',
      palette: { ground: '#120b26', groundAlt: '#1f1240', fog: 'rgba(91, 33, 182, 0.3)', light: '#c4b5fd', accent: '#a78bfa' },
      vignette: 0.55,
    },
  },
];

export function getStageById(id: StageId): StageDef {
  return STAGES.find((stage) => stage.id === id) ?? STAGES[0];
}
