/**
 * PixiAtmosphere.ts — 100% GPU-accelerated atmospheric lighting & mood layer
 * for PixiJS v8 (WebGPU + WebGL2).
 *
 * Uses a single low-res (0.25x) GPU RenderTexture lightmap composited via
 * native hardware `multiply` blending, plus GPU sprites for drifting fog,
 * localized warm candlelight bloom, stage specials (god rays / caustics),
 * vignette, blood moon tint, low-HP crimson danger pulse, and abyss vision.
 * ZERO software getImageData or CPU pixel loops.
 */
import { Container, RenderTexture, Sprite, Texture, TilingSprite, type Renderer } from 'pixi.js';
import type { RenderFrameState } from '../renderer';
import { renderQuality } from '../fx/quality';
import type { StageArt } from '../fx/stageArt';
import { collectTorchPillarsInView, type TorchPillarLightPoint } from '../landmarks';
import { parseHexColor, type PixiTextureBank } from './PixiTextures';

const MAX_LIGHTS = 40;
const MAX_BLOOM = 12;
const LIGHTMAP_SCALE = 0.25;

interface LightSlot {
  x: number;
  y: number;
  r: number;
  colorHex: number;
  intensity: number;
}

export class PixiAtmosphere {
  readonly container: Container;

  private lightRT: RenderTexture;
  private rtW = 2;
  private rtH = 2;
  private readonly lightScene: Container;
  private readonly lightSprites: Sprite[] = [];
  private readonly lights: LightSlot[] = [];
  private lightCount = 0;

  private readonly lightmapSprite: Sprite;
  private readonly fogSprite: TilingSprite;
  private readonly bloomLayer: Container;
  private readonly bloomSprites: Sprite[] = [];
  private readonly specialLayer: Container;
  private readonly godRaySprites: Sprite[] = [];
  private readonly causticSprites: Sprite[] = [];

  private readonly vignetteSprite: Sprite;
  private readonly tintSprite: Sprite;
  private readonly dangerSprite: Sprite;
  private readonly visionContainer: Container;
  private readonly visionMaskSprite: Sprite;
  private readonly visionTop: Sprite;
  private readonly visionBottom: Sprite;
  private readonly visionLeft: Sprite;
  private readonly visionRight: Sprite;

  private destroyed = false;
  private lightmapFrameCounter = 0;
  private lightmapDirty = true;
  private readonly torchLightScratch: TorchPillarLightPoint[] = [];

  constructor(private readonly textures: PixiTextureBank, width: number, height: number) {
    this.container = new Container();

    this.rtW = Math.max(2, Math.ceil(width * LIGHTMAP_SCALE));
    this.rtH = Math.max(2, Math.ceil(height * LIGHTMAP_SCALE));
    this.lightRT = RenderTexture.create({
      width: this.rtW,
      height: this.rtH,
      dynamic: true,
      resolution: 1,
    });

    // Offscreen light scene rendered into lightRT
    this.lightScene = new Container();
    for (let i = 0; i < MAX_LIGHTS; i++) {
      this.lights.push({ x: 0, y: 0, r: 0, colorHex: 0xffffff, intensity: 0 });
      const sp = new Sprite(textures.whiteGlow64);
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      sp.visible = false;
      this.lightScene.addChild(sp);
      this.lightSprites.push(sp);
    }

    // 1) Hardware multiply lightmap quad
    this.lightmapSprite = new Sprite(this.lightRT);
    this.lightmapSprite.blendMode = 'multiply';
    this.lightmapSprite.width = width;
    this.lightmapSprite.height = height;
    this.container.addChild(this.lightmapSprite);

    // 2) Drifting fog tiling sprite
    this.fogSprite = new TilingSprite({
      texture: Texture.EMPTY,
      width,
      height,
    });
    this.fogSprite.blendMode = 'screen';
    this.fogSprite.visible = false;
    this.container.addChild(this.fogSprite);

    // 3) Localized warm candlelight & hot spell bloom
    this.bloomLayer = new Container();
    for (let i = 0; i < MAX_BLOOM; i++) {
      const sp = new Sprite(textures.whiteGlow64);
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      sp.visible = false;
      this.bloomLayer.addChild(sp);
      this.bloomSprites.push(sp);
    }
    this.container.addChild(this.bloomLayer);

    // 4) Stage specials (cathedral god rays & abyss caustics)
    this.specialLayer = new Container();
    for (let i = 0; i < 3; i++) {
      const ray = new Sprite(textures.godRayTex);
      ray.blendMode = 'add';
      ray.tint = 0xffd6a0;
      ray.skew.x = -0.48;
      ray.visible = false;
      this.specialLayer.addChild(ray);
      this.godRaySprites.push(ray);
    }
    for (let i = 0; i < 3; i++) {
      const caust = new Sprite(textures.whiteGlow64);
      caust.anchor.set(0.5);
      caust.blendMode = 'add';
      caust.tint = 0x9fe8ff;
      caust.visible = false;
      this.specialLayer.addChild(caust);
      this.causticSprites.push(caust);
    }
    this.container.addChild(this.specialLayer);

    // 5) Vignette
    this.vignetteSprite = new Sprite(textures.vignetteTex);
    this.vignetteSprite.width = width;
    this.vignetteSprite.height = height;
    this.container.addChild(this.vignetteSprite);

    // 6) Blood moon / event tint
    this.tintSprite = new Sprite(Texture.WHITE);
    this.tintSprite.width = width;
    this.tintSprite.height = height;
    this.tintSprite.visible = false;
    this.container.addChild(this.tintSprite);

    // 7) Low-HP crimson danger pulse
    this.dangerSprite = new Sprite(textures.dangerVignetteTex);
    this.dangerSprite.width = width;
    this.dangerSprite.height = height;
    this.dangerSprite.visible = false;
    this.container.addChild(this.dangerSprite);

    // 8) Abyss vision cutout + 4 dark border quads
    this.visionContainer = new Container();
    this.visionContainer.visible = false;
    this.visionMaskSprite = new Sprite(textures.visionMaskTex);
    this.visionMaskSprite.anchor.set(0.5);
    const makeDarkRect = () => {
      const r = new Sprite(Texture.WHITE);
      r.tint = 0x02060e;
      r.alpha = 0.95;
      return r;
    };
    this.visionTop = makeDarkRect();
    this.visionBottom = makeDarkRect();
    this.visionLeft = makeDarkRect();
    this.visionRight = makeDarkRect();
    this.visionContainer.addChild(
      this.visionMaskSprite,
      this.visionTop,
      this.visionBottom,
      this.visionLeft,
      this.visionRight
    );
    this.container.addChild(this.visionContainer);
  }

  get lastLightCount(): number {
    return this.lightCount;
  }

  resize(width: number, height: number): void {
    const lw = Math.max(2, Math.ceil(width * LIGHTMAP_SCALE));
    const lh = Math.max(2, Math.ceil(height * LIGHTMAP_SCALE));
    if (lw !== this.rtW || lh !== this.rtH) {
      this.rtW = lw;
      this.rtH = lh;
      this.lightRT.resize(lw, lh, 1);
      this.lightmapDirty = true;
    }
    this.lightmapSprite.width = width;
    this.lightmapSprite.height = height;
    this.fogSprite.width = width;
    this.fogSprite.height = height;
    this.vignetteSprite.width = width;
    this.vignetteSprite.height = height;
    this.tintSprite.width = width;
    this.tintSprite.height = height;
    this.dangerSprite.width = width;
    this.dangerSprite.height = height;
  }

  private addLight(x: number, y: number, r: number, colorHex: number, intensity: number): void {
    const cap = Math.min(renderQuality.maxLights, MAX_LIGHTS);
    if (this.lightCount >= cap) return;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(r) || r <= 0 || !Number.isFinite(intensity) || intensity <= 0) {
      return;
    }
    const slot = this.lights[this.lightCount++];
    slot.x = x;
    slot.y = y;
    slot.r = r;
    slot.colorHex = colorHex;
    slot.intensity = intensity;
  }

  private collectLights(
    state: RenderFrameState,
    art: StageArt,
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    this.lightCount = 0;
    const p = state.player;
    const flick = 1 + 0.03 * Math.sin(state.time * 13) + 0.02 * Math.sin(state.time * 7.3);
    const vision = state.world?.visionRadius;
    const pr = vision ? Math.max(120, vision * 1.15) : art.playerLight.radius;
    this.addLight(p.x, p.y, pr * flick, parseHexColor(art.playerLight.color, 0xffd9a0), 1.05);

    const w = state.world;
    // Dynamic warm flickering point lights emitted by Glowing Torch Pillars & Lanterns
    const torchCount = collectTorchPillarsInView(
      minX,
      minY,
      maxX,
      maxY,
      w?.merchantShrine,
      this.torchLightScratch,
      14,
    );
    for (let i = 0; i < torchCount; i++) {
      const tp = this.torchLightScratch[i];
      const tpFlick = 0.92 + 0.08 * Math.sin(state.time * 9.2 + tp.phase) + 0.04 * Math.sin(state.time * 16.7 + tp.phase * 1.7);
      const isTorch = tp.scale > 1.0;
      const rad = (isTorch ? 215 : 135) * tp.scale * tpFlick;
      const col = isTorch ? 0xffa63d : parseHexColor(art.playerLight.color, 0xfbbf24);
      this.addLight(tp.x, tp.y, rad, col, isTorch ? 1.02 * tpFlick : 0.68 * tpFlick);
    }

    if (w) {
      for (let i = 0; i < w.hazards.length; i++) {
        const h = w.hazards[i];
        if (h.phase !== 'active') continue;
        const r = h.radius * 1.4;
        if (h.x + r > minX && h.x - r < maxX && h.y + r > minY && h.y - r < maxY) {
          const lightHex = parseHexColor(h.color, 0xfbbf24);
          this.addLight(h.x, h.y, r, lightHex, 0.72);
        }
      }
      if (w.merchantShrine) {
        const ms = w.merchantShrine;
        const mr = Math.max(160, ms.radius * 3.0);
        if (ms.x + mr > minX && ms.x - mr < maxX && ms.y + mr > minY && ms.y - mr < maxY) {
          this.addLight(ms.x, ms.y, mr * flick, 0xfbbf24, ms.playerInside ? 1.15 : 0.88);
        }
      }
      for (let i = 0; i < w.eventObjects.length; i++) {
        const o = w.eventObjects[i];
        if (o.x + 200 > minX && o.x - 200 < maxX && o.y + 200 > minY && o.y - 200 < maxY) {
          this.addLight(o.x, o.y, 200, parseHexColor(o.color, 0xf0abfc), 0.85);
        }
      }
      if (w.props) {
        for (let i = 0; i < w.props.length; i++) {
          const prop = w.props[i];
          if (prop.kind === 'gothic_brazier' || prop.kind === 'luminous_flower') {
            if (prop.x + 120 > minX && prop.x - 120 < maxX && prop.y + 120 > minY && prop.y - 120 < maxY) {
              const col = prop.kind === 'gothic_brazier' ? 0xfb923c : 0x6ee7b7;
              this.addLight(prop.x, prop.y, 110 * flick, col, 0.55);
            }
          }
        }
      }
    }

    const effects = state.effects;
    const ne = state.effectCount ?? effects.length;
    for (let i = 0; i < ne; i++) {
      const ef = effects[i];
      const rad = ef.radius * 2.5;
      if (ef.x + rad < minX || ef.x - rad > maxX || ef.y + rad < minY || ef.y - rad > maxY) continue;
      const ratio = ef.life / Math.max(0.001, ef.maxLife);
      if (ef.kind === 'lightning_bolt' || ef.kind === 'chain_arc') {
        this.addLight(ef.x, ef.y, ef.radius * 3, parseHexColor(ef.color, 0xc4b5fd), 1.35 * ratio);
      } else if (ef.kind === 'meteor_zone') {
        this.addLight(ef.x, ef.y, ef.radius * 1.8, 0xffb347, 0.9);
      } else if (ef.kind === 'frost_nova') {
        this.addLight(ef.x, ef.y, ef.radius * 1.6, 0x7dd3fc, 0.95 * ratio);
      } else if (ef.kind === 'gravity_vortex') {
        this.addLight(ef.x, ef.y, ef.radius * 1.7, 0xa855f7, 0.85);
      } else if (ef.kind === 'revive_nova' || ef.kind === 'chest_burst' || ef.kind === 'shield_reflect') {
        this.addLight(ef.x, ef.y, ef.radius * 2, parseHexColor(ef.color, 0xfbbf24), ratio);
      } else if (ef.kind === 'ult_supernova') {
        this.addLight(ef.x, ef.y, ef.radius * 1.45, 0xfb7299, 1.5 * ratio);
      } else if (ef.kind === 'ult_dragon_judgment') {
        this.addLight(ef.x, ef.y, ef.radius * 1.35, 0x93c5fd, 1.45 * ratio);
      } else if (ef.kind === 'ult_codex_sanctuary') {
        this.addLight(ef.x, ef.y, ef.radius * 1.45, 0xfde68a, 1.4 * ratio);
      } else if (ef.kind === 'ult_abyssal_singularity') {
        this.addLight(ef.x, ef.y, ef.radius * 1.35, 0xa855f7, 1.35 * Math.max(0.45, ratio));
      }
    }

    const pickups = state.pickups;
    const np = state.pickupCount ?? pickups.length;
    for (let i = 0; i < np; i++) {
      const pk = pickups[i];
      if (pk.kind === 'chest' && pk.x + 170 > minX && pk.x - 170 < maxX && pk.y + 170 > minY && pk.y - 170 < maxY) {
        this.addLight(pk.x, pk.y, 170, 0xffd27a, 0.9);
      }
    }

    const enemies = state.enemies;
    const nen = state.enemyCount ?? enemies.length;
    for (let i = 0; i < nen; i++) {
      const e = enemies[i];
      if ((e.bossKind || e.archetype.isBoss || e.archetype.isMiniBoss || e.role) && e.x + e.radius * 4 > minX && e.x - e.radius * 4 < maxX && e.y + e.radius * 4 > minY && e.y - e.radius * 4 < maxY) {
        this.addLight(e.x, e.y, e.radius * 4, parseHexColor(e.archetype.coreColor, 0xf43f5e), 0.82);
      }
    }

    for (let i = 0; i < state.orbitals.length; i++) {
      const o = state.orbitals[i];
      this.addLight(o.x, o.y, 90, parseHexColor(o.color, 0x7dd3fc), 0.65);
    }

    const eps = state.enemyProjectiles;
    const nep = state.enemyProjectileCount ?? eps.length;
    for (let i = 0; i < nep; i++) {
      const ep = eps[i];
      if (ep.x + 60 > minX && ep.x - 60 < maxX && ep.y + 60 > minY && ep.y - 60 < maxY) {
        this.addLight(ep.x, ep.y, 60, 0xff3a5c, 0.72);
      }
    }
  }

  update(
    renderer: Renderer,
    state: RenderFrameState,
    art: StageArt,
    camX: number,
    camY: number,
    enabled: boolean,
    zoom = 1
  ): void {
    this.container.visible = enabled;
    if (!enabled) {
      this.lightCount = 0;
      return;
    }

    const { width, height, time } = state;
    const z = Number.isFinite(zoom) && zoom > 0.2 ? zoom : 1;
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const visHalfW = halfW / z;
    const visHalfH = halfH / z;
    const minX = camX - visHalfW - 120;
    const maxX = camX + visHalfW + 120;
    const minY = camY - visHalfH - 120;
    const maxY = camY + visHalfH + 120;

    this.collectLights(state, art, minX, minY, maxX, maxY);

    // 1) Render low-res GPU lightmap (0.25x) at 30 Hz (every 2 frames) to cut offscreen FBO passes in half
    this.lightmapFrameCounter = (this.lightmapFrameCounter + 1) & 1;
    const shouldRenderLightmap = this.lightmapDirty || this.lightmapFrameCounter === 1;
    if (shouldRenderLightmap) {
      this.lightmapDirty = false;
      const k = LIGHTMAP_SCALE;
      for (let i = 0; i < MAX_LIGHTS; i++) {
        const sp = this.lightSprites[i];
        if (i < this.lightCount) {
          const L = this.lights[i];
          const sx = ((L.x - camX) * z + halfW) * k;
          const sy = ((L.y - camY) * z + halfH) * k;
          const r = L.r * z * k;
          sp.visible = true;
          sp.x = sx;
          sp.y = sy;
          sp.width = r * 2;
          sp.height = r * 2;
          sp.tint = L.colorHex;
          sp.alpha = i === 0 ? Math.min(1, L.intensity * 0.92) : Math.min(0.9, L.intensity * 0.75);
        } else {
          sp.visible = false;
        }
      }

      const ambientHex = parseHexColor(art.ambient, 0x8a7cb2);
      if (!this.lightRT.destroyed && this.rtW > 0 && this.rtH > 0) {
        renderer.render({
          container: this.lightScene,
          target: this.lightRT,
          clear: true,
          clearColor: ambientHex,
        });
      }
    }

    // 2) Drifting fog tiling sprite
    const fogTex = this.textures.getFogTexture();
    if (fogTex && renderQuality.fogLayers > 0 && art.fog.alpha > 0) {
      if (this.fogSprite.texture !== fogTex) {
        this.fogSprite.texture = fogTex;
      }
      this.fogSprite.visible = true;
      this.fogSprite.tint = parseHexColor(art.fog.tint, 0x6b5a8c);
      this.fogSprite.alpha = art.fog.alpha * 0.85;
      this.fogSprite.tileScale.set(art.fog.scale * z, art.fog.scale * z);
      this.fogSprite.tilePosition.set(
        (-camX * 0.9 + time * art.fog.drift[0]) * z + halfW,
        (-camY * 0.9 + time * art.fog.drift[1]) * z + halfH
      );
    } else {
      this.fogSprite.visible = false;
    }

    // 3) Localized warm candlelight & hot spell bloom
    let bloomUsed = 0;
    if (this.lightCount > 0) {
      const pL = this.lights[0];
      const sp = this.bloomSprites[bloomUsed++];
      const pr = Math.min(pL.r * 0.56, 195);
      sp.visible = true;
      sp.x = pL.x - camX + halfW;
      sp.y = pL.y - camY + halfH;
      sp.width = pr * 2;
      sp.height = pr * 2;
      sp.tint = pL.colorHex;
      sp.alpha = 0.14;

      if (renderQuality.bloom) {
        for (let i = 1; i < this.lightCount && bloomUsed < MAX_BLOOM; i++) {
          const L = this.lights[i];
          if (L.intensity < 0.78) continue;
          const sx = L.x - camX + halfW;
          const sy = L.y - camY + halfH;
          const r = Math.min(L.r * 0.42, 160);
          if (sx < -r || sy < -r || sx > width + r || sy > height + r) continue;
          const bsp = this.bloomSprites[bloomUsed++];
          bsp.visible = true;
          bsp.x = sx;
          bsp.y = sy;
          bsp.width = r * 2;
          bsp.height = r * 2;
          bsp.tint = L.colorHex;
          bsp.alpha = 0.13 * Math.min(1.5, L.intensity);
        }
      }
    }
    for (let i = bloomUsed; i < MAX_BLOOM; i++) {
      this.bloomSprites[i].visible = false;
    }

    // 4) Stage specials (god rays / caustics)
    const showRays = art.special === 'god_rays';
    if (showRays) {
      const period = 900;
      const skew = 0.48;
      const base = -((((camX + camY * skew) % period) + period) % period);
      for (let i = 0; i < 3; i++) {
        const ray = this.godRaySprites[i];
        const x = base + i * period + Math.sin(time * 0.3 + i) * 20 + 220;
        const w = 110 + 30 * Math.sin(i * 1.7);
        ray.visible = true;
        ray.x = x;
        ray.y = 0;
        ray.width = w;
        ray.height = height;
        ray.alpha = 0.055 + 0.015 * Math.sin(time * 0.7 + i);
      }
    } else {
      for (let i = 0; i < 3; i++) this.godRaySprites[i].visible = false;
    }

    const showCaustics = art.special === 'caustics' && renderQuality.level !== 'low';
    if (showCaustics) {
      const cell = 380;
      const baseX = Math.floor(camX / cell) * cell;
      const baseY = Math.floor(camY / cell) * cell;
      for (let i = 0; i < 3; i++) {
        const sp = this.causticSprites[i];
        const phase = time * (0.45 + i * 0.14) + i * 2.1;
        const wx = baseX + (i - 1) * 230 + Math.sin(phase) * 90;
        const wy = baseY + ((i % 2) * 2 - 1) * 110 + Math.cos(phase * 0.85) * 65;
        const rx = 125 + 25 * Math.sin(phase * 1.3);
        const ry = 62 + 14 * Math.cos(phase * 1.1);
        sp.visible = true;
        sp.x = wx - camX + halfW;
        sp.y = wy - camY + halfH;
        sp.width = rx * 2;
        sp.height = ry * 2;
        sp.alpha = 0.075 + 0.02 * Math.sin(phase * 1.6);
      }
    } else {
      for (let i = 0; i < 3; i++) this.causticSprites[i].visible = false;
    }

    // 5) Vignette
    this.vignetteSprite.alpha = art.vignette;

    // 6) Blood moon / event tint
    const tint = state.world?.tint;
    if (tint && tint.alpha > 0.005) {
      this.tintSprite.visible = true;
      this.tintSprite.tint = parseHexColor(tint.color, 0x991b1b);
      this.tintSprite.alpha = Math.min(0.45, tint.alpha * 0.45);
    } else {
      this.tintSprite.visible = false;
    }

    // 7) Low-HP crimson pulse
    const hpRatio = state.player.hp / Math.max(1, state.player.maxHp);
    if (hpRatio < 0.3) {
      const danger = (0.3 - hpRatio) / 0.3;
      const pulse = 0.5 + 0.5 * Math.sin(time * (4 + danger * 4));
      this.dangerSprite.visible = true;
      this.dangerSprite.alpha = (0.28 + 0.32 * pulse) * danger;
    } else {
      this.dangerSprite.visible = false;
    }

    // 8) Abyss vision circle
    const vision = state.world?.visionRadius;
    if (vision && Number.isFinite(vision) && vision > 0 && Number.isFinite(state.player.x) && Number.isFinite(state.player.y)) {
      const px = state.player.x - camX + halfW;
      const py = state.player.y - camY + halfH;
      const R = vision * 1.25;
      this.visionContainer.visible = true;
      this.visionMaskSprite.x = px;
      this.visionMaskSprite.y = py;
      this.visionMaskSprite.width = R * 2;
      this.visionMaskSprite.height = R * 2;

      const x0 = Math.max(0, px - R);
      const x1 = Math.min(width, px + R);
      const y0 = Math.max(0, py - R);
      const y1 = Math.min(height, py + R);

      this.visionTop.visible = y0 > 0;
      this.visionTop.x = 0;
      this.visionTop.y = 0;
      this.visionTop.width = width;
      this.visionTop.height = Math.max(0, y0);

      this.visionBottom.visible = y1 < height;
      this.visionBottom.x = 0;
      this.visionBottom.y = y1;
      this.visionBottom.width = width;
      this.visionBottom.height = Math.max(0, height - y1);

      const midH = Math.max(0, y1 - y0);
      this.visionLeft.visible = x0 > 0 && midH > 0;
      this.visionLeft.x = 0;
      this.visionLeft.y = y0;
      this.visionLeft.width = Math.max(0, x0);
      this.visionLeft.height = midH;

      this.visionRight.visible = x1 < width && midH > 0;
      this.visionRight.x = x1;
      this.visionRight.y = y0;
      this.visionRight.width = Math.max(0, width - x1);
      this.visionRight.height = midH;
    } else {
      this.visionContainer.visible = false;
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.lightScene.destroy({ children: true });
    this.container.destroy({ children: true });
    this.lightRT.destroy(true);
  }
}
