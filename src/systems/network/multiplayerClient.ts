import { AnimationState, FormationId, MatchPhase, SetPieceType, TieBreakerMode, TimeOfDay, WeatherCondition } from '../../types/game';

/**
 * Real-Time Online Multiplayer Client, Snapshot Interpolator & Reconnect Engine (Wave 35)
 *
 * Connects to `/ws-multiplayer` on the active app host (same-origin Vite WS plugin in dev,
 * or configurable `VITE_MP_WS_URL` / port 5174 fallback in standalone production).
 * Provides:
 *  - Live Online Lobby presence, Quick Auto-Match, Private/Public 4-char Room Codes & 1:1 Challenges
 *  - Compact 25Hz Host->Guest world state streaming + 30Hz Guest->Host input streaming
 *  - Smooth 48ms jitter-buffered snapshot interpolation with shortest-arc angle slerp & velocity extrapolation
 *  - Automatic WebSocket reconnect + 15-second mid-match rejoin grace handling
 */

export const NET_ANIM_TABLE: AnimationState[] = [
  'idle',
  'jog',
  'dribble',
  'sprint',
  'kick',
  'pass-kick',
  'tackle',
  'slide',
  'dive',
  'dive-left',
  'dive-right',
  'celebrate',
  'celeb-siu',
  'celeb-slide',
  'celeb-backflip',
  'celeb-cold',
  'celeb-zen',
  'celeb-crown',
  'celeb-shush',
  'celeb-ear-cup',
  'celeb-respect',
  'celeb-hattrick',
  'celeb-hug-assist',
  'celeb-shirt-off',
  'celeb-camera',
  'celeb-fail',
  'header',
  'overhead',
  'skill',
  'shield',
  'tired',
  'disappointed',
  'gk-direct',
  'gk-roar',
  'gk-frustrated',
  'gk-taunt',
  'wall-guard',
  'wall-jump',
  'wall-draught',
  'throwin-fake',
  'appeal',
  'confront',
  'whistle',
  'card',
  'skill-ball-roll',
  'skill-stepover',
  'skill-elastico',
  'skill-roulette',
  'skill-heel-flick',
  'skill-rainbow',
  'skill-fake-shot',
  'diving-header',
];

const ANIM_TO_IDX = new Map<AnimationState, number>(NET_ANIM_TABLE.map((a, i) => [a, i]));

export function encodeAnimIdx(anim: AnimationState): number {
  return ANIM_TO_IDX.get(anim) ?? 0;
}

export function decodeAnimIdx(idx: number): AnimationState {
  return NET_ANIM_TABLE[idx] ?? 'idle';
}

export interface OnlinePlayerSummary {
  clientId: string;
  nickname: string;
  clubId: string;
  status: 'lobby' | 'searching' | 'room' | 'match';
  roomCode: string | null;
  pingMs: number;
}

export interface OnlineRoomSlot {
  clientId: string;
  nickname: string;
  clubId: string;
  formation: FormationId;
  ready: boolean;
  connected: boolean;
}

export interface OnlineRoomSettings {
  halfDurationSec: number;
  tieBreaker?: TieBreakerMode;
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
}

export interface OnlineRoomChatMsg {
  id: string;
  sender: string;
  text: string;
  ts: number;
}

export interface OnlineRoomData {
  code: string;
  isPublic: boolean;
  state: 'waiting' | 'in-match' | 'reconnecting';
  host: OnlineRoomSlot | null;
  guest: OnlineRoomSlot | null;
  settings: OnlineRoomSettings;
  chat: OnlineRoomChatMsg[];
}

export interface IncomingChallenge {
  fromClientId: string;
  fromNickname: string;
  fromClubId: string;
}

export interface GuestInputPacket {
  seq: number;
  moveX: number;
  moveZ: number;
  sprint: boolean;
  holdingZ: boolean;
  holdingC: boolean;
  holdingQ: boolean;
  kickTrigger: 'none' | 'pass' | 'through' | 'lob' | 'shoot' | 'finesse' | 'power-shot' | 'chip-shot';
  kickPower: number;
  tackleTrigger: boolean;
  slideTrigger: boolean;
  switchTrigger: boolean;
  skillTrigger: boolean;
}

/** Compact 22-player + ball authoritative state packet streamed from Host -> Guest at ~25Hz */
export interface HostStateSnapshot {
  seq: number;
  ts: number;
  phase: MatchPhase;
  half: 1 | 2;
  elapsedSec: number;
  homeScore: number;
  awayScore: number;
  setPiece: SetPieceType;
  setPieceTeam: 'home' | 'away';
  setPieceSpot: [number, number];
  bannerText: string | null;
  bannerSubtext: string | null;
  ball: [number, number, number, number, number, number]; // x, y, z, vx, vy, vz
  homeControlledIdx: number;
  awayControlledIdx: number;
  carrierIdx: number;
  // Each player: [x, z, rotY, speed, animIdx, stamina, dirt]
  players: Array<[number, number, number, number, number, number, number]>;
}

export interface MatchNetworkEvent {
  kind: 'whistle' | 'kick' | 'goal' | 'callout' | 'halftime' | 'fulltime' | 'emote';
  sound?: 'pass' | 'shoot' | 'power' | 'chip' | 'short' | 'long';
  text?: string;
  team?: 'home' | 'away';
  scorerName?: string;
  emoji?: string;
  label?: string;
  senderNickname?: string;
}

interface TimestampedSnapshot {
  recvAt: number;
  snap: HostStateSnapshot;
}

/**
 * 60fps Zero-Allocation Runtime Bridge shared between `multiplayerClient` and `MatchEngine`!
 */
export const onlineRuntime = {
  active: false,
  role: null as 'host' | 'guest' | null,
  roomCode: null as string | null,
  opponentNickname: '',
  pingMs: 12,
  opponentDisconnected: false,
  reconnectCountdown: 0,
  abortReason: null as string | null,
  forfeitWin: false,

  // Host side: live Guest input state + queued discrete taps
  guestMoveX: 0,
  guestMoveZ: 0,
  guestSprint: false,
  guestHoldingZ: false,
  guestHoldingC: false,
  guestHoldingQ: false,
  guestPendingKick: 'none' as GuestInputPacket['kickTrigger'],
  guestPendingKickPower: 0.55,
  guestPendingTackle: false,
  guestPendingSlide: false,
  guestPendingSwitch: false,
  guestPendingSkill: false,

  // Guest side: buffered Host snapshots for smooth 60fps interpolation + incoming sound/event queue
  snapshotBuffer: [] as TimestampedSnapshot[],
  eventQueue: [] as MatchNetworkEvent[],

  // Wave 44-45: Live PvP Quick-Emote Bubble + Rematch Negotiation State
  activeEmote: null as { emoji: string; label: string; senderNickname: string; expiresAt: number } | null,
  rematchMyRequested: false,
  rematchOpponentRequested: false,
};

export function resetOnlineMatchRuntime(): void {
  onlineRuntime.active = false;
  onlineRuntime.role = null;
  onlineRuntime.roomCode = null;
  onlineRuntime.opponentNickname = '';
  onlineRuntime.opponentDisconnected = false;
  onlineRuntime.reconnectCountdown = 0;
  onlineRuntime.abortReason = null;
  onlineRuntime.forfeitWin = false;
  onlineRuntime.guestMoveX = 0;
  onlineRuntime.guestMoveZ = 0;
  onlineRuntime.guestSprint = false;
  onlineRuntime.guestHoldingZ = false;
  onlineRuntime.guestHoldingC = false;
  onlineRuntime.guestHoldingQ = false;
  onlineRuntime.guestPendingKick = 'none';
  onlineRuntime.guestPendingTackle = false;
  onlineRuntime.guestPendingSlide = false;
  onlineRuntime.guestPendingSwitch = false;
  onlineRuntime.guestPendingSkill = false;
  onlineRuntime.snapshotBuffer.length = 0;
  onlineRuntime.eventQueue.length = 0;
  onlineRuntime.activeEmote = null;
  onlineRuntime.rematchMyRequested = false;
  onlineRuntime.rematchOpponentRequested = false;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Samples smoothly interpolated ball & 22-player transforms for Guest 60fps rendering!
 * Uses a 48ms jitter buffer with linear interpolation & gentle velocity extrapolation (up to 70ms).
 */
export function sampleInterpolatedHostState(nowMs: number): {
  snap: HostStateSnapshot;
  ballX: number;
  ballY: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  players: Array<{ x: number; z: number; rotY: number; speed: number; anim: AnimationState; stamina: number; dirt: number }>;
} | null {
  const buf = onlineRuntime.snapshotBuffer;
  if (buf.length === 0) return null;

  const renderTime = nowMs - 48;
  let a = buf[0];
  let b = buf[buf.length - 1];

  if (buf.length >= 2) {
    for (let i = 0; i < buf.length - 1; i++) {
      if (buf[i].recvAt <= renderTime && buf[i + 1].recvAt >= renderTime) {
        a = buf[i];
        b = buf[i + 1];
        break;
      }
      if (renderTime > buf[buf.length - 1].recvAt) {
        a = buf[buf.length - 2];
        b = buf[buf.length - 1];
      }
    }
  }

  const span = Math.max(1, b.recvAt - a.recvAt);
  const rawAlpha = (renderTime - a.recvAt) / span;
  // Allow slight extrapolation up to 1.45 so packet jitter stays silky smooth without wild overshoot
  const alpha = Math.max(0, Math.min(1.45, rawAlpha));
  const clamped = Math.min(1, alpha);

  const sa = a.snap;
  const sb = b.snap;
  const extrapSec = Math.max(0, Math.min(0.07, (renderTime - b.recvAt) / 1000));

  const ballX =
    alpha <= 1
      ? sa.ball[0] + (sb.ball[0] - sa.ball[0]) * alpha
      : sb.ball[0] + sb.ball[3] * extrapSec;
  const ballY = Math.max(
    0.22,
    alpha <= 1
      ? sa.ball[1] + (sb.ball[1] - sa.ball[1]) * alpha
      : sb.ball[1] + sb.ball[4] * extrapSec
  );
  const ballZ =
    alpha <= 1
      ? sa.ball[2] + (sb.ball[2] - sa.ball[2]) * alpha
      : sb.ball[2] + sb.ball[5] * extrapSec;

  const players = sb.players.map((pb, i) => {
    const pa = sa.players[i] ?? pb;
    return {
      x: pa[0] + (pb[0] - pa[0]) * clamped,
      z: pa[1] + (pb[1] - pa[1]) * clamped,
      rotY: lerpAngle(pa[2], pb[2], clamped),
      speed: pa[3] + (pb[3] - pa[3]) * clamped,
      anim: decodeAnimIdx(pb[4]),
      stamina: pb[5],
      dirt: pb[6],
    };
  });

  return {
    snap: sb,
    ballX,
    ballY,
    ballZ,
    ballVx: sb.ball[3],
    ballVz: sb.ball[5],
    players,
  };
}

export interface MultiplayerLobbySnapshot {
  connected: boolean;
  connecting: boolean;
  clientId: string;
  nickname: string;
  clubId: string;
  pingMs: number;
  onlineCount: number;
  players: OnlinePlayerSummary[];
  openRooms: OnlineRoomData[];
  currentRoom: OnlineRoomData | null;
  searching: boolean;
  incomingChallenge: IncomingChallenge | null;
  notice: string | null;
  error: string | null;
}

type LobbyListener = (snap: MultiplayerLobbySnapshot) => void;
type MatchStartListener = (role: 'host' | 'guest', room: OnlineRoomData) => void;

function getSessionValue(key: string, fallback: string): string {
  try {
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    window.sessionStorage.setItem(key, fallback);
    return fallback;
  } catch {
    return fallback;
  }
}

class WebKickMultiplayerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private countdownTimer: number | null = null;
  private pendingDeepLinkRoom: string | null = null;
  private listeners = new Set<LobbyListener>();
  private matchStartListeners = new Set<MatchStartListener>();
  private shouldStayConnected = false;

  public state: MultiplayerLobbySnapshot;

  constructor() {
    const randSuffix = Math.floor(1000 + Math.random() * 8999);
    const clientId = getSessionValue('wk_mp_cid', `p_${Date.now().toString(36)}_${randSuffix}`);
    const nickname = getSessionValue('wk_mp_nick', `Manager_${randSuffix}`);
    const rawClubId = getSessionValue('wk_mp_club', 'arsenal');
    const clubId = rawClubId === 'epl_ars' ? 'arsenal' : rawClubId === 'epl_mci' ? 'man-city' : rawClubId;

    this.state = {
      connected: false,
      connecting: false,
      clientId,
      nickname,
      clubId,
      pingMs: 12,
      onlineCount: 0,
      players: [],
      openRooms: [],
      currentRoom: null,
      searching: false,
      incomingChallenge: null,
      notice: null,
      error: null,
    };
  }

  private emit(): void {
    const copy = { ...this.state };
    this.listeners.forEach((fn) => fn(copy));
  }

  subscribe(fn: LobbyListener): () => void {
    this.listeners.add(fn);
    fn({ ...this.state });
    return () => {
      this.listeners.delete(fn);
    };
  }

  onMatchStart(fn: MatchStartListener): () => void {
    this.matchStartListeners.add(fn);
    return () => {
      this.matchStartListeners.delete(fn);
    };
  }

  private getWsUrl(): string {
    const customUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_MP_WS_URL;
    if (customUrl) return customUrl;
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${window.location.host}/ws-multiplayer`;
    }
    return 'wss://soccer-ilq9.onrender.com/ws-multiplayer';
  }

  connect(): void {
    this.shouldStayConnected = true;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this.state.connecting = true;
    this.state.error = null;
    this.emit();

    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.state.connected = true;
        this.state.connecting = false;
        this.state.error = null;
        this.send({
          type: 'hello',
          clientId: this.state.clientId,
          nickname: this.state.nickname,
          clubId: this.state.clubId,
          rejoinRoomCode: onlineRuntime.active ? onlineRuntime.roomCode : undefined,
        });
        if (this.pendingDeepLinkRoom) {
          const code = this.pendingDeepLinkRoom;
          this.pendingDeepLinkRoom = null;
          window.setTimeout(() => this.joinRoom(code), 120);
        }
        this.startPingLoop();
        this.emit();
      });

      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          this.handleServerMessage(msg);
        } catch {
          // ignore
        }
      });

      ws.addEventListener('close', () => {
        this.state.connected = false;
        this.state.connecting = false;
        this.stopPingLoop();
        this.emit();
        if (this.shouldStayConnected) {
          this.scheduleReconnect();
        }
      });

      ws.addEventListener('error', () => {
        this.state.error = '실시간 서버 연결 재시도 중...';
        this.emit();
      });
    } catch {
      this.state.connecting = false;
      this.state.error = 'WebSocket 연결 초기화 실패';
      this.emit();
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldStayConnected) this.connect();
    }, 1800);
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = window.setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping', ts: performance.now(), lastRtt: this.state.pingMs });
      }
    }, 2000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleServerMessage(msg: Record<string, unknown>): void {
    const t = String(msg.type || '');

    if (t === 'welcome') {
      if (typeof msg.clientId === 'string') this.state.clientId = msg.clientId;
      this.emit();
      return;
    }

    if (t === 'pong') {
      const sent = Number(msg.ts || 0);
      if (sent > 0) {
        const rtt = Math.max(1, Math.min(999, Math.round(performance.now() - sent)));
        this.state.pingMs = rtt;
        onlineRuntime.pingMs = rtt;
        this.emit();
      }
      return;
    }

    if (t === 'lobby_state') {
      this.state.onlineCount = Number(msg.onlineCount || 0);
      this.state.players = (msg.players as OnlinePlayerSummary[]) || [];
      this.state.openRooms = (msg.openRooms as OnlineRoomData[]) || [];
      this.emit();
      return;
    }

    if (t === 'room_update') {
      this.state.currentRoom = (msg.room as OnlineRoomData) || null;
      this.state.searching = false;
      this.state.error = null;
      this.emit();
      return;
    }

    if (t === 'room_left') {
      this.state.currentRoom = null;
      this.state.searching = false;
      resetOnlineMatchRuntime();
      this.emit();
      return;
    }

    if (t === 'queue_joined') {
      this.state.searching = true;
      this.state.notice = '⚡ 실시간 자동 매칭 상대를 찾는 중입니다...';
      this.emit();
      return;
    }

    if (t === 'queue_cancelled') {
      this.state.searching = false;
      this.state.notice = null;
      this.emit();
      return;
    }

    if (t === 'challenge_received') {
      this.state.incomingChallenge = {
        fromClientId: String(msg.fromClientId || ''),
        fromNickname: String(msg.fromNickname || '상대'),
        fromClubId: String(msg.fromClubId || 'arsenal'),
      };
      this.emit();
      return;
    }

    if (t === 'challenge_sent') {
      this.state.notice = `⚔️ ${String(msg.toNickname || '상대')}님에게 1:1 대전을 신청했습니다!`;
      this.emit();
      return;
    }

    if (t === 'error') {
      this.state.error = String(msg.message || '오류가 발생했습니다.');
      this.emit();
      return;
    }

    if (t === 'match_start') {
      const role = msg.role === 'host' ? 'host' : 'guest';
      const room = msg.room as OnlineRoomData;
      this.state.currentRoom = room;
      this.state.searching = false;
      this.state.incomingChallenge = null;
      resetOnlineMatchRuntime();
      onlineRuntime.active = true;
      onlineRuntime.role = role;
      onlineRuntime.roomCode = room.code;
      onlineRuntime.opponentNickname =
        role === 'host' ? room.guest?.nickname ?? '상대' : room.host?.nickname ?? '방장';
      onlineRuntime.pingMs = this.state.pingMs;
      this.emit();
      this.matchStartListeners.forEach((fn) => fn(role, room));
      return;
    }

    if (t === 'opponent_disconnected') {
      onlineRuntime.opponentDisconnected = true;
      onlineRuntime.reconnectCountdown = Number(msg.graceSec || 15);
      if (this.countdownTimer !== null) window.clearInterval(this.countdownTimer);
      this.countdownTimer = window.setInterval(() => {
        if (onlineRuntime.reconnectCountdown > 0) {
          onlineRuntime.reconnectCountdown -= 1;
        } else if (this.countdownTimer !== null) {
          window.clearInterval(this.countdownTimer);
          this.countdownTimer = null;
        }
      }, 1000);
      this.emit();
      return;
    }

    if (t === 'opponent_reconnected' || t === 'rejoin_success') {
      onlineRuntime.opponentDisconnected = false;
      onlineRuntime.reconnectCountdown = 0;
      if (this.countdownTimer !== null) {
        window.clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
      this.emit();
      return;
    }

    if (t === 'match_aborted') {
      onlineRuntime.opponentDisconnected = false;
      onlineRuntime.abortReason = String(msg.reason || '상대방과의 연결이 종료되었습니다.');
      onlineRuntime.forfeitWin = Boolean(msg.forfeitWin);
      if (this.countdownTimer !== null) {
        window.clearInterval(this.countdownTimer);
        this.countdownTimer = null;
      }
      this.state.currentRoom = null;
      this.emit();
      return;
    }

    // Real-time 30Hz Guest input arriving at Host!
    if (t === 'guest_input') {
      const pkt = msg.input as GuestInputPacket;
      if (!pkt) return;
      onlineRuntime.guestMoveX = pkt.moveX;
      onlineRuntime.guestMoveZ = pkt.moveZ;
      onlineRuntime.guestSprint = pkt.sprint;
      onlineRuntime.guestHoldingZ = pkt.holdingZ;
      onlineRuntime.guestHoldingC = pkt.holdingC;
      onlineRuntime.guestHoldingQ = pkt.holdingQ;
      if (pkt.kickTrigger !== 'none') {
        onlineRuntime.guestPendingKick = pkt.kickTrigger;
        onlineRuntime.guestPendingKickPower = pkt.kickPower;
      }
      if (pkt.tackleTrigger) onlineRuntime.guestPendingTackle = true;
      if (pkt.slideTrigger) onlineRuntime.guestPendingSlide = true;
      if (pkt.switchTrigger) onlineRuntime.guestPendingSwitch = true;
      if (pkt.skillTrigger) onlineRuntime.guestPendingSkill = true;
      return;
    }

    // Real-time 25Hz Host world state arriving at Guest!
    if (t === 'host_state') {
      const snap = msg.state as HostStateSnapshot;
      if (!snap) return;
      const buf = onlineRuntime.snapshotBuffer;
      buf.push({ recvAt: performance.now(), snap });
      if (buf.length > 6) buf.shift();
      return;
    }

    if (t === 'rematch_status') {
      const hostReady = Boolean(msg.hostReady);
      const guestReady = Boolean(msg.guestReady);
      if (onlineRuntime.role === 'host') {
        onlineRuntime.rematchMyRequested = hostReady;
        onlineRuntime.rematchOpponentRequested = guestReady;
      } else if (onlineRuntime.role === 'guest') {
        onlineRuntime.rematchMyRequested = guestReady;
        onlineRuntime.rematchOpponentRequested = hostReady;
      }
      this.emit();
      return;
    }

    if (t === 'match_event') {
      const evt = msg.event as MatchNetworkEvent;
      if (evt) {
        if (evt.kind === 'emote' && evt.emoji && evt.label) {
          onlineRuntime.activeEmote = {
            emoji: evt.emoji,
            label: evt.label,
            senderNickname: evt.senderNickname || onlineRuntime.opponentNickname || '상대',
            expiresAt: Date.now() + 3400,
          };
          this.emit();
        }
        onlineRuntime.eventQueue.push(evt);
      }
      return;
    }
  }

  // Public Lobby & Room Actions
  updateProfile(nickname: string, clubId: string): void {
    const clean = nickname.trim().slice(0, 16) || this.state.nickname;
    this.state.nickname = clean;
    this.state.clubId = clubId;
    try {
      window.sessionStorage.setItem('wk_mp_nick', clean);
      window.sessionStorage.setItem('wk_mp_club', clubId);
    } catch {
      // ignore
    }
    this.send({ type: 'update_profile', nickname: clean, clubId });
    this.emit();
  }

  startQuickMatch(): void {
    this.state.error = null;
    this.send({ type: 'quick_match' });
  }

  cancelQuickMatch(): void {
    this.send({ type: 'cancel_match' });
  }

  createRoom(isPublic = true): void {
    this.state.error = null;
    this.send({ type: 'create_room', isPublic });
  }

  joinRoom(code: string): void {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    this.state.error = null;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.pendingDeepLinkRoom = clean;
      this.connect();
      return;
    }
    this.send({ type: 'join_room', code: clean });
  }

  leaveRoom(): void {
    this.send({ type: 'leave_room' });
    this.state.currentRoom = null;
    resetOnlineMatchRuntime();
    this.emit();
  }

  sendChallenge(targetClientId: string): void {
    this.state.error = null;
    this.send({ type: 'challenge_send', targetClientId });
  }

  respondChallenge(accept: boolean): void {
    const ch = this.state.incomingChallenge;
    if (!ch) return;
    this.state.incomingChallenge = null;
    this.send({ type: 'challenge_respond', fromClientId: ch.fromClientId, accept });
    this.emit();
  }

  updateRoomSettings(patch: {
    clubId?: string;
    formation?: FormationId;
    settings?: Partial<OnlineRoomSettings>;
  }): void {
    this.send({ type: 'update_room_settings', ...patch });
  }

  toggleReady(): void {
    this.send({ type: 'toggle_ready' });
  }

  sendRoomChat(text: string): void {
    this.send({ type: 'room_chat', text });
  }

  startOnlineMatch(): void {
    this.send({ type: 'start_online_match' });
  }

  // Hot-Path Real-Time Match Streaming
  sendGuestInput(input: GuestInputPacket): void {
    this.send({ type: 'guest_input', input });
  }

  sendHostState(state: HostStateSnapshot): void {
    this.send({ type: 'host_state', state });
  }

  sendMatchEvent(event: MatchNetworkEvent): void {
    this.send({ type: 'match_event', event });
  }

  sendQuickEmote(emoji: string, label: string): void {
    const senderNickname = this.state.nickname || '나';
    onlineRuntime.activeEmote = {
      emoji,
      label,
      senderNickname,
      expiresAt: Date.now() + 3400,
    };
    this.send({
      type: 'match_event',
      event: { kind: 'emote', emoji, label, senderNickname },
    });
    this.emit();
  }

  requestRematch(): void {
    onlineRuntime.rematchMyRequested = true;
    this.send({ type: 'rematch_request' });
    this.emit();
  }
}

export const multiplayerClient = new WebKickMultiplayerClient();
