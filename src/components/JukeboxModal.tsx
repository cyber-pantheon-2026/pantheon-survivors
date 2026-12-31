import React, { useEffect, useMemo, useState } from 'react';
import type { SaveData } from '../types/game';
import {
  JUKEBOX_TRACKS,
  getJukeboxTrackById,
  isJukeboxTrackUnlocked,
  type JukeboxTrackDef,
} from '../data/bgmTracks';
import { useI18n } from '../i18n/I18nContext';
import { bgmEngine } from '../systems/bgmEngine';
import { soundEngine } from '../systems/soundEngine';
import '../styles/jukebox_gacha_v2.css';

export interface JukeboxModalProps {
  save: SaveData;
  equippedMenuBgm?: string | null;
  unlockedBgms?: readonly string[];
  onEquipMenuBgm: (trackId: string) => void;
  onClose: () => void;
}

type JukeboxFilter = 'all' | 'gacha' | 'stage';

export const JukeboxModal: React.FC<JukeboxModalProps> = ({
  save,
  equippedMenuBgm,
  unlockedBgms,
  onEquipMenuBgm,
  onClose,
}) => {
  const { pick } = useI18n();
  const activeEquippedId = equippedMenuBgm ?? bgmEngine.getPreferredLobbyTrack() ?? 'lobby';
  const clearedStages = useMemo(
    () =>
      Object.entries(save.stageProgress ?? {})
        .filter(([, prog]) => Boolean(prog?.cleared))
        .map(([stageId]) => stageId),
    [save.stageProgress],
  );

  const [filter, setFilter] = useState<JukeboxFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(activeEquippedId);
  const [isPlaying, setIsPlaying] = useState<boolean>(!bgmEngine.isPaused());
  const [progressPct, setProgressPct] = useState<number>(18);

  const unlockedSet = useMemo(() => {
    const s = new Set<string>();
    for (const tr of JUKEBOX_TRACKS) {
      if (isJukeboxTrackUnlocked(tr, clearedStages, unlockedBgms)) {
        s.add(tr.id);
      }
    }
    return s;
  }, [clearedStages, unlockedBgms]);

  const filteredTracks = useMemo(() => {
    if (filter === 'gacha') return JUKEBOX_TRACKS.filter((t) => t.source === 'gacha' || t.source === 'default');
    if (filter === 'stage') return JUKEBOX_TRACKS.filter((t) => t.source === 'stage_clear');
    return JUKEBOX_TRACKS;
  }, [filter]);

  const selectedTrack: JukeboxTrackDef = useMemo(
    () => getJukeboxTrackById(selectedId),
    [selectedId],
  );

  // Smooth visual playback progress ticker while playing
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setProgressPct((prev) => (prev >= 100 ? 0 : prev + 1.2));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const handleSelectAndPlay = (track: JukeboxTrackDef) => {
    if (!unlockedSet.has(track.id)) {
      soundEngine.playUiClick();
      return;
    }
    soundEngine.unlock();
    soundEngine.playUiClick();
    setSelectedId(track.id);
    setProgressPct(0);
    bgmEngine.playTrackById(track.id);
    setIsPlaying(true);
  };

  const handleTogglePlay = () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    if (isPlaying) {
      bgmEngine.pause();
      setIsPlaying(false);
    } else {
      bgmEngine.playTrackById(selectedTrack.id);
      setIsPlaying(true);
    }
  };

  const handleStepTrack = (delta: -1 | 1) => {
    const unlockedList = filteredTracks.filter((t) => unlockedSet.has(t.id));
    if (unlockedList.length === 0) return;
    const idx = unlockedList.findIndex((t) => t.id === selectedId);
    const next = unlockedList[(idx + delta + unlockedList.length) % unlockedList.length];
    handleSelectAndPlay(next);
  };

  const handleEquipSelected = () => {
    if (!unlockedSet.has(selectedTrack.id)) return;
    soundEngine.playLevelUp();
    bgmEngine.setPreferredLobbyTrack(selectedTrack.id);
    onEquipMenuBgm(selectedTrack.id);
  };

  const handleClose = () => {
    soundEngine.playUiClick();
    // Restore equipped lobby BGM when closing jukebox
    bgmEngine.setPreferredLobbyTrack(activeEquippedId);
    bgmEngine.playLobby();
    onClose();
  };

  const unlockedCount = unlockedSet.size;
  const totalCount = JUKEBOX_TRACKS.length;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({ 'zh-TW': '星界音樂盒', en: 'Astral Music Jukebox', ja: '星界ミュージックボックス' })}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className="modal-panel modal-panel--wide gacha-modal jb-unified-panel panel-themed panel-themed--jukebox"
        style={{ ['--panel-bg-url' as string]: `url("${import.meta.env.BASE_URL}assets/ui/panel_bg_jukebox.webp")` }}
        data-testid="jukebox-modal"
      >
        {/* Unified Gacha-Style Header */}
        <header className="modal-header">
          <div>
            <div className="gacha-header-badges">
              <span className="gacha-f2p-pill">
                🎵{' '}
                {pick({
                  'zh-TW': `已收錄 ${unlockedCount} / ${totalCount} 首星界原聲帶`,
                  en: `COLLECTED ${unlockedCount} / ${totalCount} ASTRAL OST TRACKS`,
                  ja: `収録 ${unlockedCount} / ${totalCount} 曲・星界サウンドトラック`,
                })}
              </span>
            </div>
            <h2 className="modal-header__title">
              ✦{' '}
              {pick({
                'zh-TW': '星界音樂盒 · Music Jukebox',
                en: 'Astral Music Jukebox',
                ja: '星界ミュージックボックス',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW': '破關或於音樂轉蛋解鎖曲目後，即可隨時回播並設為主選單／大廳專屬背景音樂！',
                en: 'Unlock tracks via Stage Clear or Music Gacha to preview and set as your Menu & Lobby BGM!',
                ja: 'ステージクリアや音楽ガチャで解放した楽曲を自由に試聴し、ロビーBGMに設定できます！',
              })}
            </p>
          </div>
          <button type="button" className="modal-close" onClick={handleClose} aria-label="Close">
            ✕
          </button>
        </header>

        {/* Unified Pill Filter Tabs (Matching Gacha Banner Tabs!) */}
        <div className="gacha-banner-tabs" role="tablist">
          {([
            ['all', { 'zh-TW': '✦ 全部曲目', en: '✦ All Tracks', ja: '✦ すべて' }],
            ['gacha', { 'zh-TW': '🎵 音樂轉蛋 / 大廳曲', en: '🎵 Gacha & Lobby', ja: '🎵 ガチャ・ロビー' }],
            ['stage', { 'zh-TW': '⚔ 關卡原聲帶 (S1–S6)', en: '⚔ Stage OST (S1–S6)', ja: '⚔ ステージOST (S1–S6)' }],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`gacha-banner-tab ${filter === key ? 'active' : ''}`}
              onClick={() => {
                soundEngine.playUiClick();
                setFilter(key);
              }}
            >
              {pick(label)}
            </button>
          ))}
        </div>

        <div className="modal-body jb-unified-body">

        {/* Now Playing Vinyl Deck */}
        <section className="jb-now-playing" style={{ ['--jb-accent' as string]: selectedTrack.accentColor }}>
          <div className={`jb-vinyl ${isPlaying ? 'is-spinning' : ''}`} aria-hidden="true">
            <div className="jb-vinyl__label">✦</div>
          </div>

          <div className="jb-now-playing__info">
            <div className="jb-now-playing__badges">
              <span className="jb-badge jb-badge--bpm">{selectedTrack.bpm} BPM</span>
              {selectedTrack.rarity && (
                <span className={`jb-badge jb-badge--${selectedTrack.rarity}`}>
                  {selectedTrack.rarity.toUpperCase()}
                </span>
              )}
              {activeEquippedId === selectedTrack.id && (
                <span className="jb-badge jb-badge--equipped">
                  ★ {pick({ 'zh-TW': '目前大廳 BGM', en: 'ACTIVE LOBBY BGM', ja: 'ロビーBGM設定中' })}
                </span>
              )}
            </div>

            <h3 className="jb-now-playing__title">{pick(selectedTrack.title)}</h3>
            <p className="jb-now-playing__sub">{pick(selectedTrack.subtitle)}</p>

            {/* Progress Bar */}
            <div className="jb-progress-bar" aria-hidden="true">
              <div className="jb-progress-bar__fill" style={{ width: `${progressPct}%` }} />
            </div>

            {/* Playback Controls */}
            <div className="jb-controls">
              <button type="button" className="jb-ctrl-btn" onClick={() => handleStepTrack(-1)} title="Previous">
                ⏮
              </button>
              <button
                type="button"
                className="jb-ctrl-btn jb-ctrl-btn--primary"
                onClick={handleTogglePlay}
                data-testid="jukebox-play-toggle"
              >
                {isPlaying ? '⏸' : '▶'}
              </button>
              <button type="button" className="jb-ctrl-btn" onClick={() => handleStepTrack(1)} title="Next">
                ⏭
              </button>

              <button
                type="button"
                className={`jb-equip-btn ${activeEquippedId === selectedTrack.id ? 'is-equipped' : ''}`}
                disabled={!unlockedSet.has(selectedTrack.id) || activeEquippedId === selectedTrack.id}
                onClick={handleEquipSelected}
                data-testid="jukebox-equip-btn"
              >
                {activeEquippedId === selectedTrack.id
                  ? pick({ 'zh-TW': '✓ 已設為大廳背景音樂', en: '✓ Set as Lobby BGM', ja: '✓ ロビーBGMに設定済み' })
                  : pick({ 'zh-TW': '★ 設為主選單 / 大廳 BGM', en: '★ Set as Menu & Lobby BGM', ja: '★ メニュー・ロビーBGMに設定' })}
              </button>
            </div>
          </div>
        </section>

        {/* Track List */}
        <div className="jb-track-list">
          {filteredTracks.map((track) => {
            const unlocked = unlockedSet.has(track.id);
            const isSelected = selectedId === track.id;
            const isEquipped = activeEquippedId === track.id;
            return (
              <button
                key={track.id}
                type="button"
                className={`jb-track-row ${isSelected ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}`}
                onClick={() => handleSelectAndPlay(track)}
              >
                <span className="jb-track-row__icon" aria-hidden="true">
                  {!unlocked ? '🔒' : isSelected && isPlaying ? '🎶' : '♪'}
                </span>
                <div className="jb-track-row__body">
                  <div className="jb-track-row__name">
                    {pick(track.title)}
                    {isEquipped && (
                      <span className="jb-mini-tag jb-mini-tag--gold">
                        {pick({ 'zh-TW': '大廳中', en: 'LOBBY', ja: '設定中' })}
                      </span>
                    )}
                    {track.rarity && (
                      <span className={`jb-mini-tag jb-mini-tag--${track.rarity}`}>
                        {track.rarity.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="jb-track-row__desc">
                    {unlocked
                      ? pick(track.subtitle)
                      : track.source === 'gacha'
                      ? pick({
                          'zh-TW': '於【音樂轉蛋池】抽中後解鎖試聽與大廳設定',
                          en: 'Unlock via the Music Gacha banner',
                          ja: '音楽ガチャで入手すると解放',
                        })
                      : pick({
                          'zh-TW': `通關 Stage ${track.stageNumber ?? 1} 後解鎖試聽`,
                          en: `Clear Stage ${track.stageNumber ?? 1} to unlock`,
                          ja: `Stage ${track.stageNumber ?? 1} クリアで解放`,
                        })}
                  </div>
                </div>
                <span className="jb-track-row__bpm">{track.bpm} BPM</span>
              </button>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
};
