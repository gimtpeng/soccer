import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Crown,
  FastForward,
  Flame,
  Globe,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import {
  ALL_CLUBS,
  LEAGUES,
  LEAGUE_MAP,
  getClubById,
  getClubName,
  getLeagueName,
  getPlayerName,
} from '../../data/leagues';
import { NATIONAL_CLUBS, NATIONAL_FLAG_MAP } from '../../data/nationalTeams';
import { ClubData, DifficultyId, FormationId, LeagueId, TimeOfDay, TournamentMatch, WeatherCondition } from '../../types/game';
import { PlayerPortrait } from '../ui/PlayerPortrait';
import { FCPlayerCard } from '../ui/FCPlayerCard';
import { ALL_FORMATIONS } from '../../systems/ai/formations';
import { FormationPitchBoard } from '../ui/FormationPitchBoard';

interface TournamentModeProps {
  kind: 'champions-league' | 'world-cup';
}

const UCL_FEATURED_IDS = [
  'real-madrid',
  'barcelona',
  'atletico',
  'liverpool',
  'arsenal',
  'man-city',
  'chelsea',
  'bayern',
  'dortmund',
  'leverkusen',
  'inter',
  'ac-milan',
  'juventus',
  'napoli',
  'psg',
  'marseille',
];

const DIFFICULTIES: Array<{ id: DifficultyId; label: string }> = [
  { id: 'beginner', label: '비기너' },
  { id: 'amateur', label: '아마추어' },
  { id: 'professional', label: '프로' },
  { id: 'worldclass', label: '월드클래스' },
];

const STAGE_LABELS: Record<string, string> = {
  round16: '16강전 (Round of 16)',
  quarter: '8강전 (Quarter-Finals)',
  semi: '4강 준결승 (Semi-Finals)',
  final: '대망의 결승전 (FINAL)',
  champion: '🏆 영광의 우승 (CHAMPIONS)',
  eliminated: '토너먼트 탈락',
};

function getCaptain(club: ClubData) {
  const outfield = club.roster.filter((p) => p.position !== 'GK');
  return [...outfield].sort((a, b) => b.overall - a.overall)[0] ?? club.roster[0];
}

export const TournamentMode: React.FC<TournamentModeProps> = ({ kind }) => {
  const {
    championsLeague,
    worldCup,
    useRealNames,
    setScreen,
    startTournament,
    simTournamentRound,
    openTrophyCeremony,
    resetTournament,
    startMatch,
  } = useGameStore();

  const isWC = kind === 'world-cup';
  const save = isWC ? worldCup : championsLeague;

  const [selectedLeague, setSelectedLeague] = useState<'ucl-top' | LeagueId>('ucl-top');
  const [selectedClubId, setSelectedClubId] = useState<string>(
    isWC ? 'nat-kor' : 'real-madrid'
  );
  const [difficulty, setDifficulty] = useState<DifficultyId>('amateur');
  const [halfDurationSec, setHalfDurationSec] = useState<number>(180);
  const [matchTimeOfDay, setMatchTimeOfDay] = useState<TimeOfDay>(isWC ? 'evening' : 'night');
  const [matchWeather, setMatchWeather] = useState<WeatherCondition>('clear');
  const [userFormation, setUserFormation] = useState<FormationId>('4-3-3');
  const [showTacticsBoard, setShowTacticsBoard] = useState(false);

  const selectableClubs = useMemo<ClubData[]>(() => {
    if (isWC) return NATIONAL_CLUBS;
    if (selectedLeague === 'ucl-top') {
      return UCL_FEATURED_IDS.map((id) => ALL_CLUBS.find((c) => c.id === id)).filter(
        (c): c is ClubData => Boolean(c)
      );
    }
    return LEAGUE_MAP[selectedLeague]?.clubs ?? [];
  }, [isWC, selectedLeague]);

  const activeClub = useMemo(() => getClubById(selectedClubId), [selectedClubId]);

  // Find user's next unplayed match in active tournament
  const currentMatch: TournamentMatch | null = useMemo(() => {
    if (!save || save.stage === 'champion' || save.stage === 'eliminated') return null;
    return (
      save[save.stage].find(
        (m) => !m.played && (m.homeClubId === save.userClubId || m.awayClubId === save.userClubId)
      ) ?? null
    );
  }, [save]);

  const handlePlayMatch = () => {
    if (!save || !currentMatch) return;
    const userIsHome = currentMatch.homeClubId === save.userClubId;
    const homeClub = getClubById(currentMatch.homeClubId);
    const awayClub = getClubById(currentMatch.awayClubId);

    startMatch({
      mode: kind,
      homeClubId: currentMatch.homeClubId,
      awayClubId: currentMatch.awayClubId,
      userTeam: userIsHome ? 'home' : 'away',
      homeFormation: userIsHome ? userFormation : homeClub.defaultFormation,
      awayFormation: !userIsHome ? userFormation : awayClub.defaultFormation,
      difficulty: save.difficulty,
      halfDurationSec,
      timeOfDay: matchTimeOfDay,
      weather: matchWeather,
      isCupMatch: true,
    });
  };

  const handleQuickSim = () => {
    simTournamentRound(kind);
    const latest = useGameStore.getState();
    const updatedSave = isWC ? latest.worldCup : latest.championsLeague;
    if (updatedSave?.stage === 'champion' && latest.trophyCeremony) {
      latest.setScreen('trophy-cinematic');
    }
  };

  const handleWatchCeremony = () => {
    if (!save || save.stage !== 'champion') return;
    const finalMatch = save.final[0];
    const oppId =
      finalMatch.homeClubId === save.userClubId
        ? finalMatch.awayClubId
        : finalMatch.homeClubId;
    const oppClub = getClubById(oppId || (isWC ? 'nat-fra' : 'man-city'));
    const scoreText =
      finalMatch.homeScore !== undefined && finalMatch.awayScore !== undefined
        ? `${finalMatch.homeScore} - ${finalMatch.awayScore}`
        : '2 - 1';
    openTrophyCeremony({
      tournamentKind: kind,
      title: isWC ? 'FIFA WORLD CUP 2026' : 'UEFA CHAMPIONS LEAGUE',
      subtitle: isWC ? 'FIFA 월드컵 영광의 우승' : '유럽 챔피언스리그 빅이어 우승',
      clubId: save.userClubId,
      finalScoreText: scoreText,
      opponentName: getClubName(oppClub, useRealNames),
    });
  };

  const renderMatchCard = (m: TournamentMatch, stageKey: string) => {
    const hasTeams = Boolean(m.homeClubId && m.awayClubId);
    const home = hasTeams ? getClubById(m.homeClubId) : null;
    const away = hasTeams ? getClubById(m.awayClubId) : null;
    const isUserInvolved =
      save && (m.homeClubId === save.userClubId || m.awayClubId === save.userClubId);
    const isActiveStage = save && save.stage === stageKey && isUserInvolved && !m.played;

    return (
      <div
        key={m.id}
        className={`rounded-xl border p-2.5 transition ${isActiveStage
            ? isWC
              ? 'bg-amber-500/15 border-amber-400/70 shadow-lg shadow-amber-500/15'
              : 'bg-sky-500/15 border-sky-400/70 shadow-lg shadow-sky-500/15'
            : isUserInvolved
              ? 'bg-emerald-500/10 border-emerald-400/40'
              : 'bg-slate-900/75 border-white/10'
          }`}
      >
        {[
          { club: home, score: m.homeScore, id: m.homeClubId },
          { club: away, score: m.awayScore, id: m.awayClubId },
        ].map((side, idx) => {
          const isWinner = m.played && m.winnerId === side.id;
          const isUser = save && side.id === save.userClubId;
          const flag = side.id ? NATIONAL_FLAG_MAP[side.id] : '';
          return (
            <div
              key={idx}
              className={`flex items-center justify-between py-1 px-1.5 rounded-lg text-xs ${idx === 0 ? 'mb-1' : ''
                } ${isWinner
                  ? 'bg-white/10 font-black text-white'
                  : m.played
                    ? 'text-slate-400 font-medium'
                    : 'text-slate-200 font-bold'
                }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                {side.club ? (
                  <>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                      style={{ backgroundColor: side.club.emblemColor }}
                    />
                    <span className="truncate">
                      {flag ? `${flag} ` : ''}
                      {getClubName(side.club, useRealNames)}
                    </span>
                    {isUser && (
                      <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/30 text-emerald-300 font-black shrink-0">
                        MY
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-slate-500 italic">TBD</span>
                )}
              </div>
              <span className="ml-2 font-mono text-xs shrink-0">
                {m.played && side.score !== undefined ? side.score : '-'}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  // ============================================================================
  // VIEW 1: TEAM SELECTION (NEW TOURNAMENT)
  // ============================================================================
  if (!save) {
    const selectedCaptain = getCaptain(activeClub);
    return (
      <div
        className={`w-full h-full overflow-y-auto text-white ${isWC
            ? 'bg-gradient-to-br from-[#06181f] via-[#0c1d2e] to-[#1a1305]'
            : 'bg-gradient-to-br from-[#03071e] via-[#0a1438] to-[#0f172a]'
          }`}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setScreen('home')}
                className="p-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div>
                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-black tracking-widest uppercase ${isWC ? 'text-amber-300' : 'text-sky-300'
                    }`}
                >
                  {isWC ? <Globe className="w-3.5 h-3.5" /> : <Trophy className="w-3.5 h-3.5" />}
                  {isWC ? 'FIFA WORLD CUP 2026' : 'UEFA CHAMPIONS LEAGUE'}
                </div>
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                  {isWC ? '월드컵 16강 국가대표 선택' : '챔피언스리그 16강 참가 클럽 선택'}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-300 bg-white/5 border border-white/10 rounded-xl px-3.5 py-2">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>결승 우승 시 3D 트로피 리프트 시네마틱 오픈!</span>
            </div>
          </div>

          {/* League Filter Tabs (UCL only) */}
          {!isWC && (
            <div className="flex flex-wrap gap-2 mb-5">
              <button
                onClick={() => setSelectedLeague('ucl-top')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-black border transition ${selectedLeague === 'ucl-top'
                    ? 'bg-sky-500 text-slate-950 border-sky-300'
                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
              >
                ⭐ 유럽 TOP 16 명문
              </button>
              {LEAGUES.map((lg) => (
                <button
                  key={lg.id}
                  onClick={() => setSelectedLeague(lg.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${selectedLeague === lg.id
                      ? 'bg-sky-500 text-slate-950 border-sky-300'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                    }`}
                >
                  {getLeagueName(lg, useRealNames)}
                </button>
              ))}
            </div>
          )}

          {/* Main Grid: Team Picker + Selected Preview */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Teams Grid */}
            <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {selectableClubs.map((club) => {
                const cap = getCaptain(club);
                const selected = club.id === selectedClubId;
                const flag = NATIONAL_FLAG_MAP[club.id] ?? '';
                return (
                  <button
                    key={club.id}
                    onClick={() => setSelectedClubId(club.id)}
                    className={`group text-left p-3 rounded-2xl border transition flex flex-col justify-between ${selected
                        ? isWC
                          ? 'bg-amber-500/20 border-amber-400 shadow-lg shadow-amber-500/20 scale-[1.02]'
                          : 'bg-sky-500/20 border-sky-400 shadow-lg shadow-sky-500/20 scale-[1.02]'
                        : 'bg-slate-900/65 border-white/10 hover:border-white/25 hover:bg-slate-900/90'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <PlayerPortrait player={cap} club={club} size="sm" />
                      <div className="text-right">
                        <div className="text-[10px] font-bold text-slate-400">OVR</div>
                        <div className="text-lg font-black text-white leading-none">{club.rating}</div>
                      </div>
                    </div>
                    <div>
                      <div className="text-xs sm:text-sm font-black text-white truncate">
                        {flag ? `${flag} ` : ''}
                        {getClubName(club, useRealNames)}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        에이스: {getPlayerName(cap, useRealNames)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Team Summary + Options */}
            <div className="bg-slate-950/75 border border-white/15 rounded-3xl p-5 flex flex-col justify-between shadow-2xl h-fit sticky top-6">
              <div>
                <div className="flex items-center gap-3.5 pb-4 border-b border-white/10">
                  <PlayerPortrait player={selectedCaptain} club={activeClub} size="lg" />
                  <div>
                    <div className="text-xs font-black tracking-wider uppercase text-amber-300">
                      SELECTED TEAM
                    </div>
                    <div className="text-xl font-black text-white mt-0.5">
                      {NATIONAL_FLAG_MAP[activeClub.id] ? `${NATIONAL_FLAG_MAP[activeClub.id]} ` : ''}
                      {getClubName(activeClub, useRealNames)}
                    </div>
                    <div className="text-xs text-slate-300 mt-0.5">
                      팀 평점 <span className="font-black text-emerald-300">{activeClub.rating}</span> · 포메이션{' '}
                      <span className="font-bold text-white">{activeClub.defaultFormation}</span>
                    </div>
                  </div>
                </div>

                {/* Key Stars */}
                <div className="mt-4">
                  <div className="text-xs font-bold text-slate-400 mb-2">핵심 스쿼드</div>
                  <div className="space-y-1.5">
                    {[...activeClub.roster]
                      .sort((a, b) => b.overall - a.overall)
                      .slice(0, 4)
                      .map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between text-xs bg-white/5 rounded-lg px-2.5 py-1.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-white/10 text-sky-300">
                              {p.position}
                            </span>
                            <span className="font-bold text-white">{getPlayerName(p, useRealNames)}</span>
                          </div>
                          <span className="font-black text-amber-300">{p.overall}</span>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Difficulty */}
                <div className="mt-5">
                  <div className="text-xs font-bold text-slate-400 mb-2">AI 난이도</div>
                  <div className="grid grid-cols-2 gap-2">
                    {DIFFICULTIES.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => setDifficulty(d.id)}
                        className={`py-2 rounded-xl text-xs font-black border transition ${difficulty === d.id
                            ? isWC
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-sky-400 text-slate-950 border-sky-300'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                          }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Match Half Length */}
                <div className="mt-4">
                  <div className="text-xs font-bold text-slate-400 mb-2">전·후반 경기 시간</div>
                  <div className="grid grid-cols-4 gap-2">
                    {[
                      { sec: 60, label: '1분' },
                      { sec: 120, label: '2분' },
                      { sec: 180, label: '3분' },
                      { sec: 240, label: '4분' },
                    ].map((opt) => (
                      <button
                        key={opt.sec}
                        onClick={() => setHalfDurationSec(opt.sec)}
                        className={`py-1.5 rounded-xl text-xs font-bold border transition ${halfDurationSec === opt.sec
                            ? 'bg-emerald-400 text-slate-950 border-emerald-300 font-black'
                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                          }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                onClick={() => startTournament(kind, selectedClubId, difficulty)}
                className={`mt-6 w-full py-3.5 rounded-2xl font-black text-base flex items-center justify-center gap-2 shadow-xl transition ${isWC
                    ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 hover:brightness-110 shadow-amber-500/25'
                    : 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-500 text-white hover:brightness-110 shadow-sky-500/30'
                  }`}
              >
                <Trophy className="w-5 h-5" />
                16강 토너먼트 시작!
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: ACTIVE 16-TEAM KNOCKOUT BRACKET HUB
  // ============================================================================
  const userClub = getClubById(save.userClubId);
  const homeMatchClub = currentMatch ? getClubById(currentMatch.homeClubId) : null;
  const awayMatchClub = currentMatch ? getClubById(currentMatch.awayClubId) : null;

  return (
    <div
      className={`w-full h-full overflow-y-auto text-white ${isWC
          ? 'bg-gradient-to-br from-[#06181f] via-[#0c1d2e] to-[#1a1305]'
          : 'bg-gradient-to-br from-[#03071e] via-[#0a1438] to-[#0f172a]'
        }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setScreen('home')}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div
                className={`inline-flex items-center gap-1.5 text-xs font-black tracking-widest uppercase ${isWC ? 'text-amber-300' : 'text-sky-300'
                  }`}
              >
                {isWC ? <Globe className="w-3.5 h-3.5" /> : <Trophy className="w-3.5 h-3.5" />}
                {isWC ? 'FIFA WORLD CUP 2026' : 'UEFA CHAMPIONS LEAGUE'}
              </div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl sm:text-2xl font-black">
                  {NATIONAL_FLAG_MAP[userClub.id] ? `${NATIONAL_FLAG_MAP[userClub.id]} ` : ''}
                  {getClubName(userClub, useRealNames)}
                </h1>
                <span
                  className={`text-xs font-black px-2.5 py-0.5 rounded-full border ${save.stage === 'champion'
                      ? 'bg-amber-400/20 border-amber-300 text-amber-200'
                      : save.stage === 'eliminated'
                        ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                        : 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                    }`}
                >
                  {STAGE_LABELS[save.stage]}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => resetTournament(kind)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/40 text-xs font-bold text-slate-300 hover:text-rose-200 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            새 토너먼트 시작
          </button>
        </div>

        {/* Road to the Final Visual Progress Stepper + Championship BP Prize Tracker */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['round16', '16강'],
                ['quarter', '8강'],
                ['semi', '4강'],
                ['final', '결승'],
                ['champion', '🏆 우승'],
              ] as const
            ).map(([stKey, lbl], idx) => {
              const order = ['round16', 'quarter', 'semi', 'final', 'champion'];
              const curIdx = order.indexOf(save.stage);
              const passed = curIdx >= idx;
              return (
                <React.Fragment key={stKey}>
                  <span
                    className={`rounded-lg px-2.5 py-1 font-black ${
                      save.stage === stKey
                        ? 'bg-amber-400 text-slate-950 shadow'
                        : passed
                        ? 'bg-emerald-500/25 text-emerald-300'
                        : 'bg-white/5 text-slate-500'
                    }`}
                  >
                    {lbl}
                  </span>
                  {idx < 4 && <span className="text-slate-600">→</span>}
                </React.Fragment>
              );
            })}
          </div>
          <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 font-mono text-[11px] font-black text-amber-300">
            💰 우승 보너스 +100,000 BP
          </span>
        </div>

        {/* Hero Banner: Champion / Eliminated / Next Match */}
        {save.stage === 'champion' && (
          <div className="mb-6 rounded-3xl border border-amber-300/60 bg-gradient-to-r from-amber-500/20 via-yellow-500/15 to-amber-600/20 p-6 flex flex-col md:flex-row items-center justify-between gap-5 shadow-2xl shadow-amber-500/15">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-300 to-yellow-600 flex items-center justify-center text-slate-950 shadow-xl">
                <Crown className="w-9 h-9" />
              </div>
              <div>
                <div className="text-xs font-black tracking-[0.2em] uppercase text-amber-300">
                  {isWC ? 'WORLD CHAMPIONS!' : 'CHAMPIONS OF EUROPE!'}
                </div>
                <h2 className="text-2xl sm:text-3xl font-black text-white mt-0.5">
                  {NATIONAL_FLAG_MAP[userClub.id] ? `${NATIONAL_FLAG_MAP[userClub.id]} ` : ''}
                  {getClubName(userClub, useRealNames)} 최종 우승!
                </h2>
                <p className="text-sm text-amber-100/80 mt-1">
                  16강부터 결승까지 모든 상대를 제압하고 영광의 트로피를 들어 올렸습니다!
                </p>
              </div>
            </div>
            <button
              onClick={handleWatchCeremony}
              className="shrink-0 px-6 py-4 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 text-slate-950 font-black text-base flex items-center gap-2.5 shadow-xl shadow-amber-500/30 hover:scale-105 transition"
            >
              <Trophy className="w-5 h-5" />
              3D 우승 트로피 세리머니 보기
            </button>
          </div>
        )}

        {save.stage === 'eliminated' && (
          <div className="mb-6 rounded-3xl border border-rose-400/40 bg-rose-950/35 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <div className="text-xs font-black uppercase tracking-widest text-rose-300">
                ELIMINATED
              </div>
              <h2 className="text-xl font-black text-white mt-0.5">
                아쉽게 토너먼트에서 탈락했습니다.
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                새로운 토너먼트를 시작해 다시 우승에 도전해보세요!
              </p>
            </div>
            <button
              onClick={() => resetTournament(kind)}
              className="px-5 py-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-black text-sm flex items-center gap-2 transition"
            >
              <RotateCcw className="w-4 h-4" />
              다시 도전하기
            </button>
          </div>
        )}

        {currentMatch && homeMatchClub && awayMatchClub && (
          <div className="mb-6 rounded-3xl border border-white/15 bg-slate-950/75 backdrop-blur-md p-5 shadow-2xl">
            <div className="flex flex-col lg:flex-row items-center justify-between gap-5">
              {/* Matchup Display */}
              <div className="flex items-center justify-center gap-4 sm:gap-7 flex-1">
                <div className="flex items-center gap-3 text-right">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">HOME</div>
                    <div className="text-base sm:text-xl font-black text-white">
                      {NATIONAL_FLAG_MAP[homeMatchClub.id] ? `${NATIONAL_FLAG_MAP[homeMatchClub.id]} ` : ''}
                      {getClubName(homeMatchClub, useRealNames)}
                    </div>
                    <div className="text-xs text-emerald-300 font-bold">OVR {homeMatchClub.rating}</div>
                  </div>
                  <FCPlayerCard
                    player={getCaptain(homeMatchClub)}
                    club={homeMatchClub}
                    useRealNames={useRealNames}
                    enhanceLevel={5}
                    size="sm"
                    badgeLabel="HOME CAP"
                  />
                </div>

                <div className="flex flex-col items-center">
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-black tracking-wider ${save.stage === 'final'
                        ? 'bg-amber-400 text-slate-950'
                        : isWC
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-sky-500/20 text-sky-300'
                      }`}
                  >
                    {save.stage === 'final' ? '🏆 FINAL' : STAGE_LABELS[save.stage].split(' ')[0]}
                  </span>
                  <span className="text-2xl font-black text-slate-500 mt-1">VS</span>
                </div>

                <div className="flex items-center gap-3 text-left">
                  <FCPlayerCard
                    player={getCaptain(awayMatchClub)}
                    club={awayMatchClub}
                    useRealNames={useRealNames}
                    enhanceLevel={5}
                    size="sm"
                    badgeLabel="AWAY CAP"
                  />
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">AWAY</div>
                    <div className="text-base sm:text-xl font-black text-white">
                      {NATIONAL_FLAG_MAP[awayMatchClub.id] ? `${NATIONAL_FLAG_MAP[awayMatchClub.id]} ` : ''}
                      {getClubName(awayMatchClub, useRealNames)}
                    </div>
                    <div className="text-xs text-sky-300 font-bold">OVR {awayMatchClub.rating}</div>
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex flex-col items-center lg:items-end gap-2.5">
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                  {(
                    [
                      ['day', '☀️ 14시'],
                      ['evening', '🌅 19시'],
                      ['night', '🌙 야간'],
                    ] as const
                  ).map(([tId, lbl]) => (
                    <button
                      key={tId}
                      onClick={() => setMatchTimeOfDay(tId)}
                      className={`px-2 py-1 rounded-lg font-bold border transition ${
                        matchTimeOfDay === tId
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                  <span className="text-slate-600">|</span>
                  {(
                    [
                      ['clear', '✨ 쾌청'],
                      ['humid', '💧 습함'],
                      ['rain', '🌧️ 우천'],
                      ['snow', '❄️ 설원'],
                    ] as const
                  ).map(([wId, lbl]) => (
                    <button
                      key={wId}
                      onClick={() => setMatchWeather(wId)}
                      className={`px-2 py-1 rounded-lg font-bold border transition ${
                        matchWeather === wId
                          ? 'bg-sky-400 text-slate-950 border-sky-300'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {/* Mid-Tournament Adjustable Match Half Length (1분 / 2분 / 3분 / 4분) */}
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                  <span className="text-slate-400 font-bold">⏱️ 전·후반:</span>
                  {[
                    { sec: 60, label: '1분' },
                    { sec: 120, label: '2분' },
                    { sec: 180, label: '3분' },
                    { sec: 240, label: '4분' },
                  ].map((opt) => (
                    <button
                      key={opt.sec}
                      onClick={() => setHalfDurationSec(opt.sec)}
                      className={`px-2.5 py-1 rounded-lg font-black border transition ${
                        halfDurationSec === opt.sec
                          ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <span className="text-slate-600">|</span>
                  <span className="text-slate-400 font-bold">📐 포메이션:</span>
                  {ALL_FORMATIONS.map((fm) => (
                    <button
                      key={fm}
                      onClick={() => setUserFormation(fm)}
                      className={`px-2 py-1 rounded-lg font-mono font-black border transition ${
                        userFormation === fm
                          ? 'bg-sky-400 text-slate-950 border-sky-300'
                          : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      {fm}
                    </button>
                  ))}
                  <button
                    onClick={() => setShowTacticsBoard((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg font-black border transition ${
                      showTacticsBoard
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/5 text-amber-200 border-amber-400/35 hover:bg-amber-500/15'
                    }`}
                  >
                    📋 전술보드 {showTacticsBoard ? '접기' : '열기'}
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    onClick={handlePlayMatch}
                    className={`px-6 py-3.5 rounded-2xl font-black text-sm sm:text-base flex items-center gap-2 shadow-xl transition hover:scale-[1.02] ${isWC
                        ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-amber-500/25'
                        : 'bg-gradient-to-r from-sky-400 to-blue-600 text-white shadow-sky-500/25'
                      }`}
                  >
                    <Play className="w-5 h-5 fill-current" />
                    3D 경기 직접 플레이
                  </button>
                  <button
                    onClick={handleQuickSim}
                    className="px-4 py-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 font-bold text-sm text-slate-100 flex items-center gap-2 transition"
                  >
                    <FastForward className="w-4 h-4" />
                    빠른 시뮬레이션
                  </button>
                </div>
              </div>
            </div>
            {showTacticsBoard && (
              <div className="mt-4 flex justify-center border-t border-white/10 pt-4">
                <FormationPitchBoard
                  homeClub={homeMatchClub}
                  awayClub={awayMatchClub}
                  homeFormation={
                    currentMatch.homeClubId === save.userClubId
                      ? userFormation
                      : homeMatchClub.defaultFormation
                  }
                  awayFormation={
                    currentMatch.awayClubId === save.userClubId
                      ? userFormation
                      : awayMatchClub.defaultFormation
                  }
                  useRealNames={useRealNames}
                />
              </div>
            )}
          </div>
        )}

        {/* Full 16-Team Knockout Bracket */}
        <div className="bg-slate-950/60 border border-white/10 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-200 flex items-center gap-2">
              <Flame className="w-4 h-4 text-amber-400" />
              토너먼트 대진표 (16강 → 8강 → 4강 → 결승)
            </h3>
            <span className="text-xs text-slate-400">
              단판 승부 · 무승부 시 승부차기(PK) 자동 결정
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-center">
            {/* Round of 16 */}
            <div className="space-y-2.5">
              <div className="text-xs font-black text-center text-slate-400 uppercase tracking-wider pb-1 border-b border-white/10">
                16강 (Round of 16)
              </div>
              {save.round16.map((m) => renderMatchCard(m, 'round16'))}
            </div>

            {/* Quarter-Finals */}
            <div className="space-y-6">
              <div className="text-xs font-black text-center text-slate-400 uppercase tracking-wider pb-1 border-b border-white/10">
                8강 (Quarter-Finals)
              </div>
              {save.quarter.map((m) => renderMatchCard(m, 'quarter'))}
            </div>

            {/* Semi-Finals */}
            <div className="space-y-12">
              <div className="text-xs font-black text-center text-slate-400 uppercase tracking-wider pb-1 border-b border-white/10">
                4강 (Semi-Finals)
              </div>
              {save.semi.map((m) => renderMatchCard(m, 'semi'))}
            </div>

            {/* Final */}
            <div className="space-y-4">
              <div className="text-xs font-black text-center text-amber-300 uppercase tracking-wider pb-1 border-b border-amber-400/30">
                🏆 결승전 (FINAL)
              </div>
              {save.final.map((m) => renderMatchCard(m, 'final'))}
              {save.final[0]?.winnerId && (
                <div className="rounded-2xl bg-gradient-to-b from-amber-400/20 to-amber-600/10 border border-amber-300/50 p-3.5 text-center">
                  <div className="text-[10px] font-black tracking-widest uppercase text-amber-300">
                    TOURNAMENT WINNER
                  </div>
                  <div className="text-base font-black text-white mt-1">
                    {NATIONAL_FLAG_MAP[save.final[0].winnerId]
                      ? `${NATIONAL_FLAG_MAP[save.final[0].winnerId]} `
                      : '🏆 '}
                    {getClubName(getClubById(save.final[0].winnerId), useRealNames)}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
