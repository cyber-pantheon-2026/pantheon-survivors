import React, { useEffect, useMemo, useState } from 'react';
import type {
  CharacterDef,
  CharacterId,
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
import { getStageById } from '../data/stages';
import { PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { CS, fmt, formatClock } from '../i18n/campaignStrings';
import {
  getCampaignOrder,
  getCharacterStars,
  getGachaKeys,
  getStageProgress,
  isCampaignUnlocked,
  isEndlessUnlocked,
  isModeUnlocked,
} from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';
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
  ratio: number; // 0..1
}

const RadarStatChart: React.FC<{
  axes: RadarAxis[];
  color: string;
  dimmed?: boolean;
}> = ({ axes, color, dimmed = false }) => {
  const cx = 104;
  const cy = 94;
  const maxR = 60;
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
      {/* Concentric Hex Rings */}
      {rings.map((r) => (
        <polygon
          key={r}
          points={ringPath(r)}
          fill="none"
          stroke="rgba(240, 217, 160, 0.18)"
          strokeWidth={r === 1 ? 1.2 : 0.8}
        />
      ))}

      {/* Axis Spokes */}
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

      {/* Stat Polygon */}
      <polygon
        points={dataPolygon}
        fill={dimmed ? 'rgba(148, 163, 184, 0.18)' : `${color}44`}
        stroke={dimmed ? 'rgba(203, 213, 225, 0.45)' : color}
        strokeWidth={2}
        strokeDasharray={dimmed ? '4 3' : undefined}
      />

      {/* Vertex Dots */}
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

      {/* Vertex Labels */}
      {axes.map((axis, i) => {
        const [lx, ly] = pointAt(i, 1.28);
        const anchor =
          Math.abs(lx - cx) < 10 ? 'middle' : lx > cx ? 'start' : 'end';
        const dyLabel = ly < cy - 30 ? -4 : ly > cy + 30 ? 6 : 0;
        return (
          <g key={`lbl-${axis.key}`}>
            <text
              x={lx}
              y={ly + dyLabel}
              textAnchor={anchor}
              className="ponk-radar__label"
            >
              {axis.label}
            </text>
            <text
              x={lx}
              y={ly + dyLabel + 11}
              textAnchor={anchor}
              className="ponk-radar__val"
            >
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

  const [filter, setFilter] = useState<RosterFilter>('all');
  const [inspectedPlayableId, setInspectedPlayableId] =
    useState<CharacterId>(selectedCharacterId);
  const [inspectedUpcoming, setInspectedUpcoming] =
    useState<UpcomingHeroineSilhouette | null>(null);

  // Sync inspected character when selectedCharacterId updates externally
  useEffect(() => {
    setInspectedPlayableId(selectedCharacterId);
    setInspectedUpcoming(null);
  }, [selectedCharacterId]);

  // Esc key returns to Layer 1 Title Lobby when no modal is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !hasModalOpen) {
        soundEngine.playUiClick();
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasModalOpen, onBack]);

  const unlockedSet = useMemo(
    () => new Set<CharacterId>(save.unlockedCharacters),
    [save.unlockedCharacters],
  );

  const playableSorted = useMemo(
    () => [...CHARACTER_REGISTRY].sort((a, b) => a.order - b.order),
    [],
  );

  const unlockedPlayableCount = useMemo(
    () => playableSorted.filter((c) => unlockedSet.has(c.id)).length,
    [playableSorted, unlockedSet],
  );

  const keys = getGachaKeys(save);
  const hasClaimableDaily = useMemo(
    () =>
      (save.gacha?.dailyQuests ?? []).some(
        (q) => !q.claimed && q.progress >= q.target,
      ),
    [save.gacha?.dailyQuests],
  );

  const inspectedChar: CharacterDef = getCharacterById(inspectedPlayableId);
  const isInspectedUpcoming = inspectedUpcoming !== null;
  const isInspectedUnlocked =
    !isInspectedUpcoming && unlockedSet.has(inspectedChar.id);
  const inspectedStars = isInspectedUnlocked
    ? getCharacterStars(save, inspectedChar.id)
    : 0;
  const starBonus = getCharacterStarBonus(inspectedStars);

  const startWeapon = WEAPONS[inspectedChar.startingWeapon];
  const startSynergy = startWeapon?.synergyPassive
    ? PASSIVES[startWeapon.synergyPassive]
    : undefined;

  const selectedStage = getStageById(selectedStageId);
  const stageOrder = useMemo(() => getCampaignOrder(), []);
  const stageProgress = getStageProgress(save, selectedStage.id);
  const stageModeUnlocked = isModeUnlocked(save, selectedStage.id, selectedMode);
  const stageEndlessOpen = isEndlessUnlocked(save, selectedStage.id);
  const claimedFirstClearSet = useMemo(
    () => new Set(save.gacha?.claimedFirstClearKeyStages ?? []),
    [save.gacha?.claimedFirstClearKeyStages],
  );
  const hasFirstClearKeysAvailable =
    selectedMode === 'campaign' && !claimedFirstClearSet.has(selectedStage.id);

  const canDeploy = isInspectedUnlocked && stageModeUnlocked;

  // Compute 6-Axis Radar Chart values from character stats + star bonuses
  const radarAxes: RadarAxis[] = useMemo(() => {
    const s = inspectedChar.stats;
    const effHp = Math.round(s.maxHp * starBonus.maxHpMul);
    const effMight = Math.round(s.might * starBonus.mightMul * 100);
    const effDef = s.armor;
    const effSpd = Math.round(s.moveSpeed * starBonus.speedMul);
    const effCdr = Math.round((1 - s.cooldownMul) * 100);
    const effArea = Math.round(s.areaMul * starBonus.areaMul * 100);

    return [
      {
        key: 'hp',
        label: 'HP',
        valueText: `${effHp}`,
        ratio: Math.min(1, effHp / 185),
      },
      {
        key: 'atk',
        label: 'ATK',
        valueText: `${effMight}%`,
        ratio: Math.min(1, effMight / 165),
      },
      {
        key: 'def',
        label: 'DEF',
        valueText: `${effDef}`,
        ratio: Math.min(1, (effDef + 1.4) / 6.2),
      },
      {
        key: 'spd',
        label: 'SPD',
        valueText: `${effSpd}`,
        ratio: Math.min(1, effSpd / 255),
      },
      {
        key: 'cdr',
        label: 'CDR',
        valueText: effCdr >= 0 ? `+${effCdr}%` : `${effCdr}%`,
        ratio: Math.min(1, (1.35 - s.cooldownMul) / 0.65),
      },
      {
        key: 'area',
        label: 'AREA',
        valueText: `${effArea}%`,
        ratio: Math.min(1, effArea / 165),
      },
    ];
  }, [inspectedChar.stats, starBonus]);

  const filteredPlayable = useMemo(() => {
    return playableSorted.filter((c) => {
      const owned = unlockedSet.has(c.id);
      if (filter === 'owned') return owned;
      if (filter === 'locked') return !owned;
      return true;
    });
  }, [playableSorted, unlockedSet, filter]);

  const showUpcoming = filter !== 'owned';
  const totalRosterSlots =
    playableSorted.length + UPCOMING_HEROINE_SILHOUETTES.length;
  const ownedPct = Math.round(
    (unlockedPlayableCount / Math.max(1, playableSorted.length)) * 100,
  );

  const hpBonusPct = Math.round((starBonus.maxHpMul - 1) * 100);
  const atkBonusPct = Math.round((starBonus.mightMul - 1) * 100);
  const spdBonusPct = Math.round((starBonus.speedMul - 1) * 100);
  const areaBonusPct = Math.round((starBonus.areaMul - 1) * 100);

  const bannerThemeStyle = isInspectedUpcoming
    ? ({
        '--hero-p': inspectedUpcoming.accentColor,
        '--hero-s': '#161124',
        '--hero-g': inspectedUpcoming.accentColor,
      } as React.CSSProperties)
    : ({
        '--hero-p': isInspectedUnlocked ? inspectedChar.palette.primary : '#334155',
        '--hero-s': isInspectedUnlocked ? inspectedChar.palette.secondary : '#0f172a',
        '--hero-g': isInspectedUnlocked ? inspectedChar.palette.glow : '#94a3b8',
      } as React.CSSProperties);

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

  return (
    <section className="ponk-setup" aria-label="Deployment & Roster">
      {/* PONKBONK TOP HEADER BAR */}
      <header className="ponk-topbar">
        <div className="ponk-topbar__left">
          <button
            type="button"
            className="btn-velvet ponk-back-btn"
            onClick={() => {
              soundEngine.playUiClick();
              onBack();
            }}
          >
            <kbd className="ponk-kbd">Esc</kbd>
            <span>
              ← {pick({ 'zh-TW': '返回大廳', en: 'Back', ja: 'ロビーへ' })}
            </span>
          </button>

          <div className="ponk-title-pill">
            <span className="ponk-title-pill__name">
              {pick({
                'zh-TW': '出擊整備・星界名冊',
                en: 'Deployment · Astral Roster',
                ja: '出撃整備・星界名簿',
              })}
            </span>
            <span className="ponk-title-pill__count">
              {unlockedPlayableCount} / {playableSorted.length}
            </span>
          </div>
        </div>

        <div className="ponk-topbar__right">
          <div
            className="gold-pill"
            title={pick({ 'zh-TW': '持有金幣', en: 'Starlight Gold', ja: '所持ゴールド' })}
          >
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
          >
            <GachaKeyIcon size={16} />
            <span>
              {pick({ 'zh-TW': '召喚轉蛋', en: 'Summon', ja: '召喚' })} ({keys})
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

      {/* 2-COLUMN SPLIT: LEFT ~66% DOSSIER / RIGHT ~34% ROSTER COLLECTION WALL */}
      <div className="ponk-split">
        {/* ================= LEFT COLUMN: HEROINE DOSSIER ================= */}
        <div className="ponk-dossier">
          {/* 1. Themed Top Hero Banner */}
          <div
            className={`ponk-hero-banner ${!isInspectedUnlocked ? 'ponk-hero-banner--locked' : ''}`}
            style={bannerThemeStyle}
          >
            {/* Banner Left: Identity, Tags, Star Breakthrough */}
            <div className="ponk-hero-banner__info">
              <div className="ponk-hero-banner__eyebrow">
                {isInspectedUpcoming
                  ? `SOON · ${inspectedUpcoming.codename}`
                  : `#0${inspectedChar.order} · ${
                      isInspectedUnlocked
                        ? pick(inspectedChar.epithet)
                        : pick({ 'zh-TW': '未解鎖星界少女', en: 'Locked Astral Heroine', ja: '未解放ヒロイン' })
                    }`}
              </div>

              <h2 className="ponk-hero-banner__name">
                {isInspectedUpcoming
                  ? pick(inspectedUpcoming.silhouetteLabel)
                  : isInspectedUnlocked
                    ? pick(inspectedChar.name)
                    : '???'}
              </h2>

              <div className="ponk-hero-banner__tags">
                {isInspectedUpcoming ? (
                  <span className="ponk-tag">
                    {inspectedUpcoming.icon} {pick(inspectedUpcoming.teaseWeapon)}
                  </span>
                ) : (
                  inspectedChar.tags.map((tag) => (
                    <span key={tag} className="ponk-tag">
                      #{tag}
                    </span>
                  ))
                )}
              </div>

              {/* Star Breakthrough Display (★0/5 ~ ★★★★★) */}
              {!isInspectedUpcoming && (
                <div className="ponk-stars-block">
                  <div className="ponk-stars-row">
                    <span
                      className="ponk-stars-pips"
                      aria-label={`Stars ${inspectedStars} of ${GACHA_MAX_STARS}`}
                    >
                      {Array.from({ length: GACHA_MAX_STARS }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`ponk-star ${
                            isInspectedUnlocked && idx < inspectedStars
                              ? 'ponk-star--lit'
                              : ''
                          }`}
                        >
                          ★
                        </span>
                      ))}
                    </span>
                    <span className="ponk-stars-ratio">
                      ★{inspectedStars} / {GACHA_MAX_STARS}
                    </span>
                  </div>

                  {isInspectedUnlocked ? (
                    <div className="ponk-bonus-chips">
                      {inspectedStars > 0 ? (
                        <>
                          <span className="ponk-bonus-chip">HP +{hpBonusPct}%</span>
                          <span className="ponk-bonus-chip">ATK +{atkBonusPct}%</span>
                          <span className="ponk-bonus-chip">SPD +{spdBonusPct}%</span>
                          <span className="ponk-bonus-chip">AREA +{areaBonusPct}%</span>
                        </>
                      ) : (
                        <span className="ponk-bonus-hint">
                          {pick({
                            'zh-TW': '重複召喚可星數突破（最高 ★5：+30% HP/ATK）',
                            en: 'Duplicate summons break stars (max ★5: +30% HP/ATK)',
                            ja: '重複召喚で星突破（最大★5：HP/ATK +30%）',
                          })}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="ponk-bonus-hint">
                      {pick({
                        'zh-TW': '透過免費召喚鑰匙即可解鎖此少女',
                        en: 'Unlock with Free Summon Keys in Gacha',
                        ja: '無料召喚鍵で解放可能',
                      })}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Banner Center: Portrait / Chibi Showcase or Locked Silhouette */}
            <div className="ponk-hero-banner__showcase">
              {isInspectedUpcoming ? (
                <div className="ponk-locked-showcase">
                  <div className="ponk-upcoming-crest" aria-hidden="true">
                    <span>{inspectedUpcoming.icon}</span>
                    <span className="ponk-locked-padlock">🔒</span>
                  </div>
                  <div className="ponk-locked-cta-box">
                    <span className="ponk-locked-msg">
                      {pick({
                        'zh-TW': '全新 AI 少女籌備中・敬請期待！',
                        en: 'Upcoming AI Heroine — Stay Tuned!',
                        ja: '新AIヒロイン鋭意開発中・お楽しみに！',
                      })}
                    </span>
                  </div>
                </div>
              ) : isInspectedUnlocked ? (
                <div className="ponk-portrait-stage">
                  <img
                    className="ponk-portrait-stage__main"
                    src={`${baseUrl}${inspectedChar.sprites.portrait}`}
                    alt={pick(inspectedChar.name)}
                  />
                  <img
                    className="ponk-portrait-stage__chibi"
                    src={`${baseUrl}${inspectedChar.sprites.chibi}`}
                    alt=""
                    aria-hidden="true"
                  />
                </div>
              ) : (
                <div className="ponk-locked-showcase">
                  <div className="ponk-silhouette-wrap">
                    <img
                      className="ponk-silhouette-img"
                      src={`${baseUrl}${inspectedChar.sprites.portrait}`}
                      alt="Locked Heroine Silhouette"
                    />
                    <span className="ponk-locked-padlock" aria-hidden="true">
                      🔒
                    </span>
                  </div>
                  <div className="ponk-locked-cta-box">
                    <span className="ponk-locked-msg">
                      {pick({
                        'zh-TW': '尚未解鎖 — 請前往 AI 娘召喚抽取！',
                        en: 'Locked — Summon in AI Heroine Gacha!',
                        ja: '未解放 — AIヒロイン召喚で仲間にしよう！',
                      })}
                    </span>
                    <button
                      type="button"
                      className="btn-gold ponk-locked-summon-btn"
                      onClick={() => {
                        soundEngine.unlock();
                        soundEngine.playUiClick();
                        onOpenGacha();
                      }}
                    >
                      <GachaKeyIcon size={15} />
                      <span>
                        {pick({
                          'zh-TW': '前往免費召喚',
                          en: 'Go to Free Summon',
                          ja: '無料召喚へ',
                        })}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Banner Right: SVG 6-Axis Radar Stat Chart */}
            <div className="ponk-radar">
              <RadarStatChart
                axes={radarAxes}
                color={
                  isInspectedUpcoming
                    ? inspectedUpcoming.accentColor
                    : inspectedChar.palette.glow
                }
                dimmed={!isInspectedUnlocked}
              />
            </div>
          </div>

          {/* 2. Middle 2-Column Detail Strip: Class Passive + Ultimate (Space) */}
          <div className="ponk-abilities-row">
            <div className="ponk-ability-card">
              <div className="ponk-ability-card__head">
                <span className="ponk-ability-card__eyebrow">
                  ✧ {pick({ 'zh-TW': '專屬被動 (Class Passive)', en: 'Class Passive', ja: '専用パッシブ' })}
                </span>
              </div>
              <div className="ponk-ability-card__title">
                {isInspectedUpcoming
                  ? '???'
                  : isInspectedUnlocked
                    ? pick(inspectedChar.passiveTitle)
                    : '???'}
              </div>
              <p className="ponk-ability-card__desc">
                {isInspectedUpcoming
                  ? pick({
                      'zh-TW': '未來版本實裝後揭曉專屬星界被動技能。',
                      en: 'Exclusive passive ability to be revealed in an upcoming update.',
                      ja: '今後のアップデートで専用パッシブを公開予定。',
                    })
                  : isInspectedUnlocked
                    ? pick(inspectedChar.passiveDesc)
                    : pick({
                        'zh-TW': '解鎖此星界少女後即可檢視完整被動能力並出擊作戰。',
                        en: 'Unlock this heroine via Free Summon to reveal full passive traits.',
                        ja: '召喚で解放すると詳細パッシブと出撃が解禁されます。',
                      })}
              </p>
              {isInspectedUnlocked && (
                <div className="ponk-ability-chips">
                  <span className="ponk-mini-chip">
                    ♥ +{inspectedChar.stats.hpRegen}/s
                  </span>
                  <span className="ponk-mini-chip">
                    🧲 {inspectedChar.stats.pickupRadius}px
                  </span>
                  {inspectedChar.stats.projectileBonus > 0 && (
                    <span className="ponk-mini-chip">
                      ✦ +{inspectedChar.stats.projectileBonus} Proj
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="ponk-ability-card ponk-ability-card--ult">
              <div className="ponk-ability-card__head">
                <span className="ponk-ability-card__eyebrow">
                  ⚡ {pick({ 'zh-TW': '空白鍵必殺技 (Space)', en: 'Ultimate (Space)', ja: '必殺技 (Space)' })}
                </span>
                {isInspectedUnlocked && inspectedChar.ultimate && (
                  <span className="ponk-cd-pill">
                    CD {inspectedChar.ultimate.cooldownSec}s
                  </span>
                )}
              </div>
              <div className="ponk-ability-card__title">
                {isInspectedUnlocked && inspectedChar.ultimate ? (
                  <>
                    <span>{inspectedChar.ultimate.icon}</span>{' '}
                    <span>{pick(inspectedChar.ultimate.name)}</span>
                  </>
                ) : (
                  '???'
                )}
              </div>
              <p className="ponk-ability-card__desc">
                {isInspectedUnlocked && inspectedChar.ultimate
                  ? pick(inspectedChar.ultimate.description)
                  : pick({
                      'zh-TW': '解鎖少女後即可在戰場按下 Space 施放專屬必殺技。',
                      en: 'Unlock this heroine to unleash her signature Spacebar Ultimate.',
                      ja: '解放すると戦闘中に Space キーで専用必殺技を発動可能。',
                    })}
              </p>
            </div>
          </div>

          {/* 3. Starting Weapon Card */}
          <div className="ponk-weapon-card">
            <div className="ponk-weapon-card__icon" aria-hidden="true">
              {isInspectedUpcoming
                ? inspectedUpcoming.icon
                : isInspectedUnlocked
                  ? startWeapon.icon
                  : '?'}
            </div>
            <div className="ponk-weapon-card__body">
              <div className="ponk-weapon-card__head">
                <span className="ponk-weapon-card__label">
                  {pick({ 'zh-TW': '初始專屬武裝', en: 'Starting Weapon', ja: '初期専用武装' })}
                </span>
                <strong className="ponk-weapon-card__name">
                  {isInspectedUpcoming
                    ? pick(inspectedUpcoming.teaseWeapon)
                    : isInspectedUnlocked
                      ? pick(startWeapon.name)
                      : '???'}
                </strong>
                {isInspectedUnlocked && startWeapon.evolvedName && (
                  <span className="ponk-weapon-card__ultra">
                    ★ ULTRA: {pick(startWeapon.evolvedName)}
                  </span>
                )}
              </div>
              <p className="ponk-weapon-card__summary">
                {isInspectedUnlocked
                  ? pick(startWeapon.summary)
                  : pick({
                      'zh-TW': '透過免費召喚鑰匙解鎖後即可攜帶專屬武裝投入戰場。',
                      en: 'Unlock via Free Summon Keys to wield her signature weapon.',
                      ja: '無料召喚鍵で解放すると専用武装を装備して出撃可能。',
                    })}
              </p>
            </div>
            {isInspectedUnlocked && startSynergy && (
              <div className="ponk-weapon-card__synergy">
                <span className="ponk-weapon-card__syn-lbl">
                  {pick({ 'zh-TW': '共鳴秘寶', en: 'Synergy', ja: '共鳴秘宝' })}
                </span>
                <span className="ponk-weapon-card__syn-val">
                  {startSynergy.icon} {pick(startSynergy.name)}
                </span>
              </div>
            )}
          </div>

          {/* 4. Compact Stage Selector Strip (Stage 1-6 + Campaign/Endless Toggle + Run Records) */}
          <div className="ponk-stage-strip">
            <div className="ponk-stage-strip__head">
              <div className="ponk-stage-strip__title">
                ⚔{' '}
                {pick({
                  'zh-TW': '戰場選擇 (Stage 1–6)',
                  en: 'Stage Select (1–6)',
                  ja: 'ステージ選択 (1–6)',
                })}
              </div>

              {/* Campaign / Endless Mode Switch */}
              <div className="ponk-mode-switch" role="radiogroup">
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedMode === 'campaign'}
                  className={`ponk-mode-btn ${
                    selectedMode === 'campaign' ? 'ponk-mode-btn--active' : ''
                  }`}
                  onClick={() => {
                    soundEngine.playUiClick();
                    onSelectStage(selectedStage.id, 'campaign');
                  }}
                >
                  ⚔ {pick(CS.modeCampaign)}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedMode === 'endless'}
                  disabled={!stageEndlessOpen}
                  className={`ponk-mode-btn ponk-mode-btn--endless ${
                    selectedMode === 'endless' ? 'ponk-mode-btn--active' : ''
                  }`}
                  title={
                    stageEndlessOpen
                      ? pick(CS.modeEndlessDesc)
                      : pick(CS.lockReasonEndless)
                  }
                  onClick={() => {
                    if (!stageEndlessOpen) return;
                    soundEngine.playUiClick();
                    onSelectStage(selectedStage.id, 'endless');
                  }}
                >
                  {stageEndlessOpen ? '∞' : '🔒'} {pick(CS.modeEndless)}
                </button>
              </div>
            </div>

            <div className="ponk-stage-pills">
              {stageOrder.map((st) => {
                const open = isCampaignUnlocked(save, st.id);
                const prog = getStageProgress(save, st.id);
                const active = st.id === selectedStage.id;
                const firstKeyOpen = !claimedFirstClearSet.has(st.id);

                return (
                  <button
                    key={st.id}
                    type="button"
                    disabled={!open}
                    className={[
                      'ponk-stage-pill',
                      active ? 'ponk-stage-pill--active' : '',
                      prog.cleared ? 'ponk-stage-pill--cleared' : '',
                      !open ? 'ponk-stage-pill--locked' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => {
                      if (!open) return;
                      soundEngine.playUiClick();
                      const nextMode: RunMode =
                        selectedMode === 'endless' && isEndlessUnlocked(save, st.id)
                          ? 'endless'
                          : 'campaign';
                      onSelectStage(st.id, nextMode);
                    }}
                  >
                    <div className="ponk-stage-pill__top">
                      <span className="ponk-stage-pill__idx">
                        {open ? `S${st.index}` : `🔒 S${st.index}`}
                      </span>
                      {prog.cleared ? (
                        <span className="ponk-stage-pill__check">✓</span>
                      ) : open && firstKeyOpen ? (
                        <span className="ponk-stage-pill__key-tag">
                          +{GACHA_FIRST_CLEAR_KEYS}🔑
                        </span>
                      ) : null}
                    </div>
                    <div className="ponk-stage-pill__name">{pick(st.name)}</div>
                  </button>
                );
              })}
            </div>

            {/* Selected Stage Detail & Run Records */}
            <div className="ponk-stage-records">
              <div className="ponk-stage-records__left">
                <span className="ponk-stage-records__name">
                  {fmt(pick(CS.stageLabel), { n: selectedStage.index })}{' '}
                  {pick(selectedStage.name)}
                </span>
                <span className="ponk-stage-records__stars">
                  {'★'.repeat(Math.min(6, selectedStage.difficultyStars))}
                </span>
                {hasFirstClearKeysAvailable && (
                  <span className="ponk-first-clear-pill">
                    <GachaKeyIcon size={13} />{' '}
                    {pick({
                      'zh-TW': `首通獎勵 +${GACHA_FIRST_CLEAR_KEYS} 鑰匙`,
                      en: `First Clear +${GACHA_FIRST_CLEAR_KEYS} Keys`,
                      ja: `初クリア +${GACHA_FIRST_CLEAR_KEYS} 鍵`,
                    })}
                  </span>
                )}
              </div>

              <div className="ponk-stage-records__right">
                <span>
                  {pick(CS.bestClear)}:{' '}
                  <strong>
                    {stageProgress.bestClearTimeSec > 0
                      ? formatClock(stageProgress.bestClearTimeSec)
                      : '--:--'}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  {pick(CS.bestEndless)}:{' '}
                  <strong>
                    {stageProgress.endlessBestSec > 0
                      ? formatClock(stageProgress.endlessBestSec)
                      : '--:--'}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  {pick({ 'zh-TW': '累計出擊', en: 'Runs', ja: '出撃' })}:{' '}
                  <strong>{save.totalRuns}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* 5. Prominent Bottom Deploy Bar */}
          <div className="ponk-deploy-bar">
            <div className="ponk-deploy-bar__left">
              <button
                type="button"
                className="btn-velvet ponk-quick-btn ponk-quick-btn--coop"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onOpenCoop();
                }}
              >
                🌐 {pick({ 'zh-TW': '多人協作', en: 'Co-op', ja: 'マルチ協力' })}
              </button>
              <button
                type="button"
                className="btn-velvet ponk-quick-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenShop();
                }}
              >
                ⚜ {pick({ 'zh-TW': '軍械商店', en: 'Shop', ja: 'ショップ' })}
              </button>
              <button
                type="button"
                className="btn-velvet ponk-quick-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenTalents();
                }}
              >
                ✧ {pick({ 'zh-TW': '天賦殿堂', en: 'Talents', ja: '天賦' })}
              </button>
            </div>

            <div className="ponk-deploy-bar__right">
              {!isInspectedUnlocked && (
                <span className="ponk-deploy-hint">
                  🔒{' '}
                  {isInspectedUpcoming
                    ? pick({
                        'zh-TW': '此角色尚未實裝',
                        en: 'Heroine coming soon',
                        ja: '未実装キャラクター',
                      })
                    : pick({
                        'zh-TW': '請先透過召喚解鎖或選擇已擁有少女',
                        en: 'Summon to unlock or pick an owned heroine',
                        ja: '召喚で解放するか所持キャラを選択',
                      })}
                </span>
              )}

              <button
                type="button"
                className={`btn-gold ponk-deploy-btn ${
                  selectedMode === 'endless' ? 'launch-btn--endless' : ''
                }`}
                disabled={!canDeploy}
                onClick={() => {
                  if (!canDeploy) return;
                  soundEngine.unlock();
                  soundEngine.playUiClick();
                  onLaunch();
                }}
              >
                <span>
                  {!canDeploy ? '🔒' : selectedMode === 'endless' ? '∞' : '⚔'}
                </span>
                <span>
                  {!canDeploy
                    ? pick({ 'zh-TW': '無法出擊', en: 'Locked', ja: '出撃不可' })
                    : selectedMode === 'endless'
                      ? pick({ 'zh-TW': '無限出擊！', en: 'Deploy Endless!', ja: '無限出撃！' })
                      : pick({ 'zh-TW': '出擊！(Deploy)', en: 'Deploy!', ja: '出撃！(Deploy)' })}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* ================= RIGHT COLUMN: ROSTER COLLECTION WALL ================= */}
        <aside className="ponk-roster-wall" aria-label="Roster Collection Wall">
          {/* Filter Tabs */}
          <div className="ponk-filter-tabs" role="tablist">
            {(
              [
                {
                  id: 'all',
                  label: { 'zh-TW': '全部', en: 'All', ja: 'すべて' },
                  count: totalRosterSlots,
                },
                {
                  id: 'owned',
                  label: { 'zh-TW': '已擁有', en: 'Owned', ja: '所持' },
                  count: unlockedPlayableCount,
                },
                {
                  id: 'locked',
                  label: { 'zh-TW': '未解鎖', en: 'Locked', ja: '未解放' },
                  count: totalRosterSlots - unlockedPlayableCount,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                className={`ponk-filter-tab ${
                  filter === tab.id ? 'ponk-filter-tab--active' : ''
                }`}
                onClick={() => {
                  soundEngine.playUiClick();
                  setFilter(tab.id);
                }}
              >
                <span>{pick(tab.label)}</span>
                <span className="ponk-filter-tab__cnt">{tab.count}</span>
              </button>
            ))}
          </div>

          {/* Responsive Roster Card Grid */}
          <div className="ponk-roster-grid">
            {filteredPlayable.map((char) => {
              const owned = unlockedSet.has(char.id);
              const stars = owned ? getCharacterStars(save, char.id) : 0;
              const isSelected =
                !isInspectedUpcoming && inspectedChar.id === char.id;

              return (
                <button
                  key={char.id}
                  type="button"
                  className={[
                    'ponk-card',
                    owned ? 'ponk-card--owned' : 'ponk-card--locked',
                    isSelected ? 'ponk-card--selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={
                    {
                      '--card-glow': owned ? char.palette.glow : '#64748b',
                      '--card-primary': owned ? char.palette.primary : '#1e293b',
                    } as React.CSSProperties
                  }
                  onClick={() => handleClickPlayable(char)}
                >
                  <div className="ponk-card__art">
                    <img
                      src={`${baseUrl}${char.sprites.portrait}`}
                      alt={owned ? pick(char.name) : '???'}
                      className={owned ? 'ponk-card__img' : 'ponk-card__silhouette'}
                    />
                    {!owned && (
                      <span className="ponk-card__padlock" aria-hidden="true">
                        🔒
                      </span>
                    )}
                    {owned && (
                      <span className="ponk-card__stars" aria-label={`★${stars}`}>
                        ★{stars}
                      </span>
                    )}
                  </div>
                  <div className="ponk-card__name">
                    {owned ? pick(char.name) : '???'}
                  </div>
                </button>
              );
            })}

            {showUpcoming &&
              UPCOMING_HEROINE_SILHOUETTES.map((teaser) => {
                const isSelected = inspectedUpcoming?.id === teaser.id;
                return (
                  <button
                    key={teaser.id}
                    type="button"
                    className={`ponk-card ponk-card--upcoming ${
                      isSelected ? 'ponk-card--selected' : ''
                    }`}
                    style={
                      {
                        '--card-glow': teaser.accentColor,
                        '--card-primary': '#0f172a',
                      } as React.CSSProperties
                    }
                    onClick={() => handleClickUpcoming(teaser)}
                  >
                    <div className="ponk-card__art ponk-card__art--upcoming">
                      <span className="ponk-card__mystery-icon" aria-hidden="true">
                        {teaser.icon}
                      </span>
                      <span className="ponk-card__padlock" aria-hidden="true">
                        🔒
                      </span>
                      <span className="ponk-card__soon-tag">SOON</span>
                    </div>
                    <div className="ponk-card__name">??? (SOON)</div>
                  </button>
                );
              })}
          </div>

          {/* Bottom Collection Progress Bar + Go to Summon CTA */}
          <div className="ponk-roster-footer">
            <div className="ponk-progress-head">
              <span>
                {pick({
                  'zh-TW': '星界收集進度',
                  en: 'COLLECTION PROGRESS',
                  ja: 'コレクション進度',
                })}
              </span>
              <strong>
                {unlockedPlayableCount} / {playableSorted.length} ({ownedPct}%)
              </strong>
            </div>
            <div className="ponk-progress-track" aria-hidden="true">
              <div
                className="ponk-progress-fill"
                style={{ width: `${ownedPct}%` }}
              />
            </div>

            <button
              type="button"
              className="btn-gold ponk-roster-summon-btn"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onOpenGacha();
              }}
            >
              <GachaKeyIcon size={16} />
              <span>
                {pick({
                  'zh-TW': `前往免費召喚 (${keys} 🔑)`,
                  en: `Free Summon (${keys} Keys)`,
                  ja: `無料召喚へ (${keys} 鍵)`,
                })}
              </span>
              {hasClaimableDaily && <span className="quest-red-dot" aria-hidden="true" />}
            </button>
          </div>
        </aside>
      </div>
    </section>
  );
};
