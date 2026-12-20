import React, { useId, useMemo } from 'react';
import { ClubData, PlayerData } from '../../types/game';

interface PlayerPortraitProps {
  player: Pick<
    PlayerData,
    'id' | 'name' | 'number' | 'position' | 'overall' | 'age' | 'skinTone' | 'hairColor'
  >;
  club?: Pick<ClubData, 'emblemColor' | 'homeKit'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * High-detail broadcast-style illustrated player portrait avatar.
 * Deterministic per player: uses actual skinTone, hairColor, age, club kit colors,
 * hairstyle variation, facial features, rim lighting, and OVR tier frame.
 */
export const PlayerPortrait: React.FC<PlayerPortraitProps> = ({
  player,
  club,
  size = 'md',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const seed = useMemo(() => hashString(`${player.id}-${player.name}`), [player.id, player.name]);
  const hairStyle = seed % 6; // 0: swept, 1: buzz/short, 2: curly/voluminous, 3: side-part, 4: spiky, 5: high-fade
  const hasBeard = player.age >= 24 && seed % 3 === 0;
  const isGk = player.position === 'GK';

  const jerseyPrimary = isGk ? '#65a30d' : club?.homeKit.primary ?? '#0ea5e9';
  const jerseySecondary = isGk ? '#111827' : club?.homeKit.secondary ?? '#ffffff';
  const glowColor =
    player.overall >= 88
      ? '#fbbf24'
      : player.overall >= 82
      ? '#38bdf8'
      : club?.emblemColor ?? '#10b981';

  const dimMap = {
    xs: 'h-9 w-9',
    sm: 'h-11 w-11',
    md: 'h-14 w-14',
    lg: 'h-20 w-20',
  };

  const gradId = `bg-${uid}`;
  const skinGradId = `sk-${uid}`;

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-xl border border-white/20 bg-slate-900 shadow-lg ${dimMap[size]} ${className}`}
      style={{ boxShadow: `0 0 18px ${glowColor}33` }}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full">
        <defs>
          <radialGradient id={gradId} cx="50%" cy="32%" r="72%">
            <stop offset="0%" stopColor={glowColor} stopOpacity="0.55" />
            <stop offset="58%" stopColor="#0f172a" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#060a14" stopOpacity="1" />
          </radialGradient>
          <linearGradient id={skinGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={player.skinTone} />
            <stop offset="100%" stopColor={player.skinTone} stopOpacity="0.82" />
          </linearGradient>
        </defs>

        {/* Stadium Spotlight Backdrop */}
        <rect width="100" height="100" fill={`url(#${gradId})`} />
        <path d="M0 78 L100 62 L100 100 L0 100 Z" fill="rgba(255,255,255,0.04)" />

        {/* Shoulders & Team Jersey */}
        <path
          d="M12 100 C14 78, 28 71, 50 71 C72 71, 86 78, 88 100 Z"
          fill={jerseyPrimary}
        />
        {/* Jersey Shoulder Stripes & V-Neck Collar */}
        <path d="M22 76 L32 100 L26 100 L17 79 Z" fill={jerseySecondary} opacity="0.85" />
        <path d="M78 76 L68 100 L74 100 L83 79 Z" fill={jerseySecondary} opacity="0.85" />
        <path d="M38 71 L50 83 L62 71 Z" fill={jerseySecondary} />
        <path d="M41 70 L50 79 L59 70 Z" fill={player.skinTone} />

        {/* Subtle Chest Club Badge */}
        <circle cx="66" cy="87" r="4.2" fill={club?.emblemColor ?? '#facc15'} stroke="#ffffff" strokeWidth="1" />

        {/* Neck */}
        <rect x="42" y="57" width="16" height="17" rx="6" fill={player.skinTone} />
        <path d="M42 63 Q50 70 58 63 L58 69 Q50 74 42 69 Z" fill="rgba(0,0,0,0.16)" />

        {/* Ears */}
        <ellipse cx="29" cy="44" rx="4.2" ry="6.2" fill={player.skinTone} />
        <ellipse cx="71" cy="44" rx="4.2" ry="6.2" fill={player.skinTone} />

        {/* Sculpted Head / Jaw */}
        <path
          d="M31 38 C31 20, 69 20, 69 38 C69 52, 62 64, 50 65 C38 64, 31 52, 31 38 Z"
          fill={`url(#${skinGradId})`}
        />

        {/* Hairstyles */}
        {hairStyle === 0 && (
          <path
            d="M30 37 C29 19, 44 13, 56 15 C68 17, 72 26, 70 38 C66 28, 57 25, 47 26 C38 27, 33 31, 30 37 Z"
            fill={player.hairColor}
          />
        )}
        {hairStyle === 1 && (
          <path
            d="M31 35 C32 20, 68 20, 69 35 C64 26, 36 26, 31 35 Z"
            fill={player.hairColor}
          />
        )}
        {hairStyle === 2 && (
          <g fill={player.hairColor}>
            <circle cx="38" cy="24" r="9" />
            <circle cx="50" cy="20" r="10" />
            <circle cx="62" cy="24" r="9" />
            <circle cx="33" cy="31" r="6" />
            <circle cx="67" cy="31" r="6" />
          </g>
        )}
        {hairStyle === 3 && (
          <path
            d="M29 38 C28 18, 52 13, 66 19 C72 23, 72 32, 70 38 C64 29, 53 26, 38 28 C34 30, 31 34, 29 38 Z"
            fill={player.hairColor}
          />
        )}
        {hairStyle === 4 && (
          <path
            d="M30 37 L33 21 L41 25 L47 14 L54 23 L62 16 L67 26 L70 37 C64 28, 36 28, 30 37 Z"
            fill={player.hairColor}
          />
        )}
        {hairStyle === 5 && (
          <g fill={player.hairColor}>
            <path d="M33 34 C33 17, 45 12, 54 14 C64 16, 68 23, 67 34 C61 25, 42 25, 33 34 Z" />
            <path d="M31 36 C32 30, 35 28, 36 33 Z" opacity="0.45" />
            <path d="M69 36 C68 30, 65 28, 64 33 Z" opacity="0.45" />
          </g>
        )}

        {/* Eyebrows & Expressive Eyes */}
        <path d="M37 39 Q41 37 45 39" stroke={player.hairColor} strokeWidth="2.1" fill="none" strokeLinecap="round" />
        <path d="M55 39 Q59 37 63 39" stroke={player.hairColor} strokeWidth="2.1" fill="none" strokeLinecap="round" />
        <circle cx="41" cy="43" r="2.2" fill="#0f172a" />
        <circle cx="59" cy="43" r="2.2" fill="#0f172a" />
        <circle cx="41.7" cy="42.3" r="0.7" fill="#ffffff" />
        <circle cx="59.7" cy="42.3" r="0.7" fill="#ffffff" />

        {/* Nose & Confident Expression */}
        <path d="M50 43 L48.5 50 L51.5 50" stroke="rgba(0,0,0,0.22)" strokeWidth="1.5" fill="none" strokeLinecap="round" />
        <path d="M44 55 Q50 58 56 55" stroke="rgba(80,30,20,0.65)" strokeWidth="1.8" fill="none" strokeLinecap="round" />

        {/* Optional Stubble / Beard */}
        {hasBeard && (
          <path
            d="M34 49 C35 60, 42 65, 50 66 C58 65, 65 60, 66 49 C63 56, 56 60, 50 60 C44 60, 37 56, 34 49 Z"
            fill={player.hairColor}
            opacity="0.45"
          />
        )}

        {/* Broadcast Number Corner Tag */}
        <rect x="3" y="3" width="22" height="15" rx="4" fill="rgba(6,11,20,0.78)" />
        <text
          x="14"
          y="13.5"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="10"
          fontWeight="900"
          fontFamily="monospace"
        >
          {player.number}
        </text>
      </svg>
    </div>
  );
};

