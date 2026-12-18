/**
 * juice.ts — screen shake (trauma model), hitstop, squash/stretch springs,
 * i-frame blink and easing curves.
 *
 * Drop-in target: src/engine/fx/juice.ts
 *
 * Replaces GameEngine's `shakeMagnitude` random-angle jitter
 * (GameEngine.ts step(), ~L748-758) which re-rolls a uniformly random
 * direction every frame -> reads as "vibration", not impact. Trauma shake is
 * smooth (value-noise driven), directional on demand, and decays
 * quadratically so small hits stay subtle while boss kills punch.
 */

// ------------------------------------------------------------------ easing
export const ease = {
  linear: (t: number) => t,
  outQuad: (t: number) => 1 - (1 - t) * (1 - t),
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inCubic: (t: number) => t * t * t,
  outQuint: (t: number) => 1 - Math.pow(1 - t, 5),
  inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t: number, s = 2.2) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  outElastic: (t: number) =>
    t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1,
};

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// 1D smooth value noise (deterministic) for shake
function noise1(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n: number) => {
    let v = Math.imul(n ^ seed, 0x27d4eb2d);
    v ^= v >>> 15;
    v = Math.imul(v, 0x85ebca6b);
    v ^= v >>> 13;
    return ((v >>> 0) / 4294967295) * 2 - 1;
  };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}

// ------------------------------------------------------------------ shake
export interface ShakeOffset {
  x: number;
  y: number;
  rot: number; // radians — apply around screen centre for big hits
}

export class TraumaShake {
  /** 0..1 — add with addTrauma(); output amplitude = trauma^2 */
  trauma = 0;
  maxOffset = 2.6; // subtle comfort micro-shake (px at trauma 1; max ~2.6px)
  maxRot = 0; // zero screen rotation to prevent motion sickness on long runs
  decayPerSec = 4.2;
  frequency = 22; // gentle noise samples / sec
  private t = 0;
  private dirX = 0;
  private dirY = 0;
  private dirWeight = 0;

  /** amount ≈ 0.15 tiny hit, 0.3 player hurt, 0.5 miniboss, 0.8 boss kill */
  addTrauma(amount: number, dirX = 0, dirY = 0): void {
    this.trauma = Math.min(1, this.trauma + amount);
    const len = Math.hypot(dirX, dirY);
    if (len > 0.001) {
      this.dirX = dirX / len;
      this.dirY = dirY / len;
      this.dirWeight = 0.6; // bias the first frames along the impact direction
    }
  }

  update(dt: number): ShakeOffset {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - this.decayPerSec * dt);
    this.dirWeight = Math.max(0, this.dirWeight - dt * 6);
    const s = this.trauma * this.trauma;
    if (s <= 0.0001) {
      this.out.x = 0;
      this.out.y = 0;
      this.out.rot = 0;
      return this.out;
    }
    const ft = this.t * this.frequency;
    let x = noise1(ft, 11) * this.maxOffset * s;
    let y = noise1(ft, 37) * this.maxOffset * s;
    x = x * (1 - this.dirWeight) + this.dirX * this.maxOffset * s * this.dirWeight;
    y = y * (1 - this.dirWeight) + this.dirY * this.maxOffset * s * this.dirWeight;
    this.out.x = x;
    this.out.y = y;
    this.out.rot = noise1(ft, 71) * this.maxRot * s;
    return this.out;
  }
  private readonly out: ShakeOffset = { x: 0, y: 0, rot: 0 };
}

// ------------------------------------------------------------------ hitstop
/**
 * Hitstop = freeze simulation for a few frames on heavy impacts, while still
 * rendering (flash/particles may keep animating on real time).
 *
 * Usage in GameEngine.loop():
 *   const simDt = this.hitstop.filter(dt);
 *   if (simDt > 0) this.step(simDt);
 */
export class Hitstop {
  private remaining = 0;
  /** real seconds since the last accepted minor trigger */
  private sinceMinor = 999;
  /**
   * Minor freezes (< 0.05 s, e.g. big hits) are rate-limited to one per
   * `minorCooldown` — in a late-game horde nearly every hit is "big", and
   * unthrottled micro-freezes stall the sim ~50% of the time (reads as lag).
   */
  minorCooldown = 0.6;
  /** Use sparingly: 0.035 crit, 0.06 miniboss kill, 0.09 boss phase / kill, 0.05 player hurt. */
  trigger(seconds: number): void {
    if (seconds < 0.05) {
      if (this.sinceMinor < this.minorCooldown) return;
      this.sinceMinor = 0;
    }
    this.remaining = Math.max(this.remaining, Math.min(0.12, seconds));
  }
  get active(): boolean {
    return this.remaining > 0;
  }
  filter(dt: number): number {
    this.sinceMinor += dt;
    if (this.remaining <= 0) return dt;
    this.remaining -= dt;
    // ease back in: last frame runs at reduced speed instead of a hard cut
    return this.remaining > 0 ? 0 : Math.min(dt, -this.remaining) * 0.5;
  }
}

// ------------------------------------------------------------------ squash / stretch
/**
 * Critically-damped-ish spring on a single scalar (1 = rest). Kick it with
 * impulse(): negative -> squash, positive -> stretch. Use one per player and
 * keep a small Map<enemyId, Spring> for enemies that were hit recently.
 */
export class ScaleSpring {
  value = 1;
  vel = 0;
  stiffness = 340;
  damping = 18;
  impulse(v: number): void {
    this.vel = Math.max(-40, Math.min(40, this.vel + v));
  }
  /**
   * Sub-stepped semi-implicit Euler (h ≤ 1/120 s) so large frame dts (slow
   * devices, hitches up to the engine's 0.1 s clamp) can never blow up; value
   * and velocity are clamped as a last line of defence.
   */
  update(dt: number): number {
    const d = Math.min(Math.max(0, dt), 0.25);
    const n = Math.max(1, Math.ceil(d * 120));
    const h = d / n;
    for (let i = 0; i < n; i++) {
      const a = -this.stiffness * (this.value - 1) - this.damping * this.vel;
      this.vel += a * h;
      this.value += this.vel * h;
    }
    if (!Number.isFinite(this.value) || !Number.isFinite(this.vel)) {
      this.value = 1;
      this.vel = 0;
    }
    if (this.value < 0.6) {
      this.value = 0.6;
      if (this.vel < 0) this.vel = 0;
    } else if (this.value > 1.5) {
      this.value = 1.5;
      if (this.vel > 0) this.vel = 0;
    }
    this.vel = Math.max(-40, Math.min(40, this.vel));
    return this.value;
  }
  /** Volume-preserving pair: [scaleX, scaleY] (reused tuple — do not keep a reference) */
  private readonly out: [number, number] = [1, 1];
  get xy(): [number, number] {
    const sy = this.value;
    this.out[0] = 1 / Math.sqrt(Math.max(0.2, sy));
    this.out[1] = sy;
    return this.out;
  }
}

/** Enemy hit-squash pool keyed by entity id (auto-prunes resting springs). */
export class SpringBank {
  private readonly springs = new Map<number, ScaleSpring>();
  kick(id: number, v: number): void {
    let s = this.springs.get(id);
    if (!s) {
      s = new ScaleSpring();
      s.stiffness = 520;
      s.damping = 22;
      this.springs.set(id, s);
    }
    s.impulse(v);
  }
  update(dt: number): void {
    for (const [id, s] of this.springs) {
      s.update(dt);
      if (Math.abs(s.value - 1) < 0.002 && Math.abs(s.vel) < 0.02) this.springs.delete(id);
    }
  }
  xy(id: number): [number, number] {
    const s = this.springs.get(id);
    return s ? s.xy : REST;
  }
}
const REST: [number, number] = [1, 1];

// ------------------------------------------------------------------ i-frames
/**
 * Classic i-frame blink. Current code (renderer.ts drawPlayer ~L1205) only
 * drops alpha to 0.65 at 20Hz which is barely readable. Readable blink =
 * ~12Hz hard on/off, with the "off" phase at 0.25 alpha (never fully gone,
 * so the player never loses track of the character in a swarm).
 */
export function iFrameAlpha(invulnTimer: number, time: number, hz = 12): number {
  if (invulnTimer <= 0) return 1;
  // speed up blink in the last 0.25s so the end of invulnerability is telegraphed
  const f = invulnTimer < 0.25 ? hz * 1.8 : hz;
  return Math.floor(time * f * 2) % 2 === 0 ? 1 : 0.25;
}
