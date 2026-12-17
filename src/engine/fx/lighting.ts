/**
 * lighting.ts — atmospheric lighting pass: multiplied lightmap (light pools),
 * drifting fog, per-stage specials (god rays / caustics / motes), colour
 * grade and vignette (+ low-HP crimson pulse).
 *
 * Drop-in target: src/engine/fx/lighting.ts
 *
 * Replaces: the single centred radial gradient in drawBackground (L259-267)
 * and adds the vignette that renderGameFrame's comment "8. Screen-space edge
 * vignette & flash" promises but never draws (L1911-1918 only draws flash).
 *
 * Cost: one half-res offscreen lightmap (N glow blits) + ~4 full-screen
 * composites. Budget-tested target: < 1.5 ms @1080p on integrated GPUs.
 */
import type { RenderFrameState } from '../renderer';
import { ctx2d, getGlowSprite, hexToRgb, makeCanvas } from './canvasCache';
import type { StageArt } from './stageArt';

interface Light {
  x: number;
  y: number;
  r: number;
  color: string;
  a: number;
}

export class AtmosphereLayer {
  private lightmap: HTMLCanvasElement;
  private lg: CanvasRenderingContext2D;
  private lights: Light[] = [];
  private lightCount = 0;
  private vignetteCanvas: HTMLCanvasElement | null = null;
  private vignetteKey = '';
  private fogImg: HTMLImageElement;
  private fogTinted: HTMLCanvasElement | null = null;
  private fogPattern: CanvasPattern | null = null;
  private fogKey = '';
  readonly lightmapScale = 0.5;
  /** Hard cap — beyond this, smallest lights are dropped (horde safety). */
  maxLights = 96;

  constructor(baseUrl: string) {
    this.lightmap = makeCanvas(2, 2);
    this.lg = ctx2d(this.lightmap);
    this.fogImg = new Image();
    this.fogImg.decoding = 'async';
    this.fogImg.src = `${baseUrl}arena/fog_256.png`;
    for (let i = 0; i < this.maxLights; i++) this.lights.push({ x: 0, y: 0, r: 0, color: '#fff', a: 0 });
  }

  /** Begin a frame: forget last frame's lights. */
  begin(): void {
    this.lightCount = 0;
  }

  /** World-space light. intensity 0..1.5 */
  addLight(x: number, y: number, radius: number, color: string, intensity = 1): void {
    if (this.lightCount >= this.maxLights) return;
    const L = this.lights[this.lightCount++];
    L.x = x;
    L.y = y;
    L.r = radius;
    L.color = color;
    L.a = intensity;
  }

  /**
   * Gather lights from the real RenderFrameState. Call once per frame after
   * begin(). Player light + projectiles + orbitals + effects + pickups +
   * ENEMY projectiles (red = danger readability in dark corners).
   */
  collect(state: RenderFrameState, art: StageArt): void {
    const p = state.player;
    const flick = 1 + 0.03 * Math.sin(state.time * 13) + 0.02 * Math.sin(state.time * 7.3);
    this.addLight(p.x, p.y, art.playerLight.radius * flick, art.playerLight.color, 1.05);
    for (const ef of state.effects) {
      if (ef.kind === 'lightning_bolt') this.addLight(ef.x, ef.y, ef.radius * 3, ef.color, 1.4 * (ef.life / ef.maxLife));
      else if (ef.kind === 'meteor_zone') this.addLight(ef.x, ef.y, ef.radius * 1.8, '#ffb347', 0.9);
      else if (ef.kind === 'revive_nova' || ef.kind === 'chest_burst') this.addLight(ef.x, ef.y, ef.radius * 2, ef.color, ef.life / ef.maxLife);
      else if (ef.kind === 'arc_slash' || ef.kind === 'tidal_crescent') this.addLight(ef.x, ef.y, ef.radius * 1.6, ef.color, 0.6 * (ef.life / ef.maxLife));
    }
    for (const o of state.orbitals) this.addLight(o.x, o.y, 90, o.color, 0.7);
    for (const pr of state.projectiles) this.addLight(pr.x, pr.y, 70 + pr.radius * 3, pr.color, 0.55);
    for (const ep of state.enemyProjectiles) this.addLight(ep.x, ep.y, 60, '#ff3a5c', 0.8);
    for (const pk of state.pickups) {
      if (pk.kind === 'chest') this.addLight(pk.x, pk.y, 170, '#ffd27a', 0.9);
      else if (pk.kind === 'xp_large' || pk.kind === 'heal' || pk.kind === 'magnet') this.addLight(pk.x, pk.y, 70, '#bfe3ff', 0.45);
    }
  }

  private ensureSize(w: number, h: number): void {
    const lw = Math.ceil(w * this.lightmapScale);
    const lh = Math.ceil(h * this.lightmapScale);
    if (this.lightmap.width !== lw || this.lightmap.height !== lh) {
      this.lightmap.width = lw;
      this.lightmap.height = lh;
    }
  }

  private getVignette(w: number, h: number, strength: number): HTMLCanvasElement {
    const key = `${w}x${h}|${strength}`;
    if (this.vignetteCanvas && this.vignetteKey === key) return this.vignetteCanvas;
    const c = makeCanvas(w, h);
    const g = ctx2d(c);
    const r = Math.hypot(w, h) * 0.5;
    const grad = g.createRadialGradient(w / 2, h / 2, r * 0.42, w / 2, h / 2, r);
    grad.addColorStop(0, 'rgba(6,3,12,0)');
    grad.addColorStop(0.6, `rgba(6,3,12,${0.35 * strength})`);
    grad.addColorStop(1, `rgba(6,3,12,${0.9 * strength})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    this.vignetteCanvas = c;
    this.vignetteKey = key;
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
    this.fogTinted = c;
    this.fogPattern = ctx.createPattern(c, 'repeat');
    this.fogKey = tint;
    return this.fogPattern;
  }

  /**
   * Screen-space composite. Call AFTER the world pass (ctx.restore() of the
   * camera transform) and BEFORE screenFlash / offscreen indicators / joystick.
   * camX/camY = shaken camera. hpRatio drives the low-HP vignette.
   */
  render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    camX: number,
    camY: number,
    time: number,
    art: StageArt,
    hpRatio = 1
  ): void {
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const k = this.lightmapScale;
    this.ensureSize(width, height);

    // ---- 1) lightmap: ambient base + additive lights, then MULTIPLY onto scene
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
      lg.drawImage(getGlowSprite(L.color, 0.08, 128), sx - r, sy - r, r * 2, r * 2);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(this.lightmap, 0, 0, width, height);

    // ---- 2) hot-light bloom: re-add the brightest lights softly (light reads as emitted)
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.lightCount; i++) {
      const L = this.lights[i];
      if (L.a < 0.8 || i === 0) continue; // skip player light (keeps face readable)
      const sx = L.x - camX + halfW;
      const sy = L.y - camY + halfH;
      const r = L.r * 0.45;
      ctx.globalAlpha = 0.12 * Math.min(1.5, L.a);
      ctx.drawImage(getGlowSprite(L.color, 0.1, 128), sx - r, sy - r, r * 2, r * 2);
    }

    // ---- 3) fog (world-anchored with drift, two octaves)
    const fog = this.ensureFog(ctx, art.fog.tint);
    if (fog && art.fog.alpha > 0) {
      ctx.globalCompositeOperation = 'screen';
      for (let layer = 0; layer < 2; layer++) {
        const sc = art.fog.scale * (layer === 0 ? 1 : 0.55);
        const par = layer === 0 ? 0.9 : 1.15; // parallax: far fog lags, near fog leads
        const dx = -camX * par + time * art.fog.drift[0] * (layer === 0 ? 1 : -1.4) + halfW;
        const dy = -camY * par + time * art.fog.drift[1] * (layer === 0 ? 1 : 1.3) + halfH;
        fog.setTransform(new DOMMatrix([sc, 0, 0, sc, dx, dy]));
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

    // ---- 6) vignette (+ low HP pulse)
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.getVignette(width, height, art.vignette), 0, 0);
    if (hpRatio < 0.3) {
      const danger = (0.3 - hpRatio) / 0.3;
      const pulse = 0.5 + 0.5 * Math.sin(time * (4 + danger * 4));
      const r = Math.hypot(width, height) * 0.5;
      const g = ctx.createRadialGradient(halfW, halfH, r * 0.5, halfW, halfH, r);
      g.addColorStop(0, 'rgba(120,10,30,0)');
      g.addColorStop(1, `rgba(150,12,36,${(0.25 + 0.3 * pulse) * danger})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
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
        // diagonal stained-glass shafts, world-anchored (period 900px), slow sway
        ctx.globalCompositeOperation = 'screen';
        const period = 900;
        const base = -((camX + camY * 0.55) % period);
        for (let i = -1; i < width / period + 2; i++) {
          const x = base + i * period + Math.sin(time * 0.3 + i) * 20;
          const w = 140 + 40 * Math.sin(i * 1.7);
          const g = ctx.createLinearGradient(x, 0, x + w, 0);
          g.addColorStop(0, 'rgba(255,214,160,0)');
          g.addColorStop(0.5, 'rgba(255,214,160,0.07)');
          g.addColorStop(1, 'rgba(255,214,160,0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = g;
          ctx.save();
          ctx.transform(1, 0, -0.55, 1, 0, 0); // skew = light from upper-left windows
          ctx.fillRect(x + height * 0.0, 0, w, height);
          ctx.restore();
        }
        break;
      }
      case 'caustics': {
        // two counter-drifting copies of the fog texture, ADDITIVE, sharpened by scale
        // (reuses the cached fog pattern — no per-frame createPattern allocation)
        const pat = this.fogPattern;
        if (!pat) break;
        ctx.globalCompositeOperation = 'lighter';
        for (let l = 0; l < 2; l++) {
          const s = 0.9 + l * 0.35;
          pat.setTransform(
            new DOMMatrix([s, 0, 0, s, -camX + width / 2 + time * (l ? -14 : 11), -camY + height / 2 + time * (l ? 9 : -7)])
          );
          ctx.globalAlpha = 0.05;
          ctx.fillStyle = pat;
          ctx.fillRect(0, 0, width, height);
        }
        break;
      }
      case 'starlight':
      case 'dust_motes':
      case 'rift_wisps':
      case 'arcade_glow': {
        // near-camera parallax motes (parallax 1.3 => in FRONT of the floor plane)
        ctx.globalCompositeOperation = 'lighter';
        const cell = 220;
        const par = 1.3;
        const ox = camX * par;
        const oy = camY * par;
        const col =
          art.special === 'rift_wisps' ? '#b48cff' : art.special === 'arcade_glow' ? '#6fd3ff' : art.special === 'dust_motes' ? '#ffd9a0' : '#e8e4ff';
        const sprite = getGlowSprite(col, 0.2, 32);
        const c0 = Math.floor((ox - width / 2) / cell) - 1;
        const c1 = Math.floor((ox + width / 2) / cell) + 1;
        const r0 = Math.floor((oy - height / 2) / cell) - 1;
        const r1 = Math.floor((oy + height / 2) / cell) + 1;
        for (let r = r0; r <= r1; r++) {
          for (let c = c0; c <= c1; c++) {
            const h = Math.abs(Math.sin(c * 127.1 + r * 311.7) * 43758.5453) % 1;
            if (h > 0.45) continue;
            const h2 = Math.abs(Math.sin(c * 269.5 + r * 183.3) * 43758.5453) % 1;
            const rise = art.special === 'rift_wisps' || art.special === 'dust_motes' ? (time * 14 * (0.5 + h)) % cell : 0;
            const sx = c * cell + h * cell - ox + width / 2 + Math.sin(time * 0.6 + h * 9) * 10;
            const sy = r * cell + h2 * cell - oy + height / 2 - rise;
            const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * (1 + h * 2) + h2 * 20));
            const size = 6 + h2 * 10;
            ctx.globalAlpha = 0.28 * tw;
            ctx.drawImage(sprite, sx - size / 2, sy - size / 2, size, size);
          }
        }
        break;
      }
    }
  }
}

/** Utility for HUD/CSS sync: average luminance of a hex colour (0..1). */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
