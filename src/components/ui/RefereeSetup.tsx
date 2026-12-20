import React, { useState } from 'react';
import { ArrowLeft, Flag, Play, ShieldAlert } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { LEAGUES, LEAGUE_MAP, getClubById, getClubName, getLeagueName } from '../../data/leagues';
import { DifficultyId, LeagueId, TimeOfDay, WeatherCondition } from '../../types/game';

export const RefereeSetup: React.FC = () => {
  const { setScreen, startMatch, useRealNames, profileStats } = useGameStore();
  const [leagueId, setLeagueId] = useState<LeagueId>('epl');
  const [homeClubId, setHomeClubId] = useState('arsenal');
  const [awayClubId, setAwayClubId] = useState('man-city');
  const [difficulty, setDifficulty] = useState<DifficultyId>('professional');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('night');
  const [weather, setWeather] = useState<WeatherCondition>('clear');
  const [halfDurationSec, setHalfDurationSec] = useState<number>(120);

  const refRank =
    profileStats.matchesPlayed >= 15
      ? '🏆 FIFA 월드컵 결승 주심'
      : profileStats.matchesPlayed >= 8
        ? '⭐ UEFA 챔스 엘리트 주심'
        : profileStats.matchesPlayed >= 3
          ? '🇰🇷 프로 1급 국제 주심'
          : '📋 신인 그라운드 주심';

  const clubs = LEAGUE_MAP[leagueId].clubs;

  const handleLeagueChange = (lg: LeagueId) => {
    setLeagueId(lg);
    setHomeClubId(LEAGUE_MAP[lg].clubs[0].id);
    setAwayClubId(LEAGUE_MAP[lg].clubs[1].id);
  };

  const handleStart = () => {
    const hc = getClubById(homeClubId);
    const ac = getClubById(awayClubId);
    startMatch({
      mode: 'referee',
      homeClubId,
      awayClubId,
      homeFormation: hc.defaultFormation,
      awayFormation: ac.defaultFormation,
      difficulty,
      halfDurationSec,
      timeOfDay,
      weather,
    });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#070b12] p-6">
      <div className="mx-auto w-full max-w-4xl">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setScreen('home')}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" /> 메인 메뉴
          </button>
          <h2 className="flex items-center gap-2 text-xl font-black text-white">
            <Flag className="h-5 w-5 text-rose-400" /> 심판 모드 (REFEREE SIMULATION)
          </h2>
          <span className="rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 text-[11px] font-black text-amber-300">
            {refRank}
          </span>
        </div>

        {/* Referee Rules Guide */}
        <div className="mt-5 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-5">
          <div className="flex items-center gap-2 text-sm font-black text-amber-300">
            <ShieldAlert className="h-5 w-5" /> 주심 플레이 가이드 (AI vs AI 22명 경기)
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
            22명의 선수가 AI로 경기를 진행하며, 당신은 그라운드 주심으로 직접 뛰어다닙니다.
            볼과 <strong>5m~18m</strong> 적정 시야 거리를 유지하며 반칙·오프사이드·페널티킥 상황을 정확하게 판정하세요!
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
            {[
              ['방향키 + E', '주심 이동 및 스프린트'],
              ['Space', '휘슬 불기'],
              ['1 / 2 / 3', '구두 주의 / 옐로 / 레드카드'],
              ['4', '어드밴티지 (플레이 온)'],
              ['F / O', '페널티킥 / 오프사이드 선언'],
              ['V / Tab', '중계 ↔ 주심 백뷰 시점'],
            ].map(([k, d]) => (
              <div key={k} className="rounded-lg bg-black/30 px-2.5 py-1.5">
                <span className="font-mono font-black text-amber-300">{k}</span>
                <span className="ml-2 text-slate-300">{d}</span>
              </div>
            ))}
          </div>
        </div>

        {/* One-Click High-Tension World Derby Referee Assignments */}
        <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-950/20 p-4">
          <div className="mb-2 text-xs font-black text-rose-300">
            🔥 긴장감 폭발! 원클릭 빅매치 더비 배정
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['🇪🇸 엘 클라시코', 'laliga', 'real-madrid', 'barcelona', 'night', 'clear'],
                ['🏴 북런던 더비', 'epl', 'arsenal', 'tottenham', 'evening', 'rain'],
                ['🇮🇹 밀라노 더비', 'seriea', 'inter', 'ac-milan', 'night', 'clear'],
                ['🇩🇪 데어 클라시커', 'bundesliga', 'bayern', 'dortmund', 'night', 'snow'],
                ['🇰🇷 현대가 더비', 'kleague1', 'ulsan-hd', 'jeonbuk', 'evening', 'clear'],
              ] as Array<[string, LeagueId, string, string, TimeOfDay, WeatherCondition]>
            ).map(([label, lg, hId, aId, tod, w]) => (
              <button
                key={label}
                onClick={() => {
                  setLeagueId(lg);
                  setHomeClubId(hId);
                  setAwayClubId(aId);
                  setTimeOfDay(tod);
                  setWeather(w);
                }}
                className={`rounded-xl border px-3 py-1.5 text-xs font-black transition ${
                  homeClubId === hId && awayClubId === aId
                    ? 'border-rose-400 bg-rose-500 text-white'
                    : 'border-white/15 bg-black/35 text-slate-200 hover:border-rose-400/50 hover:bg-rose-500/20'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Select AI Match to Officiate */}
        <div className="mt-5 rounded-2xl border border-white/10 bg-[#0d1526] p-5">
          <div className="text-xs font-black text-slate-300">배정 경기 리그 선택</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {LEAGUES.map((lg) => (
              <button
                key={lg.id}
                onClick={() => handleLeagueChange(lg.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${leagueId === lg.id ? 'bg-rose-500 text-white' : 'bg-white/5 text-slate-300'
                  }`}
              >
                {getLeagueName(lg, useRealNames)}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-400">홈팀 (AI)</label>
              <select
                value={homeClubId}
                onChange={(e) => setHomeClubId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2.5 text-sm font-bold text-white"
              >
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getClubName(c, useRealNames)} (OVR {c.rating})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-400">원정팀 (AI)</label>
              <select
                value={awayClubId}
                onChange={(e) => setAwayClubId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2.5 text-sm font-bold text-white"
              >
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {getClubName(c, useRealNames)} (OVR {c.rating})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3">
            {(['amateur', 'professional', 'worldclass'] as DifficultyId[]).map((d) => (
              <button
                key={d}
                onClick={() => setDifficulty(d)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${difficulty === d ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300'
                  }`}
              >
                경기 템포: {d.toUpperCase()}
              </button>
            ))}
            <button
              onClick={() =>
                setTimeOfDay(timeOfDay === 'night' ? 'evening' : timeOfDay === 'evening' ? 'day' : 'night')
              }
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-sky-300"
            >
              조명: {timeOfDay === 'night' ? '🌙 야간' : timeOfDay === 'evening' ? '🌅 노을' : '☀️ 주간'}
            </button>
            <button
              onClick={() =>
                setWeather(weather === 'clear' ? 'rain' : weather === 'rain' ? 'snow' : 'clear')
              }
              className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-cyan-300"
            >
              날씨: {weather === 'rain' ? '🌧️ 수중전' : weather === 'snow' ? '❄️ 설원전' : '✨ 쾌청'}
            </button>
            {[60, 120, 180].map((sec) => (
              <button
                key={sec}
                onClick={() => setHalfDurationSec(sec)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${halfDurationSec === sec
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-white/5 text-slate-300'
                  }`}
              >
                전·후반 {sec / 60}분
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 flex justify-center">
          <button
            onClick={handleStart}
            className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-purple-600 px-12 py-4 text-base font-black text-white shadow-xl hover:brightness-110"
          >
            <Play className="h-5 w-5 fill-white" /> 주심으로 그라운드 입장
          </button>
        </div>
      </div>
    </div>
  );
};

