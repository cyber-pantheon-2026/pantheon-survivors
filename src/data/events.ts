import type { GameEventDef, GameEventId, StageId } from '../types/game';

/**
 * Data-driven run events (spec §4).
 *
 * 12 shared events (`stages: 'all'`) + 2 themed events per stage. Themed events reuse
 * the generic `GameEventKind` behaviours with stage-specific params and banners, so the
 * engine only implements one behaviour per kind.
 *
 * Fixed campaign schedules live in `STAGE_EVENT_SCHEDULES` (elapsed seconds). Each
 * 5-minute block between bosses gets 3 action-packed events at block offsets
 * +35 / +115 / +200 s (~18 events across a 30-min run, ~85–115 s cadence);
 * every event's `durationSec` is <= 60, so the latest possible end is block +260 s —
 * well clear (>= 25 s) of the next boss spawn (and >= 35 s after the previous one).
 * Shared params that leave `enemyId` unset mean "pick from the current ambient wave".
 * `hp` values are base HP at flat difficulty; the engine multiplies them by the ramp.
 */

export const EVENT_BLOCK_OFFSETS_SEC = [35, 115, 200] as const;
export const EVENT_BOSS_CLEARANCE_SEC = 25;

export const GAME_EVENTS: Record<GameEventId, GameEventDef> = {
  // ------------------------------------------------------------------ shared
  ev_golden_runner: {
    id: 'ev_golden_runner',
    kind: 'treasure_runner',
    stages: 'all',
    name: { 'zh-TW': '黃金逃亡者', en: 'Golden Treasure Runner', ja: '黄金の逃亡者' },
    description: {
      'zh-TW': '滿載金幣的星光精靈正在逃跑！在牠逃離前擊倒牠。',
      en: 'A gold-laden star sprite is fleeing! Bring it down before it escapes.',
      ja: '金貨を抱えた星の精霊が逃げていく！逃げ切られる前に仕留めよう。',
    },
    icon: '✪',
    color: '#facc15',
    durationSec: 30,
    weight: 3,
    minElapsedSec: 35,
    params: { count: 1, hp: 600, speed: 150, goldValue: 150, rewardChestId: 'chest_event_common' },
  },
  ev_encirclement: {
    id: 'ev_encirclement',
    kind: 'encirclement',
    stages: 'all',
    name: { 'zh-TW': '包圍網', en: 'Encirclement', ja: '包囲網' },
    description: {
      'zh-TW': '敵群築成圓環從四面八方收攏，趁缺口未合前殺出重圍！',
      en: 'A ring of enemies is closing in from every side — break out before it seals!',
      ja: '敵の輪が四方から迫る。閉じ切る前に突破せよ！',
    },
    icon: '◎',
    color: '#f87171',
    durationSec: 25,
    weight: 2,
    minElapsedSec: 75,
    params: { count: 36, radius: 520, speed: 70 },
  },
  ev_elite_wave: {
    id: 'ev_elite_wave',
    kind: 'elite_wave',
    stages: 'all',
    name: { 'zh-TW': '精英來襲', en: 'Elite Wave', ja: '精鋭襲来' },
    description: {
      'zh-TW': '一隊強化精英怪現身，擊敗它們可獲得大量經驗。',
      en: 'A squad of empowered elites appears. Defeat them for a burst of XP.',
      ja: '強化された精鋭部隊が出現。倒せば大量の経験値を獲得。',
    },
    icon: '♛',
    color: '#fb923c',
    durationSec: 45,
    weight: 2,
    minElapsedSec: 120,
    params: { count: 6, hpMul: 6, damageMul: 1.5, xpMul: 5 },
  },
  ev_blood_moon: {
    id: 'ev_blood_moon',
    kind: 'blood_moon',
    stages: 'all',
    name: { 'zh-TW': '血月', en: 'Blood Moon', ja: 'ブラッドムーン' },
    description: {
      'zh-TW': '60 秒內敵人生成量 ×2，經驗值也 ×2。',
      en: 'For 60 s: enemy spawns ×2 and XP ×2.',
      ja: '60秒間、敵の出現数×2・経験値×2。',
    },
    icon: '☾',
    color: '#dc2626',
    durationSec: 60,
    weight: 1,
    minElapsedSec: 180,
    params: { spawnMul: 2, xpMul: 2 },
  },
  ev_meteor_shower: {
    id: 'ev_meteor_shower',
    kind: 'meteor_shower',
    stages: 'all',
    name: { 'zh-TW': '流星雨', en: 'Meteor Shower', ja: '流星群' },
    description: {
      'zh-TW': '隕石將砸向標示的區域，留意地面預警圈！敵人也會被波及。',
      en: 'Meteors strike the marked zones — watch the warning circles. Enemies get hit too.',
      ja: '印の場所に隕石が落下。警告円に注意！敵も巻き込まれる。',
    },
    icon: '☄',
    color: '#f97316',
    durationSec: 25,
    weight: 2,
    minElapsedSec: 90,
    params: { intervalSec: 0.8, radius: 90, damage: 22, telegraphSec: 1.3 },
  },
  ev_charge_shrine: {
    id: 'ev_charge_shrine',
    kind: 'charge_shrine',
    stages: 'all',
    name: { 'zh-TW': '充能聖壇', en: 'Charge Shrine', ja: 'チャージ祭壇' },
    description: {
      'zh-TW': '站在聖壇光圈內累計 8 秒即可開啟祝福寶箱。',
      en: 'Stand inside the shrine circle for 8 s to unlock a blessing chest.',
      ja: '祭壇の光の輪の中に合計8秒立つと祝福の宝箱が開く。',
    },
    icon: '⛩',
    color: '#a78bfa',
    durationSec: 40,
    weight: 2,
    minElapsedSec: 90,
    params: { radius: 110, chargeSec: 8, rewardChestId: 'chest_event_rare' },
  },
  ev_supply_drop: {
    id: 'ev_supply_drop',
    kind: 'supply_drop',
    stages: 'all',
    name: { 'zh-TW': '空投補給', en: 'Supply Drop', ja: '補給投下' },
    description: {
      'zh-TW': '補給箱降落在附近，但有守衛看守。清除守衛後拾取！',
      en: 'A supply crate has landed nearby, guarded by a pack. Clear them and grab it!',
      ja: '近くに補給箱が投下された。護衛を倒して回収しよう！',
    },
    icon: '✚',
    color: '#34d399',
    durationSec: 45,
    weight: 2,
    minElapsedSec: 35,
    params: { count: 12, rewardChestId: 'chest_event_common' },
  },
  ev_curse_totem: {
    id: 'ev_curse_totem',
    kind: 'curse_totem',
    stages: 'all',
    name: { 'zh-TW': '詛咒圖騰', en: 'Curse Totem', ja: '呪いのトーテム' },
    description: {
      'zh-TW': '圖騰正在強化所有敵人（傷害與速度 ×1.5），盡快摧毀它！',
      en: 'A totem empowers every enemy (damage & speed ×1.5). Destroy it fast!',
      ja: 'トーテムが全ての敵を強化中（攻撃・速度×1.5）。急いで破壊せよ！',
    },
    icon: '☠',
    color: '#9333ea',
    durationSec: 45,
    weight: 2,
    minElapsedSec: 240,
    params: { hp: 1500, buffMul: 1.5, rewardChestId: 'chest_event_common' },
  },
  ev_rift_portals: {
    id: 'ev_rift_portals',
    kind: 'rift_portals',
    stages: 'all',
    name: { 'zh-TW': '裂隙傳送門', en: 'Rift Portals', ja: '裂隙ポータル' },
    description: {
      'zh-TW': '三座傳送門持續湧出敵人，摧毀全部傳送門！',
      en: 'Three portals keep pouring out enemies — destroy them all!',
      ja: '3つのポータルから敵が湧き続ける。全て破壊せよ！',
    },
    icon: '◉',
    color: '#818cf8',
    durationSec: 50,
    weight: 2,
    minElapsedSec: 360,
    params: { count: 3, hp: 900, intervalSec: 2.5, rewardChestId: 'chest_event_common' },
  },
  ev_swarm_rush: {
    id: 'ev_swarm_rush',
    kind: 'swarm_rush',
    stages: 'all',
    name: { 'zh-TW': '蝠群突襲', en: 'Swarm Rush', ja: '群れの突撃' },
    description: {
      'zh-TW': '大群高速蝙蝠從一側呼嘯而來，閃開或正面殲滅！',
      en: 'A huge, fast swarm screams in from one side — dodge or mow it down!',
      ja: '高速の大群が一方向から襲来。避けるか殲滅せよ！',
    },
    icon: '≫',
    color: '#f472b6',
    durationSec: 20,
    weight: 2,
    minElapsedSec: 35,
    params: { count: 60, enemyId: 'shadow_bat', speed: 190 },
  },
  ev_horde_ambush: {
    id: 'ev_horde_ambush',
    kind: 'swarm_rush',
    stages: 'all',
    name: { 'zh-TW': '魔潮伏擊', en: 'Horde Ambush', ja: '魔群の奇襲' },
    description: {
      'zh-TW': '高速魔潮從多側狂奔突襲！立刻全火力迎擊或撕開缺口！',
      en: 'A relentless multi-side horde surges in at full sprint — mow them down or carve an escape!',
      ja: '高速の魔群が多方向から奇襲！全火力で迎撃し突破口を開け！',
    },
    icon: '⚔',
    color: '#fb7185',
    durationSec: 22,
    weight: 3,
    minElapsedSec: 35,
    params: { count: 72, speed: 205 },
  },
  ev_golden_rush: {
    id: 'ev_golden_rush',
    kind: 'treasure_runner',
    stages: 'all',
    name: { 'zh-TW': '黃金精靈狂潮', en: 'Golden Sprite Rush', ja: '黄金精霊ラッシュ' },
    description: {
      'zh-TW': '三隻滿載金幣與稀有寶箱的黃金精靈同時奔逃！在牠們溜走前全數捕獲！',
      en: 'A trio of golden loot sprites sprints across the field dropping gold and chests — hunt them all down!',
      ja: '金貨と宝箱を抱えた3体の黄金精霊が一斉逃走！逃げられる前に全て仕留めよ！',
    },
    icon: '💰',
    color: '#fbbf24',
    durationSec: 35,
    weight: 3,
    minElapsedSec: 35,
    params: { count: 3, hp: 480, speed: 155, goldValue: 110, rewardChestId: 'chest_event_rare' },
  },
  ev_roach_swarm: {
    id: 'ev_roach_swarm',
    kind: 'swarm_rush',
    stages: 'all',
    name: { 'zh-TW': '巨型蟑螂潮', en: 'Giant Roach Swarm', ja: '巨大ゴキブリ大群' },
    description: {
      'zh-TW': '數十隻油光巨蟑從暗角高速席捲而來！千萬別被包夾，全力清場！',
      en: 'A relentless skittering swarm of giant roaches surges across the arena — blast a path clear!',
      ja: '油光りする巨大ゴキブリの大群が猛スピードで殺到！包囲される前に焼き払え！',
    },
    icon: '🪲',
    color: '#ca8a04',
    durationSec: 22,
    weight: 3,
    minElapsedSec: 45,
    params: { count: 68, enemyId: 'shadow_bat', speed: 215 },
  },
  ev_speed_storm: {
    id: 'ev_speed_storm',
    kind: 'blood_moon',
    stages: 'all',
    name: { 'zh-TW': '星界狂暴風暴', en: 'Astral Speed Storm', ja: '星界の狂嵐' },
    description: {
      'zh-TW': '星界狂嵐降臨 45 秒：敵潮暴增 ×1.85，經驗收益飆升 ×2.25！',
      en: 'For 45 s: an astral storm surges enemy spawns ×1.85 and rockets XP gain ×2.25!',
      ja: '45秒間、星界の狂嵐が発生！敵の出現数×1.85、経験値獲得量×2.25！',
    },
    icon: '🌪',
    color: '#38bdf8',
    durationSec: 45,
    weight: 2,
    minElapsedSec: 120,
    params: { spawnMul: 1.85, xpMul: 2.25 },
  },
  ev_shrine_blessing: {
    id: 'ev_shrine_blessing',
    kind: 'charge_shrine',
    stages: 'all',
    name: { 'zh-TW': '萬神殿祈願祭壇', en: 'Pantheon Blessing Shrine', ja: '万神殿の祝福祭壇' },
    description: {
      'zh-TW': '星界祈願祭壇降臨！守在金色聖圈內 7 秒即可領取神諭祝福寶箱。',
      en: 'A gilded Pantheon shrine descends! Hold the sacred ring for 7 s to claim a rare blessing chest.',
      ja: '万神殿の祈願祭壇が降臨！金の聖域に7秒留まれば神託の祝福箱を獲得。',
    },
    icon: '✨',
    color: '#fbbf24',
    durationSec: 42,
    weight: 2,
    minElapsedSec: 60,
    params: { radius: 118, chargeSec: 7, rewardChestId: 'chest_event_rare' },
  },
  ev_santa_jensen_drop: {
    id: 'ev_santa_jensen_drop',
    kind: 'santa_jensen_drop',
    stages: 'all',
    name: {
      'zh-TW': '聖誕黃仁勳灑 4090Ti！',
      en: 'Santa Jensen GPU Drop!',
      ja: 'サンタ・ジェンスン 4090Ti投下！',
    },
    description: {
      'zh-TW': '穿皮衣的聖誕黃仁勳駕著顯卡雪橇飛越戰場！快搶拾他沿路灑落的 RTX 4090Ti，立刻滿血回復並超頻暴走 12 秒！',
      en: 'Leather-jacketed Santa Jensen glides across the battlefield tossing out RTX 4090Tis! Snag one for a 100% Full Heal and 12s Overclock mega-boost!',
      ja: '革ジャン姿のサンタ・ジェンスンが戦場を駆け抜けRTX 4090Tiをばら撒く！拾えばHP全回復＆12秒オーバークロック暴走！',
    },
    icon: '🎅',
    color: '#22c55e',
    durationSec: 18,
    weight: 3,
    minElapsedSec: 45,
    params: { count: 7, intervalSec: 2.1, speed: 220 },
  },
  ev_monster_wall: {
    id: 'ev_monster_wall',
    kind: 'monster_wall',
    stages: 'all',
    name: {
      'zh-TW': '怪物牆橫掃！',
      en: 'Monster Wall Sweep!',
      ja: 'モンスターウォール突進！',
    },
    description: {
      'zh-TW': '一排 10 倍血量的重裝怪物牆橫掃戰場！找準空隙繞行閃避，或集中火力轟開缺口！',
      en: 'A phalanx wall of 10× HP monsters sweeps straight across the arena — weave past or blast a breach!',
      ja: 'HP10倍のモンスターの壁が戦場を一直線に横切る！隙間を抜けるか集中火力で突破せよ！',
    },
    icon: '🧱',
    color: '#f43f5e',
    durationSec: 28,
    weight: 4,
    minElapsedSec: 35,
    params: { count: 15, hpMul: 10, speed: 122, damageMul: 1.25 },
  },

  // ------------------------------------------------------------------ Stage 1 — Twilight Cathedral
  ev_s1_vesper_bells: {
    id: 'ev_s1_vesper_bells',
    kind: 'meteor_shower',
    stages: ['stage_1_twilight_cathedral'],
    name: { 'zh-TW': '晚禱鐘鳴', en: 'Vesper Bells', ja: '晩祷の鐘' },
    description: {
      'zh-TW': '巨鐘敲響，聖光衝擊將落在發光的地磚上！',
      en: 'The great bells toll — holy shockwaves crash onto the glowing tiles!',
      ja: '大鐘が鳴り響き、光る床石に聖なる衝撃が降り注ぐ！',
    },
    icon: '🔔',
    color: '#fcd34d',
    durationSec: 30,
    weight: 3,
    minElapsedSec: 90,
    params: { intervalSec: 1.0, radius: 110, damage: 18, telegraphSec: 1.4 },
  },
  ev_s1_sanctuary_candles: {
    id: 'ev_s1_sanctuary_candles',
    kind: 'charge_shrine',
    stages: ['stage_1_twilight_cathedral'],
    name: { 'zh-TW': '點亮聖燭', en: 'Light the Sanctuary Candles', ja: '聖燭を灯せ' },
    description: {
      'zh-TW': '守在燭台光圈內 6 秒點亮聖燭，獲得聖堂的祝福。',
      en: 'Hold the candlelit circle for 6 s to receive the cathedral’s blessing.',
      ja: '燭台の光の輪に6秒留まり、聖堂の祝福を受けよう。',
    },
    icon: '🕯',
    color: '#fde68a',
    durationSec: 40,
    weight: 3,
    minElapsedSec: 60,
    params: { radius: 120, chargeSec: 6, rewardChestId: 'chest_event_rare' },
  },

  // ------------------------------------------------------------------ Stage 2 — Neon Arcade
  ev_s2_jackpot_frenzy: {
    id: 'ev_s2_jackpot_frenzy',
    kind: 'treasure_runner',
    stages: ['stage_2_neon_arcade'],
    name: { 'zh-TW': '頭獎狂熱', en: 'Jackpot Frenzy', ja: 'ジャックポット・フィーバー' },
    description: {
      'zh-TW': '四台吐幣機器人在場上亂竄，全部打爆贏取大獎！',
      en: 'Four coin-spewing bots are loose — smash them all for the jackpot!',
      ja: 'コインを撒き散らすボット4体が暴走中。全部壊して大当たり！',
    },
    icon: '🎰',
    color: '#f0abfc',
    durationSec: 35,
    weight: 3,
    minElapsedSec: 35,
    params: { count: 4, hp: 350, speed: 165, goldValue: 70, rewardChestId: 'chest_event_common' },
  },

  // ------------------------------------------------------------------ Stage 3 — Abyssal Trench
  ev_s3_riptide: {
    id: 'ev_s3_riptide',
    kind: 'hazard_surge',
    stages: ['stage_3_abyssal_trench'],
    name: { 'zh-TW': '深淵激流', en: 'Abyssal Riptide', ja: '深淵の激流' },
    description: {
      'zh-TW': '海流驟然增強、視野縮小，逆流而行並小心暗處的敵人！',
      en: 'The current surges and visibility shrinks — fight the flow and beware the dark!',
      ja: '海流が急激に強まり視界が狭まる。流れに抗い、闇の敵に警戒せよ！',
    },
    icon: '🌊',
    color: '#38bdf8',
    durationSec: 40,
    weight: 3,
    minElapsedSec: 300,
    params: { buffMul: 1.8 },
  },
  ev_s3_jellyfish_bloom: {
    id: 'ev_s3_jellyfish_bloom',
    kind: 'encirclement',
    stages: ['stage_3_abyssal_trench'],
    name: { 'zh-TW': '水母大爆發', en: 'Jellyfish Bloom', ja: 'クラゲ大発生' },
    description: {
      'zh-TW': '發光水母群形成包圍環緩緩收攏，在被困住前殺出缺口！',
      en: 'A glowing jellyfish bloom rings you in and drifts closer — cut an opening!',
      ja: '発光クラゲの群れが輪になって迫る。閉じ込められる前に道を開け！',
    },
    icon: '❂',
    color: '#818cf8',
    durationSec: 30,
    weight: 3,
    minElapsedSec: 100,
    params: { count: 28, radius: 540, speed: 55, enemyId: 'abyssal_jelly' },
  },

  // ------------------------------------------------------------------ Stage 4 — Lunar Ark
  ev_s4_meteor_storm: {
    id: 'ev_s4_meteor_storm',
    kind: 'hazard_surge',
    stages: ['stage_4_lunar_ark'],
    name: { 'zh-TW': '隕石風暴', en: 'Meteor Storm', ja: '隕石嵐' },
    description: {
      'zh-TW': '方舟護盾失效！隕石撞擊頻率大增，失重漂移更加劇烈。',
      en: 'The Ark’s shield fails! Meteor impacts intensify and low-gravity drift grows stronger.',
      ja: '方舟のシールドが停止！隕石の衝突が激化し、無重力の漂流も強まる。',
    },
    icon: '☄',
    color: '#fb923c',
    durationSec: 40,
    weight: 3,
    minElapsedSec: 300,
    params: { buffMul: 1.8 },
  },
  ev_s4_ark_cargo_drop: {
    id: 'ev_s4_ark_cargo_drop',
    kind: 'supply_drop',
    stages: ['stage_4_lunar_ark'],
    name: { 'zh-TW': '方舟貨艙空投', en: 'Ark Cargo Drop', ja: '方舟貨物投下' },
    description: {
      'zh-TW': '方舟貨艙墜落月面，由月面巨像守護。擊倒守衛奪取物資！',
      en: 'An Ark cargo pod crashes onto the regolith, guarded by Lunar Golems. Take it!',
      ja: '方舟の貨物ポッドが月面に墜落、ゴーレムが守っている。奪い取れ！',
    },
    icon: '✚',
    color: '#c4b5fd',
    durationSec: 50,
    weight: 3,
    minElapsedSec: 100,
    params: { count: 6, enemyId: 'lunar_golem', rewardChestId: 'chest_event_rare' },
  },

  // ------------------------------------------------------------------ Stage 5 — Pantheon Throne
  ev_s5_divine_trial: {
    id: 'ev_s5_divine_trial',
    kind: 'elite_wave',
    stages: ['stage_5_pantheon_throne'],
    name: { 'zh-TW': '神之試煉', en: 'Divine Trial', ja: '神の試練' },
    description: {
      'zh-TW': '五位熾天使降下考驗你的資格，限時內全數擊敗可得神諭寶箱。',
      en: 'Five seraphs descend to test your worth. Defeat them all in time for an Oracle chest.',
      ja: '5体の熾天使が資格を試しに降臨。時間内に全滅させれば神託の宝箱。',
    },
    icon: '✠',
    color: '#fde68a',
    durationSec: 45,
    weight: 3,
    minElapsedSec: 180,
    params: { count: 5, enemyId: 'void_seraph', hpMul: 8, damageMul: 1.4, xpMul: 6, rewardChestId: 'chest_event_rare' },
  },
  ev_s5_judgment_rings: {
    id: 'ev_s5_judgment_rings',
    kind: 'hazard_surge',
    stages: ['stage_5_pantheon_throne'],
    name: { 'zh-TW': '審判之環', en: 'Rings of Judgment', ja: '審判の環' },
    description: {
      'zh-TW': '神柱加速旋轉，審判光環接連落下，站在光環缺口中！',
      en: 'The divine pillars spin faster and judgment rings fall in sequence — stand in the gaps!',
      ja: '神柱の回転が加速し、審判の環が次々と落ちる。隙間に立て！',
    },
    icon: '⊚',
    color: '#f7dfa4',
    durationSec: 40,
    weight: 3,
    minElapsedSec: 300,
    params: { buffMul: 1.8 },
  },

  // ------------------------------------------------------------------ Stage 6 — Astral Rift
  ev_s6_singularity_collapse: {
    id: 'ev_s6_singularity_collapse',
    kind: 'hazard_surge',
    stages: ['endless_astral_rift'],
    name: { 'zh-TW': '奇點坍縮', en: 'Singularity Collapse', ja: '特異点崩壊' },
    description: {
      'zh-TW': '重力井瘋狂擴張，引力倍增！利用它把敵人吸成一團再一網打盡。',
      en: 'The gravity wells swell and their pull doubles — use them to clump enemies and wipe them out.',
      ja: '重力井戸が膨張し引力が倍増。敵をまとめて一掃するチャンス！',
    },
    icon: '✺',
    color: '#c084fc',
    durationSec: 40,
    weight: 3,
    minElapsedSec: 300,
    params: { buffMul: 2.0 },
  },
  ev_s6_rift_breach: {
    id: 'ev_s6_rift_breach',
    kind: 'rift_portals',
    stages: ['endless_astral_rift'],
    name: { 'zh-TW': '裂隙決堤', en: 'Rift Breach', ja: '裂隙決壊' },
    description: {
      'zh-TW': '五道星界裂隙同時撕開，熾天使大軍正從中湧出！',
      en: 'Five astral breaches tear open at once — a seraph host pours through!',
      ja: '5つの星界の裂け目が同時に開き、熾天使の軍勢が溢れ出す！',
    },
    icon: '◉',
    color: '#a78bfa',
    durationSec: 55,
    weight: 3,
    minElapsedSec: 180,
    params: { count: 5, hp: 800, intervalSec: 3, enemyId: 'void_seraph', rewardChestId: 'chest_event_rare' },
  },
};

// ---------------------------------------------------------------------------
// Per-stage event pools + fixed campaign schedules
// ---------------------------------------------------------------------------

const SHARED_EVENT_IDS: GameEventId[] = Object.values(GAME_EVENTS)
  .filter((e) => e.stages === 'all')
  .map((e) => e.id);

function themedFor(stageId: StageId): GameEventId[] {
  return Object.values(GAME_EVENTS)
    .filter((e) => e.stages !== 'all' && e.stages.includes(stageId))
    .map((e) => e.id);
}

/** Event pool per stage (shared + themed) for the auto-scheduler / endless. */
export function getStageEventPool(stageId: StageId): GameEventId[] {
  return [...SHARED_EVENT_IDS, ...themedFor(stageId)];
}

/**
 * Builds a campaign schedule from 6 blocks of 3 event ids (block 0 = 0:00–5:00 elapsed …
 * block 5 = 25:00–30:00). Every block uses offsets +35 / +115 / +200 s for 18 lively
 * events per 30-min run while preserving >= 25 s clearance before every boss.
 */
function buildSchedule(blocks: GameEventId[][]): Array<{ atSec: number; eventId: GameEventId }> {
  const out: Array<{ atSec: number; eventId: GameEventId }> = [];
  blocks.forEach((ids, block) => {
    ids.forEach((eventId, i) => {
      const offset = EVENT_BLOCK_OFFSETS_SEC[i];
      if (offset !== undefined) {
        out.push({ atSec: block * 300 + offset, eventId });
      }
    });
  });
  return out;
}

export const STAGE_EVENT_SCHEDULES: Record<StageId, Array<{ atSec: number; eventId: GameEventId }>> = {
  stage_1_twilight_cathedral: buildSchedule([
    ['ev_golden_runner', 'ev_s1_sanctuary_candles', 'ev_monster_wall'],
    ['ev_santa_jensen_drop', 'ev_shrine_blessing', 'ev_s1_vesper_bells'],
    ['ev_encirclement', 'ev_golden_rush', 'ev_monster_wall'],
    ['ev_elite_wave', 'ev_horde_ambush', 'ev_curse_totem'],
    ['ev_blood_moon', 'ev_s1_vesper_bells', 'ev_rift_portals'],
    ['ev_meteor_shower', 'ev_santa_jensen_drop', 'ev_supply_drop'],
  ]),
  stage_2_neon_arcade: buildSchedule([
    ['ev_s2_jackpot_frenzy', 'ev_shrine_blessing', 'ev_roach_swarm'],
    ['ev_swarm_rush', 'ev_monster_wall', 'ev_speed_storm'],
    ['ev_santa_jensen_drop', 'ev_encirclement', 'ev_s2_jackpot_frenzy'],
    ['ev_curse_totem', 'ev_monster_wall', 'ev_elite_wave'],
    ['ev_blood_moon', 'ev_rift_portals', 'ev_horde_ambush'],
    ['ev_meteor_shower', 'ev_monster_wall', 'ev_golden_rush'],
  ]),
  stage_3_abyssal_trench: buildSchedule([
    ['ev_golden_runner', 'ev_s3_jellyfish_bloom', 'ev_monster_wall'],
    ['ev_s3_riptide', 'ev_shrine_blessing', 'ev_santa_jensen_drop'],
    ['ev_charge_shrine', 'ev_s3_jellyfish_bloom', 'ev_speed_storm'],
    ['ev_s3_riptide', 'ev_curse_totem', 'ev_golden_rush'],
    ['ev_blood_moon', 'ev_monster_wall', 'ev_rift_portals'],
    ['ev_s3_riptide', 'ev_meteor_shower', 'ev_horde_ambush'],
  ]),
  stage_4_lunar_ark: buildSchedule([
    ['ev_swarm_rush', 'ev_s4_ark_cargo_drop', 'ev_santa_jensen_drop'],
    ['ev_s4_meteor_storm', 'ev_monster_wall', 'ev_encirclement'],
    ['ev_shrine_blessing', 'ev_s4_ark_cargo_drop', 'ev_speed_storm'],
    ['ev_s4_meteor_storm', 'ev_curse_totem', 'ev_supply_drop'],
    ['ev_blood_moon', 'ev_monster_wall', 'ev_s4_ark_cargo_drop'],
    ['ev_s4_meteor_storm', 'ev_golden_rush', 'ev_horde_ambush'],
  ]),
  stage_5_pantheon_throne: buildSchedule([
    ['ev_golden_runner', 'ev_shrine_blessing', 'ev_monster_wall'],
    ['ev_s5_judgment_rings', 'ev_s5_divine_trial', 'ev_speed_storm'],
    ['ev_encirclement', 'ev_s5_judgment_rings', 'ev_curse_totem'],
    ['ev_s5_divine_trial', 'ev_santa_jensen_drop', 'ev_rift_portals'],
    ['ev_blood_moon', 'ev_monster_wall', 'ev_elite_wave'],
    ['ev_s5_divine_trial', 'ev_meteor_shower', 'ev_horde_ambush'],
  ]),
  endless_astral_rift: buildSchedule([
    ['ev_horde_ambush', 'ev_shrine_blessing', 'ev_monster_wall'],
    ['ev_s6_singularity_collapse', 'ev_supply_drop', 'ev_speed_storm'],
    ['ev_s6_rift_breach', 'ev_charge_shrine', 'ev_s6_singularity_collapse'],
    ['ev_curse_totem', 'ev_monster_wall', 'ev_s6_rift_breach'],
    ['ev_blood_moon', 'ev_s6_singularity_collapse', 'ev_meteor_shower'],
    ['ev_s6_rift_breach', 'ev_santa_jensen_drop', 'ev_horde_ambush'],
  ]),
};

export function getEventById(id: GameEventId): GameEventDef | undefined {
  return GAME_EVENTS[id];
}

/**
 * Dev sanity check: every scheduled event exists, respects minElapsedSec, and starts
 * >= `clearance` s after a boss spawn while ending >= `clearance` s before the next one.
 * Returns a list of human-readable problems (empty = OK).
 */
export function validateEventSchedules(clearance = EVENT_BOSS_CLEARANCE_SEC): string[] {
  const problems: string[] = [];
  for (const [stageId, schedule] of Object.entries(STAGE_EVENT_SCHEDULES)) {
    for (const { atSec, eventId } of schedule) {
      const ev = GAME_EVENTS[eventId];
      if (!ev) {
        problems.push(`${stageId}: unknown event ${eventId}`);
        continue;
      }
      if (ev.stages !== 'all' && !ev.stages.includes(stageId as StageId)) {
        problems.push(`${stageId}: ${eventId} is themed for another stage`);
      }
      if ((ev.minElapsedSec ?? 0) > atSec) {
        problems.push(`${stageId}: ${eventId} at ${atSec}s is before minElapsedSec ${ev.minElapsedSec}`);
      }
      const prevBoss = Math.floor(atSec / 300) * 300;
      const nextBoss = prevBoss + 300;
      if (prevBoss > 0 && atSec - prevBoss < clearance) {
        problems.push(`${stageId}: ${eventId} at ${atSec}s too close after boss @${prevBoss}s`);
      }
      if (atSec + ev.durationSec > nextBoss - clearance) {
        problems.push(`${stageId}: ${eventId} at ${atSec}s (+${ev.durationSec}s) overlaps boss @${nextBoss}s`);
      }
    }
  }
  return problems;
}
