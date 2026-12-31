import React, { useEffect, useMemo, useState } from 'react';
import type {
  AccountProgress,
  LocalizedText,
  SaveData,
  ShopItemId,
  WeaponDef,
} from '../types/game';
import { getCharacterById } from '../data/characters';
import { getShopItemById } from '../data/shop';
import { FUSION_RECIPE_LIST, PASSIVES, WEAPONS } from '../data/weapons';
import { useI18n } from '../i18n/I18nContext';
import { soundEngine } from '../systems/soundEngine';

export interface GuideModalProps {
  save: SaveData;
  account: AccountProgress;
  onOpenShop?: () => void;
  onOpenGacha?: () => void;
  onClose: () => void;
}

type GuideTab = 'weapons' | 'fusions' | 'bosses';
type WeaponSubFilter = 'all' | 'signature' | 'core' | 'ai_skill';

const STATUS_LABELS: Record<string, LocalizedText> = {
  burn: { 'zh-TW': '灼燒 Burn', en: 'Burn', ja: '燃焼' },
  freeze: { 'zh-TW': '冰凍 Freeze', en: 'Freeze', ja: '凍結' },
  bleed: { 'zh-TW': '流血 Bleed', en: 'Bleed', ja: '出血' },
  shock: { 'zh-TW': '感電 Shock', en: 'Shock', ja: '感電' },
  vortex: { 'zh-TW': '牽引 Vortex', en: 'Vortex', ja: '牽引' },
};

export const GuideModal: React.FC<GuideModalProps> = ({
  save,
  account,
  onOpenShop,
  onOpenGacha,
  onClose,
}) => {
  const { pick } = useI18n();
  const [activeTab, setActiveTab] = useState<GuideTab>('weapons');
  const [weaponFilter, setWeaponFilter] = useState<WeaponSubFilter>('all');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const ownedShopSet = useMemo(
    () => new Set<ShopItemId>(save.shop?.owned ?? []),
    [save.shop?.owned],
  );

  const allWeapons: WeaponDef[] = useMemo(() => Object.values(WEAPONS), []);

  const filteredWeapons = useMemo(() => {
    return allWeapons.filter((w) => {
      if (weaponFilter === 'signature') return w.isSignature;
      if (weaponFilter === 'ai_skill') return Boolean(w.shopUnlockId);
      if (weaponFilter === 'core') return !w.isSignature && !w.shopUnlockId;
      return true;
    });
  }, [allWeapons, weaponFilter]);

  const weaponCounts = useMemo(() => {
    let sig = 0;
    let ai = 0;
    let core = 0;
    for (const w of allWeapons) {
      if (w.isSignature) sig += 1;
      else if (w.shopUnlockId) ai += 1;
      else core += 1;
    }
    return { all: allWeapons.length, signature: sig, core, ai_skill: ai };
  }, [allWeapons]);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '星界圖鑑與玩法指南',
        en: 'Pantheon Encyclopedia & Guide',
        ja: '星界図鑑・攻略ガイド',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-panel modal-panel--wide guide-modal panel-themed panel-themed--guide"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_shop.webp")` }}
        data-testid="guide-modal"
      >
        <div className="modal-header">
          <div>
            <h2 className="modal-header__title">
              📖{' '}
              {pick({
                'zh-TW': '星界圖鑑與玩法指南',
                en: 'Pantheon Encyclopedia & Field Guide',
                ja: '星界図鑑・攻略ガイド',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW': '查詢全 24 種武裝與 AI 娘技能、8 大雙 ULTRA 融合配方、以及巨型頭目討伐技巧',
                en: 'Inspect all 24 weapons & AI heroine skills, 8 Dual-ULTRA Fusion recipes, and Titanic Boss raid mechanics',
                ja: '全24種の武装・AIヒロインスキル、8種のデュアルULTRA融合レシピ、巨大ボス攻略法を確認',
              })}
            </p>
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

        <div className="modal-body guide-modal__body">
          {/* Primary Encyclopedia Tabs */}
          <div className="guide-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'weapons'}
              className={`guide-tab ${activeTab === 'weapons' ? 'guide-tab--active' : ''}`}
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('weapons');
              }}
            >
              <span>⚔</span>
              <span>
                {pick({
                  'zh-TW': `武裝圖鑑 (${allWeapons.length})`,
                  en: `Weapons (${allWeapons.length})`,
                  ja: `武装図鑑 (${allWeapons.length})`,
                })}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'fusions'}
              className={`guide-tab guide-tab--fusion ${activeTab === 'fusions' ? 'guide-tab--active' : ''}`}
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('fusions');
              }}
            >
              <span>🔥</span>
              <span>
                {pick({
                  'zh-TW': `雙 ULTRA 融合配方 (${FUSION_RECIPE_LIST.length})`,
                  en: `Dual-ULTRA Fusions (${FUSION_RECIPE_LIST.length})`,
                  ja: `デュアルULTRA融合 (${FUSION_RECIPE_LIST.length})`,
                })}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'bosses'}
              className={`guide-tab ${activeTab === 'bosses' ? 'guide-tab--active' : ''}`}
              onClick={() => {
                soundEngine.playUiClick();
                setActiveTab('bosses');
              }}
            >
              <span>👑</span>
              <span>
                {pick({
                  'zh-TW': '頭目與玩法說明',
                  en: 'Bosses & Mechanics',
                  ja: 'ボス・システム解説',
                })}
              </span>
            </button>
          </div>

          {/* TAB 1: ALL 24 WEAPONS */}
          {activeTab === 'weapons' && (
            <div className="guide-pane">
              <div className="guide-subfilters">
                {(
                  [
                    {
                      id: 'all',
                      label: { 'zh-TW': '全部武裝', en: 'All', ja: 'すべて' },
                      count: weaponCounts.all,
                    },
                    {
                      id: 'signature',
                      label: { 'zh-TW': '少女專屬', en: 'Signature', ja: '専用武装' },
                      count: weaponCounts.signature,
                    },
                    {
                      id: 'core',
                      label: { 'zh-TW': '基礎軍械', en: 'Core Armory', ja: '基礎武装' },
                      count: weaponCounts.core,
                    },
                    {
                      id: 'ai_skill',
                      label: { 'zh-TW': 'AI 娘新技能 (商店解鎖)', en: 'AI Heroine Skills (Shop)', ja: 'AIヒロインスキル (ショップ)' },
                      count: weaponCounts.ai_skill,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`guide-subfilter ${weaponFilter === f.id ? 'guide-subfilter--active' : ''}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setWeaponFilter(f.id);
                    }}
                  >
                    {pick(f.label)} ({f.count})
                  </button>
                ))}
              </div>

              <div className="guide-weapon-grid">
                {filteredWeapons.map((w) => {
                  const shopItem = w.shopUnlockId ? getShopItemById(w.shopUnlockId) : undefined;
                  const isShopOwned = !w.shopUnlockId || ownedShopSet.has(w.shopUnlockId);
                  const synergy = w.synergyPassive ? PASSIVES[w.synergyPassive] : undefined;
                  const owner = w.signatureOwner ? getCharacterById(w.signatureOwner) : undefined;

                  return (
                    <article
                      key={w.id}
                      className={`guide-weapon-card ${!isShopOwned ? 'guide-weapon-card--locked' : ''}`}
                      style={{ '--w-color': w.color, '--w-accent': w.accentColor } as React.CSSProperties}
                    >
                      <div className="guide-weapon-card__head">
                        <div className="guide-weapon-card__icon" aria-hidden="true">
                          {w.icon}
                        </div>
                        <div className="guide-weapon-card__titles">
                          <div className="guide-weapon-card__name-row">
                            <h3 className="guide-weapon-card__name">{pick(w.name)}</h3>
                            {w.referenceAi && (
                              <span className="guide-ai-tag">✦ {w.referenceAi}</span>
                            )}
                            {!w.referenceAi && owner && (
                              <span className="guide-ai-tag guide-ai-tag--sig">
                                ★ {pick(owner.name)}
                              </span>
                            )}
                          </div>
                          <div className="guide-weapon-card__chips">
                            {w.statusEffect && STATUS_LABELS[w.statusEffect] && (
                              <span className="guide-chip guide-chip--status">
                                {pick(STATUS_LABELS[w.statusEffect])}
                              </span>
                            )}
                            {shopItem ? (
                              isShopOwned ? (
                                <span className="guide-chip guide-chip--owned">
                                  ✓ {pick({ 'zh-TW': '已解鎖', en: 'Unlocked', ja: '解放済' })}
                                </span>
                              ) : (
                                <span className="guide-chip guide-chip--shop">
                                  🔒 🪙 {shopItem.cost.toLocaleString()} G
                                  {(shopItem.requiredAccountLevel ?? 1) > 1
                                    ? ` · LV ${shopItem.requiredAccountLevel}`
                                    : ''}
                                </span>
                              )
                            ) : (
                              <span className="guide-chip guide-chip--free">
                                {pick({ 'zh-TW': '預設開放', en: 'Default Pool', ja: '初期開放' })}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <p className="guide-weapon-card__desc">{pick(w.summary)}</p>

                      <div className="guide-weapon-card__evo">
                        {synergy && (
                          <span className="guide-evo-pill">
                            {pick({ 'zh-TW': '共鳴秘寶：', en: 'Synergy: ', ja: '共鳴：' })}
                            {synergy.icon} {pick(synergy.name)}
                          </span>
                        )}
                        {w.evolvedName && (
                          <span className="guide-evo-pill guide-evo-pill--ultra">
                            ★ ULTRA: {pick(w.evolvedName)}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: 8 DUAL-ULTRA FUSION RECIPES */}
          {activeTab === 'fusions' && (
            <div className="guide-pane">
              <div className="guide-info-banner">
                <span>🔥</span>
                <span>
                  {pick({
                    'zh-TW':
                      '【雙 ULTRA 融合規則】在商店購買融合秘典後，局內同時將兩把指定武裝進化至 ULTRA，升級選卡時即會出現「雙 ULTRA 終極融合」——合體成一把毀天滅地的終極武裝並騰出 1 格武器欄位！',
                    en: '[Dual-ULTRA Fusion Rule] Purchase a Fusion Tome in the Shop, then evolve both required weapons to ULTRA in the same run. They fuse into 1 supreme weapon and free up an extra weapon slot!',
                    ja: '【デュアルULTRA融合ルール】ショップで融合秘典を購入後、戦闘中に指定の2武装を両方ULTRA化すると、1枠へ究極融合し空き武器スロットを1つ解放！',
                  })}
                </span>
              </div>

              <div className="guide-fusion-grid">
                {FUSION_RECIPE_LIST.map((recipe) => {
                  const weaponA = WEAPONS[recipe.weaponA];
                  const weaponB = WEAPONS[recipe.weaponB];
                  const shopItem = getShopItemById(recipe.shopItemId);
                  const isOwned = ownedShopSet.has(recipe.shopItemId);
                  const lvMet = account.level >= recipe.requiredAccountLevel;

                  return (
                    <article
                      key={recipe.id}
                      className={`guide-fusion-card ${isOwned ? 'guide-fusion-card--owned' : ''}`}
                      style={
                        {
                          '--f-color': recipe.color,
                          '--f-accent': recipe.accentColor,
                        } as React.CSSProperties
                      }
                    >
                      <div className="guide-fusion-card__top">
                        <div className="guide-fusion-card__title-group">
                          <span className="guide-fusion-card__icon" aria-hidden="true">
                            {recipe.icon}
                          </span>
                          <div>
                            <h3 className="guide-fusion-card__name">
                              ★ {pick(recipe.name)}
                            </h3>
                            <p className="guide-fusion-card__summary">{pick(recipe.summary)}</p>
                          </div>
                        </div>

                        <div className="guide-fusion-card__status">
                          {isOwned ? (
                            <span className="guide-chip guide-chip--owned">
                              ✓ {pick({ 'zh-TW': '已擁有配方', en: 'OWNED', ja: '所持済' })}
                            </span>
                          ) : (
                            <span className={`guide-chip ${lvMet ? 'guide-chip--shop' : 'guide-chip--locked'}`}>
                              🔒 🪙 {(shopItem?.cost ?? 6000).toLocaleString()} G · LV{' '}
                              {recipe.requiredAccountLevel}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="guide-formula">
                        <div className="guide-formula__node">
                          <span className="guide-formula__badge">ULTRA</span>
                          <span>{weaponA?.icon}</span>
                          <span>{weaponA ? pick(weaponA.evolvedName ?? weaponA.name) : recipe.weaponA}</span>
                        </div>
                        <span className="guide-formula__op">+</span>
                        <div className="guide-formula__node">
                          <span className="guide-formula__badge">ULTRA</span>
                          <span>{weaponB?.icon}</span>
                          <span>{weaponB ? pick(weaponB.evolvedName ?? weaponB.name) : recipe.weaponB}</span>
                        </div>
                        <span className="guide-formula__op">→</span>
                        <div className="guide-formula__node guide-formula__node--result">
                          <span className="guide-formula__badge guide-formula__badge--fusion">
                            FUSION
                          </span>
                          <span>{recipe.icon}</span>
                          <span>{pick(recipe.name)}</span>
                        </div>
                      </div>

                      <div className="guide-fusion-card__stats">
                        <span>
                          DMG <strong>{recipe.spec.damage}</strong>
                        </span>
                        <span>
                          CD <strong>{recipe.spec.cooldown}s</strong>
                        </span>
                        <span>
                          COUNT <strong>{recipe.spec.count}</strong>
                        </span>
                        <span>
                          AREA <strong>{Math.round(recipe.spec.area * 100)}%</strong>
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: BOSS RAIDS & GAMEPLAY MECHANICS */}
          {activeTab === 'bosses' && (
            <div className="guide-pane guide-boss-grid">
              <article className="guide-mech-card">
                <div className="guide-mech-card__head">
                  <span className="guide-mech-card__icon">👑</span>
                  <h3>
                    {pick({
                      'zh-TW': '巨型頭目討伐（5×–8× Titanic Bosses）',
                      en: 'Titanic Boss Raids (5×–8× Scale)',
                      ja: '巨大ボス討伐（5×–8× タイタニックボス）',
                    })}
                  </h3>
                </div>
                <p>
                  {pick({
                    'zh-TW':
                      '30 分鐘戰役中，每 5 分鐘（05:00 / 10:00 / 15:00 / 20:00 / 25:00）會降臨中頭目，倒數歸零（30:00）時將召喚體型達 5×–8× 的巨型最終頭目並轉為加時計時。擊倒最終頭目即可通關並解鎖下一關與本關無限模式！',
                    en: 'In every 30-minute Campaign, Mid-Bosses arrive every 5 minutes (5/10/15/20/25 min), culminating in a 5×–8× scale Final Boss at 30:00 (overtime count-up). Defeat the Final Boss to clear the stage and unlock Endless Mode & the next realm!',
                    ja: '30分キャンペーンでは5分ごとに中ボスが出現し、30:00に5×〜8×サイズの巨大最終ボスが降臨します。撃破でステージクリア＆無限モードと次ステージが解放されます。',
                  })}
                </p>
              </article>

              <article className="guide-mech-card guide-mech-card--warn">
                <div className="guide-mech-card__head">
                  <span className="guide-mech-card__icon">💥</span>
                  <h3>
                    {pick({
                      'zh-TW': '地震重擊暈眩與閃避要訣',
                      en: 'Earthquake Slam Stun & Dodge Tips',
                      ja: '地震スラムのスタン回避テクニック',
                    })}
                  </h3>
                </div>
                <p>
                  {pick({
                    'zh-TW':
                      '巨型頭目會施放高威脅「地震重擊（Earthquake Slam）」與範圍彈幕：地面出現赤紅預警震盪圓圈時請立刻往外圍斜向拉開！若遭震擊命中將承受高額傷害與短暫暈眩。善用【空白鍵 Space】施放角色必殺技爭取無敵時間或反打清場。',
                    en: 'Titanic Bosses telegraph devastating Earthquake Slams with expanding crimson shockwave circles. Move diagonally out of the impact ring immediately to avoid heavy damage and stun! Save your [Spacebar] Ultimate for emergency i-frames or burst counters.',
                    ja: '巨大ボスは赤い予兆円を伴う「地震スラム」を放ちます。着弾すると大ダメージ＋スタンを受けるため即座に範囲外へ回避しましょう。緊急時は【Space】必殺技の無敵や殲滅力を活用してください。',
                  })}
                </p>
              </article>

              <article className="guide-mech-card">
                <div className="guide-mech-card__head">
                  <span className="guide-mech-card__icon">🎁</span>
                  <h3>
                    {pick({
                      'zh-TW': '80 / 20 頭目寶箱與戰地裝備',
                      en: '80 / 20 Gear Chests & Loadout',
                      ja: '80 / 20 ボス宝箱・戦地装備',
                    })}
                  </h3>
                </div>
                <p>
                  {pick({
                    'zh-TW':
                      '擊敗精英與頭目掉落的寶箱有 80% 機率開出戰地裝備（刃具 / 護符 / 飾品 / 聖遺物共 4 槽位，含普通至神話 6 階稀有度），並提供左右數值對比與售出換金；20% 機率觸發即時技能升級。更有稀有額外獎勵可擴充武器／被動欄位上限（最高 6/6）！',
                    en: 'Boss & elite chests roll 80% Battlefield Gear (4 slots: Blade, Charm, Trinket, Relic across 6 rarities up to Mythic, with side-by-side comparison) and 20% instant Skill Upgrades — plus a rare bonus that expands your max Weapon/Passive slots!',
                    ja: 'ボス宝箱は80%で戦地装備（4部位・6レアリティ、比較＆売却可能）、20%でスキル即時強化を排出。さらに低確率で武器／パッシブ枠上限が拡張されます！',
                  })}
                </p>
              </article>

              <article className="guide-mech-card">
                <div className="guide-mech-card__head">
                  <span className="guide-mech-card__icon">⛺</span>
                  <h3>
                    {pick({
                      'zh-TW': '戰地商殿、免費鑰匙與 ★5 突破',
                      en: 'Field Shop, Free Keys & ★5 Breakthroughs',
                      ja: '戦地ショップ・無料鍵・★5突破',
                    })}
                  </h3>
                </div>
                <p>
                  {pick({
                    'zh-TW':
                      '戰場中會出現金色「星界商殿」：走入光圈按 E 即可用本場金幣購買固定攻擊、血量、移速與額外槽位。此外，每關首次通關贈送 +10 把免費召喚鑰匙、每日任務再送 +2 把，可免費抽取全體 AI 娘並疊加至 ★★★★★（最高 +30% HP/ATK、+15% 移速/範圍）！',
                    en: 'Step into golden Field Merchant Shrines during runs to spend battle gold on flat stat boosts. First-clearing each stage awards +10 Free Summon Keys and Daily Quests grant +2 Keys/day — summon all AI Heroines 100% free and awaken them up to ★5 (+30% HP/ATK, +15% SPD/AREA)!',
                    ja: '戦闘中の金色商殿で戦場強化を購入可能。また各ステージ初クリアで無料召喚鍵+10本、デイリー任務で毎日+2本を獲得でき、完全無料でAIヒロイン召喚と★5突破が行えます！',
                  })}
                </p>
              </article>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <div className="save-btn-row">
            {onOpenShop && (
              <button
                type="button"
                className="btn-gold"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                  onOpenShop();
                }}
              >
                ⚜ {pick({ 'zh-TW': '前往軍械商店', en: 'Open Shop', ja: 'ショップへ' })}
              </button>
            )}
            {onOpenGacha && (
              <button
                type="button"
                className="btn-velvet"
                onClick={() => {
                  soundEngine.playUiClick();
                  onClose();
                  onOpenGacha();
                }}
              >
                ✦ {pick({ 'zh-TW': '前往 AI 娘召喚', en: 'Open Summon', ja: '召喚へ' })}
              </button>
            )}
          </div>
          <button
            type="button"
            className="btn-velvet"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
            }}
          >
            {pick({ 'zh-TW': '關閉', en: 'Close', ja: '閉じる' })}
          </button>
        </div>
      </div>
    </div>
  );
};
