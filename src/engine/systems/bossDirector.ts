/**
 * Boss director runtime: spawns mid/final bosses from BossDef data and drives their
 * movement, phase transitions and data-driven attack patterns via telegraphs.
 */
import { ENEMY_ARCHETYPES } from '../../data/stages';
import type {
  BossAttackDef,
  BossDef,
  BossHudInfo,
  BossKind,
  BossPhaseDef,
  EnemyArchetypeDef,
  EnemyEntity,
} from '../../types/game';
import type { SimHost } from './host';
import type { TelegraphSystem } from './telegraphs';

export interface BossRuntime {
  def: BossDef;
  enemy: EnemyEntity;
  kind: BossKind;
  phaseIndex: number;
  cds: number[];
  globalCd: number;
  busy: number;
  damageMul: number;
  dash: { vx: number; vy: number; time: number; damage: number; hit: boolean } | null;
  spiral: { left: number; interval: number; timer: number; angle: number; angVel: number; speed: number; damage: number } | null;
  pull: { time: number; speed: number; radius: number } | null;
  hud: BossHudInfo;
  spawnedAt: number;
}

export interface BossDirectorHooks {
  onPhase?(rt: BossRuntime): void;
}

const TAU = Math.PI * 2;

export class BossDirector {
  readonly bosses: BossRuntime[] = [];
  readonly hud: BossHudInfo[] = [];
  private readonly telegraphs: TelegraphSystem;
  private readonly hooks: BossDirectorHooks;

  constructor(telegraphs: TelegraphSystem, hooks: BossDirectorHooks = {}) {
    this.telegraphs = telegraphs;
    this.hooks = hooks;
  }

  get midAlive(): number {
    let n = 0;
    for (const b of this.bosses) if (b.kind === 'mid' && b.enemy.hp > 0) n++;
    return n;
  }

  get finalAlive(): boolean {
    for (const b of this.bosses) if (b.kind === 'final' && b.enemy.hp > 0) return true;
    return false;
  }

  spawn(host: SimHost, def: BossDef, hpMul: number, damageMul: number): BossRuntime | null {
    const base = ENEMY_ARCHETYPES[def.baseArchetype] ?? ENEMY_ARCHETYPES.miniboss_warden;
    const kind = def.kind;
    const archetype: EnemyArchetypeDef = {
      ...base,
      name: def.name,
      hp: def.hp,
      speed: def.speed,
      damage: def.contactDamage,
      radius: def.radius,
      xpValue: def.xpValue,
      goldValue: def.goldValue,
      goldChance: 1,
      color: def.color,
      coreColor: def.coreColor,
      shape: def.shape ?? base.shape,
      isBoss: kind === 'final',
      isMiniBoss: kind === 'mid',
      firesProjectiles: false,
    };
    const ang = host.rng() * TAU;
    const dist = Math.max(host.viewW(), host.viewH()) * 0.58 + def.radius;
    const hp = Math.max(1, Math.round(def.hp * hpMul));
    const contactDamage = Math.max(1, Math.round(def.contactDamage * damageMul));
    const e = host.spawnSpecial({
      archetype,
      x: host.playerX() + Math.cos(ang) * dist,
      y: host.playerY() + Math.sin(ang) * dist,
      hp,
      speed: def.speed,
      damage: contactDamage,
      radius: def.radius,
      xpValue: def.xpValue,
      goldValue: def.goldValue,
      goldChance: 1,
      force: true,
      ignoreCap: true,
    });
    if (!e) return null;
    e.damage = contactDamage;
    e.isFinalBoss = kind === 'final';
    e.bossKind = kind;
    e.bossId = def.id;
    (e as EnemyEntity & { bossSpriteKey?: string }).bossSpriteKey = def.spriteKey;
    e.phase = 1;
    e.phaseCount = Math.max(1, def.phases.length);
    e.phaseFlash = 0;
    e.enraged = !!def.phases[0]?.enraged;
    e.scale = 1;
    const phase = def.phases[0];
    const rt: BossRuntime = {
      def,
      enemy: e,
      kind,
      phaseIndex: 0,
      cds: phase ? phase.attacks.map((a, i) => 1.2 + i * 0.9 + host.rng() * a.cooldownSec * 0.4) : [],
      globalCd: 1.6,
      busy: 0,
      damageMul,
      dash: null,
      spiral: null,
      pull: null,
      hud: {
        uid: e.id,
        bossId: def.id,
        name: def.name,
        title: def.title,
        kind,
        hp,
        maxHp: hp,
        phase: 1,
        phaseCount: e.phaseCount,
        phaseName: phase?.name,
        enraged: e.enraged,
      },
      spawnedAt: host.elapsed(),
    };
    this.bosses.push(rt);
    return rt;
  }

  /** Remove runtimes whose entity died (engine handles rewards); cancels their telegraphs. */
  reap(): BossRuntime[] | null {
    let dead: BossRuntime[] | null = null;
    for (let i = this.bosses.length - 1; i >= 0; i--) {
      const rt = this.bosses[i];
      if (rt.enemy.hp <= 0) {
        this.telegraphs.cancelOwner(rt.enemy.id);
        this.bosses.splice(i, 1);
        (dead ??= []).push(rt);
      }
    }
    return dead;
  }

  findByEnemy(e: EnemyEntity): BossRuntime | null {
    for (const b of this.bosses) if (b.enemy === e) return b;
    return null;
  }

  private phase(rt: BossRuntime): BossPhaseDef | undefined {
    return rt.def.phases[rt.phaseIndex];
  }

  update(dt: number, host: SimHost): void {
    const px = host.playerX();
    const py = host.playerY();
    for (const rt of this.bosses) {
      const e = rt.enemy;
      if (e.hp <= 0) continue;

      // ---- phase transitions ----
      const ratio = e.hp / e.maxHp;
      const phases = rt.def.phases;
      while (rt.phaseIndex + 1 < phases.length && ratio <= phases[rt.phaseIndex + 1].hpThreshold) {
        rt.phaseIndex++;
        const p = phases[rt.phaseIndex];
        e.phase = rt.phaseIndex + 1;
        e.phaseFlash = 1;
        e.enraged = !!p.enraged;
        rt.cds = p.attacks.map((_, i) => 0.8 + i * 0.7);
        rt.globalCd = 1.0;
        rt.busy = Math.max(rt.busy, 0.6);
        rt.spiral = null;
        this.hooks.onPhase?.(rt);
      }
      if (e.phaseFlash !== undefined && e.phaseFlash > 0) e.phaseFlash = Math.max(0, e.phaseFlash - dt * 1.6);
      const phase = this.phase(rt);
      const speedMul = phase?.speedMul ?? 1;
      const cdMul = phase?.cooldownMul ?? 1;

      // ---- movement ----
      const dx = px - e.x;
      const dy = py - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (rt.dash) {
        const d = rt.dash;
        e.x += d.vx * dt;
        e.y += d.vy * dt;
        d.time -= dt;
        if (!d.hit && dist <= e.radius + 14) {
          d.hit = true;
          host.hurtPlayer(d.damage, {
            kind: 'boss',
            sourceX: e.x,
            sourceY: e.y,
            label: rt.def.name,
          });
        }
        if (d.time <= 0) rt.dash = null;
      } else {
        const moving = rt.busy <= 0 ? 1 : 0.25;
        const slow = e.slowTimer > 0 ? 0.8 : 1;
        const spd = e.speed * speedMul * moving * slow;
        const keep = dist > e.radius + 30 ? 1 : 0;
        e.vx = (dx / dist) * spd * keep + e.knockX;
        e.vy = (dy / dist) * spd * keep + e.knockY;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      }
      const kb = Math.exp(-8 * dt);
      e.knockX *= kb;
      e.knockY *= kb;
      if (Math.abs(dx) > 4) e.facingX = dx > 0 ? 1 : -1;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);

      // ---- ongoing patterns ----
      if (rt.spiral) {
        const s = rt.spiral;
        s.timer -= dt;
        while (s.timer <= 0 && s.left > 0) {
          s.timer += s.interval;
          s.left -= 2;
          s.angle += s.angVel * s.interval;
          host.fireEnemyBullet(e.x, e.y, s.angle, s.speed, 8, s.damage, rt.def.color, rt.def.coreColor);
          host.fireEnemyBullet(e.x, e.y, s.angle + Math.PI, s.speed, 8, s.damage, rt.def.color, rt.def.coreColor);
        }
        if (s.left <= 0) rt.spiral = null;
      }
      if (rt.pull) {
        rt.pull.time -= dt;
        if (dist <= rt.pull.radius && dist > e.radius + 10) {
          host.pushPlayer((-dx / dist) * rt.pull.speed, (-dy / dist) * rt.pull.speed);
        }
        if (rt.pull.time <= 0) rt.pull = null;
      }

      // ---- attack selection ----
      for (let i = 0; i < rt.cds.length; i++) rt.cds[i] -= dt;
      if (rt.busy > 0) {
        rt.busy -= dt;
        continue;
      }
      rt.globalCd -= dt;
      if (rt.globalCd > 0 || !phase || phase.attacks.length === 0 || rt.dash || rt.spiral) continue;
      if (dist > Math.max(host.viewW(), host.viewH()) * 0.9) continue; // only attack when on/near screen
      let total = 0;
      for (let i = 0; i < phase.attacks.length; i++) if (rt.cds[i] <= 0) total += phase.attacks[i].weight ?? 1;
      if (total <= 0) continue;
      let r = host.rng() * total;
      let pick = -1;
      for (let i = 0; i < phase.attacks.length; i++) {
        if (rt.cds[i] > 0) continue;
        r -= phase.attacks[i].weight ?? 1;
        if (r <= 0) {
          pick = i;
          break;
        }
      }
      if (pick < 0) continue;
      const atk = phase.attacks[pick];
      rt.cds[pick] = atk.cooldownSec * cdMul;
      rt.globalCd = 0.8 * cdMul;
      rt.busy = atk.telegraphSec;
      this.execute(rt, atk, phase, host);
    }
  }

  private execute(rt: BossRuntime, atk: BossAttackDef, phase: BossPhaseDef, host: SimHost): void {
    const e = rt.enemy;
    const tg = this.telegraphs;
    const dmg = Math.max(0, Math.round(atk.damage * rt.damageMul * (phase.damageMul ?? 1)));
    const px = host.playerX();
    const py = host.playerY();
    const toPlayer = Math.atan2(py - e.y, px - e.x);
    const color = rt.def.color;
    const core = rt.def.coreColor;
    const owner = e.id;
    const tel = Math.max(0.25, atk.telegraphSec);

    switch (atk.kind) {
      case 'radial_burst': {
        const count = atk.count ?? 16;
        const speed = atk.speed ?? 220;
        tg.add(host, {
          shape: 'ring',
          x: e.x,
          y: e.y,
          radius: e.radius + 46,
          innerRadius: e.radius + 8,
          duration: tel,
          damage: 0,
          color,
          source: 'boss',
          ownerId: owner,
          autoResolve: false,
          onFire: () => {
            if (e.hp <= 0) return;
            const off = host.rng() * TAU;
            for (let i = 0; i < count; i++) {
              host.fireEnemyBullet(e.x, e.y, off + (i * TAU) / count, speed, 8, dmg, color, core);
            }
          },
        });
        break;
      }
      case 'aimed_spread': {
        const count = atk.count ?? 5;
        const speed = atk.speed ?? 250;
        const spread = atk.spreadRad ?? 0.8;
        tg.add(host, {
          shape: 'cone',
          x: e.x,
          y: e.y,
          angle: toPlayer,
          radius: 280,
          arc: spread + 0.12,
          duration: tel,
          damage: 0,
          color,
          source: 'boss',
          ownerId: owner,
          autoResolve: false,
          onFire: (t) => {
            if (e.hp <= 0) return;
            for (let i = 0; i < count; i++) {
              const a = t.state.angle + (count === 1 ? 0 : (i / (count - 1) - 0.5) * spread);
              host.fireEnemyBullet(e.x, e.y, a, speed, 8, dmg, color, core);
            }
          },
        });
        break;
      }
      case 'spiral': {
        const count = atk.count ?? 40;
        const dur = atk.durationSec ?? 3;
        tg.add(host, {
          shape: 'circle',
          x: e.x,
          y: e.y,
          radius: e.radius + 30,
          duration: tel,
          damage: 0,
          color,
          source: 'boss',
          ownerId: owner,
          autoResolve: false,
          impactFx: false,
          onFire: () => {
            if (e.hp <= 0) return;
            rt.spiral = {
              left: count,
              interval: dur / Math.max(1, count / 2),
              timer: 0,
              angle: host.rng() * TAU,
              angVel: (TAU * 1.25) / dur,
              speed: atk.speed ?? 210,
              damage: dmg,
            };
          },
        });
        break;
      }
      case 'charge': {
        const length = atk.length ?? 520;
        const speed = atk.speed ?? 900;
        const width = atk.radius ?? Math.max(50, e.radius * 1.4);
        tg.add(host, {
          shape: 'line',
          x: e.x,
          y: e.y,
          angle: toPlayer,
          radius: width,
          length,
          width,
          duration: tel,
          damage: 0,
          color,
          source: 'boss',
          ownerId: owner,
          autoResolve: false,
          onFire: (t) => {
            if (e.hp <= 0) return;
            const a = t.state.angle;
            rt.dash = { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, time: length / speed, damage: dmg, hit: false };
            host.shake(4);
          },
        });
        rt.busy = tel;
        break;
      }
      case 'slam': {
        tg.add(host, {
          shape: 'circle',
          x: px,
          y: py,
          radius: atk.radius ?? 110,
          duration: tel,
          damage: dmg,
          color,
          source: 'boss',
          ownerId: owner,
        });
        rt.busy = tel * 0.6;
        break;
      }
      case 'meteor_rain': {
        const count = atk.count ?? 5;
        const r = atk.radius ?? 80;
        for (let i = 0; i < count; i++) {
          const a = host.rng() * TAU;
          const d = i === 0 ? 0 : 60 + host.rng() * 260;
          tg.add(host, {
            shape: 'circle',
            x: px + Math.cos(a) * d,
            y: py + Math.sin(a) * d,
            radius: r,
            duration: tel + i * 0.16,
            damage: dmg,
            color,
            source: 'boss',
            ownerId: owner,
          });
        }
        rt.busy = 0.4;
        break;
      }
      case 'nova': {
        const maxR = atk.radius ?? 200;
        const pulses = Math.max(1, atk.count ?? 1);
        const speed = atk.speed ?? 0;
        for (let p = 0; p < pulses; p++) {
          if (speed > 0) {
            const band = 36;
            tg.add(host, {
              shape: 'circle',
              x: e.x,
              y: e.y,
              radius: maxR,
              duration: tel + p * 0.7,
              activeDuration: maxR / speed,
              damage: dmg,
              color,
              source: 'boss',
              ownerId: owner,
              autoResolve: true,
              impactFx: false,
              onFire: (t) => {
                t.state.shape = 'ring';
                t.state.x = e.x;
                t.state.y = e.y;
                t.state.radius = e.radius;
                t.state.innerRadius = Math.max(0, e.radius - band);
              },
              onActive: (t) => {
                const rr = e.radius + speed * t.activeElapsed;
                t.state.radius = Math.min(maxR, rr);
                t.state.innerRadius = Math.max(0, t.state.radius - band);
              },
            });
          } else {
            tg.add(host, {
              shape: 'circle',
              x: e.x,
              y: e.y,
              radius: maxR,
              duration: tel + p * 0.7,
              damage: dmg,
              color,
              source: 'boss',
              ownerId: owner,
            });
          }
        }
        rt.busy = tel;
        break;
      }
      case 'laser_sweep': {
        const beams = Math.max(1, atk.count ?? 1);
        const sweep = atk.spreadRad ?? 2.4;
        const dur = atk.durationSec ?? 2.4;
        const len = atk.length ?? 700;
        const width = atk.radius ?? 32;
        const dir = host.rng() < 0.5 ? -1 : 1;
        for (let b = 0; b < beams; b++) {
          const start = toPlayer - (sweep * 0.5) * dir + (b * TAU) / beams;
          tg.add(host, {
            shape: 'line',
            x: e.x,
            y: e.y,
            angle: start,
            radius: width,
            length: len,
            width,
            duration: tel,
            activeDuration: dur,
            damage: dmg,
            color,
            source: 'boss',
            ownerId: owner,
            impactFx: false,
            onActive: (t, dt) => {
              t.state.x = e.x;
              t.state.y = e.y;
              t.state.angle += ((sweep * dir) / dur) * dt;
            },
          });
        }
        rt.busy = tel + dur;
        break;
      }
      case 'summon': {
        const count = atk.count ?? 4;
        const id = atk.summonId ?? 'clockwork_knight';
        tg.add(host, {
          shape: 'circle',
          x: e.x,
          y: e.y,
          radius: e.radius + 70,
          duration: tel,
          damage: 0,
          color,
          source: 'boss',
          ownerId: owner,
          autoResolve: false,
          impactFx: false,
          onFire: () => {
            if (e.hp <= 0) return;
            for (let i = 0; i < count; i++) {
              const a = (i * TAU) / count;
              host.spawnArchetype(
                id,
                e.x + Math.cos(a) * (e.radius + 40),
                e.y + Math.sin(a) * (e.radius + 40),
                host.rampHpMul(),
                1.05,
                host.rampDamageMul(),
                true
              );
            }
          },
        });
        break;
      }
      case 'teleport': {
        const a = host.rng() * TAU;
        const tx = px + Math.cos(a) * 170;
        const ty = py + Math.sin(a) * 170;
        tg.add(host, {
          shape: 'circle',
          x: tx,
          y: ty,
          radius: atk.radius ?? 95,
          duration: tel,
          damage: dmg,
          color,
          source: 'boss',
          ownerId: owner,
          onFire: () => {
            if (e.hp <= 0) return;
            e.x = tx;
            e.y = ty;
            e.knockX = 0;
            e.knockY = 0;
          },
        });
        rt.busy = tel;
        break;
      }
      case 'pull': {
        const radius = atk.radius ?? 600;
        tg.add(host, {
          shape: 'ring',
          x: e.x,
          y: e.y,
          radius,
          innerRadius: radius - 40,
          duration: tel,
          damage: 0,
          color,
          source: 'boss',
          ownerId: owner,
          autoResolve: false,
          impactFx: false,
          onFire: () => {
            if (e.hp <= 0) return;
            rt.pull = { time: atk.durationSec ?? 2.5, speed: atk.speed ?? 140, radius };
          },
        });
        break;
      }
    }
  }

  /** Refresh the HUD info objects in place (called at HUD cadence). */
  refreshHud(): BossHudInfo[] {
    this.hud.length = 0;
    for (const rt of this.bosses) {
      const e = rt.enemy;
      if (e.hp <= 0) continue;
      const h = rt.hud;
      h.hp = Math.max(0, Math.round(e.hp));
      h.maxHp = e.maxHp;
      h.phase = rt.phaseIndex + 1;
      h.phaseName = rt.def.phases[rt.phaseIndex]?.name;
      h.enraged = !!e.enraged;
      this.hud.push(h);
    }
    // final boss first
    if (this.hud.length > 1) this.hud.sort((a, b) => (a.kind === b.kind ? a.uid - b.uid : a.kind === 'final' ? -1 : 1));
    return this.hud;
  }

  clear(): void {
    this.bosses.length = 0;
    this.hud.length = 0;
  }
}
