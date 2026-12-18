/**
 * hazards.ts — signature stage hazard visuals (spec §5).
 *
 * Geometry contract (HazardState from types/game.ts):
 *   light_beams / laser_grid : (x,y) = centre of the band, angle = band
 *                               direction, length = full length, width = thickness
 *   water_current            : (x,y,radius) = current field, dirX/dirY = push dir
 *   meteor_impacts           : (x,y,radius) = impact zone; warn = incoming, active = crater
 *   divine_pillars           : (x,y,radius) = pillar footprint / judgment ring
 *   gravity_wells            : (x,y,radius) = pull field, strength = pull speed
 * `phase` 'warn' -> telegraph, 'active' -> hurts; `progress` 0..1 in phase.
 *
 * Two passes: ground (under actors) and top (over actors, additive light).
 */
import type { HazardState } from '../../types/game';
import { ctx2d, getGlowSprite, getKeyedSprite, makeCanvas } from './canvasCache';
import { renderQuality } from './quality';
import { drawFourPointStar, getBeamSprite, resetWorldTransform, setLocalTransform } from '../renderer';

const TAU = Math.PI * 2;

// ------------------------------------------------------------ baked sprites
function getStainedBeam(color: string, accent: string): HTMLCanvasElement {
  return getKeyedSprite(color, 7001 + (accent.length << 8) + accent.charCodeAt(accent.length - 1), () => {
    const W = 256;
    const H = 64;
    const c = makeCanvas(W, H);
    const g = ctx2d(c);
    // stained-glass colour bands along the beam
    const bands = [color, accent, '#fff3c4', color, accent];
    for (let i = 0; i < bands.length; i++) {
      g.fillStyle = bands[i];
      g.fillRect((i * W) / bands.length, 0, W / bands.length + 1, H);
    }
    // soft edges across the thickness
    g.globalCompositeOperation = 'destination-in';
    const vg = g.createLinearGradient(0, 0, 0, H);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.3, 'rgba(0,0,0,0.75)');
    vg.addColorStop(0.5, 'rgba(0,0,0,1)');
    vg.addColorStop(0.7, 'rgba(0,0,0,0.75)');
    vg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = vg;
    g.fillRect(0, 0, W, H);
    // fade ends
    const hg = g.createLinearGradient(0, 0, W, 0);
    hg.addColorStop(0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.08, 'rgba(0,0,0,1)');
    hg.addColorStop(0.92, 'rgba(0,0,0,1)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg;
    g.fillRect(0, 0, W, H);
    return c;
  });
}

function getVortex(color: string): HTMLCanvasElement {
  return getKeyedSprite(color, 7101, () => {
    const S = 256;
    const c = makeCanvas(S, S);
    const g = ctx2d(c);
    g.translate(S / 2, S / 2);
    g.lineCap = 'round';
    for (let arm = 0; arm < 4; arm++) {
      g.strokeStyle = color;
      g.beginPath();
      for (let k = 0; k <= 60; k++) {
        const u = k / 60;
        const r = 6 + u * 118;
        const a = arm * (TAU / 4) + u * 4.2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.globalAlpha = 0.55;
      g.lineWidth = 7;
      g.stroke();
      g.globalAlpha = 0.9;
      g.lineWidth = 2;
      g.strokeStyle = '#f5e8ff';
      g.stroke();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-in';
    const rg = g.createRadialGradient(0, 0, 0, 0, 0, S / 2);
    rg.addColorStop(0, 'rgba(0,0,0,1)');
    rg.addColorStop(0.75, 'rgba(0,0,0,0.6)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(-S / 2, -S / 2, S, S);
    return c;
  });
}

function getPillar(color: string, accent: string): HTMLCanvasElement {
  return getKeyedSprite(color, 7201 + accent.charCodeAt(1), () => {
    const W = 64;
    const H = 256;
    const c = makeCanvas(W, H);
    const g = ctx2d(c);
    // marble shaft with gold fluting
    const lg = g.createLinearGradient(0, 0, W, 0);
    lg.addColorStop(0, '#3b2a4a');
    lg.addColorStop(0.3, '#f5ecd9');
    lg.addColorStop(0.55, '#ffffff');
    lg.addColorStop(0.8, '#cbbfa8');
    lg.addColorStop(1, '#3b2a4a');
    g.fillStyle = lg;
    g.fillRect(12, 18, W - 24, H - 34);
    g.fillStyle = accent;
    for (let i = 0; i < 4; i++) g.fillRect(18 + i * 8, 22, 2, H - 44);
    // capital + base
    g.fillStyle = color;
    g.fillRect(6, 8, W - 12, 12);
    g.fillRect(4, H - 20, W - 8, 14);
    g.fillStyle = '#fff7d6';
    g.fillRect(6, 8, W - 12, 3);
    g.strokeStyle = '#1a0f24';
    g.lineWidth = 2;
    g.strokeRect(12, 18, W - 24, H - 34);
    return c;
  });
}

// ------------------------------------------------------------ ground pass
export function drawHazardsGround(ctx: CanvasRenderingContext2D, list: HazardState[] | undefined, time: number): void {
  if (!list || list.length === 0) return;
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    switch (h.kind) {
      case 'water_current':
        drawCurrent(ctx, h, time);
        break;
      case 'gravity_wells':
        drawWell(ctx, h, time);
        break;
      case 'meteor_impacts':
        drawMeteorGround(ctx, h, time);
        break;
      case 'divine_pillars':
        drawPillarGround(ctx, h, time);
        break;
      case 'light_beams':
      case 'laser_grid':
        if (h.phase === 'warn') drawBandWarn(ctx, h, time);
        break;
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------------------ top pass
export function drawHazardsTop(ctx: CanvasRenderingContext2D, list: HazardState[] | undefined, time: number): void {
  if (!list || list.length === 0) return;
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    switch (h.kind) {
      case 'light_beams':
        if (h.phase === 'active') drawLightBeam(ctx, h, time);
        break;
      case 'laser_grid':
        if (h.phase === 'active') drawLaser(ctx, h, time);
        break;
      case 'meteor_impacts':
        if (h.phase === 'warn') drawMeteorFalling(ctx, h);
        break;
      case 'divine_pillars':
        drawPillarTop(ctx, h, time);
        break;
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------------------ band warnings (beams / lasers)
function bandCorners(h: HazardState, widthMul: number): [number, number, number, number, number, number] {
  const c = Math.cos(h.angle);
  const s = Math.sin(h.angle);
  const hl = h.length * 0.5;
  const hw = h.width * 0.5 * widthMul;
  return [c * hl, s * hl, -s * hw, c * hw, h.x, h.y];
}

function drawBandWarn(ctx: CanvasRenderingContext2D, h: HazardState, time: number): void {
  const [ux, uy, nx, ny, x, y] = bandCorners(h, 1);
  const col = h.kind === 'laser_grid' ? '#ff2a6d' : h.heal ? '#86efac' : h.color;
  const p = h.progress;
  // faint full band
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.08 + 0.12 * p;
  ctx.beginPath();
  ctx.moveTo(x - ux + nx, y - uy + ny);
  ctx.lineTo(x + ux + nx, y + uy + ny);
  ctx.lineTo(x + ux - nx, y + uy - ny);
  ctx.lineTo(x - ux - nx, y - uy - ny);
  ctx.closePath();
  ctx.fill();
  // flickering edge lines
  const blink = p > 0.7 ? (Math.floor(time * 16) % 2 === 0 ? 1 : 0.35) : 0.6;
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.globalAlpha = blink * (0.4 + 0.5 * p);
  ctx.beginPath();
  ctx.moveTo(x - ux + nx, y - uy + ny);
  ctx.lineTo(x + ux + nx, y + uy + ny);
  ctx.moveTo(x - ux - nx, y - uy - ny);
  ctx.lineTo(x + ux - nx, y + uy - ny);
  ctx.stroke();
  // centre guide line charging from one end
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - ux, y - uy);
  ctx.lineTo(x - ux + ux * 2 * p, y - uy + uy * 2 * p);
  ctx.stroke();
}

function drawLightBeam(ctx: CanvasRenderingContext2D, h: HazardState, time: number): void {
  const col = h.heal ? '#4ade80' : '#f43f5e';
  const acc = h.heal ? '#86efac' : '#fda4af';
  const beam = getStainedBeam(col, acc);
  const flick = 0.85 + 0.15 * Math.sin(time * 11 + h.id);
  const fade = Math.max(0.65, Math.min(1, h.progress));
  ctx.globalCompositeOperation = 'lighter';
  setLocalTransform(ctx, h.x, h.y, h.angle);
  ctx.globalAlpha = 0.55 * fade * flick;
  ctx.drawImage(beam, -h.length / 2, -h.width * 0.9, h.length, h.width * 1.8);
  ctx.globalAlpha = 0.5 * fade;
  ctx.drawImage(beam, -h.length / 2, -h.width * 0.3, h.length, h.width * 0.6);
  resetWorldTransform(ctx);
  // dust motes riding the beam
  if (renderQuality.ambient) {
    ctx.fillStyle = '#fff6d8';
    const c = Math.cos(h.angle);
    const s = Math.sin(h.angle);
    for (let k = 0; k < 10; k++) {
      const u = ((time * 0.12 + k * 0.137 + h.id * 0.31) % 1) - 0.5;
      const v = Math.sin(k * 12.3 + time * 1.7) * 0.35;
      const px = h.x + c * u * h.length - s * v * h.width;
      const py = h.y + s * u * h.length + c * v * h.width;
      ctx.globalAlpha = 0.6 * fade;
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

function drawLaser(ctx: CanvasRenderingContext2D, h: HazardState, time: number): void {
  const [ux, uy, , , x, y] = bandCorners(h, 1);
  const jitter = 0.85 + 0.15 * Math.sin(time * 60 + h.id * 3);
  const fade = h.progress > 0.92 ? Math.max(0, (1 - h.progress) / 0.08) : 1;
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'butt';
  ctx.strokeStyle = h.color || '#ff2a6d';
  ctx.globalAlpha = 0.28 * fade;
  ctx.lineWidth = h.width * 1.6 * jitter;
  ctx.beginPath();
  ctx.moveTo(x - ux, y - uy);
  ctx.lineTo(x + ux, y + uy);
  ctx.stroke();
  ctx.globalAlpha = 0.75 * fade;
  ctx.lineWidth = h.width * 0.55;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = 0.95 * fade;
  ctx.lineWidth = Math.max(2, h.width * 0.16);
  ctx.stroke();
  // emitter nodes at both ends
  const gr = h.width * 1.4;
  const glow = getGlowSprite(h.accentColor || '#22d3ee', 0.2, 64);
  ctx.globalAlpha = fade;
  ctx.drawImage(glow, x - ux - gr, y - uy - gr, gr * 2, gr * 2);
  ctx.drawImage(glow, x + ux - gr, y + uy - gr, gr * 2, gr * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ water current
function drawCurrent(ctx: CanvasRenderingContext2D, h: HazardState, time: number): void {
  const len = Math.hypot(h.dirX, h.dirY) || 1;
  const dx = h.dirX / len;
  const dy = h.dirY / len;
  const ang = Math.atan2(dy, dx);
  const R = h.radius;
  // soft tinted field
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = h.phase === 'active' ? 0.16 : 0.08;
  ctx.drawImage(getGlowSprite(h.color || '#38bdf8', 0.35, 128), h.x - R, h.y - R, R * 2, R * 2);
  // flowing chevrons (deterministic lattice scrolled along dir)
  const n = renderQuality.level === 'low' ? 10 : 22;
  const speed = 60 + h.strength * 0.8;
  ctx.strokeStyle = h.accentColor || '#bae6fd';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  for (let k = 0; k < n; k++) {
    const hu = Math.sin(k * 91.7 + h.id) * 0.5 + 0.5;
    const hv = Math.sin(k * 47.3 + h.id * 3.1) * 0.5 + 0.5;
    const u = (((hu * 2 * R + time * speed) % (2 * R)) + 2 * R) % (2 * R) - R;
    const v = (hv * 2 - 1) * R * 0.9;
    if (u * u + v * v > R * R) continue;
    const px = h.x + c * u - s * v;
    const py = h.y + s * u + c * v;
    const edge = 1 - Math.sqrt(u * u + v * v) / R;
    const a = Math.min(1, edge * 3) * (h.phase === 'active' ? 0.65 : 0.3);
    const sz = 7 + hv * 5;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.moveTo(px - c * sz - s * sz * 0.7, py - s * sz + c * sz * 0.7);
    ctx.lineTo(px, py);
    ctx.lineTo(px - c * sz + s * sz * 0.7, py - s * sz - c * sz * 0.7);
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ gravity well
function drawWell(ctx: CanvasRenderingContext2D, h: HazardState, time: number): void {
  const R = h.radius;
  const active = h.phase === 'active';
  const grow = active ? 1 : 0.4 + 0.6 * h.progress;
  // dark core (normal blend) — reads as a hole in space
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 0.55 * grow;
  ctx.drawImage(getGlowSprite('#05010d', 0.45, 128), h.x - R * 0.45, h.y - R * 0.45, R * 0.9, R * 0.9);
  // rotating spiral
  ctx.globalCompositeOperation = 'lighter';
  setLocalTransform(ctx, h.x, h.y, -time * (active ? 2.2 : 0.9) - h.id);
  ctx.globalAlpha = (active ? 0.55 : 0.25) * grow;
  ctx.drawImage(getVortex(h.color || '#a855f7'), -R * grow, -R * grow, R * 2 * grow, R * 2 * grow);
  resetWorldTransform(ctx);
  // event horizon lethal core ring
  const coreR = R * 0.18 * (1 + 0.08 * Math.sin(time * 7));
  if (active) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#f43f5e';
    ctx.globalAlpha = 0.24 + 0.12 * Math.sin(time * 8 + h.id);
    ctx.beginPath();
    ctx.arc(h.x, h.y, coreR, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.8;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(h.x, h.y, coreR, 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'lighter';
  } else {
    ctx.strokeStyle = h.accentColor || '#e9d5ff';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.5 + 0.3 * Math.sin(time * 5 + h.id);
    ctx.beginPath();
    ctx.arc(h.x, h.y, coreR, 0, TAU);
    ctx.stroke();
  }
  // infalling star specks
  if (renderQuality.ambient) {
    ctx.fillStyle = '#f5e8ff';
    for (let k = 0; k < 12; k++) {
      const u = 1 - ((time * 0.45 + k / 12) % 1);
      const a = k * 2.4 + u * 3 + h.id;
      const r = R * u;
      ctx.globalAlpha = (1 - u) * 0.9 * grow;
      ctx.fillRect(h.x + Math.cos(a) * r - 1, h.y + Math.sin(a) * r - 1, 2.2, 2.2);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ meteor impacts
function drawMeteorGround(ctx: CanvasRenderingContext2D, h: HazardState, time: number): void {
  const R = h.radius;
  if (h.phase === 'warn') {
    const p = h.progress;
    ctx.fillStyle = h.color || '#f97316';
    ctx.globalAlpha = 0.1 + 0.25 * p;
    ctx.beginPath();
    ctx.arc(h.x, h.y, R * p, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = p > 0.8 && Math.floor(time * 16) % 2 === 0 ? '#ffffff' : h.color || '#f97316';
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.6 + 0.4 * p;
    ctx.beginPath();
    ctx.arc(h.x, h.y, R, 0, TAU);
    ctx.stroke();
    // shrinking lock-on ring
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(h.x, h.y, R * (1.6 - 0.6 * p), 0, TAU);
    ctx.stroke();
    // meteor shadow grows on the ground
    ctx.globalAlpha = 0.35 * p;
    ctx.fillStyle = '#05020a';
    ctx.beginPath();
    ctx.ellipse(h.x, h.y, R * 0.45 * p, R * 0.2 * p, 0, 0, TAU);
    ctx.fill();
  } else {
    // molten crater cooling down
    const fade = 1 - h.progress;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.8 * fade;
    ctx.drawImage(getGlowSprite('#fb923c', 0.25, 128), h.x - R, h.y - R * 0.7, R * 2, R * 1.4);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.55 * fade + 0.2;
    ctx.fillStyle = '#1c1022';
    ctx.beginPath();
    ctx.ellipse(h.x, h.y, R * 0.55, R * 0.3, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#fdba74';
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.8 * fade;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = k * 1.047 + h.id;
      ctx.moveTo(h.x + Math.cos(a) * R * 0.3, h.y + Math.sin(a) * R * 0.17);
      ctx.lineTo(h.x + Math.cos(a + 0.2) * R * 0.75, h.y + Math.sin(a + 0.2) * R * 0.42);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawMeteorFalling(ctx: CanvasRenderingContext2D, h: HazardState): void {
  const p = h.progress;
  if (p < 0.45) return;
  const t = (p - 0.45) / 0.55; // 0 -> 1 fall
  const sx = h.x - 260;
  const sy = h.y - 520;
  const cx = sx + (h.x - sx) * t;
  const cy = sy + (h.y - sy) * t;
  const tx = sx + (h.x - sx) * Math.max(0, t - 0.22);
  const ty = sy + (h.y - sy) * Math.max(0, t - 0.22);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#f97316';
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 16;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(cx, cy);
  ctx.stroke();
  ctx.strokeStyle = '#fef3c7';
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 6;
  ctx.stroke();
  const gr = 34;
  ctx.globalAlpha = 1;
  ctx.drawImage(getGlowSprite('#fdba74', 0.3, 64), cx - gr, cy - gr, gr * 2, gr * 2);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#3b2a3f';
  ctx.beginPath();
  ctx.arc(cx, cy, 9, 0, TAU);
  ctx.fill();
}

// ------------------------------------------------------------ divine pillars / judgment rings
function drawPillarGround(ctx: CanvasRenderingContext2D, h: HazardState, time: number): void {
  const R = h.radius;
  const active = h.phase === 'active';
  ctx.strokeStyle = h.accentColor || '#fde68a';
  ctx.globalAlpha = active ? 0.85 : 0.35 + 0.45 * h.progress;
  ctx.lineWidth = active ? 3 : 2;
  ctx.beginPath();
  ctx.ellipse(h.x, h.y, R, R * 0.55, 0, 0, TAU);
  ctx.stroke();
  // rotating judgment glyph ring
  ctx.fillStyle = h.accentColor || '#fde68a';
  const n = 8;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + time * (active ? 1.6 : 0.5);
    drawFourPointStar(ctx, h.x + Math.cos(a) * R * 0.86, h.y + Math.sin(a) * R * 0.47, 5, 1.6, a);
    ctx.fill();
  }
  if (!active) {
    // charge-up fill
    ctx.fillStyle = h.color || '#fbbf24';
    ctx.globalAlpha = 0.12 + 0.2 * h.progress;
    ctx.beginPath();
    ctx.ellipse(h.x, h.y, R * h.progress, R * 0.55 * h.progress, 0, 0, TAU);
    ctx.fill();
  } else {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.45;
    ctx.drawImage(getGlowSprite(h.color || '#fbbf24', 0.2, 128), h.x - R, h.y - R * 0.55, R * 2, R * 1.1);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}

function drawPillarTop(ctx: CanvasRenderingContext2D, h: HazardState, time: number): void {
  const R = h.radius;
  const active = h.phase === 'active';
  if (active) {
    // pillar of judgment: marble column + blazing light shaft
    const pw = Math.max(28, R * 0.55);
    const ph = pw * 4;
    ctx.globalAlpha = 1;
    ctx.drawImage(getPillar(h.color || '#fbbf24', h.accentColor || '#fde68a'), h.x - pw / 2, h.y - ph + pw * 0.3, pw, ph);
    ctx.globalCompositeOperation = 'lighter';
    const fl = 0.8 + 0.2 * Math.sin(time * 14 + h.id);
    ctx.globalAlpha = 0.6 * fl;
    const bw = R * 1.3;
    ctx.drawImage(getBeamSprite(h.color || '#fbbf24'), h.x - bw / 2, h.y - 520, bw, 520);
    ctx.globalCompositeOperation = 'source-over';
  } else if (h.progress > 0.6) {
    // descending light hint
    const k = (h.progress - 0.6) / 0.4;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.35 * k;
    const bw = R * 0.5 * k + 6;
    ctx.drawImage(getBeamSprite(h.color || '#fbbf24'), h.x - bw / 2, h.y - 520, bw, 520);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
