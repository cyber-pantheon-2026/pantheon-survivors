import React, { useEffect, useMemo, useState } from 'react';
import type { GachaPullResult, SaveData } from '../types/game';
import { getCharacterById } from '../data/characters';
import {
  DAILY_QUEST_DEFS,
  GACHA_FIRST_CLEAR_KEYS,
  GACHA_MAX_STAR_GOLD_CONVERT,
  GACHA_MAX_STARS,
  PLAYABLE_GACHA_POOL,
  getCharacterStarBonus,
} from '../data/gacha';
import { useI18n } from '../i18n/I18nContext';
import { getCharacterStars, getGachaKeys } from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';

export interface GachaModalProps {
  save: SaveData;
  onPull: (
    count: 1 | 10,
  ) => { results: GachaPullResult[]; totalGoldConverted: number } | null;
  onClaimDailyQuest: (questId: string) => void;
  onClaimAllDailyQuests: () => void;
  onClose: () => void;
}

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
  onClaimDailyQuest,
  onClaimAllDailyQuests,
  onClose,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;
  const [revealState, setRevealState] = useState<{
    results: GachaPullResult[];
    totalGoldConverted: number;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (revealState) {
          setRevealState(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, revealState]);

  const keys = getGachaKeys(save);
  const unlockedSet = useMemo(
    () => new Set(save.unlockedCharacters),
    [save.unlockedCharacters],
  );
  const dailyQuests = save.gacha?.dailyQuests ?? [];
  const totalPulls = save.gacha?.totalPulls ?? 0;
  const unlockedCount = PLAYABLE_GACHA_POOL.filter((id) => unlockedSet.has(id)).length;

  const claimableKeysTotal = useMemo(() => {
    let total = 0;
    for (const q of dailyQuests) {
      if (!q.claimed && q.progress >= q.target) {
        total += q.rewardKeys;
      }
    }
    return total;
  }, [dailyQuests]);

  const handleSummon = (count: 1 | 10) => {
    if (keys < count) return;
    soundEngine.unlock();
    const outcome = onPull(count);
    if (!outcome) return;
    const hasNew = outcome.results.some((r) => r.outcome === 'unlocked');
    if (hasNew) {
      soundEngine.playLevelUp();
    } else {
      soundEngine.playGold();
    }
    setRevealState(outcome);
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': 'AI 娘免費鑰匙召喚與每日任務',
        en: 'Free-Key AI Heroine Summon & Daily Quests',
        ja: 'AIヒロイン無料鍵召喚・デイリー任務',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          if (revealState) setRevealState(null);
          else onClose();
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
                  'zh-TW': '100% 免費遊戲・純遊戲內鑰匙召喚',
                  en: '100% FREE-TO-PLAY · EARN KEYS IN-GAME ONLY',
                  ja: '100% 完全無料・ゲーム内鍵のみで召喚',
                })}
              </span>
            </div>
            <h2 className="modal-header__title">
              ✦{' '}
              {pick({
                'zh-TW': '星界 AI 娘召喚聖壇',
                en: 'Astral AI Heroine Summon',
                ja: '星界AIヒロイン召喚',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW':
                  '使用免費召喚鑰匙解鎖星界少女！重複抽中將提升星數（最高 ★★★★★ +30% HP/ATK），滿星自動轉化金幣。',
                en: 'Use free Summon Keys to unlock AI heroines! Duplicates grant Star Breakthroughs (up to ★5: +30% HP/ATK), and max-star pulls convert to Gold.',
                ja: '無料の召喚鍵でAIヒロインを解放！重複時は星数突破（最大★5でHP/ATK+30%）、最大突破後は自動的にゴールドへ変換されます。',
              })}
            </p>
          </div>

          <div className="gacha-header-right">
            <div
              className="gold-pill gacha-key-pill"
              title={pick({ 'zh-TW': '持有免費召喚鑰匙', en: 'Free Summon Keys', ja: '所持召喚鍵' })}
            >
              <GachaKeyIcon size={20} />
              <span>{keys.toLocaleString()}</span>
            </div>
            <div className="gold-pill">
              <span aria-hidden="true">🪙</span>
              <span>{save.gold.toLocaleString()}</span>
            </div>
            <button
              type="button"
              className="modal-close"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              aria-label={pick({ 'zh-TW': '關閉', en: 'Close', ja: '閉じる' })}
            >
              ✕
            </button>
          </div>
        </div>

        <div className="modal-body gacha-layout">
          {/* LEFT: Summon Banner & Pool */}
          <div className="gacha-altar">
            <div className="gacha-guide-strip">
              <div className="gacha-guide-chip">
                <GachaKeyIcon size={16} />
                <span>
                  {pick({
                    'zh-TW': `每關首次通關 +${GACHA_FIRST_CLEAR_KEYS} 把鑰匙`,
                    en: `First Stage Clear: +${GACHA_FIRST_CLEAR_KEYS} Keys`,
                    ja: `各ステージ初クリア +${GACHA_FIRST_CLEAR_KEYS} 鍵`,
                  })}
                </span>
              </div>
              <div className="gacha-guide-chip">
                <span>📜</span>
                <span>
                  {pick({
                    'zh-TW': '每日任務 +2 把鑰匙 / 天',
                    en: 'Daily Quests: +2 Keys / Day',
                    ja: 'デイリー任務 +2 鍵 / 日',
                  })}
                </span>
              </div>
              <div className="gacha-guide-chip">
                <span>🪙</span>
                <span>
                  {pick({
                    'zh-TW': `滿 ★${GACHA_MAX_STARS} 重複轉化 +${GACHA_MAX_STAR_GOLD_CONVERT.toLocaleString()} G`,
                    en: `Max ★${GACHA_MAX_STARS} Dupe: +${GACHA_MAX_STAR_GOLD_CONVERT.toLocaleString()} G`,
                    ja: `★${GACHA_MAX_STARS}重複時 +${GACHA_MAX_STAR_GOLD_CONVERT.toLocaleString()} G`,
                  })}
                </span>
              </div>
            </div>

            <div className="gacha-pool-head">
              <h3>
                {pick({
                  'zh-TW': `星界卡池（已解鎖 ${unlockedCount} / ${PLAYABLE_GACHA_POOL.length}）`,
                  en: `Featured Heroine Pool (${unlockedCount} / ${PLAYABLE_GACHA_POOL.length} Unlocked)`,
                  ja: `召喚ピックアップ（解放済 ${unlockedCount} / ${PLAYABLE_GACHA_POOL.length}）`,
                })}
              </h3>
              <span className="gacha-pool-hint">
                {pick({
                  'zh-TW': '✦ 未解鎖角色機率自動提升 1.5×',
                  en: '✦ Locked heroines have 1.5× rate-up',
                  ja: '✦ 未所持キャラは排出率 1.5× UP',
                })}
              </span>
            </div>

            <div className="gacha-pool-grid">
              {PLAYABLE_GACHA_POOL.map((charId) => {
                const char = getCharacterById(charId);
                const owned = unlockedSet.has(charId);
                const stars = owned ? getCharacterStars(save, charId) : 0;
                const bonus = getCharacterStarBonus(stars);
                const hpPct = Math.round((bonus.maxHpMul - 1) * 100);

                return (
                  <div
                    key={charId}
                    className={`gacha-pool-card ${owned ? 'gacha-pool-card--owned' : 'gacha-pool-card--locked'}`}
                    style={
                      {
                        '--char-primary': char.palette.primary,
                        '--char-glow': char.palette.glow,
                      } as React.CSSProperties
                    }
                  >
                    <div className="gacha-pool-card__portrait-wrap">
                      <img
                        src={`${baseUrl}${char.sprites.portrait}`}
                        alt={owned ? pick(char.name) : '???'}
                        className={`gacha-pool-card__img ${!owned ? 'gacha-pool-card__img--silhouette' : ''}`}
                      />
                      {!owned && (
                        <span className="gacha-pool-card__lock" aria-hidden="true">
                          🔒
                        </span>
                      )}
                      {owned && stars >= GACHA_MAX_STARS && (
                        <span className="gacha-pool-card__max-badge">MAX</span>
                      )}
                    </div>
                    <div className="gacha-pool-card__meta">
                      <div className="gacha-pool-card__name">
                        {owned ? pick(char.name) : '???'}
                      </div>
                      {owned ? (
                        <>
                          <div className="gacha-pool-card__stars" aria-label={`${stars} of ${GACHA_MAX_STARS} stars`}>
                            {'★'.repeat(stars)}
                            <span className="gacha-pool-card__stars-empty">
                              {'☆'.repeat(GACHA_MAX_STARS - stars)}
                            </span>
                          </div>
                          <div className="gacha-pool-card__bonus">
                            {stars > 0
                              ? `+${hpPct}% HP/ATK`
                              : pick({ 'zh-TW': '基礎解鎖 ★0', en: 'Base ★0', ja: '初期 ★0' })}
                          </div>
                        </>
                      ) : (
                        <div className="gacha-pool-card__locked-label">
                          {pick({
                            'zh-TW': '未解鎖 · 1.5× UP',
                            en: 'Locked · 1.5× UP',
                            ja: '未解放・1.5× UP',
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Summon CTA Buttons */}
            <div className="gacha-actions">
              <button
                type="button"
                className="btn-velvet gacha-pull-btn"
                disabled={keys < 1}
                onClick={() => handleSummon(1)}
              >
                <span className="gacha-pull-btn__title">
                  ✦ {pick({ 'zh-TW': '單抽召喚', en: 'Summon ×1', ja: '1回召喚' })}
                </span>
                <span className="gacha-pull-btn__cost">
                  <GachaKeyIcon size={16} /> 1
                </span>
              </button>

              <button
                type="button"
                className="btn-gold gacha-pull-btn gacha-pull-btn--ten"
                disabled={keys < 10}
                onClick={() => handleSummon(10)}
              >
                <span className="gacha-pull-btn__title">
                  ✦ {pick({ 'zh-TW': '十連召喚', en: 'Summon ×10', ja: '10連召喚' })}
                </span>
                <span className="gacha-pull-btn__cost">
                  <GachaKeyIcon size={16} /> 10
                </span>
              </button>
            </div>

            {keys < 1 && (
              <p className="gacha-empty-hint">
                {pick({
                  'zh-TW': '鑰匙不足！完成右側「每日任務」或首次通關任意關卡即可免費獲得召喚鑰匙。',
                  en: 'Not enough keys! Complete Daily Quests on the right or first-clear any stage to earn free Summon Keys.',
                  ja: '鍵が不足しています！右側のデイリー任務や各ステージ初クリアで無料召喚鍵を獲得しましょう。',
                })}
              </p>
            )}
          </div>

          {/* RIGHT: Daily Quests Panel */}
          <aside className="gacha-quests">
            <div className="gacha-quests__head">
              <div>
                <h3 className="gacha-quests__title">
                  📜{' '}
                  {pick({
                    'zh-TW': '每日免費鑰匙任務',
                    en: 'Daily Free Key Quests',
                    ja: 'デイリー無料鍵任務',
                  })}
                </h3>
                <span className="gacha-quests__sub">
                  {pick({
                    'zh-TW': '每日午夜重置 · 共可領取 2 把鑰匙',
                    en: 'Resets daily at midnight · 2 Keys/day',
                    ja: '毎日0時リセット・1日計2本獲得',
                  })}
                </span>
              </div>

              {claimableKeysTotal > 0 && (
                <button
                  type="button"
                  className="btn-gold gacha-claim-all-btn"
                  onClick={() => {
                    soundEngine.unlock();
                    soundEngine.playGold();
                    onClaimAllDailyQuests();
                  }}
                >
                  {pick({
                    'zh-TW': `一鍵領取 (+${claimableKeysTotal})`,
                    en: `Claim All (+${claimableKeysTotal})`,
                    ja: `一括受取 (+${claimableKeysTotal})`,
                  })}
                </button>
              )}
            </div>

            <div className="gacha-quest-list">
              {DAILY_QUEST_DEFS.map((def) => {
                const prog = dailyQuests.find((q) => q.id === def.id);
                const current = Math.min(def.target, prog?.progress ?? 0);
                const pct = Math.max(0, Math.min(100, Math.round((current / def.target) * 100)));
                const claimed = Boolean(prog?.claimed);
                const ready = !claimed && current >= def.target;

                return (
                  <div
                    key={def.id}
                    className={`gacha-quest-card ${ready ? 'gacha-quest-card--ready' : ''} ${
                      claimed ? 'gacha-quest-card--claimed' : ''
                    }`}
                  >
                    <div className="gacha-quest-card__top">
                      <span className="gacha-quest-card__icon" aria-hidden="true">
                        {def.icon}
                      </span>
                      <div className="gacha-quest-card__info">
                        <div className="gacha-quest-card__title">{pick(def.title)}</div>
                        <div className="gacha-quest-card__desc">{pick(def.description)}</div>
                      </div>
                    </div>

                    <div className="gacha-quest-card__bar-row">
                      <div className="gacha-quest-bar">
                        <div className="gacha-quest-bar__fill" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="gacha-quest-card__nums">
                        {current.toLocaleString()} / {def.target.toLocaleString()}
                      </span>
                    </div>

                    <div className="gacha-quest-card__bottom">
                      <span className="gacha-quest-reward">
                        <GachaKeyIcon size={15} /> +{def.rewardKeys}{' '}
                        {pick({ 'zh-TW': '鑰匙', en: 'Key', ja: '鍵' })}
                      </span>

                      {claimed ? (
                        <span className="status-badge">
                          ✓ {pick({ 'zh-TW': '今日已領取', en: 'CLAIMED', ja: '受取済' })}
                        </span>
                      ) : ready ? (
                        <button
                          type="button"
                          className="btn-gold gacha-quest-claim-btn"
                          onClick={() => {
                            soundEngine.unlock();
                            soundEngine.playGold();
                            onClaimDailyQuest(def.id);
                          }}
                        >
                          {pick({
                            'zh-TW': `領取 +${def.rewardKeys}`,
                            en: `Claim +${def.rewardKeys}`,
                            ja: `受取 +${def.rewardKeys}`,
                          })}{' '}
                          <GachaKeyIcon size={14} />
                        </button>
                      ) : (
                        <span className="gacha-quest-pending">
                          {pick({ 'zh-TW': '進行中', en: 'In Progress', ja: '進行中' })}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>

        <div className="modal-footer">
          <div className="shop-summary">
            <span>
              {pick({ 'zh-TW': '累計召喚次數', en: 'Total Summons', ja: '累計召喚回数' })}:{' '}
              <strong>{totalPulls.toLocaleString()}</strong>
            </span>
            <span>·</span>
            <span>
              {pick({ 'zh-TW': '已解鎖少女', en: 'Heroines Unlocked', ja: '解放済ヒロイン' })}:{' '}
              <strong>
                {unlockedCount} / {PLAYABLE_GACHA_POOL.length}
              </strong>
            </span>
          </div>
          <button
            type="button"
            className="btn-velvet"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
          >
            {pick({ 'zh-TW': '返回', en: 'Close', ja: '閉じる' })}
          </button>
        </div>

        {/* DRAMATIC SUMMON REVEAL OVERLAY */}
        {revealState && (
          <div
            className="gacha-reveal-overlay"
            role="dialog"
            aria-modal="true"
            aria-label={pick({ 'zh-TW': '召喚結果', en: 'Summon Results', ja: '召喚結果' })}
          >
            <div className="gacha-reveal-box">
              <div className="gacha-reveal-box__head">
                <h3 className="gacha-reveal-box__title">
                  ✦{' '}
                  {pick({
                    'zh-TW':
                      revealState.results.length > 1
                        ? '星界十連召喚結果'
                        : '星界召喚結果',
                    en:
                      revealState.results.length > 1
                        ? '10× Astral Summon Results'
                        : 'Astral Summon Result',
                    ja:
                      revealState.results.length > 1
                        ? '星界10連召喚結果'
                        : '星界召喚結果',
                  })}{' '}
                  ✦
                </h3>
                {revealState.totalGoldConverted > 0 && (
                  <span className="gacha-reveal-gold-pill">
                    🪙 +{revealState.totalGoldConverted.toLocaleString()} G{' '}
                    {pick({ 'zh-TW': '滿星轉化', en: 'Max-Star Convert', ja: '最大星変換' })}
                  </span>
                )}
              </div>

              <div
                className={`gacha-reveal-grid ${
                  revealState.results.length === 1 ? 'gacha-reveal-grid--single' : ''
                }`}
              >
                {revealState.results.map((res, idx) => {
                  const char = getCharacterById(res.characterId);
                  const afterBonus = getCharacterStarBonus(res.starsAfter);
                  const hpGain = Math.round((afterBonus.maxHpMul - 1) * 100);
                  const spdGain = Math.round((afterBonus.speedMul - 1) * 100);

                  return (
                    <div
                      key={`${res.characterId}-${idx}`}
                      className={`gacha-reveal-card gacha-reveal-card--${res.outcome}`}
                      style={
                        {
                          '--reveal-delay': `${idx * 55}ms`,
                          '--char-glow': char.palette.glow,
                          '--char-primary': char.palette.primary,
                        } as React.CSSProperties
                      }
                    >
                      <div className="gacha-reveal-card__badge">
                        {res.outcome === 'unlocked' &&
                          pick({
                            'zh-TW': '✨ NEW! 新角色解鎖',
                            en: '✨ NEW! UNLOCKED',
                            ja: '✨ NEW! 新規解放',
                          })}
                        {res.outcome === 'star_up' &&
                          pick({
                            'zh-TW': `★ 星數突破 (★${res.starsBefore} → ★${res.starsAfter})`,
                            en: `★ STAR UP (★${res.starsBefore} → ★${res.starsAfter})`,
                            ja: `★ 星数突破 (★${res.starsBefore} → ★${res.starsAfter})`,
                          })}
                        {res.outcome === 'max_star_gold' &&
                          pick({
                            'zh-TW': `🪙 滿 5 星轉化 (+${res.goldConverted.toLocaleString()} G)`,
                            en: `🪙 MAX ★5 (+${res.goldConverted.toLocaleString()} G)`,
                            ja: `🪙 ★5変換 (+${res.goldConverted.toLocaleString()} G)`,
                          })}
                      </div>

                      <div className="gacha-reveal-card__portrait">
                        <img
                          src={`${baseUrl}${char.sprites.portrait}`}
                          alt={pick(char.name)}
                        />
                      </div>

                      <div className="gacha-reveal-card__name">{pick(char.name)}</div>

                      {res.outcome === 'star_up' && (
                        <div className="gacha-reveal-card__stat-gain">
                          HP/ATK +{hpGain}% · SPD/AREA +{spdGain}%
                        </div>
                      )}
                      {res.outcome === 'unlocked' && (
                        <div className="gacha-reveal-card__stat-gain">
                          {pick(char.epithet)}
                        </div>
                      )}
                      {res.outcome === 'max_star_gold' && (
                        <div className="gacha-reveal-card__stat-gain">
                          ★★★★★ MAX
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="gacha-reveal-box__actions">
                {keys >= (revealState.results.length > 1 ? 10 : 1) && (
                  <button
                    type="button"
                    className="btn-velvet"
                    onClick={() => handleSummon(revealState.results.length > 1 ? 10 : 1)}
                  >
                    <GachaKeyIcon size={15} />{' '}
                    {revealState.results.length > 1
                      ? pick({ 'zh-TW': '再十連一次 (10)', en: 'Summon ×10 Again', ja: 'もう一度10連 (10)' })
                      : pick({ 'zh-TW': '再抽一次 (1)', en: 'Summon ×1 Again', ja: 'もう一度召喚 (1)' })}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-gold"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setRevealState(null);
                  }}
                >
                  {pick({ 'zh-TW': '確認收下', en: 'Confirm', ja: '受け取る' })}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
