import * as Tone from 'tone';
import type { BgmTrackInfo, StageId } from '../types/game';
import {
  getBgmScoreById,
  getJukeboxTrackById,
  getStageBgmTrack,
  type BgmLeadSynth,
  type BgmScoreDef,
} from '../data/bgmTracks';

const DEFAULT_BGM_VOLUME = 0.45;
const CROSSFADE_SEC = 1.2;
const INITIAL_FADE_IN_SEC = 0.55;
const LOBBY_FADE_IN_SEC = 0.95;
const TOTAL_STEPS_PER_LOOP = 64; // 4 bars of 16th notes in 4/4
const LOBBY_TRACK_ID = 'lobby';

/**
 * Dreamy dark-baroque celestial harp & warm pad loop (90 BPM, D minor)
 * used on the Main Menu and Setup screens when no external `"lobby"` track
 * is listed in `public/audio/bgm/manifest.json`.
 */
const LOBBY_SCORE: BgmScoreDef = {
  id: LOBBY_TRACK_ID,
  stageId: 'stage_1_twilight_cathedral',
  slot: 1,
  isBoss: false,
  title: {
    'zh-TW': '萬神殿星穹前廳',
    en: 'Celestial Cathedral Vestibule',
    ja: '星穹パンテオンの前庭',
  },
  audioFile: 'audio/bgm/lobby.ogg',
  scale: ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5', 'A5'],
  bpm: 90,
  chordProg: [
    ['D3', 'F3', 'A3', 'E4'],
    ['Bb2', 'D3', 'F3', 'A3'],
    ['G2', 'Bb2', 'D3', 'A3'],
    ['A2', 'C#3', 'E3', 'G3'],
  ],
  melody: [
    'A4', null, null, 'F4', 'E4', null, 'D4', null,
    null, 'F4', 'A4', null, 'G4', null, 'F4', null,
    'D5', null, 'C5', null, 'Bb4', null, 'A4', null,
    'G4', null, 'E4', null, 'A4', null, null, null,
  ],
  bass: [
    'D2', null, null, null, null, null, 'A2', null,
    'Bb1', null, null, null, null, null, 'F2', null,
    'G1', null, null, null, null, null, 'D2', null,
    'A1', null, null, null, 'E2', null, null, null,
  ],
  arp: [0, 1, 2, 3, 2, 1, 3, 2],
  drumPattern: {
    kick: [],
    snare: [],
    hat: [],
  },
  leadSynth: 'bell',
  padFilterHz: 900,
};

const LOBBY_HARP_VOICINGS: readonly (readonly string[])[] = [
  ['D4', 'F4', 'A4', 'E5', 'A4', 'F4', 'D5', 'A4'],
  ['Bb3', 'D4', 'F4', 'A4', 'D5', 'A4', 'F4', 'D4'],
  ['G3', 'Bb3', 'D4', 'A4', 'Bb4', 'A4', 'D4', 'Bb3'],
  ['A3', 'C#4', 'E4', 'A4', 'G4', 'E4', 'C#4', 'E4'],
];

type BgmListener = (track: BgmTrackInfo | null) => void;

type ManifestShape =
  | string[]
  | {
      tracks?: Record<string, string>;
      files?: string[];
    }
  | Record<string, string>;

function toTrackInfo(score: BgmScoreDef): BgmTrackInfo {
  return {
    id: score.id,
    stageId: score.stageId,
    slot: score.slot,
    title: score.title,
    bpm: score.bpm,
    isBoss: score.isBoss,
  };
}

function clamp01(val: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

function getBaseUrl(): string {
  try {
    const base = import.meta.env?.BASE_URL;
    if (typeof base === 'string' && base.length > 0) {
      return base.endsWith('/') ? base : `${base}/`;
    }
  } catch {
    // ignore outside Vite
  }
  return '/';
}

function normalizeAudioUrl(baseUrl: string, rawPath: string): string {
  if (/^https?:\/\//i.test(rawPath) || rawPath.startsWith('/')) {
    return rawPath;
  }
  const clean = rawPath.replace(/^\.?\//, '');
  if (clean.startsWith('audio/') || clean.startsWith('assets/')) {
    return `${baseUrl}${clean}`;
  }
  return `${baseUrl}audio/bgm/${clean}`;
}

function basename(path: string): string {
  const parts = path.split('/');
  return parts[parts.length - 1] ?? path;
}

/**
 * Hybrid 24-Track BGM Engine for Pantheon Survivors.
 *
 * - Supports seamless playback of external Google Flow Music / Lyria 3.5 audio
 *   files when listed in `public/audio/bgm/manifest.json` via `Tone.Player`.
 * - Automatically falls back to a rich multi-voice procedural Tone.js synthesis
 *   arrangement (warm filtered pad, per-track voiced lead, arpeggiator, punchy
 *   mono bass, and membrane/noise percussion) with smooth 1.2s deck crossfades
 *   across 10:00, 20:00, endless cycles, and Final Boss transitions.
 * - Fully resilient when AudioContext is suspended or unavailable (e.g. headless Chromium).
 */
export class BgmEngine {
  // Audio graph nodes (lazily created on first unlock / startStage)
  private graphReady = false;
  private limiter: Tone.Limiter | null = null;
  private masterGain: Tone.Gain | null = null;
  private deckGain: Tone.Gain | null = null;
  private delayFx: Tone.FeedbackDelay | null = null;

  // Voice 1: Warm filtered chord pad
  private padFilter: Tone.Filter | null = null;
  private padGain: Tone.Gain | null = null;
  private padSynth: Tone.PolySynth<Tone.Synth> | null = null;

  // Voice 2: Expressive melodic lead + subtle arp texture
  private leadFilter: Tone.Filter | null = null;
  private leadGain: Tone.Gain | null = null;
  private synthLead: Tone.PolySynth<Tone.Synth> | null = null;
  private fmLead: Tone.PolySynth<Tone.FMSynth> | null = null;
  private arpGain: Tone.Gain | null = null;
  private arpSynth: Tone.PolySynth<Tone.Synth> | null = null;

  // Voice 3: Punchy bassline
  private bassGain: Tone.Gain | null = null;
  private bassSynth: Tone.MonoSynth | null = null;

  // Voice 4: Percussion kit
  private drumGain: Tone.Gain | null = null;
  private kickSynth: Tone.MembraneSynth | null = null;
  private snareFilter: Tone.Filter | null = null;
  private snareSynth: Tone.NoiseSynth | null = null;
  private hatFilter: Tone.Filter | null = null;
  private hatSynth: Tone.NoiseSynth | null = null;

  // Sequencer
  private sequence: Tone.Sequence<number> | null = null;

  // Hybrid external audio file player (Lyria 3.5 / Flow Music)
  private fileGain: Tone.Gain | null = null;
  private filePlayer: Tone.Player | null = null;
  private activeFileUrl: string | null = null;
  private usingFilePlayer = false;
  private manifestChecked = false;
  private manifestFilesByKey = new Map<string, string>();

  // Playback & mixer state
  private userUnlocked = false;
  private gestureUnlockArmed = false;
  private gestureUnlockBound: (() => void) | null = null;
  private volume = DEFAULT_BGM_VOLUME;
  private muted = false;
  private activeStageId: StageId | null = null;
  private preferredLobbyTrackId: string | null = null;
  private currentTrack: BgmScoreDef | null = null;
  private activeSynthScore: BgmScoreDef | null = null;
  private isPlaying = false;
  private paused = false;
  private loopCount = 0;
  private lastStepTime = -1;

  // Crossfade transition guard
  private transitionToken = 0;
  private fadeTimer: ReturnType<typeof setTimeout> | null = null;

  // Subscribers
  private listeners = new Set<BgmListener>();

  // =========================================================================
  // Public API
  // =========================================================================

  /**
   * Safely unlocks Web Audio / Tone.js immediately (on load or user gesture).
   * If browser Autoplay Policy keeps the AudioContext suspended, automatically arms a
   * persistent global capture listener (`pointerdown`, `touchstart`, `touchend`, `click`, `keydown`)
   * that stays active until AudioContext is genuinely `running` and pending BGM is audible!
   */
  public unlock(): void {
    if (typeof window === 'undefined') return;
    this.userUnlocked = true;
    this.tryResumeContextAndWake();
  }

  private isAudioContextRunning(): boolean {
    try {
      return Tone.getContext().state === 'running';
    } catch {
      return false;
    }
  }

  private tryResumeContextAndWake(): void {
    if (typeof window === 'undefined') return;
    try {
      const rawCtx = Tone.getContext().rawContext as AudioContext | undefined;
      if (rawCtx && rawCtx.state === 'suspended' && typeof rawCtx.resume === 'function') {
        void rawCtx.resume().catch(() => {});
      }
      const startPromise = Tone.start();
      if (startPromise && typeof startPromise.then === 'function') {
        void startPromise
          .then(() => {
            if (this.isAudioContextRunning()) {
              this.disarmGestureUnlock();
              this.wakePendingPlayback();
            } else {
              this.armGestureUnlock();
            }
          })
          .catch(() => {
            this.armGestureUnlock();
          });
      } else if (this.isAudioContextRunning()) {
        this.disarmGestureUnlock();
        this.wakePendingPlayback();
      } else {
        this.armGestureUnlock();
      }
    } catch {
      this.armGestureUnlock();
    }
  }

  private wakePendingPlayback(): void {
    if (!this.ensureAudioGraph()) return;
    this.applyMasterGain(0.05);
    if (!this.isPlaying || this.paused || !this.currentTrack) return;

    if (this.usingFilePlayer && this.filePlayer) {
      if (this.filePlayer.loaded && this.filePlayer.state !== 'started') {
        try {
          this.filePlayer.start();
        } catch {
          // ignore
        }
      }
      this.rampDeckGain(1, 0.35);
      return;
    }

    if (!this.activeSynthScore || this.activeSynthScore.id !== this.currentTrack.id) {
      this.startFreshTrack(
        this.currentTrack,
        this.activeStageId === null ? LOBBY_FADE_IN_SEC : INITIAL_FADE_IN_SEC,
      );
    } else {
      this.resumeActiveAudio(0.4);
    }
  }

  private armGestureUnlock(): void {
    if (typeof window === 'undefined' || this.gestureUnlockArmed) return;
    if (this.isAudioContextRunning()) return;
    this.gestureUnlockArmed = true;

    const events: ReadonlyArray<keyof WindowEventMap> = [
      'pointerdown',
      'touchstart',
      'touchend',
      'click',
      'keydown',
    ];

    const onGesture = () => {
      this.userUnlocked = true;
      try {
        const rawCtx = Tone.getContext().rawContext as AudioContext | undefined;
        if (rawCtx && rawCtx.state === 'suspended' && typeof rawCtx.resume === 'function') {
          void rawCtx.resume().catch(() => {});
        }
      } catch {
        // ignore
      }
      const p = Tone.start();
      if (p && typeof p.then === 'function') {
        void p
          .then(() => {
            if (this.isAudioContextRunning()) {
              this.disarmGestureUnlock();
              this.wakePendingPlayback();
            }
          })
          .catch(() => {
            // Keep listeners armed until a gesture genuinely unlocks AudioContext!
          });
      }
      if (this.isAudioContextRunning()) {
        this.disarmGestureUnlock();
        this.wakePendingPlayback();
      }
    };

    this.gestureUnlockBound = onGesture;
    for (const ev of events) {
      window.addEventListener(ev, onGesture, { capture: true, passive: true });
    }
  }

  private disarmGestureUnlock(): void {
    if (typeof window === 'undefined' || !this.gestureUnlockArmed || !this.gestureUnlockBound) return;
    const events: ReadonlyArray<keyof WindowEventMap> = [
      'pointerdown',
      'touchstart',
      'touchend',
      'click',
      'keydown',
    ];
    for (const ev of events) {
      window.removeEventListener(ev, this.gestureUnlockBound, true);
    }
    this.gestureUnlockArmed = false;
    this.gestureUnlockBound = null;
  }

  /** Sets the user-chosen Jukebox / Gacha BGM for Main Menu & Lobby screens. */
  public setPreferredLobbyTrack(trackId: string | null): void {
    this.preferredLobbyTrackId = trackId && trackId !== LOBBY_TRACK_ID ? trackId : null;
    if (this.activeStageId === null && this.isPlaying && !this.paused) {
      this.playLobby();
    }
  }

  public getPreferredLobbyTrack(): string {
    return this.preferredLobbyTrackId ?? LOBBY_TRACK_ID;
  }

  private resolveScoreForJukeboxId(trackId: string): BgmScoreDef {
    const jb = getJukeboxTrackById(trackId);
    if (jb.playbackScoreId === LOBBY_TRACK_ID) {
      return LOBBY_SCORE;
    }
    const existing = getBgmScoreById(jb.playbackScoreId);
    if (existing) return existing;
    // External Flow Music original lobby track (e.g. lobby_astral_cafe / lobby_moonlit_chapel / lobby_neon_chill)
    return {
      ...LOBBY_SCORE,
      id: jb.playbackScoreId,
      title: jb.title,
      bpm: jb.bpm,
      audioFile: `assets/bgm/${jb.playbackScoreId}.mp3`,
    };
  }

  private resolveLobbyScore(): BgmScoreDef {
    if (this.preferredLobbyTrackId) {
      return this.resolveScoreForJukeboxId(this.preferredLobbyTrackId);
    }
    return LOBBY_SCORE;
  }

  /**
   * Starts atmospheric Lobby BGM (Main Menu / Setup screens).
   * - Respects user-selected Jukebox BGM (`preferredLobbyTrackId`), falling back to `LOBBY_SCORE`.
   * - Idempotent: calling while the target lobby track is already active is a safe no-op.
   */
  public playLobby(): void {
    // Trigger optional non-blocking manifest check once
    this.checkManifestOnce();

    const targetScore = this.resolveLobbyScore();
    const alreadyPlayingLobby =
      this.isPlaying &&
      !this.paused &&
      this.activeStageId === null &&
      this.currentTrack?.id === targetScore.id;

    if (alreadyPlayingLobby) {
      if (typeof window !== 'undefined') {
        if (!this.isAudioContextRunning()) {
          this.tryResumeContextAndWake();
        } else if (this.ensureAudioGraph()) {
          if (this.usingFilePlayer && this.filePlayer) {
            if (this.filePlayer.loaded && this.filePlayer.state !== 'started') {
              this.resumeActiveAudio(0.45);
            }
          } else if (Tone.getTransport().state !== 'started') {
            this.resumeActiveAudio(0.45);
          }
        }
      }
      return;
    }

    const wasPlaying = this.isPlaying;
    const trackChanged = !this.currentTrack || this.currentTrack.id !== targetScore.id;

    this.activeStageId = null;
    this.currentTrack = targetScore;
    this.isPlaying = true;
    this.paused = false;

    if (trackChanged || !wasPlaying) {
      this.notifySubscribers();
    }

    if (typeof window === 'undefined') return;
    if (!this.isAudioContextRunning()) {
      this.tryResumeContextAndWake();
    }
    if (!this.ensureAudioGraph()) return;

    if (wasPlaying && trackChanged) {
      this.crossfadeTo(targetScore);
    } else if (wasPlaying && !trackChanged && this.activeSynthScore?.id === targetScore.id) {
      this.resumeActiveAudio(0.45);
    } else {
      this.startFreshTrack(targetScore, LOBBY_FADE_IN_SEC);
    }
  }

  /** Plays any Jukebox track by its Jukebox ID or score ID (used in Music Jukebox preview). */
  public playTrackById(trackId: string): void {
    this.checkManifestOnce();
    const targetScore = this.resolveScoreForJukeboxId(trackId);

    const wasPlaying = this.isPlaying;
    const trackChanged = !this.currentTrack || this.currentTrack.id !== targetScore.id;
    this.activeStageId = null;
    this.currentTrack = targetScore;
    this.isPlaying = true;
    this.paused = false;
    this.notifySubscribers();

    if (typeof window === 'undefined') return;
    if (!this.ensureAudioGraph()) return;

    if (wasPlaying && trackChanged) {
      this.crossfadeTo(targetScore);
    } else if (wasPlaying && !trackChanged) {
      this.resumeActiveAudio(0.35);
    } else {
      this.startFreshTrack(targetScore, INITIAL_FADE_IN_SEC);
    }
  }

  /**
   * Unified elapsed-time hook for stage BGM (including Stage 1's dedicated 0–10m opening track
   * smoothly crossfading into the 10m+ escalation track).
   */
  public setStageElapsedSec(stageId: StageId, elapsedSec: number, isFinalBoss = false): void {
    if (this.activeStageId !== stageId || !this.isPlaying) {
      this.startStage(stageId, elapsedSec, isFinalBoss);
    } else {
      this.updateProgress(elapsedSec, isFinalBoss);
    }
  }

  public isPaused(): boolean {
    return this.paused || !this.isPlaying;
  }

  /** Starts BGM playback for a stage (initial or crossfade if already playing). */
  public startStage(
    stageId: StageId,
    elapsedSec = 0,
    isFinalBoss = false,
  ): void {
    this.activeStageId = stageId;
    const targetTrack = getStageBgmTrack(stageId, elapsedSec, isFinalBoss);

    // Trigger optional non-blocking manifest check once
    this.checkManifestOnce();

    const trackChanged = !this.currentTrack || this.currentTrack.id !== targetTrack.id;
    const wasPlaying = this.isPlaying;

    this.currentTrack = targetTrack;
    this.isPlaying = true;
    this.paused = false;

    if (trackChanged || !wasPlaying) {
      this.notifySubscribers();
    }

    if (typeof window === 'undefined') return;
    if (!this.ensureAudioGraph()) return;

    if (wasPlaying && !trackChanged && this.activeSynthScore?.id === targetTrack.id) {
      this.resumeActiveAudio(0.35);
      return;
    }

    if (wasPlaying && trackChanged) {
      const nextUrl = this.resolveManifestAudioUrl(targetTrack);
      if (
        nextUrl &&
        this.usingFilePlayer &&
        this.activeFileUrl === nextUrl &&
        this.filePlayer &&
        this.filePlayer.loaded &&
        this.filePlayer.state === 'started'
      ) {
        this.activeSynthScore = targetTrack;
        return;
      }
      this.crossfadeTo(targetTrack);
    } else {
      this.startFreshTrack(targetTrack, INITIAL_FADE_IN_SEC);
    }
  }

  /**
   * Lightweight O(1) progression hook called during gameplay.
   * Only triggers a smooth crossfade when the active track slot changes
   * (10:00, 20:00, endless 10-min cycle, or Final Boss spawn/despawn).
   */
  public updateProgress(elapsedSec: number, isFinalBoss: boolean): void {
    if (!this.activeStageId || !this.isPlaying) return;
    const nextTrack = getStageBgmTrack(this.activeStageId, elapsedSec, isFinalBoss);
    if (this.currentTrack && this.currentTrack.id === nextTrack.id) {
      return;
    }
    this.currentTrack = nextTrack;
    this.notifySubscribers();
    if (!this.ensureAudioGraph()) return;

    // Seamless handoff when two slots temporarily share the exact same studio MP3
    // (once distinct per-slot MP3s are in manifest.json, URLs differ -> full 1.2s crossfade!)
    const nextUrl = this.resolveManifestAudioUrl(nextTrack);
    if (
      nextUrl &&
      this.usingFilePlayer &&
      this.activeFileUrl === nextUrl &&
      this.filePlayer &&
      this.filePlayer.loaded &&
      this.filePlayer.state === 'started'
    ) {
      this.activeSynthScore = nextTrack;
      return;
    }

    this.crossfadeTo(nextTrack);
  }

  /** Stops all BGM playback cleanly and clears current track. */
  public stop(): void {
    this.cancelPendingTransition();
    this.isPlaying = false;
    this.paused = false;
    this.activeStageId = null;
    this.activeSynthScore = null;
    this.loopCount = 0;
    this.lastStepTime = -1;

    const hadTrack = this.currentTrack !== null;
    this.currentTrack = null;

    if (this.graphReady) {
      try {
        this.deckGain?.gain.cancelScheduledValues(Tone.now());
        this.deckGain?.gain.setValueAtTime(0, Tone.now());
      } catch {
        // ignore
      }
      this.releaseAllSynths();
      this.stopFilePlayer();
      this.stopTransport();
    }

    if (hadTrack) {
      this.notifySubscribers();
    }
  }

  /**
   * Pauses active BGM during pause/level-up by muting the deck gain smoothly
   * WITHOUT stopping or resetting the underlying filePlayer / transport position!
   * Resuming smoothly fades volume back up from the exact current track timestamp.
   */
  public pause(): void {
    if (!this.isPlaying || this.paused) return;
    this.paused = true;
    this.cancelPendingTransition();

    if (!this.graphReady) return;
    try {
      const now = Tone.now();
      this.deckGain?.gain.cancelScheduledValues(now);
      this.deckGain?.gain.rampTo(0, 0.12);
    } catch {
      // ignore
    }
  }

  /** Resumes paused BGM smoothly without restarting the track. */
  public resume(): void {
    if (!this.isPlaying || !this.paused) return;
    this.paused = false;
    if (!this.currentTrack || !this.ensureAudioGraph()) return;
    this.resumeActiveAudio(0.24);
  }

  public setVolume(vol: number): void {
    this.volume = clamp01(vol, DEFAULT_BGM_VOLUME);
    this.applyMasterGain(0.08);
  }

  public setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    this.applyMasterGain(0.05);
  }

  public getVolume(): number {
    return this.volume;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getCurrentTrack(): BgmTrackInfo | null {
    return this.currentTrack ? toTrackInfo(this.currentTrack) : null;
  }

  public subscribe(cb: BgmListener): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  // =========================================================================
  // Audio Graph Construction & Voicing
  // =========================================================================

  private effectiveGain(): number {
    if (this.muted) return 0;
    // Gentle musical curve so 0.45 sits warmly underneath SFX without crowding
    return Math.pow(this.volume, 1.15) * 0.78;
  }

  private applyMasterGain(rampSec = 0.06): void {
    if (!this.graphReady || !this.masterGain) return;
    try {
      const target = this.effectiveGain();
      const now = Tone.now();
      this.masterGain.gain.cancelScheduledValues(now);
      if (Tone.getContext().state === 'running') {
        this.masterGain.gain.rampTo(target, rampSec);
      } else {
        this.masterGain.gain.setValueAtTime(target, now);
      }
    } catch {
      // ignore
    }
  }

  private ensureAudioGraph(): boolean {
    if (this.graphReady) return true;
    if (typeof window === 'undefined') return false;
    // Allow building the audio graph as soon as Web Audio is either unlocked or already running (autoplay permitted).
    if (!this.userUnlocked && !this.isAudioContextRunning()) return false;

    try {
      // Master output with -3 dB brickwall limiter to prevent clipping
      this.limiter = new Tone.Limiter(-3).toDestination();
      this.masterGain = new Tone.Gain(this.effectiveGain()).connect(this.limiter);
      this.deckGain = new Tone.Gain(0).connect(this.masterGain);

      // Subtle rhythmic echo send for atmosphere
      this.delayFx = new Tone.FeedbackDelay({
        delayTime: '8n.',
        feedback: 0.24,
        wet: 0.2,
      }).connect(this.deckGain);

      // Voice 1: Warm filtered chord pad
      this.padFilter = new Tone.Filter({
        type: 'lowpass',
        frequency: 1400,
        rolloff: -12,
        Q: 0.9,
      });
      this.padGain = new Tone.Gain(0.24).connect(this.deckGain);
      this.padFilter.connect(this.padGain);
      this.padSynth = new Tone.PolySynth({
        maxPolyphony: 8,
        voice: Tone.Synth,
        options: {
          oscillator: { type: 'fatsawtooth', count: 3, spread: 24 },
          envelope: {
            attack: 0.32,
            decay: 0.45,
            sustain: 0.62,
            release: 1.1,
          },
          volume: -6,
        },
      }).connect(this.padFilter);

      // Voice 2: Expressive melodic lead (standard Synth + FM Synth pools)
      this.leadFilter = new Tone.Filter({
        type: 'lowpass',
        frequency: 3200,
        rolloff: -12,
        Q: 1.0,
      });
      this.leadGain = new Tone.Gain(0.32).connect(this.deckGain);
      this.leadFilter.connect(this.leadGain);
      this.leadFilter.connect(this.delayFx);

      this.synthLead = new Tone.PolySynth({
        maxPolyphony: 6,
        voice: Tone.Synth,
        options: {
          oscillator: { type: 'triangle' },
          envelope: {
            attack: 0.015,
            decay: 0.22,
            sustain: 0.45,
            release: 0.35,
          },
          volume: -4,
        },
      }).connect(this.leadFilter);

      this.fmLead = new Tone.PolySynth({
        maxPolyphony: 6,
        voice: Tone.FMSynth,
        options: {
          harmonicity: 3.01,
          modulationIndex: 9,
          oscillator: { type: 'sine' },
          modulation: { type: 'triangle' },
          envelope: {
            attack: 0.008,
            decay: 0.48,
            sustain: 0.14,
            release: 0.85,
          },
          modulationEnvelope: {
            attack: 0.006,
            decay: 0.3,
            sustain: 0.12,
            release: 0.4,
          },
          volume: -5,
        },
      }).connect(this.leadFilter);

      // Sparkling arpeggiator sub-voice
      this.arpGain = new Tone.Gain(0.14).connect(this.deckGain);
      this.arpGain.connect(this.delayFx);
      this.arpSynth = new Tone.PolySynth({
        maxPolyphony: 6,
        voice: Tone.Synth,
        options: {
          oscillator: { type: 'triangle' },
          envelope: {
            attack: 0.004,
            decay: 0.14,
            sustain: 0.04,
            release: 0.18,
          },
          volume: -7,
        },
      }).connect(this.arpGain);

      // Voice 3: Punchy MonoSynth bassline
      this.bassGain = new Tone.Gain(0.4).connect(this.deckGain);
      this.bassSynth = new Tone.MonoSynth({
        oscillator: { type: 'sawtooth' },
        filter: {
          type: 'lowpass',
          Q: 2.0,
          rolloff: -24,
        },
        envelope: {
          attack: 0.008,
          decay: 0.18,
          sustain: 0.52,
          release: 0.16,
        },
        filterEnvelope: {
          attack: 0.005,
          decay: 0.16,
          sustain: 0.28,
          release: 0.18,
          baseFrequency: 110,
          octaves: 2.6,
        },
        volume: -5,
      }).connect(this.bassGain);

      // Voice 4: Percussion kit (Membrane kick + filtered Noise snare & hi-hat)
      this.drumGain = new Tone.Gain(0.46).connect(this.deckGain);
      this.kickSynth = new Tone.MembraneSynth({
        pitchDecay: 0.042,
        octaves: 5.5,
        oscillator: { type: 'sine' },
        envelope: {
          attack: 0.002,
          decay: 0.24,
          sustain: 0.01,
          release: 0.18,
        },
        volume: -3,
      }).connect(this.drumGain);

      this.snareFilter = new Tone.Filter({
        type: 'bandpass',
        frequency: 1750,
        Q: 1.1,
      }).connect(this.drumGain);
      this.snareSynth = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: {
          attack: 0.002,
          decay: 0.13,
          sustain: 0,
          release: 0.06,
        },
        volume: -9,
      }).connect(this.snareFilter);

      this.hatFilter = new Tone.Filter({
        type: 'highpass',
        frequency: 7400,
        Q: 0.7,
      }).connect(this.drumGain);
      this.hatSynth = new Tone.NoiseSynth({
        noise: { type: 'white' },
        envelope: {
          attack: 0.001,
          decay: 0.042,
          sustain: 0,
          release: 0.02,
        },
        volume: -15,
      }).connect(this.hatFilter);

      // External audio file player bus
      this.fileGain = new Tone.Gain(0.88).connect(this.deckGain);

      // Synchronized 64-step (4 bars of 16th notes) Tone.Sequence
      const steps = Array.from({ length: TOTAL_STEPS_PER_LOOP }, (_, idx) => idx);
      this.sequence = new Tone.Sequence<number>(
        (time, step) => {
          this.onSequenceStep(time, step);
        },
        steps,
        '16n',
      );
      this.sequence.loop = true;

      this.graphReady = true;
      return true;
    } catch {
      this.graphReady = false;
      return false;
    }
  }

  private configureTrackVoices(score: BgmScoreDef): void {
    if (!this.graphReady) return;
    try {
      const transport = Tone.getTransport();
      transport.bpm.value = score.bpm;

      const isLobby = score.id === LOBBY_TRACK_ID;

      // Update pad filter cutoff for stage/intensity warmth
      if (this.padFilter) {
        this.padFilter.frequency.value = score.padFilterHz;
      }

      // Balance mixer & atmosphere send between dreamy lobby vs punchy combat
      if (this.padGain) {
        this.padGain.gain.value = isLobby ? 0.27 : 0.24;
      }
      if (this.leadGain) {
        this.leadGain.gain.value = isLobby ? 0.21 : 0.32;
      }
      if (this.arpGain) {
        this.arpGain.gain.value = isLobby ? 0.25 : 0.14;
      }
      if (this.bassGain) {
        this.bassGain.gain.value = isLobby ? 0.18 : 0.4;
      }
      if (this.delayFx) {
        this.delayFx.feedback.value = isLobby ? 0.36 : 0.24;
        this.delayFx.wet.value = isLobby ? 0.34 : 0.2;
      }

      if (this.arpSynth) {
        if (isLobby) {
          this.arpSynth.set({
            oscillator: { type: 'sine' },
            envelope: {
              attack: 0.008,
              decay: 0.46,
              sustain: 0.05,
              release: 0.95,
            },
          });
        } else {
          this.arpSynth.set({
            oscillator: { type: 'triangle' },
            envelope: {
              attack: 0.004,
              decay: 0.14,
              sustain: 0.04,
              release: 0.18,
            },
          });
        }
      }

      // Tailor bass timbre slightly by stage mood (or warm cello drone for lobby)
      if (this.bassSynth) {
        if (isLobby) {
          this.bassSynth.set({
            oscillator: { type: 'triangle' },
            filterEnvelope: { baseFrequency: 72, octaves: 1.35 },
          });
        } else if (score.stageId === 'stage_3_abyssal_trench') {
          this.bassSynth.set({
            oscillator: { type: 'triangle' },
            filterEnvelope: { baseFrequency: 78, octaves: 2.0 },
          });
        } else if (score.stageId === 'stage_2_neon_arcade' || score.stageId === 'endless_astral_rift') {
          this.bassSynth.set({
            oscillator: { type: 'sawtooth' },
            filterEnvelope: { baseFrequency: 140, octaves: 3.0 },
          });
        } else {
          this.bassSynth.set({
            oscillator: { type: 'sawtooth' },
            filterEnvelope: { baseFrequency: 110, octaves: 2.4 },
          });
        }
      }

      if (isLobby && this.fmLead && this.leadFilter) {
        // Soft celestial celesta / harp-bell harmonics for Lobby BGM
        this.leadFilter.frequency.value = 3400;
        this.fmLead.set({
          harmonicity: 2.0,
          modulationIndex: 3.4,
          oscillator: { type: 'sine' },
          modulation: { type: 'sine' },
          envelope: { attack: 0.012, decay: 0.85, sustain: 0.08, release: 1.45 },
          modulationEnvelope: { attack: 0.01, decay: 0.45, sustain: 0.06, release: 0.65 },
        });
      } else {
        this.applyLeadVoicePreset(score.leadSynth);
      }
    } catch {
      // ignore
    }
  }

  private applyLeadVoicePreset(preset: BgmLeadSynth): void {
    if (!this.synthLead || !this.fmLead || !this.leadFilter) return;

    switch (preset) {
      case 'bell':
        this.leadFilter.frequency.value = 4600;
        this.fmLead.set({
          harmonicity: 3.01,
          modulationIndex: 10,
          oscillator: { type: 'sine' },
          modulation: { type: 'triangle' },
          envelope: { attack: 0.005, decay: 0.55, sustain: 0.12, release: 0.95 },
          modulationEnvelope: { attack: 0.005, decay: 0.32, sustain: 0.1, release: 0.45 },
        });
        break;
      case 'fm':
        this.leadFilter.frequency.value = 4200;
        this.fmLead.set({
          harmonicity: 2.0,
          modulationIndex: 6.5,
          oscillator: { type: 'triangle' },
          modulation: { type: 'square' },
          envelope: { attack: 0.008, decay: 0.24, sustain: 0.28, release: 0.32 },
          modulationEnvelope: { attack: 0.004, decay: 0.18, sustain: 0.2, release: 0.22 },
        });
        break;
      case 'organ':
        this.leadFilter.frequency.value = 2600;
        this.synthLead.set({
          oscillator: { type: 'fatsawtooth', count: 3, spread: 14 },
          envelope: { attack: 0.018, decay: 0.18, sustain: 0.72, release: 0.32 },
        });
        break;
      case 'saw':
        this.leadFilter.frequency.value = 3600;
        this.synthLead.set({
          oscillator: { type: 'fatsawtooth', count: 3, spread: 20 },
          envelope: { attack: 0.012, decay: 0.2, sustain: 0.52, release: 0.26 },
        });
        break;
      case 'pluck':
        this.leadFilter.frequency.value = 4400;
        this.synthLead.set({
          oscillator: { type: 'triangle' },
          envelope: { attack: 0.004, decay: 0.22, sustain: 0.08, release: 0.26 },
        });
        break;
      case 'choir':
        this.leadFilter.frequency.value = 2100;
        this.synthLead.set({
          oscillator: { type: 'fatsine', count: 3, spread: 26 },
          envelope: { attack: 0.11, decay: 0.32, sustain: 0.74, release: 0.72 },
        });
        break;
    }
  }

  // =========================================================================
  // Track Activation & Smooth 1.2s Crossfade Deck
  // =========================================================================

  private cancelPendingTransition(): void {
    this.transitionToken += 1;
    if (this.fadeTimer !== null) {
      clearTimeout(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private startFreshTrack(score: BgmScoreDef, fadeInSec: number): void {
    this.cancelPendingTransition();
    const token = this.transitionToken;
    this.activateScore(score, token, fadeInSec);
  }

  private crossfadeTo(nextScore: BgmScoreDef): void {
    this.cancelPendingTransition();
    const token = this.transitionToken;

    if (!this.graphReady || !this.deckGain) return;

    // If AudioContext is suspended (e.g. headless Chromium), swap immediately without waiting
    if (Tone.getContext().state !== 'running') {
      this.activateScore(nextScore, token, 0.2);
      return;
    }

    try {
      const now = Tone.now();
      this.deckGain.gain.cancelScheduledValues(now);
      this.deckGain.gain.rampTo(0, CROSSFADE_SEC);
    } catch {
      // ignore
    }

    this.fadeTimer = setTimeout(() => {
      this.fadeTimer = null;
      if (token !== this.transitionToken || !this.isPlaying || this.paused) {
        return;
      }
      this.activateScore(nextScore, token, CROSSFADE_SEC);
    }, Math.round(CROSSFADE_SEC * 1000));
  }

  private activateScore(
    score: BgmScoreDef,
    token: number,
    fadeInSec: number,
  ): void {
    if (token !== this.transitionToken || !this.isPlaying) return;

    this.activeSynthScore = score;
    this.loopCount = 0;
    this.lastStepTime = -1;
    this.releaseAllSynths();
    this.stopFilePlayer();

    const realAudioUrl = this.resolveManifestAudioUrl(score);
    if (realAudioUrl && this.fileGain) {
      this.startExternalAudioFile(realAudioUrl, score, token, fadeInSec);
      return;
    }

    this.startProceduralScore(score, fadeInSec);
  }

  private startProceduralScore(score: BgmScoreDef, fadeInSec: number): void {
    this.usingFilePlayer = false;
    this.configureTrackVoices(score);

    try {
      const transport = Tone.getTransport();
      transport.stop();
      transport.position = 0;

      if (this.sequence) {
        this.sequence.stop(0);
        this.sequence.start(0);
      }

      if (!this.paused) {
        transport.start('+0.02');
      }

      this.rampDeckGain(1, fadeInSec);
    } catch {
      // ignore scheduling failures in restricted environments
    }
  }

  private startExternalAudioFile(
    url: string,
    fallbackScore: BgmScoreDef,
    token: number,
    fadeInSec: number,
  ): void {
    if (!this.fileGain) {
      this.startProceduralScore(fallbackScore, fadeInSec);
      return;
    }

    this.stopTransport();
    this.usingFilePlayer = true;
    this.activeFileUrl = url;

    try {
      const player = new Tone.Player({
        url,
        loop: true,
        autostart: false,
        fadeIn: 0.05,
        fadeOut: 0.05,
        onerror: () => {
          if (token !== this.transitionToken || !this.isPlaying) return;
          this.stopFilePlayer();
          this.startProceduralScore(fallbackScore, fadeInSec);
        },
      }).connect(this.fileGain);

      this.filePlayer = player;

      void player
        .load(url)
        .then(() => {
          if (token !== this.transitionToken || !this.isPlaying) {
            try {
              player.dispose();
            } catch {
              // ignore
            }
            return;
          }
          if (this.paused) return;
          try {
            if (this.isAudioContextRunning()) {
              player.start();
              this.rampDeckGain(1, fadeInSec);
            } else {
              // AudioContext still suspended (mobile autoplay block) -> stay armed so the very next tap starts instantly!
              this.armGestureUnlock();
            }
          } catch {
            this.stopFilePlayer();
            this.startProceduralScore(fallbackScore, fadeInSec);
          }
        })
        .catch(() => {
          if (token !== this.transitionToken || !this.isPlaying) return;
          this.stopFilePlayer();
          this.startProceduralScore(fallbackScore, fadeInSec);
        });
    } catch {
      this.stopFilePlayer();
      this.startProceduralScore(fallbackScore, fadeInSec);
    }
  }

  private resumeActiveAudio(fadeInSec: number): void {
    if (!this.graphReady || !this.currentTrack) return;

    if (this.usingFilePlayer && this.filePlayer) {
      try {
        if (this.filePlayer.loaded && this.filePlayer.state !== 'started') {
          this.filePlayer.start();
        }
        this.rampDeckGain(1, fadeInSec);
      } catch {
        // ignore
      }
      return;
    }

    if (!this.activeSynthScore || this.activeSynthScore.id !== this.currentTrack.id) {
      this.startFreshTrack(this.currentTrack, fadeInSec);
      return;
    }

    try {
      const transport = Tone.getTransport();
      if (transport.state !== 'started') {
        transport.start('+0.02');
      }
      this.rampDeckGain(1, fadeInSec);
    } catch {
      // ignore
    }
  }

  private rampDeckGain(target: number, durationSec: number): void {
    if (!this.deckGain) return;
    try {
      const now = Tone.now();
      this.deckGain.gain.cancelScheduledValues(now);
      if (Tone.getContext().state === 'running' && durationSec > 0.01) {
        this.deckGain.gain.rampTo(target, durationSec);
      } else {
        this.deckGain.gain.setValueAtTime(target, now);
      }
    } catch {
      // ignore
    }
  }

  private stopTransport(): void {
    try {
      const transport = Tone.getTransport();
      if (transport.state !== 'stopped') {
        transport.stop();
      }
      this.sequence?.stop(0);
    } catch {
      // ignore
    }
  }

  private stopFilePlayer(): void {
    this.usingFilePlayer = false;
    this.activeFileUrl = null;
    if (!this.filePlayer) return;
    const old = this.filePlayer;
    this.filePlayer = null;
    try {
      if (old.state === 'started') {
        old.stop();
      }
      old.dispose();
    } catch {
      // ignore
    }
  }

  private releaseAllSynths(): void {
    try {
      this.padSynth?.releaseAll();
      this.synthLead?.releaseAll();
      this.fmLead?.releaseAll();
      this.arpSynth?.releaseAll();
    } catch {
      // ignore
    }
  }

  // =========================================================================
  // Procedural 4-Voice Sequencer Step
  // =========================================================================

  private onSequenceStep(time: number, step: number): void {
    if (!this.isPlaying || this.paused || this.usingFilePlayer) return;
    const score = this.activeSynthScore;
    if (!score) return;

    // Never schedule if AudioContext is suspended or time didn't advance cleanly
    if (Tone.getContext().state !== 'running') return;
    if (time <= this.lastStepTime) return;
    this.lastStepTime = time;

    if (step === 0) {
      this.loopCount += 1;
    }

    const barIndex = Math.floor(step / 16) % Math.max(1, score.chordProg.length);
    const stepInBar = step % 16;
    const macroPhase = (this.loopCount - 1) & 3; // 0..3 subtle 16-bar evolution
    const isLobby = score.id === LOBBY_TRACK_ID;

    // 1. Warm filtered chord pad on the downbeat of each bar
    if (stepInBar === 0 && this.padSynth) {
      const chord = score.chordProg[barIndex];
      if (chord && chord.length > 0) {
        try {
          if (this.padFilter) {
            const filterMod = macroPhase === 2 ? 1.15 : macroPhase === 3 ? 1.08 : 1.0;
            this.padFilter.frequency.setTargetAtTime(
              score.padFilterHz * filterMod,
              time,
              0.25,
            );
          }
          this.padSynth.triggerAttackRelease(chord, '1m', time, isLobby ? 0.36 : 0.42);
        } catch {
          // ignore
        }
      }
    }

    // 2. Melodic lead & bassline on 8th-note grid (32 steps over 4 bars)
    if (step % 2 === 0) {
      const eighthIndex = Math.floor(step / 2);

      // Lead voice
      if (score.melody.length > 0) {
        const note = score.melody[eighthIndex % score.melody.length];
        if (note) {
          const velocity = isLobby
            ? stepInBar % 4 === 0
              ? 0.48
              : 0.36
            : stepInBar % 4 === 0
              ? 0.72
              : 0.56;
          const duration = isLobby
            ? '2n'
            : score.leadSynth === 'choir' || score.leadSynth === 'organ'
              ? '4n'
              : score.leadSynth === 'bell'
                ? '4n.'
                : '8n';
          try {
            if (score.leadSynth === 'bell' || score.leadSynth === 'fm') {
              this.fmLead?.triggerAttackRelease(note, duration, time, velocity);
            } else {
              this.synthLead?.triggerAttackRelease(note, duration, time, velocity);
            }
          } catch {
            // ignore
          }
        }
      }

      // Bass voice
      if (score.bass.length > 0 && this.bassSynth) {
        const bassNote = score.bass[eighthIndex % score.bass.length];
        if (bassNote) {
          const bassVel = isLobby
            ? 0.44
            : stepInBar === 0 || stepInBar === 8
              ? 0.85
              : 0.68;
          try {
            this.bassSynth.triggerAttackRelease(
              bassNote,
              isLobby ? '2n' : '8n',
              time,
              bassVel,
            );
          } catch {
            // ignore
          }
        }
      }
    }

    // 3. Arpeggiator / Celestial Harp texture
    if (this.arpSynth && score.arp.length > 0 && score.scale.length > 0) {
      if (isLobby) {
        if (step % 2 === 0) {
          const barVoicing = LOBBY_HARP_VOICINGS[barIndex % LOBBY_HARP_VOICINGS.length];
          const eighthInBar = Math.floor(stepInBar / 2);
          const harpNote = barVoicing?.[eighthInBar % barVoicing.length];
          if (harpNote) {
            const harpVel = eighthInBar === 0 ? 0.42 : eighthInBar % 2 === 0 ? 0.34 : 0.27;
            try {
              this.arpSynth.triggerAttackRelease(harpNote, '4n', time, harpVel);
            } catch {
              // ignore
            }
          }
        }
      } else {
        const arpOn16th = score.bpm >= 120 || score.isBoss;
        if (arpOn16th || step % 2 === 0) {
          const arpStep = arpOn16th ? step : Math.floor(step / 2);
          const degree = score.arp[arpStep % score.arp.length];
          const scaleNote = score.scale[Math.abs(degree) % score.scale.length];
          if (scaleNote) {
            const arpVel = macroPhase === 1 || macroPhase === 3 ? 0.32 : 0.24;
            try {
              this.arpSynth.triggerAttackRelease(scaleNote, '16n', time, arpVel);
            } catch {
              // ignore
            }
          }
        }
      }
    }

    // 4. Percussion kit (16th-note grid per bar)
    const { kick, snare, hat } = score.drumPattern;
    const isTurnaroundFill = macroPhase === 3 && barIndex === 3 && stepInBar >= 12;

    if (this.kickSynth && kick.length > 0) {
      const kVel = kick[stepInBar % kick.length] ?? 0;
      if (kVel > 0.01) {
        try {
          this.kickSynth.triggerAttackRelease('C1', '8n', time, kVel * 0.9);
        } catch {
          // ignore
        }
      }
    }

    if (this.snareSynth && snare.length > 0) {
      let sVel = snare[stepInBar % snare.length] ?? 0;
      if (isTurnaroundFill && stepInBar % 2 === 0) {
        sVel = Math.max(sVel, 0.55);
      }
      if (sVel > 0.01) {
        try {
          this.snareSynth.triggerAttackRelease('16n', time, sVel * 0.72);
        } catch {
          // ignore
        }
      }
    }

    if (this.hatSynth && hat.length > 0) {
      const hVel = hat[stepInBar % hat.length] ?? 0;
      if (hVel > 0.01) {
        const hatLift = macroPhase === 1 || macroPhase === 3 ? 1.1 : 0.95;
        try {
          this.hatSynth.triggerAttackRelease(
            '32n',
            time,
            Math.min(1, hVel * 0.55 * hatLift),
          );
        } catch {
          // ignore
        }
      }
    }
  }

  // =========================================================================
  // Optional Lyria 3.5 / Flow Music Manifest Loader (Silent, Run Once)
  // =========================================================================

  private checkManifestOnce(): void {
    if (this.manifestChecked) return;
    this.manifestChecked = true;

    if (typeof window === 'undefined' || typeof fetch !== 'function') return;

    const baseUrl = getBaseUrl();
    const manifestUrl = `${baseUrl}audio/bgm/manifest.json`;

    try {
      void fetch(manifestUrl, { cache: 'no-cache' })
        .then(async (res) => {
          if (!res.ok) return;
          const contentType = res.headers.get('content-type') ?? '';
          const text = await res.text();
          // Guard against SPA HTML fallbacks returning 200 OK
          if (
            !contentType.includes('json') &&
            !text.trim().startsWith('{') &&
            !text.trim().startsWith('[')
          ) {
            return;
          }
          const parsed = JSON.parse(text) as ManifestShape;
          this.ingestManifest(parsed, baseUrl);

          // If a real track is available for the currently playing score, switch smoothly
          if (
            this.isPlaying &&
            !this.paused &&
            this.currentTrack &&
            !this.usingFilePlayer &&
            this.resolveManifestAudioUrl(this.currentTrack)
          ) {
            this.crossfadeTo(this.currentTrack);
          }
        })
        .catch(() => {
          // Silently ignore 404 / network / parse errors
        });
    } catch {
      // Silently ignore
    }
  }

  private ingestManifest(data: ManifestShape, baseUrl: string): void {
    if (!data) return;

    const registerFile = (key: string, rawPath: string): void => {
      if (typeof rawPath !== 'string' || !/\.(ogg|mp3|wav|m4a|webm)$/i.test(rawPath)) {
        return;
      }
      const url = normalizeAudioUrl(baseUrl, rawPath);
      this.manifestFilesByKey.set(key, url);
      this.manifestFilesByKey.set(rawPath, url);
      this.manifestFilesByKey.set(basename(rawPath), url);
    };

    if (Array.isArray(data)) {
      for (const entry of data) {
        if (typeof entry === 'string') {
          registerFile(basename(entry), entry);
        }
      }
      return;
    }

    if (typeof data === 'object') {
      const obj = data as {
        tracks?: Record<string, string>;
        files?: string[];
      } & Record<string, unknown>;

      if (Array.isArray(obj.files)) {
        for (const entry of obj.files) {
          if (typeof entry === 'string') {
            registerFile(basename(entry), entry);
          }
        }
      }

      if (obj.tracks && typeof obj.tracks === 'object') {
        for (const [key, value] of Object.entries(obj.tracks)) {
          if (typeof value === 'string') {
            registerFile(key, value);
          }
        }
      }

      for (const [key, value] of Object.entries(obj)) {
        if (key === 'tracks' || key === 'files') continue;
        if (typeof value === 'string') {
          registerFile(key, value);
        }
      }
    }
  }

  private resolveManifestAudioUrl(score: BgmScoreDef): string | null {
    if (this.manifestFilesByKey.size === 0) return null;
    const direct =
      this.manifestFilesByKey.get(score.id) ??
      this.manifestFilesByKey.get(score.audioFile) ??
      this.manifestFilesByKey.get(basename(score.audioFile)) ??
      null;
    if (direct) return direct;

    if (score.id === LOBBY_TRACK_ID) {
      return (
        this.manifestFilesByKey.get('bgm_lobby') ??
        this.manifestFilesByKey.get('lobby.mp3') ??
        this.manifestFilesByKey.get('lobby.wav') ??
        this.manifestFilesByKey.get('lobby.m4a') ??
        this.manifestFilesByKey.get('lobby.webm') ??
        null
      );
    }

    return null;
  }

  // =========================================================================
  // Subscriber Notifications
  // =========================================================================

  private notifySubscribers(): void {
    const snapshot = this.currentTrack ? toTrackInfo(this.currentTrack) : null;
    for (const cb of this.listeners) {
      try {
        cb(snapshot);
      } catch {
        // Isolate listener exceptions
      }
    }
  }
}

export const bgmEngine = new BgmEngine();
