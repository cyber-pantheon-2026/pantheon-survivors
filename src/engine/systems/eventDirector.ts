/**
 * Data-driven gameplay events (spec §4): scheduling between bosses + 11 generic behaviours.
 */
import { ENEMY_ARCHETYPES } from '../../data/stages';
import {
  BOSS_INTERVAL_SEC,
  type EnemyArchetypeDef,
  type EnemyArchetypeId,
  type EnemyEntity,
  type EventHudInfo,
  type EventObjectState,
  type GameEventDef,
  type RewardChestId,
} from '../../types/game';
import { isNearBossMoment, type ScheduledEvent } from './campaign';
import type { HazardDirector } from './hazardDirector';
import type { SimHost } from './host';
import type { TelegraphSystem } from './telegraphs';

const TAU = Math.PI * 2;

export interface EventHost extends SimHost {
  pickAmbientId(): EnemyArchetypeId;
  defaultEventChest(): RewardChestId;
  onEventStarted(def: GameEventDef, x: number, y: number): void;
  emitDissolveBurst(x: number, y: number, color: string): void;
}

interface WallUnitMeta {
  id: number;
  eventSeq: number;
  vx: number;
  vy: number;
  traveled: number;
  maxDist: number;
  color: string;
}

interface ActiveEvent {
  seq: number;
  def: GameEventDef;
  elapsed: number;
  done: boolean;
  hud: EventHudInfo;
  objectIds: number[];
  objectsTotal: number;
  objectsKilled: number;
  timer: number;
  shrine: EventObjectState | null;
  anchorX: number;
  anchorY: number;
  dir: number;
}

function special(base: EnemyArchetypeId, patch: Partial<EnemyArchetypeDef>): EnemyArchetypeDef {
  return { ...ENEMY_ARCHETYPES[base], ...patch, firesProjectiles: false };
}

export class EventDirector {
  readonly active: ActiveEvent[] = [];
  readonly hud: EventHudInfo[] = [];
  readonly objects: EventObjectState[] = [];
  latest: EventHudInfo | null = null;
  spawnMul = 1;
  xpMul = 1;
  enemyBuffMul = 1;
  tint: { color: string; alpha: number } | null = null;

  private queue: ScheduledEvent[] = [];
  private qi = 0;
  private seq = 0;
  private randomCooldownSec = 70;
  private lastRandomEventId = '';
  private readonly events: Map<string, GameEventDef>;
  private readonly telegraphs: TelegraphSystem;
  private readonly hazards: HazardDirector;
  private readonly clearance: number;
  private readonly tintObj = { color: '#7f1d1d', alpha: 0 };
  private readonly wallUnits = new Map<number, WallUnitMeta>();

  isWallUnit(enemyId: number): boolean {
    return this.wallUnits.has(enemyId);
  }

  get wallUnitCount(): number {
    return this.wallUnits.size;
  }

  constructor(events: Map<string, GameEventDef>, telegraphs: TelegraphSystem, hazards: HazardDirector, clearance: number) {
    this.events = events;
    this.telegraphs = telegraphs;
    this.hazards = hazards;
    this.clearance = clearance;
  }

  /** Appends scheduled events (sorted). */
  enqueue(list: ScheduledEvent[]): void {
    for (const e of list) this.queue.push(e);
    this.queue.sort((a, b) => a.atSec - b.atSec);
  }

  get pendingCount(): number {
    return this.queue.length - this.qi;
  }

  /** Upcoming schedule (for debugging / verification). */
  get schedule(): readonly ScheduledEvent[] {
    return this.queue;
  }

  update(dt: number, host: EventHost, allowNew: boolean): void {
    const t = host.elapsed();
    // ---- start due events ----
    while (this.qi < this.queue.length && this.queue[this.qi].atSec <= t) {
      const next = this.queue[this.qi];
      if (!allowNew || t - next.atSec > 45) {
        this.qi++; // stale or not allowed (final boss phase) -> skip
        continue;
      }
      if (this.active.length > 0 || isNearBossMoment(t, this.clearance - 2)) {
        // wait for the running event to finish (never overlap a boss moment)
        break;
      }
      this.qi++;
      const def = this.events.get(next.eventId);
      if (!def) continue;
      // never let an event run into the next boss spawn moment
      const nextBossAt = (Math.floor(t / BOSS_INTERVAL_SEC) + 1) * BOSS_INTERVAL_SEC;
      if (t + def.durationSec > nextBossAt - 5) continue;
      this.start(def, host);
      this.lastRandomEventId = def.id;
      this.randomCooldownSec = Math.max(this.randomCooldownSec, 60 + host.rng() * 60);
    }

    // ---- dynamic random battlefield events (every 60-120s) ----
    if (allowNew && this.active.length === 0) {
      this.randomCooldownSec -= dt;
      if (this.randomCooldownSec <= 0 && !isNearBossMoment(t, this.clearance)) {
        const nextScheduled = this.qi < this.queue.length ? this.queue[this.qi] : null;
        const scheduledSoon = nextScheduled !== null && nextScheduled.atSec - t < 35;
        if (!scheduledSoon) {
          const nextBossAt = (Math.floor(t / BOSS_INTERVAL_SEC) + 1) * BOSS_INTERVAL_SEC;
          const picked = this.pickRandomEvent(t, nextBossAt, host, true);
          if (picked) {
            this.start(picked, host);
            this.lastRandomEventId = picked.id;
            this.randomCooldownSec = 60 + host.rng() * 60;
          } else {
            // Re-check cleanly after a short interval if nothing fits before the next boss
            this.randomCooldownSec = 5;
          }
        }
      }
    }

    // ---- run active events ----
    this.spawnMul = 1;
    this.xpMul = 1;
    this.enemyBuffMul = 1;
    this.hazards.surgeMul = 1;
    this.tint = null;
    for (const ev of this.active) {
      if (ev.done) continue;
      ev.elapsed += dt;
      this.run(ev, dt, host);
      if (ev.elapsed >= ev.def.durationSec) this.finish(ev, host, false);
      ev.hud.remainingSec = Math.max(0, ev.def.durationSec - ev.elapsed);
    }
    // ---- compact + publish ----
    let w = 0;
    this.hud.length = 0;
    this.objects.length = 0;
    for (let r = 0; r < this.active.length; r++) {
      const ev = this.active[r];
      if (ev.done) continue;
      this.active[w++] = ev;
      this.hud.push(ev.hud);
      if (ev.shrine) this.objects.push(ev.shrine);
    }
    this.active.length = w;
    if (this.latest && !this.hud.includes(this.latest)) {
      // keep the latest banner only while its event runs
      this.latest = this.hud.length > 0 ? this.hud[this.hud.length - 1] : null;
    }
  }

  start(def: GameEventDef, host: EventHost): void {
    const seq = ++this.seq;
    const ev: ActiveEvent = {
      seq,
      def,
      elapsed: 0,
      done: false,
      hud: {
        seq,
        id: def.id,
        kind: def.kind,
        title: def.name,
        desc: def.description,
        icon: def.icon,
        color: def.color,
        remainingSec: def.durationSec,
        progress: 0,
      },
      objectIds: [],
      objectsTotal: 0,
      objectsKilled: 0,
      timer: 0,
      shrine: null,
      anchorX: host.playerX(),
      anchorY: host.playerY(),
      dir: 1,
    };
    this.active.push(ev);
    this.latest = ev.hud;
    const p = def.params;
    const px = host.playerX();
    const py = host.playerY();
    const hpRamp = host.rampHpMul();
    const dmgRamp = host.rampDamageMul();
    let fxX = px;
    let fxY = py;

    switch (def.kind) {
      case 'treasure_runner': {
        const n = p.count ?? 1;
        for (let i = 0; i < n; i++) {
          const a = host.rng() * TAU;
          const d = 380 + host.rng() * 120;
          const e = host.spawnSpecial({
            archetype: special('glitch_wisp', {
              name: def.name,
              color: '#fbbf24',
              coreColor: '#fff7d6',
              shape: 'diamond',
            }),
            x: px + Math.cos(a) * d,
            y: py + Math.sin(a) * d,
            hp: Math.round((p.hp ?? 260) * hpRamp),
            speed: p.speed ?? 150,
            damage: 0,
            radius: 20,
            xpValue: 20,
            goldValue: p.goldValue ?? 30,
            goldChance: 1,
            force: true,
          });
          if (e) {
            e.role = 'treasure_runner';
            e.scale = 1.25;
            ev.objectIds.push(e.id);
            fxX = e.x;
            fxY = e.y;
          }
        }
        ev.objectsTotal = ev.objectIds.length;
        break;
      }
      case 'encirclement': {
        const n = p.count ?? 36;
        const r = p.radius ?? 520;
        for (let i = 0; i < n; i++) {
          const a = (i * TAU) / n;
          const e = host.spawnArchetype(
            p.enemyId ?? host.pickAmbientId(),
            px + Math.cos(a) * r,
            py + Math.sin(a) * r,
            hpRamp * 0.8,
            0.85,
            dmgRamp,
            true
          );
          if (e) e.facingX = Math.cos(a) > 0 ? -1 : 1;
        }
        break;
      }
      case 'elite_wave': {
        const n = p.count ?? 5;
        for (let i = 0; i < n; i++) {
          const a = host.rng() * TAU;
          const d = Math.max(host.viewW(), host.viewH()) * 0.6;
          const e = host.spawnArchetype(
            p.enemyId ?? host.pickAmbientId(),
            px + Math.cos(a) * d,
            py + Math.sin(a) * d,
            hpRamp * (p.hpMul ?? 6),
            1.1,
            dmgRamp * (p.damageMul ?? 1.5),
            true
          );
          if (e) this.makeElite(e);
        }
        break;
      }
      case 'blood_moon':
        host.flash('#7f1d1d', 0.35);
        break;
      case 'meteor_shower':
        ev.timer = 0.4;
        break;
      case 'charge_shrine': {
        const a = host.rng() * TAU;
        const d = 260 + host.rng() * 120;
        ev.shrine = {
          id: host.nextId(),
          eventSeq: seq,
          kind: 'charge_shrine',
          x: px + Math.cos(a) * d,
          y: py + Math.sin(a) * d,
          radius: p.radius ?? 95,
          progress: 0,
          color: def.color,
          active: false,
        };
        fxX = ev.shrine.x;
        fxY = ev.shrine.y;
        break;
      }
      case 'supply_drop': {
        const a = host.rng() * TAU;
        const d = 360 + host.rng() * 80;
        const cx = px + Math.cos(a) * d;
        const cy = py + Math.sin(a) * d;
        host.spawnChest(cx, cy, p.rewardChestId ?? host.defaultEventChest());
        const n = p.count ?? 8;
        for (let i = 0; i < n; i++) {
          const ga = (i * TAU) / n;
          const e = host.spawnArchetype(
            p.enemyId ?? host.pickAmbientId(),
            cx + Math.cos(ga) * 70,
            cy + Math.sin(ga) * 70,
            hpRamp * (p.hpMul ?? 2.5),
            0.9,
            dmgRamp,
            true
          );
          if (e && i % 3 === 0) this.makeElite(e);
        }
        fxX = cx;
        fxY = cy;
        ev.done = false;
        break;
      }
      case 'curse_totem': {
        const a = host.rng() * TAU;
        const d = 300 + host.rng() * 100;
        const e = host.spawnSpecial({
          archetype: special('lunar_golem', { name: def.name, color: '#7e22ce', coreColor: '#e9d5ff' }),
          x: px + Math.cos(a) * d,
          y: py + Math.sin(a) * d,
          hp: Math.round((p.hp ?? 900) * hpRamp),
          speed: 0,
          damage: 0,
          radius: 30,
          xpValue: 40,
          goldValue: 20,
          goldChance: 1,
          force: true,
        });
        if (e) {
          e.role = 'curse_totem';
          ev.objectIds.push(e.id);
          fxX = e.x;
          fxY = e.y;
        }
        ev.objectsTotal = ev.objectIds.length;
        break;
      }
      case 'rift_portals': {
        const n = p.count ?? 3;
        for (let i = 0; i < n; i++) {
          const a = (i * TAU) / n + host.rng() * 0.6;
          const d = 340 + host.rng() * 120;
          const e = host.spawnSpecial({
            archetype: special('void_seraph', { name: def.name, color: '#0891b2', coreColor: '#a5f3fc' }),
            x: px + Math.cos(a) * d,
            y: py + Math.sin(a) * d,
            hp: Math.round((p.hp ?? 700) * hpRamp),
            speed: 0,
            damage: 0,
            radius: 28,
            xpValue: 30,
            goldValue: 15,
            goldChance: 1,
            force: true,
          });
          if (e) {
            e.role = 'rift_portal';
            ev.objectIds.push(e.id);
          }
        }
        ev.objectsTotal = ev.objectIds.length;
        ev.timer = p.intervalSec ?? 1.6;
        break;
      }
      case 'swarm_rush': {
        const n = p.count ?? 40;
        const a = host.rng() * TAU;
        const d = Math.max(host.viewW(), host.viewH()) * 0.62;
        const cx = px + Math.cos(a) * d;
        const cy = py + Math.sin(a) * d;
        const nx = -Math.sin(a);
        const ny = Math.cos(a);
        for (let i = 0; i < n; i++) {
          const off = (i / Math.max(1, n - 1) - 0.5) * 700;
          const back = host.rng() * 140;
          host.spawnArchetype(
            p.enemyId ?? 'shadow_bat',
            cx + nx * off + Math.cos(a) * back,
            cy + ny * off + Math.sin(a) * back,
            hpRamp * 0.6,
            p.speed ?? 1.8,
            dmgRamp,
            true
          );
        }
        fxX = cx;
        fxY = cy;
        break;
      }
      case 'hazard_surge':
        host.flash(def.color, 0.25);
        break;
      case 'santa_jensen_drop': {
        const dir = host.rng() < 0.5 ? 1 : -1;
        ev.dir = dir;
        ev.anchorX = px - dir * 520;
        ev.anchorY = py - 110;
        ev.shrine = {
          id: host.nextId(),
          eventSeq: seq,
          kind: 'santa_jensen_drop',
          x: ev.anchorX,
          y: ev.anchorY,
          radius: 44,
          progress: 0,
          color: def.color || '#22c55e',
          active: true,
        };
        ev.timer = Math.min(1.0, p.intervalSec ?? 2.1);
        fxX = ev.shrine.x;
        fxY = ev.shrine.y;
        host.flash('#22c55e', 0.18);
        break;
      }
      case 'monster_wall': {
        // Predominantly Right -> Left (55%), occasionally L->R (15%), T->B (15%), B->T (15%)
        const dirRoll = host.rng();
        let sweepDirX = -1;
        let sweepDirY = 0;
        if (dirRoll < 0.55) {
          sweepDirX = -1;
          sweepDirY = 0;
        } else if (dirRoll < 0.7) {
          sweepDirX = 1;
          sweepDirY = 0;
        } else if (dirRoll < 0.85) {
          sweepDirX = 0;
          sweepDirY = 1;
        } else {
          sweepDirX = 0;
          sweepDirY = -1;
        }

        const n = p.count !== undefined ? Math.max(14, Math.min(16, Math.round(p.count))) : 14 + Math.floor(host.rng() * 3);
        const wallSpeed = Math.max(110, Math.min(130, p.speed ?? 116 + host.rng() * 12));
        const vw = Math.max(960, host.viewW());
        const vh = Math.max(540, host.viewH());
        const cx = host.cameraX();
        const cy = host.cameraY();
        const isHorizontal = sweepDirX !== 0;

        // Spawn straight phalanx just outside the incoming screen edge, sweep ~1.55x viewport past spawn
        const margin = 76;
        const spawnCenterX = isHorizontal ? cx - sweepDirX * (vw * 0.5 + margin) : cx;
        const spawnCenterY = isHorizontal ? cy : cy - sweepDirY * (vh * 0.5 + margin);
        const maxDist = isHorizontal ? vw * 1.55 : vh * 1.55;
        const span = isHorizontal ? Math.max(vh * 1.12, 740) : Math.max(vw * 1.05, 1080);

        const wallArchId = p.enemyId ?? host.pickAmbientId();
        // Taper the 10x wall multiplier at high late-game hpRamp so walls stay very tough yet breachable under focused fire
        const baseWallMul = p.hpMul ?? 10;
        const effectiveWallMul = Math.max(3.5, baseWallMul / (1 + Math.max(0, hpRamp - 3) * 0.08));
        const hpScale = hpRamp * effectiveWallMul;
        const dmgScale = dmgRamp * (p.damageMul ?? 1.25);
        const wallVx = sweepDirX * wallSpeed;
        const wallVy = sweepDirY * wallSpeed;

        for (let i = 0; i < n; i++) {
          const frac = n > 1 ? i / (n - 1) - 0.5 : 0;
          const sx = isHorizontal ? spawnCenterX : spawnCenterX + frac * span;
          const sy = isHorizontal ? spawnCenterY + frac * span : spawnCenterY;
          const e = host.spawnArchetype(wallArchId, sx, sy, hpScale, 1, dmgScale, true);
          if (e) {
            // Pin exact formation coordinate so landmarks never bend the phalanx line
            e.x = sx;
            e.y = sy;
            e.vx = wallVx;
            e.vy = wallVy;
            e.speed = wallSpeed;
            e.facingX = sweepDirX !== 0 ? sweepDirX : px >= sx ? 1 : -1;
            e.elite = true;
            e.scale = 1.28;
            e.radius *= 1.18;
            e.xpValue = Math.round(e.xpValue * 4 + 8);
            e.goldChance = 1;
            e.goldValue = Math.round(e.goldValue * 3 + 6);
            ev.objectIds.push(e.id);
            this.wallUnits.set(e.id, {
              id: e.id,
              eventSeq: seq,
              vx: wallVx,
              vy: wallVy,
              traveled: 0,
              maxDist,
              color: def.color || '#f43f5e',
            });
          }
        }
        ev.objectsTotal = ev.objectIds.length;
        fxX = spawnCenterX;
        fxY = spawnCenterY;
        host.flash(def.color || '#f43f5e', 0.22);
        host.shake(6);
        break;
      }
    }
    if (ev.shrine) this.objects.push(ev.shrine);
    host.onEventStarted(def, fxX, fxY);
  }

  private makeElite(e: EnemyEntity): void {
    e.elite = true;
    e.scale = 1.4;
    e.radius *= 1.3;
    e.xpValue = Math.round(e.xpValue * 5 + 10);
    e.goldChance = 1;
    e.goldValue = Math.round(e.goldValue * 3 + 5);
  }

  private run(ev: ActiveEvent, dt: number, host: EventHost): void {
    const p = ev.def.params;
    switch (ev.def.kind) {
      case 'treasure_runner': {
        // flee from the player; escape (despawn) at the end
        const list = host.enemies();
        const px = host.playerX();
        const py = host.playerY();
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          if (e.role !== 'treasure_runner' || e.hp <= 0 || !ev.objectIds.includes(e.id)) continue;
          const dx = e.x - px;
          const dy = e.y - py;
          const d = Math.hypot(dx, dy) || 1;
          const wobble = Math.sin(ev.elapsed * 2.3 + e.id) * 0.6;
          const ax = dx / d;
          const ay = dy / d;
          const mx = ax - ay * wobble;
          const my = ay + ax * wobble;
          const ml = Math.hypot(mx, my) || 1;
          const spd = e.speed * (e.slowTimer > 0 ? 0.6 : 1) * (d > 700 ? 0.3 : 1);
          e.vx = (mx / ml) * spd + e.knockX;
          e.vy = (my / ml) * spd + e.knockY;
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          const kb = Math.exp(-8 * dt);
          e.knockX *= kb;
          e.knockY *= kb;
          e.facingX = e.vx > 0 ? 1 : -1;
          if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
          if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
          // drop a trail of gold while running
          ev.timer -= dt;
          if (ev.timer <= 0) {
            ev.timer = 1.1;
            host.spawnPickup('gold', e.x, e.y, Math.max(1, Math.round((p.goldValue ?? 30) * 0.25)));
          }
        }
        break;
      }
      case 'blood_moon':
        this.spawnMul *= p.spawnMul ?? 2;
        this.xpMul *= p.xpMul ?? 2;
        this.tintObj.color = '#7f1d1d';
        this.tintObj.alpha = 0.22 * Math.min(1, ev.elapsed / 1.5, (ev.def.durationSec - ev.elapsed) / 1.5);
        this.tint = this.tintObj;
        break;
      case 'meteor_shower': {
        ev.timer -= dt;
        if (ev.timer <= 0) {
          ev.timer = p.intervalSec ?? 1.4;
          const n = p.count ?? 4;
          const px = host.playerX();
          const py = host.playerY();
          const ramp = host.rampDamageMul();
          for (let i = 0; i < n; i++) {
            const a = host.rng() * TAU;
            const d = i === 0 ? host.rng() * 40 : 70 + host.rng() * 300;
            this.telegraphs.add(host, {
              shape: 'circle',
              x: px + Math.cos(a) * d,
              y: py + Math.sin(a) * d,
              radius: p.radius ?? 80,
              duration: (p.telegraphSec ?? 1.2) + i * 0.1,
              damage: Math.round((p.damage ?? 22) * ramp),
              enemyDamage: Math.round((p.damage ?? 22) * 4 * host.rampHpMul()),
              color: ev.def.color,
              source: 'event',
            });
          }
        }
        ev.hud.progress = Math.min(1, ev.elapsed / ev.def.durationSec);
        break;
      }
      case 'charge_shrine': {
        const s = ev.shrine;
        if (!s) break;
        const dx = host.playerX() - s.x;
        const dy = host.playerY() - s.y;
        s.active = dx * dx + dy * dy <= s.radius * s.radius;
        const charge = p.chargeSec ?? 8;
        s.progress = Math.max(0, Math.min(1, s.progress + (s.active ? dt / charge : -dt / (charge * 4))));
        ev.hud.progress = s.progress;
        if (s.progress >= 1) {
          host.spawnChest(s.x, s.y, p.rewardChestId ?? host.defaultEventChest());
          host.flash(ev.def.color, 0.3);
          this.finish(ev, host, true);
        }
        break;
      }
      case 'curse_totem':
        if (ev.objectsKilled < ev.objectsTotal) this.enemyBuffMul *= p.buffMul ?? 1.35;
        break;
      case 'rift_portals': {
        ev.timer -= dt;
        if (ev.timer <= 0) {
          ev.timer = p.intervalSec ?? 1.6;
          const list = host.enemies();
          for (let i = 0; i < list.length; i++) {
            const e = list[i];
            if (e.role !== 'rift_portal' || e.hp <= 0 || !ev.objectIds.includes(e.id)) continue;
            const a = host.rng() * TAU;
            host.spawnArchetype(
              p.enemyId ?? host.pickAmbientId(),
              e.x + Math.cos(a) * 40,
              e.y + Math.sin(a) * 40,
              host.rampHpMul(),
              1,
              host.rampDamageMul(),
              false
            );
          }
        }
        break;
      }
      case 'hazard_surge':
        this.hazards.surgeMul *= p.buffMul ?? 1.8;
        break;
      case 'santa_jensen_drop': {
        const s = ev.shrine;
        if (!s) break;
        const rawSpd = p.speed ?? 120;
        const spd = rawSpd > 160 ? 125 : Math.max(85, rawSpd);
        s.x += ev.dir * spd * dt;
        s.y = ev.anchorY + Math.sin(ev.elapsed * 3.5) * 42;
        const px = host.playerX();
        if ((s.x - px) * ev.dir > 620 && ev.elapsed < ev.def.durationSec - 1.5) {
          ev.dir = -ev.dir;
          ev.anchorY = host.playerY() - 110;
        }
        ev.timer -= dt;
        if (ev.timer <= 0) {
          ev.timer = p.intervalSec ?? 2.1;
          host.spawnPickup('rtx_4090ti', s.x, s.y + 18, 1);
          host.flash('#22c55e', 0.11);
        }
        const prog = Math.min(1, ev.elapsed / Math.max(0.01, ev.def.durationSec));
        s.progress = prog;
        ev.hud.progress = prog;
        break;
      }
      case 'monster_wall': {
        const list = host.enemies();
        let aliveCount = 0;
        let maxFrac = 0;
        const kbDecay = Math.exp(-14 * dt);
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          const meta = this.wallUnits.get(e.id);
          if (!meta || meta.eventSeq !== ev.seq) continue;
          if (e.hp <= 0) {
            this.wallUnits.delete(e.id);
            const idx = ev.objectIds.indexOf(e.id);
            if (idx >= 0) ev.objectIds.splice(idx, 1);
            continue;
          }
          const slowMul = (e.freezeTimer ?? 0) > 0 ? 0.35 : e.slowTimer > 0 ? 0.78 : 1;
          const stepVx = meta.vx * slowMul;
          const stepVy = meta.vy * slowMul;
          e.vx = stepVx;
          e.vy = stepVy;
          e.x += stepVx * dt;
          e.y += stepVy * dt;
          e.knockX *= kbDecay;
          e.knockY *= kbDecay;
          meta.traveled += Math.hypot(stepVx * dt, stepVy * dt);
          const frac = Math.min(1, meta.traveled / Math.max(1, meta.maxDist));
          if (frac > maxFrac) maxFrac = frac;
          if (meta.traveled >= meta.maxDist) {
            host.emitDissolveBurst(e.x, e.y, meta.color);
            host.despawnEnemy(e);
            this.wallUnits.delete(e.id);
            const idx = ev.objectIds.indexOf(e.id);
            if (idx >= 0) ev.objectIds.splice(idx, 1);
          } else {
            aliveCount++;
          }
        }
        ev.hud.progress = aliveCount === 0 ? 1 : maxFrac;
        if (aliveCount === 0) {
          this.finish(ev, host, true);
        }
        break;
      }
      default:
        break;
    }
    if (ev.objectsTotal > 0 && ev.def.kind !== 'treasure_runner' && ev.def.kind !== 'monster_wall') {
      ev.hud.progress = ev.objectsKilled / ev.objectsTotal;
    }
  }

  /** Engine calls this synchronously when any enemy dies (before compaction). */
  onEnemyKilled(e: EnemyEntity, host: EventHost): void {
    const isWall = this.wallUnits.delete(e.id);
    if (!e.role && !isWall) return;
    for (const ev of this.active) {
      if (ev.done) continue;
      const idx = ev.objectIds.indexOf(e.id);
      if (idx < 0) continue;
      ev.objectIds.splice(idx, 1);
      ev.objectsKilled++;
      const p = ev.def.params;
      if (ev.def.kind === 'monster_wall') {
        if (ev.objectIds.length === 0) this.finish(ev, host, true);
      } else if (ev.def.kind === 'treasure_runner') {
        for (let i = 0; i < 6; i++) {
          host.spawnPickup('gold', e.x + (host.rng() - 0.5) * 60, e.y + (host.rng() - 0.5) * 60, p.goldValue ?? 30);
        }
        host.spawnChest(e.x, e.y, p.rewardChestId ?? host.defaultEventChest());
        if (ev.objectIds.length === 0) this.finish(ev, host, true);
      } else if (ev.def.kind === 'curse_totem' || ev.def.kind === 'rift_portals') {
        if (ev.objectIds.length === 0) {
          host.spawnChest(e.x, e.y, p.rewardChestId ?? host.defaultEventChest());
          this.finish(ev, host, true);
        }
      }
      return;
    }
  }

  private finish(ev: ActiveEvent, host: EventHost, success: boolean): void {
    if (ev.done) return;
    ev.done = true;
    ev.hud.remainingSec = 0;
    if (success) ev.hud.progress = 1;
    // remove leftover objects (runner escapes, totem/portals collapse, wall dissolves cleanly)
    if (ev.objectIds.length > 0) {
      const isWallEv = ev.def.kind === 'monster_wall';
      const list = host.enemies();
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.hp > 0 && ev.objectIds.includes(e.id)) {
          if (isWallEv) host.emitDissolveBurst(e.x, e.y, ev.def.color || '#f43f5e');
          host.despawnEnemy(e);
        }
      }
      if (isWallEv) {
        for (const id of ev.objectIds) this.wallUnits.delete(id);
      }
      ev.objectIds.length = 0;
    }
    ev.shrine = null;
  }

  /** Immediately triggers a specific event by id (for QA / debug testing). */
  triggerEventById(id: string, host: EventHost): GameEventDef | null {
    const def = this.events.get(id);
    if (!def) return null;
    this.start(def, host);
    this.lastRandomEventId = def.id;
    this.randomCooldownSec = Math.max(this.randomCooldownSec, 60 + host.rng() * 60);
    return def;
  }

  /** Immediately triggers a weighted random battlefield event (for QA / debug testing). */
  triggerRandomNow(host: EventHost): GameEventDef | null {
    const t = host.elapsed();
    let picked = this.pickRandomEvent(t, Infinity, host, true);
    if (!picked) {
      picked = this.pickRandomEvent(Infinity, Infinity, host, false);
    }
    if (!picked) return null;
    this.start(picked, host);
    this.lastRandomEventId = picked.id;
    this.randomCooldownSec = 60 + host.rng() * 60;
    return picked;
  }

  private pickRandomEvent(
    t: number,
    nextBossAt: number,
    host: EventHost,
    respectTiming: boolean
  ): GameEventDef | null {
    const candidates: GameEventDef[] = [];
    for (const def of this.events.values()) {
      if (respectTiming) {
        if ((def.minElapsedSec ?? 0) > t) continue;
        if (Number.isFinite(nextBossAt) && t + def.durationSec > nextBossAt - 6) continue;
      }
      candidates.push(def);
    }
    if (candidates.length === 0) return null;
    const pool =
      candidates.length > 1
        ? candidates.filter((d) => d.id !== this.lastRandomEventId)
        : candidates;
    const finalPool = pool.length > 0 ? pool : candidates;
    let total = 0;
    for (const d of finalPool) total += Math.max(0.01, d.weight ?? 1);
    let r = host.rng() * total;
    for (const d of finalPool) {
      r -= Math.max(0.01, d.weight ?? 1);
      if (r <= 0) return d;
    }
    return finalPool[finalPool.length - 1];
  }

  clear(): void {
    this.active.length = 0;
    this.hud.length = 0;
    this.objects.length = 0;
    this.wallUnits.clear();
    this.latest = null;
    this.randomCooldownSec = 70;
    this.lastRandomEventId = '';
  }
}
