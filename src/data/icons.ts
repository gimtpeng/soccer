import { ClubData, PlayerData, Position, CelebrationId } from '../types/game';

function makeIconPlayer(
  clubKey: string,
  idx: number,
  name: string,
  pos: Position,
  number: number,
  ovr: number,
  heightCm: number,
  foot: 'R' | 'L' = 'R',
  skinTone = '#f1c7a6',
  hairColor = '#1c1510',
  signatureCelebration: CelebrationId = 'crown'
): PlayerData {
  const clamp = (v: number) => Math.max(45, Math.min(99, Math.round(v)));
  const stats =
    pos === 'GK'
      ? {
          pac: clamp(ovr - 22),
          sho: clamp(ovr - 30),
          pas: clamp(ovr - 6),
          dri: clamp(ovr - 14),
          def: clamp(ovr + 3),
          phy: clamp(ovr + 1),
        }
      : pos === 'CB'
      ? {
          pac: clamp(ovr - 5),
          sho: clamp(ovr - 20),
          pas: clamp(ovr - 4),
          dri: clamp(ovr - 10),
          def: clamp(ovr + 3),
          phy: clamp(ovr + 3),
        }
      : pos === 'LB' || pos === 'RB'
      ? {
          pac: clamp(ovr + 3),
          sho: clamp(ovr - 8),
          pas: clamp(ovr),
          dri: clamp(ovr - 1),
          def: clamp(ovr - 1),
          phy: clamp(ovr),
        }
      : pos === 'CDM' || pos === 'CM' || pos === 'CAM'
      ? {
          pac: clamp(ovr - 2),
          sho: clamp(ovr - 1),
          pas: clamp(ovr + 3),
          dri: clamp(ovr + 3),
          def: clamp(pos === 'CDM' ? ovr + 1 : pos === 'CM' ? ovr - 4 : ovr - 16),
          phy: clamp(ovr - 1),
        }
      : {
          pac: clamp(ovr + 2),
          sho: clamp(ovr + 3),
          pas: clamp(ovr - 2),
          dri: clamp(ovr + 3),
          def: clamp(ovr - 30),
          phy: clamp(ovr - 1),
        };

  return {
    id: `icon-${clubKey}-p${idx + 1}`,
    name,
    fakeName: `ICON ${name}`,
    number,
    position: pos,
    foot,
    heightCm,
    age: 27,
    overall: ovr,
    stats,
    marketValue: 120,
    wage: 350,
    skinTone,
    hairColor,
    signatureCelebration,
  };
}

export const ICON_CLUBS: ClubData[] = [
  {
    id: 'fc-icons-xi',
    leagueId: 'epl',
    name: '👑 FC ICONS XI',
    fakeName: '👑 FC ICONS XI',
    shortName: 'ICN',
    emblemColor: '#f59e0b',
    homeKit: {
      primary: '#f8fafc',
      secondary: '#d97706',
      shorts: '#f8fafc',
      socks: '#d97706',
      pattern: 'pinstripes',
    },
    awayKit: {
      primary: '#111827',
      secondary: '#facc15',
      shorts: '#111827',
      socks: '#facc15',
      pattern: 'diamond',
    },
    defaultFormation: '4-3-3',
    rating: 96,
    budget: 999,
    stadium: 'Icons Legend Arena',
    roster: [
      makeIconPlayer('world', 0, 'Lev Yashin', 'GK', 1, 96, 189, 'R', '#f2cbb0', '#1c1510', 'crown'),
      makeIconPlayer('world', 1, 'Roberto Carlos', 'LB', 3, 94, 168, 'L', '#c98e62', '#17120e', 'siu'),
      makeIconPlayer('world', 2, 'Paolo Maldini', 'CB', 3, 96, 186, 'L', '#ecc09f', '#1c140e', 'respect'),
      makeIconPlayer('world', 3, 'Franz Beckenbauer', 'CB', 5, 96, 181, 'R', '#f3ccb0', '#3d2b1f', 'crown'),
      makeIconPlayer('world', 4, 'Cafu', 'RB', 2, 94, 176, 'R', '#8d5524', '#14100d', 'slide'),
      makeIconPlayer('world', 5, 'Patrick Vieira', 'CDM', 4, 94, 192, 'R', '#6b3f21', '#111111', 'crown'),
      makeIconPlayer('world', 6, 'Zinedine Zidane', 'CAM', 10, 96, 185, 'R', '#ebc1a2', '#261e19', 'crown'),
      makeIconPlayer('world', 7, 'Andrea Pirlo', 'CM', 21, 94, 177, 'R', '#ecc09f', '#2b1e14', 'zen'),
      makeIconPlayer('world', 8, 'Ronaldinho', 'LW', 10, 95, 182, 'R', '#b97b4e', '#14100d', 'camera'),
      makeIconPlayer('world', 9, 'Pelé', 'RW', 10, 97, 173, 'R', '#7a4926', '#111111', 'crown'),
      makeIconPlayer('world', 10, 'Ronaldo Nazário', 'ST', 9, 96, 183, 'R', '#c68657', '#16110d', 'siu'),
      // Iconic Bench Legends
      makeIconPlayer('world', 11, 'Gianluigi Buffon', 'GK', 1, 95, 192, 'R', '#ecc09f', '#1e1610', 'crown'),
      makeIconPlayer('world', 12, 'Diego Maradona', 'CAM', 10, 97, 165, 'L', '#e0ac84', '#16110e', 'crown'),
      makeIconPlayer('world', 13, 'Johan Cruyff', 'ST', 14, 95, 180, 'R', '#f2cbb0', '#5a3f28', 'zen'),
      makeIconPlayer('world', 14, 'Thierry Henry', 'LW', 14, 95, 188, 'R', '#7c4b29', '#111111', 'cold'),
      makeIconPlayer('world', 15, 'David Beckham', 'RW', 7, 94, 183, 'R', '#f4cfb4', '#b8944f', 'slide'),
      makeIconPlayer('world', 16, 'Kaká', 'CAM', 22, 94, 186, 'R', '#efc5a5', '#2c1e14', 'respect'),
      makeIconPlayer('world', 17, 'Lothar Matthäus', 'CM', 10, 94, 174, 'R', '#f2cbb0', '#3d2d1e', 'crown'),
    ],
  },
  {
    id: 'korea-alltime-icons',
    leagueId: 'kleague1',
    name: '🇰🇷 K-ICONS & LEGENDS',
    fakeName: '🇰🇷 K-ICONS & LEGENDS',
    shortName: 'KIC',
    emblemColor: '#dc2626',
    homeKit: {
      primary: '#b91c1c',
      secondary: '#facc15',
      shorts: '#111827',
      socks: '#b91c1c',
      pattern: 'diamond',
    },
    awayKit: {
      primary: '#0f172a',
      secondary: '#fbbf24',
      shorts: '#0f172a',
      socks: '#fbbf24',
      pattern: 'pinstripes',
    },
    defaultFormation: '4-2-3-1',
    rating: 93,
    budget: 999,
    stadium: 'Seoul Legends Stadium',
    roster: [
      makeIconPlayer('kr', 0, '이운재', 'GK', 1, 91, 182, 'R', '#f1c9a8', '#161311', 'crown'),
      makeIconPlayer('kr', 1, '이영표', 'LB', 12, 91, 176, 'R', '#f1c9a8', '#161311', 'slide'),
      makeIconPlayer('kr', 2, '홍명보', 'CB', 20, 92, 182, 'R', '#f0c7a5', '#171412', 'respect'),
      makeIconPlayer('kr', 3, 'Rio Ferdinand', 'CB', 5, 93, 189, 'R', '#9e6b47', '#14100d', 'crown'),
      makeIconPlayer('kr', 4, 'Philipp Lahm', 'RB', 21, 93, 170, 'R', '#f3ceb4', '#4a3520', 'respect'),
      makeIconPlayer('kr', 5, '유상철', 'CDM', 6, 92, 184, 'R', '#efc5a4', '#161311', 'crown'),
      makeIconPlayer('kr', 6, '박지성', 'CM', 7, 93, 175, 'R', '#f1c9a8', '#161311', 'slide'),
      makeIconPlayer('kr', 7, 'Ruud Gullit', 'CAM', 10, 95, 191, 'R', '#8c5630', '#14100d', 'crown'),
      makeIconPlayer('kr', 8, '안정환', 'LW', 19, 91, 178, 'R', '#f2cbb0', '#181412', 'camera'),
      makeIconPlayer('kr', 9, '차범근', 'RW', 11, 94, 179, 'R', '#edc2a0', '#161311', 'crown'),
      makeIconPlayer('kr', 10, 'Didier Drogba', 'ST', 11, 93, 189, 'R', '#6c3e20', '#111111', 'slide'),
      // Legends Bench
      makeIconPlayer('kr', 11, 'Petr Čech', 'GK', 1, 93, 196, 'L', '#f3cfb6', '#4c3826', 'respect'),
      makeIconPlayer('kr', 12, 'Steven Gerrard', 'CM', 8, 94, 183, 'R', '#f3ccb2', '#3a291c', 'camera'),
      makeIconPlayer('kr', 13, 'Frank Lampard', 'CM', 8, 93, 184, 'R', '#f4cfb6', '#3e2d1f', 'crown'),
      makeIconPlayer('kr', 14, 'Xavi', 'CM', 6, 94, 170, 'R', '#ecc1a0', '#1e1610', 'zen'),
      makeIconPlayer('kr', 15, 'Andrés Iniesta', 'CAM', 8, 94, 171, 'R', '#f2cbb2', '#1e1610', 'respect'),
      makeIconPlayer('kr', 16, 'Marco van Basten', 'ST', 9, 94, 188, 'R', '#f3ceb4', '#3d2a1c', 'crown'),
      makeIconPlayer('kr', 17, 'Wayne Rooney', 'ST', 10, 93, 176, 'R', '#f4d0b6', '#4a3423', 'siu'),
    ],
  },
];

export const ICON_BADGE_MAP: Record<string, string> = {
  'fc-icons-xi': '👑',
  'korea-alltime-icons': '👑',
};
