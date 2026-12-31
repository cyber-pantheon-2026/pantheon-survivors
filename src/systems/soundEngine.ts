import type { WeaponKind } from '../types/game';

/**
 * Pure Web Audio API procedural sound engine for Pantheon Survivors.
 * Zero external audio assets; includes per-event cooldown throttling and a
 * master dynamics compressor so dense bullet-heaven combat never clips.
 */
const MAX_ACTIVE_VOICES = 14;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeVoices = 0;
  private muted = false;
  private volume = 0.65;
  private lastPlayed = new Map<string, number>();
  private xpPitchStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      try {
        this.ctx = new AudioCtx();
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
        this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
        this.compressor.ratio.setValueAtTime(8, this.ctx.currentTime);
        this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
        this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(
          this.muted ? 0 : this.volume,
          this.ctx.currentTime,
        );

        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.ensureNoiseBuffer(this.ctx);
      } catch {
        this.ctx = null;
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private getOutputNode(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.compressor) return null;
    return this.compressor;
  }

  private canPlay(key: string, minIntervalMs: number): boolean {
    if (this.muted || this.volume <= 0.001) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < minIntervalMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    peakGain: number,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    const out = this.getOutputNode();
    if (!ctx || !out) return;

    const t0 = ctx.currentTime + delaySec;
    const t1 = t0 + durationSec;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t1);
    }

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.012, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    osc.connect(gain);
    gain.connect(out);

    this.activeVoices += 1;
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      osc.disconnect();
      gain.disconnect();
    };

    osc.start(t0);
    osc.stop(t1 + 0.015);
  }

  private playNoiseBurst(
    durationSec: number,
    filterFreq: number,
    peakGain: number,
    filterType: BiquadFilterType = 'bandpass',
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    const out = this.getOutputNode();
    if (!ctx || !out) return;

    const buffer = this.ensureNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (durationSec > buffer.duration) {
      src.loop = true;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    const t0 = ctx.currentTime + delaySec;
    const t1 = t0 + durationSec;
    filter.frequency.setValueAtTime(filterFreq, t0);
    filter.Q.setValueAtTime(1.8, t0);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);

    const maxOffset = Math.max(0, buffer.duration - durationSec);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

    this.activeVoices += 1;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };

    src.start(t0, offset, durationSec);
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 0.65));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(
        this.volume,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getVolume(): number {
    return this.volume;
  }

  public playAttack(kind: WeaponKind): void {
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;
    if (!this.canPlay(`atk:${kind}`, 95)) return;

    switch (kind) {
      case 'orbital_and_bolt':
        this.playTone(740, 1180, 0.09, 'triangle', 0.08);
        this.playTone(1110, 1480, 0.07, 'sine', 0.05, 0.02);
        break;
      case 'arc_and_wave':
        this.playNoiseBurst(0.14, 920, 0.11, 'bandpass');
        this.playTone(340, 150, 0.13, 'sawtooth', 0.07);
        break;
      case 'radiant_aura':
        this.playTone(523.25, 659.25, 0.18, 'sine', 0.06);
        this.playTone(783.99, 1046.5, 0.16, 'triangle', 0.04, 0.03);
        break;
      case 'tidal_beam':
        this.playNoiseBurst(0.18, 620, 0.12, 'lowpass');
        this.playTone(260, 480, 0.15, 'sine', 0.08);
        break;
      case 'homing_lance':
        this.playTone(980, 520, 0.1, 'triangle', 0.09);
        this.playTone(1460, 880, 0.07, 'sine', 0.05);
        break;
      case 'sky_lightning':
        this.playNoiseBurst(0.12, 2400, 0.13, 'highpass');
        this.playTone(1240, 180, 0.12, 'sawtooth', 0.07);
        break;
      case 'meteor_rain':
        this.playNoiseBurst(0.19, 340, 0.13, 'lowpass');
        this.playTone(220, 68, 0.2, 'triangle', 0.1);
        break;
      case 'boomerang':
        this.playTone(460, 760, 0.07, 'triangle', 0.07);
        this.playTone(760, 440, 0.08, 'sine', 0.06, 0.05);
        break;
    }
  }

  public playHit(): void {
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;
    if (!this.canPlay('hit', 55)) return;
    const jitter = 0.92 + Math.random() * 0.18;
    this.playTone(190 * jitter, 95 * jitter, 0.055, 'triangle', 0.075);
  }

  public playKill(): void {
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;
    if (!this.canPlay('kill', 65)) return;
    const jitter = 0.94 + Math.random() * 0.16;
    this.playTone(320 * jitter, 580 * jitter, 0.08, 'sine', 0.07);
    this.playNoiseBurst(0.05, 1600, 0.05, 'bandpass');
  }

  public playXp(): void {
    if (this.activeVoices >= MAX_ACTIVE_VOICES) return;
    if (!this.canPlay('xp', 45)) return;
    const scale = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const freq = scale[this.xpPitchStep % scale.length];
    this.xpPitchStep = (this.xpPitchStep + 1) % scale.length;
    this.playTone(freq, freq * 1.12, 0.07, 'sine', 0.065);
  }

  public playGold(): void {
    if (!this.canPlay('gold', 60)) return;
    this.playTone(1046.5, 1046.5, 0.055, 'triangle', 0.08);
    this.playTone(1567.98, 1620, 0.09, 'sine', 0.085, 0.045);
  }

  public playLevelUp(): void {
    if (!this.canPlay('levelup', 220)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.22, 'triangle', 0.11, idx * 0.055);
      this.playTone(n * 2, n * 2, 0.16, 'sine', 0.04, idx * 0.055);
    });
  }

  public playChest(): void {
    if (!this.canPlay('chest', 250)) return;
    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.26, 'triangle', 0.11, idx * 0.05);
    });
  }

  public playBossWarning(): void {
    if (!this.canPlay('boss', 500)) return;
    for (let i = 0; i < 3; i++) {
      const delay = i * 0.24;
      this.playTone(146.83, 110, 0.2, 'sawtooth', 0.12, delay);
      this.playTone(220, 164.81, 0.2, 'triangle', 0.08, delay);
    }
  }

  public playPlayerHurt(): void {
    if (!this.canPlay('hurt', 140)) return;
    this.playTone(180, 72, 0.14, 'sawtooth', 0.13);
    this.playNoiseBurst(0.09, 420, 0.1, 'lowpass');
  }

  public playRevive(): void {
    if (!this.canPlay('revive', 400)) return;
    const chord = [392, 493.88, 587.33, 783.99, 1174.66];
    chord.forEach((freq, idx) => {
      this.playTone(freq * 0.92, freq * 1.04, 0.45, 'triangle', 0.11, idx * 0.05);
    });
  }

  public playVictory(): void {
    if (!this.canPlay('victory', 400)) return;
    const melody = [
      { f: 523.25, d: 0.16, t: 0 },
      { f: 659.25, d: 0.16, t: 0.11 },
      { f: 783.99, d: 0.18, t: 0.22 },
      { f: 1046.5, d: 0.42, t: 0.34 },
      { f: 1318.5, d: 0.48, t: 0.42 },
    ];
    for (const note of melody) {
      this.playTone(note.f, note.f, note.d, 'triangle', 0.12, note.t);
      this.playTone(note.f * 0.5, note.f * 0.5, note.d, 'sine', 0.07, note.t);
    }
  }

  public playDefeat(): void {
    if (!this.canPlay('defeat', 400)) return;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((f, idx) => {
      this.playTone(f, f * 0.96, 0.28, 'triangle', 0.1, idx * 0.15);
    });
  }

  public playUiClick(): void {
    if (!this.canPlay('ui', 40)) return;
    this.playTone(680, 920, 0.045, 'sine', 0.065);
  }

  public playEarthquakeSlam(): void {
    if (!this.canPlay('quake_slam', 220)) return;
    // Deep tectonic sub-bass thud + lowpass rock-shatter rumble
    this.playTone(96, 32, 0.42, 'triangle', 0.22);
    this.playTone(64, 24, 0.5, 'sine', 0.2, 0.02);
    this.playNoiseBurst(0.32, 260, 0.18, 'lowpass');
    this.playNoiseBurst(0.18, 720, 0.09, 'bandpass', 0.04);
  }

  public playPlayerStun(): void {
    if (!this.canPlay('player_stun', 250)) return;
    this.playTone(880, 620, 0.14, 'sine', 0.11);
    this.playTone(1174.66, 880, 0.16, 'triangle', 0.08, 0.08);
  }

  public playDash(): void {
    if (!this.canPlay('dash', 160)) return;
    this.playNoiseBurst(0.14, 1850, 0.13, 'bandpass');
    this.playTone(540, 1180, 0.12, 'triangle', 0.095);
    this.playTone(820, 420, 0.14, 'sine', 0.06, 0.03);
  }
}

export const soundEngine = new SoundEngine();
