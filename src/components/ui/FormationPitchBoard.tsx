import React, { useState } from 'react';
import { ClubData, FormationId, KitColors, PlayerData } from '../../types/game';
import { FORMATIONS } from '../../systems/ai/formations';
import { getPlayerName } from '../../data/leagues';

interface FormationPitchBoardProps {
  homeClub: ClubData;
  awayClub: ClubData;
  homeFormation: FormationId;
  awayFormation: FormationId;
  useRealNames: boolean;
  homeKit?: KitColors;
  awayKit?: KitColors;
  homeLineup?: PlayerData[];
  awayLineup?: PlayerData[];
}

/**
 * EA FC 27 Live 11v11 Dual Tactical Formation Pitch Board
 * Shows all 22 starting players positioned accurately by formation + ATT/MID/DEF team strength comparison!
 */
export const FormationPitchBoard: React.FC<FormationPitchBoardProps> = ({
  homeClub,
  awayClub,
  homeFormation,
  awayFormation,
  useRealNames,
  homeKit,
  awayKit,
  homeLineup,
  awayLineup,
}) => {
  const hKit = homeKit ?? homeClub.homeKit;
  const aKit = awayKit ?? awayClub.homeKit;
  const hRoster = homeLineup && homeLineup.length === 11 ? homeLineup : homeClub.roster;
  const aRoster = awayLineup && awayLineup.length === 11 ? awayLineup : awayClub.roster;
  const [hovered, setHovered] = useState<{ side: 'home' | 'away'; player: PlayerData; role: string } | null>(
    null
  );
  const homeSlots = FORMATIONS[homeFormation];
  const awaySlots = FORMATIONS[awayFormation];

  const calcRatings = (club: ClubData) => {
    const r = club.roster.slice(0, 11);
    const avg = (list: typeof r) =>
      list.length ? Math.round(list.reduce((a, p) => a + p.overall, 0) / list.length) : club.rating;
    return {
      att: avg(r.filter((p) => ['ST', 'LW', 'RW', 'CAM'].includes(p.position))),
      mid: avg(r.filter((p) => ['CM', 'CDM', 'CAM'].includes(p.position))),
      def: avg(r.filter((p) => ['CB', 'LB', 'RB', 'GK'].includes(p.position))),
    };
  };

  const hRat = calcRatings({ ...homeClub, roster: hRoster });
  const aRat = calcRatings({ ...awayClub, roster: aRoster });

  // Map home formation (-50..+30 -> left half 18..146) and away formation mirrored (right half 174..302)
  const mapHomeX = (x: number) => 18 + ((x + 52) / 84) * 124;
  const mapAwayX = (x: number) => 302 - ((x + 52) / 84) * 124;
  const mapY = (z: number) => 92 + (z / 30) * 74;

  return (
    <div className="flex w-full max-w-md flex-col items-center">
      <div className="mb-1.5 flex w-full items-center justify-between px-1 text-[10px] font-black uppercase tracking-wider text-slate-300">
        <span className="text-emerald-300">HOME {homeFormation}</span>
        <span className="text-amber-300">⚡ TACTICAL 11v11 BOARD</span>
        <span className="text-sky-300">{awayFormation} AWAY</span>
      </div>

      <svg
        viewBox="0 0 320 184"
        className="w-full rounded-xl border border-emerald-400/30 bg-[#0d3b22] shadow-inner"
      >
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <rect
            key={i}
            x={i * 40}
            y={0}
            width={40}
            height={184}
            fill={i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)'}
          />
        ))}
        <rect x={6} y={6} width={308} height={172} fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth={1.2} />
        <line x1={160} y1={6} x2={160} y2={178} stroke="rgba(255,255,255,0.38)" strokeWidth={1} />
        <circle cx={160} cy={92} r={24} fill="none" stroke="rgba(255,255,255,0.38)" strokeWidth={1} />
        <rect x={6} y={44} width={44} height={96} fill="none" stroke="rgba(255,255,255,0.38)" strokeWidth={1} />
        <rect x={270} y={44} width={44} height={96} fill="none" stroke="rgba(255,255,255,0.38)" strokeWidth={1} />

        {/* Home 11 Players */}
        {homeSlots.map((slot, i) => {
          const pl = hRoster[i];
          const cx = mapHomeX(slot.x);
          const cy = mapY(slot.z);
          const isHov = hovered?.side === 'home' && hovered.player.id === pl?.id;
          return (
            <g
              key={`h-${i}`}
              className="cursor-pointer transition-all duration-300"
              onMouseEnter={() => pl && setHovered({ side: 'home', player: pl, role: slot.role })}
              onClick={() => pl && setHovered({ side: 'home', player: pl, role: slot.role })}
            >
              <title>
                {pl ? `#${pl.number} ${getPlayerName(pl, useRealNames)} (${slot.role} · OVR ${pl.overall})` : slot.role}
              </title>
              {isHov && (
                <circle cx={cx} cy={cy} r={10.5} fill="none" stroke="#34d399" strokeWidth={1.6} />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={7.2}
                fill={i === 0 ? '#84cc16' : hKit.primary}
                stroke={hKit.secondary || '#ffffff'}
                strokeWidth={1.3}
              />
              <text
                x={cx}
                y={cy + 2.6}
                textAnchor="middle"
                fontSize="6.5"
                fontWeight="900"
                fill="#ffffff"
              >
                {pl ? pl.number : i + 1}
              </text>
            </g>
          );
        })}

        {/* Away 11 Players */}
        {awaySlots.map((slot, i) => {
          const pl = aRoster[i];
          const cx = mapAwayX(slot.x);
          const cy = mapY(-slot.z);
          const isHov = hovered?.side === 'away' && hovered.player.id === pl?.id;
          return (
            <g
              key={`a-${i}`}
              className="cursor-pointer transition-all duration-300"
              onMouseEnter={() => pl && setHovered({ side: 'away', player: pl, role: slot.role })}
              onClick={() => pl && setHovered({ side: 'away', player: pl, role: slot.role })}
            >
              <title>
                {pl ? `#${pl.number} ${getPlayerName(pl, useRealNames)} (${slot.role} · OVR ${pl.overall})` : slot.role}
              </title>
              {isHov && (
                <circle cx={cx} cy={cy} r={10.5} fill="none" stroke="#38bdf8" strokeWidth={1.6} />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={7.2}
                fill={i === 0 ? '#facc15' : aKit.primary}
                stroke={aKit.secondary || '#0f172a'}
                strokeWidth={1.3}
              />
              <text
                x={cx}
                y={cy + 2.6}
                textAnchor="middle"
                fontSize="6.5"
                fontWeight="900"
                fill="#ffffff"
              >
                {pl ? pl.number : i + 1}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Live Inspected Player Telemetry Bar (Hover/Click any player on the 11v11 board!) */}
      {hovered && (
        <div className="mt-2 flex w-full items-center justify-between rounded-lg border border-emerald-400/35 bg-black/50 px-3 py-1.5 text-[10px]">
          <span className="font-black text-white">
            <span className={hovered.side === 'home' ? 'text-emerald-300' : 'text-sky-300'}>
              #{hovered.player.number}
            </span>{' '}
            {getPlayerName(hovered.player, useRealNames)}{' '}
            <span className="text-slate-400">({hovered.role})</span>
          </span>
          <span className="font-mono font-bold text-amber-300">
            OVR {hovered.player.overall} · PAC {hovered.player.stats.pac} · SHO {hovered.player.stats.sho} · DRI {hovered.player.stats.dri}
          </span>
        </div>
      )}

      {/* ATT / MID / DEF Strength Bars */}
      <div className="mt-2.5 grid w-full grid-cols-3 gap-2 text-center text-[10px]">
        {(
          [
            ['공격 ATT', hRat.att, aRat.att],
            ['미들 MID', hRat.mid, aRat.mid],
            ['수비 DEF', hRat.def, aRat.def],
          ] as const
        ).map(([label, hv, av]) => (
          <div key={label} className="rounded-lg border border-white/10 bg-black/35 px-2 py-1.5">
            <div className="text-[9px] font-bold text-slate-400">{label}</div>
            <div className="mt-0.5 flex items-center justify-center gap-2 font-mono text-xs font-black">
              <span className={hv >= av ? 'text-emerald-300' : 'text-slate-300'}>{hv}</span>
              <span className="text-[9px] text-slate-500">vs</span>
              <span className={av >= hv ? 'text-sky-300' : 'text-slate-300'}>{av}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

