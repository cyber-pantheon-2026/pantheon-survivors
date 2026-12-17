import { ENEMY_ARCHETYPES } from '../data/stages';
import { computeTalentBonuses, type ComputedTalentBonuses } from '../data/talents';
import { PASSIVES, PASSIVE_LIST, WEAPONS, WEAPON_LIST } from '../data/weapons';
import { soundEngine } from '../systems/soundEngine';
import type {
  ActivePassiveSlot,
  ActiveWeaponSlot,
  CharacterDef,
  EnemyArchetypeId,
  HudSnapshot,
  LocalizedText,
  PassiveId,
  RunResult,
  SaveData,
  StageDef,
  StageWave,
  UpgradeChoice,
  WeaponDef,
  WeaponId,
} from '../types/game';
import {
  renderGameFrame,
  type DamageNumberEntity,
  type EffectEntity,
  type EnemyEntity,
  type EnemyProjectileEntity,
  type OrbitalEntity,
  type ParticleEntity,
  type PickupEntity,
  type PickupKind,
  type ProjectileEntity,
  type VirtualJoystickState,
} from './renderer';

export interface GameEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelUpChoices: (choices: UpgradeChoice[]) => void;
  onRunEnd: (result: RunResult) => void;
}

interface EffectiveStats {
  maxHp: number;
  moveSpeed: number;
  mightMul: number;
  armor: number;
  cooldownMul: number;
  areaMul: number;
  pickupRadius: number;
  hpRegen: number;
  goldGainMul: number;
  xpGainMul: number;
  projectileBonus: number;
}

const MAX_WEAPONS = 6;
const MAX_PASSIVES = 6;
const MAX_ENEMIES = 220;
const MAX_PARTICLES = 300;
const MAX_DAMAGE_NUMBERS = 80;
const MAX_PICKUPS = 420;
const HUD_INTERVAL_SEC = 1 / 12;

const ENDLESS_BOSS_CYCLE: EnemyArchetypeId[] = [
  'miniboss_warden',
  'boss_bellkeeper',
  'boss_sentinel',
  'boss_leviathan',
  'boss_eclipse',
  'boss_sovereign',
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function xpRequiredForLevel(level: number): number {
  const n = Math.max(0, level - 1);
  return Math.round(12 + n * 9 + Math.pow(n, 1.35) * 3.5);
}

export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly character: CharacterDef;
  private readonly stage: StageDef;
  private readonly save: SaveData;
  private readonly callbacks: GameEngineCallbacks;
  private readonly talentBonuses: ComputedTalentBonuses;

  // Viewport
  private width = 1280;
  private height = 720;
  private dpr = 1;

  // Lifecycle & timing
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private simTime = 0;
  private elapsedSec = 0;
  private hudTimer = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private userPaused = false;
  private awaitingUpgrade = false;
  private ended = false;
  private destroyed = false;

  // Player state
  private playerX = 0;
  private playerY = 0;
  private playerVx = 0;
  private playerVy = 0;
  private readonly playerRadius = 18;
  private facingX = 1;
  private walkPhase = 0;
  private hp = 100;
  private maxHp = 100;
  private hitFlashTimer = 0;
  private invulnTimer = 0;
  private regenCarry = 0;
  private xp = 0;
  private xpToNext = xpRequiredForLevel(1);
  private level = 1;
  private pendingDrafts = 0;
  private kills = 0;
  private goldCollected = 0;
  private milestoneBonus = 0;
  private revivesLeft = 0;

  // Character sprite
  private playerSprite: HTMLImageElement | null = null;
  private playerSpriteLoaded = false;

  // Build state
  private weapons: ActiveWeaponSlot[] = [];
  private passives: ActivePassiveSlot[] = [];
  private weaponCooldowns: Map<WeaponId, number> = new Map();
  private orbitalAngle = 0;
  private orbitalHitCooldowns: Map<number, number> = new Map();
  private sanctuaryTickTimer = 0;

  // Camera & Juice
  private cameraX = 0;
  private cameraY = 0;
  private shakeMagnitude = 0;
  private shakeX = 0;
  private shakeY = 0;
  private screenFlash = { color: '#f43f5e', alpha: 0 };
  private bannerText: LocalizedText | null = null;
  private bannerTimer = 0;

  // World entities
  private nextEntityId = 1;
  private enemies: EnemyEntity[] = [];
  private orbitals: OrbitalEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private enemyProjectiles: EnemyProjectileEntity[] = [];
  private effects: EffectEntity[] = [];
  private pickups: PickupEntity[] = [];
  private particles: ParticleEntity[] = [];
  private damageNumbers: DamageNumberEntity[] = [];

  // Wave & Boss progression
  private spawnTimer = 0.4;
  private triggeredBossIndices: Set<number> = new Set();
  private finalBossSpawned = false;
  private finalBossDefeated = false;
  private lastEndlessMinute = 0;
  private nextEndlessExtraBossSec = 840;
  private endlessExtraBossIndex = 0;

  // Input state
  private keysDown: Set<string> = new Set();
  private activePointerId: number | null = null;
  private joystick: VirtualJoystickState = {
    active: false,
    originX: 0,
    originY: 0,
    currX: 0,
    currY: 0,
    maxRadius: 56,
  };

  // Bound event listeners
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleBlurBound: () => void;
  private readonly handlePointerDownBound: (e: PointerEvent) => void;
  private readonly handlePointerMoveBound: (e: PointerEvent) => void;
  private readonly handlePointerUpBound: (e: PointerEvent) => void;

  constructor(
    canvas: HTMLCanvasElement,
    character: CharacterDef,
    stage: StageDef,
    save: SaveData,
    callbacks: GameEngineCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D rendering context for Pantheon Survivors');
    }
    this.ctx = context;
    this.character = character;
    this.stage = stage;
    this.save = save;
    this.callbacks = callbacks;

    this.talentBonuses = computeTalentBonuses(save.talents);
    this.revivesLeft = this.talentBonuses.revivals;

    // Starting weapon at Lv 1
    this.weapons = [{ id: character.startingWeapon, level: 1 }];
    this.weaponCooldowns.set(character.startingWeapon, 0.25);

    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    this.hp = stats.maxHp;

    // Preload character chibi sprite
    this.preloadCharacterSprite();

    // Initial sizing
    const rect = canvas.getBoundingClientRect();
    this.resize(
      Math.max(320, Math.round(rect.width || window.innerWidth)),
      Math.max(240, Math.round(rect.height || window.innerHeight))
    );

    // Bind input handlers
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleBlurBound = this.clearInputs.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);

    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    document.addEventListener('visibilitychange', this.handleBlurBound);
    canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    window.addEventListener('pointercancel', this.handlePointerUpBound);

    // Prevent default browser touch gestures on canvas
    canvas.style.touchAction = 'none';
  }

  private preloadCharacterSprite(): void {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      this.playerSpriteLoaded = true;
    };
    img.onerror = () => {
      this.playerSpriteLoaded = false;
    };
    img.src = `${import.meta.env.BASE_URL}${this.character.sprites.chibi}`;
    this.playerSprite = img;
  }

  public start(): void {
    if (this.destroyed || this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    this.emitHud();
    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    document.removeEventListener('visibilitychange', this.handleBlurBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('pointercancel', this.handlePointerUpBound);
  }

  public setPaused(paused: boolean): void {
    this.userPaused = paused;
    if (paused) {
      this.clearInputs();
    } else {
      this.lastFrameMs = performance.now();
    }
  }

  public isPaused(): boolean {
    return this.userPaused || this.awaitingUpgrade;
  }

  public resize(width: number, height: number): void {
    this.width = Math.max(320, Math.floor(width));
    this.height = Math.max(240, Math.floor(height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public abandonRun(): void {
    if (this.ended) return;
    this.finishRun(false);
  }

  public applyUpgradeChoice(choice: UpgradeChoice): void {
    if (this.ended) return;

    const prevMaxHp = this.maxHp;

    if (choice.kind === 'weapon_new' && choice.weaponId) {
      if (this.weapons.length < MAX_WEAPONS && !this.weapons.some((w) => w.id === choice.weaponId)) {
        this.weapons.push({ id: choice.weaponId, level: 1 });
        this.weaponCooldowns.set(choice.weaponId, 0.15);
      }
    } else if (choice.kind === 'weapon_upgrade' && choice.weaponId) {
      const slot = this.weapons.find((w) => w.id === choice.weaponId);
      const def = WEAPONS[choice.weaponId];
      if (slot && def && slot.level < def.maxLevel) {
        slot.level += 1;
        this.weaponCooldowns.set(choice.weaponId, Math.min(this.weaponCooldowns.get(choice.weaponId) ?? 0.2, 0.2));
      }
    } else if (choice.kind === 'passive_new' && choice.passiveId) {
      if (this.passives.length < MAX_PASSIVES && !this.passives.some((p) => p.id === choice.passiveId)) {
        this.passives.push({ id: choice.passiveId, level: 1 });
      }
    } else if (choice.kind === 'passive_upgrade' && choice.passiveId) {
      const slot = this.passives.find((p) => p.id === choice.passiveId);
      const def = PASSIVES[choice.passiveId];
      if (slot && def && slot.level < def.maxLevel) {
        slot.level += 1;
      }
    } else if (choice.kind === 'consumable_heal') {
      const healAmt = Math.round(this.maxHp * 0.4);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.spawnDamageNumber(this.playerX, this.playerY - 26, `+${healAmt} HP`, '#6ee7b7', 1.15);
    } else if (choice.kind === 'consumable_gold') {
      const bonus = Math.round(100 * this.computeStats().goldGainMul);
      this.goldCollected += bonus;
      this.spawnDamageNumber(this.playerX, this.playerY - 26, `+${bonus} G`, '#f7dfa4', 1.15);
      soundEngine.playGold();
    }

    // Recompute maxHp and grant newly added max HP delta immediately
    const stats = this.computeStats();
    this.maxHp = stats.maxHp;
    if (this.maxHp > prevMaxHp) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp));
    }

    // Check if another queued level-up/chest draft is waiting
    if (this.pendingDrafts > 0) {
      this.pendingDrafts -= 1;
      this.triggerUpgradeDraft();
    } else {
      this.awaitingUpgrade = false;
      this.lastFrameMs = performance.now();
    }

    this.emitHud();
  }

  // ==================== INPUT HANDLING ====================

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      // Avoid hijacking inputs if user is typing in an input element
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (code.startsWith('Arrow')) {
        e.preventDefault();
      }
      soundEngine.unlock();
      this.keysDown.add(code);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keysDown.delete(e.code);
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.userPaused || this.awaitingUpgrade || this.ended) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    soundEngine.unlock();

    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    this.activePointerId = e.pointerId;
    this.joystick.active = true;
    this.joystick.originX = x;
    this.joystick.originY = y;
    this.joystick.currX = x;
    this.joystick.currY = y;
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.joystick.active || e.pointerId !== this.activePointerId) return;
    const rect = this.canvas.getBoundingClientRect();
    this.joystick.currX = e.clientX - rect.left;
    this.joystick.currY = e.clientY - rect.top;
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerId !== this.activePointerId) return;
    this.activePointerId = null;
    this.joystick.active = false;
  }

  private clearInputs(): void {
    this.keysDown.clear();
    this.activePointerId = null;
    this.joystick.active = false;
  }

  // ==================== STATS & DRAFTING ====================

  private computeStats(): EffectiveStats {
    const base = this.character.stats;
    let passiveMight = 0;
    let passiveCooldownRed = 0;
    let passiveMoveSpeed = 0;
    let passivePickupMul = 0;
    let passiveMaxHpMul = 0;
    let passiveHpRegen = 0;
    let passiveGoldGain = 0;
    let passiveXpGain = 0;

    for (const slot of this.passives) {
      const def = PASSIVES[slot.id];
      if (!def) continue;
      const b = def.bonusPerLevel;
      const lv = slot.level;
      if (b.might) passiveMight += b.might * lv;
      if (b.cooldownRed) passiveCooldownRed += b.cooldownRed * lv;
      if (b.moveSpeed) passiveMoveSpeed += b.moveSpeed * lv;
      if (b.pickupMul) passivePickupMul += b.pickupMul * lv;
      if (b.maxHpMul) passiveMaxHpMul += b.maxHpMul * lv;
      if (b.hpRegen) passiveHpRegen += b.hpRegen * lv;
      if (b.goldGain) passiveGoldGain += b.goldGain * lv;
      if (b.xpGain) passiveXpGain += b.xpGain * lv;
    }

    const totalCooldownRed = clamp(this.talentBonuses.cooldownRed + passiveCooldownRed, 0, 0.65);

    return {
      maxHp: Math.round((base.maxHp + this.talentBonuses.maxHp) * (1 + passiveMaxHpMul)),
      moveSpeed: base.moveSpeed * (1 + this.talentBonuses.moveSpeedMul + passiveMoveSpeed),
      mightMul: base.might + this.talentBonuses.mightMul + passiveMight,
      armor: base.armor + this.talentBonuses.armor,
      cooldownMul: Math.max(0.3, base.cooldownMul * (1 - totalCooldownRed)),
      areaMul: base.areaMul,
      pickupRadius: base.pickupRadius * (1 + this.talentBonuses.magnetMul + passivePickupMul),
      hpRegen: base.hpRegen + passiveHpRegen,
      goldGainMul: 1 + this.talentBonuses.goldGainMul + passiveGoldGain,
      xpGainMul: 1 + passiveXpGain,
      projectileBonus: base.projectileBonus,
    };
  }

  private triggerUpgradeDraft(): void {
    this.awaitingUpgrade = true;
    this.clearInputs();
    const choices = this.generateUpgradeChoices();
    this.callbacks.onLevelUpChoices(choices);
    this.emitHud();
  }

  private generateUpgradeChoices(): UpgradeChoice[] {
    interface WeightedCandidate {
      choice: UpgradeChoice;
      weight: number;
      isWeapon: boolean;
    }

    const candidates: WeightedCandidate[] = [];

    // 1. Owned weapons that can be upgraded
    for (const slot of this.weapons) {
      const def = WEAPONS[slot.id];
      if (!def || slot.level >= def.maxLevel) continue;
      const nextLv = slot.level + 1;
      const nextSpec = def.levels[nextLv - 1];
      candidates.push({
        weight: 3.2,
        isWeapon: true,
        choice: {
          id: `w_up_${def.id}_${nextLv}`,
          kind: 'weapon_upgrade',
          weaponId: def.id,
          nextLevel: nextLv,
          title: def.name,
          description: nextSpec.description,
          badge: {
            'zh-TW': `武器 Lv.${slot.level} → Lv.${nextLv}`,
            en: `Weapon Lv.${slot.level} → Lv.${nextLv}`,
            ja: `武器 Lv.${slot.level} → Lv.${nextLv}`,
          },
          icon: def.icon,
          accentColor: def.color,
        },
      });
    }

    // 2. Unowned weapons if slots remain
    if (this.weapons.length < MAX_WEAPONS) {
      for (const def of WEAPON_LIST) {
        if (this.weapons.some((w) => w.id === def.id)) continue;
        candidates.push({
          weight: 2.0,
          isWeapon: true,
          choice: {
            id: `w_new_${def.id}`,
            kind: 'weapon_new',
            weaponId: def.id,
            nextLevel: 1,
            title: def.name,
            description: def.summary,
            badge: {
              'zh-TW': '新武器 NEW',
              en: 'NEW WEAPON',
              ja: '新武器 NEW',
            },
            icon: def.icon,
            accentColor: def.color,
          },
        });
      }
    }

    // 3. Owned passives that can be upgraded
    for (const slot of this.passives) {
      const def = PASSIVES[slot.id];
      if (!def || slot.level >= def.maxLevel) continue;
      const nextLv = slot.level + 1;
      candidates.push({
        weight: 2.6,
        isWeapon: false,
        choice: {
          id: `p_up_${def.id}_${nextLv}`,
          kind: 'passive_upgrade',
          passiveId: def.id,
          nextLevel: nextLv,
          title: def.name,
          description: def.description,
          badge: {
            'zh-TW': `被動 Lv.${slot.level} → Lv.${nextLv}`,
            en: `Passive Lv.${slot.level} → Lv.${nextLv}`,
            ja: `パッシブ Lv.${slot.level} → Lv.${nextLv}`,
          },
          icon: def.icon,
          accentColor: def.color,
        },
      });
    }

    // 4. Unowned passives if slots remain
    if (this.passives.length < MAX_PASSIVES) {
      for (const def of PASSIVE_LIST) {
        if (this.passives.some((p) => p.id === def.id)) continue;
        candidates.push({
          weight: 1.7,
          isWeapon: false,
          choice: {
            id: `p_new_${def.id}`,
            kind: 'passive_new',
            passiveId: def.id,
            nextLevel: 1,
            title: def.name,
            description: def.description,
            badge: {
              'zh-TW': '新被動 NEW',
              en: 'NEW PASSIVE',
              ja: '新パッシブ NEW',
            },
            icon: def.icon,
            accentColor: def.color,
          },
        });
      }
    }

    const picked: UpgradeChoice[] = [];
    const pool = [...candidates];

    // Guarantee at least 1 weapon option if any weapon candidate exists
    const weaponPool = pool.filter((c) => c.isWeapon);
    if (weaponPool.length > 0) {
      const chosen = this.weightedPick(weaponPool);
      picked.push(chosen.choice);
      const idx = pool.indexOf(chosen);
      if (idx >= 0) pool.splice(idx, 1);
    }

    while (picked.length < 3 && pool.length > 0) {
      const chosen = this.weightedPick(pool);
      picked.push(chosen.choice);
      const idx = pool.indexOf(chosen);
      if (idx >= 0) pool.splice(idx, 1);
    }

    // Fill fallback consumables if build is maxed out
    const fallbacks: UpgradeChoice[] = [
      {
        id: 'consumable_heal_40',
        kind: 'consumable_heal',
        title: {
          'zh-TW': '星界聖果回復',
          en: 'Celestial Starfruit Heal',
          ja: '星界の星果実回復',
        },
        description: {
          'zh-TW': '立即回復 40% 最大生命值，穩固星界戰線。',
          en: 'Immediately restores 40% of your Max HP.',
          ja: '最大HPの40%を即時回復する。',
        },
        badge: {
          'zh-TW': '消耗補給',
          en: 'SUPPLY',
          ja: '補給',
        },
        icon: '✦',
        accentColor: '#6ee7b7',
      },
      {
        id: 'consumable_gold_100',
        kind: 'consumable_gold',
        title: {
          'zh-TW': '皇室星金錢袋',
          en: 'Royal Gold Pouch',
          ja: '王室の金貨袋',
        },
        description: {
          'zh-TW': '立即獲得 +100 基礎金幣（受天賦與魔導書加成）。',
          en: 'Grants +100 base Gold (scaled by your Gold Gain bonuses).',
          ja: '基本ゴールド +100 を即時獲得（獲得倍率適用）。',
        },
        badge: {
          'zh-TW': '財富補給',
          en: 'TREASURE',
          ja: '財宝',
        },
        icon: '🪙',
        accentColor: '#f7dfa4',
      },
    ];

    for (const fb of fallbacks) {
      if (picked.length >= 3) break;
      picked.push(fb);
    }

    return picked;
  }

  private weightedPick<T extends { weight: number }>(items: T[]): T {
    let total = 0;
    for (const it of items) total += it.weight;
    let r = Math.random() * total;
    for (const it of items) {
      r -= it.weight;
      if (r <= 0) return it;
    }
    return items[items.length - 1];
  }

  // ==================== MAIN LOOP ====================

  private readonly loop = (nowMs: number): void => {
    if (this.destroyed) return;

    const rawDt = (nowMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = nowMs;

    // FPS tracking
    if (rawDt > 0 && rawDt < 0.5) {
      this.fpsAccum += rawDt;
      this.fpsSamples += 1;
      if (this.fpsAccum >= 0.5) {
        this.currentFps = Math.round(this.fpsSamples / this.fpsAccum);
        this.fpsAccum = 0;
        this.fpsSamples = 0;
      }
    }

    const dt = Math.min(0.05, Math.max(0, rawDt));

    if (!this.userPaused && !this.awaitingUpgrade && !this.ended) {
      this.step(dt);
    }

    this.render();
    this.rafId = requestAnimationFrame(this.loop);
  };

  private step(dt: number): void {
    this.simTime += dt;
    this.elapsedSec += dt;

    const stats = this.computeStats();
    this.maxHp = stats.maxHp;

    // Timers
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
      }
    }
    if (this.screenFlash.alpha > 0) {
      this.screenFlash.alpha = Math.max(0, this.screenFlash.alpha - dt * 2.2);
    }

    // Camera shake decay
    if (this.shakeMagnitude > 0.1) {
      this.shakeMagnitude *= Math.pow(0.002, dt);
      const ang = Math.random() * Math.PI * 2;
      this.shakeX = Math.cos(ang) * this.shakeMagnitude;
      this.shakeY = Math.sin(ang) * this.shakeMagnitude;
    } else {
      this.shakeMagnitude = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // Passive HP regen
    if (stats.hpRegen > 0 && this.hp < this.maxHp && this.hp > 0) {
      this.regenCarry += stats.hpRegen * dt;
      if (this.regenCarry >= 1) {
        const whole = Math.floor(this.regenCarry);
        this.regenCarry -= whole;
        this.hp = Math.min(this.maxHp, this.hp + whole);
      }
    }

    // 1. Move player
    this.updatePlayerMovement(dt, stats);

    // 2. Smooth camera follow
    const camLerp = 1 - Math.exp(-10 * dt);
    this.cameraX += (this.playerX - this.cameraX) * camLerp;
    this.cameraY += (this.playerY - this.cameraY) * camLerp;

    // 3. Endless milestone bonus & wave/boss spawning
    this.updateWavesAndBosses(dt);

    // 4. Weapons & Orbitals & Aura
    this.updateWeapons(dt, stats);

    // 5. Projectiles & Effects
    this.updateProjectiles(dt);
    this.updateEffects(dt);

    // 6. Enemies & Enemy Projectiles
    this.updateEnemies(dt, stats);
    this.updateEnemyProjectiles(dt, stats);

    // 7. Pickups (magnet & collection)
    this.updatePickups(dt, stats);

    // 8. Particles & Damage Numbers
    this.updateParticles(dt);
    this.updateDamageNumbers(dt);

    // 9. Stage clear safeguard (if duration reached & final boss already cleared)
    if (!this.stage.isEndless && this.finalBossDefeated && !this.ended) {
      this.finishRun(true);
      return;
    }

    // 10. Throttled HUD updates (~12Hz)
    this.hudTimer += dt;
    if (this.hudTimer >= HUD_INTERVAL_SEC) {
      this.hudTimer = 0;
      this.emitHud();
    }
  }

  private updatePlayerMovement(dt: number, stats: EffectiveStats): void {
    let ix = 0;
    let iy = 0;

    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) iy -= 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) iy += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) ix -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) ix += 1;

    if (ix === 0 && iy === 0 && this.joystick.active) {
      const dx = this.joystick.currX - this.joystick.originX;
      const dy = this.joystick.currY - this.joystick.originY;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        const mag = Math.min(1, dist / this.joystick.maxRadius);
        ix = (dx / dist) * mag;
        iy = (dy / dist) * mag;
      }
    } else if (ix !== 0 || iy !== 0) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
    }

    this.playerVx = ix * stats.moveSpeed;
    this.playerVy = iy * stats.moveSpeed;
    this.playerX += this.playerVx * dt;
    this.playerY += this.playerVy * dt;

    if (Math.abs(this.playerVx) > 4) {
      this.facingX = this.playerVx > 0 ? 1 : -1;
    }

    const speed = Math.hypot(this.playerVx, this.playerVy);
    if (speed > 10) {
      this.walkPhase += dt * (9.5 + (speed / 200) * 3);
    }
  }

  // ==================== WAVES, BOSSES & ENDLESS ====================

  private updateWavesAndBosses(dt: number): void {
    // Endless minute milestones (+60 * minute Gold)
    if (this.stage.isEndless) {
      const currentMinute = Math.floor(this.elapsedSec / 60);
      if (currentMinute > this.lastEndlessMinute) {
        this.lastEndlessMinute = currentMinute;
        const reward = 60 * currentMinute;
        this.milestoneBonus += reward;
        soundEngine.playGold();
        this.spawnDamageNumber(this.playerX, this.playerY - 40, `+${reward} G`, '#f7dfa4', 1.25);
        this.showBanner(
          {
            'zh-TW': `星界裂隙存活 ${currentMinute} 分鐘！里程碑賞金 +${reward} 金幣`,
            en: `Survived ${currentMinute} min in Astral Rift! Milestone Bonus +${reward} Gold`,
            ja: `星界裂隙 ${currentMinute} 分生存！マイルストーン報酬 +${reward} G`,
          },
          3.4
        );
      }
    }

    // Check scheduled stage boss spawns
    for (let i = 0; i < this.stage.bossSpawns.length; i++) {
      if (this.triggeredBossIndices.has(i)) continue;
      const bs = this.stage.bossSpawns[i];
      if (this.elapsedSec >= bs.timeSec) {
        this.triggeredBossIndices.add(i);
        const endlessBoost = this.stage.isEndless ? 1 + Math.floor(this.elapsedSec / 120) * 0.25 : 1;
        this.spawnEnemy(bs.enemyId, endlessBoost, 1 + (endlessBoost - 1) * 0.15, bs.isFinalBoss);
        if (bs.isFinalBoss) {
          this.finalBossSpawned = true;
        }
        const arch = ENEMY_ARCHETYPES[bs.enemyId];
        soundEngine.playBossWarning();
        this.addCameraShake(9);
        this.showBanner(
          bs.isFinalBoss
            ? {
                'zh-TW': `⚠ 最終頭目降臨：${arch.name['zh-TW']}！`,
                en: `⚠ FINAL BOSS APPROACHES: ${arch.name.en}!`,
                ja: `⚠ 最終ボス襲来：${arch.name.ja}！`,
              }
            : {
                'zh-TW': `⚠ 強敵警告：${arch.name['zh-TW']} 現身！`,
                en: `⚠ WARNING: ${arch.name.en} has appeared!`,
                ja: `⚠ 強敵警報：${arch.name.ja} が出現！`,
              },
          4.2
        );
        this.emitHud();
      }
    }

    // Infinite cycling bosses in Endless beyond 720s
    if (this.stage.isEndless && this.elapsedSec >= this.nextEndlessExtraBossSec) {
      const bossId = ENDLESS_BOSS_CYCLE[this.endlessExtraBossIndex % ENDLESS_BOSS_CYCLE.length];
      this.endlessExtraBossIndex += 1;
      this.nextEndlessExtraBossSec += 120;
      const minutes = this.elapsedSec / 60;
      const hpMul = 1.6 + (minutes - 10) * 0.35;
      const spdMul = Math.min(1.75, 1.15 + (minutes - 10) * 0.03);
      this.spawnEnemy(bossId, hpMul, spdMul, false);
      const arch = ENEMY_ARCHETYPES[bossId];
      soundEngine.playBossWarning();
      this.addCameraShake(9);
      this.showBanner(
        {
          'zh-TW': `⚠ 無盡裂隙強敵：${arch.name['zh-TW']} 降臨！`,
          en: `⚠ ENDLESS RIFT BOSS: ${arch.name.en}!`,
          ja: `⚠ 無限裂隙ボス：${arch.name.ja} 降臨！`,
        },
        4.0
      );
      this.emitHud();
    }

    // Regular wave spawning
    const wave = this.getActiveWave();
    if (!wave) return;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      let interval = wave.spawnInterval;
      let batch = wave.batchSize;
      let hpScale = wave.hpScale;
      let speedScale = wave.speedScale;

      if (this.stage.isEndless && this.elapsedSec > 240) {
        const extraMins = (this.elapsedSec - 240) / 60;
        hpScale *= 1 + extraMins * 0.28;
        speedScale = Math.min(1.85, speedScale + extraMins * 0.03);
        batch = Math.min(18, Math.round(batch + extraMins * 0.9));
        interval = Math.max(0.32, interval - extraMins * 0.02);
      }

      this.spawnTimer = interval;

      const availableSlots = MAX_ENEMIES - this.enemies.length;
      const toSpawn = Math.min(batch, availableSlots);
      for (let i = 0; i < toSpawn; i++) {
        const enemyId = wave.enemies[Math.floor(Math.random() * wave.enemies.length)];
        this.spawnEnemy(enemyId, hpScale, speedScale, false);
      }
    }
  }

  private getActiveWave(): StageWave | null {
    const waves = this.stage.waves;
    if (waves.length === 0) return null;
    for (let i = waves.length - 1; i >= 0; i--) {
      if (this.elapsedSec >= waves[i].startSec && this.elapsedSec < waves[i].endSec) {
        return waves[i];
      }
    }
    return waves[waves.length - 1];
  }

  private spawnEnemy(
    archetypeId: EnemyArchetypeId,
    hpScale: number,
    speedScale: number,
    isFinalBoss: boolean
  ): void {
    const arch = ENEMY_ARCHETYPES[archetypeId];
    if (!arch) return;

    // Spawn smoothly just outside the camera viewport
    const halfW = this.width * 0.5;
    const halfH = this.height * 0.5;
    const margin = arch.isBoss ? 110 : 68;
    const side = Math.floor(Math.random() * 4);
    let sx = this.cameraX;
    let sy = this.cameraY;

    if (side === 0) {
      // Top
      sx += (Math.random() * 2 - 1) * (halfW + margin);
      sy -= halfH + margin;
    } else if (side === 1) {
      // Right
      sx += halfW + margin;
      sy += (Math.random() * 2 - 1) * (halfH + margin);
    } else if (side === 2) {
      // Bottom
      sx += (Math.random() * 2 - 1) * (halfW + margin);
      sy += halfH + margin;
    } else {
      // Left
      sx -= halfW + margin;
      sy += (Math.random() * 2 - 1) * (halfH + margin);
    }

    const maxHp = Math.round(arch.hp * hpScale);
    const enemy: EnemyEntity = {
      id: this.nextEntityId++,
      archetype: arch,
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      radius: arch.radius,
      hp: maxHp,
      maxHp,
      speed: arch.speed * speedScale,
      damage: Math.round(arch.damage * (1 + (hpScale - 1) * 0.25)),
      knockX: 0,
      knockY: 0,
      hitFlash: 0,
      slowTimer: 0,
      animPhase: Math.random() * Math.PI * 2,
      facingX: sx < this.playerX ? 1 : -1,
      shootTimer: arch.firesProjectiles ? (arch.projectileCooldown ?? 3.2) * (0.6 + Math.random() * 0.5) : 999,
      telegraphTimer: 0,
      telegraphMax: 0.55,
      telegraphTargetX: this.playerX,
      telegraphTargetY: this.playerY,
      isFinalBoss,
      xpValue: arch.xpValue,
      goldValue: arch.goldValue,
      goldChance: arch.goldChance,
    };

    this.enemies.push(enemy);
  }

  // ==================== WEAPONS ====================

  private updateWeapons(dt: number, stats: EffectiveStats): void {
    // Decay orbital per-enemy contact cooldowns
    for (const [eid, rem] of this.orbitalHitCooldowns) {
      if (rem <= dt) this.orbitalHitCooldowns.delete(eid);
      else this.orbitalHitCooldowns.set(eid, rem - dt);
    }

    let hasOrbit = false;
    let hasSanctuary = false;

    for (const slot of this.weapons) {
      const def = WEAPONS[slot.id];
      if (!def) continue;
      const spec = def.levels[Math.min(def.levels.length - 1, slot.level - 1)];

      if (def.id === 'twin_star_orbit') {
        hasOrbit = true;
        this.updateTwinStarOrbitals(dt, def, spec, slot.level, stats);
      } else if (def.id === 'saintess_sanctuary') {
        hasSanctuary = true;
        this.updateSaintessSanctuaryAura(dt, spec, stats);
      }

      const cd = (this.weaponCooldowns.get(slot.id) ?? 0) - dt;
      if (cd <= 0) {
        this.fireWeapon(def, spec, stats);
        this.weaponCooldowns.set(slot.id, Math.max(0.18, spec.cooldown * stats.cooldownMul));
      } else {
        this.weaponCooldowns.set(slot.id, cd);
      }
    }

    if (!hasOrbit && this.orbitals.length > 0) {
      this.orbitals.length = 0;
    }
    if (!hasSanctuary) {
      this.sanctuaryTickTimer = 0;
    }
  }

  private updateTwinStarOrbitals(
    dt: number,
    def: WeaponDef,
    spec: WeaponDef['levels'][number],
    level: number,
    stats: EffectiveStats
  ): void {
    const count = Math.max(2, spec.count + stats.projectileBonus);
    const orbitDist = 66 * spec.area * stats.areaMul;
    const orbRadius = 11 * (0.9 + spec.area * 0.14);
    const angularSpeed = 2.65 + level * 0.28;
    this.orbitalAngle += angularSpeed * dt;

    const paletteCycle = [def.color, def.accentColor, '#FBBF24'];

    if (this.orbitals.length !== count) {
      this.orbitals = [];
      for (let i = 0; i < count; i++) {
        this.orbitals.push({
          index: i,
          angle: 0,
          distance: orbitDist,
          radius: orbRadius,
          x: this.playerX,
          y: this.playerY,
          color: paletteCycle[i % paletteCycle.length],
          accentColor: paletteCycle[(i + 1) % paletteCycle.length],
        });
      }
    }

    const orbDamage = Math.round(spec.damage * 0.72 * stats.mightMul);
    for (let i = 0; i < this.orbitals.length; i++) {
      const o = this.orbitals[i];
      o.distance = orbitDist;
      o.radius = orbRadius;
      o.angle = this.orbitalAngle + (i * Math.PI * 2) / count;
      o.x = this.playerX + Math.cos(o.angle) * orbitDist;
      o.y = this.playerY + Math.sin(o.angle) * orbitDist;

      // Hit check against enemies
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (this.orbitalHitCooldowns.has(e.id)) continue;
        const dx = e.x - o.x;
        const dy = e.y - o.y;
        const hitR = o.radius + e.radius;
        if (dx * dx + dy * dy <= hitR * hitR) {
          this.orbitalHitCooldowns.set(e.id, 0.3);
          const dist = Math.hypot(dx, dy) || 1;
          this.damageEnemy(e, orbDamage, (dx / dist) * 110, (dy / dist) * 110, o.color);
          this.spawnParticles(o.x, o.y, o.color, 3, 'star');
        }
      }
    }
  }

  private updateSaintessSanctuaryAura(
    dt: number,
    spec: WeaponDef['levels'][number],
    stats: EffectiveStats
  ): void {
    const auraR = 112 * spec.area * stats.areaMul;
    const auraR2 = auraR * auraR;

    // Continuous slow on enemies inside aura
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      if (dx * dx + dy * dy <= auraR2 + e.radius * e.radius) {
        e.slowTimer = Math.max(e.slowTimer, 0.45);
      }
    }

    // Periodic tick damage
    this.sanctuaryTickTimer -= dt;
    if (this.sanctuaryTickTimer <= 0) {
      this.sanctuaryTickTimer = 0.38;
      const tickDmg = Math.max(1, Math.round(spec.damage * 0.62 * stats.mightMul));
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const hitR = auraR + e.radius;
        if (dx * dx + dy * dy <= hitR * hitR) {
          this.damageEnemy(e, tickDmg, 0, 0, '#fbbf24');
        }
      }
    }
  }

  private fireWeapon(
    def: WeaponDef,
    spec: WeaponDef['levels'][number],
    stats: EffectiveStats
  ): void {
    const dmg = Math.max(1, Math.round(spec.damage * stats.mightMul));
    const count = Math.max(1, spec.count + stats.projectileBonus);
    const areaScale = spec.area * stats.areaMul;

    soundEngine.playAttack(def.kind);

    if (def.kind === 'orbital_and_bolt') {
      // Homing twin star bolts aimed at nearest enemies
      const boltCount = Math.max(2, Math.ceil(count * 0.75));
      const targets = this.findNearestEnemies(boltCount, 620);
      for (let i = 0; i < boltCount; i++) {
        const target = targets[i % Math.max(1, targets.length)];
        const angle = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) + (i - (boltCount - 1) * 0.5) * 0.14
          : Math.atan2(this.playerVy, this.playerVx || this.facingX) + (i - (boltCount - 1) * 0.5) * 0.25;
        const speed = spec.speed;
        this.projectiles.push({
          id: this.nextEntityId++,
          kind: 'star_bolt',
          x: this.playerX,
          y: this.playerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          angle,
          radius: 8 * Math.min(1.4, 0.85 + areaScale * 0.15),
          length: 18,
          damage: dmg,
          pierceLeft: spec.pierce,
          life: spec.duration,
          maxLife: spec.duration,
          color: i % 2 === 0 ? '#4FACFE' : '#FB7299',
          accentColor: '#FBBF24',
          hitSet: new Set(),
          homingTargetId: target?.id,
          knockback: 95,
          trail: [],
        });
      }
    } else if (def.kind === 'arc_and_wave') {
      // Dragon Arc Breath: crescent slash + piercing draconic breath wave
      const nearest = this.findNearestEnemies(1, 520)[0];
      const baseAngle = nearest
        ? Math.atan2(nearest.y - this.playerY, nearest.x - this.playerX)
        : this.facingX > 0
          ? 0
          : Math.PI;
      const slashRadius = 116 * areaScale;
      const arcSpan = 1.9;

      this.effects.push({
        id: this.nextEntityId++,
        kind: 'arc_slash',
        x: this.playerX,
        y: this.playerY,
        angle: baseAngle,
        radius: slashRadius,
        arcSpan,
        life: 0.26,
        maxLife: 0.26,
        color: def.color,
        accentColor: def.accentColor,
      });

      // Immediate crescent cleave hit
      this.applyArcDamage(this.playerX, this.playerY, baseAngle, slashRadius, arcSpan, dmg, 190, '#93C5FD');

      // Piercing dragon breath waves
      const waveCount = Math.min(5, count);
      const spread = 0.24;
      for (let i = 0; i < waveCount; i++) {
        const a = baseAngle + (i - (waveCount - 1) * 0.5) * spread;
        this.projectiles.push({
          id: this.nextEntityId++,
          kind: 'dragon_wave',
          x: this.playerX + Math.cos(a) * 26,
          y: this.playerY + Math.sin(a) * 26,
          vx: Math.cos(a) * spec.speed,
          vy: Math.sin(a) * spec.speed,
          angle: a,
          radius: 24 * Math.min(1.7, 0.78 + areaScale * 0.24),
          length: 28,
          damage: Math.round(dmg * 0.88),
          pierceLeft: spec.pierce,
          life: Math.max(0.7, spec.duration),
          maxLife: Math.max(0.7, spec.duration),
          color: def.color,
          accentColor: def.accentColor,
          hitSet: new Set(),
          knockback: 145,
          trail: [],
        });
      }
    } else if (def.kind === 'radiant_aura') {
      // Saintess Sanctuary: expanding radiant golden shockwave
      const pulseRadius = 148 * areaScale;
      this.effects.push({
        id: this.nextEntityId++,
        kind: 'sanctuary_pulse',
        x: this.playerX,
        y: this.playerY,
        angle: 0,
        radius: pulseRadius,
        arcSpan: Math.PI * 2,
        life: 0.42,
        maxLife: 0.42,
        color: '#f59e0b',
        accentColor: '#fef3c7',
      });

      const pulseDmg = Math.round(dmg * 1.15);
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dx = e.x - this.playerX;
        const dy = e.y - this.playerY;
        const dist = Math.hypot(dx, dy);
        if (dist <= pulseRadius + e.radius) {
          const nx = dist > 0.01 ? dx / dist : 1;
          const ny = dist > 0.01 ? dy / dist : 0;
          e.slowTimer = Math.max(e.slowTimer, 1.1);
          this.damageEnemy(e, pulseDmg, nx * 210, ny * 210, '#fde68a');
        }
      }
    } else if (def.kind === 'tidal_beam') {
      // Abyssal Tidal Wave: sweeping deep-ocean crescent + piercing hydro beam
      const nearest = this.findNearestEnemies(1, 580)[0];
      const baseAngle = nearest
        ? Math.atan2(nearest.y - this.playerY, nearest.x - this.playerX)
        : this.facingX > 0
          ? 0
          : Math.PI;
      const tideRadius = 122 * areaScale;
      const arcSpan = 2.05;

      this.effects.push({
        id: this.nextEntityId++,
        kind: 'tidal_crescent',
        x: this.playerX,
        y: this.playerY,
        angle: baseAngle,
        radius: tideRadius,
        arcSpan,
        life: 0.3,
        maxLife: 0.3,
        color: def.color,
        accentColor: def.accentColor,
      });

      // Push enemies back with sweeping tide
      this.applyArcDamage(
        this.playerX,
        this.playerY,
        baseAngle,
        tideRadius,
        arcSpan,
        Math.round(dmg * 0.85),
        260,
        '#38BDF8'
      );

      // Piercing abyssal hydro beam(s)
      const beamCount = Math.min(5, count);
      const spread = 0.22;
      for (let i = 0; i < beamCount; i++) {
        const a = baseAngle + (i - (beamCount - 1) * 0.5) * spread;
        this.projectiles.push({
          id: this.nextEntityId++,
          kind: 'tidal_beam',
          x: this.playerX + Math.cos(a) * 20,
          y: this.playerY + Math.sin(a) * 20,
          vx: Math.cos(a) * spec.speed,
          vy: Math.sin(a) * spec.speed,
          angle: a,
          radius: 15 * Math.min(1.6, 0.82 + areaScale * 0.22),
          length: 62 * Math.min(1.5, 0.85 + areaScale * 0.18),
          damage: dmg,
          pierceLeft: spec.pierce,
          life: Math.max(0.85, spec.duration),
          maxLife: Math.max(0.85, spec.duration),
          color: def.color,
          accentColor: def.accentColor,
          hitSet: new Set(),
          knockback: 185,
          trail: [],
        });
      }
    } else if (def.kind === 'homing_lance') {
      // Celestial Lance: high-speed golden spears locking onto strongest/nearest foes
      const targets = this.findPriorityEnemies(count, 680);
      for (let i = 0; i < count; i++) {
        const target = targets[i % Math.max(1, targets.length)];
        const angle = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) +
            (targets.length < count ? (i - (count - 1) * 0.5) * 0.12 : 0)
          : (i * Math.PI * 2) / count;
        this.projectiles.push({
          id: this.nextEntityId++,
          kind: 'celestial_lance',
          x: this.playerX,
          y: this.playerY,
          vx: Math.cos(angle) * spec.speed,
          vy: Math.sin(angle) * spec.speed,
          angle,
          radius: 10 * Math.min(1.45, 0.88 + areaScale * 0.15),
          length: 44 * Math.min(1.4, 0.9 + areaScale * 0.12),
          damage: dmg,
          pierceLeft: spec.pierce,
          life: Math.max(1.0, spec.duration),
          maxLife: Math.max(1.0, spec.duration),
          color: def.color,
          accentColor: def.accentColor,
          hitSet: new Set(),
          knockback: 120,
          trail: [],
        });
      }
    } else if (def.kind === 'sky_lightning') {
      // Void Lightning: crackling violet-gold lightning columns from sky onto enemies
      const strikeRadius = 70 * areaScale;
      const pool = this.findVisibleEnemies();
      for (let i = 0; i < count; i++) {
        let tx: number;
        let ty: number;
        if (pool.length > 0) {
          const picked = pool[Math.floor(Math.random() * pool.length)];
          tx = picked.x;
          ty = picked.y;
        } else {
          const a = Math.random() * Math.PI * 2;
          const d = 90 + Math.random() * 200;
          tx = this.playerX + Math.cos(a) * d;
          ty = this.playerY + Math.sin(a) * d;
        }

        // Build jagged lightning vertices descending from top of sky
        const points: Array<{ x: number; y: number }> = [];
        const skyTopY = ty - Math.max(360, this.height * 0.6);
        const segments = 7;
        for (let s = 0; s <= segments; s++) {
          const frac = s / segments;
          const jitter = s === 0 || s === segments ? 0 : (Math.random() - 0.5) * 44;
          points.push({
            x: tx + jitter,
            y: skyTopY + (ty - skyTopY) * frac,
          });
        }

        this.effects.push({
          id: this.nextEntityId++,
          kind: 'lightning_bolt',
          x: tx,
          y: ty,
          angle: 0,
          radius: strikeRadius,
          arcSpan: Math.PI * 2,
          life: 0.34,
          maxLife: 0.34,
          color: def.color,
          accentColor: def.accentColor,
          points,
        });

        // AoE shock damage
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          const dx = e.x - tx;
          const dy = e.y - ty;
          const r = strikeRadius + e.radius;
          if (dx * dx + dy * dy <= r * r) {
            const dist = Math.hypot(dx, dy) || 1;
            this.damageEnemy(e, dmg, (dx / dist) * 130, (dy / dist) * 130, '#e9d5ff');
          }
        }
        this.spawnParticles(tx, ty, def.accentColor, 7, 'spark');
      }
    } else if (def.kind === 'meteor_rain') {
      // Meteor Butterfly: golden butterfly comets raining onto enemy clusters -> burning AoE zones
      const pool = this.findVisibleEnemies();
      const zoneRadius = 74 * areaScale;
      for (let i = 0; i < count; i++) {
        let tx: number;
        let ty: number;
        if (pool.length > 0) {
          const target = pool[Math.floor(Math.random() * pool.length)];
          tx = target.x + (Math.random() - 0.5) * 36;
          ty = target.y + (Math.random() - 0.5) * 36;
        } else {
          const a = Math.random() * Math.PI * 2;
          const d = 100 + Math.random() * 210;
          tx = this.playerX + Math.cos(a) * d;
          ty = this.playerY + Math.sin(a) * d;
        }

        this.effects.push({
          id: this.nextEntityId++,
          kind: 'meteor_fall',
          x: tx,
          y: ty,
          angle: 0,
          radius: zoneRadius,
          arcSpan: Math.PI * 2,
          life: 0.4,
          maxLife: 0.4,
          color: def.color,
          accentColor: def.accentColor,
          startX: tx + 190,
          startY: ty - 340,
          targetX: tx,
          targetY: ty,
          damage: dmg,
          zoneRadius,
          zoneDuration: Math.max(1.8, spec.duration),
        });
      }
    } else if (def.kind === 'boomerang') {
      // Prism Boomerang: spinning crystalline star-chakrams arcing out & returning to player
      const targets = this.findNearestEnemies(count, 580);
      for (let i = 0; i < count; i++) {
        const target = targets[i % Math.max(1, targets.length)];
        const angle = target
          ? Math.atan2(target.y - this.playerY, target.x - this.playerX) +
            (targets.length < count ? (i - (count - 1) * 0.5) * 0.35 : 0)
          : (i * Math.PI * 2) / count + this.simTime;
        const speed = spec.speed;
        this.projectiles.push({
          id: this.nextEntityId++,
          kind: 'prism_boomerang',
          x: this.playerX,
          y: this.playerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          angle,
          radius: 17 * Math.min(1.65, 0.82 + areaScale * 0.22),
          length: 20,
          damage: dmg,
          pierceLeft: spec.pierce,
          life: Math.max(2.0, spec.duration),
          maxLife: Math.max(2.0, spec.duration),
          color: def.color,
          accentColor: def.accentColor,
          hitSet: new Set(),
          boomerangPhase: 'out',
          boomerangMaxOutTime: 0.58,
          boomerangElapsed: 0,
          boomerangSpeed: speed,
          spinAngle: 0,
          knockback: 115,
          trail: [],
        });
      }
    }
  }

  private applyArcDamage(
    cx: number,
    cy: number,
    centerAngle: number,
    radius: number,
    arcSpan: number,
    damage: number,
    knockback: number,
    textColor: string
  ): void {
    const halfSpan = arcSpan * 0.5 + 0.18;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - cx;
      const dy = e.y - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > radius + e.radius) continue;
      const ang = Math.atan2(dy, dx);
      if (Math.abs(normalizeAngle(ang - centerAngle)) <= halfSpan || dist < 34) {
        const nx = dist > 0.01 ? dx / dist : Math.cos(centerAngle);
        const ny = dist > 0.01 ? dy / dist : Math.sin(centerAngle);
        this.damageEnemy(e, damage, nx * knockback, ny * knockback, textColor);
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Record trail
      if (p.kind === 'star_bolt' || p.kind === 'celestial_lance' || p.kind === 'prism_boomerang') {
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 7) p.trail.shift();
      }

      // Homing steering for star_bolt
      if (p.kind === 'star_bolt') {
        let target: EnemyEntity | undefined;
        if (p.homingTargetId !== undefined) {
          target = this.enemies.find((e) => e.id === p.homingTargetId);
        }
        if (!target) {
          target = this.findNearestEnemyFrom(p.x, p.y, 340, p.hitSet);
          p.homingTargetId = target?.id;
        }
        if (target) {
          const desired = Math.atan2(target.y - p.y, target.x - p.x);
          const diff = normalizeAngle(desired - p.angle);
          const turn = clamp(diff, -5.2 * dt, 5.2 * dt);
          const spd = Math.hypot(p.vx, p.vy);
          p.angle += turn;
          p.vx = Math.cos(p.angle) * spd;
          p.vy = Math.sin(p.angle) * spd;
        }
      }

      // Out-and-return physics for prism_boomerang
      if (p.kind === 'prism_boomerang') {
        p.spinAngle = (p.spinAngle ?? 0) + 15 * dt;
        p.boomerangElapsed = (p.boomerangElapsed ?? 0) + dt;
        const maxOut = p.boomerangMaxOutTime ?? 0.58;
        const speed = p.boomerangSpeed ?? 480;

        if (p.boomerangPhase === 'out') {
          const decel = Math.max(0.18, 1 - (p.boomerangElapsed / maxOut) * 0.82);
          p.vx = Math.cos(p.angle) * speed * decel;
          p.vy = Math.sin(p.angle) * speed * decel;
          if (p.boomerangElapsed >= maxOut) {
            p.boomerangPhase = 'return';
            p.hitSet.clear(); // Hits enemies a second time on return!
          }
        } else {
          const dx = this.playerX - p.x;
          const dy = this.playerY - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 28) {
            this.projectiles.splice(i, 1);
            continue;
          }
          const returnSpeed = speed * 1.18;
          p.vx = (dx / dist) * returnSpeed;
          p.vy = (dy / dist) * returnSpeed;
          p.angle = Math.atan2(dy, dx);
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Enemy collision check
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (p.hitSet.has(e.id)) continue;
        const dx = e.x - p.x;
        const dy = e.y - p.y;
        const hitR = p.radius + e.radius;
        if (dx * dx + dy * dy <= hitR * hitR) {
          p.hitSet.add(e.id);
          const spd = Math.hypot(p.vx, p.vy) || 1;
          this.damageEnemy(
            e,
            p.damage,
            (p.vx / spd) * p.knockback,
            (p.vy / spd) * p.knockback,
            p.accentColor
          );
          this.spawnParticles(p.x, p.y, p.color, 3, 'spark');

          p.pierceLeft -= 1;
          if (p.pierceLeft <= 0 && p.kind !== 'prism_boomerang') {
            this.projectiles.splice(i, 1);
            break;
          }
        }
      }
    }
  }

  private updateEffects(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const ef = this.effects[i];
      ef.life -= dt;

      if (ef.kind === 'meteor_fall' && ef.life <= 0) {
        // Meteor impact explosion + burning zone spawn
        const tx = ef.targetX ?? ef.x;
        const ty = ef.targetY ?? ef.y;
        const zoneR = ef.zoneRadius ?? 74;
        const impactDmg = ef.damage ?? 30;

        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          const dx = e.x - tx;
          const dy = e.y - ty;
          const r = zoneR + e.radius;
          if (dx * dx + dy * dy <= r * r) {
            const dist = Math.hypot(dx, dy) || 1;
            this.damageEnemy(e, impactDmg, (dx / dist) * 165, (dy / dist) * 165, '#fef08a');
          }
        }

        this.spawnParticles(tx, ty, '#fbbf24', 10, 'star');
        this.addCameraShake(3.5);

        this.effects.push({
          id: this.nextEntityId++,
          kind: 'meteor_zone',
          x: tx,
          y: ty,
          angle: 0,
          radius: zoneR,
          arcSpan: Math.PI * 2,
          life: ef.zoneDuration ?? 2.4,
          maxLife: ef.zoneDuration ?? 2.4,
          color: ef.color,
          accentColor: ef.accentColor,
          damage: Math.max(1, Math.round(impactDmg * 0.42)),
          tickTimer: 0.42,
        });

        this.effects.splice(i, 1);
        continue;
      }

      if (ef.kind === 'meteor_zone') {
        ef.tickTimer = (ef.tickTimer ?? 0.45) - dt;
        if (ef.tickTimer <= 0) {
          ef.tickTimer = 0.45;
          const burnDmg = Math.max(1, Math.round(ef.damage ?? 12));
          for (let j = this.enemies.length - 1; j >= 0; j--) {
            const e = this.enemies[j];
            const dx = e.x - ef.x;
            const dy = e.y - ef.y;
            const r = ef.radius + e.radius;
            if (dx * dx + dy * dy <= r * r) {
              this.damageEnemy(e, burnDmg, 0, 0, '#fbbf24');
            }
          }
        }
      }

      if (ef.life <= 0) {
        this.effects.splice(i, 1);
      }
    }
  }

  // ==================== ENEMIES & COMBAT ====================

  private updateEnemies(dt: number, stats: EffectiveStats): void {
    const count = this.enemies.length;

    // Spatial hash bucket for fast O(N) soft separation
    const cellSize = 48;
    const grid = new Map<string, EnemyEntity[]>();
    for (let i = 0; i < count; i++) {
      const e = this.enemies[i];
      const key = `${Math.floor(e.x / cellSize)},${Math.floor(e.y / cellSize)}`;
      let bucket = grid.get(key);
      if (!bucket) {
        bucket = [];
        grid.set(key, bucket);
      }
      bucket.push(e);
    }

    for (let i = count - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);

      const dx = this.playerX - e.x;
      const dy = this.playerY - e.y;
      const dist = Math.hypot(dx, dy) || 1;

      // Despawn normal enemies that drift very far away to recycle cap smoothly
      if (!e.archetype.isBoss && !e.archetype.isMiniBoss && dist > Math.max(this.width, this.height) * 1.45) {
        this.enemies.splice(i, 1);
        continue;
      }

      const slowMul = e.slowTimer > 0 ? 0.68 : 1;
      const spd = e.speed * slowMul;
      let moveX = (dx / dist) * spd;
      let moveY = (dy / dist) * spd;

      // Soft separation against neighbors in same cell
      const key = `${Math.floor(e.x / cellSize)},${Math.floor(e.y / cellSize)}`;
      const bucket = grid.get(key);
      if (bucket && bucket.length > 1) {
        let pushX = 0;
        let pushY = 0;
        const limit = Math.min(bucket.length, 6);
        for (let b = 0; b < limit; b++) {
          const other = bucket[b];
          if (other === e) continue;
          const ox = e.x - other.x;
          const oy = e.y - other.y;
          const minDist = (e.radius + other.radius) * 0.85;
          const d2 = ox * ox + oy * oy;
          if (d2 > 0.01 && d2 < minDist * minDist) {
            const d = Math.sqrt(d2);
            const force = (minDist - d) / minDist;
            pushX += (ox / d) * force * 85;
            pushY += (oy / d) * force * 85;
          }
        }
        moveX += pushX;
        moveY += pushY;
      }

      // Apply knockback & exponential decay
      e.vx = moveX + e.knockX;
      e.vy = moveY + e.knockY;
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      const kbDecay = Math.exp(-8 * dt);
      e.knockX *= kbDecay;
      e.knockY *= kbDecay;

      if (Math.abs(dx) > 4) {
        e.facingX = dx > 0 ? 1 : -1;
      }

      // Ranged enemy / boss projectile telegraph & fire
      if (e.archetype.firesProjectiles && dist < 560) {
        if (e.telegraphTimer > 0) {
          e.telegraphTimer -= dt;
          if (e.telegraphTimer <= 0) {
            this.fireEnemyProjectile(e);
            e.shootTimer = e.archetype.projectileCooldown ?? 3.0;
          }
        } else {
          e.shootTimer -= dt;
          if (e.shootTimer <= 0) {
            e.telegraphMax = e.archetype.isBoss ? 0.65 : 0.48;
            e.telegraphTimer = e.telegraphMax;
            e.telegraphTargetX = this.playerX;
            e.telegraphTargetY = this.playerY;
          }
        }
      }

      // Contact damage check against player
      const hitDist = e.radius + this.playerRadius * 0.85;
      if (dist <= hitDist) {
        this.damagePlayer(e.damage, stats);
      }
    }
  }

  private fireEnemyProjectile(e: EnemyEntity): void {
    const baseAngle = Math.atan2(e.telegraphTargetY - e.y, e.telegraphTargetX - e.x);
    const isBoss = Boolean(e.archetype.isBoss);
    const isMini = Boolean(e.archetype.isMiniBoss);
    const shots = isBoss ? 5 : isMini ? 3 : 1;
    const spread = isBoss ? 0.24 : 0.28;
    const speed = isBoss ? 255 : 225;

    for (let i = 0; i < shots; i++) {
      const a = baseAngle + (i - (shots - 1) * 0.5) * spread;
      this.enemyProjectiles.push({
        id: this.nextEntityId++,
        x: e.x,
        y: e.y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: isBoss ? 9 : 6.5,
        damage: Math.max(6, Math.round(e.damage * 0.85)),
        life: 3.4,
        color: '#f43f5e',
        coreColor: '#fda4af',
      });
    }
  }

  private updateEnemyProjectiles(dt: number, stats: EffectiveStats): void {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.life -= dt;
      ep.x += ep.vx * dt;
      ep.y += ep.vy * dt;

      if (ep.life <= 0) {
        this.enemyProjectiles.splice(i, 1);
        continue;
      }

      const dx = ep.x - this.playerX;
      const dy = ep.y - this.playerY;
      const hitR = ep.radius + this.playerRadius * 0.8;
      if (dx * dx + dy * dy <= hitR * hitR) {
        this.damagePlayer(ep.damage, stats);
        this.spawnParticles(ep.x, ep.y, '#fb7185', 5, 'circle');
        this.enemyProjectiles.splice(i, 1);
      }
    }
  }

  private damageEnemy(
    enemy: EnemyEntity,
    amount: number,
    knockX: number,
    knockY: number,
    color: string
  ): void {
    if (enemy.hp <= 0) return;

    enemy.hp -= amount;
    enemy.hitFlash = 0.1;

    // Bosses & mini-bosses have strong knockback resistance
    const kbResist = enemy.archetype.isBoss ? 0.08 : enemy.archetype.isMiniBoss ? 0.25 : 1.0;
    enemy.knockX += knockX * kbResist;
    enemy.knockY += knockY * kbResist;

    const isBig = amount >= 45;
    this.spawnDamageNumber(
      enemy.x + (Math.random() - 0.5) * 14,
      enemy.y - enemy.radius * 0.6,
      `${amount}`,
      isBig ? '#fef08a' : color,
      isBig ? 1.15 : 0.94
    );

    soundEngine.playHit();

    if (enemy.hp <= 0) {
      this.onEnemyKilled(enemy);
    }
  }

  private onEnemyKilled(enemy: EnemyEntity): void {
    const idx = this.enemies.indexOf(enemy);
    if (idx >= 0) {
      this.enemies.splice(idx, 1);
    }

    this.kills += 1;
    soundEngine.playKill();
    this.spawnParticles(
      enemy.x,
      enemy.y,
      enemy.archetype.coreColor,
      enemy.archetype.isBoss ? 24 : enemy.archetype.isMiniBoss ? 14 : 6,
      'star'
    );

    // Drop XP gem
    const xpKind: PickupKind =
      enemy.xpValue >= 18 ? 'xp_large' : enemy.xpValue >= 8 ? 'xp_mid' : 'xp_small';
    this.spawnPickup(xpKind, enemy.x, enemy.y, enemy.xpValue);

    // Drop Gold coin
    if (Math.random() < enemy.goldChance || enemy.archetype.isMiniBoss || enemy.archetype.isBoss) {
      this.spawnPickup('gold', enemy.x + 12, enemy.y - 6, enemy.goldValue);
    }

    // Mini-Boss drops a Golden Treasure Chest!
    if (enemy.archetype.isMiniBoss) {
      this.spawnPickup('chest', enemy.x, enemy.y + 8, 1);
      this.addCameraShake(6);
    } else if (!enemy.archetype.isBoss) {
      // Occasional Healing Starfruit or rare Magnet Nova
      const roll = Math.random();
      if (roll < 0.011) {
        this.spawnPickup('heal', enemy.x - 10, enemy.y, 0.25);
      } else if (roll < 0.0145) {
        this.spawnPickup('magnet', enemy.x + 10, enemy.y, 1);
      }
    }

    // Boss defeated handling
    if (enemy.archetype.isBoss) {
      this.addCameraShake(11);
      this.triggerScreenFlash('#f7dfa4', 0.35);
      if (enemy.isFinalBoss && !this.stage.isEndless) {
        this.finalBossDefeated = true;
        this.finishRun(true);
      } else {
        // Non-final stage boss (or Endless boss) drops a Treasure Chest too!
        this.spawnPickup('chest', enemy.x, enemy.y, 1);
      }
    }
  }

  private damagePlayer(rawDamage: number, stats: EffectiveStats): void {
    if (this.invulnTimer > 0 || this.ended) return;

    const dmg = Math.max(1, Math.round(rawDamage - stats.armor));
    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlashTimer = 0.16;
    this.invulnTimer = 0.48;
    this.addCameraShake(5.5);
    this.triggerScreenFlash('#f43f5e', 0.22);
    this.spawnDamageNumber(this.playerX, this.playerY - 26, `-${dmg}`, '#fb7185', 1.12);
    soundEngine.playPlayerHurt();

    if (this.hp <= 0) {
      if (this.revivesLeft > 0) {
        this.triggerRevive(stats);
      } else {
        this.finishRun(false);
      }
    }
  }

  private triggerRevive(stats: EffectiveStats): void {
    this.revivesLeft -= 1;
    this.hp = Math.max(1, Math.round(this.maxHp * 0.65));
    this.invulnTimer = 2.2;
    this.addCameraShake(12);
    this.triggerScreenFlash('#fef08a', 0.55);
    soundEngine.playRevive();

    // Massive golden shockwave pushing back & damaging nearby enemies
    const novaRadius = 330;
    this.effects.push({
      id: this.nextEntityId++,
      kind: 'revive_nova',
      x: this.playerX,
      y: this.playerY,
      angle: 0,
      radius: novaRadius,
      arcSpan: Math.PI * 2,
      life: 0.65,
      maxLife: 0.65,
      color: '#f7dfa4',
      accentColor: '#ffffff',
    });

    const novaDmg = Math.round(140 * stats.mightMul);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist <= novaRadius + e.radius) {
        this.damageEnemy(e, novaDmg, (dx / dist) * 420, (dy / dist) * 420, '#fef08a');
      }
    }

    // Clear enemy projectiles nearby
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      if (Math.hypot(ep.x - this.playerX, ep.y - this.playerY) <= novaRadius) {
        this.enemyProjectiles.splice(i, 1);
      }
    }

    this.spawnParticles(this.playerX, this.playerY, '#f7dfa4', 24, 'star');
    this.showBanner(
      {
        'zh-TW': '✦ 星界不滅恩典發動！生命回復 65%',
        en: '✦ ASTRAL REVIVAL! Restored 65% HP!',
        ja: '✦ 星界の不滅恩寵発動！HP 65%回復！',
      },
      3.0
    );
    this.emitHud();
  }

  // ==================== PICKUPS & XP ====================

  private spawnPickup(kind: PickupKind, x: number, y: number, value: number): void {
    // Never drop chests/heal/magnet due to cap; merge oldest small XP gem if full
    if (this.pickups.length >= MAX_PICKUPS && kind === 'xp_small') {
      const old = this.pickups.find((p) => p.kind === 'xp_small' && !p.magnetized);
      if (old) {
        old.value += value;
        old.kind = old.value >= 12 ? 'xp_mid' : 'xp_small';
        return;
      }
    }

    this.pickups.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      value,
      bobPhase: Math.random() * Math.PI * 2,
      magnetized: false,
      life: kind === 'chest' ? 9999 : 65,
    });
  }

  private updatePickups(dt: number, stats: EffectiveStats): void {
    const magnetR2 = stats.pickupRadius * stats.pickupRadius;
    const collectR2 = 28 * 28;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }

      const dx = this.playerX - p.x;
      const dy = this.playerY - p.y;
      const dist2 = dx * dx + dy * dy;

      // Chests require walking up to them (slight short pull within 48px)
      if (p.kind === 'chest') {
        if (dist2 < 46 * 46) {
          const dist = Math.sqrt(dist2) || 1;
          p.x += (dx / dist) * 240 * dt;
          p.y += (dy / dist) * 240 * dt;
        }
      } else {
        if (!p.magnetized && dist2 <= magnetR2) {
          p.magnetized = true;
        }
        if (p.magnetized) {
          const dist = Math.sqrt(dist2) || 1;
          const pullSpeed = 520;
          p.x += (dx / dist) * pullSpeed * dt;
          p.y += (dy / dist) * pullSpeed * dt;
        }
      }

      if (dist2 <= collectR2) {
        this.collectPickup(p, stats);
        this.pickups.splice(i, 1);
      }
    }
  }

  private collectPickup(p: PickupEntity, stats: EffectiveStats): void {
    if (p.kind === 'xp_small' || p.kind === 'xp_mid' || p.kind === 'xp_large') {
      const gained = p.value * stats.xpGainMul;
      this.xp += gained;
      soundEngine.playXp();

      let leveled = false;
      while (this.xp >= this.xpToNext) {
        this.xp -= this.xpToNext;
        this.level += 1;
        this.xpToNext = xpRequiredForLevel(this.level);
        this.pendingDrafts += 1;
        leveled = true;
      }

      if (leveled) {
        soundEngine.playLevelUp();
        this.spawnParticles(this.playerX, this.playerY, '#f7dfa4', 18, 'star');
        if (!this.awaitingUpgrade) {
          this.pendingDrafts -= 1;
          this.triggerUpgradeDraft();
        }
      }
    } else if (p.kind === 'gold') {
      const amt = Math.max(1, Math.round(p.value * stats.goldGainMul));
      this.goldCollected += amt;
      soundEngine.playGold();
      this.spawnDamageNumber(p.x, p.y - 10, `+${amt} G`, '#f7dfa4', 0.9);
    } else if (p.kind === 'heal') {
      const healAmt = Math.round(this.maxHp * 0.25);
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      soundEngine.playXp();
      this.spawnParticles(this.playerX, this.playerY, '#6ee7b7', 12, 'star');
      this.spawnDamageNumber(this.playerX, this.playerY - 24, `+${healAmt} HP`, '#6ee7b7', 1.15);
    } else if (p.kind === 'magnet') {
      // Pull ALL XP gems on the map!
      for (let i = 0; i < this.pickups.length; i++) {
        const other = this.pickups[i];
        if (other.kind === 'xp_small' || other.kind === 'xp_mid' || other.kind === 'xp_large') {
          other.magnetized = true;
        }
      }
      soundEngine.playChest();
      this.effects.push({
        id: this.nextEntityId++,
        kind: 'chest_burst',
        x: this.playerX,
        y: this.playerY,
        angle: 0,
        radius: 260,
        arcSpan: Math.PI * 2,
        life: 0.5,
        maxLife: 0.5,
        color: '#38bdf8',
        accentColor: '#a78bfa',
      });
      this.spawnParticles(this.playerX, this.playerY, '#38bdf8', 16, 'star');
      this.showBanner(
        {
          'zh-TW': '◎ 星海引力爆發！全場經驗晶石瞬間匯聚！',
          en: '◎ MAGNET NOVA! Pulling all XP gems across the arena!',
          ja: '◎ マグネットノヴァ！全経験値ジェムを回収！',
        },
        2.5
      );
    } else if (p.kind === 'chest') {
      // Celebration burst: bonus gold + 30% heal + bonus upgrade draft!
      const chestGold = Math.round((85 + this.level * 8) * stats.goldGainMul);
      const healAmt = Math.round(this.maxHp * 0.3);
      this.goldCollected += chestGold;
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      soundEngine.playChest();
      this.triggerScreenFlash('#fef08a', 0.32);
      this.addCameraShake(5);

      this.effects.push({
        id: this.nextEntityId++,
        kind: 'chest_burst',
        x: this.playerX,
        y: this.playerY,
        angle: 0,
        radius: 210,
        arcSpan: Math.PI * 2,
        life: 0.55,
        maxLife: 0.55,
        color: '#f7dfa4',
        accentColor: '#fb7299',
      });

      this.spawnParticles(this.playerX, this.playerY, '#f7dfa4', 24, 'star');
      this.spawnDamageNumber(this.playerX, this.playerY - 34, `+${chestGold} G`, '#f7dfa4', 1.3);
      this.spawnDamageNumber(this.playerX, this.playerY - 14, `+${healAmt} HP`, '#6ee7b7', 1.1);
      this.showBanner(
        {
          'zh-TW': `✦ 星界寶箱開啟！+${chestGold} 金幣 & 回復 30% 生命！`,
          en: `✦ PANTHEON CHEST! +${chestGold} Gold & +30% HP!`,
          ja: `✦ 星界の宝箱獲得！+${chestGold} G & HP30%回復！`,
        },
        3.0
      );

      this.pendingDrafts += 1;
      if (!this.awaitingUpgrade) {
        this.pendingDrafts -= 1;
        this.triggerUpgradeDraft();
      }
    }
  }

  // ==================== PARTICLES & FX HELPERS ====================

  private spawnParticles(
    x: number,
    y: number,
    color: string,
    count: number,
    shape: ParticleEntity['shape']
  ): void {
    const budget = MAX_PARTICLES - this.particles.length;
    const toAdd = Math.min(count, budget);
    for (let i = 0; i < toAdd; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      const life = 0.25 + Math.random() * 0.32;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.5 + Math.random() * 3.5,
        life,
        maxLife: life,
        color,
        shape,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.exp(-4 * dt);
      pt.vy *= Math.exp(-4 * dt);
    }
  }

  private spawnDamageNumber(
    x: number,
    y: number,
    text: string,
    color: string,
    scale: number
  ): void {
    if (this.damageNumbers.length >= MAX_DAMAGE_NUMBERS) {
      this.damageNumbers.shift();
    }
    this.damageNumbers.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life: 0.62,
      maxLife: 0.62,
      scale,
    });
  }

  private updateDamageNumbers(dt: number): void {
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const dn = this.damageNumbers[i];
      dn.life -= dt;
      if (dn.life <= 0) {
        this.damageNumbers.splice(i, 1);
        continue;
      }
      dn.y += dn.vy * dt;
      dn.vy *= Math.exp(-2.8 * dt);
    }
  }

  private addCameraShake(mag: number): void {
    this.shakeMagnitude = Math.min(16, Math.max(this.shakeMagnitude, mag));
  }

  private triggerScreenFlash(color: string, alpha: number): void {
    this.screenFlash.color = color;
    this.screenFlash.alpha = Math.max(this.screenFlash.alpha, alpha);
  }

  private showBanner(text: LocalizedText, durationSec: number): void {
    this.bannerText = text;
    this.bannerTimer = durationSec;
  }

  // ==================== TARGETING HELPERS ====================

  private findNearestEnemies(limit: number, maxRange: number): EnemyEntity[] {
    const maxR2 = maxRange * maxRange;
    const list: Array<{ e: EnemyEntity; d2: number }> = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const d2 = dx * dx + dy * dy;
      if (d2 <= maxR2) {
        list.push({ e, d2 });
      }
    }
    list.sort((a, b) => a.d2 - b.d2);
    return list.slice(0, limit).map((x) => x.e);
  }

  private findPriorityEnemies(limit: number, maxRange: number): EnemyEntity[] {
    const maxR2 = maxRange * maxRange;
    const list: Array<{ e: EnemyEntity; score: number }> = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const dx = e.x - this.playerX;
      const dy = e.y - this.playerY;
      const d2 = dx * dx + dy * dy;
      if (d2 <= maxR2) {
        const bossBonus = e.archetype.isBoss ? 10000 : e.archetype.isMiniBoss ? 4000 : 0;
        const score = bossBonus + e.hp * 2 - Math.sqrt(d2) * 1.4;
        list.push({ e, score });
      }
    }
    list.sort((a, b) => b.score - a.score);
    return list.slice(0, limit).map((x) => x.e);
  }

  private findNearestEnemyFrom(
    x: number,
    y: number,
    maxRange: number,
    exclude: Set<number>
  ): EnemyEntity | undefined {
    let best: EnemyEntity | undefined;
    let bestD2 = maxRange * maxRange;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (exclude.has(e.id)) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  private findVisibleEnemies(): EnemyEntity[] {
    const halfW = this.width * 0.5 + 30;
    const halfH = this.height * 0.5 + 30;
    const res: EnemyEntity[] = [];
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (
        Math.abs(e.x - this.cameraX) <= halfW &&
        Math.abs(e.y - this.cameraY) <= halfH
      ) {
        res.push(e);
      }
    }
    return res;
  }

  // ==================== HUD & RUN END ====================

  private findActiveBoss(): HudSnapshot['boss'] {
    let featured: EnemyEntity | null = null;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.archetype.isBoss) {
        featured = e;
        break;
      }
      if (e.archetype.isMiniBoss && !featured) {
        featured = e;
      }
    }
    if (!featured) return null;
    return {
      name: featured.archetype.name,
      hp: Math.max(0, Math.round(featured.hp)),
      maxHp: featured.maxHp,
    };
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate({
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.maxHp,
      xp: Math.round(this.xp),
      xpToNext: this.xpToNext,
      level: this.level,
      elapsedSec: this.elapsedSec,
      stageDurationSec: this.stage.durationSec,
      isEndless: this.stage.isEndless,
      kills: this.kills,
      gold: this.goldCollected + this.milestoneBonus,
      revivesLeft: this.revivesLeft,
      weapons: this.weapons.map((w) => ({ ...w })),
      passives: this.passives.map((p) => ({ ...p })),
      boss: this.findActiveBoss(),
      bannerText: this.bannerText,
      fps: this.currentFps,
    });
  }

  private finishRun(victory: boolean): void {
    if (this.ended) return;
    this.ended = true;
    this.clearInputs();

    if (victory) {
      soundEngine.playVictory();
    } else {
      soundEngine.playDefeat();
    }

    const stageClearBonus = victory && !this.stage.isEndless ? this.stage.clearGoldBonus : 0;
    const totalGoldEarned = this.goldCollected + stageClearBonus + this.milestoneBonus;

    let newRecord = false;
    if (this.stage.isEndless) {
      newRecord = this.elapsedSec > (this.save.endlessRecord?.bestTimeSec ?? 0);
    } else if (victory) {
      const prev = this.save.stageRecords[this.stage.id];
      newRecord = !prev || !prev.cleared || this.kills > prev.bestKills;
    }

    this.emitHud();
    this.callbacks.onRunEnd({
      victory,
      isEndless: this.stage.isEndless,
      stageId: this.stage.id,
      characterId: this.character.id,
      elapsedSec: Math.floor(this.elapsedSec),
      kills: this.kills,
      level: this.level,
      goldCollected: this.goldCollected,
      stageClearBonus,
      milestoneBonus: this.milestoneBonus,
      totalGoldEarned,
      newRecord,
      weapons: this.weapons.map((w) => ({ ...w })),
      passives: this.passives.map((p) => ({ ...p })),
    });
  }

  // ==================== RENDER ====================

  private render(): void {
    const sanctuarySlot = this.weapons.find((w) => w.id === 'saintess_sanctuary');
    let sanctuaryAura = {
      active: false,
      radius: 0,
      pulsePhase: this.simTime,
      color: '#f59e0b',
      accent: '#fef3c7',
    };
    if (sanctuarySlot) {
      const def = WEAPONS.saintess_sanctuary;
      const spec = def.levels[Math.min(def.levels.length - 1, sanctuarySlot.level - 1)];
      sanctuaryAura = {
        active: true,
        radius: 112 * spec.area * this.character.stats.areaMul,
        pulsePhase: this.simTime,
        color: def.color,
        accent: def.accentColor,
      };
    }

    renderGameFrame(this.ctx, {
      width: this.width,
      height: this.height,
      time: this.simTime,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      theme: this.stage.theme,
      player: {
        x: this.playerX,
        y: this.playerY,
        vx: this.playerVx,
        vy: this.playerVy,
        radius: this.playerRadius,
        facingX: this.facingX,
        hp: this.hp,
        maxHp: this.maxHp,
        hitFlashTimer: this.hitFlashTimer,
        invulnTimer: this.invulnTimer,
        walkPhase: this.walkPhase,
        character: this.character,
        sprite: this.playerSprite,
        spriteLoaded: this.playerSpriteLoaded,
      },
      enemies: this.enemies,
      orbitals: this.orbitals,
      projectiles: this.projectiles,
      enemyProjectiles: this.enemyProjectiles,
      effects: this.effects,
      pickups: this.pickups,
      particles: this.particles,
      damageNumbers: this.damageNumbers,
      joystick: this.joystick,
      sanctuaryAura,
      screenFlash: this.screenFlash,
    });
  }
}
