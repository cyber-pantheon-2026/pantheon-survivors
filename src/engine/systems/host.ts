/**
 * Host interface the GameEngine exposes to its systems (boss / event / hazard directors,
 * telegraphs). Keeps engine internals private while letting systems live in their own files.
 */
import type {
  DamageOriginKind,
  EnemyArchetypeDef,
  EnemyArchetypeId,
  EnemyEntity,
  LocalizedText,
  PickupKind,
  RewardChestId,
} from '../../types/game';

export interface DamageSourceMeta {
  kind: DamageOriginKind;
  sourceX: number;
  sourceY: number;
  label: LocalizedText;
}

export interface SpecialSpawn {
  archetype: EnemyArchetypeDef;
  x: number;
  y: number;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xpValue: number;
  goldValue: number;
  goldChance: number;
  /** bypass the ambient cap (event objects); still bounded by the hard cap */
  force?: boolean;
  /** never fails: evicts an ambient enemy at the hard cap (bosses) */
  ignoreCap?: boolean;
}

export interface SimHost {
  rng(): number;
  elapsed(): number;
  playerX(): number;
  playerY(): number;
  cameraX(): number;
  cameraY(): number;
  viewW(): number;
  viewH(): number;
  enemies(): readonly EnemyEntity[];
  /** candidates (alive or dead) near (x,y,r) — caller does precise test & hp check */
  queryEnemies(x: number, y: number, r: number, out: EnemyEntity[]): number;
  spawnArchetype(
    id: EnemyArchetypeId,
    x: number,
    y: number,
    hpMul: number,
    speedMul: number,
    damageMul: number,
    force?: boolean
  ): EnemyEntity | null;
  spawnSpecial(s: SpecialSpawn): EnemyEntity | null;
  /** removes an enemy without kill rewards (despawn / escape) */
  despawnEnemy(e: EnemyEntity): void;
  fireEnemyBullet(x: number, y: number, angle: number, speed: number, radius: number, damage: number, color: string, core: string): void;
  hurtPlayer(damage: number, source?: DamageSourceMeta): void;
  healPlayer(amount: number): void;
  /** Briefly stuns the player (respecting anti-chain-stun immunity cooldown). Returns true if applied. */
  stunPlayer(durationSec: number): boolean;
  damageEnemy(e: EnemyEntity, damage: number, kx: number, ky: number, color: string): void;
  /** adds an external velocity (px/s) to the player for this step */
  pushPlayer(vx: number, vy: number): void;
  spawnChest(x: number, y: number, chestId: RewardChestId): void;
  spawnPickup(kind: PickupKind, x: number, y: number, value: number): void;
  banner(text: LocalizedText, durationSec: number): void;
  shake(mag: number): void;
  flash(color: string, alpha: number): void;
  impact(x: number, y: number, radius: number): void;
  /** Triggers dramatic ground fissures, expanding shockwave rings, dust/rock particles & low rumble (minimal gentle shake). */
  earthquakeImpact(x: number, y: number, radius: number, color: string): void;
  nextId(): number;
  /** stage-wide ramp multiplier on enemy HP at the current time (>= 1) */
  rampHpMul(): number;
  rampDamageMul(): number;
}
