import { CHARACTER_REGISTRY } from '../data/characters';
import {
  getTalentCost,
  getTotalSpentTalentGold,
  TALENTS,
} from '../data/talents';
import type {
  CharacterId,
  Locale,
  RunResult,
  SaveData,
  StageClearRecord,
  TalentId,
} from '../types/game';

export const SAVE_STORAGE_KEY = 'pantheon_survivors_save_v1';

const CURRENT_SAVE_VERSION = 1;
const VALID_LOCALES: Locale[] = ['zh-TW', 'en', 'ja'];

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
  };
}

function getDefaultUnlockedCharacters(): CharacterId[] {
  return CHARACTER_REGISTRY.filter((c) => !c.unlockCost).map((c) => c.id);
}

function detectBrowserLocale(): Locale {
  if (typeof navigator === 'undefined') return 'zh-TW';
  const lang = (navigator.language || '').toLowerCase();
  if (lang.startsWith('ja')) return 'ja';
  if (lang.startsWith('zh')) return 'zh-TW';
  return 'en';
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
    unlockedCharacters: getDefaultUnlockedCharacters(),
    settings: {
      locale: detectBrowserLocale(),
      muted: false,
      volume: 0.65,
      googleClientId: '',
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
    'settings' in obj;
  if (!hasKnownKey) {
    return null;
  }

  // Talents
  const talents = createDefaultTalents();
  if (obj.talents && typeof obj.talents === 'object' && !Array.isArray(obj.talents)) {
    const rawTalents = obj.talents as Record<string, unknown>;
    for (const def of TALENTS) {
      const rank = toSafeInt(rawTalents[def.id], 0, 0);
      talents[def.id] = Math.min(def.maxRank, rank);
    }
  }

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

  // Unlocked Characters (always include free default cast)
  const unlockedSet = new Set<CharacterId>(getDefaultUnlockedCharacters());
  if (Array.isArray(obj.unlockedCharacters)) {
    for (const id of obj.unlockedCharacters) {
      if (typeof id === 'string' && id.length > 0) {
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

  const gold = toSafeInt(obj.gold, 0, 0);
  const spent = getTotalSpentTalentGold(talents);
  const totalGoldEarned = Math.max(
    toSafeInt(obj.totalGoldEarned, 0, 0),
    gold + spent,
  );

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
    unlockedCharacters: Array.from(unlockedSet),
    settings: {
      locale,
      muted: Boolean(rawSettings.muted),
      volume: toSafeNumber(rawSettings.volume, 0.65, 0, 1),
      googleClientId:
        typeof rawSettings.googleClientId === 'string'
          ? rawSettings.googleClientId.trim()
          : '',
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

export function purchaseTalent(save: SaveData, talentId: TalentId): SaveData {
  const def = TALENTS.find((t) => t.id === talentId);
  if (!def) return save;
  const currentRank = save.talents[talentId] ?? 0;
  if (currentRank >= def.maxRank) return save;

  const cost = getTalentCost(def, currentRank);
  if (save.gold < cost) return save;

  return {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold - cost,
    talents: {
      ...save.talents,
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

export function recordRunResult(
  save: SaveData,
  result: RunResult,
): { save: SaveData; isNewRecord: boolean } {
  const earned = Math.max(0, Math.floor(result.totalGoldEarned));
  const kills = Math.max(0, Math.floor(result.kills));
  const elapsedSec = Math.max(0, Math.floor(result.elapsedSec));
  const level = Math.max(1, Math.floor(result.level));

  let isNewRecord = false;
  let nextStageRecords = save.stageRecords;
  let nextEndlessRecord = save.endlessRecord;

  if (result.isEndless) {
    const prev = save.endlessRecord;
    const beatTime = elapsedSec > prev.bestTimeSec && elapsedSec > 0;
    const beatKills = kills > prev.bestKills && kills > 0;
    isNewRecord = beatTime || beatKills;
    nextEndlessRecord = {
      bestTimeSec: Math.max(prev.bestTimeSec, elapsedSec),
      bestKills: Math.max(prev.bestKills, kills),
      bestLevel: Math.max(prev.bestLevel, level),
      bestCharacter: beatTime ? result.characterId : prev.bestCharacter,
    };
  } else {
    const prev: StageClearRecord = save.stageRecords[result.stageId] ?? {
      cleared: false,
      bestTimeSec: 0,
      bestKills: 0,
      clearedWith: [],
    };
    const firstClear = result.victory && !prev.cleared;
    const beatKills = kills > prev.bestKills && kills > 0;
    const beatTime = elapsedSec > prev.bestTimeSec && elapsedSec > 0;
    isNewRecord = firstClear || beatKills || (!prev.cleared && beatTime);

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

  const nextSave: SaveData = {
    ...save,
    updatedAt: Date.now(),
    gold: save.gold + earned,
    totalGoldEarned: save.totalGoldEarned + earned,
    totalKills: save.totalKills + kills,
    totalRuns: save.totalRuns + 1,
    stageRecords: nextStageRecords,
    endlessRecord: nextEndlessRecord,
  };

  return { save: nextSave, isNewRecord };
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
  const localWealth = local.gold + getTotalSpentTalentGold(local.talents);
  const remoteWealth = remote.gold + getTotalSpentTalentGold(remote.talents);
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

  const unlockedCharacters = Array.from(
    new Set([
      ...getDefaultUnlockedCharacters(),
      ...local.unlockedCharacters,
      ...remote.unlockedCharacters,
    ]),
  );

  const chosenTalents = preferRemoteWallet
    ? { ...remote.talents }
    : { ...local.talents };
  const chosenGold = preferRemoteWallet ? remote.gold : local.gold;

  return {
    version: CURRENT_SAVE_VERSION,
    updatedAt: Date.now(),
    gold: chosenGold,
    totalGoldEarned: Math.max(
      local.totalGoldEarned,
      remote.totalGoldEarned,
      chosenGold + getTotalSpentTalentGold(chosenTalents),
    ),
    totalKills: Math.max(local.totalKills, remote.totalKills),
    totalRuns: Math.max(local.totalRuns, remote.totalRuns),
    talents: chosenTalents,
    stageRecords: mergedStageRecords,
    endlessRecord: mergedEndless,
    unlockedCharacters,
    settings: {
      locale: local.settings.locale,
      muted: local.settings.muted,
      volume: local.settings.volume,
      googleClientId:
        local.settings.googleClientId || remote.settings.googleClientId,
    },
  };
}
