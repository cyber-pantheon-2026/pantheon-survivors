/**
 * damageNumbers.ts — pooled damage numbers with pop/overshoot, arc drift,
 * crit styling, same-target merging and a cached glyph atlas.
 *
 * Drop-in target: src/engine/fx/damageNumbers.ts
 *
 * Replaces GameEngine.spawnDamageNumber/updateDamageNumbers (~L2259-2291)
 * and renderer.ts drawDamageNumbers (~L1661). Problems fixed:
 *   - `ctx.font` re-assigned + strokeText per number per frame (font parsing
 *     is one of the slowest Canvas2D calls) -> glyph atlas blit
 *   - Plus Jakarta Sans 700 = generic SaaS look -> engraved serif numerals
 *   - every number rises linearly and fades; no impact frame, no crit tier
 *   - 40+ overlapping numbers on a single boss -> merge window per target
 */
import { BoundedCache, ctx2d, makeCanvas } from './canvasCache';
import { ease } from './juice';
import { renderQuality } from './quality';

export type DamageTier = 'normal' | 'big' | 'crit' | 'heal' | 'gold' | 'hurt';

interface TierStyle {
  fill: string;
  fill2: string; // bottom of vertical gradient
  stroke: string;
  size: number; // px at scale 1
  weight: number;
  italic: boolean;
}

const FONT_STACK = `'Cinzel', 'Cormorant Garamond', 'Noto Serif TC', 'Noto Serif JP', Georgia, serif`;

export const DAMAGE_TIERS: Record<DamageTier, TierStyle> = {
  normal: { fill: '#f6efe2', fill2: '#d9cbb4', stroke: '#1a0f24', size: 15, weight: 700, italic: false },
  big: { fill: '#ffe9a8', fill2: '#e0a94a', stroke: '#2a1408', size: 19, weight: 900, italic: false },
  crit: { fill: '#fff3c4', fill2: '#f08a3c', stroke: '#3a0d12', size: 24, weight: 900, italic: true },
  heal: { fill: '#c9f5dc', fill2: '#5fbf8f', stroke: '#0c2418', size: 16, weight: 700, italic: false },
  gold: { fill: '#fbe7b0', fill2: '#c9963f', stroke: '#2a1a06', size: 16, weight: 700, italic: false },
  hurt: { fill: '#ffd0d6', fill2: '#d6334f', stroke: '#2a050c', size: 18, weight: 900, italic: false },
};

const glyphCache = new BoundedCache<HTMLCanvasElement>(512);

let probeCtx: CanvasRenderingContext2D | null = null;
function getProbe(): CanvasRenderingContext2D {
  if (!probeCtx) probeCtx = ctx2d(makeCanvas(4, 4));
  return probeCtx;
}

/** Render a string once into a canvas at 2x for crispness on DPR 2. */
function getGlyph(text: string, tier: DamageTier): HTMLCanvasElement {
  const key = `${tier}|${text}`;
  const hit = glyphCache.get(key);
  if (hit) return hit;
  const st = DAMAGE_TIERS[tier];
  const S = 2;
  const fontPx = st.size * S;
  const font = `${st.italic ? 'italic ' : ''}${st.weight} ${fontPx}px ${FONT_STACK}`;
  const probe = getProbe();
  probe.font = font;
  const w = Math.ceil(probe.measureText(text).width) + 10 * S;
  const h = Math.ceil(fontPx * 1.35) + 6 * S;
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cx = w / 2;
  const cy = h / 2;
  // hard drop shadow (offset, not blur) — reads as printed/engraved
  g.fillStyle = st.stroke;
  g.fillText(text, cx + 1.5 * S, cy + 2 * S);
  g.lineJoin = 'round';
  g.lineWidth = 3.2 * S;
  g.strokeStyle = st.stroke;
  g.strokeText(text, cx, cy);
  const grad = g.createLinearGradient(0, cy - fontPx * 0.5, 0, cy + fontPx * 0.5);
  grad.addColorStop(0, st.fill);
  grad.addColorStop(1, st.fill2);
  g.fillStyle = grad;
  g.fillText(text, cx, cy);
  // thin top highlight sliver
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(0, 0, w, cy - fontPx * 0.18);
  return glyphCache.set(key, c);
}

interface DmgNum {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  value: number;
  prefix: string;
  suffix: string;
  tier: DamageTier;
  scale: number;
  targetId: number; // -1 = no merge
  bump: number; // re-pop timer when merged
  /** cached glyph for (value, tier, prefix, suffix) — rebuilt only when value changes */
  glyph: HTMLCanvasElement | null;
  glyphValue: number;
}

export interface SpawnDamageOpts {
  tier?: DamageTier;
  scale?: number;
  targetId?: number; // pass enemy.id to merge rapid hits on same target
  prefix?: string; // '+', '-'
  suffix?: string; // ' HP', ' G'
}

export class DamageNumberPool {
  private readonly items: DmgNum[];
  private cursor = 0;
  mergeWindow = 0.16; // s — hits on same target within this window add up

  constructor(capacity = 96) {
    this.items = Array.from({ length: capacity }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, value: 0,
      prefix: '', suffix: '', tier: 'normal' as DamageTier, scale: 1, targetId: -1, bump: 0,
      glyph: null, glyphValue: NaN,
    }));
  }

  /** Numeric spawn (merges by targetId). */
  spawn(x: number, y: number, value: number, opts: SpawnDamageOpts = {}): void {
    const tier = opts.tier ?? 'normal';
    const tid = opts.targetId ?? -1;
    if (tid >= 0) {
      for (const d of this.items) {
        if (d.active && d.targetId === tid && d.tier === tier && d.maxLife - d.life < this.mergeWindow) {
          d.value += value;
          d.bump = 0.12;
          d.x = x;
          return;
        }
      }
    }
    const cap = Math.max(8, Math.min(this.items.length, renderQuality.damageNumberCap));
    if (this.cursor >= cap) this.cursor = 0;
    const d = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % cap; // overwrite oldest (hard cap)
    const crit = tier === 'crit' || tier === 'big';
    d.active = true;
    d.x = x;
    d.y = y;
    d.vx = (Math.random() - 0.5) * (crit ? 50 : 34);
    d.vy = crit ? -120 : -85;
    d.maxLife = crit ? 0.85 : 0.62;
    d.life = d.maxLife;
    d.value = value;
    d.prefix = opts.prefix ?? '';
    d.suffix = opts.suffix ?? '';
    d.tier = tier;
    d.scale = opts.scale ?? 1;
    d.targetId = tid;
    d.bump = 0;
    d.glyph = null;
  }

  /** Live numbers (for perf overlays). */
  get activeCount(): number {
    let n = 0;
    for (const d of this.items) if (d.active) n++;
    return n;
  }

  update(dt: number): void {
    for (const d of this.items) {
      if (!d.active) continue;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 210 * dt; // gravity -> small arc, numbers settle instead of floating away
      d.vx *= Math.exp(-3 * dt);
      if (d.bump > 0) d.bump = Math.max(0, d.bump - dt);
    }
  }

  /** World-space draw — call where renderer.ts calls drawDamageNumbers. */
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const d of this.items) {
      if (!d.active) continue;
      const age = d.maxLife - d.life;
      const tIn = Math.min(1, age / 0.14);
      // pop: 0 -> 1.35 overshoot -> 1 ; merged hits re-pop
      let s = ease.outBack(tIn, 3.2) * d.scale;
      if (d.bump > 0) s *= 1 + (d.bump / 0.12) * 0.28;
      const fadeT = d.life / d.maxLife;
      const alpha = fadeT < 0.35 ? fadeT / 0.35 : 1;
      // tail shrink in last 35%
      if (fadeT < 0.35) s *= 0.75 + 0.25 * (fadeT / 0.35);
      const rv = Math.round(d.value);
      if (!d.glyph || d.glyphValue !== rv) {
        d.glyph = getGlyph(`${d.prefix}${rv}${d.suffix}`, d.tier);
        d.glyphValue = rv;
      }
      const glyph = d.glyph;
      const w = (glyph.width / 2) * s;
      const h = (glyph.height / 2) * s;
      ctx.globalAlpha = alpha;
      if (d.tier === 'crit') {
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(-0.08);
        ctx.drawImage(glyph, -w / 2, -h / 2, w, h);
        ctx.restore();
      } else {
        ctx.drawImage(glyph, d.x - w / 2, d.y - h / 2, w, h);
      }
    }
    ctx.restore();
  }
}

/** Helper matching GameEngine.damageEnemy's existing `isBig = amount >= 45` rule. */
export function tierForDamage(amount: number, isCrit = false): DamageTier {
  if (isCrit) return 'crit';
  return amount >= 45 ? 'big' : 'normal';
}
