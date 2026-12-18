/**
 * Content registry: resolves campaign data (bosses, chests, events, hazards) for a stage.
 * Content-authored data (src/data/bosses.ts, src/data/events.ts, StageDef.campaign/hazard)
 * always wins; the generated fallbacks below only fill gaps so the engine never crashes on
 * incomplete data.
 */
import { ENEMY_ARCHETYPES } from '../../data/stages';
import { BOSSES as CONTENT_BOSSES, REWARD_CHESTS as CONTENT_CHESTS } from './contentSource';
import { GAME_EVENTS as CONTENT_EVENTS } from './contentSource';
import type {
  BossAttackDef,
  BossDef,
  BossId,
  EnemyArchetypeId,
  GameEventDef,
  GameEventKind,
  HazardKind,
  LocalizedText,
  RewardChestDef,
  RewardChestId,
  StageCampaignDef,
  StageDef,
  StageHazardDef,
} from '../../types/game';

const L = (zh: string, en: string, ja: string): LocalizedText => ({ 'zh-TW': zh, en, ja });

// ---------------- Chests ----------------

export const FALLBACK_CHESTS: Record<RewardChestId, RewardChestDef> = {
  common: {
    id: 'common',
    tier: 'common',
    name: L('星界寶箱', 'Pantheon Chest', '星界の宝箱'),
    color: '#f7dfa4',
    guaranteed: [{ kind: 'multi_level_up', amount: 1, weight: 1 }],
    rolls: 1,
    pool: [
      { kind: 'big_gold', amount: 120, weight: 3 },
      { kind: 'full_heal', amount: 0.4, weight: 2 },
      { kind: 'magnet', amount: 1, weight: 1 },
    ],
  },
  rare: {
    id: 'rare',
    tier: 'rare',
    name: L('蒼星秘寶箱', 'Azure Relic Chest', '蒼星の秘宝箱'),
    color: '#7dd3fc',
    guaranteed: [{ kind: 'multi_level_up', amount: 2, weight: 1 }],
    rolls: 2,
    pool: [
      { kind: 'extra_slot', amount: 1, weight: 3 },
      { kind: 'weapon_evolution', amount: 2, weight: 3 },
      { kind: 'big_gold', amount: 250, weight: 2 },
      { kind: 'full_heal', amount: 1, weight: 2 },
      { kind: 'max_hp_up', amount: 25, weight: 1 },
    ],
  },
  epic: {
    id: 'epic',
    tier: 'epic',
    name: L('紫晶神諭箱', 'Amethyst Oracle Chest', '紫晶の神託箱'),
    color: '#c4b5fd',
    guaranteed: [
      { kind: 'multi_level_up', amount: 3, weight: 1 },
      { kind: 'extra_slot', amount: 1, weight: 1 },
    ],
    rolls: 2,
    pool: [
      { kind: 'weapon_evolution', amount: 3, weight: 3 },
      { kind: 'might_up', amount: 0.12, weight: 2 },
      { kind: 'big_gold', amount: 400, weight: 2 },
      { kind: 'max_hp_up', amount: 40, weight: 2 },
      { kind: 'full_heal', amount: 1, weight: 1 },
    ],
  },
  legendary: {
    id: 'legendary',
    tier: 'legendary',
    name: L('萬神殿聖遺物', 'Pantheon Legendary Reliquary', '万神殿の聖遺物'),
    color: '#fde68a',
    guaranteed: [
      { kind: 'multi_level_up', amount: 4, weight: 1 },
      { kind: 'weapon_evolution', amount: 4, weight: 1 },
      { kind: 'full_heal', amount: 1, weight: 1 },
    ],
    rolls: 2,
    pool: [
      { kind: 'extra_slot', amount: 1, weight: 2 },
      { kind: 'revive', amount: 1, weight: 1 },
      { kind: 'might_up', amount: 0.2, weight: 2 },
      { kind: 'big_gold', amount: 800, weight: 2 },
    ],
  },
};

// ---------------- Events ----------------

function ev(
  id: string,
  kind: GameEventKind,
  name: LocalizedText,
  description: LocalizedText,
  icon: string,
  color: string,
  durationSec: number,
  weight: number,
  params: GameEventDef['params'],
  minElapsedSec = 0
): GameEventDef {
  return { id, kind, stages: 'all', name, description, icon, color, durationSec, weight, params, minElapsedSec };
}

export const FALLBACK_EVENTS: Record<string, GameEventDef> = {
  treasure_runner: ev(
    'treasure_runner',
    'treasure_runner',
    L('黃金寶藏行者', 'Golden Treasure Runner', '黄金の宝運び'),
    L('擊倒逃竄的黃金行者，奪取戰利品！', 'Catch the fleeing golden runner for loot!', '逃げる黄金の宝運びを倒して戦利品を奪え！'),
    '💰',
    '#fbbf24',
    20,
    3,
    { count: 1, hp: 260, speed: 150, goldValue: 30, rewardChestId: 'common' }
  ),
  encirclement: ev(
    'encirclement',
    'encirclement',
    L('包圍之環', 'Encirclement Ring', '包囲の環'),
    L('敵群從四面八方收緊包圍！', 'A wall of enemies closes in from every side!', '四方から敵の壁が迫る！'),
    '⭕',
    '#f87171',
    25,
    3,
    { count: 36, radius: 520 },
    60
  ),
  elite_wave: ev(
    'elite_wave',
    'elite_wave',
    L('精英來襲', 'Elite Wave', 'エリート襲来'),
    L('強化精英部隊出現，擊倒可獲得額外經驗。', 'Empowered elites appear — extra XP on kill.', '強化エリート出現。撃破で追加経験値。'),
    '⚔',
    '#f59e0b',
    35,
    3,
    { count: 5, hpMul: 6, damageMul: 1.5 },
    90
  ),
  blood_moon: ev(
    'blood_moon',
    'blood_moon',
    L('血月', 'Blood Moon', 'ブラッドムーン'),
    L('60 秒內敵人生成 ×2、經驗 ×2。', 'For 60 s: 2× spawns, 2× XP.', '60秒間：敵出現×2、経験値×2。'),
    '🌕',
    '#dc2626',
    60,
    2,
    { spawnMul: 2, xpMul: 2 },
    120
  ),
  meteor_shower: ev(
    'meteor_shower',
    'meteor_shower',
    L('流星雨', 'Meteor Shower', '流星雨'),
    L('注意地面預警，閃避墜落的流星！', 'Watch the warning zones and dodge the impacts!', '警告範囲を見て落下する流星を避けろ！'),
    '☄',
    '#fb923c',
    20,
    3,
    { count: 4, intervalSec: 1.4, radius: 80, damage: 22, telegraphSec: 1.2 }
  ),
  charge_shrine: ev(
    'charge_shrine',
    'charge_shrine',
    L('充能聖壇', 'Charge Shrine', 'チャージ祭壇'),
    L('站在聖壇圈內充能以獲得寶箱。', 'Stand inside the shrine circle to charge it for a chest.', '祭壇の円内に立ち続けて宝箱を得よ。'),
    '✨',
    '#a78bfa',
    40,
    3,
    { radius: 95, chargeSec: 8, rewardChestId: 'common' }
  ),
  supply_drop: ev(
    'supply_drop',
    'supply_drop',
    L('補給空投', 'Supply Drop', '補給投下'),
    L('有守衛的補給箱降落了！', 'A guarded supply chest has landed!', '護衛付きの補給箱が投下された！'),
    '📦',
    '#34d399',
    35,
    2,
    { count: 8, rewardChestId: 'common' }
  ),
  curse_totem: ev(
    'curse_totem',
    'curse_totem',
    L('詛咒圖騰', 'Curse Totem', '呪いのトーテム'),
    L('摧毀圖騰，否則敵人持續強化！', 'Destroy the totem or enemies stay empowered!', 'トーテムを壊さないと敵が強化され続ける！'),
    '🗿',
    '#a855f7',
    40,
    2,
    { hp: 900, buffMul: 1.35, rewardChestId: 'common' },
    120
  ),
  rift_portals: ev(
    'rift_portals',
    'rift_portals',
    L('裂隙傳送門', 'Rift Portals', 'リフトポータル'),
    L('摧毀不斷湧出敵人的傳送門！', 'Destroy the portals spewing enemies!', '敵を吐き出すポータルを破壊せよ！'),
    '🌀',
    '#22d3ee',
    45,
    2,
    { count: 3, hp: 700, intervalSec: 1.6, rewardChestId: 'rare' },
    180
  ),
  swarm_rush: ev(
    'swarm_rush',
    'swarm_rush',
    L('蜂群突襲', 'Swarm Rush', 'スウォームラッシュ'),
    L('大量高速敵人從一側衝來！', 'A fast swarm charges in from one side!', '高速の群れが一方向から突撃！'),
    '💨',
    '#38bdf8',
    15,
    2,
    { count: 40, speed: 1.8 }
  ),
  hazard_surge: ev(
    'hazard_surge',
    'hazard_surge',
    L('環境暴走', 'Hazard Surge', '環境暴走'),
    L('場地機關暫時強化！', 'The arena hazard surges in power!', 'ステージギミックが一時的に強化！'),
    '⚡',
    '#e879f9',
    25,
    1,
    { buffMul: 1.8 },
    150
  ),
};

// ---------------- Hazards ----------------

const HAZARD_BY_TILE: Record<string, StageHazardDef> = {
  cathedral: {
    kind: 'light_beams',
    name: L('彩窗光束', 'Stained-Glass Beams', 'ステンドグラスの光'),
    description: L('掃過的光束：紅光灼傷、金光治癒。', 'Sweeping beams: crimson burns, gold heals.', '掃引する光：紅は焼き、金は癒す。'),
    color: '#f472b6',
    accentColor: '#fde68a',
    params: { count: 3, width: 46, length: 900, speed: 0.32, damage: 9, heal: 4, tickSec: 0.5, healRatio: 0.34 },
  },
  circuit: {
    kind: 'laser_grid',
    name: L('雷射網格', 'Laser Grid', 'レーザーグリッド'),
    description: L('預警後啟動的移動雷射軌道。', 'Moving laser lanes that arm after a warning.', '警告後に起動する移動レーザー。'),
    color: '#22d3ee',
    accentColor: '#f0abfc',
    params: { count: 3, width: 26, length: 1600, speed: 60, damage: 14, intervalSec: 6, telegraphSec: 1.3, activeSec: 2.2 },
  },
  abyss: {
    kind: 'water_current',
    name: L('深淵洋流', 'Abyssal Currents', '深淵の海流'),
    description: L('洋流推動你，視野受限。', 'Currents push you around; vision is reduced.', '海流に押し流され、視界が狭まる。'),
    color: '#38bdf8',
    accentColor: '#0ea5e9',
    params: { strength: 95, intervalSec: 9, visionRadius: 430, affectsEnemies: true },
  },
  lunar: {
    kind: 'meteor_impacts',
    name: L('低重力隕擊', 'Low-Gravity Meteors', '低重力隕石'),
    description: L('低重力漂移，小心隕石落點。', 'Low-gravity drift; mind the meteor impacts.', '低重力で滑る。隕石の落下に注意。'),
    color: '#cbd5e1',
    accentColor: '#fb923c',
    params: { count: 2, radius: 70, damage: 18, intervalSec: 3.2, telegraphSec: 1.3, driftFriction: 5 },
  },
  throne: {
    kind: 'divine_pillars',
    name: L('神罰之柱', 'Divine Pillars', '神罰の柱'),
    description: L('旋轉的神柱與審判之環。', 'Rotating divine pillars and judgment rings.', '回転する神柱と審判の輪。'),
    color: '#fde68a',
    accentColor: '#f59e0b',
    params: { count: 4, radius: 30, length: 300, speed: 0.6, damage: 16, intervalSec: 7, telegraphSec: 1.4, width: 60 },
  },
  rift: {
    kind: 'gravity_wells',
    name: L('重力井', 'Gravity Wells', '重力井戸'),
    description: L('重力井吸引你與敵人。', 'Gravity wells pull you and enemies in.', '重力井戸があなたと敵を引き寄せる。'),
    color: '#a78bfa',
    accentColor: '#1e1b4b',
    params: { count: 2, radius: 260, strength: 120, damage: 10, tickSec: 0.5, intervalSec: 12, affectsEnemies: true },
  },
};

// ---------------- Bosses ----------------

function fallbackAttacks(order: number, final: boolean): BossDef['phases'] {
  const base = 12 + order * 4;
  const p1: BossAttackDef[] = [
    { kind: 'aimed_spread', cooldownSec: 3.2, telegraphSec: 0.7, damage: base, count: 5, speed: 260, spreadRad: 0.9 },
    { kind: 'slam', cooldownSec: 5, telegraphSec: 1.1, damage: base * 1.4, radius: 110 },
    { kind: 'charge', cooldownSec: 6.5, telegraphSec: 0.9, damage: base * 1.2, radius: 60, length: 520, speed: 900 },
  ];
  const p2: BossAttackDef[] = [
    { kind: 'radial_burst', cooldownSec: 3.4, telegraphSec: 0.8, damage: base, count: 14 + order * 2, speed: 230 },
    { kind: 'meteor_rain', cooldownSec: 5.5, telegraphSec: 1.2, damage: base * 1.3, count: 4 + Math.floor(order / 2), radius: 80 },
    { kind: 'summon', cooldownSec: 9, telegraphSec: 0.8, damage: 0, count: 5, summonId: 'clockwork_knight' },
  ];
  const phases: BossDef['phases'] = [
    { hpThreshold: 1, attacks: p1 },
    { hpThreshold: 0.5, attacks: [...p1.slice(0, 1), ...p2], speedMul: 1.15, cooldownMul: 0.85 },
  ];
  if (final) {
    phases[1].hpThreshold = 0.66;
    phases.push({
      hpThreshold: 0.33,
      enraged: true,
      speedMul: 1.3,
      damageMul: 1.25,
      cooldownMul: 0.7,
      attacks: [
        { kind: 'spiral', cooldownSec: 6, telegraphSec: 0.6, damage: base, count: 48, speed: 210, durationSec: 3 },
        { kind: 'laser_sweep', cooldownSec: 7, telegraphSec: 1.2, damage: base * 1.6, radius: 34, length: 760, durationSec: 2.4, spreadRad: 2.6 },
        { kind: 'nova', cooldownSec: 5, telegraphSec: 1.2, damage: base * 1.8, radius: 210 },
        { kind: 'pull', cooldownSec: 9, telegraphSec: 0.8, damage: 0, radius: 600, speed: 140, durationSec: 2.5 },
        ...p2.slice(0, 2),
      ],
    });
  }
  return phases;
}

const MID_BASES: EnemyArchetypeId[] = ['miniboss_warden', 'boss_bellkeeper', 'boss_sentinel', 'boss_leviathan', 'boss_eclipse'];
const MID_HP = [2600, 6000, 11500, 19000, 29000];

function fallbackBoss(stage: StageDef, kind: 'mid' | 'final', order: number): BossDef {
  const legacyFinal = stage.bossSpawns.find((b) => b.isFinalBoss)?.enemyId ?? 'boss_sovereign';
  const archId: EnemyArchetypeId = kind === 'final' ? legacyFinal : MID_BASES[(order - 1) % MID_BASES.length];
  const arch = ENEMY_ARCHETYPES[archId];
  const stageMul = 1 + (stage.index - 1) * 0.35;
  return {
    id: `${stage.id}__${kind}_${order}`,
    stageId: stage.id,
    kind,
    order,
    name: arch.name,
    title:
      kind === 'final'
        ? L('最終頭目', 'Final Boss', '最終ボス')
        : L(`第 ${order} 守門者`, `Gatekeeper ${order}`, `第${order}の門番`),
    baseArchetype: archId,
    hp: Math.round((kind === 'final' ? 90000 : MID_HP[order - 1]) * stageMul),
    radius: kind === 'final' ? 64 : 44 + order * 2,
    speed: kind === 'final' ? 70 : 78,
    contactDamage: Math.round((kind === 'final' ? 34 : 16 + order * 3) * (1 + (stage.index - 1) * 0.15)),
    color: arch.color,
    coreColor: arch.coreColor,
    xpValue: kind === 'final' ? 400 : 60 + order * 30,
    goldValue: kind === 'final' ? 300 : 40 + order * 20,
    phases: fallbackAttacks(order, kind === 'final'),
    chestId: kind === 'final' ? 'legendary' : order >= 5 ? 'epic' : order >= 2 ? 'rare' : 'rare',
  };
}

// ---------------- Resolution ----------------

export interface ResolvedStageContent {
  campaign: StageCampaignDef;
  bosses: Map<BossId, BossDef>;
  events: Map<string, GameEventDef>;
  eventPool: GameEventDef[];
  chests: Map<RewardChestId, RewardChestDef>;
  hazard: StageHazardDef | null;
}

export function resolveStageContent(stage: StageDef): ResolvedStageContent {
  const bosses = new Map<BossId, BossDef>();
  for (const id in CONTENT_BOSSES) bosses.set(id, CONTENT_BOSSES[id]);

  const chests = new Map<RewardChestId, RewardChestDef>();
  for (const id in FALLBACK_CHESTS) chests.set(id, FALLBACK_CHESTS[id]);
  for (const id in CONTENT_CHESTS) chests.set(id, CONTENT_CHESTS[id]);

  const events = new Map<string, GameEventDef>();
  for (const id in FALLBACK_EVENTS) events.set(id, FALLBACK_EVENTS[id]);
  for (const id in CONTENT_EVENTS) events.set(id, CONTENT_EVENTS[id]);

  const c = stage.campaign;
  const midBossIds: BossId[] = [];
  for (let k = 1; k <= 5; k++) {
    const wanted = c?.midBossIds?.[k - 1];
    if (wanted && bosses.has(wanted)) {
      midBossIds.push(wanted);
    } else {
      // Content boss for this stage/order if present, else generated fallback.
      let found: BossDef | undefined;
      for (const b of bosses.values()) {
        if (b.stageId === stage.id && b.kind === 'mid' && b.order === k) found = b;
      }
      const def = found ?? fallbackBoss(stage, 'mid', k);
      bosses.set(def.id, def);
      midBossIds.push(def.id);
    }
  }
  let finalBossId = c?.finalBossId;
  if (!finalBossId || !bosses.has(finalBossId)) {
    let found: BossDef | undefined;
    for (const b of bosses.values()) {
      if (b.stageId === stage.id && b.kind === 'final') found = b;
    }
    const def = found ?? fallbackBoss(stage, 'final', 6);
    bosses.set(def.id, def);
    finalBossId = def.id;
  }

  let eventIds = (c?.eventIds ?? []).filter((id) => events.has(id));
  if (eventIds.length === 0) {
    eventIds = [];
    for (const e of events.values()) {
      if (e.stages === 'all' || e.stages.includes(stage.id)) eventIds.push(e.id);
    }
  }
  const eventPool = eventIds.map((id) => events.get(id)!).filter(Boolean);

  const hazard =
    stage.hazard === null ? null : stage.hazard ?? HAZARD_BY_TILE[stage.theme.tileStyle] ?? null;

  return {
    campaign: {
      midBossIds,
      finalBossId,
      eventIds,
      eventSchedule: c?.eventSchedule,
      ramp: c?.ramp,
      schedule: c?.schedule,
      clearGoldBonus: c?.clearGoldBonus,
    },
    bosses,
    events,
    eventPool,
    chests,
    hazard,
  };
}

export function isHazardKind(k: string): k is HazardKind {
  return (
    k === 'light_beams' ||
    k === 'laser_grid' ||
    k === 'water_current' ||
    k === 'meteor_impacts' ||
    k === 'divine_pillars' ||
    k === 'gravity_wells'
  );
}
