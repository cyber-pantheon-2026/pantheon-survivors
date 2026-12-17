export type Locale = 'zh-TW' | 'en' | 'ja';

export type LocalizedText = Record<Locale, string>;

export type WeaponId =
  | 'twin_star_orbit'
  | 'dragon_arc_breath'
  | 'saintess_sanctuary'
  | 'abyssal_tidal_wave'
  | 'celestial_lance'
  | 'void_lightning'
  | 'meteor_butterfly'
  | 'prism_boomerang';

export type PassiveId =
  | 'starlight_crown'
  | 'chrono_hourglass'
  | 'hermes_wings'
  | 'magnet_compass'
  | 'aegis_chalice'
  | 'fortune_grimoire';

export type TalentId =
  | 'maxHp'
  | 'might'
  | 'moveSpeed'
  | 'magnet'
  | 'goldGain'
  | 'cooldown'
  | 'armor'
  | 'revival';

export type StageId =
  | 'stage_1_twilight_cathedral'
  | 'stage_2_neon_arcade'
  | 'stage_3_abyssal_trench'
  | 'stage_4_lunar_ark'
  | 'stage_5_pantheon_throne'
  | 'endless_astral_rift';

export type CharacterId = string; // Intentionally extensible string ID for future Cyber Pantheon roster additions

export interface CharacterStats {
  maxHp: number;
  moveSpeed: number;        // px/sec
  might: number;            // multiplier (1.0 = 100%)
  armor: number;            // flat damage reduction
  cooldownMul: number;      // multiplier (0.9 = 10% faster cooldown)
  areaMul: number;          // AoE radius/size multiplier
  pickupRadius: number;     // base pickup radius in px
  hpRegen: number;          // HP per second
  projectileBonus: number;  // extra projectiles
}

export interface CharacterDef {
  id: CharacterId;
  order: number;
  faction: 'us-ai' | 'cn-ai' | 'vtuber' | 'pantheon';
  name: LocalizedText;
  epithet: LocalizedText;
  description: LocalizedText;
  passiveTitle: LocalizedText;
  passiveDesc: LocalizedText;
  startingWeapon: WeaponId;
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    glow: string;
  };
  sprites: {
    portrait: string;       // relative to import.meta.env.BASE_URL, e.g. 'sprites/gemini-portrait.webp'
    chibi: string;          // relative to import.meta.env.BASE_URL, e.g. 'sprites/gemini-chibi.webp'
  };
  stats: CharacterStats;
  unlockCost?: number;      // 0 or undefined = unlocked by default
  tags: string[];
}

export type WeaponKind =
  | 'orbital_and_bolt'
  | 'arc_and_wave'
  | 'radiant_aura'
  | 'tidal_beam'
  | 'homing_lance'
  | 'sky_lightning'
  | 'meteor_rain'
  | 'boomerang';

export interface WeaponLevelSpec {
  damage: number;
  cooldown: number;         // seconds
  count: number;            // projectiles / orbs / strikes
  area: number;             // radius or scale multiplier
  speed: number;            // projectile speed or angular speed
  pierce: number;           // hit count before despawn
  duration: number;         // seconds active
  description: LocalizedText;
}

export interface WeaponDef {
  id: WeaponId;
  kind: WeaponKind;
  isSignature: boolean;
  signatureOwner?: CharacterId;
  name: LocalizedText;
  summary: LocalizedText;
  icon: string;
  color: string;
  accentColor: string;
  maxLevel: number;
  levels: WeaponLevelSpec[]; // index 0 = Lv 1 ... index maxLevel-1 = Lv max
}

export interface PassiveDef {
  id: PassiveId;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  color: string;
  maxLevel: number;
  bonusPerLevel: {
    might?: number;         // additive multiplier, e.g. 0.12
    cooldownRed?: number;   // additive reduction, e.g. 0.08
    moveSpeed?: number;     // additive multiplier, e.g. 0.10
    pickupMul?: number;     // additive multiplier, e.g. 0.25
    maxHpMul?: number;      // additive multiplier, e.g. 0.18
    hpRegen?: number;       // additive hp/s
    goldGain?: number;      // additive multiplier
    xpGain?: number;        // additive multiplier
  };
}

export type EnemyArchetypeId =
  | 'glitch_wisp'
  | 'shadow_bat'
  | 'syntax_slime'
  | 'clockwork_knight'
  | 'neon_drone'
  | 'abyssal_jelly'
  | 'void_seraph'
  | 'lunar_golem'
  | 'miniboss_warden'
  | 'boss_bellkeeper'
  | 'boss_sentinel'
  | 'boss_leviathan'
  | 'boss_eclipse'
  | 'boss_sovereign';

export interface EnemyArchetypeDef {
  id: EnemyArchetypeId;
  name: LocalizedText;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  xpValue: number;
  goldChance: number;
  goldValue: number;
  color: string;
  coreColor: string;
  shape: 'diamond' | 'bat' | 'slime' | 'knight' | 'drone' | 'jelly' | 'seraph' | 'golem' | 'boss';
  isMiniBoss?: boolean;
  isBoss?: boolean;
  firesProjectiles?: boolean;
  projectileCooldown?: number;
}

export interface StageWave {
  startSec: number;
  endSec: number;
  spawnInterval: number;    // seconds between spawns
  batchSize: number;
  enemies: EnemyArchetypeId[];
  hpScale: number;
  speedScale: number;
}

export interface StageBossSpawn {
  timeSec: number;
  enemyId: EnemyArchetypeId;
  isFinalBoss: boolean;
}

export interface StageTheme {
  bgPrimary: string;
  bgSecondary: string;
  gridColor: string;
  accentGlow: string;
  tileStyle: 'cathedral' | 'circuit' | 'abyss' | 'lunar' | 'throne' | 'rift';
}

export interface StageDef {
  id: StageId;
  index: number;            // 1..5 for story stages, 6 for Endless
  isEndless: boolean;
  durationSec: number;      // target duration for normal stages; 0 for endless
  difficultyStars: number;  // 1..5
  clearGoldBonus: number;
  name: LocalizedText;
  subtitle: LocalizedText;
  description: LocalizedText;
  theme: StageTheme;
  waves: StageWave[];
  bossSpawns: StageBossSpawn[];
}

export interface TalentDef {
  id: TalentId;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  maxRank: number;
  baseCost: number;
  costStep: number;
  perRankLabel: LocalizedText;
}

export interface StageClearRecord {
  cleared: boolean;
  bestTimeSec: number;
  bestKills: number;
  clearedWith: CharacterId[];
}

export interface EndlessRecord {
  bestTimeSec: number;
  bestKills: number;
  bestLevel: number;
  bestCharacter: CharacterId | null;
}

export interface SaveData {
  version: number;
  updatedAt: number;
  gold: number;
  totalGoldEarned: number;
  totalKills: number;
  totalRuns: number;
  talents: Record<TalentId, number>;
  stageRecords: Record<string, StageClearRecord>;
  endlessRecord: EndlessRecord;
  unlockedCharacters: CharacterId[];
  settings: {
    locale: Locale;
    muted: boolean;
    volume: number;
    googleClientId: string;
  };
}

export interface UpgradeChoice {
  id: string;
  kind: 'weapon_new' | 'weapon_upgrade' | 'passive_new' | 'passive_upgrade' | 'consumable_heal' | 'consumable_gold';
  weaponId?: WeaponId;
  passiveId?: PassiveId;
  nextLevel?: number;
  title: LocalizedText;
  description: LocalizedText;
  badge: LocalizedText;
  icon: string;
  accentColor: string;
}

export interface ActiveWeaponSlot {
  id: WeaponId;
  level: number;
}

export interface ActivePassiveSlot {
  id: PassiveId;
  level: number;
}

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  elapsedSec: number;
  stageDurationSec: number;
  isEndless: boolean;
  kills: number;
  gold: number;
  revivesLeft: number;
  weapons: ActiveWeaponSlot[];
  passives: ActivePassiveSlot[];
  boss: {
    name: LocalizedText;
    hp: number;
    maxHp: number;
  } | null;
  bannerText: LocalizedText | null;
  fps: number;
}

export interface RunResult {
  victory: boolean;
  isEndless: boolean;
  stageId: StageId;
  characterId: CharacterId;
  elapsedSec: number;
  kills: number;
  level: number;
  goldCollected: number;
  stageClearBonus: number;
  milestoneBonus: number;
  totalGoldEarned: number;
  newRecord: boolean;
  weapons: ActiveWeaponSlot[];
  passives: ActivePassiveSlot[];
}

export type ScreenMode = 'menu' | 'setup' | 'playing';
