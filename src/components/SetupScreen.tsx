import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CharacterDef,
  CharacterId,
  LobbyBackgroundId,
  LocalizedText,
  RunMode,
  SaveData,
  SkinId,
  StageId,
} from '../types/game';
import { CHARACTER_REGISTRY, getCharacterById } from '../data/characters';
import {
  GACHA_FIRST_CLEAR_KEYS,
  GACHA_MAX_STARS,
  UPCOMING_HEROINE_SILHOUETTES,
  type UpcomingHeroineSilhouette,
  getCharacterStarBonus,
} from '../data/gacha';
import {
  LOBBY_BACKGROUNDS,
  getLobbyBackgroundById,
} from '../data/lobbyBackgrounds';
import { getSkinById, getSkinsForCharacter } from '../data/skins';
import { getStageById } from '../data/stages';
import { WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { CS, formatClock } from '../i18n/campaignStrings';
import {
  getCampaignOrder,
  getCharacterStars,
  getEquippedLobbyBackground,
  getEquippedSkin,
  getGachaKeys,
  getStageProgress,
  getStageStars,
  getStageUnclaimedStarKeys,
  getUnlockedLobbyBackgrounds,
  getUnlockedSkins,
  isCampaignUnlocked,
  isEndlessUnlocked,
  isModeUnlocked,
} from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';
import { voicePlayer } from '../systems/voicePlayer';
import { GachaKeyIcon } from './GachaModal';

export interface SetupScreenProps {
  save: SaveData;
  selectedCharacterId: CharacterId;
  selectedStageId: StageId;
  selectedMode: RunMode;
  freshUnlocks: ReadonlySet<string>;
  hasModalOpen?: boolean;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectStage: (id: StageId, mode: RunMode) => void;
  onEquipLobbyBackground: (bgId: LobbyBackgroundId) => void;
  onEquipSkin?: (characterId: CharacterId, skinId: SkinId | null) => void;
  onOpenCoop: () => void;
  onOpenGacha: () => void;
  onOpenGuide: () => void;
  onOpenJukebox?: () => void;
  onOpenShop: () => void;
  onOpenTalents: () => void;
  onLaunch: () => void;
  onBack: () => void;
}

type RosterFilter = 'all' | 'owned' | 'locked';

const STAGE_BANNER_IMAGES: Record<StageId, string> = {
  stage_1_twilight_cathedral: 'assets/stages/stage_1_twilight_cathedral.webp',
  stage_2_neon_arcade: 'assets/stages/stage_2_neon_arcade.webp',
  stage_3_abyssal_trench: 'assets/stages/stage_3_abyssal_trench.webp',
  stage_4_lunar_ark: 'assets/stages/stage_4_lunar_ark.webp',
  stage_5_pantheon_throne: 'assets/stages/stage_5_pantheon_throne.webp',
  endless_astral_rift: 'assets/stages/endless_astral_rift.webp',
};

const STAGE_SHORT_NAMES: Record<StageId, LocalizedText> = {
  stage_1_twilight_cathedral: { 'zh-TW': '聖堂', en: 'Cath.', ja: '聖堂' },
  stage_2_neon_arcade: { 'zh-TW': '街機', en: 'Neon', ja: '街機' },
  stage_3_abyssal_trench: { 'zh-TW': '深淵', en: 'Abyss', ja: '深淵' },
  stage_4_lunar_ark: { 'zh-TW': '方舟', en: 'Lunar', ja: '方舟' },
  stage_5_pantheon_throne: { 'zh-TW': '神座', en: 'Throne', ja: '神座' },
  endless_astral_rift: { 'zh-TW': '裂隙', en: 'Rift', ja: '裂隙' },
};

interface HeroVideoEntry {
  idle?: string;
  click?: string;
  click_like?: string;
  click_dislike?: string;
  width?: number;
  height?: number;
  fps?: number;
  version?: number;
}

interface HeroVideoManifest {
  available?: string[];
  heroes?: Record<string, HeroVideoEntry>;
}

interface HeroVideoSet {
  idle: string;
  clickLike: string;
  clickDislike: string | null;
  wideCanvas: boolean;
}

function withVersionQuery(path: string, version?: number): string {
  const clean = path.replace(/^\.\//, '');
  if (version && version > 1 && !clean.includes('?')) {
    return `${clean}?v=${version}`;
  }
  return clean;
}

function resolveHeroVideos(
  manifest: HeroVideoManifest | null,
  heroKey: string,
): HeroVideoSet | null {
  if (!manifest) return null;
  const entry = manifest.heroes?.[heroKey];
  if (entry?.idle && (entry.click_like || entry.click)) {
    const clickLike = withVersionQuery((entry.click_like ?? entry.click)!, entry.version);
    const clickDislike = entry.click_dislike ? withVersionQuery(entry.click_dislike, entry.version) : null;
    return {
      idle: withVersionQuery(entry.idle, entry.version),
      clickLike,
      clickDislike,
      wideCanvas: Boolean((entry.width && entry.width > 600) || heroKey === 'chatgpt'),
    };
  }
  if (Array.isArray(manifest.available) && manifest.available.includes(heroKey)) {
    return {
      idle: `assets/lobby/heroes/${heroKey}_idle.webm`,
      clickLike: `assets/lobby/heroes/${heroKey}_click.webm`,
      clickDislike: null,
      wideCanvas: heroKey === 'chatgpt',
    };
  }
  return null;
}

interface RadarAxis {
  key: string;
  label: string;
  valueText: string;
  ratio: number;
}

const RadarStatChart: React.FC<{
  axes: RadarAxis[];
  color: string;
  dimmed?: boolean;
}> = ({ axes, color, dimmed = false }) => {
  const cx = 104;
  const cy = 94;
  const maxR = 56;
  const rings = [0.33, 0.66, 1.0];

  const pointAt = (index: number, scale: number): [number, number] => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / axes.length;
    return [cx + Math.cos(angle) * maxR * scale, cy + Math.sin(angle) * maxR * scale];
  };

  const ringPath = (scale: number) =>
    axes
      .map((_, i) => pointAt(i, scale))
      .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
      .join(' ');

  const dataPoints = axes.map((a, i) => pointAt(i, Math.max(0.14, Math.min(1, a.ratio))));
  const dataPolygon = dataPoints
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  return (
    <svg
      className="ponk-radar__svg"
      viewBox="0 0 208 188"
      role="img"
      aria-label="6-Axis Character Stat Radar"
    >
      {rings.map((r) => (
        <polygon
          key={r}
          points={ringPath(r)}
          fill="none"
          stroke="rgba(240, 217, 160, 0.2)"
          strokeWidth={r === 1 ? 1.2 : 0.8}
        />
      ))}
      {axes.map((axis, i) => {
        const [x, y] = pointAt(i, 1);
        return (
          <line
            key={axis.key}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="rgba(240, 217, 160, 0.16)"
            strokeWidth={0.9}
          />
        );
      })}
      <polygon
        points={dataPolygon}
        fill={dimmed ? 'rgba(148, 163, 184, 0.18)' : `${color}44`}
        stroke={dimmed ? 'rgba(203, 213, 225, 0.45)' : color}
        strokeWidth={2}
        strokeDasharray={dimmed ? '4 3' : undefined}
      />
      {!dimmed &&
        dataPoints.map(([x, y], i) => (
          <circle
            key={axes[i].key}
            cx={x}
            cy={y}
            r={3.2}
            fill="#f6e3ad"
            stroke={color}
            strokeWidth={1.4}
          />
        ))}
      {axes.map((axis, i) => {
        const [lx, ly] = pointAt(i, 1.28);
        const anchor = Math.abs(lx - cx) < 10 ? 'middle' : lx > cx ? 'start' : 'end';
        const dyLabel = ly < cy - 30 ? -4 : ly > cy + 30 ? 6 : 0;
        return (
          <g key={`lbl-${axis.key}`}>
            <text x={lx} y={ly + dyLabel} textAnchor={anchor} className="ponk-radar__label">
              {axis.label}
            </text>
            <text x={lx} y={ly + dyLabel + 11} textAnchor={anchor} className="ponk-radar__val">
              {dimmed ? '???' : axis.valueText}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

export const SetupScreen: React.FC<SetupScreenProps> = ({
  save,
  selectedCharacterId,
  selectedStageId,
  selectedMode,
  hasModalOpen = false,
  onSelectCharacter,
  onSelectStage,
  onEquipLobbyBackground,
  onEquipSkin,
  onOpenCoop,
  onOpenGacha,
  onOpenGuide,
  onOpenJukebox,
  onOpenShop,
  onOpenTalents,
  onLaunch,
  onBack,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;

  const [inspectedPlayableId, setInspectedPlayableId] =
    useState<CharacterId>(selectedCharacterId);
  const [inspectedUpcoming, setInspectedUpcoming] =
    useState<UpcomingHeroineSilhouette | null>(null);
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('all');
  const [bgPickerOpen, setBgPickerOpen] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'roster' | 'stage' | 'right'>('none');
  const [showRadar, setShowRadar] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  // Interactive center heroine transparent VP9 Alpha video state (idle + click_like + click_dislike)
  const [heroVideoManifest, setHeroVideoManifest] = useState<HeroVideoManifest | null>(null);
  const [heroAnimMode, setHeroAnimMode] = useState<'idle' | 'click_like' | 'click_dislike'>('idle');
  const [heroVideoError, setHeroVideoError] = useState(false);
  const [tapFxSeq, setTapFxSeq] = useState(0);
  const [lastTapMood, setLastTapMood] = useState<'like' | 'dislike'>('like');
  const [lastInteractionSeq, setLastInteractionSeq] = useState(0);
  const [cinemaSubtitle, setCinemaSubtitle] = useState<{
    subtitle: LocalizedText;
    seq: number;
    leaving: boolean;
  } | null>(null);
  const idleVideoRef = useRef<HTMLVideoElement | null>(null);
  const clickLikeVideoRef = useRef<HTMLVideoElement | null>(null);
  const clickDislikeVideoRef = useRef<HTMLVideoElement | null>(null);
  const subtitleFadeTimerRef = useRef<number | null>(null);
  const subtitleClearTimerRef = useRef<number | null>(null);

  const clearCinemaSubtitle = useCallback(() => {
    if (subtitleFadeTimerRef.current !== null) {
      window.clearTimeout(subtitleFadeTimerRef.current);
      subtitleFadeTimerRef.current = null;
    }
    if (subtitleClearTimerRef.current !== null) {
      window.clearTimeout(subtitleClearTimerRef.current);
      subtitleClearTimerRef.current = null;
    }
    setCinemaSubtitle(null);
  }, []);

  const showCinemaSubtitle = useCallback(
    (subtitle: LocalizedText, durationMs: number) => {
      if (subtitleFadeTimerRef.current !== null) {
        window.clearTimeout(subtitleFadeTimerRef.current);
      }
      if (subtitleClearTimerRef.current !== null) {
        window.clearTimeout(subtitleClearTimerRef.current);
      }
      const seq = Date.now() + Math.random();
      setCinemaSubtitle({ subtitle, seq, leaving: false });
      const fadeStartMs = Math.max(1800, durationMs - 480);
      subtitleFadeTimerRef.current = window.setTimeout(() => {
        setCinemaSubtitle((prev) => (prev?.seq === seq ? { ...prev, leaving: true } : prev));
      }, fadeStartMs);
      subtitleClearTimerRef.current = window.setTimeout(() => {
        setCinemaSubtitle((prev) => (prev?.seq === seq ? null : prev));
      }, durationMs);
    },
    [],
  );

  // Preload voice manifest & hero transparent video manifest once on Lobby entry
  useEffect(() => {
    void voicePlayer.ensureManifest();
    let active = true;
    fetch(`${baseUrl}assets/lobby/heroes/manifest.json`)
      .then((res) => (res.ok ? (res.json() as Promise<HeroVideoManifest>) : null))
      .then((data) => {
        if (active && data) setHeroVideoManifest(data);
      })
      .catch(() => {
        // Graceful fallback to static portrait when hero manifest is absent
      });
    return () => {
      active = false;
      voicePlayer.stop();
      clearCinemaSubtitle();
    };
  }, [baseUrl, clearCinemaSubtitle]);

  useEffect(() => {
    setInspectedPlayableId(selectedCharacterId);
    setInspectedUpcoming(null);
  }, [selectedCharacterId]);

  const unlockedSet = useMemo(
    () => new Set<CharacterId>(save.unlockedCharacters),
    [save.unlockedCharacters],
  );
  const playableSorted = useMemo(
    () => [...CHARACTER_REGISTRY].sort((a, b) => a.order - b.order),
    [],
  );

  const inspectedChar = useMemo(
    () => getCharacterById(inspectedPlayableId),
    [inspectedPlayableId],
  );
  const isInspectedUpcoming = inspectedUpcoming !== null;
  const isInspectedUnlocked = !isInspectedUpcoming && unlockedSet.has(inspectedChar.id);

  const equippedBgId = getEquippedLobbyBackground(save);
  const equippedBg = getLobbyBackgroundById(equippedBgId);
  const unlockedBgSet = useMemo(
    () => new Set<LobbyBackgroundId>(getUnlockedLobbyBackgrounds(save)),
    [save],
  );

  useEffect(() => {
    setVideoFailed(false);
  }, [equippedBgId]);

  // Reset hero VP9 Alpha animation state & subtitle whenever the inspected character changes
  useEffect(() => {
    setHeroAnimMode('idle');
    setHeroVideoError(false);
    clearCinemaSubtitle();
  }, [inspectedChar.id, clearCinemaSubtitle]);

  // Clear subtitle cleanly when a modal opens over the lobby
  useEffect(() => {
    if (hasModalOpen) {
      clearCinemaSubtitle();
    }
  }, [hasModalOpen, clearCinemaSubtitle]);

  // Random auto-idle JP voice every 10–20 seconds + minimal cinematic subtitle
  useEffect(() => {
    if (hasModalOpen || isInspectedUpcoming || !isInspectedUnlocked) return undefined;
    let cancelled = false;
    let timerId: number | null = null;

    const scheduleNextVoice = () => {
      const delayMs = 10000 + Math.floor(Math.random() * 10000);
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        const { subtitle, durationMs } = voicePlayer.playMood(
          inspectedChar.id,
          'idle',
          save.settings.volume ?? 0.85,
          save.settings.muted ?? false,
        );
        showCinemaSubtitle(subtitle, durationMs);
        scheduleNextVoice();
      }, delayMs);
    };

    scheduleNextVoice();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [
    hasModalOpen,
    isInspectedUpcoming,
    isInspectedUnlocked,
    inspectedChar.id,
    lastInteractionSeq,
    save.settings.volume,
    save.settings.muted,
    showCinemaSubtitle,
  ]);

  // Keyboard shortcuts
  useEffect(() => {
    if (hasModalOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playUiClick();
        if (bgPickerOpen) {
          setBgPickerOpen(false);
        } else {
          onBack();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasModalOpen, bgPickerOpen, onBack]);

  const stars = getCharacterStars(save, inspectedChar.id);
  const starBonus = getCharacterStarBonus(stars);
  const keys = getGachaKeys(save);
  const hasClaimableDaily = useMemo(
    () =>
      (save.gacha?.dailyQuests ?? []).some(
        (q) => !q.claimed && q.progress >= q.target,
      ),
    [save.gacha?.dailyQuests],
  );

  const stageOrder = useMemo(() => getCampaignOrder(), []);
  const selectedStage = getStageById(selectedStageId);
  const selectedStageProg = getStageProgress(save, selectedStageId);
  const endlessAvailable = isEndlessUnlocked(save, selectedStageId);
  const canLaunch =
    isInspectedUnlocked && isModeUnlocked(save, selectedStageId, selectedMode);

  const claimedFirstClearSet = useMemo(
    () => new Set(save.gacha?.claimedFirstClearKeyStages ?? []),
    [save.gacha?.claimedFirstClearKeyStages],
  );

  const startWeapon = WEAPONS[inspectedChar.startingWeapon];
  const ultDef = inspectedChar.ultimate;

  const effHp = Math.round(inspectedChar.stats.maxHp * starBonus.maxHpMul);
  const effAtkPct = Math.round(inspectedChar.stats.might * starBonus.mightMul * 100);
  const effSpd = Math.round(inspectedChar.stats.moveSpeed * starBonus.speedMul);
  const effDef = inspectedChar.stats.armor;
  const effCdrPct = Math.max(0, Math.round((1 - inspectedChar.stats.cooldownMul) * 100));
  const effAreaPct = Math.round(inspectedChar.stats.areaMul * starBonus.areaMul * 100);

  const radarAxes: RadarAxis[] = useMemo(
    () => [
      { key: 'hp', label: 'HP', valueText: `${effHp}`, ratio: effHp / 210 },
      { key: 'atk', label: 'ATK', valueText: `${effAtkPct}%`, ratio: effAtkPct / 160 },
      { key: 'def', label: 'DEF', valueText: `${effDef}`, ratio: Math.min(1, (effDef + 1.5) / 6.5) },
      { key: 'spd', label: 'SPD', valueText: `${effSpd}`, ratio: effSpd / 285 },
      { key: 'cdr', label: 'CDR', valueText: `${effCdrPct}%`, ratio: Math.min(1, (effCdrPct + 6) / 28) },
      { key: 'area', label: 'AREA', valueText: `${effAreaPct}%`, ratio: effAreaPct / 145 },
    ],
    [effHp, effAtkPct, effDef, effSpd, effCdrPct, effAreaPct],
  );

  const accentPrimary = isInspectedUpcoming
    ? inspectedUpcoming.accentColor
    : inspectedChar.palette.primary;
  const accentGlow = isInspectedUpcoming
    ? inspectedUpcoming.accentColor
    : inspectedChar.palette.glow;

  const unlockedSkinSet = useMemo(() => new Set<SkinId>(getUnlockedSkins(save)), [save]);
  const charSkins = useMemo(() => getSkinsForCharacter(inspectedChar.id), [inspectedChar.id]);
  const ownedCharSkins = useMemo(
    () => charSkins.filter((s) => unlockedSkinSet.has(s.id)),
    [charSkins, unlockedSkinSet],
  );
  const equippedSkinId = getEquippedSkin(save, inspectedChar.id);
  const activeSkinDef = useMemo(
    () => (equippedSkinId && unlockedSkinSet.has(equippedSkinId) ? getSkinById(equippedSkinId) : undefined),
    [equippedSkinId, unlockedSkinSet],
  );
  const activeHeroVideoKey: string = activeSkinDef?.lobbyHeroKey ?? inspectedChar.id;
  const activePortraitSrc = activeSkinDef ? activeSkinDef.portraitPath : inspectedChar.sprites.portrait;

  // Reset hero VP9 Alpha animation state whenever character or equipped skin changes
  useEffect(() => {
    setHeroAnimMode('idle');
    setHeroVideoError(false);
  }, [activeHeroVideoKey]);

  const heroVideos = useMemo(
    () => resolveHeroVideos(heroVideoManifest, activeHeroVideoKey),
    [heroVideoManifest, activeHeroVideoKey],
  );
  const useHeroVideo = Boolean(heroVideos && !heroVideoError && isInspectedUnlocked);

  // Explicitly ensure muted autoplay & pre-decoded buffers start reliably at native 1.0x speed
  useEffect(() => {
    if (!useHeroVideo) return;
    const idleVid = idleVideoRef.current;
    if (idleVid) {
      idleVid.muted = true;
      idleVid.defaultMuted = true;
      idleVid.playbackRate = 1.0;
      void idleVid.play().catch(() => {});
    }
    const likeVid = clickLikeVideoRef.current;
    if (likeVid) {
      likeVid.muted = true;
      likeVid.defaultMuted = true;
      likeVid.playbackRate = 1.0;
    }
    const dislikeVid = clickDislikeVideoRef.current;
    if (dislikeVid) {
      dislikeVid.muted = true;
      dislikeVid.defaultMuted = true;
      dislikeVid.playbackRate = 1.0;
    }
  }, [useHeroVideo, activeHeroVideoKey]);

  const handleTapHeroine = useCallback(() => {
    if (!isInspectedUnlocked) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    const mood: 'like' | 'dislike' = Math.random() < 0.55 ? 'like' : 'dislike';
    setLastTapMood(mood);
    setTapFxSeq((n) => n + 1);
    setLastInteractionSeq((n) => n + 1);
    const { subtitle, durationMs } = voicePlayer.playMood(
      inspectedChar.id,
      mood,
      save.settings.volume ?? 0.85,
      save.settings.muted ?? false,
    );
    showCinemaSubtitle(subtitle, durationMs);
    if (useHeroVideo) {
      const targetMode: 'click_like' | 'click_dislike' =
        mood === 'dislike' && heroVideos?.clickDislike ? 'click_dislike' : 'click_like';
      const activeVid =
        targetMode === 'click_dislike' ? clickDislikeVideoRef.current : clickLikeVideoRef.current;
      const otherVid =
        targetMode === 'click_dislike' ? clickLikeVideoRef.current : clickDislikeVideoRef.current;
      if (otherVid && !otherVid.paused) {
        otherVid.pause();
      }
      if (activeVid) {
        try {
          activeVid.playbackRate = 1.0;
          activeVid.currentTime = 0;
          const playPromise = activeVid.play();
          setHeroAnimMode(targetMode);
          if (playPromise) {
            void playPromise.catch(() => {
              setHeroAnimMode('idle');
            });
          }
        } catch {
          setHeroAnimMode('idle');
        }
      }
    }
  }, [
    heroVideos?.clickDislike,
    inspectedChar.id,
    isInspectedUnlocked,
    save.settings.muted,
    save.settings.volume,
    showCinemaSubtitle,
    useHeroVideo,
  ]);

  const handleClickPlayable = (char: CharacterDef) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setInspectedUpcoming(null);
    setInspectedPlayableId(char.id);
    if (unlockedSet.has(char.id)) {
      onSelectCharacter(char.id);
    }
  };

  const handleClickUpcoming = (teaser: UpcomingHeroineSilhouette) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setInspectedUpcoming(teaser);
  };

  const filteredPlayables = useMemo(() => {
    if (rosterFilter === 'owned') return playableSorted.filter((c) => unlockedSet.has(c.id));
    if (rosterFilter === 'locked') return playableSorted.filter((c) => !unlockedSet.has(c.id));
    return playableSorted;
  }, [playableSorted, rosterFilter, unlockedSet]);

  const showUpcoming = rosterFilter !== 'owned';
  const hpBonusPct = Math.round((starBonus.maxHpMul - 1) * 100);
  const atkBonusPct = Math.round((starBonus.mightMul - 1) * 100);
  const weaponTag = startWeapon?.ultraSpec ? '★ ULTRA READY' : undefined;

  return (
    <section
      className="lobby-fullscreen"
      aria-label="Interactive Sortie Lobby"
      data-testid="interactive-lobby"
      style={
        {
          '--lobby-primary': accentPrimary,
          '--lobby-glow': accentGlow,
          '--lobby-bg-accent': equippedBg.accentColor,
        } as React.CSSProperties
      }
    >
      {/* 1. FULL-SCREEN LOBBY BACKGROUND (STATIC IMAGE OR LIVE MP4 LOOP) */}
      <div className="lobby-bg-layer" aria-hidden="true">
        {equippedBg.isLive && equippedBg.videoPath && !videoFailed ? (
          <video
            key={equippedBg.id}
            className="lobby-bg-media"
            src={`${baseUrl}${equippedBg.videoPath}`}
            poster={`${baseUrl}${equippedBg.imagePath}`}
            autoPlay
            loop
            muted
            playsInline
            onError={() => setVideoFailed(true)}
          />
        ) : (
          <img
            key={equippedBg.id}
            className="lobby-bg-media lobby-bg-media--kenburns"
            src={`${baseUrl}${equippedBg.imagePath}`}
            alt=""
          />
        )}
        <div className={`lobby-bg-particles lobby-bg-particles--${equippedBg.particleTheme}`} />
        <div className="lobby-bg-vignette" />
      </div>

      {/* 2. DEAD-CENTER FULL-HEIGHT INTERACTIVE HEROINE SPOTLIGHT */}
      <div
        className="lobby-center-stage"
        data-testid="lobby-hero-stage"
        data-hero-anim-mode={useHeroVideo ? heroAnimMode : 'portrait'}
        data-auto-voice-armed={
          !hasModalOpen && !isInspectedUpcoming && isInspectedUnlocked ? 'true' : 'false'
        }
      >
        <div className="lobby-hero-pedestal" aria-hidden="true" />

        {!isInspectedUpcoming ? (
          <button
            type="button"
            className={`lobby-hero-tap-target ${!isInspectedUnlocked ? 'lobby-hero-tap-target--locked' : ''} ${heroVideos?.wideCanvas ? 'lobby-hero-tap-target--wide' : ''}`}
            onClick={handleTapHeroine}
            data-testid="lobby-hero-tap-btn"
            aria-label={pick({
              'zh-TW': `點擊與 ${pick(inspectedChar.name)} 互動語音`,
              en: `Tap ${pick(inspectedChar.name)} for interactive voice`,
              ja: `${pick(inspectedChar.name)}をタップしてボイス再生`,
            })}
          >
            {useHeroVideo && heroVideos ? (
              <div
                className={`lobby-hero-video-stack ${heroVideos.wideCanvas ? 'lobby-hero-video-stack--wide' : ''}`}
                data-testid="lobby-hero-video-stack"
                data-last-mood={lastTapMood}
              >
                <video
                  ref={idleVideoRef}
                  key={`${activeHeroVideoKey}-idle`}
                  className={`lobby-hero-video ${heroAnimMode === 'idle' ? 'is-visible' : 'is-hidden'}`}
                  src={`${baseUrl}${heroVideos.idle}`}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="auto"
                  onCanPlay={(e) => {
                    e.currentTarget.muted = true;
                    if (e.currentTarget.paused) {
                      void e.currentTarget.play().catch(() => {});
                    }
                  }}
                  onError={() => setHeroVideoError(true)}
                />
                <video
                  ref={clickLikeVideoRef}
                  key={`${activeHeroVideoKey}-click-like`}
                  className={`lobby-hero-video lobby-hero-video--overlay ${heroAnimMode === 'click_like' ? 'is-visible' : 'is-hidden'}`}
                  data-testid="lobby-hero-click-like-video"
                  src={`${baseUrl}${heroVideos.clickLike}`}
                  muted
                  playsInline
                  preload="auto"
                  onEnded={() => {
                    setHeroAnimMode('idle');
                    const idleVid = idleVideoRef.current;
                    if (idleVid && idleVid.paused) {
                      idleVid.muted = true;
                      void idleVid.play().catch(() => {});
                    }
                  }}
                  onError={() => setHeroAnimMode('idle')}
                />
                {heroVideos.clickDislike && (
                  <video
                    ref={clickDislikeVideoRef}
                    key={`${activeHeroVideoKey}-click-dislike`}
                    className={`lobby-hero-video lobby-hero-video--overlay ${heroAnimMode === 'click_dislike' ? 'is-visible' : 'is-hidden'}`}
                    data-testid="lobby-hero-click-dislike-video"
                    src={`${baseUrl}${heroVideos.clickDislike}`}
                    muted
                    playsInline
                    preload="auto"
                    onEnded={() => {
                      setHeroAnimMode('idle');
                      const idleVid = idleVideoRef.current;
                      if (idleVid && idleVid.paused) {
                        idleVid.muted = true;
                        void idleVid.play().catch(() => {});
                      }
                    }}
                    onError={() => setHeroAnimMode('idle')}
                  />
                )}
              </div>
            ) : (
              <img
                key={activeHeroVideoKey}
                src={`${baseUrl}${activePortraitSrc}`}
                alt={isInspectedUnlocked ? pick(inspectedChar.name) : 'Locked Heroine'}
                className={`lobby-hero-portrait ${tapFxSeq > 0 ? 'lobby-hero-portrait--glow' : ''}`}
                draggable={false}
              />
            )}
            {tapFxSeq > 0 && (
              <div
                key={`fx-${tapFxSeq}`}
                className={`lobby-tap-sparkles lobby-tap-sparkles--${lastTapMood}`}
                aria-hidden="true"
              >
                {lastTapMood === 'like' ? (
                  <>
                    <span>✦</span>
                    <span>♡</span>
                    <span>✧</span>
                    <span>★</span>
                  </>
                ) : (
                  <>
                    <span>💢</span>
                    <span>⚡</span>
                    <span>✧</span>
                    <span>!</span>
                  </>
                )}
              </div>
            )}
          </button>
        ) : (
          <div className="lobby-hero-upcoming">
            <span className="lobby-hero-upcoming__icon">{inspectedUpcoming.icon}</span>
            <strong>{inspectedUpcoming.codename}</strong>
            <span>{pick(inspectedUpcoming.silhouetteLabel)}</span>
          </div>
        )}

        {/* CINEMATIC MINIMAL FRAMELESS VOICE SUBTITLE */}
        {cinemaSubtitle && !isInspectedUpcoming && (
          <div
            key={cinemaSubtitle.seq}
            className={`lobby-cinema-subtitle ${
              cinemaSubtitle.leaving ? 'lobby-cinema-subtitle--leaving' : ''
            }`}
            data-testid="lobby-cinema-subtitle"
            role="status"
            aria-live="polite"
          >
            <span className="lobby-cinema-subtitle__text">
              {pick(cinemaSubtitle.subtitle)}
            </span>
          </div>
        )}
      </div>

      {/* 3. TOP FLOATING HEADER BAR */}
      <header className="lobby-topbar">
        <div className="lobby-topbar__left">
          <button
            type="button"
            className="btn-velvet ponk-back-btn"
            title={pick({ 'zh-TW': '返回主畫面', en: 'Back to Title', ja: 'タイトルへ戻る' })}
            aria-label={pick({ 'zh-TW': '返回主畫面', en: 'Back to Title', ja: 'タイトルへ戻る' })}
            onClick={() => {
              soundEngine.playUiClick();
              onBack();
            }}
          >
            <kbd className="ponk-kbd">Esc</kbd>
            <span className="ponk-back-btn__arrow">←</span>
            <span className="lobby-topbar__label">
              {pick({ 'zh-TW': '主畫面', en: 'Title', ja: 'タイトル' })}
            </span>
          </button>

          <button
            type="button"
            className="btn-velvet lobby-bg-btn"
            title={pick(equippedBg.name)}
            aria-label={pick({ 'zh-TW': '大廳背景切換', en: 'Lobby Backgrounds', ja: 'ロビー背景切替' })}
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              setBgPickerOpen((v) => !v);
            }}
            data-testid="lobby-bg-btn"
          >
            <span>🖼</span>
            <span className="lobby-topbar__label">{pick(equippedBg.name)}</span>
            {equippedBg.isLive && <em className="lobby-live-tag">LIVE</em>}
          </button>
        </div>

        <div className="lobby-topbar__right">
          <div className="gold-pill" title={pick({ 'zh-TW': '持有金幣', en: 'Gold', ja: 'ゴールド' })}>
            <span aria-hidden="true">🪙</span>
            <span>{save.gold.toLocaleString()}</span>
          </div>

          <button
            type="button"
            className="btn-velvet ponk-top-btn ponk-top-btn--summon"
            title={`${pick({ 'zh-TW': '轉蛋', en: 'Gacha', ja: 'ガチャ' })} (${keys})`}
            aria-label={`${pick({ 'zh-TW': '轉蛋', en: 'Gacha', ja: 'ガチャ' })} (${keys})`}
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenGacha();
            }}
            data-testid="lobby-gacha-btn"
          >
            <GachaKeyIcon size={16} />
            <span className="lobby-topbar__label">
              {pick({ 'zh-TW': '轉蛋', en: 'Gacha', ja: 'ガチャ' })}
            </span>
            <span className="lobby-topbar__count">{keys}</span>
            {hasClaimableDaily && <span className="quest-red-dot" aria-hidden="true" />}
          </button>

          {onOpenJukebox && (
            <button
              type="button"
              className="btn-velvet ponk-top-btn"
              title={pick({ 'zh-TW': '音樂盒', en: 'Jukebox', ja: '音楽' })}
              aria-label={pick({ 'zh-TW': '音樂盒', en: 'Jukebox', ja: '音楽' })}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onOpenJukebox();
              }}
              data-testid="lobby-jukebox-btn"
            >
              <span>🎵</span>
              <span className="lobby-topbar__label">
                {pick({ 'zh-TW': '音樂盒', en: 'Jukebox', ja: '音楽' })}
              </span>
            </button>
          )}

          <button
            type="button"
            className="btn-velvet ponk-top-btn"
            title={pick({ 'zh-TW': '圖鑑', en: 'Guide', ja: '図鑑' })}
            aria-label={pick({ 'zh-TW': '圖鑑', en: 'Guide', ja: '図鑑' })}
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenGuide();
            }}
          >
            <span>📖</span>
            <span className="lobby-topbar__label">
              {pick({ 'zh-TW': '圖鑑', en: 'Guide', ja: '図鑑' })}
            </span>
          </button>
        </div>
      </header>

      {/* FLOATING LOBBY BACKGROUND SWITCHER POPOVER */}
      {bgPickerOpen && (
        <div className="lobby-bg-popover" data-testid="lobby-bg-popover">
          <div className="lobby-bg-popover__head">
            <strong>
              🖼 {pick({ 'zh-TW': '大廳背景切換', en: 'Lobby Backgrounds', ja: 'ロビー背景切替' })}
            </strong>
            <span>
              {unlockedBgSet.size} / {LOBBY_BACKGROUNDS.length}
            </span>
            <button
              type="button"
              className="lobby-bg-popover__close"
              onClick={() => setBgPickerOpen(false)}
            >
              ✕
            </button>
          </div>
          <div className="lobby-bg-popover__grid">
            {LOBBY_BACKGROUNDS.map((bg) => {
              const owned = unlockedBgSet.has(bg.id);
              const active = equippedBgId === bg.id;
              return (
                <button
                  key={bg.id}
                  type="button"
                  disabled={!owned}
                  className={`lobby-bg-tile ${active ? 'active' : ''} ${!owned ? 'locked' : ''}`}
                  onClick={() => {
                    if (!owned) return;
                    soundEngine.playUiClick();
                    onEquipLobbyBackground(bg.id);
                  }}
                  data-testid={`lobby-bg-opt-${bg.id}`}
                >
                  <img src={`${baseUrl}${bg.imagePath}`} alt={pick(bg.name)} />
                  <div className="lobby-bg-tile__overlay">
                    <span className="lobby-bg-tile__name">{pick(bg.name)}</span>
                    {bg.isLive && <em className="lobby-live-tag">LIVE</em>}
                    {!owned && (
                      <span className="lobby-bg-tile__lock">
                        🔒 {pick({ 'zh-TW': '轉蛋解鎖', en: 'Gacha', ja: 'ガチャ' })}
                      </span>
                    )}
                    {active && <span className="lobby-bg-tile__eq">✓</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. LEFT FLOATING PANEL (DESKTOP: ALWAYS VISIBLE | MOBILE: FLOATING DRAWER) */}
      {mobileDrawer !== 'none' && (
        <div
          className="lobby-mobile-drawer-backdrop"
          onClick={() => setMobileDrawer('none')}
          aria-hidden="true"
        />
      )}
      <aside
        className={`lobby-float-panel lobby-float-panel--left ${
          mobileDrawer === 'roster'
            ? 'is-mobile-open is-mobile-roster'
            : mobileDrawer === 'stage'
              ? 'is-mobile-open is-mobile-stage'
              : ''
        }`}
        data-testid={
          mobileDrawer === 'roster'
            ? 'lobby-mobile-roster-modal'
            : mobileDrawer === 'stage'
              ? 'lobby-mobile-stage-modal'
              : 'lobby-left-panel'
        }
      >
        <div className="lobby-mobile-drawer-head">
          <strong>
            {mobileDrawer === 'stage'
              ? `🗺 ${pick({ 'zh-TW': '戰場選擇', en: 'Select Stage', ja: 'ステージ選択' })}`
              : `👥 ${pick({ 'zh-TW': '星界名冊', en: 'Astral Roster', ja: '星界名簿' })}`}
          </strong>
          <button
            type="button"
            className="lobby-mobile-drawer-close"
            onClick={() => setMobileDrawer('none')}
            aria-label="Close drawer"
          >
            ✕
          </button>
        </div>
        <div className="lobby-panel-section lobby-panel-section--roster">
          <div className="lobby-panel-head">
            <strong>{pick({ 'zh-TW': '星界名冊', en: 'ROSTER', ja: '星界名簿' })}</strong>
            <div className="lobby-mini-tabs">
              {(['all', 'owned', 'locked'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`lobby-mini-tab ${rosterFilter === tab ? 'active' : ''}`}
                  onClick={() => setRosterFilter(tab)}
                >
                  {tab === 'all'
                    ? pick({ 'zh-TW': '全部', en: 'All', ja: '全て' })
                    : tab === 'owned'
                      ? pick({ 'zh-TW': '擁有', en: 'Owned', ja: '所持' })
                      : pick({ 'zh-TW': '未得', en: 'Lock', ja: '未所持' })}
                </button>
              ))}
            </div>
          </div>

          <div className="lobby-roster-grid">
            {filteredPlayables.map((char) => {
              const owned = unlockedSet.has(char.id);
              const active = !isInspectedUpcoming && inspectedChar.id === char.id;
              const cStars = getCharacterStars(save, char.id);
              return (
                <button
                  key={char.id}
                  type="button"
                  className={`lobby-roster-tile ${active ? 'active' : ''} ${!owned ? 'locked' : ''}`}
                  onClick={() => handleClickPlayable(char)}
                  data-testid={`lobby-char-${char.id}`}
                >
                  <img src={`${baseUrl}${char.sprites.portrait}`} alt={pick(char.name)} />
                  <span className="lobby-roster-tile__stars">
                    {owned ? `★${cStars}` : '🔒'}
                  </span>
                  <span className="lobby-roster-tile__name">
                    {owned ? pick(char.name).split('（')[0] : '???'}
                  </span>
                </button>
              );
            })}
            {showUpcoming &&
              UPCOMING_HEROINE_SILHOUETTES.slice(0, 4).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`lobby-roster-tile locked ${inspectedUpcoming?.id === t.id ? 'active' : ''}`}
                  onClick={() => handleClickUpcoming(t)}
                >
                  <span className="lobby-roster-tile__soon">{t.icon}</span>
                  <span className="lobby-roster-tile__stars">SOON</span>
                  <span className="lobby-roster-tile__name">???</span>
                </button>
              ))}
          </div>

          {!isInspectedUpcoming && isInspectedUnlocked && ownedCharSkins.length > 0 && onEquipSkin && (
            <div className="lobby-skin-strip lobby-skin-strip--mobile-roster" data-testid="lobby-mobile-roster-skins">
              <button
                type="button"
                className={`lobby-skin-pill ${!equippedSkinId ? 'active' : ''}`}
                onClick={() => {
                  soundEngine.playUiClick();
                  onEquipSkin(inspectedChar.id, null);
                }}
              >
                {pick({ 'zh-TW': '原版造型', en: 'Default', ja: '通常' })}
              </button>
              {ownedCharSkins.map((sk) => (
                <button
                  key={sk.id}
                  type="button"
                  className={`lobby-skin-pill ${equippedSkinId === sk.id ? 'active' : ''}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onEquipSkin(inspectedChar.id, sk.id);
                  }}
                >
                  👗 {pick(sk.name)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lobby-panel-section lobby-panel-section--stage">
          <div className="lobby-panel-head">
            <strong>⚔ {pick({ 'zh-TW': '戰場選擇', en: 'STAGE', ja: 'ステージ' })}</strong>
            <div className="lobby-mini-tabs">
              <button
                type="button"
                className={`lobby-mini-tab ${selectedMode === 'campaign' ? 'active' : ''}`}
                onClick={() => {
                  soundEngine.playUiClick();
                  onSelectStage(selectedStageId, 'campaign');
                }}
              >
                {pick(CS.modeCampaign)}
              </button>
              <button
                type="button"
                disabled={!endlessAvailable}
                className={`lobby-mini-tab ${selectedMode === 'endless' ? 'active' : ''}`}
                onClick={() => {
                  if (!endlessAvailable) return;
                  soundEngine.playUiClick();
                  onSelectStage(selectedStageId, 'endless');
                }}
              >
                {pick(CS.modeEndless)}
              </button>
            </div>
          </div>

          <div className="lobby-stage-grid">
            {stageOrder.map((st, idx) => {
              const stId = st.id;
              const unlocked = isCampaignUnlocked(save, stId);
              const stageStars = getStageStars(save, stId);
              const unclaimedStarKeys = getStageUnclaimedStarKeys(save, stId);
              const active = selectedStageId === stId;
              return (
                <button
                  key={stId}
                  type="button"
                  disabled={!unlocked}
                  className={`lobby-stage-pill ${active ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
                  data-testid={`lobby-stage-${stId}`}
                  onClick={() => {
                    if (!unlocked) return;
                    soundEngine.playUiClick();
                    const nextMode =
                      selectedMode === 'endless' && isEndlessUnlocked(save, stId)
                        ? 'endless'
                        : 'campaign';
                    onSelectStage(stId, nextMode);
                  }}
                >
                  <img
                    className="lobby-stage-pill__bg"
                    src={`${baseUrl}${STAGE_BANNER_IMAGES[stId]}`}
                    alt=""
                    aria-hidden="true"
                  />
                  <div className="lobby-stage-pill__top">
                    <span>S{idx + 1}</span>
                    {unlocked ? (
                      <span className="lobby-stage-pill__stars" aria-label={`${stageStars}/3 stars`}>
                        {[1, 2, 3].map((tier) => (
                          <span
                            key={tier}
                            className={`lobby-stage-star ${stageStars >= tier ? 'is-earned' : ''}`}
                          >
                            ★
                          </span>
                        ))}
                      </span>
                    ) : (
                      <em>🔒</em>
                    )}
                    {unlocked && unclaimedStarKeys > 0 && (
                      <em className="lobby-stage-pill__key">+{unclaimedStarKeys}🔑</em>
                    )}
                  </div>
                  <div className="lobby-stage-pill__name">{pick(st.name)}</div>
                </button>
              );
            })}
          </div>

          <div className="lobby-stage-meta">
            <span>{pick(selectedStage.name)}</span>
            {selectedStageProg.bestClearTimeSec > 0 && (
              <span>
                ⏱ {formatClock(selectedStageProg.bestClearTimeSec)}
              </span>
            )}
          </div>
        </div>

        <div className="lobby-dock-row">
          <button type="button" className="btn-velvet lobby-dock-btn" onClick={onOpenCoop}>
            🌐 {pick({ 'zh-TW': '多人', en: 'Co-op', ja: '協力' })}
          </button>
          <button type="button" className="btn-velvet lobby-dock-btn" onClick={onOpenShop}>
            🏛 {pick({ 'zh-TW': '商店', en: 'Shop', ja: '商店' })}
          </button>
          <button type="button" className="btn-velvet lobby-dock-btn" onClick={onOpenTalents}>
            ✧ {pick({ 'zh-TW': '天賦', en: 'Talents', ja: '天賦' })}
          </button>
        </div>
      </aside>

      {/* 5. RIGHT FLOATING PANEL (DESKTOP: ALWAYS VISIBLE | MOBILE: FLOATING DRAWER) */}
      <aside
        className={`lobby-float-panel lobby-float-panel--right ${mobileDrawer === 'right' ? 'is-mobile-open' : ''}`}
      >
        <div className="lobby-mobile-drawer-head">
          <strong>📊 {pick({ 'zh-TW': '角色情報與造型', en: 'Hero Info & Skins', ja: 'キャラ情報＆スキン' })}</strong>
          <button
            type="button"
            className="lobby-mobile-drawer-close"
            onClick={() => setMobileDrawer('none')}
            aria-label="Close drawer"
          >
            ✕
          </button>
        </div>
        <div className="lobby-panel-section">
          <div className="lobby-hero-kicker">
            {isInspectedUpcoming
              ? `COMING SOON · ${inspectedUpcoming.codename}`
              : `#0${inspectedChar.order} · ${pick(inspectedChar.epithet)}`}
          </div>
          <h2 className="lobby-hero-name">
            {isInspectedUpcoming
              ? pick(inspectedUpcoming.silhouetteLabel)
              : isInspectedUnlocked
                ? pick(inspectedChar.name)
                : '???'}
          </h2>

          {!isInspectedUpcoming && (
            <div className="lobby-star-bar">
              <span className="lobby-stars">
                {'★'.repeat(stars)}
                {'☆'.repeat(Math.max(0, GACHA_MAX_STARS - stars))}
              </span>
              {stars > 0 && (
                <span className="lobby-star-bonus">
                  HP+{hpBonusPct}% · ATK+{atkBonusPct}%
                </span>
              )}
              <button
                type="button"
                className="lobby-radar-toggle"
                onClick={() => setShowRadar((v) => !v)}
              >
                {showRadar
                  ? pick({ 'zh-TW': '收合雷達', en: 'Hide Radar', ja: '閉じる' })
                  : pick({ 'zh-TW': '屬性雷達', en: 'Radar', ja: '能力図' })}
              </button>
            </div>
          )}

          {showRadar && !isInspectedUpcoming && (
            <div className="lobby-radar-wrap">
              <RadarStatChart
                axes={radarAxes}
                color={accentPrimary}
                dimmed={!isInspectedUnlocked}
              />
            </div>
          )}

          {!isInspectedUpcoming && isInspectedUnlocked && ownedCharSkins.length > 0 && onEquipSkin && (
            <div className="lobby-skin-strip" data-testid="lobby-skin-strip">
              <button
                type="button"
                className={`lobby-skin-pill ${!equippedSkinId ? 'active' : ''}`}
                onClick={() => {
                  soundEngine.playUiClick();
                  onEquipSkin(inspectedChar.id, null);
                }}
              >
                {pick({ 'zh-TW': '原版造型', en: 'Default', ja: '通常' })}
              </button>
              {ownedCharSkins.map((sk) => (
                <button
                  key={sk.id}
                  type="button"
                  className={`lobby-skin-pill ${equippedSkinId === sk.id ? 'active' : ''}`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onEquipSkin(inspectedChar.id, sk.id);
                  }}
                  data-testid={`lobby-skin-btn-${sk.id}`}
                >
                  👗 {pick(sk.name)}
                </button>
              ))}
            </div>
          )}

          {!isInspectedUpcoming && (
            <div className="lobby-stat-pills">
              <span>HP <b>{effHp}</b></span>
              <span>ATK <b>{effAtkPct}%</b></span>
              <span>SPD <b>{effSpd}</b></span>
              <span>AREA <b>{effAreaPct}%</b></span>
            </div>
          )}
        </div>

        {!isInspectedUpcoming && (
          <div className="lobby-panel-section lobby-kit-box">
            <div className="lobby-kit-item">
              <span className="lobby-kit-kicker">
                ✦ {pick({ 'zh-TW': '專屬被動', en: 'PASSIVE', ja: 'パッシブ' })}
              </span>
              <strong>{pick(inspectedChar.passiveTitle)}</strong>
              <p>{pick(inspectedChar.passiveDesc)}</p>
            </div>

            {ultDef && (
              <div className="lobby-kit-item">
                <span className="lobby-kit-kicker">
                  ⚡ {pick({ 'zh-TW': '必殺技 (SPACE)', en: 'ULTIMATE (SPACE)', ja: '必殺技 (SPACE)' })}
                </span>
                <strong>{pick(ultDef.name)}</strong>
                <p>{pick(ultDef.description)}</p>
              </div>
            )}

            <div className="lobby-weapon-strip">
              <span>⚔ {startWeapon ? pick(startWeapon.name) : inspectedChar.startingWeapon}</span>
              {weaponTag && <em>👑 {weaponTag}</em>}
            </div>
          </div>
        )}

        <div className="lobby-deploy-area">
          {isInspectedUnlocked ? (
            <button
              type="button"
              className="btn-gold ponk-deploy-btn lobby-deploy-btn"
              disabled={!canLaunch}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                voicePlayer.stop();
                onLaunch();
              }}
              data-testid="lobby-deploy-btn"
            >
              ⚔ {pick({ 'zh-TW': '出擊！(DEPLOY)', en: 'DEPLOY!', ja: '出撃！(DEPLOY)' })}
            </button>
          ) : (
            <button
              type="button"
              className="btn-gold lobby-deploy-btn"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onOpenGacha();
              }}
            >
              ✦ {pick({ 'zh-TW': '前往轉蛋解鎖', en: 'Unlock in Gacha', ja: 'ガチャで解放' })}
            </button>
          )}
        </div>
      </aside>

      {/* 6. MOBILE-ONLY FLOATING SIDE WIDGETS (ZERO SCROLL, NEVER BLOCKS HEROINE) */}
      <div className="lobby-mobile-fab-col lobby-mobile-fab-col--left" data-testid="lobby-mobile-fab-left">
        <button
          type="button"
          className={`lobby-mobile-fab ${mobileDrawer === 'roster' ? 'is-active' : ''}`}
          onClick={() => {
            soundEngine.playUiClick();
            setMobileDrawer((d) => (d === 'roster' ? 'none' : 'roster'));
          }}
          data-testid="lobby-mobile-roster-btn"
        >
          <span>👥</span>
          <small>{pick({ 'zh-TW': '名冊', en: 'Roster', ja: '名簿' })}</small>
        </button>
        <button
          type="button"
          className={`lobby-mobile-fab lobby-mobile-fab--stage ${mobileDrawer === 'stage' ? 'is-active' : ''}`}
          title={pick(selectedStage.name)}
          onClick={() => {
            soundEngine.playUiClick();
            setMobileDrawer((d) => (d === 'stage' ? 'none' : 'stage'));
          }}
          data-testid="lobby-mobile-stage-btn"
        >
          <span className="lobby-mobile-fab__stage-code">
            🗺 S{selectedStage.index}
            {selectedMode === 'endless' ? '∞' : ''}
          </span>
          <small className="lobby-mobile-fab__stage-name">
            {pick(STAGE_SHORT_NAMES[selectedStageId] ?? selectedStage.name)}
          </small>
        </button>
      </div>

      <div className="lobby-mobile-fab-col lobby-mobile-fab-col--right" data-testid="lobby-mobile-fab-right">
        <button
          type="button"
          className={`lobby-mobile-fab ${mobileDrawer === 'right' ? 'is-active' : ''}`}
          onClick={() => {
            soundEngine.playUiClick();
            setMobileDrawer((d) => (d === 'right' ? 'none' : 'right'));
          }}
          data-testid="lobby-mobile-info-btn"
        >
          <span>📊</span>
          <small>{pick({ 'zh-TW': '情報', en: 'Info', ja: '情報' })}</small>
        </button>
        <button
          type="button"
          className="lobby-mobile-fab"
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            onOpenShop();
          }}
        >
          <span>⚜</span>
          <small>{pick({ 'zh-TW': '商店', en: 'Shop', ja: '商店' })}</small>
        </button>
        <button
          type="button"
          className="lobby-mobile-fab"
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            onOpenTalents();
          }}
        >
          <span>✧</span>
          <small>{pick({ 'zh-TW': '天賦', en: 'Talent', ja: '天賦' })}</small>
        </button>
        <button
          type="button"
          className="lobby-mobile-fab"
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playUiClick();
            onOpenCoop();
          }}
        >
          <span>🌐</span>
          <small>{pick({ 'zh-TW': '多人', en: 'Co-op', ja: '協力' })}</small>
        </button>
      </div>

      {/* 7. MOBILE-ONLY FIXED BOTTOM DEPLOY BAR (ALWAYS VISIBLE, ZERO SCROLL) */}
      <div className="lobby-mobile-deploy-dock" data-testid="lobby-mobile-deploy-dock">
        {isInspectedUnlocked ? (
          <button
            type="button"
            className="btn-gold lobby-mobile-deploy-btn"
            disabled={!canLaunch}
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              voicePlayer.stop();
              onLaunch();
            }}
            data-testid="lobby-mobile-deploy-btn"
          >
            ⚔ {pick({ 'zh-TW': '出擊！(DEPLOY)', en: 'DEPLOY!', ja: '出撃！(DEPLOY)' })}
          </button>
        ) : (
          <button
            type="button"
            className="btn-gold lobby-mobile-deploy-btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenGacha();
            }}
          >
            ✦ {pick({ 'zh-TW': '前往轉蛋解鎖', en: 'Unlock in Gacha', ja: 'ガチャで解放' })}
          </button>
        )}
      </div>
    </section>
  );
};
