import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  KeyRound,
  MessageSquare,
  Play,
  Radio,
  RefreshCw,
  Send,
  Shield,
  Swords,
  Users,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { ALL_CLUBS, getClubById, getClubName } from '../../data/leagues';
import { NATIONAL_CLUBS, NATIONAL_FLAG_MAP } from '../../data/nationalTeams';
import { ICON_CLUBS } from '../../data/icons';
import { getDerbyMatch } from '../../data/rivalries';
import { ALL_FORMATIONS } from '../../systems/ai/formations';
import { FormationId, TieBreakerMode, TimeOfDay, WeatherCondition } from '../../types/game';
import {
  multiplayerClient,
  MultiplayerLobbySnapshot,
  OnlineRoomData,
} from '../../systems/network/multiplayerClient';
import { FormationPitchBoard } from '../ui/FormationPitchBoard';
import { footballAudio } from '../../systems/audio/soundEffects';

export const OnlineMultiplayerMode: React.FC = () => {
  const { setScreen, startMatch, useRealNames, onlineRecord } = useGameStore();
  const [snap, setSnap] = useState<MultiplayerLobbySnapshot>(() => ({ ...multiplayerClient.state }));
  const [nickInput, setNickInput] = useState(multiplayerClient.state.nickname);
  const [clubInput, setClubInput] = useState(multiplayerClient.state.clubId);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const prevGuestIdRef = useRef<string | null>(null);
  const prevChallengeIdRef = useRef<string | null>(null);

  useEffect(() => {
    multiplayerClient.connect();
    const unsubLobby = multiplayerClient.subscribe((s) => setSnap(s));
    const unsubMatch = multiplayerClient.onMatchStart((role, room: OnlineRoomData) => {
      const hostClubId = room.host?.clubId ?? 'arsenal';
      const guestClubId = room.guest?.clubId ?? 'man-city';
      startMatch({
        mode: 'online-pvp',
        homeClubId: hostClubId,
        awayClubId: guestClubId,
        userTeam: role === 'host' ? 'home' : 'away',
        homeFormation: room.host?.formation ?? '4-3-3',
        awayFormation: room.guest?.formation ?? '4-3-3',
        difficulty: 'professional',
        halfDurationSec: room.settings.halfDurationSec ?? 180,
        tieBreaker: room.settings.tieBreaker ?? 'extra-time-penalties',
        timeOfDay: room.settings.timeOfDay ?? 'night',
        weather: room.settings.weather ?? 'clear',
        onlineRole: role,
        onlineRoomCode: room.code,
        onlineOpponentName:
          role === 'host' ? room.guest?.nickname ?? '상대' : room.host?.nickname ?? '방장',
      });
    });
    return () => {
      unsubLobby();
      unsubMatch();
    };
  }, [startMatch]);

  const topClubs = useMemo(
    () => [
      ...ICON_CLUBS,
      ...[...ALL_CLUBS].sort((a, b) => b.rating - a.rating).slice(0, 48),
      ...NATIONAL_CLUBS,
    ],
    []
  );

  const room = snap.currentRoom;
  const isHost = Boolean(room?.host && room.host.clientId === snap.clientId);
  const mySlot = isHost ? room?.host : room?.guest;
  const otherPlayers = snap.players.filter((p) => p.clientId !== snap.clientId);

  // Audio chimes on opponent join / incoming 1:1 challenge + auto-scroll locker room chat!
  useEffect(() => {
    const gId = room?.guest?.clientId ?? null;
    if (gId && gId !== prevGuestIdRef.current) {
      footballAudio.playTimedFinishChime();
    }
    prevGuestIdRef.current = gId;
  }, [room?.guest?.clientId]);

  useEffect(() => {
    const cId = snap.incomingChallenge?.fromClientId ?? null;
    if (cId && cId !== prevChallengeIdRef.current) {
      footballAudio.playTimedFinishChime();
    }
    prevChallengeIdRef.current = cId;
  }, [snap.incomingChallenge?.fromClientId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [room?.chat.length]);

  const handleSaveProfile = () => {
    multiplayerClient.updateProfile(nickInput, clubInput);
  };

  const handleCopyCode = () => {
    if (!room) return;
    navigator.clipboard?.writeText(room.code).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyInviteLink = () => {
    if (!room) return;
    const url = `${window.location.origin}/?room=${room.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    multiplayerClient.sendRoomChat(chatInput);
    setChatInput('');
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#0f2438_0%,_#060b14_70%)] p-5 text-white">
      <div className="mx-auto max-w-6xl">
        {/* Top Navigation & Connection Telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (room) multiplayerClient.leaveRoom();
                setScreen('home');
              }}
              className="rounded-xl border border-white/10 bg-white/5 p-2.5 transition hover:bg-white/15"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex items-center gap-2 text-[11px] font-black tracking-[0.2em] text-sky-400">
                <Radio className="h-3.5 w-3.5 animate-pulse" /> LIVE ONLINE PVP MULTIPLAYER
              </div>
              <h1 className="text-2xl font-black">🌐 온라인 실시간 멀티플레이 로비</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <div
              className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 ${
                snap.connected
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-400/50 bg-rose-500/15 text-rose-300'
              }`}
            >
              {snap.connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              <span>{snap.connected ? `서버 연결됨 · ${snap.pingMs}ms` : '재접속 시도 중...'}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-3.5 py-1.5 text-sky-200">
              <Users className="h-3.5 w-3.5 text-sky-400" />
              <span>현재 접속자 {snap.onlineCount}명</span>
            </div>
            {(onlineRecord.wins + onlineRecord.draws + onlineRecord.losses) > 0 && (
              <div className="flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3.5 py-1.5 text-amber-200">
                <span>
                  🏆 온라인 전적 {onlineRecord.wins}승 {onlineRecord.draws}무 {onlineRecord.losses}패 (
                  {Math.round(
                    (onlineRecord.wins /
                      Math.max(1, onlineRecord.wins + onlineRecord.draws + onlineRecord.losses)) *
                      100
                  )}
                  %)
                </span>
              </div>
            )}
            {!snap.connected && (
              <button
                onClick={() => multiplayerClient.connect()}
                className="flex items-center gap-1 rounded-full bg-sky-500 px-3 py-1.5 text-xs font-black text-slate-950"
              >
                <RefreshCw className="h-3.5 w-3.5" /> 재연결
              </button>
            )}
          </div>
        </div>

        {/* Live Notice / Error Alerts */}
        {snap.error && (
          <div className="mt-3 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200">
            ⚠️ {snap.error}
          </div>
        )}
        {snap.notice && (
          <div className="mt-3 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-2.5 text-xs font-bold text-sky-200">
            {snap.notice}
          </div>
        )}

        {/* Incoming 1:1 Challenge Modal Banner */}
        {snap.incomingChallenge && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-950/50 p-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <Swords className="h-7 w-7 text-amber-300" />
              <div>
                <div className="text-xs font-black text-amber-300">⚔️ 실시간 1:1 대전 신청 도착!</div>
                <div className="text-sm font-black text-white">
                  {snap.incomingChallenge.fromNickname}님 (
                  {getClubName(getClubById(snap.incomingChallenge.fromClubId), useRealNames)})이 경기를 신청했습니다!
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => multiplayerClient.respondChallenge(true)}
                className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-emerald-300"
              >
                ✅ 수락하고 방 입장
              </button>
              <button
                onClick={() => multiplayerClient.respondChallenge(false)}
                className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10"
              >
                거절
              </button>
            </div>
          </div>
        )}

        {/* =====================================================================
            PRE-MATCH ONLINE ROOM STAGING VIEW (When Inside a Match Room!)
            ===================================================================== */}
        {room ? (
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Left & Center: Home vs Away Team Setup */}
            <div className="space-y-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/35 bg-slate-950/80 p-4">
                <div>
                  <div className="text-[11px] font-black tracking-widest text-emerald-400">
                    ONLINE MATCH ROOM · {isHost ? '방장 (HOME)' : '도전자 (AWAY)'}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <span className="font-mono text-2xl font-black tracking-widest text-white">
                      {room.code}
                    </span>
                    <button
                      onClick={handleCopyCode}
                      className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:bg-white/15"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedCode ? '복사됨!' : '코드 복사'}
                    </button>
                    <button
                      onClick={handleCopyInviteLink}
                      className="flex items-center gap-1 rounded-lg border border-sky-400/45 bg-sky-500/15 px-2.5 py-1 text-[11px] font-black text-sky-200 hover:bg-sky-500/30"
                    >
                      🔗 {copiedLink ? '초대 링크 복사 완료!' : '초대 링크 복사'}
                    </button>
                  </div>
                </div>
                <button
                  onClick={() => multiplayerClient.leaveRoom()}
                  className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2 text-xs font-black text-rose-200 hover:bg-rose-500/25"
                >
                  방 나가기
                </button>
              </div>

              {/* Live Online Derby Rivalry Alert Banner */}
              {room.host && room.guest && (() => {
                const derby = getDerbyMatch(room.host.clubId, room.guest.clubId);
                if (!derby) return null;
                return (
                  <div className="flex items-center justify-between rounded-2xl border border-rose-400/60 bg-gradient-to-r from-rose-950/60 via-amber-950/40 to-rose-950/60 px-4 py-2.5 text-xs font-black text-rose-100 shadow-lg">
                    <span>🔥 ONLINE DERBY MATCH: {derby.name} ({derby.subtitle})</span>
                    <span className="rounded-full bg-rose-500/30 px-2.5 py-0.5 text-[10px] text-amber-200">
                      홍염·응원가 MAX!
                    </span>
                  </div>
                );
              })()}

              {/* Home vs Away Cards */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* HOME (HOST) */}
                <div className="rounded-2xl border border-emerald-400/35 bg-slate-900/80 p-4">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-black text-emerald-300">
                      HOME · 방장 (물리 호스트)
                    </span>
                    <span className="text-xs font-black text-emerald-400">
                      {room.host?.ready ? '✅ READY' : '대기 중'}
                    </span>
                  </div>
                  <div className="mt-2 text-lg font-black text-white">
                    {room.host?.nickname ?? '방장 대기 중'}
                  </div>
                  <div className="mt-3 space-y-2">
                    <label className="block text-[11px] font-bold text-slate-400">홈 팀 선택</label>
                    <select
                      disabled={!isHost}
                      value={room.host?.clubId ?? 'arsenal'}
                      onChange={(e) => multiplayerClient.updateRoomSettings({ clubId: e.target.value })}
                      className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-white disabled:opacity-65"
                    >
                      {topClubs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {NATIONAL_FLAG_MAP[c.id] ? `${NATIONAL_FLAG_MAP[c.id]} ` : ''}
                          {getClubName(c, useRealNames)} (OVR {c.rating})
                        </option>
                      ))}
                    </select>
                    <div className="flex flex-wrap gap-1">
                      {ALL_FORMATIONS.map((f) => (
                        <button
                          key={f}
                          disabled={!isHost}
                          onClick={() => multiplayerClient.updateRoomSettings({ formation: f })}
                          className={`rounded-lg px-2 py-1 text-[11px] font-black ${
                            room.host?.formation === f
                              ? 'bg-emerald-400 text-slate-950'
                              : 'bg-white/5 text-slate-300'
                          } disabled:opacity-65`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* AWAY (GUEST) */}
                <div
                  className={`rounded-2xl border p-4 transition ${
                    room.guest?.ready
                      ? 'border-emerald-400/70 bg-emerald-950/35 shadow-[0_0_24px_rgba(16,185,129,0.2)]'
                      : 'border-sky-400/35 bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-black text-sky-300">
                      AWAY · 도전자
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-black ${
                        room.guest?.ready
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : 'text-sky-300'
                      }`}
                    >
                      {room.guest ? (room.guest.ready ? '✅ READY (준비 완료)' : '준비 대기') : '입장 대기 중...'}
                    </span>
                  </div>
                  {room.guest ? (
                    <>
                      <div className="mt-2 text-lg font-black text-white">{room.guest.nickname}</div>
                      <div className="mt-3 space-y-2">
                        <label className="block text-[11px] font-bold text-slate-400">
                          원정 팀 선택 {room.guest.ready && !isHost ? '(준비 취소 후 변경 가능)' : ''}
                        </label>
                        <select
                          disabled={isHost || Boolean(room.guest.ready)}
                          value={room.guest.clubId}
                          onChange={(e) => multiplayerClient.updateRoomSettings({ clubId: e.target.value })}
                          className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-white disabled:opacity-65"
                        >
                          {topClubs.map((c) => (
                            <option key={c.id} value={c.id}>
                              {NATIONAL_FLAG_MAP[c.id] ? `${NATIONAL_FLAG_MAP[c.id]} ` : ''}
                              {getClubName(c, useRealNames)} (OVR {c.rating})
                            </option>
                          ))}
                        </select>
                        <div className="flex flex-wrap gap-1">
                          {ALL_FORMATIONS.map((f) => (
                            <button
                              key={f}
                              disabled={isHost || Boolean(room.guest?.ready)}
                              onClick={() => multiplayerClient.updateRoomSettings({ formation: f })}
                              className={`rounded-lg px-2 py-1 text-[11px] font-black ${
                                room.guest?.formation === f
                                  ? 'bg-sky-400 text-slate-950'
                                  : 'bg-white/5 text-slate-300'
                              } disabled:opacity-65`}
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 py-8 text-center">
                      <Users className="h-8 w-8 text-slate-500" />
                      <div className="mt-2 text-xs font-bold text-slate-300">
                        상대 플레이어가 코드 <span className="font-mono text-amber-300">{room.code}</span>로
                        입장하기를 기다리는 중...
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        같은 PC의 다른 브라우저 탭에서도 바로 접속하여 1:1 실시간 테스트 가능!
                      </div>
                      <button
                        onClick={() =>
                          window.open(`${window.location.origin}/?room=${room.code}`, '_blank')
                        }
                        className="mt-3 rounded-xl border border-sky-400/50 bg-sky-500/20 px-3.5 py-1.5 text-[11px] font-black text-sky-200 transition hover:bg-sky-500/35"
                      >
                        🪟 새 탭으로 2P 즉시 입장 테스트
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Live 11v11 Tactical Formation Matchup Preview inside Online Room */}
              {room.host && room.guest && (
                <div className="flex justify-center rounded-2xl border border-white/10 bg-slate-950/75 p-4">
                  <FormationPitchBoard
                    homeClub={getClubById(room.host.clubId)}
                    awayClub={getClubById(room.guest.clubId)}
                    homeFormation={room.host.formation}
                    awayFormation={room.guest.formation}
                    useRealNames={useRealNames}
                  />
                </div>
              )}

              {/* Match Environment Settings (Host Editable) */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/75 p-4">
                <div className="text-xs font-black text-slate-300">🏟️ 경기 설정 (방장 변경 가능)</div>
                <div className="mt-3 space-y-3">
                  {/* Match Duration: 1 ~ 10 minutes */}
                  <div>
                    <div className="mb-1.5 text-[11px] font-bold text-slate-400">
                      ⏱️ 경기 시간 (전·후반 각 1~10분) — 현재 {Math.round(room.settings.halfDurationSec / 60)}분
                    </div>
                    <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((min) => {
                        const sec = min * 60;
                        return (
                          <button
                            key={min}
                            disabled={!isHost}
                            onClick={() =>
                              multiplayerClient.updateRoomSettings({ settings: { halfDurationSec: sec } })
                            }
                            className={`rounded-lg py-1.5 text-xs font-black transition ${
                              room.settings.halfDurationSec === sec
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-white/5 text-slate-300 hover:bg-white/15'
                            } disabled:opacity-65`}
                          >
                            {min}분
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tie-Breaker (Draw / Penalties / Extra Time + Penalties) */}
                  <div>
                    <div className="mb-1.5 text-[11px] font-bold text-slate-400">⚖️ 동점 시 규칙 (연장전 / 승부차기)</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          ['none', '무승부 종료'],
                          ['penalties', '바로 승부차기'],
                          ['extra-time-penalties', '연장전 + 승부차기'],
                        ] as Array<[TieBreakerMode, string]>
                      ).map(([tb, lbl]) => (
                        <button
                          key={tb}
                          disabled={!isHost}
                          onClick={() =>
                            multiplayerClient.updateRoomSettings({ settings: { tieBreaker: tb } })
                          }
                          className={`rounded-lg py-1.5 text-xs font-black transition ${
                            (room.settings.tieBreaker ?? 'extra-time-penalties') === tb
                              ? 'bg-rose-400 text-slate-950'
                              : 'bg-white/5 text-slate-300 hover:bg-white/15'
                          } disabled:opacity-65`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Time of Day & Weather */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 text-[11px] text-slate-400">시간대</div>
                      <div className="flex gap-1">
                        {(
                          [
                            ['day', '낮'],
                            ['evening', '노을'],
                            ['night', '야간'],
                          ] as Array<[TimeOfDay, string]>
                        ).map(([tod, lbl]) => (
                          <button
                            key={tod}
                            disabled={!isHost}
                            onClick={() =>
                              multiplayerClient.updateRoomSettings({ settings: { timeOfDay: tod } })
                            }
                            className={`flex-1 rounded-lg py-1.5 text-xs font-black ${
                              room.settings.timeOfDay === tod
                                ? 'bg-sky-400 text-slate-950'
                                : 'bg-white/5 text-slate-300'
                            } disabled:opacity-65`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 text-[11px] text-slate-400">날씨</div>
                      <div className="flex gap-1">
                        {(
                          [
                            ['clear', '맑음'],
                            ['rain', '비'],
                            ['snow', '눈'],
                          ] as Array<[WeatherCondition, string]>
                        ).map(([w, lbl]) => (
                          <button
                            key={w}
                            disabled={!isHost}
                            onClick={() =>
                              multiplayerClient.updateRoomSettings({ settings: { weather: w } })
                            }
                            className={`flex-1 rounded-lg py-1.5 text-xs font-black ${
                              room.settings.weather === w
                                ? 'bg-emerald-400 text-slate-950'
                                : 'bg-white/5 text-slate-300'
                            } disabled:opacity-65`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Guest Ready Status Banner */}
                {!isHost && mySlot?.ready && (
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-2 text-xs font-black text-emerald-200">
                    <span>✅ 준비 완료! 방장이 경기 시작을 누르면 자동으로 3D 경기장에 입장합니다.</span>
                  </div>
                )}

                {/* Action Button */}
                <div className="mt-4 flex flex-wrap gap-3">
                  {!isHost ? (
                    <button
                      onClick={() => multiplayerClient.toggleReady()}
                      className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-black transition ${
                        mySlot?.ready
                          ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                          : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                      }`}
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      {mySlot?.ready ? '✅ 준비 완료 (클릭 시 준비 취소)' : '준비 완료 누르기'}
                    </button>
                  ) : (
                    <button
                      disabled={!room.guest}
                      onClick={() => multiplayerClient.startOnlineMatch()}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 py-3.5 text-sm font-black text-slate-950 shadow-xl transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Play className="h-5 w-5 fill-current" />
                      {!room.guest
                        ? '상대방 입장 대기 중...'
                        : room.guest.ready
                        ? '⚽ 상대 준비 완료! 3D 온라인 경기 킥오프!'
                        : '⚽ 3D 실시간 온라인 경기 킥오프!'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Live Locker Room Chat */}
            <div className="flex flex-col rounded-2xl border border-white/10 bg-slate-950/80 p-4">
              <div className="flex items-center gap-2 text-xs font-black text-sky-300">
                <MessageSquare className="h-4 w-4" /> 대기실 실시간 채팅
              </div>
              <div className="mt-3 flex-1 space-y-2 overflow-y-auto rounded-xl bg-black/40 p-3 text-xs max-h-80 min-h-[220px]">
                {room.chat.map((c) => (
                  <div key={c.id} className="leading-snug">
                    <span
                      className={`font-black ${
                        c.sender === 'SYSTEM' ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {c.sender}:
                    </span>{' '}
                    <span className="text-slate-200">{c.text}</span>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
              <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="메시지 입력..."
                  className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-sky-500 px-3 py-2 text-slate-950 hover:bg-sky-400"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* =====================================================================
             MAIN ONLINE LOBBY VIEW (Quick Match, Room Create/Join, Live Players!)
             ===================================================================== */
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Left Column: Player Profile + Quick Match + Room Create/Join */}
            <div className="space-y-4">
              {/* My Online Profile */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4">
                <div className="flex items-center gap-2 text-xs font-black text-emerald-300">
                  <Shield className="h-4 w-4" /> 내 온라인 프로필
                </div>
                <div className="mt-3 space-y-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-slate-400">닉네임</label>
                    <input
                      value={nickInput}
                      maxLength={16}
                      onChange={(e) => setNickInput(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2 text-xs font-bold text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-400">대표 구단</label>
                    <select
                      value={clubInput}
                      onChange={(e) => setClubInput(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                    >
                      {topClubs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {NATIONAL_FLAG_MAP[c.id] ? `${NATIONAL_FLAG_MAP[c.id]} ` : ''}
                          {getClubName(c, useRealNames)} (OVR {c.rating})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    onClick={handleSaveProfile}
                    className="w-full rounded-xl bg-white/10 py-2 text-xs font-black text-white transition hover:bg-white/20"
                  >
                    프로필 적용
                  </button>
                </div>
              </div>

              {/* Quick Auto-Match */}
              <div className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-emerald-950/60 to-slate-950 p-4">
                <div className="flex items-center gap-2 text-sm font-black text-emerald-300">
                  <Zap className="h-4 w-4" /> 빠른 자동 매칭
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  현재 앱에 접속 중인 온라인 상대를 실시간으로 자동 매칭합니다.
                </p>
                {snap.searching ? (
                  <button
                    onClick={() => multiplayerClient.cancelQuickMatch()}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500 py-3 text-xs font-black text-white hover:bg-rose-400"
                  >
                    <RefreshCw className="h-4 w-4 animate-spin" /> 매칭 찾는 중... (취소)
                  </button>
                ) : (
                  <button
                    disabled={!snap.connected}
                    onClick={() => multiplayerClient.startQuickMatch()}
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 py-3 text-xs font-black text-slate-950 shadow-lg hover:bg-emerald-300 disabled:opacity-40"
                  >
                    <Zap className="h-4 w-4" /> ⚡ 실시간 자동 매칭 시작
                  </button>
                )}
              </div>

              {/* Create / Join Room by Code */}
              <div className="rounded-2xl border border-sky-400/30 bg-slate-950/80 p-4">
                <div className="flex items-center gap-2 text-sm font-black text-sky-300">
                  <KeyRound className="h-4 w-4" /> 방 만들기 / 코드 참가
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    disabled={!snap.connected}
                    onClick={() => multiplayerClient.createRoom(true)}
                    className="rounded-xl bg-sky-500 py-2.5 text-xs font-black text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                  >
                    🌐 공개 방 만들기
                  </button>
                  <button
                    disabled={!snap.connected}
                    onClick={() => multiplayerClient.createRoom(false)}
                    className="rounded-xl border border-sky-400/40 bg-sky-500/15 py-2.5 text-xs font-black text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                  >
                    🔒 비공개 방
                  </button>
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    value={joinCodeInput}
                    maxLength={6}
                    onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && snap.connected && joinCodeInput.trim()) {
                        multiplayerClient.joinRoom(joinCodeInput);
                      }
                    }}
                    placeholder="방 코드 (예: FC42)"
                    className="flex-1 rounded-xl border border-white/15 bg-black/50 px-3 py-2 font-mono text-xs font-black uppercase text-white"
                  />
                  <button
                    disabled={!snap.connected || !joinCodeInput.trim()}
                    onClick={() => multiplayerClient.joinRoom(joinCodeInput)}
                    className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40"
                  >
                    입장
                  </button>
                </div>
              </div>
            </div>

            {/* Center & Right: Live Online Connected Players & Open Rooms */}
            <div className="space-y-4 lg:col-span-2">
              {/* Open Public Rooms */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-black text-amber-300">
                    🏟️ 입장 가능한 공개 대전방 ({snap.openRooms.length})
                  </div>
                </div>
                {snap.openRooms.length === 0 ? (
                  <div className="mt-3 rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-slate-400">
                    현재 대기 중인 공개 방이 없습니다. 왼쪽에서 <strong className="text-sky-300">공개 방 만들기</strong>를 눌러보세요!
                  </div>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {snap.openRooms.map((r) => (
                      <div
                        key={r.code}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[11px] font-black text-amber-300">
                              {r.code}
                            </span>
                            <span className="text-xs font-black text-white">{r.host?.nickname}</span>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">
                            {getClubName(getClubById(r.host?.clubId ?? 'arsenal'), useRealNames)} ·{' '}
                            {r.settings.halfDurationSec / 60}분 · {r.settings.timeOfDay}
                          </div>
                        </div>
                        <button
                          onClick={() => multiplayerClient.joinRoom(r.code)}
                          className="rounded-lg bg-emerald-400 px-3 py-1.5 text-xs font-black text-slate-950 hover:bg-emerald-300"
                        >
                          입장
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Connected Users Live Directory */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-black text-white">
                    🟢 현재 앱 접속 중인 플레이어 ({otherPlayers.length}명 온라인 · 나 포함 {snap.onlineCount}명)
                  </div>
                  <span className="text-[11px] text-slate-400">
                    새 탭에서 http://localhost:5173/ 열면 즉시 2인 실시간 테스트 가능!
                  </span>
                </div>
                {otherPlayers.length === 0 ? (
                  <div className="mt-3 rounded-xl border border-dashed border-white/10 py-10 text-center">
                    <Users className="mx-auto h-9 w-9 text-slate-600" />
                    <div className="mt-2 text-xs font-bold text-slate-300">
                      현재 다른 접속자가 없습니다.
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      친구가 같은 서버 주소로 접속하거나, 브라우저 새 탭을 열어 온라인 로비에 들어오면
                      즉시 목록에 표시됩니다!
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {otherPlayers.map((p) => {
                      const club = getClubById(p.clubId);
                      const statusLabel =
                        p.status === 'match'
                          ? { txt: '경기 중', cls: 'bg-rose-500/20 text-rose-300' }
                          : p.status === 'searching'
                          ? { txt: '매칭 중', cls: 'bg-amber-500/20 text-amber-300' }
                          : p.status === 'room'
                          ? { txt: '대기실', cls: 'bg-sky-500/20 text-sky-300' }
                          : { txt: '로비 대기', cls: 'bg-emerald-500/20 text-emerald-300' };
                      return (
                        <div
                          key={p.clientId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: club.emblemColor }}
                            />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-black text-white">{p.nickname}</span>
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${statusLabel.cls}`}>
                                  {statusLabel.txt}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {getClubName(club, useRealNames)} · {p.pingMs}ms
                              </div>
                            </div>
                          </div>
                          <button
                            disabled={p.status === 'match'}
                            onClick={() => multiplayerClient.sendChallenge(p.clientId)}
                            className="flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
                          >
                            <Swords className="h-3.5 w-3.5" /> 1:1 대전 신청
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
