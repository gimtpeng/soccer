export interface DerbyInfo {
  name: string;
  subtitle: string;
  clubA: string;
  clubB: string;
}

const DERBIES: DerbyInfo[] = [
  // K League 1
  { name: '현대家 더비', subtitle: 'K리그 최고의 자존심 격돌', clubA: 'ulsan-hd', clubB: 'jeonbuk' },
  { name: '동해안 더비', subtitle: '전통의 영남 라이벌전', clubA: 'ulsan-hd', clubB: 'pohang' },
  { name: '경인 더비', subtitle: '수도권 자존심 맞대결', clubA: 'fc-seoul', clubB: 'incheon' },
  { name: '전설 매치', subtitle: 'K리그 명가 라이벌전', clubA: 'fc-seoul', clubB: 'jeonbuk' },
  // EPL
  { name: '북런던 더비', subtitle: 'NORTH LONDON DERBY', clubA: 'arsenal', clubB: 'tottenham' },
  { name: '맨체스터 더비', subtitle: 'MANCHESTER DERBY', clubA: 'man-city', clubB: 'man-utd' },
  { name: '노스웨스트 더비', subtitle: 'NORTH WEST DERBY', clubA: 'liverpool', clubB: 'man-utd' },
  { name: '머지사이드 더비', subtitle: 'MERSEYSIDE DERBY', clubA: 'liverpool', clubB: 'everton' },
  { name: '런던 더비', subtitle: 'LONDON DERBY', clubA: 'arsenal', clubB: 'chelsea' },
  { name: '런던 더비', subtitle: 'LONDON DERBY', clubA: 'chelsea', clubB: 'tottenham' },
  { name: 'EPL 타이틀 결전', subtitle: 'PREMIER LEAGUE TITLE CLASH', clubA: 'arsenal', clubB: 'man-city' },
  { name: '현대 EPL 라이벌', subtitle: 'CITY vs LIVERPOOL CLASSIC', clubA: 'man-city', clubB: 'liverpool' },
  // La Liga
  { name: '엘 클라시코', subtitle: 'EL CLASICO', clubA: 'real-madrid', clubB: 'barcelona' },
  { name: '마드리드 더비', subtitle: 'EL DERBI MADRILENO', clubA: 'real-madrid', clubB: 'atletico' },
  // Champions League Modern Classics
  { name: 'UCL 최강자 결정전', subtitle: 'EUROPEAN HEAVYWEIGHT CLASH', clubA: 'real-madrid', clubB: 'man-city' },
  { name: '유럽 명가 대격돌', subtitle: 'BARCA vs BAYERN CLASSIC', clubA: 'barcelona', clubB: 'bayern' },
  // Bundesliga
  { name: '데어 클라시커', subtitle: 'DER KLASSIKER', clubA: 'bayern', clubB: 'dortmund' },
  { name: '분데스리가 빅매치', subtitle: 'TOP OF GERMANY', clubA: 'bayern', clubB: 'leverkusen' },
  // Serie A
  { name: '밀라노 더비', subtitle: 'DERBY DELLA MADONNINA', clubA: 'inter', clubB: 'ac-milan' },
  { name: '이탈리아 더비', subtitle: 'DERBY D’ITALIA', clubA: 'inter', clubB: 'juventus' },
  { name: '남부 vs 북부 라이벌', subtitle: 'NAPOLI vs JUVENTUS', clubA: 'napoli', clubB: 'juventus' },
  { name: '로마 더비', subtitle: 'DERBY DELLA CAPITALE', clubA: 'roma', clubB: 'lazio' },
  // Ligue 1
  { name: '르 클라시크', subtitle: 'LE CLASSIQUE', clubA: 'psg', clubB: 'marseille' },
  // World Cup National Rivalries
  { name: '운명의 한일전', subtitle: 'KOREA vs JAPAN DERBY', clubA: 'nat-kor', clubB: 'nat-jpn' },
  { name: '남미 슈퍼클라시코', subtitle: 'SUPERCLASICO DE LAS AMERICAS', clubA: 'nat-bra', clubB: 'nat-arg' },
  { name: '월드컵 결승 리매치', subtitle: 'WORLD CUP FINAL REMATCH', clubA: 'nat-arg', clubB: 'nat-fra' },
  { name: '유럽 라이벌전', subtitle: 'EUROPEAN CLASSIC', clubA: 'nat-fra', clubB: 'nat-eng' },
  { name: '라인강 더비', subtitle: 'GERMANY vs NETHERLANDS', clubA: 'nat-ger', clubB: 'nat-ned' },
  { name: '이베리아 더비', subtitle: 'IBERIAN DERBY', clubA: 'nat-esp', clubB: 'nat-por' },
];

export function getDerbyMatch(homeClubId: string, awayClubId: string): DerbyInfo | null {
  for (const d of DERBIES) {
    if (
      (d.clubA === homeClubId && d.clubB === awayClubId) ||
      (d.clubA === awayClubId && d.clubB === homeClubId)
    ) {
      return d;
    }
  }
  return null;
}

