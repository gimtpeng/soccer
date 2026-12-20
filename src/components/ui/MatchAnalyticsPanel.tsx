import React, { useState } from 'react';
import { MatchStats, ShotMapEntry } from '../../types/game';
import { HALF_LENGTH, HALF_WIDTH } from '../../systems/physics/ballPhysics';

interface MatchAnalyticsPanelProps {
  stats: MatchStats;
  homeName: string;
  awayName: string;
  homeColor: string;
  awayColor: string;
}

/**
 * EA FC 27 Broadcast Post-Half / Full-Time Match Analytics Panel:
 * - Interactive 2D Pitch Shot Map with xG-scaled markers & Goal Gold Stars
 * - Live Attacking Momentum Pressure Wave Graph across the match timeline
 */
export const MatchAnalyticsPanel: React.FC<MatchAnalyticsPanelProps> = ({
  stats,
  homeName,
  awayName,
  homeColor,
  awayColor,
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

  const mapX = (px: number) => ((px + HALF_LENGTH) / (HALF_LENGTH * 2)) * 280;
  const mapY = (pz: number) => ((pz + HALF_WIDTH) / (HALF_WIDTH * 2)) * 160;

  return (
    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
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
          {/* Alternating Mowed Pitch Stripes */}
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
          {/* Pitch Markings */}
          <rect x={4} y={4} width={272} height={152} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={1.2} />
          <line x1={140} y1={4} x2={140} y2={156} stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
          <circle cx={140} cy={80} r={22} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
          {/* Left & Right Penalty Boxes */}
          <rect x={4} y={36} width={44} height={88} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
          <rect x={232} y={36} width={44} height={88} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={1} />
          <rect x={4} y={56} width={16} height={48} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.9} />
          <rect x={260} y={56} width={16} height={48} fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth={0.9} />

          {/* Shot Dots scaled by xG */}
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

      {/* LIVE ATTACKING MOMENTUM WAVE GRAPH */}
      <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#070c16] p-3">
        <div className="mb-2 flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-300">
          <span>📈 공격 모멘텀 흐름</span>
          <span className="text-slate-400">0&apos; → 90&apos;</span>
        </div>
        <div className="relative flex h-[116px] items-center gap-[2px] rounded-lg border border-white/10 bg-black/40 px-2 py-2">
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
    </div>
  );
};

