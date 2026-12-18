/**
 * ambient.ts — per-stage ambient particle layers (spec §5), stateless:
 * every mote is derived from a hashed parallax grid + time, so there is no
 * per-frame allocation and nothing to update. Drawn in SCREEN space after
 * the lighting pass (emissive), one drawImage per visible mote.
 */
import { ctx2d, getGlowSprite, getKeyedSprite, makeCanvas } from './canvasCache';
import { renderQuality } from './quality';
import type { TileStyle } from './stageArt';

type AmbientKind = 'dust_motes' | 'neon_sparks' | 'bubbles' | 'moon_dust' | 'gold_petals' | 'star_motes';

const KIND_BY_STYLE: Record<TileStyle, AmbientKind> = {
  cathedral: 'dust_motes',
  circuit: 'neon_sparks',
  abyss: 'bubbles',
  lunar: 'moon_dust',
  throne: 'gold_petals',
  rift: 'star_motes',
};

interface LayerSpec {
  cell: number; // grid cell in px (density)
  parallax: number; // >1 = in front of the floor
  chance: number; // fraction of cells that host a mote
  colors: string[];
  size: [number, number];
  alpha: number;
}

const LAYERS: Record<AmbientKind, LayerSpec[]> = {
  dust_motes: [
    { cell: 150, parallax: 1.25, chance: 0.55, colors: ['#ffd9a0', '#fff1d6'], size: [4, 9], alpha: 0.35 },
    { cell: 340, parallax: 1.5, chance: 0.25, colors: ['#f9a8d4'], size: [6, 9], alpha: 0.6 },
  ],
  neon_sparks: [
    { cell: 170, parallax: 1.2, chance: 0.5, colors: ['#22d3ee', '#f472b6', '#a78bfa'], size: [5, 10], alpha: 0.55 },
    { cell: 420, parallax: 1.45, chance: 0.3, colors: ['#67e8f9'], size: [14, 22], alpha: 0.35 },
  ],
  bubbles: [
    { cell: 150, parallax: 1.2, chance: 0.5, colors: ['#a5f3fc', '#e0f2fe'], size: [4, 11], alpha: 0.45 },
    { cell: 360, parallax: 1.5, chance: 0.3, colors: ['#67e8f9'], size: [10, 18], alpha: 0.3 },
  ],
  moon_dust: [
    { cell: 120, parallax: 0.55, chance: 0.35, colors: ['#e8e4ff', '#ffffff'], size: [2, 4], alpha: 0.6 },
    { cell: 200, parallax: 1.25, chance: 0.45, colors: ['#c7d2fe', '#e8e4ff'], size: [4, 8], alpha: 0.3 },
  ],
  gold_petals: [
    { cell: 170, parallax: 1.25, chance: 0.5, colors: ['#fbbf24', '#fde68a', '#f59e0b'], size: [6, 10], alpha: 0.75 },
    { cell: 300, parallax: 1.1, chance: 0.4, colors: ['#ffd9a0'], size: [4, 8], alpha: 0.35 },
  ],
  star_motes: [
    { cell: 150, parallax: 1.25, chance: 0.5, colors: ['#c4b5fd', '#f0abfc', '#e0e7ff'], size: [5, 10], alpha: 0.55 },
    { cell: 420, parallax: 0.6, chance: 0.3, colors: ['#ffffff'], size: [2, 4], alpha: 0.7 },
  ],
};

function fract(v: number): number {
  return v - Math.floor(v);
}
function h1(c: number, r: number, k: number): number {
  return fract(Math.sin(c * 127.1 + r * 311.7 + k * 74.7) * 43758.5453);
}

function getRingSprite(color: string): HTMLCanvasElement {
  return getKeyedSprite(color, 8101, () => {
    const c = makeCanvas(32, 32);
    const g = ctx2d(c);
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(16, 16, 13, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.globalAlpha = 0.8;
    g.beginPath();
    g.arc(11, 11, 3, 0, Math.PI * 2);
    g.fill();
    return c;
  });
}

function getPetalSprite(color: string, frame: number): HTMLCanvasElement {
  return getKeyedSprite(color, 8200 + frame, () => {
    const c = makeCanvas(24, 24);
    const g = ctx2d(c);
    g.translate(12, 12);
    g.rotate((frame / 6) * Math.PI);
    g.scale(1, 0.35 + 0.65 * Math.abs(Math.cos((frame / 6) * Math.PI * 1.3)));
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath();
    g.ellipse(-2, -1, 5, 2, 0, 0, Math.PI * 2);
    g.fill();
    return c;
  });
}

function getStarSprite(color: string): HTMLCanvasElement {
  return getKeyedSprite(color, 8301, () => {
    const c = makeCanvas(32, 32);
    const g = ctx2d(c);
    g.drawImage(getGlowSprite(color, 0.2, 32), 0, 0);
    g.fillStyle = '#ffffff';
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 14 : 2.5;
      const a = (i * Math.PI) / 4;
      if (i === 0) g.moveTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
      else g.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
    return c;
  });
}

function getStreakSprite(color: string): HTMLCanvasElement {
  return getKeyedSprite(color, 8401, () => {
    const c = makeCanvas(48, 8);
    const g = ctx2d(c);
    const lg = g.createLinearGradient(0, 0, 48, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0)');
    lg.addColorStop(0.8, color);
    lg.addColorStop(1, '#ffffff');
    g.fillStyle = lg;
    g.fillRect(0, 2, 48, 4);
    return c;
  });
}

export function drawAmbient(
  ctx: CanvasRenderingContext2D,
  style: TileStyle,
  width: number,
  height: number,
  camX: number,
  camY: number,
  time: number
): void {
  if (!renderQuality.ambient) return;
  const kind = KIND_BY_STYLE[style] ?? 'dust_motes';
  const layers = LAYERS[kind];
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  ctx.save();
  ctx.globalCompositeOperation = kind === 'gold_petals' ? 'source-over' : 'lighter';
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    const ox = camX * L.parallax;
    const oy = camY * L.parallax;
    const c0 = Math.floor((ox - halfW) / L.cell) - 1;
    const c1 = Math.floor((ox + halfW) / L.cell) + 1;
    const r0 = Math.floor((oy - halfH) / L.cell) - 1;
    const r1 = Math.floor((oy + halfH) / L.cell) + 1;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const ha = h1(c, r, li);
        if (ha > L.chance) continue;
        const hb = h1(c, r, li + 7);
        const hc = h1(c, r, li + 13);
        const size = L.size[0] + (L.size[1] - L.size[0]) * hb;
        const col = L.colors[Math.floor(hc * L.colors.length) % L.colors.length];
        let wx = (c + hb) * L.cell;
        let wy = (r + hc) * L.cell;
        let alpha = L.alpha;
        // per-kind motion
        switch (kind) {
          case 'dust_motes':
            wx += Math.sin(time * 0.5 + ha * 20) * 18;
            wy += Math.sin(time * 0.37 + hb * 20) * 14 - ((time * 6 * (0.5 + hc)) % L.cell);
            alpha *= 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * (1 + hb) + hc * 30));
            break;
          case 'neon_sparks':
            wy -= (time * 40 * (0.6 + hb)) % L.cell;
            wx += Math.sin(time * 2 + ha * 30) * 6;
            alpha *= Math.floor(time * 8 + ha * 50) % 5 === 0 ? 0.2 : 1;
            break;
          case 'bubbles':
            wy -= (time * 30 * (0.5 + hb)) % L.cell;
            wx += Math.sin(time * 2.2 + ha * 20) * 8;
            break;
          case 'moon_dust':
            wx += time * 4 * (hb - 0.5);
            wy += Math.sin(time * 0.3 + ha * 9) * 6;
            alpha *= 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * (0.8 + hb * 2) + hc * 40));
            break;
          case 'gold_petals':
            wy += (time * 28 * (0.5 + hb)) % L.cell;
            wx += Math.sin(time * 1.1 + ha * 20) * 22;
            break;
          case 'star_motes': {
            const a = time * (0.3 + hb * 0.4) + ha * 6.28;
            wx += Math.cos(a) * 26;
            wy += Math.sin(a) * 26;
            alpha *= 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 2 + hc * 30));
            break;
          }
        }
        const sx = wx - ox + halfW;
        const sy = wy - oy + halfH;
        if (sx < -30 || sy < -30 || sx > width + 30 || sy > height + 30) continue;
        ctx.globalAlpha = alpha;
        if (kind === 'bubbles') {
          ctx.drawImage(getRingSprite(col), sx - size, sy - size, size * 2, size * 2);
        } else if (kind === 'gold_petals' && li === 0) {
          const frame = Math.floor((time * 4 + ha * 12) % 6);
          ctx.drawImage(getPetalSprite(col, frame), sx - size, sy - size, size * 2, size * 2);
        } else if (kind === 'dust_motes' && li === 1) {
          const frame = Math.floor((time * 3 + ha * 12) % 6);
          ctx.drawImage(getPetalSprite(col, frame), sx - size * 0.6, sy - size * 0.6, size * 1.2, size * 1.2);
        } else if (kind === 'neon_sparks' && li === 1) {
          ctx.drawImage(getStreakSprite(col), sx - size, sy - 2, size * 2, 4);
        } else if (kind === 'star_motes' || kind === 'moon_dust') {
          ctx.drawImage(getStarSprite(col), sx - size, sy - size, size * 2, size * 2);
        } else {
          ctx.drawImage(getGlowSprite(col, 0.25, 32), sx - size, sy - size, size * 2, size * 2);
        }
      }
    }
  }
  ctx.restore();
}
