export type LeagueId = 'kleague1' | 'epl' | 'laliga' | 'bundesliga' | 'seriea' | 'ligue1';

export type Position =
  | 'GK'
  | 'LB'
  | 'CB'
  | 'RB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LW'
  | 'RW'
  | 'ST';

export type TraitId =
  // 기존 16종
  | 'torpedo'            // 어뢰슛
  | 'acrobatic'          // 아크로바틱
  | 'power-header'       // 파워 헤더
  | 'cross-poacher'      // 크로스 포처
  | 'dead-ball'          // 데드볼 스페셜리스트
  | 'whipped-pass'       // 택배 크로스
  | 'trivela'            // 아웃프런트
  | 'trickster'          // 트릭스터
  | 'finesse-plus'       // 예리한 감아차기
  | 'speedster'          // 치달
  | 'relentless'         // 강철 체력
  | 'maestro'            // 킬패스 마스터
  | 'bruiser'            // 탱크 피지컬
  | 'slide-master'       // 슬라이딩 장인
  | 'brick-wall'         // 통곡의 벽
  | 'spider-gk'          // 거미손
  // 신규 18종 + 추가 6종 (총 40종!)
  | 'knuckleball'        // 무회전 슛
  | 'chip-master'        // 칩슛 장인
  | 'low-driven-pro'     // 땅볼 레이저
  | 'laser-shooter'      // 레이저 슈터 (스루패스 수신 직후/원터치 초음속 레이저 슛!)
  | 'fox-in-box'         // 박스 안의 여우 (페널티 박스 안 초정밀 피니시)
  | 'one-touch-finish'   // 원터치 킬러 (패스 수신 직후 논스톱 슈팅 강화)
  | 'elastico-king'      // 엘라스티코 (초고속 개인기 쿨타임 감소 & 돌파 가속)
  | 'shadow-striker'     // 섀도우 스트라이커 (자동 수비 뒷공간 침투)
  | 'captain-aura'       // 캡틴 아우라 (팀 체력 회복 & 경기 후반 집중력 상승)
  | 'first-touch'        // 퍼스트 터치
  | 'tiki-taka'          // 티키타카
  | 'long-ball-pro'      // 롱패스 장인
  | 'flair-pass'         // 플레어 패스
  | 'quick-step'         // 폭발적 가속
  | 'technical-dribbler' // 테크니컬 드리블
  | 'press-proven'       // 탈압박 마스터
  | 'interceptor'        // 인터셉트
  | 'jockey-pro'         // 대인 마크
  | 'aerial-fortress'    // 공중 요새
  | 'clutch-finisher'    // 해결사
  | 'super-sub'          // 조커
  | 'long-throw'         // 롱 스로인
  | 'sweeper-keeper'     // 스위퍼 키퍼
  | 'gk-far-reach'       // 슈퍼 다이빙
  | 'gk-footwork'        // 발 선방 장인
  | 'gk-1v1-wall'        // 1대1 철벽
  | 'gk-cross-claimer'   // 공중볼 지배자
  | 'gk-reflex-cat'      // 고양이 반사신경
  | 'gk-deflector'       // 세이프 패링
  | 'gk-penalty-stopper' // PK 수호신
  | 'big-game-hunter'    // 빅게임 헌터 (더비·결승·후반 막판 초각성!)
  | 'injury-prone';      // 유리몸 (고강도 플레이 시 부상 위험)

export type GrowthCurveId = 'early-bloomer' | 'standard' | 'late-bloomer';
export type InjuryPartId = 'hamstring' | 'ankle' | 'shoulder';

export type CelebrationId =
  | 'siu'        // 호우! 점프 180도 회전 착지
  | 'slide'      // 무릎 슬라이딩
  | 'camera'     // 카메라 렌즈 닦기 / 찰칵
  | 'backflip'   // 공중제비 백플립
  | 'cold'       // 아이스 콜드
  | 'zen'        // 명상 세리머니
  | 'crown'      // 왕관 쓰기 세리머니
  | 'shush'      // 쉿 포즈
  | 'ear-cup'    // 원정 도발 (귀에 손 대기)
  | 'respect'    // 친정팀 예우 (노 세리머니)
  | 'hattrick'   // 해트트릭 3손가락 경례
  | 'hug-assist' // 어시스트 동료와 포옹
  | 'shirt-off'  // 극장골 유니폼 상의 탈의 (옐로카드!)
  | 'fail-slip'; // 체력 바닥 개그 실패 (삐끗/넘어짐!)

export type FormationId = '4-3-3' | '4-4-2' | '4-2-3-1' | '3-5-2' | '5-3-2' | '3-4-3' | '4-1-4-1';

export type TacticId = 1 | 2 | 3 | 4;

export type DifficultyId = 'beginner' | 'amateur' | 'professional' | 'worldclass';

export type CameraMode = 'tele' | 'coop' | 'dynamic' | 'pro' | 'end-to-end';

export type TimeOfDay = 'day' | 'evening' | 'night';

export type WeatherCondition = 'clear' | 'rain' | 'humid' | 'snow';

export type TrainingIntensity = 'light' | 'standard' | 'intense';

export type GameMode =
  | 'kickoff'
  | 'online-pvp'
  | 'player-career'
  | 'manager-career'
  | 'referee'
  | 'penalty-shootout'
  | 'freekick-mode'
  | 'champions-league'
  | 'world-cup';

export type ScreenRoute =
  | 'home'
  | 'kickoff-setup'
  | 'online-multiplayer'
  | 'player-career-create'
  | 'player-career-hub'
  | 'manager-career-select'
  | 'manager-career-hub'
  | 'referee-setup'
  | 'penalty-shootout'
  | 'freekick-mode'
  | 'champions-league'
  | 'world-cup'
  | 'trophy-cinematic'
  | 'custom-editor'
  | 'highlights-gallery'
  | 'pack-opening'
  | 'training-arena'
  | 'match';

export type KickActionType =
  | 'none'
  | 'pass'
  | 'one-two'
  | 'through'
  | 'lob-through'
  | 'lob'
  | 'shoot'
  | 'finesse'
  | 'power-shot'
  | 'chip-shot'
  | 'low-driven'
  | 'acrobatic-kick'
  | 'header-shot'
  | 'header-pass'
  | 'volley';

export type BallTrailKind = 'none' | 'power' | 'torpedo' | 'finesse' | 'acrobatic' | 'laser';

export interface PlayerStats {
  pac: number;
  sho: number;
  pas: number;
  dri: number;
  def: number;
  phy: number;
}

export interface PlayerData {
  id: string;
  name: string;
  fakeName: string;
  number: number;
  position: Position;
  foot: 'R' | 'L';
  heightCm: number;
  age: number;
  overall: number;
  stats: PlayerStats;
  marketValue: number;
  wage: number;
  skinTone: string;
  hairColor: string;
  traits?: TraitId[];
  signatureCelebration?: CelebrationId;
}

export type KitPatternId = 'stripes' | 'pinstripes' | 'hoops' | 'diamond';

export interface KitColors {
  primary: string;
  secondary: string;
  shorts: string;
  socks: string;
  pattern?: KitPatternId;
}

export interface ClubData {
  id: string;
  leagueId: LeagueId;
  name: string;
  fakeName: string;
  shortName: string;
  emblemColor: string;
  homeKit: KitColors;
  awayKit: KitColors;
  thirdKit?: KitColors;
  defaultFormation: FormationId;
  rating: number;
  budget: number;
  stadium: string;
  roster: PlayerData[];
}

export interface LeagueData {
  id: LeagueId;
  name: string;
  fakeName: string;
  country: string;
  accentColor: string;
  clubs: ClubData[];
}

export type AnimationState =
  | 'idle'
  | 'jog'
  | 'dribble'
  | 'sprint'
  | 'kick'
  | 'pass-kick'
  | 'tackle'
  | 'slide'
  | 'dive'
  | 'dive-left'
  | 'dive-right'
  | 'celebrate'
  | 'celeb-siu'
  | 'celeb-slide'
  | 'celeb-camera'
  | 'celeb-backflip'
  | 'celeb-cold'
  | 'celeb-zen'
  | 'celeb-crown'
  | 'celeb-shush'
  | 'celeb-ear-cup'
  | 'celeb-respect'
  | 'celeb-hattrick'
  | 'celeb-hug-assist'
  | 'celeb-shirt-off'
  | 'celeb-fail'
  | 'celeb-fail-slip'
  | 'whistle'
  | 'card'
  | 'advantage'
  | 'ref-warn'
  | 'skill'
  | 'skill-ball-roll'
  | 'skill-stepover'
  | 'skill-elastico'
  | 'skill-roulette'
  | 'skill-heel-flick'
  | 'skill-rainbow'
  | 'skill-fake-shot'
  | 'overhead'
  | 'header'
  | 'diving-header'
  | 'trophy-lift'
  | 'tired'
  | 'disappointed'
  | 'appeal'
  | 'line-call'
  | 'gk-taunt'
  | 'gk-direct'
  | 'gk-roar'
  | 'gk-frustrated'
  | 'wall-guard'
  | 'wall-jump'
  | 'wall-draught'
  | 'throwin-fake'
  | 'ref-watch'
  | 'confront'
  | 'shield';

export type SetPieceType =
  | 'none'
  | 'kickoff'
  | 'throwin'
  | 'goalkick'
  | 'corner'
  | 'freekick'
  | 'penalty';

export type MatchPhase =
  | 'pre-kickoff'
  | 'playing'
  | 'goal-celebration'
  | 'goal-replay'
  | 'set-piece'
  | 'halftime'
  | 'fulltime'
  | 'paused';

export type TieBreakerMode = 'none' | 'penalties' | 'extra-time-penalties';

export type KitVariant = 'home' | 'away' | 'third';

export interface MatchConfig {
  mode: GameMode;
  homeClubId: string;
  awayClubId: string;
  homeKitVariant?: KitVariant;
  awayKitVariant?: KitVariant;
  customHomeStartingIds?: string[];
  customAwayStartingIds?: string[];
  userTeam?: 'home' | 'away';
  homeFormation: FormationId;
  awayFormation: FormationId;
  difficulty: DifficultyId;
  halfDurationSec: number;
  tieBreaker?: TieBreakerMode;
  timeOfDay: TimeOfDay;
  weather?: WeatherCondition;
  lockedPlayerId?: string;
  isCupMatch?: boolean;
  fixtureIndex?: number;
  onlineRole?: 'host' | 'guest';
  onlineRoomCode?: string;
  onlineOpponentName?: string;
}

export interface ShotMapEntry {
  x: number; // pitch X (-52.5..+52.5)
  z: number; // pitch Z (-34..+34)
  team: 'home' | 'away';
  outcome: 'goal' | 'on-target' | 'off-target';
  xg: number;
  speedKmh: number;
  minute: number;
  playerName: string;
}

export interface FCVaultCard {
  uid: string;
  playerId: string;
  clubId: string;
  enhanceLevel: number;
  pulledAt: number;
}

export interface ProfileLifetimeStats {
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsScored: number;
  trophies: number;
  winStreak: number;
  bestWinStreak: number;
}

export interface DailyMissionItem {
  id: 'green-timed' | 'slide-tackle' | 'tiki-taka' | 'win-match';
  title: string;
  target: number;
  progress: number;
  rewardBp: number;
  claimed: boolean;
}

export interface HeadToHeadRecord {
  winsA: number;
  draws: number;
  winsB: number;
  lastScore: string;
}

export interface OnlinePvPRecord {
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface MatchStats {
  homePossessionTicks: number;
  awayPossessionTicks: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homePasses: number;
  awayPasses: number;
  homePassAttempts?: number;
  awayPassAttempts?: number;
  maxShotSpeedKmh?: number;
  homeTackles: number;
  awayTackles: number;
  homeFouls: number;
  awayFouls: number;
  homeOffsides: number;
  awayOffsides: number;
  homeYellowCards: number;
  awayYellowCards: number;
  homeRedCards: number;
  awayRedCards: number;
  homeWoodworkHits?: number;
  awayWoodworkHits?: number;
  homeXG?: number;
  awayXG?: number;
  shotMap?: ShotMapEntry[];
  momentumTimeline?: number[]; // signed -1..+1 per interval (+ = home pressure, - = away)
  heatmapGrid?: number[]; // 12x8 flattened pitch ball/activity density grid
}

export interface GoalEvent {
  id: string;
  team: 'home' | 'away';
  scorerName: string;
  scorerNumber: number;
  minute: number;
  shotSpeedKmh?: number;
  distanceM?: number;
  assisterName?: string;
}

export interface CardEvent {
  playerId: string;
  playerName: string;
  team: 'home' | 'away';
  card: 'yellow' | 'red';
  minute: number;
}

export interface RefereeIncident {
  id: string;
  type: 'foul-soft' | 'foul-hard' | 'foul-red' | 'foul-box' | 'offside' | 'clean-tackle';
  offenderTeam: 'home' | 'away';
  offenderId: string;
  offenderName: string;
  x: number;
  z: number;
  timestamp: number;
  expectedAction: 'warning' | 'yellow' | 'red' | 'penalty' | 'offside' | 'advantage';
  resolved: boolean;
  description: string;
}

export interface RefereeScoreState {
  totalIncidents: number;
  correctCalls: number;
  missedCalls: number;
  wrongCalls: number;
  positioningSamples: number;
  goodPositioningSamples: number;
  lastFeedback: string;
  lastFeedbackType: 'good' | 'warn' | 'bad' | 'info';
  protestLevel?: number; // 0..100 player/manager protest & crowd booing meter
}

export interface SavedHighlightClip {
  id: string;
  title: string;
  tag: string;
  homeClubId: string;
  awayClubId: string;
  scoreText: string;
  minute: number;
  createdAt: number;
  frames: ReplayFrame[];
}

export interface ReplayFrame {
  t: number;
  ballPos: [number, number, number];
  ballVel: [number, number, number];
  players: Array<{
    id: string;
    x: number;
    y: number;
    z: number;
    rotY: number;
    anim: AnimationState;
  }>;
}

export type SkillMoveId =
  | 'ball-roll'
  | 'stepover'
  | 'elastico'
  | 'roulette'
  | 'heel-flick'
  | 'rainbow'
  | 'fake-shot';

export interface RuntimePlayer {
  id: string;
  data: PlayerData;
  traits: TraitId[];
  team: 'home' | 'away';
  slotIndex: number;
  rolePos: Position;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  rotY: number;
  stamina: number;
  anim: AnimationState;
  animTimer: number;
  slideTimer: number;
  skillTimer: number;
  activeSkill?: SkillMoveId | null;
  skillDuration?: number;
  skillDirX?: number;
  skillDirZ?: number;
  skillSide?: 1 | -1;
  skillTouchMask?: number;
  stunTimer: number;
  yellowCards: number;
  sentOff: boolean;
  isMakingRun: boolean;
  runTimer: number;
  matchRating: number;
  goals: number;
  assists: number;
  dirtLevel?: number;
  isCaptain?: boolean;
}

export interface LivePitchPlayerSummary {
  runtimeId: string;
  playerId: string;
  slotIndex: number;
  name: string;
  number: number;
  position: Position;
  overall: number;
  stamina: number;
  hasYellow: boolean;
  sentOff: boolean;
  isCaptain: boolean;
  playerData: PlayerData;
}

export interface PendingSubstitution {
  outRuntimeId: string;
  inPlayer: PlayerData;
  requestId: number;
}

export interface LiveMatchSnapshot {
  ballX: number;
  ballY: number;
  ballZ: number;
  controlledPlayerId: string;
  controlledPlayerName: string;
  controlledPlayerNumber: number;
  controlledPlayerData?: PlayerData;
  controlledStamina: number;
  controlledTraits: TraitId[];
  powerCharge: number;
  powerAction: KickActionType;
  possessionTeam: 'home' | 'away' | 'none';
  carrierPlayerId: string | null;
  offsideLineHome: number;
  offsideLineAway: number;
  players: Array<{
    id: string;
    team: 'home' | 'away';
    x: number;
    z: number;
    number: number;
    isControlled: boolean;
    sentOff: boolean;
  }>;
  referee?: {
    x: number;
    z: number;
    rotY: number;
    distanceToBall: number;
    sightClear?: boolean;
  };
  playerCareerRating?: number;
  lastSkillCallout?: string | null;
  addedTimeMinutes?: number;
  controlledForm?: 'peak' | 'up' | 'normal' | 'tired' | 'exhausted';
  controlledRating?: number;
  fourthOfficialBoard?: {
    kind: 'added-time' | 'sub';
    minutes?: number;
    outNumber?: number;
    outName?: string;
    inNumber?: number;
    inName?: string;
    teamName?: string;
    armbandHandover?: string;
  } | null;
  refereeAppealText?: string | null;
  derbyName?: string | null;
  cbEmergencyStrikerName?: string | null;
  /** EA FC Live Shot Telemetry Popup (km/h + xG + Timed Finish badge!) */
  lastShotTelemetry?: {
    speedKmh: number;
    xG: number;
    timed: 'green' | 'yellow' | 'red' | 'none';
    shooterName: string;
    team: 'home' | 'away';
  } | null;
  /** Opposing Ball Carrier Nameplate (FC Online Dual Bottom Nameplates!) */
  opponentCarrier?: {
    name: string;
    number: number;
    overall: number;
    stamina: number;
    playerData: PlayerData;
  } | null;
  /** Live Man of the Match (MOTM) Leader for Full-Time FC Foil Card! */
  motmLeader?: {
    name: string;
    number: number;
    team: 'home' | 'away';
    clubId: string;
    rating: number;
    goals: number;
    assists: number;
    playerData: PlayerData;
  } | null;
  topRatedPlayers?: Array<{
    name: string;
    number: number;
    team: 'home' | 'away';
    rating: number;
    goals: number;
    assists: number;
  }>;
  allPlayerRatings?: Array<{
    id: string;
    name: string;
    number: number;
    position: Position;
    team: 'home' | 'away';
    rating: number;
    goals: number;
    assists: number;
    yellowCards: number;
    sentOff: boolean;
    stamina: number;
    isCaptain: boolean;
  }>;
  giantKillingTeam?: string | null;
  injuryCautionText?: string | null;
  userPitchRoster?: LivePitchPlayerSummary[];
}

export interface VarReviewState {
  active: boolean;
  incidentType: string;
  description: string;
  recommendation: 'warning' | 'yellow' | 'red' | 'penalty' | 'offside' | 'advantage';
  startedAt: number;
}

export interface TransferOffer {
  id: string;
  fromClubId: string;
  fromClubName: string;
  leagueId: LeagueId;
  wage: number;
  role: '핵심 주전' | '로테이션' | '유망주';
  expiresWeek: number;
}

export interface PlayerCareerMission {
  title: string;
  coachQuote: string;
  targetType: 'goal' | 'rating' | 'assist';
  targetVal: number;
  rewardTrust: number;
  rewardCash: number;
}

export interface PlayerCareerSave {
  player: PlayerData;
  clubId: string;
  leagueId: LeagueId;
  season: number;
  week: number;
  xp: number;
  matchesPlayed: number;
  goals: number;
  assists: number;
  avgRating: number;
  trainingPoints: number;
  offers: TransferOffer[];
  condition?: number; // 0..100 physical condition/form
  coachTrust?: number; // 0..100 starting XI trust
  mediaFeed?: string[];
  formerClubIds?: string[];
  clubMatches?: number;
  isClubCaptain?: boolean;
  jerseySalesRank?: number;
  personalWealth?: number; // in €K
  trainerLevel?: number; // 0..3
  agentTier?: 'local' | 'europe' | 'super';
  injuryWeeks?: number;
  injuryPart?: InjuryPartId | null;
  comebackCautionMatches?: number;
  wasJustInjured?: boolean;
  growthCurve?: GrowthCurveId;
  nationalCallupPending?: boolean;
  nationalCaps?: number;
  activeMission?: PlayerCareerMission | null;
  retired?: boolean;
}

export interface CelebrationContext {
  isLateWinner?: boolean;
  isFormerClub?: boolean;
  isHatTrick?: boolean;
  varPending?: boolean;
  varConfirmed?: boolean;
  varDisallowed?: boolean;
  varReason?: string;
  canShirtOff?: boolean;
  shirtOffTriggered?: boolean;
  isFailedGag?: boolean;
  assisterName?: string | null;
  tauntedCrowd?: boolean;
  /** FC Online-style celebration sub-phase: 'roam' (walk freely + 5s timer) -> 'performing' (triggered anim) */
  stage?: 'roam' | 'performing';
  /** Remaining seconds in the 5-second selection window before auto-skip */
  roamTimeLeft?: number;
  /** Whether the user's team scored (interactive FC Online celebration controls enabled) */
  isUserGoal?: boolean;
  /** Live goal distance & shot speed broadcast telemetry */
  goalDistanceM?: number;
  shotSpeedKmh?: number;
  /** Scorer's signature celebration label/id */
  signatureId?: CelebrationId;
}

export interface LeagueTableRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  pts: number;
}

export interface FixtureItem {
  round: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
  isCup?: boolean;
}

export interface YouthProspect {
  id: string;
  name: string;
  fakeName: string;
  position: Position;
  age: number;
  overall: number;
  potential: number;
  stats: PlayerStats;
  scoutNote?: string;
}

export interface TournamentMatch {
  id: string;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
  winnerId?: string;
}

export interface TournamentSave {
  kind: 'champions-league' | 'world-cup';
  userClubId: string;
  difficulty: DifficultyId;
  stage: 'round16' | 'quarter' | 'semi' | 'final' | 'champion' | 'eliminated';
  round16: TournamentMatch[];
  quarter: TournamentMatch[];
  semi: TournamentMatch[];
  final: TournamentMatch[];
}

export interface TrophyCeremonyData {
  tournamentKind: 'champions-league' | 'world-cup' | 'cup';
  title: string;
  subtitle: string;
  clubId: string;
  finalScoreText: string;
  opponentName: string;
}

export interface ManagerCareerSave {
  clubId: string;
  leagueId: LeagueId;
  season: number;
  currentRound: number;
  budget: number;
  formation: FormationId;
  tactic: TacticId;
  startingIds: string[];
  customRoster: PlayerData[];
  table: LeagueTableRow[];
  fixtures: FixtureItem[];
  cupStage: 'Round of 16' | 'Quarter-Final' | 'Semi-Final' | 'Final' | 'Champion' | 'Eliminated';
  youthAcademy: YouthProspect[];
  transferHistory: string[];
  boardTrust?: number;
  mediaFeed?: string[];
  transferRumors?: string[];
  teamMorale?: number;
  losingStreak?: number;
  unhappyPlayer?: { playerId: string; playerName: string; reason: string } | null;
  ultimatum?: { matchesLeft: number; pointsNeeded: number; pointsEarned: number } | null;
  pressTone?: 'aggressive' | 'humble' | 'tactical';
  youthDebutantIds?: string[];
  playerEnhancements?: Record<string, number>;
  roles?: {
    captainId?: string;
    penaltyTakerId?: string;
    freeKickTakerId?: string;
    cornerTakerId?: string;
  };
  sacked?: boolean;
}
