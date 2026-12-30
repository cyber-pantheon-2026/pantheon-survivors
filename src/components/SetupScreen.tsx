import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CharacterDef,
  CharacterId,
  LobbyBackgroundId,
  LocalizedText,
  RunMode,
  SaveData,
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
import { getStageById } from '../data/stages';
import { WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { CS, formatClock } from '../i18n/campaignStrings';
import {
  getCampaignOrder,
  getCharacterStars,
  getEquippedLobbyBackground,
  getGachaKeys,
  getStageProgress,
  getUnlockedLobbyBackgrounds,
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
  onOpenCoop: () => void;
  onOpenGacha: () => void;
  onOpenGuide: () => void;
  onOpenShop: () => void;
  onOpenTalents: () => void;
  onLaunch: () => void;
  onBack: () => void;
}

type RosterFilter = 'all' | 'owned' | 'locked';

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
  onOpenCoop,
  onOpenGacha,
  onOpenGuide,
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
  const [showRadar, setShowRadar] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  // Interactive center heroine tap bounce + JP voice dialogue bubble
  const [tapBounceSeq, setTapBounceSeq] = useState(0);
  const [speechBubble, setSpeechBubble] = useState<{
    subtitle: LocalizedText;
    seq: number;
  } | null>(null);
  const speechTimerRef = useRef<number | null>(null);

  // Preload voice manifest once on Lobby entry
  useEffect(() => {
    void voicePlayer.ensureManifest();
    return () => {
      voicePlayer.stop();
      if (speechTimerRef.current !== null) {
        window.clearTimeout(speechTimerRef.current);
      }
    };
  }, []);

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

  const handleTapHeroine = useCallback(() => {
    if (!isInspectedUnlocked) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    setTapBounceSeq((n) => n + 1);
    const { subtitle, durationMs } = voicePlayer.playNextTap(
      inspectedChar.id,
      save.settings.volume ?? 0.85,
      save.settings.muted ?? false,
    );
    const nextSeq = Date.now();
    setSpeechBubble({ subtitle, seq: nextSeq });
    if (speechTimerRef.current !== null) {
      window.clearTimeout(speechTimerRef.current);
    }
    speechTimerRef.current = window.setTimeout(() => {
      setSpeechBubble((prev) => (prev?.seq === nextSeq ? null : prev));
    }, durationMs);
  }, [inspectedChar.id, isInspectedUnlocked, save.settings.muted, save.settings.volume]);

  const handleClickPlayable = (char: CharacterDef) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setInspectedUpcoming(null);
    setInspectedPlayableId(char.id);
    setSpeechBubble(null);
    if (unlockedSet.has(char.id)) {
      onSelectCharacter(char.id);
    }
  };

  const handleClickUpcoming = (teaser: UpcomingHeroineSilhouette) => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setInspectedUpcoming(teaser);
    setSpeechBubble(null);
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
      <div className="lobby-center-stage" data-testid="lobby-hero-stage">
        <div className="lobby-hero-pedestal" aria-hidden="true" />

        {!isInspectedUpcoming ? (
          <button
            type="button"
            className={`lobby-hero-tap-target ${!isInspectedUnlocked ? 'lobby-hero-tap-target--locked' : ''}`}
            onClick={handleTapHeroine}
            data-testid="lobby-hero-tap-btn"
            aria-label={pick({
              'zh-TW': `點擊與 ${pick(inspectedChar.name)} 互動語音`,
              en: `Tap ${pick(inspectedChar.name)} for interactive voice`,
              ja: `${pick(inspectedChar.name)}をタップしてボイス再生`,
            })}
          >
            <img
              key={`${inspectedChar.id}-${tapBounceSeq}`}
              src={`${baseUrl}${inspectedChar.sprites.portrait}`}
              alt={isInspectedUnlocked ? pick(inspectedChar.name) : 'Locked Heroine'}
              className={`lobby-hero-portrait ${tapBounceSeq > 0 ? 'lobby-hero-portrait--bounce' : ''}`}
              draggable={false}
            />
            {tapBounceSeq > 0 && (
              <div key={`fx-${tapBounceSeq}`} className="lobby-tap-sparkles" aria-hidden="true">
                <span>✦</span>
                <span>♡</span>
                <span>✧</span>
                <span>★</span>
              </div>
            )}
            {isInspectedUnlocked && !speechBubble && (
              <span className="lobby-tap-hint">
                🎙 {pick({ 'zh-TW': '點擊角色互動語音', en: 'Tap Hero for Voice', ja: 'タップでボイス再生' })}
              </span>
            )}
          </button>
        ) : (
          <div className="lobby-hero-upcoming">
            <span className="lobby-hero-upcoming__icon">{inspectedUpcoming.icon}</span>
            <strong>{inspectedUpcoming.codename}</strong>
            <span>{pick(inspectedUpcoming.silhouetteLabel)}</span>
          </div>
        )}

        {/* FLOATING ANIME DIALOGUE SPEECH BUBBLE */}
        {speechBubble && (
          <div
            key={speechBubble.seq}
            className="lobby-speech-bubble"
            data-testid="lobby-speech-bubble"
            role="status"
          >
            <div className="lobby-speech-bubble__speaker">
              🎙 {pick(inspectedChar.name)}
            </div>
            <div className="lobby-speech-bubble__ja">{speechBubble.subtitle.ja}</div>
            <div className="lobby-speech-bubble__loc">{pick(speechBubble.subtitle)}</div>
          </div>
        )}
      </div>

      {/* 3. TOP FLOATING HEADER BAR */}
      <header className="lobby-topbar">
        <div className="lobby-topbar__left">
          <button
            type="button"
            className="btn-velvet ponk-back-btn"
            onClick={() => {
              soundEngine.playUiClick();
              onBack();
            }}
          >
            <kbd className="ponk-kbd">Esc</kbd>
            <span>← {pick({ 'zh-TW': '主畫面', en: 'Title', ja: 'タイトル' })}</span>
          </button>

          <button
            type="button"
            className="btn-velvet lobby-bg-btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              setBgPickerOpen((v) => !v);
            }}
            data-testid="lobby-bg-btn"
          >
            <span>🖼</span>
            <span>{pick(equippedBg.name)}</span>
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
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenGacha();
            }}
            data-testid="lobby-gacha-btn"
          >
            <GachaKeyIcon size={16} />
            <span>
              {pick({ 'zh-TW': '轉蛋', en: 'Gacha', ja: 'ガチャ' })} ({keys})
            </span>
            {hasClaimableDaily && <span className="quest-red-dot" aria-hidden="true" />}
          </button>

          <button
            type="button"
            className="btn-velvet ponk-top-btn"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiClick();
              onOpenGuide();
            }}
          >
            <span>📖</span>
            <span>{pick({ 'zh-TW': '圖鑑', en: 'Guide', ja: '図鑑' })}</span>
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

      {/* 4. LEFT FLOATING PANEL: HEROINE ROSTER + STAGE SELECT + UTILITY DOCK */}
      <aside className="lobby-float-panel lobby-float-panel--left">
        <div className="lobby-panel-section">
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
        </div>

        <div className="lobby-panel-section">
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
              const prog = getStageProgress(save, stId);
              const cleared = prog.cleared;
              const active = selectedStageId === stId;
              const hasKeyBonus = unlocked && !claimedFirstClearSet.has(stId);
              return (
                <button
                  key={stId}
                  type="button"
                  disabled={!unlocked}
                  className={`lobby-stage-pill ${active ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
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
                  <div className="lobby-stage-pill__top">
                    <span>S{idx + 1}</span>
                    {cleared ? (
                      <em>✓</em>
                    ) : hasKeyBonus ? (
                      <em className="lobby-stage-pill__key">+{GACHA_FIRST_CLEAR_KEYS}🔑</em>
                    ) : !unlocked ? (
                      <em>🔒</em>
                    ) : null}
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

      {/* 5. RIGHT FLOATING PANEL: HERO PROFILE + STATS + DEPLOY CTA */}
      <aside className="lobby-float-panel lobby-float-panel--right">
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
    </section>
  );
};
