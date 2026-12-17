import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CharacterDef,
  HudSnapshot,
  RunResult,
  SaveData,
  StageDef,
  UpgradeChoice,
} from '../types/game';
import { PASSIVES, WEAPONS } from '../data/weapons';
import { GameEngine } from '../engine/GameEngine';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';
import { LevelUpModal } from './LevelUpModal';
import { PauseModal } from './PauseModal';
import { ResultModal } from './ResultModal';

export interface GameScreenProps {
  character: CharacterDef;
  stage: StageDef;
  save: SaveData;
  runKey: number;
  muted: boolean;
  volume: number;
  onToggleMute: () => void;
  onChangeVolume: (volume: number) => void;
  onRunComplete: (result: RunResult) => boolean;
  onPlayAgain: () => void;
  onOpenTalentsFromResult: () => void;
  onReturnSetup: () => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const GameScreen: React.FC<GameScreenProps> = ({
  character,
  stage,
  save,
  runKey,
  muted,
  volume,
  onToggleMute,
  onChangeVolume,
  onRunComplete,
  onPlayAgain,
  onOpenTalentsFromResult,
  onReturnSetup,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const onRunCompleteRef = useRef(onRunComplete);
  onRunCompleteRef.current = onRunComplete;

  const [hud, setHud] = useState<HudSnapshot>({
    hp: character.stats.maxHp,
    maxHp: character.stats.maxHp,
    xp: 0,
    xpToNext: 10,
    level: 1,
    elapsedSec: 0,
    stageDurationSec: stage.durationSec,
    isEndless: stage.isEndless,
    kills: 0,
    gold: 0,
    revivesLeft: save.talents.revival || 0,
    weapons: [{ id: character.startingWeapon, level: 1 }],
    passives: [],
    boss: null,
    bannerText: null,
    fps: 60,
  });

  const [levelUpChoices, setLevelUpChoices] = useState<UpgradeChoice[] | null>(null);
  const [paused, setPaused] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [showControlsHint, setShowControlsHint] = useState(true);

  // Fade out bottom controls hint after 6 seconds
  useEffect(() => {
    setShowControlsHint(true);
    const timer = window.setTimeout(() => setShowControlsHint(false), 6200);
    return () => window.clearTimeout(timer);
  }, [runKey, character.id, stage.id]);

  // Mount & manage GameEngine lifecycle
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setLevelUpChoices(null);
    setPaused(false);
    setRunResult(null);

    const engine = new GameEngine(canvas, character, stage, save, {
      onHudUpdate: (snapshot: HudSnapshot) => {
        setHud(snapshot);
      },
      onLevelUpChoices: (choices: UpgradeChoice[]) => {
        setLevelUpChoices(choices);
      },
      onRunEnd: (result: RunResult) => {
        const isNewRecord = onRunCompleteRef.current(result);
        setLevelUpChoices(null);
        setPaused(false);
        setRunResult({
          ...result,
          newRecord: result.newRecord || isNewRecord,
        });
      },
    });

    engineRef.current = engine;
    engine.resize(window.innerWidth, window.innerHeight);
    engine.start();

    const handleResize = () => {
      engine.resize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      engine.destroy();
      engineRef.current = null;
    };
    // Intentionally start fresh only when runKey / character / stage changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, character.id, stage.id]);

  const togglePause = useCallback(() => {
    if (levelUpChoices || runResult) return;
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.isPaused();
    engine.setPaused(next);
    setPaused(next);
  }, [levelUpChoices, runResult]);

  // Esc / P pause keyboard shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (levelUpChoices || runResult) return;
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePause, levelUpChoices, runResult]);

  const handleSelectUpgrade = useCallback((choice: UpgradeChoice) => {
    const engine = engineRef.current;
    setLevelUpChoices(null);
    if (engine) {
      engine.applyUpgradeChoice(choice);
    }
  }, []);

  const handleResume = useCallback(() => {
    const engine = engineRef.current;
    if (engine) {
      engine.setPaused(false);
    }
    setPaused(false);
  }, []);

  const handleRetreat = useCallback(() => {
    const engine = engineRef.current;
    setPaused(false);
    if (engine) {
      engine.abandonRun();
    }
  }, []);

  const xpPct = hud.xpToNext > 0 ? Math.min(100, (hud.xp / hud.xpToNext) * 100) : 0;
  const hpPct = hud.maxHp > 0 ? Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100)) : 0;
  const bossPct =
    hud.boss && hud.boss.maxHp > 0
      ? Math.max(0, Math.min(100, (hud.boss.hp / hud.boss.maxHp) * 100))
      : 0;

  return (
    <div className="game-screen">
      <canvas ref={canvasRef} className="game-canvas" />

      {/* Crisp Non-Obtrusive Gameplay HUD */}
      <div className="hud-layer">
        {/* Top Edge XP Bar + Level Pill */}
        <div className="hud-xp-wrap">
          <div className="hud-xp-fill" style={{ width: `${xpPct}%` }} />
          <div className="hud-level-pill">LV {hud.level}</div>
        </div>

        <div className="hud-top-grid">
          {/* Top-Left: Character Mini-Frame, HP, Revives, Weapons & Passives */}
          <div className="hud-left">
            <div className="hud-vitals">
              <div className="hud-avatar">
                <img
                  src={`${baseUrl}${character.sprites.chibi}`}
                  alt={pick(character.name)}
                />
              </div>

              <div className="hud-hp-col">
                <div className="hud-hp-head">
                  <span className="hud-hp-text">
                    {Math.ceil(hud.hp)} / {Math.ceil(hud.maxHp)}
                  </span>
                  {hud.revivesLeft > 0 && (
                    <span
                      className="hud-revives"
                      title={pick({ 'zh-TW': '剩餘復活次數', en: 'Revives Left', ja: '残り復活回数' })}
                    >
                      {'✦'.repeat(Math.min(hud.revivesLeft, 5))}
                    </span>
                  )}
                </div>
                <div className="hud-hp-track">
                  <div className="hud-hp-fill" style={{ width: `${hpPct}%` }} />
                </div>
              </div>
            </div>

            <div className="hud-slots-group">
              <div className="hud-slots-row" aria-label="Weapons">
                {Array.from({ length: 6 }).map((_, idx) => {
                  const slot = hud.weapons[idx];
                  if (!slot) {
                    return <div key={`w-empty-${idx}`} className="hud-slot hud-slot--empty" />;
                  }
                  const def = WEAPONS[slot.id];
                  return (
                    <div
                      key={slot.id}
                      className="hud-slot"
                      style={{ borderColor: def?.color }}
                      title={def ? `${pick(def.name)} Lv ${slot.level}` : slot.id}
                    >
                      <span>{def?.icon ?? '✦'}</span>
                      <span className="hud-slot__lv">{slot.level}</span>
                    </div>
                  );
                })}
              </div>

              <div className="hud-slots-row" aria-label="Passives">
                {Array.from({ length: 6 }).map((_, idx) => {
                  const slot = hud.passives[idx];
                  if (!slot) {
                    return (
                      <div
                        key={`p-empty-${idx}`}
                        className="hud-slot hud-slot--passive hud-slot--empty"
                      />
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
            </div>
          </div>

          {/* Top-Center: Timer, Boss Warning Banner, Boss HP Bar */}
          <div className="hud-center">
            <div className="hud-timer">
              <span>{formatClock(hud.elapsedSec)}</span>
              {hud.isEndless ? (
                <span className="hud-timer__endless">∞ ENDLESS</span>
              ) : (
                <span className="hud-timer__target">/ {formatClock(hud.stageDurationSec)}</span>
              )}
            </div>

            {hud.bannerText && (
              <div className="hud-banner">{pick(hud.bannerText)}</div>
            )}

            {hud.boss && (
              <div className="hud-boss-bar">
                <div className="hud-boss-bar__head">
                  <span>☠ {pick(hud.boss.name)}</span>
                  <span>
                    {Math.max(0, Math.ceil(hud.boss.hp)).toLocaleString()} /{' '}
                    {Math.ceil(hud.boss.maxHp).toLocaleString()}
                  </span>
                </div>
                <div className="hud-boss-bar__track">
                  <div className="hud-boss-bar__fill" style={{ width: `${bossPct}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* Top-Right: Kills, Gold, Mute, Pause */}
          <div className="hud-right">
            <div className="hud-metric-pill" title={pick({ 'zh-TW': '擊破數', en: 'Kills', ja: '撃破数' })}>
              <span>☠</span>
              <span>{hud.kills.toLocaleString()}</span>
            </div>

            <div
              className="hud-metric-pill hud-metric-pill--gold"
              title={pick({ 'zh-TW': '本場金幣', en: 'Run Gold', ja: '獲得ゴールド' })}
            >
              <span>🪙</span>
              <span>{hud.gold.toLocaleString()}</span>
            </div>

            <button
              type="button"
              className="hud-btn"
              onClick={() => {
                soundEngine.unlock();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute' : 'Mute'}
            >
              {muted ? '🔇' : '🔊'}
            </button>

            <button
              type="button"
              className="hud-btn"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiClick();
                togglePause();
              }}
              aria-label={pick({ 'zh-TW': '暫停', en: 'Pause', ja: 'ポーズ' })}
            >
              ⏸
            </button>
          </div>
        </div>

        {/* Bottom-Center Subtle Fade-Out Controls Hint */}
        <div
          className={`hud-controls-hint ${
            showControlsHint ? '' : 'hud-controls-hint--hidden'
          }`}
        >
          {pick({
            'zh-TW': 'WASD / 方向鍵 / 滑鼠或觸控拖曳移動 · Esc 暫停',
            en: 'WASD / Arrows / Drag anywhere to Move · Esc to Pause',
            ja: 'WASD / 矢印キー / ドラッグで移動 · Esc でポーズ',
          })}
        </div>
      </div>

      {/* Overlays */}
      {levelUpChoices && levelUpChoices.length > 0 && !runResult && (
        <LevelUpModal
          level={hud.level}
          choices={levelUpChoices}
          onSelect={handleSelectUpgrade}
        />
      )}

      {paused && !levelUpChoices && !runResult && (
        <PauseModal
          muted={muted}
          volume={volume}
          weapons={hud.weapons}
          passives={hud.passives}
          onResume={handleResume}
          onToggleMute={onToggleMute}
          onChangeVolume={onChangeVolume}
          onRetreat={handleRetreat}
        />
      )}

      {runResult && (
        <ResultModal
          result={runResult}
          onPlayAgain={onPlayAgain}
          onOpenTalents={onOpenTalentsFromResult}
          onReturnSetup={onReturnSetup}
        />
      )}
    </div>
  );
};
