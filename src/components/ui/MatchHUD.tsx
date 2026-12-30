import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Home,
  FastForward,
  ShieldAlert,
  Flag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { getClubById, getClubName, getPlayerName } from '../../data/leagues';
import { ALL_FORMATIONS, TACTICS } from '../../systems/ai/formations';
import { HALF_LENGTH, HALF_WIDTH } from '../../systems/physics/ballPhysics';
import { footballAudio } from '../../systems/audio/soundEffects';
import { broadcastCommentary, CommentaryLine } from '../../systems/audio/commentaryEngine';
import { stadiumFx } from '../../systems/stadiumFx';
import {
  multiplayerClient,
  OnlineRoomData,
  onlineRuntime,
} from '../../systems/network/multiplayerClient';
import { TRAIT_MAP } from '../../systems/traits/playerTraits';
import { CelebrationId, FormationId, TacticId } from '../../types/game';
import { PlayerPortrait } from './PlayerPortrait';
import { FCPlayerCard } from './FCPlayerCard';
import { MatchAnalyticsPanel } from './MatchAnalyticsPanel';

const ONLINE_QUICK_EMOTES: Array<{ key: string; emoji: string; label: string }> = [
  { key: 'F1', emoji: '👏', label: '나이스!' },
  { key: 'F2', emoji: '🔥', label: '미쳤다!' },
  { key: 'F3', emoji: '😅', label: '아깝다!' },
  { key: 'F4', emoji: '🤝', label: 'GG!' },
];

const CELEBRATION_OPTIONS: Array<{ id: CelebrationId; key: string; icon: string; label: string }> = [
  { id: 'slide', key: '1', icon: '🛷', label: '무릎 슬라이딩' },
  { id: 'hug-assist', key: '2', icon: '🤝', label: '동료 포옹' },
  { id: 'crown', key: '3', icon: '👑', label: '왕관 쓰기' },
  { id: 'siu', key: '4', icon: '🔥', label: '호우 (SIU)' },
  { id: 'shush', key: '5', icon: '🤫', label: '쉿 포즈' },
  { id: 'camera', key: '6', icon: '📸', label: '렌즈 닦기' },
  { id: 'ear-cup', key: '7', icon: '👂', label: '원정 도발' },
  { id: 'backflip', key: '8', icon: '🤸', label: '백플립' },
  { id: 'cold', key: '9', icon: '🥶', label: '아이스 콜드' },
  { id: 'zen', key: '0', icon: '🧘', label: '명상' },
];

function formatMatchClock(elapsedSec: number, halfDurationSec: number, half: 1 | 2): string {
  const ratio = Math.min(1, elapsedSec / Math.max(1, halfDurationSec));
  const totalGameSeconds = Math.floor(ratio * 45 * 60) + (half === 2 ? 45 * 60 : 0);
  const mins = Math.floor(totalGameSeconds / 60);
  const secs = totalGameSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MatchHUD: React.FC = () => {
  const {
    matchConfig,
    matchPhase,
    half,
    elapsedSec,
    homeScore,
    awayScore,
    homeTactic,
    awayTactic,
    cameraMode,
    bannerText,
    bannerSubtext,
    activeCelebration,
    celebrationContext,
    setPiece,
    setPieceTeam,
    goals,
    cards,
    stats,
    snapshot,
    showControlsHelp,
    useRealNames,
    replayActive,
    replayProgress,
    activeIncident,
    refereeScore,
    varReview,
    redCardDrama,
    trophyCeremony,
    halftimeTalk,
    managerCareer,
    userSubsUsed,
    usedBenchPlayerIds,
    matchHighlights,
    showFcTrainer,
    photoMode,
    gameSpeed,
    setPhotoMode,
    setGameSpeed,
    lastGoal,
    setScreen,
    startMatch,
    recordOnlineResult,
    setMatchPhase,
    setCelebration,
    selectHalftimeTalk,
    requestSaveHighlight,
    openHighlightInTheater,
    requestSubstitution,
    toggleCameraMode,
    toggleFcTrainer,
    setHomeTactic,
    setAwayTactic,
    setLiveUserFormation,
    toggleControlsHelp,
    advanceHalf,
    restartMatch,
    requestSkipReplay,
    resolveRefereeAction,
    startVarReview,
    clearVarReview,
  } = useGameStore();

  const homeClub = useMemo(() => getClubById(matchConfig.homeClubId), [matchConfig.homeClubId]);
  const awayClub = useMemo(() => getClubById(matchConfig.awayClubId), [matchConfig.awayClubId]);
  const userTeam = matchConfig.userTeam ?? 'home';
  const userClub = userTeam === 'home' ? homeClub : awayClub;
  const userTactic = userTeam === 'home' ? homeTactic : awayTactic;
  const setUserTactic = userTeam === 'home' ? setHomeTactic : setAwayTactic;

  const clockStr = formatMatchClock(elapsedSec, matchConfig.halfDurationSec, half);
  const totalPoss = Math.max(1, stats.homePossessionTicks + stats.awayPossessionTicks);
  const homePossPct = Math.round((stats.homePossessionTicks / totalPoss) * 100);
  const awayPossPct = 100 - homePossPct;

  const isReferee = matchConfig.mode === 'referee';
  const isPlayerCareer = matchConfig.mode === 'player-career';
  const isOnlinePvP = matchConfig.mode === 'online-pvp';

  const [, setNetTick] = useState(0);
  useEffect(() => {
    if (!isOnlinePvP) return;
    const unsub = multiplayerClient.subscribe(() => setNetTick((n) => n + 1));
    const timer = window.setInterval(() => setNetTick((n) => n + 1), 1000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, [isOnlinePvP]);

  const refAccuracy =
    refereeScore.totalIncidents > 0
      ? Math.round((refereeScore.correctCalls / refereeScore.totalIncidents) * 100)
      : 100;
  const refPosPct =
    refereeScore.positioningSamples > 0
      ? Math.round((refereeScore.goodPositioningSamples / refereeScore.positioningSamples) * 100)
      : 100;

  const exitToHub = () => {
    if (matchConfig.mode === 'online-pvp') {
      multiplayerClient.leaveRoom();
      setScreen('online-multiplayer');
    } else if (matchConfig.mode === 'player-career') setScreen('player-career-hub');
    else if (matchConfig.mode === 'manager-career') setScreen('manager-career-hub');
    else if (matchConfig.mode === 'champions-league') setScreen('champions-league');
    else if (matchConfig.mode === 'world-cup') setScreen('world-cup');
    else setScreen('home');
  };

  const [muted, setMuted] = useState(footballAudio.muted);
  const [cameraFlash, setCameraFlash] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [selectedOutRuntimeId, setSelectedOutRuntimeId] = useState<string | null>(null);
  const [selectedInPlayerId, setSelectedInPlayerId] = useState<string | null>(null);
  const [dismissedQuickSubId, setDismissedQuickSubId] = useState<string | null>(null);
  const [ledSubBoard, setLedSubBoard] = useState<{
    outNum: number;
    outName: string;
    inNum: number;
    inName: string;
    inPos: string;
  } | null>(null);

  const canSubstitute = !isReferee && !isPlayerCareer;
  const subsRemaining = Math.max(0, 5 - userSubsUsed);

  const fullUserRoster = useMemo(() => {
    if (matchConfig.mode === 'manager-career' && managerCareer && managerCareer.clubId === userClub.id) {
      return managerCareer.customRoster;
    }
    return userClub.roster;
  }, [matchConfig.mode, managerCareer, userClub]);

  const activePitchIds = useMemo(
    () => new Set((snapshot.userPitchRoster ?? []).map((p) => p.playerId)),
    [snapshot.userPitchRoster]
  );

  const availableBench = useMemo(
    () =>
      fullUserRoster.filter(
        (p) => !activePitchIds.has(p.id) && !usedBenchPlayerIds.includes(p.id)
      ),
    [fullUserRoster, activePitchIds, usedBenchPlayerIds]
  );

  const triggerSubWithLedBoard = (
    outRuntimeId: string,
    outNum: number,
    outName: string,
    inPlayer: (typeof availableBench)[number]
  ) => {
    requestSubstitution(outRuntimeId, inPlayer);
    footballAudio.playTimedFinishChime();
    setLedSubBoard({
      outNum,
      outName,
      inNum: inPlayer.number,
      inName: getPlayerName(inPlayer, useRealNames),
      inPos: inPlayer.position,
    });
    window.setTimeout(() => setLedSubBoard(null), 4200);
  };

  const quickSubSuggestion = useMemo(() => {
    if (!canSubstitute || subsRemaining <= 0 || availableBench.length === 0) return null;
    const pitch = (snapshot.userPitchRoster ?? []).filter(
      (p) => !p.sentOff && p.position !== 'GK' && p.runtimeId !== dismissedQuickSubId
    );
    const tired = pitch
      .filter((p) => p.stamina < 48 || (p.hasYellow && p.stamina < 65))
      .sort((a, b) => a.stamina - b.stamina)[0];
    if (!tired) return null;

    const benchOutfield = availableBench.filter((b) => b.position !== 'GK');
    if (benchOutfield.length === 0) return null;
    const samePos = benchOutfield.filter((b) => b.position === tired.position);
    const pool = samePos.length > 0 ? samePos : benchOutfield;
    const bestIn = [...pool].sort((a, b) => b.overall - a.overall)[0];
    if (!bestIn) return null;
    return { out: tired, inPlayer: bestIn };
  }, [canSubstitute, subsRemaining, availableBench, snapshot.userPitchRoster, dismissedQuickSubId]);

  const handleOpenSubs = () => {
    if (matchPhase === 'playing') setMatchPhase('paused');
    setShowSubModal(true);
  };

  const handleConfirmSub = () => {
    if (!selectedOutRuntimeId || !selectedInPlayerId || subsRemaining <= 0) return;
    const inPlayer = availableBench.find((p) => p.id === selectedInPlayerId);
    const outPlayer = (snapshot.userPitchRoster ?? []).find((p) => p.runtimeId === selectedOutRuntimeId);
    if (!inPlayer) return;
    triggerSubWithLedBoard(
      selectedOutRuntimeId,
      outPlayer?.number ?? 0,
      outPlayer?.name ?? 'OUT',
      inPlayer
    );
    setSelectedOutRuntimeId(null);
    setSelectedInPlayerId(null);
  };

  // Pitchside Photographer Shutter Flashes during Goal Celebration!
  useEffect(() => {
    if (matchPhase !== 'goal-celebration' || celebrationContext?.varPending) {
      setCameraFlash(false);
      return;
    }
    const timers: number[] = [];
    [160, 480, 920, 1450].forEach((ms) => {
      timers.push(window.setTimeout(() => setCameraFlash(true), ms));
      timers.push(window.setTimeout(() => setCameraFlash(false), ms + 95));
    });
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [matchPhase, celebrationContext?.varPending, celebrationContext?.varConfirmed, activeCelebration]);
  const [commentaryLine, setCommentaryLine] = useState<CommentaryLine | null>(null);
  const [voiceOn, setVoiceOn] = useState(broadcastCommentary.voiceEnabled);
  const [sfxVol, setSfxVol] = useState(Math.round(footballAudio.masterVolume * 100));
  const [voiceVol, setVoiceVol] = useState(Math.round(broadcastCommentary.voiceVolume * 100));
  const [showMatchdayIntro, setShowMatchdayIntro] = useState(true);
  const [scoreboardTheme, setScoreboardTheme] = useState<'fc27' | 'ucl' | 'epl' | 'kleague'>('fc27');
  const [photoSavedToast, setPhotoSavedToast] = useState(false);
  const matchSessionId = useGameStore((s) => s.matchSessionId);

  const cycleScoreboardTheme = () => {
    const list: Array<'fc27' | 'ucl' | 'epl' | 'kleague'> = ['fc27', 'ucl', 'epl', 'kleague'];
    setScoreboardTheme(list[(list.indexOf(scoreboardTheme) + 1) % list.length]);
  };

  const capturePhotoPng = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    try {
      footballAudio.playCameraShutter();
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `webkick-3d-photo-${Date.now()}.png`;
      a.click();
      setPhotoSavedToast(true);
      window.setTimeout(() => setPhotoSavedToast(false), 2200);
    } catch {
      // ignore
    }
  };

  const sbThemeStyle =
    scoreboardTheme === 'ucl'
      ? {
          wrap: 'border-indigo-400/50 bg-[#0b1437]/92',
          clock: 'bg-gradient-to-b from-blue-500 to-indigo-700 text-white',
          tag: '⭐ UCL',
        }
      : scoreboardTheme === 'epl'
      ? {
          wrap: 'border-fuchsia-400/50 bg-[#2a0a4a]/92',
          clock: 'bg-gradient-to-b from-[#00ff87] to-[#00d4aa] text-[#2a0a4a]',
          tag: '🦁 EPL',
        }
      : scoreboardTheme === 'kleague'
      ? {
          wrap: 'border-rose-400/50 bg-[#140a1e]/92',
          clock: 'bg-gradient-to-b from-rose-500 to-red-700 text-white',
          tag: '🇰🇷 K-LEAGUE',
        }
      : {
          wrap: 'border-white/15 bg-[#090e1a]/90',
          clock: 'bg-emerald-500 text-[#06120d]',
          tag: '⚡ FC 27',
        };

  useEffect(() => broadcastCommentary.subscribe(setCommentaryLine), []);

  useEffect(() => {
    setShowMatchdayIntro(true);
    broadcastCommentary.trigger('kickoff', {
      home: getClubName(homeClub, useRealNames),
      away: getClubName(awayClub, useRealNames),
    });
    const t = window.setTimeout(() => setShowMatchdayIntro(false), 4600);
    return () => window.clearTimeout(t);
  }, [matchSessionId, homeClub, awayClub, useRealNames]);

  useEffect(() => {
    if (matchPhase === 'halftime') {
      broadcastCommentary.trigger('halftime', { scoreText: `${homeScore} 대 ${awayScore}` });
    } else if (matchPhase === 'fulltime') {
      broadcastCommentary.trigger('fulltime', { scoreText: `${homeScore} 대 ${awayScore}` });
    }
  }, [matchPhase, homeScore, awayScore]);

  const [onlineTick, setOnlineTick] = useState(0);
  const [forfeitRecorded, setForfeitRecorded] = useState(false);

  // Wave 44-45: Live Online PvP Emote listener (`F1-F4`), Rematch auto-start & Forfeit record tracking
  useEffect(() => {
    if (!isOnlinePvP) return;
    const unsubLobby = multiplayerClient.subscribe(() => setOnlineTick((v) => v + 1));
    const unsubRematch = multiplayerClient.onMatchStart((role, room: OnlineRoomData) => {
      startMatch({
        mode: 'online-pvp',
        homeClubId: room.host?.clubId ?? matchConfig.homeClubId,
        awayClubId: room.guest?.clubId ?? matchConfig.awayClubId,
        userTeam: role === 'host' ? 'home' : 'away',
        homeFormation: room.host?.formation ?? matchConfig.homeFormation,
        awayFormation: room.guest?.formation ?? matchConfig.awayFormation,
        difficulty: 'professional',
        halfDurationSec: room.settings.halfDurationSec ?? matchConfig.halfDurationSec,
        timeOfDay: room.settings.timeOfDay ?? matchConfig.timeOfDay,
        weather: room.settings.weather ?? matchConfig.weather ?? 'clear',
        onlineRole: role,
        onlineRoomCode: room.code,
        onlineOpponentName:
          role === 'host' ? room.guest?.nickname ?? '상대' : room.host?.nickname ?? '방장',
      });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      const idx =
        e.key === 'F1' ? 0 : e.key === 'F2' ? 1 : e.key === 'F3' ? 2 : e.key === 'F4' ? 3 : -1;
      if (idx >= 0) {
        e.preventDefault();
        const em = ONLINE_QUICK_EMOTES[idx];
        multiplayerClient.sendQuickEmote(em.emoji, em.label);
      }
    };
    const expiryInterval = window.setInterval(() => {
      if (onlineRuntime.activeEmote && Date.now() > onlineRuntime.activeEmote.expiresAt) {
        onlineRuntime.activeEmote = null;
        setOnlineTick((v) => v + 1);
      }
    }, 300);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsubLobby();
      unsubRematch();
      window.removeEventListener('keydown', onKeyDown);
      window.clearInterval(expiryInterval);
    };
  }, [isOnlinePvP, startMatch, matchConfig]);

  useEffect(() => {
    if (isOnlinePvP && onlineRuntime.forfeitWin && !forfeitRecorded) {
      setForfeitRecorded(true);
      recordOnlineResult(3, 0);
    }
  }, [isOnlinePvP, onlineTick, forfeitRecorded, recordOnlineResult]);

  const toggleVoice = () => {
    const next = !voiceOn;
    setVoiceOn(next);
    broadcastCommentary.setVoiceEnabled(next);
  };

  const toggleMute = () => {
    footballAudio.muted = !footballAudio.muted;
    setMuted(footballAudio.muted);
  };

  const actionLabels: Record<string, string> = {
    pass: 'SHORT PASS',
    'one-two': 'ONE-TWO (2:1)',
    through: 'THROUGH PASS',
    'lob-through': 'LOBBED THROUGH',
    lob: 'LOB / CROSS',
    shoot: 'SHOT',
    finesse: 'FINESSE CURVE',
    'power-shot': '🚀 POWER / TORPEDO SHOT',
    'chip-shot': '🎯 CHIP SHOT',
    'low-driven': '💨 LOW DRIVEN',
    'acrobatic-kick': '🤸 OVERHEAD KICK',
    'header-shot': '💥 POWER HEADER',
    'header-pass': '🗣️ HEADER PASS',
    volley: '🔥 DIRECT VOLLEY',
  };

  if (photoMode) {
    return (
      <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-5 font-sans">
        <div className="pointer-events-auto flex items-center justify-between">
          <div className="rounded-xl border border-white/20 bg-black/75 px-4 py-2 text-xs font-bold text-slate-200 backdrop-blur">
            📸 <span className="font-black text-emerald-300">3D 포토 모드</span> · 마우스 드래그: 자유 회전 · 휠: 줌인/아웃 · 우클릭: 이동
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={capturePhotoPng}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-slate-950 shadow-lg hover:bg-emerald-300"
            >
              <Camera className="h-4 w-4" /> PNG 스크린샷 저장
            </button>
            <button
              onClick={() => setPhotoMode(false)}
              className="rounded-xl border border-white/20 bg-black/80 px-4 py-2 text-xs font-bold text-white hover:bg-white/15"
            >
              포토 모드 종료
            </button>
          </div>
        </div>
        {photoSavedToast && (
          <div className="mx-auto rounded-full bg-emerald-400 px-5 py-2 text-xs font-black text-slate-950 shadow-2xl">
            ✅ 3D 고화질 스크린샷 PNG 저장 완료!
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 font-sans">
      {/* Pitchside Photographer Camera Shutter Flash Pulse during Celebrations */}
      {cameraFlash && (
        <div className="pointer-events-none fixed inset-0 z-10 bg-white/25 transition-opacity duration-75" />
      )}
      {/* TOP BAR: Broadcast Scoreboard (Left) + Controls & Rating (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Broadcast Scoreboard */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className={`flex items-center overflow-hidden rounded-lg border shadow-2xl backdrop-blur-md ${sbThemeStyle.wrap}`}>
            {/* Half & Clock + Clickable Broadcast Theme Switcher */}
            <button
              onClick={cycleScoreboardTheme}
              title="클릭하여 중계 스코어보드 테마 변경 (FC27 / UCL / EPL / K-League)"
              className={`flex flex-col items-center justify-center px-3 py-1.5 transition hover:brightness-110 ${sbThemeStyle.clock}`}
            >
              <span className="text-[9px] font-black tracking-wider leading-none">
                {sbThemeStyle.tag} · {half === 1 ? '1ST' : '2ND'}
              </span>
              <span className="font-mono text-sm font-black leading-tight">{clockStr}</span>
            </button>
            {snapshot.addedTimeMinutes && (
              <div className="flex items-center bg-rose-600 px-2 py-1 font-mono text-xs font-black text-white animate-pulse">
                +{snapshot.addedTimeMinutes}&apos;
              </div>
            )}

            {/* Home Team */}
            <div
              className={`flex items-center gap-2 px-3 py-1.5 transition ${
                (matchPhase === 'goal-celebration' || matchPhase === 'goal-replay') && lastGoal?.team === 'home'
                  ? 'bg-emerald-500/35'
                  : ''
              }`}
            >
              <span
                className="h-5 w-1.5 rounded-full"
                style={{ backgroundColor: homeClub.emblemColor }}
              />
              <span className="text-sm font-extrabold tracking-wide text-white">
                {homeClub.shortName}
              </span>
              {!isReferee && userTeam === 'home' && (
                <span className="rounded bg-emerald-500/25 px-1 py-0.5 text-[9px] font-black text-emerald-300">
                  MY
                </span>
              )}
              <span
                className={`ml-1 rounded px-2 py-0.5 font-mono text-lg font-black ${
                  (matchPhase === 'goal-celebration' || matchPhase === 'goal-replay') && lastGoal?.team === 'home'
                    ? 'animate-pulse bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-white'
                }`}
              >
                {homeScore}
              </span>
            </div>

            <span className="text-xs font-bold text-slate-500">-</span>

            {/* Away Team */}
            <div
              className={`flex items-center gap-2 px-3 py-1.5 transition ${
                (matchPhase === 'goal-celebration' || matchPhase === 'goal-replay') && lastGoal?.team === 'away'
                  ? 'bg-sky-500/35'
                  : ''
              }`}
            >
              <span
                className={`mr-1 rounded px-2 py-0.5 font-mono text-lg font-black ${
                  (matchPhase === 'goal-celebration' || matchPhase === 'goal-replay') && lastGoal?.team === 'away'
                    ? 'animate-pulse bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-white'
                }`}
              >
                {awayScore}
              </span>
              {!isReferee && userTeam === 'away' && (
                <span className="rounded bg-emerald-500/25 px-1 py-0.5 text-[9px] font-black text-emerald-300">
                  MY
                </span>
              )}
              <span className="text-sm font-extrabold tracking-wide text-white">
                {awayClub.shortName}
              </span>
              <span
                className="h-5 w-1.5 rounded-full"
                style={{ backgroundColor: awayClub.emblemColor }}
              />
            </div>
          </div>

          {/* Live Broadcast Momentum Tug-of-War & Possession Strip */}
          {(() => {
            const tl = stats.momentumTimeline ?? [];
            const recent = tl.slice(-4);
            const avgMom =
              recent.length > 0 ? recent.reduce((a, b) => a + b, 0) / recent.length : 0;
            const fieldBias = Math.max(-1, Math.min(1, snapshot.ballX / HALF_LENGTH));
            const blended = Math.max(-1, Math.min(1, avgMom * 0.72 + fieldBias * 0.28));
            const homeMomentumPct = Math.round(50 + blended * 36);
            return (
              <div className="flex w-full max-w-[330px] items-center gap-2 rounded-md border border-white/10 bg-[#090e1a]/82 px-2 py-1 backdrop-blur">
                <span className="font-mono text-[9px] font-black text-slate-300">
                  {homePossPct}%
                </span>
                <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${homeMomentumPct}%`,
                      backgroundColor: homeClub.emblemColor,
                    }}
                  />
                  <div
                    className="absolute inset-y-0 right-0 transition-all duration-300"
                    style={{
                      width: `${100 - homeMomentumPct}%`,
                      backgroundColor: awayClub.emblemColor,
                    }}
                  />
                  <div className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-white/70" />
                </div>
                <span className="font-mono text-[9px] font-black text-slate-300">
                  {awayPossPct}%
                </span>
                <span
                  className={`text-[9px] font-black ${
                    Math.abs(blended) > 0.28 ? 'text-amber-300' : 'text-slate-400'
                  }`}
                  title="실시간 경기 주도권 / 모멘텀"
                >
                  {blended > 0.28
                    ? `${homeClub.shortName} 맹공`
                    : blended < -0.28
                    ? `${awayClub.shortName} 맹공`
                    : '팽팽'}
                </span>
              </div>
            );
          })()}

          {/* Broadcast GOAL Micro-Ribbon beneath Scorebug + Active Non-Standard Tempo Badge */}
          {(matchPhase === 'goal-celebration' || matchPhase === 'goal-replay') && lastGoal && (
            <div className="flex w-fit flex-wrap items-center gap-2 rounded-lg border border-amber-300/60 bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-400 px-3 py-1 text-[11px] font-black text-slate-950 shadow-lg">
              <span>⚽ GOAL!!</span>
              <span>
                #{lastGoal.scorerNumber} {lastGoal.scorerName} ({lastGoal.minute}&apos;)
              </span>
              {lastGoal.distanceM !== undefined && (
                <span className="rounded bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                  📏 {lastGoal.distanceM}m
                </span>
              )}
              {lastGoal.shotSpeedKmh !== undefined && (
                <span className="rounded bg-slate-950/85 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                  ⚡ {lastGoal.shotSpeedKmh} km/h
                </span>
              )}
            </div>
          )}
          {gameSpeed !== 'standard' && (
            <div className="w-fit rounded-md border border-amber-400/35 bg-[#090e1a]/85 px-2 py-0.5 font-mono text-[10px] font-black text-amber-300">
              ⚡ {gameSpeed === 'simulation' ? 'REAL SIM 0.90x' : 'ARCADE 1.14x'}
            </div>
          )}

          {/* Live Goal & Card Broadcast Event Ticker right beneath Scoreboard */}
          {(goals.length > 0 || cards.length > 0) && (
            <div className="flex max-w-md flex-wrap items-center gap-1.5 rounded-md border border-white/10 bg-[#090e1a]/80 px-2.5 py-1 text-[10px] font-bold text-slate-200 backdrop-blur">
              {goals.slice(-3).map((g, gi) => (
                <span key={`ge-${gi}`} className="inline-flex items-center gap-1 text-emerald-300">
                  ⚽ {g.minute}&apos; {g.scorerName}
                </span>
              ))}
              {cards.slice(-2).map((c, ci) => (
                <span
                  key={`ce-${ci}`}
                  className={c.card === 'red' ? 'text-rose-400' : 'text-amber-300'}
                >
                  {c.card === 'red' ? '🟥' : '🟨'} {c.minute}&apos; {c.playerName}
                </span>
              ))}
            </div>
          )}

          {/* Tactic & Mode Sub-strip */}
          <div className="flex items-center gap-1.5">
            {!isReferee && (
              <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#090e1a]/80 px-2 py-1 text-[11px] backdrop-blur">
                {([1, 2, 3, 4] as TacticId[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setUserTactic(t)}
                    className={`rounded px-1.5 py-0.5 font-semibold transition ${userTactic === t
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                      }`}
                  >
                    {TACTICS[t].shortLabel}
                  </button>
                ))}
              </div>
            )}
            {!isReferee && (
              <>
                <button
                  onClick={() => {
                    if (stadiumFx.teamPressTimer <= 0 && stadiumFx.teamPressCooldown <= 0) {
                      stadiumFx.teamPressTimer = 10.0;
                      stadiumFx.teamPressCooldown = 18.0;
                      footballAudio.playWhistle('short');
                    }
                  }}
                  className={`rounded-md border px-2 py-1 text-[11px] font-bold backdrop-blur transition ${
                    stadiumFx.teamPressTimer > 0
                      ? 'animate-pulse border-rose-400 bg-rose-500/30 text-rose-100'
                      : stadiumFx.teamPressCooldown > 0
                      ? 'border-white/10 bg-[#090e1a]/60 text-slate-500'
                      : 'border-white/10 bg-[#090e1a]/80 text-amber-300 hover:border-amber-400/50 hover:bg-amber-500/15'
                  }`}
                  title="팀 전방 압박 10초 발동 (G)"
                >
                  {stadiumFx.teamPressTimer > 0
                    ? `🔥 전방압박 ${Math.ceil(stadiumFx.teamPressTimer)}s`
                    : stadiumFx.teamPressCooldown > 0
                    ? `🔥 압박 ${Math.ceil(stadiumFx.teamPressCooldown)}s`
                    : '🔥 전방압박 (G)'}
                </button>
                <button
                  onClick={() => {
                    if (stadiumFx.offsideTrapTimer <= 0 && stadiumFx.offsideTrapCooldown <= 0) {
                      stadiumFx.offsideTrapTimer = 3.2;
                      stadiumFx.offsideTrapCooldown = 14.0;
                      footballAudio.playWhistle('short');
                    }
                  }}
                  className={`rounded-md border px-2 py-1 text-[11px] font-bold backdrop-blur transition ${
                    stadiumFx.offsideTrapTimer > 0
                      ? 'animate-pulse border-sky-400 bg-sky-500/30 text-sky-100'
                      : stadiumFx.offsideTrapCooldown > 0
                      ? 'border-white/10 bg-[#090e1a]/60 text-slate-500'
                      : 'border-white/10 bg-[#090e1a]/80 text-sky-300 hover:border-sky-400/50 hover:bg-sky-500/15'
                  }`}
                  title="오프사이드 트랩 수비라인 전진 (H)"
                >
                  {stadiumFx.offsideTrapTimer > 0
                    ? '🚩 트랩 발동!'
                    : stadiumFx.offsideTrapCooldown > 0
                    ? `🚩 트랩 ${Math.ceil(stadiumFx.offsideTrapCooldown)}s`
                    : '🚩 트랩 (H)'}
                </button>
              </>
            )}
            <button
              onClick={toggleCameraMode}
              className="rounded-md border border-white/10 bg-[#090e1a]/80 px-2 py-1 text-[11px] font-semibold text-sky-300 backdrop-blur transition hover:border-sky-400/50 hover:bg-sky-500/15"
              title="5종 카메라 시점 순환 (V / Tab)"
            >
              📷{' '}
              {cameraMode === 'tele'
                ? '중계 (Tele)'
                : cameraMode === 'coop'
                ? '코옵 와이드 (Co-Op)'
                : cameraMode === 'dynamic'
                ? '다이나믹 클로즈'
                : cameraMode === 'end-to-end'
                ? '엔드투엔드 (수직)'
                : '프로 백뷰 (Pro)'}
            </button>
            {!isReferee && (
              <button
                onClick={toggleFcTrainer}
                className={`rounded-md border px-2 py-1 text-[11px] font-bold backdrop-blur transition ${
                  showFcTrainer
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-[#090e1a]/80 text-slate-400 hover:text-white'
                }`}
                title="FC 트레이너 방향·패스 가이드 토글 (T)"
              >
                🎯 FC가이드 {showFcTrainer ? 'ON' : 'OFF'}
              </button>
            )}
            <div className="rounded-md border border-white/10 bg-[#090e1a]/80 px-2 py-1 font-mono text-[11px] font-bold text-emerald-300 backdrop-blur">
              xG {(stats.homeXG ?? 0).toFixed(2)} - {(stats.awayXG ?? 0).toFixed(2)}
            </div>
            <div className="rounded-md border border-white/10 bg-[#090e1a]/80 px-2 py-1 text-[11px] font-semibold text-slate-200 backdrop-blur">
              {matchConfig.timeOfDay === 'day'
                ? '☀️ 14시'
                : matchConfig.timeOfDay === 'evening'
                  ? '🌅 19시 노을'
                  : '🌙 야간'}
              {' · '}
              {matchConfig.weather === 'rain'
                ? '🌧️ 수중전'
                : matchConfig.weather === 'snow'
                  ? '❄️ 설원전'
                  : matchConfig.weather === 'humid'
                    ? '💧 습함'
                    : '✨ 쾌청'}
            </div>
            {snapshot.derbyName && (
              <div className="rounded-md border border-orange-400/50 bg-orange-500/20 px-2 py-1 text-[11px] font-black text-orange-200 backdrop-blur">
                🔥 {snapshot.derbyName}
              </div>
            )}
            {snapshot.cbEmergencyStrikerName && (
              <div className="rounded-md border border-rose-400/50 bg-rose-500/20 px-2 py-1 text-[11px] font-black text-rose-200 backdrop-blur">
                🚨 CB 전방 가담: {snapshot.cbEmergencyStrikerName}
              </div>
            )}
            {matchConfig.mode === 'manager-career' && managerCareer?.ultimatum && (
              <div className="animate-pulse rounded-md border border-rose-500 bg-rose-600/30 px-2 py-1 text-[11px] font-black text-rose-100 backdrop-blur">
                🚨 경질 위기전 ({managerCareer.ultimatum.pointsEarned}/{managerCareer.ultimatum.pointsNeeded}점)
              </div>
            )}
            {snapshot.giantKillingTeam && (
              <div className="animate-pulse rounded-md border border-amber-400 bg-amber-500/25 px-2 py-1 text-[11px] font-black text-amber-200 backdrop-blur">
                ⚡ 자이언트 킬링 돌풍! ({snapshot.giantKillingTeam})
              </div>
            )}
            {snapshot.injuryCautionText && (
              <div className="rounded-md border border-rose-400/50 bg-rose-950/75 px-2 py-1 text-[11px] font-bold text-rose-200 backdrop-blur">
                🩹 {snapshot.injuryCautionText}
              </div>
            )}
            {stadiumFx.gamepadConnected && (
              <div className="rounded-md border border-emerald-400/50 bg-emerald-950/80 px-2 py-1 text-[10px] font-black text-emerald-300 backdrop-blur">
                🎮 컨트롤러 연결됨
              </div>
            )}
            {isOnlinePvP && (
              <div className="flex items-center gap-2 rounded-md border border-sky-400/50 bg-sky-950/85 px-2.5 py-1 text-[11px] font-black text-sky-200 backdrop-blur">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                <span>
                  🌐 ONLINE · {matchConfig.onlineRoomCode ?? onlineRuntime.roomCode ?? 'PVP'} · vs{' '}
                  {matchConfig.onlineOpponentName ?? onlineRuntime.opponentNickname}
                </span>
                <span className="rounded bg-black/50 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                  {onlineRuntime.pingMs}ms
                </span>
              </div>
            )}
          </div>

          {/* EA FC 27 Live Shot Telemetry Broadcast Card (km/h · xG · Green Timed Finish!) */}
          {snapshot.lastShotTelemetry && (matchPhase === 'playing' || matchPhase === 'goal-celebration' || matchPhase === 'goal-replay') && (
            <div className="mt-1 flex items-center gap-3 rounded-xl border border-emerald-400/40 bg-[#070d1a]/92 px-3.5 py-2 shadow-2xl backdrop-blur-md">
              <div className="flex flex-col">
                <span className="text-[9px] font-black tracking-widest uppercase text-slate-400">
                  FC TELEMETRY · {snapshot.lastShotTelemetry.shooterName}
                </span>
                <div className="mt-0.5 flex items-center gap-2.5">
                  <span className="font-mono text-base font-black text-white">
                    ⚡ {snapshot.lastShotTelemetry.speedKmh} <span className="text-[11px] text-emerald-300">km/h</span>
                  </span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs font-black text-sky-300">
                    xG {snapshot.lastShotTelemetry.xG.toFixed(2)}
                  </span>
                  {snapshot.lastShotTelemetry.timed === 'green' && (
                    <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                      ✨ GREEN TIMED
                    </span>
                  )}
                  {snapshot.lastShotTelemetry.timed === 'yellow' && (
                    <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                      LATE TIMED
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 4th Official Electronic LED Board (Added Time / Tactical Substitution + Armband Handover) */}
          {snapshot.fourthOfficialBoard && matchPhase === 'playing' && (
            <div className="mt-1 flex flex-col gap-1 rounded-xl border-2 border-slate-600 bg-black/95 px-3.5 py-2 shadow-[0_0_25px_rgba(0,0,0,0.9)]">
              <div className="flex items-center gap-3">
                {snapshot.fourthOfficialBoard.kind === 'added-time' ? (
                  <>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-300">
                      4TH OFFICIAL
                    </span>
                    <span className="font-mono text-xl font-black text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.9)]">
                      +{snapshot.fourthOfficialBoard.minutes} MIN
                    </span>
                    <span className="text-[11px] font-bold text-slate-200">추가시간 발표</span>
                  </>
                ) : (
                  <>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                      SUB · {snapshot.fourthOfficialBoard.teamName}
                    </span>
                    <span className="font-mono text-sm font-black text-rose-500 drop-shadow-[0_0_6px_rgba(244,63,94,0.85)]">
                      ▼ #{snapshot.fourthOfficialBoard.outNumber} {snapshot.fourthOfficialBoard.outName}
                    </span>
                    <span className="font-mono text-sm font-black text-emerald-400 drop-shadow-[0_0_6px_rgba(52,211,153,0.85)]">
                      ▲ #{snapshot.fourthOfficialBoard.inNumber} {snapshot.fourthOfficialBoard.inName}
                    </span>
                  </>
                )}
              </div>
              {snapshot.fourthOfficialBoard.armbandHandover && (
                <div className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-300">
                  {snapshot.fourthOfficialBoard.armbandHandover}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Top-Right Quick Controls + Player Career Rating */}
        <div className="pointer-events-auto flex items-center gap-2">
          {isPlayerCareer && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-400/40 bg-[#090e1a]/90 px-3 py-1.5 backdrop-blur">
              <span className="text-xs font-semibold text-amber-300">실시간 평점</span>
              <span className="font-mono text-lg font-black text-white">
                {(snapshot.playerCareerRating ?? 6.5).toFixed(1)}
              </span>
            </div>
          )}

          <button
            onClick={toggleVoice}
            title="한국어 실시간 중계 해설 음성 ON/OFF"
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-bold transition ${
              voiceOn
                ? 'border-sky-400/45 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                : 'border-white/15 bg-[#090e1a]/85 text-slate-400 hover:text-white'
            }`}
          >
            <span>🎙️ {voiceOn ? '중계 ON' : '중계 OFF'}</span>
          </button>

          <button
            onClick={toggleMute}
            title="효과음 음소거"
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#090e1a]/85 px-2.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-400" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
            )}
          </button>

          {canSubstitute && (
            <button
              onClick={handleOpenSubs}
              title="실시간 선수 교체 (최대 5명)"
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-2 text-xs font-black text-emerald-200 transition hover:bg-emerald-500/25"
            >
              <span>🔄 교체 ({subsRemaining}/5)</span>
            </button>
          )}

          <button
            onClick={requestSaveHighlight}
            title="최근 6초 3D 명장면 클립 저장 (P)"
            className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-2 text-xs font-black text-amber-200 transition hover:bg-amber-500/25"
          >
            <span>🎬 클립 (P)</span>
          </button>

          <button
            onClick={toggleCameraMode}
            title="시점 전환 (V / Tab)"
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#090e1a]/85 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <Camera className="h-3.5 w-3.5 text-emerald-400" />
            <span>시점 (V)</span>
          </button>

          <button
            onClick={toggleControlsHelp}
            title="조작법 안내 (? / /)"
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#090e1a]/85 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <HelpCircle className="h-3.5 w-3.5 text-sky-400" />
            <span>조작법 (?)</span>
          </button>

          <button
            onClick={() => setMatchPhase(matchPhase === 'paused' ? 'playing' : 'paused')}
            title="일시정지 (Esc)"
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#090e1a]/85 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
          >
            <Pause className="h-3.5 w-3.5 text-amber-400" />
            <span>일시정지</span>
          </button>
        </div>
      </div>

      {/* EA FC 27 Pre-Match Broadcast Matchday Lineup Intro Card (Auto-fades in 4.6s) */}
      {showMatchdayIntro && matchPhase === 'playing' && (
        <div className="pointer-events-auto fixed bottom-44 left-1/2 z-20 w-full max-w-2xl -translate-x-1/2 px-4">
          <div className="overflow-hidden rounded-2xl border border-emerald-400/45 bg-[#060c18]/92 shadow-[0_18px_50px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <div className="flex items-center justify-between bg-gradient-to-r from-emerald-500/25 via-sky-500/15 to-emerald-500/25 px-4 py-1.5 text-[10px] font-black tracking-[0.22em] uppercase text-emerald-300">
              <span>📺 FC 27 LIVE BROADCAST · {homeClub.stadium}</span>
              <button
                onClick={() => setShowMatchdayIntro(false)}
                className="rounded bg-white/10 px-2 py-0.5 text-[9px] text-white hover:bg-white/20"
              >
                닫기
              </button>
            </div>
            <div className="grid grid-cols-3 items-center px-5 py-3 text-center">
              <div>
                <div className="text-sm font-black text-white">{getClubName(homeClub, useRealNames)}</div>
                <div className="mt-0.5 font-mono text-[11px] font-bold text-emerald-300">
                  {matchConfig.homeFormation} · OVR {homeClub.rating}
                </div>
              </div>
              <div className="font-mono text-xl font-black text-amber-300">VS</div>
              <div>
                <div className="text-sm font-black text-white">{getClubName(awayClub, useRealNames)}</div>
                <div className="mt-0.5 font-mono text-[11px] font-bold text-sky-300">
                  {matchConfig.awayFormation} · OVR {awayClub.rating}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Korean Play-by-Play Broadcast Commentary Subtitle Pill */}
      {commentaryLine && matchPhase !== 'paused' && (
        <div className="pointer-events-none fixed bottom-28 left-1/2 z-20 max-w-2xl -translate-x-1/2 px-4">
          <div
            className={`flex items-center gap-2.5 rounded-full border px-4 py-1.5 text-xs font-bold shadow-2xl backdrop-blur-md ${
              commentaryLine.tone === 'drama'
                ? 'border-amber-400/70 bg-[#1a0c05]/92 text-amber-100'
                : commentaryLine.tone === 'hype'
                ? 'border-emerald-400/60 bg-[#051812]/92 text-emerald-100'
                : 'border-white/20 bg-[#070d1a]/90 text-slate-100'
            }`}
          >
            <span className="shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-black text-amber-300">
              🎙️ {commentaryLine.speaker}
            </span>
            <span className="truncate">{commentaryLine.text}</span>
          </div>
        </div>
      )}

      {/* Heavy Deliberate Red Card Dramatic Spotlight Overlay */}
      {redCardDrama?.active && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-rose-950/45 backdrop-blur-[2px]">
          <div className="animate-bounce flex flex-col items-center rounded-3xl border-2 border-rose-400 bg-[#1a0508]/95 px-10 py-6 text-center shadow-[0_0_80px_rgba(244,63,94,0.65)]">
            <div className="h-16 w-11 rounded-md border-2 border-white/40 bg-rose-600 shadow-[0_0_25px_#f43f5e]" />
            <div className="mt-3 text-xs font-black tracking-[0.25em] text-rose-300 uppercase">
              DIRECT RED CARD · 퇴장 명령
            </div>
            <div className="mt-1 text-2xl font-black text-white">
              {redCardDrama.playerName} 즉시 퇴장!
            </div>
            <div className="mt-1 text-xs font-bold text-rose-200/80">
              주심이 한 템포 멈춘 뒤 단호하게 레드카드를 들어 올렸습니다
            </div>
          </div>
        </div>
      )}

      {/* CENTER OVERLAYS: Broadcast Banner / Replay Badge / Referee Incident Panel */}
      <div className="flex flex-col items-center justify-center gap-3">
        {/* Wave 44: Live Online PvP Floating Broadcast Quick-Emote Bubble */}
        {isOnlinePvP && onlineRuntime.activeEmote && Date.now() <= onlineRuntime.activeEmote.expiresAt && (
          <div
            key={`${onlineRuntime.activeEmote.expiresAt}-${onlineTick}`}
            className="animate-bounce flex items-center gap-2.5 rounded-full border-2 border-sky-400/70 bg-[#071527]/95 px-5 py-2 text-sm font-black text-white shadow-[0_0_35px_rgba(56,189,248,0.45)] backdrop-blur-md"
          >
            <span className="text-xl">{onlineRuntime.activeEmote.emoji}</span>
            <span className="text-sky-300">{onlineRuntime.activeEmote.senderNickname}:</span>
            <span>{onlineRuntime.activeEmote.label}</span>
          </div>
        )}

        {bannerText && matchPhase !== 'halftime' && matchPhase !== 'fulltime' && matchPhase !== 'paused' && (
          <div className="fixed left-4 top-24 z-30 flex max-w-xs flex-col items-start rounded-2xl border-l-4 border-emerald-400 bg-[#060b14]/88 px-4 py-2.5 text-left shadow-[0_8px_32px_rgba(0,0,0,0.65)] backdrop-blur-md">
            <div className="bg-gradient-to-r from-emerald-300 via-white to-amber-300 bg-clip-text text-lg font-black tracking-wide text-transparent">
              {bannerText}
            </div>
            {bannerSubtext && (
              <div className="mt-0.5 text-[11px] font-bold leading-snug text-slate-200">{bannerSubtext}</div>
            )}
          </div>
        )}

        {/* INTERACTIVE SET PIECE / FREE KICK / PENALTY CONTROLS GUIDE (Left-Side Non-Blocking!) */}
        {matchPhase === 'set-piece' && setPieceTeam === userTeam && !isReferee && (
          <div className="fixed left-4 top-44 z-30 max-w-xs rounded-xl border border-emerald-400/50 bg-[#08121f]/90 px-3.5 py-2 text-[11px] font-bold leading-snug text-emerald-200 shadow-xl backdrop-blur">
            {setPiece === 'penalty'
              ? '👀 PK 심리전: 방향키(조준) → D(강슛) · Z+D(감아차기) · C+D(파워) · Q+D(파넨카)'
              : setPiece === 'kickoff'
              ? '⚽ KICK OFF: 방향키(동료 선택) → S / W / Space 패스로 시작!'
              : setPiece === 'freekick'
              ? '📐 직접 프리킥: 방향키(조준) → Z+D(감아차기) · C+D(파워) · S(패스)'
              : setPiece === 'throwin'
              ? '🙌 스로인: 방향키(조준) → F(페이크) · S(짧은) · A(롱 스로인)'
              : '🎯 세트피스: 방향키(조준) → S(패스) · A(크로스) · D(킥)'}
          </div>
        )}

        {/* INTERACTIVE CONTEXTUAL GOAL CELEBRATION BADGES (Center-Bottom) + FC ONLINE TOP-RIGHT CELEBRATION LIST */}
        {matchPhase === 'goal-celebration' && (
          <>
            <div className="pointer-events-auto flex max-w-4xl flex-col items-center gap-2">
              {/* Contextual Celebration Badges */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-black">
                <span className="rounded-full border border-white/20 bg-black/75 px-3 py-0.5 text-sky-300 backdrop-blur">
                  {celebrationContext?.stage === 'roam'
                    ? '🏃 자유 이동 중 — [숫자 + S] 또는 [S]로 세리머니 발동!'
                    : '📸 GROUND-LEVEL CLOSE-UP CAM'}
                </span>
                {celebrationContext?.isLateWinner && (
                  <span className="rounded-full border border-rose-400/60 bg-rose-500/25 px-3 py-0.5 text-rose-200">
                    🔥 극장골! 코너 플래그 질주 + 벤치 동료 합류
                  </span>
                )}
                {celebrationContext?.isFormerClub && (
                  <span className="rounded-full border border-slate-300/50 bg-slate-800/90 px-3 py-0.5 text-slate-200">
                    🙏 친정팀 상대 노 세리머니 (예우)
                  </span>
                )}
                {celebrationContext?.isHatTrick && (
                  <span className="rounded-full border border-amber-300/70 bg-amber-500/25 px-3 py-0.5 text-amber-200">
                    🎩 해트트릭! 3손가락 세리머니 · 경기 후 매치볼 수여!
                  </span>
                )}
                {celebrationContext?.varConfirmed && (
                  <span className="rounded-full border border-emerald-400/60 bg-emerald-500/25 px-3 py-0.5 text-emerald-200">
                    ✅ VAR 2단 골 확정 폭발!
                  </span>
                )}
                {celebrationContext?.assisterName && (
                  <span className="rounded-full border border-cyan-400/50 bg-cyan-500/20 px-3 py-0.5 text-cyan-200">
                    🅰️ 어시스트: {celebrationContext.assisterName} ([2 + S]로 포옹!)
                  </span>
                )}
                {(celebrationContext?.goalDistanceM !== undefined || celebrationContext?.shotSpeedKmh !== undefined) && (
                  <span className="rounded-full border border-amber-300/60 bg-amber-500/20 px-3 py-0.5 font-mono text-amber-200">
                    {celebrationContext.goalDistanceM !== undefined ? `📏 ${celebrationContext.goalDistanceM}m` : ''}
                    {celebrationContext.goalDistanceM !== undefined && celebrationContext.shotSpeedKmh !== undefined ? ' · ' : ''}
                    {celebrationContext.shotSpeedKmh !== undefined ? `⚡ ${celebrationContext.shotSpeedKmh} km/h` : ''}
                    {(celebrationContext.goalDistanceM ?? 0) >= 23 ? ' · 🚀 원더골!' : ''}
                  </span>
                )}
              </div>

              {celebrationContext?.varDisallowed ? (
                <div className="flex items-center gap-2.5 rounded-2xl border-2 border-rose-500 bg-rose-950/92 px-6 py-2.5 text-xs font-black text-rose-100 shadow-[0_0_40px_rgba(244,63,94,0.45)]">
                  <span className="text-lg">❌</span>
                  <div>
                    <div className="text-sm font-black text-rose-300">VAR 판독 결과: NO GOAL (득점 취소!)</div>
                    <div className="text-[11px] font-semibold text-rose-100/90">
                      {celebrationContext.varReason ?? '오프사이드 확인으로 득점이 무효 처리되었습니다.'}
                    </div>
                  </div>
                </div>
              ) : celebrationContext?.varPending ? (
                <div className="flex items-center gap-2 rounded-xl border-2 border-sky-400 bg-sky-950/90 px-5 py-2 text-xs font-black text-sky-200 shadow-2xl">
                  <span className="h-2.5 w-2.5 animate-ping rounded-full bg-sky-400" />
                  🖥️ VAR 오프사이드 정밀 판독 중... 잠시만 기다려주세요!
                </div>
              ) : null}
            </div>

            {/* FC Online Style Top-Right Celebration Command List (5s Countdown + [Number + S] / [S] Signature) */}
            {!celebrationContext?.varPending && !celebrationContext?.varDisallowed && (
              <div className="pointer-events-auto fixed right-4 top-20 z-30 w-64 rounded-2xl border border-amber-400/50 bg-[#070e1c]/92 p-3 text-white shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-md">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-black tracking-wide text-amber-300">
                    🎉 세리머니 커맨드
                  </span>
                  {celebrationContext?.stage === 'roam' ? (
                    <span className="rounded-md bg-rose-500/25 px-2 py-0.5 text-[11px] font-black text-rose-300">
                      ⏱ {(celebrationContext.roamTimeLeft ?? 5).toFixed(1)}초 후 스킵
                    </span>
                  ) : (
                    <span className="rounded-md bg-emerald-500/25 px-2 py-0.5 text-[10px] font-black text-emerald-300">
                      발동 중!
                    </span>
                  )}
                </div>

                {/* 5-second Auto-Skip Progress Bar */}
                {celebrationContext?.stage === 'roam' && (
                  <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-500 transition-all duration-100"
                      style={{
                        width: `${Math.max(0, Math.min(100, ((celebrationContext.roamTimeLeft ?? 5) / 5) * 100))}%`,
                      }}
                    />
                  </div>
                )}

                <div className="mb-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1.5 text-[10px] font-bold leading-snug text-emerald-200">
                  <div>• <span className="font-black text-white">방향키</span>: 세리머니 전 자유 이동</div>
                  <div>• <span className="font-black text-amber-300">[S]</span>: 시그니처 세리머니</div>
                  <div>• <span className="font-black text-sky-300">[숫자 + S]</span>: 아래 세리머니 발동</div>
                </div>

                {/* Signature Celebration Quick Button ([S]) */}
                <button
                  onClick={() => {
                    const sig = celebrationContext?.signatureId ?? 'siu';
                    useGameStore.getState().setCelebrationContext({
                      ...(celebrationContext ?? {}),
                      stage: 'performing',
                    });
                    setCelebration(sig);
                  }}
                  className="mb-1.5 flex w-full items-center justify-between rounded-lg border border-amber-400/60 bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-black text-amber-200 transition hover:bg-amber-400 hover:text-slate-950"
                >
                  <span>⭐ 시그니처 세리머니</span>
                  <kbd className="rounded bg-black/50 px-1.5 py-0.5 text-[10px] text-amber-300">S</kbd>
                </button>

                {/* Numbered Celebrations ([1~9, 0] + S) */}
                <div className="grid grid-cols-2 gap-1">
                  {CELEBRATION_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        useGameStore.getState().setCelebrationContext({
                          ...(celebrationContext ?? {}),
                          stage: 'performing',
                        });
                        setCelebration(c.id);
                      }}
                      className={`flex items-center justify-between rounded-lg px-2 py-1 text-left text-[10px] font-bold transition ${
                        celebrationContext?.stage === 'performing' && activeCelebration === c.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      <span className="truncate">
                        {c.icon} {c.label}
                      </span>
                      <span className="ml-1 shrink-0 rounded bg-black/40 px-1 font-mono text-[9px] text-amber-300">
                        {c.key}+S
                      </span>
                    </button>
                  ))}
                </div>

                {celebrationContext?.canShirtOff && !celebrationContext?.shirtOffTriggered && (
                  <button
                    onClick={() => {
                      useGameStore.getState().setCelebrationContext({
                        ...(celebrationContext ?? {}),
                        stage: 'performing',
                      });
                      setCelebration('shirt-off');
                    }}
                    className="mt-1.5 w-full animate-pulse rounded-lg border border-rose-400 bg-rose-600 px-2.5 py-1 text-[10px] font-black text-white shadow-lg hover:bg-rose-500"
                  >
                    [U] 👕 극장골 상의 탈의 (🟨 경고 각오!)
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {matchPhase === 'goal-replay' && stadiumFx.replayKind === 'offside' && (
          <div className="pointer-events-auto flex flex-col items-center gap-2 rounded-2xl border-2 border-sky-400/70 bg-[#061124]/92 px-5 py-3 text-white shadow-[0_0_35px_rgba(56,189,248,0.35)] backdrop-blur">
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-black tracking-wide">
              <span className="flex items-center gap-1.5 rounded-md bg-sky-500/25 px-2.5 py-0.5 text-sky-300">
                <span className="h-2 w-2 animate-ping rounded-full bg-sky-400" />
                🖥️ VAR SEMI-AUTOMATED OFFSIDE
              </span>
              <span className="text-white">
                {stadiumFx.varOffsidePlayerName || '공격수'}
              </span>
              <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-black text-white">
                +{stadiumFx.varOffsideCm}cm OFFSIDE
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold">
              <span className="flex items-center gap-1.5 text-sky-300">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-400" />
                최종 수비수 기준선
              </span>
              <span className="flex items-center gap-1.5 text-rose-300">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-rose-500" />
                공격수 신체 스침·돌출 라인
              </span>
              <button
                onClick={requestSkipReplay}
                className="rounded-lg bg-white/15 px-2.5 py-0.5 text-[10px] font-black text-white hover:bg-white/25"
              >
                [SPACE] 건너뛰기
              </button>
            </div>
          </div>
        )}

        {matchPhase === 'goal-replay' && stadiumFx.replayKind !== 'offside' && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-amber-400/50 bg-[#081020]/90 px-4 py-2 text-[11px] font-black text-white shadow-2xl backdrop-blur">
            <span className={stadiumFx.replayKind === 'save' ? 'text-emerald-300' : 'text-amber-300'}>
              {stadiumFx.replayKind === 'save' ? '🧤 SUPER SAVE REPLAY' : '🎬 SLOW-MO REPLAY'}
            </span>
            {(
              [
                [0.22, '1: 0.22x'],
                [0.45, '2: 0.45x'],
                [0.95, '3: 1.0x'],
              ] as const
            ).map(([spd, lbl]) => (
              <button
                key={spd}
                onClick={() => {
                  stadiumFx.replaySpeed = spd;
                }}
                className={`rounded-lg px-2 py-0.5 text-[10px] font-black ${
                  Math.abs(stadiumFx.replaySpeed - spd) < 0.08
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {lbl}
              </button>
            ))}
            {stadiumFx.replayKind === 'goal' && (
              <button
                onClick={() => {
                  const order: Array<typeof stadiumFx.replayCamOverride> = ['auto', 'trajectory', 'behind-gk', 'low-turf'];
                  stadiumFx.replayCamOverride =
                    order[(order.indexOf(stadiumFx.replayCamOverride) + 1) % order.length];
                }}
                className="rounded-lg bg-sky-500/25 px-2.5 py-0.5 text-[10px] font-black text-sky-200 hover:bg-sky-500/40"
              >
                [V] 🎥 앵글 전환
              </button>
            )}
            <button
              onClick={requestSkipReplay}
              className="rounded-lg bg-white/15 px-2.5 py-0.5 text-[10px] font-black text-white hover:bg-white/25"
            >
              [SPACE] 건너뛰기
            </button>
          </div>
        )}

        {snapshot.lastSkillCallout && matchPhase === 'playing' && (
          <div className="fixed left-4 top-44 z-30 max-w-xs rounded-xl border-l-4 border-amber-400 bg-[#090e1a]/88 px-3.5 py-2 text-[11px] font-black leading-snug tracking-wide text-amber-300 shadow-lg backdrop-blur">
            {snapshot.lastSkillCallout}
          </div>
        )}

        {replayActive && (
          <div
            className={`pointer-events-auto flex items-center gap-4 rounded-full border bg-[#090e1a]/90 px-5 py-2 shadow-xl backdrop-blur ${
              stadiumFx.replayKind === 'offside'
                ? 'border-sky-400/60'
                : stadiumFx.replayKind === 'save'
                ? 'border-emerald-400/60'
                : 'border-rose-500/50'
            }`}
          >
            <span
              className={`flex items-center gap-2 text-xs font-black tracking-widest ${
                stadiumFx.replayKind === 'offside'
                  ? 'text-sky-300'
                  : stadiumFx.replayKind === 'save'
                  ? 'text-emerald-300'
                  : 'text-rose-400'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 animate-pulse rounded-full ${
                  stadiumFx.replayKind === 'offside'
                    ? 'bg-sky-400'
                    : stadiumFx.replayKind === 'save'
                    ? 'bg-emerald-400'
                    : 'bg-rose-500'
                }`}
              />
              {stadiumFx.replayKind === 'offside'
                ? 'VAR OFFSIDE LINE CHECK'
                : stadiumFx.replayKind === 'save'
                ? 'SUPER SAVE REPLAY'
                : 'SLOW-MO REPLAY'}
            </span>
            <div className="h-1.5 w-36 overflow-hidden rounded-full bg-slate-700">
              <div
                className={`h-full transition-all ${
                  stadiumFx.replayKind === 'offside'
                    ? 'bg-sky-400'
                    : stadiumFx.replayKind === 'save'
                    ? 'bg-emerald-400'
                    : 'bg-rose-500'
                }`}
                style={{ width: `${Math.round(replayProgress * 100)}%` }}
              />
            </div>
            {stadiumFx.replayKind !== 'offside' && (
              <span className="font-mono text-[11px] font-black text-slate-300">
                {`${Math.min(0, -2.0 + replayProgress * 2.0).toFixed(1)}s`}
              </span>
            )}
            <button
              onClick={requestSkipReplay}
              className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white hover:bg-white/20"
            >
              <FastForward className="h-3.5 w-3.5" /> 스킵 (Space)
            </button>
          </div>
        )}

        {/* REFEREE MODE INTERACTIVE INCIDENT & SCORE PANEL */}
        {isReferee && matchPhase === 'playing' && (
          <div className="pointer-events-auto flex w-full max-w-2xl flex-col gap-2">
            {activeIncident && (
              <div className="rounded-xl border-2 border-amber-400 bg-[#120d05]/95 p-4 shadow-[0_0_40px_rgba(251,191,36,0.35)] backdrop-blur">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-amber-300">
                    <ShieldAlert className="h-5 w-5 animate-bounce" />
                    <span className="text-sm font-black uppercase tracking-wider">
                      실시간 판정 상황 발생!
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-300">
                    [Space] 휘슬 또는 아래 키 즉시 입력
                  </span>
                </div>
                <p className="mt-1.5 text-base font-bold text-white">{activeIncident.description}</p>
                {snapshot.refereeAppealText && (
                  <div className="mt-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-amber-200">
                    🗣️ 선수 어필: {snapshot.refereeAppealText}
                  </div>
                )}
                {varReview?.active && (
                  <div className="mt-2 rounded-xl border-2 border-sky-400/80 bg-[#041024]/95 p-3 text-xs shadow-[0_0_30px_rgba(56,189,248,0.35)]">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-black text-sky-300">
                        <span className="h-2 w-2 animate-ping rounded-full bg-sky-400" />
                        📺 VAR 온필드 사이드라인 모니터 확인 중...
                      </span>
                      <button
                        onClick={clearVarReview}
                        className="rounded bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:bg-white/20"
                      >
                        모니터 닫기
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg bg-black/50 p-2 font-mono text-[11px]">
                      <div>
                        <div className="text-[10px] text-slate-400">VAR실 교신 분석</div>
                        <div className="font-bold text-white">{varReview.description}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-slate-400">온필드 모니터 최종 권고</div>
                        <div className="text-sm font-black uppercase text-amber-300">
                          ▶ {varReview.recommendation.toUpperCase()}
                        </div>
                      </div>
                    </div>
                    {/* Semi-Automated VAR Offside / Box-Contact Broadcast Graphic */}
                    <div className="mt-2 overflow-hidden rounded-lg border border-sky-400/35 bg-[#0a2d1c] p-2">
                      <svg viewBox="0 0 260 56" className="h-14 w-full">
                        <rect x={2} y={2} width={256} height={52} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth={1} />
                        {/* Defender Blue Line vs Attacker Red Line */}
                        <line x1={148} y1={2} x2={148} y2={54} stroke="#38bdf8" strokeWidth={2} strokeDasharray="4 2" />
                        <line
                          x1={varReview.recommendation === 'offside' ? 162 : 142}
                          y1={2}
                          x2={varReview.recommendation === 'offside' ? 162 : 142}
                          y2={54}
                          stroke={varReview.recommendation === 'offside' ? '#f43f5e' : '#22c55e'}
                          strokeWidth={2}
                        />
                        <circle cx={148} cy={28} r={6} fill="#38bdf8" stroke="#fff" strokeWidth={1.2} />
                        <circle
                          cx={varReview.recommendation === 'offside' ? 162 : 142}
                          cy={28}
                          r={6}
                          fill={varReview.recommendation === 'offside' ? '#f43f5e' : '#22c55e'}
                          stroke="#fff"
                          strokeWidth={1.2}
                        />
                        <text x={10} y={16} fill="#bae6fd" fontSize="8" fontWeight="900">
                          SEMI-AUTOMATED VAR CHECK · 3D LINE CALIBRATED
                        </text>
                        <text x={10} y={46} fill="#fef08a" fontSize="8" fontWeight="900">
                          {varReview.recommendation === 'offside'
                            ? 'RED LINE +14cm AHEAD — OFFSIDE CONFIRMED'
                            : varReview.recommendation === 'penalty'
                            ? 'CONTACT INSIDE 18-YARD BOX — PENALTY RECOMMENDED'
                            : `VAR VERDICT: ${varReview.recommendation.toUpperCase()}`}
                        </text>
                      </svg>
                    </div>
                  </div>
                )}
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-7">
                  <button
                    onClick={() => resolveRefereeAction('warning')}
                    className="rounded-lg bg-slate-700 px-2 py-1.5 text-xs font-bold text-white hover:bg-slate-600"
                  >
                    [1] 구두 주의
                  </button>
                  <button
                    onClick={() => resolveRefereeAction('yellow')}
                    className="rounded-lg bg-amber-400 px-2 py-1.5 text-xs font-black text-slate-950 hover:bg-amber-300"
                  >
                    [2] 옐로카드
                  </button>
                  <button
                    onClick={() => resolveRefereeAction('red')}
                    className="rounded-lg bg-rose-600 px-2 py-1.5 text-xs font-black text-white hover:bg-rose-500"
                  >
                    [3] 레드카드
                  </button>
                  <button
                    onClick={() => resolveRefereeAction('advantage')}
                    className="rounded-lg bg-emerald-600 px-2 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    [4] 어드밴티지
                  </button>
                  <button
                    onClick={() => resolveRefereeAction('penalty')}
                    className="rounded-lg bg-purple-600 px-2 py-1.5 text-xs font-bold text-white hover:bg-purple-500"
                  >
                    [F] 페널티킥
                  </button>
                  <button
                    onClick={() => resolveRefereeAction('offside')}
                    className="rounded-lg bg-sky-600 px-2 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
                  >
                    [O] 오프사이드
                  </button>
                  <button
                    onClick={startVarReview}
                    className="rounded-lg border border-sky-300/60 bg-indigo-700 px-2 py-1.5 text-xs font-black text-white hover:bg-indigo-600"
                  >
                    [V] VAR 판독
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* BOTTOM BAR: Active Player / Referee Card (Left) + 22-Player Radar Minimap (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left Info Card */}
        {isReferee ? (
          <div className="w-80 rounded-xl border border-amber-400/30 bg-[#090e1a]/90 p-3 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                <Flag className="h-3.5 w-3.5" /> 주심(REFEREE) 리포트
              </span>
              <span className="font-mono text-xs text-slate-300">
                공 거리: {(snapshot.referee?.distanceToBall ?? 0).toFixed(1)}m ·{' '}
                <span className={snapshot.referee?.sightClear ? 'text-emerald-400 font-bold' : 'text-amber-300 font-bold'}>
                  {snapshot.referee?.sightClear ? '시야 양호' : '시야 조정'}
                </span>
              </span>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded bg-white/5 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">판정 정확도</div>
                <div className="font-mono text-base font-black text-emerald-400">{refAccuracy}%</div>
              </div>
              <div className="rounded bg-white/5 px-2.5 py-1.5">
                <div className="text-[10px] text-slate-400">위치 선정 점수</div>
                <div className="font-mono text-base font-black text-sky-400">{refPosPct}%</div>
              </div>
            </div>
            {/* Referee Protest & Crowd Booing Tension Meter */}
            {(() => {
              const protest = refereeScore.protestLevel ?? 8;
              return (
                <div className="mt-2">
                  <div className="mb-0.5 flex justify-between text-[10px] font-bold">
                    <span className={protest >= 65 ? 'text-rose-400' : 'text-slate-400'}>
                      선수·감독 항의 게이지 {protest >= 65 ? '🔥 야유 폭주!' : ''}
                    </span>
                    <span className="font-mono text-slate-200">{protest}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={
                        protest >= 65 ? 'h-full bg-rose-500' : protest >= 35 ? 'h-full bg-amber-400' : 'h-full bg-emerald-400'
                      }
                      style={{ width: `${protest}%` }}
                    />
                  </div>
                </div>
              );
            })()}
            <div
              className={`mt-2 rounded px-2 py-1 text-[11px] font-semibold ${refereeScore.lastFeedbackType === 'good'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : refereeScore.lastFeedbackType === 'bad'
                    ? 'bg-rose-500/20 text-rose-300'
                    : refereeScore.lastFeedbackType === 'warn'
                      ? 'bg-amber-500/20 text-amber-200'
                      : 'bg-slate-800 text-slate-300'
                }`}
            >
              {refereeScore.lastFeedback}
            </div>
          </div>
        ) : (
          <div className="w-80 rounded-xl border border-white/15 bg-[#090e1a]/92 p-3 shadow-xl backdrop-blur-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {snapshot.controlledPlayerData ? (
                  <PlayerPortrait
                    player={snapshot.controlledPlayerData}
                    club={userClub}
                    size="sm"
                  />
                ) : (
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-lg font-mono text-xs font-black text-white shadow"
                    style={{ backgroundColor: userClub.emblemColor }}
                  >
                    {snapshot.controlledPlayerNumber}
                  </span>
                )}
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-extrabold leading-tight text-white">
                      {snapshot.controlledPlayerName || getClubName(userClub, useRealNames)}
                    </span>
                    {snapshot.controlledRating !== undefined && (
                      <span
                        title="실시간 경기 평점"
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-black ${
                          snapshot.controlledRating >= 8.0
                            ? 'bg-amber-400/25 text-amber-300'
                            : snapshot.controlledRating >= 7.0
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        ★ {snapshot.controlledRating.toFixed(1)}
                      </span>
                    )}
                    {snapshot.controlledForm && (
                      <span
                        title="실시간 선수 컨디션 / 폼"
                        className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                          snapshot.controlledForm === 'peak'
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : snapshot.controlledForm === 'up'
                              ? 'bg-sky-500/25 text-sky-300'
                              : snapshot.controlledForm === 'normal'
                                ? 'bg-slate-600/40 text-slate-200'
                                : snapshot.controlledForm === 'tired'
                                  ? 'bg-amber-500/25 text-amber-300'
                                  : 'bg-rose-500/25 text-rose-300'
                        }`}
                      >
                        {snapshot.controlledForm === 'peak'
                          ? '▲ 최상'
                          : snapshot.controlledForm === 'up'
                            ? '↗ 상승'
                            : snapshot.controlledForm === 'normal'
                              ? '➡ 보통'
                              : snapshot.controlledForm === 'tired'
                                ? '↘ 피로'
                                : '▼ 탈진'}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {snapshot.possessionTeam === userTeam
                      ? 'C+D파워/어뢰 · W→D레이저 · R+D오버헤드 · Z+D감아차기'
                      : '수비 (S전환 · D태클/헤딩 · A슬라이드 · W키퍼)'}
                  </div>
                </div>
              </div>
            </div>

            {/* Active Player Signature Trait Badges */}
            {snapshot.controlledTraits && snapshot.controlledTraits.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {snapshot.controlledTraits.map((tid) => {
                  const meta = TRAIT_MAP[tid];
                  if (!meta) return null;
                  return (
                    <span
                      key={tid}
                      title={meta.shortDesc}
                      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-black ${meta.bgClass}`}
                    >
                      <span>{meta.icon}</span>
                      <span>{meta.name}</span>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Stamina Bar */}
            <div className="mt-2.5">
              <div className="mb-0.5 flex justify-between text-[10px] font-semibold text-slate-400">
                <span>체력 (STAMINA)</span>
                <span>{Math.round(snapshot.controlledStamina)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all ${snapshot.controlledStamina > 45
                      ? 'bg-emerald-400'
                      : snapshot.controlledStamina > 20
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                    }`}
                  style={{ width: `${Math.round(snapshot.controlledStamina)}%` }}
                />
              </div>
            </div>

            {/* Shot / Pass Power Gauge */}
            <div className="mt-2">
              <div className="mb-0.5 flex justify-between text-[10px] font-semibold">
                <span className="text-sky-300">
                  {snapshot.powerAction !== 'none'
                    ? actionLabels[snapshot.powerAction] ?? 'POWER'
                    : '파워 게이지'}
                </span>
                <span className="font-mono text-slate-300">
                  {Math.round(snapshot.powerCharge * 100)}%
                </span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                {/* EA FC Green Timed Finishing Sweet-Spot Zone (56%..84%) */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-10 border-x border-emerald-300/90 bg-emerald-400/20"
                  style={{ left: '56%', width: '28%' }}
                  title="Green Timed Finishing Sweet Spot!"
                />
                <div
                  className={`h-full transition-all ${snapshot.powerAction === 'power-shot'
                      ? 'bg-orange-500'
                      : snapshot.powerAction === 'finesse'
                        ? 'bg-sky-400'
                        : snapshot.powerAction === 'chip-shot'
                          ? 'bg-purple-400'
                          : snapshot.powerAction === 'low-driven'
                            ? 'bg-cyan-400'
                            : snapshot.powerCharge > 0.85
                              ? 'bg-rose-500'
                              : snapshot.powerCharge >= 0.56
                                ? 'bg-emerald-400'
                                : 'bg-sky-400'
                    }`}
                  style={{ width: `${Math.round(snapshot.powerCharge * 100)}%` }}
                />
              </div>
            </div>
            {/* Online PvP Quick-Emote Bar ([F1-F4] or Click!) */}
            {isOnlinePvP && matchPhase !== 'paused' && (
              <div className="pointer-events-auto mt-2 flex items-center gap-1">
                {ONLINE_QUICK_EMOTES.map((em) => (
                  <button
                    key={em.key}
                    onClick={() => multiplayerClient.sendQuickEmote(em.emoji, em.label)}
                    title={`[${em.key}] ${em.label}`}
                    className="flex items-center gap-1 rounded-lg border border-sky-400/35 bg-[#071324]/90 px-2 py-1 text-[10px] font-black text-sky-100 transition hover:scale-105 hover:bg-sky-500/30"
                  >
                    <span>{em.emoji}</span>
                    <span className="hidden sm:inline">{em.label}</span>
                    <span className="font-mono text-[8px] text-sky-300/80">{em.key}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Contextual Set-Piece Action Guide Bar (Free Kick / Corner / Throw-in / Goal Kick) */}
        {matchPhase === 'set-piece' &&
          setPiece !== 'penalty' &&
          setPiece !== 'none' &&
          setPieceTeam === userTeam &&
          !isReferee && (
            <div className="pointer-events-none mx-auto mb-2 rounded-2xl border border-emerald-400/50 bg-[#081220]/90 px-4 py-2 text-center text-[11px] font-bold text-slate-200 shadow-2xl backdrop-blur">
              {setPiece === 'kickoff' && (
                <span>
                  ⚽ <strong className="text-emerald-300">킥오프 패스 대기:</strong> 방향키로 패스 대상 선택 →{' '}
                  <strong className="text-white">S / W / Space</strong> 첫 패스 연결 시 휘슬과 함께 경기 시작!
                </span>
              )}
              {setPiece === 'freekick' && (
                <span>
                  📐 <strong className="text-emerald-300">프리킥:</strong> 방향키 조준 →{' '}
                  <strong className="text-white">D</strong> 일반 ·{' '}
                  <strong className="text-sky-300">Z+D</strong> 감아차기 ·{' '}
                  <strong className="text-rose-300">C+D</strong> 파워 ·{' '}
                  <strong className="text-amber-300">S</strong> 짧은 패스
                </span>
              )}
              {setPiece === 'corner' && (
                <span>
                  🚩 <strong className="text-emerald-300">코너킥 작전:</strong>{' '}
                  <strong className="text-sky-300">1</strong> 니어포스트 ·{' '}
                  <strong className="text-sky-300">2</strong> 파포스트 ·{' '}
                  <strong className="text-sky-300">3</strong> 숏코너 →{' '}
                  <strong className="text-amber-300">A</strong> 크로스 / <strong className="text-white">S</strong> 짧은 패스
                </span>
              )}
              {setPiece === 'throwin' && (
                <span>
                  🤾 <strong className="text-emerald-300">스로인:</strong> 방향키 조준 →{' '}
                  <strong className="text-amber-300">F</strong> 스로인 페이크 ·{' '}
                  <strong className="text-white">S / A</strong> 던지기
                </span>
              )}
              {setPiece === 'goalkick' && (
                <span>
                  🧤 <strong className="text-emerald-300">골킥:</strong> 방향키 조준 →{' '}
                  <strong className="text-white">S</strong> 짧은 빌드업 ·{' '}
                  <strong className="text-amber-300">A / D</strong> 롱 킥
                </span>
              )}
            </div>
          )}

        {/* In-Match Penalty Kick Live Corner Aim & Mind-Game HUD Bar */}
        {matchPhase === 'set-piece' &&
          setPiece === 'penalty' &&
          setPieceTeam === userTeam &&
          !isReferee && (
            <div className="pointer-events-none mx-auto mb-2 w-80 rounded-2xl border-2 border-amber-400/70 bg-[#081022]/92 px-4 py-2.5 text-center shadow-2xl backdrop-blur">
              <div className="text-[10px] font-black tracking-[0.22em] uppercase text-amber-300">
                🎯 PENALTY KICK AIMING · 방향키 코너 조준
              </div>
              <div className="relative mt-2 h-2.5 w-full rounded-full bg-slate-800">
                <div className="absolute inset-y-0 left-1/2 w-0.5 bg-white/30" />
                <div
                  className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-emerald-400 shadow-[0_0_10px_#34d399]"
                  style={{ left: `${Math.round(50 + stadiumFx.pkAimNorm * 44)}%` }}
                />
              </div>
              <div className="mt-1.5 flex justify-between text-[9px] font-bold text-slate-300">
                <span>◀ 좌측 코너</span>
                <span className="text-emerald-300">D 슛 · Z+D 감아 · C+D 파워 · Q+D 파넨카</span>
                <span>우측 코너 ▶</span>
              </div>
            </div>
          )}

        {/* EA FC Broadcast Lower-Third GOAL SCORER CARD during Celebration & Replay */}
        {(matchPhase === 'goal-celebration' || matchPhase === 'goal-replay') && lastGoal && (
          <div className="pointer-events-none mx-auto mb-1 flex items-center gap-3.5 overflow-hidden rounded-2xl border border-white/20 bg-[#060c18]/92 px-5 py-2.5 shadow-[0_12px_40px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <span
              className="h-10 w-2 rounded-full"
              style={{
                backgroundColor:
                  lastGoal.team === 'home' ? homeClub.emblemColor : awayClub.emblemColor,
              }}
            />
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[10px] font-black tracking-widest uppercase text-emerald-400">
                <span>⚽ GOAL SCORER · {lastGoal.minute}&apos;</span>
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] text-emerald-200">
                  📡 GOAL-LINE TECH OK
                </span>
                {lastGoal.distanceM !== undefined && (
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-sky-200">
                    📏 {lastGoal.distanceM}m
                  </span>
                )}
                {lastGoal.shotSpeedKmh && (
                  <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-amber-300">
                    🚀 {lastGoal.shotSpeedKmh} km/h
                  </span>
                )}
                {(lastGoal.distanceM ?? 0) >= 23 && (
                  <span className="rounded bg-gradient-to-r from-amber-400 to-rose-500 px-1.5 py-0.5 text-[9px] font-black text-slate-950">
                    🔥 LONG-RANGE WONDERGOAL
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-lg font-black text-amber-300">
                  #{lastGoal.scorerNumber}
                </span>
                <span className="text-lg font-black text-white">{lastGoal.scorerName}</span>
                {lastGoal.assisterName && (
                  <span className="text-xs font-semibold text-slate-300">
                    (도움: {lastGoal.assisterName})
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Bottom-Right Column: LED 4th-Official Sub Board + Smart Quick-Sub + Opponent Nameplate + Radar */}
        <div className="flex flex-col items-end gap-2">
          {/* Animated 4th-Official Electronic LED Substitution Board */}
          {ledSubBoard && (
            <div className="flex items-center gap-3 rounded-xl border-2 border-slate-600 bg-[#05080f]/95 px-4 py-2 shadow-[0_0_25px_rgba(16,185,129,0.35)] backdrop-blur-md">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-lg font-black text-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.85)]">
                  {String(ledSubBoard.outNum).padStart(2, '0')}
                </span>
                <div className="text-[10px] leading-tight">
                  <div className="font-black text-rose-400">▼ OUT</div>
                  <div className="font-bold text-slate-300">{ledSubBoard.outName}</div>
                </div>
              </div>
              <span className="text-sm font-black text-slate-500">⇄</span>
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-lg font-black text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.9)]">
                  {String(ledSubBoard.inNum).padStart(2, '0')}
                </span>
                <div className="text-[10px] leading-tight">
                  <div className="font-black text-emerald-400">▲ IN ({ledSubBoard.inPos})</div>
                  <div className="font-bold text-white">{ledSubBoard.inName}</div>
                </div>
              </div>
            </div>
          )}

          {/* EA FC 27 Smart 1-Click Quick-Sub Card (triggers automatically when a starter is fatigued!) */}
          {matchPhase === 'playing' && quickSubSuggestion && !ledSubBoard && (
            <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-emerald-400/45 bg-[#091220]/95 px-3 py-2 shadow-2xl backdrop-blur-md">
              <div className="text-[11px]">
                <div className="flex items-center gap-1.5 font-black text-emerald-300">
                  <span>⚡ 빠른 교체 추천</span>
                  <span className="rounded bg-rose-500/25 px-1 text-[9px] text-rose-200">
                    체력 {Math.round(quickSubSuggestion.out.stamina)}%
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-slate-200">
                  <span className="text-rose-300">#{quickSubSuggestion.out.number} {quickSubSuggestion.out.name}</span>
                  <span className="text-slate-500">→</span>
                  <span className="font-bold text-emerald-300">
                    #{quickSubSuggestion.inPlayer.number} {getPlayerName(quickSubSuggestion.inPlayer, useRealNames)}
                  </span>
                </div>
              </div>
              <button
                onClick={() =>
                  triggerSubWithLedBoard(
                    quickSubSuggestion.out.runtimeId,
                    quickSubSuggestion.out.number,
                    quickSubSuggestion.out.name,
                    quickSubSuggestion.inPlayer
                  )
                }
                className="rounded-lg bg-emerald-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition hover:bg-emerald-300"
              >
                교체
              </button>
              <button
                onClick={() => setDismissedQuickSubId(quickSubSuggestion.out.runtimeId)}
                className="rounded-lg bg-white/10 px-1.5 py-1 text-[11px] font-bold text-slate-400 hover:text-white"
                title="닫기"
              >
                ×
              </button>
            </div>
          )}

          {!isReferee && snapshot.opponentCarrier && matchPhase === 'playing' && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-[#090e1a]/90 px-3 py-1.5 shadow-xl backdrop-blur-md">
              <div className="text-right">
                <div className="flex items-center justify-end gap-1.5">
                  <span className="rounded bg-rose-500/25 px-1 py-0.5 font-mono text-[10px] font-black text-rose-300">
                    OVR {snapshot.opponentCarrier.overall}
                  </span>
                  <span className="text-xs font-black text-white">
                    {snapshot.opponentCarrier.name}
                  </span>
                </div>
                <div className="mt-1 h-1 w-28 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-rose-400"
                    style={{ width: `${Math.round(snapshot.opponentCarrier.stamina)}%` }}
                  />
                </div>
              </div>
              <PlayerPortrait
                player={snapshot.opponentCarrier.playerData}
                club={userTeam === 'home' ? awayClub : homeClub}
                size="sm"
              />
            </div>
          )}

          {/* Bottom-Right 22-Player Live Radar / Minimap (pulses crimson on Team Press, sky on Offside Trap!) */}
          <div
            className={`rounded-xl border p-2 shadow-2xl backdrop-blur-md transition ${
              stadiumFx.teamPressTimer > 0
                ? 'border-rose-400/80 bg-[#1a0a12]/90 shadow-[0_0_20px_rgba(244,63,94,0.35)]'
                : stadiumFx.offsideTrapTimer > 0
                ? 'border-sky-400/80 bg-[#081526]/90 shadow-[0_0_20px_rgba(56,189,248,0.35)]'
                : 'border-white/15 bg-[#090e1a]/88'
            }`}
          >
          <svg width="214" height="138" viewBox="0 0 214 138" className="rounded-lg bg-[#1d5e26]">
            {/* Live Offside Line Dashed Tactical Marker */}
            {stadiumFx.offsideLineVisible && (
              <line
                x1={4 + ((stadiumFx.offsideLineX + HALF_LENGTH) / (HALF_LENGTH * 2)) * 206}
                y1={4}
                x2={4 + ((stadiumFx.offsideLineX + HALF_LENGTH) / (HALF_LENGTH * 2)) * 206}
                y2={134}
                stroke="#38bdf8"
                strokeWidth="1.4"
                strokeDasharray="3 2"
              />
            )}
            {/* Pitch markings */}
            <rect
              x="4"
              y="4"
              width="206"
              height="130"
              fill="none"
              stroke="rgba(255,255,255,0.55)"
              strokeWidth="1.2"
            />
            <line
              x1="107"
              y1="4"
              x2="107"
              y2="134"
              stroke="rgba(255,255,255,0.5)"
              strokeWidth="1"
            />
            <circle
              cx="107"
              cy="69"
              r="18"
              fill="none"
              stroke="rgba(255,255,255,0.5)"
              strokeWidth="1"
            />
            <rect
              x="4"
              y="32"
              width="32"
              height="74"
              fill="none"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="1"
            />
            <rect
              x="178"
              y="32"
              width="32"
              height="74"
              fill="none"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="1"
            />

            {/* Tactical Pressure & Advancing Line Feedback */}
            {!isReferee && (() => {
              const attackRight = userTeam === 'home';
              const pressX =
                userTactic === 1
                  ? attackRight ? 156 : 58
                  : userTactic === 3
                    ? attackRight ? 124 : 90
                    : userTactic === 4
                      ? attackRight ? 68 : 146
                      : 107;
              const lineColor =
                userTactic === 1
                  ? '#f43f5e'
                  : userTactic === 4
                    ? '#38bdf8'
                    : userTactic === 3
                      ? '#f59e0b'
                      : '#34d399';
              return (
                <g opacity="0.65">
                  <line
                    x1={pressX}
                    y1="6"
                    x2={pressX}
                    y2="132"
                    stroke={lineColor}
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                  />
                  {userTactic === 1 && (
                    <text
                      x={attackRight ? pressX + 4 : pressX - 24}
                      y="18"
                      fill="#fb7185"
                      fontSize="9"
                      fontWeight="bold"
                    >
                      {attackRight ? '▶▶' : '◀◀'}
                    </text>
                  )}
                  {userTactic === 4 && (
                    <text
                      x={attackRight ? pressX - 24 : pressX + 4}
                      y="18"
                      fill="#7dd3fc"
                      fontSize="9"
                      fontWeight="bold"
                    >
                      {attackRight ? '◀◀' : '▶▶'}
                    </text>
                  )}
                </g>
              );
            })()}

            {/* Subtle Offside Line (Away defense line) */}
            <line
              x1={4 + ((snapshot.offsideLineAway + HALF_LENGTH) / (HALF_LENGTH * 2)) * 206}
              y1="4"
              x2={4 + ((snapshot.offsideLineAway + HALF_LENGTH) / (HALF_LENGTH * 2)) * 206}
              y2="134"
              stroke="rgba(250,204,21,0.35)"
              strokeDasharray="3 3"
              strokeWidth="1"
            />

            {/* 22 Players */}
            {snapshot.players.map((pl) => {
              if (pl.sentOff) return null;
              const cx = 4 + ((pl.x + HALF_LENGTH) / (HALF_LENGTH * 2)) * 206;
              const cy = 4 + ((pl.z + HALF_WIDTH) / (HALF_WIDTH * 2)) * 130;
              return (
                <g key={pl.id}>
                  {pl.isControlled && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="6.2"
                      fill="none"
                      stroke="#00e5a0"
                      strokeWidth="1.6"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r="3.4"
                    fill={pl.team === 'home' ? homeClub.emblemColor : awayClub.emblemColor}
                    stroke="#ffffff"
                    strokeWidth="0.9"
                  />
                </g>
              );
            })}

            {/* Referee Dot */}
            {snapshot.referee && (
              <circle
                cx={4 + ((snapshot.referee.x + HALF_LENGTH) / (HALF_LENGTH * 2)) * 206}
                cy={4 + ((snapshot.referee.z + HALF_WIDTH) / (HALF_WIDTH * 2)) * 130}
                r="4.2"
                fill="#facc15"
                stroke="#111827"
                strokeWidth="1.2"
              />
            )}

            {/* Soccer Ball */}
            <circle
              cx={4 + ((snapshot.ballX + HALF_LENGTH) / (HALF_LENGTH * 2)) * 206}
              cy={4 + ((snapshot.ballZ + HALF_WIDTH) / (HALF_WIDTH * 2)) * 130}
              r="3"
              fill="#ffffff"
              stroke="#0f172a"
              strokeWidth="1"
            />
          </svg>
          {/* Bottom-Right Radar close wrapper */}
          </div>
        </div>
      </div>

      {/* CONTROLS HELP MODAL (?) */}
      {showControlsHelp && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-[#0c1322] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-xl font-black text-white">키보드 조작법 (피파 / FC 온라인 스타일)</h2>
              <button
                onClick={toggleControlsHelp}
                className="rounded-lg bg-white/10 px-3 py-1 text-xs font-bold hover:bg-white/20"
              >
                닫기 (?)
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
              {[
                ['방향키 (↑↓←→)', '선수 이동 / 세트피스 조준'],
                ['S / Q + S', '짧은 패스 / 2대1 원투패스 (수비: 커서 전환)'],
                ['W / Q + W', '스루패스 / 로빙 스루패스 (수비: 키퍼 전진)'],
                ['A / Space (수비)', '로빙·크로스 / 수비 시 실제 3D 슬라이딩 태클!'],
                ['D', '일반 슈팅 / 수비: 스탠딩 태클'],
                ['Z (홀드)', '애자일 정밀 드리블 (좁은 공간 고속 방향전환)'],
                ['Z + D', '감아차기 (Finesse 마그누스 커브)'],
                ['C + D (Shift+D)', '초강력 직선 파워슛 (어뢰슛 특성 시 어뢰탄 발사!)'],
                ['공중볼 + D / S / A', '3D 점프 헤딩 · 다이빙 헤더(크로스) / 헤딩 패스 / 클리어링'],
                ['R → D (공중 C+D)', '볼 띄우기 후 3D 오버헤드 바이시클 킥 (아크로바틱!)'],
                ['Q + D / X + D', '칩슛 (로빙 슛) / 땅볼 강슛'],
                ['F (정면/측면/후진)', '실제 3D 개인기: 볼 롤 / 스텝오버 컷인 / 360° 마르세유 턴'],
                ['Z+F / Q+F / Shift', '엘라스티코 / 레인보우 플릭(머리 넘기기) / 힐 투 힐 플릭'],
                ['B / C (홀드)', '등지기 볼 실드 (피지컬·무게중심으로 수비수 차단!)'],
                ['게이지 중 Space / F', '슈퍼 캔슬 (동작 취소) / 90° 페이크 슛 컷 (Fake Shot Chop)'],
                ['D (게이지 56~84%)', '✨ GREEN TIMED FINISH (초록 타이밍 초고속 정밀 슛!)'],
                ['G / H (실시간)', '🔥 팀 전방 압박 (10초) / 🚩 오프사이드 트랩 발동!'],
                ['T', 'FC 트레이너 3D 화살표 · 3D 오프사이드 라인 · 세트피스 궤적'],
                ['프리킥 / 코너킥', '3D 궤적 미리보기 · 코너킥 1(니어)/2(파)/3(숏) · Z+D/C+D/Q+D'],
                ['킥오프 패스 시작', '방향키(동료 조준) → S / W / Space 첫 패스 연결 시 경기 시작!'],
                ['득점 후 1 ~ 0 / U', '10종 세리머니 + 극장골 상의탈의(U)'],
                ['리플레이 (1~3 / V)', '1: 0.22x · 2: 0.45x · 3: 1.0x 속도 조절 · V: 앵글 전환'],
                ['온라인 PvP 감정표현', 'F1(👏나이스) · F2(🔥미쳤다) · F3(😅아깝다) · F4(🤝GG)'],
                ['게임패드 (Xbox/PS5)', '좌스틱·A/X(패스)·B/O(슛)·X/□(크로스)·Y/△(스루)·RT(질주)'],
                ['E (홀드)', '전력 질주 (스프린트)'],
                ['1 ~ 4', '실시간 전술 (전원공격/밸런스/역습/전원수비)'],
                ['V / Tab', '5종 방송 카메라 순환 (Tele/Co-Op/Dynamic/Pro/End-to-End)'],
                ['ESC → 포토 모드', '3D 자유 회전 카메라 & 고화질 PNG 스크린샷 저장'],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2"
                >
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono font-bold text-emerald-300">
                    {k}
                  </span>
                  <span className="text-right text-slate-200">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE / HALFTIME / FULLTIME MODAL */}
      {/* ONLINE PVP DISCONNECT / RECONNECT GRACE & ABORT OVERLAY */}
      {isOnlinePvP && (onlineRuntime.opponentDisconnected || onlineRuntime.abortReason) && (
        <div className="pointer-events-auto absolute inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-sky-400/40 bg-[#0b1324] p-6 text-center shadow-2xl">
            {onlineRuntime.abortReason ? (
              <>
                <div className="text-3xl">{onlineRuntime.forfeitWin ? '🏆' : '📡'}</div>
                <h2 className="mt-2 text-xl font-black text-white">
                  {onlineRuntime.forfeitWin ? '상대 연결 끊김 — 부전승!' : '온라인 경기 종료'}
                </h2>
                <p className="mt-2 text-xs text-slate-300">{onlineRuntime.abortReason}</p>
                <button
                  onClick={exitToHub}
                  className="mt-5 w-full rounded-xl bg-emerald-400 py-3 text-xs font-black text-slate-950 hover:bg-emerald-300"
                >
                  🌐 온라인 멀티플레이 로비로 돌아가기
                </button>
              </>
            ) : (
              <>
                <div className="text-3xl animate-pulse">📡</div>
                <h2 className="mt-2 text-lg font-black text-amber-300">상대방 연결 일시 끊김</h2>
                <p className="mt-2 text-xs text-slate-300">
                  {onlineRuntime.opponentNickname}님의 자동 재접속을 기다리는 중입니다...
                </p>
                <div className="mt-4 font-mono text-4xl font-black text-white">
                  {onlineRuntime.reconnectCountdown}s
                </div>
                <button
                  onClick={exitToHub}
                  className="mt-5 w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-bold text-slate-300 hover:bg-white/10"
                >
                  대기 취소하고 로비로 나가기
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {(matchPhase === 'paused' || matchPhase === 'halftime' || matchPhase === 'fulltime') && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/15 bg-[#0b1220] p-6 shadow-2xl">
            <div className="text-center">
              <div className="text-xs font-black uppercase tracking-widest text-emerald-400">
                {matchPhase === 'paused'
                  ? 'MATCH PAUSED'
                  : matchPhase === 'halftime'
                    ? 'HALF TIME'
                    : 'FULL TIME'}
              </div>
              <div className="mt-2 flex items-center justify-center gap-6">
                <div className="text-right">
                  <div className="text-lg font-black text-white">
                    {getClubName(homeClub, useRealNames)}
                  </div>
                  <div className="text-xs text-slate-400">HOME</div>
                </div>
                <div className="rounded-xl bg-white/10 px-5 py-2 font-mono text-4xl font-black text-white">
                  {homeScore} : {awayScore}
                </div>
                <div className="text-left">
                  <div className="text-lg font-black text-white">
                    {getClubName(awayClub, useRealNames)}
                  </div>
                  <div className="text-xs text-slate-400">AWAY</div>
                </div>
              </div>
            </div>

            {/* Goal scorers */}
            {goals.length > 0 && (
              <div className="mt-4 rounded-xl bg-white/5 p-3 text-xs">
                <div className="mb-1.5 font-bold text-slate-400">득점 기록</div>
                <div className="flex flex-wrap gap-2">
                  {goals.map((g) => (
                    <span
                      key={g.id}
                      className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-200"
                    >
                      ⚽ {g.scorerName} ({g.minute}&apos;)
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Match Storytelling Summary Tags & One-Line Media Headline (Full Time) */}
            {matchPhase === 'fulltime' && (() => {
              const tags: string[] = [];
              const lateGoal = goals.find((g) => g.minute >= 85);
              if (lateGoal) tags.push(`🔥 후반 ${lateGoal.minute}분 극장골`);

              const scorerCounts = new Map<string, number>();
              goals.forEach((g) => scorerCounts.set(g.scorerName, (scorerCounts.get(g.scorerName) ?? 0) + 1));
              scorerCounts.forEach((cnt, name) => {
                if (cnt >= 3) tags.push(`🎩 ${name} 해트트릭`);
                else if (cnt === 2) tags.push(`⚡ ${name} 멀티골`);
              });

              if (homeScore > 0 && awayScore === 0) tags.push(`🧤 ${homeClub.shortName} 클린시트`);
              else if (awayScore > 0 && homeScore === 0) tags.push(`🧤 ${awayClub.shortName} 클린시트`);

              const totalWoodwork = (stats.homeWoodworkHits ?? 0) + (stats.awayWoodworkHits ?? 0);
              if (totalWoodwork > 0) tags.push(`💥 골대 강타 ${totalWoodwork}회`);
              if (matchConfig.weather === 'rain') tags.push('🌧️ 치열한 수중전');
              if (homeScore + awayScore >= 5) tags.push('🎢 골 잔치 난타전');
              if (stats.homeRedCards + stats.awayRedCards > 0) tags.push('🟥 퇴장 혈투');
              if (snapshot.giantKillingTeam) tags.push(`⚡ ${snapshot.giantKillingTeam} 자이언트 킬링!`);
              if (tags.length === 0) tags.push('⚽ 치열한 전술 공방전');

              const winnerClub =
                homeScore > awayScore ? homeClub : awayScore > homeScore ? awayClub : null;
              const hatTrickHeroes = Array.from(scorerCounts.entries())
                .filter(([, cnt]) => cnt >= 3)
                .map(([name, cnt]) => ({ name, cnt }));
              const headline = lateGoal
                ? `후반 ${lateGoal.minute}분 ${lateGoal.scorerName}의 극적인 한 방이 경기장을 뒤흔들었습니다!`
                : winnerClub
                  ? `${getClubName(winnerClub, useRealNames)}가 탄탄한 경기력으로 승리를 거머쥐었습니다.`
                  : `양 팀 모두 물러서지 않은 팽팽한 명승부 끝에 승점을 나눠 가졌습니다.`;

              return (
                <div className="mt-4 space-y-2.5">
                  <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/25 p-3">
                    <div className="flex flex-wrap gap-1.5">
                      {tags.slice(0, 5).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-black text-amber-200"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 text-xs font-semibold text-slate-200">📰 &ldquo;{headline}&rdquo;</p>
                  </div>

                  {/* Hat-Trick Official Match Ball Presentation */}
                  {hatTrickHeroes.map((hero) => (
                    <div
                      key={hero.name}
                      className="flex items-center justify-between rounded-xl border border-amber-300/60 bg-gradient-to-r from-amber-500/20 via-yellow-400/15 to-amber-500/20 px-4 py-2.5 shadow-lg"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">⚽</span>
                        <div>
                          <div className="text-[10px] font-black tracking-widest uppercase text-amber-300">
                            HAT-TRICK MATCH BALL AWARDED
                          </div>
                          <div className="text-xs font-black text-white">
                            🎩 {hero.name} ({hero.cnt}골) — 경기 종료 후 공식 매치볼을 챙겨갑니다!
                          </div>
                        </div>
                      </div>
                      <span className="rounded-lg bg-amber-400 px-2.5 py-1 text-[10px] font-black text-slate-950">
                        MATCH BALL
                      </span>
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* Full-Time EA FC Match Performance Grade & BP Coin Reward Breakdown */}
            {matchPhase === 'fulltime' && !isReferee && (() => {
              const myG = userTeam === 'home' ? homeScore : awayScore;
              const oppG = userTeam === 'home' ? awayScore : homeScore;
              const myShots = userTeam === 'home' ? stats.homeShotsOnTarget : stats.awayShotsOnTarget;
              const myTackles = userTeam === 'home' ? stats.homeTackles : stats.awayTackles;
              const myPasses = userTeam === 'home' ? stats.homePasses : stats.awayPasses;
              const pts = (myG - oppG) * 20 + myG * 10 + myShots * 4 + myTackles * 3 + Math.min(20, myPasses);
              const grade =
                myG > oppG && pts >= 65
                  ? 'S+'
                  : myG > oppG && pts >= 40
                  ? 'S'
                  : myG >= oppG && pts >= 22
                  ? 'A'
                  : pts >= 10
                  ? 'B'
                  : 'C';
              const bpEarned = myG > oppG ? 35000 : myG === oppG ? 25000 : 18000;
              return (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/35 bg-gradient-to-r from-emerald-950/50 via-[#0d1829] to-amber-950/40 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl font-mono text-2xl font-black shadow-lg ${
                        grade.startsWith('S')
                          ? 'bg-gradient-to-br from-amber-300 to-yellow-500 text-slate-950'
                          : grade === 'A'
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-sky-500 text-slate-950'
                      }`}
                    >
                      {grade}
                    </div>
                    <div>
                      <div className="text-[10px] font-black tracking-widest uppercase text-emerald-300">
                        MATCH PERFORMANCE GRADE
                      </div>
                      <div className="text-sm font-black text-white">
                        {myG > oppG ? '🏆 멋진 승리!' : myG === oppG ? '🤝 치열한 무승부' : '💪 다음 경기 설욕전!'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold text-amber-300">경기 보상 지급 완료</div>
                    <div className="font-mono text-lg font-black text-amber-200">
                      +{bpEarned.toLocaleString()} BP
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Full-Time 🏆 MAN OF THE MATCH (EA FC Gold Foil Player Card!) */}
            {matchPhase === 'fulltime' && snapshot.motmLeader && (
              <div className="mt-4 flex flex-col items-center justify-between gap-4 rounded-2xl border border-amber-300/60 bg-gradient-to-r from-amber-500/20 via-yellow-400/10 to-amber-600/20 p-4 sm:flex-row">
                <FCPlayerCard
                  player={snapshot.motmLeader.playerData}
                  club={snapshot.motmLeader.team === 'home' ? homeClub : awayClub}
                  useRealNames={useRealNames}
                  enhanceLevel={5}
                  size="sm"
                  badgeLabel="🏆 MOTM"
                />
                <div className="flex-1 text-center sm:text-left">
                  <div className="text-[11px] font-black tracking-widest uppercase text-amber-300">
                    🏆 MAN OF THE MATCH · 경기 최우수 선수
                  </div>
                  <div className="mt-1 text-xl font-black text-white">
                    #{snapshot.motmLeader.number} {snapshot.motmLeader.name}
                  </div>
                  {snapshot.topRatedPlayers && snapshot.topRatedPlayers.length > 1 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {snapshot.topRatedPlayers.map((tp, idx) => (
                        <span
                          key={`${tp.team}-${tp.number}-${idx}`}
                          className="rounded-lg border border-white/15 bg-black/45 px-2 py-0.5 text-[10px] font-bold text-slate-200"
                        >
                          <strong className="text-amber-300">#{idx + 1}</strong> {tp.name}{' '}
                          <span className="font-mono text-emerald-300">★{tp.rating.toFixed(1)}</span>
                          {tp.goals > 0 ? ` ⚽${tp.goals}` : ''}
                          {tp.assists > 0 ? ` 🅰️${tp.assists}` : ''}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-1 text-xs font-bold text-amber-100/90">
                    ⚽ {snapshot.motmLeader.goals}득점 · 🅰️ {snapshot.motmLeader.assists}도움 · 평점{' '}
                    <span className="font-mono text-base font-black text-amber-300">
                      {snapshot.motmLeader.rating.toFixed(1)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Broadcast Visual Comparison Match Stats */}
            <div className="mt-4 space-y-2.5 rounded-xl bg-white/5 p-4 text-xs">
              {(
                [
                  ['점유율', `${homePossPct}%`, `${awayPossPct}%`, homePossPct, awayPossPct],
                  ['기대 득점 (xG)', (stats.homeXG ?? 0).toFixed(2), (stats.awayXG ?? 0).toFixed(2), stats.homeXG ?? 0, stats.awayXG ?? 0],
                  ['슈팅 (유효)', `${stats.homeShots} (${stats.homeShotsOnTarget})`, `${stats.awayShots} (${stats.awayShotsOnTarget})`, stats.homeShots, stats.awayShots],
                  ['골대 강타', `${stats.homeWoodworkHits ?? 0}`, `${stats.awayWoodworkHits ?? 0}`, stats.homeWoodworkHits ?? 0, stats.awayWoodworkHits ?? 0],
                  [
                    '패스 (성공률)',
                    `${stats.homePasses} (${Math.min(100, Math.round((stats.homePasses / Math.max(1, stats.homePassAttempts ?? stats.homePasses)) * 100))}%)`,
                    `${stats.awayPasses} (${Math.min(100, Math.round((stats.awayPasses / Math.max(1, stats.awayPassAttempts ?? stats.awayPasses)) * 100))}%)`,
                    stats.homePasses,
                    stats.awayPasses,
                  ],
                  ['태클', `${stats.homeTackles}`, `${stats.awayTackles}`, stats.homeTackles, stats.awayTackles],
                  ['파울 / 오프사이드', `${stats.homeFouls} / ${stats.homeOffsides}`, `${stats.awayFouls} / ${stats.awayOffsides}`, stats.homeFouls, stats.awayFouls],
                  ['경고 / 퇴장', `🟨${stats.homeYellowCards} 🟥${stats.homeRedCards}`, `🟨${stats.awayYellowCards} 🟥${stats.awayRedCards}`, stats.homeYellowCards + stats.homeRedCards * 2, stats.awayYellowCards + stats.awayRedCards * 2],
                ] as Array<[string, string, string, number, number]>
              ).map(([label, hVal, aVal, hNum, aNum]) => {
                const tot = hNum + aNum;
                const hPct = tot > 0 ? Math.round((hNum / tot) * 100) : 50;
                return (
                  <div key={label} className="space-y-1">
                    <div className="grid grid-cols-3 items-center text-center">
                      <span className="font-mono font-bold text-white">{hVal}</span>
                      <span className="text-[11px] font-semibold text-slate-400">{label}</span>
                      <span className="font-mono font-bold text-white">{aVal}</span>
                    </div>
                    <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full transition-all"
                        style={{ width: `${hPct}%`, backgroundColor: homeClub.emblemColor || '#10b981' }}
                      />
                      <div
                        className="h-full transition-all"
                        style={{ width: `${100 - hPct}%`, backgroundColor: awayClub.emblemColor || '#38bdf8' }}
                      />
                    </div>
                  </div>
                );
              })}
              {stats.maxShotSpeedKmh ? (
                <div className="pt-1 text-center font-mono text-[11px] font-black text-amber-300">
                  🚀 경기 최고 슈팅 속도: {stats.maxShotSpeedKmh} km/h
                </div>
              ) : null}
            </div>

            {/* EA FC 27 2D Pitch xG Shot Map, Activity Heatmap, Momentum Wave & Events Timeline */}
            {(matchPhase === 'paused' || matchPhase === 'halftime' || matchPhase === 'fulltime') && (
              <MatchAnalyticsPanel
                stats={stats}
                homeName={getClubName(homeClub, useRealNames)}
                awayName={getClubName(awayClub, useRealNames)}
                homeColor={homeClub.emblemColor}
                awayColor={awayClub.emblemColor}
                goals={goals}
                cards={cards}
              />
            )}

            {/* Full-Time / Halftime Complete 22-Player Broadcast Match Ratings Sheet */}
            {(matchPhase === 'halftime' || matchPhase === 'fulltime') &&
              snapshot.allPlayerRatings &&
              snapshot.allPlayerRatings.length > 0 && (
                <div className="mt-4 rounded-xl border border-white/10 bg-[#070c16] p-3.5">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-black text-slate-200">
                    <span>📋 양 팀 22명 선수 평점표 (MATCH RATINGS)</span>
                    <span className="text-[10px] font-semibold text-amber-300">
                      👑 MOTM: {snapshot.motmLeader?.name ?? '-'} ({snapshot.motmLeader?.rating.toFixed(1) ?? '-'})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {(['home', 'away'] as const).map((tm) => {
                      const list = [...(snapshot.allPlayerRatings ?? [])]
                        .filter((r) => r.team === tm)
                        .sort((a, b) => b.rating - a.rating);
                      const clubLabel = tm === 'home' ? getClubName(homeClub, useRealNames) : getClubName(awayClub, useRealNames);
                      return (
                        <div key={tm} className="rounded-lg border border-white/10 bg-black/35 p-2">
                          <div
                            className={`mb-1.5 flex items-center justify-between text-[10px] font-black ${
                              tm === 'home' ? 'text-emerald-300' : 'text-sky-300'
                            }`}
                          >
                            <span>{clubLabel}</span>
                            <span className="text-slate-400">평점</span>
                          </div>
                          <div className="max-h-40 space-y-1 overflow-y-auto pr-1 text-[10px]">
                            {list.map((pl) => {
                              const isMotm =
                                snapshot.motmLeader &&
                                snapshot.motmLeader.team === pl.team &&
                                snapshot.motmLeader.number === pl.number &&
                                snapshot.motmLeader.name === pl.name;
                              const badgeCls =
                                pl.rating >= 8.0
                                  ? 'bg-emerald-400 text-slate-950'
                                  : pl.rating >= 7.0
                                  ? 'bg-sky-400/25 text-sky-200'
                                  : pl.rating >= 6.0
                                  ? 'bg-white/10 text-slate-200'
                                  : 'bg-rose-500/25 text-rose-200';
                              return (
                                <div
                                  key={pl.id}
                                  className="flex items-center justify-between rounded bg-white/[0.03] px-2 py-1"
                                >
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <span className="w-6 shrink-0 font-mono text-[9px] font-bold text-slate-400">
                                      {pl.position}
                                    </span>
                                    <span className="truncate font-bold text-white">
                                      {isMotm ? '👑 ' : ''}
                                      {pl.isCaptain ? '© ' : ''}
                                      #{pl.number} {pl.name}
                                    </span>
                                    {pl.goals > 0 && (
                                      <span className="shrink-0 text-[9px] text-emerald-300">
                                        {'⚽'.repeat(Math.min(3, pl.goals))}
                                      </span>
                                    )}
                                    {pl.assists > 0 && (
                                      <span className="shrink-0 text-[9px] text-sky-300">
                                        🅰️{pl.assists}
                                      </span>
                                    )}
                                    {pl.yellowCards > 0 && !pl.sentOff && <span>🟨</span>}
                                    {pl.sentOff && <span>🟥</span>}
                                  </div>
                                  <span
                                    className={`ml-2 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-black ${badgeCls}`}
                                  >
                                    {pl.rating.toFixed(1)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* Full-Time Auto-Captured Match Highlights Reel (Goals · Super Saves · Woodwork · Red Cards) */}
            {matchPhase === 'fulltime' && matchHighlights.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-400/35 bg-amber-950/20 p-3.5">
                <div className="flex items-center justify-between text-xs font-black text-amber-300">
                  <span>🎬 이번 경기 하이라이트 모아보기 ({matchHighlights.length}장면)</span>
                  <span className="text-[10px] font-semibold text-amber-200/75">
                    클릭 시 3D 슬로우모션 리플레이 즉시 재생
                  </span>
                </div>
                <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto pr-1">
                  {matchHighlights.map((clip) => (
                    <button
                      key={clip.id}
                      onClick={() => openHighlightInTheater(clip.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-left text-xs transition hover:border-amber-400/60 hover:bg-amber-400/15"
                    >
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                          {clip.tag}
                        </span>
                        <span className="font-bold text-white">{clip.title}</span>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-amber-300">
                        ▶ 다시보기
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isReferee && matchPhase === 'fulltime' && (
              <div className="mt-3 space-y-1.5 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-center text-xs text-amber-200">
                <div>
                  주심 종합 평가: 판정 정확도 <strong>{refAccuracy}%</strong> · 위치 선정{' '}
                  <strong>{refPosPct}%</strong> · 항의 지수 <strong>{refereeScore.protestLevel ?? 0}%</strong>
                </div>
                <div className="font-black text-white">
                  {refAccuracy >= 80 && (refereeScore.protestLevel ?? 0) < 40
                    ? '🏆 [심판위원회 평가] 완벽한 경기 운영! FIFA 엘리트 주심 승급 추천!'
                    : (refereeScore.protestLevel ?? 0) >= 65 || refAccuracy < 55
                    ? '🚨 [판정 논란 속보] 잦은 오심과 항의 폭주로 연맹 심판 징계위원회 회부!'
                    : '📋 [심판위원회 평가] 무난한 경기 진행, 일부 판정 보완 권고.'}
                </div>
              </div>
            )}

            {/* Mid-Match Live Formation Switcher (Pause & Halftime!) */}
            {(matchPhase === 'paused' || matchPhase === 'halftime') && !isReferee && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-400/25 bg-black/35 px-3.5 py-2.5 text-xs">
                <span className="font-black text-sky-300">📐 실시간 포메이션 변경</span>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_FORMATIONS.map((fm) => {
                    const activeFm =
                      userTeam === 'home' ? matchConfig.homeFormation : matchConfig.awayFormation;
                    return (
                      <button
                        key={fm}
                        onClick={() => setLiveUserFormation(fm)}
                        className={`rounded-lg px-2.5 py-1 font-mono text-xs font-black transition ${
                          activeFm === fm
                            ? 'bg-sky-400 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {fm}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Pause / Halftime Quick Starting XI Stamina & Card Strip (Click any tired player to sub!) */}
            {(matchPhase === 'paused' || matchPhase === 'halftime') &&
              canSubstitute &&
              (snapshot.userPitchRoster?.length ?? 0) > 0 && (
                <div className="mt-4 rounded-xl border border-white/10 bg-black/35 p-3">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-black text-slate-300">
                    <span>⚡ 선발 11명 실시간 체력 현황 (클릭 시 즉시 교체 선택)</span>
                    <span className="text-emerald-300">남은 교체 {subsRemaining}/5</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {(snapshot.userPitchRoster ?? []).map((p) => (
                      <button
                        key={p.runtimeId}
                        disabled={subsRemaining <= 0 || p.sentOff}
                        onClick={() => {
                          setSelectedOutRuntimeId(p.runtimeId);
                          setShowSubModal(true);
                        }}
                        className="flex flex-col rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-left text-[10px] transition hover:border-emerald-400/50 hover:bg-emerald-500/15 disabled:opacity-45"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-bold text-white">
                            #{p.number} {p.name}
                          </span>
                          <span className="shrink-0 font-mono text-[9px] text-slate-400">
                            {p.hasYellow ? '🟨 ' : ''}
                            {Math.round(p.stamina)}%
                          </span>
                        </div>
                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className={`h-full ${
                              p.stamina > 60
                                ? 'bg-emerald-400'
                                : p.stamina > 35
                                ? 'bg-amber-400'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.round(p.stamina)}%` }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            {/* Halftime Locker Room Team Talk (Encourage vs Criticize vs Tactical) */}
            {matchPhase === 'halftime' && !isReferee && (
              <div className="mt-4 rounded-xl border border-amber-400/35 bg-amber-950/20 p-3.5">
                <div className="text-xs font-black text-amber-300">
                  🗣️ 하프타임 라커룸 대화 — 후반전 팀 분위기 & 투지 결정!
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                  {(
                    [
                      ['encourage', '🔥 뜨겁게 격려', '후반 체력 +22% 회복'],
                      ['criticize', '⚡ 강하게 질책', '후반 투지·압박 극대화'],
                      ['tactical', '🧠 전술 집중', '밸런스·안정감 향상'],
                    ] as const
                  ).map(([id, title, sub]) => (
                    <button
                      key={id}
                      onClick={() => selectHalftimeTalk(id)}
                      className={`rounded-xl border p-2 text-left transition ${
                        halftimeTalk === id
                          ? 'border-amber-400 bg-amber-400/20 text-white'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <div className="font-black">{title}</div>
                      <div className="text-[10px] text-slate-400">{sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Pause Opponent Formation & Top-3 Threat Scout Panel */}
            {matchPhase === 'paused' && !isReferee && (() => {
              const oppClub = userTeam === 'home' ? awayClub : homeClub;
              const oppForm =
                userTeam === 'home' ? matchConfig.awayFormation : matchConfig.homeFormation;
              const oppAces = [...oppClub.roster]
                .filter((p) => p.position !== 'GK')
                .sort((a, b) => b.overall - a.overall)
                .slice(0, 3);
              return (
                <div className="mt-3 rounded-xl border border-rose-400/25 bg-rose-950/15 p-3 text-xs">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="font-black text-rose-300">
                      👀 상대 팀 스카우트 — {getClubName(oppClub, useRealNames)}
                    </span>
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] font-black text-rose-200">
                      {oppForm} · OVR {oppClub.rating}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                    {oppAces.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-lg border border-white/10 bg-black/40 px-2 py-1 text-center"
                      >
                        <div className="truncate font-bold text-white">
                          #{p.number} {getPlayerName(p, useRealNames)}
                        </div>
                        <div className="font-mono text-[9px] text-amber-300">
                          {p.position} · OVR {p.overall}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Pause Live Audio, Commentary & Gameplay Pace Preset Mixer */}
            {matchPhase === 'paused' && (
              <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-black/35 p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <span className="font-bold text-slate-300">⚡ 게임 템포 프리셋</span>
                  <div className="flex gap-1.5">
                    {(
                      [
                        ['simulation', '리얼 시뮬 (0.9x)'],
                        ['standard', '표준 FC (1.0x)'],
                        ['arcade', '스피디 아케이드 (1.14x)'],
                      ] as const
                    ).map(([spdId, lbl]) => (
                      <button
                        key={spdId}
                        onClick={() => setGameSpeed(spdId)}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-black transition ${
                          gameSpeed === spdId
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <div className="flex justify-between font-bold text-slate-300">
                    <span>🔊 경기장 효과음 볼륨</span>
                    <span className="font-mono text-emerald-300">{sfxVol}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sfxVol}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setSfxVol(v);
                      footballAudio.setVolume(v / 100);
                    }}
                    className="accent-emerald-400"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <div className="flex justify-between font-bold text-slate-300">
                    <span>🎙️ 한국어 중계 보이스 볼륨</span>
                    <span className="font-mono text-sky-300">{voiceVol}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={voiceVol}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setVoiceVol(v);
                      broadcastCommentary.voiceVolume = v / 100;
                    }}
                    className="accent-sky-400"
                  />
                </label>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {matchPhase === 'fulltime' && trophyCeremony && (
                <button
                  onClick={() => setScreen('trophy-cinematic')}
                  className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-6 py-2.5 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/30 hover:brightness-110 animate-pulse"
                >
                  🏆 우승 트로피 세리머니 보기!
                </button>
              )}
              {matchPhase === 'paused' && (
                <>
                  <button
                    onClick={() => {
                      setPhotoMode(false);
                      setMatchPhase('playing');
                    }}
                    className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"
                  >
                    <Play className="h-4 w-4" /> 경기 계속하기
                  </button>
                  <button
                    onClick={() => setPhotoMode(true)}
                    className="flex items-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 py-2.5 text-sm font-black text-sky-200 hover:bg-sky-500/30"
                  >
                    <Camera className="h-4 w-4" /> 3D 포토 모드
                  </button>
                </>
              )}
              {matchPhase === 'halftime' &&
                (isOnlinePvP && onlineRuntime.role === 'guest' ? (
                  <div className="flex items-center gap-2 rounded-xl border border-sky-400/40 bg-sky-500/15 px-5 py-2.5 text-xs font-black text-sky-200">
                    ⏳ 방장(HOST)이 후반전 킥오프를 시작하면 자동 재개됩니다...
                  </div>
                ) : (
                  <button
                    onClick={advanceHalf}
                    className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-2.5 text-sm font-black text-slate-950 hover:bg-emerald-400"
                  >
                    <Play className="h-4 w-4" /> 후반전 킥오프
                  </button>
                ))}
              {canSubstitute && (matchPhase === 'paused' || matchPhase === 'halftime') && (
                <button
                  onClick={() => setShowSubModal(true)}
                  className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-sm font-black text-emerald-200 hover:bg-emerald-500/30"
                >
                  🔄 선수 교체 ({subsRemaining}/5)
                </button>
              )}
              {isOnlinePvP && matchPhase === 'fulltime' ? (
                <button
                  onClick={() => multiplayerClient.requestRematch()}
                  disabled={onlineRuntime.rematchMyRequested}
                  className={`flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black transition ${
                    onlineRuntime.rematchOpponentRequested && !onlineRuntime.rematchMyRequested
                      ? 'animate-pulse bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/30 hover:bg-emerald-300'
                      : onlineRuntime.rematchMyRequested
                      ? 'bg-sky-500/25 text-sky-200 border border-sky-400/50 cursor-wait'
                      : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                  }`}
                >
                  <RotateCcw className="h-4 w-4" />
                  {onlineRuntime.rematchMyRequested
                    ? '⏳ 상대방 재경기 수락 대기 중...'
                    : onlineRuntime.rematchOpponentRequested
                    ? '🔥 상대가 재경기 신청! 수락하기'
                    : '🔄 같은 상대와 즉시 재경기'}
                </button>
              ) : (
                <button
                  onClick={restartMatch}
                  className="flex items-center gap-2 rounded-xl bg-slate-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-600"
                >
                  <RotateCcw className="h-4 w-4" /> 다시 경기
                </button>
              )}
              {matchPhase === 'fulltime' &&
                homeScore === awayScore &&
                (matchConfig.mode === 'champions-league' || matchConfig.mode === 'world-cup' || matchConfig.mode === 'kickoff') && (
                  <button
                    onClick={() => setScreen('penalty-shootout')}
                    className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2.5 text-sm font-black text-slate-950 shadow-lg hover:brightness-110"
                  >
                    🎯 무승부! 승부차기 결판내기
                  </button>
                )}
              {matchPhase === 'fulltime' && (
                <button
                  onClick={() => setScreen('highlights-gallery')}
                  className="flex items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-sm font-black text-amber-200 hover:bg-amber-500/25"
                >
                  🎬 명장면 갤러리
                </button>
              )}
              <button
                onClick={exitToHub}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/15"
              >
                <Home className="h-4 w-4" />
                {matchConfig.mode === 'kickoff' || matchConfig.mode === 'referee'
                  ? '메인 메뉴'
                  : matchConfig.mode === 'champions-league' || matchConfig.mode === 'world-cup'
                    ? '토너먼트 대진표로'
                    : '커리어 허브로'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* LIVE IN-MATCH SUBSTITUTION MODAL (5 FIFA Subs + Live Stamina & Captain Armband Handover) */}
      {showSubModal && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-4xl rounded-3xl border border-emerald-400/35 bg-[#09111f] p-5 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <div className="text-[11px] font-black tracking-widest uppercase text-emerald-400">
                  LIVE TACTICAL SUBSTITUTION · {getClubName(userClub, useRealNames)}
                </div>
                <h3 className="text-lg font-black text-white">
                  🔄 실시간 선수 교체 (남은 교체권: <span className="text-amber-300">{subsRemaining} / 5</span>)
                </h3>
              </div>
              <button
                onClick={() => setShowSubModal(false)}
                className="rounded-xl bg-white/10 px-4 py-2 text-xs font-black text-white hover:bg-white/20"
              >
                닫기 / 경기 화면으로
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Left: Pitch 11 Players with Live Stamina */}
              <div>
                <div className="mb-2 text-xs font-black text-rose-300">
                  1️⃣ 교체 아웃할 필드 선수 선택 (체력 확인)
                </div>
                <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {(snapshot.userPitchRoster ?? []).map((p) => {
                    const selected = selectedOutRuntimeId === p.runtimeId;
                    return (
                      <button
                        key={p.runtimeId}
                        disabled={p.sentOff}
                        onClick={() => setSelectedOutRuntimeId(p.runtimeId)}
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                          selected
                            ? 'border-rose-400 bg-rose-500/20 text-white'
                            : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                        } disabled:opacity-40`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerPortrait player={p.playerData} club={userClub} size="xs" />
                          <div className="min-w-0">
                            <div className="truncate font-black">
                              #{p.number} {p.name}{' '}
                              <span className="text-[10px] text-sky-300">{p.position}</span>
                              {p.isCaptain && <span className="ml-1 text-amber-300">©️</span>}
                              {p.hasYellow && <span className="ml-1">🟨</span>}
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-800">
                                <div
                                  className={
                                    p.stamina >= 60
                                      ? 'h-full bg-emerald-400'
                                      : p.stamina >= 35
                                      ? 'h-full bg-amber-400'
                                      : 'h-full bg-rose-500'
                                  }
                                  style={{ width: `${p.stamina}%` }}
                                />
                              </div>
                              <span className="font-mono text-[10px] text-slate-400">체력 {p.stamina}%</span>
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-black text-amber-300">OVR {p.overall}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Fresh Bench Players */}
              <div>
                <div className="mb-2 text-xs font-black text-emerald-300">
                  2️⃣ 투입할 벤치 후보 선수 선택 (체력 100%)
                </div>
                <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
                  {availableBench.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
                      투입 가능한 벤치 후보 선수가 없습니다.
                    </div>
                  ) : (
                    availableBench.map((bp) => {
                      const selected = selectedInPlayerId === bp.id;
                      return (
                        <button
                          key={bp.id}
                          onClick={() => setSelectedInPlayerId(bp.id)}
                          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                            selected
                              ? 'border-emerald-400 bg-emerald-500/20 text-white'
                              : 'border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <PlayerPortrait player={bp} club={userClub} size="xs" />
                            <div className="min-w-0">
                              <div className="truncate font-black">
                                #{bp.number} {getPlayerName(bp, useRealNames)}{' '}
                                <span className="text-[10px] text-sky-300">{bp.position}</span>
                              </div>
                              <div className="text-[10px] text-emerald-300 font-bold">
                                체력 100% · PAC {bp.stats.pac} / SHO {bp.stats.sho} / PAS {bp.stats.pas}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-black text-amber-300">OVR {bp.overall}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
              <div className="text-xs text-slate-400">
                주장 교체 시 부주장에게 3D 주장 완장이 자동 인계되며, 대기심 LED 교체 보드가 표시됩니다.
              </div>
              <div className="flex gap-2">
                <button
                  disabled={!selectedOutRuntimeId || !selectedInPlayerId || subsRemaining <= 0}
                  onClick={handleConfirmSub}
                  className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400"
                >
                  🔄 즉시 교체 투입!
                </button>
                <button
                  onClick={() => {
                    setShowSubModal(false);
                    if (matchPhase === 'paused') setMatchPhase('playing');
                  }}
                  className="rounded-xl bg-amber-400 px-5 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300"
                >
                  ▶ 경기 재개
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

