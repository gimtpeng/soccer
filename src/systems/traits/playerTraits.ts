import { CelebrationId, PlayerData, TraitId } from '../../types/game';

export interface TraitMetadata {
  id: TraitId;
  name: string;
  icon: string;
  color: string;
  bgClass: string;
  shortDesc: string;
}

export const TRAIT_LIST: TraitMetadata[] = [
  // === 기존 16종 ===
  {
    id: 'torpedo',
    name: '어뢰슛',
    icon: '🚀',
    color: '#ef4444',
    bgClass: 'bg-rose-500/20 text-rose-300 border-rose-400/40',
    shortDesc: '중거리·파워슛 속도 +28% & 초고속 급강하 어뢰탄 궤적',
  },
  {
    id: 'acrobatic',
    name: '아크로바틱',
    icon: '🤸',
    color: '#f59e0b',
    bgClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    shortDesc: '공중볼 D·R띄우기 시 즉시 3D 오버헤드 바이시클 킥 발동 & 위력 극대화',
  },
  {
    id: 'power-header',
    name: '파워 헤더',
    icon: '💥',
    color: '#fb923c',
    bgClass: 'bg-orange-500/20 text-orange-300 border-orange-400/40',
    shortDesc: '크로스·코너킥 공중볼 D 헤딩 슛 탄속·정확도·점프력 대폭 강화',
  },
  {
    id: 'cross-poacher',
    name: '크로스 포처',
    icon: '🦅',
    color: '#14b8a6',
    bgClass: 'bg-teal-500/20 text-teal-300 border-teal-400/40',
    shortDesc: '측면 전개 시 박스 자동 침투 & 크로스 원터치 헤딩·발리 극대화',
  },
  {
    id: 'dead-ball',
    name: '데드볼 스페셜리스트',
    icon: '📐',
    color: '#e879f9',
    bgClass: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/40',
    shortDesc: '프리킥 수비벽을 넘기는 바나나 커브·파워 강화 & 코너/PK 정밀 조준',
  },
  {
    id: 'whipped-pass',
    name: '택배 크로스',
    icon: '🍌',
    color: '#fbbf24',
    bgClass: 'bg-amber-400/20 text-amber-200 border-amber-300/40',
    shortDesc: 'A 크로스 발사 시 초고속 칼날 커브 크로스로 박스 안 정확 배달',
  },
  {
    id: 'trivela',
    name: '아웃프런트',
    icon: '💫',
    color: '#818cf8',
    bgClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/40',
    shortDesc: 'Z+D 슈팅 시 바깥발 트리벨라 고속 커브 발동',
  },
  {
    id: 'trickster',
    name: '트릭스터',
    icon: '🎩',
    color: '#a855f7',
    bgClass: 'bg-purple-500/20 text-purple-300 border-purple-400/40',
    shortDesc: 'F/Shift 개인기 시 360도 스핀 & 광역 수비수 앵클 브레이커',
  },
  {
    id: 'finesse-plus',
    name: '예리한 감아차기',
    icon: '🌀',
    color: '#38bdf8',
    bgClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    shortDesc: 'Z+D 감아차기 파포스트 커브 & 골문 구석 정밀도 극대화',
  },
  {
    id: 'speedster',
    name: '치달',
    icon: '⚡',
    color: '#facc15',
    bgClass: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/40',
    shortDesc: '전력 질주 최고 속도 +14% & 스프린트 체력 소모 감소',
  },
  {
    id: 'relentless',
    name: '강철 체력',
    icon: '🔋',
    color: '#4ade80',
    bgClass: 'bg-green-500/20 text-green-300 border-green-400/40',
    shortDesc: '스프린트 체력 소모 -50% & 비질주 시 체력 2배 고속 회복',
  },
  {
    id: 'maestro',
    name: '킬패스 마스터',
    icon: '🎯',
    color: '#10b981',
    bgClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    shortDesc: '스루/로빙스루 정밀도 & 전방 침투 패스 속도 강화',
  },
  {
    id: 'bruiser',
    name: '탱크 피지컬',
    icon: '🦏',
    color: '#f87171',
    bgClass: 'bg-red-500/20 text-red-200 border-red-400/40',
    shortDesc: '몸싸움·태클 경직 저항 65% & 드리블 시 경합 수비수 튕겨냄',
  },
  {
    id: 'slide-master',
    name: '슬라이딩 장인',
    icon: '✂️',
    color: '#2dd4bf',
    bgClass: 'bg-teal-400/20 text-teal-200 border-teal-300/40',
    shortDesc: 'A 슬라이딩 태클 사거리 +35% & 반칙 위험 대폭 감소',
  },
  {
    id: 'brick-wall',
    name: '통곡의 벽',
    icon: '🛡️',
    color: '#64748b',
    bgClass: 'bg-slate-400/20 text-slate-200 border-slate-300/40',
    shortDesc: '스탠딩 태클 탈취 반경 +40% & 클린 볼 인터셉트',
  },
  {
    id: 'spider-gk',
    name: '거미손',
    icon: '🧤',
    color: '#84cc16',
    bgClass: 'bg-lime-500/20 text-lime-300 border-lime-400/40',
    shortDesc: '골키퍼 다이빙 리치 +25% & 슈퍼 세이브 확률 증가',
  },

  // === 신규 추가 18종 (총 34종!) ===
  {
    id: 'knuckleball',
    name: '무회전 슛',
    icon: '🌪️',
    color: '#f43f5e',
    bgClass: 'bg-rose-600/20 text-rose-200 border-rose-400/40',
    shortDesc: '파워슛·프리킥 시 골문 앞에서 급격히 떨어지는 무회전 드롭 궤적',
  },
  {
    id: 'chip-master',
    name: '칩슛 장인',
    icon: '👑',
    color: '#eab308',
    bgClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/40',
    shortDesc: 'Q+D 칩슛 정밀도·로빙 탄도 극대화 및 전진 키퍼 완벽 농락',
  },
  {
    id: 'low-driven-pro',
    name: '땅볼 레이저',
    icon: '⚡',
    color: '#06b6d4',
    bgClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
    shortDesc: 'X+D 땅볼 강슛 탄속 +28% & 잔디에 깔리는 초고속 구석 피니시',
  },
  {
    id: 'laser-shooter',
    name: '레이저 슈터',
    icon: '🔫',
    color: '#22d3ee',
    bgClass: 'bg-cyan-400/25 text-cyan-200 border-cyan-300/60',
    shortDesc: '스루패스(W/Q+W)를 받고 다이렉트·원터치 슛 시 초음속 레이저 빔 발사!',
  },
  {
    id: 'fox-in-box',
    name: '박스 안의 여우',
    icon: '🐆',
    color: '#fbbf24',
    bgClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    shortDesc: '페널티 박스 안 슈팅 탄속 +20% & 골문 구석 초정밀 피니시',
  },
  {
    id: 'one-touch-finish',
    name: '원터치 킬러',
    icon: '💥',
    color: '#f472b6',
    bgClass: 'bg-pink-500/20 text-pink-200 border-pink-400/40',
    shortDesc: '패스를 받은 직후 1.2초 이내 논스톱 슈팅 시 탄속 +24% 폭증',
  },
  {
    id: 'elastico-king',
    name: '엘라스티코',
    icon: '🌀',
    color: '#c084fc',
    bgClass: 'bg-purple-500/20 text-purple-200 border-purple-400/40',
    shortDesc: 'F/Shift 개인기 빠른 연속 발동 & 방향 전환 돌파 속도 극대화',
  },
  {
    id: 'shadow-striker',
    name: '섀도우 스트라이커',
    icon: '👻',
    color: '#818cf8',
    bgClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
    shortDesc: '공격 전개 시 2선에서 수비 뒷공간으로 자동 고속 침투 질주',
  },
  {
    id: 'captain-aura',
    name: '캡틴 아우라',
    icon: '©️',
    color: '#facc15',
    bgClass: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/50',
    shortDesc: '경기 후반 슈팅·패스 집중력 강화 & 팀 체력 회복 속도 보너스',
  },
  {
    id: 'first-touch',
    name: '퍼스트 터치',
    icon: '🧲',
    color: '#34d399',
    bgClass: 'bg-emerald-400/20 text-emerald-200 border-emerald-300/40',
    shortDesc: '강한 패스·롱볼 트래핑 반경 +50% & 볼 수신 시 즉시 최고 속도 전환',
  },
  {
    id: 'tiki-taka',
    name: '티키타카',
    icon: '🔄',
    color: '#60a5fa',
    bgClass: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
    shortDesc: 'S / Q+S 짧은 패스·원투패스 탄속 +20% 및 즉각 원터치 연결',
  },
  {
    id: 'long-ball-pro',
    name: '롱패스 장인',
    icon: '🛰️',
    color: '#38bdf8',
    bgClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    shortDesc: 'A / Q+W 장거리 전환 로빙 패스·스루패스 사거리 및 정확도 극대화',
  },
  {
    id: 'flair-pass',
    name: '플레어 패스',
    icon: '✨',
    color: '#c084fc',
    bgClass: 'bg-purple-400/20 text-purple-200 border-purple-300/40',
    shortDesc: '패스 발사 시 주변 수비수 시선 교란(순간 경직) 및 감각적 원터치',
  },
  {
    id: 'quick-step',
    name: '폭발적 가속',
    icon: '💨',
    color: '#fde047',
    bgClass: 'bg-amber-300/20 text-amber-200 border-amber-300/40',
    shortDesc: '첫 발 출발 및 급방향 전환 가속도 +45% (치달 시너지 최강)',
  },
  {
    id: 'technical-dribbler',
    name: '테크니컬 드리블',
    icon: '🩰',
    color: '#f472b6',
    bgClass: 'bg-pink-500/20 text-pink-200 border-pink-400/40',
    shortDesc: '볼 소유 시 드리블 속도 감소 제거 & 초정밀 밀착 턴 제어',
  },
  {
    id: 'press-proven',
    name: '탈압박 마스터',
    icon: '🧱',
    color: '#94a3b8',
    bgClass: 'bg-slate-500/20 text-slate-200 border-slate-400/40',
    shortDesc: '상대 압박·경합 시 볼 소유권 유지력 +50% 및 탈압박 턴 강화',
  },
  {
    id: 'interceptor',
    name: '인터셉트',
    icon: '🦊',
    color: '#fb923c',
    bgClass: 'bg-orange-400/20 text-orange-200 border-orange-300/40',
    shortDesc: '상대 패스 길목 자동 가로채기 반경 +45% 증가',
  },
  {
    id: 'jockey-pro',
    name: '대인 마크',
    icon: '🦀',
    color: '#22d3ee',
    bgClass: 'bg-cyan-600/20 text-cyan-200 border-cyan-400/40',
    shortDesc: '수비 시 드리블러 추적 민첩성 & 방향 전환 반응 속도 +25%',
  },
  {
    id: 'aerial-fortress',
    name: '공중 요새',
    icon: '🏰',
    color: '#a3e635',
    bgClass: 'bg-lime-500/20 text-lime-200 border-lime-400/40',
    shortDesc: '박스 안 수비 공중볼 경합·헤딩 클리어링 반경 +50%',
  },
  {
    id: 'clutch-finisher',
    name: '해결사',
    icon: '🔥',
    color: '#f97316',
    bgClass: 'bg-orange-600/20 text-orange-200 border-orange-400/40',
    shortDesc: '후반전 및 승부처(동점/열세)에서 슈팅 파워 +18% 상승',
  },
  {
    id: 'super-sub',
    name: '조커',
    icon: '⏱️',
    color: '#ec4899',
    bgClass: 'bg-pink-600/20 text-pink-200 border-pink-400/40',
    shortDesc: '경기 후반(후반전) 스피드 +14% · 슈팅 +14% & 체력 자동 보충',
  },
  {
    id: 'long-throw',
    name: '롱 스로인',
    icon: '💪',
    color: '#2dd4bf',
    bgClass: 'bg-teal-600/20 text-teal-200 border-teal-400/40',
    shortDesc: '스로인 투척 비거리 +60% — 페널티 박스 안까지 직접 투입',
  },
  {
    id: 'sweeper-keeper',
    name: '스위퍼 키퍼',
    icon: '🏃',
    color: '#84cc16',
    bgClass: 'bg-lime-600/20 text-lime-200 border-lime-400/40',
    shortDesc: '골키퍼 전진(W) 속도 +30% & 1대1 각도 좁히기 특화',
  },
  {
    id: 'gk-far-reach',
    name: '슈퍼 다이빙',
    icon: '🦅',
    color: '#22c55e',
    bgClass: 'bg-green-600/20 text-green-200 border-green-400/40',
    shortDesc: '중거리·파워슛·감아차기 대응 다이빙 리치 +25% & 선방 보너스',
  },
  {
    id: 'gk-footwork',
    name: '발 선방 장인',
    icon: '🦵',
    color: '#10b981',
    bgClass: 'bg-emerald-600/20 text-emerald-200 border-emerald-400/40',
    shortDesc: '낮고 빠른 땅볼 슛·근거리 슈팅을 발로 순간 차단하는 선방 특화',
  },
  {
    id: 'gk-1v1-wall',
    name: '1대1 철벽',
    icon: '🛡️',
    color: '#0ea5e9',
    bgClass: 'bg-sky-600/20 text-sky-200 border-sky-400/40',
    shortDesc: '1대1 단독 돌파 상황에서 각도 좁히기 속도·근접 선방력 극대화',
  },
  {
    id: 'gk-cross-claimer',
    name: '공중볼 지배자',
    icon: '🙌',
    color: '#06b6d4',
    bgClass: 'bg-cyan-600/20 text-cyan-200 border-cyan-400/40',
    shortDesc: '박스 안 크로스·코너킥 공중볼 적극 펀칭 및 공중 캐치 범위 대폭 확대',
  },
  {
    id: 'gk-reflex-cat',
    name: '고양이 반사신경',
    icon: '🐆',
    color: '#facc15',
    bgClass: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/40',
    shortDesc: '초근접 슈팅과 리바운드 세컨드 슛을 연속 반응해 막아내는 초고속 반사',
  },
  {
    id: 'gk-deflector',
    name: '세이프 패링',
    icon: '🧤',
    color: '#38bdf8',
    bgClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    shortDesc: '강한 슈팅을 쳐낼 때 상대 공격수가 없는 측면 안전지대로 정확히 유도',
  },
  {
    id: 'gk-penalty-stopper',
    name: 'PK 수호신',
    icon: '🎯',
    color: '#a855f7',
    bgClass: 'bg-purple-600/20 text-purple-200 border-purple-400/40',
    shortDesc: '페널티킥·직접 프리킥 구석 코스를 끝까지 읽고 막아내는 수호신',
  },
  {
    id: 'big-game-hunter',
    name: '빅게임 헌터',
    icon: '🔥',
    color: '#f97316',
    bgClass: 'bg-orange-500/25 text-orange-200 border-orange-400/60',
    shortDesc: '더비·결승전·후반 75분 이후 슈팅 위력과 침착성이 극한으로 폭발',
  },
  {
    id: 'injury-prone',
    name: '유리몸',
    icon: '🩹',
    color: '#fb7185',
    bgClass: 'bg-rose-500/20 text-rose-200 border-rose-400/50',
    shortDesc: '번뜩이는 재능을 지녔으나 고강도 훈련·연전 시 부상 위험이 높음',
  },
];

export const TRAIT_MAP: Record<TraitId, TraitMetadata> = Object.fromEntries(
  TRAIT_LIST.map((t) => [t.id, t])
) as Record<TraitId, TraitMetadata>;

const SIGNATURE_PLAYER_TRAITS: Record<string, TraitId[]> = {
  'Federico Valverde': ['torpedo', 'knuckleball', 'relentless'],
  'Harry Kane': ['laser-shooter', 'fox-in-box', 'torpedo'],
  'Kevin De Bruyne': ['dead-ball', 'long-ball-pro', 'whipped-pass'],
  'Hakan Calhanoglu': ['dead-ball', 'knuckleball', 'long-ball-pro'],
  'Declan Rice': ['interceptor', 'dead-ball', 'relentless'],
  'Bruno Fernandes': ['captain-aura', 'dead-ball', 'flair-pass'],
  'Jude Bellingham': ['shadow-striker', 'clutch-finisher', 'torpedo'],
  'Florian Wirtz': ['technical-dribbler', 'first-touch', 'tiki-taka'],
  'Scott McTominay': ['clutch-finisher', 'torpedo', 'power-header'],
  'Trent Alexander-Arnold': ['dead-ball', 'whipped-pass', 'long-ball-pro'],
  'Federico Dimarco': ['whipped-pass', 'dead-ball', 'long-throw'],
  'Alejandro Grimaldo': ['dead-ball', 'whipped-pass', 'tiki-taka'],
  'Joshua Kimmich': ['long-ball-pro', 'whipped-pass', 'relentless'],
  'Moises Caicedo': ['interceptor', 'slide-master', 'relentless'],
  '이동경': ['dead-ball', 'torpedo', 'knuckleball'],
  '린가드': ['trickster', 'flair-pass', 'super-sub'],

  'Erling Haaland': ['laser-shooter', 'acrobatic', 'cross-poacher'],
  'Kylian Mbappe': ['laser-shooter', 'quick-step', 'speedster'],
  'Lautaro Martinez': ['laser-shooter', 'acrobatic', 'fox-in-box'],
  'Robert Lewandowski': ['fox-in-box', 'one-touch-finish', 'power-header'],
  'Alexander Isak': ['laser-shooter', 'one-touch-finish', 'cross-poacher'],
  'Viktor Gyokeres': ['laser-shooter', 'bruiser', 'torpedo'],
  'Benjamin Sesko': ['acrobatic', 'power-header', 'knuckleball'],
  'Rasmus Hojlund': ['laser-shooter', 'quick-step', 'cross-poacher'],
  'Marcus Thuram': ['bruiser', 'cross-poacher', 'quick-step'],
  'Dusan Vlahovic': ['knuckleball', 'dead-ball', 'cross-poacher'],
  'Serhou Guirassy': ['cross-poacher', 'power-header', 'clutch-finisher'],
  'Romelu Lukaku': ['bruiser', 'power-header', 'cross-poacher'],
  'Ollie Watkins': ['laser-shooter', 'cross-poacher', 'quick-step'],
  'Dominic Solanke': ['cross-poacher', 'power-header', 'first-touch'],
  '주민규': ['laser-shooter', 'fox-in-box', 'cross-poacher'],
  '무고사': ['cross-poacher', 'power-header', 'clutch-finisher'],

  'Vinicius Jr': ['elastico-king', 'trickster', 'quick-step'],
  'Lamine Yamal': ['elastico-king', 'trickster', 'finesse-plus'],
  'Ousmane Dembele': ['quick-step', 'trickster', 'technical-dribbler'],
  'Rafael Leao': ['quick-step', 'trickster', 'bruiser'],
  'Jamal Musiala': ['shadow-striker', 'technical-dribbler', 'elastico-king'],
  'Khvicha Kvaratskhelia': ['trickster', 'technical-dribbler', 'finesse-plus'],
  'Phil Foden': ['first-touch', 'technical-dribbler', 'finesse-plus'],
  'Jeremy Doku': ['quick-step', 'trickster', 'speedster'],
  'Rayan Cherki': ['flair-pass', 'trickster', 'technical-dribbler'],
  'Eberechi Eze': ['trickster', 'flair-pass', 'dead-ball'],
  'Lee Kang-In': ['first-touch', 'flair-pass', 'dead-ball'],
  'Kenan Yildiz': ['trickster', 'technical-dribbler', 'finesse-plus'],
  'Nico Williams': ['quick-step', 'trickster', 'whipped-pass'],
  '이승우': ['trickster', 'technical-dribbler', 'super-sub'],
  '아사니': ['finesse-plus', 'knuckleball', 'dead-ball'],
  '제르소': ['quick-step', 'speedster', 'trickster'],

  'Mohamed Salah': ['laser-shooter', 'finesse-plus', 'clutch-finisher'],
  'Bukayo Saka': ['finesse-plus', 'technical-dribbler', 'whipped-pass'],
  'Cole Palmer': ['shadow-striker', 'one-touch-finish', 'dead-ball'],
  'Raphinha': ['finesse-plus', 'clutch-finisher', 'relentless'],
  'Michael Olise': ['finesse-plus', 'flair-pass', 'whipped-pass'],
  'Paulo Dybala': ['chip-master', 'flair-pass', 'finesse-plus'],
  'Christian Pulisic': ['quick-step', 'finesse-plus', 'clutch-finisher'],
  'Luis Diaz': ['quick-step', 'trickster', 'relentless'],
  '엄원상': ['laser-shooter', 'quick-step', 'speedster'],
  '김진수': ['whipped-pass', 'long-throw', 'dead-ball'],
  '완델손': ['whipped-pass', 'relentless', 'long-throw'],

  'Pedri': ['tiki-taka', 'press-proven', 'first-touch'],
  'Martin Odegaard': ['captain-aura', 'tiki-taka', 'maestro'],
  'Luka Modric': ['trivela', 'press-proven', 'long-ball-pro'],
  'Vitinha': ['press-proven', 'tiki-taka', 'maestro'],
  'Nicolo Barella': ['relentless', 'tiki-taka', 'interceptor'],
  'Rodri': ['press-proven', 'interceptor', 'torpedo'],
  '남태희': ['first-touch', 'tiki-taka', 'dead-ball'],

  'Virgil van Dijk': ['captain-aura', 'aerial-fortress', 'brick-wall'],
  'William Saliba': ['jockey-pro', 'interceptor', 'slide-master'],
  'Kim Min-Jae': ['aerial-fortress', 'jockey-pro', 'bruiser'],
  'Alessandro Bastoni': ['long-ball-pro', 'interceptor', 'slide-master'],
  'Antonio Rudiger': ['aerial-fortress', 'bruiser', 'jockey-pro'],
  'Micky van de Ven': ['quick-step', 'jockey-pro', 'slide-master'],
  'Ronald Araujo': ['aerial-fortress', 'slide-master', 'bruiser'],
  'Bremer': ['aerial-fortress', 'brick-wall', 'jockey-pro'],
  'Jonathan Tah': ['aerial-fortress', 'brick-wall', 'bruiser'],
  'Ruben Dias': ['brick-wall', 'aerial-fortress', 'jockey-pro'],
  'Achraf Hakimi': ['quick-step', 'long-throw', 'whipped-pass'],
  'Alphonso Davies': ['quick-step', 'speedster', 'slide-master'],
  'Jeremie Frimpong': ['quick-step', 'speedster', 'whipped-pass'],

  // Goalkeepers (Expanded Pro GK Trait Suite!)
  'Lev Yashin': ['spider-gk', 'gk-reflex-cat', 'gk-far-reach', 'gk-1v1-wall', 'gk-penalty-stopper'],
  'Gianluigi Buffon': ['spider-gk', 'gk-far-reach', 'gk-1v1-wall', 'gk-reflex-cat'],
  'Petr Čech': ['gk-far-reach', 'gk-cross-claimer', 'gk-penalty-stopper', 'gk-deflector'],
  '이운재': ['gk-penalty-stopper', 'spider-gk', 'gk-1v1-wall', 'gk-reflex-cat'],
  // ICON Field Legends
  'Pelé': ['trickster', 'finesse-plus', 'elastico-king', 'clutch-finisher', 'fox-in-box'],
  'Ronaldo Nazário': ['speedster', 'elastico-king', 'laser-shooter', 'fox-in-box', 'quick-step'],
  'Diego Maradona': ['trickster', 'technical-dribbler', 'dead-ball', 'finesse-plus', 'elastico-king'],
  'Zinedine Zidane': ['maestro', 'first-touch', 'press-proven', 'big-game-hunter', 'trivela'],
  'Johan Cruyff': ['trickster', 'maestro', 'technical-dribbler', 'finesse-plus', 'tiki-taka'],
  'Ronaldinho': ['elastico-king', 'trickster', 'flair-pass', 'dead-ball', 'finesse-plus'],
  'Thierry Henry': ['speedster', 'finesse-plus', 'quick-step', 'low-driven-pro', 'clutch-finisher'],
  'David Beckham': ['whipped-pass', 'dead-ball', 'long-ball-pro', 'finesse-plus', 'relentless'],
  'Andrea Pirlo': ['maestro', 'long-ball-pro', 'dead-ball', 'tiki-taka', 'press-proven'],
  'Paolo Maldini': ['brick-wall', 'slide-master', 'interceptor', 'jockey-pro', 'captain-aura'],
  'Franz Beckenbauer': ['brick-wall', 'maestro', 'interceptor', 'long-ball-pro', 'captain-aura'],
  'Roberto Carlos': ['torpedo', 'knuckleball', 'dead-ball', 'speedster', 'whipped-pass'],
  'Cafu': ['relentless', 'whipped-pass', 'speedster', 'jockey-pro'],
  'Patrick Vieira': ['bruiser', 'interceptor', 'relentless', 'brick-wall', 'captain-aura'],
  'Kaká': ['quick-step', 'speedster', 'finesse-plus', 'shadow-striker'],
  'Lothar Matthäus': ['torpedo', 'relentless', 'interceptor', 'captain-aura'],
  'Ruud Gullit': ['bruiser', 'power-header', 'torpedo', 'relentless', 'acrobatic'],
  '박지성': ['relentless', 'interceptor', 'press-proven', 'big-game-hunter'],
  '차범근': ['speedster', 'torpedo', 'power-header', 'clutch-finisher'],
  '홍명보': ['brick-wall', 'long-ball-pro', 'captain-aura', 'interceptor'],
  '유상철': ['bruiser', 'relentless', 'torpedo', 'power-header'],
  '안정환': ['finesse-plus', 'acrobatic', 'clutch-finisher', 'trickster'],
  '이영표': ['jockey-pro', 'relentless', 'whipped-pass', 'quick-step'],
  'Didier Drogba': ['bruiser', 'power-header', 'clutch-finisher', 'big-game-hunter'],
  'Steven Gerrard': ['torpedo', 'long-ball-pro', 'captain-aura', 'relentless'],
  'Frank Lampard': ['shadow-striker', 'torpedo', 'clutch-finisher', 'relentless'],
  'Xavi': ['tiki-taka', 'maestro', 'press-proven', 'first-touch'],
  'Andrés Iniesta': ['technical-dribbler', 'tiki-taka', 'press-proven', 'clutch-finisher'],
  'Marco van Basten': ['acrobatic', 'one-touch-finish', 'fox-in-box', 'finesse-plus'],
  'Wayne Rooney': ['bruiser', 'torpedo', 'acrobatic', 'relentless'],
  'Rio Ferdinand': ['brick-wall', 'aerial-fortress', 'interceptor', 'jockey-pro'],
  'Philipp Lahm': ['jockey-pro', 'interceptor', 'tiki-taka', 'captain-aura'],
  '조현우': ['spider-gk', 'gk-reflex-cat', 'gk-far-reach', 'gk-1v1-wall'],
  'Alisson': ['spider-gk', 'sweeper-keeper', 'gk-1v1-wall', 'gk-deflector'],
  'Thibaut Courtois': ['gk-far-reach', 'spider-gk', 'gk-cross-claimer', 'gk-1v1-wall'],
  'Gianluigi Donnarumma': ['gk-far-reach', 'gk-reflex-cat', 'gk-penalty-stopper', 'gk-cross-claimer'],
  'Mike Maignan': ['sweeper-keeper', 'gk-reflex-cat', 'gk-footwork', 'gk-deflector'],
  'Yann Sommer': ['spider-gk', 'gk-reflex-cat', 'gk-footwork', 'gk-penalty-stopper'],
  'Jan Oblak': ['gk-far-reach', 'spider-gk', 'gk-1v1-wall', 'gk-deflector'],
  'Manuel Neuer': ['sweeper-keeper', 'gk-1v1-wall', 'gk-cross-claimer', 'gk-footwork'],
  'Emiliano Martinez': ['gk-penalty-stopper', 'spider-gk', 'gk-1v1-wall', 'gk-cross-claimer'],
  'Ederson': ['sweeper-keeper', 'gk-footwork', 'gk-deflector'],
  'Marc-André ter Stegen': ['gk-reflex-cat', 'gk-footwork', 'gk-1v1-wall'],
  'David Raya': ['gk-cross-claimer', 'gk-reflex-cat', 'sweeper-keeper'],
};

// Authentic Per-Player Signature Goal Celebrations (played automatically once if user doesn't pick 1~6)
const SIGNATURE_CELEBRATIONS: Record<string, CelebrationId> = {
  'Erling Haaland': 'zen',
  'Cole Palmer': 'cold',
  'Kylian Mbappe': 'slide',
  'Vinicius Jr': 'crown',
  'Lamine Yamal': 'crown',
  'Jude Bellingham': 'siu',
  'Antoine Griezmann': 'shush',
  'Mohamed Salah': 'zen',
  'Bukayo Saka': 'slide',
  'Harry Kane': 'siu',
  'Lautaro Martinez': 'slide',
  'Robert Lewandowski': 'siu',
  'Alexander Isak': 'slide',
  'Viktor Gyokeres': 'cold',
  'Benjamin Sesko': 'backflip',
  'Ousmane Dembele': 'backflip',
  'Rafael Leao': 'slide',
  'Jamal Musiala': 'camera',
  'Phil Foden': 'cold',
  'Florian Wirtz': 'slide',
  'Son Heung-Min': 'camera',
  'Lee Kang-In': 'camera',
  'Hwang Hee-Chan': 'camera',
  'Kim Min-Jae': 'siu',
  'Paulo Dybala': 'shush',
  'Federico Valverde': 'siu',
  '린가드': 'backflip',
  '이승우': 'crown',
  '주민규': 'camera',
  '이동경': 'camera',
};

const FAMOUS_FORMER_CLUBS: Record<string, string[]> = {
  'Son Heung-Min': ['leverkusen'],
  'Harry Kane': ['tottenham'],
  'Kylian Mbappe': ['psg', 'monaco'],
  'Robert Lewandowski': ['dortmund', 'bayern'],
  'Erling Haaland': ['dortmund'],
  'Jude Bellingham': ['dortmund'],
  'Ousmane Dembele': ['barcelona', 'dortmund'],
  'Antoine Griezmann': ['barcelona'],
  'Mohamed Salah': ['chelsea', 'roma'],
  'Kevin De Bruyne': ['chelsea'],
  'Cole Palmer': ['man-city'],
  'Declan Rice': ['west-ham'],
  'Kai Havertz': ['chelsea', 'leverkusen'],
  'Gabriel Jesus': ['man-city'],
  'Raheem Sterling': ['liverpool', 'man-city', 'chelsea'],
  'Romelu Lukaku': ['inter', 'chelsea', 'man-utd'],
  'Kim Min-Jae': ['napoli', 'jeonbuk'],
  'Lee Kang-In': ['valencia', 'mallorca'],
  'Cristiano Ronaldo': ['man-utd', 'real-madrid', 'juventus'],
  'Lionel Messi': ['barcelona', 'psg'],
  '조현우': ['daegu-fc'],
  '주민규': ['jeju-utd'],
};

export function isFormerClubOpponent(
  playerName: string,
  opponentClubId: string,
  careerFormerClubIds?: string[]
): boolean {
  if (careerFormerClubIds && careerFormerClubIds.includes(opponentClubId)) return true;
  const known = FAMOUS_FORMER_CLUBS[playerName];
  return Boolean(known && known.includes(opponentClubId));
}

export function getSignatureCelebration(player: PlayerData, traits: TraitId[]): CelebrationId {
  if (player.signatureCelebration) return player.signatureCelebration;
  const exact = SIGNATURE_CELEBRATIONS[player.name];
  if (exact) return exact;
  if (/[가-힣]/.test(player.name)) return 'camera';
  if (traits.includes('acrobatic') || traits.includes('trickster')) return 'backflip';
  if (traits.includes('finesse-plus') || traits.includes('chip-master')) return 'cold';
  if (traits.includes('torpedo') || traits.includes('knuckleball')) return 'siu';
  if (traits.includes('speedster') || traits.includes('quick-step')) return 'slide';
  return 'siu';
}

export function getPlayerTraits(player: PlayerData): TraitId[] {
  if (player.traits && player.traits.length > 0) {
    return player.traits.slice(0, 3);
  }
  const explicit = SIGNATURE_PLAYER_TRAITS[player.name];
  if (explicit) return explicit;

  const derived: TraitId[] = [];
  const { pac, sho, pas, dri, def, phy } = player.stats;

  if (player.position === 'GK') {
    if (player.overall >= 82) derived.push('gk-far-reach');
    if (player.overall >= 78) derived.push('gk-reflex-cat');
    if (player.overall >= 76) derived.push('spider-gk');
    if (player.heightCm >= 188) derived.push('gk-cross-claimer');
    if (def >= 74 || player.overall >= 79) derived.push('gk-1v1-wall');
    if (pac >= 52) derived.push('gk-footwork');
    if (pas >= 72) derived.push('gk-deflector');
    if (pac >= 56) derived.push('sweeper-keeper');
    if (derived.length === 0) derived.push('gk-reflex-cat', 'gk-1v1-wall');
    return derived.slice(0, 4);
  }

  if (player.position === 'ST' && sho >= 83) derived.push('laser-shooter');
  if (player.position === 'ST' && sho >= 80) derived.push('fox-in-box');
  if (player.position === 'CAM' && sho >= 78) derived.push('shadow-striker');
  if (player.position === 'ST' && sho >= 80) derived.push('cross-poacher');
  if (sho >= 84 && (player.position === 'ST' || player.position === 'CAM' || player.position === 'CM')) {
    derived.push('torpedo');
  }
  if (sho >= 82 && phy >= 74 && (player.position === 'ST' || player.position === 'LW' || player.position === 'RW')) {
    derived.push('acrobatic');
  }
  if ((player.position === 'LB' || player.position === 'RB') && pas >= 76) {
    derived.push('whipped-pass');
  }
  if ((player.position === 'LB' || player.position === 'RB') && phy >= 77) {
    derived.push('long-throw');
  }
  if (player.heightCm >= 186 && phy >= 78 && player.position === 'CB') {
    derived.push('aerial-fortress');
  }
  if (player.heightCm >= 185 && phy >= 78 && player.position === 'ST') {
    derived.push('power-header');
  }
  if (pac >= 87) derived.push('quick-step');
  if (dri >= 84) derived.push('technical-dribbler');
  if (dri >= 82 && (player.position === 'LW' || player.position === 'RW')) derived.push('trickster');
  if (pas >= 83 && player.position === 'CM') derived.push('tiki-taka');
  if (pas >= 83 && (player.position === 'CDM' || player.position === 'CAM')) derived.push('long-ball-pro');
  if (def >= 82 && (player.position === 'CDM' || player.position === 'CM')) derived.push('interceptor');
  if (def >= 83 && player.position === 'CB') derived.push('jockey-pro');
  if (phy >= 83) derived.push('bruiser');

  if (derived.length === 0 && player.overall >= 74) {
    if (sho >= dri && sho >= pas && sho >= def) {
      derived.push(player.position === 'ST' ? 'clutch-finisher' : 'low-driven-pro');
    } else if (dri >= pas && dri >= def) {
      derived.push('first-touch');
    } else if (pas >= def) {
      derived.push(player.position === 'CM' || player.position === 'CDM' ? 'relentless' : 'tiki-taka');
    } else {
      derived.push('brick-wall');
    }
  }

  return Array.from(new Set(derived)).slice(0, 3);
}

export function hasTrait(traits: TraitId[], id: TraitId): boolean {
  return traits.includes(id);
}
