import React, { useState } from 'react';
import { CardEvent, GoalEvent, MatchStats, ShotMapEntry } from '../../types/game';
import { HALF_LENGTH, HALF_WIDTH } from '../../systems/physics/ballPhysics';

interface MatchAnalyticsPanelProps {
  stats: MatchStats;
  homeName: string;
  awayName: string;
  homeColor: string;
  awayColor: string;
  goals?: GoalEvent[];
  cards?: CardEvent[];
}

/**
 * EA FC 27 Broadcast Post-Half / Full-Time Match Analytics Panel:
 * - Interactive 2D Pitch Shot Map with xG-scaled markers & Goal Gold Stars
 * - Live Attacking Momentum Pressure Wave Graph across the match timeline
 * - 12x8 Real-Time Pitch Activity Heatmap with Attack-Zone Third Splits
 * - Broadcast Horizontal Match Events Timeline (0' -> 45' -> 90' Goals & Cards)
 */
export const MatchAnalyticsPanel: React.FC<MatchAnalyticsPanelProps> = ({
  stats,
  homeName,
  awayName,
  homeColor,
  awayColor,
  goals = [],
  cards = [],
}) => {
  const [filter, setFilter] = useState<'all' | 'home' | 'away' | 'goal'>('all');
  const [selectedShot, setSelectedShot] = useState<ShotMapEntry | null>(null);
  const allShots = stats.shotMap ?? [];
  const shots = allShots.filter((s) =>
    filter === 'all'
      ? true
      : filter === 'goal'
      ? s.outcome === 'goal'
      : s.team === filter
  );
  const avgSpeed =
    shots.length > 0
      ? Math.round(shots.reduce((acc, s) => acc + s.speedKmh, 0) / shots.length)
      : 0;
  const momentum = stats.momentumTimeline ?? [];
  const heatmap = stats.heatmapGrid ?? [];
  const hmMax = heatmap.length > 0 ? Math.max(1, ...heatmap) : 1;

  // Compute pitch-third activity splits (Home Third / Midfield / Away Third)
  let thirdHome = 0;
  let thirdMid = 0;
  let thirdAway = 0;
  if (heatmap.length === 96) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 12; c++) {
        const v = heatmap[r * 12 + c] ?? 0;
        if (c < 4) thirdHome += v;
        else if (c < 8) thirdMid += v;
        else thirdAway += v;
      }
    }
  }
  const thirdTotal = Math.max(1, thirdHome + thirdMid + thirdAway);
  const pctHome3 = Math.round((thirdHome / thirdTotal) * 100);
  const pctMid3 = Math.round((thirdMid / thirdTotal) * 100);
  const pctAway3 = Math.max(0, 100 - pctHome3 - pctMid3);

  const mapX = (px: number) => ((px + HALF_LENGTH) / (HALF_LENGTH * 2)) * 280;
  const mapY = (pz: number) => ((pz + HALF_WIDTH) / (HALF_WIDTH * 2)) * 160;

  type TimelineEvt = {
    id: string;
    minute: number;
    team: 'home' | 'away';
    icon: string;
    label: string;
    detail: string;
  };
  const timelineEvents: TimelineEvt[] = [
    ...goals.map((g) => ({
      id: `g-${g.id}`,
      minute: g.minute,
      team: g.team,
      icon: '⚽',
      label: g.scorerName,
      detail: `${g.minute}'${g.assisterName ? ` (도움: ${g.assisterName})` : ''}${g.distanceM ? ` · ${g.distanceM}m` : ''}${g.shotSpeedKmh ? ` · ${g.shotSpeedKmh}km/h` : ''}`,
    })),
    ...cards.map((c, i) => ({
      id: `c-${i}-${c.playerId}-${c.minute}`,
      minute: c.minute,
      team: c.team,
      icon: c.card === 'red' ? '🟥' : '🟨',
      label: c.playerName,
      detail: `${c.minute}' ${c.card === 'red' ? '퇴장' : '경고'}`,
    })),
  ].sort((a, b) => a.minute - b.minute);

  return (
    <div className="mt-4 space-y-3">
      {/* Row 1: 2D xG Shot Map + Live Attacking Momentum */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* 2D SVG xG SHOT MAP */}
        <div className="rounded-xl border border-white/10 bg-[#070c16] p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-300">
            <span>🎯 2D xG 슈팅 맵 ({shots.length})</span>
            <div className="flex items-center gap-1">
              {(
                [
                  ['all', '전체'],
                  ['home', '홈'],
                  ['away', '원정'],
                  ['goal', '★골'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  onClick={() => {
                    setFilter(id);
                    setSelectedShot(null);
                  }}
                  className={`rounded px-1.5 py-0.5 text-[9px] font-black transition ${
                    filter === id
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-white/10 text-slate-300 hover:bg-white/20'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          <svg viewBox="0 0 280 160" className="w-full rounded-lg border border-emerald-500/25 bg-[#0c3a23]">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
              <rect
                key={i}
                x={i * 35}
                y={0}
                width={35}
                height={160}
                fill={i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)'}
              />
            ))}
            <rect x={4} y={4} width={272} height={152} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={1.2} />
            <line x1={140} y1={4} x2={140} y2={156} stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
            <circle cx={140} cy={80} r={22} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
            <rect x={4} y={36} width={44} height={88} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
            <rect x={232} y={36} width={44} height={88} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
            <rect x={4} y={56} width={16} height={48} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.9} />
            <rect x={260} y={56} width={16} height={48} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.9} />

            {shots.map((s, idx) => {
              const cx = Math.max(8, Math.min(272, mapX(s.x)));
              const cy = Math.max(8, Math.min(152, mapY(s.z)));
              const r = Math.max(3.5, Math.min(9, 3.2 + s.xg * 8.5));
              const isGoal = s.outcome === 'goal';
              const fill = isGoal
                ? '#facc15'
                : s.team === 'home'
                ? homeColor || '#10b981'
                : awayColor || '#38bdf8';
              return (
                <g
                  key={idx}
                  className="cursor-pointer"
                  onMouseEnter={() => setSelectedShot(s)}
                  onClick={() => setSelectedShot(s)}
                >
                  <title>
                    {`${s.minute}' ${s.playerName} (${s.outcome === 'goal' ? '골!' : s.outcome === 'on-target' ? '유효슈팅' : '빗나감'}) · xG ${s.xg.toFixed(2)} · ${s.speedKmh} km/h`}
                  </title>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={r}
                    fill={fill}
                    fillOpacity={isGoal ? 0.98 : s.outcome === 'on-target' ? 0.85 : 0.45}
                    stroke={isGoal ? '#ffffff' : 'rgba(255,255,255,0.75)'}
                    strokeWidth={isGoal ? 1.8 : 0.9}
                  />
                  {isGoal && (
                    <text
                      x={cx}
                      y={cy + 2.5}
                      textAnchor="middle"
                      fontSize="7"
                      fontWeight="900"
                      fill="#090e1a"
                    >
                      ★
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: homeColor || '#10b981' }} />
              {homeName} (→)
            </span>
            <span className="font-mono text-amber-300">
              {avgSpeed > 0 ? `평균 ${avgSpeed}km/h` : '★ 골'}
            </span>
            <span className="flex items-center gap-1">
              (←) {awayName}
              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: awayColor || '#38bdf8' }} />
            </span>
          </div>
          {selectedShot && (
            <div className="mt-1.5 flex items-center justify-between rounded-lg border border-emerald-400/30 bg-emerald-950/35 px-2.5 py-1 text-[10px] font-bold text-emerald-100">
              <span>
                {selectedShot.outcome === 'goal' ? '⚽' : '🎯'} {selectedShot.minute}&apos; {selectedShot.playerName} (
                {selectedShot.outcome === 'goal'
                  ? '득점!'
                  : selectedShot.outcome === 'on-target'
                  ? '유효슈팅'
                  : '빗나감'}
                )
              </span>
              <span className="font-mono text-amber-300">
                xG {selectedShot.xg.toFixed(2)} · {selectedShot.speedKmh} km/h
              </span>
            </div>
          )}
        </div>

        {/* 2D LIVE PITCH ACTIVITY HEATMAP */}
        <div className="rounded-xl border border-white/10 bg-[#070c16] p-3">
          <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-300">
            <span>🔥 2D 피치 활동 히트맵</span>
            <span className="font-mono text-[10px] text-amber-300">
              {thirdHome + thirdMid + thirdAway > 0 ? `${pctHome3}% · ${pctMid3}% · ${pctAway3}%` : '수집 중'}
            </span>
          </div>
          <svg viewBox="0 0 280 160" className="w-full rounded-lg border border-amber-500/25 bg-[#0b2e1c]">
            <defs>
              <filter id="hmBlur" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="7.5" />
              </filter>
            </defs>
            {/* Pitch markings */}
            <rect x={4} y={4} width={272} height={152} fill="none" stroke="rgba(255,255,255,0.38)" strokeWidth={1.1} />
            <line x1={140} y1={4} x2={140} y2={156} stroke="rgba(255,255,255,0.32)" strokeWidth={1} />
            <circle cx={140} cy={80} r={22} fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth={1} />
            <rect x={4} y={36} width={44} height={88} fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth={1} />
            <rect x={232} y={36} width={44} height={88} fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth={1} />
            {/* Thermal Activity Blobs */}
            <g filter="url(#hmBlur)">
              {heatmap.length === 96 &&
                heatmap.map((val, idx) => {
                  if (!val || val <= 0) return null;
                  const r = Math.floor(idx / 12);
                  const c = idx % 12;
                  const norm = Math.min(1, val / hmMax);
                  const cx = 4 + ((c + 0.5) / 12) * 272;
                  const cy = 4 + ((r + 0.5) / 8) * 152;
                  const fill =
                    norm > 0.72
                      ? '#ef4444'
                      : norm > 0.44
                      ? '#f97316'
                      : norm > 0.22
                      ? '#facc15'
                      : '#22c55e';
                  return (
                    <circle
                      key={idx}
                      cx={cx}
                      cy={cy}
                      r={10 + norm * 10}
                      fill={fill}
                      fillOpacity={0.28 + norm * 0.62}
                    />
                  );
                })}
            </g>
          </svg>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
            <span>{homeName} 진영 {pctHome3}%</span>
            <span>중원 {pctMid3}%</span>
            <span>{awayName} 진영 {pctAway3}%</span>
          </div>
        </div>
      </div>

      {/* Row 2: Attacking Momentum Wave + Broadcast Match Events Timeline */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {/* LIVE ATTACKING MOMENTUM WAVE GRAPH */}
        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#070c16] p-3">
          <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-300">
            <span>📈 공격 모멘텀 흐름</span>
            <span className="text-slate-400">0&apos; → 90&apos;</span>
          </div>
          <div className="relative flex h-[96px] items-center gap-[2px] rounded-lg border border-white/10 bg-black/40 px-2 py-2">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/20" />
            {momentum.length === 0 ? (
              <div className="w-full text-center text-[11px] text-slate-500">경기 데이터 수집 중...</div>
            ) : (
              momentum.map((val, idx) => {
                const clamped = Math.max(-1, Math.min(1, val));
                const pct = Math.max(8, Math.abs(clamped) * 48);
                const isHome = clamped >= 0;
                return (
                  <div key={idx} className="relative flex h-full flex-1 flex-col justify-center">
                    <div
                      className="w-full rounded-[2px] transition-all"
                      style={{
                        height: `${pct}%`,
                        backgroundColor: isHome ? homeColor || '#10b981' : awayColor || '#38bdf8',
                        opacity: 0.88,
                        transform: isHome ? 'translateY(-50%)' : 'translateY(50%)',
                      }}
                    />
                  </div>
                );
              })
            )}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
            <span>▲ {homeName} 우세</span>
            <span>▼ {awayName} 우세</span>
          </div>
        </div>

        {/* BROADCAST MATCH EVENTS TIMELINE (0' -> 45' -> 90') */}
        <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#070c16] p-3">
          <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-300">
            <span>⏱️ 주요 이벤트 타임라인 ({timelineEvents.length})</span>
            <span className="text-slate-400">⚽ 골 · 🟨/🟥 카드</span>
          </div>
          {timelineEvents.length === 0 ? (
            <div className="flex h-[96px] items-center justify-center rounded-lg border border-white/10 bg-black/40 text-[11px] text-slate-500">
              아직 기록된 득점·카드 이벤트가 없습니다.
            </div>
          ) : (
            <div className="flex h-[96px] flex-col justify-center rounded-lg border border-white/10 bg-black/40 px-3 py-2">
              <div className="relative h-12 w-full">
                {/* 0' -> 45' -> 90' axis line */}
                <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-white/20" />
                <div className="absolute left-1/2 top-1 bottom-1 w-px bg-amber-400/40" />
                {timelineEvents.map((ev) => {
                  const leftPct = Math.max(4, Math.min(96, (ev.minute / 90) * 100));
                  const isHome = ev.team === 'home';
                  return (
                    <div
                      key={ev.id}
                      title={`${ev.label} · ${ev.detail}`}
                      style={{ left: `${leftPct}%` }}
                      className={`group absolute -translate-x-1/2 cursor-pointer ${
                        isHome ? 'top-0' : 'bottom-0'
                      }`}
                    >
                      <span className="inline-flex items-center justify-center rounded-full bg-slate-900/90 px-1 text-[12px] shadow ring-1 ring-white/20 transition group-hover:scale-125">
                        {ev.icon}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 flex max-h-9 flex-wrap gap-x-2 gap-y-0.5 overflow-y-auto text-[9px] font-bold text-slate-300">
                {timelineEvents.slice(-6).map((ev) => (
                  <span key={`lbl-${ev.id}`} className="truncate">
                    {ev.icon} {ev.minute}&apos;{' '}
                    <span className={ev.team === 'home' ? 'text-emerald-300' : 'text-sky-300'}>
                      {ev.label}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
            <span>0&apos;</span>
            <span className="text-amber-300/80">HT 45&apos;</span>
            <span>90&apos;</span>
          </div>
        </div>
      </div>
    </div>
  );
};
