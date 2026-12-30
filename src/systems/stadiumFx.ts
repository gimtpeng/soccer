export type ManagerReaction = 'idle' | 'direct' | 'celebrate' | 'head-clutch';
export type TurfBurstKind =
  | 'kick'
  | 'power'
  | 'slide'
  | 'rain-splash'
  | 'timed-green'
  | 'goal-pyro'
  | 'post-spark'
  | 'net-dust';

export interface TurfBurstEvent {
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
  kind: TurfBurstKind;
  color?: string;
}

/**
 * Lightweight 60fps real-time FX bridge between MatchEngine / PenaltyShootoutMode
 * and Stadium 3D components (zero React re-renders per frame).
 */
export const stadiumFx = {
  // Goal net billow impulse (0..1) + exact localized impact coordinates (Y, Z) per goal side
  leftNetShake: 0,
  rightNetShake: 0,
  leftNetImpactY: 1.2,
  leftNetImpactZ: 0,
  rightNetImpactY: 1.2,
  rightNetImpactZ: 0,
  // Live 60fps ball & active player world coordinates for GLSL grass bending!
  ballX: 0,
  ballY: 0.22,
  ballZ: 0,
  playerX: 0,
  playerZ: 0,
  // Live Jumbotron & GOAL LED Takeover state
  liveHomeScore: 0,
  liveAwayScore: 0,
  liveMinute: 1,
  goalLedTimer: 0,
  goalLedColor: '#00e5a0',
  goalLedScorer: '',
  // EA FC On-Pitch Diegetic Trainer & Timed Finishing Ring
  trainerVisible: false,
  trainerX: 0,
  trainerZ: 0,
  trainerAimX: 1,
  trainerAimZ: 0,
  trainerCharge: 0,
  trainerHasReceiver: false,
  trainerRecX: 0,
  trainerRecZ: 0,
  timedRingTimer: 0,
  timedRingKind: 'none' as 'none' | 'green' | 'yellow' | 'red',
  timedRingX: 0,
  timedRingZ: 0,
  // FC Dramatic Power Shot Zoom intensity (0..1)
  powerZoom: 0,
  // Pending 3D turf/water particle bursts consumed by PitchFXParticles
  turfBursts: [] as TurfBurstEvent[],
  // Goalpost / crossbar vibration impulse (0..1)
  leftPostShake: 0,
  rightPostShake: 0,

  // Derby atmosphere (flares & extra flags in stands)
  isDerby: false,
  derbyName: '' as string,

  // Crowd emotional temperature
  crowdExcitement: 0.25, // 0..1 (1 = comeback roar!)
  crowdLeaveRatio: 0,    // 0..0.42 (home fans leaving early when trailing badly late)

  // Touchline Managers real-time reactions
  homeManagerAnim: 'direct' as ManagerReaction,
  homeManagerTimer: 0,
  awayManagerAnim: 'direct' as ManagerReaction,
  awayManagerTimer: 0,

  // 3D Vanishing Spray Foam (for attacking free kicks)
  sprayActive: false,
  sprayTimer: 0,
  spraySpotX: 0,
  spraySpotZ: 0,
  sprayWallX: 0,
  sprayWallZ: 0,
  sprayWallAngle: 0,

  // EA FC 27 Live Quick-Tactics (Team Press & Offside Trap)
  teamPressTimer: 0,
  teamPressCooldown: 0,
  offsideTrapTimer: 0,
  offsideTrapCooldown: 0,

  // Pre-match aerial stadium fly-in camera sweep timer (4.2s -> 0)
  introFlyInTimer: 0,

  // 3D Set-Piece Curved Trajectory Preview Arc (18 sampled points)
  setPieceArcVisible: false,
  setPieceArcOriginX: 0,
  setPieceArcOriginZ: 0,
  setPieceArcVelX: 0,
  setPieceArcVelY: 0,
  setPieceArcVelZ: 0,
  setPieceArcSpinY: 0,
  setPieceArcColor: '#00e5a0',

  // Live 3D Tactical Offside Line Laser (shown when FC Trainer ON while attacking!)
  offsideLineVisible: false,
  offsideLineX: 0,
  // Live In-Match Penalty Kick corner aim indicator (-1 left .. +1 right)
  pkAimNorm: 0,
  // Live Goal / Save / VAR Offside Replay Mode & Speed
  replayKind: 'goal' as 'goal' | 'save' | 'offside',
  replaySpeed: 0.36,
  replayCamOverride: 'auto' as 'auto' | 'trajectory' | 'behind-gk' | 'low-turf',
  gamepadConnected: false,

  // 3D Semi-Automated VAR Offside Line Check Replay (Blue defender wall -> Red attacker body sweep!)
  varOffsideActive: false,
  varOffsideProgress: 0, // 0..1
  varOffsideDefX: 0,
  varOffsideDefZ: 0,
  varOffsideAttX: 0,
  varOffsideAttZ: 0,
  varOffsideCm: 0,
  varOffsidePlayerName: '',
};

export function resetStadiumFx(isDerby = false, derbyName = ''): void {
  stadiumFx.leftNetShake = 0;
  stadiumFx.rightNetShake = 0;
  stadiumFx.leftPostShake = 0;
  stadiumFx.rightPostShake = 0;
  stadiumFx.isDerby = isDerby;
  stadiumFx.derbyName = derbyName;
  stadiumFx.replayKind = 'goal';
  stadiumFx.varOffsideActive = false;
  stadiumFx.varOffsideProgress = 0;
  stadiumFx.crowdExcitement = isDerby ? 0.65 : 0.25;
  stadiumFx.crowdLeaveRatio = 0;
  stadiumFx.homeManagerAnim = 'direct';
  stadiumFx.homeManagerTimer = 0;
  stadiumFx.awayManagerAnim = 'direct';
  stadiumFx.awayManagerTimer = 0;
  stadiumFx.sprayActive = false;
  stadiumFx.sprayTimer = 0;
  stadiumFx.liveHomeScore = 0;
  stadiumFx.liveAwayScore = 0;
  stadiumFx.liveMinute = 1;
  stadiumFx.goalLedTimer = 0;
  stadiumFx.goalLedScorer = '';
  stadiumFx.trainerVisible = false;
  stadiumFx.timedRingTimer = 0;
  stadiumFx.powerZoom = 0;
  stadiumFx.turfBursts.length = 0;
  stadiumFx.teamPressTimer = 0;
  stadiumFx.teamPressCooldown = 0;
  stadiumFx.offsideTrapTimer = 0;
  stadiumFx.offsideTrapCooldown = 0;
  stadiumFx.introFlyInTimer = 4.2;
  stadiumFx.setPieceArcVisible = false;
  stadiumFx.offsideLineVisible = false;
  stadiumFx.replaySpeed = 0.36;
  stadiumFx.replayCamOverride = 'auto';
}

export function triggerTurfBurst(
  x: number,
  y: number,
  z: number,
  kind: TurfBurstKind,
  dirX = 0,
  dirZ = 0,
  color?: string
): void {
  if (stadiumFx.turfBursts.length < 28) {
    stadiumFx.turfBursts.push({ x, y, z, dirX, dirZ, kind, color });
  }
}

export function triggerGoalLedTakeover(color: string, scorerName: string): void {
  stadiumFx.goalLedTimer = 6.5;
  stadiumFx.goalLedColor = color;
  stadiumFx.goalLedScorer = scorerName;
}

export function triggerTimedFinishRing(
  x: number,
  z: number,
  kind: 'green' | 'yellow' | 'red'
): void {
  stadiumFx.timedRingX = x;
  stadiumFx.timedRingZ = z;
  stadiumFx.timedRingKind = kind;
  stadiumFx.timedRingTimer = 0.85;
}

export function triggerGoalNetBillow(
  goalSide: -1 | 1,
  intensity = 1,
  impactY = 1.25,
  impactZ = 0
): void {
  if (goalSide === -1) {
    stadiumFx.leftNetShake = Math.min(1.45, intensity);
    stadiumFx.leftNetImpactY = impactY;
    stadiumFx.leftNetImpactZ = impactZ;
  } else {
    stadiumFx.rightNetShake = Math.min(1.45, intensity);
    stadiumFx.rightNetImpactY = impactY;
    stadiumFx.rightNetImpactZ = impactZ;
  }
}

export function triggerPostVibration(goalSide: -1 | 1, intensity = 1): void {
  if (goalSide === -1) stadiumFx.leftPostShake = Math.min(1.4, intensity);
  else stadiumFx.rightPostShake = Math.min(1.4, intensity);
}

export function triggerManagerReaction(team: 'home' | 'away', anim: ManagerReaction, duration = 3.2): void {
  if (team === 'home') {
    stadiumFx.homeManagerAnim = anim;
    stadiumFx.homeManagerTimer = duration;
  } else {
    stadiumFx.awayManagerAnim = anim;
    stadiumFx.awayManagerTimer = duration;
  }
}

export function triggerVanishingSpray(
  spotX: number,
  spotZ: number,
  wallX: number,
  wallZ: number,
  wallAngle: number
): void {
  stadiumFx.sprayActive = true;
  stadiumFx.sprayTimer = 11.5;
  stadiumFx.spraySpotX = spotX;
  stadiumFx.spraySpotZ = spotZ;
  stadiumFx.sprayWallX = wallX;
  stadiumFx.sprayWallZ = wallZ;
  stadiumFx.sprayWallAngle = wallAngle;
}

