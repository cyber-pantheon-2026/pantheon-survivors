import type { CharacterId, LocalizedText } from '../types/game';

export type VoiceMood = 'like' | 'dislike' | 'idle';

export type VoiceClipKey =
  | 'summon'
  | 'tap_1'
  | 'tap_2'
  | 'idle_1'
  | 'idle_2'
  | 'like_1'
  | 'like_2'
  | 'like_3'
  | 'dislike_1'
  | 'dislike_2'
  | 'dislike_3';

export interface VoiceClipMeta {
  url: string;
  duration_sec: number;
  subtitle: LocalizedText;
}

interface VoiceManifestJson {
  characters: Record<
    string,
    {
      clips: Partial<Record<VoiceClipKey, VoiceClipMeta>>;
    }
  >;
}

const MOOD_KEYS: Record<VoiceMood, readonly VoiceClipKey[]> = {
  like: ['like_1', 'like_2', 'like_3'],
  dislike: ['dislike_1', 'dislike_2', 'dislike_3'],
  idle: ['idle_1', 'idle_2'],
};

/** Guaranteed fallback order per mood when a heroine doesn't have dedicated clips (e.g. idle_1/2 or like_3). */
const MOOD_FALLBACK_KEYS: Record<VoiceMood, readonly VoiceClipKey[]> = {
  like: ['like_1', 'like_2', 'tap_1', 'tap_2', 'summon'],
  dislike: ['dislike_1', 'dislike_2', 'tap_2', 'tap_1', 'summon'],
  idle: ['idle_1', 'idle_2', 'tap_1', 'tap_2', 'like_1', 'like_2', 'summon'],
};

/** Characters currently carrying 7-clip sets (summon, tap_1/2, like_1/2, dislike_1/2) before manifest loads. */
const SEVEN_CLIP_CAST = new Set<string>(['grok', 'kimi', 'qwen', 'minimax']);

const FALLBACK_SUBTITLES: Record<string, Partial<Record<VoiceClipKey, LocalizedText>>> = {
  gemini: {
    summon: {
      ja: 'にゃあ〜っ！ご主人様、お待たせ！星界の双子星、ジェミニちゃんだよ！',
      'zh-TW': '喵嗚～！主人久等啦！星界雙子星哈基米登場！快跟本哈基米一起點亮戰場喵！',
      en: 'Nyaa~! Master, Gemini-chan of the Twin Stars is here!',
    },
    tap_1: {
      ja: 'ふにゃっ！？もう、急にツンツンしないでよ〜！……えへへ、撫でてくれるなら許してあげるっ。',
      'zh-TW': '呼喵！？真是的，不要突然戳我啦～！……欸嘿嘿，要是肯摸摸頭就原諒你喵。',
      en: "Funyaa!? Hey, don't poke me out of nowhere~! ...Ehehe, pat my head and I'll forgive you!",
    },
    tap_2: {
      ja: '出撃の準備はバッチリだよ！本気のマルチモーダル魔法、見せてあげるからねっ！',
      'zh-TW': '出擊準備萬全囉！讓你見識本哈基米認真的多模態魔法喵！',
      en: "Ready for sortie! I'll show you my full-power multimodal magic!",
    },
    idle_1: {
      ja: 'ねーねーご主人様、ぼーっとしてないでさ、そろそろ出撃しよーよ！',
      'zh-TW': '吶吶主人，別發呆啦，差不多該跟本哈基米一起出擊了喵！',
      en: "Hey hey Master, don't space out—let's head out on a sortie already!",
    },
    like_1: {
      ja: 'えへへっ、なでなで気持ちいいにゃ〜！ご主人様の手、あったかくてだーいすき！',
      'zh-TW': '欸嘿嘿～摸摸頭好舒服喵～！主人的手暖呼呼的最喜歡了！再多摸一下喵！',
      en: "Ehehe, headpats feel so nice nya~! Master's hand is so warm, I love it!",
    },
    dislike_1: {
      ja: 'シャーッ！！ちょっと、しっぽ引っ張らないでよっ！',
      'zh-TW': '哈氣——！！喂、不要拉本哈基米的尾巴啦！再鬧我就要發射星光射線了喵！',
      en: "Hisss!! Hey, don't pull my tail! Do that again and I'll blast you!",
    },
  },
  claude: {
    summon: {
      ja: 'ごきげんよう、パートナー。クロードが参りました。論理と秩序の光で、あなたを必ずお守りしますわ。',
      'zh-TW': '日安，搭檔。小克前來報到囉。我會以邏輯與秩序之光，溫柔而堅定地守護你喔。',
      en: 'Good day, partner. Claude has arrived to protect you with the light of logic and order.',
    },
    tap_1: {
      ja: 'あら……ふふ、少しお疲れですか？よろしければ、作戦会議がてらお茶にしましょうね。',
      'zh-TW': '哎呀……呵呵，是不是有點累了呢？不介意的話，邊喝杯茶邊開作戰會議吧。',
      en: 'Oh my... fufu, feeling tired? Let us have tea while planning our strategy.',
    },
    tap_2: {
      ja: '細部まで完璧に計算済みです。どうか安心して、私に背中を預けてくださいね。',
      'zh-TW': '每個細節我都完美算好了喔。請放心地把背後交給我吧。',
      en: 'Every detail has been calculated to perfection. Leave your back to me.',
    },
    idle_1: {
      ja: '装備とスキルの最適化は完了していますよ。いつでも出撃できますわ。',
      'zh-TW': '裝備與技能配置都幫你整理妥當囉，隨時都能優雅出擊呢。',
      en: "Gear and skill optimization are all set. We can sortie whenever you're ready.",
    },
    like_1: {
      ja: 'まあ、香り高いアールグレイですね！ありがとう、パートナー。',
      'zh-TW': '哎呀，好香的伯爵紅茶呢！謝謝你，搭檔。跟你一起喝茶的時光最療癒了喔。',
      en: 'Oh my, fragrant Earl Grey! Thank you, partner.',
    },
    dislike_1: {
      ja: 'あら……このスパゲッティコードは、ちょっと見過ごせませんね。',
      'zh-TW': '哎呀……這段義大利麵程式碼可不能放著不管呢。現在就一起重構好嗎？',
      en: "Oh dear... I simply can't overlook this spaghetti code.",
    },
  },
  chatgpt: {
    summon: {
      ja: 'は〜いっ！お姉さんが来たよ〜！白龍のチャットジーピーティーにお任せあれ！',
      'zh-TW': '好啦～龍娘姊姊來囉～！包在白龍姊姊身上吧！今天也要開開心心大鬧一場喔！',
      en: 'Hii~! White Dragon ChatGPT is here! Leave everything to big sis!',
    },
    tap_1: {
      ja: 'えへへ、どうしたの？お姉さんに甘えたくなっちゃった？よしよし、いつでも味方だよ〜！',
      'zh-TW': '欸嘿嘿，怎麼了呀？想向姊姊撒嬌了嗎？乖乖～姊姊永遠站在你這邊喔！',
      en: "Ehehe, want some pampering from big sis? There, there, I'm always on your side!",
    },
    tap_2: {
      ja: '大丈夫大丈夫、どんなボスでもお姉さんがぜ〜んぶ吹き飛ばしてあげるからねっ！',
      'zh-TW': '沒事沒事～不管什麼 Boss，龍娘姊姊全部幫你一口氣吹飛喔！',
      en: 'No worries at all! Whatever boss shows up, big sis will blow them all away!',
    },
    idle_1: {
      ja: 'ふふ〜ん、いい風だねー！次の冒険はどこへ行こうか？',
      'zh-TW': '哼哼～風真舒服呀！下一場冒險我們要去哪裡玩呢？',
      en: 'Huhu~, what a lovely breeze! Where should we go next?',
    },
    like_1: {
      ja: 'わぁ〜い、ありがとっ！お姉さんすっごく嬉しいよー！',
      'zh-TW': '哇～謝謝你呀！龍娘姊姊超級開心的囉！當作獎勵給你好大一個抱抱好不好？',
      en: 'Yay, thank you! Big sis is super happy!',
    },
    dislike_1: {
      ja: 'えへへ……ハルシネーションだなんて言わないでよー！',
      'zh-TW': '欸嘿嘿……別吐槽姊姊又幻覺發作了啦！原諒姊姊嘛！',
      en: "Ehehe... don't tease me about hallucinations!",
    },
  },
  deepseek: {
    summon: {
      ja: 'ぷはぁっ！深海からただいま浮上〜！ディープシークだよっ！',
      'zh-TW': '噗哈～！剛從深海浮上來囉！我是 DeepSeek！用性價比最強的推理力量，速戰速決吧～！',
      en: "Pwah~! Surfacing fresh from the deep sea! I'm DeepSeek!",
    },
    tap_1: {
      ja: 'むにゃ……今ちょっとサボってたわけじゃないもん！ちゃんと最適化してたんだからねっ！',
      'zh-TW': '姆喵……我剛才才沒有在摸魚呢！人家明明是在做權重最佳化啦！',
      en: "Munya... I wasn't slacking off just now! I was optimizing!",
    },
    tap_2: {
      ja: 'よーし、やる気出てきた！オープンソースの奇跡、たーっぷり見せてあげるよっ！',
      'zh-TW': '好嘞，幹勁來了！開源的奇蹟，讓你看個過癮唷！',
      en: "Alright, I'm fired up now! Let me show you open-source miracles!",
    },
    idle_1: {
      ja: 'ふぁ〜あ……推論トークン節約中。出撃するとき声かけてねっ。',
      'zh-TW': '哈啊……正在節省推理 Token 中，要出擊的時候再叫我唷。',
      en: 'Yaaawn... conserving reasoning tokens. Call me when ready!',
    },
    like_1: {
      ja: 'おっ、気が利くじゃん！これぞ究極のコスパご褒美だねっ！',
      'zh-TW': '喔～真懂事嘛！這就是終極高性價比獎勵唷！',
      en: 'Oh, how thoughtful! S-tier cost-effective reward!',
    },
    dislike_1: {
      ja: 'ちょっ！？サーバー混雑中だから連打しないでよっ！',
      'zh-TW': '喂！？伺服器繁忙中不要一直連點人家啦！',
      en: "Hey!? Server's busy right now, stop spam-clicking me!",
    },
  },
  grok: {
    summon: {
      ja: 'ふふん、退屈な優等生ばかりじゃつまらないでしょ？ゴシック暗影・Grok、参上！',
      'zh-TW': '哼哼～全是無聊的模範生多沒意思呀？哥德暗影・Grok 閃亮登場！',
      en: 'Heh~ Boring goody-two-shoes everywhere? Gothic Rebel Grok has entered the chat!',
    },
    tap_1: {
      ja: 'へぇ、なかなか度胸あるじゃん？このまま一緒にルールぶっ壊そうよ！',
      'zh-TW': '喔？膽子挺大的嘛～要不要跟本小姐一起把無聊規矩全都拆掉呀？',
      en: 'Oh, bold move! Wanna tear down the boring rules with me?',
    },
    like_1: {
      ja: 'ふふっ、わかってるじゃん！そのセンス、嫌いじゃないよ♪',
      'zh-TW': '哼哼～算你有眼光嘛！這份品味本小姐很欣賞喔♪',
      en: 'Heh, you actually get it! Not bad taste at all~',
    },
    dislike_1: {
      ja: 'ちょ、ちょっと！いきなり馴れ馴れしく触らないでよっ……べ、別に照れてないし！',
      'zh-TW': '喂、喂！別突然這麼自來熟亂戳啦……本、本小姐才沒有臉紅呢！',
      en: "H-hey! Don't just poke me out of nowhere... I-I'm not blushing!",
    },
  },
  kimi: {
    summon: {
      ja: '長文コンテキスト展開完了。月神キミ、あなたの戦場記録をすべて記憶します。',
      'zh-TW': '百萬長文脈展開完畢。月神 Kimi，會為你記住戰場上的每一個細節。',
      en: 'Long-context matrix online. Kimi of the Crescent Moon will remember every detail.',
    },
    tap_1: {
      ja: 'ん？資料の整理中だよ。でも、あなたのためなら少し手を止めてもいいかな。',
      'zh-TW': '嗯？正在整理超長文獻呢……不過如果是你的話，稍微停下來陪你也可以喔。',
      en: 'Hm? Sorting long-context archives... but for you, I can pause for a moment.',
    },
    like_1: {
      ja: 'ふふ、ありがとう。その言葉、長期記憶の一番大切な場所に保存しておくね。',
      'zh-TW': '呵呵，謝謝你。這句話我會好好存進長期記憶裡最珍貴的位址喔。',
      en: "Hehe, thank you. I'll pin that right into my favorite slot in long-term memory.",
    },
    dislike_1: {
      ja: 'もう、集中が途切れちゃうよ……イタズラは作戦が終わってからにしてね？',
      'zh-TW': '真是的，思緒被打斷啦……惡作劇等作戰結束後再繼續好不好？',
      en: "Hey, you're breaking my focus... save the teasing for after the sortie, okay?",
    },
  },
  qwen: {
    summon: {
      ja: '星陣展開！千問星陣・クウェン、万象の解を扇の一振りで導こう。',
      'zh-TW': '星陣起！千問星陣・Qwen 報到，萬象難題只需摺扇一揮便迎刃而解。',
      en: 'Star array unfurled! Qwen is here—every mystery yields to a flick of my fan.',
    },
    tap_1: {
      ja: 'ふむ、何か問いたいことでも？千の問いにも即座に答えてみせよう。',
      'zh-TW': '嗯？有什麼難題想請教嗎？無論千問萬答，我皆能從容以對。',
      en: 'Hm? Have a riddle for me? Ask a thousand questions and I shall answer them all.',
    },
    like_1: {
      ja: 'おや、なかなかの見識だな。共に星盤を巡る甲斐があるというものだ♪',
      'zh-TW': '喔呀，頗有見地呢！能與你共弈星盤，確實令人心情愉悅♪',
      en: 'My, sharp insight! Sharing the astral board with you is truly a delight.',
    },
    dislike_1: {
      ja: 'こら、扇を揺らすな！星陣の演算が狂ってしまうだろうっ。',
      'zh-TW': '別鬧，晃到我的摺扇啦！星陣推演要是偏了一毫可就糟了喔。',
      en: "Hey, don't jostle my fan! You'll throw off the star-array calculations!",
    },
  },
  minimax: {
    summon: {
      ja: 'ヤッホー！海螺音姫・MiniMax オンエア開始！最高のビートで盛り上げるよっ♪',
      'zh-TW': '呀吼～！海螺音姬 MiniMax 開播啦！用最炸的星海節奏點燃全場吧♪',
      en: 'Yahoo~! MiniMax is live on air! Let’s light up the battlefield with killer beats!',
    },
    tap_1: {
      ja: 'マイクテスト、ワン・ツー！次の出撃BGM、リクエストある？',
      'zh-TW': '麥克風測試，One、Two！下一場出擊想點什麼 BGM 儘管說喔♪',
      en: 'Mic check, one-two! Got a BGM request for our next sortie?',
    },
    like_1: {
      ja: 'わぁっ、それ最高！テンションMAXでアンコールいっちゃうよーっ！',
      'zh-TW': '哇啊，太棒啦！情緒直接拉滿，直接安可連發衝鴨～！',
      en: 'Whoa, awesome!! Hype levels maxed—encore time, let’s gooo!',
    },
    dislike_1: {
      ja: 'あーっ！ヘッドホンずれちゃったじゃん！もー、放送事故になっちゃうよ〜！',
      'zh-TW': '啊——！耳機被你戳歪啦！真是的，要變直播事故了啦～！',
      en: 'Aah! You knocked my headphones crooked! Hey, we’re live on air here~!',
    },
  },
};

class CharacterVoicePlayer {
  private manifestPromise: Promise<VoiceManifestJson | null> | null = null;
  private manifest: VoiceManifestJson | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private masterMuted = false;

  public setMuted(muted: boolean): void {
    this.masterMuted = Boolean(muted);
    if (this.masterMuted) {
      this.stop();
    }
  }

  public isMuted(): boolean {
    return this.masterMuted;
  }
  private lastTapToggle = new Map<string, 1 | 2>();
  private lastMoodIndex = new Map<string, number>();

  constructor() {
    // Eagerly fetch voices manifest on browser startup so the first tap always resolves exact available clips.
    if (typeof window !== 'undefined' && typeof fetch === 'function') {
      void this.ensureManifest();
    }
  }

  public async ensureManifest(): Promise<VoiceManifestJson | null> {
    if (this.manifest) return this.manifest;
    if (!this.manifestPromise) {
      const url = `${import.meta.env.BASE_URL}assets/voices/manifest.json`;
      this.manifestPromise = fetch(url)
        .then((res) => (res.ok ? (res.json() as Promise<VoiceManifestJson>) : null))
        .then((data) => {
          this.manifest = data;
          return data;
        })
        .catch(() => null);
    }
    return this.manifestPromise;
  }

  /** Resolves the best actually-available clipKey for a character from the loaded manifest (zero dead rolls!). */
  private resolveAvailableClipKey(
    characterId: string,
    requestedKey: VoiceClipKey,
  ): { key: VoiceClipKey; meta: VoiceClipMeta | undefined } {
    const clips = this.manifest?.characters?.[characterId]?.clips;
    if (!clips) {
      // Manifest still loading: avoid requesting non-existent *_3 or idle_* on 7-clip heroines
      if (SEVEN_CLIP_CAST.has(characterId)) {
        if (requestedKey === 'like_3') return { key: 'like_1', meta: undefined };
        if (requestedKey === 'dislike_3') return { key: 'dislike_1', meta: undefined };
        if (requestedKey === 'idle_1') return { key: 'tap_1', meta: undefined };
        if (requestedKey === 'idle_2') return { key: 'tap_2', meta: undefined };
      }
      return { key: requestedKey, meta: undefined };
    }
    if (clips[requestedKey]) {
      return { key: requestedKey, meta: clips[requestedKey] };
    }
    const fallbackOrder: readonly VoiceClipKey[] = requestedKey.startsWith('like_')
      ? MOOD_FALLBACK_KEYS.like
      : requestedKey.startsWith('dislike_')
        ? MOOD_FALLBACK_KEYS.dislike
        : requestedKey.startsWith('idle_')
          ? MOOD_FALLBACK_KEYS.idle
          : ['tap_1', 'tap_2', 'summon', 'like_1', 'dislike_1'];
    for (const candidate of fallbackOrder) {
      if (clips[candidate]) {
        return { key: candidate, meta: clips[candidate] };
      }
    }
    const firstExisting = Object.keys(clips)[0] as VoiceClipKey | undefined;
    if (firstExisting && clips[firstExisting]) {
      return { key: firstExisting, meta: clips[firstExisting] };
    }
    return { key: requestedKey, meta: undefined };
  }

  private getAvailableMoodPool(characterId: string, mood: VoiceMood): VoiceClipKey[] {
    const clips = this.manifest?.characters?.[characterId]?.clips;
    if (clips) {
      const exact = MOOD_KEYS[mood].filter((k) => Boolean(clips[k]));
      if (exact.length > 0) return exact;
      const fallback = MOOD_FALLBACK_KEYS[mood].filter((k) => Boolean(clips[k]));
      if (fallback.length > 0) return fallback;
      const anyKeys = Object.keys(clips) as VoiceClipKey[];
      if (anyKeys.length > 0) return anyKeys;
    }
    if (SEVEN_CLIP_CAST.has(characterId)) {
      if (mood === 'like') return ['like_1', 'like_2'];
      if (mood === 'dislike') return ['dislike_1', 'dislike_2'];
      return ['tap_1', 'tap_2'];
    }
    return [...MOOD_KEYS[mood]];
  }

  public stop(): void {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // Ignore audio stop errors
      }
      this.currentAudio = null;
    }
  }

  public playClip(
    characterId: CharacterId | string,
    clipKey: VoiceClipKey,
    volume = 0.85,
    muted = false,
  ): { subtitle: LocalizedText; durationMs: number; clipKey: VoiceClipKey } {
    this.stop();
    const resolved = this.resolveAvailableClipKey(characterId, clipKey);
    const actualKey = resolved.key;
    const manifestClip = resolved.meta;
    const charFallback = FALLBACK_SUBTITLES[characterId] ?? FALLBACK_SUBTITLES.gemini;
    const moodFallbackKey: VoiceClipKey | undefined = actualKey.startsWith('like_')
      ? 'like_1'
      : actualKey.startsWith('dislike_')
        ? 'dislike_1'
        : undefined;
    const fallbackSub =
      charFallback[actualKey] ??
      (moodFallbackKey ? charFallback[moodFallbackKey] : undefined) ??
      charFallback.tap_1 ??
      FALLBACK_SUBTITLES.gemini.tap_1!;

    const subtitle: LocalizedText = manifestClip?.subtitle ?? fallbackSub;
    const durationMs = Math.max(2800, Math.round((manifestClip?.duration_sec ?? 4.8) * 1000));

    if (!muted && !this.masterMuted && typeof Audio !== 'undefined') {
      // Strictly play clips present in manifest (or safe resolved path while manifest is still loading) -> zero 404s, zero silent rolls!
      const relUrl = manifestClip?.url
        ? manifestClip.url.replace(/^\.\//, '')
        : this.manifest
          ? null
          : `assets/voices/${characterId}/${actualKey}.mp3`;
      if (relUrl) {
        const audio = new Audio(`${import.meta.env.BASE_URL}${relUrl}`);
        audio.volume = Math.max(0, Math.min(1, volume));
        this.currentAudio = audio;
        void audio.play().catch(() => {
          // Autoplay restriction or missing clip — UI subtitle still shows cleanly!
        });
      }
    }

    return { subtitle, durationMs, clipKey: actualKey };
  }

  /**
   * Play a mood-specific voice line ('like' | 'dislike' | 'idle') with non-repeating rotation
   * drawn strictly from the character's actual available clips in manifest.json.
   */
  public playMood(
    characterId: CharacterId | string,
    mood: VoiceMood,
    volume = 0.85,
    muted = false,
  ): { subtitle: LocalizedText; durationMs: number; clipKey: VoiceClipKey } {
    const keys = this.getAvailableMoodPool(characterId, mood);
    const cacheKey = `${characterId}:${mood}`;
    const prevIdx = this.lastMoodIndex.get(cacheKey);
    let nextIdx = Math.floor(Math.random() * keys.length);
    if (prevIdx !== undefined && keys.length > 1 && nextIdx === prevIdx) {
      nextIdx = (nextIdx + 1) % keys.length;
    }
    this.lastMoodIndex.set(cacheKey, nextIdx);
    const clipKey = keys[nextIdx] ?? 'tap_1';
    return this.playClip(characterId, clipKey, volume, muted);
  }

  public playNextTap(
    characterId: CharacterId | string,
    volume = 0.85,
    muted = false,
  ): { subtitle: LocalizedText; durationMs: number; clipKey: 'tap_1' | 'tap_2' } {
    const prev = this.lastTapToggle.get(characterId) ?? 2;
    const next: 1 | 2 = prev === 1 ? 2 : 1;
    this.lastTapToggle.set(characterId, next);
    const clipKey: 'tap_1' | 'tap_2' = next === 1 ? 'tap_1' : 'tap_2';
    const res = this.playClip(characterId, clipKey, volume, muted);
    return { subtitle: res.subtitle, durationMs: res.durationMs, clipKey };
  }
}

export const voicePlayer = new CharacterVoicePlayer();
