import React, { useState } from 'react';
import { ArrowLeft, Play, Sun, Moon, Sunset, CloudRain, Droplets, Snowflake, Shield, Swords } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { LEAGUES, LEAGUE_MAP, getClubById, getClubName, getLeagueName, getPlayerName } from '../../data/leagues';
import { NATIONAL_CLUBS, NATIONAL_FLAG_MAP } from '../../data/nationalTeams';
import { ICON_CLUBS } from '../../data/icons';
import { getDerbyMatch } from '../../data/rivalries';
import { DifficultyId, FormationId, LeagueId, TieBreakerMode, TimeOfDay, WeatherCondition } from '../../types/game';

type KickOffLeagueTab = LeagueId | 'national' | 'icons';
import { DIFFICULTY_PROFILES } from '../../systems/ai/formations';
import { PlayerPortrait } from './PlayerPortrait';
import { FCPlayerCard } from './FCPlayerCard';
import { FormationPitchBoard } from './FormationPitchBoard';

export const KickOffSetup: React.FC = () => {
  const { setScreen, startMatch, useRealNames, h2hRecords } = useGameStore();

  const [homeLeague, setHomeLeague] = useState<KickOffLeagueTab>('kleague1');
  const [awayLeague, setAwayLeague] = useState<KickOffLeagueTab>('epl');
  const [homeClubId, setHomeClubId] = useState<string>('ulsan-hd');
  const [awayClubId, setAwayClubId] = useState<string>('tottenham');
  const [homeFormation, setHomeFormation] = useState<FormationId>('4-2-3-1');
  const [awayFormation, setAwayFormation] = useState<FormationId>('4-3-3');
  const [difficulty, setDifficulty] = useState<DifficultyId>('amateur');
  const [halfDurationSec, setHalfDurationSec] = useState<number>(180);
  const [tieBreaker, setTieBreaker] = useState<TieBreakerMode>('none');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('night');
  const [weather, setWeather] = useState<WeatherCondition>('clear');
  const [userTeam, setUserTeam] = useState<'home' | 'away'>('home');

  const homeClub = getClubById(homeClubId);
  const awayClub = getClubById(awayClubId);

  const getClubsForTab = (lg: KickOffLeagueTab) =>
    lg === 'icons' ? ICON_CLUBS : lg === 'national' ? NATIONAL_CLUBS : LEAGUE_MAP[lg].clubs;

  const handleHomeLeague = (lg: KickOffLeagueTab) => {
    setHomeLeague(lg);
    const first = getClubsForTab(lg)[0];
    setHomeClubId(first.id);
    setHomeFormation(first.defaultFormation);
  };

  const handleAwayLeague = (lg: KickOffLeagueTab) => {
    setAwayLeague(lg);
    const first = getClubsForTab(lg)[0];
    setAwayClubId(first.id);
    setAwayFormation(first.defaultFormation);
  };

  const handleSwapTeams = () => {
    setHomeLeague(awayLeague);
    setAwayLeague(homeLeague);
    setHomeClubId(awayClubId);
    setAwayClubId(homeClubId);
    setHomeFormation(awayFormation);
    setAwayFormation(homeFormation);
  };

  const handleRandomBigMatch = () => {
    const all = LEAGUES.flatMap((lg) => lg.clubs.map((c) => ({ lg: lg.id, club: c })));
    const top = all.filter((x) => x.club.rating >= 80);
    const pool = top.length >= 2 ? top : all;
    const i1 = Math.floor(Math.random() * pool.length);
    let i2 = Math.floor(Math.random() * pool.length);
    if (i2 === i1) i2 = (i1 + 1) % pool.length;
    const h = pool[i1];
    const a = pool[i2];
    setHomeLeague(h.lg);
    setHomeClubId(h.club.id);
    setHomeFormation(h.club.defaultFormation);
    setAwayLeague(a.lg);
    setAwayClubId(a.club.id);
    setAwayFormation(a.club.defaultFormation);
  };

  const handleKickOff = () => {
    startMatch({
      mode: 'kickoff',
      homeClubId,
      awayClubId,
      userTeam,
      homeFormation,
      awayFormation,
      difficulty,
      halfDurationSec,
      tieBreaker,
      timeOfDay,
      weather,
    });
  };

  const renderTeamPicker = (
    label: string,
    leagueId: KickOffLeagueTab,
    setLeague: (l: KickOffLeagueTab) => void,
    clubId: string,
    setClub: (id: string) => void,
    formation: FormationId,
    setFormation: (f: FormationId) => void
  ) => {
    const club = getClubById(clubId);
    const clubs = getClubsForTab(leagueId);
    return (
      <div className="flex flex-col rounded-2xl border border-white/10 bg-[#0d1526]/90 p-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black tracking-widest text-emerald-400">{label}</span>
          <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs font-black text-amber-300">
            OVR {club.rating}
          </span>
        </div>

        {/* League Tabs */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {LEAGUES.map((lg) => (
            <button
              key={lg.id}
              onClick={() => setLeague(lg.id)}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                leagueId === lg.id
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {getLeagueName(lg, useRealNames).split(' ')[0]}
            </button>
          ))}
          <button
            onClick={() => setLeague('national')}
            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
              leagueId === 'national'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/5 text-amber-200 hover:bg-amber-400/20'
            }`}
          >
            🌍 국가대표
          </button>
          <button
            onClick={() => setLeague('icons')}
            className={`rounded-lg px-2.5 py-1 text-xs font-black transition ${
              leagueId === 'icons'
                ? 'bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950 shadow-md'
                : 'border border-amber-400/40 bg-amber-500/15 text-amber-300 hover:bg-amber-400/25'
            }`}
          >
            👑 아이콘
          </button>
        </div>

        {/* Club Scrollable Grid */}
        <div className="mt-3 grid max-h-56 grid-cols-2 gap-2 overflow-y-auto pr-1">
          {clubs.map((c) => {
            const active = c.id === clubId;
            return (
              <button
                key={c.id}
                onClick={() => {
                  setClub(c.id);
                  setFormation(c.defaultFormation);
                }}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left transition ${
                  active
                    ? 'border-emerald-400 bg-emerald-500/15 text-white'
                    : 'border-white/5 bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <span
                  className="h-5 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: c.emblemColor }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-bold">
                    {NATIONAL_FLAG_MAP[c.id] ? `${NATIONAL_FLAG_MAP[c.id]} ` : ''}
                    {getClubName(c, useRealNames)}
                  </div>
                  <div className="text-[10px] text-slate-400">OVR {c.rating}</div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Key Star Portraits + Kit & Formation */}
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-3">
          {[...club.roster]
            .sort((a, b) => b.overall - a.overall)
            .slice(0, 3)
            .map((star) => (
              <div
                key={star.id}
                className="flex flex-1 items-center gap-2 rounded-xl bg-white/5 px-2 py-1.5"
              >
                <PlayerPortrait player={star} club={club} size="xs" />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-bold text-white">
                    {getPlayerName(star, useRealNames)}
                  </div>
                  <div className="font-mono text-[10px] font-black text-amber-300">
                    {star.position} · {star.overall}
                  </div>
                </div>
              </div>
            ))}
        </div>

        {/* Selected Kit & Formation */}
        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">유니폼:</span>
            <span
              className="h-5 w-5 rounded-full border border-white/30"
              style={{ backgroundColor: club.homeKit.primary }}
            />
            <span
              className="h-5 w-5 rounded-full border border-white/30"
              style={{ backgroundColor: club.homeKit.secondary }}
            />
          </div>
          <div className="flex items-center gap-1.5">
            {(['4-3-3', '4-4-2', '4-2-3-1'] as FormationId[]).map((f) => (
              <button
                key={f}
                onClick={() => setFormation(f)}
                className={`rounded-md px-2 py-1 text-xs font-bold ${
                  formation === f
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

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
            <Swords className="h-5 w-5 text-emerald-400" /> 킥오프 모드 매치 설정
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={handleRandomBigMatch}
              className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-black text-amber-200 transition hover:bg-amber-500/25"
            >
              🎲 랜덤 빅매치
            </button>
            <button
              onClick={handleSwapTeams}
              className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-black text-slate-200 transition hover:bg-white/15"
            >
              ⇄ 홈/원정 교체
            </button>
            <div className="flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 p-1 text-[11px]">
              <button
                onClick={() => setUserTeam('home')}
                className={`rounded-lg px-2.5 py-1 font-black transition ${
                  userTeam === 'home' ? 'bg-emerald-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                🏠 홈팀 조종
              </button>
              <button
                onClick={() => setUserTeam('away')}
                className={`rounded-lg px-2.5 py-1 font-black transition ${
                  userTeam === 'away' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
                }`}
              >
                ✈️ 원정팀 조종
              </button>
            </div>
          </div>
        </div>

        {/* Matchup Header */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-6 rounded-2xl border border-white/10 bg-gradient-to-r from-[#0e1b2e] via-[#102620] to-[#0e1b2e] p-4">
          <div className="flex items-center gap-3">
            <span
              className="h-8 w-3 rounded-full"
              style={{ backgroundColor: homeClub.emblemColor }}
            />
            <div>
              <div className="text-lg font-black text-white">
                {getClubName(homeClub, useRealNames)}
              </div>
              <div className="text-xs text-slate-400">
                {homeFormation} · {homeClub.stadium}
              </div>
            </div>
          </div>
          <span className="rounded-full bg-white/10 px-4 py-1 text-sm font-black text-emerald-400">
            VS
          </span>
          {(() => {
            const derby = getDerbyMatch(homeClubId, awayClubId);
            if (!derby) return null;
            return (
              <span className="animate-pulse rounded-full border border-rose-400/70 bg-rose-500/20 px-3 py-1 text-[11px] font-black text-rose-200 shadow-lg">
                🔥 DERBY: {derby.name} (홍염·응원가 MAX!)
              </span>
            );
          })()}
          {(() => {
            const [a, b, swapped] =
              homeClubId <= awayClubId
                ? [homeClubId, awayClubId, false]
                : [awayClubId, homeClubId, true];
            const rec = h2hRecords[`${a}__${b}`];
            if (!rec) return null;
            const hW = swapped ? rec.winsB : rec.winsA;
            const aW = swapped ? rec.winsA : rec.winsB;
            return (
              <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 font-mono text-[11px] font-bold text-amber-200">
                📊 역대 H2H {hW}승 {rec.draws}무 {aW}패 (최근 {rec.lastScore})
              </span>
            );
          })()}
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-lg font-black text-white">
                {getClubName(awayClub, useRealNames)}
              </div>
              <div className="text-xs text-slate-400">{awayFormation} · 원정팀</div>
            </div>
            <span
              className="h-8 w-3 rounded-full"
              style={{ backgroundColor: awayClub.emblemColor }}
            />
          </div>
        </div>

        {/* Kit Clash Auto-Detection Alert Banner */}
        {(() => {
          const hexToRgb = (hex: string) => {
            const h = hex.replace('#', '');
            return [
              parseInt(h.slice(0, 2), 16) || 0,
              parseInt(h.slice(2, 4), 16) || 0,
              parseInt(h.slice(4, 6), 16) || 0,
            ];
          };
          const [r1, g1, b1] = hexToRgb(homeClub.homeKit.primary);
          const [r2, g2, b2] = hexToRgb(awayClub.awayKit.primary);
          const dist = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
          if (dist >= 115) return null;
          return (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs text-amber-200">
              <span>
                ⚠️ <strong>유니폼 색상 유사 감지!</strong> 원정팀({getClubName(awayClub, useRealNames)})이
                자동으로 고대비 유니폼으로 착용되어 시인성이 보호됩니다.
              </span>
              <span className="rounded bg-amber-400/25 px-2 py-0.5 font-mono text-[10px] font-black">
                AUTO KIT CONTRAST
              </span>
            </div>
          );
        })()}

        {/* 1-Click Iconic World Derby Quick Presets */}
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-amber-400/25 bg-[#0c1424]/90 px-4 py-2.5 text-[11px]">
          <span className="font-black text-amber-300">🔥 세계 명문 더비 원클릭:</span>
          {(
            [
              ['엘 클라시코', 'laliga', 'real-madrid', 'laliga', 'barcelona'],
              ['북런던 더비', 'epl', 'arsenal', 'epl', 'tottenham'],
              ['맨체스터 더비', 'epl', 'man-city', 'epl', 'man-utd'],
              ['밀라노 더비', 'seriea', 'inter', 'seriea', 'ac-milan'],
              ['데어 클라시커', 'bundesliga', 'bayern', 'bundesliga', 'dortmund'],
              ['현대가 더비', 'kleague1', 'ulsan-hd', 'kleague1', 'jeonbuk'],
              ['르 클라시크', 'ligue1', 'psg', 'ligue1', 'marseille'],
              ['🇰🇷 한일전 A매치', 'national', 'nat-kor', 'national', 'nat-jpn'],
              ['🏆 월드컵 결승 리매치', 'national', 'nat-arg', 'national', 'nat-fra'],
            ] as Array<[string, KickOffLeagueTab, string, KickOffLeagueTab, string]>
          ).map(([label, hl, hc, al, ac]) => (
            <button
              key={label}
              onClick={() => {
                setHomeLeague(hl);
                setHomeClubId(hc);
                setAwayLeague(al);
                setAwayClubId(ac);
              }}
              className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 font-bold text-slate-200 transition hover:border-amber-400/60 hover:bg-amber-400/20 hover:text-amber-200"
            >
              {label}
            </button>
          ))}
        </div>

        {/* Home & Away Team Pickers */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {renderTeamPicker(
            'HOME TEAM (플레이어 조작)',
            homeLeague,
            handleHomeLeague,
            homeClubId,
            setHomeClubId,
            homeFormation,
            setHomeFormation
          )}
          {renderTeamPicker(
            'AWAY TEAM (AI 상대)',
            awayLeague,
            handleAwayLeague,
            awayClubId,
            setAwayClubId,
            awayFormation,
            setAwayFormation
          )}
        </div>

        {/* EA FC 27 ACE vs ACE Holographic Foil Card Face-Off Showcase */}
        {(() => {
          const homeAce = [...homeClub.roster].sort((a, b) => b.overall - a.overall)[0];
          const awayAce = [...awayClub.roster].sort((a, b) => b.overall - a.overall)[0];
          if (!homeAce || !awayAce) return null;
          return (
            <div className="mt-5 flex flex-col items-center justify-center gap-5 rounded-3xl border border-emerald-400/25 bg-gradient-to-r from-[#091426] via-[#0d1c30] to-[#091426] p-5 shadow-2xl md:flex-row">
              <FCPlayerCard
                player={homeAce}
                club={homeClub}
                useRealNames={useRealNames}
                enhanceLevel={5}
                size="md"
                badgeLabel="HOME ACE"
              />
              <div className="flex flex-1 flex-col items-center px-2">
                <FormationPitchBoard
                  homeClub={homeClub}
                  awayClub={awayClub}
                  homeFormation={homeFormation}
                  awayFormation={awayFormation}
                  useRealNames={useRealNames}
                />
              </div>
              <FCPlayerCard
                player={awayAce}
                club={awayClub}
                useRealNames={useRealNames}
                enhanceLevel={5}
                size="md"
                badgeLabel="AWAY ACE"
              />
            </div>
          );
        })()}

        {/* Match Settings Bar */}
        <div className="mt-5 grid grid-cols-1 gap-4 rounded-2xl border border-white/10 bg-[#0d1526]/90 p-5 md:grid-cols-2 lg:grid-cols-4">
          {/* AI Difficulty */}
          <div>
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-300">
              <Shield className="h-3.5 w-3.5 text-emerald-400" /> AI 난이도 (4단계)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(DIFFICULTY_PROFILES) as DifficultyId[]).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={`rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                    difficulty === d
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {DIFFICULTY_PROFILES[d].label.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Match Duration */}
          <div>
            <div className="mb-2 text-xs font-bold text-slate-300">
              경기 시간 (전·후반 각 1~10분)
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((min) => {
                const sec = min * 60;
                return (
                  <button
                    key={min}
                    onClick={() => setHalfDurationSec(sec)}
                    className={`rounded-lg px-1.5 py-1.5 text-[11px] font-bold transition ${
                      halfDurationSec === sec
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {min}분
                  </button>
                );
              })}
            </div>
            <div className="mt-2.5 mb-1.5 text-[11px] font-bold text-slate-300">동점 시 연장전 / 승부차기</div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['none', '무승부'],
                  ['penalties', '승부차기'],
                  ['extra-time-penalties', '연장+PK'],
                ] as Array<[TieBreakerMode, string]>
              ).map(([tb, lbl]) => (
                <button
                  key={tb}
                  onClick={() => setTieBreaker(tb)}
                  className={`rounded-lg px-1.5 py-1.5 text-[11px] font-bold transition ${
                    tieBreaker === tb
                      ? 'bg-rose-400 text-slate-950'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Time of Day (14시 낮 / 19시 노을 / 야간 조명) */}
          <div>
            <div className="mb-2 text-xs font-bold text-slate-300">경기 시간대 / 조명</div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => setTimeOfDay('day')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  timeOfDay === 'day'
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Sun className="h-3.5 w-3.5" /> 14시 낮
              </button>
              <button
                onClick={() => setTimeOfDay('evening')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  timeOfDay === 'evening'
                    ? 'bg-orange-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Sunset className="h-3.5 w-3.5" /> 19시 노을
              </button>
              <button
                onClick={() => setTimeOfDay('night')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  timeOfDay === 'night'
                    ? 'bg-indigo-500 text-white'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Moon className="h-3.5 w-3.5" /> 야간
              </button>
            </div>
          </div>

          {/* Weather & Turf Condition */}
          <div>
            <div className="mb-2 text-xs font-bold text-slate-300">날씨 / 잔디 컨디션</div>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                onClick={() => setWeather('clear')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  weather === 'clear'
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Sun className="h-3.5 w-3.5" /> 쾌청
              </button>
              <button
                onClick={() => setWeather('humid')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  weather === 'humid'
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Droplets className="h-3.5 w-3.5" /> 습함
              </button>
              <button
                onClick={() => setWeather('rain')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  weather === 'rain'
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <CloudRain className="h-3.5 w-3.5" /> 우천
              </button>
              <button
                onClick={() => setWeather('snow')}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-bold transition ${
                  weather === 'snow'
                    ? 'bg-slate-100 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Snowflake className="h-3.5 w-3.5" /> 설원
              </button>
            </div>
          </div>
        </div>

        {/* Kick-Off CTA */}
        <div className="mt-6 flex justify-center">
          <button
            onClick={handleKickOff}
            className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-12 py-4 text-base font-black text-slate-950 shadow-[0_0_40px_rgba(0,229,160,0.3)] transition hover:scale-[1.02]"
          >
            <Play className="h-5 w-5 fill-slate-950" /> 11v11 킥오프 시작
          </button>
        </div>
      </div>
    </div>
  );
};

