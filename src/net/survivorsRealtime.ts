import { io, type Socket } from 'socket.io-client';
import type {
  CharacterId,
  CoopBossHpPayload,
  CoopEngineBridge,
  CoopPosPayload,
  CoopRemoteBossHpEvent,
  CoopRemotePosEvent,
  CoopRemoteReviveEvent,
  CoopRemoteSkillEvent,
  CoopRevivePayload,
  CoopRoomState,
  CoopSkillPayload,
  StageId,
} from '../types/game';

export const DEFAULT_REALTIME_URL = 'https://cyber-pantheon-realtime.e87870823.workers.dev';

export function resolveRealtimeUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const override = new URLSearchParams(window.location.search).get('realtimeUrl')?.trim();
      if (
        override &&
        (override.startsWith('http://127.0.0.1') || override.startsWith('http://localhost'))
      ) {
        return override.replace(/\/+$/, '');
      }
    } catch {
      // Ignore URL parsing errors and fall back to default URL
    }
  }
  return DEFAULT_REALTIME_URL;
}

export const REALTIME_URL = resolveRealtimeUrl();
const ACK_TIMEOUT_MS = 9000;
const PING_INTERVAL_MS = 4500;
const NICKNAME_STORAGE_KEY = 'pantheon_survivors_coop_name';

export interface CoopAckBase {
  ok: boolean;
  error?: string;
}

export interface CoopRoomAck extends CoopAckBase {
  room?: CoopRoomState;
  seatIndex?: number;
  created?: boolean;
}

export interface CoopQuickMatchAck extends CoopRoomAck {
  matched?: boolean;
  searching?: boolean;
  queuedAt?: number;
}

export interface CoopVisibilityAck extends CoopAckBase {
  isPublic?: boolean;
  room?: CoopRoomState;
}

export interface CoopKickAck extends CoopAckBase {
  kickedSocketId?: string;
  kickedSeatIndex?: number;
  room?: CoopRoomState;
}

export interface CoopKickedEvent {
  code: string;
  reason: string;
}

export interface CoopMatchFoundEvent {
  room: CoopRoomState;
  seatIndex: number;
  created: boolean;
}

export interface CoopGameStartedEvent {
  room: CoopRoomState;
  stageId: StageId;
  seed: number;
}

export interface CoopStageSyncPayload {
  kind: 'stage_select' | 'ping';
  stageId?: StageId;
}

export interface CoopRemoteStageSyncEvent {
  from: string;
  payload: CoopStageSyncPayload;
  ts?: number;
}

export interface CoopClientSnapshot {
  connected: boolean;
  connecting: boolean;
  searching: boolean;
  socketId: string | null;
  room: CoopRoomState | null;
  pingMs: number;
  lastError: string | null;
}

export function loadSavedCoopNickname(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(NICKNAME_STORAGE_KEY) ?? '').trim().slice(0, 18);
  } catch {
    return '';
  }
}

export function saveCoopNickname(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = name.trim().slice(0, 18);
    if (clean) {
      window.localStorage.setItem(NICKNAME_STORAGE_KEY, clean);
    }
  } catch {
    // Ignore restricted storage environments
  }
}

function normalizeRoom(raw: unknown): CoopRoomState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const code = typeof r.code === 'string' ? r.code : '';
  if (!code) return null;
  const rawSeats = Array.isArray(r.seats) ? r.seats : [];
  const seats = rawSeats
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((s, idx) => ({
      seatIndex: typeof s.seatIndex === 'number' ? s.seatIndex : idx,
      socketId: typeof s.socketId === 'string' ? s.socketId : '',
      name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : `Player ${idx + 1}`,
      characterId: typeof s.characterId === 'string' && s.characterId ? s.characterId : 'gemini',
      ready: Boolean(s.ready),
      isBot: Boolean(s.isBot),
      connected: s.connected === undefined ? true : Boolean(s.connected),
    }));

  const metaObj =
    r.meta && typeof r.meta === 'object' ? (r.meta as Record<string, unknown>) : undefined;
  const stageId =
    metaObj && typeof metaObj.stageId === 'string' ? (metaObj.stageId as StageId) : undefined;

  return {
    code,
    isPublic: r.isPublic === undefined ? true : Boolean(r.isPublic),
    status: typeof r.status === 'string' ? r.status : 'lobby',
    hostId: typeof r.hostId === 'string' ? r.hostId : '',
    maxSeats: typeof r.maxSeats === 'number' ? r.maxSeats : 4,
    seed: typeof r.seed === 'number' ? r.seed : undefined,
    meta: stageId ? { stageId } : undefined,
    seats,
    humanCount:
      typeof r.humanCount === 'number'
        ? r.humanCount
        : seats.filter((s) => !s.isBot && s.connected).length,
  };
}

/**
 * Singleton Socket.IO real-time client for Pantheon Survivors 2–4P Co-op.
 * Implements CoopEngineBridge so GameEngine consumes network sync cleanly
 * without coupling directly to socket.io-client internals.
 */
export class SurvivorsRealtimeClient implements CoopEngineBridge {
  private socket: Socket | null = null;
  private connected = false;
  private connecting = false;
  private searching = false;
  private socketId: string | null = null;
  private room: CoopRoomState | null = null;
  private pingMs = 0;
  private lastError: string | null = null;
  private pingTimer: number | null = null;

  private readonly stateListeners = new Set<(snap: CoopClientSnapshot) => void>();
  private readonly roomListeners = new Set<(room: CoopRoomState | null, connected: boolean) => void>();
  private readonly gameStartListeners = new Set<(ev: CoopGameStartedEvent) => void>();
  private readonly kickedListeners = new Set<(ev: CoopKickedEvent) => void>();
  private readonly matchFoundListeners = new Set<(ev: CoopMatchFoundEvent) => void>();
  private readonly posListeners = new Set<(ev: CoopRemotePosEvent) => void>();
  private readonly skillListeners = new Set<(ev: CoopRemoteSkillEvent) => void>();
  private readonly bossHpListeners = new Set<(ev: CoopRemoteBossHpEvent) => void>();
  private readonly reviveListeners = new Set<(ev: CoopRemoteReviveEvent) => void>();
  private readonly stageSyncListeners = new Set<(ev: CoopRemoteStageSyncEvent) => void>();

  public getSnapshot(): CoopClientSnapshot {
    return {
      connected: this.connected,
      connecting: this.connecting,
      searching: this.searching,
      socketId: this.socketId,
      room: this.room,
      pingMs: this.pingMs,
      lastError: this.lastError,
    };
  }

  public getSocketId(): string | null {
    return this.socketId ?? this.socket?.id ?? null;
  }

  public getRoom(): CoopRoomState | null {
    return this.room;
  }

  public isConnected(): boolean {
    return this.connected && Boolean(this.socket?.connected);
  }

  public getPingMs(): number {
    return this.pingMs;
  }

  private notifyState(): void {
    const snap = this.getSnapshot();
    for (const fn of this.stateListeners) {
      try {
        fn(snap);
      } catch (err) {
        console.error('[SurvivorsRealtime] state listener error:', err);
      }
    }
    for (const fn of this.roomListeners) {
      try {
        fn(this.room, this.connected);
      } catch (err) {
        console.error('[SurvivorsRealtime] room listener error:', err);
      }
    }
  }

  public connect(): Promise<boolean> {
    if (this.socket?.connected) {
      this.connected = true;
      this.connecting = false;
      this.socketId = this.socket.id ?? this.socketId;
      this.notifyState();
      return Promise.resolve(true);
    }

    this.connecting = true;
    this.lastError = null;
    this.notifyState();

    if (!this.socket) {
      const namespaceUrl = `${resolveRealtimeUrl()}/survivors`;
      const sock = io(namespaceUrl, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        timeout: 10000,
      });
      this.socket = sock;
      this.bindSocketEvents(sock);
    } else if (!this.socket.active) {
      this.socket.connect();
    }

    const connectStartMs = performance.now();

    return new Promise<boolean>((resolve) => {
      const sock = this.socket;
      if (!sock) {
        this.connecting = false;
        this.notifyState();
        resolve(false);
        return;
      }
      if (sock.connected) {
        this.connected = true;
        this.connecting = false;
        this.socketId = sock.id ?? null;
        this.notifyState();
        resolve(true);
        return;
      }

      let settled = false;
      const finish = (ok: boolean, errMsg?: string) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        sock.off('connect', onConnect);
        sock.off('connect_error', onError);
        this.connecting = false;
        if (!ok && errMsg) this.lastError = errMsg;
        this.notifyState();
        resolve(ok);
      };

      const onConnect = () => {
        this.connected = true;
        this.socketId = sock.id ?? null;
        const rtt = Math.round(performance.now() - connectStartMs);
        if (rtt > 0 && rtt < 5000 && this.pingMs === 0) {
          this.pingMs = rtt;
        }
        finish(true);
      };

      const onError = (err: Error) => {
        finish(false, err?.message || 'CONNECTION_FAILED');
      };

      const timer = window.setTimeout(() => {
        finish(false, 'CONNECTION_TIMEOUT');
      }, 10500);

      sock.once('connect', onConnect);
      sock.once('connect_error', onError);
    });
  }

  private bindSocketEvents(sock: Socket): void {
    sock.on('connect', () => {
      this.connected = true;
      this.connecting = false;
      this.socketId = sock.id ?? null;
      this.lastError = null;
      this.startPingLoop();
      this.notifyState();
    });

    sock.on('disconnect', () => {
      this.connected = false;
      this.connecting = false;
      this.searching = false;
      this.stopPingLoop();
      this.notifyState();
    });

    sock.on('connect_error', (err: Error) => {
      this.connected = false;
      this.connecting = false;
      this.searching = false;
      this.lastError = err?.message || 'CONNECTION_FAILED';
      this.notifyState();
    });

    sock.on('room_state', (raw: unknown) => {
      const normalized = normalizeRoom(raw);
      if (normalized) {
        this.room = normalized;
        this.searching = false;
        this.notifyState();
      }
    });

    sock.on('host_changed', (raw: { hostId?: string }) => {
      if (this.room && typeof raw?.hostId === 'string') {
        this.room = { ...this.room, hostId: raw.hostId };
        this.notifyState();
      }
    });

    sock.on('kicked', (raw: { code?: string; reason?: string }) => {
      const ev: CoopKickedEvent = {
        code: typeof raw?.code === 'string' ? raw.code : this.room?.code ?? '',
        reason: typeof raw?.reason === 'string' ? raw.reason : 'KICKED_BY_HOST',
      };
      this.room = null;
      this.searching = false;
      this.lastError = null;
      this.notifyState();
      for (const fn of this.kickedListeners) {
        try {
          fn(ev);
        } catch (err) {
          console.error('[SurvivorsRealtime] kicked listener error:', err);
        }
      }
    });

    sock.on('match_found', (raw: { room?: unknown; seatIndex?: number; created?: boolean }) => {
      const normalized = normalizeRoom(raw?.room);
      if (!normalized) return;
      this.room = normalized;
      this.searching = false;
      this.lastError = null;
      this.notifyState();
      const ev: CoopMatchFoundEvent = {
        room: normalized,
        seatIndex: typeof raw?.seatIndex === 'number' ? raw.seatIndex : 0,
        created: Boolean(raw?.created),
      };
      for (const fn of this.matchFoundListeners) {
        try {
          fn(ev);
        } catch (err) {
          console.error('[SurvivorsRealtime] match_found listener error:', err);
        }
      }
    });

    sock.on('game_started', (raw: { room?: unknown; stageId?: string; seed?: number }) => {
      const room = normalizeRoom(raw?.room) ?? this.room;
      if (room) {
        this.room = room;
        this.notifyState();
      }
      const stageId = (raw?.stageId ?? room?.meta?.stageId ?? 'stage_1_twilight_cathedral') as StageId;
      const seed =
        typeof raw?.seed === 'number'
          ? raw.seed
          : typeof room?.seed === 'number'
            ? room.seed
            : 1337;
      if (room) {
        const ev: CoopGameStartedEvent = { room, stageId, seed };
        for (const fn of this.gameStartListeners) {
          try {
            fn(ev);
          } catch (err) {
            console.error('[SurvivorsRealtime] game_started listener error:', err);
          }
        }
      }
    });

    sock.on('survivors:pos', (raw: Record<string, unknown>) => {
      if (!raw || typeof raw !== 'object') return;
      const from = typeof raw.from === 'string' ? raw.from : '';
      if (!from || from === this.getSocketId()) return;
      const p = (raw.payload && typeof raw.payload === 'object' ? raw.payload : raw) as Record<
        string,
        unknown
      >;
      const x = Number(p.x);
      const y = Number(p.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const ev: CoopRemotePosEvent = {
        from,
        x,
        y,
        vx: Number.isFinite(Number(p.vx)) ? Number(p.vx) : 0,
        vy: Number.isFinite(Number(p.vy)) ? Number(p.vy) : 0,
        facing: Number.isFinite(Number(p.facing)) ? Number(p.facing) : 1,
        hp: Number.isFinite(Number(p.hp)) ? Number(p.hp) : 100,
        ts: typeof raw.ts === 'number' ? raw.ts : Date.now(),
      };
      for (const fn of this.posListeners) {
        fn(ev);
      }
    });

    sock.on('survivors:skill', (raw: Record<string, unknown>) => {
      if (!raw || typeof raw !== 'object') return;
      const from = typeof raw.from === 'string' ? raw.from : '';
      if (!from || from === this.getSocketId()) return;
      const p = (raw.payload && typeof raw.payload === 'object' ? raw.payload : raw) as Record<
        string,
        unknown
      >;
      const x = Number(p.x);
      const y = Number(p.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const ev: CoopRemoteSkillEvent = {
        from,
        payload: {
          kind: p.kind === 'weapon_burst' ? 'weapon_burst' : 'ultimate',
          x,
          y,
          characterId: typeof p.characterId === 'string' ? p.characterId : 'gemini',
          color: typeof p.color === 'string' ? p.color : '#67e8f9',
        },
        ts: typeof raw.ts === 'number' ? raw.ts : Date.now(),
      };
      for (const fn of this.skillListeners) {
        fn(ev);
      }
    });

    sock.on('survivors:boss_hp', (raw: Record<string, unknown>) => {
      if (!raw || typeof raw !== 'object') return;
      const from = typeof raw.from === 'string' ? raw.from : '';
      if (!from || from === this.getSocketId()) return;
      const p = (raw.payload && typeof raw.payload === 'object' ? raw.payload : raw) as Record<
        string,
        unknown
      >;
      const damage = Number(p.damage);
      if (!Number.isFinite(damage) || damage <= 0) return;
      const ev: CoopRemoteBossHpEvent = {
        from,
        payload: {
          bossId: typeof p.bossId === 'string' ? p.bossId : '',
          damage,
          hp: Number.isFinite(Number(p.hp)) ? Number(p.hp) : 0,
          maxHp: Number.isFinite(Number(p.maxHp)) ? Number(p.maxHp) : 0,
          x: Number.isFinite(Number(p.x)) ? Number(p.x) : 0,
          y: Number.isFinite(Number(p.y)) ? Number(p.y) : 0,
          name: typeof p.name === 'string' ? p.name : '',
        },
        ts: typeof raw.ts === 'number' ? raw.ts : Date.now(),
      };
      for (const fn of this.bossHpListeners) {
        fn(ev);
      }
    });

    sock.on('survivors:revive', (raw: Record<string, unknown>) => {
      if (!raw || typeof raw !== 'object') return;
      const from = typeof raw.from === 'string' ? raw.from : '';
      if (!from || from === this.getSocketId()) return;
      const p = (raw.payload && typeof raw.payload === 'object' ? raw.payload : raw) as Record<
        string,
        unknown
      >;
      const kind =
        p.kind === 'down' || p.kind === 'revive_progress' || p.kind === 'revived'
          ? p.kind
          : 'revive_progress';
      const ev: CoopRemoteReviveEvent = {
        from,
        payload: {
          kind,
          targetSocketId: typeof p.targetSocketId === 'string' ? p.targetSocketId : from,
          x: Number.isFinite(Number(p.x)) ? Number(p.x) : 0,
          y: Number.isFinite(Number(p.y)) ? Number(p.y) : 0,
          progress: Number.isFinite(Number(p.progress)) ? Number(p.progress) : 0,
        },
        ts: typeof raw.ts === 'number' ? raw.ts : Date.now(),
      };
      for (const fn of this.reviveListeners) {
        fn(ev);
      }
    });

    sock.on('survivors:stage_sync', (raw: Record<string, unknown>) => {
      if (!raw || typeof raw !== 'object') return;
      const from = typeof raw.from === 'string' ? raw.from : '';
      if (!from || from === this.getSocketId()) return;
      const p = (raw.payload && typeof raw.payload === 'object' ? raw.payload : raw) as Record<
        string,
        unknown
      >;
      const kind = p.kind === 'stage_select' ? 'stage_select' : 'ping';
      const stageId = typeof p.stageId === 'string' ? (p.stageId as StageId) : undefined;
      if (kind === 'stage_select' && stageId && this.room) {
        this.room = {
          ...this.room,
          meta: { ...(this.room.meta ?? {}), stageId },
        };
        this.notifyState();
      }
      const ev: CoopRemoteStageSyncEvent = {
        from,
        payload: { kind, stageId },
        ts: typeof raw.ts === 'number' ? raw.ts : Date.now(),
      };
      for (const fn of this.stageSyncListeners) {
        fn(ev);
      }
    });
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    if (typeof window === 'undefined') return;
    const measure = () => {
      if (!this.socket?.connected || !this.room) return;
      const sentAt = performance.now();
      this.socket.emit('survivors:stage_sync', { kind: 'ping' }, () => {
        const rtt = Math.max(1, Math.round(performance.now() - sentAt));
        if (rtt < 10000) {
          this.pingMs = this.pingMs > 0 ? Math.round(this.pingMs * 0.4 + rtt * 0.6) : rtt;
          this.notifyState();
        }
      });
    };
    this.pingTimer = window.setInterval(measure, PING_INTERVAL_MS);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private emitWithAck<T extends CoopAckBase>(
    event: string,
    payload: Record<string, unknown>,
  ): Promise<T> {
    return new Promise<T>((resolve) => {
      const sock = this.socket;
      if (!sock || !sock.connected) {
        resolve({ ok: false, error: 'NOT_CONNECTED' } as T);
        return;
      }
      let settled = false;
      const timer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: 'REQUEST_TIMEOUT' } as T);
      }, ACK_TIMEOUT_MS);

      sock.emit(event, payload, (res: unknown) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        if (res && typeof res === 'object') {
          resolve(res as T);
        } else {
          resolve({ ok: false, error: 'INVALID_RESPONSE' } as T);
        }
      });
    });
  }

  public async createRoom(params: {
    playerName: string;
    characterId: CharacterId;
    stageId: StageId;
    maxSeats?: number;
    isPublic?: boolean;
  }): Promise<CoopRoomAck> {
    const ok = await this.connect();
    if (!ok) return { ok: false, error: this.lastError ?? 'CONNECTION_FAILED' };

    const t0 = performance.now();
    const res = await this.emitWithAck<CoopRoomAck>('create_room', {
      playerName: params.playerName,
      characterId: params.characterId,
      maxSeats: params.maxSeats ?? 4,
      stageId: params.stageId,
      isPublic: params.isPublic ?? true,
    });
    const rtt = Math.max(1, Math.round(performance.now() - t0));
    if (rtt < 10000) this.pingMs = rtt;

    if (res.ok && res.room) {
      const normalized = normalizeRoom(res.room);
      if (normalized) {
        this.room = normalized;
        this.searching = false;
        this.lastError = null;
        this.notifyState();
        return { ...res, room: normalized };
      }
    }
    this.lastError = res.error ?? 'CREATE_FAILED';
    this.notifyState();
    return res;
  }

  public async joinRoom(params: {
    code: string;
    playerName: string;
    characterId: CharacterId;
  }): Promise<CoopRoomAck> {
    const ok = await this.connect();
    if (!ok) return { ok: false, error: this.lastError ?? 'CONNECTION_FAILED' };

    const cleanCode = params.code.trim().toUpperCase();
    const t0 = performance.now();
    const res = await this.emitWithAck<CoopRoomAck>('join_room', {
      code: cleanCode,
      playerName: params.playerName,
      characterId: params.characterId,
    });
    const rtt = Math.max(1, Math.round(performance.now() - t0));
    if (rtt < 10000) this.pingMs = rtt;

    if (res.ok && res.room) {
      const normalized = normalizeRoom(res.room);
      if (normalized) {
        this.room = normalized;
        this.searching = false;
        this.lastError = null;
        this.notifyState();
        return { ...res, room: normalized };
      }
    }
    this.lastError = res.error ?? 'JOIN_FAILED';
    this.notifyState();
    return res;
  }

  public async quickMatch(params: {
    playerName: string;
    characterId: CharacterId;
    stageId: StageId;
    createIfEmpty?: boolean;
  }): Promise<CoopQuickMatchAck> {
    const ok = await this.connect();
    if (!ok) return { ok: false, error: this.lastError ?? 'CONNECTION_FAILED' };

    const t0 = performance.now();
    const res = await this.emitWithAck<CoopQuickMatchAck>('quick_match', {
      playerName: params.playerName,
      characterId: params.characterId,
      stageId: params.stageId,
      createIfEmpty: params.createIfEmpty ?? false,
    });
    const rtt = Math.max(1, Math.round(performance.now() - t0));
    if (rtt < 10000) this.pingMs = rtt;

    if (res.ok && res.room) {
      const normalized = normalizeRoom(res.room);
      if (normalized) {
        this.room = normalized;
        this.searching = false;
        this.lastError = null;
        this.notifyState();
        return { ...res, matched: true, searching: false, room: normalized };
      }
    }
    if (res.ok && res.searching) {
      this.searching = true;
      this.lastError = null;
      this.notifyState();
      return res;
    }
    this.searching = false;
    this.lastError = res.error ?? 'MATCH_FAILED';
    this.notifyState();
    return res;
  }

  public async cancelQuickMatch(): Promise<CoopAckBase> {
    const wasSearching = this.searching;
    this.searching = false;
    if (wasSearching) {
      this.notifyState();
    }
    if (!this.socket?.connected) {
      return { ok: true };
    }
    return this.emitWithAck<CoopAckBase>('cancel_quick_match', {});
  }

  public async setVisibility(isPublic: boolean): Promise<CoopVisibilityAck> {
    if (!this.socket?.connected || !this.room) {
      return { ok: false, error: 'NOT_IN_ROOM' };
    }
    const res = await this.emitWithAck<CoopVisibilityAck>('set_visibility', {
      isPublic: Boolean(isPublic),
    });
    if (res.ok && res.room) {
      const normalized = normalizeRoom(res.room);
      if (normalized) {
        this.room = normalized;
        this.lastError = null;
        this.notifyState();
        return { ...res, isPublic: normalized.isPublic, room: normalized };
      }
    }
    return res;
  }

  public async kickPlayer(params: {
    targetSocketId?: string;
    seatIndex?: number;
  }): Promise<CoopKickAck> {
    if (!this.socket?.connected || !this.room) {
      return { ok: false, error: 'NOT_IN_ROOM' };
    }
    const res = await this.emitWithAck<CoopKickAck>('kick_player', {
      targetSocketId: params.targetSocketId,
      seatIndex: params.seatIndex,
    });
    if (res.ok && res.room) {
      const normalized = normalizeRoom(res.room);
      if (normalized) {
        this.room = normalized;
        this.lastError = null;
        this.notifyState();
        return { ...res, room: normalized };
      }
    }
    return res;
  }

  public async selectCharacter(params: {
    characterId: CharacterId;
    ready?: boolean;
  }): Promise<CoopAckBase> {
    if (!this.socket?.connected || !this.room) {
      return { ok: false, error: 'NOT_IN_ROOM' };
    }
    const payload: Record<string, unknown> = { characterId: params.characterId };
    if (typeof params.ready === 'boolean') payload.ready = params.ready;
    return this.emitWithAck<CoopAckBase>('select_character', payload);
  }

  public async startGame(params: {
    stageId: StageId;
    seed?: number;
  }): Promise<CoopAckBase> {
    if (!this.socket?.connected || !this.room) {
      return { ok: false, error: 'NOT_IN_ROOM' };
    }
    const seed = params.seed ?? ((Math.random() * 0x7fffffff) | 0);
    return this.emitWithAck<CoopAckBase>('start_game', {
      stageId: params.stageId,
      seed,
    });
  }

  public async leaveRoom(): Promise<void> {
    const hadRoom = Boolean(this.room);
    this.room = null;
    this.searching = false;
    this.notifyState();
    if (hadRoom && this.socket?.connected) {
      await this.emitWithAck<CoopAckBase>('leave_room', {});
    }
  }

  public disconnect(): void {
    this.stopPingLoop();
    this.room = null;
    this.connected = false;
    this.connecting = false;
    this.searching = false;
    if (this.socket) {
      this.socket.disconnect();
      this.socket.removeAllListeners();
      this.socket = null;
    }
    this.socketId = null;
    this.notifyState();
  }

  public sendStageSync(stageId: StageId): void {
    if (!this.socket?.connected || !this.room) return;
    this.room = {
      ...this.room,
      meta: { ...(this.room.meta ?? {}), stageId },
    };
    this.notifyState();
    this.socket.emit('survivors:stage_sync', { kind: 'stage_select', stageId }, () => {});
  }

  public emitPos(data: CoopPosPayload): void {
    if (!this.socket?.connected || !this.room) return;
    this.socket.volatile.emit('survivors:pos', data);
  }

  public emitSkill(payload: CoopSkillPayload): void {
    if (!this.socket?.connected || !this.room) return;
    this.socket.emit('survivors:skill', payload, () => {});
  }

  public emitBossHp(payload: CoopBossHpPayload): void {
    if (!this.socket?.connected || !this.room) return;
    this.socket.emit('survivors:boss_hp', payload, () => {});
  }

  public emitRevive(payload: CoopRevivePayload): void {
    if (!this.socket?.connected || !this.room) return;
    this.socket.emit('survivors:revive', payload, () => {});
  }

  public onStateChange(fn: (snap: CoopClientSnapshot) => void): () => void {
    this.stateListeners.add(fn);
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  public onRoomUpdate(fn: (room: CoopRoomState | null, connected: boolean) => void): () => void {
    this.roomListeners.add(fn);
    return () => {
      this.roomListeners.delete(fn);
    };
  }

  public onGameStarted(fn: (ev: CoopGameStartedEvent) => void): () => void {
    this.gameStartListeners.add(fn);
    return () => {
      this.gameStartListeners.delete(fn);
    };
  }

  public onKicked(fn: (ev: CoopKickedEvent) => void): () => void {
    this.kickedListeners.add(fn);
    return () => {
      this.kickedListeners.delete(fn);
    };
  }

  public onMatchFound(fn: (ev: CoopMatchFoundEvent) => void): () => void {
    this.matchFoundListeners.add(fn);
    return () => {
      this.matchFoundListeners.delete(fn);
    };
  }

  public onRemotePos(fn: (ev: CoopRemotePosEvent) => void): () => void {
    this.posListeners.add(fn);
    return () => {
      this.posListeners.delete(fn);
    };
  }

  public onRemoteSkill(fn: (ev: CoopRemoteSkillEvent) => void): () => void {
    this.skillListeners.add(fn);
    return () => {
      this.skillListeners.delete(fn);
    };
  }

  public onRemoteBossHp(fn: (ev: CoopRemoteBossHpEvent) => void): () => void {
    this.bossHpListeners.add(fn);
    return () => {
      this.bossHpListeners.delete(fn);
    };
  }

  public onRemoteRevive(fn: (ev: CoopRemoteReviveEvent) => void): () => void {
    this.reviveListeners.add(fn);
    return () => {
      this.reviveListeners.delete(fn);
    };
  }

  public onRemoteStageSync(fn: (ev: CoopRemoteStageSyncEvent) => void): () => void {
    this.stageSyncListeners.add(fn);
    return () => {
      this.stageSyncListeners.delete(fn);
    };
  }
}

export const survivorsRealtime = new SurvivorsRealtimeClient();
