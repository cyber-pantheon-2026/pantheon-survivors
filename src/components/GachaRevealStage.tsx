import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BackgroundGachaPullResult,
  CharacterId,
  GachaPullResult,
  LobbyBackgroundId,
  LocalizedText,
  MusicGachaPullResult,
  SaveData,
  SkinGachaPullResult,
  SkinId,
} from '../types/game';
import { getCharacterById } from '../data/characters';
import { GACHA_MAX_STAR_GOLD_CONVERT } from '../data/gacha';
import { GACHA_BG_DUPE_GOLD, getLobbyBackgroundById } from '../data/lobbyBackgrounds';
import { GACHA_SKIN_DUPE_GOLD, getSkinById } from '../data/skins';
import { getJukeboxTrackById } from '../data/bgmTracks';
import { useI18n } from '../i18n/I18nContext';
import { getEquippedLobbyBackground, getEquippedMenuBgm, getEquippedSkin } from '../systems/saveManager';
import { bgmEngine } from '../systems/bgmEngine';
import { soundEngine } from '../systems/soundEngine';
import { voicePlayer } from '../systems/voicePlayer';
import '../styles/jukebox_gacha_v2.css';

export type GachaRevealPayload =
  | {
      kind: 'character';
      results: GachaPullResult[];
      totalGoldConverted: number;
    }
  | {
      kind: 'background';
      results: BackgroundGachaPullResult[];
      totalGoldConverted: number;
    }
  | {
      kind: 'skin';
      results: SkinGachaPullResult[];
      totalGoldConverted: number;
    }
  | {
      kind: 'music';
      results: MusicGachaPullResult[];
      totalGoldConverted: number;
    };

interface NormalizedRevealCard {
  index: number;
  kind: GachaRevealPayload['kind'];
  rarity: 'sr' | 'ssr' | 'ur';
  /** 'gold' for all characters & standard pulls; 'rainbow' for ultra-rare UR LIVE BG / UR Skin / UR Music */
  frameTier: 'gold' | 'rainbow';
  isNew: boolean;
  isStarUp: boolean;
  isDuplicateGold: boolean;
  shouldHolyFlash: boolean;
  title: LocalizedText;
  subtitle: LocalizedText;
  tagText: string;
  goldConverted: number;
  imageUrl?: string;
  fallbackImageUrl?: string;
  videoUrl?: string;
  heroManifestKey?: string;
  characterId?: CharacterId;
  backgroundId?: LobbyBackgroundId;
  skinId?: SkinId;
  trackId?: string;
  accentColor: string;
}

interface HeroManifestMap {
  [key: string]: {
    idle?: string;
    click?: string;
    click_like?: string;
  };
}

export interface GachaRevealStageProps {
  save: SaveData;
  payload: GachaRevealPayload;
  onEquipLobbyBackground: (bgId: LobbyBackgroundId) => void;
  onEquipSkin?: (characterId: CharacterId, skinId: SkinId | null) => void;
  onEquipMenuBgm?: (trackId: string) => void;
  onClose: () => void;
}

type FlashPhase = 'idle' | 'charging' | 'flash_in' | 'showcase';

export const GachaRevealStage: React.FC<GachaRevealStageProps> = ({
  save,
  payload,
  onEquipLobbyBackground,
  onEquipSkin,
  onEquipMenuBgm,
  onClose,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;

  const [heroVideosMap, setHeroVideosMap] = useState<HeroManifestMap>({});
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const [flashPhase, setFlashPhase] = useState<FlashPhase>('idle');
  const [showcaseCardIdx, setShowcaseCardIdx] = useState<number | null>(null);
  const [flashOutActive, setFlashOutActive] = useState<boolean>(false);
  const [skipShowcaseMode, setSkipShowcaseMode] = useState<boolean>(false);
  const [activeVoiceQuote, setActiveVoiceQuote] = useState<{
    charId: CharacterId;
    subtitle: LocalizedText;
  } | null>(null);
  const [showcaseVideoFailed, setShowcaseVideoFailed] = useState<boolean>(false);

  const timerRef = useRef<number[]>([]);
  const clearAllTimers = useCallback(() => {
    for (const id of timerRef.current) window.clearTimeout(id);
    timerRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timerRef.current.push(id);
    return id;
  }, []);

  // Load 60FPS transparent hero WebM manifest once
  useEffect(() => {
    let cancelled = false;
    fetch(`${baseUrl}assets/lobby/heroes/manifest.json`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { heroes?: HeroManifestMap } | null) => {
        if (!cancelled && data?.heroes) setHeroVideosMap(data.heroes);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [baseUrl]);

  // Normalize any of the 4 banner payloads into unified visual cards
  const cards = useMemo<NormalizedRevealCard[]>(() => {
    if (payload.kind === 'character') {
      return payload.results.map((r, index) => {
        const ch = getCharacterById(r.characterId);
        const isNew = r.outcome === 'unlocked';
        const isStarUp = r.outcome === 'star_up';
        const isDuplicateGold = !isNew && !isStarUp;
        return {
          index,
          kind: 'character',
          rarity: isNew ? 'ur' : 'ssr',
          frameTier: 'gold', // All heroines use the rich ornate metallic gold frame
          isNew,
          isStarUp,
          isDuplicateGold,
          shouldHolyFlash: isNew,
          title: ch.name,
          subtitle: ch.epithet,
          tagText: isNew
            ? 'NEW HEROINE!'
            : isStarUp
            ? `★${r.starsBefore} → ★${r.starsAfter}`
            : `🪙 +${(r.goldConverted || GACHA_MAX_STAR_GOLD_CONVERT).toLocaleString()} G`,
          goldConverted: r.goldConverted || 0,
          imageUrl: `${baseUrl}${ch.sprites.portrait}`,
          heroManifestKey: r.characterId,
          characterId: r.characterId,
          accentColor: '#c084fc',
        };
      });
    }

    if (payload.kind === 'background') {
      return payload.results.map((r, index) => {
        const bg = getLobbyBackgroundById(r.backgroundId);
        const isNew = r.outcome === 'unlocked';
        const rarity: 'sr' | 'ssr' | 'ur' = bg.isLive ? 'ur' : bg.rarity === 'ssr' ? 'ssr' : 'sr';
        return {
          index,
          kind: 'background',
          rarity,
          frameTier: bg.isLive ? 'rainbow' : 'gold', // UR LIVE animated BGs get animated prismatic rainbow frame!
          isNew,
          isStarUp: false,
          isDuplicateGold: !isNew,
          shouldHolyFlash: isNew || bg.isLive,
          title: bg.name,
          subtitle: bg.description,
          tagText: isNew
            ? bg.isLive
              ? 'NEW UR LIVE!'
              : `NEW ${bg.rarity.toUpperCase()}!`
            : `🪙 +${(r.goldConverted || GACHA_BG_DUPE_GOLD).toLocaleString()} G`,
          goldConverted: r.goldConverted || 0,
          imageUrl: `${baseUrl}${bg.imagePath}`,
          videoUrl: bg.videoPath ? `${baseUrl}${bg.videoPath}` : undefined,
          backgroundId: r.backgroundId,
          accentColor: bg.accentColor,
        };
      });
    }

    if (payload.kind === 'skin') {
      return payload.results.map((r, index) => {
        const sk = getSkinById(r.skinId);
        const ch = sk ? getCharacterById(sk.characterId) : getCharacterById('gemini');
        const isNew = r.outcome === 'unlocked';
        const rarity: 'sr' | 'ssr' | 'ur' =
          sk?.rarity === 'UR' ? 'ur' : sk?.rarity === 'SSR' ? 'ssr' : 'sr';
        return {
          index,
          kind: 'skin',
          rarity,
          frameTier: rarity === 'ur' ? 'rainbow' : 'gold', // UR Skins (e.g. gemini_maid) get prismatic rainbow frame!
          isNew,
          isStarUp: false,
          isDuplicateGold: !isNew,
          shouldHolyFlash: isNew || rarity === 'ur',
          title: sk?.name ?? ch.name,
          subtitle: sk?.description ?? ch.epithet,
          tagText: isNew
            ? `NEW ${sk?.rarity ?? 'UR'} SKIN!`
            : `🪙 +${(r.goldConverted || GACHA_SKIN_DUPE_GOLD).toLocaleString()} G`,
          goldConverted: r.goldConverted || 0,
          imageUrl: sk ? `${baseUrl}${sk.portraitPath}` : `${baseUrl}${ch.sprites.portrait}`,
          fallbackImageUrl: `${baseUrl}${ch.sprites.portrait}`,
          heroManifestKey: sk?.lobbyHeroKey ?? sk?.characterId,
          characterId: sk?.characterId ?? 'gemini',
          skinId: r.skinId,
          accentColor: sk?.accentColor ?? '#fb7299',
        };
      });
    }

    return payload.results.map((r, index) => {
      const tr = getJukeboxTrackById(r.trackId);
      const isNew = r.outcome === 'unlocked';
      const rarity: 'sr' | 'ssr' | 'ur' = tr.rarity ?? 'sr';
      return {
        index,
        kind: 'music',
        rarity,
        frameTier: rarity === 'ur' ? 'rainbow' : 'gold', // UR rare OSTs get prismatic rainbow frame!
        isNew,
        isStarUp: false,
        isDuplicateGold: !isNew,
        shouldHolyFlash: isNew || rarity === 'ur',
        title: tr.title,
        subtitle: tr.subtitle,
        tagText: isNew
          ? `NEW ${rarity.toUpperCase()} BGM!`
          : `🪙 +${r.goldConverted.toLocaleString()} G`,
        goldConverted: r.goldConverted || 0,
        trackId: tr.id,
        accentColor: tr.accentColor,
      };
    });
  }, [baseUrl, payload]);

  const triggerVoiceForCard = useCallback(
    (card: NormalizedRevealCard) => {
      if (card.characterId) {
        const { subtitle } = voicePlayer.playClip(
          card.characterId,
          'summon',
          save.settings.volume ?? 0.85,
          save.settings.muted ?? false,
        );
        setActiveVoiceQuote({ charId: card.characterId, subtitle });
      } else if (card.trackId) {
        bgmEngine.playTrackById(card.trackId);
        setActiveVoiceQuote(null);
      } else {
        setActiveVoiceQuote(null);
      }
    },
    [save.settings.muted, save.settings.volume],
  );

  // Staggered top-left -> bottom-right card flip engine
  useEffect(() => {
    if (flashPhase !== 'idle') return undefined;
    if (revealedCount >= cards.length) return undefined;

    const nextCard = cards[revealedCount];
    const delayMs = revealedCount === 0 ? 220 : 250;

    const id = schedule(() => {
      if (nextCard.shouldHolyFlash && !skipShowcaseMode) {
        // Phase 1: Card trembles with golden/rainbow light
        setShowcaseCardIdx(nextCard.index);
        setShowcaseVideoFailed(false);
        setFlashPhase('charging');
        soundEngine.playLevelUp();

        // Phase 2: Holy pure-white flash expands to blind screen (Fade-in pure white!)
        schedule(() => {
          setFlashPhase('flash_in');
        }, 440);

        // Phase 3: Bang! White flash fades out into full-screen unlock showcase!
        schedule(() => {
          setFlashPhase('showcase');
          setFlashOutActive(true);
          setRevealedCount((c) => Math.max(c, nextCard.index + 1));
          triggerVoiceForCard(nextCard);
          schedule(() => setFlashOutActive(false), 540);
        }, 780);
      } else {
        // Crisp direct flip for duplicates / standard cards (no full-screen interrupt)
        if (nextCard.isDuplicateGold) {
          soundEngine.playGold();
        } else {
          soundEngine.playUiClick();
        }
        setRevealedCount((c) => c + 1);
      }
    }, delayMs);

    return () => window.clearTimeout(id);
  }, [cards, flashPhase, revealedCount, schedule, skipShowcaseMode, triggerVoiceForCard]);

  useEffect(() => {
    return () => {
      clearAllTimers();
      voicePlayer.stop();
    };
  }, [clearAllTimers]);

  const handleContinueFromShowcase = () => {
    soundEngine.playUiClick();
    voicePlayer.stop();
    setFlashPhase('idle');
    setShowcaseCardIdx(null);
    setFlashOutActive(false);
  };

  const handleSkipAll = () => {
    clearAllTimers();
    soundEngine.playGold();
    voicePlayer.stop();
    setSkipShowcaseMode(true);
    setFlashPhase('idle');
    setShowcaseCardIdx(null);
    setFlashOutActive(false);
    setRevealedCount(cards.length);
  };

  const allRevealed = revealedCount >= cards.length && flashPhase === 'idle';
  const showcaseCard = showcaseCardIdx !== null ? cards[showcaseCardIdx] ?? null : null;

  const equippedBgId = getEquippedLobbyBackground(save);
  const equippedMenuBgmId = getEquippedMenuBgm(save);

  // Resolve 60FPS transparent WebM URL for showcase character/skin if available
  const showcaseHeroWebmUrl = useMemo(() => {
    if (!showcaseCard?.heroManifestKey) return null;
    const entry = heroVideosMap[showcaseCard.heroManifestKey];
    const rel = entry?.click_like ?? entry?.click ?? entry?.idle;
    if (!rel) return null;
    return `${baseUrl}${rel.replace(/^\.\//, '')}`;
  }, [baseUrl, heroVideosMap, showcaseCard]);

  return (
    <div
      className="gacha-frameless-stage"
      data-testid="gacha-reveal-overlay"
      role="dialog"
      aria-modal="true"
    >
      {/* Live Looping Astral Summon Gate Video Backdrop + Soft Darkening Veil */}
      <video
        className="gacha-frameless-bg-video"
        src={`${baseUrl}assets/gacha/gacha_summon_15s.mp4`}
        poster={`${baseUrl}assets/gacha/gacha_poster.jpg`}
        autoPlay
        loop
        muted
        playsInline
        aria-hidden="true"
      />
      <div className="gacha-frameless-bg-veil" aria-hidden="true" />
      <div className="gacha-frameless-nebula" aria-hidden="true" />

      {/* Minimal Floating Top Header */}
      <header className="gacha-frameless-top">
        <div className="gacha-frameless-top__title">
          ✦{' '}
          {payload.kind === 'character'
            ? pick({ 'zh-TW': '星界召喚・角色降臨', en: 'ASTRAL SUMMON · HEROINE ARRIVAL', ja: '星界召喚・ヒロイン降臨' })
            : payload.kind === 'background'
            ? pick({ 'zh-TW': '星界召喚・大廳景緻', en: 'ASTRAL SUMMON · LOBBY SCENERY', ja: '星界召喚・ロビー背景' })
            : payload.kind === 'skin'
            ? pick({ 'zh-TW': '星界召喚・限定時裝', en: 'ASTRAL SUMMON · EXCLUSIVE SKIN', ja: '星界召喚・限定スキン' })
            : pick({ 'zh-TW': '星界召喚・星穹樂章', en: 'ASTRAL SUMMON · ASTRAL OST', ja: '星界召喚・星穹楽曲' })}
        </div>

        {allRevealed && payload.totalGoldConverted > 0 && (
          <div className="gacha-dupe-gold-pill" data-testid="gacha-dupe-gold-pill">
            🪙{' '}
            {pick({
              'zh-TW': `重複折算 +${payload.totalGoldConverted.toLocaleString()} G`,
              en: `Dupe Converted +${payload.totalGoldConverted.toLocaleString()} G`,
              ja: `重複変換 +${payload.totalGoldConverted.toLocaleString()} G`,
            })}
          </div>
        )}
      </header>

      {/* Floating Frameless 2×5 Card Matrix (or Single Hero Centerpiece) */}
      <div
        className={`gacha-flip-grid ${cards.length === 1 ? 'gacha-flip-grid--single' : ''}`}
        data-testid="gacha-flip-grid"
      >
        {cards.map((card) => {
          const isFlipped = card.index < revealedCount;
          const isCharging = flashPhase === 'charging' && showcaseCardIdx === card.index;
          const isEquippedBg = card.backgroundId && equippedBgId === card.backgroundId;
          const isEquippedSk =
            card.skinId && card.characterId && getEquippedSkin(save, card.characterId) === card.skinId;
          const isEquippedBgm = card.trackId && equippedMenuBgmId === card.trackId;

          return (
            <div
              key={`${card.kind}-${card.index}`}
              className={`gacha-flip-card gacha-flip-card--${card.rarity} gacha-frame--${card.frameTier} ${isFlipped ? 'is-flipped' : ''} ${
                isCharging ? 'is-charging' : ''
              } ${card.isNew ? 'is-new' : ''}`}
              style={{ ['--card-accent' as string]: card.accentColor }}
              onClick={() => {
                if (!isFlipped) return;
                triggerVoiceForCard(card);
              }}
            >
              <div className="gacha-flip-card__inner">
                {/* CARD BACK (pre-flip with ornate metallic gold / prismatic rainbow border) */}
                <div className="gacha-flip-card__back">
                  <div className="gacha-card-frame-shell">
                    <span className="gacha-card-corner gacha-card-corner--tl" aria-hidden="true" />
                    <span className="gacha-card-corner gacha-card-corner--tr" aria-hidden="true" />
                    <span className="gacha-card-corner gacha-card-corner--bl" aria-hidden="true" />
                    <span className="gacha-card-corner gacha-card-corner--br" aria-hidden="true" />
                    <div className="gacha-card-back-crest">✦</div>
                    <span className="gacha-card-back-label">CYBER PANTHEON</span>
                  </div>
                </div>

                {/* CARD FRONT (thick ornate double-layer gold / animated rainbow jewel card) */}
                <div className="gacha-flip-card__front">
                  <div className="gacha-card-frame-shell gacha-card-frame-shell--front">
                    <span className="gacha-card-corner gacha-card-corner--tl" aria-hidden="true" />
                    <span className="gacha-card-corner gacha-card-corner--tr" aria-hidden="true" />
                    <span className="gacha-card-corner gacha-card-corner--bl" aria-hidden="true" />
                    <span className="gacha-card-corner gacha-card-corner--br" aria-hidden="true" />
                    <div className="gacha-card-sheen" aria-hidden="true" />

                    <span className={`gacha-card-rarity-tag gacha-card-rarity-tag--${card.rarity}`}>
                      {card.rarity.toUpperCase()}
                    </span>

                    {card.isNew && <span className="gacha-card-new-badge">NEW</span>}

                    <div className="gacha-card-art">
                      {card.kind === 'music' ? (
                        <div className="gacha-card-vinyl">🎵</div>
                      ) : (
                        <img
                          src={card.imageUrl}
                          alt={pick(card.title)}
                          onError={(e) => {
                            if (card.fallbackImageUrl) e.currentTarget.src = card.fallbackImageUrl;
                          }}
                        />
                      )}
                    </div>

                    <div className="gacha-card-meta">
                      <strong className="gacha-card-name">{pick(card.title).split('（')[0]}</strong>
                      <span className={`gacha-card-outcome ${card.isDuplicateGold ? 'is-gold' : ''}`}>
                        {card.tagText}
                      </span>
                    </div>

                    {/* Floating Dupe-to-Gold sparkle toast on card */}
                    {isFlipped && card.isDuplicateGold && (
                      <span className="gacha-card-dupe-spark" aria-hidden="true">
                        ✨ +{card.goldConverted.toLocaleString()}G
                      </span>
                    )}

                    {/* Quick Equip button once all cards are flipped */}
                    {allRevealed && card.backgroundId && (
                      <button
                        type="button"
                        className="gacha-card-mini-equip"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playUiClick();
                          onEquipLobbyBackground(card.backgroundId!);
                        }}
                      >
                        {isEquippedBg
                          ? pick({ 'zh-TW': '✓ 已套用', en: '✓ Active', ja: '✓ 適用中' })
                          : pick({ 'zh-TW': '套用大廳', en: 'Equip', ja: '適用' })}
                      </button>
                    )}

                    {allRevealed && card.skinId && card.characterId && onEquipSkin && (
                      <button
                        type="button"
                        className="gacha-card-mini-equip"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playUiClick();
                          onEquipSkin(card.characterId!, card.skinId!);
                        }}
                      >
                        {isEquippedSk
                          ? pick({ 'zh-TW': '✓ 已換裝', en: '✓ Equipped', ja: '✓ 装備中' })
                          : pick({ 'zh-TW': '立即換裝', en: 'Equip', ja: '着替える' })}
                      </button>
                    )}

                    {allRevealed && card.trackId && onEquipMenuBgm && (
                      <button
                        type="button"
                        className="gacha-card-mini-equip"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playUiClick();
                          bgmEngine.setPreferredLobbyTrack(card.trackId!);
                          onEquipMenuBgm(card.trackId!);
                        }}
                      >
                        {isEquippedBgm
                          ? pick({ 'zh-TW': '✓ 大廳中', en: '✓ Active', ja: '✓ 設定中' })
                          : pick({ 'zh-TW': '設為BGM', en: 'Set BGM', ja: 'BGM設定' })}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle Floating Voice Quote Subtitle on Summary */}
      {allRevealed && activeVoiceQuote && (
        <div className="gacha-frameless-quote" data-testid="gacha-voice-banner">
          <span className="gacha-frameless-quote__ja">{activeVoiceQuote.subtitle.ja}</span>
          <span className="gacha-frameless-quote__loc">{pick(activeVoiceQuote.subtitle)}</span>
        </div>
      )}

      {/* Frameless Glowing Bottom Action Bar (Skip / Confirm) */}
      <footer className="gacha-frameless-footer">
        {!allRevealed ? (
          <button
            type="button"
            className="gacha-glow-btn gacha-glow-btn--skip"
            onClick={handleSkipAll}
            data-testid="gacha-flip-skip-btn"
          >
            ⏭ {pick({ 'zh-TW': '跳過翻牌（Skip）', en: 'Skip Flip', ja: 'スキップ' })}
          </button>
        ) : (
          <button
            type="button"
            className="gacha-glow-btn gacha-glow-btn--confirm"
            onClick={() => {
              soundEngine.playUiClick();
              voicePlayer.stop();
              onClose();
            }}
            data-testid="gacha-reveal-close-btn"
          >
            ✦ {pick({ 'zh-TW': '確認收下', en: 'Confirm', ja: '確認' })}
          </button>
        )}
      </footer>

      {/* FULL-SCREEN HOLY LIGHT FLASH ("BLINDING WHITE BANG!") */}
      {(flashPhase === 'flash_in' || flashOutActive) && (
        <div
          className={`gacha-holy-flash ${flashPhase === 'flash_in' ? 'is-blinding' : 'is-fading-out'}`}
          data-testid="gacha-holy-flash"
          aria-hidden="true"
        />
      )}

      {/* FULL-SCREEN EXCLUSIVE FIRST-UNLOCK / UR SHOWCASE (BANG! DIRECT CUT) */}
      {flashPhase === 'showcase' && showcaseCard && (
        <div
          className="gacha-unlock-showcase"
          data-testid="gacha-unlock-showcase"
          style={{ ['--showcase-accent' as string]: showcaseCard.accentColor }}
        >
          {/* Radiant Rotating Astral Sunburst Rays */}
          <div className="gacha-unlock-rays" aria-hidden="true" />

          {/* Visual Centerpiece by Type */}
          {showcaseCard.kind === 'background' ? (
            showcaseCard.videoUrl && !showcaseVideoFailed ? (
              <video
                className="gacha-unlock-bg-media"
                src={showcaseCard.videoUrl}
                poster={showcaseCard.imageUrl}
                autoPlay
                loop
                muted
                playsInline
                onError={() => setShowcaseVideoFailed(true)}
              />
            ) : (
              <img className="gacha-unlock-bg-media is-kenburns" src={showcaseCard.imageUrl} alt={pick(showcaseCard.title)} />
            )
          ) : showcaseCard.kind === 'music' ? (
            <div className="gacha-unlock-music-deck">
              <div className="gacha-unlock-vinyl">✦</div>
              <div className="gacha-unlock-bars" aria-hidden="true">
                {Array.from({ length: 14 }).map((_, i) => (
                  <span key={i} style={{ animationDelay: `${(i * 0.08).toFixed(2)}s` }} />
                ))}
              </div>
            </div>
          ) : showcaseHeroWebmUrl && !showcaseVideoFailed ? (
            <video
              className="gacha-unlock-hero-media"
              src={showcaseHeroWebmUrl}
              autoPlay
              loop
              muted
              playsInline
              onError={() => setShowcaseVideoFailed(true)}
            />
          ) : (
            <img
              className="gacha-unlock-hero-media"
              src={showcaseCard.imageUrl}
              alt={pick(showcaseCard.title)}
              onError={(e) => {
                if (showcaseCard.fallbackImageUrl) e.currentTarget.src = showcaseCard.fallbackImageUrl;
              }}
            />
          )}

          {/* Frameless Cinematic Title & Voice Overlay */}
          <div className="gacha-unlock-caption">
            <div className="gacha-unlock-badges">
              <span className={`gacha-unlock-rarity gacha-unlock-rarity--${showcaseCard.rarity}`}>
                ★ {showcaseCard.rarity.toUpperCase()}
              </span>
              {showcaseCard.isNew && <span className="gacha-unlock-new">NEW UNLOCK!</span>}
            </div>
            <h2 className="gacha-unlock-title">{pick(showcaseCard.title)}</h2>
            <p className="gacha-unlock-sub">{pick(showcaseCard.subtitle)}</p>

            {activeVoiceQuote && (
              <div className="gacha-unlock-quote">
                <div className="gacha-unlock-quote__ja">{activeVoiceQuote.subtitle.ja}</div>
                <div className="gacha-unlock-quote__loc">{pick(activeVoiceQuote.subtitle)}</div>
              </div>
            )}

            <div className="gacha-unlock-actions">
              <button
                type="button"
                className="gacha-glow-btn gacha-glow-btn--confirm"
                onClick={handleContinueFromShowcase}
                data-testid="gacha-showcase-continue-btn"
              >
                ▶ {pick({ 'zh-TW': '繼續翻牌', en: 'Continue', ja: '次へ進む' })}
              </button>
              <button
                type="button"
                className="gacha-glow-btn gacha-glow-btn--skip"
                onClick={handleSkipAll}
                data-testid="gacha-showcase-skip-all-btn"
              >
                ⏭ {pick({ 'zh-TW': '跳過全部', en: 'Skip All', ja: 'すべてスキップ' })}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
