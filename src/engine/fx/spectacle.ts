/**
 * spectacle.ts — pooled "big moment" VFX owned by FxDirector:
 * shockwave rings, light pillars, delayed chain explosions (boss death),
 * full-screen flashes, final-boss arrival overlay and phase-break bursts.
 *
 * Everything is fixed-capacity and allocation-free after construction.
 */
import { getGlowSprite } from './canvasCache';
import { ease } from './juice';
import type { ParticlePool } from './particles';
import { renderQuality } from './quality';
import { getBeamSprite } from '../renderer';

const TAU = Math.PI * 2;

interface Ring {
  active: boolean;
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  width: number;
  color: string;
  squash: number; // 1 = circle, <1 = ground-plane ellipse
}

interface Pillar {
  active: boolean;
  x: number;
  y: number;
  life: number;
  max: number;
  width: number;
  height: number;
  color: string;
}

interface Pending {
  active: boolean;
  delay: number;
  x: number;
  y: number;
  size: number;
  color: string;
  core: string;
}

export class Spectacle {
  private rings: Ring[] = [];
  private pillars: Pillar[] = [];
  private pending: Pending[] = [];
  /** full-screen flash */
  flashColor = '#ffffff';
  flashAlpha = 0;
  flashDecay = 3;
  /** final boss arrival overlay (seconds remaining / total) */
  arrival = 0;
  arrivalMax = 2.8;
  arrivalX = 0;
  arrivalY = 0;
  arrivalColor = '#f43f5e';
  /** boss death radial rays */
  rays = 0;
  raysMax = 1.6;
  raysX = 0;
  raysY = 0;
  raysColor = '#fde68a';
  /** callbacks wired by FxDirector for chain explosions */
  onExplode: ((x: number, y: number, size: number, color: string, core: string) => void) | null = null;

  constructor() {
    for (let i = 0; i < 28; i++)
      this.rings.push({ active: false, x: 0, y: 0, r0: 0, r1: 0, life: 0, max: 1, width: 4, color: '#fff', squash: 1 });
    for (let i = 0; i < 8; i++)
      this.pillars.push({ active: false, x: 0, y: 0, life: 0, max: 1, width: 40, height: 400, color: '#fff' });
    for (let i = 0; i < 24; i++)
      this.pending.push({ active: false, delay: 0, x: 0, y: 0, size: 1, color: '#fff', core: '#fff' });
  }

  ring(x: number, y: number, r0: number, r1: number, life: number, color: string, width = 5, squash = 1): void {
    let slot: Ring | null = null;
    let oldest: Ring = this.rings[0];
    for (const r of this.rings) {
      if (!r.active) {
        slot = r;
        break;
      }
      if (r.life < oldest.life) oldest = r;
    }
    const s = slot ?? oldest;
    s.active = true;
    s.x = x;
    s.y = y;
    s.r0 = r0;
    s.r1 = r1;
    s.life = life;
    s.max = life;
    s.color = color;
    s.width = width;
    s.squash = squash;
  }

  pillar(x: number, y: number, life: number, color: string, width = 60, height = 520): void {
    let s = this.pillars.find((p) => !p.active);
    if (!s) s = this.pillars.reduce((a, b) => (a.life < b.life ? a : b));
    s.active = true;
    s.x = x;
    s.y = y;
    s.life = life;
    s.max = life;
    s.color = color;
    s.width = width;
    s.height = height;
  }

  flash(color: string, alpha: number, decayPerSec = 3): void {
    const a = alpha * renderQuality.flashScale;
    if (a >= this.flashAlpha) {
      this.flashColor = color;
      this.flashAlpha = Math.min(1, a);
      this.flashDecay = decayPerSec;
    }
  }

  /** Schedule n explosions scattered around (x,y) over `spanSec`. */
  chain(x: number, y: number, n: number, spread: number, spanSec: number, color: string, core: string): void {
    const count = Math.max(1, Math.round(n * (renderQuality.level === 'low' ? 0.5 : 1)));
    for (let i = 0; i < count; i++) {
      const s = this.pending.find((p) => !p.active);
      if (!s) return;
      const a = Math.random() * TAU;
      const d = Math.random() * spread;
      s.active = true;
      s.delay = (i / count) * spanSec + Math.random() * 0.08;
      s.x = x + Math.cos(a) * d;
      s.y = y + Math.sin(a) * d * 0.7;
      s.size = 0.6 + Math.random() * 0.7;
      s.color = color;
      s.core = core;
    }
  }

  startArrival(x: number, y: number, color: string): void {
    this.arrival = this.arrivalMax;
    this.arrivalX = x;
    this.arrivalY = y;
    this.arrivalColor = color;
  }

  startRays(x: number, y: number, color: string, dur = 1.6): void {
    this.rays = dur;
    this.raysMax = dur;
    this.raysX = x;
    this.raysY = y;
    this.raysColor = color;
  }

  update(dt: number): void {
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) r.active = false;
    }
    for (const p of this.pillars) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) p.active = false;
    }
    for (const p of this.pending) {
      if (!p.active) continue;
      p.delay -= dt;
      if (p.delay <= 0) {
        p.active = false;
        this.onExplode?.(p.x, p.y, p.size, p.color, p.core);
      }
    }
    if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - this.flashDecay * dt);
    if (this.arrival > 0) this.arrival = Math.max(0, this.arrival - dt);
    if (this.rays > 0) this.rays = Math.max(0, this.rays - dt);
  }

  /** WORLD space: rings + pillars (+ boss rays origin). */
  drawWorld(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.pillars) {
      if (!p.active) continue;
      const t = 1 - p.life / p.max;
      const grow = ease.outCubic(Math.min(1, t / 0.18));
      const fade = t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1;
      const w = p.width * (0.4 + 0.6 * grow) * (1 + 0.15 * Math.sin(t * 40));
      ctx.globalAlpha = 0.85 * fade;
      ctx.drawImage(getBeamSprite(p.color), p.x - w / 2, p.y - p.height * grow, w, p.height * grow);
      ctx.globalAlpha = 0.6 * fade;
      ctx.drawImage(getBeamSprite('#ffffff'), p.x - w * 0.18, p.y - p.height * grow, w * 0.36, p.height * grow);
      const gr = p.width * 1.6;
      ctx.globalAlpha = 0.7 * fade;
      ctx.drawImage(getGlowSprite(p.color, 0.15, 128), p.x - gr, p.y - gr * 0.5, gr * 2, gr);
    }
    for (const r of this.rings) {
      if (!r.active) continue;
      const t = 1 - r.life / r.max;
      const rr = r.r0 + (r.r1 - r.r0) * ease.outCubic(t);
      const a = 1 - t;
      ctx.globalAlpha = a * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (0.35 + a);
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, rr, rr * r.squash, 0, 0, TAU);
      ctx.stroke();
      if (renderQuality.level === 'high') {
        ctx.globalAlpha = a * 0.35;
        ctx.lineWidth = r.width * 2.6 * a + 1;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rr * 0.94, rr * 0.94 * r.squash, 0, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** SCREEN space overlays: rays, arrival letterbox, flash. camX/camY = shaken camera. */
  drawScreen(ctx: CanvasRenderingContext2D, width: number, height: number, camX: number, camY: number, time: number): void {
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    if (this.rays > 0) {
      const t = 1 - this.rays / this.raysMax;
      const sx = this.raysX - camX + halfW;
      const sy = this.raysY - camY + halfH;
      const a = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(sx, sy);
      ctx.rotate(time * 0.25);
      const n = renderQuality.level === 'low' ? 8 : 14;
      const L = Math.hypot(width, height);
      ctx.fillStyle = this.raysColor;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * TAU;
        const wid = 0.05 + 0.04 * Math.sin(i * 7.1);
        ctx.globalAlpha = a * (0.18 + 0.12 * Math.sin(i * 3.3 + time * 4));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(ang - wid) * L, Math.sin(ang - wid) * L);
        ctx.lineTo(Math.cos(ang + wid) * L, Math.sin(ang + wid) * L);
        ctx.closePath();
        ctx.fill();
      }
      const gr = 220 * (0.6 + t);
      ctx.globalAlpha = a;
      ctx.drawImage(getGlowSprite(this.raysColor, 0.2, 128), -gr, -gr, gr * 2, gr * 2);
      ctx.restore();
    }
    if (this.arrival > 0) {
      const t = 1 - this.arrival / this.arrivalMax;
      const inT = ease.outCubic(Math.min(1, t / 0.2));
      const outT = t > 0.8 ? 1 - (t - 0.8) / 0.2 : 1;
      const k = inT * outT;
      const bar = height * 0.11 * k;
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = '#05020a';
      ctx.fillRect(0, 0, width, bar);
      ctx.fillRect(0, height - bar, width, bar);
      // pulsing crimson edge vignette
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.5 + 0.5 * Math.sin(time * 9);
      ctx.globalAlpha = 0.25 * k * pulse;
      ctx.fillStyle = this.arrivalColor;
      ctx.fillRect(0, bar, width, 6);
      ctx.fillRect(0, height - bar - 6, width, 6);
      // beacon on the boss position
      const sx = this.arrivalX - camX + halfW;
      const sy = this.arrivalY - camY + halfH;
      const gr = 260 * (0.8 + 0.2 * pulse);
      ctx.globalAlpha = 0.45 * k;
      ctx.drawImage(getGlowSprite(this.arrivalColor, 0.1, 128), sx - gr, sy - gr, gr * 2, gr * 2);
      ctx.restore();
    }
    if (this.flashAlpha > 0.004) {
      ctx.save();
      ctx.globalAlpha = this.flashAlpha;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}

/** Shared chain-explosion burst (used by Spectacle.onExplode). */
export function explosionBurst(
  particles: ParticlePool,
  spectacle: Spectacle,
  x: number,
  y: number,
  size: number,
  color: string,
  core: string
): void {
  const q = renderQuality.particleScale;
  spectacle.ring(x, y, 10 * size, 120 * size, 0.45, core, 5, 0.55);
  particles.emit({ x, y, count: Math.round(18 * size * q), color: core, shape: 'ember', speed: [80, 420 * size], life: [0.4, 0.9], size: [1.5, 3.5], drag: 2.4 });
  particles.emit({ x, y, count: Math.round(8 * size * q), color, shape: 'shard', speed: [120, 380], life: [0.4, 0.8], size: [4, 9], gravity: 300, spin: 12, additive: false, drag: 1.5 });
  particles.emit({ x, y, count: Math.round(5 * size * q), color: '#2a1d3a', shape: 'smoke', speed: [20, 90], life: [0.7, 1.2], size: [10, 20], additive: false, drag: 1.5 });
  particles.emit({ x, y, count: 1, color: '#ffffff', shape: 'circle', speed: [0, 0], life: [0.18, 0.2], size: [26 * size, 26 * size] });
}
