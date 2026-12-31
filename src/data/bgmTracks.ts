import type { BgmTrackInfo, StageId } from '../types/game';

export type BgmLeadSynth = 'bell' | 'saw' | 'fm' | 'pluck' | 'choir' | 'organ';

export interface BgmDrumPattern {
  kick: number[];
  snare: number[];
  hat: number[];
}

export interface BgmScoreDef extends BgmTrackInfo {
  /** Relative path under public/ (e.g. 'audio/bgm/stage1_track1.ogg') for real Lyria 3.5 / Flow Music tracks. */
  audioFile: string;
  /** Pitch-class scale used for harmonic reference and arpeggiation. */
  scale: string[];
  /** 4-bar chord progression (1 chord per bar in 4/4). */
  chordProg: string[][];
  /** 32-step (8th-note over 4 bars) melodic phrase; null = rest. */
  melody: (string | null)[];
  /** 32-step (8th-note over 4 bars) bassline; null = rest. */
  bass: (string | null)[];
  /** Scale/chord tone indices used by the arpeggiator layer. */
  arp: number[];
  /** 16-step (16th-note per bar) percussion velocities (0 = silent, 0..1 = velocity). */
  drumPattern: BgmDrumPattern;
  /** Lead instrument voice preset. */
  leadSynth: BgmLeadSynth;
  /** Lowpass cutoff frequency (Hz) for the warm chord pad voice. */
  padFilterHz: number;
}

export type StageBgmTuple = [BgmScoreDef, BgmScoreDef, BgmScoreDef, BgmScoreDef];

export const BGM_TRACKS: Record<StageId, StageBgmTuple> = {
  // =========================================================================
  // STAGE 1 — TWILIGHT CATHEDRAL (Gothic D minor / Dorian organ & bells)
  // BPM progression: 98 -> 114 -> 130 -> 146 (Requiem Boss)
  // =========================================================================
  stage_1_twilight_cathedral: [
    {
      id: 'bgm_s1_1',
      stageId: 'stage_1_twilight_cathedral',
      slot: 1,
      isBoss: false,
      title: {
        'zh-TW': '暮光大教堂序曲（Stage 1 0–10m）',
        en: 'Twilight Cathedral Overture (Stage 1 0–10m)',
        ja: '黄昏の大聖堂・序曲（Stage 1 0–10m）',
      },
      audioFile: 'assets/bgm/s1_cathedral_early.mp3',
      scale: ['D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5'],
      bpm: 108,
      chordProg: [
        ['D3', 'F3', 'A3', 'C4'],
        ['G3', 'B3', 'D4', 'F4'],
        ['C3', 'E3', 'G3', 'B3'],
        ['A2', 'C3', 'E3', 'A3'],
      ],
      melody: [
        'A4', null, 'F4', null, 'E4', 'F4', 'A4', null,
        'B4', null, 'G4', null, 'F4', null, 'D4', null,
        'E4', null, 'G4', 'A4', 'C5', null, 'B4', 'G4',
        'A4', null, 'E4', null, 'D4', null, null, null,
      ],
      bass: [
        'D2', null, null, null, 'D2', null, 'A2', null,
        'G2', null, null, null, 'G2', null, 'D2', null,
        'C2', null, null, null, 'C2', null, 'G2', null,
        'A1', null, null, null, 'A2', null, 'E2', null,
      ],
      arp: [0, 2, 4, 2, 0, 3, 4, 6],
      drumPattern: {
        kick:  [0.85, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0, 0, 0],
        hat:   [0.35, 0, 0.2, 0, 0.3, 0, 0.2, 0, 0.35, 0, 0.2, 0, 0.3, 0, 0.25, 0],
      },
      leadSynth: 'bell',
      padFilterHz: 1050,
    },
    {
      id: 'bgm_s1_2',
      stageId: 'stage_1_twilight_cathedral',
      slot: 2,
      isBoss: false,
      title: {
        'zh-TW': '玫瑰窗下的管風琴行軍',
        en: 'Nave of the Rose Window',
        ja: '薔薇窓の下のオルガン行進',
      },
      audioFile: 'audio/bgm/stage1_track2.ogg',
      scale: ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5'],
      bpm: 114,
      chordProg: [
        ['D3', 'F3', 'A3', 'D4'],
        ['Bb2', 'D3', 'F3', 'Bb3'],
        ['C3', 'E3', 'G3', 'C4'],
        ['A2', 'C3', 'E3', 'A3'],
      ],
      melody: [
        'D5', null, 'A4', 'F4', 'G4', 'A4', 'Bb4', 'A4',
        'F4', null, 'D4', 'F4', 'G4', null, 'F4', 'E4',
        'G4', 'A4', 'C5', null, 'Bb4', 'A4', 'G4', 'E4',
        'A4', null, 'E4', 'G4', 'F4', 'E4', 'D4', null,
      ],
      bass: [
        'D2', null, 'D2', 'F2', 'A2', null, 'F2', null,
        'Bb1', null, 'Bb1', 'D2', 'F2', null, 'D2', null,
        'C2', null, 'C2', 'E2', 'G2', null, 'E2', null,
        'A1', null, 'A1', 'C2', 'E2', null, 'G2', 'E2',
      ],
      arp: [0, 2, 4, 7, 4, 2, 5, 4],
      drumPattern: {
        kick:  [0.9, 0, 0, 0, 0, 0, 0.55, 0, 0.85, 0, 0, 0, 0, 0, 0.4, 0],
        snare: [0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0.3],
        hat:   [0.4, 0, 0.3, 0.2, 0.45, 0, 0.3, 0, 0.4, 0, 0.3, 0.2, 0.45, 0, 0.35, 0.25],
      },
      leadSynth: 'organ',
      padFilterHz: 1420,
    },
    {
      id: 'bgm_s1_3',
      stageId: 'stage_1_twilight_cathedral',
      slot: 3,
      isBoss: false,
      title: {
        'zh-TW': '緋光聖殿・殘響狂詩',
        en: 'Crimson Stained-Glass Toccata',
        ja: '緋光聖堂のトッカータ',
      },
      audioFile: 'audio/bgm/stage1_track3.ogg',
      scale: ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C#5', 'D5'],
      bpm: 130,
      chordProg: [
        ['D3', 'F3', 'A3', 'D4'],
        ['G2', 'Bb2', 'D3', 'G3'],
        ['Bb2', 'D3', 'F3', 'Bb3'],
        ['A2', 'C#3', 'E3', 'A3'],
      ],
      melody: [
        'A4', 'D5', 'F5', 'E5', 'D5', 'C#5', 'D5', 'A4',
        'Bb4', 'G4', 'D5', 'Bb4', 'A4', 'G4', 'F4', 'G4',
        'F4', 'Bb4', 'D5', 'F5', 'E5', 'D5', 'C#5', 'Bb4',
        'A4', 'C#5', 'E5', 'G5', 'F5', 'E5', 'C#5', 'A4',
      ],
      bass: [
        'D2', 'D2', 'A2', 'D2', 'D2', 'F2', 'A2', 'F2',
        'G1', 'G1', 'D2', 'G1', 'G1', 'Bb1', 'D2', 'Bb1',
        'Bb1', 'Bb1', 'F2', 'Bb1', 'Bb1', 'D2', 'F2', 'D2',
        'A1', 'A1', 'E2', 'A1', 'A1', 'C#2', 'E2', 'G2',
      ],
      arp: [0, 4, 2, 7, 5, 4, 6, 7],
      drumPattern: {
        kick:  [0.95, 0, 0, 0.55, 0, 0, 0.7, 0, 0.9, 0, 0.5, 0, 0, 0, 0.65, 0],
        snare: [0, 0, 0, 0, 0.85, 0, 0, 0.25, 0, 0, 0, 0, 0.9, 0, 0.3, 0.35],
        hat:   [0.5, 0.25, 0.4, 0.25, 0.55, 0.25, 0.4, 0.3, 0.5, 0.25, 0.4, 0.25, 0.55, 0.3, 0.45, 0.35],
      },
      leadSynth: 'organ',
      padFilterHz: 1850,
    },
    {
      id: 'bgm_s1_boss',
      stageId: 'stage_1_twilight_cathedral',
      slot: 4,
      isBoss: true,
      title: {
        'zh-TW': '守鐘者安魂曲・阿爾卡納',
        en: 'Requiem of Arcana, Twilight Bellkeeper',
        ja: '黄昏の鐘守・アルカナ鎮魂曲',
      },
      audioFile: 'audio/bgm/stage1_track4.ogg',
      scale: ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C#5', 'D5'],
      bpm: 146,
      chordProg: [
        ['D3', 'F3', 'A3', 'D4'],
        ['E3', 'G3', 'Bb3', 'C#4'],
        ['G2', 'Bb2', 'D3', 'F3'],
        ['A2', 'C#3', 'E3', 'G3'],
      ],
      melody: [
        'D5', 'A4', 'F5', 'E5', 'D5', 'Bb4', 'A4', 'D5',
        'C#5', 'E5', 'G5', 'F5', 'E5', 'C#5', 'Bb4', 'A4',
        'G4', 'Bb4', 'D5', 'G5', 'F5', 'D5', 'Bb4', 'A4',
        'A4', 'C#5', 'E5', 'A5', 'G5', 'F5', 'E5', 'C#5',
      ],
      bass: [
        'D2', 'D2', 'D2', 'A2', 'D2', 'F2', 'A2', 'D3',
        'E2', 'E2', 'Bb2', 'E2', 'C#2', 'E2', 'G2', 'Bb2',
        'G1', 'G1', 'G1', 'D2', 'G1', 'Bb1', 'D2', 'F2',
        'A1', 'A1', 'A1', 'E2', 'A1', 'C#2', 'E2', 'A2',
      ],
      arp: [0, 2, 4, 6, 7, 6, 4, 2, 0, 5, 4, 7, 6, 4, 2, 1],
      drumPattern: {
        kick:  [1.0, 0, 0.65, 0, 0, 0.55, 0.8, 0, 1.0, 0, 0.7, 0, 0, 0.6, 0.85, 0.5],
        snare: [0, 0, 0, 0, 0.95, 0, 0, 0.35, 0, 0, 0, 0.3, 0.95, 0, 0.4, 0.55],
        hat:   [0.6, 0.35, 0.55, 0.35, 0.65, 0.35, 0.55, 0.4, 0.6, 0.35, 0.55, 0.35, 0.65, 0.4, 0.6, 0.5],
      },
      leadSynth: 'organ',
      padFilterHz: 2250,
    },
  ],

  // =========================================================================
  // STAGE 2 — NEON ARCADE (Retro synthwave F# minor / Phrygian arps & snare)
  // BPM progression: 118 -> 128 -> 140 -> 156 (Overclock Boss)
  // =========================================================================
  stage_2_neon_arcade: [
    {
      id: 'bgm_s2_1',
      stageId: 'stage_2_neon_arcade',
      slot: 1,
      isBoss: false,
      title: {
        'zh-TW': '霓虹投幣口・午夜漫遊',
        en: 'Midnight Coin-Op Boulevard',
        ja: 'ネオン街機・真夜中の回廊',
      },
      audioFile: 'audio/bgm/stage2_track1.ogg',
      scale: ['F#4', 'G#4', 'A4', 'B4', 'C#5', 'D5', 'E5', 'F#5'],
      bpm: 118,
      chordProg: [
        ['F#3', 'A3', 'C#4', 'E4'],
        ['D3', 'F#3', 'A3', 'C#4'],
        ['A2', 'C#3', 'E3', 'A3'],
        ['E3', 'G#3', 'B3', 'E4'],
      ],
      melody: [
        'C#5', null, 'A4', 'B4', 'C#5', null, 'E5', null,
        'D5', null, 'C#5', 'A4', 'F#4', null, 'A4', null,
        'E5', null, 'C#5', 'B4', 'A4', null, 'C#5', null,
        'B4', null, 'G#4', 'A4', 'B4', null, 'G#4', null,
      ],
      bass: [
        'F#2', 'F#2', 'F#2', 'F#2', 'F#2', 'F#2', 'A2', 'G#2',
        'D2', 'D2', 'D2', 'D2', 'D2', 'D2', 'F#2', 'E2',
        'A1', 'A1', 'A1', 'A1', 'A1', 'A1', 'C#2', 'B1',
        'E2', 'E2', 'E2', 'E2', 'E2', 'E2', 'G#2', 'E2',
      ],
      arp: [0, 2, 4, 7, 4, 2, 4, 6],
      drumPattern: {
        kick:  [0.9, 0, 0, 0, 0.8, 0, 0, 0, 0.9, 0, 0, 0, 0.8, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.85, 0, 0, 0, 0, 0, 0, 0, 0.88, 0, 0, 0],
        hat:   [0.35, 0.2, 0.45, 0.2, 0.35, 0.2, 0.45, 0.2, 0.35, 0.2, 0.45, 0.2, 0.35, 0.2, 0.5, 0.25],
      },
      leadSynth: 'pluck',
      padFilterHz: 1650,
    },
    {
      id: 'bgm_s2_2',
      stageId: 'stage_2_neon_arcade',
      slot: 2,
      isBoss: false,
      title: {
        'zh-TW': '超頻數據高速公路',
        en: 'Overclocked Data Highway',
        ja: 'オーバークロック・ハイウェイ',
      },
      audioFile: 'audio/bgm/stage2_track2.ogg',
      scale: ['F#4', 'G#4', 'A4', 'B4', 'C#5', 'D5', 'E5', 'F#5'],
      bpm: 128,
      chordProg: [
        ['F#3', 'A3', 'C#4', 'F#4'],
        ['E3', 'G#3', 'B3', 'E4'],
        ['D3', 'F#3', 'A3', 'D4'],
        ['C#3', 'E#3', 'G#3', 'C#4'],
      ],
      melody: [
        'F#5', null, 'E5', 'C#5', 'A4', 'B4', 'C#5', null,
        'E5', 'D5', 'B4', null, 'G#4', 'A4', 'B4', 'C#5',
        'D5', null, 'C#5', 'A4', 'F#4', 'A4', 'D5', 'E5',
        'C#5', 'B4', 'G#4', 'B4', 'C#5', null, 'G#4', null,
      ],
      bass: [
        'F#2', 'F#3', 'F#2', 'F#2', 'F#3', 'F#2', 'A2', 'F#2',
        'E2', 'E3', 'E2', 'E2', 'E3', 'E2', 'G#2', 'E2',
        'D2', 'D3', 'D2', 'D2', 'D3', 'D2', 'F#2', 'D2',
        'C#2', 'C#3', 'C#2', 'C#2', 'C#3', 'C#2', 'G#2', 'E2',
      ],
      arp: [0, 4, 2, 7, 6, 4, 2, 4],
      drumPattern: {
        kick:  [0.95, 0, 0, 0, 0.85, 0, 0, 0.45, 0.95, 0, 0, 0, 0.85, 0, 0.5, 0],
        snare: [0, 0, 0, 0, 0.92, 0, 0, 0, 0, 0, 0, 0, 0.95, 0, 0, 0.35],
        hat:   [0.45, 0.3, 0.55, 0.3, 0.45, 0.3, 0.55, 0.35, 0.45, 0.3, 0.55, 0.3, 0.45, 0.35, 0.6, 0.4],
      },
      leadSynth: 'saw',
      padFilterHz: 2100,
    },
    {
      id: 'bgm_s2_3',
      stageId: 'stage_2_neon_arcade',
      slot: 3,
      isBoss: false,
      title: {
        'zh-TW': '霓虹脈衝・極限飄移',
        en: 'Neon Pulse Phrygian Drift',
        ja: 'ネオンパルス・極限疾走',
      },
      audioFile: 'audio/bgm/stage2_track3.ogg',
      scale: ['F#4', 'G4', 'A4', 'B4', 'C#5', 'D5', 'E5', 'F#5'],
      bpm: 140,
      chordProg: [
        ['F#3', 'A3', 'C#4', 'F#4'],
        ['G3', 'B3', 'D4', 'G4'],
        ['E3', 'G3', 'B3', 'E4'],
        ['G3', 'B3', 'D4', 'F#4'],
      ],
      melody: [
        'F#5', 'G5', 'F#5', 'C#5', 'A4', 'C#5', 'F#5', 'E5',
        'D5', 'G5', 'F#5', 'D5', 'B4', 'D5', 'G5', 'F#5',
        'E5', 'B4', 'G4', 'B4', 'E5', 'F#5', 'G5', 'E5',
        'D5', 'C#5', 'B4', 'A4', 'G4', 'A4', 'C#5', 'E5',
      ],
      bass: [
        'F#2', 'F#2', 'F#3', 'F#2', 'F#2', 'C#3', 'F#2', 'A2',
        'G2', 'G2', 'G3', 'G2', 'G2', 'D3', 'G2', 'B2',
        'E2', 'E2', 'E3', 'E2', 'E2', 'B2', 'E2', 'G2',
        'G2', 'G2', 'F#2', 'E2', 'D2', 'C#2', 'B1', 'C#2',
      ],
      arp: [0, 1, 4, 7, 5, 4, 1, 0, 2, 4, 6, 7, 4, 2, 1, 4],
      drumPattern: {
        kick:  [1.0, 0, 0, 0.5, 0.85, 0, 0.55, 0, 1.0, 0, 0.45, 0, 0.85, 0, 0.65, 0],
        snare: [0, 0, 0, 0, 0.95, 0, 0, 0.3, 0, 0, 0, 0, 0.98, 0, 0.35, 0.45],
        hat:   [0.55, 0.35, 0.6, 0.35, 0.55, 0.35, 0.65, 0.4, 0.55, 0.35, 0.6, 0.35, 0.55, 0.4, 0.65, 0.5],
      },
      leadSynth: 'fm',
      padFilterHz: 2450,
    },
    {
      id: 'bgm_s2_boss',
      stageId: 'stage_2_neon_arcade',
      slot: 4,
      isBoss: true,
      title: {
        'zh-TW': '超頻終端・哨衛歐米茄',
        en: 'Overclock Protocol: Omega Sentinel',
        ja: '極限超頻・中枢哨衛オメガ',
      },
      audioFile: 'audio/bgm/stage2_track4.ogg',
      scale: ['F#4', 'G4', 'A4', 'B4', 'C#5', 'D5', 'E#5', 'F#5'],
      bpm: 156,
      chordProg: [
        ['F#3', 'A3', 'C#4', 'F#4'],
        ['G3', 'B3', 'D4', 'G4'],
        ['D3', 'F#3', 'A3', 'D4'],
        ['C#3', 'E#3', 'G#3', 'B3'],
      ],
      melody: [
        'F#5', 'C#5', 'G5', 'F#5', 'C#5', 'A4', 'C#5', 'F#5',
        'G5', 'D5', 'B4', 'D5', 'G5', 'F#5', 'D5', 'B4',
        'A4', 'D5', 'F#5', 'A5', 'G5', 'F#5', 'D5', 'C#5',
        'E#5', 'C#5', 'G#5', 'F#5', 'E#5', 'D5', 'C#5', 'B4',
      ],
      bass: [
        'F#2', 'F#2', 'F#3', 'F#2', 'C#3', 'F#2', 'F#3', 'C#3',
        'G2', 'G2', 'G3', 'G2', 'D3', 'G2', 'G3', 'D3',
        'D2', 'D2', 'D3', 'D2', 'A2', 'D2', 'D3', 'A2',
        'C#2', 'C#2', 'C#3', 'C#2', 'G#2', 'C#2', 'B2', 'G#2',
      ],
      arp: [0, 4, 7, 1, 7, 4, 2, 0, 0, 5, 7, 4, 6, 4, 1, 0],
      drumPattern: {
        kick:  [1.0, 0, 0.7, 0, 0.9, 0, 0.65, 0.45, 1.0, 0, 0.75, 0, 0.9, 0.55, 0.8, 0.55],
        snare: [0, 0, 0, 0, 1.0, 0, 0, 0.4, 0, 0, 0, 0.35, 1.0, 0, 0.45, 0.65],
        hat:   [0.65, 0.4, 0.6, 0.4, 0.7, 0.4, 0.6, 0.45, 0.65, 0.4, 0.6, 0.4, 0.7, 0.45, 0.65, 0.55],
      },
      leadSynth: 'saw',
      padFilterHz: 2800,
    },
  ],

  // =========================================================================
  // STAGE 3 — ABYSSAL TRENCH (Deep C minor / Aeolian sonar bells & sub-bass)
  // BPM progression: 92 -> 108 -> 124 -> 142 (Leviathan Boss)
  // =========================================================================
  stage_3_abyssal_trench: [
    {
      id: 'bgm_s3_1',
      stageId: 'stage_3_abyssal_trench',
      slot: 1,
      isBoss: false,
      title: {
        'zh-TW': '萬米深淵的蒼藍聲納',
        en: 'Bioluminescent Sonar Drift',
        ja: '万メートル深海の蒼藍ソナー',
      },
      audioFile: 'audio/bgm/stage3_track1.ogg',
      scale: ['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'Bb4', 'C5'],
      bpm: 92,
      chordProg: [
        ['C3', 'Eb3', 'G3', 'Bb3'],
        ['Ab2', 'C3', 'Eb3', 'G3'],
        ['F2', 'Ab2', 'C3', 'Eb3'],
        ['G2', 'Bb2', 'D3', 'F3'],
      ],
      melody: [
        'G4', null, null, 'Eb4', 'F4', null, 'G4', null,
        'Ab4', null, 'G4', null, 'Eb4', null, null, null,
        'F4', null, 'Ab4', null, 'C5', null, 'Bb4', 'G4',
        'D4', null, 'F4', 'G4', 'Eb4', null, null, null,
      ],
      bass: [
        'C2', null, null, null, 'C2', null, 'G1', null,
        'Ab1', null, null, null, 'Ab1', null, 'Eb2', null,
        'F1', null, null, null, 'F1', null, 'C2', null,
        'G1', null, null, null, 'G1', null, 'D2', null,
      ],
      arp: [0, 2, 4, 6, 4, 2, 3, 5],
      drumPattern: {
        kick:  [0.85, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.65, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 0, 0, 0, 0, 0.45, 0, 0, 0, 0, 0, 0, 0],
        hat:   [0.25, 0, 0, 0.2, 0.3, 0, 0.2, 0, 0.25, 0, 0, 0.2, 0.3, 0, 0.22, 0],
      },
      leadSynth: 'bell',
      padFilterHz: 780,
    },
    {
      id: 'bgm_s3_2',
      stageId: 'stage_3_abyssal_trench',
      slot: 2,
      isBoss: false,
      title: {
        'zh-TW': '轉向洋流與發光水母群',
        en: 'Shifting Currents of the Trench',
        ja: '深淵海流と発光水母の舞',
      },
      audioFile: 'audio/bgm/stage3_track2.ogg',
      scale: ['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'Bb4', 'C5'],
      bpm: 108,
      chordProg: [
        ['C3', 'Eb3', 'G3', 'C4'],
        ['Eb3', 'G3', 'Bb3', 'D4'],
        ['Ab2', 'C3', 'Eb3', 'Ab3'],
        ['Bb2', 'D3', 'F3', 'Bb3'],
      ],
      melody: [
        'C5', 'Bb4', 'G4', null, 'Eb4', 'F4', 'G4', 'Bb4',
        'G4', null, 'Eb4', 'G4', 'Bb4', 'C5', 'D5', null,
        'C5', 'Ab4', 'Eb4', 'Ab4', 'C5', 'Bb4', 'Ab4', 'G4',
        'F4', null, 'G4', 'Bb4', 'F4', 'Eb4', 'D4', null,
      ],
      bass: [
        'C2', null, 'G1', 'C2', 'Eb2', null, 'C2', null,
        'Eb2', null, 'Bb1', 'Eb2', 'G2', null, 'Eb2', null,
        'Ab1', null, 'Eb2', 'Ab1', 'C2', null, 'Ab1', null,
        'Bb1', null, 'F2', 'Bb1', 'D2', null, 'Bb1', 'G1',
      ],
      arp: [0, 2, 4, 7, 6, 4, 2, 1, 0, 3, 5, 7, 5, 3, 2, 4],
      drumPattern: {
        kick:  [0.9, 0, 0, 0, 0, 0, 0.65, 0, 0.8, 0, 0, 0.45, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0.75, 0, 0.25, 0],
        hat:   [0.35, 0.2, 0.3, 0.2, 0.4, 0.2, 0.35, 0.2, 0.35, 0.2, 0.3, 0.2, 0.4, 0.25, 0.35, 0.25],
      },
      leadSynth: 'pluck',
      padFilterHz: 1050,
    },
    {
      id: 'bgm_s3_3',
      stageId: 'stage_3_abyssal_trench',
      slot: 3,
      isBoss: false,
      title: {
        'zh-TW': '深海高壓・暗湧激流',
        en: 'Crush Depth Riptide',
        ja: '極限水圧・深淵の激流',
      },
      audioFile: 'audio/bgm/stage3_track3.ogg',
      scale: ['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'B4', 'C5'],
      bpm: 124,
      chordProg: [
        ['C3', 'Eb3', 'G3', 'C4'],
        ['F2', 'Ab2', 'C3', 'F3'],
        ['Ab2', 'C3', 'Eb3', 'Ab3'],
        ['G2', 'B2', 'D3', 'F3'],
      ],
      melody: [
        'G4', 'C5', 'Eb5', 'D5', 'C5', 'G4', 'Eb4', 'G4',
        'Ab4', 'F4', 'C5', 'Ab4', 'G4', 'F4', 'Eb4', 'F4',
        'Eb4', 'Ab4', 'C5', 'Eb5', 'D5', 'C5', 'B4', 'Ab4',
        'G4', 'B4', 'D5', 'F5', 'Eb5', 'D5', 'B4', 'G4',
      ],
      bass: [
        'C2', 'C2', 'G1', 'C2', 'C2', 'Eb2', 'G2', 'Eb2',
        'F1', 'F1', 'C2', 'F1', 'F1', 'Ab1', 'C2', 'Ab1',
        'Ab1', 'Ab1', 'Eb2', 'Ab1', 'Ab1', 'C2', 'Eb2', 'C2',
        'G1', 'G1', 'D2', 'G1', 'G1', 'B1', 'D2', 'F2',
      ],
      arp: [0, 4, 2, 7, 5, 4, 6, 4],
      drumPattern: {
        kick:  [0.95, 0, 0, 0.5, 0, 0, 0.75, 0, 0.9, 0, 0.5, 0, 0, 0, 0.65, 0],
        snare: [0, 0, 0, 0, 0.85, 0, 0, 0.25, 0, 0, 0, 0, 0.9, 0, 0.3, 0.35],
        hat:   [0.45, 0.25, 0.4, 0.25, 0.5, 0.25, 0.4, 0.3, 0.45, 0.25, 0.4, 0.25, 0.5, 0.3, 0.45, 0.35],
      },
      leadSynth: 'fm',
      padFilterHz: 1380,
    },
    {
      id: 'bgm_s3_boss',
      stageId: 'stage_3_abyssal_trench',
      slot: 4,
      isBoss: true,
      title: {
        'zh-TW': '古鯨覺醒・利維坦核心',
        en: 'Awakening of Leviathan Core',
        ja: '古鯨覚醒・リヴァイアサン中核',
      },
      audioFile: 'audio/bgm/stage3_track4.ogg',
      scale: ['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'B4', 'C5'],
      bpm: 142,
      chordProg: [
        ['C3', 'Eb3', 'G3', 'C4'],
        ['Ab2', 'C3', 'Eb3', 'G3'],
        ['F2', 'Ab2', 'C3', 'D3'],
        ['G2', 'B2', 'D3', 'G3'],
      ],
      melody: [
        'C5', 'G4', 'Eb5', 'D5', 'C5', 'Ab4', 'G4', 'C5',
        'Eb5', 'C5', 'Ab4', 'C5', 'Eb5', 'F5', 'G5', 'Eb5',
        'F5', 'D5', 'C5', 'Ab4', 'F4', 'Ab4', 'C5', 'D5',
        'B4', 'D5', 'G5', 'F5', 'Eb5', 'D5', 'B4', 'G4',
      ],
      bass: [
        'C2', 'C2', 'C2', 'G1', 'C2', 'Eb2', 'G2', 'C2',
        'Ab1', 'Ab1', 'Ab1', 'Eb2', 'Ab1', 'C2', 'Eb2', 'Ab1',
        'F1', 'F1', 'F1', 'C2', 'F1', 'Ab1', 'C2', 'D2',
        'G1', 'G1', 'G1', 'D2', 'G1', 'B1', 'D2', 'G2',
      ],
      arp: [0, 2, 4, 7, 5, 4, 2, 0, 0, 3, 5, 7, 6, 4, 2, 1],
      drumPattern: {
        kick:  [1.0, 0, 0.65, 0, 0, 0.6, 0.85, 0, 1.0, 0, 0.7, 0, 0, 0.55, 0.85, 0.5],
        snare: [0, 0, 0, 0, 0.95, 0, 0, 0.35, 0, 0, 0, 0.3, 0.98, 0, 0.4, 0.55],
        hat:   [0.55, 0.3, 0.5, 0.3, 0.6, 0.35, 0.5, 0.35, 0.55, 0.3, 0.5, 0.3, 0.6, 0.4, 0.55, 0.45],
      },
      leadSynth: 'bell',
      padFilterHz: 1620,
    },
  ],

  // =========================================================================
  // STAGE 4 — LUNAR ARK (Ethereal E minor / Lydian glass plucks & cosmic pads)
  // BPM progression: 102 -> 116 -> 132 -> 148 (Eclipse Boss)
  // =========================================================================
  stage_4_lunar_ark: [
    {
      id: 'bgm_s4_1',
      stageId: 'stage_4_lunar_ark',
      slot: 1,
      isBoss: false,
      title: {
        'zh-TW': '銀月低重力漂流',
        en: 'Zero-G Silver Regolith',
        ja: '銀月の低重力漂流',
      },
      audioFile: 'audio/bgm/stage4_track1.ogg',
      scale: ['E4', 'F#4', 'G4', 'A4', 'B4', 'C#5', 'D5', 'E5'],
      bpm: 102,
      chordProg: [
        ['E3', 'G3', 'B3', 'F#4'],
        ['C3', 'E3', 'G3', 'F#4'],
        ['D3', 'F#3', 'A3', 'B3'],
        ['B2', 'D3', 'F#3', 'A3'],
      ],
      melody: [
        'B4', null, 'F#4', 'G4', 'B4', null, 'E5', null,
        'F#5', null, 'E5', 'B4', 'G4', null, 'A4', null,
        'A4', null, 'D5', 'C#5', 'B4', null, 'A4', 'F#4',
        'F#4', null, 'A4', null, 'B4', null, null, null,
      ],
      bass: [
        'E2', null, null, 'B2', 'E2', null, 'G2', null,
        'C2', null, null, 'G2', 'C2', null, 'E2', null,
        'D2', null, null, 'A2', 'D2', null, 'F#2', null,
        'B1', null, null, 'F#2', 'B1', null, 'D2', null,
      ],
      arp: [0, 2, 4, 5, 7, 5, 4, 2],
      drumPattern: {
        kick:  [0.8, 0, 0, 0, 0, 0, 0.5, 0, 0.75, 0, 0, 0, 0, 0, 0, 0],
        snare: [0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0, 0.6, 0, 0, 0],
        hat:   [0.35, 0, 0.25, 0.15, 0.35, 0, 0.25, 0, 0.35, 0, 0.25, 0.15, 0.4, 0, 0.3, 0.2],
      },
      leadSynth: 'pluck',
      padFilterHz: 1320,
    },
    {
      id: 'bgm_s4_2',
      stageId: 'stage_4_lunar_ark',
      slot: 2,
      isBoss: false,
      title: {
        'zh-TW': '環狀方舟的軌道共鳴',
        en: 'Orbital Ring Resonance',
        ja: '環状方舟の軌道共鳴',
      },
      audioFile: 'audio/bgm/stage4_track2.ogg',
      scale: ['E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5'],
      bpm: 116,
      chordProg: [
        ['E3', 'G3', 'B3', 'E4'],
        ['C3', 'E3', 'G3', 'B3'],
        ['G2', 'B2', 'D3', 'F#3'],
        ['D3', 'F#3', 'A3', 'D4'],
      ],
      melody: [
        'E5', null, 'B4', 'G4', 'A4', 'B4', 'D5', 'B4',
        'C5', null, 'G4', 'E4', 'F#4', 'G4', 'B4', null,
        'D5', 'E5', 'F#5', null, 'D5', 'B4', 'G4', 'B4',
        'A4', null, 'F#4', 'A4', 'D5', 'C5', 'B4', null,
      ],
      bass: [
        'E2', null, 'E2', 'G2', 'B2', null, 'G2', 'E2',
        'C2', null, 'C2', 'E2', 'G2', null, 'E2', 'C2',
        'G1', null, 'G1', 'B1', 'D2', null, 'B1', 'G1',
        'D2', null, 'D2', 'F#2', 'A2', null, 'F#2', 'D2',
      ],
      arp: [0, 4, 2, 7, 6, 4, 2, 1],
      drumPattern: {
        kick:  [0.9, 0, 0, 0, 0, 0, 0.6, 0, 0.85, 0, 0.45, 0, 0, 0, 0.5, 0],
        snare: [0, 0, 0, 0, 0.75, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0, 0.25],
        hat:   [0.4, 0.2, 0.35, 0.2, 0.45, 0.2, 0.35, 0.25, 0.4, 0.2, 0.35, 0.2, 0.45, 0.25, 0.4, 0.3],
      },
      leadSynth: 'bell',
      padFilterHz: 1620,
    },
    {
      id: 'bgm_s4_3',
      stageId: 'stage_4_lunar_ark',
      slot: 3,
      isBoss: false,
      title: {
        'zh-TW': '隕石雨下的星海詠嘆',
        en: 'Meteorite Elegy Over the Ark',
        ja: '隕石雨の星海詠嘆調',
      },
      audioFile: 'audio/bgm/stage4_track3.ogg',
      scale: ['E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D#5', 'E5'],
      bpm: 132,
      chordProg: [
        ['E3', 'G3', 'B3', 'E4'],
        ['A2', 'C3', 'E3', 'A3'],
        ['C3', 'E3', 'G3', 'C4'],
        ['B2', 'D#3', 'F#3', 'B3'],
      ],
      melody: [
        'B4', 'E5', 'G5', 'F#5', 'E5', 'D#5', 'E5', 'B4',
        'C5', 'A4', 'E5', 'C5', 'B4', 'A4', 'G4', 'A4',
        'G4', 'C5', 'E5', 'G5', 'F#5', 'E5', 'D#5', 'C5',
        'B4', 'D#5', 'F#5', 'A5', 'G5', 'F#5', 'D#5', 'B4',
      ],
      bass: [
        'E2', 'E2', 'B2', 'E2', 'E2', 'G2', 'B2', 'G2',
        'A1', 'A1', 'E2', 'A1', 'A1', 'C2', 'E2', 'C2',
        'C2', 'C2', 'G2', 'C2', 'C2', 'E2', 'G2', 'E2',
        'B1', 'B1', 'F#2', 'B1', 'B1', 'D#2', 'F#2', 'A2',
      ],
      arp: [0, 2, 4, 7, 5, 4, 6, 7],
      drumPattern: {
        kick:  [0.95, 0, 0, 0.55, 0, 0, 0.7, 0, 0.95, 0, 0.5, 0, 0, 0, 0.65, 0],
        snare: [0, 0, 0, 0, 0.88, 0, 0, 0.25, 0, 0, 0, 0, 0.92, 0, 0.3, 0.4],
        hat:   [0.5, 0.25, 0.45, 0.25, 0.55, 0.25, 0.45, 0.3, 0.5, 0.25, 0.45, 0.25, 0.55, 0.3, 0.5, 0.35],
      },
      leadSynth: 'choir',
      padFilterHz: 1960,
    },
    {
      id: 'bgm_s4_boss',
      stageId: 'stage_4_lunar_ark',
      slot: 4,
      isBoss: true,
      title: {
        'zh-TW': '銀月蝕刻・觀測神瑟琳娜',
        en: 'Silver Eclipse: Selene the Watcher',
        ja: '銀月の蝕・観測神セレネ',
      },
      audioFile: 'audio/bgm/stage4_track4.ogg',
      scale: ['E4', 'F#4', 'G4', 'A4', 'B4', 'C5', 'D#5', 'E5'],
      bpm: 148,
      chordProg: [
        ['E3', 'G3', 'B3', 'E4'],
        ['C3', 'E3', 'G3', 'B3'],
        ['A2', 'C3', 'E3', 'G3'],
        ['B2', 'D#3', 'F#3', 'A3'],
      ],
      melody: [
        'E5', 'B4', 'G5', 'F#5', 'E5', 'C5', 'B4', 'E5',
        'G5', 'E5', 'C5', 'E5', 'G5', 'A5', 'B5', 'G5',
        'A5', 'F#5', 'E5', 'C5', 'A4', 'C5', 'E5', 'F#5',
        'D#5', 'F#5', 'B5', 'A5', 'G5', 'F#5', 'D#5', 'B4',
      ],
      bass: [
        'E2', 'E2', 'E3', 'E2', 'B2', 'E2', 'G2', 'B2',
        'C2', 'C2', 'C3', 'C2', 'G2', 'C2', 'E2', 'G2',
        'A1', 'A1', 'A2', 'A1', 'E2', 'A1', 'C2', 'E2',
        'B1', 'B1', 'B2', 'B1', 'F#2', 'B1', 'D#2', 'F#2',
      ],
      arp: [0, 4, 7, 2, 7, 4, 6, 4, 0, 5, 7, 3, 6, 4, 2, 1],
      drumPattern: {
        kick:  [1.0, 0, 0.7, 0, 0, 0.6, 0.85, 0, 1.0, 0, 0.75, 0, 0, 0.6, 0.85, 0.55],
        snare: [0, 0, 0, 0, 0.95, 0, 0, 0.35, 0, 0, 0, 0.3, 1.0, 0, 0.45, 0.6],
        hat:   [0.6, 0.35, 0.55, 0.35, 0.65, 0.35, 0.55, 0.4, 0.6, 0.35, 0.55, 0.35, 0.65, 0.4, 0.6, 0.5],
      },
      leadSynth: 'fm',
      padFilterHz: 2350,
    },
  ],

  // =========================================================================
  // STAGE 5 — PANTHEON THRONE (Majestic A minor / Harmonic Minor baroque & choir)
  // BPM progression: 110 -> 124 -> 138 -> 158 (Sovereign Boss)
  // =========================================================================
  stage_5_pantheon_throne: [
    {
      id: 'bgm_s5_1',
      stageId: 'stage_5_pantheon_throne',
      slot: 1,
      isBoss: false,
      title: {
        'zh-TW': '萬神殿的大理石階',
        en: 'Marble Ascent of the Pantheon',
        ja: '万神殿の大理石階',
      },
      audioFile: 'audio/bgm/stage5_track1.ogg',
      scale: ['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'],
      bpm: 110,
      chordProg: [
        ['A2', 'C3', 'E3', 'A3'],
        ['F2', 'A2', 'C3', 'F3'],
        ['G2', 'B2', 'D3', 'G3'],
        ['E2', 'G2', 'B2', 'E3'],
      ],
      melody: [
        'E5', null, 'C5', 'D5', 'E5', null, 'A5', null,
        'F5', null, 'E5', 'C5', 'A4', null, 'C5', null,
        'D5', null, 'G5', 'F5', 'E5', null, 'D5', 'B4',
        'E5', null, 'B4', 'D5', 'C5', 'B4', 'A4', null,
      ],
      bass: [
        'A1', null, 'E2', 'A1', 'A2', null, 'E2', null,
        'F1', null, 'C2', 'F1', 'F2', null, 'C2', null,
        'G1', null, 'D2', 'G1', 'G2', null, 'D2', null,
        'E1', null, 'B1', 'E1', 'E2', null, 'B1', 'G1',
      ],
      arp: [0, 2, 4, 7, 4, 2, 5, 4],
      drumPattern: {
        kick:  [0.9, 0, 0, 0, 0, 0, 0.5, 0, 0.85, 0, 0, 0, 0, 0, 0.45, 0],
        snare: [0, 0, 0, 0, 0.72, 0, 0, 0, 0, 0, 0, 0, 0.78, 0, 0, 0.25],
        hat:   [0.4, 0, 0.3, 0.2, 0.45, 0, 0.3, 0.2, 0.4, 0, 0.3, 0.2, 0.45, 0, 0.35, 0.25],
      },
      leadSynth: 'choir',
      padFilterHz: 1450,
    },
    {
      id: 'bgm_s5_2',
      stageId: 'stage_5_pantheon_throne',
      slot: 2,
      isBoss: false,
      title: {
        'zh-TW': '星辰列陣・巴洛克賦格',
        en: 'Fugue of Converging Constellations',
        ja: '星座列陣・バロックフーガ',
      },
      audioFile: 'audio/bgm/stage5_track2.ogg',
      scale: ['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G#5', 'A5'],
      bpm: 124,
      chordProg: [
        ['A2', 'C3', 'E3', 'A3'],
        ['D3', 'F3', 'A3', 'D4'],
        ['F2', 'A2', 'C3', 'F3'],
        ['E2', 'G#2', 'B2', 'E3'],
      ],
      melody: [
        'A4', 'C5', 'E5', 'A5', 'G#5', 'A5', 'E5', 'C5',
        'D5', 'F5', 'A5', 'F5', 'E5', 'D5', 'C5', 'B4',
        'C5', 'A4', 'F5', 'E5', 'D5', 'C5', 'B4', 'A4',
        'G#4', 'B4', 'E5', 'G#5', 'F5', 'E5', 'D5', 'B4',
      ],
      bass: [
        'A1', 'A1', 'E2', 'A1', 'A1', 'C2', 'E2', 'C2',
        'D2', 'D2', 'A2', 'D2', 'D2', 'F2', 'A2', 'F2',
        'F1', 'F1', 'C2', 'F1', 'F1', 'A1', 'C2', 'A1',
        'E1', 'E1', 'B1', 'E1', 'E1', 'G#1', 'B1', 'D2',
      ],
      arp: [0, 4, 2, 7, 6, 4, 5, 4],
      drumPattern: {
        kick:  [0.95, 0, 0, 0.45, 0, 0, 0.7, 0, 0.9, 0, 0.45, 0, 0, 0, 0.6, 0],
        snare: [0, 0, 0, 0, 0.82, 0, 0, 0.2, 0, 0, 0, 0, 0.88, 0, 0.25, 0.3],
        hat:   [0.45, 0.25, 0.4, 0.25, 0.5, 0.25, 0.4, 0.3, 0.45, 0.25, 0.4, 0.25, 0.5, 0.3, 0.45, 0.35],
      },
      leadSynth: 'organ',
      padFilterHz: 1800,
    },
    {
      id: 'bgm_s5_3',
      stageId: 'stage_5_pantheon_throne',
      slot: 3,
      isBoss: false,
      title: {
        'zh-TW': '神罰之柱與黃金審判',
        en: 'Pillars of Golden Judgment',
        ja: '神罰の柱と黄金の審判',
      },
      audioFile: 'audio/bgm/stage5_track3.ogg',
      scale: ['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G#5', 'A5'],
      bpm: 138,
      chordProg: [
        ['A2', 'C3', 'E3', 'A3'],
        ['F2', 'A2', 'C3', 'E3'],
        ['D3', 'F3', 'A3', 'C4'],
        ['E2', 'G#2', 'B2', 'D3'],
      ],
      melody: [
        'E5', 'A5', 'C6', 'B5', 'A5', 'G#5', 'A5', 'E5',
        'F5', 'A5', 'C6', 'A5', 'G5', 'F5', 'E5', 'C5',
        'D5', 'F5', 'A5', 'C6', 'B5', 'A5', 'F5', 'D5',
        'E5', 'G#5', 'B5', 'D6', 'C6', 'B5', 'G#5', 'E5',
      ],
      bass: [
        'A1', 'A2', 'A1', 'E2', 'A1', 'C2', 'E2', 'A2',
        'F1', 'F2', 'F1', 'C2', 'F1', 'A1', 'C2', 'F2',
        'D2', 'D3', 'D2', 'A2', 'D2', 'F2', 'A2', 'D3',
        'E1', 'E2', 'E1', 'B1', 'E1', 'G#1', 'B1', 'E2',
      ],
      arp: [0, 2, 4, 7, 6, 7, 4, 2, 0, 5, 4, 7, 6, 4, 3, 2],
      drumPattern: {
        kick:  [1.0, 0, 0, 0.55, 0.85, 0, 0.65, 0, 1.0, 0, 0.55, 0, 0.85, 0, 0.7, 0],
        snare: [0, 0, 0, 0, 0.92, 0, 0, 0.3, 0, 0, 0, 0.25, 0.96, 0, 0.35, 0.45],
        hat:   [0.55, 0.3, 0.5, 0.3, 0.6, 0.3, 0.5, 0.35, 0.55, 0.3, 0.5, 0.3, 0.6, 0.35, 0.55, 0.45],
      },
      leadSynth: 'saw',
      padFilterHz: 2280,
    },
    {
      id: 'bgm_s5_boss',
      stageId: 'stage_5_pantheon_throne',
      slot: 4,
      isBoss: true,
      title: {
        'zh-TW': '萬神裁決・君王帕拉迪姆',
        en: 'Sovereign of the Pantheon: Paradigm',
        ja: '万神裁決・君王パラダイム',
      },
      audioFile: 'audio/bgm/stage5_track4.ogg',
      scale: ['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G#5', 'A5'],
      bpm: 158,
      chordProg: [
        ['A2', 'C3', 'E3', 'A3'],
        ['G#2', 'B2', 'D3', 'F3'],
        ['D3', 'F3', 'A3', 'D4'],
        ['E2', 'G#2', 'B2', 'E3'],
      ],
      melody: [
        'A5', 'E5', 'C6', 'B5', 'A5', 'F5', 'E5', 'A5',
        'G#5', 'B5', 'D6', 'C6', 'B5', 'G#5', 'F5', 'E5',
        'F5', 'A5', 'D6', 'C6', 'B5', 'A5', 'F5', 'E5',
        'E5', 'G#5', 'B5', 'E6', 'D6', 'C6', 'B5', 'G#5',
      ],
      bass: [
        'A1', 'A1', 'A2', 'A1', 'E2', 'A1', 'C2', 'E2',
        'G#1', 'G#1', 'G#2', 'G#1', 'D2', 'G#1', 'B1', 'F2',
        'D2', 'D2', 'D3', 'D2', 'A2', 'D2', 'F2', 'A2',
        'E1', 'E1', 'E2', 'E1', 'B1', 'E1', 'G#1', 'B1',
      ],
      arp: [0, 4, 7, 6, 7, 4, 2, 0, 0, 3, 5, 7, 6, 4, 2, 6],
      drumPattern: {
        kick:  [1.0, 0, 0.7, 0, 0.9, 0.55, 0.8, 0, 1.0, 0, 0.75, 0, 0.9, 0.6, 0.85, 0.6],
        snare: [0, 0, 0, 0, 1.0, 0, 0, 0.4, 0, 0, 0, 0.35, 1.0, 0, 0.5, 0.7],
        hat:   [0.65, 0.4, 0.6, 0.4, 0.7, 0.4, 0.6, 0.45, 0.65, 0.4, 0.6, 0.4, 0.7, 0.45, 0.65, 0.55],
      },
      leadSynth: 'choir',
      padFilterHz: 2650,
    },
  ],

  // =========================================================================
  // STAGE 6 — ASTRAL RIFT (Hypnotic G minor / Phrygian Dominant astral overdrive)
  // BPM progression: 120 -> 134 -> 148 -> 166 (Rift Lord Boss)
  // =========================================================================
  endless_astral_rift: [
    {
      id: 'bgm_s6_1',
      stageId: 'endless_astral_rift',
      slot: 1,
      isBoss: false,
      title: {
        'zh-TW': '星雲邊界・裂隙初現',
        en: 'Nebula Horizon, Rift Entry',
        ja: '星雲境界・裂隙の入り口',
      },
      audioFile: 'audio/bgm/stage6_track1.ogg',
      scale: ['G4', 'A4', 'Bb4', 'C5', 'D5', 'Eb5', 'F5', 'G5'],
      bpm: 120,
      chordProg: [
        ['G2', 'Bb2', 'D3', 'F3'],
        ['Eb3', 'G3', 'Bb3', 'D4'],
        ['C3', 'Eb3', 'G3', 'Bb3'],
        ['D3', 'F#3', 'A3', 'C4'],
      ],
      melody: [
        'D5', null, 'Bb4', 'C5', 'D5', 'F5', 'G5', null,
        'Eb5', null, 'D5', 'Bb4', 'G4', null, 'Bb4', null,
        'C5', 'D5', 'Eb5', null, 'G5', 'F5', 'Eb5', 'C5',
        'D5', null, 'A4', 'C5', 'F#4', 'A4', 'D5', null,
      ],
      bass: [
        'G1', 'G2', 'G1', 'G1', 'G2', 'G1', 'Bb1', 'D2',
        'Eb2', 'Eb3', 'Eb2', 'Eb2', 'Eb3', 'Eb2', 'G2', 'Bb2',
        'C2', 'C3', 'C2', 'C2', 'C3', 'C2', 'Eb2', 'G2',
        'D2', 'D3', 'D2', 'D2', 'D3', 'D2', 'F#2', 'A2',
      ],
      arp: [0, 2, 4, 7, 5, 4, 2, 6],
      drumPattern: {
        kick:  [0.9, 0, 0, 0, 0.8, 0, 0, 0.45, 0.9, 0, 0, 0, 0.8, 0, 0.5, 0],
        snare: [0, 0, 0, 0, 0.82, 0, 0, 0, 0, 0, 0, 0, 0.86, 0, 0, 0.3],
        hat:   [0.45, 0.25, 0.5, 0.25, 0.45, 0.25, 0.5, 0.3, 0.45, 0.25, 0.5, 0.25, 0.45, 0.3, 0.55, 0.35],
      },
      leadSynth: 'fm',
      padFilterHz: 1580,
    },
    {
      id: 'bgm_s6_2',
      stageId: 'endless_astral_rift',
      slot: 2,
      isBoss: false,
      title: {
        'zh-TW': '重力井螺旋・星界漩渦',
        en: 'Gravity Well Spiral',
        ja: '重力井戸の星界スパイラル',
      },
      audioFile: 'audio/bgm/stage6_track2.ogg',
      scale: ['G4', 'Ab4', 'B4', 'C5', 'D5', 'Eb5', 'F5', 'G5'],
      bpm: 134,
      chordProg: [
        ['G2', 'B2', 'D3', 'F3'],
        ['Ab2', 'C3', 'Eb3', 'G3'],
        ['F2', 'Ab2', 'C3', 'Eb3'],
        ['G2', 'B2', 'D3', 'G3'],
      ],
      melody: [
        'G4', 'Ab4', 'B4', 'D5', 'C5', 'B4', 'Ab4', 'G4',
        'Ab4', 'C5', 'Eb5', 'G5', 'F5', 'Eb5', 'C5', 'Ab4',
        'F4', 'Ab4', 'C5', 'Eb5', 'D5', 'C5', 'B4', 'Ab4',
        'G4', 'B4', 'D5', 'G5', 'F5', 'D5', 'B4', 'Ab4',
      ],
      bass: [
        'G1', 'G1', 'G2', 'G1', 'D2', 'G1', 'B1', 'D2',
        'Ab1', 'Ab1', 'Ab2', 'Ab1', 'Eb2', 'Ab1', 'C2', 'Eb2',
        'F1', 'F1', 'F2', 'F1', 'C2', 'F1', 'Ab1', 'C2',
        'G1', 'G1', 'G2', 'G1', 'D2', 'F2', 'D2', 'B1',
      ],
      arp: [0, 1, 2, 4, 7, 5, 4, 2, 0, 1, 3, 5, 7, 6, 4, 1],
      drumPattern: {
        kick:  [0.95, 0, 0, 0.55, 0.85, 0, 0.6, 0, 0.95, 0, 0.5, 0, 0.85, 0, 0.65, 0],
        snare: [0, 0, 0, 0, 0.9, 0, 0, 0.3, 0, 0, 0, 0, 0.94, 0, 0.35, 0.4],
        hat:   [0.55, 0.3, 0.55, 0.3, 0.6, 0.3, 0.55, 0.35, 0.55, 0.3, 0.55, 0.3, 0.6, 0.35, 0.6, 0.45],
      },
      leadSynth: 'pluck',
      padFilterHz: 1980,
    },
    {
      id: 'bgm_s6_3',
      stageId: 'endless_astral_rift',
      slot: 3,
      isBoss: false,
      title: {
        'zh-TW': '時空崩解・星界超載',
        en: 'Spacetime Unraveling Overdrive',
        ja: '時空崩壊・アストラル超載',
      },
      audioFile: 'audio/bgm/stage6_track3.ogg',
      scale: ['G4', 'Ab4', 'B4', 'C5', 'D5', 'Eb5', 'F5', 'G5'],
      bpm: 148,
      chordProg: [
        ['G2', 'B2', 'D3', 'G3'],
        ['Ab2', 'C3', 'Eb3', 'Ab3'],
        ['C3', 'Eb3', 'G3', 'C4'],
        ['D3', 'F#3', 'A3', 'C4'],
      ],
      melody: [
        'G5', 'F5', 'D5', 'B4', 'G4', 'Ab4', 'B4', 'D5',
        'Eb5', 'G5', 'Ab5', 'G5', 'Eb5', 'C5', 'Ab4', 'C5',
        'G5', 'Eb5', 'C5', 'Eb5', 'G5', 'F5', 'Eb5', 'D5',
        'D5', 'F#5', 'A5', 'G5', 'F#5', 'Eb5', 'D5', 'B4',
      ],
      bass: [
        'G1', 'G2', 'G1', 'D2', 'G1', 'B1', 'D2', 'G2',
        'Ab1', 'Ab2', 'Ab1', 'Eb2', 'Ab1', 'C2', 'Eb2', 'Ab2',
        'C2', 'C3', 'C2', 'G2', 'C2', 'Eb2', 'G2', 'C3',
        'D2', 'D3', 'D2', 'A2', 'D2', 'F#2', 'A2', 'C3',
      ],
      arp: [0, 2, 4, 7, 1, 4, 5, 7, 0, 3, 5, 7, 6, 4, 2, 1],
      drumPattern: {
        kick:  [1.0, 0, 0.65, 0, 0.9, 0, 0.7, 0.45, 1.0, 0, 0.65, 0, 0.9, 0.5, 0.75, 0.5],
        snare: [0, 0, 0, 0, 0.96, 0, 0, 0.35, 0, 0, 0, 0.3, 0.98, 0, 0.45, 0.55],
        hat:   [0.6, 0.35, 0.6, 0.35, 0.65, 0.35, 0.6, 0.4, 0.6, 0.35, 0.6, 0.35, 0.65, 0.4, 0.65, 0.5],
      },
      leadSynth: 'saw',
      padFilterHz: 2480,
    },
    {
      id: 'bgm_s6_boss',
      stageId: 'endless_astral_rift',
      slot: 4,
      isBoss: true,
      title: {
        'zh-TW': '奇點彼方・xQc 裂隙之主',
        en: 'Singularity xQc, Lord of the Astral Rift',
        ja: '特異点の彼方・xQc 裂隙の主',
      },
      audioFile: 'audio/bgm/stage6_track4.ogg',
      scale: ['G4', 'Ab4', 'B4', 'C5', 'D5', 'Eb5', 'F5', 'G5'],
      bpm: 166,
      chordProg: [
        ['G2', 'B2', 'D3', 'G3'],
        ['Ab2', 'C3', 'Eb3', 'G3'],
        ['F2', 'Ab2', 'C3', 'Eb3'],
        ['D3', 'F#3', 'A3', 'C4'],
      ],
      melody: [
        'G5', 'D5', 'Ab5', 'G5', 'D5', 'B4', 'D5', 'G5',
        'Ab5', 'Eb5', 'C5', 'Eb5', 'Ab5', 'G5', 'Eb5', 'C5',
        'F5', 'C5', 'Ab4', 'C5', 'F5', 'G5', 'Ab5', 'F5',
        'F#5', 'D5', 'A5', 'G5', 'F#5', 'Eb5', 'D5', 'B4',
      ],
      bass: [
        'G1', 'G1', 'G2', 'G1', 'D2', 'G1', 'G2', 'D2',
        'Ab1', 'Ab1', 'Ab2', 'Ab1', 'Eb2', 'Ab1', 'Ab2', 'Eb2',
        'F1', 'F1', 'F2', 'F1', 'C2', 'F1', 'F2', 'C2',
        'D2', 'D2', 'D3', 'D2', 'A2', 'D2', 'C3', 'A2',
      ],
      arp: [0, 1, 4, 7, 5, 4, 2, 1, 0, 2, 4, 7, 6, 5, 4, 1],
      drumPattern: {
        kick:  [1.0, 0, 0.75, 0.45, 0.95, 0.55, 0.85, 0.5, 1.0, 0, 0.8, 0.5, 0.95, 0.65, 0.9, 0.65],
        snare: [0, 0, 0, 0, 1.0, 0, 0.35, 0.45, 0, 0, 0.3, 0.4, 1.0, 0, 0.55, 0.75],
        hat:   [0.7, 0.45, 0.65, 0.45, 0.75, 0.45, 0.65, 0.5, 0.7, 0.45, 0.65, 0.45, 0.75, 0.5, 0.7, 0.6],
      },
      leadSynth: 'fm',
      padFilterHz: 2900,
    },
  ],
};

/**
 * Selects the active BGM score for a stage based on elapsed time and boss state.
 * - Final Boss alive -> always Slot 4 (dedicated stage Final Boss theme).
 * - 00:00–10:00 -> Slot 1; 10:00–20:00 -> Slot 2; 20:00–30:00 -> Slot 3.
 * - Endless runs past 30:00 cycle Slots 1 -> 2 -> 3 every 10 minutes while switching
 *   to Slot 4 whenever a final boss is active.
 */
export function getStageBgmTrack(
  stageId: StageId,
  elapsedSec: number,
  isFinalBoss: boolean,
): BgmScoreDef {
  const tracks = BGM_TRACKS[stageId] ?? BGM_TRACKS.stage_1_twilight_cathedral;
  if (isFinalBoss) {
    return tracks[3];
  }
  const safeSec = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const slotIndex = Math.floor(safeSec / 600) % 3;
  return tracks[slotIndex];
}

// =========================================================================
// MUSIC JUKEBOX & MUSIC GACHA POOL CATALOG
// =========================================================================
export type JukeboxUnlockSource = 'default' | 'stage_clear' | 'gacha';
export type MusicGachaRarity = 'sr' | 'ssr' | 'ur';

export interface JukeboxTrackDef {
  id: string;
  title: { 'zh-TW': string; en: string; ja: string };
  subtitle: { 'zh-TW': string; en: string; ja: string };
  bpm: number;
  source: JukeboxUnlockSource;
  /** Required cleared stageId when source === 'stage_clear' */
  unlockStageId?: StageId;
  /** Stage index 1..6 for UI badge */
  stageNumber?: number;
  /** Gacha rarity & weight when source === 'gacha' */
  rarity?: MusicGachaRarity;
  gachaWeight?: number;
  accentColor: string;
  /** Score ID in BGM_TRACKS or 'lobby' to play via bgmEngine */
  playbackScoreId: string;
}

export const MUSIC_GACHA_DUPE_GOLD_BY_RARITY: Record<MusicGachaRarity, number> = {
  sr: 1200,
  ssr: 2200,
  ur: 3800,
};

const STAGE_ORDER_FOR_JUKEBOX: readonly { id: StageId; num: number; label: { 'zh-TW': string; en: string; ja: string }; color: string }[] = [
  { id: 'stage_1_twilight_cathedral', num: 1, label: { 'zh-TW': 'Stage 1 暮色大聖堂', en: 'Stage 1 Twilight Cathedral', ja: 'Stage 1 黄昏の大聖堂' }, color: '#a855f7' },
  { id: 'stage_2_neon_arcade', num: 2, label: { 'zh-TW': 'Stage 2 霓虹電玩街', en: 'Stage 2 Neon Arcade', ja: 'Stage 2 ネオンアーケード' }, color: '#38bdf8' },
  { id: 'stage_3_abyssal_trench', num: 3, label: { 'zh-TW': 'Stage 3 深淵海溝', en: 'Stage 3 Abyssal Trench', ja: 'Stage 3 深淵海溝' }, color: '#06b6d4' },
  { id: 'stage_4_lunar_ark', num: 4, label: { 'zh-TW': 'Stage 4 月球方舟', en: 'Stage 4 Lunar Ark', ja: 'Stage 4 月面方舟' }, color: '#818cf8' },
  { id: 'stage_5_pantheon_throne', num: 5, label: { 'zh-TW': 'Stage 5 萬神殿王座', en: 'Stage 5 Pantheon Throne', ja: 'Stage 5 万神殿の玉座' }, color: '#fbbf24' },
  { id: 'endless_astral_rift', num: 6, label: { 'zh-TW': 'Stage 6 星界裂隙 (xQc)', en: 'Stage 6 Astral Rift (xQc)', ja: 'Stage 6 星界裂隙 (xQc)' }, color: '#f43f5e' },
];

export const MUSIC_GACHA_TRACKS: readonly JukeboxTrackDef[] = [
  {
    id: 'bgm_gacha_starlight_cafe',
    title: { 'zh-TW': '星界咖啡廳（大廳放鬆爵士）', en: 'Starlight Café Lounge (Lo-Fi Jazz)', ja: '星界カフェラウンジ（Lo-Fiジャズ）' },
    subtitle: { 'zh-TW': '轉蛋限定原創曲 · 溫潤深夜咖啡廳 Lo-Fi 爵士 (SR)', en: 'Gacha Original · Cozy Celestial Lo-Fi Jazz (SR)', ja: 'ガチャ限定オリジナル・癒やしのLo-Fiジャズ (SR)' },
    bpm: 96,
    source: 'gacha',
    rarity: 'sr',
    gachaWeight: 38,
    accentColor: '#38bdf8',
    playbackScoreId: 'lobby_astral_cafe',
  },
  {
    id: 'bgm_gacha_violet_waltz',
    title: { 'zh-TW': '霓虹街機放鬆夜（Chillwave 合成器）', en: 'Neon Arcade Chillwave (Midnight Synth)', ja: 'ネオンアーケード・チルウェーブ（深夜シンセ）' },
    subtitle: { 'zh-TW': '轉蛋限定原創曲 · 雨夜賽博復古合成器 (SSR)', en: 'Gacha Original · Rainy Neon Chillwave Lounge (SSR)', ja: 'ガチャ限定オリジナル・雨夜のチルウェーブ (SSR)' },
    bpm: 104,
    source: 'gacha',
    rarity: 'ssr',
    gachaWeight: 28,
    accentColor: '#c084fc',
    playbackScoreId: 'lobby_neon_chill',
  },
  {
    id: 'bgm_gacha_sakura_nocturne',
    title: { 'zh-TW': '月光聖堂小夜曲（空靈豎琴弦樂）', en: 'Moonlit Sanctuary Serenade (Harp & Strings)', ja: '月光聖堂のセレナーデ（ハープ＆弦楽）' },
    subtitle: { 'zh-TW': '轉蛋限定原創曲 · 空靈凱爾特豎琴夜曲 (SSR)', en: 'Gacha Original · Ethereal Moonlit Harp Serenade (SSR)', ja: 'ガチャ限定オリジナル・幻想的な月光夜想曲 (SSR)' },
    bpm: 88,
    source: 'gacha',
    rarity: 'ssr',
    gachaWeight: 24,
    accentColor: '#fb7185',
    playbackScoreId: 'lobby_moonlit_chapel',
  },
  {
    id: 'bgm_gacha_cyber_overture',
    title: { 'zh-TW': '萬神殿終章序曲・黃金星海', en: 'Pantheon Grand Overture · Golden Sea', ja: '万神殿グランド序曲・黄金星海' },
    subtitle: { 'zh-TW': '轉蛋超稀有大廳曲 · 史詩交響 (UR)', en: 'Gacha Ultra-Rare · Epic Symphony (UR)', ja: 'ガチャ超レアロビー曲・壮大交響曲 (UR)' },
    bpm: 150,
    source: 'gacha',
    rarity: 'ur',
    gachaWeight: 10,
    accentColor: '#fbbf24',
    playbackScoreId: 'bgm_s5_1',
  },
];

export const JUKEBOX_TRACKS: readonly JukeboxTrackDef[] = [
  {
    id: 'lobby',
    title: { 'zh-TW': '萬神殿星穹前廳（預設）', en: 'Celestial Cathedral Vestibule (Default)', ja: '星穹パンテオンの前庭（標準）' },
    subtitle: { 'zh-TW': '預設主選單與大廳主題曲', en: 'Default Main Menu & Lobby Theme', ja: 'デフォルトのメイン＆ロビー曲' },
    bpm: 118,
    source: 'default',
    accentColor: '#fbbf24',
    playbackScoreId: 'lobby',
  },
  ...MUSIC_GACHA_TRACKS,
  ...STAGE_ORDER_FOR_JUKEBOX.flatMap((st) => {
    const tuple = BGM_TRACKS[st.id];
    return [tuple[0], tuple[1], tuple[3]].map((sc) => ({
      id: sc.id,
      title: sc.title,
      subtitle: {
        'zh-TW': `${st.label['zh-TW']}${sc.isBoss ? ' · BOSS 決戰曲' : sc.slot === 1 ? ' · 前半場曲' : ' · 後半高潮曲'}`,
        en: `${st.label.en}${sc.isBoss ? ' · Boss Theme' : sc.slot === 1 ? ' · Opening Phase' : ' · Escalation Phase'}`,
        ja: `${st.label.ja}${sc.isBoss ? '・ボス決戦曲' : sc.slot === 1 ? '・序盤曲' : '・後半クライマックス'}`,
      },
      bpm: sc.bpm,
      source: 'stage_clear' as const,
      unlockStageId: st.id,
      stageNumber: st.num,
      accentColor: st.color,
      playbackScoreId: sc.id,
    }));
  }),
];

export function getBgmScoreById(scoreId: string): BgmScoreDef | null {
  for (const tuple of Object.values(BGM_TRACKS)) {
    for (const sc of tuple) {
      if (sc.id === scoreId) return sc;
    }
  }
  return null;
}

export function getJukeboxTrackById(id: string | null | undefined): JukeboxTrackDef {
  return JUKEBOX_TRACKS.find((t) => t.id === id) ?? JUKEBOX_TRACKS[0];
}

export function isJukeboxTrackUnlocked(
  track: JukeboxTrackDef,
  clearedStages: readonly string[] | undefined,
  unlockedBgms: readonly string[] | undefined,
): boolean {
  if (track.source === 'default') return true;
  if (unlockedBgms?.includes(track.id)) return true;
  if (track.source === 'stage_clear' && track.unlockStageId) {
    return Boolean(clearedStages?.includes(track.unlockStageId));
  }
  return false;
}
