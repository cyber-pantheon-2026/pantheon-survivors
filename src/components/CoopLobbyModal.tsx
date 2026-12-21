import React, { useEffect, useMemo, useState } from 'react';
import type { CharacterId, CoopRoomState, SaveData, StageId } from '../types/game';
import { CHARACTER_REGISTRY, getCharacterById } from '../data/characters';
import { getStageById } from '../data/stages';
import { useI18n } from '../i18n/I18nContext';
import {
  loadSavedCoopNickname,
  saveCoopNickname,
  survivorsRealtime,
  type CoopClientSnapshot,
} from '../net/survivorsRealtime';
import { getCampaignOrder, isCampaignUnlocked } from '../systems/saveManager';
import { soundEngine } from '../systems/soundEngine';

export interface CoopLobbyModalProps {
  save: SaveData;
  selectedCharacterId: CharacterId;
  selectedStageId: StageId;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectStage: (stageId: StageId) => void;
  onFallbackSolo: () => void;
  onClose: () => void;
}

function mapErrorMessage(
  code: string | undefined,
  pick: (t: { 'zh-TW': string; en: string; ja: string }) => string,
): string {
  const upper = (code ?? '').toUpperCase();
  if (upper.includes('NOT_FOUND') || upper.includes('NO_ROOM')) {
    return pick({
      'zh-TW': '找不到此房間代碼，請確認後再試。',
      en: 'Room code not found. Please check the code and try again.',
      ja: 'ルームコードが見つかりません。コードを確認して再試行してください。',
    });
  }
  if (upper.includes('FULL')) {
    return pick({
      'zh-TW': '此房間人數已滿，請建立新房間或使用快速配對。',
      en: 'This room is full. Create a new room or try Quick Match.',
      ja: 'このルームは満員です。新規作成またはクイックマッチをお試しください。',
    });
  }
  if (upper.includes('STARTED') || upper.includes('IN_PROGRESS') || upper.includes('PLAYING')) {
    return pick({
      'zh-TW': '此房間已經開始出擊，無法中途加入。',
      en: 'This room has already launched into battle.',
      ja: 'このルームはすでに出撃済みです。',
    });
  }
  if (upper.includes('TIMEOUT') || upper.includes('CONNECTION') || upper.includes('NOT_CONNECTED')) {
    return pick({
      'zh-TW': '無法連線至星界即時伺服器，請稍後再試或改以單人模式出擊。',
      en: 'Could not reach the realtime server. Retry or switch to Solo mode.',
      ja: 'リアルタイムサーバーへ接続できません。再試行するかソロ出撃をご利用ください。',
    });
  }
  return pick({
    'zh-TW': '連線操作未完成，請重試或切換單人模式。',
    en: 'Action could not be completed. Please retry or play Solo.',
    ja: '操作を完了できませんでした。再試行するかソロでプレイしてください。',
  });
}

export const CoopLobbyModal: React.FC<CoopLobbyModalProps> = ({
  save,
  selectedCharacterId,
  selectedStageId,
  onSelectCharacter,
  onSelectStage,
  onFallbackSolo,
  onClose,
}) => {
  const { pick } = useI18n();
  const baseUrl = import.meta.env.BASE_URL;

  const defaultName = useMemo(
    () =>
      pick({
        'zh-TW': '星界旅者',
        en: 'Starlight',
        ja: '星界の旅人',
      }),
    [pick],
  );

  const [snapshot, setSnapshot] = useState<CoopClientSnapshot>(() =>
    survivorsRealtime.getSnapshot(),
  );
  const [nickname, setNickname] = useState<string>(() => loadSavedCoopNickname() || defaultName);
  const [joinCode, setJoinCode] = useState<string>('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const stageOrder = useMemo(() => getCampaignOrder(), []);
  const unlockedChars = useMemo(
    () => new Set<CharacterId>(save.unlockedCharacters),
    [save.unlockedCharacters],
  );
  const playableSorted = useMemo(
    () => [...CHARACTER_REGISTRY].sort((a, b) => a.order - b.order),
    [],
  );

  // Subscribe to realtime client updates and eagerly warm connection when lobby opens
  useEffect(() => {
    const unsubState = survivorsRealtime.onStateChange((next) => {
      setSnapshot(next);
    });
    const unsubStage = survivorsRealtime.onRemoteStageSync((ev) => {
      if (ev.payload.kind === 'stage_select' && ev.payload.stageId) {
        onSelectStage(ev.payload.stageId);
      }
    });
    void survivorsRealtime.connect();
    return () => {
      unsubState();
      unsubStage();
    };
  }, [onSelectStage]);

  // Escape closes modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        soundEngine.playUiClick();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const room: CoopRoomState | null = snapshot.room;
  const localSocketId = snapshot.socketId;
  const isHost = Boolean(room && localSocketId && room.hostId === localSocketId);
  const mySeat = useMemo(
    () => room?.seats.find((s) => s.socketId === localSocketId) ?? null,
    [room, localSocketId],
  );
  const activeStageId: StageId = (room?.meta?.stageId as StageId | undefined) ?? selectedStageId;
  const activeStage = getStageById(activeStageId);

  const effectiveNickname = (nickname.trim() || defaultName).slice(0, 18);

  const handleNicknameChange = (val: string) => {
    setNickname(val);
    if (val.trim()) saveCoopNickname(val);
  };

  const handleCreateRoom = async () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setErrorToast(null);
    setBusyAction('create');
    saveCoopNickname(effectiveNickname);
    const res = await survivorsRealtime.createRoom({
      playerName: effectiveNickname,
      characterId: selectedCharacterId,
      stageId: selectedStageId,
      maxSeats: 4,
      isPublic: true,
    });
    setBusyAction(null);
    if (!res.ok) {
      setErrorToast(mapErrorMessage(res.error, pick));
    }
  };

  const handleQuickMatch = async () => {
    soundEngine.unlock();
    soundEngine.playUiClick();
    setErrorToast(null);
    setBusyAction('quick');
    saveCoopNickname(effectiveNickname);
    const res = await survivorsRealtime.quickMatch({
      playerName: effectiveNickname,
      characterId: selectedCharacterId,
      stageId: selectedStageId,
    });
    setBusyAction(null);
    if (!res.ok) {
      setErrorToast(mapErrorMessage(res.error, pick));
    }
  };

  const handleJoinRoom = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (clean.length < 4) {
      setErrorToast(
        pick({
          'zh-TW': '請輸入 5 位數房間代碼。',
          en: 'Please enter a valid 5-character room code.',
          ja: '5文字のルームコードを入力してください。',
        }),
      );
      return;
    }
    soundEngine.unlock();
    soundEngine.playUiClick();
    setErrorToast(null);
    setBusyAction('join');
    saveCoopNickname(effectiveNickname);
    const res = await survivorsRealtime.joinRoom({
      code: clean,
      playerName: effectiveNickname,
      characterId: selectedCharacterId,
    });
    setBusyAction(null);
    if (!res.ok) {
      setErrorToast(mapErrorMessage(res.error, pick));
    }
  };

  const handlePickCharacter = (charId: CharacterId) => {
    if (!unlockedChars.has(charId)) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    onSelectCharacter(charId);
    if (room) {
      void survivorsRealtime.selectCharacter({
        characterId: charId,
        ready: mySeat?.ready ?? false,
      });
    }
  };

  const handleToggleReady = async () => {
    if (!room) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    const nextReady = !(mySeat?.ready ?? false);
    const res = await survivorsRealtime.selectCharacter({
      characterId: selectedCharacterId,
      ready: nextReady,
    });
    if (!res.ok) {
      setErrorToast(mapErrorMessage(res.error, pick));
    }
  };

  const handlePickStage = (stId: StageId) => {
    if (room && !isHost) return;
    if (!room && !isCampaignUnlocked(save, stId)) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    onSelectStage(stId);
    if (room && isHost) {
      survivorsRealtime.sendStageSync(stId);
    }
  };

  const handleCopyCode = async () => {
    if (!room?.code) return;
    soundEngine.playUiClick();
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleLeaveRoom = async () => {
    soundEngine.playUiClick();
    setBusyAction('leave');
    await survivorsRealtime.leaveRoom();
    setBusyAction(null);
  };

  const handleStartCoopRun = async () => {
    if (!room || !isHost) return;
    soundEngine.unlock();
    soundEngine.playUiClick();
    setErrorToast(null);
    setBusyAction('start');
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) & 0x7fffffff;
    const res = await survivorsRealtime.startGame({
      stageId: activeStageId,
      seed,
    });
    setBusyAction(null);
    if (!res.ok) {
      setErrorToast(mapErrorMessage(res.error, pick));
    }
  };

  const handleSoloFallback = () => {
    soundEngine.playUiClick();
    void survivorsRealtime.leaveRoom();
    onFallbackSolo();
  };

  const seatSlots = useMemo(() => {
    const max = room?.maxSeats ?? 4;
    const arr: Array<CoopRoomState['seats'][number] | null> = Array.from({ length: max }, () => null);
    if (room) {
      for (const s of room.seats) {
        if (s.seatIndex >= 0 && s.seatIndex < max) {
          arr[s.seatIndex] = s;
        }
      }
    }
    return arr;
  }, [room]);

  const statusText = snapshot.connected
    ? pick({ 'zh-TW': '伺服器已連線', en: 'Server Online', ja: 'サーバー接続済み' })
    : snapshot.connecting
      ? pick({ 'zh-TW': '連線中…', en: 'Connecting…', ja: '接続中…' })
      : pick({ 'zh-TW': '未連線', en: 'Offline', ja: 'オフライン' });

  return (
    <div
      className="modal-backdrop coop-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={pick({
        'zh-TW': '多人協作大廳',
        en: 'Co-op Multiplayer Lobby',
        ja: 'マルチプレイ協力ロビー',
      })}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          soundEngine.playUiClick();
          onClose();
        }
      }}
    >
      <div className="modal-panel coop-modal">
        <div className="modal-header coop-modal__header">
          <div className="coop-modal__title-wrap">
            <h2 className="modal-header__title">
              🌐{' '}
              {pick({
                'zh-TW': '星界多人協作大廳',
                en: 'Astral Co-op Lobby',
                ja: '星界マルチ協力ロビー',
              })}
            </h2>
            <p className="modal-header__sub">
              {pick({
                'zh-TW': '與 2 至 4 位夥伴即時連線並肩作戰、共享頭目血量與互相救援',
                en: 'Team up with 2 to 4 allies in real time with shared raid bosses and squad revives',
                ja: '2〜4人の仲間とリアルタイム共闘、ボスHP共有と相互蘇生に対応',
              })}
            </p>
          </div>

          <div className="coop-modal__head-right">
            <div
              className={`coop-conn-pill ${
                snapshot.connected ? 'coop-conn-pill--ok' : 'coop-conn-pill--off'
              }`}
            >
              <span className="coop-conn-pill__dot" aria-hidden="true" />
              <span>{statusText}</span>
              {snapshot.connected && snapshot.pingMs > 0 && (
                <span className="coop-conn-pill__ping">{snapshot.pingMs} ms</span>
              )}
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

        <div className="modal-body coop-modal__body">
          {errorToast && (
            <div className="coop-error-banner" role="alert">
              <div className="coop-error-banner__msg">
                <span aria-hidden="true">⚠</span>
                <span>{errorToast}</span>
              </div>
              <button
                type="button"
                className="btn-velvet coop-error-banner__solo"
                onClick={handleSoloFallback}
              >
                {pick({
                  'zh-TW': '改用單人出擊',
                  en: 'Play Solo Instead',
                  ja: 'ソロ出撃へ切替',
                })}
              </button>
            </div>
          )}

          {!room ? (
            /* ================= PRE-ROOM: MATCHMAKING & CREATE/JOIN ================= */
            <div className="coop-pre">
              <div className="coop-pre__col coop-pre__setup">
                <div className="coop-field">
                  <label className="coop-label" htmlFor="coop-nickname-input">
                    {pick({
                      'zh-TW': '玩家暱稱',
                      en: 'Player Nickname',
                      ja: 'プレイヤー名',
                    })}
                  </label>
                  <input
                    id="coop-nickname-input"
                    type="text"
                    maxLength={18}
                    className="coop-input"
                    value={nickname}
                    onChange={(e) => handleNicknameChange(e.target.value)}
                    placeholder={defaultName}
                  />
                </div>

                <div className="coop-field">
                  <div className="coop-label">
                    {pick({
                      'zh-TW': '選擇出擊角色',
                      en: 'Select Heroine',
                      ja: '出撃キャラ選択',
                    })}
                  </div>
                  <div className="coop-char-grid">
                    {playableSorted.map((char) => {
                      const owned = unlockedChars.has(char.id);
                      const active = char.id === selectedCharacterId;
                      return (
                        <button
                          key={char.id}
                          type="button"
                          disabled={!owned}
                          className={`coop-char-chip ${active ? 'coop-char-chip--active' : ''} ${
                            !owned ? 'coop-char-chip--locked' : ''
                          }`}
                          style={{ '--chip-accent': char.palette.glow } as React.CSSProperties}
                          onClick={() => handlePickCharacter(char.id)}
                        >
                          <img
                            src={`${baseUrl}${char.sprites.chibi}`}
                            alt={owned ? pick(char.name) : '???'}
                            className="coop-char-chip__img"
                          />
                          <span className="coop-char-chip__name">
                            {owned ? pick(char.name) : '???'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="coop-field">
                  <div className="coop-label">
                    {pick({
                      'zh-TW': '選擇關卡',
                      en: 'Select Stage',
                      ja: 'ステージ選択',
                    })}
                  </div>
                  <div className="coop-stage-grid">
                    {stageOrder.map((st) => {
                      const open = isCampaignUnlocked(save, st.id);
                      const active = st.id === selectedStageId;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          disabled={!open}
                          className={`coop-stage-btn ${active ? 'coop-stage-btn--active' : ''} ${
                            !open ? 'coop-stage-btn--locked' : ''
                          }`}
                          onClick={() => handlePickStage(st.id)}
                        >
                          <span className="coop-stage-btn__idx">
                            {open ? `S${st.index}` : `🔒 S${st.index}`}
                          </span>
                          <span className="coop-stage-btn__name">{pick(st.name)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="coop-pre__col coop-pre__actions">
                <div className="coop-action-card">
                  <h3 className="coop-action-card__title">
                    {pick({
                      'zh-TW': '建立或配對小隊',
                      en: 'Create or Matchmake',
                      ja: 'ルーム作成・自動配対',
                    })}
                  </h3>
                  <p className="coop-action-card__desc">
                    {pick({
                      'zh-TW': '建立最多 4 人的公開協作房，或直接加入等待中的星界小隊。',
                      en: 'Host a public 4-player co-op room or jump straight into an open squad.',
                      ja: '最大4人の公開協力ルームを作成するか、待機中の小隊へ即参加できます。',
                    })}
                  </p>

                  <div className="coop-action-stack">
                    <button
                      type="button"
                      className="btn-gold coop-cta-btn"
                      disabled={busyAction !== null}
                      onClick={() => void handleCreateRoom()}
                    >
                      <span>✦</span>
                      <span>
                        {busyAction === 'create'
                          ? pick({ 'zh-TW': '建立房間中…', en: 'Creating Room…', ja: 'ルーム作成中…' })
                          : pick({ 'zh-TW': '建立協作房間', en: 'Create Co-op Room', ja: '協力ルームを作成' })}
                      </span>
                    </button>

                    <button
                      type="button"
                      className="btn-velvet coop-cta-btn coop-cta-btn--quick"
                      disabled={busyAction !== null}
                      onClick={() => void handleQuickMatch()}
                    >
                      <span>⚡</span>
                      <span>
                        {busyAction === 'quick'
                          ? pick({ 'zh-TW': '快速配對中…', en: 'Matching…', ja: 'マッチング中…' })
                          : pick({ 'zh-TW': '快速配對', en: 'Quick Match', ja: 'クイックマッチ' })}
                      </span>
                    </button>
                  </div>
                </div>

                <form className="coop-action-card" onSubmit={(e) => void handleJoinRoom(e)}>
                  <h3 className="coop-action-card__title">
                    {pick({
                      'zh-TW': '輸入房間代碼加入',
                      en: 'Join by Room Code',
                      ja: 'ルームコードで参加',
                    })}
                  </h3>
                  <div className="coop-join-row">
                    <input
                      type="text"
                      maxLength={8}
                      className="coop-input coop-input--code"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                      placeholder="A1B2C"
                      aria-label={pick({ 'zh-TW': '房間代碼', en: 'Room Code', ja: 'ルームコード' })}
                    />
                    <button
                      type="submit"
                      className="btn-velvet coop-join-btn"
                      disabled={busyAction !== null || joinCode.trim().length < 4}
                    >
                      {busyAction === 'join'
                        ? pick({ 'zh-TW': '加入中…', en: 'Joining…', ja: '参加中…' })
                        : pick({ 'zh-TW': '加入房間', en: 'Join Room', ja: '参加する' })}
                    </button>
                  </div>
                </form>

                <button
                  type="button"
                  className="coop-solo-link"
                  onClick={handleSoloFallback}
                >
                  {pick({
                    'zh-TW': '想獨自練習？改前往單人出擊整備',
                    en: 'Prefer solo? Switch to Solo Deployment',
                    ja: 'ソロで遊ぶ場合は単独出撃整備へ',
                  })}
                </button>
              </div>
            </div>
          ) : (
            /* ================= IN-ROOM: LIVE 2–4P SQUAD LOBBY ================= */
            <div className="coop-room">
              <div className="coop-room__bar">
                <div className="coop-code-box">
                  <span className="coop-code-box__lbl">
                    {pick({ 'zh-TW': '房間代碼', en: 'ROOM CODE', ja: 'ルームコード' })}
                  </span>
                  <strong className="coop-code-box__val">{room.code}</strong>
                  <button
                    type="button"
                    className="btn-velvet coop-copy-btn"
                    onClick={() => void handleCopyCode()}
                  >
                    {copied
                      ? pick({ 'zh-TW': '已複製', en: 'Copied', ja: 'コピー済み' })
                      : pick({ 'zh-TW': '複製代碼', en: 'Copy Code', ja: 'コピー' })}
                  </button>
                </div>

                <div className="coop-room__meta">
                  <span className="coop-meta-chip">
                    {pick({ 'zh-TW': '目前戰場', en: 'Stage', ja: 'ステージ' })}:{' '}
                    <strong>
                      S{activeStage.index} {pick(activeStage.name)}
                    </strong>
                  </span>
                  <span className="coop-meta-chip">
                    {room.seats.filter((s) => s.connected).length} / {room.maxSeats}
                  </span>
                </div>
              </div>

              {/* 4 Squad Seat Cards */}
              <div className="coop-seats-grid">
                {seatSlots.map((seat, idx) => {
                  if (!seat) {
                    return (
                      <div key={`empty-${idx}`} className="coop-seat coop-seat--empty">
                        <span className="coop-seat__empty-icon" aria-hidden="true">
                          ✧
                        </span>
                        <span className="coop-seat__empty-text">
                          {pick({
                            'zh-TW': '等待夥伴加入…',
                            en: 'Waiting for ally…',
                            ja: '仲間の参加待機中…',
                          })}
                        </span>
                      </div>
                    );
                  }
                  const char = getCharacterById(seat.characterId);
                  const isSeatHost = seat.socketId === room.hostId;
                  const isSelf = seat.socketId === localSocketId;
                  return (
                    <div
                      key={seat.socketId || idx}
                      className={`coop-seat ${isSelf ? 'coop-seat--self' : ''} ${
                        seat.ready ? 'coop-seat--ready' : ''
                      }`}
                      style={{ '--seat-accent': char.palette.glow } as React.CSSProperties}
                    >
                      <div className="coop-seat__avatar">
                        <img
                          src={`${baseUrl}${char.sprites.chibi}`}
                          alt={pick(char.name)}
                        />
                        <span
                          className={`coop-seat__online ${
                            seat.connected ? 'coop-seat__online--on' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="coop-seat__info">
                        <div className="coop-seat__name-row">
                          {isSeatHost && (
                            <span
                              className="coop-seat__crown"
                              title={pick({ 'zh-TW': '房主', en: 'Host', ja: 'ホスト' })}
                            >
                              👑
                            </span>
                          )}
                          <strong className="coop-seat__name">{seat.name}</strong>
                          {isSelf && (
                            <span className="coop-seat__you">
                              {pick({ 'zh-TW': '你', en: 'YOU', ja: 'あなた' })}
                            </span>
                          )}
                        </div>
                        <div className="coop-seat__char">{pick(char.name)}</div>
                      </div>
                      <div
                        className={`coop-seat__badge ${
                          seat.ready || isSeatHost
                            ? 'coop-seat__badge--ready'
                            : 'coop-seat__badge--wait'
                        }`}
                      >
                        {isSeatHost
                          ? pick({ 'zh-TW': '房主', en: 'HOST', ja: 'ホスト' })
                          : seat.ready
                            ? pick({ 'zh-TW': '已就緒', en: 'READY', ja: '準備完了' })
                            : pick({ 'zh-TW': '整備中', en: 'PREP', ja: '準備中' })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* In-Room Live Character & Stage Sync Controls */}
              <div className="coop-room-controls">
                <div className="coop-field">
                  <div className="coop-label">
                    {pick({
                      'zh-TW': '切換角色',
                      en: 'Switch Heroine',
                      ja: 'キャラ切替',
                    })}
                  </div>
                  <div className="coop-char-grid coop-char-grid--compact">
                    {playableSorted.map((char) => {
                      const owned = unlockedChars.has(char.id);
                      const active = char.id === selectedCharacterId;
                      return (
                        <button
                          key={char.id}
                          type="button"
                          disabled={!owned}
                          className={`coop-char-chip ${active ? 'coop-char-chip--active' : ''} ${
                            !owned ? 'coop-char-chip--locked' : ''
                          }`}
                          style={{ '--chip-accent': char.palette.glow } as React.CSSProperties}
                          onClick={() => handlePickCharacter(char.id)}
                        >
                          <img
                            src={`${baseUrl}${char.sprites.chibi}`}
                            alt={owned ? pick(char.name) : '???'}
                            className="coop-char-chip__img"
                          />
                          <span className="coop-char-chip__name">
                            {owned ? pick(char.name) : '???'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="coop-field">
                  <div className="coop-label">
                    {isHost
                      ? pick({
                          'zh-TW': '房主選擇戰場',
                          en: 'Host Stage Selection',
                          ja: 'ホストのステージ選択',
                        })
                      : pick({
                          'zh-TW': '由房主決定戰場',
                          en: 'Stage Selected by Host',
                          ja: 'ホストがステージを選択します',
                        })}
                  </div>
                  <div className="coop-stage-grid coop-stage-grid--compact">
                    {stageOrder.map((st) => {
                      const active = st.id === activeStageId;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          disabled={!isHost}
                          className={`coop-stage-btn ${active ? 'coop-stage-btn--active' : ''}`}
                          onClick={() => handlePickStage(st.id)}
                        >
                          <span className="coop-stage-btn__idx">S{st.index}</span>
                          <span className="coop-stage-btn__name">{pick(st.name)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {room && (
          <div className="modal-footer coop-modal__footer">
            <button
              type="button"
              className="btn-velvet coop-leave-btn"
              disabled={busyAction !== null}
              onClick={() => void handleLeaveRoom()}
            >
              {pick({ 'zh-TW': '離開房間', en: 'Leave Room', ja: '退出する' })}
            </button>

            <div className="coop-modal__footer-right">
              {!isHost && (
                <button
                  type="button"
                  className={`btn-velvet coop-ready-btn ${
                    mySeat?.ready ? 'coop-ready-btn--active' : ''
                  }`}
                  onClick={() => void handleToggleReady()}
                >
                  {mySeat?.ready
                    ? pick({ 'zh-TW': '取消就緒', en: 'Cancel Ready', ja: '準備解除' })
                    : pick({ 'zh-TW': '準備就緒', en: 'Ready Up', ja: '準備完了' })}
                </button>
              )}

              {isHost ? (
                <button
                  type="button"
                  className="btn-gold coop-launch-btn"
                  disabled={busyAction !== null}
                  onClick={() => void handleStartCoopRun()}
                >
                  <span>⚔</span>
                  <span>
                    {busyAction === 'start'
                      ? pick({ 'zh-TW': '同步出擊中…', en: 'Launching…', ja: '出撃同期中…' })
                      : pick({ 'zh-TW': '發起協作出擊', en: 'Launch Co-op Run', ja: '協力出撃を開始' })}
                  </span>
                </button>
              ) : (
                <span className="coop-wait-host">
                  {pick({
                    'zh-TW': '等待房主發起出擊…',
                    en: 'Waiting for Host to launch…',
                    ja: 'ホストの出撃開始を待機中…',
                  })}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
