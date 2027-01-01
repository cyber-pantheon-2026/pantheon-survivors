import {
  accountFromTotalXp,
  addAccountXp,
  computeRunAccountXp,
  createDefaultAccount,
  getCumulativeXpForAccount,
} from '../data/account';
import {
  createFreshDailyQuests,
  DAILY_QUEST_DEFS,
  GACHA_FIRST_CLEAR_KEYS,
  GACHA_MAX_STAR_GOLD_CONVERT,
  GACHA_MAX_STARS,
  getLocalDateKey,
  PLAYABLE_GACHA_POOL,
} from '../data/gacha';
import {
  getDefaultShopState,
  getShopItemById,
  getShopItemCost,
  getShopItemRank,
  getTotalSpentShopGold,
  isShopItemPrerequisitesMet,
} from '../data/shop';
import { STAGES } from '../data/stages';
import {
  getTalentCost,
  getTotalSpentTalentGold,
  TALENTS,
} from '../data/talents';
import {
  DEFAULT_LOBBY_BG_ID,
  GACHA_BG_DUPE_GOLD,
  LOBBY_BACKGROUNDS,
} from '../data/lobbyBackgrounds';
import {
  GACHA_SKIN_DUPE_GOLD,
  HERO_SKINS,
  KNOWN_SKIN_IDS,
  getSkinById,
} from '../data/skins';
import type {
  AccountProgress,
  BackgroundGachaPullResult,
  CameraFovMode,
  CharacterId,
  DailyQuestProgress,
  GachaPullResult,
  GachaSaveState,
  LobbyBackgroundId,
  Locale,
  MusicGachaPullResult,
  RunResult,
  SaveData,
  ShopItemId,
  ShopSaveState,
  SkinGachaPullResult,
  SkinId,
  StageClearRecord,
  StageDef,
  StageId,
  StageProgress,
  TalentId,
} from '../types/game';

export const SAVE_STORAGE_KEY = 'pantheon_survivors_save_v1';

/**
 * v1: legacy "Stage 1-5 + Endless" (stageRecords / endlessRecord only).
 * v2: per-stage campaign/endless progression (`stageProgress`). The storage key
 *     stays the same; v1 data is migrated in `sanitizeSaveData`.
 */
const CURRENT_SAVE_VERSION = 2;

// ---------------------------------------------------------------------------
// Campaign progression (spec §1)
// ---------------------------------------------------------------------------

export type RunModeId = 'campaign' | 'endless';

export interface ProgressUnlock {
  kind: RunModeId;
  stageId: StageId;
}

/** Stages in campaign order (Stage 1 → Stage 6). */
export function getCampaignOrder(): StageDef[] {
  return [...STAGES].sort((a, b) => a.index - b.index);
}

export interface StageStarRewardTier {
  tier: 1 | 2 | 3;
  minSec: number;
  requireVictory?: boolean;
  keys: number;
  gold: number;
  accountXp: number;
}

/**
 * Wave 2 — 3-Star Stage Clear System (20 Keys + 8,700 Gold + 3,350 Account XP per stage!):
 *   ★1 (10:00 survived): +5 Keys, +1,200 Gold, +450 Account XP
 *   ★2 (20:00 survived): +5 Keys, +2,500 Gold, +900 Account XP
 *   ★3 (30:00 clear):    +10 Keys, +5,000 Gold, +2,000 Account XP
 */
export const STAGE_STAR_REWARDS: readonly StageStarRewardTier[] = [
  { tier: 1, minSec: 600, keys: 5, gold: 1200, accountXp: 450 },
  { tier: 2, minSec: 1200, keys: 5, gold: 2500, accountXp: 900 },
  { tier: 3, minSec: 1800, requireVictory: true, keys: 10, gold: 5000, accountXp: 2000 },
];

export function createEmptyProgress(): StageProgress {
  return {
    cleared: false,
    bestClearTimeSec: 0,
    endlessUnlocked: false,
    endlessBestSec: 0,
    endlessBestKills: 0,
    bestStars: 0,
    claimedStarTiers: [],
  };
}

export function getStageStars(save: SaveData, stageId: string): 0 | 1 | 2 | 3 {
  const prog = getStageProgress(save, stageId);
  if (prog.cleared) return 3;
  const s = prog.bestStars ?? 0;
  return (s >= 3 ? 3 : s === 2 ? 2 : s === 1 ? 1 : 0) as 0 | 1 | 2 | 3;
}

export function getStageUnclaimedStarKeys(save: SaveData, stageId: string): number {
  const prog = getStageProgress(save, stageId);
  const claimed = new Set<number>(prog.claimedStarTiers ?? []);
  // Back-compat: if stage was cleared under legacy first-clear system, tier 3 already gave 10 keys
  const legacyClaimed = (save.gacha?.claimedFirstClearKeyStages ?? []).includes(stageId as StageId);
  let remaining = 0;
  for (const r of STAGE_STAR_REWARDS) {
    if (claimed.has(r.tier)) continue;
    if (r.tier === 3 && legacyClaimed) continue;
    remaining += r.keys;
  }
  return remaining;
}

export function getStageProgress(save: SaveData, stageId: string): StageProgress {
  return save.stageProgress?.[stageId] ?? createEmptyProgress();
}

function getPreviousStage(stageId: string): StageDef | null {
  const order = getCampaignOrder();
  const idx = order.findIndex((s) => s.id === stageId);
  return idx > 0 ? order[idx - 1] : null;
}

/** Stage 1 is always open; Stage N opens once Stage N-1 Campaign is cleared. */
export function isCampaignUnlocked(save: SaveData, stageId: string): boolean {
  const order = getCampaignOrder();
  const idx = order.findIndex((s) => s.id === stageId);
  if (idx < 0) return false;
  if (idx === 0) return true;
  if (getStageProgress(save, stageId).cleared) return true;
  const prev = order[idx - 1];
  return getStageProgress(save, prev.id).cleared;
}

/** Stage N Endless opens once Stage N Campaign is cleared. */
export function isEndlessUnlocked(save: SaveData, stageId: string): boolean {
  const p = getStageProgress(save, stageId);
  return p.endlessUnlocked || p.cleared;
}

export function isModeUnlocked(
  save: SaveData,
  stageId: string,
  mode: RunModeId,
): boolean {
  return mode === 'endless'
    ? isEndlessUnlocked(save, stageId)
    : isCampaignUnlocked(save, stageId);
}

/** The stage whose campaign clear is required to open `stageId` (null for Stage 1). */
export function getUnlockRequirement(stageId: string): StageDef | null {
  return getPreviousStage(stageId);
}

export function countClearedStages(save: SaveData): number {
  return getCampaignOrder().filter((s) => getStageProgress(save, s.id).cleared).length;
}

/** Everything that is unlocked in `after` but was not in `before`. */
export function diffUnlocks(before: SaveData, after: SaveData): ProgressUnlock[] {
  const out: ProgressUnlock[] = [];
  for (const stage of getCampaignOrder()) {
    if (!isCampaignUnlocked(before, stage.id) && isCampaignUnlocked(after, stage.id)) {
      out.push({ kind: 'campaign', stageId: stage.id });
    }
    if (!isEndlessUnlocked(before, stage.id) && isEndlessUnlocked(after, stage.id)) {
      out.push({ kind: 'endless', stageId: stage.id });
    }
  }
  return out;
}

function sanitizeProgressEntry(raw: unknown): StageProgress | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const cleared = r.cleared === true;
  const rawStars = toSafeInt(r.bestStars, cleared ? 3 : 0, 0);
  const bestStars = (cleared ? 3 : Math.min(3, rawStars)) as 0 | 1 | 2 | 3;
  const claimedStarTiers = Array.isArray(r.claimedStarTiers)
    ? Array.from(
        new Set(
          r.claimedStarTiers
            .map((v) => toSafeInt(v, 0, 0))
            .filter((v) => v === 1 || v === 2 || v === 3),
        ),
      ).sort((a, b) => a - b)
    : [];
  return {
    cleared,
    bestClearTimeSec: toSafeInt(r.bestClearTimeSec, 0, 0),
    endlessUnlocked: r.endlessUnlocked === true || cleared,
    endlessBestSec: toSafeInt(r.endlessBestSec, 0, 0),
    endlessBestKills: toSafeInt(r.endlessBestKills, 0, 0),
    bestStars,
    claimedStarTiers,
  };
}

/**
 * Builds per-stage progress from (a) an existing v2 `stageProgress` map and
 * (b) legacy v1 fields: a legacy `stageRecords[id].cleared` maps to a cleared
 * campaign (+ endless unlocked); the legacy global Endless (Astral Rift) best
 * time is carried over as the Stage 6 endless best (without unlocking it).
 */
function buildStageProgress(
  rawProgress: unknown,
  stageRecords: Record<string, StageClearRecord>,
  legacyEndlessBestSec: number,
  legacyEndlessBestKills: number,
): Record<string, StageProgress> {
  const out: Record<string, StageProgress> = {};
  const known = new Set(getCampaignOrder().map((s) => s.id as string));
  if (rawProgress && typeof rawProgress === 'object' && !Array.isArray(rawProgress)) {
    for (const [id, entry] of Object.entries(rawProgress as Record<string, unknown>)) {
      if (!known.has(id)) continue;
      const p = sanitizeProgressEntry(entry);
      if (p) out[id] = p;
    }
  }
  for (const [id, rec] of Object.entries(stageRecords)) {
    if (!rec.cleared || !known.has(id)) continue;
    const p = out[id] ?? createEmptyProgress();
    out[id] = { ...p, cleared: true, endlessUnlocked: true };
  }
  const order = getCampaignOrder();
  const rift = order[order.length - 1];
  if (rift && (legacyEndlessBestSec > 0 || legacyEndlessBestKills > 0)) {
    const p = out[rift.id] ?? createEmptyProgress();
    out[rift.id] = {
      ...p,
      endlessBestSec: Math.max(p.endlessBestSec, legacyEndlessBestSec),
      endlessBestKills: Math.max(p.endlessBestKills, legacyEndlessBestKills),
    };
  }
  return out;
}

function minPositive(a: number, b: number): number {
  if (a <= 0) return b;
  if (b <= 0) return a;
  return Math.min(a, b);
}

function mergeProgress(
  a: Record<string, StageProgress> | undefined,
  b: Record<string, StageProgress> | undefined,
): Record<string, StageProgress> {
  const out: Record<string, StageProgress> = {};
  const ids = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const id of ids) {
    const pa = a?.[id] ?? createEmptyProgress();
    const pb = b?.[id] ?? createEmptyProgress();
    const mergedStars = Math.max(
      pa.cleared ? 3 : (pa.bestStars ?? 0),
      pb.cleared ? 3 : (pb.bestStars ?? 0),
    ) as 0 | 1 | 2 | 3;
    const mergedTiers = Array.from(
      new Set([...(pa.claimedStarTiers ?? []), ...(pb.claimedStarTiers ?? [])]),
    ).sort((x, y) => x - y);
    out[id] = {
      cleared: pa.cleared || pb.cleared,
      bestClearTimeSec: minPositive(pa.bestClearTimeSec, pb.bestClearTimeSec),
      endlessUnlocked: pa.endlessUnlocked || pb.endlessUnlocked,
      endlessBestSec: Math.max(pa.endlessBestSec, pb.endlessBestSec),
      endlessBestKills: Math.max(pa.endlessBestKills, pb.endlessBestKills),
      bestStars: mergedStars,
      claimedStarTiers: mergedTiers,
    };
  }
  return out;
}
const VALID_LOCALES: Locale[] = ['zh-TW', 'en', 'ja'];
const VALID_CAMERA_FOVS: CameraFovMode[] = ['wide', 'normal', 'narrow'];

export function getDefaultCameraFov(): CameraFovMode {
  if (typeof window !== 'undefined' && window.innerWidth <= 768) {
    return 'wide';
  }
  return 'normal';
}

export function sanitizeCameraFov(raw: unknown): CameraFovMode {
  if (typeof raw === 'string' && VALID_CAMERA_FOVS.includes(raw as CameraFovMode)) {
    return raw as CameraFovMode;
  }
  return getDefaultCameraFov();
}

function createDefaultTalents(): Record<TalentId, number> {
  return {
    maxHp: 0,
    might: 0,
    moveSpeed: 0,
    magnet: 0,
    goldGain: 0,
    cooldown: 0,
    armor: 0,
    revival: 0,
    treasure_luck: 0,
    lv_crit_mastery: 0,
    lv_flat_power: 0,
    lv_area_domain: 0,
    lv_xp_wisdom: 0,
    lv_gold_fortune: 0,
    lv_overdrive_haste: 0,
    lv_magnet_flux: 0,
    lv_pantheon_apex: 0,
    lv_hp_regen: 0,
    lv_dash_agility: 0,
    lv_vital_bastion: 0,
    lv_luck_clover: 0,
    lv_vampiric_siphon: 0,
    lv_atk_tempo: 0,
    lv_swift_reflex: 0,
    lv_iron_skin: 0,
    lv_crit_damage: 0,
    lv_xp_scholars: 0,
    lv_crimson_frenzy: 0,
    lv_dash_surge: 0,
    lv_treasure_hunter: 0,
    lv_starlight_surge: 0,
    lv_arcane_reservoir: 0,
    lv_blood_eclipse: 0,
    lv_titan_heart: 0,
    lv_celestial_aegis: 0,
    lv_omega_catalyst: 0,
    lv_eternal_sovereign: 0,
  };
}

function sanitizeTalents(raw: unknown): Record<TalentId, number> {
  const talents = createDefaultTalents();
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const rawTalents = raw as Record<string, unknown>;
    for (const def of TALENTS) {
      const rank = toSafeInt(rawTalents[def.id], 0, 0);
      talents[def.id] = Math.min(def.maxRank, rank);
    }
  }
  return talents;
}

function mergeTalents(
  local: Record<TalentId, number> | undefined,
  remote: Record<TalentId, number> | undefined,
  preferRemote: boolean,
): Record<TalentId, number> {
  return sanitizeTalents(preferRemote ? remote : local);
}

function getDefaultUnlockedCharacters(): CharacterId[] {
  return ['gemini'];
}

const KNOWN_STAGE_IDS = new Set<string>(STAGES.map((s) => s.id));

const KNOWN_BG_IDS = new Set<string>(LOBBY_BACKGROUNDS.map((b) => b.id));

function createDefaultGachaState(dateKey = getLocalDateKey()): GachaSaveState {
  return {
    keys: 0,
    characterStars: { gemini: 0 },
    totalPulls: 0,
    claimedFirstClearKeyStages: [],
    dailyQuestDate: dateKey,
    dailyQuests: createFreshDailyQuests(dateKey),
    unlockedBackgrounds: [DEFAULT_LOBBY_BG_ID],
    equippedBackgroundId: DEFAULT_LOBBY_BG_ID,
    unlockedSkins: [],
    equippedSkins: {},
    unlockedBgms: [],
    equippedMenuBgm: null,
  };
}

function sanitizeDailyQuests(
  rawQuests: unknown,
  dateKey: string,
): DailyQuestProgress[] {
  const byId = new Map<string, Record<string, unknown>>();
  if (Array.isArray(rawQuests)) {
    for (const q of rawQuests) {
      if (q && typeof q === 'object' && !Array.isArray(q)) {
        const rec = q as Record<string, unknown>;
        if (typeof rec.id === 'string') {
          byId.set(rec.id, rec);
        }
      }
    }
  }
  return DAILY_QUEST_DEFS.map((def) => {
    const rec = byId.get(def.id);
    if (!rec || rec.dateKey !== dateKey) {
      return {
        id: def.id,
        dateKey,
        progress: 0,
        target: def.target,
        rewardKeys: def.rewardKeys,
        claimed: false,
      };
    }
    return {
      id: def.id,
      dateKey,
      progress: Math.min(def.target, toSafeInt(rec.progress, 0, 0)),
      target: def.target,
      rewardKeys: def.rewardKeys,
      claimed: rec.claimed === true,
    };
  });
}

function sanitizeGachaState(raw: unknown): GachaSaveState {
  const today = getLocalDateKey();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultGachaState(today);
  }
  const r = raw as Record<string, unknown>;

  const characterStars: Partial<Record<CharacterId, number>> = { gemini: 0 };
  if (
    r.characterStars &&
    typeof r.characterStars === 'object' &&
    !Array.isArray(r.characterStars)
  ) {
    for (const [id, rawStars] of Object.entries(
      r.characterStars as Record<string, unknown>,
    )) {
      if (!id) continue;
      characterStars[id] = Math.min(GACHA_MAX_STARS, toSafeInt(rawStars, 0, 0));
    }
  }

  const claimedSet = new Set<StageId>();
  if (Array.isArray(r.claimedFirstClearKeyStages)) {
    for (const st of r.claimedFirstClearKeyStages) {
      if (typeof st === 'string' && KNOWN_STAGE_IDS.has(st)) {
        claimedSet.add(st as StageId);
      }
    }
  }

  const storedDate =
    typeof r.dailyQuestDate === 'string' && r.dailyQuestDate.length > 0
      ? r.dailyQuestDate
      : today;
  const effectiveDate = storedDate === today ? storedDate : today;
  const dailyQuests =
    storedDate === today
      ? sanitizeDailyQuests(r.dailyQuests, today)
      : createFreshDailyQuests(today);

  const unlockedBgSet = new Set<LobbyBackgroundId>([DEFAULT_LOBBY_BG_ID]);
  if (Array.isArray(r.unlockedBackgrounds)) {
    for (const bg of r.unlockedBackgrounds) {
      if (typeof bg === 'string' && KNOWN_BG_IDS.has(bg)) {
        unlockedBgSet.add(bg as LobbyBackgroundId);
      }
    }
  }
  const rawEqBg = typeof r.equippedBackgroundId === 'string' ? r.equippedBackgroundId : DEFAULT_LOBBY_BG_ID;
  const equippedBackgroundId: LobbyBackgroundId = unlockedBgSet.has(rawEqBg as LobbyBackgroundId)
    ? (rawEqBg as LobbyBackgroundId)
    : DEFAULT_LOBBY_BG_ID;

  const unlockedSkinSet = new Set<SkinId>();
  if (Array.isArray(r.unlockedSkins)) {
    for (const sk of r.unlockedSkins) {
      if (typeof sk === 'string' && KNOWN_SKIN_IDS.has(sk)) {
        unlockedSkinSet.add(sk);
      }
    }
  }
  const equippedSkins: Partial<Record<CharacterId, SkinId | null>> = {};
  if (r.equippedSkins && typeof r.equippedSkins === 'object' && !Array.isArray(r.equippedSkins)) {
    for (const [cid, sk] of Object.entries(r.equippedSkins as Record<string, unknown>)) {
      if (!cid) continue;
      if (typeof sk === 'string' && unlockedSkinSet.has(sk)) {
        equippedSkins[cid] = sk;
      } else {
        equippedSkins[cid] = null;
      }
    }
  }

  const unlockedBgmSet = new Set<string>();
  if (Array.isArray(r.unlockedBgms)) {
    for (const tid of r.unlockedBgms) {
      if (typeof tid === 'string' && tid.trim().length > 0) {
        unlockedBgmSet.add(tid.trim());
      }
    }
  }
  const rawEqBgm = typeof r.equippedMenuBgm === 'string' && r.equippedMenuBgm.trim().length > 0
    ? r.equippedMenuBgm.trim()
    : null;

  return {
    keys: toSafeInt(r.keys, 0, 0),
    characterStars,
    totalPulls: toSafeInt(r.totalPulls, 0, 0),
    claimedFirstClearKeyStages: Array.from(claimedSet),
    dailyQuestDate: effectiveDate,
    dailyQuests,
    unlockedBackgrounds: Array.from(unlockedBgSet),
    equippedBackgroundId,
    unlockedSkins: Array.from(unlockedSkinSet),
    equippedSkins,
    unlockedBgms: Array.from(unlockedBgmSet),
    equippedMenuBgm: rawEqBgm,
  };
}

function mergeGachaState(
  local: GachaSaveState | undefined,
  remote: GachaSaveState | undefined,
): GachaSaveState {
  const today = getLocalDateKey();
  const a = sanitizeGachaState(local);
  const b = sanitizeGachaState(remote);

  const characterStars: Partial<Record<CharacterId, number>> = { gemini: 0 };
  const starKeys = new Set<CharacterId>([
    ...Object.keys(a.characterStars),
    ...Object.keys(b.characterStars),
  ]);
  for (const id of starKeys) {
    characterStars[id] = Math.min(
      GACHA_MAX_STARS,
      Math.max(a.characterStars[id] ?? 0, b.characterStars[id] ?? 0),
    );
  }

  const claimedFirstClearKeyStages = Array.from(
    new Set<StageId>([
      ...a.claimedFirstClearKeyStages,
      ...b.claimedFirstClearKeyStages,
    ]),
  );

  const totalPulls = Math.max(a.totalPulls, b.totalPulls);
  let keys: number;
  if (b.totalPulls > a.totalPulls) {
    keys = b.keys;
  } else if (a.totalPulls > b.totalPulls) {
    keys = a.keys;
  } else {
    keys = Math.max(a.keys, b.keys);
  }

  const aQuests =
    a.dailyQuestDate === today ? a.dailyQuests : createFreshDailyQuests(today);
  const bQuests =
    b.dailyQuestDate === today ? b.dailyQuests : createFreshDailyQuests(today);
  const dailyQuests: DailyQuestProgress[] = DAILY_QUEST_DEFS.map((def) => {
    const qa = aQuests.find((q) => q.id === def.id);
    const qb = bQuests.find((q) => q.id === def.id);
    return {
      id: def.id,
      dateKey: today,
      progress: Math.min(
        def.target,
        Math.max(qa?.progress ?? 0, qb?.progress ?? 0),
      ),
      target: def.target,
      rewardKeys: def.rewardKeys,
      claimed: Boolean(qa?.claimed || qb?.claimed),
    };
  });

  const unlockedBackgrounds = Array.from(
    new Set<LobbyBackgroundId>([
      DEFAULT_LOBBY_BG_ID,
      ...(a.unlockedBackgrounds ?? []),
      ...(b.unlockedBackgrounds ?? []),
    ]),
  );
  const equippedBackgroundId: LobbyBackgroundId =
    a.equippedBackgroundId && unlockedBackgrounds.includes(a.equippedBackgroundId)
      ? a.equippedBackgroundId
      : b.equippedBackgroundId && unlockedBackgrounds.includes(b.equippedBackgroundId)
        ? b.equippedBackgroundId
        : DEFAULT_LOBBY_BG_ID;

  return {
    keys,
    characterStars,
    totalPulls,
    claimedFirstClearKeyStages,
    dailyQuestDate: today,
    dailyQuests,
    unlockedBackgrounds,
    equippedBackgroundId,
  };
}

function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return 'zh-TW';
  const lang = (navigator.language || '').toLowerCase();
  if (lang.startsWith('ja')) return 'ja';
  if (lang.startsWith('zh')) return 'zh-TW';
  return 'en';
}

function sanitizeShopState(raw: unknown): ShopSaveState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return getDefaultShopState();
  }
  const r = raw as Record<string, unknown>;

  const ownedSet = new Set<ShopItemId>();
  if (Array.isArray(r.owned)) {
    for (const id of r.owned) {
      if (typeof id !== 'string') continue;
      const def = getShopItemById(id as ShopItemId);
      if (def && def.category !== 'consumable') {
        ownedSet.add(def.id);
      }
    }
  }

  const consumables: Partial<Record<ShopItemId, number>> = {};
  if (r.consumables && typeof r.consumables === 'object' && !Array.isArray(r.consumables)) {
    for (const [id, rawQty] of Object.entries(r.consumables as Record<string, unknown>)) {
      const def = getShopItemById(id as ShopItemId);
      if (!def || def.category !== 'consumable') continue;
      const qty = Math.min(def.maxQuantity, toSafeInt(rawQty, 0, 0));
      if (qty > 0) {
        consumables[def.id] = qty;
      }
    }
  }

  const ranks: Partial<Record<ShopItemId, number>> = {};
  if (r.ranks && typeof r.ranks === 'object' && !Array.isArray(r.ranks)) {
    for (const [id, rawRank] of Object.entries(r.ranks as Record<string, unknown>)) {
      const def = getShopItemById(id as ShopItemId);
      if (!def || def.category === 'consumable') continue;
      const rank = Math.min(def.maxQuantity, toSafeInt(rawRank, 0, 0));
      if (rank > 0) {
        ownedSet.add(def.id);
        if (def.maxQuantity > 1) {
          ranks[def.id] = rank;
        }
      }
    }
  }

  // Ensure multi-rank permanent items present in `owned` have at least rank 1 in `ranks`
  for (const id of ownedSet) {
    const def = getShopItemById(id);
    if (def && def.category !== 'consumable' && def.maxQuantity > 1 && !(id in ranks)) {
      ranks[id] = 1;
    }
  }

  const enabledSet = new Set<ShopItemId>();
  if (Array.isArray(r.enabled)) {
    for (const id of r.enabled) {
      if (typeof id !== 'string') continue;
      const def = getShopItemById(id as ShopItemId);
      if (!def) continue;
      if (def.category === 'consumable') {
        if ((consumables[def.id] ?? 0) > 0) {
          enabledSet.add(def.id);
        }
      } else if (ownedSet.has(def.id)) {
        enabledSet.add(def.id);
      }
    }
  }

  // Permanent relics, armory masteries, ultra blueprints, skills & fusions are always active once owned
  for (const id of ownedSet) {
    const def = getShopItemById(id);
    if (
      def &&
      (def.category === 'relic' ||
        def.category === 'armory' ||
        def.category === 'ultra' ||
        def.category === 'skill' ||
        def.category === 'fusion')
    ) {
      enabledSet.add(id);
    }
  }

  return {
    owned: Array.from(ownedSet),
    enabled: Array.from(enabledSet),
    consumables,
    ranks,
  };
}

function mergeShopState(
  local: ShopSaveState | undefined,
  remote: ShopSaveState | undefined,
): ShopSaveState {
  const a = sanitizeShopState(local);
  const b = sanitizeShopState(remote);

  const owned = Array.from(new Set<ShopItemId>([...a.owned, ...b.owned]));

  const consumables: Partial<Record<ShopItemId, number>> = {};
  const consumableIds = new Set<ShopItemId>([
    ...(Object.keys(a.consumables) as ShopItemId[]),
    ...(Object.keys(b.consumables) as ShopItemId[]),
  ]);
  for (const id of consumableIds) {
    const def = getShopItemById(id);
    if (!def || def.category !== 'consumable') continue;
    const qty = Math.min(
      def.maxQuantity,
      Math.max(a.consumables[id] ?? 0, b.consumables[id] ?? 0),
    );
    if (qty > 0) {
      consumables[id] = qty;
    }
  }

  const ranks: Partial<Record<ShopItemId, number>> = {};
  const rankIds = new Set<ShopItemId>([
    ...owned,
    ...(Object.keys(a.ranks ?? {}) as ShopItemId[]),
    ...(Object.keys(b.ranks ?? {}) as ShopItemId[]),
  ]);
  for (const id of rankIds) {
    const def = getShopItemById(id);
    if (!def || def.category === 'consumable' || def.maxQuantity <= 1) continue;
    const rank = Math.min(
      def.maxQuantity,
      Math.max(getShopItemRank(a, id), getShopItemRank(b, id)),
    );
    if (rank > 0) {
      ranks[id] = rank;
    }
  }

  const aOwned = new Set(a.owned);
  const aEnabled = new Set(a.enabled);
  const bEnabled = new Set(b.enabled);
  const enabledSet = new Set<ShopItemId>();

  for (const id of owned) {
    const def = getShopItemById(id);
    if (!def) continue;
    if (
      def.category === 'relic' ||
      def.category === 'armory' ||
      def.category === 'ultra' ||
      def.category === 'skill' ||
      def.category === 'fusion'
    ) {
      enabledSet.add(id);
    } else if (def.category === 'modifier') {
      // Preserve local toggle if local owned it; otherwise inherit remote toggle
      const isEnabled = aOwned.has(id) ? aEnabled.has(id) : bEnabled.has(id);
      if (isEnabled) enabledSet.add(id);
    }
  }

  for (const [rawId, qty] of Object.entries(consumables)) {
    const id = rawId as ShopItemId;
    if (!qty || qty <= 0) continue;
    const hadLocalStock = (a.consumables[id] ?? 0) > 0;
    const isArmed = hadLocalStock ? aEnabled.has(id) : bEnabled.has(id);
    if (isArmed) enabledSet.add(id);
  }

  return {
    owned,
    enabled: Array.from(enabledSet),
    consumables,
    ranks,
  };
}

function sanitizeAccountProgress(raw: unknown): AccountProgress {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultAccount();
  }
  const r = raw as Record<string, unknown>;
  const rawTotal = toSafeInt(r.totalXp, 0, 0);
  const rawLevel = toSafeInt(r.level, 1, 1);
  const rawXp = toSafeInt(r.xp, 0, 0);
  const reconstructedTotal = getCumulativeXpForAccount({
    level: rawLevel,
    xp: rawXp,
    totalXp: rawTotal,
  });
  return accountFromTotalXp(Math.max(rawTotal, reconstructedTotal));
}

export function getAccountProgress(save: SaveData): AccountProgress {
  return sanitizeAccountProgress(save.account);
}

function mergeAccountProgress(
  local: AccountProgress | undefined,
  remote: AccountProgress | undefined,
): AccountProgress {
  const a = sanitizeAccountProgress(local);
  const b = sanitizeAccountProgress(remote);
  return accountFromTotalXp(Math.max(a.totalXp, b.totalXp));
}

export function createDefaultSave(): SaveData {
  return {
    version: CURRENT_SAVE_VERSION,
    updatedAt: Date.now(),
    gold: 0,
    totalGoldEarned: 0,
    totalKills: 0,
    totalRuns: 0,
    talents: createDefaultTalents(),
    stageRecords: {},
    endlessRecord: {
      bestTimeSec: 0,
      bestKills: 0,
      bestLevel: 0,
      bestCharacter: null,
    },
    stageProgress: {},
    shop: getDefaultShopState(),
    account: createDefaultAccount(),
    gacha: createDefaultGachaState(),
    starterGiftClaimed: false,
    dailyCheckIn: undefined,
    unlockedCharacters: getDefaultUnlockedCharacters(),
    settings: {
      locale: detectBrowserLocale(),
      muted: false,
      volume: 0.65,
      bgmMuted: false,
      bgmVolume: 0.45,
      googleClientId: '',
      reduceEffects: false,
      backgroundRun: false,
      cameraFov: getDefaultCameraFov(),
    },
  };
}

function toSafeInt(value: unknown, fallback = 0, min = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.floor(n));
}

function toSafeNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeSaveData(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }

  const obj = raw as Record<string, unknown>;
  const defaults = createDefaultSave();

  // Require at least one recognizable save field so random JSON objects are rejected
  const hasKnownKey =
    'gold' in obj ||
    'talents' in obj ||
    'stageRecords' in obj ||
    'version' in obj ||
    'stageProgress' in obj ||
    'shop' in obj ||
    'account' in obj ||
    'gacha' in obj ||
    'settings' in obj;
  if (!hasKnownKey) {
    return null;
  }

  // Talents
  const talents = sanitizeTalents(obj.talents);

  // Stage Records
  const stageRecords: Record<string, StageClearRecord> = {};
  if (
    obj.stageRecords &&
    typeof obj.stageRecords === 'object' &&
    !Array.isArray(obj.stageRecords)
  ) {
    for (const [stageId, rec] of Object.entries(
      obj.stageRecords as Record<string, unknown>,
    )) {
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      const r = rec as Record<string, unknown>;
      const clearedWith = Array.isArray(r.clearedWith)
        ? Array.from(
            new Set(
              r.clearedWith.filter(
                (id): id is string => typeof id === 'string' && id.length > 0,
              ),
            ),
          )
        : [];
      stageRecords[stageId] = {
        cleared: Boolean(r.cleared),
        bestTimeSec: toSafeInt(r.bestTimeSec, 0, 0),
        bestKills: toSafeInt(r.bestKills, 0, 0),
        clearedWith,
      };
    }
  }

  // Endless Record
  const rawEndless =
    obj.endlessRecord &&
    typeof obj.endlessRecord === 'object' &&
    !Array.isArray(obj.endlessRecord)
      ? (obj.endlessRecord as Record<string, unknown>)
      : {};
  const endlessRecord = {
    bestTimeSec: toSafeInt(rawEndless.bestTimeSec, 0, 0),
    bestKills: toSafeInt(rawEndless.bestKills, 0, 0),
    bestLevel: toSafeInt(rawEndless.bestLevel, 0, 0),
    bestCharacter:
      typeof rawEndless.bestCharacter === 'string' &&
      rawEndless.bestCharacter.length > 0
        ? rawEndless.bestCharacter
        : null,
  };

  // Gacha & Unlocked Characters:
  // If save predates Gacha (`obj.gacha` absent), initialize fresh Gacha with ONLY Gemini unlocked
  // so other heroines appear as mysterious locked silhouettes until summoned with free keys.
  const hasGachaField = Boolean(
    obj.gacha && typeof obj.gacha === 'object' && !Array.isArray(obj.gacha),
  );
  const gacha = hasGachaField
    ? sanitizeGachaState(obj.gacha)
    : createDefaultGachaState();

  const unlockedSet = new Set<CharacterId>(getDefaultUnlockedCharacters());
  if (hasGachaField) {
    if (Array.isArray(obj.unlockedCharacters)) {
      for (const id of obj.unlockedCharacters) {
        if (typeof id === 'string' && id.length > 0) {
          unlockedSet.add(id);
        }
      }
    }
    for (const id of Object.keys(gacha.characterStars)) {
      if (id.length > 0) {
        unlockedSet.add(id);
      }
    }
  }

  // Settings
  const rawSettings =
    obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
      ? (obj.settings as Record<string, unknown>)
      : {};
  const localeCandidate = rawSettings.locale as Locale;
  const locale: Locale = VALID_LOCALES.includes(localeCandidate)
    ? localeCandidate
    : defaults.settings.locale;

  const isLegacyV1 =
    toSafeInt(obj.version, 1, 0) < 2 ||
    !obj.stageProgress ||
    typeof obj.stageProgress !== 'object' ||
    Array.isArray(obj.stageProgress);

  const shop = sanitizeShopState(obj.shop);
  const account = sanitizeAccountProgress(obj.account);

  const gold = toSafeInt(obj.gold, 0, 0);
  const spent = getTotalSpentTalentGold(talents) + getTotalSpentShopGold(shop);
  const totalGoldEarned = Math.max(
    toSafeInt(obj.totalGoldEarned, 0, 0),
    gold + spent,
  );

  const rawCheckIn =
    obj.dailyCheckIn && typeof obj.dailyCheckIn === 'object' && !Array.isArray(obj.dailyCheckIn)
      ? (obj.dailyCheckIn as Record<string, unknown>)
      : null;
  const dailyCheckIn =
    rawCheckIn && typeof rawCheckIn.monthKey === 'string' && rawCheckIn.monthKey.length >= 7
      ? {
          monthKey: rawCheckIn.monthKey,
          claimedDays: Array.isArray(rawCheckIn.claimedDays)
            ? Array.from(
                new Set(
                  rawCheckIn.claimedDays
                    .map((d) => toSafeInt(d, 0, 0))
                    .filter((d) => d >= 1 && d <= 31),
                ),
              ).sort((a, b) => a - b)
            : [],
          claimedMilestones: Array.isArray(rawCheckIn.claimedMilestones)
            ? Array.from(
                new Set(
                  rawCheckIn.claimedMilestones
                    .map((d) => toSafeInt(d, 0, 0))
                    .filter((d) => d >= 1 && d <= 31),
                ),
              ).sort((a, b) => a - b)
            : [],
        }
      : undefined;

  return {
    version: CURRENT_SAVE_VERSION,
    updatedAt: toSafeInt(obj.updatedAt, Date.now(), 0),
    gold,
    totalGoldEarned,
    totalKills: toSafeInt(obj.totalKills, 0, 0),
    totalRuns: toSafeInt(obj.totalRuns, 0, 0),
    talents,
    stageRecords,
    endlessRecord,
    starterGiftClaimed: obj.starterGiftClaimed === true,
    dailyCheckIn,
    stageProgress: buildStageProgress(
      obj.stageProgress,
      stageRecords,
      // Fold the legacy global Endless best into Stage 6 only when migrating a v1 save.
      isLegacyV1 ? endlessRecord.bestTimeSec : 0,
      isLegacyV1 ? endlessRecord.bestKills : 0,
    ),
    shop,
    account,
    gacha,
    unlockedCharacters: Array.from(unlockedSet),
    settings: {
      locale,
      muted: Boolean(rawSettings.muted),
      volume: toSafeNumber(rawSettings.volume, 0.65, 0, 1),
      bgmMuted: Boolean(rawSettings.bgmMuted),
      bgmVolume: toSafeNumber(rawSettings.bgmVolume, 0.45, 0, 1),
      googleClientId:
        typeof rawSettings.googleClientId === 'string'
          ? rawSettings.googleClientId.trim()
          : '',
      reduceEffects: Boolean(rawSettings.reduceEffects),
      backgroundRun: Boolean(rawSettings.backgroundRun),
      cameraFov: sanitizeCameraFov(rawSettings.cameraFov),
    },
  };
}

export function loadSave(): SaveData {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultSave();
  }
  try {
    const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSaveData(parsed) ?? createDefaultSave();
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const toStore: SaveData = {
      ...save,
      version: CURRENT_SAVE_VERSION,
      updatedAt: save.updatedAt || Date.now(),
    };
    window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    // Ignore storage quota / private-browsing errors gracefully
  }
}

/**
 * Completely wipes local browser save data and returns a clean default save.
 * Preserves only non-gameplay device preferences (locale, audio, FX toggles, custom OAuth Client ID)
 * while resetting all characters, gold, keys, skins, backgrounds, BGMs, talents, shop, account XP, and stage records.
 */
export function resetLocalSave(currentSettings?: SaveData['settings']): SaveData {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Ignore storage access errors
    }
  }
  const fresh = createDefaultSave();
  if (currentSettings) {
    fresh.settings = {
      ...fresh.settings,
      locale: currentSettings.locale ?? fresh.settings.locale,
      muted: currentSettings.muted ?? fresh.settings.muted,
      volume: currentSettings.volume ?? fresh.settings.volume,
      bgmMuted: currentSettings.bgmMuted ?? fresh.settings.bgmMuted,
      bgmVolume: currentSettings.bgmVolume ?? fresh.settings.bgmVolume,
      reduceEffects: currentSettings.reduceEffects ?? fresh.settings.reduceEffects,
      backgroundRun: currentSettings.backgroundRun ?? fresh.settings.backgroundRun,
      cameraFov: currentSettings.cameraFov ?? fresh.settings.cameraFov,
      googleClientId: currentSettings.googleClientId ?? fresh.settings.googleClientId,
    };
  }
  fresh.updatedAt = Date.now();
  persistSave(fresh);
  return fresh;
}

export function purchaseTalent(save: SaveData, talentId: TalentId): SaveData {
  const def = TALENTS.find((t) => t.id === talentId);
  if (!def) return save;
  if (getAccountProgress(save).level < (def.requiredAccountLevel ?? 1)) {
    return save;
  }
  const currentTalents = sanitizeTalents(save.talents);
  const currentRank = currentTalents[talentId] ?? 0;
  if (currentRank >= def.maxRank) return save;

  const cost = getTalentCost(def, currentRank);
  if (save.gold < cost) return save;

  return {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold - cost,
    talents: {
      ...currentTalents,
      [talentId]: currentRank + 1,
    },
  };
}

export function refundAllTalents(save: SaveData): SaveData {
  const refundGold = getTotalSpentTalentGold(save.talents);
  if (refundGold <= 0) return save;

  return {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold + refundGold,
    talents: createDefaultTalents(),
  };
}

/**
 * Purchases a Reliquary Shop item.
 * - Permanent items (`relic`, `armory`, `modifier`): deducts gold, adds to `owned`,
 *   and auto-enables in `enabled`.
 * - Stackable consumables (`consumable`): deducts gold, increments `consumables[itemId]`
 *   (up to `maxQuantity`), and auto-arms in `enabled`.
 * Returns `null` if item does not exist, player cannot afford it, or max quantity is reached.
 */
export function purchaseShopItem(save: SaveData, itemId: ShopItemId): SaveData | null {
  const def = getShopItemById(itemId);
  if (!def) return null;
  const account = getAccountProgress(save);
  if (account.level < (def.requiredAccountLevel ?? 1)) return null;

  const currentShop = sanitizeShopState(save.shop);
  const ownedSet = new Set<ShopItemId>(currentShop.owned);
  if (!isShopItemPrerequisitesMet(def, ownedSet)) return null;
  const currentRank = getShopItemRank(currentShop, itemId);
  if (currentRank >= def.maxQuantity) return null;

  const price = getShopItemCost(def, currentRank);
  if (save.gold < price) return null;

  if (def.category === 'consumable') {
    const nextEnabled = currentShop.enabled.includes(itemId)
      ? currentShop.enabled
      : [...currentShop.enabled, itemId];

    return {
      ...save,
      updatedAt: Date.now(),
      gold: save.gold - price,
      shop: {
        owned: [...currentShop.owned],
        enabled: nextEnabled,
        consumables: {
          ...currentShop.consumables,
          [itemId]: currentRank + 1,
        },
        ranks: { ...(currentShop.ranks ?? {}) },
      },
    };
  }

  const nextOwned = currentShop.owned.includes(itemId)
    ? [...currentShop.owned]
    : [...currentShop.owned, itemId];
  const nextEnabled = currentShop.enabled.includes(itemId)
    ? [...currentShop.enabled]
    : [...currentShop.enabled, itemId];
  const nextRanks: Partial<Record<ShopItemId, number>> = {
    ...(currentShop.ranks ?? {}),
  };
  if (def.maxQuantity > 1) {
    nextRanks[itemId] = currentRank + 1;
  }

  return {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold - price,
    shop: {
      owned: nextOwned,
      enabled: nextEnabled,
      consumables: { ...currentShop.consumables },
      ranks: nextRanks,
    },
  };
}

/**
 * Toggles a challenge modifier ON/OFF (when owned) or a consumable Armed/Disarmed
 * (when stock > 0) for the next run.
 */
export function toggleShopItemEnabled(save: SaveData, itemId: ShopItemId): SaveData {
  const def = getShopItemById(itemId);
  if (!def) return save;

  const currentShop = sanitizeShopState(save.shop);

  const canToggle =
    (def.category === 'modifier' && currentShop.owned.includes(itemId)) ||
    (def.category === 'consumable' && (currentShop.consumables[itemId] ?? 0) > 0);
  if (!canToggle) return save;

  const isEnabled = currentShop.enabled.includes(itemId);
  const nextEnabled = isEnabled
    ? currentShop.enabled.filter((id) => id !== itemId)
    : [...currentShop.enabled, itemId];

  return {
    ...save,
    updatedAt: Date.now(),
    shop: {
      owned: [...currentShop.owned],
      enabled: nextEnabled,
      consumables: { ...currentShop.consumables },
      ranks: { ...(currentShop.ranks ?? {}) },
    },
  };
}

/**
 * Decrements every armed consumable's stockpile by 1 when a run begins,
 * automatically disarming any consumable whose remaining count reaches 0.
 */
export function consumeArmedConsumables(save: SaveData): SaveData {
  const currentShop = sanitizeShopState(save.shop);
  const nextConsumables: Partial<Record<ShopItemId, number>> = {
    ...currentShop.consumables,
  };
  const nextEnabled: ShopItemId[] = [];
  let changed = false;

  for (const id of currentShop.enabled) {
    const def = getShopItemById(id);
    if (!def) continue;

    if (def.category === 'consumable') {
      const qty = nextConsumables[id] ?? 0;
      if (qty > 0) {
        const nextQty = qty - 1;
        changed = true;
        if (nextQty > 0) {
          nextConsumables[id] = nextQty;
          nextEnabled.push(id);
        } else {
          delete nextConsumables[id];
        }
      } else {
        changed = true;
      }
    } else {
      nextEnabled.push(id);
    }
  }

  if (!changed) return save;

  return {
    ...save,
    updatedAt: Date.now(),
    shop: {
      owned: [...currentShop.owned],
      enabled: nextEnabled,
      consumables: nextConsumables,
      ranks: { ...(currentShop.ranks ?? {}) },
    },
  };
}

export function getGachaKeys(save: SaveData): number {
  return Math.max(0, Math.floor(save.gacha?.keys ?? 0));
}

export function getCharacterStars(save: SaveData, id: CharacterId): number {
  return Math.max(
    0,
    Math.min(GACHA_MAX_STARS, Math.floor(save.gacha?.characterStars?.[id] ?? 0)),
  );
}

/**
 * Ensures `save.gacha` exists and refreshes Daily Quests if the local calendar day rolled over.
 */
export function syncDailyQuests(save: SaveData): SaveData {
  const today = getLocalDateKey();
  const current = sanitizeGachaState(save.gacha);
  if (
    save.gacha &&
    save.gacha.dailyQuestDate === today &&
    Array.isArray(save.gacha.dailyQuests) &&
    save.gacha.dailyQuests.length === DAILY_QUEST_DEFS.length &&
    save.gacha.dailyQuests.every((q) => q.dateKey === today)
  ) {
    return save;
  }

  return {
    ...save,
    updatedAt: Date.now(),
    gacha: {
      ...current,
      dailyQuestDate: today,
      dailyQuests:
        current.dailyQuestDate === today
          ? current.dailyQuests
          : createFreshDailyQuests(today),
    },
  };
}

/**
 * Claims a single completed Daily Quest and awards its Summon Keys.
 */
export function claimDailyQuest(
  save: SaveData,
  questId: string,
): { save: SaveData; keysGained: number } {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  let keysGained = 0;

  const nextQuests = gacha.dailyQuests.map((q) => {
    if (q.id === questId && !q.claimed && q.progress >= q.target) {
      keysGained += q.rewardKeys;
      return { ...q, claimed: true };
    }
    return q;
  });

  if (keysGained <= 0) {
    return { save: synced, keysGained: 0 };
  }

  return {
    save: {
      ...synced,
      updatedAt: Date.now(),
      gacha: {
        ...gacha,
        keys: gacha.keys + keysGained,
        dailyQuests: nextQuests,
      },
    },
    keysGained,
  };
}

/**
 * Claims all completed & unclaimed Daily Quests at once.
 */
export function claimAllDailyQuests(
  save: SaveData,
): { save: SaveData; keysGained: number } {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  let keysGained = 0;

  const nextQuests = gacha.dailyQuests.map((q) => {
    if (!q.claimed && q.progress >= q.target) {
      keysGained += q.rewardKeys;
      return { ...q, claimed: true };
    }
    return q;
  });

  if (keysGained <= 0) {
    return { save: synced, keysGained: 0 };
  }

  return {
    save: {
      ...synced,
      updatedAt: Date.now(),
      gacha: {
        ...gacha,
        keys: gacha.keys + keysGained,
        dailyQuests: nextQuests,
      },
    },
    keysGained,
  };
}

/**
 * Executes a 1-pull or 10-pull AI Heroine Gacha summon using free Summon Keys.
 * - Fair weighted pool over `PLAYABLE_GACHA_POOL` (locked characters receive 1.5x weight).
 * - Locked character -> unlocked at 0★ (`outcome: 'unlocked'`).
 * - Owned < 5★ -> +1★ breakthrough (`outcome: 'star_up'`).
 * - Owned 5★ -> converts into +2,500 G (`outcome: 'max_star_gold'`).
 */
export function performGachaPull(
  save: SaveData,
  count: 1 | 10,
): {
  save: SaveData;
  results: GachaPullResult[];
  totalGoldConverted: number;
} | null {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  if (gacha.keys < count || PLAYABLE_GACHA_POOL.length === 0) {
    return null;
  }

  const unlockedSet = new Set<CharacterId>([
    ...getDefaultUnlockedCharacters(),
    ...(synced.unlockedCharacters ?? []),
  ]);
  const nextStars: Partial<Record<CharacterId, number>> = {
    ...gacha.characterStars,
  };
  const results: GachaPullResult[] = [];
  let totalGoldConverted = 0;

  for (let i = 0; i < count; i += 1) {
    let totalWeight = 0;
    const weights = PLAYABLE_GACHA_POOL.map((charId) => {
      const w = unlockedSet.has(charId) ? 1.0 : 1.5;
      totalWeight += w;
      return w;
    });

    let roll = Math.random() * totalWeight;
    let picked: CharacterId = PLAYABLE_GACHA_POOL[PLAYABLE_GACHA_POOL.length - 1];
    for (let j = 0; j < PLAYABLE_GACHA_POOL.length; j += 1) {
      roll -= weights[j];
      if (roll <= 0) {
        picked = PLAYABLE_GACHA_POOL[j];
        break;
      }
    }

    if (!unlockedSet.has(picked)) {
      unlockedSet.add(picked);
      nextStars[picked] = 0;
      results.push({
        characterId: picked,
        outcome: 'unlocked',
        starsBefore: 0,
        starsAfter: 0,
        goldConverted: 0,
      });
    } else {
      const before = Math.max(
        0,
        Math.min(GACHA_MAX_STARS, Math.floor(nextStars[picked] ?? 0)),
      );
      if (before < GACHA_MAX_STARS) {
        const after = before + 1;
        nextStars[picked] = after;
        results.push({
          characterId: picked,
          outcome: 'star_up',
          starsBefore: before,
          starsAfter: after,
          goldConverted: 0,
        });
      } else {
        totalGoldConverted += GACHA_MAX_STAR_GOLD_CONVERT;
        results.push({
          characterId: picked,
          outcome: 'max_star_gold',
          starsBefore: GACHA_MAX_STARS,
          starsAfter: GACHA_MAX_STARS,
          goldConverted: GACHA_MAX_STAR_GOLD_CONVERT,
        });
      }
    }
  }

  const nextSave: SaveData = {
    ...synced,
    updatedAt: Date.now(),
    gold: synced.gold + totalGoldConverted,
    totalGoldEarned: synced.totalGoldEarned + totalGoldConverted,
    unlockedCharacters: Array.from(unlockedSet),
    gacha: {
      ...gacha,
      keys: gacha.keys - count,
      characterStars: nextStars,
      totalPulls: gacha.totalPulls + count,
    },
  };

  return {
    save: nextSave,
    results,
    totalGoldConverted,
  };
}

export function getUnlockedLobbyBackgrounds(save: SaveData): LobbyBackgroundId[] {
  const list = save.gacha?.unlockedBackgrounds;
  const set = new Set<LobbyBackgroundId>([DEFAULT_LOBBY_BG_ID]);
  if (Array.isArray(list)) {
    for (const id of list) {
      if (KNOWN_BG_IDS.has(id)) set.add(id);
    }
  }
  return Array.from(set);
}

export function getEquippedLobbyBackground(save: SaveData): LobbyBackgroundId {
  const unlocked = getUnlockedLobbyBackgrounds(save);
  const eq = save.gacha?.equippedBackgroundId;
  return eq && unlocked.includes(eq) ? eq : DEFAULT_LOBBY_BG_ID;
}

export function setEquippedLobbyBackground(
  save: SaveData,
  bgId: LobbyBackgroundId,
): SaveData {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  const unlocked = getUnlockedLobbyBackgrounds(synced);
  if (!unlocked.includes(bgId)) return synced;
  return {
    ...synced,
    updatedAt: Date.now(),
    gacha: {
      ...gacha,
      unlockedBackgrounds: unlocked,
      equippedBackgroundId: bgId,
    },
  };
}

/**
 * Executes a 1-pull or 10-pull Lobby Background Gacha using free Keys.
 * Locked backgrounds receive a 1.6x weight boost; duplicates convert to +1,500 G.
 */
export function performBackgroundGachaPull(
  save: SaveData,
  count: 1 | 10,
): {
  save: SaveData;
  results: BackgroundGachaPullResult[];
  totalGoldConverted: number;
} | null {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  if (gacha.keys < count || LOBBY_BACKGROUNDS.length === 0) return null;

  const unlockedSet = new Set<LobbyBackgroundId>(getUnlockedLobbyBackgrounds(synced));
  const results: BackgroundGachaPullResult[] = [];
  let totalGoldConverted = 0;

  for (let i = 0; i < count; i += 1) {
    let totalWeight = 0;
    const weights = LOBBY_BACKGROUNDS.map((bg) => {
      const w = bg.gachaWeight * (unlockedSet.has(bg.id) ? 1.0 : 1.65);
      totalWeight += w;
      return w;
    });

    let roll = Math.random() * totalWeight;
    let picked = LOBBY_BACKGROUNDS[LOBBY_BACKGROUNDS.length - 1];
    for (let j = 0; j < LOBBY_BACKGROUNDS.length; j += 1) {
      roll -= weights[j];
      if (roll <= 0) {
        picked = LOBBY_BACKGROUNDS[j];
        break;
      }
    }

    if (!unlockedSet.has(picked.id)) {
      unlockedSet.add(picked.id);
      results.push({
        backgroundId: picked.id,
        outcome: 'unlocked',
        goldConverted: 0,
      });
    } else {
      totalGoldConverted += GACHA_BG_DUPE_GOLD;
      results.push({
        backgroundId: picked.id,
        outcome: 'duplicate_gold',
        goldConverted: GACHA_BG_DUPE_GOLD,
      });
    }
  }

  const nextSave: SaveData = {
    ...synced,
    updatedAt: Date.now(),
    gold: synced.gold + totalGoldConverted,
    totalGoldEarned: synced.totalGoldEarned + totalGoldConverted,
    gacha: {
      ...gacha,
      keys: gacha.keys - count,
      totalPulls: gacha.totalPulls + count,
      unlockedBackgrounds: Array.from(unlockedSet),
    },
  };

  return {
    save: nextSave,
    results,
    totalGoldConverted,
  };
}

// ---------------------------------------------------------------------------
// Skin System & Skin / Music Gacha Helpers (shared with Web Dev Gacha & Jukebox)
// ---------------------------------------------------------------------------

export const GACHA_MUSIC_DUPE_GOLD = 1200;

export function getUnlockedSkins(save: SaveData): SkinId[] {
  const list = save.gacha?.unlockedSkins;
  const set = new Set<SkinId>();
  if (Array.isArray(list)) {
    for (const id of list) {
      if (KNOWN_SKIN_IDS.has(id)) set.add(id);
    }
  }
  return Array.from(set);
}

export function getEquippedSkin(save: SaveData, characterId: CharacterId): SkinId | null {
  const unlocked = getUnlockedSkins(save);
  const eq = save.gacha?.equippedSkins?.[characterId];
  if (!eq || !unlocked.includes(eq)) return null;
  const def = getSkinById(eq);
  return def && def.characterId === characterId ? eq : null;
}

export function setEquippedSkin(
  save: SaveData,
  characterId: CharacterId,
  skinId: SkinId | null,
): SaveData {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  const unlocked = getUnlockedSkins(synced);
  if (skinId !== null) {
    const def = getSkinById(skinId);
    if (!def || def.characterId !== characterId || !unlocked.includes(skinId)) {
      return synced;
    }
  }
  return {
    ...synced,
    updatedAt: Date.now(),
    gacha: {
      ...gacha,
      unlockedSkins: unlocked,
      equippedSkins: {
        ...(gacha.equippedSkins ?? {}),
        [characterId]: skinId,
      },
    },
  };
}

export function performSkinGachaPull(
  save: SaveData,
  count: 1 | 10,
): {
  save: SaveData;
  results: SkinGachaPullResult[];
  totalGoldConverted: number;
} | null {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  const pool = HERO_SKINS.filter((s) => s.obtainable);
  if (gacha.keys < count || pool.length === 0) return null;

  const unlockedSet = new Set<SkinId>(getUnlockedSkins(synced));
  const results: SkinGachaPullResult[] = [];
  let totalGoldConverted = 0;

  for (let i = 0; i < count; i += 1) {
    let totalWeight = 0;
    const weights = pool.map((sk) => {
      const w = sk.gachaWeight * (unlockedSet.has(sk.id) ? 1.0 : 1.5);
      totalWeight += w;
      return w;
    });
    let roll = Math.random() * totalWeight;
    let picked = pool[pool.length - 1];
    for (let j = 0; j < pool.length; j += 1) {
      roll -= weights[j];
      if (roll <= 0) {
        picked = pool[j];
        break;
      }
    }
    if (!unlockedSet.has(picked.id)) {
      unlockedSet.add(picked.id);
      results.push({ skinId: picked.id, outcome: 'unlocked', goldConverted: 0 });
    } else {
      totalGoldConverted += GACHA_SKIN_DUPE_GOLD;
      results.push({
        skinId: picked.id,
        outcome: 'duplicate_gold',
        goldConverted: GACHA_SKIN_DUPE_GOLD,
      });
    }
  }

  const nextSave: SaveData = {
    ...synced,
    updatedAt: Date.now(),
    gold: synced.gold + totalGoldConverted,
    totalGoldEarned: synced.totalGoldEarned + totalGoldConverted,
    gacha: {
      ...gacha,
      keys: gacha.keys - count,
      totalPulls: gacha.totalPulls + count,
      unlockedSkins: Array.from(unlockedSet),
    },
  };
  return { save: nextSave, results, totalGoldConverted };
}

export function getUnlockedBgms(save: SaveData): string[] {
  const list = save.gacha?.unlockedBgms;
  if (!Array.isArray(list)) return [];
  return Array.from(new Set(list.filter((id) => typeof id === 'string' && id.length > 0)));
}

export function getEquippedMenuBgm(save: SaveData): string | null {
  return save.gacha?.equippedMenuBgm ?? null;
}

export function setEquippedMenuBgm(save: SaveData, trackId: string | null): SaveData {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  return {
    ...synced,
    updatedAt: Date.now(),
    gacha: {
      ...gacha,
      equippedMenuBgm: trackId,
    },
  };
}

export function performMusicGachaPull(
  save: SaveData,
  count: 1 | 10,
  trackPool: ReadonlyArray<{ id: string; weight?: number }>,
): {
  save: SaveData;
  results: MusicGachaPullResult[];
  totalGoldConverted: number;
} | null {
  const synced = syncDailyQuests(save);
  const gacha = sanitizeGachaState(synced.gacha);
  if (gacha.keys < count || trackPool.length === 0) return null;

  const unlockedSet = new Set<string>(getUnlockedBgms(synced));
  const results: MusicGachaPullResult[] = [];
  let totalGoldConverted = 0;

  for (let i = 0; i < count; i += 1) {
    let totalWeight = 0;
    const weights = trackPool.map((tr) => {
      const w = (tr.weight ?? 10) * (unlockedSet.has(tr.id) ? 1.0 : 1.6);
      totalWeight += w;
      return w;
    });
    let roll = Math.random() * totalWeight;
    let picked = trackPool[trackPool.length - 1];
    for (let j = 0; j < trackPool.length; j += 1) {
      roll -= weights[j];
      if (roll <= 0) {
        picked = trackPool[j];
        break;
      }
    }
    if (!unlockedSet.has(picked.id)) {
      unlockedSet.add(picked.id);
      results.push({ trackId: picked.id, outcome: 'unlocked', goldConverted: 0 });
    } else {
      totalGoldConverted += GACHA_MUSIC_DUPE_GOLD;
      results.push({
        trackId: picked.id,
        outcome: 'duplicate_gold',
        goldConverted: GACHA_MUSIC_DUPE_GOLD,
      });
    }
  }

  const nextSave: SaveData = {
    ...synced,
    updatedAt: Date.now(),
    gold: synced.gold + totalGoldConverted,
    totalGoldEarned: synced.totalGoldEarned + totalGoldConverted,
    gacha: {
      ...gacha,
      keys: gacha.keys - count,
      totalPulls: gacha.totalPulls + count,
      unlockedBgms: Array.from(unlockedSet),
    },
  };
  return { save: nextSave, results, totalGoldConverted };
}

export const STARTER_GIFT_GOLD = 20000;
export const STARTER_GIFT_KEYS = 10;

export function claimStarterGift(save: SaveData): SaveData {
  if (save.starterGiftClaimed) return save;
  const gacha = sanitizeGachaState(save.gacha);
  return {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold + STARTER_GIFT_GOLD,
    totalGoldEarned: save.totalGoldEarned + STARTER_GIFT_GOLD,
    starterGiftClaimed: true,
    gacha: {
      ...gacha,
      keys: gacha.keys + STARTER_GIFT_KEYS,
    },
  };
}

export function claimDailyCheckInDay(
  save: SaveData,
  payload: { monthKey: string; day: number; gold: number; keys: number },
): SaveData {
  const prev = save.dailyCheckIn;
  const sameMonth = prev?.monthKey === payload.monthKey;
  const prevDays = sameMonth ? prev.claimedDays : [];
  if (prevDays.includes(payload.day)) return save;
  const prevMilestones = sameMonth ? (prev.claimedMilestones ?? []) : [];
  const gacha = sanitizeGachaState(save.gacha);
  return {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold + payload.gold,
    totalGoldEarned: save.totalGoldEarned + payload.gold,
    gacha: {
      ...gacha,
      keys: gacha.keys + payload.keys,
    },
    dailyCheckIn: {
      monthKey: payload.monthKey,
      claimedDays: [...prevDays, payload.day].sort((a, b) => a - b),
      claimedMilestones: prevMilestones,
    },
  };
}

export function claimDailyCheckInMilestone(
  save: SaveData,
  payload: { monthKey: string; milestoneDays: number; gold: number; keys: number },
): SaveData {
  const prev = save.dailyCheckIn;
  const sameMonth = prev?.monthKey === payload.monthKey;
  const prevDays = sameMonth ? prev.claimedDays : [];
  const prevMilestones = sameMonth ? (prev.claimedMilestones ?? []) : [];
  if (prevMilestones.includes(payload.milestoneDays)) return save;
  const gacha = sanitizeGachaState(save.gacha);
  return {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold + payload.gold,
    totalGoldEarned: save.totalGoldEarned + payload.gold,
    gacha: {
      ...gacha,
      keys: gacha.keys + payload.keys,
    },
    dailyCheckIn: {
      monthKey: payload.monthKey,
      claimedDays: prevDays,
      claimedMilestones: [...prevMilestones, payload.milestoneDays].sort((a, b) => a - b),
    },
  };
}

export interface RecordRunOutcome {
  save: SaveData;
  isNewRecord: boolean;
  /** Newly unlocked campaign / endless modes (for the unlock reveal). */
  unlocks: ProgressUnlock[];
  /** Campaign victory that beat the previous best clear time (or first clear). */
  isNewBestClear: boolean;
  /** Account XP earned from this run (including 3-star milestone bonuses). */
  accountXpEarned: number;
  /** Account level immediately before this run's XP was applied. */
  accountLevelBefore: number;
  /** Account level immediately after this run's XP was applied. */
  accountLevelAfter: number;
  /** Free Summon Keys awarded immediately from 3-star milestones on this run. */
  keysEarned: number;
  /** Whether this run triggered a Stage 3-star clear reward. */
  firstClearKeyReward: boolean;
  /** Campaign stars reached during this run (0..3). */
  starsEarnedThisRun: 0 | 1 | 2 | 3;
  /** Newly claimed star tiers on this run (subset of [1, 2, 3]). */
  newlyClaimedStarTiers: number[];
  /** Bonus gold awarded from newly claimed star milestones. */
  starBonusGold: number;
  /** Bonus Account XP awarded from newly claimed star milestones. */
  starBonusXp: number;
}

export function getRunMode(result: RunResult): RunModeId {
  return result.mode ?? (result.isEndless ? 'endless' : 'campaign');
}

export function recordRunResult(save: SaveData, result: RunResult): RecordRunOutcome {
  const earned = Math.max(0, Math.floor(result.totalGoldEarned));
  const kills = Math.max(0, Math.floor(result.kills));
  const elapsedSec = Math.max(0, Math.floor(result.elapsedSec));
  const level = Math.max(1, Math.floor(result.level));
  const mode = getRunMode(result);

  let isNewRecord = false;
  let isNewBestClear = false;
  let nextStageRecords = save.stageRecords;
  let nextEndlessRecord = save.endlessRecord;

  // ---- v2 per-stage progression ----
  const prevProgress = getStageProgress(save, result.stageId);
  let nextProgress: StageProgress = { ...prevProgress };
  if (mode === 'endless') {
    const beatTime = elapsedSec > prevProgress.endlessBestSec && elapsedSec > 0;
    const beatKills = kills > prevProgress.endlessBestKills && kills > 0;
    isNewRecord = beatTime || beatKills;
    nextProgress = {
      ...nextProgress,
      endlessBestSec: Math.max(prevProgress.endlessBestSec, elapsedSec),
      endlessBestKills: Math.max(prevProgress.endlessBestKills, kills),
    };
  } else if (result.victory) {
    const clearTime = Math.max(
      1,
      Math.floor(result.clearTimeSec ?? result.elapsedSec),
    );
    isNewBestClear =
      prevProgress.bestClearTimeSec <= 0 || clearTime < prevProgress.bestClearTimeSec;
    isNewRecord = !prevProgress.cleared || isNewBestClear;
    nextProgress = {
      ...nextProgress,
      cleared: true,
      endlessUnlocked: true,
      bestClearTimeSec: minPositive(prevProgress.bestClearTimeSec, clearTime),
    };
  }
  const nextStageProgress: Record<string, StageProgress> = {
    ...(save.stageProgress ?? {}),
    [result.stageId]: nextProgress,
  };

  // ---- legacy v1 records (kept for back-compat / older clients) ----
  // The v1 global Endless record maps to the Astral Rift (last stage) only.
  const order = getCampaignOrder();
  const isRift = order.length > 0 && order[order.length - 1].id === result.stageId;
  if (mode === 'endless' && isRift) {
    const prev = save.endlessRecord;
    const beatTime = elapsedSec > prev.bestTimeSec && elapsedSec > 0;
    nextEndlessRecord = {
      bestTimeSec: Math.max(prev.bestTimeSec, elapsedSec),
      bestKills: Math.max(prev.bestKills, kills),
      bestLevel: Math.max(prev.bestLevel, level),
      bestCharacter: beatTime ? result.characterId : prev.bestCharacter,
    };
  } else if (mode === 'campaign') {
    const prev: StageClearRecord = save.stageRecords[result.stageId] ?? {
      cleared: false,
      bestTimeSec: 0,
      bestKills: 0,
      clearedWith: [],
    };
    const firstClear = result.victory && !prev.cleared;
    const beatKills = kills > prev.bestKills && kills > 0;
    const beatTime = elapsedSec > prev.bestTimeSec && elapsedSec > 0;
    isNewRecord = isNewRecord || firstClear || beatKills || (!prev.cleared && beatTime);

    const clearedWith = new Set<CharacterId>(prev.clearedWith);
    if (result.victory) {
      clearedWith.add(result.characterId);
    }

    nextStageRecords = {
      ...save.stageRecords,
      [result.stageId]: {
        cleared: prev.cleared || result.victory,
        bestTimeSec: Math.max(prev.bestTimeSec, elapsedSec),
        bestKills: Math.max(prev.bestKills, kills),
        clearedWith: Array.from(clearedWith),
      },
    };
  }

  // ---- Wave 2: 3-Star Stage Rewards (10m=★1/+5🔑, 20m=★2/+5🔑, 30m clear=★3/+10🔑 => 20🔑/stage) ----
  const syncedForGacha = syncDailyQuests(save);
  const prevGacha = sanitizeGachaState(syncedForGacha.gacha);
  const nextDailyQuests = prevGacha.dailyQuests.map((q) => {
    if (q.id === 'dq_play_run') {
      return { ...q, progress: Math.min(q.target, q.progress + 1) };
    }
    if (q.id === 'dq_slay_foes') {
      return { ...q, progress: Math.min(q.target, q.progress + kills) };
    }
    return q;
  });

  const nextClaimedFirstClearStages = [...prevGacha.claimedFirstClearKeyStages];
  const prevClaimedTiers = new Set<number>(nextProgress.claimedStarTiers ?? []);
  const legacyStageFirstClear = nextClaimedFirstClearStages.includes(result.stageId);
  if (legacyStageFirstClear) prevClaimedTiers.add(3);

  let starsEarnedThisRun: 0 | 1 | 2 | 3 = 0;
  if (mode === 'campaign') {
    if (result.victory) {
      starsEarnedThisRun = 3;
    } else if (elapsedSec >= 1200) {
      starsEarnedThisRun = 2;
    } else if (elapsedSec >= 600) {
      starsEarnedThisRun = 1;
    }
  }

  let keysEarned = 0;
  let starBonusGold = 0;
  let starBonusXp = 0;
  const newlyClaimedStarTiers: number[] = [];
  if (mode === 'campaign' && starsEarnedThisRun > 0) {
    for (const tierDef of STAGE_STAR_REWARDS) {
      const met = tierDef.requireVictory
        ? result.victory
        : elapsedSec >= tierDef.minSec || result.victory;
      if (met && !prevClaimedTiers.has(tierDef.tier)) {
        prevClaimedTiers.add(tierDef.tier);
        newlyClaimedStarTiers.push(tierDef.tier);
        keysEarned += tierDef.keys;
        starBonusGold += tierDef.gold;
        starBonusXp += tierDef.accountXp;
      }
    }
  }
  const firstClearKeyReward = newlyClaimedStarTiers.includes(3);
  if (firstClearKeyReward && !nextClaimedFirstClearStages.includes(result.stageId)) {
    nextClaimedFirstClearStages.push(result.stageId);
  }

  nextProgress = {
    ...nextProgress,
    bestStars: Math.max(nextProgress.bestStars ?? 0, starsEarnedThisRun) as 0 | 1 | 2 | 3,
    claimedStarTiers: Array.from(prevClaimedTiers).sort((a, b) => a - b),
  };
  nextStageProgress[result.stageId] = nextProgress;

  const baseAccountXp = computeRunAccountXp(result);
  const accountXpEarned = baseAccountXp + starBonusXp;
  const {
    account: nextAccount,
    levelBefore: accountLevelBefore,
    levelAfter: accountLevelAfter,
  } = addAccountXp(getAccountProgress(save), accountXpEarned);

  const nextGacha: GachaSaveState = {
    ...prevGacha,
    keys: prevGacha.keys + keysEarned,
    claimedFirstClearKeyStages: nextClaimedFirstClearStages,
    dailyQuests: nextDailyQuests,
  };

  const totalGoldAdded = earned + starBonusGold;
  const nextSave: SaveData = {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold + totalGoldAdded,
    totalGoldEarned: save.totalGoldEarned + totalGoldAdded,
    totalKills: save.totalKills + kills,
    totalRuns: save.totalRuns + 1,
    stageRecords: nextStageRecords,
    endlessRecord: nextEndlessRecord,
    stageProgress: nextStageProgress,
    account: nextAccount,
    gacha: nextGacha,
  };

  return {
    save: nextSave,
    isNewRecord,
    unlocks: diffUnlocks(save, nextSave),
    isNewBestClear,
    accountXpEarned,
    accountLevelBefore,
    accountLevelAfter,
    keysEarned,
    firstClearKeyReward,
    starsEarnedThisRun,
    newlyClaimedStarTiers,
    starBonusGold,
    starBonusXp,
  };
}

export function setReduceEffects(save: SaveData, reduceEffects: boolean): SaveData {
  return {
    ...save,
    updatedAt: Date.now(),
    settings: { ...save.settings, reduceEffects },
  };
}

export function exportSaveJson(save: SaveData): string {
  return JSON.stringify(save, null, 2);
}

export function importSaveJson(
  raw: string,
): { ok: true; save: SaveData } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, error: 'Empty save JSON input.' };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const sanitized = sanitizeSaveData(parsed);
    if (!sanitized) {
      return {
        ok: false,
        error: 'JSON does not match Pantheon Survivors save format.',
      };
    }
    return { ok: true, save: { ...sanitized, updatedAt: Date.now() } };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Malformed JSON: ${err.message}`
          : 'Malformed JSON input.',
    };
  }
}

export function mergeSaveData(local: SaveData, remote: SaveData): SaveData {
  // Choose wallet & talent allocation from the higher total-wealth progression
  // (or newer timestamp on tie) so players never lose earned gold or builds.
  const localWealth =
    local.gold +
    getTotalSpentTalentGold(local.talents) +
    getTotalSpentShopGold(local.shop);
  const remoteWealth =
    remote.gold +
    getTotalSpentTalentGold(remote.talents) +
    getTotalSpentShopGold(remote.shop);
  const preferRemoteWallet =
    remoteWealth > localWealth ||
    (remoteWealth === localWealth && remote.updatedAt > local.updatedAt);

  const stageIds = new Set([
    ...Object.keys(local.stageRecords),
    ...Object.keys(remote.stageRecords),
  ]);
  const mergedStageRecords: Record<string, StageClearRecord> = {};
  for (const id of stageIds) {
    const a = local.stageRecords[id];
    const b = remote.stageRecords[id];
    if (a && b) {
      mergedStageRecords[id] = {
        cleared: a.cleared || b.cleared,
        bestTimeSec: Math.max(a.bestTimeSec, b.bestTimeSec),
        bestKills: Math.max(a.bestKills, b.bestKills),
        clearedWith: Array.from(new Set([...a.clearedWith, ...b.clearedWith])),
      };
    } else if (a) {
      mergedStageRecords[id] = { ...a, clearedWith: [...a.clearedWith] };
    } else if (b) {
      mergedStageRecords[id] = { ...b, clearedWith: [...b.clearedWith] };
    }
  }

  const remoteBetterEndless =
    remote.endlessRecord.bestTimeSec > local.endlessRecord.bestTimeSec;

  const mergedEndless = {
    bestTimeSec: Math.max(
      local.endlessRecord.bestTimeSec,
      remote.endlessRecord.bestTimeSec,
    ),
    bestKills: Math.max(
      local.endlessRecord.bestKills,
      remote.endlessRecord.bestKills,
    ),
    bestLevel: Math.max(
      local.endlessRecord.bestLevel,
      remote.endlessRecord.bestLevel,
    ),
    bestCharacter: remoteBetterEndless
      ? remote.endlessRecord.bestCharacter
      : (local.endlessRecord.bestCharacter ??
        remote.endlessRecord.bestCharacter),
  };

  const mergedGacha = mergeGachaState(local.gacha, remote.gacha);
  const unlockedCharacters = Array.from(
    new Set([
      ...getDefaultUnlockedCharacters(),
      ...local.unlockedCharacters,
      ...remote.unlockedCharacters,
      ...Object.keys(mergedGacha.characterStars),
    ]),
  );

  const chosenTalents = mergeTalents(
    local.talents,
    remote.talents,
    preferRemoteWallet,
  );
  const chosenGold = preferRemoteWallet ? remote.gold : local.gold;
  const mergedShop = mergeShopState(local.shop, remote.shop);
  const mergedAccount = mergeAccountProgress(local.account, remote.account);

  const localCi = local.dailyCheckIn;
  const remoteCi = remote.dailyCheckIn;
  let mergedCheckIn = localCi ?? remoteCi;
  if (localCi && remoteCi) {
    if (localCi.monthKey === remoteCi.monthKey) {
      mergedCheckIn = {
        monthKey: localCi.monthKey,
        claimedDays: Array.from(new Set([...localCi.claimedDays, ...remoteCi.claimedDays])).sort((a, b) => a - b),
        claimedMilestones: Array.from(
          new Set([...(localCi.claimedMilestones ?? []), ...(remoteCi.claimedMilestones ?? [])]),
        ).sort((a, b) => a - b),
      };
    } else {
      mergedCheckIn = localCi.monthKey > remoteCi.monthKey ? localCi : remoteCi;
    }
  }

  return {
    version: CURRENT_SAVE_VERSION,
    updatedAt: Date.now(),
    gold: chosenGold,
    totalGoldEarned: Math.max(
      local.totalGoldEarned,
      remote.totalGoldEarned,
      chosenGold +
        getTotalSpentTalentGold(chosenTalents) +
        getTotalSpentShopGold(mergedShop),
    ),
    totalKills: Math.max(local.totalKills, remote.totalKills),
    totalRuns: Math.max(local.totalRuns, remote.totalRuns),
    talents: chosenTalents,
    stageRecords: mergedStageRecords,
    endlessRecord: mergedEndless,
    stageProgress: mergeProgress(local.stageProgress, remote.stageProgress),
    shop: mergedShop,
    account: mergedAccount,
    gacha: mergedGacha,
    unlockedCharacters,
    starterGiftClaimed: Boolean(local.starterGiftClaimed || remote.starterGiftClaimed),
    dailyCheckIn: mergedCheckIn,
    settings: {
      locale: local.settings.locale,
      muted: local.settings.muted,
      volume: local.settings.volume,
      bgmMuted: Boolean(local.settings.bgmMuted),
      bgmVolume: toSafeNumber(local.settings.bgmVolume, 0.45, 0, 1),
      googleClientId:
        local.settings.googleClientId || remote.settings.googleClientId,
      reduceEffects: Boolean(local.settings.reduceEffects),
      backgroundRun: Boolean(local.settings.backgroundRun),
      cameraFov: sanitizeCameraFov(local.settings.cameraFov ?? remote.settings.cameraFov),
    },
  };
}
