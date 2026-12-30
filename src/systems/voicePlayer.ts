import type { CharacterId, LocalizedText } from '../types/game';

export type VoiceClipKey = 'summon' | 'tap_1' | 'tap_2';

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

const FALLBACK_SUBTITLES: Record<string, Record<VoiceClipKey, LocalizedText>> = {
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
      ja: 'さあ、今日も張り切って行こう！お姉さんの白龍ブレスで一掃しちゃうよっ！',
      'zh-TW': '好囉，今天也充滿幹勁出發吧！用姊姊的白龍吐息一口氣清場喔！',
      en: "Let's give it our all today! One White Dragon Breath will clear the field!",
    },
  },
  deepseek: {
    summon: {
      ja: '深淵より参上……ディープシーク、推論開始。全ての敵を静かに最適化しましょう。',
      'zh-TW': '自深淵現身……DeepSeek 推理啟動。讓我靜靜將所有敵人最佳化吧。',
      en: 'Emerging from the abyss... DeepSeek reasoning engaged.',
    },
    tap_1: {
      ja: 'ん……私の思考を邪魔するなんて、大胆ですね。……まあ、あなたなら悪くありません。',
      'zh-TW': '嗯……居然敢打斷我的思考，膽子真不小呢。……不過，如果是你的話倒也不壞。',
      en: "Hmm... interrupting my reasoning is bold. ...Though if it's you, I don't mind.",
    },
    tap_2: {
      ja: '次のステージの最適解は計算済みです。いつでも出撃を命じてください。',
      'zh-TW': '下一關的最優解已經算出來了。隨時下令出擊吧。',
      en: 'The optimal solution for the next stage is ready. Give the order whenever you wish.',
    },
  },
};

class CharacterVoicePlayer {
  private manifestPromise: Promise<VoiceManifestJson | null> | null = null;
  private manifest: VoiceManifestJson | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private lastTapToggle = new Map<string, 1 | 2>();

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
  ): { subtitle: LocalizedText; durationMs: number } {
    this.stop();
    const manifestClip = this.manifest?.characters?.[characterId]?.clips?.[clipKey];
    const fallbackSub =
      FALLBACK_SUBTITLES[characterId]?.[clipKey] ??
      FALLBACK_SUBTITLES.gemini[clipKey];

    const subtitle: LocalizedText = manifestClip?.subtitle ?? fallbackSub;
    const durationMs = Math.max(3200, Math.round((manifestClip?.duration_sec ?? 5.5) * 1000));

    if (!muted && typeof Audio !== 'undefined') {
      const relUrl = manifestClip?.url
        ? manifestClip.url.replace(/^\.\//, '')
        : `assets/voices/${characterId}/${clipKey}.mp3`;
      const audio = new Audio(`${import.meta.env.BASE_URL}${relUrl}`);
      audio.volume = Math.max(0, Math.min(1, volume));
      this.currentAudio = audio;
      void audio.play().catch(() => {
        // Autoplay restriction or missing clip — UI subtitle still shows cleanly!
      });
    }

    return { subtitle, durationMs };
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
    return { ...res, clipKey };
  }
}

export const voicePlayer = new CharacterVoicePlayer();
