/**
 * lighting.ts — atmospheric lighting pass: multiplied low-res lightmap
 * (light pools), drifting fog, per-stage specials (god rays / caustics),
 * colour grade, vignette (+ low-HP crimson pulse), abyss vision radius and
 * event tints (blood moon).
 *
 * Budget: one lightmap at quality.lightmapScale (0.25–0.35 of CSS px) with
 * ≤ quality.maxLights glow blits, ~4 full-screen composites. All gradients
 * are baked once; DOMMatrix objects are reused.
 */
import type { RenderFrameState } from '../renderer';
import { ctx2d, getGlowSprite, hexToRgb, makeCanvas } from './canvasCache';
import { renderQuality } from './quality';
import type { StageArt } from './stageArt';

interface Light {
  x: number;
  y: number;
  r: number;
  color: string;
  a: number;
}

const HARD_MAX_LIGHTS = 128;

export class AtmosphereLayer {
  private lightmap: HTMLCanvasElement;
  private lg: CanvasRenderingContext2D;
  private lights: Light[] = [];
  private lightCount = 0;
  private vignetteCanvas: HTMLCanvasElement | null = null;
  private vignetteKey = '';
  private dangerCanvas: HTMLCanvasElement | null = null;
  private dangerKey = '';
  private visionCanvas: HTMLCanvasElement | null = null;
  private rayCanvas: HTMLCanvasElement | null = null;
  private fogImg: HTMLImageElement;
  private fogPattern: CanvasPattern | null = null;
  private fogKey = '';
  private readonly m = new DOMMatrix();
  get lightmapScale(): number {
    return renderQuality.lightmapScale;
  }

  constructor(baseUrl: string) {
    this.lightmap = makeCanvas(2, 2);
    this.lg = ctx2d(this.lightmap);
    this.fogImg = new Image();
    this.fogImg.decoding = 'async';
    this.fogImg.src = `${baseUrl}arena/fog_256.png`;
    for (let i = 0; i < HARD_MAX_LIGHTS; i++) this.lights.push({ x: 0, y: 0, r: 0, color: '#fff', a: 0 });
  }

  begin(): void {
    this.lightCount = 0;
  }

  /** World-space light. intensity 0..1.5 */
  addLight(x: number, y: number, radius: number, color: string, intensity = 1): void {
    if (this.lightCount >= renderQuality.maxLights) return;
    const L = this.lights[this.lightCount++];
    L.x = x;
    L.y = y;
    L.r = radius;
    L.color = color;
    L.a = intensity;
  }

  /**
   * Gather lights in priority order (player, bosses/hazards/effects, chests,
   * then projectiles) so the cap drops the least important first.
   */
  collect(state: RenderFrameState, art: StageArt, minX: number, minY: number, maxX: number, maxY: number): void {
    const p = state.player;
    const flick = 1 + 0.03 * Math.sin(state.time * 13) + 0.02 * Math.sin(state.time * 7.3);
    const vision = state.world?.visionRadius;
    const pr = vision ? Math.max(120, vision * 1.15) : art.playerLight.radius;
    this.addLight(p.x, p.y, pr * flick, art.playerLight.color, 1.05);
    const inView = (x: number, y: number, r: number) => x + r > minX && x - r < maxX && y + r > minY && y - r < maxY;

    const w = state.world;
    if (w) {
      for (let i = 0; i < w.hazards.length; i++) {
        const h = w.hazards[i];
        if (h.phase !== 'active') continue;
        const r = h.kind === 'light_beams' || h.kind === 'laser_grid' ? Math.max(h.width * 3, 120) : h.radius * 1.4;
        if (inView(h.x, h.y, r + h.length * 0.5)) this.addLight(h.x, h.y, r, h.color, 0.7);
      }
      for (let i = 0; i < w.eventObjects.length; i++) {
        const o = w.eventObjects[i];
        if (inView(o.x, o.y, 200)) this.addLight(o.x, o.y, 200, o.color, 0.8);
      }
    }
    const effects = state.effects;
    const ne = state.effectCount ?? effects.length;
    for (let i = 0; i < ne; i++) {
      const ef = effects[i];
      if (!inView(ef.x, ef.y, ef.radius * 3)) continue;
      if (ef.kind === 'lightning_bolt') this.addLight(ef.x, ef.y, ef.radius * 3, ef.color, 1.4 * (ef.life / ef.maxLife));
      else if (ef.kind === 'meteor_zone') this.addLight(ef.x, ef.y, ef.radius * 1.8, '#ffb347', 0.9);
      else if (ef.kind === 'revive_nova' || ef.kind === 'chest_burst') this.addLight(ef.x, ef.y, ef.radius * 2, ef.color, ef.life / ef.maxLife);
      else if (ef.kind === 'arc_slash' || ef.kind === 'tidal_crescent') this.addLight(ef.x, ef.y, ef.radius * 1.6, ef.color, 0.6 * (ef.life / ef.maxLife));
    }
    const pickups = state.pickups;
    const np = state.pickupCount ?? pickups.length;
    for (let i = 0; i < np; i++) {
      const pk = pickups[i];
      if (pk.kind === 'chest' && inView(pk.x, pk.y, 170)) this.addLight(pk.x, pk.y, 170, '#ffd27a', 0.9);
    }
    const enemies = state.enemies;
    const nen = state.enemyCount ?? enemies.length;
    for (let i = 0; i < nen; i++) {
      const e = enemies[i];
      if ((e.bossKind || e.role) && inView(e.x, e.y, e.radius * 4)) this.addLight(e.x, e.y, e.radius * 4, e.archetype.coreColor, 0.75);
    }
    for (const o of state.orbitals) this.addLight(o.x, o.y, 90, o.color, 0.7);
    const eps = state.enemyProjectiles;
    const nep = state.enemyProjectileCount ?? eps.length;
    for (let i = 0; i < nep; i++) {
      const ep = eps[i];
      if (inView(ep.x, ep.y, 60)) this.addLight(ep.x, ep.y, 60, '#ff3a5c', 0.8);
    }
    const prj = state.projectiles;
    const npr = state.projectileCount ?? prj.length;
    for (let i = 0; i < npr; i++) {
      const pj = prj[i];
      if (inView(pj.x, pj.y, 90)) this.addLight(pj.x, pj.y, 70 + pj.radius * 3, pj.color, 0.55);
    }
  }

  private ensureSize(w: number, h: number): void {
    const k = this.lightmapScale;
    const lw = Math.ceil(w * k);
    const lh = Math.ceil(h * k);
    if (this.lightmap.width !== lw || this.lightmap.height !== lh) {
      this.lightmap.width = lw;
      this.lightmap.height = lh;
    }
  }

  private getVignette(w: number, h: number, strength: number): HTMLCanvasElement {
    const key = `${w}x${h}|${strength}`;
    if (this.vignetteCanvas && this.vignetteKey === key) return this.vignetteCanvas;
    // baked at half resolution, stretched (smooth gradient → no visible loss)
    const c = makeCanvas(Math.ceil(w / 2), Math.ceil(h / 2));
    const g = ctx2d(c);
    const cw = c.width;
    const ch = c.height;
    const r = Math.hypot(cw, ch) * 0.5;
    const grad = g.createRadialGradient(cw / 2, ch / 2, r * 0.42, cw / 2, ch / 2, r);
    grad.addColorStop(0, 'rgba(6,3,12,0)');
    grad.addColorStop(0.6, `rgba(6,3,12,${0.35 * strength})`);
    grad.addColorStop(1, `rgba(6,3,12,${0.9 * strength})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, cw, ch);
    this.vignetteCanvas = c;
    this.vignetteKey = key;
    return c;
  }

  private getDanger(w: number, h: number): HTMLCanvasElement {
    const key = `${w}x${h}`;
    if (this.dangerCanvas && this.dangerKey === key) return this.dangerCanvas;
    const c = makeCanvas(Math.ceil(w / 2), Math.ceil(h / 2));
    const g = ctx2d(c);
    const r = Math.hypot(c.width, c.height) * 0.5;
    const grad = g.createRadialGradient(c.width / 2, c.height / 2, r * 0.5, c.width / 2, c.height / 2, r);
    grad.addColorStop(0, 'rgba(150,12,36,0)');
    grad.addColorStop(1, 'rgba(150,12,36,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    this.dangerCanvas = c;
    this.dangerKey = key;
    return c;
  }

  /** 256² radial mask: transparent centre → opaque dark edge (abyss vision). */
  private getVisionMask(): HTMLCanvasElement {
    if (this.visionCanvas) return this.visionCanvas;
    const c = makeCanvas(256, 256);
    const g = ctx2d(c);
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(2,6,14,0)');
    grad.addColorStop(0.6, 'rgba(2,6,14,0.15)');
    grad.addColorStop(0.85, 'rgba(2,6,14,0.75)');
    grad.addColorStop(1, 'rgba(2,6,14,0.94)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    this.visionCanvas = c;
    return c;
  }

  private getRay(): HTMLCanvasElement {
    if (this.rayCanvas) return this.rayCanvas;
    const c = makeCanvas(64, 4);
    const g = ctx2d(c);
    const lg = g.createLinearGradient(0, 0, 64, 0);
    lg.addColorStop(0, 'rgba(255,214,160,0)');
    lg.addColorStop(0.5, 'rgba(255,214,160,1)');
    lg.addColorStop(1, 'rgba(255,214,160,0)');
    g.fillStyle = lg;
    g.fillRect(0, 0, 64, 4);
    this.rayCanvas = c;
    return c;
  }

  private ensureFog(ctx: CanvasRenderingContext2D, tint: string): CanvasPattern | null {
    if (!this.fogImg.complete || this.fogImg.naturalWidth === 0) return null;
    if (this.fogPattern && this.fogKey === tint) return this.fogPattern;
    const c = makeCanvas(this.fogImg.naturalWidth, this.fogImg.naturalHeight);
    const g = ctx2d(c);
    g.drawImage(this.fogImg, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = tint;
    g.fillRect(0, 0, c.width, c.height);
    this.fogPattern = ctx.createPattern(c, 'repeat');
    this.fogKey = tint;
    return this.fogPattern;
  }

  private setPat(pat: CanvasPattern, s: number, e: number, f: number): void {
    const m = this.m;
    m.a = s;
    m.b = 0;
    m.c = 0;
    m.d = s;
    m.e = e;
    m.f = f;
    pat.setTransform(m);
  }

  /**
   * Screen-space composite. Call AFTER the world pass and BEFORE flash /
   * indicators / joystick. camX/camY = shaken camera.
   */
  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    camX: number,
    camY: number,
    time: number,
    art: StageArt,
    hpRatio = 1,
    state?: RenderFrameState
  ): void {
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const k = this.lightmapScale;
    this.ensureSize(width, height);

    // ---- 1) lightmap: ambient base + additive lights, MULTIPLY onto scene
    const lg = this.lg;
    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.globalCompositeOperation = 'source-over';
    lg.globalAlpha = 1;
    lg.fillStyle = art.ambient;
    lg.fillRect(0, 0, this.lightmap.width, this.lightmap.height);
    lg.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.lightCount; i++) {
      const L = this.lights[i];
      const sx = (L.x - camX + halfW) * k;
      const sy = (L.y - camY + halfH) * k;
      const r = L.r * k;
      if (sx < -r || sy < -r || sx > this.lightmap.width + r || sy > this.lightmap.height + r) continue;
      lg.globalAlpha = Math.min(1, L.a);
      lg.drawImage(getGlowSprite(L.color, 0.08, 64), sx - r, sy - r, r * 2, r * 2);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.lightmap, 0, 0, width, height);

    // ---- 2) hot-light bloom
    if (renderQuality.bloom) {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i < this.lightCount; i++) {
        const L = this.lights[i];
        if (L.a < 0.8) continue;
        const sx = L.x - camX + halfW;
        const sy = L.y - camY + halfH;
        const r = L.r * 0.45;
        if (sx < -r || sy < -r || sx > width + r || sy > height + r) continue;
        ctx.globalAlpha = 0.12 * Math.min(1.5, L.a);
        ctx.drawImage(getGlowSprite(L.color, 0.1, 64), sx - r, sy - r, r * 2, r * 2);
      }
    }

    // ---- 3) fog (world-anchored with drift)
    const fog = this.ensureFog(ctx, art.fog.tint);
    const layers = renderQuality.fogLayers;
    if (fog && art.fog.alpha > 0 && layers > 0) {
      ctx.globalCompositeOperation = 'screen';
      for (let layer = 0; layer < layers; layer++) {
        const sc = art.fog.scale * (layer === 0 ? 1 : 0.55);
        const par = layer === 0 ? 0.9 : 1.15;
        const dx = -camX * par + time * art.fog.drift[0] * (layer === 0 ? 1 : -1.4) + halfW;
        const dy = -camY * par + time * art.fog.drift[1] * (layer === 0 ? 1 : 1.3) + halfH;
        this.setPat(fog, sc, dx, dy);
        ctx.globalAlpha = art.fog.alpha * (layer === 0 ? 1 : 0.6);
        ctx.fillStyle = fog;
        ctx.fillRect(0, 0, width, height);
      }
    }

    // ---- 4) stage specials
    this.drawSpecial(ctx, width, height, camX, camY, time, art);

    // ---- 5) colour grade
    if (art.grade) {
      ctx.globalCompositeOperation = art.grade.op;
      ctx.globalAlpha = art.grade.alpha;
      ctx.fillStyle = art.grade.color;
      ctx.fillRect(0, 0, width, height);
    }

    // ---- 6) event tint (blood moon etc.)
    const tint = state?.world?.tint;
    if (tint && tint.alpha > 0.005) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = Math.min(1, tint.alpha);
      ctx.fillStyle = tint.color;
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.25, tint.alpha * 0.3);
      ctx.fillRect(0, 0, width, height);
    }

    // ---- 7) abyss vision radius
    const vision = state?.world?.visionRadius;
    if (vision && vision > 0 && state) {
      const px = state.player.x - camX + halfW;
      const py = state.player.y - camY + halfH;
      const R = vision * 1.25;
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(this.getVisionMask(), px - R, py - R, R * 2, R * 2);
      ctx.fillStyle = 'rgba(2,6,14,0.94)';
      const x0 = Math.max(0, px - R);
      const x1 = Math.min(width, px + R);
      if (py - R > 0) ctx.fillRect(0, 0, width, py - R);
      if (py + R < height) ctx.fillRect(0, py + R, width, height - (py + R));
      if (x0 > 0) ctx.fillRect(0, Math.max(0, py - R), x0, Math.min(height, R * 2));
      if (x1 < width) ctx.fillRect(x1, Math.max(0, py - R), width - x1, Math.min(height, R * 2));
    }

    // ---- 8) vignette (+ low HP pulse), both baked
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.getVignette(width, height, art.vignette), 0, 0, width, height);
    if (hpRatio < 0.3) {
      const danger = (0.3 - hpRatio) / 0.3;
      const pulse = 0.5 + 0.5 * Math.sin(time * (4 + danger * 4));
      ctx.globalAlpha = (0.25 + 0.3 * pulse) * danger;
      ctx.drawImage(this.getDanger(width, height), 0, 0, width, height);
    }
    ctx.restore();
  }

  private drawSpecial(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    camX: number,
    camY: number,
    time: number,
    art: StageArt
  ): void {
    switch (art.special) {
      case 'god_rays': {
        // diagonal stained-glass shafts, world-anchored, slow sway (baked ray strip)
        ctx.globalCompositeOperation = 'screen';
        const ray = this.getRay();
        const period = 900;
        const base = -((((camX + camY * 0.55) % period) + period) % period);
        for (let i = -1; i < width / period + 2; i++) {
          const x = base + i * period + Math.sin(time * 0.3 + i) * 20;
          const w = 140 + 40 * Math.sin(i * 1.7);
          ctx.globalAlpha = 0.07 + 0.02 * Math.sin(time * 0.7 + i);
          ctx.save();
          ctx.transform(1, 0, -0.55, 1, 0, 0); // light from upper-left windows
          ctx.drawImage(ray, x, 0, w, height);
          ctx.restore();
        }
        break;
      }
      case 'caustics': {
        const pat = this.fogPattern;
        if (!pat || renderQuality.level === 'low') break;
        ctx.globalCompositeOperation = 'lighter';
        for (let l = 0; l < 2; l++) {
          const s = 0.9 + l * 0.35;
          this.setPat(pat, s, -camX + width / 2 + time * (l ? -14 : 11), -camY + height / 2 + time * (l ? 9 : -7));
          ctx.globalAlpha = 0.05;
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, width, height);
        }
        break;
      }
      case 'arcade_glow': {
        // faint scanlines drifting down (cheap: few thin rects)
        if (renderQuality.level === 'low') break;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#38bdf8';
        const step = 6;
        const off = (time * 30) % step;
        ctx.globalAlpha = 0.025;
        for (let y = -step + off; y < height; y += step * 4) ctx.fillRect(0, y, width, 1.5);
        break;
      }
      default:
        break;
    }
  }

}

/** Utility for HUD/CSS sync: average luminance of a hex colour (0..1). */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
