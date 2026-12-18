/**
 * particles.ts — pooled, allocation-free particle system with additive
 * glow sprites and per-event presets.
 *
 * Drop-in target: src/engine/fx/particles.ts
 *
 * Replaces: GameEngine.spawnParticles/updateParticles (GameEngine.ts ~L2217-2257)
 * and renderer.ts drawParticles (~L1627). Problems fixed:
 *   - `particles.splice(i,1)` + object literal per spawn  -> GC churn at 400+ mobs
 *   - one uniform radial burst (45–185 px/s, 0.25–0.57 s) for EVERY event
 *     (hit, kill, pickup, boss) -> generic "confetti" look
 *   - ctx.save/restore + path per particle -> slow; no additive light
 *
 * Memory: Structure-of-Arrays in Float32Array, swap-remove on death.
 */
import type { ParticleEntity } from '../renderer';
import { ctx2d, getGlowSprite, getKeyedSprite, makeCanvas } from './canvasCache';
import { renderQuality } from './quality';

export type FxShape = ParticleEntity['shape'] | 'ember' | 'shard' | 'smoke' | 'petal';
const SHAPES: FxShape[] = ['circle', 'star', 'ring', 'spark', 'ember', 'shard', 'smoke', 'petal'];
const SHAPE_ID = new Map<FxShape, number>(SHAPES.map((s, i) => [s, i]));

export interface EmitOptions {
  x: number;
  y: number;
  count: number;
  color: string;
  shape?: FxShape;
  speed?: [number, number]; // px/s min,max
  life?: [number, number]; // s
  size?: [number, number]; // px
  angle?: number; // centre direction (rad); omit = radial
  spread?: number; // rad (2π = full circle)
  gravity?: number; // px/s² (+y down)
  drag?: number; // 1/s exponential
  additive?: boolean;
  spin?: number; // rad/s for shard/petal/star
  inherit?: { vx: number; vy: number; k: number }; // inherit some velocity
}

export class ParticlePool {
  readonly capacity: number;
  count = 0;
  private x: Float32Array;
  private y: Float32Array;
  private vx: Float32Array;
  private vy: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size: Float32Array;
  private rot: Float32Array;
  private spin: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private shape: Uint8Array;
  private additive: Uint8Array;
  private color: string[];

  constructor(capacity = 1400) {
    this.capacity = capacity;
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.vx = new Float32Array(capacity);
    this.vy = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.rot = new Float32Array(capacity);
    this.spin = new Float32Array(capacity);
    this.grav = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.shape = new Uint8Array(capacity);
    this.additive = new Uint8Array(capacity);
    this.color = new Array<string>(capacity).fill('#ffffff');
  }

  clear(): void {
    this.count = 0;
  }

  emit(o: EmitOptions): void {
    const cap = Math.min(this.capacity, renderQuality.particleCap);
    const want = renderQuality.particleScale >= 1 || o.count <= 1 ? o.count : Math.max(1, Math.round(o.count * renderQuality.particleScale));
    const n = Math.min(want, cap - this.count);
    if (n <= 0) return;
    const [s0, s1] = o.speed ?? [45, 185];
    const [l0, l1] = o.life ?? [0.25, 0.55];
    const [z0, z1] = o.size ?? [2.5, 6];
    const spread = o.spread ?? Math.PI * 2;
    const base = o.angle ?? 0;
    const sid = SHAPE_ID.get(o.shape ?? 'circle') ?? 0;
    for (let k = 0; k < n; k++) {
      const i = this.count++;
      const a = o.angle === undefined ? Math.random() * Math.PI * 2 : base + (Math.random() - 0.5) * spread;
      // bias speeds toward the low end: few fast streaks, many slow motes (reads as "weight")
      const r = Math.random();
      const spd = s0 + (s1 - s0) * r * r;
      this.x[i] = o.x;
      this.y[i] = o.y;
      this.vx[i] = Math.cos(a) * spd + (o.inherit ? o.inherit.vx * o.inherit.k : 0);
      this.vy[i] = Math.sin(a) * spd + (o.inherit ? o.inherit.vy * o.inherit.k : 0);
      const life = l0 + (l1 - l0) * Math.random();
      this.life[i] = life;
      this.maxLife[i] = life;
      this.size[i] = z0 + (z1 - z0) * Math.random();
      this.rot[i] = Math.random() * Math.PI * 2;
      this.spin[i] = (o.spin ?? 0) * (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random());
      this.grav[i] = o.gravity ?? 0;
      this.drag[i] = o.drag ?? 4;
      this.shape[i] = sid;
      this.additive[i] = (o.additive ?? true) ? 1 : 0;
      this.color[i] = o.color;
    }
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.count) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.swapRemove(i);
        continue;
      }
      const d = Math.exp(-this.drag[i] * dt);
      this.vx[i] *= d;
      this.vy[i] = this.vy[i] * d + this.grav[i] * dt;
      this.x[i] += this.vx[i] * dt;
      this.y[i] += this.vy[i] * dt;
      this.rot[i] += this.spin[i] * dt;
      i++;
    }
  }

  private swapRemove(i: number): void {
    const j = --this.count;
    if (i === j) return;
    this.x[i] = this.x[j];
    this.y[i] = this.y[j];
    this.vx[i] = this.vx[j];
    this.vy[i] = this.vy[j];
    this.life[i] = this.life[j];
    this.maxLife[i] = this.maxLife[j];
    this.size[i] = this.size[j];
    this.rot[i] = this.rot[j];
    this.spin[i] = this.spin[j];
    this.grav[i] = this.grav[j];
    this.drag[i] = this.drag[j];
    this.shape[i] = this.shape[j];
    this.additive[i] = this.additive[j];
    this.color[i] = this.color[j];
  }

  /**
   * Draw in WORLD space (call inside renderGameFrame's camera transform,
   * replacing drawParticles). Two passes: normal-blend first (smoke, shards,
   * petals), then additive ('lighter') glow pass.
   */
  draw(ctx: CanvasRenderingContext2D, minX = -1e9, minY = -1e9, maxX = 1e9, maxY = 1e9): void {
    ctx.save();
    for (let pass = 0; pass < 2; pass++) {
      ctx.globalCompositeOperation = pass === 0 ? 'source-over' : 'lighter';
      for (let i = 0; i < this.count; i++) {
        if (this.additive[i] !== pass) continue;
        const px = this.x[i];
        const py = this.y[i];
        if (px < minX || px > maxX || py < minY || py > maxY) continue;
        const t = this.life[i] / this.maxLife[i]; // 1 -> 0
        const s = this.size[i];
        const col = this.color[i];
        const shape = SHAPES[this.shape[i]];
        switch (shape) {
          case 'spark': {
            // velocity-stretched streak; thins as it dies
            ctx.globalAlpha = Math.min(1, t * 1.6);
            ctx.strokeStyle = col;
            ctx.lineWidth = Math.max(1, s * 0.5 * t + 0.4);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(px - this.vx[i] * 0.035, py - this.vy[i] * 0.035);
            ctx.stroke();
            break;
          }
          case 'ember': {
            // glow sprite + hot core; fast rect path in dense bursts to avoid additive texture fill-rate stalls
            const flick = 0.75 + 0.25 * Math.sin(this.rot[i] * 9 + i);
            if (this.count > 160) {
              const hs = s * (0.9 + 0.6 * t);
              ctx.globalAlpha = t * flick * 0.75;
              ctx.fillStyle = col;
              ctx.fillRect(px - hs, py - hs, hs * 2, hs * 2);
              ctx.fillStyle = '#fff6df';
              ctx.globalAlpha = t * 0.9;
              ctx.fillRect(px - 0.75, py - 0.75, 1.5, 1.5);
            } else {
              const r = s * (0.6 + 0.6 * t) * 3;
              ctx.globalAlpha = t * flick;
              ctx.drawImage(getGlowSprite(col, 0.15), px - r, py - r, r * 2, r * 2);
              ctx.fillStyle = '#fff6df';
              ctx.globalAlpha = t * 0.9;
              ctx.fillRect(px - 0.75, py - 0.75, 1.5, 1.5);
            }
            break;
          }
          case 'ring': {
            const r = s * (1 + (1 - t) * 3.2);
            ctx.globalAlpha = t * 0.85;
            ctx.strokeStyle = col;
            ctx.lineWidth = Math.max(0.8, 2.6 * t);
            ctx.beginPath();
            ctx.arc(px, py, r, 0, Math.PI * 2);
            ctx.stroke();
            break;
          }
          case 'star': {
            const r = s * (0.4 + 0.8 * Math.sin(t * Math.PI)); // grow then shrink
            const R = r * 1.45;
            ctx.globalAlpha = 1;
            ctx.drawImage(getParticleFrame(col, 1, this.rot[i]), px - R, py - R, R * 2, R * 2);
            break;
          }
          case 'shard': {
            // tumbling crystal fragment (baked tumble frames)
            ctx.globalAlpha = Math.min(1, t * 2);
            const R = s * 1.3;
            ctx.drawImage(getParticleFrame(col, 2, this.rot[i]), px - R, py - R, R * 2, R * 2);
            break;
          }
          case 'smoke': {
            const r = s * (1.2 + (1 - t) * 2.4);
            ctx.globalAlpha = t * 0.35;
            ctx.drawImage(getGlowSprite(col, 0.05), px - r, py - r, r * 2, r * 2);
            break;
          }
          case 'petal': {
            ctx.globalAlpha = Math.min(1, t * 2.2);
            const R = s * 1.1;
            ctx.drawImage(getParticleFrame(col, 3, this.rot[i]), px - R, py - R, R * 2, R * 2);
            break;
          }
          default: {
            // 'circle' -> soft glow dot
            const r = (s * t + 0.6) * 2.2;
            ctx.globalAlpha = t;
            ctx.drawImage(getGlowSprite(col, 0.3), px - r, py - r, r * 2, r * 2);
          }
        }
      }
    }
    ctx.restore();
  }
}

const PARTICLE_FRAMES = 12;
const PF_SIZE = 32;
/**
 * Baked rotation/tumble frames for star (kind 1), shard (2), petal (3).
 * Sprite is centred; unit radius maps to PF_SIZE/2.
 */
function getParticleFrame(color: string, kind: number, rot: number): HTMLCanvasElement {
  const u = rot / (Math.PI * 2);
  const f = Math.floor((u - Math.floor(u)) * PARTICLE_FRAMES) % PARTICLE_FRAMES;
  return getKeyedSprite(color, 500 + kind * 64 + f, () => {
    const c = makeCanvas(PF_SIZE, PF_SIZE);
    const g = ctx2d(c);
    const a = (f / PARTICLE_FRAMES) * Math.PI * 2;
    const h = PF_SIZE / 2;
    g.translate(h, h);
    g.fillStyle = color;
    if (kind === 1) {
      fourPoint(g, 0, 0, h * 0.97, h * 0.22, a);
      g.fill();
    } else if (kind === 2) {
      const s = h / 1.3;
      g.rotate(a);
      g.scale(1, Math.abs(Math.cos(a * 1.7)) * 0.8 + 0.2);
      g.beginPath();
      g.moveTo(s * 1.2, 0);
      g.lineTo(-s * 0.4, s * 0.55);
      g.lineTo(-s * 0.7, -s * 0.3);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath();
      g.moveTo(s * 1.2, 0);
      g.lineTo(-s * 0.7, -s * 0.3);
      g.lineTo(-s * 0.2, -s * 0.05);
      g.closePath();
      g.fill();
    } else {
      const s = h / 1.1;
      g.rotate(a);
      g.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(a * 2)));
      g.beginPath();
      g.ellipse(0, 0, s, s * 0.5, 0, 0, Math.PI * 2);
      g.fill();
    }
    return c;
  });
}

function fourPoint(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, r: number, rot: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rr = i % 2 === 0 ? R : r;
    const a = rot + (i * Math.PI) / 4;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

// ======================================================================
// Presets — one call per gameplay event. Keep counts low: readability >
// spectacle in a horde game. Numbers tuned for 72px-tall player sprite.
// ======================================================================
// Reused option objects for the highest-frequency presets (no per-hit allocation).
const HIT_SPARK: EmitOptions = { x: 0, y: 0, count: 3, color: '#fff4d6', shape: 'spark', angle: 0, spread: 1.1, speed: [160, 340], life: [0.09, 0.18], size: [2, 3.5], drag: 9 };
const HIT_DOT: EmitOptions = { x: 0, y: 0, count: 2, color: '#fff', shape: 'circle', angle: 0, spread: 1.6, speed: [40, 110], life: [0.15, 0.28], size: [2, 3.5] };
const PICKUP_GLINT: EmitOptions = { x: 0, y: 0, count: 3, color: '#fff', shape: 'spark', angle: -Math.PI / 2, spread: 1.4, speed: [60, 140], life: [0.15, 0.25], size: [1.5, 2.5] };

export const FxPresets = {
  /** Enemy took a hit. dirX/dirY = knockback direction (sparks spray along it). */
  hit(p: ParticlePool, x: number, y: number, color: string, dirX: number, dirY: number): void {
    const a = Math.atan2(dirY, dirX);
    const s = HIT_SPARK;
    s.x = x;
    s.y = y;
    s.angle = a;
    p.emit(s);
    const d = HIT_DOT;
    d.x = x;
    d.y = y;
    d.angle = a;
    d.color = color;
    p.emit(d);
  },

  /** Enemy died. Shape-aware debris so kills feel different per archetype. */
  kill(
    p: ParticlePool,
    x: number,
    y: number,
    shape: string,
    color: string,
    coreColor: string,
    big = false
  ): void {
    const m = big ? 3 : 1;
    p.emit({ x, y, count: 1, color: coreColor, shape: 'ring', speed: [0, 0], life: [0.28, 0.32], size: [big ? 14 : 7, big ? 16 : 8] });
    switch (shape) {
      case 'slime':
      case 'jelly':
        p.emit({ x, y, count: 7 * m, color, shape: 'circle', speed: [60, 200], life: [0.3, 0.55], size: [3, 6], gravity: 380, drag: 2.5, additive: false });
        break;
      case 'knight':
      case 'golem':
      case 'drone':
        p.emit({ x, y, count: 6 * m, color, shape: 'shard', speed: [90, 260], life: [0.35, 0.6], size: [4, 8], gravity: 520, drag: 1.8, spin: 10, additive: false });
        p.emit({ x, y, count: 3 * m, color: '#2a2233', shape: 'smoke', speed: [10, 40], life: [0.5, 0.8], size: [6, 10], additive: false });
        break;
      case 'bat':
        p.emit({ x, y, count: 6 * m, color, shape: 'petal', speed: [40, 150], life: [0.45, 0.8], size: [3, 5], gravity: 90, drag: 2.2, spin: 7, additive: false });
        break;
      default:
        p.emit({ x, y, count: 6 * m, color: coreColor, shape: 'star', speed: [50, 170], life: [0.25, 0.45], size: [2.5, 4.5], spin: 6 });
    }
    p.emit({ x, y, count: 4 * m, color: coreColor, shape: 'ember', speed: [20, 90], life: [0.4, 0.8], size: [1.2, 2.2], gravity: -40, drag: 2 });
  },

  /** Gem / coin collected — tiny upward glints toward the player. */
  pickup(p: ParticlePool, x: number, y: number, color: string): void {
    const o = PICKUP_GLINT;
    o.x = x;
    o.y = y;
    o.color = color;
    p.emit(o);
  },

  /** Level-up / chest — column of rising embers + gold ring. */
  levelUp(p: ParticlePool, x: number, y: number): void {
    p.emit({ x, y, count: 1, color: '#f7dfa4', shape: 'ring', speed: [0, 0], life: [0.5, 0.5], size: [22, 22] });
    p.emit({ x, y: y + 12, count: 22, color: '#f2c86b', shape: 'ember', angle: -Math.PI / 2, spread: 0.9, speed: [80, 260], life: [0.6, 1.1], size: [1.2, 2.6], gravity: -60, drag: 1.6 });
  },

  /** Player hurt — dark crimson flecks, normal blend (no glow: hurt shouldn't look pretty). */
  playerHurt(p: ParticlePool, x: number, y: number): void {
    p.emit({ x, y, count: 8, color: '#9f1d3a', shape: 'shard', speed: [80, 220], life: [0.25, 0.45], size: [2.5, 4.5], gravity: 420, spin: 12, additive: false });
  },

  /** Continuous trail mote — call per projectile every ~2 frames. */
  trail(p: ParticlePool, x: number, y: number, color: string): void {
    p.emit({ x, y, count: 1, color, shape: 'ember', speed: [0, 12], life: [0.18, 0.3], size: [1, 1.8], drag: 6 });
  },
};

/** Map legacy GameEngine.spawnParticles(shape) calls 1:1 during migration. */
export function emitLegacy(
  p: ParticlePool,
  x: number,
  y: number,
  color: string,
  count: number,
  shape: ParticleEntity['shape']
): void {
  p.emit({ x, y, count, color, shape, speed: [45, 185], life: [0.25, 0.57], size: [2.5, 6] });
}
