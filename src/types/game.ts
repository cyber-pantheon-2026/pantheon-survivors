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
  | 'prism_boomerang'
  | 'frost_nova_ring'
  | 'crimson_scythe'
  | 'gravity_singularity'
  | 'aegis_mirrors'
  // 12 New AI-Girl Reference Weapons (Shop 2,000+ G unlockable)
  | 'deepseek_cot_wave'
  | 'kimi_moon_domain'
  | 'qwen_star_matrix'
  | 'grok_gothic_whip'
  | 'minimax_conch_pulse'
  | 'doubao_bounce_star'
  | 'perplexity_seeker_arrow'
  | 'midjourney_prism_brush'
  | 'sora_film_slash'
  | 'cursor_blade_strike'
  | 'mistral_gale_ring'
  | 'copilot_wing_drones';

export type FusionId =
  | 'fusion_astral_sovereign'
  | 'fusion_sanctuary_abyss'
  | 'fusion_tempest_judgment'
  | 'fusion_celestial_singularity'
  | 'fusion_prism_eclipse'
  | 'fusion_neural_overdrive'
  | 'fusion_phantom_cinema'
  | 'fusion_omni_architect';

export type PassiveId =
  | 'starlight_crown'
  | 'chrono_hourglass'
  | 'hermes_wings'
  | 'magnet_compass'
  | 'aegis_chalice'
  | 'fortune_grimoire'
  | 'inferno_ember'
  | 'frost_crystal';

export type StatusEffectKind = 'burn' | 'freeze' | 'bleed' | 'shock' | 'vortex';

export type ShopItemId =
  | 'relic_first_light'
  | 'relic_valkyrie_signet'
  | 'relic_chrono_watch'
  | 'relic_gilded_satchel'
  | 'relic_fate_dice'
  | 'relic_temporal_bookmark'
  | 'relic_chrono_hourglass'
  | 'relic_fortune_lens'
  | 'armory_cryo_grimoire'
  | 'armory_reaper_blueprint'
  | 'armory_singularity_core'
  | 'armory_aegis_codex'
  | 'armory_dash_cooldown'
  | 'armory_dash_distance'
  | 'consumable_dawn_elixir'
  | 'consumable_magnet_scroll'
  | 'consumable_fortune_charm'
  | 'modifier_blood_oath'
  | 'ultra_twin_star'
  | 'ultra_dragon_arc'
  | 'ultra_saintess'
  | 'ultra_abyssal'
  | 'ultra_celestial_lance'
  | 'ultra_void_lightning'
  | 'ultra_meteor_butterfly'
  | 'ultra_prism_boomerang'
  | 'ultra_frost_nova'
  | 'ultra_crimson_scythe'
  | 'ultra_gravity_singularity'
  | 'ultra_aegis_mirrors'
  // 12 ULTRA Blueprints for the 12 Shop-Unlockable AI-Girl Reference Skills (Tier 2)
  | 'ultra_deepseek_cot'
  | 'ultra_kimi_moon'
  | 'ultra_qwen_matrix'
  | 'ultra_grok_whip'
  | 'ultra_minimax_conch'
  | 'ultra_doubao_star'
  | 'ultra_perplexity_arrow'
  | 'ultra_midjourney_brush'
  | 'ultra_sora_film'
  | 'ultra_cursor_blade'
  | 'ultra_mistral_gale'
  | 'ultra_copilot_drones'
  // 12 Shop-Unlockable AI-Girl Reference Skills (2,000–4,500 G, Tier 1)
  | 'skill_deepseek_cot'
  | 'skill_kimi_moon'
  | 'skill_qwen_matrix'
  | 'skill_grok_whip'
  | 'skill_minimax_conch'
  | 'skill_doubao_star'
  | 'skill_perplexity_arrow'
  | 'skill_midjourney_brush'
  | 'skill_sora_film'
  | 'skill_cursor_blade'
  | 'skill_mistral_gale'
  | 'skill_copilot_drones'
  // 8 Dual-ULTRA Fusion Skill Recipes (6,000–12,000 G + Account Level)
  | 'fusion_recipe_astral_sovereign'
  | 'fusion_recipe_sanctuary_abyss'
  | 'fusion_recipe_tempest_judgment'
  | 'fusion_recipe_celestial_singularity'
  | 'fusion_recipe_prism_eclipse'
  | 'fusion_recipe_neural_overdrive'
  | 'fusion_recipe_phantom_cinema'
  | 'fusion_recipe_omni_architect';

export type ShopCategory =
  | 'relic'
  | 'skill'
  | 'fusion'
  | 'armory'
  | 'ultra'
  | 'consumable'
  | 'modifier';

export interface ShopItemDef {
  id: ShopItemId;
  category: ShopCategory;
  name: LocalizedText;
  description: LocalizedText;
  effectLabel: LocalizedText;
  icon: string;
  accentColor: string;
  cost: number;
  costStep?: number; // optional per-rank cost escalation for multi-rank permanent items
  maxQuantity: number; // 1 for single-purchase permanents; >1 for multi-rank permanents or stackable consumables
  weaponMasteryId?: WeaponId;
  ultraWeaponId?: WeaponId;
  skillUnlockWeaponId?: WeaponId;
  fusionUnlockId?: FusionId;
  requiredAccountLevel?: number;
}

export interface AccountProgress {
  level: number;
  xp: number;
  totalXp: number;
}

export type UltimateId =
  | 'twin_star_supernova'
  | 'white_dragon_judgment'
  | 'sacred_codex_sanctuary'
  | 'abyssal_singularity'
  | 'gothic_phantom_eclipse'
  | 'lunar_context_cataclysm'
  | 'star_matrix_convergence'
  | 'conch_harmonic_tsunami';

export interface DashHudState {
  cooldownSec: number;
  remainingSec: number;
  ready: boolean;
  active: boolean;
  distancePx: number;
}

export interface UltimateDef {
  id: UltimateId;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  color: string;
  accentColor: string;
  cooldownSec: number;
}

export interface UltimateHudState {
  id: UltimateId;
  name: LocalizedText;
  icon: string;
  color: string;
  accentColor: string;
  cooldownSec: number;
  remainingSec: number;
  ready: boolean;
  /** Monotonic trigger counter so UI triggers the anime cut-in cleanly on each cast. */
  triggerSeq?: number;
}

export type FlatStatKind =
  | 'flat_attack'
  | 'flat_speed'
  | 'flat_max_hp'
  | 'flat_armor'
  | 'flat_pickup'
  | 'flat_heal'
  | 'flat_gold';

export type BattlefieldShopItemId =
  | 'bshop_flat_atk'
  | 'bshop_max_hp'
  | 'bshop_speed'
  | 'bshop_crit'
  | 'bshop_armor'
  | 'bshop_heal'
  | 'bshop_extra_slot';

export interface BattlefieldShopItem {
  id: BattlefieldShopItemId;
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  accentColor: string;
  cost: number;
  purchased: number;
  maxPurchases: number; // 0 = unlimited
}

export interface MerchantShrineState {
  x: number;
  y: number;
  radius: number;
  playerInside: boolean;
}

export interface ShopSaveState {
  /** Owned permanent relic / armory / modifier IDs */
  owned: ShopItemId[];
  /** Toggleable modifiers or armed consumables enabled for the next run */
  enabled: ShopItemId[];
  /** Stockpile quantities for consumables */
  consumables: Partial<Record<ShopItemId, number>>;
  /** Multi-rank permanent upgrade counts (e.g. Fate Dice, Temporal Bookmark) */
  ranks?: Partial<Record<ShopItemId, number>>;
}

export interface BgmTrackInfo {
  id: string;
  stageId: StageId;
  slot: 1 | 2 | 3 | 4; // 1: 0-10m, 2: 10-20m, 3: 20-30m, 4: Final Boss
  title: LocalizedText;
  bpm: number;
  isBoss: boolean;
}

export type CameraFovMode = 'wide' | 'normal' | 'narrow';

export type TalentId =
  | 'maxHp'
  | 'might'
  | 'moveSpeed'
  | 'magnet'
  | 'goldGain'
  | 'cooldown'
  | 'armor'
  | 'revival'
  | 'treasure_luck'
  | 'lv_crit_mastery'
  | 'lv_flat_power'
  | 'lv_area_domain'
  | 'lv_xp_wisdom'
  | 'lv_gold_fortune'
  | 'lv_overdrive_haste'
  | 'lv_magnet_flux'
  | 'lv_pantheon_apex'
  | 'lv_hp_regen'
  | 'lv_dash_agility'
  | 'lv_vital_bastion'
  | 'lv_luck_clover'
  | 'lv_vampiric_siphon'
  | 'lv_atk_tempo'
  | 'lv_swift_reflex'
  | 'lv_iron_skin'
  | 'lv_crit_damage'
  | 'lv_xp_scholars'
  | 'lv_crimson_frenzy'
  | 'lv_dash_surge'
  | 'lv_treasure_hunter'
  | 'lv_starlight_surge'
  | 'lv_arcane_reservoir'
  | 'lv_blood_eclipse'
  | 'lv_titan_heart'
  | 'lv_celestial_aegis'
  | 'lv_omega_catalyst'
  | 'lv_eternal_sovereign';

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
  ultimate?: UltimateDef;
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
  | 'boomerang'
  | 'frost_nova'
  | 'crimson_scythe'
  | 'gravity_vortex'
  | 'aegis_shield';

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
  levels: WeaponLevelSpec[]; // index 0 = Lv 1 ... index maxLevel-1 = Lv max (6)
  ultraSpec?: WeaponLevelSpec;
  ultraBlueprintId?: ShopItemId;
  /** If set, weapon only appears in battle upgrade drafts after purchasing this Shop item. */
  shopUnlockId?: ShopItemId;
  /** Optional AI heroine tribute tag (e.g. 'DeepSeek', 'Kimi', 'Grok'). */
  referenceAi?: string;
  /** Optional custom VFX texture key under public/vfx/ */
  vfxSpriteKey?: string;
  statusEffect?: StatusEffectKind;
  synergyPassive?: PassiveId;
  evolvedName?: LocalizedText;
}

export interface FusionRecipeDef {
  id: FusionId;
  weaponA: WeaponId;
  weaponB: WeaponId;
  shopItemId: ShopItemId;
  requiredAccountLevel: number;
  name: LocalizedText;
  summary: LocalizedText;
  icon: string;
  color: string;
  accentColor: string;
  spec: WeaponLevelSpec;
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
    critChance?: number;    // additive crit chance, e.g. 0.07
    areaMul?: number;       // additive AoE scale, e.g. 0.12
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
  index: number;            // 1..6 (Stage 6 = Astral Rift; every stage has Campaign + Endless)
  /** @deprecated legacy flag; every stage now has both modes. Use RunMode instead. */
  isEndless: boolean;
  durationSec: number;      // legacy; campaign length is CAMPAIGN_DURATION_SEC (1800)
  difficultyStars: number;  // 1..6
  clearGoldBonus: number;
  name: LocalizedText;
  subtitle: LocalizedText;
  description: LocalizedText;
  theme: StageTheme;
  /**
   * Ambient enemy composition over ELAPSED seconds (0..1800 for campaign). The last
   * wave is reused beyond its endSec (count-up / endless). Numeric scaling on top of
   * these comes from DifficultyRampDef (flat for the first 5 min).
   */
  waves: StageWave[];
  /** @deprecated legacy boss schedule; replaced by `campaign` (mid bosses + final boss). */
  bossSpawns: StageBossSpawn[];
  /** New campaign data (bosses / events / hazard / ramp). Optional only during the migration. */
  campaign?: StageCampaignDef;
  /** Signature environmental hazard of the stage (spec §5). */
  hazard?: StageHazardDef | null;
  /** Render-side ambience hints (ground art, particles, lighting palette). */
  environment?: StageEnvironmentDef;
}

export interface TalentDef {
  id: TalentId;
  tier?: 'base' | 'level';
  requiredAccountLevel?: number;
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

/** Per-stage campaign/endless progression (spec §1 + Wave 2 3-Star system). */
export interface StageProgress {
  cleared: boolean;
  bestClearTimeSec: number;   // total run seconds incl. final-boss count-up; 0 = none
  endlessUnlocked: boolean;
  endlessBestSec: number;
  endlessBestKills: number;
  /** Highest campaign stars earned on this stage (0..3: 10m=1★, 20m=2★, 30m clear=3★) */
  bestStars?: 0 | 1 | 2 | 3;
  /** Star tiers already rewarded (subset of [1, 2, 3]; total 20 keys per stage) */
  claimedStarTiers?: number[];
}

export interface DailyCheckInSaveState {
  monthKey: string; // YYYY-MM
  claimedDays: number[];
  claimedMilestones?: number[];
}

export interface DailyQuestProgress {
  id: string;
  dateKey: string; // local YYYY-MM-DD
  progress: number;
  target: number;
  rewardKeys: number;
  claimed: boolean;
}

export type LobbyBackgroundId =
  | 'bg_astral_temple'
  | 'bg_sakura_shrine'
  | 'bg_magic_classroom'
  | 'bg_mt_fuji'
  | 'bg_starlight_onsen'
  | 'bg_astral_library'
  | 'bg_cyber_rooftop'
  | 'bg_aurora_snow_temple'
  | 'bg_sakura_onsen_garden'
  | 'bg_golden_sky_cathedral'
  | 'bg_sakura_live'
  | 'bg_astral_live'
  | 'bg_onsen_live'
  | 'bg_library_live';

export interface BackgroundGachaPullResult {
  backgroundId: LobbyBackgroundId;
  outcome: 'unlocked' | 'duplicate_gold';
  goldConverted: number;
}

export type SkinId = string; // Extensible 8-AI-Heroine skin registry (debut: 'gemini_maid')

export interface SkinGachaPullResult {
  skinId: SkinId;
  outcome: 'unlocked' | 'duplicate_gold';
  goldConverted: number;
}

export interface MusicGachaPullResult {
  trackId: string;
  outcome: 'unlocked' | 'duplicate_gold';
  goldConverted: number;
}

export interface GachaSaveState {
  keys: number;
  /** Duplicate star breakthroughs per character (0 = unlocked base, max 5 = ★★★★★) */
  characterStars: Partial<Record<CharacterId, number>>;
  totalPulls: number;
  /** Stages whose first-clear +10 keys reward has already been granted */
  claimedFirstClearKeyStages: StageId[];
  dailyQuestDate: string; // local YYYY-MM-DD
  dailyQuests: DailyQuestProgress[];
  /** Unlocked lobby backgrounds (static + live animated) */
  unlockedBackgrounds?: LobbyBackgroundId[];
  /** Currently equipped lobby background */
  equippedBackgroundId?: LobbyBackgroundId;
  /** Unlocked character skins (debut: 'gemini_maid') */
  unlockedSkins?: SkinId[];
  /** Currently equipped skin per character (null/undefined = base look) */
  equippedSkins?: Partial<Record<CharacterId, SkinId | null>>;
  /** Unlocked Jukebox / Menu BGM track IDs */
  unlockedBgms?: string[];
  /** Currently selected Main Menu BGM track ID */
  equippedMenuBgm?: string | null;
}

export interface GachaPullResult {
  characterId: CharacterId;
  outcome: 'unlocked' | 'star_up' | 'max_star_gold';
  starsBefore: number;
  starsAfter: number;
  goldConverted: number;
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
  /** keyed by StageId; optional so old/cloud JSON stays valid (filled by sanitize). */
  stageProgress?: Record<string, StageProgress>;
  /** Dedicated Shop purchases, consumables & toggleable modifiers (optional for back-compat). */
  shop?: ShopSaveState;
  /** Persistent Account Level & XP for level-gated unlock meter. */
  account?: AccountProgress;
  /** Free-key AI Heroine Gacha, 5-star breakthroughs, first-clear keys & Daily Quests. */
  gacha?: GachaSaveState;
  /** First-run appreciation gift claimed flag (20,000 Gold + 10 Keys) */
  starterGiftClaimed?: boolean;
  /** Monthly Daily Check-In calendar state (auto-resets on month change & Reset Save) */
  dailyCheckIn?: DailyCheckInSaveState;
  unlockedCharacters: CharacterId[];
  settings: {
    locale: Locale;
    muted: boolean;
    volume: number;
    bgmMuted?: boolean;
    bgmVolume?: number;
    googleClientId: string;
    reduceEffects?: boolean;
    backgroundRun?: boolean;
    cameraFov?: CameraFovMode;
  };
}

export interface UpgradeChoice {
  id: string;
  kind:
    | 'weapon_new'
    | 'weapon_upgrade'
    | 'weapon_ultra'
    | 'weapon_fusion'
    | 'passive_new'
    | 'passive_upgrade'
    | 'endrun_flat_stat'
    | 'consumable_heal'
    | 'consumable_gold';
  weaponId?: WeaponId;
  partnerWeaponId?: WeaponId;
  fusionId?: FusionId;
  passiveId?: PassiveId;
  nextLevel?: number;
  flatStatKind?: FlatStatKind;
  flatStatAmount?: number;
  flatStatMin?: number;
  flatStatMax?: number;
  synergyPassiveId?: PassiveId;
  isHeld?: boolean;
  title: LocalizedText;
  description: LocalizedText;
  badge: LocalizedText;
  icon: string;
  accentColor: string;
}

export interface DraftState {
  choices: UpgradeChoice[];
  rerollsLeft: number;
  rerollsMax: number;
  holdsLeft: number;
  holdsMax: number;
  heldChoiceId: string | null;
}

export interface ActiveWeaponSlot {
  id: WeaponId;
  level: number;
  isUltra?: boolean;
  isFusion?: boolean;
  fusionId?: FusionId;
}

export interface ActivePassiveSlot {
  id: PassiveId;
  level: number;
}

export const GAME_SPEED_TIERS = [1, 1.5, 2, 3] as const;
export type GameSpeedMultiplier = (typeof GAME_SPEED_TIERS)[number];

export type DamageOriginKind = 'enemy' | 'boss' | 'projectile' | 'hazard' | 'telegraph';

export interface DamageOriginInfo {
  seq: number;
  kind: DamageOriginKind;
  amount: number;
  sourceX: number;
  sourceY: number;
  angle: number;
  label: LocalizedText;
  atSec: number;
}

export type BattlefieldGearSlot = 'blade' | 'charm' | 'trinket' | 'relic';
export type BattlefieldGearRarity =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

export interface BattlefieldGearStats {
  flatAttack?: number;
  mightMul?: number;
  maxHp?: number;
  moveSpeed?: number;
  critChance?: number;
  armor?: number;
  cooldownRed?: number;
  pickupRadius?: number;
  goldGainMul?: number;
  areaMul?: number;
  hpRegen?: number;
  xpGainMul?: number;
  projectileBonus?: number;
}

export interface BattlefieldGearItem {
  uid: string;
  templateId: string;
  slot: BattlefieldGearSlot;
  rarity: BattlefieldGearRarity;
  name: LocalizedText;
  flavor: LocalizedText;
  icon: string;
  color: string;
  stats: BattlefieldGearStats;
  passiveEffect?: LocalizedText;
  affixCount?: number;
  sellGold: number;
}

export interface BossLootOffer {
  id: string;
  tier: ChestTier;
  sourceBossName?: LocalizedText;
  kind: 'gear' | 'skill_upgrade';
  gear?: BattlefieldGearItem;
  currentlyEquipped?: BattlefieldGearItem | null;
  bonusGold: number;
  /** Independent rare bonus rolled alongside chest loot (weapon & passive slots +1, max 6/6) */
  extraSlotGranted?: {
    weaponSlots: number;
    passiveSlots: number;
  };
}

export type EvolutionStage = 0 | 1 | 2;
export type EvolutionTalentTier = 1 | 2;

export interface EvolutionTalentStats {
  mightMul?: number;
  cooldownRed?: number;
  moveSpeedMul?: number;
  areaMul?: number;
  maxHp?: number;
  armor?: number;
  hpRegen?: number;
  critChance?: number;
  projectileBonus?: number;
  pickupMul?: number;
  xpGainMul?: number;
  goldGainMul?: number;
}

export interface EvolutionTalentDef {
  id: string;
  characterId: CharacterId;
  tier: EvolutionTalentTier;
  name: LocalizedText;
  passiveChange: LocalizedText;
  icon: string;
  color: string;
  accentColor: string;
  stats: EvolutionTalentStats;
}

export interface ActiveEvolutionTalent {
  id: string;
  tier: EvolutionTalentTier;
}

export interface EvolutionOffer {
  tier: EvolutionTalentTier;
  levelReached: number;
  choices: [EvolutionTalentDef, EvolutionTalentDef];
}

export interface PlayerStatsSnapshot {
  hp: number;
  maxHp: number;
  flatAttack: number;
  mightPct: number;
  moveSpeed: number;
  critPct: number;
  armor: number;
  cooldownRedPct: number;
  areaPct: number;
  pickupRadius: number;
  hpRegen: number;
  goldGainPct: number;
  xpGainPct: number;
  projectileBonus: number;
  equippedGear: Partial<Record<BattlefieldGearSlot, BattlefieldGearItem>>;
  evolutionStage?: EvolutionStage;
  evolutionTalents?: ActiveEvolutionTalent[];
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

  // ---- Campaign overhaul (always filled by the engine; optional for back-compat) ----
  mode?: RunMode;
  runPhase?: RunPhase;
  /** Display value in seconds: remaining (countdown) or count-up seconds (final / endless). */
  timerSec?: number;
  timer?: RunTimerState;
  bosses?: BossHudInfo[];
  bossWarning?: BossWarningInfo | null;
  /** Most recent / currently running event (banner). `seq` changes per new event. */
  event?: EventHudInfo | null;
  /** All currently running events. */
  events?: EventHudInfo[];
  weaponSlots?: number;     // current max weapon slots (grows via chests)
  passiveSlots?: number;
  difficulty?: number;      // current ramp multiplier on enemy HP (1 = base)
  perf?: PerfStats | null;  // only when ?perf=1
  bgmTrack?: BgmTrackInfo | null;
  activeBuffs?: Array<{ id: string; icon: string; remainingSec: number; color: string }>;
  ultimate?: UltimateHudState | null;
  dash?: DashHudState | null;
  merchantNearby?: boolean;
  battlefieldShopAvailable?: boolean;
  gameSpeed?: GameSpeedMultiplier;
  unlockedSpeeds?: GameSpeedMultiplier[];
  lastDamageOrigin?: DamageOriginInfo | null;
  equippedGearCount?: number;
  evolutionStage?: EvolutionStage;
  evolutionTalents?: ActiveEvolutionTalent[];
  coop?: CoopHudState | null;
}

export interface CoopSeat {
  seatIndex: number;
  socketId: string;
  name: string;
  characterId: CharacterId;
  ready: boolean;
  isBot: boolean;
  connected: boolean;
}

export interface CoopRoomState {
  code: string;
  isPublic: boolean;
  status: string;
  hostId: string;
  maxSeats: number;
  seed?: number;
  meta?: {
    stageId?: StageId;
    mode?: RunMode;
  };
  seats: CoopSeat[];
  humanCount: number;
}

export interface CoopHudMate {
  socketId: string;
  seatIndex: number;
  name: string;
  characterId: CharacterId;
  hp: number;
  maxHp: number;
  downed: boolean;
  connected: boolean;
  isHost: boolean;
}

export interface CoopHudState {
  roomCode: string;
  pingMs: number;
  connected: boolean;
  isHost: boolean;
  localDowned: boolean;
  localDownedRemainSec: number;
  localReviveProgress: number;
  mates: CoopHudMate[];
}

export interface RemotePlayerRenderState {
  socketId: string;
  seatIndex: number;
  name: string;
  characterId: CharacterId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facingX: number;
  faceX: number;
  faceY: number;
  hp: number;
  maxHp: number;
  walkPhase: number;
  downed: boolean;
  reviveProgress: number;
  connected: boolean;
  character: CharacterDef;
  skinId?: SkinId | null;
  sprite: HTMLImageElement | null;
  spriteLoaded: boolean;
  /** 0 = Q-Chibi, 1 = Lv.20 Teen Evolution, 2 = Lv.40 Adult Evolution */
  evolutionStage?: EvolutionStage;
  /** >0 while playing the dramatic Evolution burst animation */
  evolutionAnimTimer?: number;
}

export interface RunResult {
  victory: boolean;
  isEndless: boolean;
  mode?: RunMode;
  /** Campaign victory: total run seconds incl. count-up (= elapsedSec). */
  clearTimeSec?: number;
  /** Seconds the final boss took (count-up value at its death). */
  finalBossTimeSec?: number;
  bossesDefeated?: number;
  chestsOpened?: number;
  stageId: StageId;
  characterId: CharacterId;
  elapsedSec: number;
  kills: number;
  level: number;
  goldCollected: number;
  stageClearBonus: number;
  milestoneBonus: number;
  totalGoldEarned: number;
  /** Campaign stars reached during this run (0..3). */
  starsEarnedThisRun?: 0 | 1 | 2 | 3;
  /** Newly claimed star tiers on this run (subset of [1, 2, 3]). */
  newlyClaimedStarTiers?: number[];
  /** Bonus gold granted from newly achieved star milestones. */
  starBonusGold?: number;
  /** Bonus Account XP granted from newly achieved star milestones. */
  starBonusXp?: number;
  newRecord: boolean;
  accountXpEarned?: number;
  accountLevelBefore?: number;
  accountLevelAfter?: number;
  keysEarned?: number;
  firstClearKeyReward?: boolean;
  weapons: ActiveWeaponSlot[];
  passives: ActivePassiveSlot[];
}

export type ScreenMode = 'menu' | 'setup' | 'playing';

// =====================================================================
// Campaign overhaul — shared contracts (engine <-> content <-> render <-> ui)
// =====================================================================

/** Campaign length: HUD counts down from 30:00. */
export const CAMPAIGN_DURATION_SEC = 1800;
/** Mid-boss cadence (elapsed): 5/10/15/20/25 min; final boss at 30:00. Endless: every 5 min. */
export const BOSS_INTERVAL_SEC = 300;

export type RunMode = 'campaign' | 'endless';
/**
 * countdown = campaign 30:00 -> 00:00; final = final boss alive, HUD counts UP (+mm:ss);
 * endless = counts up from 00:00 forever.
 */
export type RunPhase = 'countdown' | 'final' | 'endless';

export interface RunTimerState {
  mode: RunMode;
  phase: RunPhase;
  elapsedSec: number;           // total simulated seconds since run start
  /** What the HUD shows: remaining secs (countdown) or count-up secs (final / endless). */
  displaySec: number;
  countingUp: boolean;
  campaignDurationSec: number;  // 1800
  /** Seconds since the final boss spawned (campaign 'final' phase), else 0. */
  overtimeSec: number;
  /** Elapsed second of the next scheduled boss, or null (campaign final phase). */
  nextBossAtSec: number | null;
}

/** Options passed as the 6th GameEngine constructor arg. */
export interface GameEngineOptions {
  mode: RunMode;
  reduceEffects?: boolean;
  backgroundRun?: boolean;
  /** Override URL flags (default: read `?perf=1` / `?stress=1` from location.search). */
  perf?: boolean;
  stress?: boolean;
  /** Deterministic RNG seed (stress mode defaults to a fixed seed). */
  seed?: number;
  /** Optional active Socket.IO co-op room bridge for 2–4P live multiplayer. */
  coopBridge?: CoopEngineBridge | null;
}

export interface CoopPosPayload {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
}

export interface CoopRemotePosEvent extends CoopPosPayload {
  from: string;
  ts?: number;
}

export interface CoopSkillPayload {
  kind: 'ultimate' | 'weapon_burst';
  x: number;
  y: number;
  characterId: CharacterId;
  color: string;
}

export interface CoopRemoteSkillEvent {
  from: string;
  payload: CoopSkillPayload;
  ts?: number;
}

export interface CoopBossHpPayload {
  bossId: string;
  damage: number;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  name: string;
}

export interface CoopRemoteBossHpEvent {
  from: string;
  payload: CoopBossHpPayload;
  ts?: number;
}

export interface CoopRevivePayload {
  kind: 'down' | 'revive_progress' | 'revived';
  targetSocketId: string;
  x: number;
  y: number;
  progress: number;
}

export interface CoopRemoteReviveEvent {
  from: string;
  payload: CoopRevivePayload;
  ts?: number;
}

export interface CoopEngineBridge {
  getSocketId(): string | null;
  getRoom(): CoopRoomState | null;
  isConnected(): boolean;
  getPingMs(): number;
  emitPos(data: CoopPosPayload): void;
  emitSkill(payload: CoopSkillPayload): void;
  emitBossHp(payload: CoopBossHpPayload): void;
  emitRevive(payload: CoopRevivePayload): void;
  onRoomUpdate(fn: (room: CoopRoomState | null, connected: boolean) => void): () => void;
  onRemotePos(fn: (ev: CoopRemotePosEvent) => void): () => void;
  onRemoteSkill(fn: (ev: CoopRemoteSkillEvent) => void): () => void;
  onRemoteBossHp(fn: (ev: CoopRemoteBossHpEvent) => void): () => void;
  onRemoteRevive(fn: (ev: CoopRemoteReviveEvent) => void): () => void;
}

// ---------------- Difficulty ramp ----------------

/**
 * Ambient spawn scaling. t = max(0, elapsedSec - flatUntilSec) / 60 (minutes past the flat window).
 * hpMul      = 1 + hpPerMin * t + hpQuadPerMin2 * t^2
 * damageMul  = 1 + damagePerMin * t
 * speedMul   = min(speedCap, 1 + speedPerMin * t)
 * spawnRate  = 1 + spawnRatePerMin * t   (spawn interval divided by this)
 * maxAlive   = min(maxAliveCap, maxAliveBase + maxAlivePerMin * t)
 * Keeps ramping during the final-boss count-up and in endless (unbounded except caps).
 */
export interface DifficultyRampDef {
  flatUntilSec: number;         // 300 = flat for the first 5 minutes
  /** Optional earlier start time (sec) specifically for ambient mob/elite HP ramp (default 180 = 3m). */
  hpFlatUntilSec?: number;
  hpPerMin: number;
  hpQuadPerMin2: number;
  /** Cubic term for late-game mob/elite HP pressure (15–30m & endless). */
  hpCubePerMin3?: number;
  damagePerMin: number;
  speedPerMin: number;
  speedCap: number;
  spawnRatePerMin: number;
  spawnRateCap: number;
  maxAliveBase: number;
  maxAlivePerMin: number;
  maxAliveCap: number;
  /** Ambient spawn-rate multiplier while a mid boss is alive (spec: reduced, not zero). */
  midBossSpawnMul: number;
  /** ... while the final boss is alive. */
  finalBossSpawnMul: number;
  /** Extra HP/damage multiplier applied to bosses per completed 30-min endless loop. */
  endlessLoopBossMul: number;
}

// ---------------- Bosses ----------------

export type BossId = string;
export type BossKind = 'mid' | 'final';

export type BossAttackKind =
  | 'radial_burst'   // ring of `count` projectiles around the boss
  | 'aimed_spread'   // fan of `count` projectiles at the player (spreadRad total)
  | 'spiral'         // rotating stream: `count` shots over `durationSec`
  | 'charge'         // telegraphed line dash toward the player (width = radius)
  | 'slam'           // telegraphed circle AoE (radius) at the player's position
  | 'meteor_rain'    // `count` telegraphed circles scattered around the player
  | 'nova'           // telegraphed ring/circle AoE centred on the boss (radius)
  | 'laser_sweep'    // telegraphed rotating beam from the boss (length, width = radius)
  | 'summon'         // spawns `count` x summonId minions around the boss
  | 'teleport'       // blink near the player after telegraph
  | 'pull'           // telegraphed vortex pulling the player toward the boss (radius, speed = pull px/s, durationSec)
  | 'earthquake_slam'; // titanic dual-ring ground fissure slam that briefly stuns players inside the core

export interface BossAttackDef {
  kind: BossAttackKind;
  cooldownSec: number;
  telegraphSec: number;
  /** Damage per hit (projectile / AoE). Scaled by the boss damage multiplier. */
  damage: number;
  count?: number;
  speed?: number;         // projectile speed / dash speed (px/s)
  radius?: number;        // AoE radius, beam/charge width
  length?: number;        // beam length / dash distance
  spreadRad?: number;
  durationSec?: number;   // spiral / laser sweep active time
  summonId?: EnemyArchetypeId;
  weight?: number;        // selection weight inside the phase (default 1)
}

export interface BossPhaseDef {
  /** Phase becomes active when hp/maxHp <= hpThreshold. First phase = 1. */
  hpThreshold: number;
  name?: LocalizedText;
  speedMul?: number;
  damageMul?: number;
  /** Multiplier on all attack cooldowns in this phase (e.g. 0.7 = faster). */
  cooldownMul?: number;
  attacks: BossAttackDef[];
  enraged?: boolean;
}

export interface BossDef {
  id: BossId;
  stageId: StageId;
  kind: BossKind;
  /** mid: 1..5 (spawn at order*5 min); final: 6. */
  order: number;
  name: LocalizedText;
  title: LocalizedText;            // epithet for HP bar / warning
  /** Visual fallback: drawn like this archetype until render has a bespoke look. */
  baseArchetype: EnemyArchetypeId;
  /** Optional shape override (default: the base archetype's shape). */
  shape?: EnemyArchetypeDef['shape'];
  /** Optional custom sprite key under public/sprites/bosses/<key>.webp (auto-fallback if absent). */
  spriteKey?: string;
  /** Base HP at spawn time (engine multiplies by player power estimate / endless loop). */
  hp: number;
  radius: number;
  speed: number;
  contactDamage: number;
  color: string;
  coreColor: string;
  xpValue: number;
  goldValue: number;
  phases: BossPhaseDef[];
  /** Reward chest dropped on death (mid bosses). Final boss = stage clear. */
  chestId?: RewardChestId;
  /** optional sprite path relative to BASE_URL */
  sprite?: string;
}

// ---------------- Reward chests ----------------

export type RewardChestId = string;
export type ChestTier = 'common' | 'rare' | 'epic' | 'legendary';

export type RewardKind =
  | 'multi_level_up'    // amount = number of upgrade drafts
  | 'weapon_evolution'  // amount = levels added to one owned weapon (can exceed draft cadence)
  | 'extra_slot'        // +1 weapon slot and +1 passive slot (up to 6/6)
  | 'big_gold'          // amount = base gold (scaled by gold gain)
  | 'full_heal'         // amount = fraction of max HP (1 = full)
  | 'max_hp_up'         // amount = flat max HP bonus for the run
  | 'might_up'          // amount = additive might for the run (0.1 = +10%)
  | 'magnet'            // pull every gem
  | 'revive';           // +amount revives

export interface RewardEntry {
  kind: RewardKind;
  amount: number;
  weight: number;
}

export interface RewardChestDef {
  id: RewardChestId;
  tier: ChestTier;
  name: LocalizedText;
  color: string;
  /** Always granted. */
  guaranteed: RewardEntry[];
  /** `rolls` extra weighted picks from `pool` (no duplicates). */
  rolls: number;
  pool: RewardEntry[];
}

/** Payload of GameEngineCallbacks.onChestOpen (engine pauses until acknowledgeChest()). */
export interface ChestRewardItem {
  kind: RewardKind;
  icon: string;
  title: LocalizedText;
  desc: LocalizedText;
  color?: string;
}
export interface ChestReward {
  chestId: RewardChestId;
  tier: ChestTier;
  name: LocalizedText;
  items: ChestRewardItem[];
}

// ---------------- Events ----------------

export type GameEventId = string;
export type GameEventKind =
  | 'treasure_runner'  // fleeing loot goblin: count, hp, speed; drops gold/chest on death
  | 'encirclement'     // ring of enemies closing in: count, radius, enemyId
  | 'elite_wave'       // count elites (hpMul, damageMul, enemyId?)
  | 'blood_moon'       // spawnMul + xpMul for durationSec
  | 'meteor_shower'    // telegraphed impact zones: intervalSec, radius, damage, telegraphSec
  | 'charge_shrine'    // stand in circle (radius) for chargeSec -> reward chest
  | 'supply_drop'      // chest + guard pack (count, enemyId)
  | 'curse_totem'      // destructible totem (hp); enemies buffed (buffMul) until destroyed or timeout
  | 'rift_portals'     // count spawner portals (hp, intervalSec, enemyId) to destroy
  | 'swarm_rush'       // fast weak swarm from one side: count, enemyId, speed
  | 'hazard_surge'     // stage hazard intensity x buffMul for durationSec
  | 'santa_jensen_drop' // festive Santa Jensen glides across arena scattering RTX 4090Ti GPUs!
  | 'monster_wall';    // sweeping formation of 10x HP elite wall enemies that vanish at far boundary

export interface GameEventParams {
  count?: number;
  radius?: number;
  hp?: number;               // base HP for spawned objects (totem/portal/runner), ramp-scaled
  hpMul?: number;            // elite HP multiplier
  damage?: number;
  damageMul?: number;
  speed?: number;
  enemyId?: EnemyArchetypeId;
  spawnMul?: number;
  xpMul?: number;
  intervalSec?: number;
  telegraphSec?: number;
  chargeSec?: number;
  buffMul?: number;
  goldValue?: number;
  rewardChestId?: RewardChestId;
}

export interface GameEventDef {
  id: GameEventId;
  kind: GameEventKind;
  /** 'all' = shared event; otherwise themed for these stages. */
  stages: StageId[] | 'all';
  name: LocalizedText;
  description: LocalizedText;
  icon: string;
  color: string;
  /** Max lifetime; event ends early when its objective completes. */
  durationSec: number;
  weight: number;
  /** Earliest elapsed second this event may be scheduled (e.g. avoid minute 0-1). */
  minElapsedSec?: number;
  params: GameEventParams;
}

/** Event schedule rules (engine default: 2-3 events per 5-min block, >= 25 s clear of boss spawns). */
export interface EventScheduleDef {
  minPerBlock: number;
  maxPerBlock: number;
  blockSec: number;
  bossClearanceSec: number;
  minGapSec: number;
}

// ---------------- Stage hazards & environment ----------------

export type HazardKind =
  | 'water_current'   // stage 3: directional current pushing player (+ reduced vision)
  | 'meteor_impacts'  // stage 4: telegraphed impacts (+ low-gravity drift)
  | 'divine_pillars'  // stage 5: rotating pillars / judgment rings
  | 'gravity_wells';  // stage 6: wells pulling player & enemies

export interface StageHazardParams {
  count?: number;
  damage?: number;        // per tick / per impact
  heal?: number;          // heal per tick (light beams heal variant)
  tickSec?: number;
  intervalSec?: number;   // cycle time / spawn interval
  telegraphSec?: number;
  activeSec?: number;
  speed?: number;         // sweep speed (rad/s) or lane speed (px/s)
  width?: number;
  length?: number;
  radius?: number;
  strength?: number;      // push/pull px/s
  /** Abyss: radius of visibility around the player (render darkens beyond). */
  visionRadius?: number;
  /** Lunar: velocity damping (lower = more drift). 0 disables low-gravity. */
  driftFriction?: number;
  affectsEnemies?: boolean;
  healRatio?: number;     // fraction of beams/zones that heal instead of damage (0..1)
}

export interface StageHazardDef {
  kind: HazardKind;
  name: LocalizedText;
  description: LocalizedText;
  color: string;
  accentColor: string;
  /** Hazard starts after this elapsed second (default 30). */
  startSec?: number;
  /** Intensity grows by this fraction per 5-min block (default 0.15). */
  rampPerBlock?: number;
  params: StageHazardParams;
}

export type AmbientParticleKind =
  | 'dust_motes'
  | 'neon_sparks'
  | 'bubbles'
  | 'moon_dust'
  | 'gold_petals'
  | 'star_motes';

export interface StageEnvironmentDef {
  ambient: AmbientParticleKind;
  palette: {
    ground: string;
    groundAlt: string;
    fog: string;
    light: string;        // lighting multiply tint
    accent: string;
  };
  vignette?: number;      // 0..1
}

export interface StageCampaignDef {
  /** Exactly 5 ids: spawn at elapsed 5/10/15/20/25 min. */
  midBossIds: BossId[];
  finalBossId: BossId;
  /** Event pool (shared + themed ids) used by the auto-scheduler and endless. */
  eventIds: GameEventId[];
  /**
   * Optional fixed campaign schedule (elapsed seconds). If present the engine uses it
   * verbatim for 0..1800 (must keep >= bossClearanceSec away from 300k boss moments);
   * endless repeats it modulo 1800. If absent the engine auto-schedules from eventIds.
   */
  eventSchedule?: Array<{ atSec: number; eventId: GameEventId }>;
  ramp?: Partial<DifficultyRampDef>;
  schedule?: Partial<EventScheduleDef>;
  /** Gold bonus on campaign clear (falls back to StageDef.clearGoldBonus). */
  clearGoldBonus?: number;
}

// ---------------- Render/HUD-facing runtime state ----------------

export interface BossHudInfo {
  uid: number;               // entity id
  bossId: BossId;
  name: LocalizedText;
  title: LocalizedText;
  kind: BossKind;
  hp: number;
  maxHp: number;
  phase: number;             // 1-based
  phaseCount: number;
  phaseName?: LocalizedText;
  enraged: boolean;
}

export interface BossWarningInfo {
  bossId: BossId;
  name: LocalizedText;
  title: LocalizedText;
  kind: BossKind;
  inSec: number;             // seconds until spawn (0 = spawning now)
}

export interface EventHudInfo {
  seq: number;               // unique per event instance
  id: GameEventId;
  kind: GameEventKind;
  title: LocalizedText;
  desc: LocalizedText;
  icon: string;
  color: string;
  remainingSec?: number;
  progress?: number;         // 0..1 objective progress (shrine charge, portals destroyed...)
}

export interface PerfStats {
  fps: number;
  frameMs: number;           // avg wall time per rAF frame (update + render)
  updateMs: number;          // avg sim time per frame
  renderMs: number;
  stepsPerFrame: number;
  enemies: number;
  projectiles: number;
  enemyProjectiles: number;
  pickups: number;
  effects: number;
  particles: number;
  hazards: number;
  stress: boolean;
  rendererBackend?: 'webgpu' | 'webgl' | 'canvas2d';
  props?: number;
}

export type TelegraphShape = 'circle' | 'line' | 'cone' | 'ring';

export interface TelegraphState {
  id: number;
  shape: TelegraphShape;
  x: number;
  y: number;
  angle: number;
  radius: number;            // circle/ring outer radius, cone radius
  innerRadius?: number;      // ring
  length?: number;           // line
  width?: number;            // line
  arc?: number;              // cone total angle (rad)
  progress: number;          // 0..1 (1 = about to hit)
  /** true while the attack is live and dealing damage (e.g. laser sweep, charge lane). */
  active: boolean;
  danger: boolean;           // false = beneficial (heal / shrine)
  color: string;
  source: 'boss' | 'event' | 'hazard';
  /** Optional visual styling (e.g. 'earthquake' draws dual-ring fissure telegraph). */
  style?: 'default' | 'earthquake';
}

export interface HazardState {
  id: number;
  kind: HazardKind;
  x: number;
  y: number;
  radius: number;
  angle: number;
  width: number;
  length: number;
  phase: 'warn' | 'active';
  progress: number;          // 0..1 within current phase
  dirX: number;              // push/sweep direction
  dirY: number;
  strength: number;
  heal: boolean;             // light beams heal variant
  color: string;
  accentColor: string;
}

export interface EventObjectState {
  id: number;
  eventSeq: number;
  kind: GameEventKind;
  x: number;
  y: number;
  radius: number;
  progress: number;          // 0..1 (shrine charge / totem hp / portal hp)
  color: string;
  active: boolean;           // shrine: player inside
}

export type PropKind = 'gilded_crate' | 'luminous_flower' | 'gothic_brazier';

export interface DestructiblePropEntity {
  id: number;
  kind: PropKind;
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  swayPhase: number;
  color: string;
  accentColor: string;
}

/** Extra world state the engine publishes each frame (RenderFrameState.world). */
export interface EngineWorldState {
  stageId: StageId;
  mode: RunMode;
  runPhase: RunPhase;
  timer: RunTimerState;
  /** last non-zero movement vector, normalised (8-dir sprite facing). */
  faceX: number;
  faceY: number;
  telegraphs: TelegraphState[];
  hazards: HazardState[];
  eventObjects: EventObjectState[];
  props?: DestructiblePropEntity[];
  bosses: BossHudInfo[];
  /** Abyss hazard: radius of visibility around the player in world px, null = full. */
  visionRadius: number | null;
  /** Blood moon etc.: full-screen tint colour + strength (0..1). */
  tint: { color: string; alpha: number } | null;
  reduceEffects: boolean;
  /** Active temporary player shield count (Aegis Mirrors) */
  shieldCharges?: number;
  /** Active frenzy buff timer (>0 = attack/move haste) */
  frenzyTimer?: number;
  /** Active player stun timer (>0 = briefly immobilized with overhead spinning stars) */
  playerStunTimer?: number;
  /** Periodic glowing Merchant Shrine for in-run Battlefield Shop */
  merchantShrine?: MerchantShrineState | null;
}

// ---------------- Entity types (moved from renderer.ts; renderer re-exports them) ----------------

export interface PlayerRenderState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facingX: number; // 1 (right) or -1 (left)
  /** last non-zero movement vector (normalised) for 8-dir sprites */
  faceX?: number;
  faceY?: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
  invulnTimer: number;
  walkPhase: number;
  character: CharacterDef;
  skinId?: SkinId | null;
  sprite: HTMLImageElement | null;
  spriteLoaded: boolean;
  /** 0 = Q-Chibi, 1 = Lv.20 Teen Evolution, 2 = Lv.40 Adult Evolution */
  evolutionStage?: EvolutionStage;
  /** >0 while playing the dramatic Evolution burst animation */
  evolutionAnimTimer?: number;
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
  // ---- overhaul (optional) ----
  bossKind?: BossKind;
  bossId?: BossId;
  phase?: number;            // 1-based
  phaseCount?: number;
  phaseFlash?: number;       // 0..1 decays after a phase change
  enraged?: boolean;
  elite?: boolean;
  /** curse totem buff active */
  buffed?: boolean;
  /** event object roles drawn by render (treasure runner, totem, portal) */
  role?: 'treasure_runner' | 'curse_totem' | 'rift_portal';
  /** draw scale multiplier (elites/bosses) */
  scale?: number;
  // ---- status effects ----
  burnTimer?: number;
  burnDps?: number;
  freezeTimer?: number;
  bleedTimer?: number;
  bleedDps?: number;
  bleedStacks?: number;
  shockTimer?: number;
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
  | 'prism_boomerang'
  | 'crimson_scythe'
  | 'frost_shard';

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
  | 'chest_burst'
  | 'frost_nova'
  | 'gravity_vortex'
  | 'chain_arc'
  | 'shield_reflect'
  | 'ult_supernova'
  | 'ult_dragon_judgment'
  | 'ult_codex_sanctuary'
  | 'ult_abyssal_singularity'
  | 'quake_slam';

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
  points?: Array<{ x: number; y: number }>;
  startX?: number;
  startY?: number;
  targetX?: number;
  targetY?: number;
  damage?: number;
  zoneRadius?: number;
  zoneDuration?: number;
  tickTimer?: number;
}

export type PickupKind =
  | 'xp_small'
  | 'xp_mid'
  | 'xp_large'
  | 'gold'
  | 'heal'
  | 'magnet'
  | 'chest'
  | 'nova_bomb'
  | 'buff_frenzy'
  | 'rtx_4090ti';

export interface PickupEntity {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  value: number;
  bobPhase: number;
  magnetized: boolean;
  life: number;
  /** chest pickups: which RewardChestDef to open (default common) */
  chestId?: RewardChestId;
  chestTier?: ChestTier;
}
