import React, { useEffect, useState } from 'react';
import {
  Play,
  UserCheck,
  Briefcase,
  Flag,
  Globe,
  Trophy,
  Sparkles,
  Target,
  Crosshair,
  Crown,
  Palette,
  Film,
  Gift,
  Dumbbell,
  BookOpen,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { ALL_CLUBS, LEAGUES, getClubById, getClubName, getLeagueName } from '../../data/leagues';
import { NATIONAL_CLUBS } from '../../data/nationalTeams';
import { EncyclopediaModal } from './EncyclopediaModal';
import { multiplayerClient } from '../../systems/network/multiplayerClient';
import { footballAudio } from '../../systems/audio/soundEffects';
import { broadcastCommentary } from '../../systems/audio/commentaryEngine';

export const HomeMenu: React.FC = () => {
  const {
    setScreen,
    useRealNames,
    toggleRealNames,
    playerCareer,
    managerCareer,
    championsLeague,
    worldCup,
    customClub,
    savedHighlights,
    fcCoins,
    fcVaultCards,
    profileStats,
    onlineRecord,
    dailyMissions,
    claimDailyMission,
    refreshDailyMissions,
    startMatch,
    currentUser,
    logoutUser,
    adminGrantCoins,
  } = useGameStore();

  const [showEncyclopedia, setShowEncyclopedia] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [sfxVol, setSfxVol] = useState(() => Math.round(footballAudio.masterVolume * 100));
  const [voiceEnabled, setVoiceEnabled] = useState(() => broadcastCommentary.voiceEnabled);
  const [voiceVol, setVoiceVol] = useState(() => Math.round(broadcastCommentary.voiceVolume * 100));
  const [onlineUsersCount, setOnlineUsersCount] = useState(multiplayerClient.state.onlineCount);
  useEffect(() => {
    multiplayerClient.connect();
    return multiplayerClient.subscribe((s) => setOnlineUsersCount(s.onlineCount));
  }, []);
  const [motdIdx, setMotdIdx] = useState(0);
  const MOTD_LIST = [
    { label: '엘 클라시코 · 라리가 빅매치', home: 'real-madrid', away: 'barcelona', time: 'night' as const, weather: 'clear' as const },
    { label: '북런던 더비 · 프리미어리그', home: 'arsenal', away: 'tottenham', time: 'evening' as const, weather: 'rain' as const },
    { label: '밀라노 더비 · 세리에 A', home: 'inter', away: 'ac-milan', time: 'night' as const, weather: 'clear' as const },
    { label: '데어 클라시커 · 분데스리가 설원전', home: 'bayern', away: 'dortmund', time: 'night' as const, weather: 'snow' as const },
    { label: '현대가 더비 · K리그1', home: 'ulsan-hd', away: 'jeonbuk', time: 'evening' as const, weather: 'clear' as const },
  ];
  const motd = MOTD_LIST[motdIdx % MOTD_LIST.length];
  const motdHome = getClubById(motd.home);
  const motdAway = getClubById(motd.away);
  const totalPlayers = ALL_CLUBS.reduce((acc, c) => acc + c.roster.length, 0);

  const modes = [
    {
      id: 'online-multiplayer',
      title: '온라인 실시간 멀티플레이',
      subtitle: 'LIVE 1v1 ONLINE PVP',
      desc: '현재 앱에 접속한 플레이어와 실시간 1:1 대전 · 자동 매칭, 4자리 방 코드 참가, 대기실 채팅 & 핑 동기화',
      icon: Globe,
      gradient: 'from-sky-400 via-blue-500 to-indigo-600',
      border: 'hover:border-sky-300',
      badge:
        onlineRecord.wins + onlineRecord.draws + onlineRecord.losses > 0
          ? `🟢 ${onlineUsersCount}명 · ${onlineRecord.wins}승 ${onlineRecord.draws}무 ${onlineRecord.losses}패`
          : onlineUsersCount > 0
          ? `🟢 ${onlineUsersCount}명 접속 중`
          : 'ONLINE LIVE',
      action: () => setScreen('online-multiplayer'),
    },
    {
      id: 'kickoff',
      title: '킥오프 모드',
      subtitle: 'KICK-OFF 11v11',
      desc: '6대 리그 108개 구단(세리에A·최신 로스터) 중 원하는 팀으로 즉시 11 대 11 매치',
      icon: Play,
      gradient: 'from-emerald-500 to-teal-600',
      border: 'hover:border-emerald-400/70',
      action: () => setScreen('kickoff-setup'),
    },
    {
      id: 'champions-league',
      title: '챔피언스리그',
      subtitle: 'UEFA CHAMPIONS LEAGUE',
      desc: '유럽 명문 16강 토너먼트 제패 · 결승 우승 시 빅이어 3D 트로피 리프트 시네마틱',
      icon: Trophy,
      gradient: 'from-blue-500 to-indigo-600',
      border: 'hover:border-sky-400/70',
      badge: championsLeague
        ? championsLeague.stage === 'champion'
          ? '🏆 우승!'
          : '진행중'
        : 'NEW',
      action: () => setScreen('champions-league'),
    },
    {
      id: 'world-cup',
      title: '월드컵 2026',
      subtitle: 'FIFA WORLD CUP',
      desc: '대한민국 포함 16개국 국가대표 토너먼트 · 결승 우승 시 황금 트로피 3D 세리머니',
      icon: Crown,
      gradient: 'from-yellow-500 to-amber-600',
      border: 'hover:border-amber-400/70',
      badge: worldCup
        ? worldCup.stage === 'champion'
          ? '🏆 우승!'
          : '진행중'
        : 'NEW',
      action: () => setScreen('world-cup'),
    },
    {
      id: 'player-career',
      title: '선수 커리어 모드',
      subtitle: 'PLAYER CAREER',
      desc: '나만의 선수를 생성하고 백뷰 시점으로 출전, 훈련·스탯 성장 및 타 구단 이적',
      icon: UserCheck,
      gradient: 'from-sky-500 to-blue-600',
      border: 'hover:border-sky-400/70',
      badge: playerCareer ? `진행중 (OVR ${playerCareer.player.overall})` : undefined,
      action: () => setScreen(playerCareer ? 'player-career-hub' : 'player-career-create'),
    },
    {
      id: 'manager-career',
      title: '감독 커리어 모드',
      subtitle: 'MANAGER CAREER',
      desc: '구단 감독 부임 · 시즌 리그 & 컵 대회 우승 도전 · 6대 리그 이적시장 & 유스 육성',
      icon: Briefcase,
      gradient: 'from-amber-500 to-orange-600',
      border: 'hover:border-amber-400/70',
      badge: managerCareer ? `시즌 ${managerCareer.season} · R${managerCareer.currentRound}` : undefined,
      action: () => setScreen(managerCareer ? 'manager-career-hub' : 'manager-career-select'),
    },
    {
      id: 'referee',
      title: '심판 모드',
      subtitle: 'REFEREE SIMULATION',
      desc: '22명 AI 경기를 그라운드 주심으로 직접 판정 · 휘슬, 카드, PK, 오프사이드 정확도 평가',
      icon: Flag,
      gradient: 'from-rose-500 to-purple-600',
      border: 'hover:border-rose-400/70',
      action: () => setScreen('referee-setup'),
    },
    {
      id: 'penalty-shootout',
      title: '승부차기 모드',
      subtitle: 'PENALTY SHOOTOUT',
      desc: '5라운드 + 서든데스 승부차기 · 키커 직접 조준 슈팅(파넨카/파워/감아차기) & 골키퍼 직접 다이빙 선방',
      icon: Crosshair,
      gradient: 'from-cyan-500 to-emerald-600',
      border: 'hover:border-cyan-400/70',
      badge: 'NEW',
      action: () => setScreen('penalty-shootout'),
    },
    {
      id: 'freekick-mode',
      title: '프리킥 챌린지',
      subtitle: 'FREE KICK MASTER',
      desc: '점프하는 3D 수비벽과 골키퍼를 뚫고 상단 코너 황금 링을 노리는 10라운드 & 무한 프리킥 모드',
      icon: Target,
      gradient: 'from-fuchsia-500 to-violet-600',
      border: 'hover:border-fuchsia-400/70',
      badge: 'NEW',
      action: () => setScreen('freekick-mode'),
    },
    {
      id: 'custom-editor',
      title: '커스텀 구단 에디터',
      subtitle: 'CUSTOM CLUB & TOURNAMENT',
      desc: '엠블럼·홈/어웨이/서드 유니폼·선발 11명 능력치·특성을 직접 꾸며 친선전·챔스 토너먼트 출전',
      icon: Palette,
      gradient: 'from-pink-500 to-rose-600',
      border: 'hover:border-pink-400/70',
      badge: customClub ? customClub.shortName : 'NEW',
      action: () => setScreen('custom-editor'),
    },
    {
      id: 'highlights-gallery',
      title: '명장면 리플레이 극장',
      subtitle: 'HIGHLIGHT CLIPS',
      desc: '경기 중 [P] 키로 저장한 골·슈퍼세이브·극장골 3D 리플레이 클립을 슬로우모션으로 다시 감상',
      icon: Film,
      gradient: 'from-indigo-500 to-purple-600',
      border: 'hover:border-indigo-400/70',
      badge: savedHighlights.length > 0 ? `${savedHighlights.length} 클립` : 'NEW',
      action: () => setScreen('highlights-gallery'),
    },
    {
      id: 'pack-opening',
      title: 'FC 선수팩 & 카드 보관함',
      subtitle: 'PACK WALKOUT & +8 ENHANCE',
      desc: '경기 보상 BP로 UCL/ICON 선수팩을 개봉하고 화려한 워크아웃 연출과 +1~+8 금카 강화를 즐기세요',
      icon: Gift,
      gradient: 'from-amber-400 via-yellow-500 to-orange-600',
      border: 'hover:border-amber-300',
      badge: `${fcVaultCards.length}장 · ${(fcCoins / 1000).toFixed(0)}K BP`,
      action: () => setScreen('pack-opening'),
    },
    {
      id: 'training-arena',
      title: '3D 트레이닝 아레나',
      subtitle: 'PRACTICE ARENA & TARGETS',
      desc: '1대1 오픈 피치에서 그린 타임드 피니시·파워슛·감아차기·슬라이딩을 자유 연습하고 황금 과녁으로 BP 획득',
      icon: Dumbbell,
      gradient: 'from-lime-500 via-emerald-500 to-teal-600',
      border: 'hover:border-lime-400/70',
      badge: 'BP 획득',
      action: () => setScreen('training-arena'),
    },
  ];

  return (
    <div className="relative flex h-full w-full flex-col overflow-y-auto bg-[radial-gradient(ellipse_at_top,_#0f2b24_0%,_#070b12_65%)] p-6 md:p-10">
      {/* Top Bar */}
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 shadow-lg shadow-emerald-500/20">
            <Trophy className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight text-white">
              WEBKICK <span className="text-emerald-400">3D</span>
            </h1>
            <p className="text-xs font-medium text-slate-400">
              PC 웹 기반 3D 11v11 리얼 축구 시뮬레이션
            </p>
          </div>
        </div>

        {/* Account Badge + Real / Virtual Name Flag Toggle + Superstar & 40-Trait Encyclopedia Button */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-black ${
              currentUser?.isAdmin
                ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            <span>
              {currentUser?.isAdmin ? '👑 관리자 (' : '👤 '}
              {currentUser?.username ?? '체험유저'}
              {currentUser?.isAdmin ? ')' : currentUser?.isGuest ? ' (미저장)' : ''}
            </span>
            {currentUser?.isAdmin && (
              <button
                onClick={() => setShowAdminPanel((v) => !v)}
                className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 transition hover:bg-amber-300"
              >
                관리자 패널
              </button>
            )}
            <button
              onClick={() => logoutUser()}
              className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-black text-white transition hover:bg-rose-500"
            >
              로그아웃
            </button>
          </div>
          <button
            onClick={() => setScreen('online-multiplayer')}
            className="flex items-center gap-1.5 rounded-full border border-sky-400/50 bg-sky-500/15 px-3.5 py-2 text-xs font-black text-sky-200 transition hover:bg-sky-500/25"
          >
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            <span>온라인 로비 ({onlineUsersCount}명)</span>
          </button>
          <button
            onClick={() => setShowSettings((v) => !v)}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-black transition ${
              showSettings
                ? 'border-amber-400 bg-amber-400 text-slate-950'
                : 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/10'
            }`}
          >
            ⚙️ 사운드·중계
          </button>
          <button
            onClick={() => setShowEncyclopedia(true)}
            className="flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-4 py-2 text-xs font-black text-emerald-200 transition hover:bg-emerald-500/25"
          >
            <BookOpen className="h-4 w-4 text-emerald-400" />
            선수 도감 &amp; 40 특성
          </button>
          <button
            onClick={toggleRealNames}
            className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10"
          >
            <Globe className="h-4 w-4 text-emerald-400" />
            <span>구단/선수 명칭:</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                useRealNames
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              {useRealNames ? '실명 (Real)' : '가상명 (Virtual)'}
            </span>
          </button>
        </div>
      </div>

      {/* Admin Control Panel (Visible only for Admin account: guest) */}
      {showAdminPanel && currentUser?.isAdmin && (
        <div className="mx-auto mt-4 w-full max-w-6xl rounded-2xl border border-amber-400/60 bg-[#141007]/95 p-4 shadow-2xl backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-black text-amber-300">👑 관리자 전용 컨트롤 패널 (계정: guest)</div>
              <div className="text-[11px] font-medium text-amber-100/80">
                현재 보유 코인: <span className="font-black text-white">{fcCoins.toLocaleString()} BP</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                onClick={() => adminGrantCoins(1_000_000)}
                className="rounded-xl bg-amber-400 px-3 py-1.5 font-black text-slate-950 transition hover:bg-amber-300"
              >
                +100만 BP 지급
              </button>
              <button
                onClick={() => adminGrantCoins(10_000_000)}
                className="rounded-xl bg-emerald-400 px-3 py-1.5 font-black text-slate-950 transition hover:bg-emerald-300"
              >
                +1,000만 BP 지급
              </button>
              <button
                onClick={() => refreshDailyMissions()}
                className="rounded-xl border border-sky-400/50 bg-sky-500/20 px-3 py-1.5 font-black text-sky-200 transition hover:bg-sky-500/35"
              >
                일일 미션 초기화
              </button>
              <button
                onClick={() => setShowAdminPanel(false)}
                className="rounded-xl bg-white/10 px-3 py-1.5 font-bold text-slate-200 hover:bg-white/20"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Audio & Korean Broadcast Voice Settings Drawer */}
      {showSettings && (
        <div className="mx-auto mt-4 w-full max-w-6xl rounded-2xl border border-amber-400/35 bg-[#0b1324]/95 p-4 shadow-2xl backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 font-bold text-slate-200">
                <span>🔊 경기장 효과음</span>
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
                  className="w-28 accent-emerald-400"
                />
                <span className="w-8 font-mono text-emerald-300">{sfxVol}%</span>
              </label>
              <button
                onClick={() => {
                  const next = !voiceEnabled;
                  setVoiceEnabled(next);
                  broadcastCommentary.setVoiceEnabled(next);
                }}
                className={`rounded-lg px-3 py-1.5 font-black ${
                  voiceEnabled ? 'bg-sky-400 text-slate-950' : 'bg-white/10 text-slate-400'
                }`}
              >
                🎙️ 한국어 중계: {voiceEnabled ? 'ON' : 'OFF'}
              </button>
              <label className="flex items-center gap-2 font-bold text-slate-200">
                <span>중계 볼륨</span>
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
                  className="w-24 accent-sky-400"
                />
                <span className="w-8 font-mono text-sky-300">{voiceVol}%</span>
              </label>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  footballAudio.playWhistle('short');
                  footballAudio.playTimedFinishChime();
                }}
                className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 font-black text-emerald-200 hover:bg-emerald-500/25"
              >
                🔔 사운드 테스트
              </button>
              <button
                onClick={() => setShowSettings(false)}
                className="rounded-lg bg-white/10 px-3 py-1.5 font-bold text-slate-300 hover:bg-white/20"
              >
                닫기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <div className="mx-auto mt-8 w-full max-w-6xl">
        <div className="rounded-3xl border border-white/10 bg-gradient-to-r from-[#0e1a2b]/90 via-[#0b2320]/85 to-[#0d1424]/90 p-7 shadow-2xl backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Three.js + R3F + Rapier Physics Engine
              </div>
              <h2 className="mt-3 text-3xl font-black tracking-tight text-white md:text-4xl">
                피치 위의 모든 순간을 직접 지배하라
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-slate-300">
                3D 휴머노이드 11v11 경기, 마그누스 감아차기 물리, 오프사이드·세트피스 정통 규칙,
                다각도 슬로우모션 골 리플레이까지 브라우저에서 바로 플레이하세요.
              </p>
            </div>
            <div className="flex gap-3">
              <div className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-center">
                <div className="font-mono text-2xl font-black text-emerald-400">{LEAGUES.length}</div>
                <div className="text-[11px] font-semibold text-slate-400">수록 리그</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-center">
                <div className="font-mono text-2xl font-black text-sky-400">{ALL_CLUBS.length}</div>
                <div className="text-[11px] font-semibold text-slate-400">수록 구단</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-center">
                <div className="font-mono text-2xl font-black text-yellow-400">{NATIONAL_CLUBS.length}</div>
                <div className="text-[11px] font-semibold text-slate-400">국가대표</div>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/30 px-4 py-3 text-center">
                <div className="font-mono text-2xl font-black text-amber-400">{totalPlayers}</div>
                <div className="text-[11px] font-semibold text-slate-400">등록 선수</div>
              </div>
            </div>
          </div>

          {/* 5 Leagues Pills + FC 27 Persistent Lifetime Profile Stats Bar */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {LEAGUES.map((lg) => (
                <span
                  key={lg.id}
                  className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold text-slate-200"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: lg.accentColor }}
                  />
                  {getLeagueName(lg, useRealNames)} ({lg.clubs.length})
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-400/25 bg-black/40 px-3.5 py-2 text-[11px] font-bold">
              <span className="text-amber-300">📊 내 통산 전적</span>
              <span className="font-mono text-white">
                {profileStats.wins}승 {profileStats.draws}무 {profileStats.losses}패
              </span>
              <span className="text-slate-600">|</span>
              <span className="font-mono text-emerald-300">⚽ {profileStats.goalsScored}골</span>
              <span className="text-slate-600">|</span>
              <span className="font-mono text-sky-300">🔥 최다 {profileStats.bestWinStreak}연승</span>
              <span className="text-slate-600">|</span>
              <span className="font-mono text-yellow-300">🏆 {profileStats.trophies}우승</span>
            </div>
          </div>
        </div>

        {/* 1-Click Match of the Day Spotlight Banner */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-gradient-to-r from-[#1a132c]/95 via-[#0e1b30]/95 to-[#10251c]/95 px-5 py-3.5 shadow-xl">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950">
              🔥 MATCH OF THE DAY
            </span>
            <span className="text-xs font-bold text-amber-200">{motd.label}</span>
            <span className="text-sm font-black text-white">
              {getClubName(motdHome, useRealNames)}{' '}
              <span className="text-emerald-400">VS</span>{' '}
              {getClubName(motdAway, useRealNames)}
            </span>
            <span className="text-[11px] text-slate-400">
              {motd.weather === 'snow' ? '❄️ 설원전' : motd.weather === 'rain' ? '🌧️ 수중전' : '✨ 쾌청'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMotdIdx((i) => (i + 1) % MOTD_LIST.length)}
              className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-white/15"
            >
              다음 빅매치 ↻
            </button>
            <button
              onClick={() =>
                startMatch({
                  mode: 'kickoff',
                  homeClubId: motd.home,
                  awayClubId: motd.away,
                  userTeam: 'home',
                  homeFormation: motdHome.defaultFormation,
                  awayFormation: motdAway.defaultFormation,
                  difficulty: 'professional',
                  halfDurationSec: 180,
                  timeOfDay: motd.time,
                  weather: motd.weather,
                })
              }
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 px-4 py-1.5 text-xs font-black text-slate-950 shadow hover:brightness-110"
            >
              <Play className="h-3.5 w-3.5 fill-slate-950" /> 1클릭 바로 킥오프!
            </button>
          </div>
        </div>

        {/* EA FC 27 Daily Match Missions & Claimable BP Rewards */}
        <div className="mt-5 rounded-2xl border border-emerald-400/25 bg-[#0a1324]/90 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-black text-emerald-300">
              <span>🎯 오늘의 FC 27 챌린지 미션</span>
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                보유 {fcCoins.toLocaleString()} BP
              </span>
            </div>
            {dailyMissions.every((m) => m.claimed) && (
              <button
                onClick={refreshDailyMissions}
                className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[10px] font-black text-emerald-300 hover:bg-emerald-500/30"
              >
                🔄 새 미션 받기
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {dailyMissions.map((m) => {
              const ready = m.progress >= m.target && !m.claimed;
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                    m.claimed
                      ? 'border-white/5 bg-white/5 opacity-60'
                      : ready
                      ? 'border-amber-400/70 bg-amber-500/15'
                      : 'border-white/10 bg-black/30'
                  }`}
                >
                  <div>
                    <div className="font-bold text-white">{m.title}</div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                      진행 {m.progress}/{m.target} · 보상{' '}
                      <span className="text-amber-300">+{m.rewardBp.toLocaleString()} BP</span>
                    </div>
                  </div>
                  {m.claimed ? (
                    <span className="rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-black text-emerald-300">
                      수령완료
                    </span>
                  ) : ready ? (
                    <button
                      onClick={() => claimDailyMission(m.id)}
                      className="animate-pulse rounded-lg bg-amber-400 px-2.5 py-1 text-[10px] font-black text-slate-950 hover:bg-amber-300"
                    >
                      보상 받기
                    </button>
                  ) : (
                    <span className="font-mono text-[10px] font-bold text-slate-500">
                      {Math.round((m.progress / m.target) * 100)}%
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 8 Core Game Mode Cards */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {modes.map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={m.action}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#0d1526]/85 p-6 text-left transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#111c33] ${m.border}`}
              >
                <div className="flex items-start justify-between">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br ${m.gradient} text-white shadow-lg`}
                  >
                    <Icon className="h-6 w-6" />
                  </div>
                  {m.badge && (
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                      {m.badge}
                    </span>
                  )}
                </div>
                <div className="mt-4">
                  <div className="text-[11px] font-black tracking-widest text-slate-400">
                    {m.subtitle}
                  </div>
                  <h3 className="mt-0.5 text-xl font-black text-white group-hover:text-emerald-300">
                    {m.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{m.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick Keybind Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-[11px] text-slate-400">
          <span>
            <strong className="text-slate-200">이동:</strong> 방향키 ·{' '}
            <strong className="text-slate-200">패스/원투:</strong> S / Q+S ·{' '}
            <strong className="text-slate-200">스루/로빙스루:</strong> W / Q+W ·{' '}
            <strong className="text-slate-200">감아차기:</strong> Z+D ·{' '}
            <strong className="text-slate-200">파워슛:</strong> C+D ·{' '}
            <strong className="text-slate-200">칩슛:</strong> Q+D ·{' '}
            <strong className="text-slate-200">땅볼슛:</strong> X+D ·{' '}
            <strong className="text-slate-200">개인기:</strong> F/Shift ·{' '}
            <strong className="text-slate-200">시점:</strong> V/Tab
          </span>
          <span className="font-semibold text-emerald-400">게임패드 자동 지원</span>
        </div>
      </div>
      {showEncyclopedia && (
        <EncyclopediaModal
          useRealNames={useRealNames}
          onClose={() => setShowEncyclopedia(false)}
        />
      )}
    </div>
  );
};

