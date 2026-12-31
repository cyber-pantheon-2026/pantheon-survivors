import React, { memo, useEffect, useRef, useState } from 'react';
import type {
  BgmTrackInfo,
  BossHudInfo,
  BossWarningInfo,
  CharacterDef,
  CoopHudState,
  DamageOriginInfo,
  EventHudInfo,
  GameSpeedMultiplier,
  HudSnapshot,
  LocalizedText,
  PerfStats,
  RunPhase,
} from '../../types/game';
import { CAMPAIGN_DURATION_SEC, BOSS_INTERVAL_SEC, GAME_SPEED_TIERS } from '../../types/game';
import {
  EVOLUTION_LEVEL_STAGE_1,
  EVOLUTION_LEVEL_STAGE_2,
  getEvolutionTalentById,
} from '../../data/evolutions';
import { PASSIVES, WEAPONS } from '../../data/weapons';
import { useI18n } from '../../i18n/I18nContext';
import { CS, fmt, formatClock } from '../../i18n/campaignStrings';
import { bgmEngine } from '../../systems/bgmEngine';
import { soundEngine } from '../../systems/soundEngine';
import { useHudSelector, type HudStore } from './hudStore';

const MAX_SLOTS = 6;

function pct(v: number, max: number): number {
  if (!(max > 0)) return 0;
  return Math.max(0, Math.min(1, v / max));
}

function getPhase(h: HudSnapshot): RunPhase {
  return h.runPhase ?? h.timer?.phase ?? (h.isEndless ? 'endless' : 'countdown');
}

function getDisplaySec(h: HudSnapshot): number {
  if (typeof h.timerSec === 'number') return h.timerSec;
  if (h.timer) return h.timer.displaySec;
  const phase = getPhase(h);
  if (phase === 'countdown') {
    const dur = h.stageDurationSec > 0 ? h.stageDurationSec : CAMPAIGN_DURATION_SEC;
    return Math.max(0, dur - h.elapsedSec);
  }
  return h.elapsedSec;
}

/* ------------------------------------------------------------------------ */
/* Vitals + slots                                                           */
/* ------------------------------------------------------------------------ */

const HudVitals = memo(function HudVitals({
  store,
  character,
}: {
  store: HudStore;
  character: CharacterDef;
}) {
  const { pick } = useI18n();
  const hp = useHudSelector(store, (s) => Math.max(0, Math.ceil(s.hp)));
  const maxHp = useHudSelector(store, (s) => Math.ceil(s.maxHp));
  const revives = useHudSelector(store, (s) => s.revivesLeft);
  const baseUrl = import.meta.env.BASE_URL;
  const ratio = pct(hp, maxHp);
  return (
    <div className="hud-vitals">
      <div className="hud-avatar">
        <img src={`${baseUrl}${character.sprites.chibi}`} alt={pick(character.name)} />
      </div>
      <div className="hud-hp-col">
        <div className="hud-hp-head">
          <span className="hud-hp-text">
            {hp} / {maxHp}
          </span>
          {revives > 0 && (
            <span
              className="hud-revives"
              title={pick({ 'zh-TW': '剩餘復活次數', en: 'Revives Left', ja: '残り復活回数' })}
            >
              {'✦'.repeat(Math.min(revives, 5))}
            </span>
          )}
        </div>
        <div className={`hud-hp-track ${ratio < 0.3 ? 'hud-hp-track--low' : ''}`}>
          <div className="hud-hp-fill hud-scale-fill" style={{ transform: `scaleX(${ratio})` }} />
        </div>
      </div>
    </div>
  );
});

const BUFF_LABELS: Record<string, LocalizedText> = {
  frenzy: { 'zh-TW': '狂熱加速', en: 'Frenzy', ja: '狂乱加速' },
  buff_frenzy: { 'zh-TW': '狂熱加速', en: 'Frenzy', ja: '狂乱加速' },
  aegis: { 'zh-TW': '聖鏡護盾', en: 'Aegis', ja: '聖鏡シールド' },
  shield: { 'zh-TW': '聖鏡護盾', en: 'Aegis', ja: '聖鏡シールド' },
  aegis_shield: { 'zh-TW': '聖鏡護盾', en: 'Aegis', ja: '聖鏡シールド' },
  magnet: { 'zh-TW': '磁場增幅', en: 'Magnet', ja: '磁力展開' },
  blood_oath: { 'zh-TW': '血誓試煉', en: 'Blood Oath', ja: '血の誓い' },
  overdrive: { 'zh-TW': '星光超頻', en: 'Overdrive', ja: '星光オーバードライブ' },
  starlight_overdrive: { 'zh-TW': '星光超頻', en: 'Overdrive', ja: '星光オーバードライブ' },
};

const HudBuffs = memo(function HudBuffs({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const sig = useHudSelector(store, (s) => {
    const list = s.activeBuffs;
    if (!list || list.length === 0) return '';
    return list
      .map((b) => `${b.id}:${b.icon}:${Math.ceil(b.remainingSec)}:${b.color}`)
      .join('|');
  });
  if (!sig) return null;
  const buffs = store.getSnapshot().activeBuffs ?? [];
  if (buffs.length === 0) return null;

  return (
    <div
      className="hud-buffs-row"
      aria-label={pick({ 'zh-TW': '作用中增益', en: 'Active Buffs', ja: '発動中バフ' })}
    >
      {buffs.map((buff) => {
        const labelDef = BUFF_LABELS[buff.id];
        const secs = Math.ceil(buff.remainingSec);
        return (
          <div
            key={buff.id}
            className="hud-buff-chip"
            style={{ '--buff-color': buff.color } as React.CSSProperties}
          >
            <span className="hud-buff-chip__icon" aria-hidden="true">
              {buff.icon}
            </span>
            {labelDef && <span>{pick(labelDef)}</span>}
            {secs > 0 && <span className="hud-buff-chip__time">{secs}s</span>}
          </div>
        );
      })}
    </div>
  );
});

const HudCoopStrip = memo(function HudCoopStrip({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const sig = useHudSelector(store, (s) => {
    const c = s.coop;
    if (!c) return '';
    const matesSig = c.mates
      .map((m) => `${m.socketId}:${Math.round((m.hp / Math.max(1, m.maxHp)) * 20)}:${m.downed ? 1 : 0}:${m.connected ? 1 : 0}`)
      .join(',');
    return `${c.roomCode}|${c.connected ? 1 : 0}|${Math.round(c.pingMs / 10)}|${matesSig}`;
  });
  if (!sig) return null;
  const coop = store.getSnapshot().coop as CoopHudState | null;
  if (!coop) return null;

  const onlineMates = coop.mates.filter((m) => m.connected);

  return (
    <div
      className="hud-coop-strip"
      aria-label={pick({ 'zh-TW': '協作小隊狀態', en: 'Co-op Squad Status', ja: '協力小隊ステータス' })}
    >
      <div className="hud-coop-strip__head">
        <span
          className={`hud-coop-strip__dot ${coop.connected ? 'hud-coop-strip__dot--on' : ''}`}
          aria-hidden="true"
        />
        <span className="hud-coop-strip__code">{coop.roomCode}</span>
        <span className="hud-coop-strip__count">
          {onlineMates.length + 1}P
        </span>
        {coop.pingMs > 0 && (
          <span className="hud-coop-strip__ping">{coop.pingMs}ms</span>
        )}
      </div>

      {onlineMates.length > 0 && (
        <div className="hud-coop-strip__mates">
          {onlineMates.map((m) => {
            const ratio = pct(m.hp, m.maxHp);
            return (
              <div
                key={m.socketId}
                className={`hud-coop-mate ${m.downed ? 'hud-coop-mate--down' : ''}`}
                title={`${m.name} (${m.hp}/${m.maxHp})`}
              >
                <div className="hud-coop-mate__top">
                  <span className="hud-coop-mate__name">
                    {m.downed ? '✚ ' : ''}
                    {m.name}
                  </span>
                </div>
                <div className="hud-coop-mate__track">
                  <div
                    className="hud-coop-mate__fill hud-scale-fill"
                    style={{ transform: `scaleX(${ratio})` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});

const HudCoopDownedBanner = memo(function HudCoopDownedBanner({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const sig = useHudSelector(store, (s) => {
    const c = s.coop;
    if (!c || !c.localDowned) return '';
    return `${c.localDownedRemainSec}|${Math.round(c.localReviveProgress * 40)}`;
  });
  if (!sig) return null;
  const coop = store.getSnapshot().coop as CoopHudState | null;
  if (!coop || !coop.localDowned) return null;

  return (
    <div className="hud-coop-downed" role="status" aria-live="polite">
      <div className="hud-coop-downed__head">
        <span className="hud-coop-downed__icon" aria-hidden="true">
          ✚
        </span>
        <strong className="hud-coop-downed__title">
          {pick({
            'zh-TW': `已倒下・${coop.localDownedRemainSec} 秒後自動復甦`,
            en: `DOWNED · Auto-revive in ${coop.localDownedRemainSec}s`,
            ja: `ダウン中・あと ${coop.localDownedRemainSec} 秒で自動復帰`,
          })}
        </strong>
      </div>
      <div className="hud-coop-downed__sub">
        {pick({
          'zh-TW': '隊友靠近光環範圍內即可極速救援',
          en: 'An ally stepping inside your ring revives you rapidly',
          ja: '仲間がリング内に入ると高速蘇生されます',
        })}
      </div>
      {coop.localReviveProgress > 0.01 && (
        <div className="hud-coop-downed__bar">
          <div
            className="hud-coop-downed__fill hud-scale-fill"
            style={{ transform: `scaleX(${Math.min(1, coop.localReviveProgress)})` }}
          />
        </div>
      )}
    </div>
  );
});

const LockGuardIcon = () => (
  <svg
    className="hud-slot__lock-icon"
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    {/* Subtle guard shield silhouette behind padlock */}
    <path
      d="M12 2.2L4.2 5.4v5.3c0 5.1 3.3 9.7 7.8 11.1 4.5-1.4 7.8-6 7.8-11.1V5.4L12 2.2z"
      fill="rgba(15, 18, 30, 0.72)"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeOpacity="0.55"
    />
    {/* Padlock shackle */}
    <path
      d="M9.2 10.6V8.6a2.8 2.8 0 0 1 5.6 0v2"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    {/* Padlock body */}
    <rect
      x="7.6"
      y="10.6"
      width="8.8"
      height="6.4"
      rx="1.5"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    {/* Keyhole */}
    <circle cx="12" cy="13.6" r="1.15" fill="currentColor" />
  </svg>
);

const HudSlots = memo(function HudSlots({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  // Weapons/passives change rarely: key the subscription on a cheap signature string.
  const sig = useHudSelector(
    store,
    (s) =>
      `${s.weaponSlots ?? MAX_SLOTS}|${s.passiveSlots ?? MAX_SLOTS}|${s.evolutionStage ?? 0}|` +
      s.weapons.map((w) => `${w.id}:${w.level}:${w.isUltra ? 1 : 0}`).join(',') +
      '|' +
      s.passives.map((p) => `${p.id}:${p.level}`).join(',') +
      '|' +
      (s.evolutionTalents ?? []).map((t) => `${t.tier}:${t.id}`).join(','),
  );
  const snap = store.getSnapshot();
  void sig;
  const wSlots = Math.min(MAX_SLOTS, snap.weaponSlots ?? MAX_SLOTS);
  const pSlots = Math.min(MAX_SLOTS, snap.passiveSlots ?? MAX_SLOTS);
  const lockedLabel = pick({
    'zh-TW': '尚未解鎖（開啟寶箱解鎖欄位）',
    en: 'Locked Slot (Open chests to unlock)',
    ja: '未解放スロット（宝箱で解放）',
  });
  return (
    <div className="hud-slots-group">
      <div className="hud-slots-row" aria-label={pick(CS.ariaWeapons)}>
        {Array.from({ length: MAX_SLOTS }).map((_, idx) => {
          const slot = snap.weapons[idx];
          if (!slot) {
            const isLocked = idx >= wSlots;
            return (
              <div
                key={`w-empty-${idx}`}
                className={`hud-slot hud-slot--empty ${isLocked ? 'hud-slot--locked' : ''}`}
                aria-disabled={isLocked ? 'true' : undefined}
                aria-label={isLocked ? lockedLabel : undefined}
                title={isLocked ? lockedLabel : undefined}
                data-locked={isLocked ? 'true' : undefined}
              >
                {isLocked && <LockGuardIcon />}
              </div>
            );
          }
          const def = WEAPONS[slot.id];
          const isUltra = Boolean(slot.isUltra);
          const weaponName = def
            ? pick(isUltra && def.evolvedName ? def.evolvedName : def.name)
            : slot.id;
          return (
            <div
              key={slot.id}
              className={`hud-slot ${isUltra ? 'hud-slot--ultra' : ''}`}
              style={{ borderColor: isUltra ? '#f6e3ad' : def?.color }}
              title={isUltra ? `★ ULTRA · ${weaponName}` : `${weaponName} Lv ${slot.level}`}
            >
              <span>{def?.icon ?? '✦'}</span>
              <span className={`hud-slot__lv ${isUltra ? 'hud-slot__lv--ultra' : ''}`}>
                {isUltra ? '★' : slot.level}
              </span>
            </div>
          );
        })}
      </div>
      <div className="hud-slots-row" aria-label={pick(CS.ariaPassives)}>
        {Array.from({ length: MAX_SLOTS }).map((_, idx) => {
          const slot = snap.passives[idx];
          if (!slot) {
            const isLocked = idx >= pSlots;
            return (
              <div
                key={`p-empty-${idx}`}
                className={`hud-slot hud-slot--passive hud-slot--empty ${
                  isLocked ? 'hud-slot--locked' : ''
                }`}
                aria-disabled={isLocked ? 'true' : undefined}
                aria-label={isLocked ? lockedLabel : undefined}
                title={isLocked ? lockedLabel : undefined}
                data-locked={isLocked ? 'true' : undefined}
              >
                {isLocked && <LockGuardIcon />}
              </div>
            );
          }
          const def = PASSIVES[slot.id];
          return (
            <div
              key={slot.id}
              className="hud-slot hud-slot--passive"
              style={{ borderColor: def?.color }}
              title={def ? `${pick(def.name)} Lv ${slot.level}` : slot.id}
            >
              <span>{def?.icon ?? '✧'}</span>
              <span className="hud-slot__lv">{slot.level}</span>
            </div>
          );
        })}
      </div>

      {/* 2 Evolution Talent Slots directly beneath Passive Skill Slots (Lv.20 & Lv.40) */}
      <div
        className="hud-slots-row hud-slots-row--evolution"
        aria-label={pick({
          'zh-TW': '角色進化天賦欄位',
          en: 'Hero Evolution Talent Slots',
          ja: 'キャラクター進化天賦スロット',
        })}
      >
        {([1, 2] as const).map((tier) => {
          const active = (snap.evolutionTalents ?? []).find((t) => t.tier === tier);
          const def = active ? getEvolutionTalentById(active.id) : undefined;
          const reqLv = tier === 1 ? EVOLUTION_LEVEL_STAGE_1 : EVOLUTION_LEVEL_STAGE_2;
          if (!def) {
            return (
              <div
                key={`evo-empty-${tier}`}
                className="hud-slot hud-slot--evolution hud-slot--empty hud-slot--locked"
                data-evo-slot={tier}
                data-locked="true"
                title={pick({
                  'zh-TW': `Lv.${reqLv} 進化天賦欄位（達到 Lv.${reqLv} 解鎖）`,
                  en: `Lv.${reqLv} Evolution Talent Slot (Unlocks at Lv.${reqLv})`,
                  ja: `Lv.${reqLv} 進化天賦スロット（Lv.${reqLv}で解放）`,
                })}
              >
                <span className="hud-slot__evo-lock">E{tier}</span>
                <span className="hud-slot__lv hud-slot__lv--evo-lock">{reqLv}</span>
              </div>
            );
          }
          return (
            <div
              key={def.id}
              className={`hud-slot hud-slot--evolution hud-slot--evolution-active hud-slot--evo-tier${tier}`}
              data-evo-slot={tier}
              style={{ borderColor: def.color }}
              title={`${pick(def.name)} — ${pick(def.passiveChange)}`}
            >
              <span>{def.icon}</span>
              <span className="hud-slot__lv hud-slot__lv--evo">E{tier}</span>
            </div>
          );
        })}
        <div className="hud-mobile-metrics-inline" data-testid="hud-mobile-metrics-inline">
          <HudMetrics store={store} />
        </div>
      </div>
    </div>
  );
});

const HudXp = memo(function HudXp({ store }: { store: HudStore }) {
  const level = useHudSelector(store, (s) => s.level);
  const ratio = useHudSelector(store, (s) => Math.round(pct(s.xp, s.xpToNext) * 200) / 200);
  return (
    <div className="hud-xp-wrap">
      <div className="hud-xp-fill hud-scale-fill" style={{ transform: `scaleX(${ratio})` }} />
      <div key={level} className="hud-level-pill hud-level-pill--pop">
        LV {level}
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------------ */
/* Big stylised campaign clock                                              */
/* ------------------------------------------------------------------------ */

const BOSS_MARKS = [1, 2, 3, 4, 5].map((i) => i * BOSS_INTERVAL_SEC);

const CampaignClock = memo(function CampaignClock({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const phase = useHudSelector(store, getPhase);
  const display = useHudSelector(store, (s) => Math.floor(getDisplaySec(s)));
  const elapsedBucket = useHudSelector(store, (s) => Math.floor(s.elapsedSec / 5));
  const nextBossAt = useHudSelector(store, (s) => s.timer?.nextBossAtSec ?? null);
  const elapsed = store.getSnapshot().elapsedSec;
  void elapsedBucket;

  const critical = phase === 'countdown' && display <= 10;
  const label =
    phase === 'final'
      ? pick(CS.timerFinal)
      : phase === 'endless'
        ? pick(CS.timerEndless)
        : pick(CS.timerCampaign);
  const text = phase === 'final' ? `+${formatClock(display)}` : formatClock(display);
  const nextIn =
    phase === 'endless' && nextBossAt !== null ? Math.max(0, Math.ceil(nextBossAt - elapsed)) : null;

  const baseUrl = import.meta.env.BASE_URL;
  return (
    <div
      className={`hud-clock hud-clock--ornate hud-clock--${phase} ${critical ? 'hud-clock--critical' : ''}`}
      data-testid="hud-ornate-clock"
    >
      <img
        className="hud-clock__frame-img"
        src={`${baseUrl}assets/ui/boss_timer_frame.png`}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <svg
        className="hud-clock__mobile-ornament"
        viewBox="0 0 38 70"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mobClockGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff3c4" />
            <stop offset="50%" stopColor="#e6bd68" />
            <stop offset="100%" stopColor="#a7782c" />
          </linearGradient>
        </defs>
        {/* Left gilded feather wing silhouette */}
        <path
          d="M22 16 C12 12 4 6 2 4 C4 14 9 20 17 24 C10 22 5 18 3 16 C6 25 11 30 19 33 C12 33 7 31 5 29 C8 37 14 41 22 42 C15 44 10 44 8 43 C12 50 18 52 24 51"
          stroke="url(#mobClockGold)"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="rgba(230, 189, 104, 0.22)"
        />
        {/* Four-point celestial star crest */}
        <path
          d="M26 35 L29.2 28.5 L32.4 35 L29.2 41.5 Z"
          fill="#c4b5fd"
          stroke="url(#mobClockGold)"
          strokeWidth="1.1"
        />
        <circle cx="29.2" cy="35" r="1.4" fill="#fffbeb" />
      </svg>
      <div className="hud-clock__inner">
        <span className="hud-clock__label">{label}</span>
        {/* key on phase so the flip animation replays on countdown → count-up */}
        <span key={phase} className="hud-clock__digits" aria-live="off">
          {text}
        </span>
      </div>
      {phase === 'countdown' && (
        <div className="hud-clock__track hud-clock__track--ornate" aria-hidden="true">
          <div
            className="hud-clock__track-fill hud-scale-fill"
            style={{ transform: `scaleX(${pct(elapsed, CAMPAIGN_DURATION_SEC)})` }}
          />
          {BOSS_MARKS.map((t) => (
            <span
              key={t}
              className={`hud-clock__pip ${elapsed >= t ? 'hud-clock__pip--done' : ''}`}
              style={{ left: `${(t / CAMPAIGN_DURATION_SEC) * 100}%` }}
            />
          ))}
          <span className="hud-clock__pip hud-clock__pip--final" style={{ left: '100%' }} />
        </div>
      )}
      {nextIn !== null && (
        <span className="hud-clock__sub hud-clock__sub--ornate">
          {fmt(pick(CS.nextBoss), { t: formatClock(nextIn) })}
        </span>
      )}
    </div>
  );
});

/** Full-screen dramatic flash when the timer flips to the final-boss count-up. */
const PhaseFlipOverlay = memo(function PhaseFlipOverlay({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const phase = useHudSelector(store, getPhase);
  const prev = useRef<RunPhase>(phase);
  const [flipKey, setFlipKey] = useState(0);
  useEffect(() => {
    if (prev.current === 'countdown' && phase === 'final') {
      setFlipKey((k) => k + 1);
      const t = window.setTimeout(() => setFlipKey(0), 3200);
      prev.current = phase;
      return () => window.clearTimeout(t);
    }
    prev.current = phase;
    return undefined;
  }, [phase]);
  if (!flipKey) return null;
  return (
    <div key={flipKey} className="hud-phase-flip" aria-hidden="true">
      <div className="hud-phase-flip__flash" />
      <div className="hud-phase-flip__band">
        <span className="hud-phase-flip__time">00:00</span>
        <span className="hud-phase-flip__title">{pick(CS.warningFinal)}</span>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------------ */
/* Bosses                                                                   */
/* ------------------------------------------------------------------------ */

function formatCompactBossHp(value: number): string {
  const n = Math.max(0, Math.round(value));
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${m >= 100 ? m.toFixed(0) : m >= 10 ? m.toFixed(1) : m.toFixed(2)}M`;
  }
  if (n >= 10_000) {
    const k = n / 1_000;
    return `${k >= 100 ? k.toFixed(0) : k.toFixed(1)}K`;
  }
  return n.toLocaleString();
}

const BossBar = memo(function BossBar({ boss }: { boss: BossHudInfo }) {
  const { pick } = useI18n();
  const ratio = pct(boss.hp, boss.maxHp);
  const isFinal = boss.kind === 'final';
  return (
    <div
      className={`boss-bar ${isFinal ? 'boss-bar--final' : 'boss-bar--mid'} ${
        boss.enraged ? 'boss-bar--enraged' : ''
      }`}
    >
      <div className="boss-bar__head">
        <span className="boss-bar__tag">{pick(isFinal ? CS.finalBoss : CS.midBoss)}</span>
        <span className="boss-bar__name">{pick(boss.name)}</span>
        <span className="boss-bar__title">{pick(boss.title)}</span>
        {boss.enraged && <span className="boss-bar__enraged">{pick(CS.enraged)}</span>}
      </div>
      <div className="boss-bar__track">
        <div className="boss-bar__chip hud-scale-fill" style={{ transform: `scaleX(${ratio})` }} />
        <div className="boss-bar__fill hud-scale-fill" style={{ transform: `scaleX(${ratio})` }} />
        {boss.phaseCount > 1 &&
          Array.from({ length: boss.phaseCount - 1 }).map((_, i) => (
            <span
              key={i}
              className="boss-bar__notch"
              style={{ left: `${((boss.phaseCount - 1 - i) / boss.phaseCount) * 100}%` }}
            />
          ))}
        <span className="boss-bar__hp">
          {formatCompactBossHp(boss.hp)} / {formatCompactBossHp(boss.maxHp)} ({Math.round(ratio * 100)}%)
        </span>
      </div>
      {boss.phaseCount > 1 && (
        <div className="boss-bar__phase">
          <span key={boss.phase} className="boss-bar__phase-text">
            {fmt(pick(CS.phase), { p: boss.phase, n: boss.phaseCount })}
            {boss.phaseName ? ` · ${pick(boss.phaseName)}` : ''}
          </span>
          <span className="boss-bar__pips">
            {Array.from({ length: boss.phaseCount }).map((_, i) => (
              <span
                key={i}
                className={`boss-bar__pip ${i < boss.phase ? 'boss-bar__pip--on' : ''}`}
              />
            ))}
          </span>
        </div>
      )}
    </div>
  );
});

function bossSignature(s: HudSnapshot): string {
  const list = s.bosses;
  if (list && list.length) {
    let out = '';
    for (const b of list) {
      out += `${b.uid}:${Math.ceil(pct(b.hp, b.maxHp) * 400)}:${b.phase}:${b.enraged ? 1 : 0};`;
    }
    return out;
  }
  return s.boss ? `legacy:${Math.ceil(pct(s.boss.hp, s.boss.maxHp) * 400)}` : '';
}

const BossBars = memo(function BossBars({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const sig = useHudSelector(store, bossSignature);
  void sig;
  const snap = store.getSnapshot();
  const bosses: BossHudInfo[] =
    snap.bosses && snap.bosses.length
      ? [...snap.bosses].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'final' ? -1 : 1))
      : snap.boss
        ? [
            {
              uid: -1,
              bossId: 'legacy',
              name: snap.boss.name,
              title: snap.boss.name,
              kind: 'mid',
              hp: snap.boss.hp,
              maxHp: snap.boss.maxHp,
              phase: 1,
              phaseCount: 1,
              enraged: false,
            },
          ]
        : [];

  // "Defeated" stamp when a boss disappears from the list.
  const prevRef = useRef<Map<number, BossHudInfo>>(new Map());
  const [defeated, setDefeated] = useState<{ key: number; name: LocalizedText; final: boolean } | null>(
    null,
  );
  useEffect(() => {
    const prev = prevRef.current;
    const next = new Map<number, BossHudInfo>();
    for (const b of bosses) next.set(b.uid, b);
    for (const [uid, b] of prev) {
      if (!next.has(uid) && pct(b.hp, b.maxHp) < 0.25) {
        setDefeated({ key: Date.now(), name: b.name, final: b.kind === 'final' });
      }
    }
    prevRef.current = next;
  });
  useEffect(() => {
    if (!defeated) return undefined;
    const t = window.setTimeout(() => setDefeated(null), 2600);
    return () => window.clearTimeout(t);
  }, [defeated]);

  return (
    <>
      {bosses.length > 0 && (
        <div className="boss-bars">
          {bosses.slice(0, 3).map((b) => (
            <BossBar key={b.uid} boss={b} />
          ))}
        </div>
      )}
      {defeated && (
        <div
          key={defeated.key}
          className={`boss-defeated ${defeated.final ? 'boss-defeated--final' : ''}`}
          aria-hidden="true"
        >
          <span className="boss-defeated__stamp">
            {pick({ 'zh-TW': '討伐成功', en: 'DEFEATED', ja: '討伐完了' })}
          </span>
          <span className="boss-defeated__name">{pick(defeated.name)}</span>
        </div>
      )}
    </>
  );
});

/* ------------------------------------------------------------------------ */
/* Boss incoming warning                                                    */
/* ------------------------------------------------------------------------ */

function warningSignature(s: HudSnapshot): string {
  const w = s.bossWarning;
  return w ? `${w.bossId}|${w.kind}|${Math.ceil(w.inSec)}` : '';
}

const BossWarning = memo(function BossWarning({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const sig = useHudSelector(store, warningSignature);
  if (!sig) return null;
  const w = store.getSnapshot().bossWarning as BossWarningInfo;
  const isFinal = w.kind === 'final';
  const secs = Math.ceil(w.inSec);
  return (
    <div
      key={w.bossId}
      className={`boss-warning ${isFinal ? 'boss-warning--final' : ''}`}
      role="status"
    >
      <div className="boss-warning__vignette" aria-hidden="true" />
      <div className="boss-warning__band">
        <span className="boss-warning__stripes" aria-hidden="true" />
        <span className="boss-warning__icon">⚠</span>
        <div className="boss-warning__text">
          <span className="boss-warning__headline">
            {pick(isFinal ? CS.warningFinal : CS.warningIncoming)}
          </span>
          <span className="boss-warning__name">
            {pick(w.name)} <em>{pick(w.title)}</em>
          </span>
        </div>
        {secs > 0 && (
          <span key={secs} className="boss-warning__count">
            {fmt(pick(CS.warningIn), { s: secs })}
          </span>
        )}
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------------ */
/* Event banners                                                            */
/* ------------------------------------------------------------------------ */

function eventSignature(s: HudSnapshot): string {
  const list = s.events && s.events.length ? s.events : s.event ? [s.event] : [];
  let out = '';
  for (const e of list) {
    out += `${e.seq}:${e.remainingSec !== undefined ? Math.ceil(e.remainingSec) : '-'}:${
      e.progress !== undefined ? Math.round(e.progress * 50) : '-'
    };`;
  }
  return out;
}

const EventChip = memo(function EventChip({ ev }: { ev: EventHudInfo }) {
  const { pick } = useI18n();
  return (
    <div
      className="event-banner"
      style={{ '--event-color': ev.color } as React.CSSProperties}
    >
      <span className="event-banner__burst" aria-hidden="true" />
      <span className="event-banner__icon">{ev.icon}</span>
      <div className="event-banner__body">
        <span className="event-banner__label">{pick(CS.eventLabel)}</span>
        <span className="event-banner__title">{pick(ev.title)}</span>
        <span className="event-banner__desc">{pick(ev.desc)}</span>
        {(ev.progress !== undefined || ev.remainingSec !== undefined) && (
          <div className="event-banner__meter">
            {ev.progress !== undefined && (
              <div
                className="event-banner__meter-fill hud-scale-fill"
                style={{ transform: `scaleX(${Math.max(0, Math.min(1, ev.progress))})` }}
              />
            )}
            {ev.remainingSec !== undefined && (
              <span className="event-banner__time">
                {fmt(pick(CS.eventRemaining), { s: Math.max(0, Math.ceil(ev.remainingSec)) })}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

const EventBanners = memo(function EventBanners({ store }: { store: HudStore }) {
  const sig = useHudSelector(store, eventSignature);
  void sig;
  const snap = store.getSnapshot();
  const list = snap.events && snap.events.length ? snap.events : snap.event ? [snap.event] : [];
  if (list.length === 0) return null;
  return (
    <div className="event-stack">
      {list.slice(0, 3).map((ev) => (
        <EventChip key={ev.seq} ev={ev} />
      ))}
    </div>
  );
});

/** Short engine banners (chest opened, stress mode, …). */
const HudBanner = memo(function HudBanner({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const banner = useHudSelector(store, (s) => s.bannerText);
  if (!banner) return null;
  const text = pick(banner);
  return (
    <div key={text} className="hud-banner hud-banner--pop">
      {text}
    </div>
  );
});

/* ------------------------------------------------------------------------ */
/* Right side metrics + perf overlay                                        */
/* ------------------------------------------------------------------------ */

const HudMetrics = memo(function HudMetrics({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const kills = useHudSelector(store, (s) => s.kills);
  const gold = useHudSelector(store, (s) => s.gold);
  return (
    <>
      <div className="hud-metric-pill" title={pick({ 'zh-TW': '擊破數', en: 'Kills', ja: '撃破数' })}>
        <span>☠</span>
        <span>{kills.toLocaleString()}</span>
      </div>
      <div
        className="hud-metric-pill hud-metric-pill--gold"
        title={pick({ 'zh-TW': '本場金幣', en: 'Run Gold', ja: '獲得ゴールド' })}
      >
        <span>🪙</span>
        <span>{gold.toLocaleString()}</span>
      </div>
    </>
  );
});

const HudNowPlaying = memo(function HudNowPlaying({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const snapTrack = useHudSelector(store, (s) => s.bgmTrack ?? null) as BgmTrackInfo | null;
  const [engineTrack, setEngineTrack] = useState<BgmTrackInfo | null>(() =>
    bgmEngine.getCurrentTrack(),
  );

  useEffect(() => bgmEngine.subscribe(setEngineTrack), []);

  const track = snapTrack ?? engineTrack;
  if (!track) return null;

  return (
    <div
      className={`hud-now-playing ${track.isBoss ? 'hud-now-playing--boss' : ''}`}
      title={`${pick(track.title)} (${track.bpm} BPM)`}
    >
      <span className="hud-now-playing__note" aria-hidden="true">
        ♪
      </span>
      <span className="hud-now-playing__label">
        {pick({ 'zh-TW': '演奏中', en: 'Now Playing', ja: '再生中' })}:
      </span>
      <span className="hud-now-playing__title">{pick(track.title)}</span>
    </div>
  );
});

const PerfOverlay = memo(function PerfOverlay({ store }: { store: HudStore }) {
  const perf = useHudSelector(store, (s) => s.perf ?? null) as PerfStats | null;
  if (!perf) return null;
  const backendLabel =
    perf.rendererBackend === 'webgpu'
      ? 'WebGPU'
      : perf.rendererBackend === 'webgl'
        ? 'WebGL2'
        : 'Canvas2D';
  return (
    <div className="hud-perf" aria-hidden="true">
      <div>
        <b>{backendLabel}</b> · FPS <b>{Math.round(perf.fps)}</b> · {perf.frameMs.toFixed(2)} ms
      </div>
      <div>
        upd {perf.updateMs.toFixed(2)} · rnd {perf.renderMs.toFixed(2)} · steps {perf.stepsPerFrame.toFixed(1)}
      </div>
      <div>
        E {perf.enemies} · P {perf.projectiles} · EP {perf.enemyProjectiles} · K {perf.pickups}
      </div>
      <div>
        FX {perf.effects} · pt {perf.particles} · hz {perf.hazards} · props {perf.props ?? 0}
        {perf.stress ? ' · STRESS' : ''}
      </div>
    </div>
  );
});

const HudTabBtn = memo(function HudTabBtn({
  store,
  onToggleInspector,
}: {
  store: HudStore;
  onToggleInspector: () => void;
}) {
  const { pick } = useI18n();
  const equippedGearCount = useHudSelector(store, (s) => s.equippedGearCount ?? 0);
  const tooltip = pick({
    'zh-TW': '開啟屬性、戰地裝備與 ULTRA 超限配方表 [Tab]',
    en: 'Inspect Live Stats, Battlefield Gear & ULTRA Recipes [Tab]',
    ja: 'ステータス・戦地装備・ULTRA進化レシピを表示 [Tab]',
  });

  return (
    <button
      type="button"
      className={`hud-tab-btn ${equippedGearCount > 0 ? 'hud-tab-btn--geared' : ''}`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        soundEngine.unlock();
        soundEngine.playUiClick();
        onToggleInspector();
      }}
      title={tooltip}
      aria-label={tooltip}
    >
      <span className="hud-tab-btn__key">TAB</span>
      <span className="hud-tab-btn__icon" aria-hidden="true">
        📊
      </span>
      {equippedGearCount > 0 && (
        <span
          className="hud-tab-btn__badge"
          title={pick({
            'zh-TW': `已裝備 ${equippedGearCount} 件戰地裝備`,
            en: `${equippedGearCount} Battlefield Gear Equipped`,
            ja: `戦地装備 ${equippedGearCount} 件装備中`,
          })}
        >
          {equippedGearCount}
        </span>
      )}
    </button>
  );
});

const HudSpeedBtn = memo(function HudSpeedBtn({
  store,
  onCycleSpeed,
}: {
  store: HudStore;
  onCycleSpeed: () => void;
}) {
  const { pick } = useI18n();
  const gameSpeed: GameSpeedMultiplier = useHudSelector(store, (s) => s.gameSpeed ?? 1);
  const unlockedSig = useHudSelector(store, (s) => (s.unlockedSpeeds ?? [1]).join(','));
  void unlockedSig;

  const unlockedSpeeds: GameSpeedMultiplier[] =
    store.getSnapshot().unlockedSpeeds && store.getSnapshot().unlockedSpeeds!.length > 0
      ? store.getSnapshot().unlockedSpeeds!
      : [1];
  const allLocked = unlockedSpeeds.length <= 1;
  const maxUnlocked = unlockedSpeeds.length >= GAME_SPEED_TIERS.length;
  const boosted = gameSpeed > 1;

  let tooltip: string;
  if (allLocked) {
    tooltip = pick({
      'zh-TW': '於星界軍械商店購買「時光加速沙漏」解鎖 1.5x / 2x / 3x 倍速',
      en: 'Buy Chrono Hourglass in Armory Shop to unlock 1.5x / 2x / 3x speed',
      ja: '武器庫ショップで「クロノ砂時計」を購入すると 1.5x / 2x / 3x 倍速を解放',
    });
  } else if (maxUnlocked) {
    tooltip = pick({
      'zh-TW': '切換戰鬥速度 [V]（1x / 1.5x / 2x / 3x）',
      en: 'Cycle Game Speed [V] (1x / 1.5x / 2x / 3x)',
      ja: '戦闘倍速切替 [V]（1x / 1.5x / 2x / 3x）',
    });
  } else {
    const unlockedLabel = unlockedSpeeds.map((t) => `${t}x`).join(' / ');
    const nextLocked = GAME_SPEED_TIERS[unlockedSpeeds.length];
    tooltip = pick({
      'zh-TW': `切換戰鬥速度 [V]（已解鎖 ${unlockedLabel} · 商店升級解鎖 ${nextLocked}x）`,
      en: `Cycle Game Speed [V] (Unlocked ${unlockedLabel} · Upgrade in Shop for ${nextLocked}x)`,
      ja: `戦闘倍速切替 [V]（解放済 ${unlockedLabel}・ショップ強化で ${nextLocked}x 解放）`,
    });
  }

  return (
    <button
      type="button"
      className={`hud-speed-btn ${boosted ? 'hud-speed-btn--boosted' : ''} ${
        allLocked ? 'hud-speed-btn--locked' : ''
      }`}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={onCycleSpeed}
      title={tooltip}
      aria-label={tooltip}
    >
      <span className="hud-speed-btn__key">V</span>
      <span className="hud-speed-btn__value">{`${gameSpeed}x`}</span>
      <span className="hud-speed-btn__icon" aria-hidden="true">
        {allLocked ? '🔒' : '⏩'}
      </span>
    </button>
  );
});

const HudSpeedLockedToast = memo(function HudSpeedLockedToast({ seq }: { seq: number }) {
  const { pick } = useI18n();
  const [visibleSeq, setVisibleSeq] = useState(0);

  useEffect(() => {
    if (seq <= 0) {
      setVisibleSeq(0);
      return undefined;
    }
    setVisibleSeq(seq);
    const t = window.setTimeout(() => {
      setVisibleSeq((cur) => (cur === seq ? 0 : cur));
    }, 2600);
    return () => window.clearTimeout(t);
  }, [seq]);

  if (visibleSeq <= 0) return null;

  return (
    <div key={visibleSeq} className="hud-speed-toast" role="status" aria-live="polite">
      <span className="hud-speed-toast__icon" aria-hidden="true">
        🔒
      </span>
      <span className="hud-speed-toast__text">
        {pick({
          'zh-TW': '於星界軍械商店購買「時光加速沙漏」解鎖 1.5x / 2x / 3x 倍速',
          en: 'Buy Chrono Hourglass in Armory Shop to unlock 1.5x / 2x / 3x speed',
          ja: '武器庫ショップで「クロノ砂時計」を購入すると 1.5x / 2x / 3x 倍速を解放',
        })}
      </span>
    </div>
  );
});

const HudHitOrigin = memo(function HudHitOrigin({ store }: { store: HudStore }) {
  const { pick } = useI18n();
  const seq = useHudSelector(store, (s) => s.lastDamageOrigin?.seq ?? 0);
  const shrineVisible = useHudSelector(
    store,
    (s) => Boolean(s.merchantNearby) && s.battlefieldShopAvailable !== false,
  );
  const lastSeqRef = useRef(0);
  const [activeHit, setActiveHit] = useState<DamageOriginInfo | null>(null);

  useEffect(() => {
    if (seq <= 0) {
      lastSeqRef.current = 0;
      setActiveHit(null);
      return undefined;
    }
    if (seq === lastSeqRef.current) return undefined;
    const origin = store.getSnapshot().lastDamageOrigin;
    if (!origin) return undefined;
    lastSeqRef.current = seq;
    setActiveHit(origin);
    const t = window.setTimeout(() => {
      setActiveHit((cur) => (cur?.seq === origin.seq ? null : cur));
    }, 1400);
    return () => window.clearTimeout(t);
  }, [seq, store]);

  if (!activeHit) return null;

  const dmgAmount = Math.max(1, Math.round(activeHit.amount));
  return (
    <div
      key={activeHit.seq}
      className={`hud-hit-origin hud-hit-origin--${activeHit.kind} ${
        shrineVisible ? 'hud-hit-origin--raised' : ''
      }`}
      role="status"
      aria-live="off"
    >
      <span className="hud-hit-origin__icon" aria-hidden="true">
        ⚠
      </span>
      <span className="hud-hit-origin__label">{pick(activeHit.label)}</span>
      <span className="hud-hit-origin__dmg">-{dmgAmount}</span>
    </div>
  );
});

const HudBattlefieldShopBtn = memo(function HudBattlefieldShopBtn({
  store,
  onOpenBattlefieldShop,
}: {
  store: HudStore;
  onOpenBattlefieldShop?: () => void;
}) {
  const { pick } = useI18n();
  const merchantNearby = useHudSelector(store, (s) => Boolean(s.merchantNearby));
  const available = useHudSelector(store, (s) => s.battlefieldShopAvailable !== false);
  if (!available || !onOpenBattlefieldShop) return null;

  return (
    <button
      type="button"
      className={`hud-bshop-btn ${
        merchantNearby ? 'hud-bshop-btn--nearby' : 'hud-bshop-btn--locked'
      }`}
      disabled={!merchantNearby}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (!merchantNearby) return;
        soundEngine.unlock();
        soundEngine.playUiClick();
        onOpenBattlefieldShop();
      }}
      title={
        merchantNearby
          ? pick({
              'zh-TW': '已抵達商會祭壇！按 B 或點擊開啟戰地補給商店',
              en: 'At Merchant Shrine! Press B or click to open Battlefield Shop',
              ja: '商人祭壇に到着！Bキーまたはクリックで戦地商店を開く',
            })
          : pick({
              'zh-TW': '靠近商會祭壇後即可開啟戰地商店（快捷鍵 B）',
              en: 'Approach the Merchant Shrine to open Battlefield Shop (Hotkey B)',
              ja: '商人祭壇に近づくと戦地商店を開けます（キー B）',
            })
      }
    >
      <span className="hud-bshop-btn__key">B</span>
      <span className="hud-bshop-btn__icon" aria-hidden="true">
        {merchantNearby ? '⚖' : '🔒'}
      </span>
      <span className="hud-bshop-btn__label">
        {merchantNearby
          ? pick({ 'zh-TW': '戰地商店', en: 'Shop', ja: '戦地商店' })
          : pick({ 'zh-TW': '靠近祭壇', en: 'Near Shrine', ja: '祭壇へ' })}
      </span>
      {merchantNearby && <span className="hud-bshop-btn__dot" aria-hidden="true" />}
    </button>
  );
});

const HudShrinePrompt = memo(function HudShrinePrompt({
  store,
  onOpenBattlefieldShop,
}: {
  store: HudStore;
  onOpenBattlefieldShop?: () => void;
}) {
  const { pick } = useI18n();
  const show = useHudSelector(
    store,
    (s) => Boolean(s.merchantNearby) && s.battlefieldShopAvailable !== false,
  );
  if (!show) return null;

  return (
    <button
      type="button"
      className="hud-shrine-prompt"
      role="status"
      aria-live="polite"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (!onOpenBattlefieldShop) return;
        soundEngine.unlock();
        soundEngine.playUiClick();
        onOpenBattlefieldShop();
      }}
    >
      <span className="hud-shrine-prompt__icon" aria-hidden="true">
        ⚖
      </span>
      <span className="hud-shrine-prompt__text hud-shrine-prompt__text--desktop">
        {pick({
          'zh-TW': '按 [B] 開啟戰地補給商店',
          en: 'Press [B] to open Battlefield Shop',
          ja: '[B] で戦地商店を開く',
        })}
      </span>
      <span className="hud-shrine-prompt__text hud-shrine-prompt__text--touch">
        {pick({
          'zh-TW': '點擊開啟戰地補給商店',
          en: 'Tap to open Battlefield Shop',
          ja: 'タップで戦地商店を開く',
        })}
      </span>
    </button>
  );
});

const HudUltimateDock = memo(function HudUltimateDock({
  store,
  character,
  onTriggerUltimate,
}: {
  store: HudStore;
  character: CharacterDef;
  onTriggerUltimate?: () => void;
}) {
  const { pick } = useI18n();
  const sig = useHudSelector(store, (s) => {
    const u = s.ultimate;
    if (!u) return 'none';
    const secBucket = u.ready ? 0 : Math.ceil(u.remainingSec * 4);
    return `${u.id}|${u.ready ? 1 : 0}|${secBucket}|${u.cooldownSec}`;
  });
  void sig;

  const snapUlt = store.getSnapshot().ultimate;
  const fallbackUlt = character.ultimate;
  const ult = snapUlt
    ? snapUlt
    : fallbackUlt
      ? {
          id: fallbackUlt.id,
          name: fallbackUlt.name,
          icon: fallbackUlt.icon,
          color: fallbackUlt.color,
          accentColor: fallbackUlt.accentColor,
          cooldownSec: fallbackUlt.cooldownSec,
          remainingSec: 0,
          ready: true,
        }
      : null;

  if (!ult) return null;

  const cd = Math.max(1, ult.cooldownSec);
  const remaining = Math.max(0, ult.remainingSec);
  const chargeRatio = ult.ready ? 1 : Math.max(0, Math.min(1, 1 - remaining / cd));
  const remCeil = Math.ceil(remaining);

  return (
    <button
      type="button"
      className={`hud-ult-dock ${ult.ready ? 'hud-ult-dock--ready' : 'hud-ult-dock--cooling'}`}
      style={
        {
          '--ult-color': ult.color,
          '--ult-accent': ult.accentColor,
        } as React.CSSProperties
      }
      disabled={!ult.ready || !onTriggerUltimate}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (!ult.ready || !onTriggerUltimate) return;
        soundEngine.unlock();
        onTriggerUltimate();
      }}
      title={
        ult.ready
          ? `${pick(ult.name)} — ${pick({
              'zh-TW': '按空白鍵或點擊施放必殺技！',
              en: 'Press SPACE or click to unleash Ultimate!',
              ja: 'SPACEキーまたはクリックで必殺技発動！',
            })}`
          : `${pick(ult.name)} (${remCeil}s)`
      }
    >
      <div className="hud-ult-dock__emblem" aria-hidden="true">
        <span className="hud-ult-dock__icon">{ult.icon}</span>
      </div>

      <div className="hud-ult-dock__body">
        <div className="hud-ult-dock__top">
          <span className="hud-ult-dock__key hud-ult-dock__key--desktop">SPACE</span>
          <span className="hud-ult-dock__key hud-ult-dock__key--touch">⚡ TAP</span>
          <span className="hud-ult-dock__name">{pick(ult.name)}</span>
          <span className="hud-ult-dock__status">
            {ult.ready
              ? pick({ 'zh-TW': '就緒', en: 'READY', ja: '準備完了' })
              : `${remCeil}s`}
          </span>
        </div>

        <div className="hud-ult-dock__track" aria-hidden="true">
          <div
            className="hud-ult-dock__fill hud-scale-fill"
            style={{ transform: `scaleX(${chargeRatio})` }}
          />
        </div>
      </div>
    </button>
  );
});

const HudDashDock = memo(function HudDashDock({
  store,
  onTriggerDash,
}: {
  store: HudStore;
  onTriggerDash?: () => void;
}) {
  const { pick } = useI18n();
  const dash = useHudSelector(store, (s) => s.dash ?? null);
  const cd = Math.max(1, dash?.cooldownSec ?? 12);
  const remaining = Math.max(0, dash?.remainingSec ?? 0);
  const ready = dash ? dash.ready : true;
  const chargeRatio = ready ? 1 : Math.max(0, Math.min(1, 1 - remaining / cd));
  const remCeil = Math.ceil(remaining);

  return (
    <button
      type="button"
      className={`hud-dash-dock ${ready ? 'hud-dash-dock--ready' : 'hud-dash-dock--cooling'}`}
      data-testid="hud-dash-dock"
      disabled={!ready || !onTriggerDash}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (!ready || !onTriggerDash) return;
        soundEngine.unlock();
        onTriggerDash();
      }}
      title={
        ready
          ? pick({
              'zh-TW': '按 [F] 鍵或點擊施放無敵衝刺閃避（Dash）！',
              en: 'Press [F] or click to perform an invulnerable Astral Dash!',
              ja: '[F]キーまたはクリックで無敵ダッシュ回避！',
            })
          : `DASH (${remCeil}s)`
      }
    >
      <div className="hud-dash-dock__top">
        <span className="hud-dash-dock__key">F</span>
        <span className="hud-dash-dock__label">
          {pick({ 'zh-TW': '衝刺', en: 'DASH', ja: 'ダッシュ' })}
        </span>
        <span className="hud-dash-dock__status">
          {ready ? '⚡' : `${remCeil}s`}
        </span>
      </div>
      <div className="hud-dash-dock__track" aria-hidden="true">
        <div
          className="hud-dash-dock__fill hud-scale-fill"
          style={{ transform: `scaleX(${chargeRatio})` }}
        />
      </div>
    </button>
  );
});

/* ------------------------------------------------------------------------ */
/* Root HUD                                                                 */
/* ------------------------------------------------------------------------ */

export interface GameHudProps {
  store: HudStore;
  character: CharacterDef;
  muted: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onToggleInspector: () => void;
  onCycleSpeed: () => void;
  speedLockedHintSeq?: number;
  onTriggerUltimate?: () => void;
  onTriggerDash?: () => void;
  onOpenBattlefieldShop?: () => void;
  hintKey: string;
}

export const GameHud = memo(function GameHud({
  store,
  character,
  muted,
  onToggleMute,
  onTogglePause,
  onToggleInspector,
  onCycleSpeed,
  speedLockedHintSeq = 0,
  onTriggerUltimate,
  onTriggerDash,
  onOpenBattlefieldShop,
  hintKey,
}: GameHudProps) {
  const { pick } = useI18n();
  const [showHint, setShowHint] = useState(true);
  useEffect(() => {
    setShowHint(true);
    const t = window.setTimeout(() => setShowHint(false), 6200);
    return () => window.clearTimeout(t);
  }, [hintKey]);

  return (
    <div className="hud-layer">
      <HudXp store={store} />
      <PhaseFlipOverlay store={store} />
      <BossWarning store={store} />

      <div className="hud-top-grid">
        <div className="hud-left">
          <HudVitals store={store} character={character} />
          <HudBuffs store={store} />
          <HudSlots store={store} />
          <HudCoopStrip store={store} />
        </div>

        <div className="hud-center">
          <CampaignClock store={store} />
          <BossBars store={store} />
          <HudBanner store={store} />
        </div>

        <div className="hud-right">
          <div className="hud-right__row">
            <HudMetrics store={store} />
            <HudBattlefieldShopBtn
              store={store}
              onOpenBattlefieldShop={onOpenBattlefieldShop}
            />
            <HudTabBtn store={store} onToggleInspector={onToggleInspector} />
            <HudSpeedBtn store={store} onCycleSpeed={onCycleSpeed} />
            <button
              type="button"
              className={`hud-btn hud-btn--mute ${muted ? 'hud-btn--muted' : ''}`}
              data-testid="hud-master-mute-btn"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                soundEngine.unlock();
                onToggleMute();
              }}
              title={pick({
                'zh-TW': muted ? '取消靜音（全部聲音：音效＋BGM＋語音）[M]' : '靜音（全部聲音：音效＋BGM＋語音）[M]',
                en: muted ? 'Unmute All Audio (SFX + BGM + Voice) [M]' : 'Mute All Audio (SFX + BGM + Voice) [M]',
                ja: muted ? '全音声ミュート解除（SFX+BGM+ボイス）[M]' : '全音声ミュート（SFX+BGM+ボイス）[M]',
              })}
              aria-label={pick(muted ? CS.ariaUnmute : CS.ariaMute)}
            >
              <kbd className="hud-btn__key">M</kbd>
              <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
            </button>
            <button
              type="button"
              className="hud-btn"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                onTogglePause();
              }}
              aria-label={pick({ 'zh-TW': '暫停', en: 'Pause', ja: 'ポーズ' })}
            >
              ⏸
            </button>
          </div>
          <HudSpeedLockedToast seq={speedLockedHintSeq} />
          <HudNowPlaying store={store} />
        </div>
      </div>

      <EventBanners store={store} />
      <PerfOverlay store={store} />

      <div className={`hud-controls-hint ${showHint ? '' : 'hud-controls-hint--hidden'}`}>
        <span className="hud-controls-hint__desktop">
          {pick({
            'zh-TW': 'WASD / 方向鍵移動 · F 無敵衝刺 · Space 必殺技 · Tab 屬性 · V 倍速 · 祭壇旁 B 商店 · Esc 暫停',
            en: 'WASD / Arrows Move · F Dash · Space Ultimate · Tab Stats · V Speed · B at Shrine Shop · Esc Pause',
            ja: 'WASD移動 · F 無敵ダッシュ · Space 必殺技 · Tab ステータス · V 倍速 · 祭壇で B 商店 · Esc ポーズ',
          })}
        </span>
        <span className="hud-controls-hint__mobile">
          {pick({
            'zh-TW': '單指拖曳任意處移動 · 點擊下方按鈕施放必殺技・檢視裝備與商店',
            en: 'Drag anywhere to move · Tap bottom dock for Ultimate, Gear & Shop',
            ja: '画面ドラッグで移動 · 下部ボタンで必殺技・装備・商店を操作',
          })}
        </span>
      </div>

      <HudHitOrigin store={store} />
      <HudCoopDownedBanner store={store} />
      <HudShrinePrompt store={store} onOpenBattlefieldShop={onOpenBattlefieldShop} />

      <div className="hud-bottom-abilities">
        <HudDashDock store={store} onTriggerDash={onTriggerDash} />
        <HudUltimateDock
          store={store}
          character={character}
          onTriggerUltimate={onTriggerUltimate}
        />
      </div>
    </div>
  );
});
