/**
 * Campaign / endless timeline: boss cadence, difficulty ramp and event scheduling.
 * Pure functions + small data; no engine state.
 */
import {
  BOSS_INTERVAL_SEC,
  CAMPAIGN_DURATION_SEC,
  type BossId,
  type DifficultyRampDef,
  type EventScheduleDef,
  type GameEventDef,
  type GameEventId,
  type RunMode,
  type RunPhase,
  type StageCampaignDef,
  type StageId,
} from '../../types/game';
import { CONTENT_DEFAULT_RAMP } from './contentSource';

/** Engine fallback; content's DEFAULT_RAMP (stages.ts) overrides it field by field. */
export const FALLBACK_RAMP: DifficultyRampDef = {
  flatUntilSec: 300,
  hpFlatUntilSec: 180,
  hpPerMin: 0.35,
  hpQuadPerMin2: 0.048,
  hpCubePerMin3: 0.0022,
  damagePerMin: 0.05,
  speedPerMin: 0.012,
  speedCap: 1.6,
  spawnRatePerMin: 0.06,
  spawnRateCap: 3.2,
  maxAliveBase: 140,
  maxAlivePerMin: 11,
  maxAliveCap: 460,
  midBossSpawnMul: 0.55,
  finalBossSpawnMul: 0.7,
  endlessLoopBossMul: 2.2,
};

export const DEFAULT_SCHEDULE: EventScheduleDef = {
  minPerBlock: 2,
  maxPerBlock: 3,
  blockSec: BOSS_INTERVAL_SEC,
  bossClearanceSec: 25,
  minGapSec: 55,
};

/** Seconds before a boss spawn when the HUD warning appears. */
export const BOSS_WARNING_LEAD_SEC = 10;

export interface RampValues {
  minutesPast: number;
  hpMul: number;
  damageMul: number;
  speedMul: number;
  spawnRateMul: number;
  maxAlive: number;
}

export function createRampValues(): RampValues {
  return { minutesPast: 0, hpMul: 1, damageMul: 1, speedMul: 1, spawnRateMul: 1, maxAlive: 140 };
}

export const DEFAULT_RAMP: DifficultyRampDef = { ...FALLBACK_RAMP, ...CONTENT_DEFAULT_RAMP };

export function resolveRamp(override?: Partial<DifficultyRampDef>): DifficultyRampDef {
  return override ? { ...DEFAULT_RAMP, ...override } : { ...DEFAULT_RAMP };
}

export function resolveSchedule(override?: Partial<EventScheduleDef>): EventScheduleDef {
  return override ? { ...DEFAULT_SCHEDULE, ...override } : { ...DEFAULT_SCHEDULE };
}

/** Writes ramp multipliers for `elapsedSec` into `out` (allocation-free). Flat for the opening window. */
export function computeRamp(ramp: DifficultyRampDef, elapsedSec: number, out: RampValues): RampValues {
  const m = Math.max(0, elapsedSec - ramp.flatUntilSec) / 60;
  const hpFlat = ramp.hpFlatUntilSec ?? ramp.flatUntilSec;
  const mHp = Math.max(0, elapsedSec - hpFlat) / 60;
  const cube = ramp.hpCubePerMin3 ?? 0;
  out.minutesPast = m;
  out.hpMul = 1 + ramp.hpPerMin * mHp + ramp.hpQuadPerMin2 * mHp * mHp + cube * mHp * mHp * mHp;
  out.damageMul = 1 + ramp.damagePerMin * m;
  out.speedMul = Math.min(ramp.speedCap, 1 + ramp.speedPerMin * m);
  out.spawnRateMul = Math.min(ramp.spawnRateCap, 1 + ramp.spawnRatePerMin * m);
  out.maxAlive = Math.min(ramp.maxAliveCap, Math.round(ramp.maxAliveBase + ramp.maxAlivePerMin * m));
  return out;
}

export interface ScheduledBoss {
  atSec: number;
  bossId: BossId;
  kind: 'mid' | 'final';
  /** endless: completed 30-min loops when this boss spawns (0 in campaign). */
  loop: number;
}

/**
 * Boss for the n-th boss slot (n >= 1, at n * 300 s).
 * Campaign: n=1..5 mid bosses, n=6 final, nothing after.
 * Endless: cycles mid 1..5, final every 6th slot (every 30 min), forever.
 */
export function bossForSlot(mode: RunMode, campaign: StageCampaignDef, n: number): ScheduledBoss | null {
  if (n < 1) return null;
  const atSec = n * BOSS_INTERVAL_SEC;
  if (mode === 'campaign') {
    if (n <= 5) {
      const id = campaign.midBossIds[(n - 1) % Math.max(1, campaign.midBossIds.length)];
      return id ? { atSec, bossId: id, kind: 'mid', loop: 0 } : null;
    }
    if (n === 6) return { atSec, bossId: campaign.finalBossId, kind: 'final', loop: 0 };
    return null;
  }
  const loop = Math.floor((n - 1) / 6);
  const k = ((n - 1) % 6) + 1;
  if (k === 6) return { atSec, bossId: campaign.finalBossId, kind: 'final', loop };
  const id = campaign.midBossIds[(k - 1) % Math.max(1, campaign.midBossIds.length)];
  return id ? { atSec, bossId: id, kind: 'mid', loop } : null;
}

export function isNearBossMoment(t: number, clearance: number): boolean {
  if (t < BOSS_INTERVAL_SEC - clearance) return false;
  const mod = t % BOSS_INTERVAL_SEC;
  return mod <= clearance || mod >= BOSS_INTERVAL_SEC - clearance;
}

export interface ScheduledEvent {
  atSec: number;
  eventId: GameEventId;
}

/**
 * Auto-schedules events for the window [fromSec, fromSec + 1800): 2-3 per 5-min block,
 * evenly jittered, never within `bossClearanceSec` of a boss moment (multiples of 300 s)
 * and never closer than `minGapSec` to each other. Picks are weighted, avoiding immediate
 * repeats. Deterministic for a given rng.
 */
export function autoScheduleEvents(
  stageId: StageId,
  pool: readonly GameEventDef[],
  schedule: EventScheduleDef,
  fromSec: number,
  rng: () => number
): ScheduledEvent[] {
  const out: ScheduledEvent[] = [];
  const eligibleAll = pool.filter((e) => e.stages === 'all' || e.stages.includes(stageId));
  if (eligibleAll.length === 0) return out;
  const blocks = Math.round(CAMPAIGN_DURATION_SEC / schedule.blockSec);
  let lastId: string | null = null;
  for (let b = 0; b < blocks; b++) {
    const blockStart = fromSec + b * schedule.blockSec;
    const lo = blockStart + (b === 0 && fromSec === 0 ? 40 : schedule.bossClearanceSec);
    const hi = blockStart + schedule.blockSec - schedule.bossClearanceSec;
    const span = hi - lo;
    const want =
      schedule.minPerBlock + Math.floor(rng() * (schedule.maxPerBlock - schedule.minPerBlock + 1));
    const n = Math.max(1, Math.min(want, Math.floor(span / schedule.minGapSec) + 1));
    const slot = span / n;
    for (let i = 0; i < n; i++) {
      const t = Math.round(lo + slot * i + rng() * Math.max(0, slot - schedule.minGapSec * 0.5));
      // weighted pick honouring minElapsedSec, avoiding repeats of the previous event
      let total = 0;
      for (const e of eligibleAll) {
        if ((e.minElapsedSec ?? 0) > t || e.id === lastId) continue;
        total += Math.max(0, e.weight);
      }
      if (total <= 0) continue;
      let r = rng() * total;
      let picked: GameEventDef | null = null;
      for (const e of eligibleAll) {
        if ((e.minElapsedSec ?? 0) > t || e.id === lastId) continue;
        r -= Math.max(0, e.weight);
        if (r <= 0) {
          picked = e;
          break;
        }
      }
      if (!picked) continue;
      // fit the whole event before the next boss moment (minus clearance)
      const latest = blockStart + schedule.blockSec - schedule.bossClearanceSec - picked.durationSec;
      const at = Math.min(t, latest);
      if (at < lo || (out.length > 0 && at - out[out.length - 1].atSec < schedule.minGapSec)) continue;
      lastId = picked.id;
      out.push({ atSec: at, eventId: picked.id });
    }
  }
  return out;
}

/** Filters a fixed content schedule so nothing lands on a boss moment; shifts by `fromSec`. */
export function sanitizeFixedSchedule(
  fixed: ReadonlyArray<{ atSec: number; eventId: GameEventId }>,
  schedule: EventScheduleDef,
  fromSec: number,
  known: (id: string) => boolean
): ScheduledEvent[] {
  const out: ScheduledEvent[] = [];
  const sorted = [...fixed].sort((a, b) => a.atSec - b.atSec);
  for (const e of sorted) {
    if (e.atSec < 0 || e.atSec >= CAMPAIGN_DURATION_SEC) continue;
    if (!known(e.eventId)) continue;
    if (isNearBossMoment(e.atSec, schedule.bossClearanceSec - 1)) continue;
    out.push({ atSec: e.atSec + fromSec, eventId: e.eventId });
  }
  return out;
}

export interface TimerInputs {
  mode: RunMode;
  elapsedSec: number;
  finalBossSpawnedAtSec: number | null;
  finalBossAlive: boolean;
}

export function computeRunPhase(i: TimerInputs): RunPhase {
  if (i.mode === 'endless') return 'endless';
  return i.finalBossSpawnedAtSec !== null ? 'final' : 'countdown';
}

export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m < 10 ? '0' : ''}${m}:${r < 10 ? '0' : ''}${r}`;
}
