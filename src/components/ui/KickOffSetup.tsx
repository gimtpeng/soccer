import React, { useState } from 'react';
import { ArrowLeft, Play, Sun, Moon, Sunset, CloudRain, Droplets, Snowflake, Shield, Swords } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { LEAGUES, LEAGUE_MAP, getClubById, getClubName, getLeagueName, getPlayerName } from '../../data/leagues';
import { NATIONAL_CLUBS, NATIONAL_FLAG_MAP } from '../../data/nationalTeams';
import { ICON_CLUBS } from '../../data/icons';
import { getDerbyMatch } from '../../data/rivalries';
import { ClubData, DifficultyId, FormationId, KitColors, KitVariant, LeagueId, TieBreakerMode, TimeOfDay, WeatherCondition } from '../../types/game';

type KickOffLeagueTab = LeagueId | 'national' | 'icons';

const resolveClubKit = (club: ClubData, variant: KitVariant): KitColors => {
  if (variant === 'third' && club.thirdKit) return club.thirdKit;
  if (variant === 'away') return club.awayKit;
  return club.homeKit;
};

const JerseySwatch: React.FC<{ kit: KitColors; size?: number }> = ({ kit, size = 30 }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" className="shrink-0 drop-shadow">
    <path
      d="M11 5 L4 11 L8 16 L11 13 L11 31 L25 31 L25 13 L28 16 L32 11 L25 5 L21 7 C19.5 8.5 16.5 8.5 15 7 Z"
      fill={kit.primary}
      stroke="rgba(255,255,255,0.5)"
      strokeWidth="1.2"
    />
    {kit.pattern === 'stripes' && (
      <>
        <rect x="14" y="8" width="2.8" height="22" fill={kit.secondary} opacity="0.88" />
        <rect x="19.2" y="8" width="2.8" height="22" fill={kit.secondary} opacity="0.88" />
      </>
    )}
    {kit.pattern === 'hoops' && (
      <>
        <rect x="11.5" y="13" width="13" height="3" fill={kit.secondary} opacity="0.88" />
        <rect x="11.5" y="20" width="13" height="3" fill={kit.secondary} opacity="0.88" />
      </>
    )}
    <path d="M15 7 C16.5 9 19.5 9 21 7" fill="none" stroke={kit.secondary} strokeWidth="2.2" />
    <rect x="12" y="29" width="12" height="4" rx="1" fill={kit.shorts} stroke="rgba(255,255,255,0.35)" strokeWidth="0.8" />
  </svg>
);
import { ALL_FORMATIONS, DIFFICULTY_PROFILES, FORMATION_DESCRIPTIONS } from '../../systems/ai/formations';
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
  const [homeKitVariant, setHomeKitVariant] = useState<KitVariant>('home');
  const [awayKitVariant, setAwayKitVariant] = useState<KitVariant>('home');
  const [customHomeIds, setCustomHomeIds] = useState<string[] | null>(null);
  const [customAwayIds, setCustomAwayIds] = useState<string[] | null>(null);
  const [showLineupEditor, setShowLineupEditor] = useState(false);
  const [swapPickId, setSwapPickId] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyId>('amateur');
  const [halfDurationSec, setHalfDurationSec] = useState<number>(180);
  const [tieBreaker, setTieBreaker] = useState<TieBreakerMode>('none');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('night');
  const [weather, setWeather] = useState<WeatherCondition>('clear');
  const [userTeam, setUserTeam] = useState<'home' | 'away'>('home');

  const homeClub = getClubById(homeClubId);
  const awayClub = getClubById(awayClubId);
  const activeHomeKit = resolveClubKit(homeClub, homeKitVariant);
  const activeAwayKit = resolveClubKit(awayClub, awayKitVariant);

  const resolveLineup = (club: ClubData, customIds: string[] | null) => {
    if (customIds && customIds.length === 11) {
      const m = new Map(club.roster.map((p) => [p.id, p]));
      const arr = customIds.map((id) => m.get(id)).filter((p): p is ClubData['roster'][number] => Boolean(p));
      if (arr.length === 11) return arr;
    }
    const gk = club.roster.find((p) => p.position === 'GK') ?? club.roster[0];
    const outfield = club.roster.filter((p) => p.id !== gk.id).slice(0, 10);
    return [gk, ...outfield];
  };
  const activeHomeLineup = resolveLineup(homeClub, customHomeIds);
  const activeAwayLineup = resolveLineup(awayClub, customAwayIds);

  const handleSwapLineupPlayer = (side: 'home' | 'away', clickedId: string) => {
    const club = side === 'home' ? homeClub : awayClub;
    const curLineup = side === 'home' ? activeHomeLineup : activeAwayLineup;
    const setIds = side === 'home' ? setCustomHomeIds : setCustomAwayIds;
    if (!swapPickId) {
      setSwapPickId(clickedId);
      return;
    }
    if (swapPickId === clickedId) {
      setSwapPickId(null);
      return;
    }
    const ids = curLineup.map((p) => p.id);
    const idxA = ids.indexOf(swapPickId);
    const idxB = ids.indexOf(clickedId);
    if (idxA >= 0 && idxB >= 0) {
      [ids[idxA], ids[idxB]] = [ids[idxB], ids[idxA]];
      setIds(ids);
    } else if (idxA >= 0 && idxB < 0 && club.roster.some((p) => p.id === clickedId)) {
      ids[idxA] = clickedId;
      setIds(ids);
    } else if (idxB >= 0 && idxA < 0 && club.roster.some((p) => p.id === swapPickId)) {
      ids[idxB] = swapPickId;
      setIds(ids);
    }
    setSwapPickId(null);
  };

  const getClubsForTab = (lg: KickOffLeagueTab) =>
    lg === 'icons' ? ICON_CLUBS : lg === 'national' ? NATIONAL_CLUBS : LEAGUE_MAP[lg].clubs;

  const handleHomeLeague = (lg: KickOffLeagueTab) => {
    setHomeLeague(lg);
    const first = getClubsForTab(lg)[0];
    setHomeClubId(first.id);
    setHomeFormation(first.defaultFormation);
    setCustomHomeIds(null);
    setSwapPickId(null);
  };

  const handleAwayLeague = (lg: KickOffLeagueTab) => {
    setAwayLeague(lg);
    const first = getClubsForTab(lg)[0];
    setAwayClubId(first.id);
    setAwayFormation(first.defaultFormation);
    setCustomAwayIds(null);
    setSwapPickId(null);
  };

  const handleSwapTeams = () => {
    setHomeLeague(awayLeague);
    setAwayLeague(homeLeague);
    setHomeClubId(awayClubId);
    setAwayClubId(homeClubId);
    setHomeFormation(awayFormation);
    setAwayFormation(homeFormation);
    setHomeKitVariant(awayKitVariant);
    setAwayKitVariant(homeKitVariant);
    setCustomHomeIds(customAwayIds);
    setCustomAwayIds(customHomeIds);
    setSwapPickId(null);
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
      homeKitVariant,
      awayKitVariant,
      customHomeStartingIds: customHomeIds ?? undefined,
      customAwayStartingIds: customAwayIds ?? undefined,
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
    setFormation: (f: FormationId) => void,
    kitVariant: KitVariant,
    setKitVariant: (v: KitVariant) => void
  ) => {
    const club = getClubById(clubId);
    const clubs = getClubsForTab(leagueId);
    const chosenKit = resolveClubKit(club, kitVariant);
    const kitChoices: Array<{ id: KitVariant; label: string }> = [
      { id: 'home', label: '홈' },
      { id: 'away', label: '어웨이' },
      ...(club.thirdKit ? [{ id: 'third' as KitVariant, label: '써드' }] : []),
    ];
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
                    if (kitVariant === homeKitVariant && clubId === homeClubId) setCustomHomeIds(null);
                    else setCustomAwayIds(null);
                    setSwapPickId(null);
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
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
          <div className="flex items-center gap-2 text-xs">
            <JerseySwatch kit={chosenKit} size={32} />
            <div className="flex items-center gap-1">
              {kitChoices.map((kc) => (
                <button
                  key={kc.id}
                  onClick={() => setKitVariant(kc.id)}
                  className={`rounded-md px-2 py-1 text-[10px] font-black transition ${
                    kitVariant === kc.id
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-white/5 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {kc.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {ALL_FORMATIONS.map((f) => (
              <button
                key={f}
                title={FORMATION_DESCRIPTIONS[f]}
                onClick={() => setFormation(f)}
                className={`rounded-md px-2 py-1 text-[11px] font-bold transition ${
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
          const [r1, g1, b1] = hexToRgb(activeHomeKit.primary);
          const [r2, g2, b2] = hexToRgb(activeAwayKit.primary);
          const dist = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
          if (dist >= 115) return null;
          return (
            <div className="mt-3 flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs text-amber-200">
              <span>
                ⚠️ <strong>유니폼 색상 유사 감지!</strong> 원정팀({getClubName(awayClub, useRealNames)})이
                자동으로 고대비 유니폼으로 착용되어 시인성이 보호됩니다.
              </span>
              <button
                onClick={() => setAwayKitVariant(awayKitVariant === 'home' ? 'away' : 'home')}
                className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 transition hover:bg-amber-300"
              >
                ✨ 원정팀 유니폼 전환
              </button>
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
              ['👑 아이콘 올스타전', 'icons', 'fc-icons-xi', 'icons', 'korea-alltime-icons'],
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
            setHomeFormation,
            homeKitVariant,
            setHomeKitVariant
          )}
          {renderTeamPicker(
            'AWAY TEAM (AI 상대)',
            awayLeague,
            handleAwayLeague,
            awayClubId,
            setAwayClubId,
            awayFormation,
            setAwayFormation,
            awayKitVariant,
            setAwayKitVariant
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
                    homeKit={activeHomeKit}
                    awayKit={activeAwayKit}
                    homeLineup={activeHomeLineup}
                    awayLineup={activeAwayLineup}
                  />
                  <button
                    onClick={() => {
                      setShowLineupEditor((v) => !v);
                      setSwapPickId(null);
                    }}
                    className={`mt-2.5 rounded-xl border px-3.5 py-1.5 text-[11px] font-black transition ${
                      showLineupEditor
                        ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                        : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                    }`}
                  >
                    {showLineupEditor ? '▲ 선발 라인업 편집 닫기' : '👥 선발 XI / 벤치 교체 편집'}
                  </button>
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

        {/* Interactive Pre-Match Starting XI & Bench Swap Lineup Editor */}
        {showLineupEditor && (() => {
          const editSide = userTeam;
          const editClub = editSide === 'home' ? homeClub : awayClub;
          const editLineup = editSide === 'home' ? activeHomeLineup : activeAwayLineup;
          const starterIdSet = new Set(editLineup.map((p) => p.id));
          const benchPlayers = editClub.roster.filter((p) => !starterIdSet.has(p.id));
          return (
            <div className="mt-4 rounded-2xl border border-emerald-400/35 bg-[#0a1324]/95 p-4 shadow-xl">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-black text-emerald-300">
                  👥 {getClubName(editClub, useRealNames)} 선발 11명 & 벤치 스왑
                  <span className="ml-2 text-[11px] font-semibold text-slate-400">
                    (선수 2명을 차례로 클릭하면 포지션 또는 벤치와 즉시 교체됩니다)
                  </span>
                </div>
                <button
                  onClick={() => {
                    if (editSide === 'home') setCustomHomeIds(null);
                    else setCustomAwayIds(null);
                    setSwapPickId(null);
                  }}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/20"
                >
                  기본 선발 복원
                </button>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-emerald-400">
                    STARTING XI (선발 11명)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {editLineup.map((pl, idx) => {
                      const picked = swapPickId === pl.id;
                      return (
                        <button
                          key={pl.id}
                          onClick={() => handleSwapLineupPlayer(editSide, pl.id)}
                          className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-left text-[11px] transition ${
                            picked
                              ? 'border-amber-400 bg-amber-400/25 text-white ring-1 ring-amber-400'
                              : 'border-white/10 bg-white/5 text-slate-200 hover:border-emerald-400/50 hover:bg-emerald-500/10'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-bold">
                              <span className="mr-1 font-mono text-[10px] text-emerald-300">
                                {idx === 0 ? 'GK' : `#${pl.number}`}
                              </span>
                              {getPlayerName(pl, useRealNames)}
                            </div>
                            <div className="text-[9px] text-slate-400">{pl.position}</div>
                          </div>
                          <span className="ml-1 shrink-0 font-mono text-[10px] font-black text-amber-300">
                            {pl.overall}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-[10px] font-black uppercase tracking-wider text-sky-400">
                    BENCH / SUBSTITUTES ({benchPlayers.length}명)
                  </div>
                  {benchPlayers.length === 0 ? (
                    <div className="rounded-lg border border-white/10 bg-black/30 p-3 text-center text-[11px] text-slate-400">
                      교체 후보 선수가 없습니다. 선발 선수끼리 클릭하여 위치를 바꿀 수 있습니다.
                    </div>
                  ) : (
                    <div className="grid max-h-40 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
                      {benchPlayers.map((pl) => {
                        const picked = swapPickId === pl.id;
                        return (
                          <button
                            key={pl.id}
                            onClick={() => handleSwapLineupPlayer(editSide, pl.id)}
                            className={`flex items-center justify-between rounded-lg border px-2 py-1.5 text-left text-[11px] transition ${
                              picked
                                ? 'border-amber-400 bg-amber-400/25 text-white ring-1 ring-amber-400'
                                : 'border-white/10 bg-black/30 text-slate-300 hover:border-sky-400/50 hover:bg-sky-500/10'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate font-bold">
                                <span className="mr-1 font-mono text-[10px] text-sky-300">#{pl.number}</span>
                                {getPlayerName(pl, useRealNames)}
                              </div>
                              <div className="text-[9px] text-slate-400">{pl.position}</div>
                            </div>
                            <span className="ml-1 shrink-0 font-mono text-[10px] font-black text-amber-300">
                              {pl.overall}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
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

