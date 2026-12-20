import { BallTrailKind, KickActionType, TraitId } from '../../types/game';

export const PITCH_LENGTH = 105;
export const PITCH_WIDTH = 68;
export const HALF_LENGTH = PITCH_LENGTH / 2; // 52.5
export const HALF_WIDTH = PITCH_WIDTH / 2; // 34.0

export const GOAL_WIDTH = 7.32;
export const GOAL_HALF_WIDTH = GOAL_WIDTH / 2; // 3.66
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.4;

export const PENALTY_BOX_LENGTH = 16.5;
export const PENALTY_BOX_WIDTH = 40.32;
export const PENALTY_BOX_HALF_W = PENALTY_BOX_WIDTH / 2; // 20.16
export const PENALTY_SPOT_DIST = 11;

export const BALL_RADIUS = 0.15;

export interface BallSpinState {
  curveY: number;
  dipY: number;
  knuckleWobble?: number;
  wobblePhase?: number;
}

export function computeMagnusForce(
  vx: number,
  _vy: number,
  vz: number,
  spin: BallSpinState
): [number, number, number] {
  const hSpeed = Math.hypot(vx, vz);
  if (hSpeed < 1.5) return [0, 0, 0];

  const BALL_MASS = 0.45;
  const speedScale = Math.min(1.25, hSpeed / 22);

  const perpX = vz / hSpeed;
  const perpZ = -vx / hSpeed;

  // Authentic late-flight knuckleball aerodynamic vortex flutter!
  let wobbleLateral = 0;
  let wobbleVertical = 0;
  if (spin.knuckleWobble && spin.knuckleWobble > 0.05) {
    const ph = spin.wobblePhase ?? 0;
    wobbleLateral = Math.sin(ph * 13.5) * spin.knuckleWobble;
    wobbleVertical = Math.cos(ph * 10.2) * spin.knuckleWobble * 0.65;
  }

  const fx = perpX * (spin.curveY + wobbleLateral) * speedScale * BALL_MASS;
  const fz = perpZ * (spin.curveY + wobbleLateral) * speedScale * BALL_MASS;
  const fy = (-spin.dipY + wobbleVertical) * speedScale * BALL_MASS;
  return [fx, fy, fz];
}

export interface KickSolution {
  vx: number;
  vy: number;
  vz: number;
  spin: BallSpinState;
  trailKind: BallTrailKind;
  triggeredTrait?: TraitId;
}

export function computeKickSolution(params: {
  action: Exclude<KickActionType, 'none'>;
  power: number;
  dirX: number;
  dirZ: number;
  shooterX: number;
  shooterZ: number;
  attackDir: 1 | -1;
  statShoot: number;
  statPass: number;
  traits?: TraitId[];
  targetPos?: { x: number; z: number } | null;
  fromFreeKick?: boolean;
  fromThrowIn?: boolean;
  isSecondHalf?: boolean;
  isAfterThroughPass?: boolean;
  isOneTouch?: boolean;
}): KickSolution {
  const {
    action,
    power,
    dirX,
    dirZ,
    shooterX,
    shooterZ,
    attackDir,
    statShoot,
    statPass,
    traits = [],
    targetPos,
    fromFreeKick = false,
    fromThrowIn = false,
    isSecondHalf = false,
    isAfterThroughPass = false,
    isOneTouch = false,
  } = params;

  const hasTorpedo = traits.includes('torpedo');
  const hasKnuckle = traits.includes('knuckleball');
  const hasLaserShooter = traits.includes('laser-shooter');
  const hasFoxInBox = traits.includes('fox-in-box');
  const hasOneTouchFinish = traits.includes('one-touch-finish');
  const hasAcrobatic = traits.includes('acrobatic');
  const hasPowerHeader = traits.includes('power-header');
  const hasCrossPoacher = traits.includes('cross-poacher');
  const hasDeadBall = traits.includes('dead-ball');
  const hasWhippedPass = traits.includes('whipped-pass');
  const hasTrivela = traits.includes('trivela');
  const hasFinessePlus = traits.includes('finesse-plus');
  const hasChipMaster = traits.includes('chip-master');
  const hasLowDrivenPro = traits.includes('low-driven-pro');
  const hasTikiTaka = traits.includes('tiki-taka');
  const hasLongBallPro = traits.includes('long-ball-pro');
  const hasFlairPass = traits.includes('flair-pass');
  const hasMaestro = traits.includes('maestro');
  const hasClutch = traits.includes('clutch-finisher');
  const hasSuperSub = traits.includes('super-sub');
  const hasLongThrow = traits.includes('long-throw');

  const p = Math.max(0.2, Math.min(1, power));
  let dx = dirX;
  let dz = dirZ;

  if (targetPos) {
    const tx = targetPos.x - shooterX;
    const tz = targetPos.z - shooterZ;
    const len = Math.hypot(tx, tz);
    if (len > 0.1) {
      dx = tx / len;
      dz = tz / len;
    }
  } else {
    const len = Math.hypot(dx, dz);
    if (len > 0.05) {
      dx /= len;
      dz /= len;
    } else {
      dx = attackDir;
      dz = 0;
    }
  }

  const clutchBoost = isSecondHalf && (hasClutch || hasSuperSub) ? 1.15 : 1.0;
  const passFactor = (0.88 + (statPass / 100) * 0.22) * (hasMaestro ? 1.1 : 1.0);
  const shootFactor = (0.9 + (statShoot / 100) * 0.28) * clutchBoost;

  // Long Throw-In trait!
  if (fromThrowIn && hasLongThrow) {
    const speed = 26.5;
    return {
      vx: dx * speed,
      vy: 6.4,
      vz: dz * speed,
      spin: { curveY: 0, dipY: 0 },
      trailKind: 'none',
      triggeredTrait: 'long-throw',
    };
  }

  // ALL PASSES: 100% straight, zero weird curve!
  if (action === 'pass' || action === 'one-two' || action === 'header-pass') {
    const dist = targetPos ? Math.hypot(targetPos.x - shooterX, targetPos.z - shooterZ) : 16;
    const tikiBoost = hasTikiTaka ? 1.18 : 1.0;
    const speed = Math.min(35, Math.max(13.5, (11.2 + dist * 0.6 + p * 6.0) * passFactor * tikiBoost));
    return {
      vx: dx * speed,
      vy: action === 'header-pass' ? 2.4 : 0.18 + Math.min(0.35, dist * 0.01),
      vz: dz * speed,
      spin: { curveY: 0, dipY: 0 },
      trailKind: 'none',
      triggeredTrait: hasTikiTaka ? 'tiki-taka' : hasFlairPass ? 'flair-pass' : undefined,
    };
  }

  if (action === 'through') {
    const dist = targetPos ? Math.hypot(targetPos.x - shooterX, targetPos.z - shooterZ) : 22;
    const speed = Math.min(35, Math.max(15, (12.2 + dist * 0.56 + p * 7.0) * passFactor));
    return {
      vx: dx * speed,
      vy: 0.25 + p * 0.4,
      vz: dz * speed,
      spin: { curveY: 0, dipY: 0 },
      trailKind: 'none',
      triggeredTrait: hasMaestro ? 'maestro' : hasFlairPass ? 'flair-pass' : undefined,
    };
  }

  if (action === 'lob-through') {
    const dist = targetPos ? Math.hypot(targetPos.x - shooterX, targetPos.z - shooterZ) : 26;
    const longBoost = hasLongBallPro ? 1.18 : 1.0;
    const speed = Math.min(31, Math.max(13.5, (10.5 + dist * 0.44 + p * 5.2) * passFactor * longBoost));
    const loft = 7.4 + Math.min(4.6, dist * 0.1 + p * 2.2);
    return {
      vx: dx * speed,
      vy: loft,
      vz: dz * speed,
      spin: { curveY: 0, dipY: 0 },
      trailKind: 'none',
      triggeredTrait: hasLongBallPro ? 'long-ball-pro' : hasMaestro ? 'maestro' : undefined,
    };
  }

  if (action === 'lob') {
    const dist = targetPos ? Math.hypot(targetPos.x - shooterX, targetPos.z - shooterZ) : 22;
    const isWingCross = Math.abs(shooterZ) > 13;
    const whipActive = hasWhippedPass && isWingCross;
    const longBoost = hasLongBallPro && !whipActive ? 1.18 : 1.0;
    const speed = Math.min(
      whipActive ? 31 : 29,
      Math.max(13, (10.5 + dist * (whipActive ? 0.5 : 0.42) + p * 5.8) * passFactor * longBoost)
    );
    const loft = whipActive
      ? 5.2 + Math.min(3.2, dist * 0.08 + p * 1.6)
      : 6.8 + Math.min(4.8, dist * 0.1 + p * 2.6);
    // Natural, clean football cross arc (subtle realistic curl, zero exaggerated boomerang!)
    const inwardZSign = shooterZ >= 0 ? -1 : 1;
    const curveSign = -inwardZSign * attackDir;
    return {
      vx: dx * speed,
      vy: loft,
      vz: dz * speed,
      spin: whipActive ? { curveY: curveSign * 0.55, dipY: 0.45 } : { curveY: 0, dipY: 0 },
      trailKind: whipActive ? 'finesse' : 'none',
      triggeredTrait: whipActive ? 'whipped-pass' : hasLongBallPro ? 'long-ball-pro' : undefined,
    };
  }

  // SHOOTING DIRECTION: Always lock 100% cleanly toward opponent goal regardless of facing/movement direction!
  // Arrow Up/Down (dirZ) selects left/right corner inside the goalposts.
  const goalX = attackDir * HALF_LENGTH;
  const distToGoal = Math.hypot(goalX - shooterX, shooterZ);
  const toGoalX = goalX - shooterX;
  const targetCornerZ =
    Math.abs(dirZ) > 0.1
      ? Math.max(-GOAL_HALF_WIDTH * 0.8, Math.min(GOAL_HALF_WIDTH * 0.8, Math.sign(dirZ) * GOAL_HALF_WIDTH * 0.74))
      : -Math.sign(shooterZ || 1) * GOAL_HALF_WIDTH * 0.32;
  const toGoalZ = targetCornerZ - shooterZ;
  const gLen = Math.hypot(toGoalX, toGoalZ) || 1;
  const fx = toGoalX / gLen;
  const fz = toGoalZ / gLen;

  // 🔫 LASER SHOOTER: Direct shot right after receiving a Through Pass -> crisp fast strike
  if (
    hasLaserShooter &&
    isAfterThroughPass &&
    (action === 'shoot' ||
      action === 'power-shot' ||
      action === 'low-driven' ||
      action === 'volley' ||
      action === 'finesse')
  ) {
    const speed = (54 + p * 18) * shootFactor;
    const distLift = Math.min(2.3, distToGoal * 0.055);
    return {
      vx: fx * speed,
      vy: 1.2 + distLift + p * 1.1,
      vz: fz * speed,
      spin: { curveY: 0, dipY: 4.5 },
      trailKind: 'laser',
      triggeredTrait: 'laser-shooter',
    };
  }

  // 💥 ONE-TOUCH KILLER / 🐆 FOX IN THE BOX passive shooting boosts
  const inPenaltyRange = distToGoal < 18.5 && Math.abs(shooterZ) < 19;
  const boxBoost = hasFoxInBox && inPenaltyRange ? 1.22 : 1.0;
  const oneTouchBoost = hasOneTouchFinish && isOneTouch ? 1.24 : 1.0;
  const effectiveShootFactor = shootFactor * boxBoost * oneTouchBoost;

  // JUMPING HEADER SHOT
  if (action === 'header-shot') {
    const hdrBoost = (hasPowerHeader ? 1.28 : 1.0) * (hasCrossPoacher ? 1.15 : 1.0);
    const speed = (29 + p * 15) * effectiveShootFactor * hdrBoost;
    return {
      vx: fx * speed,
      vy: -0.7 + p * 1.4,
      vz: fz * speed,
      spin: { curveY: 0, dipY: 1.6 },
      trailKind: hasPowerHeader || hasCrossPoacher ? 'power' : 'none',
      triggeredTrait: hasCrossPoacher ? 'cross-poacher' : hasPowerHeader ? 'power-header' : undefined,
    };
  }

  // VOLLEY STRIKE
  if (action === 'volley') {
    const poachBoost = hasCrossPoacher ? 1.24 : 1.0;
    const speed = (36 + p * 17) * effectiveShootFactor * poachBoost;
    return {
      vx: fx * speed,
      vy: 1.5 + p * 2.4,
      vz: fz * speed,
      spin: { curveY: 0, dipY: 2.5 },
      trailKind: 'power',
      triggeredTrait: hasCrossPoacher ? 'cross-poacher' : hasOneTouchFinish && isOneTouch ? 'one-touch-finish' : undefined,
    };
  }

  // ACROBATIC OVERHEAD BICYCLE KICK!
  if (action === 'acrobatic-kick') {
    const acroBoost = hasAcrobatic ? 1.3 : 1.05;
    const speed = (40 + p * 20) * effectiveShootFactor * acroBoost;
    return {
      vx: fx * speed,
      vy: 1.5 + p * 2.2,
      vz: fz * speed,
      spin: { curveY: 0, dipY: 4.8 },
      trailKind: 'acrobatic',
      triggeredTrait: hasAcrobatic ? 'acrobatic' : undefined,
    };
  }

  // FINESSE SHOT (Z + D) — Authentic in-swinging curler: starts slightly outside the far post & curls BACK INTO the goal!
  if (action === 'finesse') {
    const inwardZSign = shooterZ >= 0 ? -1 : 1;
    const useTrivela = hasTrivela && !fromFreeKick && Math.abs(shooterZ) < 10;
    const effectiveZSign = useTrivela ? -inwardZSign : inwardZSign;
    // Correct Magnus sign (`+effectiveZSign * attackDir`) so lateral force `fz = (-vx/hSpd) * curveY`
    // ALWAYS curls INWARD back toward the goalmouth (never outward away from the post)!
    const curveSign = effectiveZSign * attackDir;

    const deadBallBonus = fromFreeKick && hasDeadBall ? 1.18 : fromFreeKick ? 1.08 : 1.0;
    // Smooth, realistic football curl (1.6 ~ 2.4 m/s²)
    const curveAccel =
      (hasFinessePlus || useTrivela ? 2.35 : 1.65) * (0.85 + p * 0.25) * deadBallBonus;

    // Aim slightly outside the far post (+compMeters) so the inward curl bends cleanly inside the post!
    const compMeters = hasFinessePlus || (fromFreeKick && hasDeadBall) ? 0.95 : 0.65;
    const farPostZ = effectiveZSign * (GOAL_HALF_WIDTH * 0.78) + effectiveZSign * compMeters;
    const finToX = goalX - shooterX;
    const finToZ = farPostZ - shooterZ;
    const finLen = Math.hypot(finToX, finToZ) || 1;
    const rx = finToX / finLen;
    const rz = finToZ / finLen;

    const speed =
      (26 + p * 10) *
      effectiveShootFactor *
      (hasFinessePlus ? 1.06 : 1.0) *
      (fromFreeKick && hasDeadBall ? 1.08 : 1.0);
    const wallLift = fromFreeKick ? 2.1 : 0;
    const vy = 2.6 + wallLift + Math.min(2.0, distToGoal * 0.06) + p * 1.6;

    return {
      vx: rx * speed,
      vy,
      vz: rz * speed,
      spin: { curveY: curveSign * curveAccel, dipY: fromFreeKick ? 2.8 : 1.25 },
      trailKind: fromFreeKick && hasDeadBall ? 'acrobatic' : 'finesse',
      triggeredTrait:
        fromFreeKick && hasDeadBall
          ? 'dead-ball'
          : useTrivela
            ? 'trivela'
            : hasFinessePlus
              ? 'finesse-plus'
              : undefined,
    };
  }

  // CHIP SHOT (Q + D) — Enhanced by Chip Master!
  if (action === 'chip-shot') {
    const speed = Math.min(
      hasChipMaster ? 22.5 : 20.5,
      Math.max(11.5, distToGoal * (hasChipMaster ? 0.6 : 0.56) + p * 5.0)
    );
    const vy = (hasChipMaster ? 9.8 : 8.8) + p * 3.8;
    return {
      vx: fx * speed,
      vy,
      vz: fz * speed,
      spin: { curveY: 0, dipY: hasChipMaster ? 2.6 : 1.2 },
      trailKind: hasChipMaster ? 'acrobatic' : 'none',
      triggeredTrait: hasChipMaster ? 'chip-master' : undefined,
    };
  }

  // POWER SHOT (C + D / Shift + D) — Punchy, satisfying heavy strike (~48-68 m/s, balanced vs pro GK!)
  if (action === 'power-shot') {
    const rocketMult = hasTorpedo ? 1.16 : hasKnuckle ? 1.12 : 1.0;
    const speed = (46 + p * 17) * shootFactor * rocketMult;
    const distLift = Math.min(2.6, distToGoal * 0.058);
    const vy = 1.5 + distLift + p * 1.5;
    const dip = hasKnuckle ? 5.8 : hasTorpedo ? 4.8 : 3.6;
    return {
      vx: fx * speed,
      vy,
      vz: fz * speed,
      spin: {
        curveY: 0,
        dipY: dip,
        knuckleWobble: hasKnuckle ? 1.8 : 0.6,
        wobblePhase: Math.random() * 6.28,
      },
      trailKind: hasTorpedo || hasKnuckle ? 'torpedo' : 'power',
      triggeredTrait: hasKnuckle ? 'knuckleball' : hasTorpedo ? 'torpedo' : undefined,
    };
  }

  // LOW DRIVEN SHOT (X + D) — Enhanced by Low Driven Pro!
  if (action === 'low-driven') {
    const ldBoost = hasLowDrivenPro ? 1.22 : hasTorpedo ? 1.1 : 1.0;
    const speed = (33 + p * 13) * shootFactor * ldBoost;
    return {
      vx: fx * speed,
      vy: 0.25 + p * 0.35,
      vz: fz * speed,
      spin: { curveY: 0, dipY: 0 },
      trailKind: hasLowDrivenPro || hasTorpedo ? 'torpedo' : 'power',
      triggeredTrait: hasLowDrivenPro ? 'low-driven-pro' : hasTorpedo && distToGoal >= 19 ? 'torpedo' : undefined,
    };
  }

  // STANDARD SHOT (D) — punchy long-range Torpedo/Knuckleball
  if ((hasTorpedo || hasKnuckle) && distToGoal >= 19 && p >= 0.45) {
    const speed = (44 + p * 15) * shootFactor;
    const vy = 1.8 + Math.min(2.4, distToGoal * 0.062) + p * 1.5;
    return {
      vx: fx * speed,
      vy,
      vz: fz * speed,
      spin: {
        curveY: 0,
        dipY: hasKnuckle ? 12.0 : 9.2,
        knuckleWobble: hasKnuckle ? 4.5 : 1.1,
        wobblePhase: Math.random() * 6.28,
      },
      trailKind: 'torpedo',
      triggeredTrait: hasKnuckle ? 'knuckleball' : 'torpedo',
    };
  }

  const speed = (26 + p * 16) * effectiveShootFactor;
  const vy = 1.9 + p * 4.6;
  return {
    vx: fx * speed,
    vy,
    vz: fz * speed,
    spin: { curveY: 0, dipY: 0.9 },
    trailKind:
      (hasOneTouchFinish && isOneTouch) || (hasFoxInBox && inPenaltyRange) || (isSecondHalf && hasClutch)
        ? 'power'
        : 'none',
    triggeredTrait:
      hasOneTouchFinish && isOneTouch
        ? 'one-touch-finish'
        : hasFoxInBox && inPenaltyRange
          ? 'fox-in-box'
          : isSecondHalf && hasClutch
            ? 'clutch-finisher'
            : undefined,
  };
}
