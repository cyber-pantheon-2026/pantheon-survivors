import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BackgroundGachaPullResult,
  CharacterId,
  GachaPullResult,
  LobbyBackgroundId,
  LocalizedText,
  SaveData,
} from '../types/game';
import { getCharacterById } from '../data/characters';
import {
  DAILY_QUEST_DEFS,
  GACHA_FIRST_CLEAR_KEYS,
  GACHA_MAX_STAR_GOLD_CONVERT,
  GACHA_MAX_STARS,
  PLAYABLE_GACHA_POOL,
  getCharacterStarBonus,
} from '../data/gacha';
import {
  GACHA_BG_DUPE_GOLD,
  LOBBY_BACKGROUNDS,
  getLobbyBackgroundById,
} from '../data/lobbyBackgrounds';
import { useI18n } from '../i18n/I18nContext';
import {
  getCharacterStars,
  getEquippedLobbyBackground,
  getGachaKeys,
  getUnlockedLobbyBackgrounds,
} from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';
import { voicePlayer } from '../systems/voicePlayer';

export interface GachaModalProps {
  save: SaveData;
  onPull: (
    count: 1 | 10,
  ) => { results: GachaPullResult[]; totalGoldConverted: number } | null;
  onPullBackground: (
    count: 1 | 10,
  ) => { results: BackgroundGachaPullResult[]; totalGoldConverted: number } | null;
  onEquipLobbyBackground: (bgId: LobbyBackgroundId) => void;
  onClaimDailyQuest: (questId: string) => void;
  onClaimAllDailyQuests: () => void;
  onClose: () => void;
}

type GachaBannerTab = 'character' | 'background';

type RevealPayload =
  | {
      kind: 'character';
      results: GachaPullResult[];
      totalGoldConverted: number;
    }
  | {
      kind: 'background';
      results: BackgroundGachaPullResult[];
      totalGoldConverted: number;
    };

const CUTSCENE_DURATION_SEC = 15;
const GACHA_VIDEO_AVAILABLE = true;

export const GachaKeyIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 20,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const baseUrl = import.meta.env.BASE_URL;

  if (imgFailed) {
    return (
      <span
        className={`gacha-key-fallback ${className}`}
        style={{ fontSize: `${Math.max(13, Math.round(size * 0.88))}px` }}
        aria-hidden="true"
      >
        🔑
      </span>
    );
  }

  return (
    <img
      src={`${baseUrl}vfx/gacha_key_icon.png`}
      alt=""
      width={size}
      height={size}
      className={`gacha-key-img ${className}`}
      onError={() => setImgFailed(true)}
    />
  );
};

export const GachaModal: React.FC<GachaModalProps> = ({
  save,
  onPull,
  onPullBackground,
  onEquipLobbyBackground,
  onClaimDailyQuest,
  onClaimAllDailyQuests,
  onClose,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;

  const [bannerTab, setBannerTab] = useState<GachaBannerTab>('character');
  const [pendingReveal, setPendingReveal] = useState<RevealPayload | null>(null);
  const [revealState, setRevealState] = useState<RevealPayload | null>(null);

  // 15-second summon cutscene state
  const [cutsceneElapsed, setCutsceneElapsed] = useState(0);
  const [cutsceneVideoError, setCutsceneVideoError] = useState(false);
  const cutsceneRafRef = useRef<number | null>(null);

  // Active character summon voice subtitle on reveal screen
  const [activeVoiceQuote, setActiveVoiceQuote] = useState<{
    charId: CharacterId;
    subtitle: LocalizedText;
  } | null>(null);

  useEffect(() => {
    void voicePlayer.ensureManifest();
    return () => {
      voicePlayer.stop();
    };
  }, []);

  const triggerCharacterVoice = useCallback(
    (charId: CharacterId) => {
      const { subtitle } = voicePlayer.playClip(
        charId,
        'summon',
        save.settings.volume ?? 0.85,
        save.settings.muted ?? false,
      );
      setActiveVoiceQuote({ charId, subtitle });
    },
    [save.settings.muted, save.settings.volume],
  );

  const finishCutsceneToReveal = useCallback(
    (payload: RevealPayload) => {
      setPendingReveal(null);
      setRevealState(payload);
      const hasNew = payload.results.some((r) => r.outcome === 'unlocked');
      if (hasNew) soundEngine.playLevelUp();
      else soundEngine.playGold();

      if (payload.kind === 'character' && payload.results.length > 0) {
        // Prioritize playing JP summon voice for the first newly unlocked heroine (or first pulled hero)
        const featured =
          payload.results.find((r) => r.outcome === 'unlocked') ?? payload.results[0];
        triggerCharacterVoice(featured.characterId);
      } else {
        setActiveVoiceQuote(null);
      }
    },
    [triggerCharacterVoice],
  );

  // 15-second cutscene timer (works seamlessly for both MP4 and procedural Astral Portal fallback!)
  useEffect(() => {
    if (!pendingReveal) return undefined;
    setCutsceneElapsed(0);
    setCutsceneVideoError(false);
    const startTs = performance.now();

    const step = (now: number) => {
      const sec = (now - startTs) / 1000;
      setCutsceneElapsed(Math.min(CUTSCENE_DURATION_SEC, sec));
      if (sec >= CUTSCENE_DURATION_SEC) {
        finishCutsceneToReveal(pendingReveal);
        return;
      }
      cutsceneRafRef.current = requestAnimationFrame(step);
    };
    cutsceneRafRef.current = requestAnimationFrame(step);

    return () => {
      if (cutsceneRafRef.current !== null) {
        cancelAnimationFrame(cutsceneRafRef.current);
        cutsceneRafRef.current = null;
      }
    };
  }, [pendingReveal, finishCutsceneToReveal]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingReveal) {
          finishCutsceneToReveal(pendingReveal);
        } else if (revealState) {
          voicePlayer.stop();
          setRevealState(null);
        } else {
          voicePlayer.stop();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, pendingReveal, revealState, finishCutsceneToReveal]);

  const keys = getGachaKeys(save);
  const unlockedSet = useMemo(
    () => new Set(save.unlockedCharacters),
    [save.unlockedCharacters],
  );
  const unlockedBgSet = useMemo(
    () => new Set(getUnlockedLobbyBackgrounds(save)),
    [save],
  );
  const equippedBgId = getEquippedLobbyBackground(save);
  const dailyQuests = save.gacha?.dailyQuests ?? [];
  const totalPulls = save.gacha?.totalPulls ?? 0;
  const unlockedCharCount = PLAYABLE_GACHA_POOL.filter((id) => unlockedSet.has(id)).length;

  const claimableKeysTotal = useMemo(() => {
    let total = 0;
    for (const q of dailyQuests) {
      if (!q.claimed && q.progress >= q.target) total += q.rewardKeys;
    }
    return total;
  }, [dailyQuests]);

  const handlePullCharacter = (count: 1 | 10) => {
    if (keys < count) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    const outcome = onPull(count);
    if (!outcome) return;
    setPendingReveal({
      kind: 'character',
      results: outcome.results,
      totalGoldConverted: outcome.totalGoldConverted,
    });
  };

  const handlePullBackground = (count: 1 | 10) => {
    if (keys < count) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    const outcome = onPullBackground(count);
    if (!outcome) return;
    setPendingReveal({
      kind: 'background',
      results: outcome.results,
      totalGoldConverted: outcome.totalGoldConverted,
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({ 'zh-TW': '星界轉蛋', en: 'Astral Gacha', ja: '星界ガチャ' })}
      data-testid="gacha-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pendingReveal) {
          if (revealState) {
            voicePlayer.stop();
            setRevealState(null);
          } else {
            voicePlayer.stop();
            onClose();
          }
        }
      }}
    >
      <div className="modal-panel modal-panel--wide gacha-modal">
        <div className="modal-header">
          <div>
            <div className="gacha-header-badges">
              <span className="gacha-f2p-pill">
                ✦{' '}
                {pick({
                  'zh-TW': '100% 免費遊戲・純遊戲內鑰匙轉蛋',
                  en: '100% FREE-TO-PLAY · EARN KEYS IN-GAME ONLY',
                  ja: '100% 完全無料・ゲーム内鍵のみでガチャ',
                })}
              </span>
            </div>
            <h2 className="modal-header__title">
              ✦ {pick({ 'zh-TW': '星界轉蛋', en: 'Astral Gacha', ja: '星界ガチャ' })}
            </h2>
            <p className="modal-header__sub">
              {bannerTab === 'character'
                ? pick({
                    'zh-TW':
                      '使用鑰匙抽取 AI 少女角色（附日文召喚語音）！重複抽中將星數突破（最高 ★5 +30% HP/ATK）。',
                    en: 'Spend Keys to pull AI heroines with JP summon voices! Duplicates boost Stars (up to ★5: +30% HP/ATK).',
                    ja: '鍵でAIヒロインを召喚（日本語ボイス付）！重複で星数突破（最大★5）。',
                  })
                : pick({
                    'zh-TW':
                      '使用鑰匙抽取靜態／動態大廳背景（櫻花神社、夕陽教室、富士山、星光溫泉、動態流光），抽中即可自由套用於大廳！',
                    en: 'Spend Keys to unlock Static & Live Animated Lobby Backgrounds and equip them anytime!',
                    ja: '鍵で静止画＆ライブ動画ロビー背景を獲得！獲得後はいつでもロビーに適用可能！',
                  })}
            </p>
          </div>

          <div className="gacha-header-right">
            <div className="gold-pill gacha-key-pill">
              <GachaKeyIcon size={20} />
              <span data-testid="gacha-key-count">{keys.toLocaleString()}</span>
            </div>
            <div className="gold-pill">
              <span aria-hidden="true">🪙</span>
              <span>{save.gold.toLocaleString()}</span>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={() => {
                voicePlayer.stop();
                onClose();
              }}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        {/* DUAL BANNER TABS: CHARACTER GACHA vs LOBBY BACKGROUND GACHA */}
        <div className="gacha-banner-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={bannerTab === 'character'}
            className={`gacha-banner-tab ${bannerTab === 'character' ? 'active' : ''}`}
            onClick={() => {
              soundEngine.playUiClick();
              setBannerTab('character');
            }}
            data-testid="gacha-tab-character"
          >
            ✦ {pick({ 'zh-TW': '角色轉蛋', en: 'Character Gacha', ja: 'キャラガチャ' })} (
            {unlockedCharCount}/{PLAYABLE_GACHA_POOL.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bannerTab === 'background'}
            className={`gacha-banner-tab ${bannerTab === 'background' ? 'active' : ''}`}
            onClick={() => {
              soundEngine.playUiClick();
              setBannerTab('background');
            }}
            data-testid="gacha-tab-background"
          >
            🌸 {pick({ 'zh-TW': '大廳背景轉蛋', en: 'Lobby Background Gacha', ja: 'ロビー背景ガチャ' })}{' '}
            ({unlockedBgSet.size}/{LOBBY_BACKGROUNDS.length})
          </button>
        </div>

        <div className="modal-body gacha-body">
          {/* BANNER 1: CHARACTER GACHA */}
          {bannerTab === 'character' && (
            <div className="gacha-banner-pane">
              <div className="gacha-pool-grid">
                {PLAYABLE_GACHA_POOL.map((charId) => {
                  const ch = getCharacterById(charId);
                  const owned = unlockedSet.has(charId);
                  const st = getCharacterStars(save, charId);
                  const bonus = getCharacterStarBonus(st);
                  return (
                    <div
                      key={charId}
                      className={`gacha-pool-card ${owned ? 'owned' : 'locked'}`}
                    >
                      <img src={`${baseUrl}${ch.sprites.portrait}`} alt={pick(ch.name)} />
                      <div className="gacha-pool-card__meta">
                        <strong>{pick(ch.name)}</strong>
                        <span>
                          {owned
                            ? `${'★'.repeat(st)}${'☆'.repeat(GACHA_MAX_STARS - st)} (+${Math.round(
                                (bonus.mightMul - 1) * 100,
                              )}% ATK)`
                            : pick({ 'zh-TW': '尚未解鎖 (UP 1.5x)', en: 'Locked (1.5x Rate)', ja: '未所持 (UP 1.5x)' })}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="gacha-pull-bar">
                <button
                  type="button"
                  className="btn-velvet gacha-pull-btn"
                  disabled={keys < 1}
                  onClick={() => handlePullCharacter(1)}
                  data-testid="gacha-pull-1-btn"
                >
                  <GachaKeyIcon size={18} />
                  <span>
                    {pick({ 'zh-TW': '單抽 ×1（消耗 1 鑰匙）', en: 'Pull ×1 (1 Key)', ja: '1回ガチャ（鍵×1）' })}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-gold gacha-pull-btn gacha-pull-btn--ten"
                  disabled={keys < 10}
                  onClick={() => handlePullCharacter(10)}
                  data-testid="gacha-pull-10-btn"
                >
                  <GachaKeyIcon size={18} />
                  <span>
                    {pick({ 'zh-TW': '十連轉蛋 ×10（消耗 10 鑰匙）', en: '10× Pull (10 Keys)', ja: '10連ガチャ（鍵×10）' })}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* BANNER 2: LOBBY BACKGROUND GACHA */}
          {bannerTab === 'background' && (
            <div className="gacha-banner-pane" data-testid="gacha-bg-banner">
              <div className="gacha-bg-grid">
                {LOBBY_BACKGROUNDS.map((bg) => {
                  const owned = unlockedBgSet.has(bg.id);
                  const equipped = equippedBgId === bg.id;
                  return (
                    <div
                      key={bg.id}
                      className={`gacha-bg-card ${owned ? 'owned' : 'locked'} ${equipped ? 'equipped' : ''}`}
                    >
                      <div className="gacha-bg-card__thumb">
                        <img src={`${baseUrl}${bg.imagePath}`} alt={pick(bg.name)} />
                        <span className={`gacha-bg-rarity gacha-bg-rarity--${bg.rarity}`}>
                          {bg.isLive ? 'UR LIVE' : bg.rarity.toUpperCase()}
                        </span>
                      </div>
                      <div className="gacha-bg-card__info">
                        <strong>{pick(bg.name)}</strong>
                        <p>{pick(bg.description)}</p>
                        {owned ? (
                          <button
                            type="button"
                            className={`gacha-bg-equip-btn ${equipped ? 'active' : ''}`}
                            onClick={() => {
                              soundEngine.playUiClick();
                              onEquipLobbyBackground(bg.id);
                            }}
                          >
                            {equipped
                              ? pick({ 'zh-TW': '✓ 已套用於大廳', en: '✓ Equipped', ja: '✓ 適用中' })
                              : pick({ 'zh-TW': '套用於大廳', en: 'Equip to Lobby', ja: 'ロビーに適用' })}
                          </button>
                        ) : (
                          <span className="gacha-bg-locked-tag">
                            🔒 {pick({ 'zh-TW': '未獲得（重複轉金幣）', en: 'Locked', ja: '未獲得' })}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="gacha-pull-bar">
                <button
                  type="button"
                  className="btn-velvet gacha-pull-btn"
                  disabled={keys < 1}
                  onClick={() => handlePullBackground(1)}
                  data-testid="gacha-bg-pull-1-btn"
                >
                  <GachaKeyIcon size={18} />
                  <span>
                    {pick({ 'zh-TW': '背景單抽 ×1（1 鑰匙）', en: 'BG Pull ×1 (1 Key)', ja: '背景1回（鍵×1）' })}
                  </span>
                </button>
                <button
                  type="button"
                  className="btn-gold gacha-pull-btn gacha-pull-btn--ten"
                  disabled={keys < 10}
                  onClick={() => handlePullBackground(10)}
                  data-testid="gacha-bg-pull-10-btn"
                >
                  <GachaKeyIcon size={18} />
                  <span>
                    {pick({ 'zh-TW': '背景十連 ×10（10 鑰匙）', en: 'BG 10× Pull (10 Keys)', ja: '背景10連（鍵×10）' })}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* DAILY QUESTS & FREE KEYS BAR */}
          <div className="gacha-quests-strip">
            <div className="gacha-quests-head">
              <strong>
                🔑 {pick({ 'zh-TW': '免費鑰匙任務（首通關卡 +10 鑰匙 / 每日任務）', en: 'Free Keys & Daily Quests', ja: '無料鍵＆デイリー任務' })}
              </strong>
              <span>
                {pick({ 'zh-TW': '累計轉蛋', en: 'Total Pulls', ja: '累計回数' })}: {totalPulls} ·{' '}
                {pick({ 'zh-TW': '首通每關', en: 'First Clear', ja: '初回クリア' })} +{GACHA_FIRST_CLEAR_KEYS}🔑
              </span>
              {claimableKeysTotal > 0 && (
                <button
                  type="button"
                  className="btn-gold gacha-claim-all-btn"
                  onClick={() => {
                    soundEngine.playGold();
                    onClaimAllDailyQuests();
                  }}
                >
                  {pick({ 'zh-TW': '一鍵領取', en: 'Claim All', ja: '一括受取' })} (+{claimableKeysTotal}🔑)
                </button>
              )}
            </div>
            <div className="gacha-quests-list">
              {DAILY_QUEST_DEFS.map((def) => {
                const prog = dailyQuests.find((q) => q.id === def.id);
                const cur = prog?.progress ?? 0;
                const done = cur >= def.target;
                const claimed = prog?.claimed ?? false;
                return (
                  <div key={def.id} className="gacha-quest-row">
                    <span>
                      {def.icon} <b>{pick(def.title)}</b> ({cur}/{def.target})
                    </span>
                    <button
                      type="button"
                      className={done && !claimed ? 'btn-gold gacha-q-btn' : 'btn-velvet gacha-q-btn'}
                      disabled={!done || claimed}
                      onClick={() => {
                        soundEngine.playGold();
                        onClaimDailyQuest(def.id);
                      }}
                    >
                      {claimed
                        ? pick({ 'zh-TW': '已領取', en: 'Claimed', ja: '受取済' })
                        : `+${def.rewardKeys} 🔑`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 15-SECOND GORGEOUS GACHA SUMMON CUTSCENE WITH SKIP BUTTON */}
      {pendingReveal && (
        <div className="gacha-cutscene-overlay" data-testid="gacha-cutscene-overlay">
          {GACHA_VIDEO_AVAILABLE && !cutsceneVideoError ? (
            <video
              className="gacha-cutscene-video"
              src={`${baseUrl}assets/gacha/gacha_summon_15s.mp4`}
              poster={`${baseUrl}assets/gacha/gacha_poster.jpg`}
              autoPlay
              muted={Boolean(save.settings.muted)}
              playsInline
              onEnded={() => finishCutsceneToReveal(pendingReveal)}
              onError={() => setCutsceneVideoError(true)}
            />
          ) : (
            <div className="gacha-cutscene-astral" aria-hidden="true">
              <div className="gacha-astral-nebula" />
              <div className="gacha-astral-ring gacha-astral-ring--outer" />
              <div className="gacha-astral-ring gacha-astral-ring--inner" />
              <div className="gacha-astral-core" />
              <div className="gacha-astral-meteors">
                {Array.from({ length: 12 }).map((_, i) => (
                  <span
                    key={i}
                    className="gacha-astral-meteor"
                    style={
                      {
                        '--m-delay': `${(i * 0.45).toFixed(2)}s`,
                        '--m-top': `${8 + ((i * 19) % 74)}%`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </div>
              <div className="gacha-cutscene-caption">
                ✦ {pick({ 'zh-TW': '星界召喚門開啟中…', en: 'OPENING ASTRAL SUMMON GATE…', ja: '星界召喚ゲート展開中…' })}
              </div>
            </div>
          )}

          <div className="gacha-cutscene-hud">
            <div className="gacha-cutscene-progress">
              <div
                className="gacha-cutscene-progress__fill"
                style={{ width: `${(cutsceneElapsed / CUTSCENE_DURATION_SEC) * 100}%` }}
              />
            </div>
            <button
              type="button"
              className="btn-gold gacha-skip-btn"
              onClick={() => {
                soundEngine.playUiClick();
                finishCutsceneToReveal(pendingReveal);
              }}
              data-testid="gacha-skip-btn"
            >
              ⏭ {pick({ 'zh-TW': 'Skip 略過動畫', en: 'Skip Animation', ja: 'スキップ' })}
            </button>
          </div>
        </div>
      )}

      {/* PULL REVEAL SHOWCASE (WITH JP SUMMON VOICE FOR HEROES / ONE-CLICK EQUIP FOR BACKGROUNDS) */}
      {revealState && !pendingReveal && (
        <div
          className="gacha-reveal-overlay"
          data-testid="gacha-reveal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              voicePlayer.stop();
              setRevealState(null);
            }
          }}
        >
          <div className="gacha-reveal-panel">
            <div className="gacha-reveal-head">
              <h3>
                ✦{' '}
                {revealState.kind === 'character'
                  ? pick({ 'zh-TW': '轉蛋結果・星界少女登場！', en: 'Gacha Summon Results!', ja: 'ガチャ結果・ヒロイン登場！' })
                  : pick({ 'zh-TW': '轉蛋結果・大廳背景獲得！', en: 'Lobby Background Pull Results!', ja: 'ロビー背景ガチャ結果！' })}
              </h3>
              {revealState.totalGoldConverted > 0 && (
                <span className="gacha-reveal-gold">
                  🪙 +{revealState.totalGoldConverted.toLocaleString()} G
                </span>
              )}
            </div>

            {revealState.kind === 'character' && activeVoiceQuote && (
              <div className="gacha-voice-banner" data-testid="gacha-voice-banner">
                <strong>🎙 {pick(getCharacterById(activeVoiceQuote.charId).name)}</strong>
                <span className="gacha-voice-banner__ja">{activeVoiceQuote.subtitle.ja}</span>
                <span className="gacha-voice-banner__loc">{pick(activeVoiceQuote.subtitle)}</span>
              </div>
            )}

            <div
              className={`gacha-reveal-grid ${
                revealState.results.length === 1 ? 'gacha-reveal-grid--single' : ''
              }`}
            >
              {revealState.kind === 'character'
                ? revealState.results.map((r, idx) => {
                    const ch = getCharacterById(r.characterId);
                    return (
                      <button
                        key={`${r.characterId}-${idx}`}
                        type="button"
                        className={`gacha-result-card gacha-result-card--${r.outcome}`}
                        onClick={() => triggerCharacterVoice(r.characterId)}
                        title={pick({ 'zh-TW': '點擊重播日文召喚語音', en: 'Click to replay JP voice', ja: 'クリックでボイス再生' })}
                      >
                        <img src={`${baseUrl}${ch.sprites.portrait}`} alt={pick(ch.name)} />
                        <strong>{pick(ch.name).split('（')[0]}</strong>
                        <span className="gacha-result-tag">
                          {r.outcome === 'unlocked'
                            ? 'NEW!'
                            : r.outcome === 'star_up'
                              ? `★${r.starsBefore} → ★${r.starsAfter}`
                              : `+${GACHA_MAX_STAR_GOLD_CONVERT} G`}
                        </span>
                      </button>
                    );
                  })
                : revealState.results.map((r, idx) => {
                    const bg = getLobbyBackgroundById(r.backgroundId);
                    const isEq = equippedBgId === r.backgroundId;
                    return (
                      <div
                        key={`${r.backgroundId}-${idx}`}
                        className={`gacha-result-card gacha-result-card--bg gacha-result-card--${r.outcome}`}
                      >
                        <img src={`${baseUrl}${bg.imagePath}`} alt={pick(bg.name)} />
                        <strong>{pick(bg.name)}</strong>
                        <span className="gacha-result-tag">
                          {r.outcome === 'unlocked'
                            ? bg.isLive
                              ? 'NEW LIVE!'
                              : 'NEW BG!'
                            : `+${GACHA_BG_DUPE_GOLD} G`}
                        </span>
                        <button
                          type="button"
                          className="gacha-bg-equip-btn"
                          onClick={() => {
                            soundEngine.playUiClick();
                            onEquipLobbyBackground(bg.id);
                          }}
                        >
                          {isEq
                            ? pick({ 'zh-TW': '✓ 已套用', en: '✓ Active', ja: '✓ 適用中' })
                            : pick({ 'zh-TW': '套用於大廳', en: 'Equip', ja: '適用' })}
                        </button>
                      </div>
                    );
                  })}
            </div>

            <div className="gacha-reveal-footer">
              <button
                type="button"
                className="btn-gold"
                onClick={() => {
                  soundEngine.playUiClick();
                  voicePlayer.stop();
                  setRevealState(null);
                }}
                data-testid="gacha-reveal-close-btn"
              >
                {pick({ 'zh-TW': '確認收下', en: 'Confirm', ja: '確認' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
