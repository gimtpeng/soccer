import { ClubData, PlayerData, Position } from '../types/game';

function makeNatPlayer(
  natId: string,
  idx: number,
  name: string,
  pos: Position,
  number: number,
  ovr: number,
  foot: 'R' | 'L' = 'R',
  skinTone = '#f5d0b5',
  hairColor = '#1a1410'
): PlayerData {
  const clamp = (v: number) => Math.max(40, Math.min(99, Math.round(v)));
  const stats =
    pos === 'GK'
      ? { pac: clamp(ovr - 24), sho: clamp(ovr - 32), pas: clamp(ovr - 8), dri: clamp(ovr - 18), def: clamp(ovr + 3), phy: clamp(ovr) }
      : pos === 'CB'
        ? { pac: clamp(ovr - 4), sho: clamp(ovr - 22), pas: clamp(ovr - 6), dri: clamp(ovr - 12), def: clamp(ovr + 4), phy: clamp(ovr + 4) }
        : pos === 'LB' || pos === 'RB'
          ? { pac: clamp(ovr + 5), sho: clamp(ovr - 14), pas: clamp(ovr), dri: clamp(ovr - 1), def: clamp(ovr), phy: clamp(ovr - 2) }
          : pos === 'CDM' || pos === 'CM' || pos === 'CAM'
            ? { pac: clamp(ovr), sho: clamp(ovr - 2), pas: clamp(ovr + 4), dri: clamp(ovr + 3), def: clamp(pos === 'CDM' ? ovr + 2 : ovr - 12), phy: clamp(ovr - 2) }
            : { pac: clamp(ovr + 4), sho: clamp(ovr + 5), pas: clamp(ovr - 3), dri: clamp(ovr + 4), def: clamp(ovr - 28), phy: clamp(ovr) };

  return {
    id: `nat-${natId}-p${idx + 1}`,
    name,
    fakeName: name,
    number,
    position: pos,
    foot,
    heightCm: pos === 'GK' || pos === 'CB' ? 188 : 179,
    age: 25,
    overall: ovr,
    stats,
    marketValue: 45,
    wage: 120,
    skinTone,
    hairColor,
  };
}

export interface NationalTeamEntry {
  flag: string;
  club: ClubData;
}

const buildNation = (
  id: string,
  flag: string,
  name: string,
  shortName: string,
  emblemColor: string,
  homeKit: ClubData['homeKit'],
  awayKit: ClubData['awayKit'],
  rating: number,
  stadium: string,
  players: Array<[string, Position, number, number, 'R' | 'L', string?, string?]>
): NationalTeamEntry => ({
  flag,
  club: {
    id: `nat-${id}`,
    leagueId: 'kleague1',
    name: `${flag} ${name}`,
    fakeName: `${flag} ${name}`,
    shortName,
    emblemColor,
    homeKit,
    awayKit,
    defaultFormation: '4-2-3-1',
    rating,
    budget: 0,
    stadium,
    roster: players.map((p, idx) =>
      makeNatPlayer(id, idx, p[0], p[1], p[2], p[3], p[4], p[5] ?? '#f5d0b5', p[6] ?? '#1a1410')
    ),
  },
});

export const NATIONAL_TEAM_ENTRIES: NationalTeamEntry[] = [
  buildNation(
    'kor', '🇰🇷', '대한민국', 'KOR', '#dc2626',
    { primary: '#dc2626', secondary: '#1e3a8a', shorts: '#dc2626', socks: '#dc2626' },
    { primary: '#ffffff', secondary: '#dc2626', shorts: '#111827', socks: '#ffffff' },
    82, '서울 월드컵경기장',
    [
      ['조현우', 'GK', 21, 82, 'R'],
      ['김진수', 'LB', 3, 78, 'L'],
      ['Kim Min-Jae', 'CB', 4, 87, 'R'],
      ['김영권', 'CB', 19, 78, 'L'],
      ['설영우', 'RB', 22, 79, 'R'],
      ['황인범', 'CDM', 6, 82, 'R'],
      ['백승호', 'CM', 8, 79, 'R'],
      ['Lee Kang-In', 'CAM', 18, 86, 'L'],
      ['Son Heung-Min', 'LW', 7, 89, 'R'],
      ['엄원상', 'RW', 11, 79, 'R'],
      ['Hwang Hee-Chan', 'ST', 9, 82, 'R'],
    ]
  ),
  buildNation(
    'fra', '🇫🇷', '프랑스', 'FRA', '#1d4ed8',
    { primary: '#1e3a8a', secondary: '#ffffff', shorts: '#ffffff', socks: '#dc2626' },
    { primary: '#ffffff', secondary: '#1e3a8a', shorts: '#1e3a8a', socks: '#ffffff' },
    90, '스타드 드 프랑스',
    [
      ['Mike Maignan', 'GK', 16, 88, 'R', '#8d5524', '#111111'],
      ['Theo Hernandez', 'LB', 22, 86, 'L'],
      ['William Saliba', 'CB', 17, 89, 'R', '#b97c52', '#111111'],
      ['Ibrahima Konate', 'CB', 15, 86, 'R', '#8d5524', '#111111'],
      ['Jules Kounde', 'RB', 5, 86, 'R', '#8d5524', '#111111'],
      ['Aurelien Tchouameni', 'CDM', 8, 86, 'R', '#8d5524', '#111111'],
      ['Eduardo Camavinga', 'CM', 6, 85, 'L', '#8d5524', '#111111'],
      ['Michael Olise', 'CAM', 11, 88, 'L', '#b97c52', '#111111'],
      ['Bradley Barcola', 'LW', 20, 86, 'R', '#8d5524', '#111111'],
      ['Ousmane Dembele', 'RW', 7, 90, 'L', '#8d5524', '#111111'],
      ['Kylian Mbappe', 'ST', 10, 92, 'R', '#b97c52', '#111111'],
    ]
  ),
  buildNation(
    'arg', '🇦🇷', '아르헨티나', 'ARG', '#38bdf8',
    { primary: '#7dd3fc', secondary: '#ffffff', shorts: '#ffffff', socks: '#ffffff' },
    { primary: '#1e3a8a', secondary: '#7dd3fc', shorts: '#1e3a8a', socks: '#1e3a8a' },
    89, '에스타디오 모누멘탈',
    [
      ['Emiliano Martinez', 'GK', 23, 88, 'R'],
      ['Nicolas Tagliafico', 'LB', 3, 82, 'L'],
      ['Cristian Romero', 'CB', 13, 86, 'R'],
      ['Lisandro Martinez', 'CB', 25, 85, 'L'],
      ['Nahuel Molina', 'RB', 26, 82, 'R'],
      ['Enzo Fernandez', 'CDM', 8, 86, 'R'],
      ['Alexis Mac Allister', 'CM', 20, 88, 'R'],
      ['Paulo Dybala', 'CAM', 10, 87, 'L'],
      ['Julian Alvarez', 'LW', 9, 88, 'R'],
      ['Franco Mastantuono', 'RW', 17, 83, 'L'],
      ['Lautaro Martinez', 'ST', 22, 90, 'R'],
    ]
  ),
  buildNation(
    'esp', '🇪🇸', '스페인', 'ESP', '#dc2626',
    { primary: '#dc2626', secondary: '#facc15', shorts: '#1e3a8a', socks: '#dc2626' },
    { primary: '#fef08a', secondary: '#dc2626', shorts: '#fef08a', socks: '#fef08a' },
    90, '산티아고 베르나베우',
    [
      ['Unai Simon', 'GK', 23, 86, 'R'],
      ['Marc Cucurella', 'LB', 24, 84, 'L'],
      ['Pau Cubarsi', 'CB', 4, 86, 'R'],
      ['Dean Huijsen', 'CB', 5, 85, 'R'],
      ['Pedro Porro', 'RB', 2, 85, 'R'],
      ['Rodri', 'CDM', 16, 91, 'R'],
      ['Pedri', 'CM', 8, 90, 'R'],
      ['Dani Olmo', 'CAM', 10, 86, 'R'],
      ['Nico Williams', 'LW', 11, 87, 'R', '#6b3e1f', '#111111'],
      ['Lamine Yamal', 'RW', 19, 90, 'L', '#b97c52', '#111111'],
      ['Mikel Oyarzabal', 'ST', 9, 84, 'L'],
    ]
  ),
  buildNation(
    'bra', '🇧🇷', '브라질', 'BRA', '#eab308',
    { primary: '#facc15', secondary: '#15803d', shorts: '#1d4ed8', socks: '#ffffff' },
    { primary: '#1d4ed8', secondary: '#facc15', shorts: '#ffffff', socks: '#1d4ed8' },
    88, '마라카낭 스타디움',
    [
      ['Alisson', 'GK', 1, 89, 'R'],
      ['Carlos Augusto', 'LB', 6, 82, 'L'],
      ['Gabriel Magalhaes', 'CB', 4, 88, 'L'],
      ['Marquinhos', 'CB', 3, 87, 'R'],
      ['Vanderson', 'RB', 2, 81, 'R'],
      ['Bruno Guimaraes', 'CDM', 5, 87, 'R'],
      ['Lucas Paqueta', 'CM', 8, 84, 'L'],
      ['Matheus Cunha', 'CAM', 10, 86, 'R'],
      ['Vinicius Jr', 'LW', 7, 91, 'R', '#8d5524', '#111111'],
      ['Raphinha', 'RW', 11, 89, 'L', '#d49b72', '#1a1410'],
      ['Joao Pedro', 'ST', 9, 85, 'R', '#b97c52', '#111111'],
    ]
  ),
  buildNation(
    'eng', '🏴󠁧󠁢󠁥󠁮󠁧󠁿', '잉글랜드', 'ENG', '#1e3a8a',
    { primary: '#ffffff', secondary: '#1e3a8a', shorts: '#1e3a8a', socks: '#ffffff' },
    { primary: '#dc2626', secondary: '#ffffff', shorts: '#dc2626', socks: '#dc2626' },
    89, '웸블리 스타디움',
    [
      ['Jordan Pickford', 'GK', 1, 84, 'L'],
      ['Luke Shaw', 'LB', 3, 82, 'L'],
      ['Marc Guehi', 'CB', 6, 84, 'R', '#8d5524', '#111111'],
      ['John Stones', 'CB', 5, 85, 'R'],
      ['Trent Alexander-Arnold', 'RB', 2, 88, 'R', '#b97c52', '#111111'],
      ['Declan Rice', 'CDM', 4, 89, 'R'],
      ['Jude Bellingham', 'CM', 10, 91, 'R', '#b97c52', '#111111'],
      ['Cole Palmer', 'CAM', 20, 89, 'L'],
      ['Phil Foden', 'LW', 11, 88, 'L'],
      ['Bukayo Saka', 'RW', 7, 90, 'L', '#8d5524', '#111111'],
      ['Harry Kane', 'ST', 9, 91, 'R'],
    ]
  ),
  buildNation(
    'ger', '🇩🇪', '독일', 'GER', '#111827',
    { primary: '#ffffff', secondary: '#111827', shorts: '#111827', socks: '#ffffff' },
    { primary: '#ec4899', secondary: '#5b21b6', shorts: '#5b21b6', socks: '#ec4899' },
    88, '올림피아슈타디온 베를린',
    [
      ['Marc-Andre ter Stegen', 'GK', 1, 88, 'R'],
      ['David Raum', 'LB', 3, 82, 'L'],
      ['Antonio Rudiger', 'CB', 2, 88, 'R', '#6b3e1f', '#111111'],
      ['Jonathan Tah', 'CB', 4, 87, 'R', '#8d5524', '#111111'],
      ['Joshua Kimmich', 'RB', 6, 88, 'R'],
      ['Angelo Stiller', 'CDM', 8, 84, 'L'],
      ['Aleksandar Pavlovic', 'CM', 16, 83, 'R'],
      ['Florian Wirtz', 'CAM', 17, 90, 'R'],
      ['Jamal Musiala', 'LW', 10, 90, 'R', '#d49b72', '#1a1410'],
      ['Karim Adeyemi', 'RW', 14, 84, 'L', '#8d5524', '#111111'],
      ['Kai Havertz', 'ST', 7, 86, 'L'],
    ]
  ),
  buildNation(
    'por', '🇵🇹', '포르투갈', 'POR', '#b91c1c',
    { primary: '#b91c1c', secondary: '#15803d', shorts: '#15803d', socks: '#b91c1c' },
    { primary: '#ffffff', secondary: '#1d4ed8', shorts: '#1e3a8a', socks: '#ffffff' },
    88, '이스타디우 다 루스',
    [
      ['Diogo Costa', 'GK', 22, 86, 'R'],
      ['Nuno Mendes', 'LB', 19, 87, 'L', '#8d5524', '#111111'],
      ['Ruben Dias', 'CB', 4, 88, 'R'],
      ['Antonio Silva', 'CB', 3, 83, 'R'],
      ['Diogo Dalot', 'RB', 2, 83, 'R'],
      ['Joao Neves', 'CDM', 15, 86, 'R'],
      ['Vitinha', 'CM', 23, 89, 'R'],
      ['Bruno Fernandes', 'CAM', 8, 88, 'R'],
      ['Rafael Leao', 'LW', 17, 87, 'R', '#8d5524', '#111111'],
      ['Pedro Neto', 'RW', 20, 84, 'L'],
      ['Cristiano Ronaldo', 'ST', 7, 87, 'R'],
    ]
  ),
  buildNation(
    'ita', '🇮🇹', '이탈리아', 'ITA', '#0284c7',
    { primary: '#0284c7', secondary: '#ffffff', shorts: '#ffffff', socks: '#0284c7' },
    { primary: '#ffffff', secondary: '#0284c7', shorts: '#0284c7', socks: '#ffffff' },
    86, '스타디오 올림피코',
    [
      ['Gianluigi Donnarumma', 'GK', 1, 90, 'R'],
      ['Federico Dimarco', 'LB', 3, 87, 'L'],
      ['Alessandro Bastoni', 'CB', 23, 89, 'L'],
      ['Alessandro Buongiorno', 'CB', 4, 85, 'L'],
      ['Giovanni Di Lorenzo', 'RB', 2, 84, 'R'],
      ['Sandro Tonali', 'CDM', 8, 86, 'R'],
      ['Nicolo Barella', 'CM', 18, 88, 'R'],
      ['Davide Frattesi', 'CAM', 16, 83, 'R'],
      ['Mattia Zaccagni', 'LW', 20, 84, 'R'],
      ['Riccardo Orsolini', 'RW', 7, 83, 'L'],
      ['Mateo Retegui', 'ST', 9, 85, 'R'],
    ]
  ),
  buildNation(
    'ned', '🇳🇱', '네덜란드', 'NED', '#f97316',
    { primary: '#f97316', secondary: '#111827', shorts: '#f97316', socks: '#f97316' },
    { primary: '#1e3a8a', secondary: '#f97316', shorts: '#1e3a8a', socks: '#1e3a8a' },
    86, '요한 크루이프 아레나',
    [
      ['Bart Verbruggen', 'GK', 1, 83, 'R'],
      ['Micky van de Ven', 'LB', 15, 86, 'L'],
      ['Virgil van Dijk', 'CB', 4, 89, 'R', '#b97c52', '#1a1410'],
      ['Matthijs de Ligt', 'CB', 3, 84, 'R'],
      ['Jeremie Frimpong', 'RB', 12, 86, 'R', '#8d5524', '#111111'],
      ['Ryan Gravenberch', 'CDM', 6, 86, 'R', '#8d5524', '#111111'],
      ['Tijjani Reijnders', 'CM', 14, 86, 'R'],
      ['Xavi Simons', 'CAM', 7, 86, 'R', '#b97c52', '#111111'],
      ['Cody Gakpo', 'LW', 11, 86, 'R', '#b97c52', '#111111'],
      ['Donyell Malen', 'RW', 18, 84, 'R', '#8d5524', '#111111'],
      ['Joshua Zirkzee', 'ST', 9, 82, 'R', '#b97c52', '#111111'],
    ]
  ),
  buildNation(
    'bel', '🇧🇪', '벨기에', 'BEL', '#991b1b',
    { primary: '#991b1b', secondary: '#facc15', shorts: '#111827', socks: '#991b1b' },
    { primary: '#38bdf8', secondary: '#ffffff', shorts: '#ffffff', socks: '#38bdf8' },
    84, '킹 보두앵 스타디움',
    [
      ['Thibaut Courtois', 'GK', 1, 90, 'L'],
      ['Maxim De Cuyper', 'LB', 5, 80, 'L'],
      ['Zeno Debast', 'CB', 2, 80, 'R'],
      ['Arthur Theate', 'CB', 3, 81, 'L'],
      ['Timothy Castagne', 'RB', 21, 80, 'R'],
      ['Amadou Onana', 'CDM', 6, 82, 'R', '#6b3e1f', '#111111'],
      ['Youri Tielemans', 'CM', 8, 84, 'R'],
      ['Kevin De Bruyne', 'CAM', 7, 88, 'R', '#f5d0b5', '#c9a45c'],
      ['Jeremy Doku', 'LW', 11, 85, 'R', '#6b3e1f', '#111111'],
      ['Lois Openda', 'RW', 20, 85, 'R', '#8d5524', '#111111'],
      ['Romelu Lukaku', 'ST', 10, 85, 'L', '#6b3e1f', '#111111'],
    ]
  ),
  buildNation(
    'cro', '🇭🇷', '크로아티아', 'CRO', '#e11d48',
    { primary: '#e11d48', secondary: '#ffffff', shorts: '#ffffff', socks: '#1d4ed8' },
    { primary: '#1e3a8a', secondary: '#e11d48', shorts: '#1e3a8a', socks: '#1e3a8a' },
    83, '막시미르 스타디움',
    [
      ['Dominik Livakovic', 'GK', 1, 82, 'R'],
      ['Josko Gvardiol', 'LB', 4, 86, 'L'],
      ['Josip Sutalo', 'CB', 6, 81, 'R'],
      ['Duje Caleta-Car', 'CB', 5, 79, 'R'],
      ['Josip Stanisic', 'RB', 2, 81, 'R'],
      ['Mateo Kovacic', 'CDM', 8, 84, 'R'],
      ['Luka Modric', 'CM', 10, 86, 'R'],
      ['Luka Sucic', 'CAM', 21, 81, 'L'],
      ['Ivan Perisic', 'LW', 14, 81, 'R'],
      ['Mario Pasalic', 'RW', 15, 81, 'R'],
      ['Andrej Kramaric', 'ST', 9, 82, 'R'],
    ]
  ),
  buildNation(
    'uru', '🇺🇾', '우루과이', 'URU', '#38bdf8',
    { primary: '#38bdf8', secondary: '#111827', shorts: '#111827', socks: '#111827' },
    { primary: '#ffffff', secondary: '#38bdf8', shorts: '#ffffff', socks: '#ffffff' },
    85, '에스타디오 센테나리오',
    [
      ['Sergio Rochet', 'GK', 1, 81, 'R'],
      ['Mathias Olivera', 'LB', 16, 82, 'L'],
      ['Ronald Araujo', 'CB', 4, 86, 'R'],
      ['Jose Maria Gimenez', 'CB', 2, 84, 'R'],
      ['Nahitan Nandez', 'RB', 8, 80, 'R'],
      ['Manuel Ugarte', 'CDM', 5, 82, 'R'],
      ['Federico Valverde', 'CM', 15, 89, 'R'],
      ['Rodrigo Bentancur', 'CAM', 6, 83, 'R'],
      ['Maximiliano Araujo', 'LW', 11, 80, 'L'],
      ['Facundo Pellistri', 'RW', 18, 79, 'R'],
      ['Darwin Nunez', 'ST', 9, 84, 'R'],
    ]
  ),
  buildNation(
    'jpn', '🇯🇵', '일본', 'JPN', '#1d4ed8',
    { primary: '#1e3a8a', secondary: '#ffffff', shorts: '#1e3a8a', socks: '#1e3a8a' },
    { primary: '#ffffff', secondary: '#dc2626', shorts: '#ffffff', socks: '#ffffff' },
    82, '사이타마 스타디움',
    [
      ['Zion Suzuki', 'GK', 1, 80, 'R', '#b97c52', '#111111'],
      ['Hiroki Ito', 'LB', 21, 81, 'L'],
      ['Ko Itakura', 'CB', 4, 81, 'R'],
      ['Takehiro Tomiyasu', 'CB', 16, 82, 'R'],
      ['Yukinari Sugawara', 'RB', 2, 79, 'R'],
      ['Wataru Endo', 'CDM', 6, 82, 'R'],
      ['Hidemasa Morita', 'CM', 5, 81, 'R'],
      ['Takumi Minamino', 'CAM', 8, 82, 'R'],
      ['Kaoru Mitoma', 'LW', 7, 84, 'R'],
      ['Takefusa Kubo', 'RW', 20, 84, 'L'],
      ['Ayase Ueda', 'ST', 9, 80, 'R'],
    ]
  ),
  buildNation(
    'mar', '🇲🇦', '모로코', 'MAR', '#b91c1c',
    { primary: '#b91c1c', secondary: '#15803d', shorts: '#15803d', socks: '#b91c1c' },
    { primary: '#ffffff', secondary: '#b91c1c', shorts: '#ffffff', socks: '#ffffff' },
    83, '카사블랑카 스타디움',
    [
      ['Yassine Bounou', 'GK', 1, 84, 'L'],
      ['Noussair Mazraoui', 'LB', 3, 82, 'R'],
      ['Nayef Aguerd', 'CB', 5, 82, 'L'],
      ['Chadi Riad', 'CB', 4, 79, 'L'],
      ['Achraf Hakimi', 'RB', 2, 88, 'R'],
      ['Sofyan Amrabat', 'CDM', 4, 81, 'R'],
      ['Azzedine Ounahi', 'CM', 8, 80, 'R'],
      ['Brahim Diaz', 'CAM', 10, 85, 'R'],
      ['Abde Ezzalzouli', 'LW', 17, 80, 'R'],
      ['Hakim Ziyech', 'RW', 7, 81, 'L'],
      ['Youssef En-Nesyri', 'ST', 19, 82, 'L'],
    ]
  ),
  buildNation(
    'usa', '🇺🇸', '미국', 'USA', '#1e40af',
    { primary: '#ffffff', secondary: '#dc2626', shorts: '#1e3a8a', socks: '#ffffff' },
    { primary: '#1e3a8a', secondary: '#dc2626', shorts: '#1e3a8a', socks: '#1e3a8a' },
    81, '메트라이프 스타디움',
    [
      ['Matt Turner', 'GK', 1, 79, 'R'],
      ['Antonee Robinson', 'LB', 5, 83, 'L', '#b97c52', '#111111'],
      ['Chris Richards', 'CB', 3, 80, 'R', '#b97c52', '#111111'],
      ['Cameron Carter-Vickers', 'CB', 4, 79, 'R'],
      ['Sergino Dest', 'RB', 2, 80, 'R', '#b97c52', '#111111'],
      ['Tyler Adams', 'CDM', 4, 81, 'R', '#b97c52', '#111111'],
      ['Weston McKennie', 'CM', 8, 82, 'R', '#8d5524', '#111111'],
      ['Giovanni Reyna', 'CAM', 7, 80, 'R'],
      ['Christian Pulisic', 'LW', 10, 86, 'R'],
      ['Timothy Weah', 'RW', 21, 80, 'R', '#8d5524', '#111111'],
      ['Folarin Balogun', 'ST', 20, 81, 'R', '#8d5524', '#111111'],
    ]
  ),
];

export const NATIONAL_CLUBS: ClubData[] = NATIONAL_TEAM_ENTRIES.map((e) => e.club);
export const NATIONAL_FLAG_MAP: Record<string, string> = Object.fromEntries(
  NATIONAL_TEAM_ENTRIES.map((e) => [e.club.id, e.flag])
);
