import React, { useState } from 'react';
import { ClubData, PlayerData } from '../../types/game';
import { getPlayerName } from '../../data/leagues';
import { getPlayerTraits, TRAIT_MAP } from '../../systems/traits/playerTraits';
import { PlayerPortrait } from './PlayerPortrait';

interface FCPlayerCardProps {
  player: PlayerData;
  club: ClubData;
  useRealNames?: boolean;
  enhanceLevel?: number; // FC Online +1..+8 enhancement badge!
  size?: 'sm' | 'md' | 'lg';
  badgeLabel?: string;
}

/**
 * Authentic EA FC 27 / FC Online Holographic Foil Shield Player Card
 * Supports Rare Gold, UCL Electric Sapphire, TOTY/ICON Gold-Pearl & FC Online +1~+8 Enhancement Badges!
 */
export const FCPlayerCard: React.FC<FCPlayerCardProps> = ({
  player,
  club,
  useRealNames = true,
  enhanceLevel = 1,
  size = 'md',
  badgeLabel,
}) => {
  const traits = getPlayerTraits(player).slice(0, 3);
  const ovr = player.overall;

  const tierStyle =
    ovr >= 90 || enhanceLevel >= 7
      ? {
          bg: 'from-[#fff7d6] via-[#f5c85b] to-[#9b6b12]',
          border: 'border-amber-200',
          text: 'text-[#2b1a02]',
          sub: 'text-[#4d3006]',
          glow: 'shadow-[0_0_32px_rgba(250,204,21,0.42)]',
          tierName: 'ICON / TOTY',
        }
      : ovr >= 85 || enhanceLevel >= 5
      ? {
          bg: 'from-[#1e3a8a] via-[#1d4ed8] to-[#0f172a]',
          border: 'border-sky-300/80',
          text: 'text-white',
          sub: 'text-sky-200',
          glow: 'shadow-[0_0_28px_rgba(56,189,248,0.38)]',
          tierName: 'UCL HERO',
        }
      : ovr >= 80
      ? {
          bg: 'from-[#fde68a] via-[#d97706] to-[#78350f]',
          border: 'border-amber-300/80',
          text: 'text-[#1c1002]',
          sub: 'text-[#3b2005]',
          glow: 'shadow-[0_0_22px_rgba(245,158,11,0.3)]',
          tierName: 'RARE GOLD',
        }
      : {
          bg: 'from-[#e2e8f0] via-[#94a3b8] to-[#334155]',
          border: 'border-slate-300/70',
          text: 'text-slate-950',
          sub: 'text-slate-800',
          glow: 'shadow-xl',
          tierName: 'PRO SILVER',
        };

  const enhanceStyle =
    enhanceLevel >= 8
      ? 'bg-gradient-to-r from-cyan-300 via-white to-amber-300 text-slate-950 border-white'
      : enhanceLevel >= 5
      ? 'bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950 border-amber-100'
      : enhanceLevel >= 2
      ? 'bg-gradient-to-r from-slate-200 to-slate-400 text-slate-950 border-white/70'
      : 'bg-amber-900/90 text-amber-100 border-amber-500/60';

  const widthClass = size === 'sm' ? 'w-40 p-2.5' : size === 'lg' ? 'w-60 p-4' : 'w-48 p-3';
  const [tilt, setTilt] = useState<{ rx: number; ry: number; gx: number; gy: number; active: boolean }>({
    rx: 0,
    ry: 0,
    gx: 50,
    gy: 20,
    active: false,
  });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    setTilt({
      rx: (0.5 - py) * 14,
      ry: (px - 0.5) * 16,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 20, active: false });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        transform: tilt.active
          ? `perspective(650px) rotateX(${tilt.rx.toFixed(1)}deg) rotateY(${tilt.ry.toFixed(1)}deg) scale(1.03)`
          : 'perspective(650px) rotateX(0deg) rotateY(0deg) scale(1)',
        transition: tilt.active ? 'transform 80ms ease-out' : 'transform 260ms ease-out',
      }}
      className={`relative overflow-hidden rounded-t-2xl rounded-b-[2.2rem] border-2 bg-gradient-to-br ${tierStyle.bg} ${tierStyle.border} ${tierStyle.glow} ${widthClass} select-none will-change-transform`}
    >
      {/* Dynamic 3D Mouse-Tracked Holographic Metallic Foil Glare */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-150"
        style={{
          opacity: tilt.active ? 0.42 : 0.14,
          background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0.12) 38%, transparent 72%)`,
        }}
      />
      <div className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rotate-45 bg-white/20 blur-xl" />

      {/* Top Badge Strip */}
      <div className="mb-1 flex items-center justify-between text-[9px] font-black tracking-widest uppercase">
        <span className={`rounded bg-black/25 px-1.5 py-0.5 text-white`}>
          {badgeLabel ?? tierStyle.tierName}
        </span>
        <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-black ${enhanceStyle}`}>
          +{enhanceLevel}
        </span>
      </div>

      {/* Upper Row: OVR + POS + Club Bar + Portrait */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-col items-center leading-none">
          <span className={`font-mono ${size === 'sm' ? 'text-2xl' : 'text-3xl'} font-black ${tierStyle.text}`}>
            {ovr}
          </span>
          <span className={`mt-0.5 text-[11px] font-black tracking-wider ${tierStyle.sub}`}>
            {player.position}
          </span>
          <span
            className="mt-1.5 h-2 w-7 rounded-full border border-white/50 shadow"
            style={{ backgroundColor: club.emblemColor }}
            title={club.shortName}
          />
          <span className={`mt-0.5 text-[9px] font-black ${tierStyle.sub}`}>#{player.number}</span>
        </div>

        <div className="flex-1 flex justify-center">
          <PlayerPortrait player={player} club={club} size={size === 'sm' ? 'md' : 'lg'} />
        </div>
      </div>

      {/* Player Nameplate */}
      <div className={`mt-2 truncate border-y border-black/15 py-1 text-center font-black ${size === 'sm' ? 'text-xs' : 'text-sm'} ${tierStyle.text}`}>
        {getPlayerName(player, useRealNames)}
      </div>

      {/* PlayStyle+ Trait Icons */}
      {traits.length > 0 && (
        <div className="mt-1.5 flex justify-center gap-1">
          {traits.map((tid) => {
            const meta = TRAIT_MAP[tid];
            if (!meta) return null;
            return (
              <span
                key={tid}
                title={`${meta.name}: ${meta.shortDesc}`}
                className="inline-flex items-center gap-0.5 rounded-md bg-black/35 px-1.5 py-0.5 text-[9px] font-bold text-amber-200"
              >
                <span>{meta.icon}</span>
                {size !== 'sm' && <span className="max-w-[54px] truncate">{meta.name}</span>}
              </span>
            );
          })}
        </div>
      )}

      {/* 6-Stat EA FC Grid */}
      <div className={`mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono ${size === 'sm' ? 'text-[10px]' : 'text-[11px]'} font-black ${tierStyle.text}`}>
        <div className="flex justify-between">
          <span className="opacity-75">PAC</span>
          <span>{player.stats.pac}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">DRI</span>
          <span>{player.stats.dri}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">SHO</span>
          <span>{player.stats.sho}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">DEF</span>
          <span>{player.stats.def}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">PAS</span>
          <span>{player.stats.pas}</span>
        </div>
        <div className="flex justify-between">
          <span className="opacity-75">PHY</span>
          <span>{player.stats.phy}</span>
        </div>
      </div>
    </div>
  );
};
