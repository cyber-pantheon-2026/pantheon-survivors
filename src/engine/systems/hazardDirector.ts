/**
 * Generic stage hazard behaviours (spec §5). Content supplies StageHazardDef; this
 * system simulates it and publishes render-facing HazardState objects.
 */
import type { EnemyEntity, HazardState, LocalizedText, StageHazardDef } from '../../types/game';
import { distSqToSegment, Pool } from './core';
import type { SimHost } from './host';
import type { TelegraphSystem } from './telegraphs';

const TAU = Math.PI * 2;
const SCRATCH: EnemyEntity[] = [];
const BEAM_WARN_SEC = 1.4;
const PILLAR_WARN_SEC = 1.0;

const HAZARD_LABELS = {
  light_beams: { 'zh-TW': '紅光射線', en: 'Crimson Beam', ja: '紅光ビーム' },
  laser_grid: { 'zh-TW': '雷射網格', en: 'Laser Grid', ja: 'レーザー格子' },
  meteor_impacts: { 'zh-TW': '隕石衝擊', en: 'Meteor Impact', ja: '隕石衝撃' },
  divine_pillars: { 'zh-TW': '神罰光柱', en: 'Divine Pillar', ja: '神罰の柱' },
  gravity_wells: { 'zh-TW': '重力核心', en: 'Gravity Core', ja: '重力コア' },
} satisfies Record<string, LocalizedText>;

function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  fallbackX: number,
  fallbackY: number
): [number, number] {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 > 0 ? ((px - ax) * abx + (py - ay) * aby) / len2 : 0.5;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = cx - px;
  const dy = cy - py;
  return dx * dx + dy * dy > 4 ? [cx, cy] : [fallbackX, fallbackY];
}

function makeState(): HazardState {
  return {
    id: 0,
    kind: 'light_beams',
    x: 0,
    y: 0,
    radius: 0,
    angle: 0,
    width: 0,
    length: 0,
    phase: 'active',
    progress: 0,
    dirX: 0,
    dirY: 0,
    strength: 0,
    heal: false,
    color: '#fff',
    accentColor: '#fff',
  };
}

export class HazardDirector {
  readonly def: StageHazardDef | null;
  readonly states: HazardState[] = [];
  private readonly pool = new Pool<HazardState>(makeState);
  private readonly telegraphs: TelegraphSystem;
  private started = false;
  private timer = 0;
  private cycle = 0;
  private tickTimer = 0;
  private anchorX = 0;
  private anchorY = 0;
  /** temporary multiplier from the hazard_surge event */
  surgeMul = 1;
  /** current vision radius (abyss) or null */
  visionRadius: number | null = null;
  /** low-gravity: velocity damping factor (0 = off) */
  driftFriction = 0;

  constructor(def: StageHazardDef | null, telegraphs: TelegraphSystem) {
    this.def = def;
    this.telegraphs = telegraphs;
  }

  private intensity(host: SimHost): number {
    const per = this.def?.rampPerBlock ?? 0.15;
    return (1 + per * Math.floor(host.elapsed() / 300)) * this.surgeMul;
  }

  private ensure(n: number, host: SimHost): void {
    const d = this.def!;
    while (this.states.length < n) {
      const s = this.pool.acquire();
      s.id = host.nextId();
      s.kind = d.kind;
      s.color = d.color;
      s.accentColor = d.accentColor;
      s.heal = false;
      s.phase = 'active';
      s.progress = 0;
      this.states.push(s);
    }
    while (this.states.length > n) this.pool.release(this.states.pop()!);
  }

  update(dt: number, host: SimHost): void {
    const d = this.def;
    if (!d) return;
    const t = host.elapsed();
    if (!this.started) {
      if (t < (d.startSec ?? 30)) {
        if (d.kind === 'water_current' && d.params.visionRadius) this.visionRadius = d.params.visionRadius;
        return;
      }
      this.started = true;
      this.anchorX = host.playerX();
      this.anchorY = host.playerY();
      this.timer = 0;
    }
    const p = d.params;
    const k = this.intensity(host);
    const px = host.playerX();
    const py = host.playerY();
    // Re-anchor world-space hazards near the player so they stay relevant.
    const adx = px - this.anchorX;
    const ady = py - this.anchorY;
    if (adx * adx + ady * ady > 650 * 650) {
      this.anchorX += adx * 0.6;
      this.anchorY += ady * 0.6;
    }
    this.timer += dt;
    this.tickTimer -= dt;
    const tick = this.tickTimer <= 0;
    if (tick) this.tickTimer = p.tickSec ?? 0.5;

    switch (d.kind) {
      case 'light_beams':
        this.updateBeams(dt, host, k, tick);
        break;
      case 'laser_grid':
        this.updateLasers(dt, host, k);
        break;
      case 'water_current':
        this.updateCurrent(dt, host, k);
        break;
      case 'meteor_impacts':
        this.updateMeteors(dt, host, k);
        break;
      case 'divine_pillars':
        this.updatePillars(dt, host, k);
        break;
      case 'gravity_wells':
        this.updateWells(dt, host, k, tick);
        break;
    }
  }

  private updateBeams(dt: number, host: SimHost, k: number, tick: boolean): void {
    const p = this.def!.params;
    const n = Math.max(1, Math.round((p.count ?? 3) * Math.min(1.6, k)));
    this.ensure(n, host);
    const len = p.length ?? 900;
    const w = p.width ?? 46;
    const speed = (p.speed ?? 0.32) * Math.min(1.8, 0.8 + k * 0.2);
    const healEvery = p.healRatio && p.healRatio > 0 ? Math.max(1, Math.round(1 / p.healRatio)) : 0;
    const px = host.playerX();
    const py = host.playerY();
    const warming = this.timer < BEAM_WARN_SEC;
    const sweepTime = Math.max(0, this.timer - BEAM_WARN_SEC);
    for (let i = 0; i < n; i++) {
      const s = this.states[i];
      s.heal = healEvery > 0 && i % healEvery === healEvery - 1;
      s.angle = sweepTime * speed * (i % 2 === 0 ? 1 : -0.8) + (i * TAU) / n;
      // beam = band centred on the anchor, sweeping around it; (x,y) = band centre
      s.x = this.anchorX;
      s.y = this.anchorY;
      s.length = len;
      s.width = w;
      s.radius = w * 0.5;
      s.dirX = Math.cos(s.angle);
      s.dirY = Math.sin(s.angle);
      s.phase = warming ? 'warn' : 'active';
      s.progress = warming ? Math.min(1, this.timer / BEAM_WARN_SEC) : 1;
      s.strength = 0;
      if (!warming && tick) {
        const hx = s.dirX * len * 0.5;
        const hy = s.dirY * len * 0.5;
        const hw = w * 0.5 + 8;
        const ax = s.x - hx;
        const ay = s.y - hy;
        const bx = s.x + hx;
        const by = s.y + hy;
        if (distSqToSegment(px, py, ax, ay, bx, by) <= hw * hw) {
          if (s.heal) {
            host.healPlayer(Math.round((p.heal ?? 4) * Math.max(1, k * 0.8)));
          } else {
            const [sourceX, sourceY] = closestPointOnSegment(px, py, ax, ay, bx, by, s.x, s.y);
            host.hurtPlayer(Math.round((p.damage ?? 9) * k), {
              kind: 'hazard',
              sourceX,
              sourceY,
              label: HAZARD_LABELS.light_beams,
            });
          }
        }
      }
    }
  }

  private updateLasers(dt: number, host: SimHost, k: number): void {
    const p = this.def!.params;
    const n = Math.max(1, Math.round((p.count ?? 3) * Math.min(1.7, k)));
    const warn = p.telegraphSec ?? 1.3;
    const active = p.activeSec ?? 2.2;
    const period = Math.max(warn + active + 0.5, (p.intervalSec ?? 6) / Math.min(1.6, k));
    const len = p.length ?? 1600;
    const w = p.width ?? 26;
    const speed = p.speed ?? 60;
    const phaseT = this.timer % period;
    const cycle = Math.floor(this.timer / period);
    if (cycle !== this.cycle || this.states.length !== n) {
      this.cycle = cycle;
      this.ensure(n, host);
      const px = host.playerX();
      const py = host.playerY();
      for (let i = 0; i < n; i++) {
        const s = this.states[i];
        const horizontal = (i + cycle) % 2 === 0;
        const offset = (host.rng() - 0.5) * 520;
        s.angle = horizontal ? 0 : Math.PI / 2;
        s.dirX = horizontal ? 0 : 1; // lane drift direction (perpendicular)
        s.dirY = horizontal ? 1 : 0;
        if (host.rng() < 0.5) {
          s.dirX = -s.dirX;
          s.dirY = -s.dirY;
        }
        // (x,y) = lane centre
        s.x = horizontal ? px : px + offset;
        s.y = horizontal ? py + offset : py;
        s.length = len;
        s.width = w;
        s.radius = w * 0.5;
        s.strength = speed;
      }
    }
    const isWarn = phaseT < warn;
    const isActive = !isWarn && phaseT < warn + active;
    const px = host.playerX();
    const py = host.playerY();
    for (let i = 0; i < this.states.length; i++) {
      const s = this.states[i];
      s.x += s.dirX * speed * dt;
      s.y += s.dirY * speed * dt;
      s.phase = isWarn ? 'warn' : 'active';
      s.progress = isWarn ? phaseT / warn : isActive ? (phaseT - warn) / active : 1;
      if (!isWarn && !isActive) {
        s.width = 0; // idle gap: invisible
        continue;
      }
      s.width = w;
      if (isActive && s.progress < 0.92) {
        const hx = Math.cos(s.angle) * s.length * 0.5;
        const hy = Math.sin(s.angle) * s.length * 0.5;
        const hw = w * 0.5 + 8;
        const ax = s.x - hx;
        const ay = s.y - hy;
        const bx = s.x + hx;
        const by = s.y + hy;
        if (distSqToSegment(px, py, ax, ay, bx, by) <= hw * hw) {
          const [sourceX, sourceY] = closestPointOnSegment(px, py, ax, ay, bx, by, s.x, s.y);
          host.hurtPlayer(Math.round((p.damage ?? 14) * k), {
            kind: 'hazard',
            sourceX,
            sourceY,
            label: HAZARD_LABELS.laser_grid,
          });
        }
      }
    }
  }

  private updateCurrent(dt: number, host: SimHost, k: number): void {
    const p = this.def!.params;
    this.ensure(1, host);
    const s = this.states[0];
    const period = p.intervalSec ?? 9;
    const cycle = Math.floor(this.timer / period);
    if (cycle !== this.cycle || s.strength === 0) {
      this.cycle = cycle;
      const a = host.rng() * TAU;
      s.angle = a;
    }
    // smooth heading change
    const targetX = Math.cos(s.angle);
    const targetY = Math.sin(s.angle);
    const lerp = 1 - Math.exp(-1.5 * dt);
    s.dirX += (targetX - s.dirX) * lerp;
    s.dirY += (targetY - s.dirY) * lerp;
    const len = Math.hypot(s.dirX, s.dirY) || 1;
    s.dirX /= len;
    s.dirY /= len;
    const pulse = 0.65 + 0.35 * Math.sin(this.timer * 1.3);
    s.strength = (p.strength ?? 95) * Math.min(1.8, k) * pulse;
    s.x = host.playerX();
    s.y = host.playerY();
    s.radius = 0;
    s.phase = 'active';
    s.progress = pulse;
    host.pushPlayer(s.dirX * s.strength, s.dirY * s.strength);
    if (p.affectsEnemies) {
      const list = host.enemies();
      const ev = s.strength * 0.6 * dt;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.bossKind || e.role) continue;
        e.x += s.dirX * ev;
        e.y += s.dirY * ev;
      }
    }
    this.visionRadius = p.visionRadius ? Math.max(260, p.visionRadius / Math.min(1.35, Math.sqrt(k))) : null;
  }

  /** meteor impacts: each pending impact is a HazardState (warn -> active crater). */
  private meteorTimers: number[] = [];

  private updateMeteors(dt: number, host: SimHost, k: number): void {
    const d = this.def!;
    const p = d.params;
    this.driftFriction = p.driftFriction ?? 0;
    const warn = p.telegraphSec ?? 1.3;
    const crater = 0.7;
    const interval = Math.max(0.9, (p.intervalSec ?? 3.2) / Math.min(2, k));
    const px = host.playerX();
    const py = host.playerY();
    if (this.timer >= interval) {
      this.timer -= interval;
      const n = Math.max(1, Math.round((p.count ?? 2) * Math.min(2, k)));
      for (let i = 0; i < n && this.states.length < 24; i++) {
        const a = host.rng() * TAU;
        const dist = i === 0 ? host.rng() * 60 : 80 + host.rng() * 320;
        const s = this.pool.acquire();
        s.id = host.nextId();
        s.kind = d.kind;
        s.color = d.color;
        s.accentColor = d.accentColor;
        s.heal = false;
        s.x = px + Math.cos(a) * dist;
        s.y = py + Math.sin(a) * dist;
        s.radius = p.radius ?? 70;
        s.width = 0;
        s.length = 0;
        s.angle = -Math.PI / 3;
        s.dirX = 0.5;
        s.dirY = 0.87;
        s.strength = 0;
        s.phase = 'warn';
        s.progress = 0;
        this.states.push(s);
        this.meteorTimers.push(-i * 0.12);
      }
    }
    for (let i = this.states.length - 1; i >= 0; i--) {
      const s = this.states[i];
      this.meteorTimers[i] += dt;
      const t = this.meteorTimers[i];
      if (s.phase === 'warn') {
        s.progress = Math.max(0, Math.min(1, t / warn));
        if (t >= warn) {
          s.phase = 'active';
          s.progress = 0;
          this.meteorTimers[i] = 0;
          const dmg = Math.round((p.damage ?? 18) * k);
          const dx = px - s.x;
          const dy = py - s.y;
          const rr = s.radius + 14;
          if (dx * dx + dy * dy <= rr * rr) {
            host.hurtPlayer(dmg, {
              kind: 'hazard',
              sourceX: s.x,
              sourceY: s.y,
              label: HAZARD_LABELS.meteor_impacts,
            });
          }
          const m = host.queryEnemies(s.x, s.y, s.radius, SCRATCH);
          for (let j = 0; j < m; j++) {
            const e = SCRATCH[j];
            if (e.hp <= 0 || e.bossKind) continue;
            const ex = e.x - s.x;
            const ey = e.y - s.y;
            const er = s.radius + e.radius;
            if (ex * ex + ey * ey <= er * er) {
              const ed = Math.hypot(ex, ey) || 1;
              host.damageEnemy(e, dmg * 3, (ex / ed) * 170, (ey / ed) * 170, '#fed7aa');
            }
          }
          host.impact(s.x, s.y, s.radius);
        }
      } else {
        s.progress = Math.min(1, t / crater);
        if (t >= crater) {
          // swap-remove state + its timer
          const last = this.states.length - 1;
          this.pool.release(s);
          this.states[i] = this.states[last];
          this.meteorTimers[i] = this.meteorTimers[last];
          this.states.length = last;
          this.meteorTimers.length = last;
        }
      }
    }
  }

  private updatePillars(dt: number, host: SimHost, k: number): void {
    const p = this.def!.params;
    const n = Math.max(1, Math.round((p.count ?? 4) * Math.min(1.5, k)));
    this.ensure(n, host);
    const orbit = p.length ?? 300;
    const r = p.radius ?? 30;
    const speed = (p.speed ?? 0.6) * Math.min(1.6, 0.85 + k * 0.15);
    const px = host.playerX();
    const py = host.playerY();
    // pillars orbit the anchor, which eases toward the player
    const lerp = 1 - Math.exp(-0.35 * dt);
    this.anchorX += (px - this.anchorX) * lerp;
    this.anchorY += (py - this.anchorY) * lerp;
    const warming = this.timer < PILLAR_WARN_SEC;
    const orbitTime = Math.max(0, this.timer - PILLAR_WARN_SEC);
    for (let i = 0; i < n; i++) {
      const s = this.states[i];
      s.angle = orbitTime * speed + (i * TAU) / n;
      s.x = this.anchorX + Math.cos(s.angle) * orbit;
      s.y = this.anchorY + Math.sin(s.angle) * orbit;
      s.radius = r;
      s.width = r * 2;
      s.length = orbit;
      s.dirX = -Math.sin(s.angle);
      s.dirY = Math.cos(s.angle);
      s.phase = warming ? 'warn' : 'active';
      s.progress = warming ? Math.min(1, this.timer / PILLAR_WARN_SEC) : 1;
      s.strength = speed;
      if (!warming) {
        const dx = px - s.x;
        const dy = py - s.y;
        const rr = r + 14;
        if (dx * dx + dy * dy <= rr * rr) {
          host.hurtPlayer(Math.round((p.damage ?? 16) * k), {
            kind: 'hazard',
            sourceX: s.x,
            sourceY: s.y,
            label: HAZARD_LABELS.divine_pillars,
          });
        }
      }
    }
    // judgment rings
    const interval = Math.max(3, (p.intervalSec ?? 7) / Math.min(1.6, k));
    if (this.timer - this.cycle * interval >= interval) {
      this.cycle = Math.floor(this.timer / interval);
      const band = p.width ?? 60;
      const outer = 120 + host.rng() * 160;
      this.telegraphs.add(host, {
        shape: 'ring',
        x: px,
        y: py,
        radius: outer,
        innerRadius: Math.max(0, outer - band),
        duration: p.telegraphSec ?? 1.4,
        damage: Math.round((p.damage ?? 16) * 1.4 * k),
        color: this.def!.accentColor,
        source: 'hazard',
      });
    }
  }

  private updateWells(dt: number, host: SimHost, k: number, tick: boolean): void {
    const p = this.def!.params;
    const n = Math.max(1, Math.round((p.count ?? 2) * Math.min(1.6, k)));
    const period = p.intervalSec ?? 12;
    const cycle = Math.floor(this.timer / period);
    if (cycle !== this.cycle || this.states.length !== n) {
      this.cycle = cycle;
      this.ensure(n, host);
      const px = host.playerX();
      const py = host.playerY();
      for (let i = 0; i < n; i++) {
        const s = this.states[i];
        const a = host.rng() * TAU;
        const d = 200 + host.rng() * 220;
        s.x = px + Math.cos(a) * d;
        s.y = py + Math.sin(a) * d;
        s.radius = p.radius ?? 260;
        s.width = 0;
        s.length = 0;
      }
    }
    const pt = (this.timer % period) / period;
    const strength = (p.strength ?? 120) * Math.min(1.8, k);
    const px = host.playerX();
    const py = host.playerY();
    for (let i = 0; i < this.states.length; i++) {
      const s = this.states[i];
      s.angle += dt * 1.2;
      // first 12% of each cycle is a warm-up (warn)
      const warm = pt < 0.12;
      s.phase = warm ? 'warn' : 'active';
      s.progress = warm ? pt / 0.12 : (pt - 0.12) / 0.88;
      s.strength = warm ? 0 : strength;
      if (warm) continue;
      const dx = s.x - px;
      const dy = s.y - py;
      const dist = Math.hypot(dx, dy);
      if (dist < s.radius && dist > 1) {
        const f = strength * (1 - dist / s.radius) + strength * 0.25;
        s.dirX = dx / dist;
        s.dirY = dy / dist;
        host.pushPlayer(s.dirX * f, s.dirY * f);
        if (tick && dist < s.radius * 0.18) {
          host.hurtPlayer(Math.round((p.damage ?? 10) * k), {
            kind: 'hazard',
            sourceX: s.x,
            sourceY: s.y,
            label: HAZARD_LABELS.gravity_wells,
          });
        }
      }
      if (p.affectsEnemies) {
        const m = host.queryEnemies(s.x, s.y, s.radius, SCRATCH);
        for (let j = 0; j < m; j++) {
          const e = SCRATCH[j];
          if (e.hp <= 0 || e.bossKind || e.role) continue;
          const ex = s.x - e.x;
          const ey = s.y - e.y;
          const ed = Math.hypot(ex, ey);
          if (ed < s.radius && ed > 4) {
            const f = strength * 0.9 * (1 - ed / s.radius) * dt;
            e.x += (ex / ed) * f;
            e.y += (ey / ed) * f;
          }
        }
      }
    }
  }

  clear(): void {
    while (this.states.length) this.pool.release(this.states.pop()!);
  }
}
