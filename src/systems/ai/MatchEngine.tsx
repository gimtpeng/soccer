import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RapierRigidBody } from '@react-three/rapier';
import { useGameStore } from '../../store/gameStore';
import { getClubById, getPlayerName } from '../../data/leagues';
import { getDerbyMatch } from '../../data/rivalries';
import {
  resetStadiumFx,
  stadiumFx,
  triggerGoalLedTakeover,
  triggerGoalNetBillow,
  triggerManagerReaction,
  triggerPostVibration,
  triggerTimedFinishRing,
  triggerTurfBurst,
  triggerVanishingSpray,
} from '../stadiumFx';
import {
  AnimationState,
  BallTrailKind,
  CelebrationId,
  ClubData,
  KickActionType,
  PlayerData,
  RefereeIncident,
  ReplayFrame,
  RuntimePlayer,
  SetPieceType,
  SkillMoveId,
  TacticId,
} from '../../types/game';
import {
  getPlayerTraits,
  getSignatureCelebration,
  hasTrait,
  isFormerClubOpponent,
} from '../traits/playerTraits';
import {
  BALL_RADIUS,
  BallSpinState,
  computeKickSolution,
  computeMagnusForce,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  HALF_LENGTH,
  HALF_WIDTH,
  PENALTY_SPOT_DIST,
} from '../physics/ballPhysics';
import { DIFFICULTY_PROFILES, FORMATIONS, getDynamicAnchor, TACTICS } from './formations';
import {
  computeOffsideLines,
  evaluateBallBounds,
  isInsidePenaltyBox,
  isPlayerOffside,
} from '../rules/matchRules';
import { footballAudio } from '../audio/soundEffects';
import { broadcastCommentary } from '../audio/commentaryEngine';
import { HumanoidPlayer, HumanoidRenderState } from '../../components/entities/HumanoidPlayer';
import { SoccerBall } from '../../components/entities/SoccerBall';
import { CameraFocusData, MatchCamera } from '../../components/camera/MatchCamera';
import {
  encodeAnimIdx,
  GuestInputPacket,
  HostStateSnapshot,
  multiplayerClient,
  onlineRuntime,
  sampleInterpolatedHostState,
} from '../network/multiplayerClient';
import { gamepadBridge } from '../input/gamepadBridge';

function pickLineup(club: ClubData, customStarting?: PlayerData[]): PlayerData[] {
  if (customStarting && customStarting.length === 11) return customStarting;
  return club.roster.slice(0, 11);
}

function createInitialRuntimePlayers(
  homeClub: ClubData,
  awayClub: ClubData,
  homeLineup: PlayerData[],
  awayLineup: PlayerData[],
  homeFormation: keyof typeof FORMATIONS,
  awayFormation: keyof typeof FORMATIONS
): RuntimePlayer[] {
  const hSlots = FORMATIONS[homeFormation];
  const aSlots = FORMATIONS[awayFormation];
  const list: RuntimePlayer[] = [];

  for (let i = 0; i < 11; i++) {
    const p = homeLineup[i] ?? homeClub.roster[i % homeClub.roster.length];
    const slot = hSlots[i];
    const x = Math.min(-1.5, slot.x * 0.85);
    const z = slot.z * 0.85;
    list.push({
      id: `home-${i}-${p.id}`,
      data: p,
      traits: getPlayerTraits(p),
      team: 'home',
      slotIndex: i,
      rolePos: slot.role,
      x: i === 10 ? -0.8 : x,
      y: 0,
      z: i === 10 ? 0 : z,
      vx: 0,
      vz: 0,
      rotY: Math.PI / 2,
      stamina: 100,
      anim: 'idle',
      animTimer: 0,
      slideTimer: 0,
      skillTimer: 0,
      stunTimer: 0,
      yellowCards: 0,
      sentOff: false,
      isMakingRun: false,
      runTimer: 0,
      matchRating: 6.5,
      goals: 0,
      assists: 0,
      dirtLevel: 0,
      isCaptain: false,
    });
  }

  for (let i = 0; i < 11; i++) {
    const p = awayLineup[i] ?? awayClub.roster[i % awayClub.roster.length];
    const slot = aSlots[i];
    const x = Math.max(1.5, -slot.x * 0.85);
    const z = -slot.z * 0.85;
    list.push({
      id: `away-${i}-${p.id}`,
      data: p,
      traits: getPlayerTraits(p),
      team: 'away',
      slotIndex: i,
      rolePos: slot.role,
      x: i === 10 ? 8.5 : x,
      y: 0,
      z: i === 10 ? 0 : z,
      vx: 0,
      vz: 0,
      rotY: -Math.PI / 2,
      stamina: 100,
      anim: 'idle',
      animTimer: 0,
      slideTimer: 0,
      skillTimer: 0,
      stunTimer: 0,
      yellowCards: 0,
      sentOff: false,
      isMakingRun: false,
      runTimer: 0,
      matchRating: 6.5,
      goals: 0,
      assists: 0,
      dirtLevel: 0,
      isCaptain: false,
    });
  }

  // Designate each team's highest-OVR outfield player as Captain (wears 3D neon-gold armband!)
  (['home', 'away'] as const).forEach((tm) => {
    const cap = list
      .filter((p) => p.team === tm && p.rolePos !== 'GK')
      .sort((a, b) => b.data.overall - a.data.overall)[0];
    if (cap) cap.isCaptain = true;
  });

  return list;
}

export const MatchEngine: React.FC = () => {
  const matchConfig = useGameStore((s) => s.matchConfig);
  const matchSessionId = useGameStore((s) => s.matchSessionId);
  const playerCareer = useGameStore((s) => s.playerCareer);
  const managerCareer = useGameStore((s) => s.managerCareer);
  const useRealNames = useGameStore((s) => s.useRealNames);

  const homeClub = useMemo(() => getClubById(matchConfig.homeClubId), [matchConfig.homeClubId]);
  const awayClub = useMemo(() => getClubById(matchConfig.awayClubId), [matchConfig.awayClubId]);
  const userTeam: 'home' | 'away' = matchConfig.userTeam ?? 'home';

  const { homeLineup, awayLineup } = useMemo(() => {
    let hLineup = pickLineup(homeClub);
    let aLineup = pickLineup(awayClub);
    if (matchConfig.customHomeStartingIds && matchConfig.customHomeStartingIds.length === 11) {
      const map = new Map(homeClub.roster.map((p) => [p.id, p]));
      const customH = matchConfig.customHomeStartingIds
        .map((id) => map.get(id))
        .filter((p): p is PlayerData => Boolean(p));
      if (customH.length === 11) hLineup = customH;
    }
    if (matchConfig.customAwayStartingIds && matchConfig.customAwayStartingIds.length === 11) {
      const map = new Map(awayClub.roster.map((p) => [p.id, p]));
      const customA = matchConfig.customAwayStartingIds
        .map((id) => map.get(id))
        .filter((p): p is PlayerData => Boolean(p));
      if (customA.length === 11) aLineup = customA;
    }
    if (matchConfig.mode === 'manager-career' && managerCareer) {
      const map = new Map(managerCareer.customRoster.map((p) => [p.id, p]));
      const picked = managerCareer.startingIds
        .map((id) => map.get(id))
        .filter((p): p is PlayerData => Boolean(p));
      if (picked.length === 11) {
        if (managerCareer.clubId === homeClub.id) hLineup = picked;
        else if (managerCareer.clubId === awayClub.id) aLineup = picked;
      }
    } else if (matchConfig.mode === 'player-career' && playerCareer) {
      hLineup = [...hLineup];
      const slotMap: Record<string, number> = {
        ST: 10,
        LW: 8,
        RW: 9,
        CAM: 7,
        CM: 6,
        CDM: 5,
        CB: 2,
        LB: 1,
        RB: 4,
      };
      const targetSlot = slotMap[playerCareer.player.position] ?? 10;
      hLineup[targetSlot] = playerCareer.player;
    }
    return { homeLineup: hLineup, awayLineup: aLineup };
  }, [
    homeClub,
    awayClub,
    matchConfig.mode,
    matchConfig.customHomeStartingIds,
    matchConfig.customAwayStartingIds,
    managerCareer,
    playerCareer,
    matchSessionId,
  ]);

  const playersRef = useRef<RuntimePlayer[]>([]);
  const renderRefs = useRef<Array<React.MutableRefObject<HumanoidRenderState>>>([]);
  const refereeRenderRef = useRef<HumanoidRenderState>({
    x: 0,
    y: 0,
    z: 10,
    rotY: Math.PI,
    speed: 0,
    anim: 'idle',
    isControlled: true,
    isActiveCarrier: false,
    sentOff: false,
    powerCharge: 0,
    powerAction: 'none',
    hasYellow: false,
  });

  useMemo(() => {
    const initial = createInitialRuntimePlayers(
      homeClub,
      awayClub,
      homeLineup,
      awayLineup,
      matchConfig.homeFormation,
      matchConfig.awayFormation
    );
    playersRef.current = initial;
    renderRefs.current = initial.map((p) => ({
      current: {
        x: p.x,
        y: 0,
        z: p.z,
        rotY: p.rotY,
        speed: 0,
        anim: 'idle',
        isControlled: false,
        isActiveCarrier: false,
        sentOff: false,
        powerCharge: 0,
        powerAction: 'none',
        hasYellow: false,
      },
    }));
  }, [
    matchSessionId,
    homeClub,
    awayClub,
    homeLineup,
    awayLineup,
    matchConfig.homeFormation,
    matchConfig.awayFormation,
  ]);

  const ballBodyRef = useRef<RapierRigidBody | null>(null);
  const ballSpinRef = useRef<BallSpinState>({ curveY: 0, dipY: 0, knuckleWobble: 0, wobblePhase: 0 });
  const hitstopTimerRef = useRef(0);
  const inputBufferRef = useRef<{
    key: 's' | 'w' | 'a' | 'd';
    holdingQ: boolean;
    holdingZ: boolean;
    holdingC: boolean;
    holdingX: boolean;
    timer: number;
  } | null>(null);
  const counterAttackRef = useRef<{ team: 'home' | 'away'; timer: number } | null>(null);
  const shieldingCarrierIdRef = useRef<string | null>(null);
  const lastShotTelemetryRef = useRef<{
    speedKmh: number;
    xG: number;
    timed: 'green' | 'yellow' | 'red' | 'none';
    shooterName: string;
    team: 'home' | 'away';
    timer: number;
  } | null>(null);
  const powerTrailRef = useRef<{ timer: number; kind: BallTrailKind }>({ timer: 0, kind: 'none' });
  const selfFlickTimerRef = useRef(0);
  const lastScorerIdRef = useRef<string | null>(null);
  const replayModeRef = useRef(false);
  const prevBallPosRef = useRef<[number, number, number]>([0, BALL_RADIUS, 0]);
  const replayBallPosRef = useRef<[number, number, number]>([0, BALL_RADIUS, 0]);
  const replayBufferRef = useRef<ReplayFrame[]>([]);
  const activeReplayFramesRef = useRef<ReplayFrame[]>([]);
  const replayRecordAccumRef = useRef(0);
  const replayPlaybackTimerRef = useRef(0);
  const pendingSaveReplayRef = useRef<{
    timer: number;
    saveTime: number;
    gkTeam: 'home' | 'away';
    gkName: string;
  } | null>(null);
  const goalNetTrapRef = useRef<{
    side: 1 | -1;
    postRecordTimer: number;
  } | null>(null);
  const saveReplayCooldownRef = useRef(0);
  const saveResumeStateRef = useRef<{
    resumeMode: 'playing' | 'set-piece';
    ballPos: [number, number, number];
    ballVel: [number, number, number];
    ballSpin: BallSpinState;
    carrierId: string | null;
    players: Array<{
      x: number;
      y: number;
      z: number;
      vx: number;
      vz: number;
      rotY: number;
      anim: AnimationState;
    }>;
    setPiece?: {
      type: SetPieceType;
      restartTeam: 'home' | 'away';
      spot: [number, number];
    };
  } | null>(null);
  const offsideReplayDataRef = useRef<{
    frame: ReplayFrame;
    defX: number;
    defZ: number;
    attX: number;
    attZ: number;
    offsideCm: number;
    playerName: string;
    team: 'home' | 'away';
    spot: [number, number];
  } | null>(null);
  const varOffsideDisallowedSnapRef = useRef<{
    frame: ReplayFrame;
    defX: number;
    defZ: number;
    attX: number;
    attZ: number;
    offsideCm: number;
    playerName: string;
    team: 'home' | 'away';
    spot: [number, number];
  } | null>(null);
  const celebTimerRef = useRef(0);
  const celebStageRef = useRef<'roam' | 'performing'>('roam');
  const celebRoamTimerRef = useRef(5.0);
  const celebHudSyncRef = useRef(0);
  const advantageRef = useRef<{
    active: boolean;
    timer: number;
    victimTeam: 'home' | 'away';
    offenderId: string;
    victimId: string;
    isSevere: boolean;
    spot: [number, number];
    pendingCard: 'none' | 'yellow';
  } | null>(null);
  const refFoulSeqRef = useRef<{
    stage: 'approach' | 'verdict';
    offenderId: string;
    offenderX: number;
    offenderZ: number;
    verdict: 'warning' | 'yellow' | 'red';
    verdictTimer: number;
    applied: boolean;
    inBox: boolean;
    minute: number;
  } | null>(null);
  const setPieceTimerRef = useRef(0);
  const setPieceGraceTimerRef = useRef(0); // Prevents false out-of-bounds when ball enters pitch from set-piece!
  const setPieceAimRef = useRef<[number, number]>([1, 0]);
  const passChainRef = useRef<{ team: 'home' | 'away' | null; count: number }>({ team: null, count: 0 });
  const bestSprintShownRef = useRef(33.8);
  const setPieceArrowRef = useRef<THREE.Group>(null);
  const setPieceTriggerRef = useRef<'none' | 'pass' | 'lob' | 'shoot' | 'finesse' | 'power-shot' | 'chip-shot'>('none');
  const setPieceWallPlacedRef = useRef(false);
  const foulCooldownRef = useRef(0);
  const bannerClearTimerRef = useRef(1.8);
  const skillCalloutRef = useRef<{ text: string | null; timer: number }>({ text: null, timer: 0 });
  const woodworkCooldownRef = useRef(0);
  const addedTimeShownHalfRef = useRef<number>(0);
  const addedTimeMinRef = useRef<number>(0);
  const subBoardShownRef = useRef(false);
  const fourthOfficialBoardRef = useRef<{
    board: {
      kind: 'added-time' | 'sub';
      minutes?: number;
      outNumber?: number;
      outName?: string;
      inNumber?: number;
      inName?: string;
      teamName?: string;
      armbandHandover?: string;
    } | null;
    timer: number;
  }>({ board: null, timer: 0 });
  const refAppealRef = useRef<{ text: string | null; timer: number }>({ text: null, timer: 0 });
  const lastAssisterRef = useRef<{
    playerId: string;
    team: 'home' | 'away';
    name: string;
    timer: number;
  } | null>(null);
  const opponentAggressionRef = useRef(0);
  const goalVarTimerRef = useRef(0);
  const shirtOffBookedRef = useRef(false);
  const prevCelebRef = useRef<CelebrationId>('siu');
  const derbyNameRef = useRef<string | null>(null);
  const wallDefenderIdsRef = useRef<string[]>([]);
  const wallBlockWindowRef = useRef(0);
  const throwInFakeTimerRef = useRef(0);
  const timeWasteWarnedRef = useRef(false);
  const cbStrikerAnnouncedRef = useRef(false);
  const cbStrikerNameRef = useRef<string | null>(null);
  const prevSaveClipReqRef = useRef(0);
  const giantKillingTeamRef = useRef<string | null>(null);
  const guestControlledIdRef = useRef<string>('');
  const guestInputSeqRef = useRef<number>(0);
  const guestInputAccumRef = useRef<number>(0);
  const guestHudSyncAccumRef = useRef<number>(0);
  const hostStateSeqRef = useRef<number>(0);
  const hostStateAccumRef = useRef<number>(0);
  const weatherShiftCheckedRef = useRef(false);
  const gkChipHintCdRef = useRef(0);
  const lateHeartbeatCdRef = useRef(0);
  const pendingOffsideRef = useRef<{
    team: 'home' | 'away';
    playerName: string;
    spot: [number, number];
    delayTimer: number;
    offsideSnapshot?: {
      frame: ReplayFrame;
      defX: number;
      defZ: number;
      attX: number;
      attZ: number;
      offsideCm: number;
    };
  } | null>(null);
  const varWillDisallowRef = useRef(false);
  const varDisallowReasonRef = useRef('');
  const varRestartSpotRef = useRef<[number, number]>([0, 0]);
  const [, setRosterVersion] = useState(0);

  const carrierIdRef = useRef<string | null>(null);
  const lastTouchPlayerRef = useRef<RuntimePlayer | null>(null);
  const lastTouchTeamRef = useRef<'home' | 'away'>('home');
  const kickLockoutRef = useRef(0);
  const passTargetRef = useRef<{
    receiverId: string;
    team: 'home' | 'away';
    timer: number;
    isThrough: boolean;
  } | null>(null);
  const recentPassReceiveRef = useRef<{
    receiverId: string;
    isThrough: boolean;
    timer: number;
  } | null>(null);
  const lastPassInfoRef = useRef<{
    passerId: string;
    team: 'home' | 'away';
    ballXAtKick: number;
    offsidePlayerIds: Set<string>;
    active: boolean;
    passFrame?: ReplayFrame;
    defX?: number;
    defZ?: number;
    offsideAttackers?: Record<string, { x: number; z: number }>;
  } | null>(null);

  const controlledIdRef = useRef<string>('');
  const secondPressIdRef = useRef<string | null>(null);
  const gkChargeRef = useRef(false);
  const aiDecisionTimerRef = useRef(0);
  const uiSyncTimerRef = useRef(0);
  const localElapsedRef = useRef(0);
  const lastHalfRef = useRef<1 | 2>(1);
  const extraTimePlayedRef = useRef(false);
  const homePossAccumRef = useRef(0);
  const awayPossAccumRef = useRef(0);
  const refSampleTimerRef = useRef(0);
  const refIncidentCooldownRef = useRef(4.0);
  const prevSkipReplayRef = useRef(0);

  const keysRef = useRef<Set<string>>(new Set());
  const chargeStateRef = useRef<{
    active: boolean;
    action: KickActionType;
    charge: number;
  }>({ active: false, action: 'none', charge: 0 });

  const cameraFocusRef = useRef<CameraFocusData>({
    ballX: 0,
    ballY: BALL_RADIUS,
    ballZ: 0,
    ballVx: 0,
    ballVz: 0,
    targetPlayerX: 0,
    targetPlayerZ: 0,
    targetPlayerRotY: 0,
    scorerX: 0,
    scorerZ: 0,
    scoringTeam: 'home',
    replayProgress: 0,
    matchPhase: 'playing',
    cameraMode: 'tele',
    isRefereeMode: matchConfig.mode === 'referee',
    userAttackDir: userTeam === 'home' ? 1 : -1,
    shakeIntensity: 0,
  });

  useEffect(() => {
    const players = playersRef.current;
    if (matchConfig.mode === 'player-career' && playerCareer) {
      const me = players.find((p) => p.team === userTeam && p.data.id === playerCareer.player.id);
      controlledIdRef.current = me ? me.id : players[10]?.id ?? '';
    } else {
      const striker = players.find((p) => p.team === userTeam && p.slotIndex === 10);
      controlledIdRef.current = striker ? striker.id : players[10]?.id ?? '';
    }
    const awayStriker = players.find((p) => p.team === 'away' && p.slotIndex === 10);
    guestControlledIdRef.current = awayStriker ? awayStriker.id : players[21]?.id ?? '';
    cameraFocusRef.current.userAttackDir = userTeam === 'home' ? 1 : -1;
    carrierIdRef.current = null;
    replayBufferRef.current = [];
    replayModeRef.current = false;
    bannerClearTimerRef.current = 1.8;
    localElapsedRef.current = 0;
    lastHalfRef.current = 1;
    extraTimePlayedRef.current = false;
    homePossAccumRef.current = 0;
    awayPossAccumRef.current = 0;
    setPieceGraceTimerRef.current = 0;
    woodworkCooldownRef.current = 0;
    addedTimeShownHalfRef.current = 0;
    addedTimeMinRef.current = 0;
    subBoardShownRef.current = false;
    fourthOfficialBoardRef.current = { board: null, timer: 0 };
    refAppealRef.current = { text: null, timer: 0 };
    lastAssisterRef.current = null;
    opponentAggressionRef.current = 0;
    goalVarTimerRef.current = 0;
    shirtOffBookedRef.current = false;
    wallDefenderIdsRef.current = [];
    throwInFakeTimerRef.current = 0;
    timeWasteWarnedRef.current = false;
    cbStrikerAnnouncedRef.current = false;
    cbStrikerNameRef.current = null;
    giantKillingTeamRef.current = null;
    pendingOffsideRef.current = null;
    varWillDisallowRef.current = false;
    varDisallowReasonRef.current = '';
    activeReplayFramesRef.current = [];
    pendingSaveReplayRef.current = null;
    goalNetTrapRef.current = null;
    saveReplayCooldownRef.current = 0;
    saveResumeStateRef.current = null;
    offsideReplayDataRef.current = null;
    varOffsideDisallowedSnapRef.current = null;
    cameraFocusRef.current.cardCloseup = undefined;

    const derby = getDerbyMatch(homeClub.id, awayClub.id);
    derbyNameRef.current = derby ? derby.name : null;
    weatherShiftCheckedRef.current = false;
    gkChipHintCdRef.current = 0;
    resetStadiumFx(Boolean(derby), derby?.name ?? '');
    arrangeForKickoff('home');
    if (derby) {
      useGameStore
        .getState()
        .setBanner(`🔥 ${derby.name}!`, `${derby.subtitle} · 킥오프 패스(S / W / Space)로 경기 시작!`);
      bannerClearTimerRef.current = 3.2;
    }
    return () => {
      footballAudio.stopCrowdAmbience();
    };
  }, [matchSessionId, matchConfig.mode, playerCareer]);

  const setSkillCallout = (text: string) => {
    skillCalloutRef.current = { text, timer: 1.5 };
  };

  const resetBallAt = (x: number, y: number, z: number) => {
    ballSpinRef.current = { curveY: 0, dipY: 0 };
    powerTrailRef.current = { timer: 0, kind: 'none' };
    selfFlickTimerRef.current = 0;
    carrierIdRef.current = null;
    passTargetRef.current = null;
    if (ballBodyRef.current) {
      ballBodyRef.current.setTranslation({ x, y, z }, true);
      ballBodyRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      ballBodyRef.current.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    prevBallPosRef.current = [x, y, z];
  };

  const arrangeForKickoff = (kickoffTeam: 'home' | 'away') => {
    const hSlots = FORMATIONS[matchConfig.homeFormation];
    const aSlots = FORMATIONS[matchConfig.awayFormation];
    const kickDir = kickoffTeam === 'home' ? 1 : -1;
    const activeUserTeam = useGameStore.getState().matchConfig.userTeam ?? 'home';
    const isRefMode = useGameStore.getState().matchConfig.mode === 'referee';

    for (let idx = 0; idx < playersRef.current.length; idx++) {
      const p = playersRef.current[idx];
      // Sent-off (red-carded) players MUST remain off the pitch permanently (never return in 2nd half or after goals!)
      if (p.sentOff) {
        p.x = 0;
        p.z = -999;
        p.vx = 0;
        p.vz = 0;
        p.anim = 'idle';
        const rrOff = renderRefs.current[idx]?.current;
        if (rrOff) {
          rrOff.sentOff = true;
          rrOff.isControlled = false;
          rrOff.isActiveCarrier = false;
        }
        continue;
      }
      const slot = p.team === 'home' ? hSlots[p.slotIndex] : aSlots[p.slotIndex];
      const dir = p.team === 'home' ? 1 : -1;
      let x = slot.x * dir * 0.85;
      let z = slot.z * dir * 0.85;
      if (p.team === 'home') x = Math.min(-2.0, x);
      else x = Math.max(2.0, x);

      if (p.team === kickoffTeam) {
        if (p.slotIndex === 10) {
          // Kickoff striker positioned cleanly right behind center spot
          x = -0.64 * kickDir;
          z = 0;
        } else if (p.slotIndex === 7) {
          // Primary short kickoff pass target (CAM) right behind-diagonal in own half
          x = -4.8 * kickDir;
          z = 2.4;
        } else if (p.slotIndex === 6) {
          // Secondary short kickoff pass target (CM) on opposite diagonal
          x = -6.8 * kickDir;
          z = -3.2;
        }
      } else {
        // Strict FIFA Law 8: Defending team MUST remain inside own half & outside 9.15m Center Circle!
        const distCenter = Math.hypot(x, z);
        if (distCenter < 9.85) {
          const safeX = p.team === 'home' ? -Math.max(9.85, Math.abs(x)) : Math.max(9.85, Math.abs(x));
          x = safeX;
          if (p.slotIndex === 10) z = 0;
        }
      }
      p.x = x;
      p.z = z;
      p.vx = 0;
      p.vz = 0;
      p.anim = 'idle';
      p.rotY = p.team === 'home' ? Math.PI / 2 : -Math.PI / 2;

      const rr = renderRefs.current[idx]?.current;
      if (rr) {
        rr.x = x;
        rr.z = z;
        rr.rotY = p.rotY;
        rr.speed = 0;
        rr.anim = 'idle';
      }
    }
    resetBallAt(0, BALL_RADIUS + 0.02, 0);
    setPieceWallPlacedRef.current = false;
    setPieceTriggerRef.current = 'none';
    // Default kickoff aim points squarely at supporting CAM teammate for effortless 1-tap kickoff pass!
    setPieceAimRef.current = [-kickDir * 0.89, 0.45];
    setPieceTimerRef.current = kickoffTeam === activeUserTeam && !isRefMode ? 9999 : 1.4;
  };

  const findBestTeammate = (
    passer: RuntimePlayer,
    dirX: number,
    dirZ: number,
    isThrough: boolean,
    power = 0.5,
    isCross = false
  ): RuntimePlayer | null => {
    const len = Math.hypot(dirX, dirZ);
    const nx = len > 0.1 ? dirX / len : Math.sin(passer.rotY);
    const nz = len > 0.1 ? dirZ / len : Math.cos(passer.rotY);
    const idealDist = isThrough ? 18 + power * 18 : isCross ? 22 + power * 12 : 8 + power * 20;

    let bestInCone: RuntimePlayer | null = null;
    let bestInConeScore = -Infinity;
    let bestFallback: RuntimePlayer | null = null;
    let bestFallbackScore = -Infinity;

    for (const mate of playersRef.current) {
      if (mate.team !== passer.team || mate.id === passer.id || mate.sentOff) continue;
      if (mate.rolePos === 'GK' && (isThrough || isCross)) continue;
      const dx = mate.x - passer.x;
      const dz = mate.z - passer.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2 || dist > 65) continue;
      const dot = (dx * nx + dz * nz) / dist;
      const forwardBonus = isThrough ? (passer.team === 'home' ? dx : -dx) * 0.045 : 0;
      const distPenalty = Math.abs(dist - idealDist) * 0.032;
      const gkPenalty = mate.rolePos === 'GK' ? 1.1 : 0;
      // Cross Poacher priority bonus when whipping crosses into the box!
      const inAttackBox =
        passer.team === 'home' ? mate.x > HALF_LENGTH - 22 : mate.x < -HALF_LENGTH + 22;
      const poacherBonus =
        isCross && hasTrait(mate.traits, 'cross-poacher') && inAttackBox ? 2.4 : 0;
      const score = dot * 2.8 + forwardBonus + poacherBonus - distPenalty - gkPenalty;

      if ((dot >= 0.12 || poacherBonus > 0) && score > bestInConeScore) {
        bestInConeScore = score;
        bestInCone = mate;
      }
      if (score > bestFallbackScore) {
        bestFallbackScore = score;
        bestFallback = mate;
      }
    }
    return bestInCone ?? bestFallback;
  };

  const performKick = (
    kicker: RuntimePlayer,
    action: Exclude<KickActionType, 'none'>,
    power: number,
    inputDirX: number,
    inputDirZ: number,
    opts?: {
      fromSetPiece?: boolean;
      fromFreeKick?: boolean;
      fromThrowIn?: boolean;
      spawnAtSpot?: [number, number];
      noOffside?: boolean;
      forcedTarget?: RuntimePlayer | null;
      forceAfterThroughPass?: boolean;
      divingHeader?: boolean;
    }
  ) => {
    const body = ballBodyRef.current;
    if (!body) return;
    kicker.skillTimer = 0;
    kicker.activeSkill = null;
    const attackDir: 1 | -1 = kicker.team === 'home' ? 1 : -1;
    let targetPos: { x: number; z: number } | null = null;
    let intendedMate: RuntimePlayer | null = null;

    const isPassType =
      action === 'pass' ||
      action === 'one-two' ||
      action === 'header-pass' ||
      action === 'through' ||
      action === 'lob-through' ||
      action === 'lob';

    if (isPassType) {
      const mate =
        opts?.forcedTarget ??
        findBestTeammate(
          kicker,
          inputDirX,
          inputDirZ,
          action === 'through' || action === 'lob-through',
          power,
          action === 'lob'
        );
      if (mate) {
        intendedMate = mate;
        const isThrough = action === 'through' || action === 'lob-through';
        const rawDist = Math.hypot(mate.x - kicker.x, mate.z - kicker.z);
        const estSpeed = Math.max(15, 12 + rawDist * 0.55);
        // Exact straight-line intercept prediction so the ball flies 100% straight to mate without weird mid-air curving!
        const flightTime = Math.min(0.45, Math.max(0.08, rawDist / estSpeed));
        const lead = action === 'lob-through' ? 7.2 : action === 'through' ? 4.8 : 0;
        const velFactor = isThrough ? flightTime * 0.7 : flightTime * 0.45;
        targetPos = {
          x: Math.max(
            -HALF_LENGTH + 1.5,
            Math.min(HALF_LENGTH - 1.5, mate.x + mate.vx * velFactor + attackDir * lead)
          ),
          z: Math.max(-HALF_WIDTH + 1.5, Math.min(HALF_WIDTH - 1.5, mate.z + mate.vz * velFactor)),
        };
        if (isThrough) {
          mate.isMakingRun = true;
          mate.runTimer = 2.6;
        }
      }
    }

    const rec = recentPassReceiveRef.current;
    const isAfterThroughPass =
      Boolean(opts?.forceAfterThroughPass) ||
      Boolean(rec && rec.receiverId === kicker.id && rec.isThrough && rec.timer > 0);
    const isOneTouch =
      Boolean(opts?.forceAfterThroughPass) ||
      Boolean(rec && rec.receiverId === kicker.id && rec.timer > 0);

    const sol = computeKickSolution({
      action,
      power,
      dirX: inputDirX,
      dirZ: inputDirZ,
      shooterX: opts?.spawnAtSpot ? opts.spawnAtSpot[0] : kicker.x,
      shooterZ: opts?.spawnAtSpot ? opts.spawnAtSpot[1] : kicker.z,
      attackDir,
      statShoot: kicker.data.stats.sho,
      statPass: kicker.data.stats.pas,
      traits: kicker.traits,
      targetPos,
      fromFreeKick: opts?.fromFreeKick,
      fromThrowIn: opts?.fromThrowIn,
      isSecondHalf: useGameStore.getState().half === 2,
      isAfterThroughPass,
      isOneTouch,
    });
    if (!isPassType) recentPassReceiveRef.current = null;

    // Lock pass target for smart receiver interception, homing assist, & crisp trapping!
    if (intendedMate) {
      const store = useGameStore.getState();
      passTargetRef.current = {
        receiverId: intendedMate.id,
        team: kicker.team,
        timer: action === 'lob' || action === 'lob-through' ? 3.2 : 2.3,
        isThrough: action === 'through' || action === 'lob-through',
      };
      // Auto-switch user cursor to receiving teammate right away (Kick-Off / Manager Career)
      const activeUserTeam = store.matchConfig.userTeam ?? 'home';
      if (
        kicker.team === activeUserTeam &&
        store.matchConfig.mode !== 'player-career' &&
        store.matchConfig.mode !== 'referee'
      ) {
        controlledIdRef.current = intendedMate.id;
      }
    } else {
      passTargetRef.current = null;
    }

    // Sound effects, comet trails, camera shake & Trait activation callouts!
    if (sol.trailKind !== 'none') {
      powerTrailRef.current = {
        timer:
          sol.trailKind === 'laser'
            ? 2.2
            : sol.trailKind === 'torpedo'
            ? 2.0
            : sol.trailKind === 'power'
            ? 1.65
            : 1.1,
        kind: sol.trailKind,
      };
    }

    // Flair Pass subtly freezes nearest opponent marker!
    if (sol.triggeredTrait === 'flair-pass') {
      for (const opp of playersRef.current) {
        if (opp.team !== kicker.team && Math.hypot(opp.x - kicker.x, opp.z - kicker.z) < 3.6) {
          opp.stunTimer = 0.45;
        }
      }
    }

    if (sol.triggeredTrait === 'laser-shooter') {
      footballAudio.playKick('power');
      hitstopTimerRef.current = 0.042;
      cameraFocusRef.current.shakeIntensity = 1.45;
      setSkillCallout('🔫 레이저 슈터 발동!! (스루패스 다이렉트 빔)');
    } else if (sol.triggeredTrait === 'one-touch-finish') {
      footballAudio.playKick('power');
      hitstopTimerRef.current = 0.032;
      cameraFocusRef.current.shakeIntensity = 0.9;
      setSkillCallout('💥 원터치 킬러 논스톱 슛! (특성 발동)');
    } else if (sol.triggeredTrait === 'fox-in-box') {
      footballAudio.playKick('power');
      hitstopTimerRef.current = 0.03;
      cameraFocusRef.current.shakeIntensity = 0.85;
      setSkillCallout('🐆 박스 안의 여우 피니시! (특성 발동)');
    } else if (sol.triggeredTrait === 'long-throw') {
      footballAudio.playKick('pass');
      setSkillCallout('💪 롱 스로인! (특성 발동)');
    } else if (action === 'header-shot') {
      footballAudio.playKick('header');
      hitstopTimerRef.current = opts?.divingHeader ? 0.038 : 0.034;
      cameraFocusRef.current.shakeIntensity = opts?.divingHeader
        ? 0.98
        : sol.triggeredTrait === 'cross-poacher' || sol.triggeredTrait === 'power-header'
        ? 0.92
        : 0.55;
      if (opts?.divingHeader) {
        broadcastCommentary.trigger('diving-header', {
          player: getPlayerName(kicker.data, useGameStore.getState().useRealNames),
        });
      }
      setSkillCallout(
        opts?.divingHeader
          ? '🦅 환상적인 다이빙 헤더!! (DIVING HEADER!)'
          : sol.triggeredTrait === 'cross-poacher'
          ? '🦅 크로스 포처 헤딩 피니시! (특성 발동)'
          : sol.triggeredTrait === 'power-header'
          ? '💥 파워 헤더 슛! (특성 발동)'
          : '🗣️ 점프 헤딩 슛!'
      );
    } else if (action === 'header-pass') {
      footballAudio.playKick('header');
      setSkillCallout(opts?.divingHeader ? '🦅 다이빙 헤딩 패스!' : '🗣️ 헤딩 패스!');
    } else if (action === 'volley') {
      footballAudio.playKick('power');
      hitstopTimerRef.current = 0.036;
      cameraFocusRef.current.shakeIntensity = sol.triggeredTrait === 'cross-poacher' ? 0.9 : 0.65;
      setSkillCallout(
        sol.triggeredTrait === 'cross-poacher'
          ? '🦅 크로스 포처 원터치 발리! (특성 발동)'
          : '🔥 다이렉트 발리 슛!'
      );
    } else if (action === 'acrobatic-kick') {
      footballAudio.playKick('power');
      hitstopTimerRef.current = 0.04;
      cameraFocusRef.current.shakeIntensity = sol.triggeredTrait === 'acrobatic' ? 1.15 : 0.8;
      setSkillCallout(
        sol.triggeredTrait === 'acrobatic'
          ? '🤸 아크로바틱 오버헤드킥! (특성 발동)'
          : '🤸 오버헤드 바이시클 킥!'
      );
    } else if (sol.triggeredTrait === 'knuckleball') {
      footballAudio.playKick('power');
      hitstopTimerRef.current = 0.038;
      cameraFocusRef.current.shakeIntensity = 1.35;
      setSkillCallout('🌪️ 무회전 대포알 슛! (특성 발동)');
    } else if (sol.triggeredTrait === 'torpedo') {
      footballAudio.playKick('power');
      hitstopTimerRef.current = 0.04;
      cameraFocusRef.current.shakeIntensity = 1.35;
      setSkillCallout('🚀 초강력 어뢰슛 발동! (TORPEDO)');
    } else if (action === 'power-shot') {
      footballAudio.playKick('power');
      hitstopTimerRef.current = 0.036;
      cameraFocusRef.current.shakeIntensity = 1.15;
      setSkillCallout('⚡ ULTRA POWER SHOT!');
    } else if (action === 'chip-shot') {
      footballAudio.playKick('chip');
      setSkillCallout(
        sol.triggeredTrait === 'chip-master' ? '👑 칩슛 장인! (특성 발동)' : '🎯 CHIP SHOT!'
      );
    } else if (action === 'low-driven') {
      footballAudio.playKick('shoot');
      setSkillCallout(
        sol.triggeredTrait === 'low-driven-pro'
          ? '⚡ 땅볼 레이저 슛! (특성 발동)'
          : '💨 LOW DRIVEN SHOT!'
      );
    } else if (action === 'finesse') {
      footballAudio.playKick('shoot');
      setSkillCallout(
        sol.triggeredTrait === 'dead-ball'
          ? '📐 데드볼 프리킥 감아차기! (특성 발동)'
          : sol.triggeredTrait === 'trivela'
          ? '💫 트리벨라 아웃프런트 커브! (특성 발동)'
          : sol.triggeredTrait === 'finesse-plus'
          ? '🌀 예리한 감아차기! (특성 발동)'
          : '🌀 FINESSE CURVE!'
      );
    } else if (action === 'lob' && sol.triggeredTrait === 'whipped-pass') {
      footballAudio.playKick('shoot');
      setSkillCallout('🍌 택배 크로스! (특성 발동)');
    } else if (action === 'lob' && sol.triggeredTrait === 'long-ball-pro') {
      footballAudio.playKick('chip');
      setSkillCallout('🛰️ 롱패스 장인 전환! (특성 발동)');
    } else if (action === 'lob-through') {
      footballAudio.playKick('chip');
      setSkillCallout(
        sol.triggeredTrait === 'long-ball-pro'
          ? '🛰️ 롱패스 장인 로빙스루!'
          : sol.triggeredTrait === 'maestro'
          ? '🎯 킬패스 마스터 로빙스루!'
          : '↗️ LOBBED THROUGH!'
      );
    } else if (action === 'through' && sol.triggeredTrait === 'maestro') {
      footballAudio.playKick('pass');
      setSkillCallout('🎯 킬패스 마스터 스루패스!');
    } else if (action === 'one-two') {
      footballAudio.playKick('pass');
      kicker.isMakingRun = true;
      kicker.runTimer = 3.5;
      setSkillCallout(
        sol.triggeredTrait === 'tiki-taka' ? '🔄 티키타카 원투패스!' : '🔁 ONE-TWO GIVE & GO!'
      );
    } else if (action === 'shoot') {
      footballAudio.playKick('shoot');
      if (sol.triggeredTrait === 'clutch-finisher') setSkillCallout('🔥 해결사 클러치 슛!');
    } else {
      footballAudio.playKick('pass');
      if (sol.triggeredTrait === 'tiki-taka') setSkillCallout('🔄 티키타카 원터치 패스!');
      else if (sol.triggeredTrait === 'flair-pass') setSkillCallout('✨ 플레어 패스!');
    }

    // Record offside snapshot (throw-ins, corners, goal kicks NEVER trigger offside!)
    const ballPos = body.translation();
    if (isPassType) {
      if (!opts?.noOffside) {
        const offsideSet = new Set<string>();
        const attackSign = kicker.team === 'home' ? 1 : -1;
        const offsideAttackers: Record<string, { x: number; z: number }> = {};
        for (const mate of playersRef.current) {
          if (mate.team === kicker.team && mate.id !== kicker.id && !mate.sentOff) {
            if (isPlayerOffside(mate, ballPos.x, playersRef.current)) {
              offsideSet.add(mate.id);
              // Leading body/shoulder edge in attack direction for Semi-Automated VAR Offside Check
              offsideAttackers[mate.id] = { x: mate.x + attackSign * 0.24, z: mate.z };
            }
          }
        }
        let passFrame: ReplayFrame | undefined;
        let defX: number | undefined;
        let defZ: number | undefined;
        if (offsideSet.size > 0) {
          const defTeam = kicker.team === 'home' ? 'away' : 'home';
          const sortedDefs = playersRef.current
            .filter((pl) => pl.team === defTeam && !pl.sentOff)
            .sort((a, b) => (kicker.team === 'home' ? b.x - a.x : a.x - b.x));
          const lastDef = sortedDefs[1] ?? sortedDefs[0];
          const lastDefEdgeX = (lastDef?.x ?? 0) + attackSign * 0.16;
          defX =
            kicker.team === 'home'
              ? Math.max(0.5, ballPos.x, lastDefEdgeX)
              : Math.min(-0.5, ballPos.x, lastDefEdgeX);
          defZ = lastDef ? lastDef.z : 0;
          const bVelKick = body.linvel();
          passFrame = {
            t: localElapsedRef.current,
            ballPos: [ballPos.x, ballPos.y, ballPos.z],
            ballVel: [bVelKick.x, bVelKick.y, bVelKick.z],
            players: playersRef.current.map((pl) => ({
              id: pl.id,
              x: pl.x,
              y: pl.y,
              z: pl.z,
              rotY: pl.rotY,
              anim: pl.anim as AnimationState,
            })),
          };
        }
        lastPassInfoRef.current = {
          passerId: kicker.id,
          team: kicker.team,
          ballXAtKick: ballPos.x,
          offsidePlayerIds: offsideSet,
          active: true,
          passFrame,
          defX,
          defZ,
          offsideAttackers,
        };
      } else {
        lastPassInfoRef.current = null;
      }
      useGameStore.getState().updateStats((st) => ({
        ...st,
        homePasses: kicker.team === 'home' ? st.homePasses + 1 : st.homePasses,
        awayPasses: kicker.team === 'away' ? st.awayPasses + 1 : st.awayPasses,
        homePassAttempts: kicker.team === 'home' ? (st.homePassAttempts ?? st.homePasses) + 1 : (st.homePassAttempts ?? st.homePasses),
        awayPassAttempts: kicker.team === 'away' ? (st.awayPassAttempts ?? st.awayPasses) + 1 : (st.awayPassAttempts ?? st.awayPasses),
      }));
      if (passChainRef.current.team === kicker.team) {
        passChainRef.current.count += 1;
      } else {
        passChainRef.current = { team: kicker.team, count: 1 };
      }
      const chain = passChainRef.current.count;
      if (kicker.team === (useGameStore.getState().matchConfig.userTeam ?? 'home')) {
        if (chain === 5) {
          setSkillCallout('⚡ 5연속 패스 빌드업!');
          footballAudio.playPassStreakChime(5);
          useGameStore.getState().advanceDailyMission('tiki-taka', 1);
        } else if (chain === 8) {
          setSkillCallout('🎩 8연속 티키타카 마스터클래스!!');
          footballAudio.playPassStreakChime(8);
          stadiumFx.crowdExcitement = Math.min(1, stadiumFx.crowdExcitement + 0.22);
        } else if (chain >= 12 && chain % 4 === 0) {
          setSkillCallout(`👑 ${chain}연속 패스 지배! 관중 올레(Olé)!!`);
          footballAudio.playPassStreakChime(12);
          stadiumFx.crowdExcitement = Math.min(1, stadiumFx.crowdExcitement + 0.28);
        }
      }
      kicker.matchRating = Math.min(10, kicker.matchRating + 0.08);

      // Off-the-ball Pass-and-Move: passer bursts forward into attacking space after passing!
      if (
        kicker.rolePos !== 'GK' &&
        kicker.rolePos !== 'CB' &&
        (action === 'pass' || action === 'one-two' || action === 'through')
      ) {
        kicker.isMakingRun = true;
        kicker.runTimer = action === 'one-two' ? 3.5 : 2.25;
      }

      // Defensive Line Coordination: opposing CB raises arm to organize offside line!
      const oppCb = playersRef.current.find(
        (pl) =>
          pl.team !== kicker.team &&
          pl.rolePos === 'CB' &&
          !pl.sentOff &&
          pl.animTimer <= 0 &&
          Math.abs(pl.x - kicker.x) < 28
      );
      if (oppCb && Math.random() < 0.48) {
        oppCb.anim = 'line-call';
        oppCb.animTimer = 0.85;
      }
    } else {
      lastPassInfoRef.current = null;
      const activeUserT = useGameStore.getState().matchConfig.userTeam ?? 'home';
      const isUserShot = kicker.team === activeUserT && kicker.id === controlledIdRef.current;

      // ✨ EA FC 27 TIMED FINISHING: Sweet-spot power release (0.56..0.84) triggers GREEN TIMED FINISH (+15% velocity & ring burst!)
      let timedKind: 'green' | 'yellow' | 'red' | 'none' = 'none';
      if (isUserShot && action !== 'chip-shot') {
        if (power >= 0.56 && power <= 0.84) {
          timedKind = 'green';
          sol.vx *= 1.15;
          sol.vz *= 1.15;
          footballAudio.playTimedFinishChime();
          useGameStore.getState().advanceDailyMission('green-timed', 1);
          triggerTimedFinishRing(kicker.x, kicker.z, 'green');
          triggerTurfBurst(kicker.x, 0.1, kicker.z, 'timed-green');
          setSkillCallout('✨ GREEN TIMED FINISH!! (완벽한 타이밍 슛!)');
          broadcastCommentary.trigger('timed-green', {
            player: getPlayerName(kicker.data, useGameStore.getState().useRealNames),
          });
        } else if (power > 0.95) {
          timedKind = 'yellow';
          triggerTimedFinishRing(kicker.x, kicker.z, 'yellow');
        }
      }

      // 📊 REAL SHOT SPEED (km/h) & EXPECTED GOALS (xG) TELEMETRY
      const oppGoalX = kicker.team === 'home' ? HALF_LENGTH : -HALF_LENGTH;
      const distToGoal = Math.hypot(oppGoalX - kicker.x, kicker.z);
      const angleCos = Math.abs(oppGoalX - kicker.x) / Math.max(1, distToGoal);
      const shotSpdKmh = Math.round(
        THREE.MathUtils.clamp(Math.hypot(sol.vx, sol.vy, sol.vz) * 3.55, 62, 139)
      );
      const shotXG = Number(
        THREE.MathUtils.clamp(
          0.86 * Math.exp(-distToGoal / 16.5) * (0.45 + angleCos * 0.55) * (timedKind === 'green' ? 1.22 : 1.0),
          0.02,
          0.94
        ).toFixed(2)
      );
      lastShotTelemetryRef.current = {
        speedKmh: shotSpdKmh,
        xG: shotXG,
        timed: timedKind,
        shooterName: getPlayerName(kicker.data, useGameStore.getState().useRealNames),
        team: kicker.team,
        timer: 4.5,
      };
      if (action === 'power-shot' || sol.triggeredTrait === 'torpedo' || sol.triggeredTrait === 'laser-shooter') {
        broadcastCommentary.trigger('power-shot', {
          player: lastShotTelemetryRef.current.shooterName,
          speedKmh: shotSpdKmh,
        });
      }

      const isOnTarget = Math.abs(sol.vz) < 13;
      const shooterLabel = lastShotTelemetryRef.current.shooterName;
      useGameStore.getState().updateStats((st) => ({
        ...st,
        homeShots: kicker.team === 'home' ? st.homeShots + 1 : st.homeShots,
        awayShots: kicker.team === 'away' ? st.awayShots + 1 : st.awayShots,
        homeShotsOnTarget:
          kicker.team === 'home' && isOnTarget ? st.homeShotsOnTarget + 1 : st.homeShotsOnTarget,
        awayShotsOnTarget:
          kicker.team === 'away' && isOnTarget ? st.awayShotsOnTarget + 1 : st.awayShotsOnTarget,
        homeXG: Number(((st.homeXG ?? 0) + (kicker.team === 'home' ? shotXG : 0)).toFixed(2)),
        awayXG: Number(((st.awayXG ?? 0) + (kicker.team === 'away' ? shotXG : 0)).toFixed(2)),
        maxShotSpeedKmh: Math.max(st.maxShotSpeedKmh ?? 0, shotSpdKmh),
        shotMap: [
          ...(st.shotMap ?? []),
          {
            x: kicker.x,
            z: kicker.z,
            team: kicker.team,
            outcome: isOnTarget ? 'on-target' : 'off-target',
            xg: shotXG,
            speedKmh: shotSpdKmh,
            minute: Math.max(1, stadiumFx.liveMinute),
            playerName: shooterLabel,
          },
        ],
      }));
      kicker.matchRating = Math.min(10, kicker.matchRating + (timedKind === 'green' ? 0.24 : 0.14));
    }

    const len = Math.hypot(sol.vx, sol.vz) || 1;
    const spawnX = opts?.spawnAtSpot ? opts.spawnAtSpot[0] : kicker.x + (sol.vx / len) * 0.65;
    const spawnZ = opts?.spawnAtSpot ? opts.spawnAtSpot[1] : kicker.z + (sol.vz / len) * 0.65;
    // Emit physical 3D turf clippings / rain water splash particles on kick impact!
    const curWeather = useGameStore.getState().matchConfig.weather ?? 'clear';
    const isHeavyStrike =
      action === 'power-shot' ||
      action === 'volley' ||
      action === 'acrobatic-kick' ||
      sol.triggeredTrait === 'torpedo' ||
      sol.triggeredTrait === 'laser-shooter';
    if (isHeavyStrike) {
      gamepadBridge.rumble(145, 0.72, 0.45);
    }
    triggerTurfBurst(
      spawnX,
      0.08,
      spawnZ,
      isHeavyStrike ? 'power' : curWeather === 'rain' ? 'rain-splash' : 'kick',
      sol.vx / len,
      sol.vz / len
    );
    const tiredJumpDrop = kicker.stamina < 30 ? 0.34 : kicker.stamina < 50 ? 0.14 : 0;
    const isDivingHdr = Boolean(opts?.divingHeader);
    const curAirY = body.translation().y;
    const spawnY = isDivingHdr
      ? THREE.MathUtils.clamp(curAirY, 0.72, 1.48)
      : action === 'header-shot' || action === 'header-pass'
      ? Math.max(1.48, 1.95 - tiredJumpDrop)
      : action === 'acrobatic-kick'
      ? Math.max(1.28, 1.55 - tiredJumpDrop * 0.6)
      : opts?.fromSetPiece
      ? Math.max(BALL_RADIUS + 0.15, 0.45)
      : Math.max(BALL_RADIUS + 0.06, 0.28);

    // Diving Headers rifle downward cleanly with extra horizontal momentum + physical player dive lunge!
    const launchVx = isDivingHdr ? sol.vx * 1.1 : sol.vx;
    const launchVy = isDivingHdr ? Math.min(sol.vy, action === 'header-shot' ? 2.1 : 3.2) : sol.vy;
    const launchVz = isDivingHdr ? sol.vz * 1.1 : sol.vz;
    if (isDivingHdr) {
      const dLen = Math.hypot(launchVx, launchVz) || 1;
      kicker.vx = (launchVx / dLen) * 8.6;
      kicker.vz = (launchVz / dLen) * 8.6;
      kicker.dirtLevel = Math.min(1, (kicker.dirtLevel ?? 0) + 0.26);
      triggerTurfBurst(kicker.x, 0.06, kicker.z, 'slide', launchVx / dLen, launchVz / dLen);
    }

    body.setTranslation({ x: spawnX, y: spawnY, z: spawnZ }, true);
    body.setLinvel({ x: launchVx, y: launchVy, z: launchVz }, true);
    body.setAngvel(
      {
        x: launchVz * 0.55,
        y: sol.spin.curveY,
        z: -launchVx * 0.55,
      },
      true
    );
    ballSpinRef.current = sol.spin;
    carrierIdRef.current = null;
    lastTouchPlayerRef.current = kicker;
    lastTouchTeamRef.current = kicker.team;
    kickLockoutRef.current = 0.26;
    kicker.anim = isDivingHdr
      ? 'diving-header'
      : action === 'header-shot' || action === 'header-pass'
      ? 'header'
      : action === 'acrobatic-kick'
      ? 'overhead'
      : isPassType
      ? 'pass-kick'
      : 'kick';
    if (action === 'through' || action === 'lob-through') {
      broadcastCommentary.trigger('through-pass', {
        player: getPlayerName(kicker.data, useGameStore.getState().useRealNames),
      });
    }
    kicker.animTimer = isDivingHdr
      ? 0.72
      : action === 'header-shot' || action === 'header-pass'
      ? 0.55
      : action === 'acrobatic-kick'
      ? 0.62
      : 0.36;
    kicker.rotY = Math.atan2(launchVx, launchVz);
    if (onlineRuntime.active && onlineRuntime.role === 'host') {
      multiplayerClient.sendMatchEvent({
        kind: 'kick',
        sound:
          action === 'power-shot'
            ? 'power'
            : action === 'chip-shot'
            ? 'chip'
            : isPassType
            ? 'pass'
            : 'shoot',
      });
    }
  };

  // Keyboard listener setup
  useEffect(() => {
    const getInputVector = (): [number, number] => {
      const k = keysRef.current;
      const st = useGameStore.getState();
      const camMode = st.cameraMode;
      const uDir = (st.matchConfig.userTeam ?? 'home') === 'home' ? 1 : -1;
      const up = k.has('ArrowUp') ? 1 : 0;
      const down = k.has('ArrowDown') ? 1 : 0;
      const left = k.has('ArrowLeft') ? 1 : 0;
      const right = k.has('ArrowRight') ? 1 : 0;
      if (camMode === 'pro') return [(up - down) * uDir, (right - left) * uDir];
      return [right - left, down - up];
    };

    const normalizeKey = (code: string, rawKey: string): string => {
      if (code.startsWith('Key') && code.length === 4) return code[3].toLowerCase();
      if (code.startsWith('Digit') && code.length === 6) return code[5];
      if (code === 'ShiftLeft' || code === 'ShiftRight') return 'shift';
      return rawKey.toLowerCase();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const key = normalizeKey(code, e.key);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
        e.preventDefault();
      }
      if (e.repeat) return;

      const store = useGameStore.getState();

      if (code === 'Escape') {
        if (store.matchPhase === 'playing') store.setMatchPhase('paused');
        else if (store.matchPhase === 'paused') store.setMatchPhase('playing');
        return;
      }

      if (key === '?' || code === 'Slash') {
        store.toggleControlsHelp();
        return;
      }

      if (code === 'Space' && store.matchPhase === 'goal-replay') {
        store.requestSkipReplay();
        return;
      }

      if (key === 'p') {
        store.requestSaveHighlight();
        return;
      }

      // Live Goal-Replay Speed (`1/2/3`) & Camera Angle (`V`) Controls!
      // Checked BEFORE normal camera toggle so `V` switches replay angle cleanly.
      if (store.matchPhase === 'goal-replay') {
        if (key === '1') {
          stadiumFx.replaySpeed = 0.22;
          setSkillCallout('🎬 리플레이 0.22x 울트라 슬로우');
          return;
        }
        if (key === '2') {
          stadiumFx.replaySpeed = 0.45;
          setSkillCallout('🎬 리플레이 0.45x 방송 슬로우');
          return;
        }
        if (key === '3') {
          stadiumFx.replaySpeed = 0.95;
          setSkillCallout('🎬 리플레이 1.0x 실시간 속도');
          return;
        }
        if (key === 'v') {
          const order: Array<typeof stadiumFx.replayCamOverride> = ['auto', 'trajectory', 'behind-gk', 'low-turf'];
          const labels: Record<string, string> = {
            auto: '자동 멀티앵글',
            trajectory: '슈팅 궤적 캠',
            'behind-gk': '골키퍼 시점 캠',
            'low-turf': '그라운드 로우 캠',
          };
          const next = order[(order.indexOf(stadiumFx.replayCamOverride) + 1) % order.length];
          stadiumFx.replayCamOverride = next;
          setSkillCallout(`🎥 리플레이 앵글: ${labels[next]}`);
          return;
        }
      }

      if (key === 'v' || code === 'Tab') {
        store.toggleCameraMode();
        return;
      }

      if (key === 't') {
        store.toggleFcTrainer();
        setSkillCallout(store.showFcTrainer ? '🎯 FC 트레이너 가이드 OFF' : '🎯 FC 트레이너 가이드 ON');
        return;
      }

      keysRef.current.add(code);
      keysRef.current.add(key);

      // Online PvP Guest Side: immediately stream discrete action taps to authoritative Host!
      if (store.matchConfig.mode === 'online-pvp' && onlineRuntime.active && onlineRuntime.role === 'guest') {
        const kset = keysRef.current;
        const holdingZ = kset.has('z');
        const holdingC = kset.has('c') || kset.has('shift');
        const holdingQ = kset.has('q');
        let kickTrigger: GuestInputPacket['kickTrigger'] = 'none';
        let tackleTrigger = false;
        let slideTrigger = false;
        let switchTrigger = false;
        let skillTrigger = false;

        if (key === 's') kickTrigger = 'pass';
        else if (key === 'w') kickTrigger = 'through';
        else if (key === 'a') {
          if (store.matchPhase === 'set-piece') kickTrigger = 'lob';
          else {
            kickTrigger = 'lob';
            slideTrigger = true;
          }
        } else if (key === 'd' || code === 'Space') {
          if (holdingC) kickTrigger = 'power-shot';
          else if (holdingQ) kickTrigger = 'chip-shot';
          else if (holdingZ) kickTrigger = 'finesse';
          else kickTrigger = 'shoot';
          if (store.matchPhase === 'playing') tackleTrigger = true;
        } else if (key === 'e') skillTrigger = true;
        else if (key === 'q' || code === 'Tab') switchTrigger = true;

        if (kickTrigger !== 'none' || tackleTrigger || slideTrigger || switchTrigger || skillTrigger) {
          const mx = (kset.has('ArrowRight') ? 1 : 0) - (kset.has('ArrowLeft') ? 1 : 0);
          const mz = (kset.has('ArrowDown') ? 1 : 0) - (kset.has('ArrowUp') ? 1 : 0);
          multiplayerClient.sendGuestInput({
            seq: ++guestInputSeqRef.current,
            moveX: mx,
            moveZ: mz,
            sprint: kset.has('ShiftLeft') || kset.has('ShiftRight') || kset.has('shift'),
            holdingZ,
            holdingC,
            holdingQ,
            kickTrigger,
            kickPower: kickTrigger === 'power-shot' ? 0.92 : kickTrigger === 'pass' ? 0.52 : 0.76,
            tackleTrigger,
            slideTrigger,
            switchTrigger,
            skillTrigger,
          });
        }
        return;
      }

      // FC Online-style Goal Celebration Controls:
      // - Hold Number (1~9, 0) + press S (or hold S + press Number) -> Trigger numbered celebration!
      // - Press S alone -> Trigger scorer's Signature Celebration!
      // - Press U (Late Winner) -> Shirt-off Celebration!
      if (store.matchPhase === 'goal-celebration' && goalVarTimerRef.current <= 0) {
        const ctx = store.celebrationContext;
        if (!ctx?.varDisallowed && celebStageRef.current === 'roam') {
          const scorer = playersRef.current.find((p) => p.id === lastScorerIdRef.current);
          const sigCeleb: CelebrationId = scorer
            ? getSignatureCelebration(scorer.data, scorer.traits)
            : 'siu';
          const celebMap: Record<string, CelebrationId> = {
            '1': 'slide',
            '2': 'hug-assist',
            '3': 'crown',
            '4': 'siu',
            '5': 'shush',
            '6': 'camera',
            '7': 'ear-cup',
            '8': 'backflip',
            '9': 'cold',
            '0': 'zen',
          };
          const triggerSelectedCelebration = (rawChoice: CelebrationId) => {
            let chosen = rawChoice;
            // Comedic Failed Celebration when exhausted (<38% stamina) doing backflip or slide!
            if (
              scorer &&
              scorer.stamina < 38 &&
              (chosen === 'backflip' || chosen === 'slide') &&
              Math.random() < (scorer.stamina < 24 ? 0.55 : 0.36)
            ) {
              chosen = 'fail-slip';
              footballAudio.playSlipFail();
              store.setBanner(
                '😂 세리머니 삐끗!!',
                `${getPlayerName(scorer.data, store.useRealNames)} 체력 바닥으로 잔디에 걸려 넘어집니다!`
              );
              store.setCelebrationContext({
                ...(store.celebrationContext ?? {}),
                isFailedGag: true,
                stage: 'performing',
              });
            } else {
              store.setCelebrationContext({
                ...(store.celebrationContext ?? {}),
                stage: 'performing',
              });
            }
            celebStageRef.current = 'performing';
            celebTimerRef.current = 3.2;
            prevCelebRef.current = chosen;
            store.setCelebration(chosen);
            footballAudio.playCameraShutter();
          };

          if (key === 'u' && ctx?.canShirtOff) {
            triggerSelectedCelebration('shirt-off');
            return;
          }

          const heldDigit = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].find((d) =>
            keysRef.current.has(d)
          );
          if (key === 's') {
            if (heldDigit && celebMap[heldDigit]) {
              triggerSelectedCelebration(celebMap[heldDigit]);
            } else {
              // Just S -> Scorer's Signature Celebration!
              triggerSelectedCelebration(sigCeleb);
            }
            return;
          }
          // Also allow pressing a digit while already holding S!
          if (celebMap[key] && keysRef.current.has('s')) {
            triggerSelectedCelebration(celebMap[key]);
            return;
          }
        }
      }

      const activeUserTeam = store.matchConfig.userTeam ?? 'home';

      // Manual User Set-Piece Kick Trigger (supports Direct Shot, Z+D Finesse, C+D Power, Q+D Panenka Chip, S Pass, A Cross!)
      if (store.matchPhase === 'set-piece' && store.setPieceTeam === activeUserTeam && store.matchConfig.mode !== 'referee') {
        const holdingZ = keysRef.current.has('z');
        const holdingC = keysRef.current.has('c') || keysRef.current.has('shift');
        const holdingQ = keysRef.current.has('q');
        if (store.setPiece === 'corner' && (key === '1' || key === '2' || key === '3')) {
          // Smart Corner-Kick Tactical Routines (`1: 니어포스트`, `2: 파포스트`, `3: 숏코너`)!
          const [csx, csz] = store.setPieceSpot;
          const intoX = csx > 0 ? -1 : 1;
          const intoZ = csz > 0 ? -1 : 1;
          const mates = playersRef.current.filter(
            (pl) => pl.team === activeUserTeam && pl.rolePos !== 'GK' && !pl.sentOff
          );
          if (key === '1') {
            setPieceAimRef.current = [intoX * 0.42, intoZ * 0.91];
            mates.slice(0, 3).forEach((m, idx) => {
              m.x = csx + intoX * (6.2 + idx * 1.4);
              m.z = csz + intoZ * (19.5 + idx * 1.8);
            });
            setSkillCallout('🚩 코너 작전: 니어포스트 쇄도!');
          } else if (key === '2') {
            setPieceAimRef.current = [intoX * 0.24, intoZ * 0.97];
            mates.slice(0, 3).forEach((m, idx) => {
              m.x = csx + intoX * (8.5 + idx * 1.5);
              m.z = -csz * 0.28 + idx * 2.2;
            });
            setSkillCallout('🚩 코너 작전: 파포스트 장신 헤딩!');
          } else {
            setPieceAimRef.current = [intoX * 0.65, intoZ * 0.76];
            const shortMate = mates.find((m) => m.slotIndex === 7) ?? mates[0];
            if (shortMate) {
              shortMate.x = csx + intoX * 5.2;
              shortMate.z = csz + intoZ * 6.4;
            }
            setSkillCallout('🚩 코너 작전: 숏코너 전개 (S 패스)');
          }
          return;
        }
        if (key === 'f' && store.setPiece === 'throwin') {
          // Throw-in Fake: pump-fake stuns nearby markers before actual throw!
          throwInFakeTimerRef.current = 0.65;
          setSkillCallout('🎭 스로인 페이크! 수비수 시선 교란!');
          const [sx, sz] = store.setPieceSpot;
          for (const opp of playersRef.current) {
            if (opp.team !== activeUserTeam && Math.hypot(opp.x - sx, opp.z - sz) < 12) {
              opp.stunTimer = 0.9;
            }
          }
          return;
        }
        if (key === 's' || key === 'w') {
          setPieceTriggerRef.current = 'pass';
          return;
        }
        if (key === 'a') {
          setPieceTriggerRef.current = 'lob';
          return;
        }
        if (key === 'd' || code === 'Space') {
          if (holdingC) setPieceTriggerRef.current = 'power-shot';
          else if (holdingQ) setPieceTriggerRef.current = 'chip-shot';
          else if (holdingZ) setPieceTriggerRef.current = 'finesse';
          else setPieceTriggerRef.current = 'shoot';
          return;
        }
        return;
      }

      if (store.matchPhase !== 'playing') return;

      // Referee Mode Controls
      if (store.matchConfig.mode === 'referee') {
        if (code === 'Space') {
          footballAudio.playWhistle('short');
          refereeRenderRef.current.anim = 'whistle';
          const inc = store.activeIncident;
          if (inc) {
            store.setBanner('휘슬! 판정을 선택하세요', '1:주의  2:옐로  3:레드  4:어드밴티지  F:PK  O:오프사이드');
            bannerClearTimerRef.current = 2.4;
          } else {
            store.resolveRefereeAction('warning');
          }
          return;
        }
        if (key === '1') { store.resolveRefereeAction('warning'); return; }
        if (key === '2') { store.resolveRefereeAction('yellow'); return; }
        if (key === '3') { store.resolveRefereeAction('red'); return; }
        if (key === '4') { store.resolveRefereeAction('advantage'); return; }
        if (key === 'f') { store.resolveRefereeAction('penalty'); return; }
        if (key === 'o') { store.resolveRefereeAction('offside'); return; }
        if (key === 'v') { store.startVarReview(); return; }
        return;
      }

      // Live Tactics 1~4 + EA FC 27 Quick-Tactics (G: Team Press, H: Offside Trap!)
      if (['1', '2', '3', '4'].includes(key)) {
        const tac = Number(key) as TacticId;
        if (activeUserTeam === 'home') store.setHomeTactic(tac);
        else store.setAwayTactic(tac);
        store.setBanner(TACTICS[tac].shortLabel, '실시간 전술 변경');
        bannerClearTimerRef.current = 1.35;
        return;
      }

      if (key === 'g') {
        if (stadiumFx.teamPressTimer <= 0 && stadiumFx.teamPressCooldown <= 0) {
          stadiumFx.teamPressTimer = 10.0;
          stadiumFx.teamPressCooldown = 18.0;
          setSkillCallout('🔥 팀 전방 압박 (TEAM PRESS) 10초 발동!');
          footballAudio.playWhistle('short');
        }
        return;
      }

      if (key === 'h') {
        if (stadiumFx.offsideTrapTimer <= 0 && stadiumFx.offsideTrapCooldown <= 0) {
          stadiumFx.offsideTrapTimer = 3.2;
          stadiumFx.offsideTrapCooldown = 14.0;
          setSkillCallout('🚩 오프사이드 트랩! 수비라인 일제 전진!');
          footballAudio.playWhistle('short');
        }
        return;
      }

      const controlled = playersRef.current.find((p) => p.id === controlledIdRef.current);
      if (!controlled || controlled.sentOff) return;
      const hasBall = carrierIdRef.current === controlled.id;
      const userTeamHasBall =
        carrierIdRef.current !== null &&
        playersRef.current.find((p) => p.id === carrierIdRef.current)?.team === activeUserTeam;

      // Player Career: Call for pass (AI teammate passes directly to YOUR player!)
      if (store.matchConfig.mode === 'player-career' && userTeamHasBall && !hasBall) {
        const carrier = playersRef.current.find((p) => p.id === carrierIdRef.current);
        if (carrier && (key === 's' || key === 'w' || key === 'a')) {
          const dx = controlled.x - carrier.x;
          const dz = controlled.z - carrier.z;
          const action: Exclude<KickActionType, 'none'> =
            key === 'w' ? (keysRef.current.has('q') ? 'lob-through' : 'through') : key === 'a' ? 'lob' : 'pass';
          performKick(carrier, action, 0.58, dx, dz, { forcedTarget: controlled });
          return;
        }
      }

      // Super Cancel (press Space or Q+E while charging any pass/shot to abort immediately!)
      if (
        hasBall &&
        chargeStateRef.current.active &&
        (code === 'Space' || (key === 'e' && keysRef.current.has('q')))
      ) {
        chargeStateRef.current = { active: false, action: 'none', charge: 0 };
        setSkillCallout('⚡ SUPER CANCEL!');
        return;
      }

      // Fake Shot Cancel (press F or S while charging a shot!) -> REAL Power-Shot Wind-Up + 90° Inside-Boot Chop!
      if (
        hasBall &&
        chargeStateRef.current.active &&
        ['shoot', 'finesse', 'power-shot', 'chip-shot', 'low-driven'].includes(chargeStateRef.current.action) &&
        (key === 'f' || key === 's')
      ) {
        chargeStateRef.current = { active: false, action: 'none', charge: 0 };
        const [ix, iz] = getInputVector();
        const len = Math.hypot(ix, iz);
        const faceX = Math.sin(controlled.rotY);
        const faceZ = Math.cos(controlled.rotY);
        const fx = len > 0.1 ? ix / len : Math.sin(controlled.rotY + 1.15);
        const fz = len > 0.1 ? iz / len : Math.cos(controlled.rotY + 1.15);
        // Determine chop side (+1 = character's left, -1 = character's right)
        const leftX = faceZ;
        const leftZ = -faceX;
        const chopSide: 1 | -1 = fx * leftX + fz * leftZ >= 0 ? 1 : -1;
        controlled.activeSkill = 'fake-shot';
        controlled.skillDuration = 0.5;
        controlled.skillTimer = 0.5;
        controlled.skillDirX = fx;
        controlled.skillDirZ = fz;
        controlled.skillSide = chopSide;
        controlled.skillTouchMask = 0;
        controlled.vx = faceX * 3.0;
        controlled.vz = faceZ * 3.0;
        controlled.anim = 'skill-fake-shot';
        controlled.animTimer = 0.52;
        setSkillCallout('🎭 페이크 슛 컷! (FAKE SHOT CHOP)');
        // Freeze & wrong-foot nearby opposing defenders who bit on the shot wind-up!
        for (const opp of playersRef.current) {
          if (opp.team !== controlled.team && Math.hypot(opp.x - controlled.x, opp.z - controlled.z) < 3.8) {
            opp.stunTimer = 0.62;
            opp.anim = 'disappointed';
            opp.animTimer = 0.62;
            opp.vx = faceX * 2.4;
            opp.vz = faceZ * 2.4;
          }
        }
        return;
      }

      if (hasBall) {
        const holdingQ = keysRef.current.has('q');
        const holdingZ = keysRef.current.has('z');
        const holdingC = keysRef.current.has('c') || keysRef.current.has('shift');
        const holdingX = keysRef.current.has('x');

        if (key === 's') {
          chargeStateRef.current = {
            active: true,
            action: holdingQ ? 'one-two' : 'pass',
            charge: 0.16,
          };
        } else if (key === 'w') {
          chargeStateRef.current = {
            active: true,
            action: holdingQ ? 'lob-through' : 'through',
            charge: 0.18,
          };
        } else if (key === 'a') {
          chargeStateRef.current = { active: true, action: 'lob', charge: 0.18 };
        } else if (key === 'r') {
          // Self-Flick Up (공 띄우기) -> press R again or D right after for an instant 3D Overhead Bicycle Kick!
          const body = ballBodyRef.current;
          if (body) {
            const fx = Math.sin(controlled.rotY);
            const fz = Math.cos(controlled.rotY);
            carrierIdRef.current = null;
            kickLockoutRef.current = 0.16;
            selfFlickTimerRef.current = 1.65;
            body.setTranslation(
              { x: controlled.x + fx * 0.85, y: 0.75, z: controlled.z + fz * 0.85 },
              true
            );
            body.setLinvel(
              { x: controlled.vx * 0.35 + fx * 1.1, y: 5.6, z: controlled.vz * 0.35 + fz * 1.1 },
              true
            );
            footballAudio.playKick('chip');
            setSkillCallout(
              hasTrait(controlled.traits, 'acrobatic')
                ? '🤸 아크로바틱 띄우기! 지금 D 또는 R로 오버헤드킥!'
                : '⬆️ 볼 띄우기! 지금 D 또는 R로 오버헤드킥!'
            );
          }
        } else if (key === 'd') {
          let shotType: KickActionType = 'shoot';
          if (holdingC) shotType = 'power-shot';
          else if (holdingQ) shotType = 'chip-shot';
          else if (holdingX) shotType = 'low-driven';
          else if (holdingZ) shotType = 'finesse';
          chargeStateRef.current = { active: true, action: shotType, charge: 0.2 };
        } else if (key === 'f' || (key === 'shift' && !chargeStateRef.current.active)) {
          // 7 REAL Physically-Choreographed 3D Skill Moves (Ball Roll / Stepover / Elastico / Marseille 360° / Heel-to-Heel / Rainbow Flick!)
          const isTrickster = hasTrait(controlled.traits, 'trickster');
          const isElastico = hasTrait(controlled.traits, 'elastico-king');
          const stamCost = isTrickster || isElastico ? 4 : 7;
          if (controlled.skillTimer <= 0 && controlled.stamina > stamCost) {
            const [ix, iz] = getInputVector();
            const len = Math.hypot(ix, iz);
            const faceX = Math.sin(controlled.rotY);
            const faceZ = Math.cos(controlled.rotY);
            const dx = len > 0.1 ? ix / len : faceX;
            const dz = len > 0.1 ? iz / len : faceZ;
            const dotForward = dx * faceX + dz * faceZ;
            const leftX = faceZ;
            const leftZ = -faceX;
            const steerSide: 1 | -1 = len > 0.1 && dx * leftX + dz * leftZ < 0 ? -1 : 1;

            let moveId: SkillMoveId = 'ball-roll';
            let moveName = '볼 롤';
            let moveIcon = '🎯';
            let skillDur = 0.46;

            if (key === 'shift') {
              moveId = 'heel-flick';
              moveName = '힐 투 힐 플릭';
              moveIcon = '⚡';
              skillDur = 0.48;
            } else if (holdingQ || (isTrickster && dotForward >= 0.45 && !holdingZ && !holdingC)) {
              moveId = 'rainbow';
              moveName = '레인보우 플릭';
              moveIcon = '🌈';
              skillDur = 0.74;
            } else if (holdingZ || (isElastico && !holdingC && dotForward > -0.35)) {
              moveId = 'elastico';
              moveName = '엘라스티코';
              moveIcon = '⚡';
              skillDur = 0.48;
            } else if (holdingC || (len > 0.1 && dotForward < -0.35)) {
              moveId = 'roulette';
              moveName = '마르세유 턴 (360°)';
              moveIcon = '🌪️';
              skillDur = 0.64;
            } else if (len > 0.1 && Math.abs(dotForward) < 0.48) {
              moveId = 'stepover';
              moveName = '스텝오버 컷인';
              moveIcon = '🌀';
              skillDur = 0.58;
            } else {
              moveId = 'ball-roll';
              moveName = '볼 롤';
              moveIcon = '🎯';
              skillDur = 0.46;
            }

            // Use player's current facing for in-place/pivot moves, or steered direction for exit burst!
            const baseDirX = moveId === 'roulette' || moveId === 'stepover' || moveId === 'elastico' ? faceX : dx;
            const baseDirZ = moveId === 'roulette' || moveId === 'stepover' || moveId === 'elastico' ? faceZ : dz;
            const bLen = Math.hypot(baseDirX, baseDirZ) || 1;
            const sDirX = baseDirX / bLen;
            const sDirZ = baseDirZ / bLen;

            controlled.activeSkill = moveId;
            controlled.skillDuration = skillDur;
            controlled.skillTimer = skillDur;
            controlled.skillDirX = sDirX;
            controlled.skillDirZ = sDirZ;
            controlled.skillSide = steerSide;
            controlled.skillTouchMask = 0;
            controlled.rotY = Math.atan2(sDirX, sDirZ);
            controlled.stamina = Math.max(0, controlled.stamina - stamCost);
            controlled.anim = `skill-${moveId}` as AnimationState;
            controlled.animTimer = skillDur + 0.04;

            setSkillCallout(`${moveIcon} ${moveName}!`);
            if (moveId === 'rainbow' || moveId === 'elastico' || moveId === 'roulette') {
              footballAudio.playCrowdOle();
            }
            broadcastCommentary.trigger('skill', {
              player: getPlayerName(controlled.data, store.useRealNames),
              skillName: moveName,
            });

            // Ankle-breaker reaction on nearby defenders (wrong-footed in the fake direction!)
            const stunRadius = isTrickster || moveId === 'rainbow' ? 4.6 : isElastico || moveId === 'elastico' ? 4.0 : 3.3;
            const stunDur = isTrickster || moveId === 'rainbow' ? 0.92 : moveId === 'elastico' || moveId === 'roulette' ? 0.74 : 0.56;
            const fakeSideX = -sDirZ * steerSide;
            const fakeSideZ = sDirX * steerSide;
            for (const opp of playersRef.current) {
              if (
                opp.team !== controlled.team &&
                Math.hypot(opp.x - controlled.x, opp.z - controlled.z) < stunRadius
              ) {
                opp.stunTimer = stunDur;
                opp.anim = 'disappointed';
                opp.animTimer = stunDur;
                // Wrong-foot defender slightly toward the fake side!
                opp.vx = fakeSideX * 2.8;
                opp.vz = fakeSideZ * 2.8;
              }
            }
          }
        } else if (key === 'q') {
          // Trigger nearest attacking teammate forward run
          let bestMate: RuntimePlayer | null = null;
          let bestDist = Infinity;
          for (const m of playersRef.current) {
            if (m.team === activeUserTeam && m.id !== controlled.id && m.rolePos !== 'GK' && !m.sentOff) {
              const d = Math.hypot(m.x - controlled.x, m.z - controlled.z);
              const ahead = activeUserTeam === 'home' ? m.x >= controlled.x - 8 : m.x <= controlled.x + 8;
              if (d < bestDist && ahead) {
                bestDist = d;
                bestMate = m;
              }
            }
          }
          if (bestMate) {
            bestMate.isMakingRun = true;
            bestMate.runTimer = 3.2;
            setSkillCallout(
              `⚡ ${getPlayerName(bestMate.data, store.useRealNames)} 뒷공간 침투 시작! 지금 W 스루패스!`
            );
            footballAudio.playPassStreakChime(5);
          }
        }
      } else {
        // Input Buffering (0.28s): buffer S/W/D just before ball arrives for crisp zero-lag one-touch plays!
        // (Do NOT buffer 'a' here so pressing A for a defensive slide tackle never accidentally lobs the ball away!)
        if ((key === 's' || key === 'w' || key === 'd') && !carrierIdRef.current) {
          const bpBuf = ballBodyRef.current?.translation();
          const isIncoming =
            passTargetRef.current?.receiverId === controlled.id ||
            (bpBuf && Math.hypot(controlled.x - bpBuf.x, controlled.z - bpBuf.z) < 6.8);
          if (isIncoming) {
            inputBufferRef.current = {
              key,
              holdingQ: keysRef.current.has('q'),
              holdingZ: keysRef.current.has('z'),
              holdingC: keysRef.current.has('c') || keysRef.current.has('shift'),
              holdingX: keysRef.current.has('x'),
              timer: 0.28,
            };
          }
        }
        // Defensive / Loose Airborne Ball Controls (Header, Volley, Overhead Kick, Tackle!)
        if (key === 's') {
          const bp = ballBodyRef.current?.translation();
          // Airborne Headed Pass / Diving Header Pass when pressing S near an airborne ball!
          if (bp && !carrierIdRef.current && bp.y >= 0.62 && Math.hypot(controlled.x - bp.x, controlled.z - bp.z) < 3.4) {
            const dAirS = Math.hypot(controlled.x - bp.x, controlled.z - bp.z);
            const [ix, iz] = getInputVector();
            const useDivePass = bp.y <= 1.55 && (dAirS >= 1.45 || bp.y <= 1.15);
            performKick(controlled, 'header-pass', 0.68, ix, iz, {
              spawnAtSpot: [bp.x, bp.z],
              divingHeader: useDivePass,
            });
            return;
          }
          if (store.matchConfig.mode !== 'player-career') {
            const bPosNow = bp ?? { x: 0, z: 0 };
            const ownGoalX = activeUserTeam === 'home' ? -HALF_LENGTH : HALF_LENGTH;
            const oppGoalDir = activeUserTeam === 'home' ? 1 : -1;
            let bestSwitch: RuntimePlayer | null = null;
            let bestScore = Infinity;
            for (const p of playersRef.current) {
              if (p.team === activeUserTeam && p.rolePos !== 'GK' && !p.sentOff && p.id !== controlled.id) {
                const distBall = Math.hypot(p.x - bPosNow.x, p.z - bPosNow.z);
                // Smart Defensive Cursor Scoring: prefer goal-side & passing-lane interceptors over beaten chasers!
                const isGoalSide =
                  activeUserTeam === 'home' ? p.x <= bPosNow.x + 2.2 : p.x >= bPosNow.x - 2.2;
                const betweenGoalAndBall =
                  Math.abs(p.x - ownGoalX) < Math.abs(bPosNow.x - ownGoalX) + 2.5 &&
                  Math.abs(p.z - bPosNow.z * 0.72) < 9.5;
                // Check if player sits near a dangerous forward passing lane from ball
                const nearPassLane =
                  (p.x - bPosNow.x) * -oppGoalDir > 1.5 &&
                  (p.x - bPosNow.x) * -oppGoalDir < 16 &&
                  Math.abs(p.z - bPosNow.z) < 6.5;
                const score =
                  distBall +
                  (isGoalSide ? -4.4 : 3.8) +
                  (betweenGoalAndBall ? -2.2 : 0) +
                  (nearPassLane ? -2.4 : 0);
                if (score < bestScore) {
                  bestScore = score;
                  bestSwitch = p;
                }
              }
            }
            if (bestSwitch) controlledIdRef.current = bestSwitch.id;
          }
        } else if (key === 'w') {
          gkChargeRef.current = true;
        } else if (key === 'a' || code === 'Space') {
          const bp = ballBodyRef.current?.translation();
          // Airborne Headed Clearance when pressing A near a high ball!
          if (
            key === 'a' &&
            bp &&
            !carrierIdRef.current &&
            bp.y >= 0.85 &&
            Math.hypot(controlled.x - bp.x, controlled.z - bp.z) < 3.4
          ) {
            const [ix, iz] = getInputVector();
            performKick(controlled, 'header-pass', 0.9, ix || 1, iz, { spawnAtSpot: [bp.x, bp.z] });
            return;
          }
          if (controlled.slideTimer <= 0 && controlled.stunTimer <= 0) {
            inputBufferRef.current = null;
            const [ix, iz] = getInputVector();
            const len = Math.hypot(ix, iz);
            let dx = len > 0.1 ? ix / len : Math.sin(controlled.rotY);
            let dz = len > 0.1 ? iz / len : Math.cos(controlled.rotY);

            // Smart FC Online Slide Aim-Assist: gently home toward ball/carrier within 8.5m unless aiming away!
            if (bp) {
              const bx = bp.x - controlled.x;
              const bz = bp.z - controlled.z;
              const bDist = Math.hypot(bx, bz);
              if (bDist > 0.2 && bDist < 8.5) {
                const ndx = bx / bDist;
                const ndz = bz / bDist;
                const dot = dx * ndx + dz * ndz;
                if (len <= 0.1) {
                  dx = ndx;
                  dz = ndz;
                } else if (dot > 0.25) {
                  const mx = dx * 0.55 + ndx * 0.45;
                  const mz = dz * 0.55 + ndz * 0.45;
                  const mLen = Math.hypot(mx, mz) || 1;
                  dx = mx / mLen;
                  dz = mz / mLen;
                }
              }
            }

            const isSlideMaster = hasTrait(controlled.traits, 'slide-master');
            const slideSpd = isSlideMaster ? 16.4 : 13.8;
            const slideDur = isSlideMaster ? 0.68 : 0.62;
            controlled.vx = dx * slideSpd;
            controlled.vz = dz * slideSpd;
            controlled.rotY = Math.atan2(dx, dz);
            controlled.anim = 'slide';
            controlled.slideTimer = slideDur;
            controlled.animTimer = slideDur;
            footballAudio.playTackle();
            triggerTurfBurst(controlled.x, 0.06, controlled.z, 'slide', dx, dz);
          }
        } else if (key === 'r') {
          // Double-tap R (or press R near any airborne ball!) -> instant 3D Acrobatic Overhead Bicycle Kick!
          const bp = ballBodyRef.current?.translation();
          if (bp && !carrierIdRef.current) {
            const dist = Math.hypot(controlled.x - bp.x, controlled.z - bp.z);
            const reach = hasTrait(controlled.traits, 'acrobatic') ? 5.2 : 3.6;
            if (dist < reach && (bp.y >= 0.32 || selfFlickTimerRef.current > 0)) {
              const [ix, iz] = getInputVector();
              selfFlickTimerRef.current = 0;
              performKick(controlled, 'acrobatic-kick', 0.92, ix, iz, {
                spawnAtSpot: [bp.x, bp.z],
              });
              return;
            }
          }
        } else if (key === 'd') {
          const bp = ballBodyRef.current?.translation();
          if (bp) {
            const dist = Math.hypot(controlled.x - bp.x, controlled.z - bp.z);

            // 🔫 ONE-TOUCH LASER SHOOTER: Pressing D directly as a Through Pass arrives -> INSTANT LASER BEAM!
            if (
              !carrierIdRef.current &&
              passTargetRef.current?.isThrough &&
              passTargetRef.current.team === controlled.team &&
              dist < 3.6 &&
              hasTrait(controlled.traits, 'laser-shooter')
            ) {
              const [ix, iz] = getInputVector();
              passTargetRef.current = null;
              performKick(controlled, 'shoot', 0.95, ix, iz, {
                spawnAtSpot: [bp.x, bp.z],
                forceAfterThroughPass: true,
              });
              return;
            }

            const holdingAcroKey =
              keysRef.current.has('c') || keysRef.current.has('shift') || keysRef.current.has('q');
            const hasAcro = hasTrait(controlled.traits, 'acrobatic');
            const hasHdr = hasTrait(controlled.traits, 'power-header');
            const hasPoacher = hasTrait(controlled.traits, 'cross-poacher');
            // True physical standing/jumping reach vs horizontal Diving Header stretch reach!
            const aerialReach = hasAcro ? 1.65 : hasPoacher ? 1.55 : hasHdr ? 1.48 : 1.35;
            const divingHeaderReach = hasPoacher ? 3.35 : hasHdr ? 3.15 : 2.85;

            if (
              !carrierIdRef.current &&
              bp.y <= 2.45 &&
              ((dist < aerialReach && (bp.y >= 0.34 || selfFlickTimerRef.current > 0)) ||
                (dist < divingHeaderReach && bp.y >= 0.56 && bp.y <= 1.72))
            ) {
              const [ix, iz] = getInputVector();
              // 1) R self-flick OR C/Shift/Q + D OR Acrobatic trait player on ANY airborne ball -> 3D ACROBATIC OVERHEAD BICYCLE KICK!
              if (
                dist < aerialReach + 0.45 &&
                (selfFlickTimerRef.current > 0 ||
                  holdingAcroKey ||
                  (hasAcro && bp.y >= 0.42 && (!hasHdr || bp.y < 1.65)))
              ) {
                selfFlickTimerRef.current = 0;
                performKick(controlled, 'acrobatic-kick', 0.92, ix, iz, {
                  spawnAtSpot: [bp.x, bp.z],
                });
                return;
              }
              // 2) Horizontal 3D DIVING HEADER on low/mid crosses or stretching into a cross!
              const wantDivingHeader =
                bp.y >= 0.56 &&
                bp.y <= 1.72 &&
                (dist >= 1.22 || bp.y <= 1.24 || (hasPoacher && bp.y <= 1.55));
              if (wantDivingHeader) {
                // Launch player horizontally toward the ball's strike point!
                const bx = bp.x - controlled.x;
                const bz = bp.z - controlled.z;
                const bd = Math.hypot(bx, bz) || 1;
                controlled.x += (bx / bd) * Math.min(0.65, bd * 0.35);
                controlled.z += (bz / bd) * Math.min(0.65, bd * 0.35);
                performKick(controlled, 'header-shot', 0.92, ix, iz, {
                  spawnAtSpot: [bp.x, bp.z],
                  divingHeader: true,
                });
                return;
              }
              // 3) High airborne ball (y >= 0.88m) -> 3D JUMPING HEADER SHOT!
              if (bp.y >= 0.88) {
                performKick(controlled, 'header-shot', 0.86, ix, iz, {
                  spawnAtSpot: [bp.x, bp.z],
                });
                return;
              }
              // 4) Waist-height ball (0.34m <= y < 0.88m) -> CRISP DIRECT VOLLEY!
              performKick(controlled, 'volley', 0.84, ix, iz, {
                spawnAtSpot: [bp.x, bp.z],
              });
              return;
            }

            // Otherwise, Standing Tackle (uses real `tackle` mocap animation + live commentary!)
            const isBrickWall = hasTrait(controlled.traits, 'brick-wall');
            const tackleReach = isBrickWall ? 3.1 : 2.3;
            controlled.anim = 'tackle';
            controlled.animTimer = 0.36;
            const prevCarrier = playersRef.current.find((p) => p.id === carrierIdRef.current);
            if (dist < tackleReach) {
              if (prevCarrier && prevCarrier.team !== controlled.team) {
                // Bruiser resists tackles!
                if (hasTrait(prevCarrier.traits, 'bruiser') && Math.random() < 0.5) {
                  controlled.stunTimer = 0.4;
                  setSkillCallout('🦏 상대 탱크 피지컬 돌파!');
                  return;
                }
                prevCarrier.stunTimer = 0.48;
              }
              carrierIdRef.current = controlled.id;
              lastTouchPlayerRef.current = controlled;
              lastTouchTeamRef.current = controlled.team;
              controlled.matchRating = Math.min(10, controlled.matchRating + 0.18);
              footballAudio.playTackle();
              broadcastCommentary.trigger('tackle', {
                player: getPlayerName(controlled.data, store.useRealNames),
              });
              if (isBrickWall) setSkillCallout('🛡️ 통곡의 벽 클린 태클!');
              store.updateStats((st) => ({
                ...st,
                homeTackles: controlled.team === 'home' ? st.homeTackles + 1 : st.homeTackles,
                awayTackles: controlled.team === 'away' ? st.awayTackles + 1 : st.awayTackles,
              }));
            } else if (
              prevCarrier &&
              prevCarrier.team !== controlled.team &&
              Math.hypot(controlled.x - prevCarrier.x, controlled.z - prevCarrier.z) < 1.45 &&
              foulCooldownRef.current <= 0 &&
              Math.random() < (isBrickWall ? 0.12 : 0.36)
            ) {
              triggerFoul(controlled, prevCarrier, false);
              return;
            }
          }
        } else if (key === 'q') {
          const bp = ballBodyRef.current?.translation() ?? { x: 0, z: 0 };
          let best: RuntimePlayer | null = null;
          let bestD = Infinity;
          for (const p of playersRef.current) {
            if (p.team === activeUserTeam && p.id !== controlled.id && p.rolePos !== 'GK' && !p.sentOff) {
              const d = Math.hypot(p.x - bp.x, p.z - bp.z);
              if (d < bestD) {
                bestD = d;
                best = p;
              }
            }
          }
          secondPressIdRef.current = best ? best.id : null;
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      const key = normalizeKey(code, e.key);
      keysRef.current.delete(code);
      keysRef.current.delete(key);

      if (key === 'w') gkChargeRef.current = false;
      if (key === 'q') secondPressIdRef.current = null;

      const cs = chargeStateRef.current;
      const isShotAction =
        cs.action === 'shoot' ||
        cs.action === 'finesse' ||
        cs.action === 'power-shot' ||
        cs.action === 'chip-shot' ||
        cs.action === 'low-driven';

      if (
        cs.active &&
        cs.action !== 'none' &&
        ((key === 's' && (cs.action === 'pass' || cs.action === 'one-two')) ||
          (key === 'w' && (cs.action === 'through' || cs.action === 'lob-through')) ||
          (key === 'a' && cs.action === 'lob') ||
          (key === 'd' && isShotAction))
      ) {
        const controlled = playersRef.current.find((p) => p.id === controlledIdRef.current);
        if (controlled && carrierIdRef.current === controlled.id) {
          const [ix, iz] = getInputVector();
          performKick(controlled, cs.action, cs.charge, ix, iz);
        }
        chargeStateRef.current = { active: false, action: 'none', charge: 0 };
      }
    };

    const onBlur = () => {
      keysRef.current.clear();
      chargeStateRef.current = { active: false, action: 'none', charge: 0 };
      gkChargeRef.current = false;
      secondPressIdRef.current = null;
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        keysRef.current.clear();
        const st = useGameStore.getState();
        if (st.matchPhase === 'playing') {
          st.setMatchPhase('paused');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [matchSessionId]);

  const triggerFoul = (
    offender: RuntimePlayer,
    victim: RuntimePlayer,
    isSevere: boolean,
    skipAdvantage = false,
    overrideSpot?: [number, number]
  ) => {
    const store = useGameStore.getState();
    foulCooldownRef.current = 4.0;
    const inBox = isInsidePenaltyBox(victim.x, victim.z, offender.team);
    const restartTeam = offender.team === 'home' ? 'away' : 'home';

    // Attacking Advantage Rule: if fouled in an attacking situation outside the penalty box
    // and not a guaranteed red-card offense, let play continue with Referee Advantage gesture!
    const attackDir = victim.team === 'home' ? 1 : -1;
    const isAttackingPos = victim.x * attackDir > -8;
    const hasSupportTeammate = playersRef.current.some(
      (pl) =>
        pl.team === victim.team &&
        pl.id !== victim.id &&
        pl.rolePos !== 'GK' &&
        !pl.sentOff &&
        Math.hypot(pl.x - victim.x, pl.z - victim.z) < 15
    );
    const wouldBeStraightRed = offender.yellowCards >= 1 || (isSevere && Math.random() < 0.24);
    if (!skipAdvantage && !inBox && isAttackingPos && hasSupportTeammate && !wouldBeStraightRed) {
      advantageRef.current = {
        active: true,
        timer: 4.2,
        victimTeam: victim.team,
        offenderId: offender.id,
        victimId: victim.id,
        isSevere,
        spot: [
          Math.max(-HALF_LENGTH + 4, Math.min(HALF_LENGTH - 4, victim.x)),
          Math.max(-HALF_WIDTH + 3, Math.min(HALF_WIDTH - 3, victim.z)),
        ],
        pendingCard: isSevere || Math.random() < 0.42 ? 'yellow' : 'none',
      };
      refereeRenderRef.current.anim = 'advantage';
      setSkillCallout('✋ 어드밴티지 (ADVANTAGE)! 공격 흐름 유지 — 계속 플레이!');
      store.setBanner('✋ ADVANTAGE', '공격 상황 어드밴티지 적용! 흐름을 끊지 않고 진행합니다');
      bannerClearTimerRef.current = 2.4;
      return;
    }

    advantageRef.current = null;
    footballAudio.playWhistle('long');
    offender.anim = 'appeal';
    offender.animTimer = 2.4;
    offender.rotY = Math.atan2(
      refereeRenderRef.current.x - offender.x,
      refereeRenderRef.current.z - offender.z
    );
    // Derby Heated Face-to-Face Confrontation after severe fouls!
    if (derbyNameRef.current && isSevere) {
      offender.anim = 'confront';
      offender.animTimer = 2.2;
      victim.anim = 'confront';
      victim.animTimer = 2.2;
      offender.rotY = Math.atan2(victim.x - offender.x, victim.z - offender.z);
      victim.rotY = Math.atan2(offender.x - victim.x, offender.z - victim.z);
      setSkillCallout(`⚡ ${derbyNameRef.current} 신경전 발발! 양 선수 정면 대치!`);
    }
    const minute = Math.max(
      1,
      Math.min(
        90,
        Math.floor((localElapsedRef.current / store.matchConfig.halfDurationSec) * 45) +
          (store.half === 2 ? 45 : 0)
      )
    );

    store.updateStats((st) => ({
      ...st,
      homeFouls: offender.team === 'home' ? st.homeFouls + 1 : st.homeFouls,
      awayFouls: offender.team === 'away' ? st.awayFouls + 1 : st.awayFouls,
    }));

    // Determine referee verdict: verbal warning, yellow card, or red card!
    let verdict: 'warning' | 'yellow' | 'red' = 'warning';
    if (isSevere || Math.random() < 0.52) {
      const isRed = offender.yellowCards + 1 >= 2 || (isSevere && Math.random() < 0.24);
      verdict = isRed ? 'red' : 'yellow';
    }

    // Start On-Pitch Referee Approach -> Close-Up Card Reveal -> Official Booking Sequence!
    refFoulSeqRef.current = {
      stage: 'approach',
      offenderId: offender.id,
      offenderX: offender.x,
      offenderZ: offender.z,
      verdict,
      verdictTimer: verdict === 'warning' ? 1.45 : 2.35,
      applied: false,
      inBox,
      minute,
    };
    refereeRenderRef.current.anim = 'whistle';

    const spot: [number, number] =
      overrideSpot ??
      (inBox
        ? [
            offender.team === 'home'
              ? -HALF_LENGTH + PENALTY_SPOT_DIST
              : HALF_LENGTH - PENALTY_SPOT_DIST,
            0,
          ]
        : [
            Math.max(-HALF_LENGTH + 4, Math.min(HALF_LENGTH - 4, victim.x)),
            Math.max(-HALF_WIDTH + 3, Math.min(HALF_WIDTH - 3, victim.z)),
          ]);
    const spType: SetPieceType = inBox ? 'penalty' : 'freekick';
    store.setSetPiece(spType, restartTeam, spot);
    store.setMatchPhase('set-piece');
    store.setBanner(
      inBox ? 'PENALTY KICK!' : 'FOUL · 주심 판정 중',
      `${getPlayerName(offender.data, store.useRealNames)} 반칙 — 주심이 다가갑니다...`
    );
    const activeUserTeam = store.matchConfig.userTeam ?? 'home';
    setPieceTimerRef.current = restartTeam === activeUserTeam ? 8.0 : 1.75;
    setPieceTriggerRef.current = 'none';
    setPieceWallPlacedRef.current = false;
    const goalTargetX = restartTeam === 'home' ? HALF_LENGTH : -HALF_LENGTH;
    const dx = goalTargetX - spot[0];
    const dz = -spot[1];
    const dLen = Math.hypot(dx, dz) || 1;
    setPieceAimRef.current = [dx / dLen, dz / dLen];
    resetBallAt(spot[0], BALL_RADIUS + 0.05, spot[1]);
  };

  useFrame((_, rawDelta) => {
    const store = useGameStore.getState();
    const paceMult =
      store.gameSpeed === 'simulation' ? 0.9 : store.gameSpeed === 'arcade' ? 1.14 : 1.0;
    const dt = Math.min(0.045, rawDelta * paceMult);
    const phase = store.matchPhase;
    const players = playersRef.current;
    const body = ballBodyRef.current;
    if (!body) return;

    // Poll hardware Xbox/PS5/USB Gamepad once per frame (zero GC allocations!)
    const gp = gamepadBridge.poll();
    stadiumFx.gamepadConnected = gp.connected;

    const isOnlinePvP = store.matchConfig.mode === 'online-pvp' && onlineRuntime.active;
    const isOnlineHost = isOnlinePvP && onlineRuntime.role === 'host';
    const isOnlineGuest = isOnlinePvP && onlineRuntime.role === 'guest';

    // Host: auto-switch Guest's active Away player whenever an Away player wins possession!
    if (isOnlineHost && carrierIdRef.current) {
      const carObj = players.find((pl) => pl.id === carrierIdRef.current);
      if (carObj && carObj.team === 'away' && carObj.rolePos !== 'GK') {
        guestControlledIdRef.current = carObj.id;
      }
    }

    // Pause cleanly if online opponent disconnected (15s reconnect grace window) or match aborted!
    if (isOnlinePvP && (onlineRuntime.opponentDisconnected || onlineRuntime.abortReason)) {
      return;
    }

    // =========================================================================
    // ONLINE PVP GUEST MODE: 30Hz Input Stream + 60fps Interpolated 3D Rendering
    // =========================================================================
    if (isOnlineGuest) {
      if (stadiumFx.introFlyInTimer > 0) {
        stadiumFx.introFlyInTimer = Math.max(0, stadiumFx.introFlyInTimer - dt);
      }
      guestInputAccumRef.current += rawDelta;
      if (guestInputAccumRef.current >= 0.033) {
        guestInputAccumRef.current = 0;
        const kset = keysRef.current;
        const kbMx = (kset.has('ArrowRight') ? 1 : 0) - (kset.has('ArrowLeft') ? 1 : 0);
        const kbMz = (kset.has('ArrowDown') ? 1 : 0) - (kset.has('ArrowUp') ? 1 : 0);
        const mx = Math.abs(gp.moveX) > 0.12 ? gp.moveX : kbMx;
        const mz = Math.abs(gp.moveZ) > 0.12 ? gp.moveZ : kbMz;
        multiplayerClient.sendGuestInput({
          seq: ++guestInputSeqRef.current,
          moveX: mx,
          moveZ: mz,
          sprint: gp.sprint || kset.has('ShiftLeft') || kset.has('ShiftRight') || kset.has('shift'),
          holdingZ: gp.holdingZ || kset.has('z'),
          holdingC: gp.holdingC || kset.has('c') || kset.has('shift'),
          holdingQ: gp.holdingQ || kset.has('q'),
          kickTrigger: 'none',
          kickPower: 0.55,
          tackleTrigger: false,
          slideTrigger: false,
          switchTrigger: false,
          skillTrigger: false,
        });
      }

      // Drain discrete audio/SFX network events sent by Host
      while (onlineRuntime.eventQueue.length > 0) {
        const evt = onlineRuntime.eventQueue.shift()!;
        if (evt.kind === 'kick' && evt.sound) {
          if (evt.sound === 'power') footballAudio.playKick('power');
          else if (evt.sound === 'chip') footballAudio.playKick('chip');
          else if (evt.sound === 'pass') footballAudio.playKick('pass');
          else footballAudio.playKick('shoot');
        } else if (evt.kind === 'whistle') {
          footballAudio.playWhistle(evt.sound === 'long' ? 'long' : 'short');
        } else if (evt.kind === 'goal') {
          footballAudio.playGoalRoar();
          stadiumFx.goalLedTimer = 4.2;
          stadiumFx.crowdExcitement = 1.0;
        } else if (evt.kind === 'callout' && evt.text) {
          setSkillCallout(evt.text);
        } else if (evt.kind === 'emote') {
          footballAudio.playTimedFinishChime();
        }
      }

      const sampled = sampleInterpolatedHostState(performance.now());
      if (sampled) {
        const { snap, ballX, ballY, ballZ, ballVx, ballVz, players: netPlayers } = sampled;
        body.setTranslation({ x: ballX, y: ballY, z: ballZ }, true);
        // Zero local Rapier velocity on Guest so gravity never fights 60fps interpolated host snapshots!
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        stadiumFx.ballX = ballX;
        stadiumFx.ballY = ballY;
        stadiumFx.ballZ = ballZ;
        stadiumFx.liveHomeScore = snap.homeScore;
        stadiumFx.liveAwayScore = snap.awayScore;

        // Keep on-pitch referee smoothly tracking the ball on Guest's screen!
        const gRef = refereeRenderRef.current;
        const gTargetRefX = THREE.MathUtils.clamp(ballX * 0.85 - Math.sign(ballX || 1) * 5.2, -HALF_LENGTH + 6, HALF_LENGTH - 6);
        const gTargetRefZ = THREE.MathUtils.clamp(ballZ * 0.65 + (ballZ >= 0 ? -8.2 : 8.2), -HALF_WIDTH + 4, HALF_WIDTH - 4);
        const grdx = gTargetRefX - gRef.x;
        const grdz = gTargetRefZ - gRef.z;
        const grDist = Math.hypot(grdx, grdz);
        if (grDist > 1.4) {
          const gSpd = Math.min(7.2, grDist * 1.6);
          gRef.x += (grdx / grDist) * gSpd * dt;
          gRef.z += (grdz / grDist) * gSpd * dt;
          gRef.rotY = Math.atan2(grdx, grdz);
          gRef.speed = gSpd;
          gRef.anim = gSpd > 6 ? 'sprint' : 'jog';
        } else {
          gRef.speed = 0;
          gRef.rotY = Math.atan2(ballX - gRef.x, ballZ - gRef.z);
          gRef.anim = 'idle';
        }

        for (let i = 0; i < players.length && i < netPlayers.length; i++) {
          const np = netPlayers[i];
          const pl = players[i];
          pl.x = np.x;
          pl.z = np.z;
          pl.rotY = np.rotY;
          pl.anim = np.anim;
          pl.stamina = np.stamina;
          const rr = renderRefs.current[i]?.current;
          if (rr) {
            rr.x = np.x;
            rr.z = np.z;
            rr.rotY = np.rotY;
            rr.speed = np.speed;
            rr.anim = np.anim;
            rr.stamina = np.stamina;
            rr.dirtLevel = np.dirt;
            rr.isControlled = i === snap.awayControlledIdx;
            rr.isActiveCarrier = i === snap.carrierIdx;
          }
        }

        const myCtrl = players[snap.awayControlledIdx] ?? players[21] ?? players[0];
        cameraFocusRef.current.ballX = ballX;
        cameraFocusRef.current.ballY = ballY;
        cameraFocusRef.current.ballZ = ballZ;
        cameraFocusRef.current.ballVx = ballVx;
        cameraFocusRef.current.ballVz = ballVz;
        cameraFocusRef.current.targetPlayerX = myCtrl.x;
        cameraFocusRef.current.targetPlayerZ = myCtrl.z;
        cameraFocusRef.current.targetPlayerRotY = myCtrl.rotY;
        cameraFocusRef.current.matchPhase = snap.phase;
        cameraFocusRef.current.setPieceType = snap.setPiece;
        cameraFocusRef.current.scorerX = ballX;
        cameraFocusRef.current.scorerZ = ballZ;
        cameraFocusRef.current.celebStyle = snap.phase === 'goal-celebration' ? 'siu' : undefined;
        cameraFocusRef.current.cameraMode = store.cameraMode;
        cameraFocusRef.current.userAttackDir = -1;

        guestHudSyncAccumRef.current += rawDelta;
        if (guestHudSyncAccumRef.current >= 0.08) {
          guestHudSyncAccumRef.current = 0;
          store.syncOnlineHudState({
            matchPhase: snap.phase,
            half: snap.half,
            elapsedSec: snap.elapsedSec,
            homeScore: snap.homeScore,
            awayScore: snap.awayScore,
            setPiece: snap.setPiece,
            setPieceTeam: snap.setPieceTeam,
            setPieceSpot: snap.setPieceSpot,
            bannerText: snap.bannerText,
            bannerSubtext: snap.bannerSubtext,
          });
          store.updateSnapshot({
            ...store.snapshot,
            ballX,
            ballY,
            ballZ,
            controlledPlayerId: myCtrl.id,
            controlledPlayerName: getPlayerName(myCtrl.data, store.useRealNames),
            controlledPlayerNumber: myCtrl.data.number,
            controlledPlayerData: myCtrl.data,
            controlledStamina: myCtrl.stamina,
            controlledTraits: myCtrl.traits,
            players: players.map((p, i) => ({
              id: p.id,
              team: p.team,
              x: p.x,
              z: p.z,
              number: p.data.number,
              isControlled: i === snap.awayControlledIdx,
              sentOff: p.sentOff,
            })),
          });
        }
      }
      return;
    }

    // =========================================================================
    // ONLINE PVP HOST MODE: 25Hz Authoritative State Broadcast (ALL match phases!)
    // =========================================================================
    if (isOnlineHost) {
      // Drain incoming Guest emote sound notifications on Host
      while (onlineRuntime.eventQueue.length > 0) {
        const evt = onlineRuntime.eventQueue.shift()!;
        if (evt.kind === 'emote') {
          footballAudio.playTimedFinishChime();
        }
      }
      hostStateAccumRef.current += rawDelta;
      if (hostStateAccumRef.current >= 0.04) {
        hostStateAccumRef.current = 0;
        const curBPos = body.translation();
        const curBVel = body.linvel();
        const hCtrlIdx = Math.max(0, players.findIndex((p) => p.id === controlledIdRef.current));
        const aCtrlIdx = Math.max(0, players.findIndex((p) => p.id === guestControlledIdRef.current));
        const carIdx = carrierIdRef.current ? players.findIndex((p) => p.id === carrierIdRef.current) : -1;
        const r2 = (n: number) => Math.round(n * 100) / 100;
        const hostSnap: HostStateSnapshot = {
          seq: ++hostStateSeqRef.current,
          ts: performance.now(),
          phase: store.matchPhase,
          half: store.half,
          elapsedSec: localElapsedRef.current,
          homeScore: store.homeScore,
          awayScore: store.awayScore,
          setPiece: store.setPiece,
          setPieceTeam: store.setPieceTeam,
          setPieceSpot: store.setPieceSpot,
          bannerText: store.bannerText,
          bannerSubtext: store.bannerSubtext,
          ball: [r2(curBPos.x), r2(curBPos.y), r2(curBPos.z), r2(curBVel.x), r2(curBVel.y), r2(curBVel.z)],
          homeControlledIdx: hCtrlIdx,
          awayControlledIdx: aCtrlIdx,
          carrierIdx: carIdx,
          players: players.map((p) => [
            r2(p.x),
            r2(p.z),
            r2(p.rotY),
            r2(Math.hypot(p.vx, p.vz)),
            encodeAnimIdx(p.anim),
            Math.round(p.stamina),
            r2(p.dirtLevel ?? 0),
          ]),
        };
        multiplayerClient.sendHostState(hostSnap);
      }
    }

    if (skillCalloutRef.current.timer > 0) {
      skillCalloutRef.current.timer -= dt;
      if (skillCalloutRef.current.timer <= 0) skillCalloutRef.current.text = null;
    }

    if (bannerClearTimerRef.current > 0 && phase === 'playing') {
      bannerClearTimerRef.current -= dt;
      if (bannerClearTimerRef.current <= 0 && store.bannerText) {
        store.setBanner(null, null);
      }
    }

    if (setPieceGraceTimerRef.current > 0) {
      setPieceGraceTimerRef.current = Math.max(0, setPieceGraceTimerRef.current - dt);
    }

    if (stadiumFx.introFlyInTimer > 0 && phase !== 'paused') {
      stadiumFx.introFlyInTimer = Math.max(0, stadiumFx.introFlyInTimer - dt);
    }

    // Live 60,000-seat procedural stadium crowd murmur & rainy patter swell!
    footballAudio.updateCrowdAmbience(
      phase === 'paused' ? 0 : phase === 'goal-celebration' ? 1.0 : stadiumFx.crowdExcitement,
      store.matchConfig.weather === 'rain'
    );

    // Detect Halftime -> 2nd Half Kickoff transition immediately (before set-piece return!)
    if (store.half !== lastHalfRef.current) {
      lastHalfRef.current = store.half;
      localElapsedRef.current = 0;
      const talk = store.halftimeTalk;
      const boost = talk === 'encourage' ? 28 : talk === 'criticize' ? 18 : 22;
      const uTeamNow = store.matchConfig.userTeam ?? 'home';
      for (const pl of players) {
        if (pl.team === uTeamNow) {
          pl.stamina = Math.min(100, pl.stamina + boost);
        }
      }
      arrangeForKickoff('away');
    }

    // Hide set-piece aiming arrow outside set-piece phase
    const activeUserTeam = store.matchConfig.userTeam ?? 'home';
    const activeAiTeam: 'home' | 'away' = activeUserTeam === 'home' ? 'away' : 'home';
    // Save 3D Highlight Clip on demand ([P] key or HUD button!)
    if (store.saveHighlightRequest !== prevSaveClipReqRef.current) {
      prevSaveClipReqRef.current = store.saveHighlightRequest;
      if (replayBufferRef.current.length > 15) {
        const minNow = Math.max(
          1,
          Math.min(
            90,
            Math.floor((localElapsedRef.current / Math.max(1, store.matchConfig.halfDurationSec)) * 45) +
              (store.half === 2 ? 45 : 0)
          )
        );
        const sampled = replayBufferRef.current.filter((_, idx) => idx % 2 === 0).slice(-75);
        store.addHighlightClip({
          id: `clip-${Date.now()}`,
          title: `${homeClub.shortName} ${store.homeScore}:${store.awayScore} ${awayClub.shortName} (${minNow}' 명장면)`,
          tag: store.lastGoal ? `⚽ ${store.lastGoal.scorerName}` : '🎬 하이라이트',
          homeClubId: homeClub.id,
          awayClubId: awayClub.id,
          scoreText: `${store.homeScore} - ${store.awayScore}`,
          minute: minNow,
          createdAt: Date.now(),
          frames: sampled,
        });
        setSkillCallout(`🎬 명장면 클립 저장 완료! (${minNow}' · 메인 갤러리에서 다시보기)`);
      }
    }

    // Process User Live Substitution Request immediately (works even while paused or at halftime!)
    if (store.pendingSubstitution) {
      const sub = store.pendingSubstitution;
      store.clearPendingSubstitution();
      const target = players.find((pl) => pl.id === sub.outRuntimeId);
      if (target && !target.sentOff) {
        const outNum = target.data.number;
        const outName = getPlayerName(target.data, store.useRealNames);
        const inName = getPlayerName(sub.inPlayer, store.useRealNames);
        let armbandHandover: string | undefined;
        if (target.isCaptain) {
          target.isCaptain = false;
          const viceCap = players
            .filter(
              (pl) =>
                pl.team === target.team &&
                pl.id !== target.id &&
                pl.rolePos !== 'GK' &&
                !pl.sentOff
            )
            .sort((a, b) => b.data.overall - a.data.overall)[0];
          if (viceCap) {
            viceCap.isCaptain = true;
            armbandHandover = `©️ 주장 완장 인계: #${outNum} ${outName} → #${viceCap.data.number} ${getPlayerName(viceCap.data, store.useRealNames)}`;
          }
        }
        target.data = sub.inPlayer;
        target.traits = getPlayerTraits(sub.inPlayer);
        target.stamina = 100;
        target.dirtLevel = 0;
        target.yellowCards = 0;
        const myClubObj = target.team === 'home' ? homeClub : awayClub;
        fourthOfficialBoardRef.current = {
          board: {
            kind: 'sub',
            outNumber: outNum,
            outName,
            inNumber: sub.inPlayer.number,
            inName,
            teamName: myClubObj.shortName,
            armbandHandover,
          },
          timer: 5.5,
        };
        setRosterVersion((v) => v + 1);
        broadcastCommentary.trigger('sub-in', { player: inName });
        // Immediately refresh snapshot roster so Substitution Modal reflects the new player while paused!
        store.updateSnapshot({
          ...store.snapshot,
          fourthOfficialBoard: fourthOfficialBoardRef.current.board,
          userPitchRoster: players
            .filter((pl) => pl.team === activeUserTeam)
            .map((pl) => ({
              runtimeId: pl.id,
              playerId: pl.data.id,
              slotIndex: pl.slotIndex,
              name: getPlayerName(pl.data, store.useRealNames),
              number: pl.data.number,
              position: pl.rolePos,
              overall: pl.data.overall,
              stamina: Math.round(pl.stamina),
              hasYellow: pl.yellowCards > 0,
              sentOff: pl.sentOff,
              isCaptain: Boolean(pl.isCaptain),
              playerData: pl.data,
            })),
        });
      }
    }

    if (setPieceArrowRef.current) {
      setPieceArrowRef.current.visible =
        phase === 'set-piece' &&
        store.setPieceTeam === activeUserTeam &&
        store.matchConfig.mode !== 'referee';
    }

    if (phase === 'paused' || phase === 'halftime' || phase === 'fulltime') {
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      cameraFocusRef.current.matchPhase = phase;
      return;
    }

    // GOAL CELEBRATION (FC Online Free-Roam 5s Window + Number+S / S Signature + 2-Stage VAR + Corner Flag + Assist Hug!)
    if (phase === 'goal-celebration') {
      // Soft Nylon Net Pocket Capture: NEVER allow a scored ball to bounce back out across the goal line!
      const gTrap = goalNetTrapRef.current;
      if (gTrap) {
        const bp = body.translation();
        const bv = body.linvel();
        const s = gTrap.side;
        const minGoalX = HALF_LENGTH + 0.34;
        const maxGoalX = HALF_LENGTH + GOAL_DEPTH - 0.24;
        let nx = bp.x;
        let nz = THREE.MathUtils.clamp(bp.z, -GOAL_HALF_WIDTH + 0.24, GOAL_HALF_WIDTH - 0.24);
        let nvx = bv.x;
        let nvy = bv.y;
        let nvz = bv.z;

        // Absorb any velocity bouncing BACK OUT toward the pitch!
        if (s === 1) {
          if (nvx < 0) nvx = 0;
          if (nx < minGoalX) nx = minGoalX;
          if (nx >= maxGoalX) {
            nx = maxGoalX;
            nvx = 0;
            nvy *= 0.45;
            nvz *= 0.45;
          }
        } else {
          if (nvx > 0) nvx = 0;
          if (nx > -minGoalX) nx = -minGoalX;
          if (nx <= -maxGoalX) {
            nx = -maxGoalX;
            nvx = 0;
            nvy *= 0.45;
            nvz *= 0.45;
          }
        }
        // Gentle nylon net drag so ball settles naturally onto the grass inside the back of the net
        nvx *= Math.max(0, 1 - dt * 4.8);
        nvz *= Math.max(0, 1 - dt * 3.8);
        if (bp.y <= BALL_RADIUS + 0.08 && nvy < 0) nvy *= 0.25;
        body.setTranslation({ x: nx, y: Math.max(BALL_RADIUS, Math.min(GOAL_HEIGHT - 0.2, bp.y)), z: nz }, true);
        body.setLinvel({ x: nvx, y: nvy, z: nvz }, true);

        stadiumFx.ballX = nx;
        stadiumFx.ballY = Math.max(BALL_RADIUS, bp.y);
        stadiumFx.ballZ = nz;

        // Keep recording 0.42s of post-goal net-ripple frames so the -2s Goal Replay shows the ball hitting the net!
        if (gTrap.postRecordTimer > 0) {
          gTrap.postRecordTimer -= dt;
          replayRecordAccumRef.current += dt;
          if (replayRecordAccumRef.current >= 1 / 30) {
            replayRecordAccumRef.current = 0;
            const lastT = replayBufferRef.current[replayBufferRef.current.length - 1]?.t ?? localElapsedRef.current;
            replayBufferRef.current.push({
              t: lastT + 1 / 30,
              ballPos: [nx, Math.max(BALL_RADIUS, bp.y), nz],
              ballVel: [nvx, nvy, nvz],
              players: players.map((pl) => ({
                id: pl.id,
                x: pl.x,
                y: pl.y,
                z: pl.z,
                rotY: pl.rotY,
                anim: pl.anim as AnimationState,
              })),
            });
            if (replayBufferRef.current.length > 210) replayBufferRef.current.shift();
          }
        }
      }

      const ctx = store.celebrationContext;
      const scorerObj = players.find((p) => p.id === lastScorerIdRef.current);

      // Detect celebration clicked directly from HUD button while in 'roam' stage!
      if (celebStageRef.current === 'roam' && ctx?.stage === 'performing' && !ctx?.varPending && !ctx?.varDisallowed) {
        celebStageRef.current = 'performing';
        celebTimerRef.current = 3.2;
      }
      if (store.activeCelebration !== prevCelebRef.current) {
        prevCelebRef.current = store.activeCelebration;
        if (celebStageRef.current === 'roam' && !ctx?.varPending && !ctx?.varDisallowed) {
          celebStageRef.current = 'performing';
          celebTimerRef.current = 3.2;
          store.setCelebrationContext({ ...(ctx ?? {}), stage: 'performing' });
        }
        if (store.activeCelebration === 'ear-cup' && scorerObj) {
          footballAudio.playCrowdBoo();
          opponentAggressionRef.current = Math.min(0.45, opponentAggressionRef.current + 0.22);
          store.setBanner(
            '👂 원정 도발 세리머니!!',
            '관중석 야유 폭주! 상대 선수들의 압박이 거칠어집니다!'
          );
          store.setCelebrationContext({ ...(store.celebrationContext ?? {}), tauntedCrowd: true });
        } else if (store.activeCelebration === 'shirt-off' && scorerObj && !shirtOffBookedRef.current) {
          shirtOffBookedRef.current = true;
          scorerObj.yellowCards += 1;
          footballAudio.playCardStinger(false);
          const minNow = Math.min(90, Math.max(1, store.lastGoal?.minute ?? 88));
          store.addCardEvent({
            playerId: scorerObj.id,
            playerName: getPlayerName(scorerObj.data, store.useRealNames),
            team: scorerObj.team,
            card: 'yellow',
            minute: minNow,
          });
          store.setBanner(
            '👕 극장골 상의 탈의!! (🟨 경고)',
            `${getPlayerName(scorerObj.data, store.useRealNames)} 옐로카드를 감수한 광란의 세리머니!`
          );
          store.setCelebrationContext({ ...(store.celebrationContext ?? {}), shirtOffTriggered: true });
        } else if (store.activeCelebration === 'hug-assist' && ctx?.assisterName) {
          store.setBanner('🤝 어시스트 동료와 포옹!', `${ctx.assisterName}에게 달려가 감사를 전합니다!`);
        } else if (store.activeCelebration === 'camera') {
          footballAudio.playCameraShutter();
          store.setBanner('📸 카메라 렌즈 세리머니!', '중계 카메라 앞으로 달려와 포즈를 취합니다!');
        } else if (store.activeCelebration === 'crown') {
          store.setBanner('👑 왕관 세리머니!', '경기장의 왕이 왕관을 씁니다!');
        } else if (store.activeCelebration === 'shush') {
          store.setBanner('🤫 쉿! 세리머니', '경기장을 순식간에 침묵시킵니다!');
        }
      }

      // Stage 1 of 2-Stage VAR Goal Review: Suspenseful wait -> GOAL CONFIRMED or ❌ NO GOAL DISALLOWED!
      if (goalVarTimerRef.current > 0) {
        goalVarTimerRef.current -= dt;
        if (goalVarTimerRef.current <= 0) {
          if (varWillDisallowRef.current) {
            // ❌ VAR OVERTURNS GOAL!! (NO GOAL - Disallowed for Offside / Handball!)
            footballAudio.playWhistle('long');
            footballAudio.playCrowdOoh();
            footballAudio.playCrowdBoo();
            if (scorerObj) {
              scorerObj.goals = Math.max(0, scorerObj.goals - 1);
              triggerManagerReaction(scorerObj.team, 'head-clutch', 3.6);
            }
            store.disallowLastGoal(
              varDisallowReasonRef.current || 'VAR 정밀 판독 결과 오프사이드 확인 — 득점 취소!'
            );
            celebStageRef.current = 'performing';
            celebTimerRef.current = 2.45;
          } else {
            footballAudio.playWhistle('short');
            footballAudio.playCrowdGoal();
            footballAudio.playCameraShutter();
            const confirmedName = store.lastGoal?.scorerName ?? '';
            const confirmedMin = store.lastGoal?.minute ?? 45;
            store.setBanner(
              '✅ VAR 판독 완료 · 골 확정!!',
              `${confirmedName} (${confirmedMin}') 온사이드 인정 — 세리머니를 발동하세요!`
            );
            celebStageRef.current = 'roam';
            celebRoamTimerRef.current = 5.0;
            store.setCelebrationContext({
              ...(ctx ?? {}),
              varPending: false,
              varConfirmed: true,
              stage: 'roam',
              roamTimeLeft: 5.0,
            });
            celebTimerRef.current = 5.0;
          }
        }
        players.forEach((p, idx) => {
          const isScorer = p.id === lastScorerIdRef.current;
          const rr = renderRefs.current[idx]?.current;
          if (rr) {
            rr.x = p.x;
            rr.y = p.y;
            rr.z = p.z;
            rr.rotY = p.rotY;
            rr.anim = isScorer ? 'appeal' : 'idle';
            rr.isControlled = false;
            rr.powerCharge = 0;
          }
        });
        cameraFocusRef.current.matchPhase = 'goal-celebration';
        cameraFocusRef.current.celebStyle = 'var-wait';
        return;
      }

      const finishCelebrationPhase = (skipped = false) => {
        if (skipped) {
          setSkillCallout('⏩ 5초 미입력 — 세리머니 자동 스킵!');
        }
        if (ctx?.varDisallowed) {
          varWillDisallowRef.current = false;
          const varOffSnap = varOffsideDisallowedSnapRef.current;
          varOffsideDisallowedSnapRef.current = null;
          if (!isOnlinePvP && varOffSnap) {
            offsideReplayDataRef.current = varOffSnap;
            stadiumFx.replayKind = 'offside';
            stadiumFx.varOffsideActive = true;
            stadiumFx.varOffsideProgress = 0;
            stadiumFx.varOffsideDefX = varOffSnap.defX;
            stadiumFx.varOffsideDefZ = varOffSnap.defZ;
            stadiumFx.varOffsideAttX = varOffSnap.attX;
            stadiumFx.varOffsideAttZ = varOffSnap.attZ;
            stadiumFx.varOffsideCm = varOffSnap.offsideCm;
            stadiumFx.varOffsidePlayerName = varOffSnap.playerName;
            replayModeRef.current = true;
            replayPlaybackTimerRef.current = 0;
            store.setMatchPhase('goal-replay');
            store.setReplayState(true, 0);
            store.setBanner(
              '🖥️ VAR 오프사이드 라인 판독',
              `${varOffSnap.playerName} · 최종 수비수 기준 +${varOffSnap.offsideCm}cm 오프사이드 확인`
            );
            return;
          }
          const defTeam = store.lastGoal?.team === 'home' ? 'away' : 'home';
          const spot = varRestartSpotRef.current;
          store.setSetPiece('freekick', defTeam, spot);
          store.setMatchPhase('set-piece');
          store.setBanner('NO GOAL · 간접 프리킥', 'VAR 오프사이드 취소 후 경기 재개');
          setPieceTimerRef.current = defTeam === activeUserTeam ? 3.8 : 1.4;
          setPieceTriggerRef.current = 'none';
          setPieceAimRef.current = [defTeam === 'home' ? 1 : -1, 0];
          resetBallAt(spot[0], BALL_RADIUS + 0.05, spot[1]);
          return;
        }
        if (replayBufferRef.current.length > 10) {
          // Slice Replay cleanly to start from -2.0 seconds before the goal (+ ~0.38s net ripple follow-through)!
          const fullBuf = replayBufferRef.current;
          const endT = fullBuf[fullBuf.length - 1].t;
          const startT = endT - 2.38;
          const trimmed = fullBuf.filter((fr) => fr.t >= startT);
          activeReplayFramesRef.current = trimmed.length >= 10 ? trimmed : fullBuf.slice(-72);
          goalNetTrapRef.current = null;
          stadiumFx.replayKind = 'goal';
          stadiumFx.varOffsideActive = false;
          stadiumFx.replaySpeed = 0.36;
          cameraFocusRef.current.cardCloseup = undefined;
          replayModeRef.current = true;
          replayPlaybackTimerRef.current = 0;
          store.setMatchPhase('goal-replay');
          store.setReplayState(true, 0);
          store.setBanner(null, null);
        } else {
          const concedeTeam = store.lastGoal?.team === 'home' ? 'away' : 'home';
          arrangeForKickoff(concedeTeam);
          store.setSetPiece('kickoff', concedeTeam, [0, 0]);
          store.setMatchPhase('set-piece');
          store.setBanner(
            'KICK OFF',
            concedeTeam === activeUserTeam && store.matchConfig.mode !== 'referee'
              ? '동료에게 첫 패스(S / W / Space)를 연결하면 경기가 재개됩니다!'
              : '상대 팀 킥오프 준비 중...'
          );
        }
      };

      // FC Online Stage A: 'roam' — scorer walks/jogs freely for up to 5 seconds waiting for [Number+S] or [S]!
      if (celebStageRef.current === 'roam' && !ctx?.varDisallowed) {
        celebRoamTimerRef.current -= dt;
        const isUserGoal = Boolean(ctx?.isUserGoal);

        // AI team auto-triggers its signature celebration quickly after 0.9s roaming!
        if (!isUserGoal && celebRoamTimerRef.current <= 4.1) {
          celebStageRef.current = 'performing';
          celebTimerRef.current = 2.6;
          store.setCelebrationContext({ ...(ctx ?? {}), stage: 'performing', roamTimeLeft: 0 });
        } else if (celebRoamTimerRef.current <= 0) {
          // 5 seconds elapsed with no key pressed -> skip celebration immediately!
          finishCelebrationPhase(true);
          return;
        } else {
          // Sync remaining 5s timer smoothly to HUD ~10x/sec
          celebHudSyncRef.current += dt;
          if (celebHudSyncRef.current >= 0.1) {
            celebHudSyncRef.current = 0;
            store.setCelebrationContext({
              ...(store.celebrationContext ?? {}),
              stage: 'roam',
              roamTimeLeft: Math.max(0, Math.round(celebRoamTimerRef.current * 10) / 10),
            });
          }

          // Move scorer freely with Arrow keys / Gamepad (or gentle celebratory jog if idle)
          const k = keysRef.current;
          const steerX = isUserGoal
            ? Math.abs(gp.moveX) > 0.12
              ? gp.moveX
              : (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0)
            : 0;
          const steerZ = isUserGoal
            ? Math.abs(gp.moveZ) > 0.12
              ? gp.moveZ
              : (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0)
            : 0;

          players.forEach((p, idx) => {
            const isScorer = p.id === lastScorerIdRef.current;
            let moveSpd = 0;
            if (isScorer) {
              const sLen = Math.hypot(steerX, steerZ);
              if (sLen > 0.1) {
                const mx = steerX / sLen;
                const mz = steerZ / sLen;
                moveSpd = 4.4;
                p.x = Math.max(-HALF_LENGTH + 2, Math.min(HALF_LENGTH - 2, p.x + mx * moveSpd * dt));
                p.z = Math.max(-HALF_WIDTH + 2, Math.min(HALF_WIDTH - 2, p.z + mz * moveSpd * dt));
                p.rotY = Math.atan2(mx, mz);
              } else {
                // Gentle natural celebratory walk/jog toward center-sideline while waiting for key!
                const targetX = p.team === 'home' ? Math.min(HALF_LENGTH - 6, p.x - 1.5) : Math.max(-HALF_LENGTH + 6, p.x + 1.5);
                const targetZ = p.z >= 0 ? HALF_WIDTH - 4 : -HALF_WIDTH + 4;
                const dx = targetX - p.x;
                const dz = targetZ - p.z;
                const d = Math.hypot(dx, dz) || 1;
                moveSpd = 2.6;
                p.x = Math.max(-HALF_LENGTH + 2, Math.min(HALF_LENGTH - 2, p.x + (dx / d) * moveSpd * dt));
                p.z = Math.max(-HALF_WIDTH + 2, Math.min(HALF_WIDTH - 2, p.z + (dz / d) * moveSpd * dt));
                p.rotY = Math.atan2(dx, dz);
              }
              cameraFocusRef.current.scorerX = p.x;
              cameraFocusRef.current.scorerZ = p.z;
            } else if (scorerObj && p.team === scorerObj.team && p.rolePos !== 'GK') {
              const dx = scorerObj.x - p.x;
              const dz = scorerObj.z - p.z;
              const d = Math.hypot(dx, dz);
              if (d > 3.5 && d < 32) {
                moveSpd = 4.2;
                p.x += (dx / d) * dt * moveSpd;
                p.z += (dz / d) * dt * moveSpd;
                p.rotY = Math.atan2(dx, dz);
              }
            }
            const rr = renderRefs.current[idx]?.current;
            if (rr) {
              rr.x = p.x;
              rr.y = p.y;
              rr.z = p.z;
              rr.rotY = p.rotY;
              rr.speed = moveSpd;
              rr.anim = isScorer
                ? 'jog'
                : p.team === store.lastGoal?.team
                ? moveSpd > 0.5
                  ? 'jog'
                  : 'celebrate'
                : p.rolePos === 'GK'
                ? 'gk-frustrated'
                : 'idle';
              rr.isControlled = isScorer && isUserGoal;
              rr.powerCharge = 0;
            }
          });
          cameraFocusRef.current.matchPhase = 'goal-celebration';
          cameraFocusRef.current.celebStyle = 'roam';
          return;
        }
      }

      // FC Online Stage B: 'performing' — play triggered celebration animation!
      celebTimerRef.current -= dt;
      if (celebTimerRef.current <= 0) {
        finishCelebrationPhase(false);
        return;
      }

      const celebAnim = (
        ctx?.varDisallowed
          ? 'disappointed'
          : store.activeCelebration === 'fail-slip'
          ? 'celeb-fail'
          : `celeb-${store.activeCelebration}`
      ) as AnimationState;
      const assisterObj = lastAssisterRef.current
        ? players.find((p) => p.id === lastAssisterRef.current?.playerId)
        : null;

      players.forEach((p, idx) => {
        const isScorer = p.id === lastScorerIdRef.current;
        if (isScorer) {
          if (ctx?.isLateWinner && store.activeCelebration !== 'shirt-off' && celebTimerRef.current > 2.4) {
            // Late Winner: sprint wildly toward nearest corner flag!
            const flagX = p.team === 'home' ? HALF_LENGTH - 3.2 : -HALF_LENGTH + 3.2;
            const flagZ = p.z >= 0 ? HALF_WIDTH - 3.2 : -HALF_WIDTH + 3.2;
            const dx = flagX - p.x;
            const dz = flagZ - p.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.2) {
              p.x += (dx / d) * dt * 8.2;
              p.z += (dz / d) * dt * 8.2;
              p.rotY = Math.atan2(dx, dz);
            }
          } else if (store.activeCelebration === 'hug-assist' && assisterObj && assisterObj.id !== p.id) {
            // Run toward assister for embrace!
            const dx = assisterObj.x - p.x;
            const dz = assisterObj.z - p.z;
            const d = Math.hypot(dx, dz);
            if (d > 1.35) {
              p.x += (dx / d) * dt * 6.5;
              p.z += (dz / d) * dt * 6.5;
              p.rotY = Math.atan2(dx, dz);
            } else {
              p.rotY = Math.atan2(dx, dz);
            }
          } else if (store.activeCelebration === 'ear-cup') {
            // Run toward sideline stands cupping ear!
            const standZ = p.z >= 0 ? HALF_WIDTH - 2.2 : -HALF_WIDTH + 2.2;
            const dz = standZ - p.z;
            if (Math.abs(dz) > 1.2) {
              p.z += Math.sign(dz) * dt * 5.8;
            }
            p.rotY = p.z >= 0 ? 0 : Math.PI;
          } else if (store.activeCelebration === 'slide' && celebTimerRef.current > 2.55) {
            p.x = Math.max(-HALF_LENGTH + 2, Math.min(HALF_LENGTH - 2, p.x + Math.sin(p.rotY) * dt * 3.4));
            p.z = Math.max(-HALF_WIDTH + 2, Math.min(HALF_WIDTH - 2, p.z + Math.cos(p.rotY) * dt * 3.4));
          }
          cameraFocusRef.current.scorerX = p.x;
          cameraFocusRef.current.scorerZ = p.z;
        } else if (scorerObj && p.team === scorerObj.team && p.rolePos !== 'GK') {
          // Teammates rush into a dogpile on Late Winner, or run over to celebrate/hug!
          const dx = scorerObj.x - p.x;
          const dz = scorerObj.z - p.z;
          const d = Math.hypot(dx, dz);
          const stopDist = ctx?.isLateWinner ? 1.5 : store.activeCelebration === 'hug-assist' && p.id === assisterObj?.id ? 1.25 : 3.0;
          const rushSpeed = ctx?.isLateWinner ? 7.6 : 4.8;
          if (d > stopDist && d < 36) {
            p.x += (dx / d) * dt * rushSpeed;
            p.z += (dz / d) * dt * rushSpeed;
            p.rotY = Math.atan2(dx, dz);
          }
        }
        const rr = renderRefs.current[idx]?.current;
        if (rr) {
          rr.x = p.x;
          rr.y = p.y;
          rr.z = p.z;
          rr.rotY = p.rotY;
          const isAssisterHug =
            store.activeCelebration === 'hug-assist' && assisterObj && p.id === assisterObj.id;
          const isFormerRespect = store.activeCelebration === 'respect';
          const isConcedingGk = p.rolePos === 'GK' && p.team !== store.lastGoal?.team;
          rr.anim = isScorer
            ? celebAnim
            : ctx?.varDisallowed
            ? p.team === store.lastGoal?.team
              ? 'disappointed'
              : 'celebrate'
            : isAssisterHug
            ? 'celeb-hug-assist'
            : p.team === store.lastGoal?.team
            ? isFormerRespect
              ? 'jog'
              : 'celebrate'
            : isConcedingGk
            ? 'gk-frustrated'
            : 'idle';
          rr.isControlled = false;
          rr.powerCharge = 0;
        }
      });
      cameraFocusRef.current.matchPhase = 'goal-celebration';
      cameraFocusRef.current.celebStyle = store.activeCelebration;
      return;
    }

    // REPLAY PHASE: 1) Semi-Automated 3D VAR Offside Line Sweep, 2) Short Super Save Slow-Mo, 3) Goal Replay!
    if (phase === 'goal-replay') {
      cameraFocusRef.current.cardCloseup = undefined;
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);

      const skipRequested = store.skipReplayRequest !== prevSkipReplayRef.current;
      if (skipRequested) prevSkipReplayRef.current = store.skipReplayRequest;

      // Mode 1: Semi-Automated 3D VAR Offside Line Check Replay (Freeze-frame at kick + Blue/Red body-grazing line sweep!)
      if (stadiumFx.replayKind === 'offside' && offsideReplayDataRef.current) {
        const varData = offsideReplayDataRef.current;
        replayPlaybackTimerRef.current += dt;
        const progress = Math.min(1, replayPlaybackTimerRef.current / 3.9);
        stadiumFx.varOffsideActive = true;
        stadiumFx.varOffsideProgress = progress;
        store.setReplayState(true, progress);

        const frame = varData.frame;
        replayBallPosRef.current = frame.ballPos;
        frame.players.forEach((fp, i) => {
          const rr = renderRefs.current[i]?.current;
          if (rr) {
            rr.x = fp.x;
            rr.y = fp.y;
            rr.z = fp.z;
            rr.rotY = fp.rotY;
            rr.speed = 0;
            rr.anim = fp.anim;
            rr.isControlled = false;
            rr.powerCharge = 0;
          }
        });
        cameraFocusRef.current.ballX = frame.ballPos[0];
        cameraFocusRef.current.ballY = frame.ballPos[1];
        cameraFocusRef.current.ballZ = frame.ballPos[2];
        cameraFocusRef.current.replayProgress = progress;
        cameraFocusRef.current.matchPhase = 'goal-replay';

        if (progress >= 1 || skipRequested) {
          stadiumFx.varOffsideActive = false;
          stadiumFx.varOffsideProgress = 0;
          stadiumFx.replayKind = 'goal';
          replayModeRef.current = false;
          offsideReplayDataRef.current = null;
          store.setReplayState(false, 0);
          const oppTeam = varData.team === 'home' ? 'away' : 'home';
          store.setSetPiece('freekick', oppTeam, varData.spot);
          store.setMatchPhase('set-piece');
          store.setBanner(
            '🚩 오프사이드 확정 · 간접 프리킥',
            `${varData.playerName} (+${varData.offsideCm}cm) 오프사이드 — 수비 팀 프리킥 재개`
          );
          setPieceTimerRef.current = oppTeam === activeUserTeam ? 4.2 : 1.45;
          setPieceTriggerRef.current = 'none';
          setPieceAimRef.current = [oppTeam === 'home' ? 1 : -1, 0];
          resetBallAt(varData.spot[0], BALL_RADIUS + 0.05, varData.spot[1]);
        }
        return;
      }

      // Mode 2: Instant Short Super Save Replay (ONLY the save moment in tight dramatic slow motion!)
      if (stadiumFx.replayKind === 'save') {
        const resume = saveResumeStateRef.current;
        if (resume && resume.resumeMode === 'playing') {
          body.setTranslation(
            { x: resume.ballPos[0], y: resume.ballPos[1], z: resume.ballPos[2] },
            true
          );
        }
        const buf =
          activeReplayFramesRef.current.length > 1
            ? activeReplayFramesRef.current
            : replayBufferRef.current.slice(-48);
        replayPlaybackTimerRef.current += dt * stadiumFx.replaySpeed;
        const totalDur = Math.max(0.95, buf.length > 1 ? buf[buf.length - 1].t - buf[0].t : 1.55);
        const progress = Math.min(1, replayPlaybackTimerRef.current / totalDur);
        store.setReplayState(true, progress);

        const frameIdx = Math.min(buf.length - 1, Math.floor(progress * Math.max(0, buf.length - 1)));
        const frame = buf[frameIdx];
        if (frame) {
          replayBallPosRef.current = frame.ballPos;
          frame.players.forEach((fp, i) => {
            const rr = renderRefs.current[i]?.current;
            if (rr) {
              rr.x = fp.x;
              rr.y = fp.y;
              rr.z = fp.z;
              rr.rotY = fp.rotY;
              rr.anim = fp.anim;
              rr.isControlled = false;
              rr.powerCharge = 0;
            }
          });
          cameraFocusRef.current.ballX = frame.ballPos[0];
          cameraFocusRef.current.ballY = frame.ballPos[1];
          cameraFocusRef.current.ballZ = frame.ballPos[2];
          stadiumFx.ballX = frame.ballPos[0];
          stadiumFx.ballY = frame.ballPos[1];
          stadiumFx.ballZ = frame.ballPos[2];
          cameraFocusRef.current.replayProgress = progress;
          cameraFocusRef.current.matchPhase = 'goal-replay';
        }

        if (progress >= 1 || skipRequested) {
          stadiumFx.replayKind = 'goal';
          stadiumFx.replaySpeed = 0.36;
          replayModeRef.current = false;
          activeReplayFramesRef.current = [];
          saveResumeStateRef.current = null;
          store.setReplayState(false, 0);
          store.setBanner(null, null);

          if (resume?.resumeMode === 'set-piece' && resume.setPiece) {
            const sp = resume.setPiece;
            const restartClub = sp.restartTeam === 'home' ? homeClub : awayClub;
            const isUserRestart =
              sp.restartTeam === activeUserTeam && store.matchConfig.mode !== 'referee';
            store.setSetPiece(sp.type, sp.restartTeam, sp.spot);
            store.setMatchPhase('set-piece');
            if (sp.type === 'corner') broadcastCommentary.trigger('corner');
            store.setBanner(
              sp.type === 'corner' ? 'CORNER KICK' : sp.type === 'throwin' ? 'THROW IN' : 'GOAL KICK',
              isUserRestart
                ? '방향키 조준 → S(패스) / A(크로스) / D(킥)!'
                : `${restartClub.shortName} 세트피스`
            );
            setPieceTimerRef.current = isUserRestart ? 4.5 : 1.35;
            setPieceTriggerRef.current = 'none';
            const [spX, spZ] = sp.spot;
            if (sp.type === 'throwin') {
              setPieceAimRef.current = [sp.restartTeam === 'home' ? 0.5 : -0.5, spZ > 0 ? -0.9 : 0.9];
            } else if (sp.type === 'corner') {
              setPieceAimRef.current = [spX > 0 ? -0.55 : 0.55, spZ > 0 ? -0.85 : 0.85];
            } else {
              setPieceAimRef.current = [sp.restartTeam === 'home' ? 1 : -1, 0];
            }
            resetBallAt(sp.spot[0], BALL_RADIUS + 0.05, sp.spot[1]);
          } else if (resume) {
            resume.players.forEach((rp, i) => {
              const pl = players[i];
              if (pl) {
                pl.x = rp.x;
                pl.y = rp.y;
                pl.z = rp.z;
                pl.vx = rp.vx;
                pl.vz = rp.vz;
                pl.rotY = rp.rotY;
                pl.anim = rp.anim;
              }
              const rr = renderRefs.current[i]?.current;
              if (rr) {
                rr.x = rp.x;
                rr.y = rp.y;
                rr.z = rp.z;
                rr.rotY = rp.rotY;
                rr.anim = rp.anim;
              }
            });
            ballSpinRef.current = { ...resume.ballSpin };
            carrierIdRef.current = resume.carrierId;
            body.setTranslation(
              { x: resume.ballPos[0], y: resume.ballPos[1], z: resume.ballPos[2] },
              true
            );
            body.setLinvel(
              { x: resume.ballVel[0], y: resume.ballVel[1], z: resume.ballVel[2] },
              true
            );
            prevBallPosRef.current = [...resume.ballPos];
            kickLockoutRef.current = Math.max(kickLockoutRef.current, 0.25);
            store.setMatchPhase('playing');
          } else {
            store.setMatchPhase('playing');
          }
        }
        return;
      }

      // Mode 3: -2.0s Broadcast Slow-Motion Goal Replay (starts cleanly 2 seconds before the goal!)
      const buf =
        activeReplayFramesRef.current.length > 1
          ? activeReplayFramesRef.current
          : replayBufferRef.current.slice(-72);
      replayPlaybackTimerRef.current += dt * stadiumFx.replaySpeed;
      const totalDur = buf.length > 1 ? buf[buf.length - 1].t - buf[0].t : 2.3;
      const progress = Math.min(1, replayPlaybackTimerRef.current / Math.max(1.2, totalDur));
      store.setReplayState(true, progress);

      const frameIdx = Math.min(buf.length - 1, Math.floor(progress * (buf.length - 1)));
      const frame = buf[frameIdx];
      if (frame) {
        replayBallPosRef.current = frame.ballPos;
        frame.players.forEach((fp, i) => {
          const rr = renderRefs.current[i]?.current;
          if (rr) {
            rr.x = fp.x;
            rr.y = fp.y;
            rr.z = fp.z;
            rr.rotY = fp.rotY;
            rr.anim = fp.anim;
            rr.isControlled = false;
            rr.powerCharge = 0;
          }
        });
        cameraFocusRef.current.ballX = frame.ballPos[0];
        cameraFocusRef.current.ballY = frame.ballPos[1];
        cameraFocusRef.current.ballZ = frame.ballPos[2];
        // Feed live replay ball coords to RealisticGoal so the 3D net physically ripples in slow motion!
        stadiumFx.ballX = frame.ballPos[0];
        stadiumFx.ballY = frame.ballPos[1];
        stadiumFx.ballZ = frame.ballPos[2];
        cameraFocusRef.current.replayProgress = progress;
        cameraFocusRef.current.matchPhase = 'goal-replay';
      }

      if (progress >= 1 || skipRequested) {
        replayModeRef.current = false;
        activeReplayFramesRef.current = [];
        store.setReplayState(false, 0);
        const concedeTeam = store.lastGoal?.team === 'home' ? 'away' : 'home';
        arrangeForKickoff(concedeTeam);
        store.setSetPiece('kickoff', concedeTeam, [0, 0]);
        store.setMatchPhase('set-piece');
        store.setBanner(
          'KICK OFF',
          concedeTeam === activeUserTeam && store.matchConfig.mode !== 'referee'
            ? '동료에게 첫 패스(S / W / Space)를 연결하면 경기가 재개됩니다!'
            : '상대 팀 킥오프 준비 중...'
        );
      }
      return;
    }

    // SET PIECE (Kickoff / Throw-in / Corner / Goal Kick / Free Kick / Penalty)
    // Fixed: Ball enters smoothly from outside the line with a 1.4s grace period & manual user aiming!
    if (phase === 'set-piece') {
      const [sx, sz] = store.setPieceSpot;
      const spTeam = store.setPieceTeam;
      const spType = store.setPiece;
      const isUserSetPiece = spTeam === activeUserTeam && store.matchConfig.mode !== 'referee';
      const isGuestSetPiece = isOnlineHost && spTeam === 'away';
      // On-Pitch Referee Foul Approach & Verbal Warning / Yellow Card / Red Card Sequence!
      const refSeq = refFoulSeqRef.current;
      if (refSeq && store.matchConfig.mode !== 'referee') {
        const ref = refereeRenderRef.current;
        const offenderIdx = players.findIndex((pl) => pl.id === refSeq.offenderId);
        const offenderObj = offenderIdx >= 0 ? players[offenderIdx] : null;
        const ox = offenderObj ? offenderObj.x : refSeq.offenderX;
        const oz = offenderObj ? offenderObj.z : refSeq.offenderZ;
        const dx = ox - ref.x;
        const dz = oz - ref.z;
        const dist = Math.hypot(dx, dz);

        // Keep offender facing the approaching referee!
        if (offenderObj && renderRefs.current[offenderIdx]?.current) {
          offenderObj.rotY = Math.atan2(ref.x - ox, ref.z - oz);
          const orr = renderRefs.current[offenderIdx].current;
          orr.x = ox;
          orr.z = oz;
          orr.rotY = offenderObj.rotY;
          orr.speed = 0;
          orr.anim = 'appeal';
        }

        if (refSeq.stage === 'approach') {
          if (dist > 1.85) {
            const runSpd = dist > 5.0 ? 7.6 : 5.2;
            ref.x += (dx / dist) * runSpd * dt;
            ref.z += (dz / dist) * runSpd * dt;
            ref.rotY = Math.atan2(dx, dz);
            ref.speed = runSpd;
            ref.anim = dist > 5.0 ? 'sprint' : 'jog';
          } else {
            refSeq.stage = 'verdict';
            ref.speed = 0;
            ref.rotY = Math.atan2(dx, dz);
          }
        } else {
          // Stage 2: Close-Up Card Reveal FIRST -> then Official Booking / Warning Verdict!
          ref.speed = 0;
          ref.rotY = Math.atan2(dx, dz);
          const offName = offenderObj
            ? getPlayerName(offenderObj.data, store.useRealNames)
            : '선수';
          if (refSeq.verdict === 'warning') {
            if (!refSeq.applied) {
              refSeq.applied = true;
              ref.anim = 'ref-warn';
              store.setBanner('⚠️ 주심 구두 경고!', `${offName}에게 주심이 다가와 반칙 주의를 줍니다`);
              setSkillCallout(`⚠️ 주심 구두 경고: ${offName}`);
            }
          } else {
            // Pull out & show the Yellow/Red card UP CLOSE immediately as the close-up camera zooms in!
            const isRed = refSeq.verdict === 'red';
            ref.anim = 'card';
            ref.refCardColor = isRed ? 'red' : 'yellow';
            if (!refSeq.applied && refSeq.verdictTimer > 1.55) {
              store.setBanner(
                isRed ? '🟥 주심 레드카드 꺼내는 중...' : '🟨 주심 옐로카드 꺼내는 중...',
                `${offName}에게 주심이 가까이 다가가 카드를 들어 올립니다`
              );
            }
            if (!refSeq.applied && refSeq.verdictTimer <= 1.55) {
              refSeq.applied = true;
              if (offenderObj) {
                offenderObj.yellowCards += 1;
              }
              footballAudio.playCardStinger(isRed);
              footballAudio.playCrowdGasp();
              if (offenderObj) {
                store.addCardEvent({
                  playerId: offenderObj.id,
                  playerName: offName,
                  team: offenderObj.team,
                  card: isRed ? 'red' : 'yellow',
                  minute: refSeq.minute,
                });
                broadcastCommentary.trigger(isRed ? 'red-card' : 'yellow-card', {
                  player: offName,
                  minute: refSeq.minute,
                });
              }
              store.setBanner(
                isRed ? '🟥 RED CARD · 퇴장!' : '🟨 YELLOW CARD · 경고!',
                isRed ? `${offName} 레드카드 퇴장 명령!` : `${offName}에게 옐로카드가 주어집니다!`
              );
              setSkillCallout(isRed ? `🟥 ${offName} 레드카드 퇴장!` : `🟨 ${offName} 옐로카드!`);
            }
          }
          refSeq.verdictTimer -= dt;
          if (refSeq.verdictTimer <= 0) {
            if (refSeq.verdict === 'red' && offenderObj) {
              offenderObj.sentOff = true;
              offenderObj.x = 0;
              offenderObj.z = -999;
              if (offenderIdx >= 0 && renderRefs.current[offenderIdx]?.current) {
                renderRefs.current[offenderIdx].current.sentOff = true;
                renderRefs.current[offenderIdx].current.isControlled = false;
              }
              if (controlledIdRef.current === offenderObj.id) {
                const nextTeammate = players.find(
                  (pl) => pl.team === offenderObj.team && pl.rolePos !== 'GK' && !pl.sentOff
                );
                if (nextTeammate) controlledIdRef.current = nextTeammate.id;
              }
              if (replayBufferRef.current.length > 10) {
                const sampled = replayBufferRef.current.filter((_, idx) => idx % 2 === 0).slice(-72);
                store.addMatchHighlight({
                  id: `mh-red-${Date.now()}`,
                  title: `${refSeq.minute}' ${getPlayerName(offenderObj.data, store.useRealNames)} 퇴장`,
                  tag: '🟥 퇴장',
                  homeClubId: homeClub.id,
                  awayClubId: awayClub.id,
                  scoreText: `${store.homeScore} - ${store.awayScore}`,
                  minute: refSeq.minute,
                  createdAt: Date.now(),
                  frames: sampled,
                });
              }
            }
            ref.anim = 'idle';
            refFoulSeqRef.current = null;
            cameraFocusRef.current.cardCloseup = undefined;
            store.setBanner(
              refSeq.inBox ? 'PENALTY KICK!' : 'FREE KICK!',
              isUserSetPiece ? '방향키로 조준 후 D/S/A 키로 킥하세요!' : '상대 팀 세트피스 준비 중...'
            );
          }
        }
        cameraFocusRef.current.cardCloseup = refFoulSeqRef.current
          ? {
              active: refSeq.verdict !== 'warning' || refSeq.stage === 'verdict',
              refX: ref.x,
              refZ: ref.z,
              offX: ox,
              offZ: oz,
              isVerdict: refSeq.stage === 'verdict',
            }
          : undefined;
        cameraFocusRef.current.ballX = (ref.x + ox) * 0.5;
        cameraFocusRef.current.ballY = 1.2;
        cameraFocusRef.current.ballZ = (ref.z + oz) * 0.5;
        return;
      }
      cameraFocusRef.current.cardCloseup = undefined;

      // On User OR Online Guest Kickoff, NEVER auto-skip — attacker MUST deliberately pass to a teammate!
      if (!((isUserSetPiece || isGuestSetPiece) && spType === 'kickoff')) {
        setPieceTimerRef.current -= dt;
      }
      // Online Host: allow remote Guest to steer & trigger their Away set-pieces / kickoffs!
      if (isGuestSetPiece) {
        const gmx = onlineRuntime.guestMoveX;
        const gmz = onlineRuntime.guestMoveZ;
        if (Math.abs(gmx) > 0.1 || Math.abs(gmz) > 0.1) {
          const ax = THREE.MathUtils.lerp(setPieceAimRef.current[0], gmx, dt * 4.5);
          const az = THREE.MathUtils.lerp(setPieceAimRef.current[1], gmz, dt * 4.5);
          const al = Math.hypot(ax, az) || 1;
          setPieceAimRef.current = [ax / al, az / al];
        }
        if (onlineRuntime.guestPendingKick !== 'none') {
          const gk = onlineRuntime.guestPendingKick;
          onlineRuntime.guestPendingKick = 'none';
          setPieceTriggerRef.current =
            gk === 'through' ? 'pass' : gk;
        }
      }

      resetBallAt(sx, spType === 'throwin' ? 1.55 : BALL_RADIUS + 0.02, sz);

      // Strict FIFA Law 8 Center-Circle Exclusion Barrier during Kickoff (opponents MUST stay >= 9.65m away!)
      if (spType === 'kickoff') {
        for (let idx = 0; idx < players.length; idx++) {
          const pl = players[idx];
          if (pl.team !== spTeam) {
            const dCenter = Math.hypot(pl.x, pl.z);
            if (dCenter < 9.65) {
              pl.x = pl.team === 'home' ? -9.85 : 9.85;
            }
            if (pl.team === 'home') pl.x = Math.min(-1.8, pl.x);
            else pl.x = Math.max(1.8, pl.x);
            const rr = renderRefs.current[idx]?.current;
            if (rr) {
              rr.x = pl.x;
              rr.z = pl.z;
              rr.speed = 0;
              rr.anim = 'idle';
            }
          }
        }
      }

      // Compute safe inward default vector (guaranteed into the field!)
      let inwardX = spTeam === 'home' ? 1 : -1;
      let inwardZ = 0;
      if (spType === 'kickoff') {
        inwardX = spTeam === 'home' ? -0.89 : 0.89;
        inwardZ = 0.45;
      } else if (spType === 'throwin') {
        inwardZ = sz > 0 ? -1 : 1;
        inwardX = spTeam === 'home' ? 0.45 : -0.45;
      } else if (spType === 'corner') {
        inwardX = sx > 0 ? -0.55 : 0.55;
        inwardZ = sz > 0 ? -0.85 : 0.85;
      }

      // Allow user to steer aiming arrow smoothly with Arrow keys!
      if (isUserSetPiece) {
        const k = keysRef.current;
        let ax = setPieceAimRef.current[0];
        let az = setPieceAimRef.current[1];
        const steerX =
          Math.abs(gp.moveX) > 0.12
            ? gp.moveX
            : (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
        const steerZ =
          Math.abs(gp.moveZ) > 0.12
            ? gp.moveZ
            : (k.has('ArrowDown') ? 1 : 0) - (k.has('ArrowUp') ? 1 : 0);
        if (steerX !== 0 || steerZ !== 0) {
          ax = THREE.MathUtils.lerp(ax, steerX, dt * 4.5);
          az = THREE.MathUtils.lerp(az, steerZ, dt * 4.5);
        } else if (Math.hypot(ax, az) < 0.1) {
          ax = inwardX;
          az = inwardZ;
        }
        // Keep throw-in & corner aim strictly directed INTO the pitch so user can never accidentally kick out!
        if (spType === 'throwin') {
          if (sz > 0) az = Math.min(-0.35, az);
          if (sz < 0) az = Math.max(0.35, az);
        } else if (spType === 'corner') {
          if (sx > 0) ax = Math.min(-0.25, ax);
          if (sx < 0) ax = Math.max(0.25, ax);
          if (sz > 0) az = Math.min(-0.35, az);
          if (sz < 0) az = Math.max(0.35, az);
        }
        const aLen = Math.hypot(ax, az) || 1;
        setPieceAimRef.current = [ax / aLen, az / aLen];

        // Position 3D Aiming Arrow right at the ball spot
        if (setPieceArrowRef.current) {
          setPieceArrowRef.current.position.set(sx, 0.16, sz);
          setPieceArrowRef.current.rotation.y = Math.atan2(
            setPieceAimRef.current[0],
            setPieceAimRef.current[1]
          );
        }
      }

      // Pick taker: honor Manager Career designated PK/FK/CK specialists first, then Dead Ball Specialist / highest SHO!
      let taker = players.find((p) => p.team === spTeam && p.rolePos === 'GK')!;
      const mcRoles =
        store.matchConfig.mode === 'manager-career' && spTeam === activeUserTeam
          ? store.managerCareer?.roles
          : undefined;
      const assignedRoleId =
        spType === 'penalty'
          ? mcRoles?.penaltyTakerId
          : spType === 'freekick'
          ? mcRoles?.freeKickTakerId
          : spType === 'corner'
          ? mcRoles?.cornerTakerId
          : undefined;
      const assignedTaker = assignedRoleId
        ? players.find((p) => p.team === spTeam && p.data.id === assignedRoleId && !p.sentOff)
        : undefined;

      if (spType === 'kickoff') {
        const kicker =
          players.find((p) => p.team === spTeam && p.slotIndex === 10 && !p.sentOff) ??
          players.find((p) => p.team === spTeam && p.rolePos !== 'GK' && !p.sentOff);
        if (kicker) taker = kicker;
      } else if (assignedTaker) {
        taker = assignedTaker;
      } else if (spType === 'freekick' || spType === 'penalty') {
        const candidates = players.filter((p) => p.team === spTeam && p.rolePos !== 'GK' && !p.sentOff);
        candidates.sort((a, b) => {
          const aScore = (hasTrait(a.traits, 'dead-ball') ? 40 : 0) + a.data.stats.sho + a.data.stats.pas * 0.4;
          const bScore = (hasTrait(b.traits, 'dead-ball') ? 40 : 0) + b.data.stats.sho + b.data.stats.pas * 0.4;
          return bScore - aScore;
        });
        if (candidates[0]) taker = candidates[0];
      } else if (spType !== 'goalkick') {
        let bestD = Infinity;
        for (const p of players) {
          if (p.team === spTeam && p.rolePos !== 'GK' && !p.sentOff) {
            const d = Math.hypot(p.x - sx, p.z - sz);
            if (d < bestD) {
              bestD = d;
              taker = p;
            }
          }
        }
      }

      // Arrange 3D Defensive Wall on Attacking Free Kicks OR clear the box on Penalty Kicks!
      if (!setPieceWallPlacedRef.current) {
        setPieceWallPlacedRef.current = true;
        const goalX = spTeam === 'home' ? HALF_LENGTH : -HALF_LENGTH;
        const distToGoal = Math.hypot(goalX - sx, sz);

        if (spType === 'freekick' && distToGoal < 38) {
          const gx = (goalX - sx) / (distToGoal || 1);
          const gz = -sz / (distToGoal || 1);
          // Perpendicular vector along the wall line
          const perpX = -gz;
          const perpZ = gx;
          // 3D Referee Vanishing Spray Foam Line & Ball Spot Circle!
          triggerVanishingSpray(
            sx,
            sz,
            sx + gx * 9.15,
            sz + gz * 9.15,
            Math.atan2(perpZ, perpX)
          );
          const wallCandidates = players
            .filter((p) => p.team !== spTeam && p.rolePos !== 'GK' && !p.sentOff)
            .slice(0, 5);
          const wallDefenders = wallCandidates.slice(0, 4);
          wallDefenderIdsRef.current = wallDefenders.map((w) => w.id);
          wallDefenders.forEach((wd, wIdx) => {
            const offset = (wIdx - 1.5) * 0.85;
            wd.x = sx + gx * 9.15 + perpX * offset;
            wd.z = sz + gz * 9.15 + perpZ * offset;
            wd.rotY = Math.atan2(-gx, -gz);
            wd.vx = 0;
            wd.vz = 0;
            wd.anim = 'wall-guard';
          });
          // 5th Defender: Iconic 🐊 Crocodile/Draft Wall lying horizontally flat behind the wall!
          const draughtDef = wallCandidates[4];
          if (draughtDef) {
            draughtDef.x = sx + gx * 10.05;
            draughtDef.z = sz + gz * 10.05;
            draughtDef.rotY = Math.atan2(-gx, -gz);
            draughtDef.vx = 0;
            draughtDef.vz = 0;
            draughtDef.anim = 'wall-draught';
          }
          // Position defending GK shouting & directing the wall!
          const defGk = players.find((p) => p.team !== spTeam && p.rolePos === 'GK');
          if (defGk) {
            defGk.x = goalX - (spTeam === 'home' ? 1.2 : -1.2);
            defGk.z = sz > 0 ? -1.4 : 1.4;
            defGk.rotY = Math.atan2(-gx, -gz);
            defGk.anim = 'gk-direct';
          }
        } else if (spType === 'penalty') {
          wallDefenderIdsRef.current = [];
          const defGk = players.find((p) => p.team !== spTeam && p.rolePos === 'GK');
          if (defGk) {
            defGk.x = goalX - (spTeam === 'home' ? 0.6 : -0.6);
            defGk.z = 0;
            defGk.rotY = spTeam === 'home' ? -Math.PI / 2 : Math.PI / 2;
            defGk.anim = 'gk-taunt'; // PK Mind-games bouncing & pointing!
          }
          // Push all non-taker outfield players outside the 18-yard penalty arc!
          const boxEdgeX = spTeam === 'home' ? HALF_LENGTH - 18.5 : -HALF_LENGTH + 18.5;
          let slotZ = -12;
          for (const pl of players) {
            if (pl.id === taker.id || pl.rolePos === 'GK' || pl.sentOff) continue;
            pl.x = boxEdgeX;
            pl.z = slotZ;
            slotZ += 2.2;
            if (slotZ > 12) slotZ = -11;
            pl.rotY = spTeam === 'home' ? Math.PI / 2 : -Math.PI / 2;
          }
        } else if (spType === 'corner') {
          wallDefenderIdsRef.current = [];
          const defGk = players.find((p) => p.team !== spTeam && p.rolePos === 'GK');
          if (defGk) defGk.anim = 'gk-direct';
        } else if (spType === 'throwin') {
          wallDefenderIdsRef.current = [];
          // Late-match Winning-Team Throw-in Time-Wasting + Referee Watch Warning!
          const spWinning =
            (spTeam === 'home' && store.homeScore > store.awayScore) ||
            (spTeam === 'away' && store.awayScore > store.homeScore);
          if (
            store.half === 2 &&
            localElapsedRef.current / Math.max(1, store.matchConfig.halfDurationSec) >= 0.55 &&
            spWinning &&
            !timeWasteWarnedRef.current
          ) {
            timeWasteWarnedRef.current = true;
            setPieceTimerRef.current += 1.4;
            refereeRenderRef.current.anim = 'ref-watch';
            store.setBanner('⏱️ 시간 지연 주의!', '주심이 시계를 가리키며 빠른 스로인을 재촉합니다!');
            bannerClearTimerRef.current = 2.4;
          }
        }

        // Sync visual refs for newly positioned wall/box players immediately
        players.forEach((pl, idx) => {
          const rr = renderRefs.current[idx]?.current;
          if (rr) {
            rr.x = pl.x;
            rr.z = pl.z;
            rr.rotY = pl.rotY;
            rr.anim =
              pl.anim === 'wall-guard' ||
              pl.anim === 'wall-draught' ||
              pl.anim === 'gk-direct' ||
              pl.anim === 'gk-taunt'
                ? pl.anim
                : 'idle';
          }
        });
      }

      if (throwInFakeTimerRef.current > 0) {
        throwInFakeTimerRef.current = Math.max(0, throwInFakeTimerRef.current - dt);
      }

      // Live PK GK Mind-Games Sway on the Goal Line!
      if (spType === 'penalty') {
        const defGkIdx = players.findIndex((p) => p.team !== spTeam && p.rolePos === 'GK');
        if (defGkIdx >= 0 && renderRefs.current[defGkIdx]?.current) {
          const gk = players[defGkIdx];
          gk.z = Math.sin(performance.now() * 0.0045) * 1.15;
          renderRefs.current[defGkIdx].current.z = gk.z;
          renderRefs.current[defGkIdx].current.anim = 'gk-taunt';
        }
      }

      const aimDir = isUserSetPiece || isGuestSetPiece ? setPieceAimRef.current : [inwardX, inwardZ];
      const aimLen = Math.hypot(aimDir[0], aimDir[1]) || 1;
      const adx = aimDir[0] / aimLen;
      const adz = aimDir[1] / aimLen;

      // Place taker behind ball facing aim direction
      taker.x = sx - adx * (spType === 'freekick' || spType === 'penalty' ? 1.15 : 0.7);
      taker.z = sz - adz * (spType === 'freekick' || spType === 'penalty' ? 1.15 : 0.7);
      taker.rotY = Math.atan2(adx, adz);

      const takerIdx = players.indexOf(taker);
      if (takerIdx >= 0 && renderRefs.current[takerIdx]?.current) {
        renderRefs.current[takerIdx].current.x = taker.x;
        renderRefs.current[takerIdx].current.z = taker.z;
        renderRefs.current[takerIdx].current.rotY = taker.rotY;
        renderRefs.current[takerIdx].current.anim =
          spType === 'throwin' || throwInFakeTimerRef.current > 0 ? 'throwin-fake' : 'idle';
        renderRefs.current[takerIdx].current.isControlled = isUserSetPiece;
      }

      const oppGoalXSp = spTeam === 'home' ? HALF_LENGTH : -HALF_LENGTH;
      const isAttackingFreeKick =
        spType === 'freekick' &&
        Math.abs(sx - oppGoalXSp) < 38 &&
        (isUserSetPiece || isGuestSetPiece);
      if (spType !== 'kickoff' || store.homeScore > 0 || store.awayScore > 0 || store.half > 1) {
        stadiumFx.introFlyInTimer = 0;
      }

      cameraFocusRef.current.ballX = sx;
      cameraFocusRef.current.ballY = BALL_RADIUS;
      cameraFocusRef.current.ballZ = sz;
      cameraFocusRef.current.matchPhase = 'set-piece';
      cameraFocusRef.current.setPieceType = spType;
      cameraFocusRef.current.setPieceTeam = spTeam;
      cameraFocusRef.current.isUserSetPiece = isUserSetPiece;
      cameraFocusRef.current.isAttackingFreeKick = isAttackingFreeKick;
      cameraFocusRef.current.takerX = taker.x;
      cameraFocusRef.current.takerZ = taker.z;
      cameraFocusRef.current.setPieceAimX = adx;
      cameraFocusRef.current.setPieceAimZ = adz;

      // Live Highlight of Kickoff Target Receiver Ring on the pitch so player sees exactly who receives!
      if (isUserSetPiece && spType === 'kickoff') {
        const previewMate =
          findBestTeammate(taker, adx, adz, false, 0.35) ??
          players.find((p) => p.team === spTeam && p.slotIndex === 7 && p.id !== taker.id && !p.sentOff);
        stadiumFx.trainerVisible = true;
        stadiumFx.trainerX = taker.x;
        stadiumFx.trainerZ = taker.z;
        stadiumFx.trainerAimX = adx;
        stadiumFx.trainerAimZ = adz;
        stadiumFx.trainerCharge = 0.25;
        stadiumFx.trainerHasReceiver = Boolean(previewMate);
        if (previewMate) {
          stadiumFx.trainerRecX = previewMate.x;
          stadiumFx.trainerRecZ = previewMate.z;
        }
      }

      // Feed live EA FC 27 3D Set-Piece Curved Trajectory Preview Arc!
      if (isUserSetPiece && (spType === 'freekick' || spType === 'corner' || spType === 'penalty' || spType === 'goalkick')) {
        const holdingZ = keysRef.current.has('z');
        const holdingC = keysRef.current.has('c') || keysRef.current.has('shift');
        const holdingQ = keysRef.current.has('q');
        const speedHoriz =
          spType === 'penalty'
            ? holdingQ
              ? 14
              : holdingC
              ? 30
              : 24
            : spType === 'corner'
            ? 23
            : holdingC
            ? 32
            : holdingQ
            ? 19
            : 25;
        const speedUp =
          spType === 'penalty'
            ? holdingQ
              ? 6.4
              : 3.1
            : spType === 'corner'
            ? 10.5
            : spType === 'goalkick'
            ? 12.2
            : holdingQ
            ? 10.2
            : holdingC
            ? 5.2
            : 7.4;
        const spinY = holdingZ ? (sz >= 0 ? -2.2 : 2.2) : spType === 'corner' ? (sz >= 0 ? -1.4 : 1.4) : 0;

        stadiumFx.setPieceArcVisible = true;
        stadiumFx.setPieceArcOriginX = sx;
        stadiumFx.setPieceArcOriginZ = sz;
        stadiumFx.setPieceArcVelX = adx * speedHoriz;
        stadiumFx.setPieceArcVelY = speedUp;
        stadiumFx.setPieceArcVelZ = adz * speedHoriz;
        stadiumFx.setPieceArcSpinY = spinY;
        stadiumFx.setPieceArcColor = holdingC
          ? '#ef4444'
          : holdingZ
          ? '#38bdf8'
          : holdingQ
          ? '#c084fc'
          : '#00e5a0';
        if (spType === 'penalty') {
          stadiumFx.pkAimNorm = THREE.MathUtils.clamp(adz * (spTeam === 'home' ? 1.85 : -1.85), -1, 1);
        }
      } else {
        stadiumFx.setPieceArcVisible = false;
      }

      const triggered = setPieceTriggerRef.current;
      if (triggered !== 'none' || setPieceTimerRef.current <= 0) {
        stadiumFx.setPieceArcVisible = false;
        // Trigger Standing Free-Kick Wall Jump the instant the ball is struck!
        if (spType === 'freekick' && wallDefenderIdsRef.current.length > 0) {
          wallBlockWindowRef.current = 0.85;
          for (const wd of players) {
            if (wallDefenderIdsRef.current.includes(wd.id)) {
              wd.anim = 'wall-jump';
              wd.animTimer = 0.72;
            }
          }
        }
        const noOffside = spType === 'throwin' || spType === 'corner' || spType === 'goalkick';
        const safeLaunchSpot: [number, number] = [
          Math.max(-HALF_LENGTH + 0.25, Math.min(HALF_LENGTH - 0.25, sx + adx * 0.65)),
          Math.max(-HALF_WIDTH + 0.25, Math.min(HALF_WIDTH - 0.25, sz + adz * 0.65)),
        ];

        if (spType === 'kickoff') {
          // Authentic FIFA Law 8 Kickoff Pass Start: MUST pass cleanly to a teammate to begin open play!
          const passMate =
            findBestTeammate(taker, adx, adz, false, 0.35) ??
            players.find((p) => p.team === spTeam && p.slotIndex === 7 && p.id !== taker.id && !p.sentOff) ??
            players.find((p) => p.team === spTeam && p.rolePos !== 'GK' && p.id !== taker.id && !p.sentOff);
          let kx = adx;
          let kz = adz;
          if (passMate) {
            const mdx = passMate.x - sx;
            const mdz = passMate.z - sz;
            const mLen = Math.hypot(mdx, mdz) || 1;
            kx = mdx / mLen;
            kz = mdz / mLen;
            if (isUserSetPiece && store.matchConfig.mode !== 'player-career') {
              controlledIdRef.current = passMate.id;
            }
          }
          footballAudio.playWhistle('short');
          performKick(taker, 'pass', 0.42, kx, kz, {
            fromSetPiece: true,
            spawnAtSpot: [0, 0],
            noOffside: true,
          });
          setSkillCallout('⚽ KICK OFF! 경기 시작!');
          broadcastCommentary.trigger('kickoff-pass');
        } else if (spType === 'penalty') {
          const pkAct: Exclude<KickActionType, 'none'> =
            triggered === 'chip-shot'
              ? 'chip-shot'
              : triggered === 'finesse'
              ? 'finesse'
              : triggered === 'power-shot'
              ? 'power-shot'
              : 'shoot';
          performKick(
            taker,
            pkAct,
            pkAct === 'chip-shot' ? 0.45 : 0.78,
            adx,
            adz + (isUserSetPiece ? 0 : (Math.random() - 0.5) * 0.45),
            {
              fromSetPiece: true,
              spawnAtSpot: [sx, sz],
              noOffside: true,
            }
          );
        } else if (spType === 'corner') {
          const act: Exclude<KickActionType, 'none'> = triggered === 'pass' ? 'pass' : 'lob';
          performKick(taker, act, 0.72, adx, adz, {
            fromSetPiece: true,
            spawnAtSpot: safeLaunchSpot,
            noOffside: true,
          });
        } else if (spType === 'goalkick') {
          const act: Exclude<KickActionType, 'none'> = triggered === 'pass' ? 'pass' : 'lob';
          performKick(taker, act, 0.68, adx, adz, {
            fromSetPiece: true,
            spawnAtSpot: [sx, sz],
            noOffside: true,
          });
        } else if (spType === 'throwin') {
          const act: Exclude<KickActionType, 'none'> = triggered === 'lob' ? 'lob' : 'pass';
          performKick(taker, act, 0.55, adx, adz, {
            fromSetPiece: true,
            fromThrowIn: true,
            spawnAtSpot: safeLaunchSpot,
            noOffside: true,
          });
        } else {
          // Direct Free Kick: Launch ball along the EXACT 3D preview arc trajectory!
          const fkAct: Exclude<KickActionType, 'none'> =
            triggered === 'power-shot'
              ? 'power-shot'
              : triggered === 'finesse'
              ? 'finesse'
              : triggered === 'shoot'
              ? 'finesse'
              : triggered === 'lob'
              ? 'lob'
              : triggered === 'pass'
              ? 'pass'
              : 'finesse';
          if (isUserSetPiece && fkAct !== 'pass' && fkAct !== 'lob') {
            // Apply exact preview velocity & spin directly so the ball follows the previewed arc 100%!
            const exactVx = stadiumFx.setPieceArcVelX;
            const exactVy = stadiumFx.setPieceArcVelY;
            const exactVz = stadiumFx.setPieceArcVelZ;
            const exactCurveY = stadiumFx.setPieceArcSpinY;
            carrierIdRef.current = null;
            passTargetRef.current = null;
            lastTouchPlayerRef.current = taker;
            lastTouchTeamRef.current = taker.team;
            body.setTranslation({ x: sx, y: 0.22, z: sz }, true);
            body.setLinvel({ x: exactVx, y: exactVy, z: exactVz }, true);
            body.setAngvel({ x: exactVz * 0.4, y: exactCurveY * 5.0, z: -exactVx * 0.4 }, true);
            ballSpinRef.current = { curveY: exactCurveY, dipY: 0 };
            powerTrailRef.current = {
              timer: 1.15,
              kind: fkAct === 'power-shot' ? 'power' : 'finesse',
            };
            kickLockoutRef.current = 0.28;
            taker.anim = 'kick';
            taker.animTimer = 0.42;
            taker.rotY = Math.atan2(exactVx, exactVz);
            footballAudio.playKick(fkAct === 'power-shot' ? 'power' : 'shoot');
            const speedKmh = Math.round(Math.hypot(exactVx, exactVy, exactVz) * 3.6);
            lastShotTelemetryRef.current = {
              shooterName: getPlayerName(taker.data, store.useRealNames),
              team: taker.team,
              speedKmh,
              xG: 0.24,
              timed: 'none',
              timer: 3.4,
            };
          } else {
            performKick(taker, fkAct, fkAct === 'pass' ? 0.55 : 0.78, adx, adz, {
              fromSetPiece: true,
              fromFreeKick: fkAct !== 'pass' && fkAct !== 'lob',
              spawnAtSpot: [sx, sz],
              noOffside,
            });
          }
        }

        setPieceGraceTimerRef.current = 1.45;
        setPieceTriggerRef.current = 'none';
        setPieceWallPlacedRef.current = false;
        store.setSetPiece('none', spTeam, [0, 0]);
        store.setMatchPhase('playing');
        store.setBanner(null, null);
      }
      return;
    }

    // =========================================================================
    // ACTIVE GAMEPLAY LOOP
    // =========================================================================
    stadiumFx.setPieceArcVisible = false;
    cameraFocusRef.current.setPieceType = 'none';
    const diffProfile = DIFFICULTY_PROFILES[store.matchConfig.difficulty];
    const isRefereeMode = store.matchConfig.mode === 'referee';
    const isPlayerCareer = store.matchConfig.mode === 'player-career';

    const nextElapsed = localElapsedRef.current + dt;
    localElapsedRef.current = nextElapsed;
    if (nextElapsed >= store.matchConfig.halfDurationSec) {
      store.updateClock(store.matchConfig.halfDurationSec);
      if (store.half === 1) {
        footballAudio.playWhistle('long');
        if (isOnlineHost) multiplayerClient.sendMatchEvent({ kind: 'whistle', sound: 'long' });
        store.setMatchPhase('halftime');
        store.setBanner('HALF TIME', '전반전 종료');
        arrangeForKickoff('away');
        return;
      } else {
        // Check Tie-Breaker (Extra Time / Penalty Shootout) when tied at fulltime!
        const tb = store.matchConfig.tieBreaker ?? 'none';
        const isDraw = store.homeScore === store.awayScore;
        if (isDraw && tb === 'extra-time-penalties' && !extraTimePlayedRef.current) {
          extraTimePlayedRef.current = true;
          // Brisk Extra Time (35% of halfDurationSec, min 35s)
          const etDuration = Math.max(35, Math.round(store.matchConfig.halfDurationSec * 0.35));
          localElapsedRef.current = Math.max(0, store.matchConfig.halfDurationSec - etDuration);
          for (const pl of players) {
            if (!pl.sentOff) pl.stamina = Math.min(100, pl.stamina + 18);
          }
          arrangeForKickoff('home');
          store.setSetPiece('kickoff', 'home', [0, 0]);
          store.setMatchPhase('set-piece');
          store.setBanner('⚡ 연장전 돌입! (EXTRA TIME)', '동점 승부! 연장전에서 결승골을 노리세요!');
          footballAudio.playWhistle('long');
          if (isOnlineHost) multiplayerClient.sendMatchEvent({ kind: 'whistle', sound: 'long' });
          return;
        }
        if (isDraw && (tb === 'penalties' || tb === 'extra-time-penalties')) {
          footballAudio.playWhistle('long');
          if (isOnlineHost) {
            multiplayerClient.sendMatchEvent({ kind: 'whistle', sound: 'long' });
            // Live Sudden-Death Penalty Kick on pitch so Host & Guest stay synced in 3D!
            const pkSpot: [number, number] = [HALF_LENGTH - PENALTY_SPOT_DIST, 0];
            store.setSetPiece('penalty', 'home', pkSpot);
            store.setMatchPhase('set-piece');
            store.setBanner('🎯 승부차기 결승 PK!', '동점 승부 — 페널티킥으로 승자를 가립니다!');
            setPieceTimerRef.current = 10.0;
            setPieceTriggerRef.current = 'none';
            setPieceWallPlacedRef.current = false;
            setPieceAimRef.current = [1, 0];
            resetBallAt(pkSpot[0], BALL_RADIUS + 0.05, pkSpot[1]);
            return;
          }
          // Single-player: launch dedicated 3D Penalty Shootout mode!
          store.setScreen('penalty-shootout');
          return;
        }
        footballAudio.playWhistle('fulltime');
        if (isOnlineHost) multiplayerClient.sendMatchEvent({ kind: 'whistle', sound: 'long' });
        store.finishMatch();
        return;
      }
    }

    // 4th Official LED Board: Added Time Announcement (43'+ / 87'+) & Tactical Substitution (65'+)
    const elapsedRatio = nextElapsed / Math.max(1, store.matchConfig.halfDurationSec);
    if (elapsedRatio >= 0.9 && addedTimeShownHalfRef.current !== store.half) {
      addedTimeShownHalfRef.current = store.half;
      const calcAdded = Math.min(
        5,
        Math.max(
          1,
          Math.round(
            1 +
              store.goals.length * 0.5 +
              (store.stats.homeFouls + store.stats.awayFouls) * 0.2 +
              store.cards.length * 0.4
          )
        )
      );
      addedTimeMinRef.current = calcAdded;
      fourthOfficialBoardRef.current = {
        board: { kind: 'added-time', minutes: calcAdded },
        timer: 4.8,
      };
      store.setBanner(`추가시간 +${calcAdded}분`, store.half === 2 ? '후반 막판 승부처! 관중석 함성 고조' : '전반 추가시간 돌입');
      bannerClearTimerRef.current = 2.6;
    }

    if (store.half === 2 && elapsedRatio >= 0.44 && !subBoardShownRef.current && !isRefereeMode) {
      subBoardShownRef.current = true;
      const tiredAi = players
        .filter((pl) => pl.team === activeAiTeam && pl.rolePos !== 'GK' && !pl.sentOff)
        .sort((a, b) => (b.isCaptain ? 1 : 0) - (a.isCaptain ? 1 : 0) || a.stamina - b.stamina)[0];
      if (tiredAi) {
        const aiClub = activeAiTeam === 'home' ? homeClub : awayClub;
        const benchSub = aiClub.roster[11 + (tiredAi.slotIndex % Math.max(1, aiClub.roster.length - 11))];
        const outNum = tiredAi.data.number;
        const outName = getPlayerName(tiredAi.data, store.useRealNames);
        const inNum = benchSub ? benchSub.number : 19;
        const inName = benchSub ? getPlayerName(benchSub, store.useRealNames) : '교체 자원';
        let armbandHandover: string | undefined;
        // Captain Armband Handover on Substitution!
        if (tiredAi.isCaptain) {
          tiredAi.isCaptain = false;
          const viceCap = players
            .filter((pl) => pl.team === activeAiTeam && pl.id !== tiredAi.id && pl.rolePos !== 'GK' && !pl.sentOff)
            .sort((a, b) => b.data.overall - a.data.overall)[0];
          if (viceCap) {
            viceCap.isCaptain = true;
            armbandHandover = `©️ 주장 완장 인계: #${outNum} ${outName} → #${viceCap.data.number} ${getPlayerName(viceCap.data, store.useRealNames)}`;
          }
        }
        tiredAi.stamina = 98; // Fresh legs enter!
        tiredAi.dirtLevel = 0; // Fresh clean kit!
        fourthOfficialBoardRef.current = {
          board: {
            kind: 'sub',
            outNumber: outNum,
            outName,
            inNumber: inNum,
            inName,
            teamName: aiClub.shortName,
            armbandHandover,
          },
          timer: 5.0,
        };
      }
    }

    // Crowd Emotional Temperature & Early Home-Fan Exits when trailing badly late
    if (store.half === 2 && elapsedRatio >= 0.55) {
      const homeDeficit = store.awayScore - store.homeScore;
      if (homeDeficit >= 2) {
        stadiumFx.crowdLeaveRatio = Math.min(0.38, (elapsedRatio - 0.5) * 0.65);
        stadiumFx.crowdExcitement = 0.08;
      } else {
        stadiumFx.crowdLeaveRatio = 0;
        stadiumFx.crowdExcitement = Math.max(
          stadiumFx.crowdExcitement,
          Math.abs(store.homeScore - store.awayScore) <= 1 ? 0.72 : 0.45
        );
      }
    }

    // Dynamic Mid-Match Weather Shift (sudden 2nd-half rain shower around 58'~65' activates wet-turf & wet-kit PBR!)
    if (
      store.half === 2 &&
      elapsedRatio >= 0.32 &&
      !weatherShiftCheckedRef.current &&
      !isOnlineGuest
    ) {
      weatherShiftCheckedRef.current = true;
      const curW = store.matchConfig.weather ?? 'clear';
      if ((curW === 'clear' || curW === 'humid') && Math.random() < 0.34) {
        store.setLiveMatchWeather('rain');
        broadcastCommentary.trigger('weather-rain');
        setSkillCallout('🌧️ 경기장에 빗방울이 떨어지기 시작합니다! 잔디가 미끄러워집니다!');
        store.setBanner('🌧️ 기상 변화 · 소나기 시작', '젖은 잔디로 공의 미끄러짐과 슬라이딩 거리가 증가합니다!');
        bannerClearTimerRef.current = 3.2;
      }
    }

    if (gkChipHintCdRef.current > 0) gkChipHintCdRef.current = Math.max(0, gkChipHintCdRef.current - dt);
    if (lateHeartbeatCdRef.current > 0) lateHeartbeatCdRef.current = Math.max(0, lateHeartbeatCdRef.current - dt);
    // Late-Match Thriller Tension Heartbeat Drum (82'+ when score diff <= 1!)
    if (
      store.half === 2 &&
      elapsedRatio >= 0.82 &&
      Math.abs(store.homeScore - store.awayScore) <= 1 &&
      lateHeartbeatCdRef.current <= 0
    ) {
      lateHeartbeatCdRef.current = 1.35;
      footballAudio.playHeartbeatPulse();
    }

    // Live GK 1-on-1 Rush Chip-Shot Sweet-Spot Tactical Alert!
    if (gkChipHintCdRef.current <= 0 && carrierIdRef.current && !isRefereeMode) {
      const car = players.find((pl) => pl.id === carrierIdRef.current);
      if (car && car.team === activeUserTeam) {
        const oppGoalX = activeUserTeam === 'home' ? HALF_LENGTH : -HALF_LENGTH;
        const oppGk = players.find((pl) => pl.team !== activeUserTeam && pl.rolePos === 'GK');
        if (
          oppGk &&
          Math.abs(car.x - oppGoalX) < 26 &&
          Math.abs(oppGk.x - oppGoalX) > 6.5 &&
          Math.hypot(oppGk.x - car.x, oppGk.z - car.z) < 15
        ) {
          gkChipHintCdRef.current = 7.5;
          setSkillCallout('🎯 키퍼 전진! 지금 Q+D 칩슛 찬스!');
        }
      }
    }

    // 80'+ Trailing Team Auto Total-Attack CB Emergency Striker Activation!
    if (store.half === 2 && elapsedRatio >= 0.78) {
      const aiTrailing =
        (activeAiTeam === 'home' && store.homeScore < store.awayScore) ||
        (activeAiTeam === 'away' && store.awayScore < store.homeScore);
      if (aiTrailing) {
        if (activeAiTeam === 'home' && store.homeTactic !== 1) store.setHomeTactic(1);
        else if (activeAiTeam === 'away' && store.awayTactic !== 1) store.setAwayTactic(1);
      }
    }

    if (fourthOfficialBoardRef.current.timer > 0) {
      fourthOfficialBoardRef.current.timer -= dt;
      if (fourthOfficialBoardRef.current.timer <= 0) {
        fourthOfficialBoardRef.current.board = null;
      }
    }
    if (refAppealRef.current.timer > 0) {
      refAppealRef.current.timer -= dt;
      if (refAppealRef.current.timer <= 0) refAppealRef.current.text = null;
    }
    if (woodworkCooldownRef.current > 0) {
      woodworkCooldownRef.current = Math.max(0, woodworkCooldownRef.current - dt);
    }
    if (saveReplayCooldownRef.current > 0) {
      saveReplayCooldownRef.current = Math.max(0, saveReplayCooldownRef.current - dt);
    }
    cameraFocusRef.current.cardCloseup = undefined;

    // Trigger Instant Short Super Save Slow-Mo Replay (~0.42s after the physical GK save!)
    if (pendingSaveReplayRef.current && !isOnlinePvP && !isRefereeMode) {
      pendingSaveReplayRef.current.timer -= dt;
      if (pendingSaveReplayRef.current.timer <= 0) {
        const pending = pendingSaveReplayRef.current;
        pendingSaveReplayRef.current = null;
        if (replayBufferRef.current.length >= 10) {
          const curP = body.translation();
          const curV = body.linvel();
          saveResumeStateRef.current = {
            resumeMode: 'playing',
            ballPos: [curP.x, curP.y, curP.z],
            ballVel: [curV.x, curV.y, curV.z],
            ballSpin: { ...ballSpinRef.current },
            carrierId: carrierIdRef.current,
            players: players.map((pl) => ({
              x: pl.x,
              y: pl.y,
              z: pl.z,
              vx: pl.vx,
              vz: pl.vz,
              rotY: pl.rotY,
              anim: pl.anim as AnimationState,
            })),
          };
          const saveStartT = pending.saveTime - 2.0;
          const trimmedSave = replayBufferRef.current.filter((fr) => fr.t >= saveStartT);
          activeReplayFramesRef.current =
            trimmedSave.length >= 10 ? trimmedSave : replayBufferRef.current.slice(-72);
          body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          body.setAngvel({ x: 0, y: 0, z: 0 }, true);
          stadiumFx.replayKind = 'save';
          stadiumFx.varOffsideActive = false;
          stadiumFx.replaySpeed = 0.48;
          cameraFocusRef.current.scoringTeam = pending.gkTeam === 'home' ? 'away' : 'home';
          replayModeRef.current = true;
          replayPlaybackTimerRef.current = 0;
          store.setMatchPhase('goal-replay');
          store.setReplayState(true, 0);
          store.setBanner('🧤 SUPER SAVE REPLAY', `${pending.gkName} 결정적 슈퍼 세이브!`);
          return;
        }
      }
    }

    // Delayed Offside Flag Resolution (Realistic Assistant Referee keeps flag down until phase concludes!)
    if (pendingOffsideRef.current && !isRefereeMode) {
      const po = pendingOffsideRef.current;
      const curCar = players.find((pl) => pl.id === carrierIdRef.current);
      if (curCar && curCar.team !== po.team) {
        // Defending team cleanly regained possession -> play on (advantage)!
        pendingOffsideRef.current = null;
      } else {
        po.delayTimer -= dt;
        if (po.delayTimer <= 0) {
          pendingOffsideRef.current = null;
          pendingSaveReplayRef.current = null;
          footballAudio.playWhistle('long');
          store.updateStats((st) => ({
            ...st,
            homeOffsides: po.team === 'home' ? st.homeOffsides + 1 : st.homeOffsides,
            awayOffsides: po.team === 'away' ? st.awayOffsides + 1 : st.awayOffsides,
          }));
          // Launch Semi-Automated 3D VAR Offside Line Sweep Replay showing defender/attacker body check!
          if (!isOnlinePvP && po.offsideSnapshot) {
            const snap = po.offsideSnapshot;
            offsideReplayDataRef.current = {
              ...snap,
              playerName: po.playerName,
              team: po.team,
              spot: po.spot,
            };
            stadiumFx.replayKind = 'offside';
            stadiumFx.varOffsideActive = true;
            stadiumFx.varOffsideProgress = 0;
            stadiumFx.varOffsideDefX = snap.defX;
            stadiumFx.varOffsideDefZ = snap.defZ;
            stadiumFx.varOffsideAttX = snap.attX;
            stadiumFx.varOffsideAttZ = snap.attZ;
            stadiumFx.varOffsideCm = snap.offsideCm;
            stadiumFx.varOffsidePlayerName = po.playerName;
            body.setLinvel({ x: 0, y: 0, z: 0 }, true);
            body.setAngvel({ x: 0, y: 0, z: 0 }, true);
            replayModeRef.current = true;
            replayPlaybackTimerRef.current = 0;
            store.setMatchPhase('goal-replay');
            store.setReplayState(true, 0);
            broadcastCommentary.trigger('var-offside', { player: po.playerName });
            store.setBanner(
              '🖥️ VAR 오프사이드 라인 판독',
              `${po.playerName} · 최종 수비수 기준 +${snap.offsideCm}cm 오프사이드 확인`
            );
            return;
          }
          const oppTeam = po.team === 'home' ? 'away' : 'home';
          store.setSetPiece('freekick', oppTeam, po.spot);
          store.setMatchPhase('set-piece');
          store.setBanner('🚩 OFFSIDE (지연 기)', `${po.playerName} 오프사이드 판정`);
          setPieceTimerRef.current = oppTeam === activeUserTeam ? 4.2 : 1.45;
          setPieceTriggerRef.current = 'none';
          setPieceAimRef.current = [oppTeam === 'home' ? 1 : -1, 0];
          resetBallAt(po.spot[0], BALL_RADIUS + 0.05, po.spot[1]);
          return;
        }
      }
    }

    // Visceral Hitstop micro-freeze (0.036s impact stop on Power Shot / Volley / Overhead / Laser!)
    if (hitstopTimerRef.current > 0) {
      hitstopTimerRef.current = Math.max(0, hitstopTimerRef.current - dt);
      return;
    }

    if (inputBufferRef.current) {
      inputBufferRef.current.timer -= dt;
      if (inputBufferRef.current.timer <= 0) inputBufferRef.current = null;
    }
    if (counterAttackRef.current) {
      counterAttackRef.current.timer -= dt;
      if (counterAttackRef.current.timer <= 0) counterAttackRef.current = null;
    }
    if (lastShotTelemetryRef.current) {
      lastShotTelemetryRef.current.timer -= dt;
      if (lastShotTelemetryRef.current.timer <= 0) lastShotTelemetryRef.current = null;
    }
    // Smooth EA FC Dramatic Power-Shot Camera Zoom!
    const targetPowerZoom =
      chargeStateRef.current.active && chargeStateRef.current.action === 'power-shot'
        ? Math.min(1, chargeStateRef.current.charge * 1.15)
        : 0;
    stadiumFx.powerZoom = THREE.MathUtils.lerp(
      stadiumFx.powerZoom,
      targetPowerZoom,
      Math.min(1, dt * (targetPowerZoom > 0 ? 7.5 : 4.5))
    );
    if (stadiumFx.teamPressTimer > 0) stadiumFx.teamPressTimer = Math.max(0, stadiumFx.teamPressTimer - dt);
    if (stadiumFx.teamPressCooldown > 0) stadiumFx.teamPressCooldown = Math.max(0, stadiumFx.teamPressCooldown - dt);
    if (stadiumFx.offsideTrapTimer > 0) stadiumFx.offsideTrapTimer = Math.max(0, stadiumFx.offsideTrapTimer - dt);
    if (stadiumFx.offsideTrapCooldown > 0) stadiumFx.offsideTrapCooldown = Math.max(0, stadiumFx.offsideTrapCooldown - dt);
    if (stadiumFx.introFlyInTimer > 0) stadiumFx.introFlyInTimer = Math.max(0, stadiumFx.introFlyInTimer - dt);

    if (kickLockoutRef.current > 0) kickLockoutRef.current -= dt;
    if (foulCooldownRef.current > 0) foulCooldownRef.current = Math.max(0, foulCooldownRef.current - dt);
    if (selfFlickTimerRef.current > 0) selfFlickTimerRef.current = Math.max(0, selfFlickTimerRef.current - dt);
    if (recentPassReceiveRef.current) {
      recentPassReceiveRef.current.timer -= dt;
      if (recentPassReceiveRef.current.timer <= 0) recentPassReceiveRef.current = null;
    }
    if (lastAssisterRef.current) {
      lastAssisterRef.current.timer -= dt;
      if (lastAssisterRef.current.timer <= 0) lastAssisterRef.current = null;
    }

    if (chargeStateRef.current.active) {
      const rate = chargeStateRef.current.action === 'power-shot' ? 1.15 : 1.4;
      chargeStateRef.current.charge = Math.min(1, chargeStateRef.current.charge + dt * rate);
    }

    const bPos = body.translation();
    const bVel = body.linvel();
    const weather = store.matchConfig.weather ?? 'clear';
    if (!carrierIdRef.current) {
      const spin = ballSpinRef.current;
      // Apply Magnus aerodynamic curve, dip, and late-flight knuckleball vortex flutter!
      if (Math.abs(spin.curveY) > 0.05 || Math.abs(spin.dipY) > 0.05 || (spin.knuckleWobble ?? 0) > 0.05) {
        spin.wobblePhase = (spin.wobblePhase ?? 0) + dt;
        const [mx, my, mz] = computeMagnusForce(bVel.x, bVel.y, bVel.z, spin);
        body.applyImpulse({ x: mx * dt, y: my * dt, z: mz * dt }, true);
        spin.curveY *= 1 - dt * 0.55;
        spin.dipY *= 1 - dt * 0.55;
        if (spin.knuckleWobble) spin.knuckleWobble *= 1 - dt * 0.42;
      }

      // Weather/Wet-Turf Physics: ball skids across wet grass, snow adds crisp rolling drag, & storm crosswind nudges high balls!
      if ((weather === 'rain' || weather === 'snow') && bPos.y > 2.4) {
        const crossWindZ = weather === 'snow' ? 0.42 : 0.65;
        body.applyImpulse({ x: 0, y: 0, z: crossWindZ * dt }, true);
      }
      if (weather === 'snow' && bPos.y < 0.42) {
        // Light snow cushions ground rolling balls slightly!
        body.setLinvel({ x: bVel.x * (1 - dt * 0.45), y: bVel.y, z: bVel.z * (1 - dt * 0.45) }, true);
      }
      if ((weather === 'rain' || weather === 'humid') && bPos.y < 0.42) {
        const hSpd = Math.hypot(bVel.x, bVel.z);
        if (hSpd > 3.5 && hSpd < 42) {
          const skidBoost = weather === 'rain' ? 0.52 : 0.24;
          body.applyImpulse(
            { x: (bVel.x / hSpd) * skidBoost * dt, y: 0, z: (bVel.z / hSpd) * skidBoost * dt },
            true
          );
          if (weather === 'rain' && hSpd > 11 && Math.random() < dt * 8) {
            triggerTurfBurst(bPos.x, 0.05, bPos.z, 'rain-splash', bVel.x / hSpd, bVel.z / hSpd);
          }
        }
      }

      if (wallBlockWindowRef.current > 0) {
        wallBlockWindowRef.current = Math.max(0, wallBlockWindowRef.current - dt);
        const ballSpdWall = Math.hypot(bVel.x, bVel.z);
        if (ballSpdWall > 8 && bPos.y < 2.25) {
          for (const wd of players) {
            if (wallDefenderIdsRef.current.includes(wd.id)) {
              if (Math.hypot(wd.x - bPos.x, wd.z - bPos.z) < 0.78) {
                wallBlockWindowRef.current = 0;
                body.setLinvel(
                  {
                    x: -bVel.x * 0.36 + (Math.random() - 0.5) * 3,
                    y: 3.4 + Math.random() * 1.5,
                    z: bVel.z * 0.45 + (Math.random() - 0.5) * 6,
                  },
                  true
                );
                footballAudio.playKick('header');
                footballAudio.playCrowdGasp();
                setSkillCallout('🧱 수비벽 육탄 방어 굴절!');
                break;
              }
            }
          }
        }
      }

      // Woodwork (Goalpost / Crossbar) Impact Detection -> Metallic "CLANG!" + Shooter Reaction!
      const ballSpdNow = Math.hypot(bVel.x, bVel.y, bVel.z);
      if (
        woodworkCooldownRef.current <= 0 &&
        ballSpdNow > 5.5 &&
        Math.abs(bPos.x) > HALF_LENGTH - 0.85 &&
        Math.abs(bPos.x) < HALF_LENGTH + 0.55
      ) {
        const hitLeftOrRightPost =
          Math.abs(Math.abs(bPos.z) - GOAL_HALF_WIDTH) < 0.45 && bPos.y < GOAL_HEIGHT + 0.35;
        const hitCrossbar =
          Math.abs(bPos.z) < GOAL_HALF_WIDTH + 0.3 && Math.abs(bPos.y - GOAL_HEIGHT) < 0.4;
        if (hitLeftOrRightPost || hitCrossbar) {
          woodworkCooldownRef.current = 1.65;
          footballAudio.playPostHit();
          footballAudio.playCrowdOoh();
          triggerPostVibration(bPos.x > 0 ? 1 : -1, 1.25);
          triggerTurfBurst(bPos.x, Math.max(0.4, bPos.y), bPos.z, 'post-spark', bPos.x > 0 ? -1 : 1, 0);
          cameraFocusRef.current.shakeIntensity = 0.72;
          const shooter = lastTouchPlayerRef.current;
          if (shooter) {
            shooter.anim = 'disappointed';
            shooter.animTimer = 1.25;
            triggerManagerReaction(shooter.team, 'head-clutch', 2.8);
            store.updateStats((st) => ({
              ...st,
              homeWoodworkHits:
                shooter.team === 'home' ? (st.homeWoodworkHits ?? 0) + 1 : st.homeWoodworkHits ?? 0,
              awayWoodworkHits:
                shooter.team === 'away' ? (st.awayWoodworkHits ?? 0) + 1 : st.awayWoodworkHits ?? 0,
            }));
          }
          store.setBanner(
            hitCrossbar ? '💥 크로스바 강타!! (깡!)' : '💥 골포스트 강타!! (깡!)',
            shooter ? `${getPlayerName(shooter.data, store.useRealNames)} 아쉬운 탄식!` : '골대를 맞고 튕겨 나갑니다!'
          );
          broadcastCommentary.trigger('woodwork', {
            player: shooter ? getPlayerName(shooter.data, store.useRealNames) : undefined,
          });
          bannerClearTimerRef.current = 1.8;
          if (replayBufferRef.current.length > 12) {
            const minWood = Math.max(
              1,
              Math.min(
                90,
                Math.floor((localElapsedRef.current / Math.max(1, store.matchConfig.halfDurationSec)) * 45) +
                  (store.half === 2 ? 45 : 0)
              )
            );
            const sampled = replayBufferRef.current.filter((_, idx) => idx % 2 === 0).slice(-72);
            store.addMatchHighlight({
              id: `mh-post-${Date.now()}`,
              title: `${minWood}' ${shooter ? getPlayerName(shooter.data, store.useRealNames) : ''} ${hitCrossbar ? '크로스바 강타!' : '골포스트 강타!'}`,
              tag: '💥 골대 강타',
              homeClubId: homeClub.id,
              awayClubId: awayClub.id,
              scoreText: `${store.homeScore} - ${store.awayScore}`,
              minute: minWood,
              createdAt: Date.now(),
              frames: sampled,
            });
          }
        }
      }

      // Tick pass target timer (NO artificial mid-air curving! Ball travels laser-straight!)
      if (passTargetRef.current) {
        passTargetRef.current.timer -= dt;
        if (passTargetRef.current.timer <= 0) {
          passTargetRef.current = null;
        }
      }
    } else {
      passTargetRef.current = null;
    }

    const getControlAxes = (): { ix: number; iz: number; sprint: boolean } => {
      const k = keysRef.current;
      let up = k.has('ArrowUp') ? 1 : 0;
      let down = k.has('ArrowDown') ? 1 : 0;
      let left = k.has('ArrowLeft') ? 1 : 0;
      let right = k.has('ArrowRight') ? 1 : 0;
      let sprint = k.has('e');

      if (gp.connected) {
        if (Math.abs(gp.moveX) > 0.05 || Math.abs(gp.moveZ) > 0.05) {
          right = Math.max(0, gp.moveX);
          left = Math.max(0, -gp.moveX);
          down = Math.max(0, gp.moveZ);
          up = Math.max(0, -gp.moveZ);
        }
        if (gp.sprint) sprint = true;
      }

      if (store.cameraMode === 'pro') {
        const uDir = activeUserTeam === 'home' ? 1 : -1;
        return { ix: (up - down) * uDir, iz: (right - left) * uDir, sprint };
      }
      return { ix: right - left, iz: down - up, sprint };
    };

    const { ix: userIx, iz: userIz, sprint: userSprint } = getControlAxes();

    // Referee Mode movement & incident engine
    if (isRefereeMode) {
      const ref = refereeRenderRef.current;
      const moveLen = Math.hypot(userIx, userIz);
      const refSpeed = userSprint ? 9.8 : 6.4;
      if (moveLen > 0.05) {
        const nx = userIx / moveLen;
        const nz = userIz / moveLen;
        ref.x = Math.max(-HALF_LENGTH + 2, Math.min(HALF_LENGTH - 2, ref.x + nx * refSpeed * dt));
        ref.z = Math.max(-HALF_WIDTH + 2, Math.min(HALF_WIDTH - 2, ref.z + nz * refSpeed * dt));
        ref.rotY = Math.atan2(nx, nz);
        ref.anim = userSprint ? 'sprint' : 'jog';
      } else {
        ref.anim = 'idle';
        ref.rotY = Math.atan2(bPos.x - ref.x, bPos.z - ref.z);
      }

      refSampleTimerRef.current += dt;
      if (refSampleTimerRef.current >= 0.8) {
        refSampleTimerRef.current = 0;
        const distToBall = Math.hypot(ref.x - bPos.x, ref.z - bPos.z);
        store.sampleRefereePositioning(distToBall >= 4.5 && distToBall <= 18);
      }

      const activeInc = store.activeIncident;
      if (activeInc && Date.now() - activeInc.timestamp > 4800) {
        store.recordRefereeMissed(activeInc);
      }

      refIncidentCooldownRef.current -= dt;
      if (!activeInc && refIncidentCooldownRef.current <= 0) {
        refIncidentCooldownRef.current = 6.5 + Math.random() * 5.0;
        const carrier = players.find((p) => p.id === carrierIdRef.current);
        const opp = players.find(
          (p) =>
            carrier &&
            p.team !== carrier.team &&
            !p.sentOff &&
            Math.hypot(p.x - carrier.x, p.z - carrier.z) < 7
        );
        if (carrier && opp) {
          const inBox = isInsidePenaltyBox(carrier.x, carrier.z, opp.team);
          const roll = Math.random();
          let inc: RefereeIncident;
          if (inBox && roll < 0.4) {
            inc = {
              id: `inc-${Date.now()}`,
              type: 'foul-box',
              offenderTeam: opp.team,
              offenderId: opp.id,
              offenderName: getPlayerName(opp.data, store.useRealNames),
              x: carrier.x,
              z: carrier.z,
              timestamp: Date.now(),
              expectedAction: 'penalty',
              resolved: false,
              description: `페널티 박스 안 거친 태클! (${getPlayerName(opp.data, store.useRealNames)})`,
            };
          } else if (roll < 0.25) {
            inc = {
              id: `inc-${Date.now()}`,
              type: 'foul-hard',
              offenderTeam: opp.team,
              offenderId: opp.id,
              offenderName: getPlayerName(opp.data, store.useRealNames),
              x: carrier.x,
              z: carrier.z,
              timestamp: Date.now(),
              expectedAction: 'yellow',
              resolved: false,
              description: `역습 저지 뒤태클! (${getPlayerName(opp.data, store.useRealNames)})`,
            };
          } else if (roll < 0.42) {
            inc = {
              id: `inc-${Date.now()}`,
              type: 'foul-red',
              offenderTeam: opp.team,
              offenderId: opp.id,
              offenderName: getPlayerName(opp.data, store.useRealNames),
              x: carrier.x,
              z: carrier.z,
              timestamp: Date.now(),
              expectedAction: 'red',
              resolved: false,
              description: `명백한 득점 기회 저지 위험 태클! (${getPlayerName(opp.data, store.useRealNames)})`,
            };
          } else if (roll < 0.65) {
            inc = {
              id: `inc-${Date.now()}`,
              type: 'foul-soft',
              offenderTeam: opp.team,
              offenderId: opp.id,
              offenderName: getPlayerName(opp.data, store.useRealNames),
              x: carrier.x,
              z: carrier.z,
              timestamp: Date.now(),
              expectedAction: 'warning',
              resolved: false,
              description: `경미한 몸싸움 반칙 (${getPlayerName(opp.data, store.useRealNames)})`,
            };
          } else if (roll < 0.82) {
            inc = {
              id: `inc-${Date.now()}`,
              type: 'offside',
              offenderTeam: carrier.team,
              offenderId: carrier.id,
              offenderName: getPlayerName(carrier.data, store.useRealNames),
              x: carrier.x,
              z: carrier.z,
              timestamp: Date.now(),
              expectedAction: 'offside',
              resolved: false,
              description: `최종 수비 라인 뒤 침투 의심 (${getPlayerName(carrier.data, store.useRealNames)})`,
            };
          } else {
            inc = {
              id: `inc-${Date.now()}`,
              type: 'clean-tackle',
              offenderTeam: opp.team,
              offenderId: opp.id,
              offenderName: getPlayerName(opp.data, store.useRealNames),
              x: carrier.x,
              z: carrier.z,
              timestamp: Date.now(),
              expectedAction: 'advantage',
              resolved: false,
              description: `공을 먼저 건드린 정당한 태클 (어드밴티지 권장)`,
            };
          }
          store.setActiveIncident(inc);
          // Offending player turns toward referee and visually appeals!
          opp.anim = 'appeal';
          opp.animTimer = 1.6;
          opp.rotY = Math.atan2(ref.x - opp.x, ref.z - opp.z);
          const appealQuotes = [
            `"주심! 공을 먼저 건드렸습니다!"`,
            `"억울합니다! 정당한 어깨 싸움이었어요!"`,
            `"VAR 확인해 주세요! 반칙 아닙니다!"`,
          ];
          refAppealRef.current = {
            text: `${getPlayerName(opp.data, store.useRealNames)}: ${appealQuotes[Math.floor(Math.random() * appealQuotes.length)]}`,
            timer: 3.4,
          };
        }
      }
    } else {
      // On-Pitch AI Referee (Diagonal System of Control + Attacking Advantage Resolution!)
      const ref = refereeRenderRef.current;
      const targetRefX = THREE.MathUtils.clamp(bPos.x * 0.86 - Math.sign(bPos.x || 1) * 5.2, -HALF_LENGTH + 6, HALF_LENGTH - 6);
      const targetRefZ = THREE.MathUtils.clamp(bPos.z * 0.65 + (bPos.z >= 0 ? -8.2 : 8.2), -HALF_WIDTH + 4, HALF_WIDTH - 4);
      const rdx = targetRefX - ref.x;
      const rdz = targetRefZ - ref.z;
      const rDist = Math.hypot(rdx, rdz);
      const adv = advantageRef.current;
      const showAdvGesture = Boolean(adv && adv.active && adv.timer > 2.2);

      if (rDist > 1.4) {
        const refSpd = Math.min(7.4, rDist * 1.65);
        ref.x += (rdx / rDist) * refSpd * dt;
        ref.z += (rdz / rDist) * refSpd * dt;
        ref.rotY = Math.atan2(rdx, rdz);
        ref.speed = refSpd;
        ref.anim = showAdvGesture ? 'advantage' : refSpd > 6.2 ? 'sprint' : 'jog';
      } else {
        ref.speed = 0;
        ref.rotY = Math.atan2(bPos.x - ref.x, bPos.z - ref.z);
        ref.anim = showAdvGesture ? 'advantage' : 'idle';
      }

      // Live Attacking Advantage Window Check:
      // If defending team cleanly wins possession before advantage succeeds -> pull play back & award foul!
      if (adv && adv.active) {
        adv.timer -= dt;
        const curCar = players.find((pl) => pl.id === carrierIdRef.current);
        if (curCar && curCar.team !== adv.victimTeam && adv.timer > 0.5) {
          const offObj = players.find((pl) => pl.id === adv.offenderId);
          const vicObj = players.find((pl) => pl.id === adv.victimId);
          const savedSpot = adv.spot;
          const savedSevere = adv.isSevere;
          advantageRef.current = null;
          if (offObj && vicObj) {
            setSkillCallout('📯 어드밴티지 무산 — 원 반칙 지점으로 프리킥 선언!');
            triggerFoul(offObj, vicObj, savedSevere, true, savedSpot);
            return;
          }
        } else if (adv.timer <= 0) {
          advantageRef.current = null;
        }
      }
    }

    const findNearestChaser = (team: 'home' | 'away', excludeId?: string) => {
      let best: RuntimePlayer | null = null;
      let bestD = Infinity;
      for (const p of players) {
        if (p.team === team && p.rolePos !== 'GK' && !p.sentOff && p.id !== excludeId) {
          const d = Math.hypot(p.x - bPos.x, p.z - bPos.z);
          if (d < bestD) {
            bestD = d;
            best = p;
          }
        }
      }
      return best;
    };

    const currentCarrier = players.find((p) => p.id === carrierIdRef.current) ?? null;
    const homeHasBall = currentCarrier?.team === 'home';
    const awayHasBall = currentCarrier?.team === 'away';

    if (homeHasBall) homePossAccumRef.current += 1;
    else if (awayHasBall) awayPossAccumRef.current += 1;

    if (!isRefereeMode && !isPlayerCareer && currentCarrier && currentCarrier.team === activeUserTeam) {
      controlledIdRef.current = currentCarrier.id;
    }

    const nearestHomeChaser = findNearestChaser(
      'home',
      !isRefereeMode && activeUserTeam === 'home' ? controlledIdRef.current : undefined
    );
    const nearestAwayChaser = findNearestChaser(
      'away',
      !isRefereeMode && activeUserTeam === 'away' ? controlledIdRef.current : undefined
    );

    aiDecisionTimerRef.current += dt;
    const runAiDecision = aiDecisionTimerRef.current >= diffProfile.decisionIntervalSec;
    if (runAiDecision) aiDecisionTimerRef.current = 0;

    const { offsideLineHome: frameOffsideHome, offsideLineAway: frameOffsideAway } =
      computeOffsideLines(players);
    shieldingCarrierIdRef.current = null;

    // UPDATE ALL 22 PLAYERS
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.sentOff) {
        if (renderRefs.current[i]?.current) renderRefs.current[i].current.sentOff = true;
        continue;
      }

      if (p.animTimer > 0) p.animTimer -= dt;
      if (p.skillTimer > 0) {
        p.skillTimer -= dt;
        if (p.skillTimer <= 0) {
          p.skillTimer = 0;
          p.activeSkill = null;
        }
      }
      if (p.stunTimer > 0) p.stunTimer -= dt;
      if (p.runTimer > 0) {
        p.runTimer -= dt;
        if (p.runTimer <= 0) p.isMakingRun = false;
      }

      const isUserControlled = !isRefereeMode && p.id === controlledIdRef.current;
      const isSpeedster = hasTrait(p.traits, 'speedster');
      const isQuickStep = hasTrait(p.traits, 'quick-step');
      const isTechDrib = hasTrait(p.traits, 'technical-dribbler');
      const isRelentless = hasTrait(p.traits, 'relentless');
      const isSuperSubBoost = store.half === 2 && hasTrait(p.traits, 'super-sub');
      const isBigGameHunter =
        hasTrait(p.traits, 'big-game-hunter') &&
        (Boolean(derbyNameRef.current) ||
          Boolean(store.matchConfig.isCupMatch) ||
          (store.half === 2 && elapsedRatio >= 0.65));
      const isComebackCaution =
        isPlayerCareer &&
        p.data.id === playerCareer?.player.id &&
        (playerCareer?.comebackCautionMatches ?? 0) > 0;
      const injurySpeedScale =
        isComebackCaution && playerCareer?.injuryPart === 'hamstring'
          ? 0.91
          : isComebackCaution && playerCareer?.injuryPart === 'ankle'
          ? 0.94
          : 1.0;
      const isBrickWall = hasTrait(p.traits, 'brick-wall');
      const isSlideMaster = hasTrait(p.traits, 'slide-master');
      const isJockeyPro = hasTrait(p.traits, 'jockey-pro');
      const staminaSpeedScale = p.stamina < 30 ? 0.78 + (p.stamina / 30) * 0.22 : 1.0;
      const baseMaxSpeed =
        (6.3 + (p.data.stats.pac / 100) * 3.5) *
        (isSuperSubBoost ? 1.14 : 1.0) *
        (isBigGameHunter ? 1.1 : 1.0) *
        injurySpeedScale *
        staminaSpeedScale;
      const sprintBonus = isSpeedster ? 1.48 : 1.32;
      const dribbleDrag = carrierIdRef.current === p.id ? (isTechDrib ? 1.0 : 0.93) : 1.0;
      const accelLerp = isQuickStep ? 18 : isJockeyPro && carrierIdRef.current !== p.id ? 15.5 : 12;

      if (p.slideTimer > 0) {
        // Wet/rainy grass gives longer slide-tackle glide momentum + mud stains + continuous turf spray!
        const slideDrag = weather === 'rain' ? 1.55 : weather === 'humid' ? 2.15 : 2.75;
        p.dirtLevel = Math.min(1, (p.dirtLevel ?? 0) + dt * (weather === 'rain' ? 0.95 : 0.5));
        p.slideTimer -= dt;
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= 1 - dt * slideDrag;
        p.vz *= 1 - dt * slideDrag;
        p.anim = 'slide';

        if (p.slideTimer > 0.14 && Math.random() < 0.34) {
          triggerTurfBurst(
            p.x,
            0.05,
            p.z,
            weather === 'rain' ? 'rain-splash' : 'slide',
            Math.sin(p.rotY),
            Math.cos(p.rotY)
          );
        }

        // Slide foot extends ~0.65m ahead of pelvis center!
        const footX = p.x + Math.sin(p.rotY) * 0.65;
        const footZ = p.z + Math.cos(p.rotY) * 0.65;
        const distBall = Math.min(
          Math.hypot(p.x - bPos.x, p.z - bPos.z),
          Math.hypot(footX - bPos.x, footZ - bPos.z)
        );
        const slideReach = isSlideMaster ? 2.45 : isBrickWall ? 2.2 : 1.95;
        if (distBall < slideReach && carrierIdRef.current !== p.id) {
          const prev = currentCarrier;
          if (prev && prev.team !== p.team) prev.stunTimer = 0.72;
          carrierIdRef.current = p.id;
          lastTouchPlayerRef.current = p;
          lastTouchTeamRef.current = p.team;
          p.matchRating = Math.min(10, p.matchRating + 0.25);
          broadcastCommentary.trigger('slide-clean', {
            player: getPlayerName(p.data, store.useRealNames),
          });
          if (p.team === activeUserTeam) {
            store.advanceDailyMission('slide-tackle', 1);
          }
          if (isSlideMaster) setSkillCallout('✂️ 슬라이딩 장인 클린 탈취!');
          else if (isBrickWall) setSkillCallout('🛡️ 통곡의 벽 슬라이딩 태클!');
          else setSkillCallout('✂️ 클린 슬라이딩 태클!');
          store.updateStats((st) => ({
            ...st,
            homeTackles: p.team === 'home' ? st.homeTackles + 1 : st.homeTackles,
            awayTackles: p.team === 'away' ? st.awayTackles + 1 : st.awayTackles,
          }));
        } else if (currentCarrier && currentCarrier.team !== p.team) {
          const distOpp = Math.hypot(p.x - currentCarrier.x, p.z - currentCarrier.z);
          const foulProb = isSlideMaster ? 0.18 : isBrickWall ? 0.3 : 0.75;
          if (distOpp < 1.1 && !isRefereeMode && foulCooldownRef.current <= 0 && Math.random() < foulProb) {
            p.slideTimer = 0;
            triggerFoul(p, currentCarrier, true);
            return;
          }
        }
      } else if (p.anim === 'diving-header' && p.animTimer > 0) {
        // Horizontal Superman airborne glide & cushioned grass slide during Diving Header!
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.vx *= Math.max(0, 1 - dt * 2.8);
        p.vz *= Math.max(0, 1 - dt * 2.8);
      } else if (p.skillTimer > 0) {
        // TRUE MULTI-PHASE 3D SKILL MOVE BODY CHOREOGRAPHY + REAL BOOT-TAP AUDIO & TURF BURSTS!
        const sk = p.activeSkill ?? 'ball-roll';
        const dur = Math.max(0.25, p.skillDuration ?? 0.48);
        const u = THREE.MathUtils.clamp(1 - p.skillTimer / dur, 0, 1);
        const fx = p.skillDirX ?? Math.sin(p.rotY);
        const fz = p.skillDirZ ?? Math.cos(p.rotY);
        // Character's local LEFT (+1) and RIGHT (-1) basis perpendicular to facing direction
        const leftX = fz;
        const leftZ = -fx;
        const mask = p.skillTouchMask ?? 0;

        if (sk === 'ball-roll') {
          // Glide forward & cleanly sidestep laterally to the left as sole rolls the ball across!
          const latBoost = u >= 0.16 && u <= 0.88 ? 6.4 : 2.2;
          p.vx = fx * 4.8 + leftX * latBoost;
          p.vz = fz * 4.8 + leftZ * latBoost;
          p.rotY = Math.atan2(fx, fz);
          if (u >= 0.18 && (mask & 1) === 0) {
            p.skillTouchMask = mask | 1;
            footballAudio.playKick('pass');
          }
        } else if (sk === 'stepover') {
          // Phase 1 (0..64%): Rhythmic feint while both legs scissor over ball -> Phase 2: Explosive diagonal exit burst!
          if (u < 0.64) {
            const sway = Math.sin((u / 0.64) * Math.PI * 2) * 1.9;
            p.vx = fx * 3.4 + leftX * sway;
            p.vz = fz * 3.4 + leftZ * sway;
            p.rotY = Math.atan2(fx, fz);
          } else {
            const exitX = fx * 0.82 - leftX * 0.57;
            const exitZ = fz * 0.82 - leftZ * 0.57;
            p.vx = exitX * 13.8;
            p.vz = exitZ * 13.8;
            p.rotY = Math.atan2(exitX, exitZ);
            if ((mask & 1) === 0) {
              p.skillTouchMask = mask | 1;
              footballAudio.playKick('pass');
              triggerTurfBurst(p.x, 0.05, p.z, 'kick', exitX, exitZ);
            }
          }
        } else if (sk === 'elastico') {
          // Touch 1 (0..46%): Fake sharply OUTWARD right -> Touch 2 (46..100%): Explode violently INWARD left!
          if (u < 0.46) {
            p.vx = fx * 4.6 - leftX * 4.2;
            p.vz = fz * 4.6 - leftZ * 4.2;
            p.rotY = Math.atan2(fx, fz);
            if (u >= 0.08 && (mask & 1) === 0) {
              p.skillTouchMask = mask | 1;
              footballAudio.playKick('pass');
            }
          } else {
            const cutX = fx * 0.86 + leftX * 0.51;
            const cutZ = fz * 0.86 + leftZ * 0.51;
            p.vx = cutX * 14.4;
            p.vz = cutZ * 14.4;
            p.rotY = Math.atan2(cutX, cutZ);
            if ((mask & 2) === 0) {
              p.skillTouchMask = mask | 2;
              footballAudio.playKick('pass');
              triggerTurfBurst(p.x, 0.05, p.z, 'kick', cutX, cutZ);
            }
          }
        } else if (sk === 'roulette') {
          // 360° Zidane Marseille Pirouette: smooth forward S-curve glide while body spins full 360°!
          const curveLat = Math.sin(u * Math.PI * 2) * 2.8;
          const fwdSpd = u > 0.78 ? 12.2 : 8.2;
          p.vx = fx * fwdSpd + leftX * curveLat;
          p.vz = fz * fwdSpd + leftZ * curveLat;
          p.rotY = Math.atan2(fx, fz);
          if (u >= 0.1 && (mask & 1) === 0) {
            p.skillTouchMask = mask | 1;
            footballAudio.playKick('pass');
          }
          if (u >= 0.48 && (mask & 2) === 0) {
            p.skillTouchMask = mask | 2;
            footballAudio.playKick('pass');
            triggerTurfBurst(p.x, 0.05, p.z, 'kick', fx, fz);
          }
        } else if (sk === 'heel-flick') {
          // Phase 1 (0..34%): Tight hop & heel back-tap -> Phase 2: Explosive sprint knock-on burst!
          const fwdSpd = u < 0.34 ? 5.2 : 14.6;
          p.vx = fx * fwdSpd;
          p.vz = fz * fwdSpd;
          p.rotY = Math.atan2(fx, fz);
          if (u >= 0.08 && (mask & 1) === 0) {
            p.skillTouchMask = mask | 1;
            footballAudio.playKick('pass');
          }
          if (u >= 0.34 && (mask & 2) === 0) {
            p.skillTouchMask = mask | 2;
            footballAudio.playKick('pass');
            triggerTurfBurst(p.x, 0.05, p.z, 'kick', fx, fz);
          }
        } else if (sk === 'rainbow') {
          // Phase 1 (0..30%): Slow crouch to clamp ball between heels -> Phase 2: Sprint forward underneath overhead rainbow arc!
          const fwdSpd = u < 0.3 ? 3.5 : 11.4;
          p.vx = fx * fwdSpd;
          p.vz = fz * fwdSpd;
          p.rotY = Math.atan2(fx, fz);
          if (u >= 0.3 && (mask & 1) === 0) {
            p.skillTouchMask = mask | 1;
            footballAudio.playKick('chip');
            triggerTurfBurst(p.x, 0.05, p.z, 'kick', fx, fz);
          }
          if (u >= 0.93 && (mask & 2) === 0) {
            p.skillTouchMask = mask | 2;
            footballAudio.playKick('pass');
          }
        } else if (sk === 'fake-shot') {
          // Phase 1 (0..42%): Plant & fake power-shot wind-up -> Phase 2: Explosive 90° lateral inside-boot chop!
          if (u < 0.42) {
            p.vx *= 1 - dt * 4.5;
            p.vz *= 1 - dt * 4.5;
          } else {
            p.vx = fx * 12.2;
            p.vz = fz * 12.2;
            p.rotY = Math.atan2(fx, fz);
            if ((mask & 1) === 0) {
              p.skillTouchMask = mask | 1;
              footballAudio.playKick('pass');
              triggerTurfBurst(p.x, 0.05, p.z, 'kick', fx, fz);
            }
          }
        } else {
          p.vx *= 1 - dt * 1.4;
          p.vz *= 1 - dt * 1.4;
        }
        p.x += p.vx * dt;
        p.z += p.vz * dt;
        p.anim = (`skill-${sk}`) as AnimationState;
      } else if (p.stunTimer > 0) {
        p.vx *= 0.85;
        p.vz *= 0.85;
        p.anim = 'idle';
      } else if (isUserControlled) {
        const inputLen = Math.hypot(userIx, userIz);
        const isUserCarrying = carrierIdRef.current === p.id;
        // Body Shielding (등지기 실드): hold B (or C while carrying ball without charging shot) near opponent!
        const wantsShield =
          isUserCarrying &&
          !chargeStateRef.current.active &&
          (keysRef.current.has('b') || keysRef.current.has('c'));
        const nearestThreat = wantsShield
          ? players.find(
              (opp) =>
                opp.team !== p.team &&
                !opp.sentOff &&
                Math.hypot(opp.x - p.x, opp.z - p.z) < 3.4
            )
          : null;
        const isShielding = Boolean(wantsShield);
        if (isShielding) shieldingCarrierIdRef.current = p.id;

        // FC Online Agile Controlled Dribbling (hold Z while dribbling without charging shot -> razor-sharp tight footwork!)
        const isAgileDrib =
          isUserCarrying &&
          !isShielding &&
          !chargeStateRef.current.active &&
          keysRef.current.has('z');
        const canSprint = !isShielding && !isAgileDrib && userSprint && p.stamina > 6;
        const effAccel = isAgileDrib ? 25 : accelLerp;
        const speed =
          baseMaxSpeed *
          (isShielding ? 0.56 : isAgileDrib ? 0.86 : canSprint ? sprintBonus : 1.0) *
          dribbleDrag;
        const isIncomingPassTarget = !carrierIdRef.current && passTargetRef.current?.receiverId === p.id;
        if (inputLen > 0.05) {
          const nx = userIx / inputLen;
          const nz = userIz / inputLen;
          p.vx = THREE.MathUtils.lerp(p.vx, nx * speed, Math.min(1, dt * effAccel));
          p.vz = THREE.MathUtils.lerp(p.vz, nz * speed, Math.min(1, dt * effAccel));
          if (isShielding && nearestThreat) {
            // Put body directly between opponent and ball!
            p.rotY = Math.atan2(p.x - nearestThreat.x, p.z - nearestThreat.z);
          } else {
            p.rotY = Math.atan2(p.vx, p.vz);
          }
          const drainRate = isRelentless ? 7.5 : isSpeedster ? 11 : 15;
          const regenRate = isRelentless || isSuperSubBoost ? 13 : 5.5;
          if (canSprint) p.stamina = Math.max(0, p.stamina - dt * drainRate);
          else p.stamina = Math.min(100, p.stamina + dt * regenRate);
        } else if (isIncomingPassTarget) {
          // Smart Reception Assist: automatically step cleanly into incoming pass when user isn't steering away!
          const bx = bPos.x - p.x;
          const bz = bPos.z - p.z;
          const bd = Math.hypot(bx, bz);
          if (bd > 0.45 && bd < 18) {
            const stepSpd = Math.min(baseMaxSpeed * 1.05, bd * 4.2);
            p.vx = THREE.MathUtils.lerp(p.vx, (bx / bd) * stepSpd, Math.min(1, dt * 10));
            p.vz = THREE.MathUtils.lerp(p.vz, (bz / bd) * stepSpd, Math.min(1, dt * 10));
            p.rotY = Math.atan2(bx, bz);
          } else {
            p.vx *= Math.max(0, 1 - dt * 10);
            p.vz *= Math.max(0, 1 - dt * 10);
            p.rotY = Math.atan2(bPos.x - p.x, bPos.z - p.z);
          }
        } else {
          p.vx *= Math.max(0, 1 - dt * 10);
          p.vz *= Math.max(0, 1 - dt * 10);
          if (isShielding && nearestThreat) {
            p.rotY = Math.atan2(p.x - nearestThreat.x, p.z - nearestThreat.z);
          }
          p.stamina = Math.min(100, p.stamina + dt * 11);
        }
        p.x += p.vx * dt;
        p.z += p.vz * dt;
      } else if (isOnlineHost && p.team === 'away' && p.id === guestControlledIdRef.current && !p.sentOff) {
        // =====================================================================
        // ONLINE PVP HOST: LIVE REMOTE GUEST AWAY-PLAYER CONTROL!
        // =====================================================================
        if (onlineRuntime.guestPendingSwitch) {
          onlineRuntime.guestPendingSwitch = false;
          let bestSw: RuntimePlayer | null = null;
          let bestSwD = Infinity;
          for (const cand of players) {
            if (cand.team === 'away' && cand.rolePos !== 'GK' && !cand.sentOff && cand.id !== p.id) {
              const d = Math.hypot(cand.x - bPos.x, cand.z - bPos.z);
              if (d < bestSwD) {
                bestSwD = d;
                bestSw = cand;
              }
            }
          }
          if (bestSw) guestControlledIdRef.current = bestSw.id;
        }
        const gIx = onlineRuntime.guestMoveX;
        const gIz = onlineRuntime.guestMoveZ;
        const gLen = Math.hypot(gIx, gIz);
        const gCarry = carrierIdRef.current === p.id;
        const gSprint = onlineRuntime.guestSprint && p.stamina > 6;
        const gSpd = baseMaxSpeed * (gSprint ? sprintBonus : 1.0) * (gCarry ? 0.91 : 1.0);
        if (gLen > 0.05) {
          p.vx = THREE.MathUtils.lerp(p.vx, (gIx / gLen) * gSpd, Math.min(1, dt * accelLerp));
          p.vz = THREE.MathUtils.lerp(p.vz, (gIz / gLen) * gSpd, Math.min(1, dt * accelLerp));
          p.rotY = Math.atan2(p.vx, p.vz);
          if (gSprint) p.stamina = Math.max(0, p.stamina - dt * 13);
          else p.stamina = Math.min(100, p.stamina + dt * 6);
        } else {
          p.vx *= Math.max(0, 1 - dt * 10);
          p.vz *= Math.max(0, 1 - dt * 10);
          p.stamina = Math.min(100, p.stamina + dt * 11);
        }
        p.x += p.vx * dt;
        p.z += p.vz * dt;

        // Guest discrete ball actions (Pass / Through / Lob / Shoot / Tackle / Slide / Skill)!
        const gDirX = gLen > 0.1 ? gIx / gLen : Math.sin(p.rotY);
        const gDirZ = gLen > 0.1 ? gIz / gLen : Math.cos(p.rotY);
        if (gCarry && onlineRuntime.guestPendingKick !== 'none') {
          const gAct = onlineRuntime.guestPendingKick;
          const gPow = onlineRuntime.guestPendingKickPower;
          onlineRuntime.guestPendingKick = 'none';
          onlineRuntime.guestPendingTackle = false;
          onlineRuntime.guestPendingSlide = false;
          if (gAct === 'pass' || gAct === 'through') {
            const mate = findBestTeammate(p, gDirX, gDirZ, gAct === 'through', gPow);
            if (mate) {
              const mdx = mate.x - p.x;
              const mdz = mate.z - p.z;
              const ml = Math.hypot(mdx, mdz) || 1;
              performKick(p, gAct, gPow, mdx / ml, mdz / ml, { forcedTarget: mate });
              guestControlledIdRef.current = mate.id;
            } else {
              performKick(p, gAct, gPow, gDirX, gDirZ);
            }
          } else {
            performKick(p, gAct, gPow, gDirX, gDirZ);
          }
        } else if (!gCarry) {
          const distBallG = Math.hypot(bPos.x - p.x, bPos.z - p.z);
          if (onlineRuntime.guestPendingSlide) {
            onlineRuntime.guestPendingSlide = false;
            onlineRuntime.guestPendingKick = 'none';
            p.anim = 'slide';
            p.animTimer = 0.62;
            p.slideTimer = 0.56;
            const sDirX = distBallG < 6 ? (bPos.x - p.x) / (distBallG || 1) : gDirX;
            const sDirZ = distBallG < 6 ? (bPos.z - p.z) / (distBallG || 1) : gDirZ;
            p.vx = sDirX * 11.5;
            p.vz = sDirZ * 11.5;
            p.rotY = Math.atan2(sDirX, sDirZ);
            if (distBallG < 2.25) {
              carrierIdRef.current = p.id;
              guestControlledIdRef.current = p.id;
              kickLockoutRef.current = 0.2;
            }
          } else if (onlineRuntime.guestPendingTackle) {
            onlineRuntime.guestPendingTackle = false;
            onlineRuntime.guestPendingKick = 'none';
            p.anim = 'tackle';
            p.animTimer = 0.36;
            if (distBallG < 1.95) {
              carrierIdRef.current = p.id;
              guestControlledIdRef.current = p.id;
              kickLockoutRef.current = 0.2;
            }
          }
        }
        if (onlineRuntime.guestPendingSkill && gCarry) {
          onlineRuntime.guestPendingSkill = false;
          const gFx = Math.sin(p.rotY);
          const gFz = Math.cos(p.rotY);
          p.activeSkill = 'elastico';
          p.skillDuration = 0.48;
          p.skillTimer = 0.48;
          p.skillDirX = gFx;
          p.skillDirZ = gFz;
          p.skillSide = 1;
          p.skillTouchMask = 0;
          p.anim = 'skill-elastico';
          p.animTimer = 0.52;
        }
      } else {
        const slots =
          FORMATIONS[
            p.team === 'home' ? store.matchConfig.homeFormation : store.matchConfig.awayFormation
          ];
        const slot = slots[p.slotIndex];
        const tacticId = p.team === 'home' ? store.homeTactic : store.awayTactic;
        const teamHasBall = p.team === 'home' ? homeHasBall : awayHasBall;
        const attackDir: 1 | -1 = p.team === 'home' ? 1 : -1;

        let targetX = p.x;
        let targetZ = p.z;
        let aiWantSprint = false;

        if (p.rolePos === 'GK') {
          const ownGoalX = p.team === 'home' ? -HALF_LENGTH : HALF_LENGTH;
          const gkHomeX = ownGoalX + attackDir * 1.75;
          const distBallToGoal = Math.hypot(bPos.x - ownGoalX, bPos.z);
          const ballHeadingToGoal = p.team === 'home' ? bVel.x < -5.5 : bVel.x > 5.5;

          const isSpiderGk = hasTrait(p.traits, 'spider-gk');
          const isFarReach = hasTrait(p.traits, 'gk-far-reach');
          const isFootwork = hasTrait(p.traits, 'gk-footwork');
          const is1v1Wall = hasTrait(p.traits, 'gk-1v1-wall');
          const isCrossClaimer = hasTrait(p.traits, 'gk-cross-claimer');
          const isReflexCat = hasTrait(p.traits, 'gk-reflex-cat');
          const isDeflector = hasTrait(p.traits, 'gk-deflector');
          const isPkStopper = hasTrait(p.traits, 'gk-penalty-stopper');
          const isSweeper = hasTrait(p.traits, 'sweeper-keeper');

          // 1. Pro Goalkeeper Positioning: tight goalmouth coverage + instant 10ms shot-line tracking!
          const manualRush = p.team === activeUserTeam && gkChargeRef.current;
          const looseBallInBox = !carrierIdRef.current && distBallToGoal < (isSweeper ? 13.5 : 9.5) && !ballHeadingToGoal;
          const closeOneOnOne =
            !teamHasBall &&
            Boolean(carrierIdRef.current) &&
            distBallToGoal < (is1v1Wall ? 10.5 : 8.5) &&
            Math.abs(bPos.z) < 9.5;

          if (ballHeadingToGoal && Math.abs(bPos.x - ownGoalX) < 42) {
            // Instant 10ms Predictive Shot Tracking: compute exact arrival Z at GK's X plane (including Magnus curl!)
            const timeToLine = Math.max(
              0.01,
              Math.min(1.6, Math.abs(p.x - bPos.x) / Math.max(4, Math.abs(bVel.x)))
            );
            const hSpdNow = Math.hypot(bVel.x, bVel.z) || 1;
            const curveAccZ = (-bVel.x / hSpdNow) * (ballSpinRef.current.curveY || 0) * Math.min(1.25, hSpdNow / 22);
            const predZ = THREE.MathUtils.clamp(
              bPos.z + bVel.z * timeToLine + 0.5 * curveAccZ * timeToLine * timeToLine,
              -GOAL_HALF_WIDTH + 0.12,
              GOAL_HALF_WIDTH - 0.12
            );
            targetX = gkHomeX;
            targetZ = predZ;
            aiWantSprint = true;

            // Instant Physical Dive & Active Dive Correction toward predZ!
            // Shorter GKs (heightCm < 194) get explosive acrobatic spring propulsion & extended horizontal dive distance!
            const shortGkBonus = THREE.MathUtils.clamp((194 - p.data.heightCm) / 14, 0, 1.2);
            const lateralDelta = predZ - p.z;
            if (!carrierIdRef.current && timeToLine <= 1.55 && Math.abs(lateralDelta) > 0.28) {
              const diveRight = lateralDelta * (p.team === 'home' ? 1 : -1) >= 0;
              const desiredDiveAnim: AnimationState = diveRight ? 'dive-right' : 'dive-left';
              if (p.anim !== desiredDiveAnim) {
                p.anim = desiredDiveAnim;
                p.animTimer = 0.72 + shortGkBonus * 0.14;
              }
              const maxDiveSpeed =
                (19.5 + diffProfile.gkReflex * 3.0) *
                (1 + shortGkBonus * 0.28) *
                (isReflexCat ? 1.15 : 1.0) *
                (isFarReach ? 1.12 : 1.0) *
                (isSpiderGk ? 1.08 : 1.0) *
                (isPkStopper ? 1.08 : 1.0);
              const neededSpeed = Math.abs(lateralDelta) / Math.max(0.08, timeToLine);
              const minDiveBurst = 10.2 + shortGkBonus * 3.8;
              // Actively steer diving GK to meet predZ cleanly across the full goalmouth!
              p.vz = Math.sign(lateralDelta) * Math.min(maxDiveSpeed, Math.max(minDiveBurst, neededSpeed * (1.12 + shortGkBonus * 0.1)));
              p.vx = (gkHomeX - p.x) * 4.0;
            }
          } else if (manualRush || looseBallInBox) {
            targetX = bPos.x;
            targetZ = bPos.z;
            aiWantSprint = true;
          } else if (closeOneOnOne) {
            const stepOut = Math.min(is1v1Wall ? 3.2 : 2.5, Math.max(1.2, (10.5 - distBallToGoal) * 0.35));
            targetX = gkHomeX + attackDir * stepOut;
            const bisectorRatio = stepOut / Math.max(4.5, Math.abs(bPos.x - ownGoalX));
            targetZ = THREE.MathUtils.clamp(
              bPos.z * Math.min(0.68, bisectorRatio + 0.24),
              -GOAL_HALF_WIDTH + 0.38,
              GOAL_HALF_WIDTH - 0.38
            );
            aiWantSprint = true;
          } else {
            // Tight Goal-Center Bisector Coverage
            const depthStep = Math.min(2.2, Math.max(0.2, (distBallToGoal - 18) * 0.04));
            targetX = gkHomeX + attackDir * depthStep;
            const angleFactor = THREE.MathUtils.clamp(
              1.35 / Math.max(3.5, Math.abs(bPos.x - ownGoalX) * 0.11),
              0.28,
              0.58
            );
            targetZ = THREE.MathUtils.clamp(bPos.z * angleFactor, -GOAL_HALF_WIDTH + 0.38, GOAL_HALF_WIDTH - 0.38);
          }

          // Cross Claimer: physically jump and claim high crosses ONLY when within true arm reach!
          if (
            isCrossClaimer &&
            !carrierIdRef.current &&
            kickLockoutRef.current <= 0 &&
            bPos.y > 1.25 &&
            bPos.y < 2.55 &&
            Math.abs(bPos.x - ownGoalX) < 8.5 &&
            Math.abs(bPos.z) < 7.5 &&
            Math.hypot(p.x - bPos.x, p.z - bPos.z) < 1.55
          ) {
            carrierIdRef.current = p.id;
            lastTouchPlayerRef.current = p;
            lastTouchTeamRef.current = p.team;
            p.anim = 'gk-roar';
            p.animTimer = 0.9;
            footballAudio.playKick('pass');
            setSkillCallout(`🙌 [공중볼 지배자] ${getPlayerName(p.data, store.useRealNames)} 크로스 캐치!`);
          }

          // 2. 100% CONTINUOUS SWEEP PHYSICAL BODY / GLOVES CONTACT SAVE (ZERO TUNNELING & ZERO RNG!)
          // Checks exact continuous path from previous frame (prevBallPos) -> current (bPos) crossing GK plane!
          if (ballHeadingToGoal && !carrierIdRef.current && kickLockoutRef.current <= 0) {
            const ballSpd = Math.hypot(bVel.x, bVel.z);
            const [prevBx, prevBy, prevBz] = prevBallPosRef.current;
            const segDx = bPos.x - prevBx;

            // Check if the ball swept across x = p.x this frame OR is currently inside the GK's X depth slab!
            let crossedPlane = false;
            let hitY = bPos.y;
            let hitZ = bPos.z;
            if (Math.abs(segDx) > 0.001) {
              const tCross = (p.x - prevBx) / segDx;
              if (tCross >= -0.25 && tCross <= 1.25) {
                const tc = THREE.MathUtils.clamp(tCross, 0, 1);
                hitY = prevBy + (bPos.y - prevBy) * tc;
                hitZ = prevBz + (bPos.z - prevBz) * tc;
                crossedPlane = true;
              }
            }
            if (!crossedPlane && Math.abs(bPos.x - p.x) <= 0.85) {
              crossedPlane = true;
              hitY = bPos.y;
              hitZ = bPos.z;
            }

            if (crossedPlane) {
              const isDiving = p.anim === 'dive-left' || p.anim === 'dive-right';
              let physicallyHit = false;

              if (isDiving) {
                // Full-stretch diving GK capsule: shorter GKs leap further laterally & higher so height never unfairly handicaps them!
                const shortGkBonus = THREE.MathUtils.clamp((194 - p.data.heightCm) / 14, 0, 1.2);
                const diveSignZ = (p.anim === 'dive-right' ? 1 : -1) * (p.team === 'home' ? 1 : -1);
                const armReach =
                  1.92 *
                  (1 + shortGkBonus * 0.24) *
                  (isFarReach ? 1.15 : 1.0) *
                  (isSpiderGk ? 1.1 : 1.0) *
                  (isReflexCat ? 1.06 : 1.0);
                const zStart = p.z - diveSignZ * 0.58;
                const zEnd = p.z + diveSignZ * armReach;
                const minZ = Math.min(zStart, zEnd) - BALL_RADIUS - 0.18;
                const maxZ = Math.max(zStart, zEnd) + BALL_RADIUS + 0.18;
                const maxDiveY = 2.48 + shortGkBonus * 0.14 + (isFarReach ? 0.18 : 0);
                // Dead top-corner right against the stanchion can still squeeze past fingertips if out of reach!
                physicallyHit =
                  hitZ >= minZ &&
                  hitZ <= maxZ &&
                  hitY >= -0.05 &&
                  hitY <= maxDiveY;
              } else {
                // Standing / running GK torso + raised arms + footwork hitbox!
                const standHalfW =
                  (isFootwork && hitY < 0.85 ? 1.28 : is1v1Wall ? 1.15 : 1.02) + BALL_RADIUS;
                const standMaxY = 2.42 + (isFarReach ? 0.15 : 0);
                physicallyHit =
                  Math.abs(hitZ - p.z) <= standHalfW &&
                  hitY >= -0.05 &&
                  hitY <= standMaxY;
              }

              if (physicallyHit) {
                if (ballSpd < 24) {
                  carrierIdRef.current = p.id;
                  lastTouchPlayerRef.current = p;
                  lastTouchTeamRef.current = p.team;
                  if (p.team === activeUserTeam && !isPlayerCareer && !isRefereeMode) {
                    controlledIdRef.current = p.id;
                    setSkillCallout('🧤 GK 볼 캐치! S 짧은 빌드업 · W 빠른 패스 · A 롱 킥!');
                  }
                } else {
                  // Physical deflection cleanly outward away from goal!
                  const wideSide = hitZ >= p.z ? 1 : -1;
                  body.setTranslation(
                    { x: p.x + attackDir * 0.55, y: Math.max(BALL_RADIUS + 0.1, hitY), z: hitZ },
                    true
                  );
                  body.setLinvel(
                    {
                      x: attackDir * (isDeflector ? 11 + Math.random() * 4 : 8.5 + Math.random() * 4.5),
                      y: 3.0 + Math.random() * 1.8,
                      z: wideSide * (isDeflector ? 12 + Math.random() * 4 : 7.5 + Math.random() * 4.5),
                    },
                    true
                  );
                  kickLockoutRef.current = 0.35;
                  lastTouchPlayerRef.current = p;
                  lastTouchTeamRef.current = p.team;
                }
                footballAudio.playKick('pass');
                p.dirtLevel = Math.min(1, (p.dirtLevel ?? 0) + 0.22);
                broadcastCommentary.trigger('save', {
                  player: getPlayerName(p.data, store.useRealNames),
                });
                triggerManagerReaction(p.team === 'home' ? 'away' : 'home', 'head-clutch', 2.4);
                stadiumFx.crowdExcitement = Math.min(1, stadiumFx.crowdExcitement + 0.35);
                const saveBadge = isFootwork && hitY < 0.85
                  ? '🦵 발 선방 세이브!'
                  : isDiving
                  ? '🦅 다이빙 슈퍼 세이브!'
                  : '🧤 GK 슈퍼 세이브!';
                store.setBanner(saveBadge, `${getPlayerName(p.data, store.useRealNames)} 완벽한 선방!`);
                bannerClearTimerRef.current = 1.3;
                // Schedule instant short Super Save Replay showing ONLY this diving/high-speed save!
                if (
                  (isDiving || ballSpd >= 18) &&
                  !isOnlinePvP &&
                  !isRefereeMode &&
                  saveReplayCooldownRef.current <= 0 &&
                  !pendingSaveReplayRef.current
                ) {
                  pendingSaveReplayRef.current = {
                    timer: 0.42,
                    saveTime: nextElapsed,
                    gkTeam: p.team,
                    gkName: getPlayerName(p.data, store.useRealNames),
                  };
                  saveReplayCooldownRef.current = 12.0;
                }
                if (replayBufferRef.current.length > 12) {
                  const minSave = Math.max(
                    1,
                    Math.min(
                      90,
                      Math.floor((localElapsedRef.current / Math.max(1, store.matchConfig.halfDurationSec)) * 45) +
                        (store.half === 2 ? 45 : 0)
                    )
                  );
                  const sampled = replayBufferRef.current.filter((_, idx) => idx % 2 === 0).slice(-72);
                  store.addMatchHighlight({
                    id: `mh-save-${Date.now()}`,
                    title: `${minSave}' ${getPlayerName(p.data, store.useRealNames)} 슈퍼세이브!`,
                    tag: '🧤 슈퍼세이브',
                    homeClubId: homeClub.id,
                    awayClubId: awayClub.id,
                    scoreText: `${store.homeScore} - ${store.awayScore}`,
                    minute: minSave,
                    createdAt: Date.now(),
                    frames: sampled,
                  });
                }
              }
            }
          }

          if (carrierIdRef.current === p.id && runAiDecision) {
            // Wave 47: Context-Aware GK Distribution (Short Build-Up to Unmarked Fullback vs Fast Counter Long Kick)
            const isTrailingLate =
              store.half === 2 &&
              elapsedRatio > 0.65 &&
              ((p.team === 'home' && store.homeScore <= store.awayScore) ||
                (p.team === 'away' && store.awayScore <= store.homeScore));
            const openDef = !isTrailingLate
              ? players.find(
                  (m) =>
                    m.team === p.team &&
                    !m.sentOff &&
                    m.slotIndex >= 1 &&
                    m.slotIndex <= 4 &&
                    Math.hypot(m.x - p.x, m.z - p.z) < 28 &&
                    !players.some(
                      (opp) =>
                        opp.team !== p.team &&
                        !opp.sentOff &&
                        Math.hypot(opp.x - m.x, opp.z - m.z) < 7.5
                    )
                )
              : null;
            if (openDef) {
              const dx = openDef.x - p.x;
              const dz = openDef.z - p.z;
              const d = Math.hypot(dx, dz) || 1;
              performKick(p, 'pass', 0.48, dx / d, dz / d, { forcedTarget: openDef });
            } else {
              const targetFwd = players.find(
                (m) => m.team === p.team && !m.sentOff && (m.slotIndex === 10 || m.slotIndex === 8 || m.slotIndex === 9)
              );
              const aimZ = targetFwd
                ? THREE.MathUtils.clamp((targetFwd.z - p.z) / 38, -0.75, 0.75)
                : (Math.random() - 0.5) * 0.7;
              performKick(p, 'lob', isTrailingLate ? 0.76 : 0.62, attackDir, aimZ);
            }
          }
        } else if (carrierIdRef.current === p.id) {
          const oppGoalX = attackDir * HALF_LENGTH;
          const distToGoal = Math.hypot(oppGoalX - p.x, p.z);
          const isWideWing = Math.abs(p.x - oppGoalX) < 28 && Math.abs(p.z) > 15.5;
          targetX = oppGoalX - attackDir * (isWideWing ? 7.5 : 12);
          targetZ = isWideWing ? p.z * 0.92 : p.z * 0.65;
          aiWantSprint = distToGoal > 22;

          if (runAiDecision) {
            const boxRunner = isWideWing
              ? players.find(
                  (m) =>
                    m.team === p.team &&
                    m.id !== p.id &&
                    !m.sentOff &&
                    m.rolePos !== 'GK' &&
                    Math.abs(m.x - oppGoalX) < 16.5 &&
                    Math.abs(m.z) < 12
                )
              : null;

            // 1) Smart AI Wing Cross into Box (sets up real 3D Diving Headers & Volleys!)
            if (isWideWing && boxRunner && Math.random() < (hasTrait(p.traits, 'whipped-pass') ? 0.72 : 0.48)) {
              const cdx = boxRunner.x - p.x;
              const cdz = boxRunner.z - p.z;
              const cdLen = Math.hypot(cdx, cdz) || 1;
              performKick(p, 'lob', 0.62 + Math.random() * 0.22, cdx / cdLen, cdz / cdLen, {
                forcedTarget: boxRunner,
              });
            } else if (distToGoal < 25 && Math.abs(p.z) < 16.5) {
              // 2) Trait-aware AI Finishing (Finesse Cut-In / Power Screamer / Low Driven!)
              const hasFin = hasTrait(p.traits, 'finesse-plus') || hasTrait(p.traits, 'trivela');
              const hasPow = hasTrait(p.traits, 'torpedo') || hasTrait(p.traits, 'knuckleball');
              const r = Math.random();
              const shotAct: Exclude<KickActionType, 'none'> =
                hasFin && r < 0.48
                  ? 'finesse'
                  : hasPow && r < 0.45
                  ? 'power-shot'
                  : r < 0.28
                  ? 'finesse'
                  : r < 0.44
                  ? 'low-driven'
                  : r < 0.58
                  ? 'power-shot'
                  : 'shoot';
              const aimZ = (Math.random() - 0.5) * (1.15 - diffProfile.shotAccuracy * 0.58);
              performKick(p, shotAct, 0.58 + Math.random() * 0.34, attackDir, aimZ);
            } else {
              let nearestOppD = Infinity;
              for (const o of players) {
                if (o.team !== p.team && !o.sentOff) {
                  const d = Math.hypot(o.x - p.x, o.z - p.z);
                  if (d < nearestOppD) nearestOppD = d;
                }
              }
              // 3) AI 5-Star Real 3D Skill Move in 1v1 duels for elite dribblers!
              const isSkiller =
                hasTrait(p.traits, 'trickster') ||
                hasTrait(p.traits, 'elastico-king') ||
                p.data.stats.dri >= 86;
              const inOppHalfAi = p.team === 'home' ? p.x > 0 : p.x < 0;
              if (
                isSkiller &&
                inOppHalfAi &&
                nearestOppD < 3.6 &&
                nearestOppD > 1.35 &&
                p.skillTimer <= 0 &&
                p.stamina > 25 &&
                Math.random() < (diffProfile.aiSpeedMult >= 0.98 ? 0.24 : 0.14)
              ) {
                const pool: SkillMoveId[] = hasTrait(p.traits, 'elastico-king')
                  ? ['elastico', 'stepover', 'roulette']
                  : hasTrait(p.traits, 'trickster')
                  ? ['rainbow', 'elastico', 'roulette', 'stepover']
                  : ['stepover', 'ball-roll', 'roulette', 'heel-flick'];
                const chosen = pool[Math.floor(Math.random() * pool.length)];
                const dur =
                  chosen === 'rainbow'
                    ? 0.74
                    : chosen === 'roulette'
                    ? 0.64
                    : chosen === 'stepover'
                    ? 0.58
                    : 0.48;
                const sfx = Math.sin(p.rotY);
                const sfz = Math.cos(p.rotY);
                p.activeSkill = chosen;
                p.skillDuration = dur;
                p.skillTimer = dur;
                p.skillDirX = sfx;
                p.skillDirZ = sfz;
                p.skillSide = 1;
                p.skillTouchMask = 0;
                p.stamina = Math.max(0, p.stamina - 5);
                p.anim = (`skill-${chosen}`) as AnimationState;
                p.animTimer = dur + 0.04;
                broadcastCommentary.trigger('skill', {
                  player: getPlayerName(p.data, store.useRealNames),
                  skillName:
                    chosen === 'rainbow'
                      ? '레인보우 플릭'
                      : chosen === 'elastico'
                      ? '엘라스티코'
                      : chosen === 'roulette'
                      ? '마르세유 턴'
                      : chosen === 'stepover'
                      ? '스텝오버'
                      : chosen === 'heel-flick'
                      ? '힐 투 힐'
                      : '볼 롤',
                });
              } else if (nearestOppD < 5.5 || Math.random() < 0.38) {
                const action: Exclude<KickActionType, 'none'> =
                  Math.random() < 0.22 ? 'through' : Math.random() < 0.14 ? 'lob-through' : 'pass';
                performKick(p, action, 0.45 + Math.random() * 0.35, attackDir, (Math.random() - 0.5) * 0.9);
              }
            }
          }
        } else {
          const isPassReceiver = !carrierIdRef.current && passTargetRef.current?.receiverId === p.id;
          const isDesignatedChaser =
            (p.team === 'home' && (p.id === nearestHomeChaser?.id || (activeUserTeam === 'home' && p.id === secondPressIdRef.current))) ||
            (p.team === 'away' && (p.id === nearestAwayChaser?.id || (activeUserTeam === 'away' && p.id === secondPressIdRef.current)));

          if (isPassReceiver) {
            // Targeted pass receiver sprints cleanly to meet the ball!
            targetX = bPos.x + bVel.x * 0.16;
            targetZ = bPos.z + bVel.z * 0.16;
            aiWantSprint = Math.hypot(targetX - p.x, targetZ - p.z) > 2.2;
          } else if (!teamHasBall && isDesignatedChaser) {
            targetX = bPos.x;
            targetZ = bPos.z;
            aiWantSprint = Math.hypot(p.x - bPos.x, p.z - bPos.z) > 4;

            if (
              currentCarrier &&
              currentCarrier.team !== p.team &&
              Math.hypot(p.x - bPos.x, p.z - bPos.z) < 1.65 &&
              bPos.y < 1.05 &&
              runAiDecision &&
              Math.random() < diffProfile.tackleChance + (p.team === activeAiTeam ? opponentAggressionRef.current * 0.45 : 0)
            ) {
              // Body Shielding (PHY-based center of gravity!) + Bruiser / Press-Proven tackle resistance!
              const isCarrierShielding = shieldingCarrierIdRef.current === currentCarrier.id;
              const shieldBonus = isCarrierShielding
                ? 0.44 + (currentCarrier.data.stats.phy / 100) * 0.34
                : 0;
              const traitResist = hasTrait(currentCarrier.traits, 'bruiser')
                ? 0.6
                : hasTrait(currentCarrier.traits, 'press-proven')
                ? 0.5
                : 0;
              const resistProb = Math.min(0.84, Math.max(shieldBonus, traitResist));
              if (resistProb > 0 && Math.random() < resistProb) {
                p.stunTimer = isCarrierShielding ? 0.62 : 0.55;
                if (currentCarrier.team === activeUserTeam) {
                  setSkillCallout(
                    isCarrierShielding
                      ? '🛡️ 등지기 볼 실드! 몸싸움 완벽 방어!'
                      : hasTrait(currentCarrier.traits, 'bruiser')
                      ? '🦏 탱크 피지컬 몸싸움 승리!'
                      : '🧱 탈압박 마스터 볼 키핑!'
                  );
                }
              } else {
                // Realistic AI Foul check! (Especially when tackling a skilling or sprinting attacker!)
                const carrierSpeed = Math.hypot(currentCarrier.vx, currentCarrier.vz);
                const aiFoulChance =
                  (currentCarrier.skillTimer > 0
                    ? 0.42
                    : carrierSpeed > 7.5
                    ? 0.24
                    : 0.14) + (p.team === activeAiTeam ? opponentAggressionRef.current * 0.5 : 0);
                if (
                  !isRefereeMode &&
                  foulCooldownRef.current <= 0 &&
                  !hasTrait(p.traits, 'brick-wall') &&
                  Math.random() < aiFoulChance
                ) {
                  p.anim = 'slide';
                  p.animTimer = 0.45;
                  triggerFoul(p, currentCarrier, carrierSpeed > 7.5);
                  return;
                }
                currentCarrier.stunTimer = 0.42;
                carrierIdRef.current = p.id;
                lastTouchPlayerRef.current = p;
                lastTouchTeamRef.current = p.team;
                p.anim = 'kick';
                p.animTimer = 0.25;
                footballAudio.playTackle();
                store.updateStats((st) => ({
                  ...st,
                  homeTackles: p.team === 'home' ? st.homeTackles + 1 : st.homeTackles,
                  awayTackles: p.team === 'away' ? st.awayTackles + 1 : st.awayTackles,
                }));
              }
            }
          } else if (p.isMakingRun) {
            targetX = Math.max(-HALF_LENGTH + 4, Math.min(HALF_LENGTH - 4, p.x + attackDir * 16));
            targetZ = p.z * 0.85;
            aiWantSprint = true;
          } else if (
            teamHasBall &&
            hasTrait(p.traits, 'cross-poacher') &&
            currentCarrier &&
            currentCarrier.team === p.team &&
            Math.abs(currentCarrier.z) > 14 &&
            (p.team === 'home' ? currentCarrier.x > 6 : currentCarrier.x < -6)
          ) {
            // 🦅 CROSS POACHER AI: Automatically sprints into the 6-yard / penalty spot sweet spot when winger attacks wide!
            targetX = attackDir * (HALF_LENGTH - 9.5);
            targetZ = currentCarrier.z > 0 ? -3.2 : 3.2; // attacks the back-post / near-post gap!
            aiWantSprint = true;
          } else if (
            teamHasBall &&
            hasTrait(p.traits, 'shadow-striker') &&
            currentCarrier &&
            currentCarrier.team === p.team &&
            (p.team === 'home' ? currentCarrier.x > -5 : currentCarrier.x < 5)
          ) {
            // 👻 SHADOW STRIKER: Automatically bursts from midfield into space behind the defense line!
            targetX = attackDir * Math.min(HALF_LENGTH - 8, Math.abs(currentCarrier.x) + 16);
            targetZ = p.z * 0.65;
            aiWantSprint = true;
          } else if (
            store.half === 2 &&
            elapsedRatio >= 0.78 &&
            tacticId === 1 &&
            p.slotIndex === 2 &&
            ((p.team === 'home' && store.homeScore < store.awayScore) ||
              (p.team === 'away' && store.awayScore < store.homeScore))
          ) {
            // 🚨 80'+ Total Attack Trailing Team: Center-Back pushes up as Emergency Target-Man Striker!
            targetX = attackDir * (HALF_LENGTH - 10.5);
            targetZ = bPos.z > 0 ? -2.4 : 2.4;
            aiWantSprint = true;
            if (!cbStrikerAnnouncedRef.current) {
              cbStrikerAnnouncedRef.current = true;
              const cbName = getPlayerName(p.data, store.useRealNames);
              cbStrikerNameRef.current = cbName;
              setSkillCallout(`🚨 총공격! 센터백 ${cbName} 최전방 스트라이커 가담!`);
            }
          } else {
            const anchor = getDynamicAnchor(slot, p.team, bPos.x, bPos.z, teamHasBall, tacticId);
            targetX = anchor.x;
            targetZ = anchor.z;
            aiWantSprint = Math.hypot(targetX - p.x, targetZ - p.z) > 12;

            // 🧠 SMART AI 1: Instant Counter-Attack Sprint Transition on Turnover!
            if (
              teamHasBall &&
              counterAttackRef.current?.team === p.team &&
              p.slotIndex >= 7
            ) {
              targetX = THREE.MathUtils.clamp(
                bPos.x + attackDir * (p.slotIndex === 10 ? 22 : 17),
                -HALF_LENGTH + 5,
                HALF_LENGTH - 5
              );
              targetZ = p.slotIndex === 8 ? -16 : p.slotIndex === 9 ? 16 : p.z * 0.5;
              aiWantSprint = true;
            }

            // 🧠 SMART AI 2: Defensive Space Covering when nearest teammate is beaten!
            if (!teamHasBall && (p.slotIndex === 2 || p.slotIndex === 3 || p.slotIndex === 5)) {
              const chaser = p.team === 'home' ? nearestHomeChaser : nearestAwayChaser;
              const ownGoalX = p.team === 'home' ? -HALF_LENGTH : HALF_LENGTH;
              const chaserBeaten =
                chaser &&
                Math.abs(bPos.x - ownGoalX) + 1.4 < Math.abs(chaser.x - ownGoalX);
              if (chaserBeaten) {
                // Step directly into the danger lane between ball carrier and own goal!
                targetX = bPos.x * 0.68 + ownGoalX * 0.32;
                targetZ = bPos.z * 0.58;
                aiWantSprint = true;
              }
            }

            // 🧠 SMART AI 3 (Wave 47): Defensive Midfield Cover-Shadow Passing Lane Block!
            if (
              !teamHasBall &&
              (p.slotIndex === 5 || p.slotIndex === 6) &&
              currentCarrier &&
              currentCarrier.team !== p.team
            ) {
              const centralThreat = players.find(
                (o) =>
                  o.team === currentCarrier.team &&
                  o.id !== currentCarrier.id &&
                  !o.sentOff &&
                  (o.slotIndex === 10 || o.slotIndex === 7) &&
                  Math.hypot(o.x - currentCarrier.x, o.z - currentCarrier.z) < 28
              );
              if (centralThreat) {
                const laneX = currentCarrier.x * 0.44 + centralThreat.x * 0.56;
                const laneZ = currentCarrier.z * 0.44 + centralThreat.z * 0.56;
                targetX = targetX * 0.35 + laneX * 0.65;
                targetZ = targetZ * 0.35 + laneZ * 0.65;
              }
            }

            // 🔥 EA FC 27 LIVE QUICK-TACTICS: Team Press (G) & Offside Trap (H)!
            if (!teamHasBall && p.team === activeUserTeam) {
              if (stadiumFx.teamPressTimer > 0 && Math.hypot(p.x - bPos.x, p.z - bPos.z) < 28) {
                targetX = bPos.x * 0.78 + targetX * 0.22;
                targetZ = bPos.z * 0.78 + targetZ * 0.22;
                aiWantSprint = true;
              }
              if (stadiumFx.offsideTrapTimer > 0 && p.slotIndex >= 1 && p.slotIndex <= 4) {
                // Synchronized back-4 line surge forward to spring the offside trap!
                const trapX = THREE.MathUtils.clamp(
                  (p.team === 'home' ? Math.max(targetX, bPos.x - 9) : Math.min(targetX, bPos.x + 9)) +
                    attackDir * 9.5,
                  -HALF_LENGTH + 14,
                  HALF_LENGTH - 14
                );
                targetX = trapX;
                aiWantSprint = true;
              }
            }
          }

          // 🧠 SMART AI 3: Offside-Trap Avoidance! Attackers hold the line & step back onside automatically!
          if (teamHasBall && p.slotIndex >= 7 && carrierIdRef.current !== p.id) {
            const oppOffLine = p.team === 'home' ? frameOffsideAway : frameOffsideHome;
            if (p.team === 'home' && oppOffLine > 0 && targetX > oppOffLine - 1.1) {
              targetX = Math.max(0, oppOffLine - 1.45);
              if (p.x > oppOffLine - 0.5) aiWantSprint = true; // Sprint back onside!
            } else if (p.team === 'away' && oppOffLine < 0 && targetX < oppOffLine + 1.1) {
              targetX = Math.min(0, oppOffLine + 1.45);
              if (p.x < oppOffLine + 0.5) aiWantSprint = true;
            }
          }
        }

        const dx = targetX - p.x;
        const dz = targetZ - p.z;
        const dist = Math.hypot(dx, dz);
        const isSweeperRush = p.rolePos === 'GK' && hasTrait(p.traits, 'sweeper-keeper');
        const gkReactBoost = p.rolePos === 'GK' ? 1.48 : 1.0;
        const speedCap =
          baseMaxSpeed *
          gkReactBoost *
          (isSweeperRush ? 1.15 : 1.0) *
          (p.team === activeAiTeam || isRefereeMode ? diffProfile.aiSpeedMult : 0.96) *
          (aiWantSprint && p.stamina > 12 ? 1.24 : 0.88) *
          dribbleDrag;

        if (
          p.rolePos === 'GK' &&
          (p.anim === 'dive-left' || p.anim === 'dive-right') &&
          p.animTimer > 0
        ) {
          // Physical lateral dive glide: keep facing shooter & don't overshoot targetZ!
          p.vx *= Math.max(0, 1 - dt * 6);
          const remZ = targetZ - p.z;
          if (Math.sign(remZ) === Math.sign(p.vz) && Math.abs(p.vz * dt) > Math.abs(remZ)) {
            p.vz = remZ / Math.max(0.01, dt);
          } else {
            p.vz *= Math.max(0, 1 - dt * 1.4);
          }
          p.rotY = p.team === 'home' ? Math.PI / 2 : -Math.PI / 2;
        } else if (dist > 0.35) {
          const nx = dx / dist;
          const nz = dz / dist;
          const stepSpeed = Math.min(speedCap, dist * 3.8);
          p.vx = THREE.MathUtils.lerp(p.vx, nx * stepSpeed, Math.min(1, dt * 8));
          p.vz = THREE.MathUtils.lerp(p.vz, nz * stepSpeed, Math.min(1, dt * 8));
          p.rotY = Math.atan2(p.vx, p.vz);
        } else {
          p.vx *= Math.max(0, 1 - dt * 9);
          p.vz *= Math.max(0, 1 - dt * 9);
          p.rotY = Math.atan2(bPos.x - p.x, bPos.z - p.z);
        }
        p.x += p.vx * dt;
        p.z += p.vz * dt;
      }

      p.x = Math.max(-HALF_LENGTH - 1.5, Math.min(HALF_LENGTH + 1.5, p.x));
      p.z = Math.max(-HALF_WIDTH - 1.5, Math.min(HALF_WIDTH + 1.5, p.z));

      const spd = Math.hypot(p.vx, p.vz);
      if (p.animTimer <= 0 && p.slideTimer <= 0 && p.skillTimer <= 0) {
        if (shieldingCarrierIdRef.current === p.id) p.anim = 'shield';
        else if (spd > 7.6) p.anim = 'sprint';
        else if (spd > 0.65) p.anim = carrierIdRef.current === p.id ? 'dribble' : 'jog';
        else if (p.stamina < 32 && p.rolePos !== 'GK') p.anim = 'tired';
        else p.anim = 'idle';
      }

      // AI Automatic Aerial Header / 3D Diving Header / Acrobatic Overhead / Aerial Fortress Clearance!
      if (
        !isUserControlled &&
        !carrierIdRef.current &&
        kickLockoutRef.current <= 0 &&
        p.rolePos !== 'GK' &&
        bPos.y >= 0.55 &&
        bPos.y <= 2.75
      ) {
        const dAir = Math.hypot(p.x - bPos.x, p.z - bPos.z);
        const isPoacher = hasTrait(p.traits, 'cross-poacher');
        const isAcroAI = hasTrait(p.traits, 'acrobatic');
        const isFortress = hasTrait(p.traits, 'aerial-fortress');
        const hasPowerHdr = hasTrait(p.traits, 'power-header');
        // Standing/jumping physical reach vs horizontal Diving Header reach on crosses in the box!
        const hdrReach = isFortress ? 1.42 : isPoacher || isAcroAI ? 1.36 : hasPowerHdr ? 1.28 : 1.12;
        const diveHdrReach = isPoacher ? 2.85 : hasPowerHdr ? 2.6 : 2.25;
        const attackDir: 1 | -1 = p.team === 'home' ? 1 : -1;
        const oppGoalX = attackDir * HALF_LENGTH;
        const inAttackBox = Math.hypot(oppGoalX - p.x, p.z) < 21;
        const canAiDiveHdr =
          inAttackBox &&
          bPos.y >= 0.56 &&
          bPos.y <= 1.66 &&
          dAir >= 1.1 &&
          dAir < diveHdrReach;

        if (
          ((dAir < hdrReach && bPos.y <= 2.42) || canAiDiveHdr) &&
          (runAiDecision || isPoacher || isAcroAI || isFortress || canAiDiveHdr)
        ) {
          if (inAttackBox) {
            if (canAiDiveHdr && (!isAcroAI || Math.random() < 0.65)) {
              const bx = bPos.x - p.x;
              const bz = bPos.z - p.z;
              const bd = Math.hypot(bx, bz) || 1;
              p.x += (bx / bd) * Math.min(0.6, bd * 0.35);
              p.z += (bz / bd) * Math.min(0.6, bd * 0.35);
              performKick(p, 'header-shot', 0.9, attackDir, (Math.random() - 0.5) * 0.42, {
                spawnAtSpot: [bPos.x, bPos.z],
                divingHeader: true,
              });
            } else {
              const act: Exclude<KickActionType, 'none'> =
                isAcroAI && Math.random() < 0.65 ? 'acrobatic-kick' : bPos.y >= 0.95 ? 'header-shot' : 'volley';
              performKick(p, act, isPoacher || isAcroAI ? 0.9 : 0.78, attackDir, (Math.random() - 0.5) * 0.45, {
                spawnAtSpot: [bPos.x, bPos.z],
              });
            }
          } else if (bPos.y >= 1.0) {
            performKick(p, 'header-pass', 0.75, attackDir, (Math.random() - 0.5) * 0.6, {
              spawnAtSpot: [bPos.x, bPos.z],
            });
          }
        }
      }

      if (!carrierIdRef.current && kickLockoutRef.current <= 0 && p.stunTimer <= 0) {
        if (selfFlickTimerRef.current > 0.35 && p.id === controlledIdRef.current) {
          // let ball stay airborne cleanly for R -> D / R -> R overhead kick!
        } else {
        const isIntendedReceiver = passTargetRef.current?.receiverId === p.id;
        const isFirstTouch = hasTrait(p.traits, 'first-touch');
        const isInterceptor = hasTrait(p.traits, 'interceptor') && passTargetRef.current?.team !== p.team;
        const trapDist = isIntendedReceiver
          ? isFirstTouch
            ? 2.65
            : 1.85
          : isInterceptor
          ? 2.1
          : isFirstTouch
          ? 1.65
          : 1.12;
        const trapHeight = isIntendedReceiver || isFirstTouch ? 2.1 : 1.4;
        const dBall = Math.hypot(p.x - bPos.x, p.z - bPos.z);
        if (dBall < trapDist && bPos.y < trapHeight) {
          if (isInterceptor && passTargetRef.current && p.team === activeUserTeam) {
            setSkillCallout('🦊 인터셉트 패스 차단!');
          }
          const lp = lastPassInfoRef.current;
          if (
            lp &&
            lp.active &&
            lp.team === p.team &&
            lp.passerId !== p.id &&
            lp.offsidePlayerIds.has(p.id) &&
            !isRefereeMode
          ) {
            // Realistic Delayed Flag: let the play continue 1.35~2.0s instead of robotic instant whistle!
            // If they score during this window, VAR will dramatically disallow the goal!
            if (!pendingOffsideRef.current) {
              const attAtKick = lp.offsideAttackers?.[p.id];
              const offsideSnapshot =
                lp.passFrame && attAtKick && lp.defX !== undefined && lp.defZ !== undefined
                  ? {
                      frame: lp.passFrame,
                      defX: lp.defX,
                      defZ: lp.defZ,
                      attX: attAtKick.x,
                      attZ: attAtKick.z,
                      offsideCm: Math.max(5, Math.round(Math.abs(attAtKick.x - lp.defX) * 100)),
                    }
                  : undefined;
              pendingOffsideRef.current = {
                team: p.team,
                playerName: getPlayerName(p.data, store.useRealNames),
                spot: [p.x, p.z],
                delayTimer: 1.35 + Math.random() * 0.65,
                offsideSnapshot,
              };
            }
          }

          const wasPass = passTargetRef.current && passTargetRef.current.team === p.team;
          const wasThrough = Boolean(wasPass && passTargetRef.current?.isThrough);
          if (wasPass) {
            recentPassReceiveRef.current = {
              receiverId: p.id,
              isThrough: wasThrough,
              timer: 1.55,
            };
            const passerObj = lastPassInfoRef.current
              ? players.find((pl) => pl.id === lastPassInfoRef.current?.passerId)
              : null;
            if (passerObj && passerObj.id !== p.id && passerObj.team === p.team) {
              lastAssisterRef.current = {
                playerId: passerObj.id,
                team: passerObj.team,
                name: getPlayerName(passerObj.data, store.useRealNames),
                timer: 7.5,
              };
            }
          }
          const prevTouchTeam = lastTouchTeamRef.current;
          const incomingSpd = Math.hypot(bVel.x, bVel.z);

          // Trigger Instant Counter-Attack Sprint Burst when winning possession cleanly from opponent!
          if (prevTouchTeam && prevTouchTeam !== p.team) {
            counterAttackRef.current = { team: p.team, timer: 5.5 };
            if (lastPassInfoRef.current?.active && lastPassInfoRef.current.team !== p.team) {
              const interceptedTeam = lastPassInfoRef.current.team;
              store.updateStats((st) => ({
                ...st,
                homePassAttempts:
                  interceptedTeam === 'home'
                    ? (st.homePassAttempts ?? st.homePasses) + 1
                    : (st.homePassAttempts ?? st.homePasses),
                awayPassAttempts:
                  interceptedTeam === 'away'
                    ? (st.awayPassAttempts ?? st.awayPasses) + 1
                    : (st.awayPassAttempts ?? st.awayPasses),
              }));
            }
          }

          lastPassInfoRef.current = null;
          passTargetRef.current = null;

          // 🎯 REALISTIC FIRST TOUCH PHYSICS (Speed/Angle Bobble vs. Directional First-Touch Knock-On!)
          const ctrlInputLen = p.id === controlledIdRef.current ? Math.hypot(userIx, userIz) : 0;
          if (
            p.id === controlledIdRef.current &&
            incomingSpd > 8.5 &&
            ctrlInputLen > 0.25 &&
            !inputBufferRef.current
          ) {
            // Directional First-Touch Burst: push cleanly into open space chosen by arrow keys!
            const dirX = userIx / ctrlInputLen;
            const dirZ = userIz / ctrlInputLen;
            const touchStep = isFirstTouch ? 1.25 : 0.72 + (p.data.stats.dri / 100) * 0.4;
            p.vx = dirX * (baseMaxSpeed * 1.18);
            p.vz = dirZ * (baseMaxSpeed * 1.18);
            p.rotY = Math.atan2(dirX, dirZ);
            p.x = THREE.MathUtils.clamp(p.x + dirX * touchStep * 0.45, -HALF_LENGTH + 1, HALF_LENGTH - 1);
            p.z = THREE.MathUtils.clamp(p.z + dirZ * touchStep * 0.45, -HALF_WIDTH + 1, HALF_WIDTH - 1);
            // Beat tightly marking defender with a crisp directional first touch!
            let beatMarker = false;
            for (const opp of players) {
              if (opp.team !== p.team && !opp.sentOff && Math.hypot(opp.x - p.x, opp.z - p.z) < 3.1) {
                opp.stunTimer = Math.max(opp.stunTimer, isFirstTouch ? 0.58 : 0.36);
                beatMarker = true;
              }
            }
            if (beatMarker) {
              setSkillCallout(isFirstTouch ? '✨ 퍼스트 터치 마스터 돌파!' : '⚡ 퍼스트 터치 방향 전환!');
            }
          } else if (
            incomingSpd > 19.5 &&
            !isFirstTouch &&
            p.data.stats.dri < 82 &&
            p.rolePos !== 'GK'
          ) {
            // Heavy pass reception error: ball pops slightly forward off the boot!
            const faceX = Math.sin(p.rotY);
            const faceZ = Math.cos(p.rotY);
            const dot = (bVel.x * faceX + bVel.z * faceZ) / (incomingSpd || 1);
            if (dot < 0.35) {
              const errBounce = 0.26 + (1 - p.data.stats.dri / 100) * 0.22;
              body.setLinvel(
                { x: bVel.x * errBounce, y: 1.45, z: bVel.z * errBounce },
                true
              );
              kickLockoutRef.current = 0.16;
              lastTouchPlayerRef.current = p;
              lastTouchTeamRef.current = p.team;
              if (p.team === activeUserTeam && !isPlayerCareer && !isRefereeMode) {
                controlledIdRef.current = p.id;
              }
              continue;
            }
          }

          carrierIdRef.current = p.id;
          lastTouchPlayerRef.current = p;
          lastTouchTeamRef.current = p.team;
          if (p.team === activeUserTeam && !isPlayerCareer && !isRefereeMode) {
            controlledIdRef.current = p.id;
          }

          // ⚡ INPUT BUFFER EXECUTION: Instant zero-lag one-touch pass/shot if buffered right before touch!
          if (p.id === controlledIdRef.current && inputBufferRef.current) {
            const buf = inputBufferRef.current;
            inputBufferRef.current = null;
            let bufAction: Exclude<KickActionType, 'none'> = 'pass';
            if (buf.key === 's') bufAction = buf.holdingQ ? 'one-two' : 'pass';
            else if (buf.key === 'w') bufAction = buf.holdingQ ? 'lob-through' : 'through';
            else if (buf.key === 'a') bufAction = 'lob';
            else if (buf.key === 'd') {
              bufAction = buf.holdingC
                ? 'power-shot'
                : buf.holdingQ
                ? 'chip-shot'
                : buf.holdingX
                ? 'low-driven'
                : buf.holdingZ
                ? 'finesse'
                : 'shoot';
            }
            performKick(p, bufAction, buf.key === 'd' ? 0.72 : 0.56, userIx, userIz);
          }
        }
        }
      }

      // Gradual 2nd-half & rainy-turf kit dirt buildup
      if (store.half === 2 || weather === 'rain') {
        const dirtRate = weather === 'rain' ? 0.008 : weather === 'humid' ? 0.004 : 0.0025;
        p.dirtLevel = Math.min(1, (p.dirtLevel ?? 0) + dt * dirtRate);
      }

      const rr = renderRefs.current[i]?.current;
      if (rr) {
        rr.x = p.x;
        rr.y = p.y;
        rr.z = p.z;
        rr.rotY = p.rotY;
        rr.speed = spd;
        rr.anim = p.anim;
        rr.isControlled = isUserControlled;
        rr.isActiveCarrier = carrierIdRef.current === p.id;
        rr.sentOff = p.sentOff;
        rr.powerCharge = isUserControlled ? chargeStateRef.current.charge : 0;
        rr.powerAction = isUserControlled ? chargeStateRef.current.action : 'none';
        rr.hasYellow = p.yellowCards > 0;
        rr.callingForBall = p.isMakingRun && carrierIdRef.current !== p.id;
        rr.stamina = p.stamina;
        rr.hasArmband = Boolean(p.isCaptain);
        rr.dirtLevel = p.dirtLevel ?? 0;
      }
    }

    // DRIBBLE ATTACHMENT (with REAL 3D Skill Move Ball Physics & Choreography!)
    const activeCarrier = players.find((p) => p.id === carrierIdRef.current);
    if (activeCarrier && !activeCarrier.sentOff) {
      if (activeCarrier.skillTimer > 0 && activeCarrier.activeSkill) {
        const sk = activeCarrier.activeSkill;
        const dur = Math.max(0.25, activeCarrier.skillDuration ?? 0.48);
        const u = THREE.MathUtils.clamp(1 - activeCarrier.skillTimer / dur, 0, 1);
        const sfx = activeCarrier.skillDirX ?? Math.sin(activeCarrier.rotY);
        const sfz = activeCarrier.skillDirZ ?? Math.cos(activeCarrier.rotY);
        const leftX = sfz;
        const leftZ = -sfx;

        let fwd = 0.6;
        let lat = 0; // + = character's LEFT, - = character's RIGHT
        let ballY = BALL_RADIUS + 0.01;
        let spinX = activeCarrier.vz * 3.5;
        let spinY = 0;
        let spinZ = -activeCarrier.vx * 3.5;

        if (sk === 'ball-roll') {
          // Ball rolls smoothly laterally 1.05m across sole from right to left!
          if (u < 0.16) {
            fwd = 0.56;
            lat = -0.22;
          } else if (u < 0.84) {
            const k = (u - 0.16) / 0.68;
            fwd = THREE.MathUtils.lerp(0.56, 0.7, k);
            lat = THREE.MathUtils.lerp(-0.22, 0.85, k);
            spinX = leftZ * 12;
            spinZ = -leftX * 12;
          } else {
            const k = (u - 0.84) / 0.16;
            fwd = THREE.MathUtils.lerp(0.7, 0.65, k);
            lat = THREE.MathUtils.lerp(0.85, 0.22, k);
          }
        } else if (sk === 'stepover') {
          // Ball sits right under scissoring legs (0..62%), then sharply pushed diagonally right-forward!
          if (u < 0.62) {
            fwd = 0.62;
            lat = 0;
            spinX = 0;
            spinZ = 0;
          } else {
            const k = (u - 0.62) / 0.38;
            fwd = THREE.MathUtils.lerp(0.62, 1.18, Math.sin(k * Math.PI * 0.65));
            lat = THREE.MathUtils.lerp(0, -0.52, k);
            spinX = sfz * 11;
            spinZ = -sfx * 11;
          }
        } else if (sk === 'elastico') {
          // Touch 1: Outside right boot whips ball OUTWARD right (-0.78m) -> Touch 2: Inside boot snaps violently INWARD left (+0.76m)!
          if (u < 0.46) {
            const k = THREE.MathUtils.smoothstep(u, 0.04, 0.44);
            fwd = THREE.MathUtils.lerp(0.55, 0.84, k);
            lat = THREE.MathUtils.lerp(-0.08, -0.78, k);
            spinY = -9;
          } else {
            const k = THREE.MathUtils.smoothstep(u, 0.46, 0.92);
            fwd = THREE.MathUtils.lerp(0.84, 1.16, k);
            lat = THREE.MathUtils.lerp(-0.78, 0.72, k);
            spinY = 14;
            spinX = leftZ * 10;
            spinZ = -leftX * 10;
          }
        } else if (sk === 'roulette') {
          // 360° Marseille Roulette: right sole pulls ball tight under pivot -> left sole drags around circularly -> clean forward push!
          if (u < 0.46) {
            const k = u / 0.46;
            fwd = THREE.MathUtils.lerp(0.6, 0.12, k);
            lat = THREE.MathUtils.lerp(-0.1, -0.36, k);
            spinY = 11;
          } else if (u < 0.88) {
            const k = (u - 0.46) / 0.42;
            fwd = THREE.MathUtils.lerp(0.12, 0.82, k);
            lat = THREE.MathUtils.lerp(-0.36, 0.3, k);
            spinY = 11;
          } else {
            const k = (u - 0.88) / 0.12;
            fwd = THREE.MathUtils.lerp(0.82, 0.92, k);
            lat = THREE.MathUtils.lerp(0.3, 0.04, k);
          }
        } else if (sk === 'heel-flick') {
          // Touch 1: Front heel taps ball back to trailing foot -> Touch 2: Explosive 1.75m forward knock-on with mini hop!
          if (u < 0.34) {
            const k = u / 0.34;
            fwd = THREE.MathUtils.lerp(0.6, 0.06, k);
            lat = THREE.MathUtils.lerp(-0.1, 0.12, k);
            spinX = -sfz * 8;
            spinZ = sfx * 8;
          } else {
            const k = (u - 0.34) / 0.66;
            // Shoots far ahead right on touch, then player sprints up onto it cleanly
            fwd = 0.06 + Math.sin(k * Math.PI * 0.72) * 1.65 + k * 0.55;
            lat = THREE.MathUtils.lerp(0.12, 0, k);
            ballY = BALL_RADIUS + 0.01 + Math.sin(k * Math.PI) * 0.24;
            spinX = sfz * 16;
            spinZ = -sfx * 16;
          }
        } else if (sk === 'rainbow') {
          // REAL 3D OVER-THE-HEAD RAINBOW FLICK ARC!
          if (u < 0.3) {
            const k = u / 0.3;
            fwd = THREE.MathUtils.lerp(0.45, -0.22, k);
            ballY = THREE.MathUtils.lerp(BALL_RADIUS + 0.01, 0.42, k);
            spinX = -sfz * 10;
            spinZ = sfx * 10;
          } else {
            const k = (u - 0.3) / 0.7;
            // Clean overhead parabolic rainbow trajectory peaking at ~2.5m directly OVER player & defender!
            fwd = THREE.MathUtils.lerp(-0.22, 1.38, k);
            ballY = BALL_RADIUS + 0.01 + Math.sin(k * Math.PI) * 2.28 + (1 - k) * 0.28;
            spinX = sfz * 22;
            spinZ = -sfx * 22;
          }
        } else if (sk === 'fake-shot') {
          // Ball stays planted during power-shot wind-up (0..42%) -> sharp 90° chop into exit direction!
          if (u < 0.42) {
            const pfx = Math.sin(activeCarrier.rotY);
            const pfz = Math.cos(activeCarrier.rotY);
            body.setTranslation(
              {
                x: activeCarrier.x + pfx * 0.58,
                y: BALL_RADIUS + 0.01,
                z: activeCarrier.z + pfz * 0.58,
              },
              true
            );
            body.setLinvel({ x: activeCarrier.vx, y: 0, z: activeCarrier.vz }, true);
            body.setAngvel({ x: 0, y: 0, z: 0 }, true);
            fwd = -999; // already positioned
          } else {
            const k = (u - 0.42) / 0.58;
            fwd = THREE.MathUtils.lerp(0.45, 0.95, k);
            lat = Math.sin(k * Math.PI) * 0.28 * (activeCarrier.skillSide ?? 1);
            spinX = sfz * 12;
            spinZ = -sfx * 12;
          }
        }

        if (fwd > -900) {
          body.setTranslation(
            {
              x: activeCarrier.x + sfx * fwd + leftX * lat,
              y: ballY,
              z: activeCarrier.z + sfz * fwd + leftZ * lat,
            },
            true
          );
          body.setLinvel({ x: activeCarrier.vx, y: 0, z: activeCarrier.vz }, true);
          body.setAngvel({ x: spinX, y: spinY, z: spinZ }, true);
        }
      } else {
        const fx = Math.sin(activeCarrier.rotY);
        const fz = Math.cos(activeCarrier.rotY);
        const dribbleDist = 0.56 + Math.min(0.24, Math.hypot(activeCarrier.vx, activeCarrier.vz) * 0.022);
        body.setTranslation(
          {
            x: activeCarrier.x + fx * dribbleDist,
            y: BALL_RADIUS + 0.01,
            z: activeCarrier.z + fz * dribbleDist,
          },
          true
        );
        body.setLinvel({ x: activeCarrier.vx, y: 0, z: activeCarrier.vz }, true);
        body.setAngvel({ x: activeCarrier.vz * 3.5, y: 0, z: -activeCarrier.vx * 3.5 }, true);
      }
    }

    // 30Hz REPLAY RING BUFFER
    const curBallPos = body.translation();
    const curBallVel = body.linvel();
    prevBallPosRef.current = [curBallPos.x, curBallPos.y, curBallPos.z];
    replayRecordAccumRef.current += dt;
    if (replayRecordAccumRef.current >= 1 / 30) {
      replayRecordAccumRef.current = 0;
      replayBufferRef.current.push({
        t: nextElapsed,
        ballPos: [curBallPos.x, curBallPos.y, curBallPos.z],
        ballVel: [curBallVel.x, curBallVel.y, curBallVel.z],
        players: players.map((p) => ({
          id: p.id,
          x: p.x,
          y: p.y,
          z: p.z,
          rotY: p.rotY,
          anim: p.anim as AnimationState,
        })),
      });
      if (replayBufferRef.current.length > 180) replayBufferRef.current.shift();
    }

    // RULES: GOAL & OUT-OF-BOUNDS (with directional velocity check + set-piece grace period!)
    const bounds = evaluateBallBounds(
      curBallPos.x,
      curBallPos.y,
      curBallPos.z,
      curBallVel.x,
      curBallVel.z,
      lastTouchTeamRef.current,
      setPieceGraceTimerRef.current > 0
    );
    if (bounds.kind === 'goal' && bounds.scoringTeam) {
      footballAudio.playNetSwish();
      footballAudio.playWhistle('long');
      footballAudio.playCrowdGoal();
      const goalSide: 1 | -1 = bounds.scoringTeam === 'home' ? 1 : -1;
      // Softly absorb ball impact into the back of the net so it NEVER bounces back out of the goal!
      const dampedVx = goalSide * Math.min(7.5, Math.max(2.2, Math.abs(curBallVel.x) * 0.34));
      body.setLinvel({ x: dampedVx, y: curBallVel.y * 0.42, z: curBallVel.z * 0.42 }, true);
      goalNetTrapRef.current = { side: goalSide, postRecordTimer: 0.42 };
      // Ensure exact goal-line crossing frame is captured in replay buffer!
      replayBufferRef.current.push({
        t: nextElapsed,
        ballPos: [curBallPos.x, curBallPos.y, curBallPos.z],
        ballVel: [dampedVx, curBallVel.y * 0.42, curBallVel.z * 0.42],
        players: players.map((p) => ({
          id: p.id,
          x: p.x,
          y: p.y,
          z: p.z,
          rotY: p.rotY,
          anim: p.anim as AnimationState,
        })),
      });
      if (replayBufferRef.current.length > 210) replayBufferRef.current.shift();

      // Physical Goal Net Localized Pocket Impact + Net Chalk Mist + Twin Goal Pyrotechnic Confetti Fountains!
      triggerGoalNetBillow(
        goalSide,
        1.45,
        curBallPos.y,
        curBallPos.z
      );
      const goalClubCol = bounds.scoringTeam === 'home' ? homeClub.emblemColor : awayClub.emblemColor;
      triggerTurfBurst(curBallPos.x, Math.max(0.35, curBallPos.y), curBallPos.z, 'net-dust', goalSide, 0);
      triggerTurfBurst(
        goalSide * (HALF_LENGTH + GOAL_DEPTH + 0.9),
        0.35,
        -GOAL_HALF_WIDTH - 1.25,
        'goal-pyro',
        -goalSide * 0.4,
        0.3,
        goalClubCol
      );
      triggerTurfBurst(
        goalSide * (HALF_LENGTH + GOAL_DEPTH + 0.9),
        0.35,
        GOAL_HALF_WIDTH + 1.25,
        'goal-pyro',
        -goalSide * 0.4,
        -0.3,
        goalClubCol
      );
      const goalScorerPreview =
        lastTouchPlayerRef.current && lastTouchPlayerRef.current.team === bounds.scoringTeam
          ? getPlayerName(lastTouchPlayerRef.current.data, store.useRealNames)
          : bounds.scoringTeam === 'home'
          ? homeClub.shortName
          : awayClub.shortName;
      triggerGoalLedTakeover(goalClubCol, goalScorerPreview);
      triggerManagerReaction(bounds.scoringTeam, 'celebrate', 4.5);
      triggerManagerReaction(bounds.scoringTeam === 'home' ? 'away' : 'home', 'head-clutch', 3.6);
      stadiumFx.crowdExcitement = 1.0;
      const scorer =
        lastTouchPlayerRef.current && lastTouchPlayerRef.current.team === bounds.scoringTeam
          ? lastTouchPlayerRef.current
          : players.find((p) => p.team === bounds.scoringTeam && p.slotIndex === 10) ?? players[0];
      scorer.goals += 1;
      scorer.matchRating = Math.min(10, scorer.matchRating + 1.2);
      const minute = Math.max(
        1,
        Math.min(
          90,
          Math.floor((nextElapsed / store.matchConfig.halfDurationSec) * 45) +
            (store.half === 2 ? 45 : 0)
        )
      );
      cameraFocusRef.current.scorerX = scorer.x;
      cameraFocusRef.current.scorerZ = scorer.z;
      cameraFocusRef.current.scoringTeam = bounds.scoringTeam;
      lastScorerIdRef.current = scorer.id;
      shirtOffBookedRef.current = false;
      carrierIdRef.current = null;

      // Determine rich Celebration Context!
      const oppClubId =
        bounds.scoringTeam === 'home' ? store.matchConfig.awayClubId : store.matchConfig.homeClubId;
      const newHomeScore = bounds.scoringTeam === 'home' ? store.homeScore + 1 : store.homeScore;
      const newAwayScore = bounds.scoringTeam === 'away' ? store.awayScore + 1 : store.awayScore;
      const isTakingLeadOrTying =
        bounds.scoringTeam === 'home'
          ? newHomeScore >= newAwayScore
          : newAwayScore >= newHomeScore;
      const isLateWinner = minute >= 85 && isTakingLeadOrTying;
      const isHatTrick = scorer.goals === 3;
      const isFormerClub = isFormerClubOpponent(
        scorer.data.name,
        oppClubId,
        scorer.data.id === playerCareer?.player.id ? playerCareer?.formerClubIds : undefined
      );
      const validAssister =
        lastAssisterRef.current &&
        lastAssisterRef.current.team === bounds.scoringTeam &&
        lastAssisterRef.current.playerId !== scorer.id
          ? lastAssisterRef.current.name
          : null;
      if (validAssister) {
        const aPlayer = players.find((pl) => pl.id === lastAssisterRef.current?.playerId);
        if (aPlayer) aPlayer.assists += 1;
      }

      // 2-Stage VAR Goal Check — can dramatically CONFIRM or ❌ DISALLOW the goal!
      pendingSaveReplayRef.current = null;
      const wasDelayedOffside = Boolean(
        pendingOffsideRef.current && pendingOffsideRef.current.team === bounds.scoringTeam
      );
      const offsideSpot: [number, number] = pendingOffsideRef.current?.spot ?? [
        bounds.scoringTeam === 'home' ? HALF_LENGTH - 18 : -HALF_LENGTH + 18,
        0,
      ];
      if (wasDelayedOffside && pendingOffsideRef.current?.offsideSnapshot) {
        varOffsideDisallowedSnapRef.current = {
          ...pendingOffsideRef.current.offsideSnapshot,
          playerName: pendingOffsideRef.current.playerName,
          team: pendingOffsideRef.current.team,
          spot: offsideSpot,
        };
      } else {
        varOffsideDisallowedSnapRef.current = null;
      }
      pendingOffsideRef.current = null;

      const triggerVarGoalCheck =
        wasDelayedOffside || (!isLateWinner && !isFormerClub && Math.random() < 0.26);
      const willDisallow =
        wasDelayedOffside || (triggerVarGoalCheck && !isHatTrick && Math.random() < 0.34);

      varWillDisallowRef.current = willDisallow;
      varDisallowReasonRef.current = wasDelayedOffside
        ? '부심 지연 기 + VAR 오프사이드 라인 확인 — 득점 취소!'
        : Math.random() < 0.65
        ? 'VAR 정밀 판독 결과 미세 오프사이드 확인 — 골 취소!'
        : 'VAR 온필드 리뷰: 공격 과정 핸드볼/파울 확인 — 골 취소!';
      varRestartSpotRef.current = offsideSpot;

      goalVarTimerRef.current = triggerVarGoalCheck ? 2.05 : 0;
      celebStageRef.current = 'roam';
      celebRoamTimerRef.current = 5.0;
      celebHudSyncRef.current = 0;
      celebTimerRef.current = 5.0;
      const isUserGoal = bounds.scoringTeam === activeUserTeam && !isRefereeMode;

      // Choose Context-Smart Default / Signature Celebration
      let defaultCeleb: CelebrationId = getSignatureCelebration(scorer.data, scorer.traits);
      if (isFormerClub) defaultCeleb = 'respect';
      else if (isHatTrick) defaultCeleb = 'hattrick';
      else if (isLateWinner) defaultCeleb = 'slide';

      prevCelebRef.current = defaultCeleb;
      if (!willDisallow) {
        store.updateStats((st) => {
          const list = [...(st.shotMap ?? [])];
          for (let i = list.length - 1; i >= 0; i--) {
            if (list[i].team === bounds.scoringTeam) {
              list[i] = { ...list[i], outcome: 'goal' };
              break;
            }
          }
          return { ...st, shotMap: list };
        });
      }
      if (!triggerVarGoalCheck) {
        footballAudio.playCameraShutter();
      }

      // Giant Killing Underdog Upset Detection in Cup / Champions League / World Cup!
      const scoringClubObj = bounds.scoringTeam === 'home' ? homeClub : awayClub;
      const concedingClubObj = bounds.scoringTeam === 'home' ? awayClub : homeClub;
      const isCupOrTourney =
        Boolean(store.matchConfig.isCupMatch) ||
        store.matchConfig.mode === 'champions-league' ||
        store.matchConfig.mode === 'world-cup';
      if (isCupOrTourney && scoringClubObj.rating <= concedingClubObj.rating - 5) {
        giantKillingTeamRef.current = scoringClubObj.shortName;
        setSkillCallout(`⚡ 자이언트 킬링 돌풍!! 언더독 ${scoringClubObj.shortName}의 대이변 득점!`);
      }
      if (hasTrait(scorer.traits, 'big-game-hunter') && (isCupOrTourney || derbyNameRef.current || minute >= 75)) {
        setSkillCallout('🔥 [히든 특성 발동] 빅게임 헌터 결정적 한 방!');
      }

      // Auto-record every Goal into this match's Full-Time Highlights reel!
      if (replayBufferRef.current.length > 12) {
        const sampled = replayBufferRef.current.filter((_, idx) => idx % 2 === 0).slice(-76);
        const nextHome = bounds.scoringTeam === 'home' ? store.homeScore + 1 : store.homeScore;
        const nextAway = bounds.scoringTeam === 'away' ? store.awayScore + 1 : store.awayScore;
        store.addMatchHighlight({
          id: `mh-goal-${Date.now()}`,
          title: `${minute}' ${getPlayerName(scorer.data, store.useRealNames)} ${isLateWinner ? '극장골!' : '득점!'}`,
          tag: isLateWinner ? '🔥 극장골' : '⚽ 골',
          homeClubId: homeClub.id,
          awayClubId: awayClub.id,
          scoreText: `${nextHome} - ${nextAway}`,
          minute,
          createdAt: Date.now(),
          frames: sampled,
        });
      }

      const goalDistanceM = Number(Math.hypot(goalSide * HALF_LENGTH - scorer.x, scorer.z).toFixed(1));
      const goalSpeedKmh = lastShotTelemetryRef.current?.speedKmh;
      if (goalDistanceM >= 23 && !willDisallow) {
        setSkillCallout(
          `🚀 초장거리 원더골!! ${goalDistanceM}m${goalSpeedKmh ? ` · ${goalSpeedKmh} km/h` : ''}!!`
        );
      }

      store.triggerGoal(
        bounds.scoringTeam,
        getPlayerName(scorer.data, store.useRealNames),
        scorer.data.number,
        minute,
        defaultCeleb,
        {
          isLateWinner,
          isFormerClub,
          isHatTrick,
          varPending: triggerVarGoalCheck,
          varConfirmed: false,
          canShirtOff: isLateWinner,
          shirtOffTriggered: false,
          assisterName: validAssister,
          stage: 'roam',
          roamTimeLeft: 5.0,
          isUserGoal,
          signatureId: defaultCeleb,
          goalDistanceM,
          shotSpeedKmh: goalSpeedKmh,
        }
      );
      const prevScoreDiff =
        bounds.scoringTeam === 'home'
          ? store.homeScore - store.awayScore
          : store.awayScore - store.homeScore;
      const isComebackLead = prevScoreDiff === 0 && (store.homeScore > 0 || store.awayScore > 0);
      if (!triggerVarGoalCheck && !willDisallow) {
        footballAudio.playNetSwish();
        footballAudio.playGoalRoar();
        gamepadBridge.rumble(320, 0.9, 0.65);
        if (isOnlineHost) {
          multiplayerClient.sendMatchEvent({
            kind: 'goal',
            team: bounds.scoringTeam,
            scorerName: getPlayerName(scorer.data, store.useRealNames),
          });
        }
        if (isHatTrick) {
          // Iconic Hat-Trick Golden Fireworks Pitch Burst & Gold LED Takeover!
          triggerGoalLedTakeover('#facc15', `🎩 HAT-TRICK · ${getPlayerName(scorer.data, store.useRealNames)}`);
          for (let k = 0; k < 4; k++) {
            const ang = (k / 4) * Math.PI * 2;
            triggerTurfBurst(scorer.x + Math.cos(ang), 0.4, scorer.z + Math.sin(ang), 'timed-green');
          }
          stadiumFx.crowdExcitement = 1.0;
        }
      }
      broadcastCommentary.trigger(
        triggerVarGoalCheck
          ? 'var-check'
          : isHatTrick
          ? 'hattrick'
          : isComebackLead
          ? 'comeback'
          : isLateWinner
          ? 'late-goal'
          : 'goal',
        {
          player: getPlayerName(scorer.data, store.useRealNames),
          speedKmh: lastShotTelemetryRef.current?.speedKmh,
          minute,
        }
      );
      return;
    } else if (bounds.kind === 'set-piece' && bounds.setPiece && bounds.restartTeam && bounds.spot) {
      // If a GK fingertip Super Save just deflected the ball out for a corner/throw-in, replay ONLY the save first!
      if (
        pendingSaveReplayRef.current &&
        !isOnlinePvP &&
        !isRefereeMode &&
        replayBufferRef.current.length >= 10
      ) {
        const pending = pendingSaveReplayRef.current;
        pendingSaveReplayRef.current = null;
        saveResumeStateRef.current = {
          resumeMode: 'set-piece',
          ballPos: [curBallPos.x, curBallPos.y, curBallPos.z],
          ballVel: [0, 0, 0],
          ballSpin: { curveY: 0, dipY: 0 },
          carrierId: null,
          players: [],
          setPiece: {
            type: bounds.setPiece,
            restartTeam: bounds.restartTeam,
            spot: bounds.spot,
          },
        };
        const saveStartT = pending.saveTime - 2.0;
        const trimmedSave = replayBufferRef.current.filter((fr) => fr.t >= saveStartT);
        activeReplayFramesRef.current =
          trimmedSave.length >= 10 ? trimmedSave : replayBufferRef.current.slice(-72);
        body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        stadiumFx.replayKind = 'save';
        stadiumFx.varOffsideActive = false;
        stadiumFx.replaySpeed = 0.48;
        cameraFocusRef.current.scoringTeam = pending.gkTeam === 'home' ? 'away' : 'home';
        replayModeRef.current = true;
        replayPlaybackTimerRef.current = 0;
        store.setMatchPhase('goal-replay');
        store.setReplayState(true, 0);
        store.setBanner('🧤 SUPER SAVE REPLAY', `${pending.gkName} 결정적 슈퍼 세이브!`);
        return;
      }
      footballAudio.playWhistle('short');
      const labelMap: Record<SetPieceType, string> = {
        none: '',
        kickoff: 'KICK OFF',
        throwin: 'THROW IN',
        goalkick: 'GOAL KICK',
        corner: 'CORNER KICK',
        freekick: 'FREE KICK',
        penalty: 'PENALTY KICK',
      };
      const restartClub = bounds.restartTeam === 'home' ? homeClub : awayClub;
      const isUserRestart = bounds.restartTeam === activeUserTeam && !isRefereeMode;
      store.setSetPiece(bounds.setPiece, bounds.restartTeam, bounds.spot);
      store.setMatchPhase('set-piece');
      if (bounds.setPiece === 'corner') broadcastCommentary.trigger('corner');
      else if (bounds.setPiece === 'penalty') broadcastCommentary.trigger('penalty');
      store.setBanner(
        labelMap[bounds.setPiece],
        isUserRestart
          ? '방향키 조준 → S(패스) / A(크로스) / D(킥)!'
          : `${restartClub.shortName} 세트피스`
      );
      setPieceTimerRef.current = isUserRestart ? 4.5 : 1.35;
      setPieceTriggerRef.current = 'none';
      // Initialize aim inward
      const [spX, spZ] = bounds.spot;
      if (bounds.setPiece === 'throwin') {
        setPieceAimRef.current = [bounds.restartTeam === 'home' ? 0.5 : -0.5, spZ > 0 ? -0.9 : 0.9];
      } else if (bounds.setPiece === 'corner') {
        setPieceAimRef.current = [spX > 0 ? -0.55 : 0.55, spZ > 0 ? -0.85 : 0.85];
      } else {
        setPieceAimRef.current = [bounds.restartTeam === 'home' ? 1 : -1, 0];
      }
      resetBallAt(bounds.spot[0], BALL_RADIUS + 0.05, bounds.spot[1]);
      return;
    }

    // CAMERA FOCUS & LIVE STADIUM GRASS/NET/JUMBOTRON/FC-TRAINER FX SYNC
    const controlledObj = players.find((p) => p.id === controlledIdRef.current) ?? players[10];
    stadiumFx.ballX = curBallPos.x;
    stadiumFx.ballY = curBallPos.y;
    stadiumFx.ballZ = curBallPos.z;
    stadiumFx.playerX = controlledObj.x;
    stadiumFx.playerZ = controlledObj.z;
    const ctrlKmh = Math.hypot(controlledObj.vx, controlledObj.vz) * 3.65;
    if (ctrlKmh > bestSprintShownRef.current && ctrlKmh <= 38.5 && controlledObj.anim === 'sprint') {
      bestSprintShownRef.current = ctrlKmh + 0.9;
      setSkillCallout(
        `⚡ 최고 스프린트 ${ctrlKmh.toFixed(1)} km/h · ${getPlayerName(controlledObj.data, store.useRealNames)}`
      );
    }
    stadiumFx.liveHomeScore = store.homeScore;
    stadiumFx.liveAwayScore = store.awayScore;
    stadiumFx.liveMinute = Math.max(
      1,
      Math.min(
        90,
        Math.floor((localElapsedRef.current / Math.max(1, store.matchConfig.halfDurationSec)) * 45) +
          (store.half === 2 ? 45 : 0)
      )
    );
    // Live EA FC 3D Trainer Aiming Arrow & Auto-Targeted Pass Receiver Ring!
    const showTrainer = store.showFcTrainer && phase === 'playing' && !isRefereeMode;
    stadiumFx.trainerVisible = showTrainer && carrierIdRef.current === controlledObj.id;
    // Live 3D Tactical Offside Line Laser when attacking in opponent's half!
    const oppOffX = activeUserTeam === 'home' ? frameOffsideAway : frameOffsideHome;
    const inOppHalf = activeUserTeam === 'home' ? oppOffX > 3 : oppOffX < -3;
    stadiumFx.offsideLineVisible = showTrainer && carrierIdRef.current === controlledObj.id && inOppHalf;
    stadiumFx.offsideLineX = oppOffX;
    if (stadiumFx.trainerVisible) {
      stadiumFx.trainerX = controlledObj.x;
      stadiumFx.trainerZ = controlledObj.z;
      const inLen = Math.hypot(userIx, userIz);
      const aimX = inLen > 0.1 ? userIx / inLen : Math.sin(controlledObj.rotY);
      const aimZ = inLen > 0.1 ? userIz / inLen : Math.cos(controlledObj.rotY);
      stadiumFx.trainerAimX = aimX;
      stadiumFx.trainerAimZ = aimZ;
      stadiumFx.trainerCharge = chargeStateRef.current.active ? chargeStateRef.current.charge : 0.16;
      // Highlight best pass teammate in the aiming cone
      let bestRec: RuntimePlayer | null = null;
      let bestRecScore = -Infinity;
      for (const mate of players) {
        if (mate.team === controlledObj.team && mate.id !== controlledObj.id && !mate.sentOff && mate.rolePos !== 'GK') {
          const dx = mate.x - controlledObj.x;
          const dz = mate.z - controlledObj.z;
          const d = Math.hypot(dx, dz);
          if (d > 3.5 && d < 36) {
            const dot = (dx * aimX + dz * aimZ) / d;
            if (dot > 0.55) {
              const sc = dot * 2.2 - d * 0.035;
              if (sc > bestRecScore) {
                bestRecScore = sc;
                bestRec = mate;
              }
            }
          }
        }
      }
      if (bestRec) {
        stadiumFx.trainerHasReceiver = true;
        stadiumFx.trainerRecX = bestRec.x;
        stadiumFx.trainerRecZ = bestRec.z;
      } else {
        stadiumFx.trainerHasReceiver = false;
      }
    }
    cameraFocusRef.current.ballX = curBallPos.x;
    cameraFocusRef.current.ballY = curBallPos.y;
    cameraFocusRef.current.ballZ = curBallPos.z;
    cameraFocusRef.current.ballVx = curBallVel.x;
    cameraFocusRef.current.ballVz = curBallVel.z;
    cameraFocusRef.current.targetPlayerX = isRefereeMode ? refereeRenderRef.current.x : controlledObj.x;
    cameraFocusRef.current.targetPlayerZ = isRefereeMode ? refereeRenderRef.current.z : controlledObj.z;
    cameraFocusRef.current.targetPlayerRotY = isRefereeMode
      ? refereeRenderRef.current.rotY
      : controlledObj.rotY;
    cameraFocusRef.current.matchPhase = phase;
    cameraFocusRef.current.cameraMode = store.cameraMode;
    cameraFocusRef.current.isRefereeMode = isRefereeMode;

    uiSyncTimerRef.current += dt;
    if (uiSyncTimerRef.current >= 0.08) {
      uiSyncTimerRef.current = 0;
      store.updateClock(localElapsedRef.current);
      if (homePossAccumRef.current > 0 || awayPossAccumRef.current > 0) {
        const hAdd = homePossAccumRef.current;
        const aAdd = awayPossAccumRef.current;
        homePossAccumRef.current = 0;
        awayPossAccumRef.current = 0;
        const halfDur = Math.max(1, store.matchConfig.halfDurationSec);
        const matchProgress = Math.min(
          0.999,
          ((store.half === 2 ? halfDur : 0) + localElapsedRef.current) / (halfDur * 2)
        );
        const bucketIdx = Math.floor(matchProgress * 30);
        const territoryPressure = THREE.MathUtils.clamp(curBallPos.x / HALF_LENGTH, -1, 1);
        const possBias = (hAdd - aAdd) / Math.max(1, hAdd + aAdd);
        const sampleVal = Number(
          THREE.MathUtils.clamp(territoryPressure * 0.65 + possBias * 0.45, -1, 1).toFixed(2)
        );

        const hmCol = Math.max(
          0,
          Math.min(11, Math.floor(((curBallPos.x + HALF_LENGTH) / (HALF_LENGTH * 2)) * 12))
        );
        const hmRow = Math.max(
          0,
          Math.min(7, Math.floor(((curBallPos.z + HALF_WIDTH) / (HALF_WIDTH * 2)) * 8))
        );
        const hmIdx = hmRow * 12 + hmCol;

        store.updateStats((st) => {
          const timeline = [...(st.momentumTimeline ?? [])];
          while (timeline.length <= bucketIdx) timeline.push(0);
          timeline[bucketIdx] = Number((timeline[bucketIdx] * 0.72 + sampleVal * 0.28).toFixed(2));
          const hm = st.heatmapGrid && st.heatmapGrid.length === 96 ? [...st.heatmapGrid] : new Array(96).fill(0);
          hm[hmIdx] = (hm[hmIdx] ?? 0) + 1;
          return {
            ...st,
            homePossessionTicks: st.homePossessionTicks + hAdd,
            awayPossessionTicks: st.awayPossessionTicks + aAdd,
            momentumTimeline: timeline,
            heatmapGrid: hm,
          };
        });
      }
      const { offsideLineHome, offsideLineAway } = computeOffsideLines(players);
      const careerP = isPlayerCareer
        ? players.find((p) => p.team === 'home' && p.data.id === playerCareer?.player.id)
        : undefined;

      store.updateSnapshot({
        ballX: curBallPos.x,
        ballY: curBallPos.y,
        ballZ: curBallPos.z,
        controlledPlayerId: controlledObj.id,
        controlledPlayerName: getPlayerName(controlledObj.data, store.useRealNames),
        controlledPlayerNumber: controlledObj.data.number,
        controlledPlayerData: controlledObj.data,
        controlledStamina: controlledObj.stamina,
        controlledRating: Number(controlledObj.matchRating.toFixed(1)),
        controlledTraits: controlledObj.traits,
        powerCharge: chargeStateRef.current.charge,
        powerAction: chargeStateRef.current.action,
        possessionTeam: activeCarrier ? activeCarrier.team : 'none',
        carrierPlayerId: carrierIdRef.current,
        offsideLineHome,
        offsideLineAway,
        players: players.map((p) => ({
          id: p.id,
          team: p.team,
          x: p.x,
          z: p.z,
          number: p.data.number,
          isControlled: !isRefereeMode && p.id === controlledIdRef.current,
          sentOff: p.sentOff,
        })),
        referee: isRefereeMode
          ? (() => {
              const rx = refereeRenderRef.current.x;
              const rz = refereeRenderRef.current.z;
              const dist = Math.hypot(rx - curBallPos.x, rz - curBallPos.z);
              // Check whether any player blocks line-of-sight between referee and ball
              let blocked = false;
              if (dist > 3) {
                for (const pl of players) {
                  if (pl.sentOff) continue;
                  const tProj =
                    ((pl.x - rx) * (curBallPos.x - rx) + (pl.z - rz) * (curBallPos.z - rz)) /
                    (dist * dist);
                  if (tProj > 0.15 && tProj < 0.85) {
                    const px = rx + tProj * (curBallPos.x - rx);
                    const pz = rz + tProj * (curBallPos.z - rz);
                    if (Math.hypot(pl.x - px, pl.z - pz) < 1.15) {
                      blocked = true;
                      break;
                    }
                  }
                }
              }
              return {
                x: rx,
                z: rz,
                rotY: refereeRenderRef.current.rotY,
                distanceToBall: dist,
                sightClear: dist >= 4.5 && dist <= 19 && !blocked,
              };
            })()
          : undefined,
        playerCareerRating: careerP ? Number(careerP.matchRating.toFixed(1)) : undefined,
        lastSkillCallout: skillCalloutRef.current.text,
        addedTimeMinutes: addedTimeMinRef.current > 0 ? addedTimeMinRef.current : undefined,
        controlledForm:
          controlledObj.stamina >= 80 && controlledObj.matchRating >= 7.0
            ? 'peak'
            : controlledObj.stamina >= 62
            ? 'up'
            : controlledObj.stamina >= 38
            ? 'normal'
            : controlledObj.stamina >= 22
            ? 'tired'
            : 'exhausted',
        fourthOfficialBoard: fourthOfficialBoardRef.current.board,
        refereeAppealText: refAppealRef.current.text,
        derbyName: derbyNameRef.current,
        cbEmergencyStrikerName: cbStrikerNameRef.current,
        lastShotTelemetry: lastShotTelemetryRef.current
          ? {
              speedKmh: lastShotTelemetryRef.current.speedKmh,
              xG: lastShotTelemetryRef.current.xG,
              timed: lastShotTelemetryRef.current.timed,
              shooterName: lastShotTelemetryRef.current.shooterName,
              team: lastShotTelemetryRef.current.team,
            }
          : null,
        opponentCarrier:
          activeCarrier && activeCarrier.team !== activeUserTeam
            ? {
                name: getPlayerName(activeCarrier.data, store.useRealNames),
                number: activeCarrier.data.number,
                overall: activeCarrier.data.overall,
                stamina: activeCarrier.stamina,
                playerData: activeCarrier.data,
              }
            : null,
        motmLeader: (() => {
          let best = players[0];
          let bestScore = -1;
          for (const pl of players) {
            if (pl.sentOff) continue;
            const sc = pl.matchRating + pl.goals * 1.15 + pl.assists * 0.65;
            if (sc > bestScore) {
              bestScore = sc;
              best = pl;
            }
          }
          return {
            name: getPlayerName(best.data, store.useRealNames),
            number: best.data.number,
            team: best.team,
            clubId: best.team === 'home' ? homeClub.id : awayClub.id,
            rating: Number(Math.min(10, best.matchRating + best.goals * 0.45).toFixed(1)),
            goals: best.goals,
            assists: best.assists,
            playerData: best.data,
          };
        })(),
        topRatedPlayers: [...players]
          .filter((pl) => !pl.sentOff)
          .sort(
            (a, b) =>
              b.matchRating + b.goals * 1.15 + b.assists * 0.65 - (a.matchRating + a.goals * 1.15 + a.assists * 0.65)
          )
          .slice(0, 3)
          .map((pl) => ({
            name: getPlayerName(pl.data, store.useRealNames),
            number: pl.data.number,
            team: pl.team,
            rating: Number(Math.min(10, pl.matchRating + pl.goals * 0.45).toFixed(1)),
            goals: pl.goals,
            assists: pl.assists,
          })),
        allPlayerRatings: players.map((pl) => ({
          id: pl.id,
          name: getPlayerName(pl.data, store.useRealNames),
          number: pl.data.number,
          position: pl.rolePos,
          team: pl.team,
          rating: Number(Math.min(10, Math.max(4.0, pl.matchRating + pl.goals * 0.45 + pl.assists * 0.25)).toFixed(1)),
          goals: pl.goals,
          assists: pl.assists,
          yellowCards: pl.yellowCards,
          sentOff: pl.sentOff,
          stamina: Math.round(pl.stamina),
          isCaptain: Boolean(pl.isCaptain),
        })),
        giantKillingTeam: giantKillingTeamRef.current,
        injuryCautionText:
          isPlayerCareer && (playerCareer?.comebackCautionMatches ?? 0) > 0 && playerCareer?.injuryPart
            ? playerCareer.injuryPart === 'hamstring'
              ? '햄스트링 복귀전: 스프린트 속도 조심 조절 중'
              : playerCareer.injuryPart === 'ankle'
              ? '발목 염좌 복귀전: 급방향 전환 조심 중'
              : '어깨 탈구 복귀전: 몸싸움 경합 조심 중'
            : null,
        userPitchRoster: players
          .filter((pl) => pl.team === activeUserTeam)
          .map((pl) => ({
            runtimeId: pl.id,
            playerId: pl.data.id,
            slotIndex: pl.slotIndex,
            name: getPlayerName(pl.data, store.useRealNames),
            number: pl.data.number,
            position: pl.rolePos,
            overall: pl.data.overall,
            stamina: Math.round(pl.stamina),
            hasYellow: pl.yellowCards > 0,
            sentOff: pl.sentOff,
            isCaptain: Boolean(pl.isCaptain),
            playerData: pl.data,
          })),
      });
    }
  });

  const homeKit = useMemo(() => {
    const v = matchConfig.homeKitVariant ?? 'home';
    if (v === 'third' && homeClub.thirdKit) return homeClub.thirdKit;
    if (v === 'away') return homeClub.awayKit;
    return homeClub.homeKit;
  }, [homeClub, matchConfig.homeKitVariant]);

  const awayKit = useMemo(() => {
    if (matchConfig.awayKitVariant) {
      if (matchConfig.awayKitVariant === 'third' && awayClub.thirdKit) return awayClub.thirdKit;
      if (matchConfig.awayKitVariant === 'away') return awayClub.awayKit;
      return awayClub.homeKit;
    }
    const c1 = new THREE.Color(homeKit.primary);
    const c2 = new THREE.Color(awayClub.homeKit.primary);
    const dist = Math.hypot(c1.r - c2.r, c1.g - c2.g, c1.b - c2.b);
    return dist < 0.45 ? awayClub.awayKit : awayClub.homeKit;
  }, [homeKit, awayClub, matchConfig.awayKitVariant]);

  return (
    <>
      <MatchCamera focusRef={cameraFocusRef} />

      <SoccerBall
        ballBodyRef={ballBodyRef}
        replayModeRef={replayModeRef}
        replayBallPosRef={replayBallPosRef}
        powerTrailRef={powerTrailRef}
        isWinterBall={matchConfig.weather === 'snow'}
      />

      {/* Glowing 3D Set-Piece Aiming Arrow (visible on user throw-in/corner/freekick/PK) */}
      <group ref={setPieceArrowRef} visible={false}>
        <mesh position={[0, 0, 2.2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 3.6, 8]} />
          <meshStandardMaterial color="#00e5a0" emissive="#00e5a0" emissiveIntensity={1.2} />
        </mesh>
        <mesh position={[0, 0, 4.35]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.35, 0.9, 8]} />
          <meshStandardMaterial color="#facc15" emissive="#eab308" emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* 22 Articulated 3D Humanoid Players (re-keyed by active playerData ID so substitutions update visually!) */}
      {playersRef.current.map((p, idx) => (
        <HumanoidPlayer
          key={`${p.id}-${p.data.id}`}
          kit={p.team === 'home' ? homeKit : awayKit}
          skinTone={p.data.skinTone}
          hairColor={p.data.hairColor}
          heightCm={p.data.heightCm}
          number={p.data.number}
          playerName={getPlayerName(p.data, useRealNames)}
          preferredFoot={p.data.foot}
          isGoalkeeper={p.rolePos === 'GK'}
          stateRef={renderRefs.current[idx]}
        />
      ))}

      {/* On-Pitch 3D Referee Entity (Active in ALL Match Modes + Playable in Referee Mode!) */}
      <HumanoidPlayer
        kit={homeClub.homeKit}
        skinTone="#e8b896"
        hairColor="#111111"
        heightCm={181}
        number={0}
        isReferee
        stateRef={refereeRenderRef}
      />
    </>
  );
};
