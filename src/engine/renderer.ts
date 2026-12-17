import type { CharacterDef, EnemyArchetypeDef, StageTheme } from '../types/game';

export interface PlayerRenderState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facingX: number; // 1 (right) or -1 (left)
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  invulnTimer: number;
  walkPhase: number;
  character: CharacterDef;
  sprite: HTMLImageElement | null;
  spriteLoaded: boolean;
}

export interface EnemyEntity {
  id: number;
  archetype: EnemyArchetypeDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  knockX: number;
  knockY: number;
  hitFlash: number;
  slowTimer: number;
  animPhase: number;
  facingX: number;
  shootTimer: number;
  telegraphTimer: number;
  telegraphMax: number;
  telegraphTargetX: number;
  telegraphTargetY: number;
  isFinalBoss: boolean;
  xpValue: number;
  goldValue: number;
  goldChance: number;
}

export interface OrbitalEntity {
  index: number;
  angle: number;
  distance: number;
  radius: number;
  x: number;
  y: number;
  color: string;
  accentColor: string;
}

export type PlayerProjectileKind =
  | 'star_bolt'
  | 'dragon_wave'
  | 'tidal_beam'
  | 'celestial_lance'
  | 'prism_boomerang';

export interface ProjectileEntity {
  id: number;
  kind: PlayerProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  length: number;
  damage: number;
  pierceLeft: number;
  life: number;
  maxLife: number;
  color: string;
  accentColor: string;
  hitSet: Set<number>;
  homingTargetId?: number;
  boomerangPhase?: 'out' | 'return';
  boomerangMaxOutTime?: number;
  boomerangElapsed?: number;
  boomerangSpeed?: number;
  spinAngle?: number;
  knockback: number;
  trail: Array<{ x: number; y: number }>;
}

export interface EnemyProjectileEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  color: string;
  coreColor: string;
}

export type EffectKind =
  | 'arc_slash'
  | 'tidal_crescent'
  | 'sanctuary_pulse'
  | 'lightning_bolt'
  | 'meteor_fall'
  | 'meteor_zone'
  | 'revive_nova'
  | 'chest_burst';

export interface EffectEntity {
  id: number;
  kind: EffectKind;
  x: number;
  y: number;
  angle: number;
  radius: number;
  arcSpan: number;
  life: number;
  maxLife: number;
  color: string;
  accentColor: string;
  // Lightning bolt jagged vertices
  points?: Array<{ x: number; y: number }>;
  // Meteor fall start/target & impact payload
  startX?: number;
  startY?: number;
  targetX?: number;
  targetY?: number;
  damage?: number;
  zoneRadius?: number;
  zoneDuration?: number;
  // Meteor zone tick timer
  tickTimer?: number;
}

export type PickupKind =
  | 'xp_small'
  | 'xp_mid'
  | 'xp_large'
  | 'gold'
  | 'heal'
  | 'magnet'
  | 'chest';

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  value: number;
  bobPhase: number;
  magnetized: boolean;
  life: number;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'star' | 'ring' | 'spark';
}

export interface DamageNumberEntity {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface VirtualJoystickState {
  active: boolean;
  originX: number;
  originY: number;
  currX: number;
  currY: number;
  maxRadius: number;
}

export interface SanctuaryAuraState {
  active: boolean;
  radius: number;
  pulsePhase: number;
  color: string;
  accent: string;
}

export interface RenderFrameState {
  width: number;
  height: number;
  time: number;
  cameraX: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  theme: StageTheme;
  player: PlayerRenderState;
  enemies: EnemyEntity[];
  orbitals: OrbitalEntity[];
  projectiles: ProjectileEntity[];
  enemyProjectiles: EnemyProjectileEntity[];
  effects: EffectEntity[];
  pickups: PickupEntity[];
  particles: ParticleEntity[];
  damageNumbers: DamageNumberEntity[];
  joystick: VirtualJoystickState;
  sanctuaryAura: SanctuaryAuraState;
  screenFlash: { color: string; alpha: number };
}

function hash2D(ix: number, iy: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  innerR: number,
  rotation: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = rotation + (i * Math.PI) / 4;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawBackground(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { width, height, cameraX, cameraY, theme, time } = state;

  // Base velvet fill
  ctx.fillStyle = theme.bgPrimary;
  ctx.fillRect(0, 0, width, height);

  // Subtle centered atmospheric radial glow
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.max(width, height) * 0.75;
  const bgGrad = ctx.createRadialGradient(cx, cy, 40, cx, cy, maxR);
  bgGrad.addColorStop(0, theme.bgSecondary);
  bgGrad.addColorStop(1, theme.bgPrimary);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const tileSize = 160;

  const worldLeft = cameraX - halfW - tileSize;
  const worldRight = cameraX + halfW + tileSize;
  const worldTop = cameraY - halfH - tileSize;
  const worldBottom = cameraY + halfH + tileSize;

  const startCol = Math.floor(worldLeft / tileSize);
  const endCol = Math.floor(worldRight / tileSize);
  const startRow = Math.floor(worldTop / tileSize);
  const endRow = Math.floor(worldBottom / tileSize);

  ctx.save();
  ctx.translate(halfW - cameraX, halfH - cameraY);

  const style = theme.tileStyle;

  // Draw tiled world patterns based on stage theme
  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      const tx = col * tileSize;
      const ty = row * tileSize;
      const h = hash2D(col, row);

      if (style === 'cathedral') {
        // Gothic stone flagstones + alternating rose-window filigree
        ctx.strokeStyle = theme.gridColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(tx + 2, ty + 2, tileSize - 4, tileSize - 4);

        // Inner corner filigree
        ctx.beginPath();
        ctx.moveTo(tx + 12, ty + 2);
        ctx.lineTo(tx + 2, ty + 12);
        ctx.moveTo(tx + tileSize - 12, ty + 2);
        ctx.lineTo(tx + tileSize - 2, ty + 12);
        ctx.stroke();

        if ((col + row) % 2 === 0) {
          const rcx = tx + tileSize * 0.5;
          const rcy = ty + tileSize * 0.5;
          ctx.strokeStyle = theme.accentGlow;
          ctx.globalAlpha = 0.14;
          ctx.beginPath();
          ctx.arc(rcx, rcy, 44, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(rcx, rcy, 22, 0, Math.PI * 2);
          ctx.stroke();
          // Diamond inlay
          ctx.beginPath();
          ctx.moveTo(rcx, rcy - 44);
          ctx.lineTo(rcx + 44, rcy);
          ctx.lineTo(rcx, rcy + 44);
          ctx.lineTo(rcx - 44, rcy);
          ctx.closePath();
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      } else if (style === 'circuit') {
        // Neon server traces & hexagonal data pads
        ctx.strokeStyle = theme.gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + tileSize, ty);
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx, ty + tileSize);
        ctx.stroke();

        ctx.strokeStyle = theme.accentGlow;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (h > 0.5) {
          ctx.moveTo(tx + 20, ty + tileSize * 0.5);
          ctx.lineTo(tx + 60, ty + tileSize * 0.5);
          ctx.lineTo(tx + 84, ty + tileSize * 0.25);
          ctx.lineTo(tx + tileSize - 20, ty + tileSize * 0.25);
        } else {
          ctx.moveTo(tx + tileSize * 0.5, ty + 20);
          ctx.lineTo(tx + tileSize * 0.5, ty + 70);
          ctx.lineTo(tx + tileSize * 0.75, ty + 95);
          ctx.lineTo(tx + tileSize * 0.75, ty + tileSize - 16);
        }
        ctx.stroke();

        // Pulsing node pad
        if (h > 0.65) {
          const pulse = 0.2 + 0.2 * Math.sin(time * 2.5 + h * 10);
          ctx.fillStyle = theme.accentGlow;
          ctx.globalAlpha = pulse;
          ctx.beginPath();
          ctx.arc(tx + tileSize * 0.5, ty + tileSize * 0.5, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else if (style === 'abyss') {
        // Bioluminescent currents & deep-sea ripple rings
        ctx.strokeStyle = theme.gridColor;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        const waveY = ty + tileSize * 0.5 + Math.sin(time * 1.1 + col * 0.9) * 10;
        ctx.moveTo(tx, waveY);
        ctx.quadraticCurveTo(tx + tileSize * 0.5, waveY - 18, tx + tileSize, waveY);
        ctx.stroke();

        if (h > 0.72) {
          const rx = tx + tileSize * (0.3 + h * 0.4);
          const ry = ty + tileSize * (0.3 + ((h * 7) % 0.4));
          const pulse = 0.14 + 0.1 * Math.sin(time * 1.8 + h * 12);
          ctx.strokeStyle = theme.accentGlow;
          ctx.globalAlpha = pulse;
          ctx.beginPath();
          ctx.arc(rx, ry, 28 + Math.sin(time + h * 5) * 4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (style === 'lunar') {
        // Silver observatory coordinate rings & craters
        ctx.strokeStyle = theme.gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx + tileSize * 0.5 - 8, ty + tileSize * 0.5);
        ctx.lineTo(tx + tileSize * 0.5 + 8, ty + tileSize * 0.5);
        ctx.moveTo(tx + tileSize * 0.5, ty + tileSize * 0.5 - 8);
        ctx.lineTo(tx + tileSize * 0.5, ty + tileSize * 0.5 + 8);
        ctx.stroke();

        if (h > 0.6) {
          const cr = 18 + (h - 0.6) * 65;
          ctx.strokeStyle = theme.gridColor;
          ctx.globalAlpha = 0.55;
          ctx.beginPath();
          ctx.arc(tx + tileSize * 0.5, ty + tileSize * 0.5, cr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = theme.accentGlow;
          ctx.globalAlpha = 0.14;
          ctx.beginPath();
          ctx.arc(tx + tileSize * 0.5, ty + tileSize * 0.5, cr + 10, 0.2, 2.2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (style === 'throne') {
        // Celestial marble diamond mosaic + constellation nodes
        const mx = tx + tileSize * 0.5;
        const my = ty + tileSize * 0.5;
        ctx.strokeStyle = theme.gridColor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mx, ty);
        ctx.lineTo(tx + tileSize, my);
        ctx.lineTo(mx, ty + tileSize);
        ctx.lineTo(tx, my);
        ctx.closePath();
        ctx.stroke();

        if (h > 0.55) {
          ctx.fillStyle = theme.accentGlow;
          ctx.globalAlpha = 0.22 + 0.15 * Math.sin(time * 2 + h * 15);
          drawFourPointStar(ctx, mx, my, 6, 2, time * 0.2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        // 'rift': Swirling astral nebula grid & arcane shards
        ctx.strokeStyle = theme.gridColor;
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        const bend = Math.sin(time * 0.9 + col * 0.6 + row * 0.4) * 14;
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + tileSize * 0.5, ty + bend, tx + tileSize, ty);
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx - bend, ty + tileSize * 0.5, tx, ty + tileSize);
        ctx.stroke();

        if (h > 0.7) {
          const sx = tx + tileSize * 0.5;
          const sy = ty + tileSize * 0.5;
          ctx.strokeStyle = theme.accentGlow;
          ctx.globalAlpha = 0.2;
          ctx.beginPath();
          ctx.arc(sx, sy, 32, time * 0.4 + h * 6, time * 0.4 + h * 6 + Math.PI * 1.2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  ctx.restore();

  // Parallax ambient floating motes / stars / bubbles in screen space
  const parallaxFactor = 0.35;
  const moteCell = 180;
  const pxOffset = cameraX * parallaxFactor;
  const pyOffset = cameraY * parallaxFactor;
  const pColStart = Math.floor((pxOffset - halfW) / moteCell) - 1;
  const pColEnd = Math.floor((pxOffset + halfW) / moteCell) + 1;
  const pRowStart = Math.floor((pyOffset - halfH) / moteCell) - 1;
  const pRowEnd = Math.floor((pyOffset + halfH) / moteCell) + 1;

  ctx.save();
  for (let r = pRowStart; r <= pRowEnd; r++) {
    for (let c = pColStart; c <= pColEnd; c++) {
      const h1 = hash2D(c * 13 + 7, r * 17 + 11);
      const h2 = hash2D(c * 29 + 3, r * 31 + 19);
      const driftX = style === 'abyss' ? Math.sin(time * 1.2 + h1 * 10) * 12 : Math.cos(time * 0.6 + h1 * 10) * 8;
      const driftY = style === 'abyss' ? -((time * 18 + h2 * moteCell) % moteCell) + moteCell * 0.5 : Math.sin(time * 0.7 + h2 * 10) * 8;
      const sx = c * moteCell + h1 * moteCell - pxOffset + halfW + driftX;
      const sy = r * moteCell + h2 * moteCell - pyOffset + halfH + driftY;

      if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

      const twinkle = 0.22 + 0.32 * (0.5 + 0.5 * Math.sin(time * (1.8 + h1 * 2) + h2 * 14));
      ctx.globalAlpha = twinkle;
      if (style === 'abyss') {
        ctx.strokeStyle = theme.accentGlow;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sx, sy, 2 + h1 * 3.5, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = h1 > 0.5 ? theme.accentGlow : '#f7dfa4';
        if (h2 > 0.7) {
          drawFourPointStar(ctx, sx, sy, 3.8 + h1 * 2, 1.1, time * 0.5 + h1 * 4);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, 1.4 + h1 * 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  ctx.restore();
}

function drawSanctuaryAura(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { sanctuaryAura, player, time } = state;
  if (!sanctuaryAura.active || sanctuaryAura.radius <= 0) return;

  const { x, y } = player;
  const r = sanctuaryAura.radius;
  const pulse = 0.96 + 0.04 * Math.sin(time * 3.6);

  ctx.save();
  ctx.translate(x, y);

  // Soft warm sanctuary fill
  const grad = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * pulse);
  grad.addColorStop(0, 'rgba(251, 191, 36, 0.03)');
  grad.addColorStop(0.7, 'rgba(245, 158, 11, 0.12)');
  grad.addColorStop(0.94, 'rgba(254, 243, 199, 0.26)');
  grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Outer rotating filigree ring
  ctx.rotate(time * 0.45);
  ctx.strokeStyle = sanctuaryAura.color;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = sanctuaryAura.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 8 sacred star points along rim
  ctx.fillStyle = sanctuaryAura.accent;
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const px = Math.cos(a) * r * 0.96;
    const py = Math.sin(a) * r * 0.96;
    drawFourPointStar(ctx, px, py, 6, 2, a);
    ctx.fill();
  }

  ctx.restore();
}

function drawGroundEffects(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { effects, time } = state;
  for (let i = 0; i < effects.length; i++) {
    const ef = effects[i];
    const progress = 1 - ef.life / ef.maxLife;

    if (ef.kind === 'meteor_zone') {
      const fade = Math.min(1, ef.life / 0.5, progress * 5 + 0.2);
      const r = ef.radius;
      ctx.save();
      ctx.translate(ef.x, ef.y);

      const grad = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r);
      grad.addColorStop(0, 'rgba(254, 240, 138, 0.36)');
      grad.addColorStop(0.55, 'rgba(245, 158, 11, 0.22)');
      grad.addColorStop(1, 'rgba(217, 119, 6, 0)');
      ctx.globalAlpha = fade;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = ef.accentColor;
      ctx.lineWidth = 2;
      ctx.globalAlpha = fade * (0.5 + 0.25 * Math.sin(time * 8 + ef.id));
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.stroke();

      // Fluttering golden butterfly silhouette embers
      ctx.fillStyle = '#fef08a';
      for (let b = 0; b < 3; b++) {
        const a = time * 2.4 + b * 2.1 + ef.id;
        const dist = r * (0.3 + 0.35 * Math.sin(time * 3 + b));
        const bx = Math.cos(a) * dist;
        const by = Math.sin(a) * dist;
        const wing = 4 + Math.abs(Math.sin(time * 12 + b)) * 3;
        ctx.beginPath();
        ctx.ellipse(bx - 2, by, wing, 2.5, -0.4, 0, Math.PI * 2);
        ctx.ellipse(bx + 2, by, wing, 2.5, 0.4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    } else if (ef.kind === 'sanctuary_pulse' || ef.kind === 'revive_nova' || ef.kind === 'chest_burst') {
      const r = ef.radius * (0.2 + 0.8 * progress);
      const alpha = Math.max(0, 1 - progress);
      ctx.save();
      ctx.translate(ef.x, ef.y);
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = ef.kind === 'revive_nova' ? 8 * alpha + 2 : 4 * alpha + 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = ef.accentColor;
      ctx.globalAlpha = alpha * 0.55;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawPickups(ctx: CanvasRenderingContext2D, state: RenderFrameState, viewBounds: ViewBounds): void {
  const { pickups, time } = state;

  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    if (
      p.x < viewBounds.minX ||
      p.x > viewBounds.maxX ||
      p.y < viewBounds.minY ||
      p.y > viewBounds.maxY
    ) {
      continue;
    }

    const bob = Math.sin(time * 4 + p.bobPhase) * 3;
    const px = p.x;
    const py = p.y + bob;

    ctx.save();
    ctx.translate(px, py);

    if (p.kind === 'xp_small' || p.kind === 'xp_mid' || p.kind === 'xp_large') {
      const mainColor =
        p.kind === 'xp_small' ? '#38bdf8' : p.kind === 'xp_mid' ? '#34d399' : '#fbbf24';
      const coreColor =
        p.kind === 'xp_small' ? '#e0f2fe' : p.kind === 'xp_mid' ? '#d1fae5' : '#fef9c3';
      const sz = p.kind === 'xp_small' ? 6.5 : p.kind === 'xp_mid' ? 8.5 : 11;

      // Soft glow
      ctx.fillStyle = mainColor;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.arc(0, 0, sz * 1.45, 0, Math.PI * 2);
      ctx.fill();

      // Faceted diamond crystal
      ctx.globalAlpha = 1;
      ctx.fillStyle = mainColor;
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.72, 0);
      ctx.lineTo(0, sz);
      ctx.lineTo(-sz * 0.72, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.moveTo(0, -sz * 0.55);
      ctx.lineTo(sz * 0.35, 0);
      ctx.lineTo(0, sz * 0.55);
      ctx.lineTo(-sz * 0.35, 0);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'gold') {
      const pulse = 0.85 + 0.15 * Math.sin(time * 6 + p.bobPhase);
      ctx.fillStyle = 'rgba(247, 223, 164, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 11 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#dfc07b';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#92400e';
      drawFourPointStar(ctx, 0, 0, 4.2, 1.5, 0);
      ctx.fill();
    } else if (p.kind === 'heal') {
      // Glowing rose-gold Starfruit
      ctx.fillStyle = 'rgba(251, 113, 133, 0.3)';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fb7185';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const r = k % 2 === 0 ? 10.5 : 5;
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const sx = Math.cos(a) * r;
        const sy = Math.sin(a) * r;
        if (k === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny cross highlight
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1.2, -4.2, 2.4, 8.4);
      ctx.fillRect(-4.2, -1.2, 8.4, 2.4);
    } else if (p.kind === 'magnet') {
      // Pulsing Magnet Nova orb
      const ringR = 13 + ((time * 18) % 10);
      ctx.strokeStyle = '#38bdf8';
      ctx.globalAlpha = Math.max(0, 1 - (ringR - 13) / 10) * 0.7;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 1;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 12);
      g.addColorStop(0, '#f0f9ff');
      g.addColorStop(0.5, '#a78bfa');
      g.addColorStop(1, '#2563eb');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
      ctx.fill();

      // Stylized U-magnet arc
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, -1, 4.8, 0, Math.PI, false);
      ctx.stroke();
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(-6, -5, 2.5, 4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(3.5, -5, 2.5, 4);
    } else if (p.kind === 'chest') {
      // Ornate Golden Treasure Chest
      const glowPulse = 0.8 + 0.2 * Math.sin(time * 5);
      const cg = ctx.createRadialGradient(0, 0, 4, 0, 0, 34 * glowPulse);
      cg.addColorStop(0, 'rgba(254, 240, 138, 0.75)');
      cg.addColorStop(0.5, 'rgba(223, 192, 123, 0.3)');
      cg.addColorStop(1, 'rgba(223, 192, 123, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, 34 * glowPulse, 0, Math.PI * 2);
      ctx.fill();

      // Chest body
      ctx.fillStyle = '#581c87';
      ctx.strokeStyle = '#f7dfa4';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-15, -11, 30, 22, 4);
      ctx.fill();
      ctx.stroke();

      // Lid seam & filigree clasp
      ctx.fillStyle = '#dfc07b';
      ctx.fillRect(-15, -2, 30, 3.5);
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(-3.5, -5, 7, 9);

      // Orbiting sparkles
      ctx.fillStyle = '#fef08a';
      drawFourPointStar(ctx, 16, -13, 5, 1.5, time * 2);
      ctx.fill();
      drawFourPointStar(ctx, -16, -9, 3.5, 1.2, -time * 2.5);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawEnemy(ctx: CanvasRenderingContext2D, enemy: EnemyEntity, time: number): void {
  const { x, y, radius, archetype, hitFlash, slowTimer, animPhase, facingX } = enemy;
  const wobble = Math.sin(time * 6 + animPhase);
  const shape = archetype.shape;
  const mainCol = hitFlash > 0 ? '#ffffff' : archetype.color;
  const coreCol = hitFlash > 0 ? '#fff7ed' : archetype.coreColor;

  ctx.save();
  ctx.translate(x, y);

  // Ground shadow
  ctx.fillStyle = 'rgba(7, 4, 15, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.78, radius * 0.85, radius * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boss / Mini-boss arcane aura ring
  if (archetype.isBoss || archetype.isMiniBoss) {
    ctx.save();
    ctx.rotate(time * (archetype.isBoss ? 0.7 : 1.1));
    ctx.strokeStyle = archetype.isBoss ? '#f43f5e' : '#fbbf24';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = archetype.isBoss ? 2.5 : 1.8;
    ctx.setLineDash([10, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Telegraph indicator for ranged enemies/bosses
  if (enemy.telegraphTimer > 0 && enemy.telegraphMax > 0) {
    const tProg = 1 - enemy.telegraphTimer / enemy.telegraphMax;
    ctx.save();
    ctx.strokeStyle = '#fb7185';
    ctx.globalAlpha = 0.35 + 0.55 * tProg;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius * (1.8 - 0.6 * tProg), 0, Math.PI * 2);
    ctx.stroke();

    // Aiming sightline toward player snapshot
    const dx = enemy.telegraphTargetX - x;
    const dy = enemy.telegraphTargetY - y;
    const dist = Math.hypot(dx, dy) || 1;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo((dx / dist) * Math.min(dist, 240), (dy / dist) * Math.min(dist, 240));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Sanctuary slow tint ring
  if (slowTimer > 0) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 4, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Flip according to facing direction
  ctx.save();
  ctx.scale(facingX < 0 ? -1 : 1, 1);

  if (shape === 'diamond') {
    // Rotating floating crystalline glitch wisp
    const bob = wobble * 2.5;
    ctx.translate(0, bob);
    ctx.rotate(Math.sin(time * 2.5 + animPhase) * 0.25);
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 1.15);
    ctx.lineTo(radius * 0.85, 0);
    ctx.lineTo(0, radius * 1.15);
    ctx.lineTo(-radius * 0.85, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'bat') {
    // Flapping shadow bat
    const flap = Math.sin(time * 13 + animPhase) * 0.45;
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.3;

    // Left & right wings
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.rotate(flap);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(radius * 0.7, -radius * 0.9, radius * 1.35, -radius * 0.2);
      ctx.quadraticCurveTo(radius * 0.85, radius * 0.2, radius * 0.5, radius * 0.45);
      ctx.quadraticCurveTo(radius * 0.2, radius * 0.15, 0, radius * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Body + glowing eyes
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(-radius * 0.18, -1, 2.1, 0, Math.PI * 2);
    ctx.arc(radius * 0.18, -1, 2.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'slime') {
    // Squishing gelatinous syntax slime
    const sx = 1 + wobble * 0.12;
    const sy = 1 - wobble * 0.12;
    ctx.scale(sx, sy);
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-radius, radius * 0.45);
    ctx.quadraticCurveTo(-radius * 1.05, -radius * 0.9, 0, -radius * 0.95);
    ctx.quadraticCurveTo(radius * 1.05, -radius * 0.9, radius, radius * 0.45);
    ctx.quadraticCurveTo(0, radius * 0.75, -radius, radius * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bright eyes
    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(-radius * 0.28, -radius * 0.1, 2.6, 0, Math.PI * 2);
    ctx.arc(radius * 0.28, -radius * 0.1, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'knight') {
    // Armored clockwork knight with cog halo & glowing visor
    ctx.save();
    ctx.rotate(time * 2 + animPhase);
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -radius);
    ctx.lineTo(radius * 0.85, -radius * 0.35);
    ctx.lineTo(radius * 0.65, radius * 0.9);
    ctx.lineTo(0, radius * 1.1);
    ctx.lineTo(-radius * 0.65, radius * 0.9);
    ctx.lineTo(-radius * 0.85, -radius * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Visor slit
    ctx.fillStyle = coreCol;
    ctx.fillRect(-radius * 0.48, -radius * 0.25, radius * 0.96, radius * 0.26);
  } else if (shape === 'drone') {
    // Hexagonal neon drone with spinning ring
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + time * 1.4;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.42, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'jelly') {
    // Bioluminescent jellyfish bell + undulating tentacles
    const bob = wobble * 3;
    ctx.translate(0, bob);

    // Tentacles
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.8;
    for (let t = -1; t <= 1; t++) {
      const tx = t * radius * 0.4;
      ctx.beginPath();
      ctx.moveTo(tx, radius * 0.15);
      ctx.quadraticCurveTo(
        tx + Math.sin(time * 7 + t + animPhase) * 6,
        radius * 0.75,
        tx + Math.cos(time * 6 + t) * 4,
        radius * 1.25
      );
      ctx.stroke();
    }

    // Dome
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.92, Math.PI, 0);
    ctx.quadraticCurveTo(radius * 0.92, radius * 0.35, 0, radius * 0.25);
    ctx.quadraticCurveTo(-radius * 0.92, radius * 0.35, -radius * 0.92, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = coreCol;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(0, -radius * 0.25, radius * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (shape === 'seraph') {
    // Multi-winged void seraph
    const wingSpan = radius * (1.35 + wobble * 0.15);
    ctx.fillStyle = coreCol;
    ctx.globalAlpha = 0.85;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.2);
      ctx.lineTo(dir * wingSpan, -radius * 0.85);
      ctx.lineTo(dir * radius * 0.95, radius * 0.15);
      ctx.lineTo(dir * wingSpan * 0.8, radius * 0.65);
      ctx.lineTo(0, radius * 0.3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Core diamond & halo
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.95);
    ctx.lineTo(radius * 0.55, 0);
    ctx.lineTo(0, radius * 0.95);
    ctx.lineTo(-radius * 0.55, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (shape === 'golem') {
    // Heavy lunar stone sentinel with orbiting shoulder plates
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing core fissure
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.45, -radius * 0.15);
    ctx.lineTo(0, radius * 0.25);
    ctx.lineTo(radius * 0.45, -radius * 0.15);
    ctx.stroke();
  } else {
    // 'boss': Grand celestial sovereign entity
    const pulse = 1 + 0.05 * Math.sin(time * 5);
    ctx.scale(pulse, pulse);

    // Sweeping celestial wings / fins
    ctx.fillStyle = coreCol;
    ctx.globalAlpha = 0.72;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.25);
      ctx.lineTo(dir * radius * 1.48, -radius * 0.95);
      ctx.lineTo(dir * radius * 1.15, 0);
      ctx.lineTo(dir * radius * 1.38, radius * 0.75);
      ctx.lineTo(0, radius * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Armored sovereign body
    ctx.fillStyle = mainCol;
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 === 0 ? radius * 1.05 : radius * 0.72;
      const a = -Math.PI / 2 + (k * Math.PI) / 4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Radiant inner eye/core
    ctx.fillStyle = '#fef9c3';
    drawFourPointStar(ctx, 0, 0, radius * 0.52, radius * 0.2, time * 1.5);
    ctx.fill();

    // Floating crown crest
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(-radius * 0.42, -radius * 0.95);
    ctx.lineTo(-radius * 0.2, -radius * 1.32);
    ctx.lineTo(0, -radius * 1.08);
    ctx.lineTo(radius * 0.2, -radius * 1.32);
    ctx.lineTo(radius * 0.42, -radius * 0.95);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore(); // undo facing flip

  // Miniature HP bar for bosses, mini-bosses, or damaged tougher mobs
  if (archetype.isBoss || archetype.isMiniBoss || (enemy.hp < enemy.maxHp && enemy.maxHp >= 90)) {
    const bw = archetype.isBoss ? radius * 2.1 : radius * 1.65;
    const bh = archetype.isBoss ? 6 : 4;
    const bx = -bw * 0.5;
    const by = radius + 8;
    const ratio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));

    ctx.fillStyle = 'rgba(15, 10, 28, 0.85)';
    ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = archetype.isBoss ? '#f43f5e' : archetype.isMiniBoss ? '#fbbf24' : '#fb7185';
    ctx.fillRect(bx, by, bw * ratio, bh);
  }

  ctx.restore();
}

function drawPlayer(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { player, time } = state;
  const { x, y, vx, vy, facingX, hp, maxHp, hitFlashTimer, invulnTimer, walkPhase, character, sprite, spriteLoaded } = player;
  const moving = Math.hypot(vx, vy) > 8;

  ctx.save();
  ctx.translate(x, y);

  // Soft glowing celestial ground shadow
  const shadowGrad = ctx.createRadialGradient(0, 22, 4, 0, 22, 34);
  shadowGrad.addColorStop(0, character.palette.glow);
  shadowGrad.addColorStop(0.55, 'rgba(15, 10, 28, 0.55)');
  shadowGrad.addColorStop(1, 'rgba(15, 10, 28, 0)');
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 22, 32, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Invulnerability celestial shield shimmer
  if (invulnTimer > 0) {
    ctx.save();
    ctx.strokeStyle = '#f7dfa4';
    ctx.globalAlpha = 0.45 + 0.35 * Math.sin(time * 24);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Smooth walk bobbing, squash/stretch & slight directional tilt
  const bobY = moving ? -Math.abs(Math.sin(walkPhase)) * 6 : Math.sin(time * 3) * 2;
  const squashX = moving ? 1 + Math.cos(walkPhase * 2) * 0.04 : 1;
  const squashY = moving ? 1 - Math.cos(walkPhase * 2) * 0.04 : 1;
  const tilt = moving ? Math.sin(walkPhase) * 0.075 : 0;

  ctx.save();
  ctx.translate(0, bobY);
  ctx.rotate(tilt);
  ctx.scale(facingX * squashX, squashY);

  if (invulnTimer > 0 && Math.floor(time * 20) % 2 === 0 && hitFlashTimer <= 0) {
    ctx.globalAlpha = 0.65;
  }

  if (spriteLoaded && sprite && sprite.naturalWidth > 0 && sprite.naturalHeight > 0) {
    const targetH = 72;
    const aspect = sprite.naturalWidth / sprite.naturalHeight;
    const drawW = targetH * aspect;
    const drawH = targetH;
    ctx.drawImage(sprite, -drawW * 0.5, -drawH * 0.54, drawW, drawH);

    // Subtle crisp white hit-flash bloom
    if (hitFlashTimer > 0) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255, 235, 240, 0.72)';
      ctx.beginPath();
      ctx.arc(0, -2, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
  } else {
    // Stylized celestial chibi fallback avatar
    ctx.fillStyle = hitFlashTimer > 0 ? '#ffffff' : character.palette.primary;
    ctx.strokeStyle = '#f7dfa4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -4, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cloak triangle
    ctx.fillStyle = character.palette.secondary;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(15, 22);
    ctx.lineTo(-15, 22);
    ctx.closePath();
    ctx.fill();

    // Floating tiara star
    ctx.fillStyle = '#f7dfa4';
    drawFourPointStar(ctx, 0, -26, 7, 2.2, time * 1.4);
    ctx.fill();
  }

  ctx.restore();

  // Crisp miniature HP bar directly beneath character
  const barW = 46;
  const barH = 5;
  const bx = -barW * 0.5;
  const by = 32;
  const hpRatio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));

  ctx.fillStyle = 'rgba(15, 10, 28, 0.88)';
  ctx.strokeStyle = 'rgba(223, 192, 123, 0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx - 1, by - 1, barW + 2, barH + 2, 3);
  ctx.fill();
  ctx.stroke();

  const hpCol = hpRatio > 0.5 ? '#6ee7b7' : hpRatio > 0.25 ? '#fbbf24' : '#f43f5e';
  ctx.fillStyle = hitFlashTimer > 0 ? '#ffffff' : hpCol;
  ctx.beginPath();
  ctx.roundRect(bx, by, barW * hpRatio, barH, 2);
  ctx.fill();

  ctx.restore();
}

function drawOrbitals(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { orbitals, time } = state;
  for (let i = 0; i < orbitals.length; i++) {
    const o = orbitals[i];
    ctx.save();
    ctx.translate(o.x, o.y);

    // Outer luminous star halo
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, o.radius * 1.9);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.35, o.color);
    grad.addColorStop(0.7, o.accentColor);
    grad.addColorStop(1, 'rgba(79, 172, 254, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, o.radius * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Spinning 4-point celestial star
    ctx.fillStyle = '#ffffff';
    drawFourPointStar(ctx, 0, 0, o.radius * 1.15, o.radius * 0.35, time * 5 + o.index);
    ctx.fill();

    ctx.strokeStyle = o.accentColor;
    ctx.lineWidth = 1.5;
    drawFourPointStar(ctx, 0, 0, o.radius * 0.85, o.radius * 0.25, -time * 3.5 + o.index);
    ctx.stroke();

    ctx.restore();
  }
}

function drawProjectiles(ctx: CanvasRenderingContext2D, state: RenderFrameState, viewBounds: ViewBounds): void {
  const { projectiles, enemyProjectiles, time } = state;

  for (let i = 0; i < projectiles.length; i++) {
    const p = projectiles[i];
    if (
      p.x < viewBounds.minX - 80 ||
      p.x > viewBounds.maxX + 80 ||
      p.y < viewBounds.minY - 80 ||
      p.y > viewBounds.maxY + 80
    ) {
      continue;
    }

    // Draw luminous trail if present
    if (p.trail.length > 1) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let t = 1; t < p.trail.length; t++) {
        const a = p.trail[t - 1];
        const b = p.trail[t];
        const frac = t / p.trail.length;
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = frac * 0.45;
        ctx.lineWidth = Math.max(1.5, p.radius * frac * 0.85);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, p.y);

    if (p.kind === 'star_bolt') {
      ctx.rotate(p.angle);
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, p.radius * 1.8);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.45, p.color);
      grad.addColorStop(1, 'rgba(251, 114, 153, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      drawFourPointStar(ctx, 0, 0, p.radius * 1.15, p.radius * 0.35, time * 10);
      ctx.fill();
    } else if (p.kind === 'dragon_wave') {
      // Piercing silver-white & ice-blue draconic breath wave crest
      ctx.rotate(p.angle);
      const wR = p.radius * 1.45;
      ctx.strokeStyle = p.accentColor;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(-wR * 0.4, 0, wR, -0.85, 0.85);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(-wR * 0.4, 0, wR, -0.78, 0.78);
      ctx.stroke();
    } else if (p.kind === 'tidal_beam') {
      // Piercing abyssal hydro beam slicing through lines of enemies
      ctx.rotate(p.angle);
      const len = p.length;
      const g = ctx.createLinearGradient(-len * 0.6, 0, len * 0.5, 0);
      g.addColorStop(0, 'rgba(56, 189, 248, 0)');
      g.addColorStop(0.35, p.color);
      g.addColorStop(0.85, p.accentColor);
      g.addColorStop(1, '#ffffff');

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(len * 0.55, 0);
      ctx.lineTo(-len * 0.55, -p.radius * 0.75);
      ctx.lineTo(-len * 0.4, 0);
      ctx.lineTo(-len * 0.55, p.radius * 0.75);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-len * 0.45, 0);
      ctx.lineTo(len * 0.52, 0);
      ctx.stroke();
    } else if (p.kind === 'celestial_lance') {
      // Sleek high-speed golden celestial spear
      ctx.rotate(p.angle);
      const len = p.length;
      // Halo streak
      ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 0, len * 0.62, p.radius * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();

      // Golden spear body
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(len * 0.6, 0);
      ctx.lineTo(len * 0.1, -p.radius * 0.62);
      ctx.lineTo(-len * 0.55, 0);
      ctx.lineTo(len * 0.1, p.radius * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'prism_boomerang') {
      // Spinning crystalline 4-blade star-chakram
      ctx.rotate(p.spinAngle ?? time * 14);
      const r = p.radius;

      // Prismatic aura
      ctx.strokeStyle = p.accentColor;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 1;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      drawFourPointStar(ctx, 0, 0, r * 1.25, r * 0.38, 0);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // Enemy projectiles (vivid crimson/magenta orbs with bright core)
  for (let i = 0; i < enemyProjectiles.length; i++) {
    const ep = enemyProjectiles[i];
    if (
      ep.x < viewBounds.minX ||
      ep.x > viewBounds.maxX ||
      ep.y < viewBounds.minY ||
      ep.y > viewBounds.maxY
    ) {
      continue;
    }

    ctx.save();
    ctx.translate(ep.x, ep.y);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, ep.radius * 1.8);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.4, ep.coreColor);
    g.addColorStop(0.8, ep.color);
    g.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, ep.radius * 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, ep.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawForegroundEffects(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { effects } = state;

  for (let i = 0; i < effects.length; i++) {
    const ef = effects[i];
    const progress = 1 - ef.life / ef.maxLife;
    const alpha = Math.max(0, 1 - progress);

    if (ef.kind === 'arc_slash' || ef.kind === 'tidal_crescent') {
      const sweepOffset = (progress - 0.5) * 0.55;
      const startA = ef.angle - ef.arcSpan * 0.5 + sweepOffset;
      const endA = ef.angle + ef.arcSpan * 0.5 + sweepOffset;
      const r = ef.radius * (0.85 + 0.22 * progress);

      ctx.save();
      ctx.translate(ef.x, ef.y);

      // Outer glowing crescent fill
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = ef.kind === 'tidal_crescent' ? 28 : 22;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, startA, endA);
      ctx.stroke();

      // Inner razor edge
      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = ef.accentColor;
      ctx.lineWidth = ef.kind === 'tidal_crescent' ? 10 : 7;
      ctx.beginPath();
      ctx.arc(0, 0, r, startA, endA);
      ctx.stroke();

      // Bright white leading glint
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 3, startA + 0.1, endA - 0.1);
      ctx.stroke();

      ctx.restore();
    } else if (ef.kind === 'lightning_bolt' && ef.points && ef.points.length > 1) {
      ctx.save();

      // Impact shock ring on ground
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = ef.accentColor;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, ef.radius * (0.35 + 0.65 * progress), 0, Math.PI * 2);
      ctx.stroke();

      // Outer violet lightning glow
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = 11 * alpha + 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = alpha * 0.65;
      ctx.beginPath();
      ctx.moveTo(ef.points[0].x, ef.points[0].y);
      for (let k = 1; k < ef.points.length; k++) {
        ctx.lineTo(ef.points[k].x, ef.points[k].y);
      }
      ctx.stroke();

      // Core white-gold lightning filament
      ctx.strokeStyle = '#fef9c3';
      ctx.lineWidth = 3.5 * alpha + 1;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.moveTo(ef.points[0].x, ef.points[0].y);
      for (let k = 1; k < ef.points.length; k++) {
        ctx.lineTo(ef.points[k].x, ef.points[k].y);
      }
      ctx.stroke();

      // Bright impact core
      const ig = ctx.createRadialGradient(ef.x, ef.y, 2, ef.x, ef.y, ef.radius * 0.7);
      ig.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
      ig.addColorStop(0.5, 'rgba(167, 139, 250, 0.45)');
      ig.addColorStop(1, 'rgba(167, 139, 250, 0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = ig;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, ef.radius * 0.7, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    } else if (
      ef.kind === 'meteor_fall' &&
      ef.startX !== undefined &&
      ef.startY !== undefined &&
      ef.targetX !== undefined &&
      ef.targetY !== undefined
    ) {
      const t = Math.min(1, progress);
      const cx = ef.startX + (ef.targetX - ef.startX) * t;
      const cy = ef.startY + (ef.targetY - ef.startY) * t;
      const tailT = Math.max(0, t - 0.25);
      const tx = ef.startX + (ef.targetX - ef.startX) * tailT;
      const ty = ef.startY + (ef.targetY - ef.startY) * tailT;

      ctx.save();
      // Target ground telegraph circle
      ctx.strokeStyle = ef.color;
      ctx.globalAlpha = 0.35 + 0.45 * t;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ef.targetX, ef.targetY, (ef.zoneRadius ?? 64) * (1 - 0.2 * t), 0, Math.PI * 2);
      ctx.stroke();

      // Golden comet streak
      const sg = ctx.createLinearGradient(tx, ty, cx, cy);
      sg.addColorStop(0, 'rgba(245, 158, 11, 0)');
      sg.addColorStop(1, '#fef08a');
      ctx.strokeStyle = sg;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(cx, cy);
      ctx.stroke();

      // Butterfly comet head
      ctx.translate(cx, cy);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(-7, -3, 10, 5.5, -0.5, 0, Math.PI * 2);
      ctx.ellipse(7, -3, 10, 5.5, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { particles } = state;
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pt.shape === 'ring') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1.8 - alpha * 0.8), 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.shape === 'star') {
      ctx.fillStyle = pt.color;
      drawFourPointStar(ctx, pt.x, pt.y, pt.size * 1.3, pt.size * 0.4, pt.life * 6);
      ctx.fill();
    } else if (pt.shape === 'spark') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1.2, pt.size * 0.45);
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.04, pt.y - pt.vy * 0.04);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * alpha + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawDamageNumbers(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { damageNumbers } = state;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < damageNumbers.length; i++) {
    const dn = damageNumbers[i];
    const alpha = Math.min(1, (dn.life / dn.maxLife) * 1.6);
    const fontSize = Math.round(14 * dn.scale);
    ctx.font = `700 ${fontSize}px 'Plus Jakarta Sans', system-ui, sans-serif`;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15, 10, 28, 0.85)';
    ctx.strokeText(dn.text, dn.x, dn.y);
    ctx.fillStyle = dn.color;
    ctx.fillText(dn.text, dn.x, dn.y);
  }
  ctx.restore();
}

function drawOffscreenIndicators(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { width, height, cameraX, cameraY, pickups, enemies, time } = state;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const padX = 42;
  const padY = 66;

  const drawPointer = (
    worldX: number,
    worldY: number,
    color: string,
    bgColor: string,
    iconType: 'chest' | 'boss'
  ): void => {
    const sx = worldX - cameraX + halfW;
    const sy = worldY - cameraY + halfH;
    if (sx > 24 && sx < width - 24 && sy > 24 && sy < height - 24) return;

    const dx = sx - halfW;
    const dy = sy - halfH;
    const angle = Math.atan2(dy, dx);

    const maxX = halfW - padX;
    const maxY = halfH - padY;
    const scaleX = Math.abs(dx) > 0.001 ? maxX / Math.abs(dx) : 9999;
    const scaleY = Math.abs(dy) > 0.001 ? maxY / Math.abs(dy) : 9999;
    const scale = Math.min(scaleX, scaleY);

    const ix = halfW + dx * scale;
    const iy = halfH + dy * scale;
    const pulse = 1 + 0.1 * Math.sin(time * 7);

    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(pulse, pulse);

    // Arrowhead pointing outward
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(10, -8);
    ctx.lineTo(10, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Badge circle
    ctx.fillStyle = bgColor;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (iconType === 'chest') {
      ctx.fillStyle = '#f7dfa4';
      ctx.fillRect(-6, -4, 12, 8);
      ctx.fillStyle = '#581c87';
      ctx.fillRect(-6, -1, 12, 2);
    } else {
      // Crown symbol for boss
      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.moveTo(-6, 4);
      ctx.lineTo(-7, -4);
      ctx.lineTo(-2, 0);
      ctx.lineTo(0, -5);
      ctx.lineTo(2, 0);
      ctx.lineTo(7, -4);
      ctx.lineTo(6, 4);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  };

  for (let i = 0; i < pickups.length; i++) {
    if (pickups[i].kind === 'chest') {
      drawPointer(pickups[i].x, pickups[i].y, '#f7dfa4', 'rgba(88, 28, 135, 0.9)', 'chest');
    }
  }

  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.archetype.isBoss || e.archetype.isMiniBoss) {
      drawPointer(
        e.x,
        e.y,
        e.archetype.isBoss ? '#f43f5e' : '#fbbf24',
        'rgba(24, 16, 45, 0.92)',
        'boss'
      );
    }
  }
}

function drawVirtualJoystick(ctx: CanvasRenderingContext2D, joystick: VirtualJoystickState): void {
  if (!joystick.active) return;

  const dx = joystick.currX - joystick.originX;
  const dy = joystick.currY - joystick.originY;
  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, joystick.maxRadius);
  const ratio = dist > 0.001 ? clampedDist / dist : 0;
  const knobX = joystick.originX + dx * ratio;
  const knobY = joystick.originY + dy * ratio;

  ctx.save();
  // Outer translucent celestial gold/violet ring
  ctx.fillStyle = 'rgba(24, 16, 45, 0.34)';
  ctx.strokeStyle = 'rgba(223, 192, 123, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(joystick.originX, joystick.originY, joystick.maxRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner filigree dashed ring
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.38)';
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(joystick.originX, joystick.originY, joystick.maxRadius * 0.64, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Knob thumb orb
  const kg = ctx.createRadialGradient(knobX, knobY, 3, knobX, knobY, 22);
  kg.addColorStop(0, 'rgba(247, 223, 164, 0.9)');
  kg.addColorStop(0.6, 'rgba(167, 139, 250, 0.65)');
  kg.addColorStop(1, 'rgba(167, 139, 250, 0.15)');
  ctx.fillStyle = kg;
  ctx.strokeStyle = 'rgba(247, 223, 164, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(knobX, knobY, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

interface ViewBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function renderGameFrame(ctx: CanvasRenderingContext2D, state: RenderFrameState): void {
  const { width, height, cameraX, cameraY, shakeX, shakeY, enemies, time, screenFlash } = state;

  // 1. Background (infinite world tiles + parallax motes)
  drawBackground(ctx, state);

  // Camera world transform
  const camX = cameraX + shakeX;
  const camY = cameraY + shakeY;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const cullMargin = 96;
  const viewBounds: ViewBounds = {
    minX: camX - halfW - cullMargin,
    maxX: camX + halfW + cullMargin,
    minY: camY - halfH - cullMargin,
    maxY: camY + halfH + cullMargin,
  };

  ctx.save();
  ctx.translate(halfW - camX, halfH - camY);

  // 2. Ground effects (Sanctuary Aura, Meteor Burning Zones, Shockwave Rings)
  drawSanctuaryAura(ctx, state);
  drawGroundEffects(ctx, state);

  // 3. Pickups (XP gems, gold, starfruit, magnet, treasure chests)
  drawPickups(ctx, state, viewBounds);

  // 4. Enemies (offscreen culled, bosses drawn last for crisp visibility)
  let hasBosses = false;
  for (let i = 0; i < enemies.length; i++) {
    const e = enemies[i];
    if (e.archetype.isBoss || e.archetype.isMiniBoss) {
      hasBosses = true;
      continue;
    }
    if (
      e.x < viewBounds.minX ||
      e.x > viewBounds.maxX ||
      e.y < viewBounds.minY ||
      e.y > viewBounds.maxY
    ) {
      continue;
    }
    drawEnemy(ctx, e, time);
  }
  if (hasBosses) {
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.archetype.isBoss && !e.archetype.isMiniBoss) continue;
      if (
        e.x < viewBounds.minX - 60 ||
        e.x > viewBounds.maxX + 60 ||
        e.y < viewBounds.minY - 60 ||
        e.y > viewBounds.maxY + 60
      ) {
        continue;
      }
      drawEnemy(ctx, e, time);
    }
  }

  // 5. Player sprite & miniature HP bar
  drawPlayer(ctx, state);

  // 6. Orbitals, Projectiles & Foreground VFX
  drawOrbitals(ctx, state);
  drawProjectiles(ctx, state, viewBounds);
  drawForegroundEffects(ctx, state);

  // 7. Particles & Damage Numbers
  drawParticles(ctx, state);
  drawDamageNumbers(ctx, state);

  ctx.restore();

  // 8. Screen-space edge vignette & flash
  if (screenFlash.alpha > 0.005) {
    ctx.save();
    ctx.globalAlpha = screenFlash.alpha;
    ctx.fillStyle = screenFlash.color;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 9. Offscreen Treasure Chest & Boss arrows
  drawOffscreenIndicators(ctx, state);

  // 10. Virtual Joystick (when dragging with mouse/touch)
  drawVirtualJoystick(ctx, state.joystick);
}
