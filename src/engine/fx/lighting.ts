/**
 * lighting.ts — single unified low-res source-over atmosphere pass.
 *
 * Performance architecture:
 *   All full-screen atmospheric layers (ambient darkness veil, stage grade,
 *   event tint like blood moon, vignette, low-HP crimson pulse, drifting fog,
 *   abyss vision mask, and radial light pools punched via destination-out) are
 *   composited onto ONE tiny offscreen canvas (lightmapScale = 0.25x CSS
 *   viewport, e.g. 360x225 = 64x fewer pixels than full-res) and blitted onto
 *   the main canvas ONCE using fast `source-over`.
 *
 *   ZERO full-screen multiply/screen/overlay passes and ZERO full-screen
 *   CanvasPattern.setTransform() calls on the main canvas. Warm candlelight
 *   and hot spell bloom use only small localized additive sprites around active
 *   entities (capped to <= 10 hot lights).
 */
import type { RenderFrameState } from '../renderer';
import { ctx2d, getGlowSprite, hexToRgb, makeCanvas } from './canvasCache';
import { renderQuality } from './quality';
import type { StageArt } from './stageArt';
import { collectTorchPillarsInView, type TorchPillarLightPoint } from '../landmarks';

interface Light {
  x: number;
  y: number;
  r: number;
  color: string;
  a: number;
}

interface StageVeil {
  r: number;
  g: number;
  b: number;
  alpha: number;
  css: string;
}

const HARD_MAX_LIGHTS = 128;
const MAX_HOT_BLOOM_LIGHTS = 10;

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
  private fogTile: HTMLCanvasElement | null = null;
  private fogKey = '';
  private veilCache = new WeakMap<StageArt, StageVeil>();
  private torchScratch: TorchPillarLightPoint[] = [];

  get lightmapScale(): number {
    return renderQuality.lightmapScale;
  }

  get lastLightCount(): number {
    return this.lightCount;
  }

  constructor(baseUrl: string) {
    this.lightmap = makeCanvas(2, 2);
    this.lg = ctx2d(this.lightmap);
    this.fogImg = new Image();
    this.fogImg.decoding = 'async';
    this.fogImg.src = `${baseUrl}arena/fog_256.png`;
    for (let i = 0; i < HARD_MAX_LIGHTS; i++) {
      this.lights.push({ x: 0, y: 0, r: 0, color: '#fff', a: 0 });
    }
  }

  begin(): void {
    this.lightCount = 0;
  }

  /** World-space light. intensity 0..1.5 */
  addLight(x: number, y: number, radius: number, color: string, intensity = 1): void {
    const cap = Math.min(renderQuality.maxLights, HARD_MAX_LIGHTS);
    if (this.lightCount >= cap) return;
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
    const torchCount = collectTorchPillarsInView(minX, minY, maxX, maxY, w?.merchantShrine, this.torchScratch, 12);
    for (let i = 0; i < torchCount; i++) {
      const tp = this.torchScratch[i];
      const tpFlick = 0.92 + 0.08 * Math.sin(state.time * 9.2 + tp.phase);
      const isTorch = tp.scale > 1.0;
      this.addLight(
        tp.x,
        tp.y,
        (isTorch ? 210 : 130) * tp.scale * tpFlick,
        isTorch ? '#ffa63d' : art.playerLight.color,
        isTorch ? 1.0 * tpFlick : 0.65 * tpFlick,
      );
    }
    if (w) {
      for (let i = 0; i < w.hazards.length; i++) {
        const h = w.hazards[i];
        if (h.phase !== 'active') continue;
        const r = h.radius * 1.4;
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
    for (let i = 0; i < state.orbitals.length; i++) {
      const o = state.orbitals[i];
      this.addLight(o.x, o.y, 90, o.color, 0.7);
    }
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
    const lw = Math.max(2, Math.ceil(w * k));
    const lh = Math.max(2, Math.ceil(h * k));
    if (this.lightmap.width !== lw || this.lightmap.height !== lh) {
      this.lightmap.width = lw;
      this.lightmap.height = lh;
    }
  }

  private getStageVeil(art: StageArt): StageVeil {
    const cached = this.veilCache.get(art);
    if (cached) return cached;

    const [ar, ag, ab] = hexToRgb(art.ambient);
    const lum = (0.2126 * ar + 0.7152 * ag + 0.0722 * ab) / 255;
    const alpha = Math.max(0.28, Math.min(0.58, 1 - lum));

    let vr = ar * 0.2;
    let vg = ag * 0.2;
    let vb = ab * 0.25;

    if (art.grade) {
      const [gr, gg, gb] = hexToRgb(art.grade.color);
      const gt = Math.min(0.45, art.grade.alpha * 1.4);
      vr = vr * (1 - gt) + gr * gt;
      vg = vg * (1 - gt) + gg * gt;
      vb = vb * (1 - gt) + gb * gt;
    }

    const r = Math.round(vr);
    const g = Math.round(vg);
    const b = Math.round(vb);
    const veil: StageVeil = {
      r,
      g,
      b,
      alpha,
      css: `rgba(${r},${g},${b},${alpha.toFixed(3)})`,
    };
    this.veilCache.set(art, veil);
    return veil;
  }

  private getVignette(lw: number, lh: number, strength: number): HTMLCanvasElement {
    const key = `${lw}x${lh}|${strength}`;
    if (this.vignetteCanvas && this.vignetteKey === key) return this.vignetteCanvas;
    const c = makeCanvas(lw, lh);
    const g = ctx2d(c);
    const r = Math.hypot(lw, lh) * 0.5;
    const grad = g.createRadialGradient(lw * 0.5, lh * 0.5, r * 0.42, lw * 0.5, lh * 0.5, r);
    grad.addColorStop(0, 'rgba(6,3,12,0)');
    grad.addColorStop(0.6, `rgba(6,3,12,${0.32 * strength})`);
    grad.addColorStop(1, `rgba(6,3,12,${0.86 * strength})`);
    g.fillStyle = grad;
    g.fillRect(0, 0, lw, lh);
    this.vignetteCanvas = c;
    this.vignetteKey = key;
    return c;
  }

  private getDanger(lw: number, lh: number): HTMLCanvasElement {
    const key = `${lw}x${lh}`;
    if (this.dangerCanvas && this.dangerKey === key) return this.dangerCanvas;
    const c = makeCanvas(lw, lh);
    const g = ctx2d(c);
    const r = Math.hypot(lw, lh) * 0.5;
    const grad = g.createRadialGradient(lw * 0.5, lh * 0.5, r * 0.5, lw * 0.5, lh * 0.5, r);
    grad.addColorStop(0, 'rgba(150,12,36,0)');
    grad.addColorStop(1, 'rgba(150,12,36,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, lw, lh);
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

  private ensureFogTile(tint: string): HTMLCanvasElement | null {
    if (!this.fogImg.complete || this.fogImg.naturalWidth === 0) return null;
    if (this.fogTile && this.fogKey === tint) return this.fogTile;
    const c = makeCanvas(this.fogImg.naturalWidth, this.fogImg.naturalHeight);
    const g = ctx2d(c);
    g.drawImage(this.fogImg, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = tint;
    g.fillRect(0, 0, c.width, c.height);
    this.fogTile = c;
    this.fogKey = tint;
    return c;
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
    const lw = this.lightmap.width;
    const lh = this.lightmap.height;
    const lg = this.lg;

    // ---- 1) Build unified low-res atmosphere veil (ambient + grade + event tint)
    const veil = this.getStageVeil(art);
    const tint = state?.world?.tint;
    let fillCss = veil.css;
    if (tint && tint.alpha > 0.005) {
      const [tr, tg, tb] = hexToRgb(tint.color);
      const tt = Math.min(0.75, tint.alpha * 0.85);
      const r = Math.round(veil.r * (1 - tt) + tr * tt);
      const g = Math.round(veil.g * (1 - tt) + tg * tt);
      const b = Math.round(veil.b * (1 - tt) + tb * tt);
      const a = Math.min(0.72, veil.alpha + tint.alpha * 0.16);
      fillCss = `rgba(${r},${g},${b},${a.toFixed(3)})`;
    }

    lg.setTransform(1, 0, 0, 1, 0, 0);
    lg.clearRect(0, 0, lw, lh);
    lg.globalCompositeOperation = 'source-over';
    lg.globalAlpha = 1;
    lg.fillStyle = fillCss;
    lg.fillRect(0, 0, lw, lh);

    // ---- 2) Stamp baked vignette onto the tiny atmosphere canvas
    lg.drawImage(this.getVignette(lw, lh, art.vignette), 0, 0);

    // ---- 3) Punch smooth radial light pools OUT of the darkness veil
    if (this.lightCount > 0) {
      const cutout = getGlowSprite('#ffffff', 0.08, 64);
      lg.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < this.lightCount; i++) {
        const L = this.lights[i];
        const sx = (L.x - camX + halfW) * k;
        const sy = (L.y - camY + halfH) * k;
        const r = L.r * k;
        if (sx < -r || sy < -r || sx > lw + r || sy > lh + r) continue;
        lg.globalAlpha = i === 0 ? Math.min(1, L.a) : Math.min(0.95, L.a * 0.85);
        lg.drawImage(cutout, sx - r, sy - r, r * 2, r * 2);
      }
    }

    // ---- 4) Subtle drifting fog ONLY inside the tiny offscreen canvas (<0.05ms)
    if (renderQuality.fogLayers > 0 && art.fog.alpha > 0) {
      const fogTile = this.ensureFogTile(art.fog.tint);
      if (fogTile) {
        const tileW = fogTile.width * art.fog.scale * k;
        const tileH = fogTile.height * art.fog.scale * k;
        if (tileW > 8 && tileH > 8) {
          const par = 0.9;
          const rawDx = (-camX * par + time * art.fog.drift[0] + halfW) * k;
          const rawDy = (-camY * par + time * art.fog.drift[1] + halfH) * k;
          const startX = (((rawDx % tileW) + tileW) % tileW) - tileW;
          const startY = (((rawDy % tileH) + tileH) % tileH) - tileH;
          lg.globalCompositeOperation = 'source-over';
          lg.globalAlpha = art.fog.alpha * 0.85;
          for (let y = startY; y < lh; y += tileH) {
            for (let x = startX; x < lw; x += tileW) {
              lg.drawImage(fogTile, x, y, tileW, tileH);
            }
          }
        }
      }
    }

    // ---- 5) Low-HP crimson danger pulse on the tiny atmosphere canvas
    if (hpRatio < 0.3) {
      const danger = (0.3 - hpRatio) / 0.3;
      const pulse = 0.5 + 0.5 * Math.sin(time * (4 + danger * 4));
      lg.globalCompositeOperation = 'source-over';
      lg.globalAlpha = (0.25 + 0.3 * pulse) * danger;
      lg.drawImage(this.getDanger(lw, lh), 0, 0);
    }

    // ---- 6) Abyss vision radius directly on the tiny atmosphere canvas
    const vision = state?.world?.visionRadius;
    if (vision && vision > 0 && state) {
      const px = (state.player.x - camX + halfW) * k;
      const py = (state.player.y - camY + halfH) * k;
      const R = vision * 1.25 * k;
      lg.globalCompositeOperation = 'source-over';
      lg.globalAlpha = 1;
      lg.drawImage(this.getVisionMask(), px - R, py - R, R * 2, R * 2);
      lg.fillStyle = 'rgba(2,6,14,0.94)';
      const x0 = Math.max(0, px - R);
      const x1 = Math.min(lw, px + R);
      const y0 = Math.max(0, py - R);
      const y1 = Math.min(lh, py + R);
      if (y0 > 0) lg.fillRect(0, 0, lw, y0);
      if (y1 < lh) lg.fillRect(0, y1, lw, lh - y1);
      if (x0 > 0) lg.fillRect(0, y0, x0, Math.max(0, y1 - y0));
      if (x1 < lw) lg.fillRect(x1, y0, lw - x1, Math.max(0, y1 - y0));
    }

    // ---- 7) SINGLE fast source-over composite of the atmosphere canvas onto main ctx
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.lightmap, 0, 0, width, height);

    // ---- 8) Localized warm player candlelight + capped hot spell bloom (NEVER full-screen)
    if (this.lightCount > 0) {
      ctx.globalCompositeOperation = 'lighter';
      const pLight = this.lights[0];
      const psx = pLight.x - camX + halfW;
      const psy = pLight.y - camY + halfH;
      const pr = Math.min(pLight.r * 0.55, 190);
      ctx.globalAlpha = 0.13;
      ctx.drawImage(getGlowSprite(pLight.color, 0.08, 64), psx - pr, psy - pr, pr * 2, pr * 2);

      if (renderQuality.bloom) {
        let hotDrawn = 0;
        for (let i = 1; i < this.lightCount && hotDrawn < MAX_HOT_BLOOM_LIGHTS; i++) {
          const L = this.lights[i];
          if (L.a < 0.8) continue;
          const sx = L.x - camX + halfW;
          const sy = L.y - camY + halfH;
          const r = Math.min(L.r * 0.42, 160);
          if (sx < -r || sy < -r || sx > width + r || sy > height + r) continue;
          ctx.globalAlpha = 0.12 * Math.min(1.5, L.a);
          ctx.drawImage(getGlowSprite(L.color, 0.1, 64), sx - r, sy - r, r * 2, r * 2);
          hotDrawn++;
        }
      }
    }

    // ---- 9) Lightweight stage specials (source-over only, zero full-screen patterns)
    this.drawSpecial(ctx, width, height, camX, camY, time, art);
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
        // at most 3 soft narrow diagonal shafts using cheap source-over
        ctx.globalCompositeOperation = 'source-over';
        const ray = this.getRay();
        const period = 900;
        const skew = 0.55;
        const base = -((((camX + camY * skew) % period) + period) % period);
        const maxIdx = Math.ceil((width + height * skew) / period) + 1;
        let drawn = 0;
        for (let i = -1; i <= maxIdx && drawn < 3; i++) {
          const x = base + i * period + Math.sin(time * 0.3 + i) * 20;
          const w = 110 + 30 * Math.sin(i * 1.7);
          if (x + w < 0 || x - height * skew > width) continue;
          ctx.globalAlpha = 0.055 + 0.015 * Math.sin(time * 0.7 + i);
          ctx.save();
          ctx.transform(1, 0, -skew, 1, 0, 0);
          ctx.drawImage(ray, x, 0, w, height);
          ctx.restore();
          drawn++;
        }
        break;
      }
      case 'caustics': {
        // 3 subtle drifting world-anchored caustic glow ellipses near viewport center
        if (renderQuality.level === 'low') break;
        ctx.globalCompositeOperation = 'source-over';
        const sprite = getGlowSprite('#9fe8ff', 0.12, 64);
        const halfW = width * 0.5;
        const halfH = height * 0.5;
        const cell = 380;
        const baseX = Math.floor(camX / cell) * cell;
        const baseY = Math.floor(camY / cell) * cell;
        for (let i = 0; i < 3; i++) {
          const phase = time * (0.45 + i * 0.14) + i * 2.1;
          const wx = baseX + (i - 1) * 230 + Math.sin(phase) * 90;
          const wy = baseY + ((i % 2) * 2 - 1) * 110 + Math.cos(phase * 0.85) * 65;
          const sx = wx - camX + halfW;
          const sy = wy - camY + halfH;
          const rx = 125 + 25 * Math.sin(phase * 1.3);
          const ry = 62 + 14 * Math.cos(phase * 1.1);
          ctx.globalAlpha = 0.065 + 0.02 * Math.sin(phase * 1.6);
          ctx.drawImage(sprite, sx - rx, sy - ry, rx * 2, ry * 2);
        }
        break;
      }
      case 'arcade_glow': {
        // faint drifting scanlines using source-over
        if (renderQuality.level === 'low') break;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#38bdf8';
        const step = 32;
        const off = (time * 30) % step;
        ctx.globalAlpha = 0.03;
        for (let y = -step + off; y < height; y += step) {
          ctx.fillRect(0, y, width, 1.5);
        }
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
