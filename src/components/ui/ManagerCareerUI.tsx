import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Play,
  FastForward,
  Trophy,
  Users,
  ShoppingCart,
  GraduationCap,
  Search,
  Trash2,
  Smartphone,
  Clock,
  AlertTriangle,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import {
  LEAGUES,
  LEAGUE_MAP,
  getAllPlayersWithClub,
  getClubById,
  getClubName,
  getLeagueName,
  getPlayerName,
} from '../../data/leagues';
import { FormationId, LeagueId, Position, TacticId } from '../../types/game';
import { TACTICS } from '../../systems/ai/formations';
import { getPlayerTraits, TRAIT_MAP } from '../../systems/traits/playerTraits';
import { PlayerPortrait } from './PlayerPortrait';
import { FootballPhoneModal } from './FootballPhoneModal';
import { FCPlayerCard } from './FCPlayerCard';
import { FormationPitchBoard } from './FormationPitchBoard';

export const ManagerCareerSelect: React.FC = () => {
  const { setScreen, createManagerCareer, useRealNames } = useGameStore();
  const [leagueId, setLeagueId] = useState<LeagueId>('kleague1');
  const clubs = LEAGUE_MAP[leagueId].clubs;

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#070b12] p-6">
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setScreen('home')}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" /> 메인 메뉴
          </button>
          <h2 className="flex items-center gap-2 text-xl font-black text-white">
            <Briefcase className="h-5 w-5 text-amber-400" /> 감독 커리어 — 부임할 구단 선택
          </h2>
          <div className="w-24" />
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {LEAGUES.map((lg) => (
            <button
              key={lg.id}
              onClick={() => setLeagueId(lg.id)}
              className={`rounded-xl px-4 py-2 text-xs font-black transition ${
                leagueId === lg.id
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {getLeagueName(lg, useRealNames)} ({lg.clubs.length})
            </button>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {clubs.map((c) => (
            <button
              key={c.id}
              onClick={() => createManagerCareer(c.id)}
              className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#0d1526] p-4 text-left transition hover:border-amber-400 hover:bg-[#131f38]"
            >
              <div className="flex items-center gap-3">
                <span
                  className="h-10 w-2.5 rounded-full"
                  style={{ backgroundColor: c.emblemColor }}
                />
                <div>
                  <div className="text-sm font-black text-white">
                    {getClubName(c, useRealNames)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {c.stadium} · {c.defaultFormation}
                  </div>
                  <div className="mt-1 text-xs font-bold text-emerald-400">
                    이적 예산 €{c.budget}M
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-white/5 px-3 py-1.5 text-center">
                <div className="text-[10px] text-slate-400">OVR</div>
                <div className="font-mono text-lg font-black text-amber-300">{c.rating}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const ManagerCareerHub: React.FC = () => {
  const {
    managerCareer,
    useRealNames,
    setScreen,
    startMatch,
    setManagerFormation,
    setManagerTactic,
    setManagerRole,
    autoPickBestManagerXI,
    swapManagerPlayers,
    buyPlayerInManager,
    sellPlayerInManager,
    promoteYouthPlayer,
    scoutWonderkidInManager,
    resolveUnhappyPlayer,
    setManagerPressTone,
    simManagerNextMatch,
    enhanceManagerPlayer,
    resetManagerCareer,
  } = useGameStore();

  const [tab, setTab] = useState<'season' | 'squad' | 'market' | 'youth' | 'enhance'>('season');
  const [enhanceTargetId, setEnhanceTargetId] = useState<string | null>(null);
  const [enhanceResult, setEnhanceResult] = useState<{ success: boolean; text: string } | null>(null);
  const [selectedSwapId, setSelectedSwapId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [marketLeague, setMarketLeague] = useState<'all' | LeagueId>('all');
  const [marketPos, setMarketPos] = useState<'all' | Position>('all');
  const [marketNotice, setMarketNotice] = useState<string | null>(null);
  const [showPhone, setShowPhone] = useState(false);
  const [deadlineHour, setDeadlineHour] = useState<number | null>(null); // 18..24 when active
  const [deadlineLog, setDeadlineLog] = useState<string[]>([]);

  const allMarketPlayers = useMemo(() => getAllPlayersWithClub(), []);

  if (!managerCareer) return <ManagerCareerSelect />;

  const myClub = getClubById(managerCareer.clubId);
  const myLeague = LEAGUE_MAP[managerCareer.leagueId];

  const nextFixture = managerCareer.fixtures.find(
    (f) =>
      f.round === managerCareer.currentRound &&
      !f.played &&
      (f.homeClubId === myClub.id || f.awayClubId === myClub.id)
  );

  const filteredMarket = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMarketPlayers
      .filter(({ player, club }) => {
        if (club.id === myClub.id) return false;
        if (marketLeague !== 'all' && club.leagueId !== marketLeague) return false;
        if (marketPos !== 'all' && player.position !== marketPos) return false;
        if (q) {
          const pName = getPlayerName(player, useRealNames).toLowerCase();
          const cName = getClubName(club, useRealNames).toLowerCase();
          return pName.includes(q) || cName.includes(q);
        }
        return true;
      })
      .sort((a, b) => b.player.overall - a.player.overall)
      .slice(0, 40);
  }, [allMarketPlayers, searchQuery, marketLeague, marketPos, myClub.id, useRealNames]);

  const playNextLeagueMatch = () => {
    if (!nextFixture) return;
    const isUserHome = nextFixture.homeClubId === myClub.id;
    startMatch({
      mode: 'manager-career',
      homeClubId: nextFixture.homeClubId,
      awayClubId: nextFixture.awayClubId,
      userTeam: isUserHome ? 'home' : 'away',
      homeFormation: isUserHome
        ? managerCareer.formation
        : getClubById(nextFixture.homeClubId).defaultFormation,
      awayFormation: !isUserHome
        ? managerCareer.formation
        : getClubById(nextFixture.awayClubId).defaultFormation,
      difficulty: 'professional',
      halfDurationSec: 180,
      timeOfDay: managerCareer.currentRound % 2 === 0 ? 'night' : 'day',
      isCupMatch: false,
    });
  };

  const playCupMatch = () => {
    const pool = myLeague.clubs.filter((c) => c.id !== myClub.id);
    const cupOpp = pool[Math.floor(Math.random() * pool.length)];
    startMatch({
      mode: 'manager-career',
      homeClubId: myClub.id,
      awayClubId: cupOpp.id,
      userTeam: 'home',
      homeFormation: managerCareer.formation,
      awayFormation: cupOpp.defaultFormation,
      difficulty: 'professional',
      halfDurationSec: 180,
      timeOfDay: 'night',
      isCupMatch: true,
    });
  };

  const starters = managerCareer.startingIds
    .map((id) => managerCareer.customRoster.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));
  const bench = managerCareer.customRoster.filter(
    (p) => !managerCareer.startingIds.includes(p.id)
  );

  const handleSwapClick = (id: string) => {
    if (!selectedSwapId) {
      setSelectedSwapId(id);
    } else {
      swapManagerPlayers(selectedSwapId, id);
      setSelectedSwapId(null);
    }
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#070b12] p-6">
      <div className="mx-auto w-full max-w-6xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setScreen('home')}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" /> 메인
            </button>
            <span
              className="h-9 w-2.5 rounded-full"
              style={{ backgroundColor: myClub.emblemColor }}
            />
            <div>
              <div className="text-[11px] font-black text-amber-400">
                MANAGER CAREER · {getLeagueName(myLeague, useRealNames)} · ROUND{' '}
                {managerCareer.currentRound}
              </div>
              <h2 className="text-xl font-black text-white">
                {getClubName(myClub, useRealNames)} 감독실
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setShowPhone(true)}
              className="flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-black text-sky-200 hover:bg-sky-500/25"
            >
              <Smartphone className="h-3.5 w-3.5" /> SNS / 발롱도르
            </button>
            <button
              onClick={() => {
                setDeadlineHour(18);
                setDeadlineLog(['⏰ 18:00 — 이적시장 마감까지 6시간! 유럽 전역이 요동치고 있습니다!']);
              }}
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-black text-amber-200 hover:bg-amber-500/30"
            >
              <Clock className="h-3.5 w-3.5" /> 데드라인 데이
            </button>
            <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-right">
              <div className="text-[10px] font-bold text-purple-300">팀 사기</div>
              <div className="font-mono text-sm font-black text-white">
                {managerCareer.teamMorale ?? 78}%
              </div>
            </div>
            <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-right">
              <div className="text-[10px] font-bold text-sky-300">보드진 신뢰</div>
              <div className="font-mono text-sm font-black text-white">
                {managerCareer.boardTrust ?? 75}%
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1.5 text-right">
              <div className="text-[10px] font-bold text-emerald-300">이적 예산</div>
              <div className="font-mono text-sm font-black text-white">
                €{managerCareer.budget.toFixed(1)}M
              </div>
            </div>
            <button
              onClick={resetManagerCareer}
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-rose-300 hover:bg-rose-500/20"
              title="새 감독 커리어"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Board Sack Ultimatum Emergency Banner */}
        {managerCareer.ultimatum && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-rose-500 bg-rose-950/50 px-5 py-3.5 shadow-[0_0_30px_rgba(244,63,94,0.3)]">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-6 w-6 animate-bounce text-rose-400" />
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-rose-300">
                  🚨 구단주 긴급 경질 최후통첩 (SACK ULTIMATUM)
                </div>
                <div className="text-sm font-black text-white">
                  남은 {managerCareer.ultimatum.matchesLeft}경기 내 승점 {managerCareer.ultimatum.pointsNeeded}점 확보 필수! (현재{' '}
                  <span className="text-amber-300">
                    {managerCareer.ultimatum.pointsEarned} / {managerCareer.ultimatum.pointsNeeded}점
                  </span>
                  )
                </div>
              </div>
            </div>
            <span className="rounded-full bg-rose-500 px-3 py-1 text-xs font-black text-white">
              미달성 시 경질 위기
            </span>
          </div>
        )}

        {/* Unhappy Bench Veteran 1:1 Meeting Alert */}
        {managerCareer.unhappyPlayer && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-950/30 px-4 py-3 text-xs">
            <div>
              <div className="font-black text-amber-300">
                🗣️ 라커룸 긴급 면담 요청 — {managerCareer.unhappyPlayer.playerName}
              </div>
              <div className="mt-0.5 text-slate-200">{managerCareer.unhappyPlayer.reason}</div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => resolveUnhappyPlayer('promise')}
                className="rounded-lg bg-emerald-500 px-3 py-1.5 font-black text-slate-950 hover:bg-emerald-400"
              >
                선발 기회 약속 (+사기)
              </button>
              <button
                onClick={() => resolveUnhappyPlayer('team-first')}
                className="rounded-lg bg-sky-500 px-3 py-1.5 font-black text-slate-950 hover:bg-sky-400"
              >
                팀 우선 설득
              </button>
              <button
                onClick={() => resolveUnhappyPlayer('sell')}
                className="rounded-lg bg-white/10 px-3 py-1.5 font-bold text-slate-200 hover:bg-white/20"
              >
                이적 허용
              </button>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-b border-white/10 pb-3">
          {[
            ['season', '시즌 & 순위표', Trophy],
            ['squad', '스쿼드 & 전술', Users],
            ['market', '6대 리그 이적시장', ShoppingCart],
            ['youth', '유스 아카데미', GraduationCap],
            ['enhance', '⚡ FC 선수 강화 (+1~+8)', Sparkles],
          ].map(([id, label, IconComp]) => {
            const Icon = IconComp as React.FC<{ className?: string }>;
            return (
              <button
                key={String(id)}
                onClick={() => setTab(id as typeof tab)}
                className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black transition ${
                  tab === id
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Icon className="h-4 w-4" />
                {String(label)}
              </button>
            );
          })}
        </div>

        {/* TAB 1: SEASON & STANDINGS */}
        {tab === 'season' && (
          <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Next Match & Cup */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-400/30 bg-[#0d1828] p-5">
                <div className="text-xs font-black text-emerald-400">
                  다음 리그 경기 (ROUND {managerCareer.currentRound})
                </div>
                {nextFixture ? (
                  <>
                    <div className="mt-3 flex items-center justify-between text-sm font-black text-white">
                      <span>
                        {getClubName(getClubById(nextFixture.homeClubId), useRealNames)}
                        {nextFixture.homeClubId === myClub.id && (
                          <span className="ml-1 text-[10px] text-emerald-400">(내 팀·홈)</span>
                        )}
                      </span>
                      <span className="text-xs text-slate-400">VS</span>
                      <span>
                        {getClubName(getClubById(nextFixture.awayClubId), useRealNames)}
                        {nextFixture.awayClubId === myClub.id && (
                          <span className="ml-1 text-[10px] text-emerald-400">(내 팀·원정)</span>
                        )}
                      </span>
                    </div>
                    {/* Pre-Match Opposition Scouting Report & Key Threat Alert */}
                    {(() => {
                      const oppId =
                        nextFixture.homeClubId === myClub.id
                          ? nextFixture.awayClubId
                          : nextFixture.homeClubId;
                      const oppClub = getClubById(oppId);
                      const threat = [...oppClub.roster]
                        .filter((p) => p.position !== 'GK')
                        .sort((a, b) => b.overall - a.overall)[0];
                      if (!threat) return null;
                      const topTraitId = getPlayerTraits(threat)[0];
                      const traitMeta = topTraitId ? TRAIT_MAP[topTraitId] : null;
                      const recTac: TacticId = oppClub.rating >= myClub.rating + 3 ? 3 : 1;
                      return (
                        <div className="mt-3 rounded-xl border border-sky-400/25 bg-black/40 p-2.5 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="font-black text-sky-300">🔍 상대 전력 스카우트 리포트</span>
                            <button
                              onClick={() => setManagerTactic(recTac)}
                              className="rounded bg-sky-500/20 px-2 py-0.5 text-[10px] font-black text-sky-200 hover:bg-sky-500/35"
                            >
                              추천 전술 적용 ({TACTICS[recTac].name})
                            </button>
                          </div>
                          <div className="mt-1 text-slate-300">
                            경계 대상 1호:{' '}
                            <strong className="text-amber-300">
                              {getPlayerName(threat, useRealNames)} (OVR {threat.overall} · {threat.position})
                            </strong>
                            {traitMeta && (
                              <span className="ml-1.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-200">
                                {traitMeta.icon} {traitMeta.name} 주의!
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                    <div className="mt-4 flex gap-2">
                      <button
                        onClick={playNextLeagueMatch}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
                      >
                        <Play className="h-4 w-4 fill-slate-950" /> 3D 직접 플레이
                      </button>
                      <button
                        onClick={simManagerNextMatch}
                        className="flex items-center gap-1 rounded-xl bg-white/10 px-3 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                      >
                        <FastForward className="h-4 w-4" /> 빠른 시뮬
                      </button>
                    </div>

                    {/* Pre-Match Rival Manager Press Conference Mind-Games */}
                    <div className="mt-3.5 rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
                      <div className="flex items-center gap-1.5 font-black text-amber-300">
                        <MessageSquare className="h-3.5 w-3.5" /> 🎤 사전 기자회견 — 상대 감독 도발 대응
                      </div>
                      <p className="mt-1 text-[11px] italic text-slate-300">
                        상대 감독: &ldquo;우리 전술을 막을 수 있다고? 경기장에서 실력 차이를 보여주겠다!&rdquo;
                      </p>
                      <div className="mt-2 grid grid-cols-3 gap-1.5 text-[10px]">
                        {(
                          [
                            ['aggressive', '🔥 강하게 맞대응'],
                            ['humble', '🤝 겸손하게 존중'],
                            ['tactical', '🧠 전술 자신감'],
                          ] as const
                        ).map(([tone, lbl]) => (
                          <button
                            key={tone}
                            onClick={() => setManagerPressTone(tone)}
                            className={`rounded-lg py-1.5 font-black transition ${
                              (managerCareer.pressTone ?? 'tactical') === tone
                                ? tone === 'aggressive'
                                  ? 'bg-rose-500 text-white'
                                  : tone === 'humble'
                                  ? 'bg-emerald-400 text-slate-950'
                                  : 'bg-sky-400 text-slate-950'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (() => {
                  const myRank = managerCareer.table.findIndex((r) => r.clubId === myClub.id) + 1;
                  const totalTeams = managerCareer.table.length;
                  const isChampionOrPromo = myRank > 0 && myRank <= 3;
                  const isRelegated = myRank >= totalTeams - 1;
                  return (
                    <div
                      className={`mt-3 rounded-xl border p-4 text-xs ${
                        isRelegated
                          ? 'border-rose-500/60 bg-rose-950/40 text-rose-100'
                          : isChampionOrPromo
                          ? 'border-amber-400/60 bg-amber-950/35 text-amber-100'
                          : 'border-white/15 bg-white/5 text-slate-200'
                      }`}
                    >
                      <div className="text-sm font-black">
                        {myRank === 1
                          ? '🏆 리그 최종 우승 확정! 경기장 전체가 환호로 뒤덮였습니다!'
                          : isChampionOrPromo
                          ? `🎉 최종 ${myRank}위 · 챔피언스리그/승격권 확정!! 선수단이 얼싸안고 환호합니다!`
                          : isRelegated
                          ? `😢 최종 ${myRank}위 · 강등 확정... 선수들이 그라운드에 주저앉아 눈물을 훔칩니다.`
                          : `시즌 종료 — 최종 순위 ${myRank}위`}
                      </div>
                      {myRank === 1 && (
                        <button
                          onClick={() =>
                            useGameStore.getState().openTrophyCeremony({
                              tournamentKind: 'champions-league',
                              title: `${getLeagueName(myLeague, useRealNames)} CHAMPIONS`,
                              subtitle: '리그 우승 트로피 세리머니 & 퍼레이드',
                              clubId: myClub.id,
                              finalScoreText: `최종 1위`,
                              opponentName: '리그 전 구단 제패',
                            })
                          }
                          className="mt-2.5 w-full rounded-xl bg-amber-400 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
                        >
                          🏆 리그 우승 3D 트로피 & 버스 퍼레이드 보기!
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Squad Key Aces Top-3 Card */}
              <div className="rounded-2xl border border-emerald-400/20 bg-[#0c1526] p-4">
                <div className="mb-2.5 flex items-center justify-between text-xs font-black text-emerald-300">
                  <span>⭐ 팀 핵심 에이스 TOP 3</span>
                  <span className="font-mono text-[10px] text-slate-400">
                    평균 OVR{' '}
                    {Math.round(
                      starters.reduce((s, p) => s + p.overall, 0) / Math.max(1, starters.length)
                    )}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {[...starters]
                    .sort((a, b) => b.overall - a.overall)
                    .slice(0, 3)
                    .map((ace, idx) => {
                      const enh = managerCareer.playerEnhancements?.[ace.id] ?? 1;
                      return (
                        <div
                          key={ace.id}
                          className="flex items-center justify-between rounded-xl border border-white/10 bg-black/35 px-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-black text-amber-300">
                              #{idx + 1}
                            </span>
                            <PlayerPortrait player={ace} club={myClub} size="xs" />
                            <div>
                              <div className="font-bold text-white">
                                {getPlayerName(ace, useRealNames)}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {ace.position} · +{enh} 강화
                              </div>
                            </div>
                          </div>
                          <span className="rounded-lg bg-emerald-500/20 px-2 py-0.5 font-mono text-xs font-black text-emerald-300">
                            OVR {ace.overall}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>

              {/* Domestic Cup Card */}
              <div className="rounded-2xl border border-amber-400/25 bg-[#121626] p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-amber-300">국내 컵 대회 (CUP)</span>
                  <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                    {managerCareer.cupStage}
                  </span>
                </div>
                {managerCareer.cupStage !== 'Champion' &&
                managerCareer.cupStage !== 'Eliminated' ? (
                  <button
                    onClick={playCupMatch}
                    className="mt-3 w-full rounded-xl bg-amber-400 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300"
                  >
                    컵 토너먼트 경기 출전 (승리 상금 €5M)
                  </button>
                ) : managerCareer.cupStage === 'Champion' ? (
                  <div className="mt-2 space-y-2">
                    <div className="text-xs font-bold text-amber-200">
                      축하합니다! 이번 시즌 컵 대회 우승! 🏆
                    </div>
                    <button
                      onClick={() =>
                        useGameStore.getState().openTrophyCeremony({
                          tournamentKind: 'cup',
                          title: 'DOMESTIC FA CUP',
                          subtitle: '감독 커리어 컵 대회 우승',
                          clubId: managerCareer.clubId,
                          finalScoreText: 'FINAL WIN',
                          opponentName: '결승 상대 구단',
                        })
                      }
                      className="w-full rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 py-2 text-xs font-black text-slate-950 hover:brightness-110"
                    >
                      🏆 3D 우승 트로피 세리머니 보기
                    </button>
                  </div>
                ) : (
                  <div className="mt-2 text-xs text-slate-400">
                    이번 시즌 컵 대회에서 탈락했습니다.
                  </div>
                )}
              </div>

              {/* Activity Log */}
              <div className="rounded-2xl border border-white/10 bg-[#0d1526] p-4">
                <div className="text-xs font-black text-slate-300">구단 최근 소식</div>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-400">
                  {managerCareer.transferHistory.slice(0, 5).map((item, idx) => (
                    <li key={idx} className="truncate">
                      • {item}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Press Reactions & Transfer Market Rumors */}
              <div className="rounded-2xl border border-sky-400/20 bg-[#0c1628] p-4">
                <div className="text-xs font-black text-sky-300">📰 언론 반응 & 이적 루머</div>
                <ul className="mt-2 space-y-1.5 text-xs text-slate-300">
                  {[...(managerCareer.mediaFeed ?? []), ...(managerCareer.transferRumors ?? [])]
                    .slice(0, 4)
                    .map((item, idx) => (
                      <li key={idx} className="rounded-lg bg-white/5 px-2.5 py-1.5 leading-snug">
                        {item}
                      </li>
                    ))}
                  {!(managerCareer.mediaFeed?.length || managerCareer.transferRumors?.length) && (
                    <li className="text-slate-500">
                      경기를 진행하면 현지 언론 반응과 이적시장 루머가 실시간 업데이트됩니다.
                    </li>
                  )}
                </ul>
              </div>
            </div>

            {/* League Table */}
            <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-[#0d1526] p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-black text-white">
                  {getLeagueName(myLeague, useRealNames)} 실시간 순위표
                </span>
                <div className="flex gap-2 text-[10px] font-bold">
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">
                    ⬆️ 우승/승격·UCL권 (1~3위)
                  </span>
                  <span className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-300">
                    ⬇️ 강등권 (하위 2팀)
                  </span>
                </div>
              </div>
              <div className="max-h-[430px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-[#0d1526] text-[11px] text-slate-400">
                    <tr className="border-b border-white/10">
                      <th className="py-2">#</th>
                      <th className="py-2">구단</th>
                      <th className="py-2 text-center">경기</th>
                      <th className="py-2 text-center">승</th>
                      <th className="py-2 text-center">무</th>
                      <th className="py-2 text-center">패</th>
                      <th className="py-2 text-center">득실</th>
                      <th className="py-2 text-right">승점</th>
                    </tr>
                  </thead>
                  <tbody>
                    {managerCareer.table.map((row, idx) => {
                      const c = getClubById(row.clubId);
                      const isMe = c.id === myClub.id;
                      const isTopZone = idx < 3;
                      const isRelZone = idx >= managerCareer.table.length - 2;
                      return (
                        <tr
                          key={row.clubId}
                          className={`border-b border-white/5 ${
                            isMe
                              ? 'bg-emerald-500/20 font-bold text-white'
                              : isRelZone
                              ? 'bg-rose-500/10 text-rose-100'
                              : isTopZone
                              ? 'bg-sky-500/5 text-slate-200'
                              : 'text-slate-300'
                          }`}
                        >
                          <td className="py-2 font-mono">
                            <span
                              className={
                                isTopZone
                                  ? 'font-black text-emerald-400'
                                  : isRelZone
                                  ? 'font-black text-rose-400'
                                  : ''
                              }
                            >
                              {idx + 1}
                            </span>
                          </td>
                          <td className="py-2 flex items-center gap-2">
                            <span
                              className="h-3 w-1.5 rounded-full"
                              style={{ backgroundColor: c.emblemColor }}
                            />
                            {getClubName(c, useRealNames)}
                          </td>
                          <td className="py-2 text-center font-mono">{row.played}</td>
                          <td className="py-2 text-center font-mono">{row.won}</td>
                          <td className="py-2 text-center font-mono">{row.drawn}</td>
                          <td className="py-2 text-center font-mono">{row.lost}</td>
                          <td className="py-2 text-center font-mono">{row.gf - row.ga}</td>
                          <td className="py-2 text-right font-mono font-black text-amber-300">
                            {row.pts}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SQUAD & TACTICS */}
        {tab === 'squad' && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#0d1526] p-4">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-300">포메이션:</span>
                {(['4-3-3', '4-4-2', '4-2-3-1'] as FormationId[]).map((f) => (
                  <button
                    key={f}
                    onClick={() => setManagerFormation(f)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-black ${
                      managerCareer.formation === f
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-300">기본 전술:</span>
                {([1, 2, 3, 4] as TacticId[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setManagerTactic(t)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                      managerCareer.tactic === t
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    {TACTICS[t].name}
                  </button>
                ))}
              </div>
            </div>

            {/* Captain & Set-Piece Taker Role Assignments (C / PK / FK / CK) */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-amber-400/25 bg-[#0b1324] p-4 md:grid-cols-4">
              {(
                [
                  ['captainId', '© 주장 (완장)'],
                  ['penaltyTakerId', '🎯 PK 전담 키커'],
                  ['freeKickTakerId', '📐 프리킥 전담'],
                  ['cornerTakerId', '🚩 코너킥 전담'],
                ] as const
              ).map(([roleKey, label]) => (
                <div key={roleKey}>
                  <div className="mb-1 text-[11px] font-black text-amber-300">{label}</div>
                  <select
                    value={managerCareer.roles?.[roleKey] ?? ''}
                    onChange={(e) => setManagerRole(roleKey, e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-black/50 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-amber-400"
                  >
                    <option value="">자동 최적 선수</option>
                    {starters
                      .filter((p) => p.position !== 'GK')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          #{p.number} {getPlayerName(p, useRealNames)} ({p.position} · {p.overall})
                        </option>
                      ))}
                  </select>
                </div>
              ))}
            </div>

            {/* Live 11v11 Interactive Tactical Formation Pitch Board vs Next Opponent */}
            {(() => {
              const oppId = nextFixture
                ? nextFixture.homeClubId === myClub.id
                  ? nextFixture.awayClubId
                  : nextFixture.homeClubId
                : myLeague.clubs.find((c) => c.id !== myClub.id)?.id ?? myClub.id;
              const oppClub = getClubById(oppId);
              const myLiveClub = { ...myClub, roster: managerCareer.customRoster };
              return (
                <div className="flex flex-col items-center rounded-2xl border border-emerald-400/25 bg-[#0a1322] p-4">
                  <div className="mb-2 text-xs font-black text-emerald-300">
                    📋 다음 상대 ({getClubName(oppClub, useRealNames)}) 대비 11v11 전술 보드 · 선수 클릭/호버로 능력치 확인
                  </div>
                  <FormationPitchBoard
                    homeClub={myLiveClub}
                    awayClub={oppClub}
                    homeFormation={managerCareer.formation}
                    awayFormation={oppClub.defaultFormation}
                    useRealNames={useRealNames}
                  />
                </div>
              );
            })()}

            <div className="text-xs text-slate-400">
              선수 두 명을 차례로 클릭하면 선발 ↔ 후보 포지션을 즉시 교체할 수 있습니다.
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#0d1526] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-black text-emerald-400">선발 라인업 (Starting XI)</span>
                  <button
                    onClick={autoPickBestManagerXI}
                    className="rounded-lg border border-amber-400/50 bg-amber-400/20 px-2.5 py-1 text-[11px] font-black text-amber-200 hover:bg-amber-400/35"
                  >
                    ⚡ 최적 베스트 11 자동 편성
                  </button>
                </div>
                <div className="space-y-1.5">
                  {starters.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => handleSwapClick(p.id)}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition ${
                        selectedSwapId === p.id
                          ? 'border-amber-400 bg-amber-400/20'
                          : 'border-white/5 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <PlayerPortrait player={p} club={myClub} size="xs" />
                        <span className="w-8 rounded bg-emerald-500/20 px-1.5 py-0.5 text-center font-mono font-bold text-emerald-300">
                          {p.position}
                        </span>
                        <span className="font-bold text-white">
                          #{p.number} {getPlayerName(p, useRealNames)}
                        </span>
                      </div>
                      <span className="font-mono font-black text-amber-300">OVR {p.overall}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#0d1526] p-4">
                <div className="mb-3 text-sm font-black text-sky-400">후보 명단 (Bench / Reserves)</div>
                <div className="space-y-1.5">
                  {bench.map((p) => (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                        selectedSwapId === p.id
                          ? 'border-amber-400 bg-amber-400/20'
                          : 'border-white/5 bg-white/5'
                      }`}
                    >
                      <button
                        onClick={() => handleSwapClick(p.id)}
                        className="flex flex-1 items-center gap-2.5 text-left"
                      >
                        <PlayerPortrait player={p} club={myClub} size="xs" />
                        <span className="w-8 rounded bg-sky-500/20 px-1.5 py-0.5 text-center font-mono font-bold text-sky-300">
                          {p.position}
                        </span>
                        <span className="font-bold text-white">
                          #{p.number} {getPlayerName(p, useRealNames)}
                        </span>
                      </button>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-amber-300">{p.overall}</span>
                        <button
                          onClick={() => sellPlayerInManager(p.id)}
                          className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300 hover:bg-rose-500/30"
                        >
                          방출 (+€{(p.marketValue * 0.95).toFixed(1)}M)
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: 5-LEAGUE TRANSFER MARKET */}
        {tab === 'market' && (
          <div className="mt-5 rounded-2xl border border-white/10 bg-[#0d1526] p-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="선수명 또는 구단명 검색 (예: 손흥민, Mbappe, 울산...)"
                  className="w-full rounded-xl border border-white/15 bg-black/40 py-2 pl-9 pr-3 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>
              <select
                value={marketLeague}
                onChange={(e) => setMarketLeague(e.target.value as 'all' | LeagueId)}
                className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                <option value="all">전체 6대 리그</option>
                {LEAGUES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {getLeagueName(l, useRealNames)}
                  </option>
                ))}
              </select>
              <select
                value={marketPos}
                onChange={(e) => setMarketPos(e.target.value as 'all' | Position)}
                className="rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                <option value="all">모든 포지션</option>
                {(['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'] as Position[]).map(
                  (pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  )
                )}
              </select>
            </div>

            {marketNotice && (
              <div className="mt-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300">
                {marketNotice}
              </div>
            )}

            <div className="mt-4 max-h-[380px] space-y-2 overflow-y-auto pr-1">
              {filteredMarket.map(({ player, club }) => {
                const fee = Number((player.marketValue * 1.1).toFixed(1));
                const affordable = managerCareer.budget >= fee;
                return (
                  <div
                    key={player.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-white/5 px-4 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <PlayerPortrait player={player} club={club} size="xs" />
                      <span className="w-9 rounded bg-white/10 py-1 text-center font-mono font-black text-amber-300">
                        {player.overall}
                      </span>
                      <div>
                        <div className="font-bold text-white">
                          {getPlayerName(player, useRealNames)}{' '}
                          <span className="ml-1 text-[10px] text-sky-300">{player.position}</span>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {getClubName(club, useRealNames)} · {player.age}세 · PAC {player.stats.pac} / SHO {player.stats.sho} / PAS {player.stats.pas}
                        </div>
                      </div>
                    </div>
                    <button
                      disabled={!affordable}
                      onClick={() => {
                        const ok = buyPlayerInManager(
                          player,
                          getClubName(club, useRealNames),
                          fee
                        );
                        setMarketNotice(
                          ok
                            ? `${getPlayerName(player, useRealNames)} 영입 완료! (€${fee}M)`
                            : '이적 예산이 부족합니다.'
                        );
                      }}
                      className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-black text-slate-950 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400"
                    >
                      영입 협상 (€{fee}M)
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: YOUTH ACADEMY */}
        {tab === 'youth' && (
          <div className="mt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-950/20 p-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-black text-amber-300">
                  <Sparkles className="h-4 w-4" /> 🔭 유스 스카우트 긴급 파견
                </div>
                <p className="mt-0.5 text-xs text-slate-300">
                  전국 유소년·동네 대회에 스카우터를 보내 잠재력 92+ 16세 원더키드를 발굴합니다!
                </p>
              </div>
              <button
                onClick={scoutWonderkidInManager}
                className="rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-4 py-2.5 text-xs font-black text-slate-950 shadow hover:brightness-110"
              >
                🔭 16세 원더키드 긴급 발굴!
              </button>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {managerCareer.youthAcademy.length === 0 ? (
                <div className="col-span-2 rounded-2xl border border-white/10 bg-[#0d1526] p-8 text-center text-sm text-slate-400">
                  모든 유망주를 1군으로 승격시켰습니다! 위 버튼으로 새 원더키드를 발굴해 보세요.
                </div>
              ) : (
                managerCareer.youthAcademy.map((y) => (
                  <div
                    key={y.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0d1526] p-5"
                  >
                    <div>
                      <div className="text-sm font-black text-white">
                        {useRealNames ? y.name : y.fakeName}{' '}
                        <span className="ml-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                          {y.position}
                        </span>
                        {y.potential >= 92 && (
                          <span className="ml-1 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                            🌟 원더키드
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-400">
                        {y.age}세 · 현재 OVR <strong className="text-white">{y.overall}</strong> ·
                        잠재력 <strong className="text-emerald-400">{y.potential}</strong>
                      </div>
                      {y.scoutNote && (
                        <div className="mt-1 text-[11px] italic text-amber-200">
                          &ldquo;{y.scoutNote}&rdquo;
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => promoteYouthPlayer(y.id)}
                      className="shrink-0 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300"
                    >
                      1군 승격
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Transfer Deadline Day Live Countdown Modal */}
      {deadlineHour !== null && (() => {
        const idx = (deadlineHour - 18) % Math.max(1, allMarketPlayers.length);
        const dealTarget = allMarketPlayers.filter((x) => x.club.id !== myClub.id)[idx * 7 % Math.max(1, allMarketPlayers.length - 20)];
        const baseFee = dealTarget ? Number((dealTarget.player.marketValue * 0.92).toFixed(1)) : 20;
        const hijackFee = Number((baseFee * 1.18).toFixed(1));
        const closed = deadlineHour >= 24;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
            <div className="w-full max-w-lg rounded-3xl border-2 border-amber-400/70 bg-[#0b101d] p-6 shadow-[0_0_60px_rgba(251,191,36,0.3)]">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-rose-600 px-3 py-1 text-xs font-black text-white animate-pulse">
                  ⏰ TRANSFER DEADLINE DAY LIVE
                </span>
                <span className="font-mono text-2xl font-black text-amber-300">
                  {closed ? '00:00 마감!' : `${deadlineHour}:00 / 24:00`}
                </span>
              </div>

              {!closed && dealTarget ? (
                <div className="mt-4 rounded-2xl border border-white/15 bg-white/5 p-4">
                  <div className="text-xs font-black text-rose-300">
                    {deadlineHour % 2 === 0
                      ? '🚨 긴급 하이재킹 경보! 타 빅클럽이 막판 가로채기 입찰을 넣었습니다!'
                      : '💼 에이전트 막판 압박! 마감 직전 연봉/이적료 +18% 인상을 요구합니다!'}
                  </div>
                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <PlayerPortrait player={dealTarget.player} club={dealTarget.club} size="sm" />
                      <div>
                        <div className="text-base font-black text-white">
                          {getPlayerName(dealTarget.player, useRealNames)} ({dealTarget.player.position})
                        </div>
                        <div className="text-xs text-slate-400">
                          {getClubName(dealTarget.club, useRealNames)} · OVR {dealTarget.player.overall} · 보유 예산 €{managerCareer.budget.toFixed(1)}M
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      disabled={managerCareer.budget < hijackFee}
                      onClick={() => {
                        const ok = buyPlayerInManager(
                          dealTarget.player,
                          getClubName(dealTarget.club, useRealNames),
                          hijackFee
                        );
                        setDeadlineLog((l) => [
                          ok
                            ? `✅ ${deadlineHour}:00 — ${getPlayerName(dealTarget.player, useRealNames)} 극적 데드라인 영입 성공! (€${hijackFee}M)`
                            : `❌ 예산 부족으로 협상 결렬`,
                          ...l,
                        ]);
                        setDeadlineHour((h) => (h !== null ? h + 1 : null));
                      }}
                      className="flex-1 rounded-xl bg-amber-400 py-2.5 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40"
                    >
                      🔥 맞불 입찰 영입 (€{hijackFee}M)
                    </button>
                    <button
                      onClick={() => {
                        setDeadlineLog((l) => [
                          `⏭️ ${deadlineHour}:00 — 무리한 요구를 거절하고 다음 시간대로 이동했습니다.`,
                          ...l,
                        ]);
                        setDeadlineHour((h) => (h !== null ? h + 1 : null));
                      }}
                      className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/20"
                    >
                      포기 (+1시간 진행)
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-emerald-400/40 bg-emerald-950/30 p-5 text-center">
                  <div className="text-lg font-black text-emerald-300">🔔 이적시장이 공식 마감되었습니다!</div>
                  <p className="mt-1 text-xs text-slate-300">이제 완성된 스쿼드로 시즌 우승에 도전하세요!</p>
                </div>
              )}

              <div className="mt-4 max-h-32 space-y-1 overflow-y-auto rounded-xl bg-black/40 p-3 text-[11px] text-slate-300">
                {deadlineLog.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  onClick={() => setDeadlineHour(null)}
                  className="rounded-xl bg-slate-700 px-5 py-2 text-xs font-black text-white hover:bg-slate-600"
                >
                  감독실로 돌아가기
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* TAB 5: FC ONLINE CARD ENHANCEMENT (+1 ~ +8) */}
      {tab === 'enhance' && (() => {
        const roster = managerCareer.customRoster;
        const selectedP = roster.find((p) => p.id === enhanceTargetId) ?? roster[0];
        const curLv = selectedP ? (managerCareer.playerEnhancements?.[selectedP.id] ?? 1) : 1;
        const nextCost = 400_000 * curLv;
        const probs = [0, 92, 82, 70, 56, 42, 30, 20];
        const pct = probs[curLv] ?? 0;

        return (
          <div className="mx-auto mt-5 max-w-6xl grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Left: Select Squad Player */}
            <div className="rounded-2xl border border-white/10 bg-[#0d1828] p-4 max-h-[540px] overflow-y-auto space-y-1.5">
              <div className="mb-2 text-xs font-black text-amber-300">
                ⚡ 강화할 선수 선택 (보유 예산: €{(managerCareer.budget / 1_000_000).toFixed(1)}M)
              </div>
              {roster.map((pl) => {
                const lv = managerCareer.playerEnhancements?.[pl.id] ?? 1;
                const active = selectedP?.id === pl.id;
                return (
                  <button
                    key={pl.id}
                    onClick={() => {
                      setEnhanceTargetId(pl.id);
                      setEnhanceResult(null);
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'border-amber-400 bg-amber-400/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-300">
                        +{lv}
                      </span>
                      <span className="font-bold">{getPlayerName(pl, useRealNames)}</span>
                      <span className="text-[10px] text-slate-400">{pl.position}</span>
                    </div>
                    <span className="font-mono font-black text-emerald-300">OVR {pl.overall}</span>
                  </button>
                );
              })}
            </div>

            {/* Right: FC Online Holographic Enhancement Stage */}
            <div className="lg:col-span-2 flex flex-col items-center justify-center rounded-3xl border border-amber-400/35 bg-gradient-to-b from-[#0f1c33] via-[#09111f] to-[#050810] p-8 shadow-2xl">
              {selectedP && (
                <>
                  <div className="mb-4 text-center">
                    <div className="text-[11px] font-black tracking-[0.25em] uppercase text-amber-400">
                      FC ONLINE CARD ENHANCEMENT STAGE
                    </div>
                    <h2 className="mt-1 text-2xl font-black text-white">
                      +{curLv} → +{Math.min(8, curLv + 1)} 선수 카드 강화 도전!
                    </h2>
                  </div>

                  <FCPlayerCard
                    player={selectedP}
                    club={myClub}
                    useRealNames={useRealNames}
                    enhanceLevel={curLv}
                    size="lg"
                    badgeLabel={curLv >= 5 ? '금카 도전' : 'FC ONLINE'}
                  />

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs">
                    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-center">
                      <div className="text-[10px] text-slate-400">성공 확률</div>
                      <div className="font-mono text-lg font-black text-emerald-400">
                        {curLv >= 8 ? 'MAX' : `${pct}%`}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-center">
                      <div className="text-[10px] text-slate-400">강화 비용</div>
                      <div className="font-mono text-lg font-black text-amber-300">
                        €{(nextCost / 1_000_000).toFixed(1)}M
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-center">
                      <div className="text-[10px] text-slate-400">성공 시 보상</div>
                      <div className="font-mono text-lg font-black text-sky-300">전 스탯 +2</div>
                    </div>
                  </div>

                  {enhanceResult && (
                    <div
                      className={`mt-4 rounded-xl border px-5 py-2.5 text-sm font-black ${
                        enhanceResult.success
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 animate-bounce'
                          : 'border-rose-400 bg-rose-500/20 text-rose-200'
                      }`}
                    >
                      {enhanceResult.text}
                    </div>
                  )}

                  <button
                    disabled={curLv >= 8}
                    onClick={() => {
                      const res = enhanceManagerPlayer(selectedP.id);
                      setEnhanceResult({ success: res.success, text: res.message });
                    }}
                    className="mt-5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-500 px-10 py-3.5 text-base font-black text-slate-950 shadow-xl shadow-amber-500/30 transition hover:brightness-110 disabled:opacity-40"
                  >
                    {curLv >= 8 ? '👑 +8 최고 등급 달성 완료!' : '⚡ 강화 시도하기!'}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })()}

      {/* Virtual Smartphone SNS & Ballon d'Or Modal */}
      {showPhone && <FootballPhoneModal mode="manager" onClose={() => setShowPhone(false)} />}
    </div>
  );
};

