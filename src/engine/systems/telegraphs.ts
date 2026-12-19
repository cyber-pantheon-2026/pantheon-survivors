/**
 * Pooled telegraphs: warning shapes that resolve into damage (or heal) when their
 * timer completes, optionally staying "active" for a while (laser sweeps, charge lanes).
 */
import type { LocalizedText, TelegraphShape, TelegraphState } from '../../types/game';
import { distSqToSegment, normalizeAngle, Pool } from './core';
import type { SimHost } from './host';

const DANGER_ZONE_LABEL: LocalizedText = {
  'zh-TW': '危險結界',
  en: 'Danger Zone',
  ja: '危険エリア',
};

export interface TelegraphSpec {
  shape: TelegraphShape;
  x: number;
  y: number;
  angle?: number;
  radius: number;
  innerRadius?: number;
  length?: number;
  width?: number;
  arc?: number;
  duration: number;
  /** seconds the shape stays live after firing (damage on contact each step) */
  activeDuration?: number;
  damage: number;
  /** extra damage dealt to enemies inside when it fires (meteor shower) */
  enemyDamage?: number;
  heal?: boolean;
  color: string;
  source: TelegraphState['source'];
  style?: TelegraphState['style'];
  ownerId?: number;
  onFire?: (t: TelegraphEntry) => void;
  /** called every step while active (after onFire) */
  onActive?: (t: TelegraphEntry, dt: number) => void;
  /** when false the default player damage test is skipped at fire time */
  autoResolve?: boolean;
  impactFx?: boolean;
}

export interface TelegraphEntry {
  state: TelegraphState;
  elapsed: number;
  duration: number;
  activeDuration: number;
  activeElapsed: number;
  damage: number;
  enemyDamage: number;
  heal: boolean;
  fired: boolean;
  done: boolean;
  ownerId: number;
  autoResolve: boolean;
  impactFx: boolean;
  onFire: ((t: TelegraphEntry) => void) | null;
  onActive: ((t: TelegraphEntry, dt: number) => void) | null;
}

function makeEntry(): TelegraphEntry {
  return {
    state: {
      id: 0,
      shape: 'circle',
      x: 0,
      y: 0,
      angle: 0,
      radius: 0,
      progress: 0,
      active: false,
      danger: true,
      color: '#f43f5e',
      source: 'boss',
      style: 'default',
    },
    elapsed: 0,
    duration: 1,
    activeDuration: 0,
    activeElapsed: 0,
    damage: 0,
    enemyDamage: 0,
    heal: false,
    fired: false,
    done: false,
    ownerId: 0,
    autoResolve: true,
    impactFx: true,
    onFire: null,
    onActive: null,
  };
}

const SCRATCH: import('../../types/game').EnemyEntity[] = [];

export class TelegraphSystem {
  readonly entries: TelegraphEntry[] = [];
  /** render-facing view, rebuilt in place each step */
  readonly states: TelegraphState[] = [];
  private readonly pool = new Pool<TelegraphEntry>(makeEntry);
  private readonly cap: number;

  constructor(cap = 160) {
    this.cap = cap;
  }

  add(host: SimHost, s: TelegraphSpec): TelegraphEntry | null {
    if (this.entries.length >= this.cap) return null;
    const t = this.pool.acquire();
    const st = t.state;
    st.id = host.nextId();
    st.shape = s.shape;
    st.x = s.x;
    st.y = s.y;
    st.angle = s.angle ?? 0;
    st.radius = s.radius;
    st.innerRadius = s.innerRadius;
    st.length = s.length;
    st.width = s.width;
    st.arc = s.arc;
    st.progress = 0;
    st.active = false;
    st.danger = !s.heal;
    st.color = s.color;
    st.source = s.source;
    st.style = s.style ?? 'default';
    t.elapsed = 0;
    t.duration = Math.max(0.05, s.duration);
    t.activeDuration = s.activeDuration ?? 0;
    t.activeElapsed = 0;
    t.damage = s.damage;
    t.enemyDamage = s.enemyDamage ?? 0;
    t.heal = !!s.heal;
    t.fired = false;
    t.done = false;
    t.ownerId = s.ownerId ?? 0;
    t.autoResolve = s.autoResolve !== false;
    t.impactFx = s.impactFx !== false;
    t.onFire = s.onFire ?? null;
    t.onActive = s.onActive ?? null;
    this.entries.push(t);
    return t;
  }

  /** Cancels all telegraphs owned by `ownerId` (e.g. boss died). */
  cancelOwner(ownerId: number): void {
    for (const t of this.entries) if (t.ownerId === ownerId) t.done = true;
  }

  clear(): void {
    for (const t of this.entries) this.pool.release(t);
    this.entries.length = 0;
    this.states.length = 0;
  }

  update(dt: number, host: SimHost): void {
    const list = this.entries;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.done) continue;
      if (!t.fired) {
        t.elapsed += dt;
        t.state.progress = Math.min(1, t.elapsed / t.duration);
        if (t.elapsed >= t.duration) {
          t.fired = true;
          if (t.autoResolve) this.resolve(t, host);
          if (t.onFire) t.onFire(t);
          if (t.activeDuration > 0) {
            t.state.active = true;
            t.state.progress = 1;
          } else {
            t.done = true;
          }
        }
      } else {
        t.activeElapsed += dt;
        if (t.onActive) t.onActive(t, dt);
        if (t.autoResolve && t.damage > 0 && this.contains(t, host.playerX(), host.playerY(), 14)) {
          host.hurtPlayer(t.damage, {
            kind: 'telegraph',
            sourceX: t.state.x,
            sourceY: t.state.y,
            label: DANGER_ZONE_LABEL,
          });
        }
        if (t.activeElapsed >= t.activeDuration) t.done = true;
      }
    }
    // compact + publish
    let w = 0;
    const states = this.states;
    states.length = 0;
    for (let r = 0; r < list.length; r++) {
      const t = list[r];
      if (t.done) {
        this.pool.release(t);
        continue;
      }
      list[w++] = t;
      states.push(t.state);
    }
    list.length = w;
  }

  private resolve(t: TelegraphEntry, host: SimHost): void {
    const st = t.state;
    const px = host.playerX();
    const py = host.playerY();
    if (t.heal) {
      if (this.contains(t, px, py, 14)) host.healPlayer(t.damage);
      return;
    }
    if (t.damage > 0 && this.contains(t, px, py, 14)) {
      host.hurtPlayer(t.damage, {
        kind: 'telegraph',
        sourceX: st.x,
        sourceY: st.y,
        label: DANGER_ZONE_LABEL,
      });
    }
    if (t.enemyDamage > 0) {
      const reach = st.shape === 'line' ? (st.length ?? 0) + (st.width ?? 0) : st.radius;
      const n = host.queryEnemies(st.x, st.y, reach, SCRATCH);
      for (let i = 0; i < n; i++) {
        const e = SCRATCH[i];
        if (e.hp <= 0 || e.bossKind) continue;
        if (this.contains(t, e.x, e.y, e.radius)) {
          const dx = e.x - st.x;
          const dy = e.y - st.y;
          const d = Math.hypot(dx, dy) || 1;
          host.damageEnemy(e, t.enemyDamage, (dx / d) * 160, (dy / d) * 160, '#fed7aa');
        }
      }
    }
    if (t.impactFx && st.shape !== 'line') host.impact(st.x, st.y, st.radius);
  }

  /** Point-with-radius containment test for the telegraph's shape. */
  contains(t: TelegraphEntry, x: number, y: number, pad: number): boolean {
    const st = t.state;
    const dx = x - st.x;
    const dy = y - st.y;
    switch (st.shape) {
      case 'circle': {
        const r = st.radius + pad;
        return dx * dx + dy * dy <= r * r;
      }
      case 'ring': {
        const d = Math.hypot(dx, dy);
        return d <= st.radius + pad && d >= (st.innerRadius ?? 0) - pad;
      }
      case 'line': {
        const len = st.length ?? st.radius;
        const hw = (st.width ?? 20) * 0.5 + pad;
        const ex = st.x + Math.cos(st.angle) * len;
        const ey = st.y + Math.sin(st.angle) * len;
        return distSqToSegment(x, y, st.x, st.y, ex, ey) <= hw * hw;
      }
      case 'cone': {
        const d = Math.hypot(dx, dy);
        if (d > st.radius + pad) return false;
        if (d < pad) return true;
        return Math.abs(normalizeAngle(Math.atan2(dy, dx) - st.angle)) <= (st.arc ?? 1) * 0.5;
      }
    }
    return false;
  }
}
