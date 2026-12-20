import { create } from 'zustand';
import {
  CameraMode,
  CardEvent,
  CelebrationContext,
  CelebrationId,
  ClubData,
  DailyMissionItem,
  DifficultyId,
  FCVaultCard,
  FixtureItem,
  FormationId,
  GoalEvent,
  GrowthCurveId,
  HeadToHeadRecord,
  InjuryPartId,
  LeagueId,
  LeagueTableRow,
  LiveMatchSnapshot,
  ManagerCareerSave,
  MatchConfig,
  MatchPhase,
  MatchStats,
  OnlinePvPRecord,
  PendingSubstitution,
  PlayerCareerMission,
  PlayerCareerSave,
  PlayerData,
  Position,
  ProfileLifetimeStats,
  RefereeIncident,
  RefereeScoreState,
  SavedHighlightClip,
  ScreenRoute,
  SetPieceType,
  TacticId,
  TournamentMatch,
  TournamentSave,
  TrainingIntensity,
  TraitId,
  TransferOffer,
  TrophyCeremonyData,
  VarReviewState,
  WeatherCondition,
  YouthProspect,
} from '../types/game';
import {
  ALL_CLUBS,
  getClubById,
  getClubName,
  LEAGUE_MAP,
  loadSavedCustomClub,
  registerCustomClub,
} from '../data/leagues';
import { NATIONAL_CLUBS } from '../data/nationalTeams';
import { footballAudio } from '../systems/audio/soundEffects';
import {
  AccountSession,
  loadScopedJSON,
  pushCloudSaveNow,
  registerCloudBundleProvider,
  saveScopedJSON,
  setActiveAccountSession,
} from '../systems/auth/accountSystem';

const CUSTOM_CLUB_KEY = 'webkick3d_custom_club_v1';

const PLAYER_CAREER_KEY = 'webkick3d_player_career_v1';
const MANAGER_CAREER_KEY = 'webkick3d_manager_career_v1';
const UCL_SAVE_KEY = 'webkick3d_ucl_v1';
const WC_SAVE_KEY = 'webkick3d_wc_v1';
const HIGHLIGHTS_KEY = 'webkick3d_highlights_v1';
const FC_COINS_KEY = 'webkick3d_fc_coins_v1';
const FC_VAULT_KEY = 'webkick3d_fc_vault_v1';
const PROFILE_STATS_KEY = 'webkick3d_profile_stats_v1';
const DAILY_MISSIONS_KEY = 'webkick3d_daily_missions_v1';
const H2H_KEY = 'webkick3d_h2h_records_v1';
const ONLINE_RECORD_KEY = 'webkick3d_online_pvp_record_v1';

const defaultOnlineRecord = (): OnlinePvPRecord => ({
  wins: 0,
  draws: 0,
  losses: 0,
  goalsFor: 0,
  goalsAgainst: 0,
});

const createDefaultMissions = (): DailyMissionItem[] => [
  { id: 'green-timed', title: '그린 타임드 피니시 슈팅 성공', target: 1, progress: 0, rewardBp: 25000, claimed: false },
  { id: 'slide-tackle', title: '클린 슬라이딩 태클 탈취', target: 2, progress: 0, rewardBp: 30000, claimed: false },
  { id: 'tiki-taka', title: '5연속 패스 빌드업 달성', target: 1, progress: 0, rewardBp: 25000, claimed: false },
  { id: 'win-match', title: '11v11 경기 승리하기', target: 1, progress: 0, rewardBp: 40000, claimed: false },
];

const defaultProfileStats = (): ProfileLifetimeStats => ({
  matchesPlayed: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  goalsScored: 0,
  trophies: 0,
  winStreak: 0,
  bestWinStreak: 0,
});

const UCL_SEED_IDS = [
  'real-madrid',
  'barcelona',
  'atletico',
  'liverpool',
  'arsenal',
  'man-city',
  'chelsea',
  'bayern',
  'dortmund',
  'leverkusen',
  'inter',
  'ac-milan',
  'juventus',
  'napoli',
  'psg',
  'marseille',
];

function createEmptyMatches(prefix: string, count: number): TournamentMatch[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`,
    homeClubId: '',
    awayClubId: '',
    played: false,
  }));
}

function buildTournamentSave(
  kind: 'champions-league' | 'world-cup',
  userClubId: string,
  difficulty: DifficultyId
): TournamentSave {
  let poolIds: string[];
  if (kind === 'world-cup') {
    poolIds = NATIONAL_CLUBS.map((c) => c.id).filter((id) => id !== userClubId);
  } else {
    const validSeeds = UCL_SEED_IDS.filter(
      (id) => id !== userClubId && ALL_CLUBS.some((c) => c.id === id)
    );
    const extra = ALL_CLUBS.filter(
      (c) => c.id !== userClubId && !validSeeds.includes(c.id)
    )
      .sort((a, b) => b.rating - a.rating)
      .map((c) => c.id);
    poolIds = [...validSeeds, ...extra];
  }

  const others = poolIds.slice(0, 15).sort(() => Math.random() - 0.5);
  const participants = [userClubId, ...others];

  const round16: TournamentMatch[] = [];
  for (let i = 0; i < 8; i++) {
    round16.push({
      id: `r16-${i}`,
      homeClubId: participants[i * 2],
      awayClubId: participants[i * 2 + 1],
      played: false,
    });
  }

  return {
    kind,
    userClubId,
    difficulty,
    stage: 'round16',
    round16,
    quarter: createEmptyMatches('qf', 4),
    semi: createEmptyMatches('sf', 2),
    final: createEmptyMatches('fin', 1),
  };
}

function simKnockoutMatch(homeId: string, awayId: string): {
  homeScore: number;
  awayScore: number;
  winnerId: string;
} {
  const hc = getClubById(homeId);
  const ac = getClubById(awayId);
  const diff = (hc.rating - ac.rating) / 14;
  let hs = Math.max(0, Math.round(Math.random() * 2.5 + Math.max(0, diff)));
  let as = Math.max(0, Math.round(Math.random() * 2.3 + Math.max(0, -diff)));
  let winnerId: string;
  if (hs > as) {
    winnerId = homeId;
  } else if (as > hs) {
    winnerId = awayId;
  } else {
    // Knockout tie-breaker (extra time / penalties)
    const homeEdge = 0.5 + (hc.rating - ac.rating) * 0.015;
    if (Math.random() < homeEdge) {
      winnerId = homeId;
      hs += 1;
    } else {
      winnerId = awayId;
      as += 1;
    }
  }
  return { homeScore: hs, awayScore: as, winnerId };
}

const initialStats = (): MatchStats => ({
  homePossessionTicks: 1,
  awayPossessionTicks: 1,
  homeShots: 0,
  awayShots: 0,
  homeShotsOnTarget: 0,
  awayShotsOnTarget: 0,
  homePasses: 0,
  awayPasses: 0,
  homePassAttempts: 0,
  awayPassAttempts: 0,
  maxShotSpeedKmh: 0,
  homeTackles: 0,
  awayTackles: 0,
  homeFouls: 0,
  awayFouls: 0,
  homeOffsides: 0,
  awayOffsides: 0,
  homeYellowCards: 0,
  awayYellowCards: 0,
  homeRedCards: 0,
  awayRedCards: 0,
  homeWoodworkHits: 0,
  awayWoodworkHits: 0,
  homeXG: 0,
  awayXG: 0,
  shotMap: [],
  momentumTimeline: [],
});

const initialRefScore = (): RefereeScoreState => ({
  totalIncidents: 0,
  correctCalls: 0,
  missedCalls: 0,
  wrongCalls: 0,
  positioningSamples: 0,
  goodPositioningSamples: 0,
  lastFeedback: '경기를 가까이에서 주시하며 반칙과 오프사이드를 판정하세요.',
  lastFeedbackType: 'info',
  protestLevel: 8,
});

function loadJSON<T>(key: string): T | null {
  return loadScopedJSON<T>(key);
}

function saveJSON(key: string, val: unknown): void {
  saveScopedJSON(key, val);
}

function generateLeagueFixtures(leagueId: LeagueId): FixtureItem[] {
  const league = LEAGUE_MAP[leagueId];
  const ids = league.clubs.map((c) => c.id);
  const n = ids.length;
  const list = [...ids];
  const fixtures: FixtureItem[] = [];
  const rounds = Math.min(n - 1, 19); // single round-robin season for brisk fun
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const h = r % 2 === 0 ? list[i] : list[n - 1 - i];
      const a = r % 2 === 0 ? list[n - 1 - i] : list[i];
      fixtures.push({
        round: r + 1,
        homeClubId: h,
        awayClubId: a,
        played: false,
      });
    }
    const last = list.pop()!;
    list.splice(1, 0, last);
  }
  return fixtures;
}

function createInitialYouth(): YouthProspect[] {
  const names = [
    ['김도윤', '윤서준', 'CM', 17, 65, 86],
    ['박시우', '하민재', 'LW', 18, 67, 88],
    ['이건우', '강지호', 'CB', 17, 64, 84],
    ['최예준', '배도현', 'ST', 18, 66, 89],
  ] as const;
  return names.map(([name, fakeName, pos, age, ovr, pot], i) => ({
    id: `youth-${Date.now()}-${i}`,
    name,
    fakeName,
    position: pos as Position,
    age,
    overall: ovr,
    potential: pot,
    stats: {
      pac: ovr + 4,
      sho: pos === 'ST' || pos === 'LW' ? ovr + 3 : ovr - 6,
      pas: ovr + 1,
      dri: ovr + 2,
      def: pos === 'CB' ? ovr + 5 : ovr - 12,
      phy: ovr - 2,
    },
  }));
}

function generateTransferOffers(
  player: PlayerData,
  currentClubId: string,
  week: number,
  agentTier: 'local' | 'europe' | 'super' = 'local'
): TransferOffer[] {
  const tierBonus = agentTier === 'super' ? 9 : agentTier === 'europe' ? 4 : 0;
  const wageMult = agentTier === 'super' ? 1.35 : agentTier === 'europe' ? 1.15 : 1.0;
  const candidates = ALL_CLUBS.filter(
    (c) => c.id !== currentClubId && Math.abs(c.rating - (player.overall + tierBonus)) <= 9
  );
  const shuffled = [...candidates].sort(() => Math.random() - 0.5).slice(0, 3);
  return shuffled.map((c, idx) => ({
    id: `offer-${week}-${idx}-${c.id}`,
    fromClubId: c.id,
    fromClubName: c.name,
    leagueId: c.leagueId,
    wage: Math.max(10, Math.round(player.wage * wageMult * (1.15 + idx * 0.14))),
    role: player.overall >= c.rating ? '핵심 주전' : '로테이션',
    expiresWeek: week + 4,
  }));
}

function createNextMission(pos: Position, week: number): PlayerCareerMission {
  const pool: PlayerCareerMission[] =
    pos === 'ST' || pos === 'LW' || pos === 'RW'
      ? [
          {
            title: '역습 뒷공간 침투 득점',
            coachQuote: '"오늘 너는 역습 때 상대 뒷공간만 집요하게 노려라. 1골 이상 기대한다!"',
            targetType: 'goal',
            targetVal: 1,
            rewardTrust: 9,
            rewardCash: 120,
          },
          {
            title: '멀티 공격포인트 폭발',
            coachQuote: '"홈 팬들 앞에서 에이스의 품격을 보여줘. 평점 7.5 이상으로 경기를 지배해라!"',
            targetType: 'rating',
            targetVal: 7.5,
            rewardTrust: 10,
            rewardCash: 150,
          },
        ]
      : [
          {
            title: '중원 지배 & 에이스 전담 마크',
            coachQuote: '"오늘 너는 상대 에이스 전담 마크와 중원 빌드업이 임무다. 평점 7.3 이상 기록해!"',
            targetType: 'rating',
            targetVal: 7.3,
            rewardTrust: 9,
            rewardCash: 110,
          },
          {
            title: '결정적 어시스트/득점 기여',
            coachQuote: '"기회가 오면 주저 말고 킬패스를 찔러 넣어라! 팀 득점에 직접 관여해!"',
            targetType: 'assist',
            targetVal: 1,
            rewardTrust: 8,
            rewardCash: 100,
          },
        ];
  return pool[week % pool.length];
}

interface GameStoreState {
  screen: ScreenRoute;
  useRealNames: boolean;
  setScreen: (screen: ScreenRoute) => void;
  toggleRealNames: () => void;

  // Match setup & runtime
  matchConfig: MatchConfig;
  matchPhase: MatchPhase;
  half: 1 | 2;
  elapsedSec: number; // real-time seconds in current half
  homeScore: number;
  awayScore: number;
  homeTactic: TacticId;
  awayTactic: TacticId;
  cameraMode: CameraMode;
  setPiece: SetPieceType;
  setPieceTeam: 'home' | 'away';
  setPieceSpot: [number, number];
  bannerText: string | null;
  bannerSubtext: string | null;
  lastGoal: GoalEvent | null;
  activeCelebration: CelebrationId;
  celebrationContext: CelebrationContext | null;
  goals: GoalEvent[];
  cards: CardEvent[];
  stats: MatchStats;
  showControlsHelp: boolean;
  showFcTrainer: boolean;
  photoMode: boolean;
  gameSpeed: 'simulation' | 'standard' | 'arcade';
  setPhotoMode: (active: boolean) => void;
  setGameSpeed: (speed: 'simulation' | 'standard' | 'arcade') => void;
  snapshot: LiveMatchSnapshot;
  matchSessionId: number;
  halftimeTalk: 'none' | 'encourage' | 'criticize' | 'tactical';
  selectHalftimeTalk: (talk: 'encourage' | 'criticize' | 'tactical') => void;

  // Replay control
  replayActive: boolean;
  replayProgress: number; // 0..1
  skipReplayRequest: number;

  // Referee Mode
  activeIncident: RefereeIncident | null;
  refereeScore: RefereeScoreState;
  varReview: VarReviewState | null;

  // Account Auth & Per-User Save Restoration
  currentUser: AccountSession | null;
  loginUser: (
    username: string,
    isGuest: boolean,
    cloudData?: Record<string, unknown> | null,
    isAdmin?: boolean
  ) => void;
  logoutUser: () => void;
  adminGrantCoins: (amount: number) => void;

  // Career Saves
  playerCareer: PlayerCareerSave | null;
  managerCareer: ManagerCareerSave | null;

  // Tournament Saves & Trophy Ceremony
  championsLeague: TournamentSave | null;
  worldCup: TournamentSave | null;
  trophyCeremony: TrophyCeremonyData | null;

  // Custom Club & Saved Highlight Clips
  customClub: ClubData | null;
  savedHighlights: SavedHighlightClip[];
  fcCoins: number;
  fcVaultCards: FCVaultCard[];
  profileStats: ProfileLifetimeStats;
  dailyMissions: DailyMissionItem[];
  h2hRecords: Record<string, HeadToHeadRecord>;
  onlineRecord: OnlinePvPRecord;
  recordOnlineResult: (myGoals: number, oppGoals: number) => void;
  matchHighlights: SavedHighlightClip[];
  activeHighlightId: string | null;
  saveHighlightRequest: number;
  redCardDrama: { active: boolean; playerName: string } | null;

  // Live User Substitution State (Up to 5 FIFA Subs per match!)
  pendingSubstitution: PendingSubstitution | null;
  userSubsUsed: number;
  usedBenchPlayerIds: string[];

  // Actions
  startMatch: (config: MatchConfig) => void;
  restartMatch: () => void;
  setMatchPhase: (phase: MatchPhase) => void;
  setLiveMatchWeather: (weather: WeatherCondition) => void;
  syncOnlineHudState: (patch: {
    matchPhase: MatchPhase;
    half: 1 | 2;
    elapsedSec: number;
    homeScore: number;
    awayScore: number;
    setPiece: SetPieceType;
    setPieceTeam: 'home' | 'away';
    setPieceSpot: [number, number];
    bannerText: string | null;
    bannerSubtext: string | null;
  }) => void;
  setCameraMode: (mode: CameraMode) => void;
  toggleCameraMode: () => void;
  setHomeTactic: (tactic: TacticId) => void;
  setAwayTactic: (tactic: TacticId) => void;
  setLiveUserFormation: (formation: FormationId) => void;
  toggleControlsHelp: () => void;
  toggleFcTrainer: () => void;
  setBanner: (text: string | null, subtext?: string | null) => void;
  setCelebration: (id: CelebrationId) => void;
  setCelebrationContext: (ctx: CelebrationContext | null) => void;
  triggerGoal: (
    team: 'home' | 'away',
    scorerName: string,
    scorerNumber: number,
    minute: number,
    defaultCeleb?: CelebrationId,
    context?: CelebrationContext
  ) => void;
  disallowLastGoal: (reason?: string) => void;
  requestSubstitution: (outRuntimeId: string, inPlayer: PlayerData) => void;
  clearPendingSubstitution: () => void;
  addCardEvent: (card: CardEvent) => void;
  setSetPiece: (type: SetPieceType, team: 'home' | 'away', spot: [number, number]) => void;
  advanceHalf: () => void;
  finishMatch: () => void;
  updateClock: (elapsedSec: number) => void;
  updateStats: (updater: (s: MatchStats) => MatchStats) => void;
  updateSnapshot: (snap: LiveMatchSnapshot) => void;
  setReplayState: (active: boolean, progress: number) => void;
  requestSkipReplay: () => void;

  // Referee Actions
  setActiveIncident: (inc: RefereeIncident | null) => void;
  resolveRefereeAction: (action: 'warning' | 'yellow' | 'red' | 'advantage' | 'penalty' | 'offside') => void;
  recordRefereeMissed: (inc: RefereeIncident) => void;
  sampleRefereePositioning: (good: boolean) => void;
  startVarReview: () => void;
  clearVarReview: () => void;

  // Player Career Actions
  createPlayerCareer: (
    name: string,
    position: Position,
    foot: 'R' | 'L',
    heightCm: number,
    skinTone: string,
    hairColor: string,
    clubId: string,
    traits?: TraitId[],
    signatureCelebration?: CelebrationId,
    growthCurve?: GrowthCurveId
  ) => void;
  setPlayerSignatureCelebration: (celeb: CelebrationId) => void;
  applyPlayerTraining: (statKey: keyof PlayerData['stats'], gain: number, intensity?: TrainingIntensity) => void;
  performPlayerRehab: (successRate: number) => void;
  buyPlayerAsset: (kind: 'trainer' | 'agent-europe' | 'agent-super' | 'recovery') => boolean;
  completeNationalCallup: () => void;
  retirePlayerLegend: () => void;
  recordPlayerCareerMatch: (goals: number, assists: number, rating: number) => void;
  acceptTransferOffer: (offerId: string) => void;
  rejectTransferOffer: (offerId: string) => void;
  resetPlayerCareer: () => void;

  // Manager Career Actions
  createManagerCareer: (clubId: string) => void;
  setManagerFormation: (f: FormationId) => void;
  setManagerTactic: (t: TacticId) => void;
  setManagerRole: (
    role: 'captainId' | 'penaltyTakerId' | 'freeKickTakerId' | 'cornerTakerId',
    playerId: string
  ) => void;
  autoPickBestManagerXI: () => void;
  swapManagerPlayers: (idA: string, idB: string) => void;
  buyPlayerInManager: (player: PlayerData, fromClubName: string, fee: number) => boolean;
  sellPlayerInManager: (playerId: string) => void;
  promoteYouthPlayer: (youthId: string) => void;
  scoutWonderkidInManager: () => void;
  resolveUnhappyPlayer: (choice: 'promise' | 'team-first' | 'sell') => void;
  setManagerPressTone: (tone: 'aggressive' | 'humble' | 'tactical') => void;
  completeManagerRound: (userHomeScore: number, userAwayScore: number, isUserHome: boolean, isCup?: boolean) => void;
  simManagerNextMatch: () => void;
  resetManagerCareer: () => void;

  // Tournament & Trophy Ceremony Actions
  startTournament: (kind: 'champions-league' | 'world-cup', userClubId: string, difficulty: DifficultyId) => void;
  advanceTournamentAfterMatch: (kind: 'champions-league' | 'world-cup', homeScore: number, awayScore: number) => void;
  simTournamentRound: (kind: 'champions-league' | 'world-cup') => void;
  openTrophyCeremony: (data: TrophyCeremonyData) => void;
  resetTournament: (kind: 'champions-league' | 'world-cup') => void;

  // Custom Club & Highlight Clip Actions
  saveCustomClub: (club: ClubData) => void;
  requestSaveHighlight: () => void;
  addHighlightClip: (clip: SavedHighlightClip) => void;
  addMatchHighlight: (clip: SavedHighlightClip) => void;
  openHighlightInTheater: (clipId: string) => void;
  deleteHighlightClip: (clipId: string) => void;
  triggerRedCardDrama: (playerName: string) => void;
  enhanceManagerPlayer: (playerId: string) => {
    ok: boolean;
    success: boolean;
    newLevel: number;
    message: string;
  };
  addFcCoins: (delta: number) => void;
  addVaultCard: (card: FCVaultCard) => void;
  enhanceVaultCard: (uid: string) => {
    ok: boolean;
    success: boolean;
    newLevel: number;
    message: string;
  };
  sellVaultCard: (uid: string, valueBp: number) => void;
  advanceDailyMission: (id: DailyMissionItem['id'], delta?: number) => void;
  claimDailyMission: (id: DailyMissionItem['id']) => void;
  refreshDailyMissions: () => void;
}

const defaultMatchConfig: MatchConfig = {
  mode: 'kickoff',
  homeClubId: 'ulsan-hd',
  awayClubId: 'fc-seoul',
  homeFormation: '4-2-3-1',
  awayFormation: '4-3-3',
  difficulty: 'amateur',
  halfDurationSec: 180,
  timeOfDay: 'night',
};

const defaultSnapshot: LiveMatchSnapshot = {
  ballX: 0,
  ballY: 0.22,
  ballZ: 0,
  controlledPlayerId: '',
  controlledPlayerName: '',
  controlledPlayerNumber: 9,
  controlledStamina: 100,
  controlledTraits: [],
  powerCharge: 0,
  powerAction: 'none',
  possessionTeam: 'none',
  carrierPlayerId: null,
  offsideLineHome: -15,
  offsideLineAway: 15,
  players: [],
};

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: 'home',
  useRealNames: true,
  setScreen: (screen) => set({ screen }),
  toggleRealNames: () => set((s) => ({ useRealNames: !s.useRealNames })),

  matchConfig: defaultMatchConfig,
  matchPhase: 'pre-kickoff',
  half: 1,
  elapsedSec: 0,
  homeScore: 0,
  awayScore: 0,
  homeTactic: 2,
  awayTactic: 2,
  cameraMode: 'tele',
  setPiece: 'kickoff',
  setPieceTeam: 'home',
  setPieceSpot: [0, 0],
  bannerText: null,
  bannerSubtext: null,
  lastGoal: null,
  activeCelebration: 'siu',
  celebrationContext: null,
  goals: [],
  cards: [],
  stats: initialStats(),
  showControlsHelp: false,
  showFcTrainer: true,
  photoMode: false,
  gameSpeed: 'standard',
  snapshot: defaultSnapshot,
  matchSessionId: 1,
  halftimeTalk: 'none',
  selectHalftimeTalk: (talk) =>
    set((s) => ({
      halftimeTalk: talk,
      bannerText:
        talk === 'encourage'
          ? '🔥 하프타임 격려 완료!'
          : talk === 'criticize'
          ? '⚡ 라커룸 강경 질책!'
          : '🧠 후반전 전술 집중!',
      bannerSubtext:
        talk === 'encourage'
          ? '선수단 사기 & 후반 체력 회복 보너스 적용'
          : talk === 'criticize'
          ? '선수들의 투지와 슈팅 집중력이 극대화됩니다!'
          : '후반전 밸런스 & 패스 안정감 상승',
      managerCareer: s.managerCareer
        ? {
            ...s.managerCareer,
            teamMorale: Math.max(
              15,
              Math.min(100, (s.managerCareer.teamMorale ?? 75) + (talk === 'encourage' ? 6 : talk === 'criticize' ? 3 : 4))
            ),
          }
        : s.managerCareer,
    })),

  replayActive: false,
  replayProgress: 0,
  skipReplayRequest: 0,

  activeIncident: null,
  refereeScore: initialRefScore(),
  varReview: null,

  currentUser: null,
  loginUser: (username, isGuest, cloudData, isAdmin = false) => {
    setActiveAccountSession({ username, isGuest, isAdmin });
    if (isGuest) {
      set({
        currentUser: { username, isGuest: true, isAdmin: false },
        screen: 'home',
        playerCareer: null,
        managerCareer: null,
        championsLeague: null,
        worldCup: null,
        customClub: null,
        savedHighlights: [],
        fcCoins: 150000,
        fcVaultCards: [],
        profileStats: defaultProfileStats(),
        dailyMissions: createDefaultMissions(),
        h2hRecords: {},
        onlineRecord: defaultOnlineRecord(),
      });
      return;
    }

    const pick = <T,>(key: string, fallback: T): T => {
      const localVal = loadJSON<T>(key);
      if (localVal !== null && localVal !== undefined) return localVal;
      if (cloudData && key in cloudData && cloudData[key] !== undefined && cloudData[key] !== null) {
        const cv = cloudData[key] as T;
        saveJSON(key, cv);
        return cv;
      }
      return fallback;
    };

    const restoredCustomClub = pick<ClubData | null>(CUSTOM_CLUB_KEY, null);
    if (restoredCustomClub) {
      registerCustomClub(restoredCustomClub);
    }

    set({
      currentUser: { username, isGuest: false, isAdmin },
      screen: 'home',
      playerCareer: pick<PlayerCareerSave | null>(PLAYER_CAREER_KEY, null),
      managerCareer: pick<ManagerCareerSave | null>(MANAGER_CAREER_KEY, null),
      championsLeague: pick<TournamentSave | null>(UCL_SAVE_KEY, null),
      worldCup: pick<TournamentSave | null>(WC_SAVE_KEY, null),
      customClub: restoredCustomClub,
      savedHighlights: pick<SavedHighlightClip[]>(HIGHLIGHTS_KEY, []),
      fcCoins: pick<number>(FC_COINS_KEY, 150000),
      fcVaultCards: pick<FCVaultCard[]>(FC_VAULT_KEY, []),
      profileStats: pick<ProfileLifetimeStats>(PROFILE_STATS_KEY, defaultProfileStats()),
      dailyMissions: pick<DailyMissionItem[]>(DAILY_MISSIONS_KEY, createDefaultMissions()),
      h2hRecords: pick<Record<string, HeadToHeadRecord>>(H2H_KEY, {}),
      onlineRecord: pick<OnlinePvPRecord>(ONLINE_RECORD_KEY, defaultOnlineRecord()),
    });
  },
  logoutUser: () => {
    void pushCloudSaveNow();
    setActiveAccountSession(null, null);
    set({
      currentUser: null,
      screen: 'home',
      playerCareer: null,
      managerCareer: null,
      championsLeague: null,
      worldCup: null,
      customClub: null,
      savedHighlights: [],
      fcCoins: 150000,
      fcVaultCards: [],
      profileStats: defaultProfileStats(),
      dailyMissions: createDefaultMissions(),
      h2hRecords: {},
      onlineRecord: defaultOnlineRecord(),
    });
  },
  adminGrantCoins: (amount) => {
    set((s) => {
      if (!s.currentUser?.isAdmin) return s;
      const next = Math.max(0, s.fcCoins + amount);
      saveJSON(FC_COINS_KEY, next);
      return { fcCoins: next };
    });
  },

  playerCareer: null,
  managerCareer: null,
  championsLeague: null,
  worldCup: null,
  trophyCeremony: null,
  customClub: loadSavedCustomClub(),
  savedHighlights: [],
  fcCoins: 150000,
  fcVaultCards: [],
  profileStats: defaultProfileStats(),
  dailyMissions: createDefaultMissions(),
  h2hRecords: {},
  onlineRecord: defaultOnlineRecord(),
  recordOnlineResult: (myGoals, oppGoals) =>
    set((s) => {
      const prev = s.onlineRecord;
      const next: OnlinePvPRecord = {
        wins: prev.wins + (myGoals > oppGoals ? 1 : 0),
        draws: prev.draws + (myGoals === oppGoals ? 1 : 0),
        losses: prev.losses + (myGoals < oppGoals ? 1 : 0),
        goalsFor: prev.goalsFor + myGoals,
        goalsAgainst: prev.goalsAgainst + oppGoals,
      };
      saveJSON(ONLINE_RECORD_KEY, next);
      return { onlineRecord: next };
    }),
  matchHighlights: [],
  activeHighlightId: null,
  saveHighlightRequest: 0,
  redCardDrama: null,
  pendingSubstitution: null,
  userSubsUsed: 0,
  usedBenchPlayerIds: [],

  startMatch: (config) => {
    const defaultCam: CameraMode = 'tele';
    set((s) => ({
      screen: 'match',
      matchConfig: config,
      matchPhase: 'set-piece',
      half: 1,
      elapsedSec: 0,
      homeScore: 0,
      awayScore: 0,
      homeTactic: 2,
      awayTactic: 2,
      cameraMode: defaultCam,
      setPiece: 'kickoff',
      setPieceTeam: 'home',
      setPieceSpot: [0, 0],
      bannerText: 'KICK OFF',
      bannerSubtext:
        (config.userTeam ?? 'home') === 'home' && config.mode !== 'referee'
          ? '동료에게 첫 패스(S / W / Space)를 연결하면 경기가 시작됩니다!'
          : '전반전 킥오프 준비 중...',
      lastGoal: null,
      celebrationContext: null,
      goals: [],
      cards: [],
      stats: initialStats(),
      replayActive: false,
      replayProgress: 0,
      activeIncident: null,
      refereeScore: initialRefScore(),
      varReview: null,
      redCardDrama: null,
      trophyCeremony: null,
      halftimeTalk: 'none',
      pendingSubstitution: null,
      userSubsUsed: 0,
      usedBenchPlayerIds: [],
      matchHighlights: [],
      activeHighlightId: null,
      matchSessionId: s.matchSessionId + 1,
    }));
  },

  restartMatch: () => {
    const cfg = get().matchConfig;
    get().startMatch(cfg);
  },

  setMatchPhase: (phase) => set({ matchPhase: phase }),
  setLiveMatchWeather: (weather) =>
    set((s) => ({ matchConfig: { ...s.matchConfig, weather } })),
  syncOnlineHudState: (patch) => set(patch),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  toggleCameraMode: () =>
    set((s) => {
      const order: CameraMode[] = ['tele', 'coop', 'dynamic', 'pro', 'end-to-end'];
      const idx = order.indexOf(s.cameraMode);
      return { cameraMode: order[(idx + 1) % order.length] };
    }),
  setHomeTactic: (homeTactic) => set({ homeTactic }),
  setAwayTactic: (awayTactic) => set({ awayTactic }),
  setLiveUserFormation: (formation) =>
    set((s) => {
      const isHome = (s.matchConfig.userTeam ?? 'home') === 'home';
      return {
        matchConfig: {
          ...s.matchConfig,
          homeFormation: isHome ? formation : s.matchConfig.homeFormation,
          awayFormation: !isHome ? formation : s.matchConfig.awayFormation,
        },
      };
    }),
  toggleControlsHelp: () => set((s) => ({ showControlsHelp: !s.showControlsHelp })),
  toggleFcTrainer: () => set((s) => ({ showFcTrainer: !s.showFcTrainer })),
  setPhotoMode: (photoMode) => set({ photoMode }),
  setGameSpeed: (gameSpeed) => set({ gameSpeed }),
  setBanner: (bannerText, bannerSubtext = null) => set({ bannerText, bannerSubtext }),
  setCelebration: (activeCelebration) => set({ activeCelebration }),
  setCelebrationContext: (celebrationContext) => set({ celebrationContext }),

  triggerGoal: (team, scorerName, scorerNumber, minute, defaultCeleb = 'siu', context = undefined) => {
    const snapShotKmh = get().snapshot.lastShotTelemetry?.speedKmh;
    const event: GoalEvent = {
      id: `goal-${Date.now()}`,
      team,
      scorerName,
      scorerNumber,
      minute,
      shotSpeedKmh: snapShotKmh,
      assisterName: context?.assisterName ?? undefined,
    };
    set((s) => ({
      homeScore: team === 'home' ? s.homeScore + 1 : s.homeScore,
      awayScore: team === 'away' ? s.awayScore + 1 : s.awayScore,
      lastGoal: event,
      activeCelebration: defaultCeleb,
      celebrationContext: context ?? null,
      goals: [...s.goals, event],
      matchPhase: 'goal-celebration',
      bannerText: context?.varPending
        ? '🖥️ VAR 골 판독 중...'
        : context?.isFormerClub
        ? 'GOAL · 친정팀 예우'
        : context?.isHatTrick
        ? '🎩 HAT-TRICK GOAL!!'
        : context?.isLateWinner
        ? '🔥 극장골 폭발!!'
        : 'GOAL!',
      bannerSubtext: context?.varPending
        ? '오프사이드 여부 정밀 확인 중...'
        : `#${scorerNumber} ${scorerName} (${minute}')`,
    }));
  },

  disallowLastGoal: (reason = '오프사이드 판독으로 득점 무효!') => {
    set((s) => {
      const lg = s.lastGoal;
      if (!lg) return {};
      return {
        homeScore: lg.team === 'home' ? Math.max(0, s.homeScore - 1) : s.homeScore,
        awayScore: lg.team === 'away' ? Math.max(0, s.awayScore - 1) : s.awayScore,
        goals: s.goals.filter((g) => g.id !== lg.id),
        celebrationContext: {
          ...(s.celebrationContext ?? {}),
          varPending: false,
          varConfirmed: false,
          varDisallowed: true,
          varReason: reason,
        },
        bannerText: '❌ VAR 판독: NO GOAL! (골 취소)',
        bannerSubtext: reason,
      };
    });
  },

  requestSubstitution: (outRuntimeId, inPlayer) => {
    set((s) => {
      if (s.userSubsUsed >= 5) return {};
      return {
        pendingSubstitution: {
          outRuntimeId,
          inPlayer,
          requestId: Date.now(),
        },
        userSubsUsed: s.userSubsUsed + 1,
        usedBenchPlayerIds: [...s.usedBenchPlayerIds, inPlayer.id],
      };
    });
  },

  clearPendingSubstitution: () => set({ pendingSubstitution: null }),

  addCardEvent: (card) =>
    set((s) => ({
      cards: [...s.cards, card],
      stats: {
        ...s.stats,
        homeYellowCards:
          card.team === 'home' && card.card === 'yellow'
            ? s.stats.homeYellowCards + 1
            : s.stats.homeYellowCards,
        awayYellowCards:
          card.team === 'away' && card.card === 'yellow'
            ? s.stats.awayYellowCards + 1
            : s.stats.awayYellowCards,
        homeRedCards:
          card.team === 'home' && card.card === 'red'
            ? s.stats.homeRedCards + 1
            : s.stats.homeRedCards,
        awayRedCards:
          card.team === 'away' && card.card === 'red'
            ? s.stats.awayRedCards + 1
            : s.stats.awayRedCards,
      },
    })),

  setSetPiece: (setPiece, setPieceTeam, setPieceSpot) =>
    set({ setPiece, setPieceTeam, setPieceSpot }),

  advanceHalf: () =>
    set((s) => ({
      half: 2,
      elapsedSec: 0,
      matchPhase: 'set-piece',
      setPiece: 'kickoff',
      setPieceTeam: 'away',
      setPieceSpot: [0, 0],
      bannerText: 'SECOND HALF KICK OFF',
      bannerSubtext:
        (s.matchConfig.userTeam ?? 'home') === 'away' && s.matchConfig.mode !== 'referee'
          ? '후반전 킥오프! 동료에게 첫 패스(S / W / Space)를 연결하세요!'
          : '후반전 킥오프 준비 중...',
    })),

  finishMatch: () => {
    const s = get();
    if (s.matchPhase === 'fulltime') return;
    set({ matchPhase: 'fulltime', bannerText: 'FULL TIME', bannerSubtext: '경기 종료' });
    // Reward FC Online BP coins & update persistent FC 27 Lifetime Profile Stats after every completed match!
    const userSide = s.matchConfig.userTeam ?? 'home';
    const myG = userSide === 'home' ? s.homeScore : s.awayScore;
    const oppG = userSide === 'home' ? s.awayScore : s.homeScore;
    const won = myG > oppG;
    const drew = myG === oppG;
    const bpBonus = won ? 35000 : drew ? 25000 : 18000;
    const nextCoins = (s.fcCoins ?? 0) + bpBonus;
    const prevP = s.profileStats ?? defaultProfileStats();
    const nextStreak = won ? prevP.winStreak + 1 : 0;
    const nextProfile: ProfileLifetimeStats = {
      matchesPlayed: prevP.matchesPlayed + 1,
      wins: prevP.wins + (won ? 1 : 0),
      draws: prevP.draws + (drew ? 1 : 0),
      losses: prevP.losses + (!won && !drew ? 1 : 0),
      goalsScored: prevP.goalsScored + myG,
      trophies: prevP.trophies,
      winStreak: nextStreak,
      bestWinStreak: Math.max(prevP.bestWinStreak, nextStreak),
    };
    saveJSON(FC_COINS_KEY, nextCoins);
    saveJSON(PROFILE_STATS_KEY, nextProfile);

    // Record persistent Club Head-to-Head (H2H) Rivalry History!
    const hId = s.matchConfig.homeClubId;
    const aId = s.matchConfig.awayClubId;
    const [clubA, clubB, gA, gB] =
      hId <= aId ? [hId, aId, s.homeScore, s.awayScore] : [aId, hId, s.awayScore, s.homeScore];
    const h2hKey = `${clubA}__${clubB}`;
    const prevRec = s.h2hRecords[h2hKey] ?? { winsA: 0, draws: 0, winsB: 0, lastScore: '' };
    const nextH2h: Record<string, HeadToHeadRecord> = {
      ...s.h2hRecords,
      [h2hKey]: {
        winsA: prevRec.winsA + (gA > gB ? 1 : 0),
        draws: prevRec.draws + (gA === gB ? 1 : 0),
        winsB: prevRec.winsB + (gB > gA ? 1 : 0),
        lastScore: `${s.homeScore}-${s.awayScore}`,
      },
    };
    saveJSON(H2H_KEY, nextH2h);
    set({ fcCoins: nextCoins, profileStats: nextProfile, h2hRecords: nextH2h });
    if (won) get().advanceDailyMission('win-match', 1);

    // Sync career progression automatically if playing career modes
    if (s.matchConfig.mode === 'player-career' && s.playerCareer) {
      const rating = s.snapshot.playerCareerRating ?? 6.8;
      const myGoals = s.goals.filter(
        (g) => g.team === 'home' && g.scorerNumber === s.playerCareer!.player.number
      ).length;
      const myAssists = Math.min(2, Math.max(0, s.homeScore - myGoals));
      s.recordPlayerCareerMatch(myGoals, myAssists, rating);
    } else if (s.matchConfig.mode === 'manager-career' && s.managerCareer) {
      const isUserHome = s.matchConfig.homeClubId === s.managerCareer.clubId;
      s.completeManagerRound(s.homeScore, s.awayScore, isUserHome, s.matchConfig.isCupMatch);
    } else if (s.matchConfig.mode === 'champions-league' || s.matchConfig.mode === 'world-cup') {
      s.advanceTournamentAfterMatch(s.matchConfig.mode, s.homeScore, s.awayScore);
    } else if (s.matchConfig.mode === 'online-pvp') {
      const myG = (s.matchConfig.userTeam ?? 'home') === 'home' ? s.homeScore : s.awayScore;
      const oppG = (s.matchConfig.userTeam ?? 'home') === 'home' ? s.awayScore : s.homeScore;
      get().recordOnlineResult(myG, oppG);
    }
  },

  updateClock: (elapsedSec) => set({ elapsedSec }),
  updateStats: (updater) => set((s) => ({ stats: updater(s.stats) })),
  updateSnapshot: (snapshot) => set({ snapshot }),
  setReplayState: (replayActive, replayProgress) => set({ replayActive, replayProgress }),
  requestSkipReplay: () => set((s) => ({ skipReplayRequest: s.skipReplayRequest + 1 })),

  // Referee Mode
  setActiveIncident: (activeIncident) => set({ activeIncident }),
  resolveRefereeAction: (action) => {
    const s = get();
    const inc = s.activeIncident;
    if (!inc || inc.resolved) {
      // Unnecessary whistle when no incident
      if (action !== 'advantage') {
        set((st) => ({
          refereeScore: {
            ...st.refereeScore,
            wrongCalls: st.refereeScore.wrongCalls + 1,
            lastFeedback: '반칙 상황이 아닙니다! 불필요한 판정 (-1)',
            lastFeedbackType: 'bad',
          },
        }));
      }
      return;
    }

    const exact = inc.expectedAction === action;
    const acceptable =
      (inc.expectedAction === 'yellow' && action === 'warning') ||
      (inc.expectedAction === 'warning' && action === 'advantage') ||
      (inc.expectedAction === 'red' && action === 'yellow');

    let feedback = '';
    let fType: 'good' | 'warn' | 'bad' = 'good';
    if (exact) {
      feedback = `정확한 판정! (${action.toUpperCase()}) +100%`;
      fType = 'good';
    } else if (acceptable) {
      feedback = `무난한 판정 (권장: ${inc.expectedAction.toUpperCase()})`;
      fType = 'warn';
    } else {
      feedback = `오심! 권장 판정은 ${inc.expectedAction.toUpperCase()} 였습니다.`;
      fType = 'bad';
    }

    // Apply card event if yellow or red (Red Card gets a heavy deliberate dramatic pause!)
    if (action === 'yellow' || action === 'red') {
      if (action === 'red') {
        footballAudio.playWhistle('long');
        set({ redCardDrama: { active: true, playerName: inc.offenderName } });
        window.setTimeout(() => {
          footballAudio.playCardStinger(true);
        }, 700);
        window.setTimeout(() => {
          set({ redCardDrama: null });
        }, 1650);
      } else {
        footballAudio.playCardStinger(false);
      }
      const minute = Math.min(
        90,
        Math.floor((s.elapsedSec / s.matchConfig.halfDurationSec) * 45) + (s.half === 2 ? 45 : 0)
      );
      s.addCardEvent({
        playerId: inc.offenderId,
        playerName: inc.offenderName,
        team: inc.offenderTeam,
        card: action,
        minute: Math.max(1, minute),
      });
    } else if (action === 'penalty' || action === 'offside') {
      footballAudio.playWhistle('long');
    }

    const protestDelta = exact ? -8 : acceptable ? 10 : 24;
    if (!exact && !acceptable) {
      footballAudio.playCrowdBoo();
    }

    set((st) => ({
      activeIncident: null,
      varReview: null,
      refereeScore: {
        ...st.refereeScore,
        totalIncidents: st.refereeScore.totalIncidents + 1,
        correctCalls: st.refereeScore.correctCalls + (exact ? 1 : acceptable ? 0.5 : 0),
        wrongCalls: st.refereeScore.wrongCalls + (!exact && !acceptable ? 1 : 0),
        protestLevel: Math.max(0, Math.min(100, (st.refereeScore.protestLevel ?? 8) + protestDelta)),
        lastFeedback: feedback,
        lastFeedbackType: fType,
      },
    }));
  },

  recordRefereeMissed: (inc) => {
    set((st) => ({
      activeIncident: null,
      refereeScore: {
        ...st.refereeScore,
        totalIncidents: st.refereeScore.totalIncidents + 1,
        missedCalls:
          inc.expectedAction === 'advantage'
            ? st.refereeScore.missedCalls
            : st.refereeScore.missedCalls + 1,
        correctCalls:
          inc.expectedAction === 'advantage'
            ? st.refereeScore.correctCalls + 1
            : st.refereeScore.correctCalls,
        lastFeedback:
          inc.expectedAction === 'advantage'
            ? '정상 플레이 유지! 좋은 판단입니다.'
            : `판정 놓침: ${inc.description}`,
        lastFeedbackType: inc.expectedAction === 'advantage' ? 'good' : 'warn',
      },
    }));
  },

  sampleRefereePositioning: (good) =>
    set((st) => ({
      refereeScore: {
        ...st.refereeScore,
        positioningSamples: st.refereeScore.positioningSamples + 1,
        goodPositioningSamples: st.refereeScore.goodPositioningSamples + (good ? 1 : 0),
      },
    })),

  startVarReview: () => {
    const s = get();
    const inc = s.activeIncident;
    if (!inc || inc.resolved) return;
    footballAudio.playWhistle('short');
    set({
      varReview: {
        active: true,
        incidentType: inc.type,
        description: inc.description,
        recommendation: inc.expectedAction,
        startedAt: Date.now(),
      },
    });
  },

  clearVarReview: () => set({ varReview: null }),

  // Player Career
  createPlayerCareer: (
    name,
    position,
    foot,
    heightCm,
    skinTone,
    hairColor,
    clubId,
    traits = ['torpedo', 'acrobatic'],
    signatureCelebration = 'siu',
    growthCurve = 'standard'
  ) => {
    const club = getClubById(clubId);
    const baseStats: PlayerData['stats'] =
      position === 'ST'
        ? { pac: 75, sho: 76, pas: 66, dri: 72, def: 42, phy: 70 }
        : position === 'LW' || position === 'RW'
        ? { pac: 79, sho: 70, pas: 70, dri: 77, def: 44, phy: 63 }
        : position === 'CAM'
        ? { pac: 72, sho: 72, pas: 76, dri: 76, def: 48, phy: 64 }
        : position === 'CM'
        ? { pac: 70, sho: 68, pas: 75, dri: 72, def: 66, phy: 70 }
        : { pac: 68, sho: 48, pas: 64, dri: 60, def: 77, phy: 78 };

    const player: PlayerData = {
      id: 'custom-career-player',
      name: name.trim() || '김에이스',
      fakeName: name.trim() || '김에이스',
      number: 99,
      position,
      foot,
      heightCm,
      age: 19,
      overall: 71,
      stats: baseStats,
      marketValue: 4.5,
      wage: 12,
      skinTone,
      hairColor,
      traits,
      signatureCelebration,
    };

    const save: PlayerCareerSave = {
      player,
      clubId: club.id,
      leagueId: club.leagueId,
      season: 1,
      week: 1,
      xp: 0,
      matchesPlayed: 0,
      goals: 0,
      assists: 0,
      avgRating: 6.5,
      trainingPoints: 3,
      offers: [],
      formerClubIds: [],
      condition: 88,
      coachTrust: 58,
      clubMatches: 0,
      isClubCaptain: false,
      jerseySalesRank: 12,
      personalWealth: 85, // €85K starting savings
      trainerLevel: 0,
      agentTier: 'local',
      injuryWeeks: 0,
      injuryPart: null,
      comebackCautionMatches: 0,
      wasJustInjured: false,
      growthCurve,
      nationalCallupPending: false,
      nationalCaps: 0,
      activeMission: createNextMission(position, 1),
      retired: false,
      mediaFeed: [
        `[입단 소식] ${club.name}, 신예 ${player.name}과 프로 계약 체결! (라커룸 구석 자리 배정)`,
        `[주전 경쟁] 감독 인터뷰: "벤치부터 시작하지만 훈련과 미션을 해내면 주전 기회를 주겠다."`,
      ],
    };
    saveJSON(PLAYER_CAREER_KEY, save);
    set({ playerCareer: save, screen: 'player-career-hub' });
  },

  applyPlayerTraining: (statKey, gain, intensity = 'standard') => {
    const pc = get().playerCareer;
    if (!pc || pc.trainingPoints <= 0 || (pc.injuryWeeks ?? 0) > 0) return;
    const trainerBoost = (pc.trainerLevel ?? 0) >= 2 ? 2 : (pc.trainerLevel ?? 0) === 1 ? 1 : 0;
    const curve = pc.growthCurve ?? 'standard';
    const curveBoost =
      curve === 'early-bloomer' && pc.player.age <= 22
        ? 1
        : curve === 'late-bloomer' && pc.player.age >= 24
        ? 1
        : 0;
    const bonusGain =
      (intensity === 'intense' ? gain + 1 : intensity === 'light' ? Math.max(1, gain - 1) : gain) +
      trainerBoost +
      curveBoost;
    const condDelta =
      intensity === 'intense'
        ? -12 + (pc.trainerLevel ?? 0) * 2
        : intensity === 'light'
        ? 8
        : -3 + Math.min(2, pc.trainerLevel ?? 0);
    const trustDelta = intensity === 'intense' ? 4 : intensity === 'light' ? 1 : 2;
    const newCondition = Math.max(30, Math.min(100, (pc.condition ?? 85) + condDelta));
    const newTrust = Math.max(10, Math.min(100, (pc.coachTrust ?? 58) + trustDelta));

    // Risk of body-part injury (Hamstring / Ankle / Shoulder) - higher for Injury-Prone trait!
    const isGlassBody = (pc.player.traits ?? []).includes('injury-prone');
    const injuryProb = isGlassBody ? 0.52 : 0.32;
    const gotInjured = intensity === 'intense' && newCondition < 52 && Math.random() < injuryProb;
    const injuryParts: InjuryPartId[] = ['hamstring', 'ankle', 'shoulder'];
    const pickedPart: InjuryPartId | null = gotInjured
      ? injuryParts[Math.floor(Math.random() * injuryParts.length)]
      : null;
    const partNames: Record<InjuryPartId, string> = {
      hamstring: '햄스트링 근육 파열 (복귀 시 스프린트 주의)',
      ankle: '발목 인대 염좌 (복귀 시 급방향 전환 주의)',
      shoulder: '어깨 탈구 (복귀 시 몸싸움 경합 주의)',
    };
    const injuryWeeks = gotInjured ? (pickedPart === 'hamstring' ? 3 : 2) : 0;

    const newStats = {
      ...pc.player.stats,
      [statKey]: Math.min(99, pc.player.stats[statKey] + bonusGain),
    };
    const vals = Object.values(newStats);
    const newOvr = Math.min(
      99,
      Math.max(pc.player.overall, Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) + 3)
    );
    const intensityLabel = intensity === 'intense' ? '고강도 지옥 훈련' : intensity === 'light' ? '회복/컨디션 훈련' : '표준 훈련';
    const note = gotInjured && pickedPart
      ? `🚑 [부상 속보] ${pc.player.name}, 무리한 훈련 중 ${partNames[pickedPart]}! (${injuryWeeks}주 재활 필요)`
      : `[훈련 리포트] ${intensityLabel} 완료 (${statKey.toUpperCase()} +${bonusGain}${curveBoost > 0 ? ' · 성장곡선 보너스!' : ''}, 컨디션 ${newCondition}%)`;

    const updated: PlayerCareerSave = {
      ...pc,
      trainingPoints: pc.trainingPoints - 1,
      xp: pc.xp + bonusGain * 40,
      condition: newCondition,
      coachTrust: newTrust,
      injuryWeeks,
      injuryPart: pickedPart,
      mediaFeed: [note, ...(pc.mediaFeed ?? [])].slice(0, 10),
      player: {
        ...pc.player,
        stats: newStats,
        overall: newOvr,
        marketValue: Number((pc.player.marketValue + bonusGain * 0.8).toFixed(1)),
      },
    };
    saveJSON(PLAYER_CAREER_KEY, updated);
    set({ playerCareer: updated });
  },

  performPlayerRehab: (successRate) => {
    const pc = get().playerCareer;
    if (!pc) return;
    const curInj = pc.injuryWeeks ?? 0;
    const healWeeks = successRate >= 0.66 ? 2 : 1;
    const nextInj = Math.max(0, curInj - healWeeks);
    const nextCond = Math.min(100, (pc.condition ?? 60) + (successRate >= 0.66 ? 24 : 14));
    const recovered = curInj > 0 && nextInj === 0;
    const note = recovered
      ? `💚 [복귀 임박] ${pc.player.name}, 재활 훈련 완벽 소화! 다음 경기 복귀전 출전 가능!`
      : `🏥 [재활 일지] 재활 집중 훈련 완료 (남은 회복 기간: ${nextInj}주 · 컨디션 ${nextCond}%)`;
    const updated: PlayerCareerSave = {
      ...pc,
      week: pc.week + 1,
      injuryWeeks: nextInj,
      wasJustInjured: recovered ? true : pc.wasJustInjured,
      comebackCautionMatches: recovered ? 2 : pc.comebackCautionMatches,
      condition: nextCond,
      mediaFeed: [note, ...(pc.mediaFeed ?? [])].slice(0, 10),
    };
    saveJSON(PLAYER_CAREER_KEY, updated);
    set({ playerCareer: updated });
  },

  buyPlayerAsset: (kind) => {
    const pc = get().playerCareer;
    if (!pc) return false;
    const wealth = pc.personalWealth ?? 85;
    if (kind === 'trainer') {
      const curLv = pc.trainerLevel ?? 0;
      const cost = (curLv + 1) * 120;
      if (curLv >= 3 || wealth < cost) return false;
      const updated: PlayerCareerSave = {
        ...pc,
        personalWealth: wealth - cost,
        trainerLevel: curLv + 1,
        mediaFeed: [
          `🏋️ [자산 투자] 개인 전담 트레이너 Lv.${curLv + 1} 고용 완료! (훈련 스탯 성장 보너스 영구 적용)`,
          ...(pc.mediaFeed ?? []),
        ].slice(0, 10),
      };
      saveJSON(PLAYER_CAREER_KEY, updated);
      set({ playerCareer: updated });
      return true;
    }
    if (kind === 'agent-europe' || kind === 'agent-super') {
      const cost = kind === 'agent-super' ? 450 : 200;
      if (wealth < cost) return false;
      const nextTier = kind === 'agent-super' ? 'super' : 'europe';
      const newOffers = generateTransferOffers(pc.player, pc.clubId, pc.week, nextTier);
      const updated: PlayerCareerSave = {
        ...pc,
        personalWealth: wealth - cost,
        agentTier: nextTier,
        offers: newOffers,
        mediaFeed: [
          `💼 [에이전트 계약] ${nextTier === 'super' ? '월드클래스 슈퍼 에이전트' : '유럽 전문 에이전트'} 선임! 빅클럽 이적 오퍼 도착!`,
          ...(pc.mediaFeed ?? []),
        ].slice(0, 10),
      };
      saveJSON(PLAYER_CAREER_KEY, updated);
      set({ playerCareer: updated });
      return true;
    }
    if (kind === 'recovery') {
      const cost = 60;
      if (wealth < cost) return false;
      const updated: PlayerCareerSave = {
        ...pc,
        personalWealth: wealth - cost,
        condition: 100,
        injuryWeeks: Math.max(0, (pc.injuryWeeks ?? 0) - 1),
        mediaFeed: [
          `✨ [프라이빗 케어] 첨단 회복 센터 이용 완료! 컨디션 100% 최상 회복!`,
          ...(pc.mediaFeed ?? []),
        ].slice(0, 10),
      };
      saveJSON(PLAYER_CAREER_KEY, updated);
      set({ playerCareer: updated });
      return true;
    }
    return false;
  },

  completeNationalCallup: () => {
    const pc = get().playerCareer;
    if (!pc) return;
    const updated: PlayerCareerSave = {
      ...pc,
      nationalCallupPending: false,
      nationalCaps: (pc.nationalCaps ?? 0) + 1,
      personalWealth: (pc.personalWealth ?? 85) + 90,
      mediaFeed: [
        `🇰🇷 [A매치 데뷔/출전] ${pc.player.name}, 대한민국 국가대표팀에 합류해 태극마크를 달고 그라운드를 누볐습니다!`,
        ...(pc.mediaFeed ?? []),
      ].slice(0, 10),
    };
    saveJSON(PLAYER_CAREER_KEY, updated);
    set({ playerCareer: updated });
  },

  retirePlayerLegend: () => {
    const pc = get().playerCareer;
    if (!pc) return;
    const updated: PlayerCareerSave = {
      ...pc,
      retired: true,
      mediaFeed: [
        `🏆 [레전드 은퇴] "${pc.player.name}, 가드 오브 아너와 6만 관중의 기립박수 속에 전설로 남다!"`,
        ...(pc.mediaFeed ?? []),
      ].slice(0, 10),
    };
    saveJSON(PLAYER_CAREER_KEY, updated);
    set({ playerCareer: updated });
  },

  recordPlayerCareerMatch: (goals, assists, rating) => {
    const pc = get().playerCareer;
    if (!pc) return;
    const n = pc.matchesPlayed + 1;
    const newClubMatches = (pc.clubMatches ?? pc.matchesPlayed) + 1;
    const newAvg = Number(((pc.avgRating * pc.matchesPlayed + rating) / n).toFixed(2));
    const earnedXp = Math.round(rating * 25 + goals * 40 + assists * 25);
    const newWeek = pc.week + 1;
    const bonusGrowth = rating >= 7.5 ? 1 : 0;
    const stats = { ...pc.player.stats };
    if (bonusGrowth > 0) {
      stats.pac = Math.min(99, stats.pac + 1);
      stats.sho = Math.min(99, stats.sho + (goals > 0 ? 1 : 0));
      stats.pas = Math.min(99, stats.pas + 1);
      stats.dri = Math.min(99, stats.dri + 1);
    }
    const newOvr = Math.min(99, pc.player.overall + (earnedXp >= 220 ? 1 : 0));
    const offers =
      newWeek % 2 === 0 || rating >= 7.8
        ? generateTransferOffers({ ...pc.player, overall: newOvr }, pc.clubId, newWeek, pc.agentTier ?? 'local')
        : pc.offers;

    // Evaluate Manager Tactical Mission!
    const mission = pc.activeMission;
    let missionBonusTrust = 0;
    let missionBonusCash = 0;
    const newHeadlines: string[] = [];

    if (mission) {
      const success =
        (mission.targetType === 'goal' && goals >= mission.targetVal) ||
        (mission.targetType === 'rating' && rating >= mission.targetVal) ||
        (mission.targetType === 'assist' && (assists >= mission.targetVal || goals >= 1));
      if (success) {
        missionBonusTrust = mission.rewardTrust;
        missionBonusCash = mission.rewardCash;
        newHeadlines.push(
          `✅ [감독 미션 완수] "${mission.title}" 완벽 수행! (감독 신뢰도 +${mission.rewardTrust}, 보너스 +€${mission.rewardCash}K)`
        );
      } else {
        missionBonusTrust = -4;
        newHeadlines.push(`📋 [전술 피드백] 감독: "${mission.title}" 임무가 조금 아쉬웠다. 다음엔 꼭 해내자.`);
      }
    }

    // Comeback from Injury Story Headline!
    if (pc.wasJustInjured && goals > 0) {
      newHeadlines.unshift(
        `🔥 [감동의 복귀포!] "${pc.player.name}, 부상을 털어낸 화려한 복귀전 득점! 팬들 눈물의 기립박수!"`
      );
    }

    const newCondition = Math.max(42, Math.min(100, (pc.condition ?? 85) - 9 + (rating >= 7.5 ? 5 : 0)));
    const trustChange = (rating >= 8.0 ? 8 : rating >= 7.0 ? 4 : rating < 6.2 ? -6 : 1) + missionBonusTrust;
    const newTrust = Math.max(15, Math.min(100, (pc.coachTrust ?? 58) + trustChange));
    const becameCaptain = !pc.isClubCaptain && (newClubMatches >= 6 || newTrust >= 90);
    const isClubCaptain = Boolean(pc.isClubCaptain || becameCaptain);
    if (becameCaptain) {
      newHeadlines.unshift(`©️ [구단 주장 임명!] ${pc.player.name}, 헌신과 리더십을 인정받아 공식 주장 완장 계승!`);
    }

    // Jersey sales rank climbs from #12 -> #1 with goals & stardom
    const jerseySalesRank = Math.max(
      1,
      Math.min(12, 12 - Math.floor((pc.goals + goals) * 1.4 + (newTrust - 50) / 10))
    );

    // National Team A-Match Callup check!
    const callup =
      !pc.nationalCallupPending && (newWeek % 3 === 0 || rating >= 7.6) && (newAvg >= 6.8 || newOvr >= 73);
    if (callup) {
      newHeadlines.unshift(
        `🇰🇷 [국가대표 차출!] 대한축구협회 공식 소집 명단에 ${pc.player.name} 발탁!! A매치 출격을 준비하세요!`
      );
    }

    if (goals >= 2) {
      newHeadlines.push(`[언론 극찬] "${pc.player.name} 멀티골(${goals}골) 원맨쇼! 유니폼 판매량 팀 내 ${jerseySalesRank}위 급상승!"`);
    } else if (rating >= 7.6) {
      newHeadlines.push(`[현지 평점 ${rating}] "${pc.player.name}, 완벽한 경기 지배력으로 라커룸 핵심 등극"`);
    } else if (rating < 6.3) {
      newHeadlines.push(`[주전 경쟁 위기] 현지 매체 "${pc.player.name} 다소 부진… 벤치 강등 가능성 제기"`);
    }
    if (offers.length > 0 && (rating >= 7.5 || newWeek % 2 === 0)) {
      newHeadlines.push(`[이적 루머] ${offers[0].fromClubName} 스카우트, ${pc.player.name} 영입 타진 중!`);
    }

    const wageEarned = pc.player.wage + missionBonusCash;
    const updated: PlayerCareerSave = {
      ...pc,
      week: newWeek,
      season: newWeek > 38 ? pc.season + 1 : pc.season,
      matchesPlayed: n,
      clubMatches: newClubMatches,
      isClubCaptain,
      jerseySalesRank,
      personalWealth: (pc.personalWealth ?? 85) + wageEarned,
      goals: pc.goals + goals,
      assists: pc.assists + assists,
      avgRating: newAvg,
      xp: pc.xp + earnedXp,
      trainingPoints: Math.min(5, pc.trainingPoints + 2),
      offers,
      condition: newCondition,
      coachTrust: newTrust,
      wasJustInjured: false,
      comebackCautionMatches: Math.max(0, (pc.comebackCautionMatches ?? 0) - 1),
      injuryPart: (pc.comebackCautionMatches ?? 0) <= 1 ? null : pc.injuryPart,
      nationalCallupPending: Boolean(pc.nationalCallupPending || callup),
      activeMission: createNextMission(pc.player.position, newWeek),
      mediaFeed: [...newHeadlines, ...(pc.mediaFeed ?? [])].slice(0, 10),
      player: {
        ...pc.player,
        overall: newOvr,
        stats,
        marketValue: Number((pc.player.marketValue + (rating >= 7.2 ? 1.2 : 0.3)).toFixed(1)),
      },
    };
    saveJSON(PLAYER_CAREER_KEY, updated);
    set({ playerCareer: updated });
  },

  acceptTransferOffer: (offerId) => {
    const pc = get().playerCareer;
    if (!pc) return;
    const offer = pc.offers.find((o) => o.id === offerId);
    if (!offer) return;
    const updated: PlayerCareerSave = {
      ...pc,
      clubId: offer.fromClubId,
      leagueId: offer.leagueId,
      formerClubIds: Array.from(new Set([...(pc.formerClubIds ?? []), pc.clubId])),
      player: { ...pc.player, wage: offer.wage },
      offers: [],
      mediaFeed: [
        `[오피셜 이적] ${pc.player.name}, ${offer.fromClubName} 입단 확정! (친정팀 상대 시 노 세리머니 적용)`,
        ...(pc.mediaFeed ?? []),
      ].slice(0, 8),
    };
    saveJSON(PLAYER_CAREER_KEY, updated);
    set({ playerCareer: updated });
  },

  setPlayerSignatureCelebration: (celeb) => {
    const pc = get().playerCareer;
    if (!pc) return;
    const updated: PlayerCareerSave = {
      ...pc,
      player: { ...pc.player, signatureCelebration: celeb },
    };
    saveJSON(PLAYER_CAREER_KEY, updated);
    set({ playerCareer: updated });
  },

  rejectTransferOffer: (offerId) => {
    const pc = get().playerCareer;
    if (!pc) return;
    const updated: PlayerCareerSave = {
      ...pc,
      offers: pc.offers.filter((o) => o.id !== offerId),
    };
    saveJSON(PLAYER_CAREER_KEY, updated);
    set({ playerCareer: updated });
  },

  resetPlayerCareer: () => {
    localStorage.removeItem(PLAYER_CAREER_KEY);
    set({ playerCareer: null, screen: 'player-career-create' });
  },

  // Manager Career
  createManagerCareer: (clubId) => {
    const club = getClubById(clubId);
    const league = LEAGUE_MAP[club.leagueId];
    const table: LeagueTableRow[] = league.clubs.map((c) => ({
      clubId: c.id,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      pts: 0,
    }));
    const fixtures = generateLeagueFixtures(club.leagueId);
    const rosterCopy = club.roster.map((p) => ({ ...p, stats: { ...p.stats } }));

    const save: ManagerCareerSave = {
      clubId: club.id,
      leagueId: club.leagueId,
      season: 1,
      currentRound: 1,
      budget: club.budget,
      formation: club.defaultFormation,
      tactic: 2,
      startingIds: rosterCopy.slice(0, 11).map((p) => p.id),
      customRoster: rosterCopy,
      table,
      fixtures,
      cupStage: 'Round of 16',
      youthAcademy: createInitialYouth(),
      transferHistory: [`${club.name} 감독 부임 (이적 예산 €${club.budget}M)`],
      boardTrust: 75,
      teamMorale: 78,
      losingStreak: 0,
      unhappyPlayer: null,
      ultimatum: null,
      pressTone: 'tactical',
      youthDebutantIds: [],
      sacked: false,
      mediaFeed: [
        `[취임 기자회견] "${club.name}을 반드시 리그 정상으로 이끌겠습니다."`,
        `[현지 팬 반응] 새 감독 체제에 기대감 고조 · 전술 변화 주목`,
      ],
      transferRumors: [
        `[이적 루머] 유럽 빅클럽들, 이번 이적시장 대형 공격수 영입전 예고`,
        `[스카우트 보고] 유스 아카데미에서 차세대 유망주들이 빠르게 성장 중`,
      ],
    };
    saveJSON(MANAGER_CAREER_KEY, save);
    set({ managerCareer: save, screen: 'manager-career-hub' });
  },

  setManagerFormation: (formation) => {
    const mc = get().managerCareer;
    if (!mc) return;
    const updated = { ...mc, formation };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  setManagerTactic: (tactic) => {
    const mc = get().managerCareer;
    if (!mc) return;
    const updated = { ...mc, tactic };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  setManagerRole: (role, playerId) => {
    const mc = get().managerCareer;
    if (!mc) return;
    const updated: ManagerCareerSave = {
      ...mc,
      roles: { ...(mc.roles ?? {}), [role]: playerId },
    };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  autoPickBestManagerXI: () => {
    const mc = get().managerCareer;
    if (!mc) return;
    const pool = [...mc.customRoster].sort((a, b) => b.overall - a.overall);
    const chosen: string[] = [];
    const used = new Set<string>();
    const gk = pool.find((p) => p.position === 'GK');
    if (gk) {
      chosen.push(gk.id);
      used.add(gk.id);
    }
    const desiredOrder: Position[] =
      mc.formation === '4-4-2'
        ? ['LB', 'CB', 'CB', 'RB', 'LW', 'CM', 'CM', 'RW', 'ST', 'ST']
        : mc.formation === '4-3-3'
        ? ['LB', 'CB', 'CB', 'RB', 'CDM', 'CM', 'CM', 'LW', 'RW', 'ST']
        : ['LB', 'CB', 'CB', 'RB', 'CDM', 'CDM', 'LW', 'CAM', 'RW', 'ST'];
    for (const pos of desiredOrder) {
      const exact = pool.find((p) => !used.has(p.id) && p.position === pos);
      const fallback = pool.find((p) => !used.has(p.id) && p.position !== 'GK');
      const picked = exact ?? fallback;
      if (picked) {
        chosen.push(picked.id);
        used.add(picked.id);
      }
    }
    const updated: ManagerCareerSave = { ...mc, startingIds: chosen.slice(0, 11) };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  swapManagerPlayers: (idA, idB) => {
    const mc = get().managerCareer;
    if (!mc || idA === idB) return;
    const starters = [...mc.startingIds];
    const idxA = starters.indexOf(idA);
    const idxB = starters.indexOf(idB);
    if (idxA !== -1 && idxB !== -1) {
      [starters[idxA], starters[idxB]] = [starters[idxB], starters[idxA]];
    } else if (idxA !== -1) {
      starters[idxA] = idB;
    } else if (idxB !== -1) {
      starters[idxB] = idA;
    }
    const updated = { ...mc, startingIds: starters };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  buyPlayerInManager: (player, fromClubName, fee) => {
    const mc = get().managerCareer;
    if (!mc || mc.budget < fee) return false;
    if (mc.customRoster.some((p) => p.id === player.id)) return false;
    const signed: PlayerData = { ...player, id: `signed-${Date.now()}-${player.id}` };
    const updated: ManagerCareerSave = {
      ...mc,
      budget: Number((mc.budget - fee).toFixed(1)),
      customRoster: [...mc.customRoster, signed],
      transferHistory: [
        `영입: ${player.name} (${fromClubName} → €${fee}M)`,
        ...mc.transferHistory,
      ],
    };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
    return true;
  },

  sellPlayerInManager: (playerId) => {
    const mc = get().managerCareer;
    if (!mc || mc.customRoster.length <= 12) return;
    const target = mc.customRoster.find((p) => p.id === playerId);
    if (!target) return;
    const remaining = mc.customRoster.filter((p) => p.id !== playerId);
    let starters = mc.startingIds.filter((id) => id !== playerId);
    if (starters.length < 11) {
      const replacement = remaining.find((p) => !starters.includes(p.id));
      if (replacement) starters.push(replacement.id);
    }
    const fee = Number((target.marketValue * 0.95).toFixed(1));
    const updated: ManagerCareerSave = {
      ...mc,
      budget: Number((mc.budget + fee).toFixed(1)),
      customRoster: remaining,
      startingIds: starters,
      transferHistory: [`방출: ${target.name} (+€${fee}M)`, ...mc.transferHistory],
    };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  promoteYouthPlayer: (youthId) => {
    const mc = get().managerCareer;
    if (!mc) return;
    const prospect = mc.youthAcademy.find((y) => y.id === youthId);
    if (!prospect) return;
    const newPlayer: PlayerData = {
      id: `acad-${Date.now()}`,
      name: prospect.name,
      fakeName: prospect.fakeName,
      number: 30 + Math.floor(Math.random() * 50),
      position: prospect.position,
      foot: 'R',
      heightCm: 179,
      age: prospect.age,
      overall: prospect.overall,
      stats: prospect.stats,
      marketValue: 2.5,
      wage: 4,
      skinTone: '#f5d0b5',
      hairColor: '#1a1410',
    };
    const updated: ManagerCareerSave = {
      ...mc,
      customRoster: [...mc.customRoster, newPlayer],
      youthAcademy: mc.youthAcademy.filter((y) => y.id !== youthId),
      youthDebutantIds: [...(mc.youthDebutantIds ?? []), newPlayer.id],
      transferHistory: [`🌟 유스 1군 콜업: ${prospect.name} (16~18세, POT ${prospect.potential})`, ...mc.transferHistory],
      mediaFeed: [
        `🌟 [유스 데뷔 예고] ${prospect.age}세 초특급 유망주 ${prospect.name}, 1군 콜업! 팬들 데뷔전 기대감 폭발!`,
        ...(mc.mediaFeed ?? []),
      ].slice(0, 10),
    };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  scoutWonderkidInManager: () => {
    const mc = get().managerCareer;
    if (!mc) return;
    const names = [
      ['강태양', '차민성', 'ST'],
      ['서지훈', '한유진', 'CAM'],
      ['정우빈', '류하늘', 'LW'],
      ['오준혁', '권시온', 'CM'],
    ] as const;
    const pick = names[Math.floor(Math.random() * names.length)];
    const ovr = 69 + Math.floor(Math.random() * 5);
    const pot = 92 + Math.floor(Math.random() * 5);
    const kid: YouthProspect = {
      id: `wonderkid-${Date.now()}`,
      name: pick[0],
      fakeName: pick[1],
      position: pick[2] as Position,
      age: 16,
      overall: ovr,
      potential: pot,
      scoutNote: '동네 대회에서 혼자 5골을 폭격한 천재 16세 원더키드!',
      stats: {
        pac: ovr + 8,
        sho: ovr + 6,
        pas: ovr + 4,
        dri: ovr + 9,
        def: 46,
        phy: 64,
      },
    };
    const updated: ManagerCareerSave = {
      ...mc,
      youthAcademy: [kid, ...mc.youthAcademy],
      mediaFeed: [
        `🔭 [스카우트 긴급 보고] "동네 대회에서 엄청난 16세 원더키드 ${kid.name}(POT ${kid.potential})을 발굴했습니다!"`,
        ...(mc.mediaFeed ?? []),
      ].slice(0, 10),
    };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  resolveUnhappyPlayer: (choice) => {
    const mc = get().managerCareer;
    if (!mc || !mc.unhappyPlayer) return;
    const name = mc.unhappyPlayer.playerName;
    const moraleDelta = choice === 'promise' ? 12 : choice === 'team-first' ? 5 : -4;
    const msg =
      choice === 'promise'
        ? `🤝 [면담 성공] ${name}에게 선발 출전 기회를 약속했습니다! (팀 사기 +12)`
        : choice === 'team-first'
        ? `🗣️ [라커룸 통솔] ${name}이 팀 우선 철학을 수긍했습니다. (팀 사기 +5)`
        : `💼 [이적 허용] ${name}의 이적 요청을 받아들였습니다. (라커룸 긴장 완화)`;
    const updated: ManagerCareerSave = {
      ...mc,
      unhappyPlayer: null,
      teamMorale: Math.max(20, Math.min(100, (mc.teamMorale ?? 75) + moraleDelta)),
      mediaFeed: [msg, ...(mc.mediaFeed ?? [])].slice(0, 10),
    };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  setManagerPressTone: (tone) => {
    const mc = get().managerCareer;
    if (!mc) return;
    const quote =
      tone === 'aggressive'
        ? '🔥 [사전 인터뷰 설전] "상대 감독의 도발? 경기장에서 실력으로 입을 다물게 해주겠다!"'
        : tone === 'humble'
        ? '🤝 [사전 인터뷰] "강팀이지만 우리도 철저히 준비했다. 존중 속에서 멋진 경기를 펼치겠다."'
        : '🧠 [사전 인터뷰] "이미 상대 전술의 약점을 완벽히 분석해 두었다."';
    const updated: ManagerCareerSave = {
      ...mc,
      pressTone: tone,
      teamMorale: Math.min(100, (mc.teamMorale ?? 75) + (tone === 'aggressive' ? 4 : 2)),
      mediaFeed: [quote, ...(mc.mediaFeed ?? [])].slice(0, 10),
    };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  completeManagerRound: (userHomeScore, userAwayScore, isUserHome, isCup = false) => {
    const mc = get().managerCareer;
    if (!mc) return;

    if (isCup) {
      const userGoals = isUserHome ? userHomeScore : userAwayScore;
      const oppGoals = isUserHome ? userAwayScore : userHomeScore;
      const won = userGoals >= oppGoals;
      const nextStageMap: Record<ManagerCareerSave['cupStage'], ManagerCareerSave['cupStage']> = {
        'Round of 16': 'Quarter-Final',
        'Quarter-Final': 'Semi-Final',
        'Semi-Final': 'Final',
        Final: 'Champion',
        Champion: 'Champion',
        Eliminated: 'Eliminated',
      };
      const newStage = won ? nextStageMap[mc.cupStage] : 'Eliminated';
      const updated: ManagerCareerSave = {
        ...mc,
        cupStage: newStage,
        budget: won ? Number((mc.budget + 5).toFixed(1)) : mc.budget,
        transferHistory: [
          `컵 대회 (${mc.cupStage}): ${won ? '승리 진출! (+€5M)' : '탈락'}`,
          ...mc.transferHistory,
        ],
      };
      saveJSON(MANAGER_CAREER_KEY, updated);
      let ceremony: TrophyCeremonyData | null = null;
      if (won && mc.cupStage === 'Final') {
        const oppId = isUserHome ? get().matchConfig.awayClubId : get().matchConfig.homeClubId;
        const oppClub = getClubById(oppId);
        ceremony = {
          tournamentKind: 'cup',
          title: 'DOMESTIC FA CUP',
          subtitle: '감독 커리어 컵 대회 우승',
          clubId: mc.clubId,
          finalScoreText: `${userGoals} - ${oppGoals}`,
          opponentName: getClubName(oppClub, get().useRealNames),
        };
      }
      set({ managerCareer: updated, ...(ceremony ? { trophyCeremony: ceremony } : {}) });
      return;
    }

    const round = mc.currentRound;
    const tableMap = new Map<string, LeagueTableRow>(
      mc.table.map((r) => [r.clubId, { ...r }])
    );

    const applyResult = (hId: string, aId: string, hs: number, as: number) => {
      const h = tableMap.get(hId);
      const a = tableMap.get(aId);
      if (!h || !a) return;
      h.played += 1;
      a.played += 1;
      h.gf += hs;
      h.ga += as;
      a.gf += as;
      a.ga += hs;
      if (hs > as) {
        h.won += 1;
        h.pts += 3;
        a.lost += 1;
      } else if (hs < as) {
        a.won += 1;
        a.pts += 3;
        h.lost += 1;
      } else {
        h.drawn += 1;
        a.drawn += 1;
        h.pts += 1;
        a.pts += 1;
      }
    };

    const fixtures = mc.fixtures.map((f) => {
      if (f.round !== round || f.played) return f;
      if (f.homeClubId === mc.clubId || f.awayClubId === mc.clubId) {
        applyResult(f.homeClubId, f.awayClubId, userHomeScore, userAwayScore);
        return { ...f, played: true, homeScore: userHomeScore, awayScore: userAwayScore };
      }
      // Sim other AI fixtures based on club ratings
      const hc = getClubById(f.homeClubId);
      const ac = getClubById(f.awayClubId);
      const diff = (hc.rating - ac.rating) / 14;
      const hs = Math.max(0, Math.round(Math.random() * 2.4 + Math.max(0, diff)));
      const as = Math.max(0, Math.round(Math.random() * 2.1 + Math.max(0, -diff)));
      applyResult(f.homeClubId, f.awayClubId, hs, as);
      return { ...f, played: true, homeScore: hs, awayScore: as };
    });

    const sortedTable = Array.from(tableMap.values()).sort(
      (a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf
    );

    const maxRound = Math.max(...fixtures.map((f) => f.round));
    const nextRound = round + 1;
    const myG = isUserHome ? userHomeScore : userAwayScore;
    const oppG = isUserHome ? userAwayScore : userHomeScore;
    const ptsEarned = myG > oppG ? 3 : myG === oppG ? 1 : 0;
    const myClub = getClubById(mc.clubId);
    const trustDelta = myG > oppG ? 5 : myG < oppG ? -8 : 1;
    const newBoardTrust = Math.max(15, Math.min(100, (mc.boardTrust ?? 75) + trustDelta));
    const newLosingStreak = myG < oppG ? (mc.losingStreak ?? 0) + 1 : 0;
    const newMorale = Math.max(
      20,
      Math.min(100, (mc.teamMorale ?? 78) + (myG > oppG ? 7 : myG < oppG ? -10 : 1))
    );

    const extraHeadlines: string[] = [];

    // Check Youth Debutant first match celebration!
    const debutants = mc.youthDebutantIds ?? [];
    let remainingDebutants = [...debutants];
    if (debutants.length > 0) {
      const playingDebutant = mc.customRoster.find(
        (p) => debutants.includes(p.id) && mc.startingIds.includes(p.id)
      );
      if (playingDebutant) {
        remainingDebutants = debutants.filter((id) => id !== playingDebutant.id);
        extraHeadlines.push(
          myG > 0
            ? `🌟 [유스 데뷔 대성공!] 16세 원더키드 ${playingDebutant.name}, 꿈의 1군 데뷔전서 눈부신 활약!`
            : `🌱 [유스 1군 데뷔] 유망주 ${playingDebutant.name}, 성인 무대 첫 발을 내딛다!`
        );
      }
    }

    // Board Sack Ultimatum System ("다음 3경기 승점 6점 미달 시 경질!")
    let nextUltimatum = mc.ultimatum ? { ...mc.ultimatum } : null;
    let sacked = Boolean(mc.sacked);
    if (nextUltimatum) {
      nextUltimatum.matchesLeft -= 1;
      nextUltimatum.pointsEarned += ptsEarned;
      if (nextUltimatum.pointsEarned >= nextUltimatum.pointsNeeded) {
        extraHeadlines.unshift(
          `✅ [경질 위기 탈출!] 구단주 최후통첩 미션(${nextUltimatum.pointsNeeded}점) 극적 달성! 감독 신임 회복!`
        );
        nextUltimatum = null;
      } else if (nextUltimatum.matchesLeft <= 0) {
        sacked = true;
        extraHeadlines.unshift(
          `🚨 [경질 통보] 보드진 최후통첩 미달성(${nextUltimatum.pointsEarned}/${nextUltimatum.pointsNeeded}점)... 긴급 해임 논의!`
        );
        nextUltimatum = null;
      }
    } else if (newBoardTrust < 55 || newLosingStreak >= 2) {
      nextUltimatum = { matchesLeft: 3, pointsNeeded: 6, pointsEarned: 0 };
      extraHeadlines.unshift(
        `🚨 [구단주 긴급 최후통첩!] "다음 3경기에서 승점 6점을 따지 못하면 즉각 경질하겠다!"`
      );
    }

    // Bench Veteran Unhappy Request if bench players sit unused
    let nextUnhappy = mc.unhappyPlayer ?? null;
    if (!nextUnhappy && round % 2 === 0) {
      const benchVet = mc.customRoster.find(
        (p) => !mc.startingIds.includes(p.id) && p.age >= 26
      );
      if (benchVet) {
        nextUnhappy = {
          playerId: benchVet.id,
          playerName: benchVet.name,
          reason: '"감독님, 최근 벤치에만 앉아 있습니다. 저도 팀에 기여할 자격이 있습니다!"',
        };
      }
    }

    const pressLine =
      myG > oppG && oppG === 0
        ? `[언론 극찬] ${myClub.name}, R${round} 완벽한 ${myG}-${oppG} 클린시트 승리! 감독 전술 대성공`
        : myG > oppG
        ? `[경기 리포트] ${myClub.name}, R${round} ${myG}-${oppG} 값진 승점 3점 확보!`
        : myG === oppG
        ? `[현지 반응] ${myClub.name}, R${round} ${myG}-${oppG} 무승부… "결정력 보완 필요"`
        : `[보드진 압박] ${myClub.name}, R${round} ${myG}-${oppG} 패배… 팬들 전술 수정 요구`;

    const rumorPool = [
      `[이적시장 속보] ${ALL_CLUBS[Math.floor(Math.random() * ALL_CLUBS.length)].name}, 핵심 미드필더 매각 검토설`,
      `[스카우트 리포트] 타 리그 특급 윙어, ${myClub.name} 이적에 긍정적 반응`,
      `[에이전트 루머] 이번 라운드 활약으로 ${myClub.name} 선수단 시장가치 상승세`,
      `[언론 분석] ${myClub.name}의 압박 전술, 리그 상위권 판도 흔들다`,
    ];
    const rumorLine = rumorPool[round % rumorPool.length];

    const updated: ManagerCareerSave = {
      ...mc,
      currentRound: nextRound <= maxRound ? nextRound : maxRound,
      table: sortedTable,
      fixtures,
      budget: Number((mc.budget + 1.5).toFixed(1)),
      boardTrust: newBoardTrust,
      teamMorale: newMorale,
      losingStreak: newLosingStreak,
      unhappyPlayer: nextUnhappy,
      ultimatum: nextUltimatum,
      youthDebutantIds: remainingDebutants,
      sacked,
      mediaFeed: [...extraHeadlines, pressLine, ...(mc.mediaFeed ?? [])].slice(0, 10),
      transferRumors: [rumorLine, ...(mc.transferRumors ?? [])].slice(0, 6),
    };
    saveJSON(MANAGER_CAREER_KEY, updated);
    set({ managerCareer: updated });
  },

  simManagerNextMatch: () => {
    const mc = get().managerCareer;
    if (!mc) return;
    const match = mc.fixtures.find(
      (f) =>
        f.round === mc.currentRound &&
        !f.played &&
        (f.homeClubId === mc.clubId || f.awayClubId === mc.clubId)
    );
    if (!match) return;
    const isHome = match.homeClubId === mc.clubId;
    const opp = getClubById(isHome ? match.awayClubId : match.homeClubId);
    const myOvr =
      mc.customRoster
        .filter((p) => mc.startingIds.includes(p.id))
        .reduce((acc, p) => acc + p.overall, 0) / Math.max(1, mc.startingIds.length);
    const diff = (myOvr - opp.rating) / 10;
    const myGoals = Math.max(0, Math.round(Math.random() * 2.5 + Math.max(0, diff)));
    const oppGoals = Math.max(0, Math.round(Math.random() * 2.1 + Math.max(0, -diff)));
    get().completeManagerRound(
      isHome ? myGoals : oppGoals,
      isHome ? oppGoals : myGoals,
      isHome,
      false
    );
  },

  resetManagerCareer: () => {
    localStorage.removeItem(MANAGER_CAREER_KEY);
    set({ managerCareer: null, screen: 'manager-career-select' });
  },

  // Tournament & Trophy Ceremony Actions
  startTournament: (kind, userClubId, difficulty) => {
    const save = buildTournamentSave(kind, userClubId, difficulty);
    if (kind === 'champions-league') {
      saveJSON(UCL_SAVE_KEY, save);
      set({ championsLeague: save });
    } else {
      saveJSON(WC_SAVE_KEY, save);
      set({ worldCup: save });
    }
  },

  advanceTournamentAfterMatch: (kind, homeScore, awayScore) => {
    const state = get();
    const save = kind === 'champions-league' ? state.championsLeague : state.worldCup;
    if (!save) return;
    if (save.stage === 'champion' || save.stage === 'eliminated') return;

    const currentStage = save.stage;
    const list = save[currentStage].map((m) => ({ ...m }));

    let userWon = false;
    let finalOppId = '';
    let finalScoreText = `${homeScore} - ${awayScore}`;

    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m.played) continue;
      const isUserMatch = m.homeClubId === save.userClubId || m.awayClubId === save.userClubId;
      if (isUserMatch) {
        const userIsHome = m.homeClubId === save.userClubId;
        const userG = userIsHome ? homeScore : awayScore;
        const oppG = userIsHome ? awayScore : homeScore;
        finalOppId = userIsHome ? m.awayClubId : m.homeClubId;
        let winnerId: string;
        if (userG > oppG) {
          winnerId = save.userClubId;
        } else if (oppG > userG) {
          winnerId = finalOppId;
        } else {
          // Draw in knockout -> penalty shootout tiebreaker (slight edge to user on equal/more shots)
          const userShots = userIsHome ? state.stats.homeShots : state.stats.awayShots;
          const oppShots = userIsHome ? state.stats.awayShots : state.stats.homeShots;
          const winProb = userShots >= oppShots ? 0.65 : 0.45;
          winnerId = Math.random() < winProb ? save.userClubId : finalOppId;
          finalScoreText = `${homeScore} - ${awayScore} (PK)`;
        }
        m.played = true;
        m.homeScore = homeScore;
        m.awayScore = awayScore;
        m.winnerId = winnerId;
        userWon = winnerId === save.userClubId;
      } else if (m.homeClubId && m.awayClubId) {
        const res = simKnockoutMatch(m.homeClubId, m.awayClubId);
        m.played = true;
        m.homeScore = res.homeScore;
        m.awayScore = res.awayScore;
        m.winnerId = res.winnerId;
      }
    }

    const updated: TournamentSave = {
      ...save,
      [currentStage]: list,
    };

    // Populate next round bracket matchups
    const winners = list.map((m) => m.winnerId || m.homeClubId);
    if (currentStage === 'round16') {
      updated.quarter = [0, 1, 2, 3].map((i) => ({
        id: `qf-${i}`,
        homeClubId: winners[i * 2],
        awayClubId: winners[i * 2 + 1],
        played: false,
      }));
      updated.stage = userWon ? 'quarter' : 'eliminated';
    } else if (currentStage === 'quarter') {
      updated.semi = [0, 1].map((i) => ({
        id: `sf-${i}`,
        homeClubId: winners[i * 2],
        awayClubId: winners[i * 2 + 1],
        played: false,
      }));
      updated.stage = userWon ? 'semi' : 'eliminated';
    } else if (currentStage === 'semi') {
      updated.final = [
        {
          id: 'fin-0',
          homeClubId: winners[0],
          awayClubId: winners[1],
          played: false,
        },
      ];
      updated.stage = userWon ? 'final' : 'eliminated';
    } else if (currentStage === 'final') {
      updated.stage = userWon ? 'champion' : 'eliminated';
    }

    let ceremony: TrophyCeremonyData | null = null;
    if (currentStage === 'final' && userWon) {
      const oppClub = getClubById(finalOppId || list[0].awayClubId);
      ceremony = {
        tournamentKind: kind,
        title: kind === 'world-cup' ? 'FIFA WORLD CUP 2026' : 'UEFA CHAMPIONS LEAGUE',
        subtitle: kind === 'world-cup' ? 'FIFA 월드컵 영광의 우승' : '유럽 챔피언스리그 빅이어 우승',
        clubId: save.userClubId,
        finalScoreText,
        opponentName: getClubName(oppClub, state.useRealNames),
      };
      // Award +100,000 BP Championship Bonus & increment lifetime Trophies!
      const champCoins = (state.fcCoins ?? 0) + 100000;
      const prevProf = state.profileStats ?? defaultProfileStats();
      const champProf: ProfileLifetimeStats = { ...prevProf, trophies: prevProf.trophies + 1 };
      saveJSON(FC_COINS_KEY, champCoins);
      saveJSON(PROFILE_STATS_KEY, champProf);
      set({ fcCoins: champCoins, profileStats: champProf });
    }

    if (kind === 'champions-league') {
      saveJSON(UCL_SAVE_KEY, updated);
      set({ championsLeague: updated, ...(ceremony ? { trophyCeremony: ceremony } : {}) });
    } else {
      saveJSON(WC_SAVE_KEY, updated);
      set({ worldCup: updated, ...(ceremony ? { trophyCeremony: ceremony } : {}) });
    }
  },

  simTournamentRound: (kind) => {
    const state = get();
    const save = kind === 'champions-league' ? state.championsLeague : state.worldCup;
    if (!save || save.stage === 'champion' || save.stage === 'eliminated') return;
    const match = save[save.stage].find(
      (m) => !m.played && (m.homeClubId === save.userClubId || m.awayClubId === save.userClubId)
    );
    if (!match) return;
    const res = simKnockoutMatch(match.homeClubId, match.awayClubId);
    state.advanceTournamentAfterMatch(kind, res.homeScore, res.awayScore);
  },

  openTrophyCeremony: (data) => {
    set({ trophyCeremony: data, screen: 'trophy-cinematic' });
  },

  resetTournament: (kind) => {
    if (kind === 'champions-league') {
      localStorage.removeItem(UCL_SAVE_KEY);
      set({ championsLeague: null });
    } else {
      localStorage.removeItem(WC_SAVE_KEY);
      set({ worldCup: null });
    }
  },

  // Custom Club & Saved Highlight Clip Actions
  saveCustomClub: (club) => {
    registerCustomClub(club);
    saveJSON(CUSTOM_CLUB_KEY, club);
    set({ customClub: club });
  },

  requestSaveHighlight: () => set((s) => ({ saveHighlightRequest: s.saveHighlightRequest + 1 })),

  addHighlightClip: (clip) => {
    set((s) => {
      const next = [clip, ...s.savedHighlights].slice(0, 8);
      saveJSON(HIGHLIGHTS_KEY, next);
      return { savedHighlights: next };
    });
  },

  addMatchHighlight: (clip) => {
    set((s) => ({
      matchHighlights: [...s.matchHighlights, clip].slice(-14),
    }));
  },

  openHighlightInTheater: (clipId) => {
    set({ activeHighlightId: clipId, screen: 'highlights-gallery' });
  },

  deleteHighlightClip: (clipId) => {
    set((s) => {
      const next = s.savedHighlights.filter((c) => c.id !== clipId);
      saveJSON(HIGHLIGHTS_KEY, next);
      return { savedHighlights: next };
    });
  },

  triggerRedCardDrama: (playerName) => {
    set({ redCardDrama: { active: true, playerName } });
    window.setTimeout(() => set({ redCardDrama: null }), 1600);
  },

  enhanceManagerPlayer: (playerId) => {
    const mc = get().managerCareer;
    if (!mc) return { ok: false, success: false, newLevel: 1, message: '감독 커리어가 없습니다.' };
    const target = mc.customRoster.find((p) => p.id === playerId);
    if (!target) return { ok: false, success: false, newLevel: 1, message: '선수를 찾을 수 없습니다.' };
    const curLv = mc.playerEnhancements?.[playerId] ?? 1;
    if (curLv >= 8) {
      return { ok: false, success: false, newLevel: 8, message: '이미 최고 강화 등급(+8 금카)입니다!' };
    }
    const cost = 400_000 * curLv;
    if (mc.budget < cost) {
      return {
        ok: false,
        success: false,
        newLevel: curLv,
        message: `예산이 부족합니다! (필요: €${(cost / 1_000_000).toFixed(1)}M)`,
      };
    }
    const probs = [0, 0.92, 0.82, 0.7, 0.56, 0.42, 0.3, 0.2];
    const success = Math.random() < (probs[curLv] ?? 0.25);
    const nextLv = success ? curLv + 1 : Math.max(1, curLv - 1);
    const statDelta = success ? 2 : nextLv < curLv ? -1 : 0;

    const updatedRoster = mc.customRoster.map((p) => {
      if (p.id !== playerId) return p;
      const clampS = (v: number) => Math.max(50, Math.min(99, v + statDelta));
      return {
        ...p,
        overall: clampS(p.overall),
        stats: {
          pac: clampS(p.stats.pac),
          sho: clampS(p.stats.sho),
          pas: clampS(p.stats.pas),
          dri: clampS(p.stats.dri),
          def: clampS(p.stats.def),
          phy: clampS(p.stats.phy),
        },
      };
    });

    const nextMc: ManagerCareerSave = {
      ...mc,
      budget: mc.budget - cost,
      customRoster: updatedRoster,
      playerEnhancements: { ...(mc.playerEnhancements ?? {}), [playerId]: nextLv },
    };
    saveJSON(MANAGER_CAREER_KEY, nextMc);
    set({ managerCareer: nextMc });

    if (success) {
      footballAudio.playUpgradeSuccess();
      return {
        ok: true,
        success: true,
        newLevel: nextLv,
        message: `🎉 강화 대성공!! +${nextLv} 달성! 전 능력치 +2 상승!`,
      };
    }
    footballAudio.playUpgradeFail();
    return {
      ok: true,
      success: false,
      newLevel: nextLv,
      message: `💥 강화 실패... +${nextLv} 등급으로 조정되었습니다.`,
    };
  },

  addFcCoins: (delta) => {
    const next = Math.max(0, get().fcCoins + delta);
    saveJSON(FC_COINS_KEY, next);
    set({ fcCoins: next });
  },

  addVaultCard: (card) => {
    const next = [card, ...get().fcVaultCards].slice(0, 60);
    saveJSON(FC_VAULT_KEY, next);
    set({ fcVaultCards: next });
  },

  enhanceVaultCard: (uid) => {
    const s = get();
    const card = s.fcVaultCards.find((c) => c.uid === uid);
    if (!card) return { ok: false, success: false, newLevel: 1, message: '카드를 찾을 수 없습니다.' };
    if (card.enhanceLevel >= 8) {
      return { ok: false, success: false, newLevel: 8, message: '이미 +8 금카 최고 등급입니다!' };
    }
    const cost = 15000 * card.enhanceLevel;
    if (s.fcCoins < cost) {
      return {
        ok: false,
        success: false,
        newLevel: card.enhanceLevel,
        message: `BP가 부족합니다! (필요: ${cost.toLocaleString()} BP)`,
      };
    }
    const probs = [0, 0.9, 0.8, 0.68, 0.54, 0.4, 0.28, 0.18];
    const success = Math.random() < (probs[card.enhanceLevel] ?? 0.2);
    const nextLv = success ? card.enhanceLevel + 1 : Math.max(1, card.enhanceLevel - 1);
    const nextVault = s.fcVaultCards.map((c) =>
      c.uid === uid ? { ...c, enhanceLevel: nextLv } : c
    );
    const nextCoins = s.fcCoins - cost;
    saveJSON(FC_COINS_KEY, nextCoins);
    saveJSON(FC_VAULT_KEY, nextVault);
    set({ fcCoins: nextCoins, fcVaultCards: nextVault });

    if (success) {
      footballAudio.playUpgradeSuccess();
      return { ok: true, success: true, newLevel: nextLv, message: `🎉 강화 성공!! +${nextLv} 달성!` };
    }
    footballAudio.playUpgradeFail();
    return { ok: true, success: false, newLevel: nextLv, message: `💥 강화 실패... +${nextLv}로 하락` };
  },

  sellVaultCard: (uid, valueBp) => {
    const s = get();
    const nextVault = s.fcVaultCards.filter((c) => c.uid !== uid);
    const nextCoins = s.fcCoins + valueBp;
    saveJSON(FC_COINS_KEY, nextCoins);
    saveJSON(FC_VAULT_KEY, nextVault);
    set({ fcCoins: nextCoins, fcVaultCards: nextVault });
  },

  advanceDailyMission: (id, delta = 1) => {
    const next = get().dailyMissions.map((m) =>
      m.id === id ? { ...m, progress: Math.min(m.target, m.progress + delta) } : m
    );
    saveJSON(DAILY_MISSIONS_KEY, next);
    set({ dailyMissions: next });
  },

  claimDailyMission: (id) => {
    const s = get();
    const target = s.dailyMissions.find((m) => m.id === id);
    if (!target || target.claimed || target.progress < target.target) return;
    const nextMissions = s.dailyMissions.map((m) => (m.id === id ? { ...m, claimed: true } : m));
    const nextCoins = s.fcCoins + target.rewardBp;
    saveJSON(DAILY_MISSIONS_KEY, nextMissions);
    saveJSON(FC_COINS_KEY, nextCoins);
    footballAudio.playUpgradeSuccess();
    set({ dailyMissions: nextMissions, fcCoins: nextCoins });
  },

  refreshDailyMissions: () => {
    const fresh = createDefaultMissions();
    saveJSON(DAILY_MISSIONS_KEY, fresh);
    set({ dailyMissions: fresh });
  },
}));

registerCloudBundleProvider(() => {
  const s = useGameStore.getState();
  return {
    [PLAYER_CAREER_KEY]: s.playerCareer,
    [MANAGER_CAREER_KEY]: s.managerCareer,
    [UCL_SAVE_KEY]: s.championsLeague,
    [WC_SAVE_KEY]: s.worldCup,
    [CUSTOM_CLUB_KEY]: s.customClub,
    [HIGHLIGHTS_KEY]: s.savedHighlights,
    [FC_COINS_KEY]: s.fcCoins,
    [FC_VAULT_KEY]: s.fcVaultCards,
    [PROFILE_STATS_KEY]: s.profileStats,
    [DAILY_MISSIONS_KEY]: s.dailyMissions,
    [H2H_KEY]: s.h2hRecords,
    [ONLINE_RECORD_KEY]: s.onlineRecord,
  };
});

