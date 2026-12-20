import { RuntimePlayer, SetPieceType } from '../../types/game';
import {
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  HALF_LENGTH,
  HALF_WIDTH,
  PENALTY_BOX_HALF_W,
  PENALTY_BOX_LENGTH,
} from '../physics/ballPhysics';

export function isInsidePenaltyBox(x: number, z: number, defendingTeam: 'home' | 'away'): boolean {
  if (Math.abs(z) > PENALTY_BOX_HALF_W) return false;
  if (defendingTeam === 'home') {
    return x <= -HALF_LENGTH + PENALTY_BOX_LENGTH && x >= -HALF_LENGTH;
  }
  return x >= HALF_LENGTH - PENALTY_BOX_LENGTH && x <= HALF_LENGTH;
}

export interface OutOfBoundsResult {
  kind: 'in-play' | 'goal' | 'set-piece';
  scoringTeam?: 'home' | 'away';
  setPiece?: SetPieceType;
  restartTeam?: 'home' | 'away';
  spot?: [number, number];
}

/**
 * Evaluates ball position & velocity against goal lines and touchlines.
 * Crucial: Never triggers a false out-of-bounds when a set piece (throw-in, corner, etc.)
 * is entering the pitch from outside the touchline/corner!
 */
export function evaluateBallBounds(
  x: number,
  y: number,
  z: number,
  vx: number,
  vz: number,
  lastTouchTeam: 'home' | 'away',
  inSetPieceGrace = false
): OutOfBoundsResult {
  // 1. Always evaluate GOALS first (even during grace period for direct corners/freekicks!)
  if (x > HALF_LENGTH + 0.16 && Math.abs(z) < GOAL_HALF_WIDTH - 0.1 && y < GOAL_HEIGHT - 0.06) {
    return { kind: 'goal', scoringTeam: 'home' };
  }
  if (x < -HALF_LENGTH - 0.16 && Math.abs(z) < GOAL_HALF_WIDTH - 0.1 && y < GOAL_HEIGHT - 0.06) {
    return { kind: 'goal', scoringTeam: 'away' };
  }

  // 2. Grace window right after taking a throw-in / corner / free kick:
  // Allow the ball to travel smoothly from outside the line back onto the field!
  if (inSetPieceGrace) {
    return { kind: 'in-play' };
  }

  // 3. +X Goal Line (outside goal frame) — only out if NOT actively traveling inward
  if (x > HALF_LENGTH + 0.25 && vx >= -0.35) {
    if (lastTouchTeam === 'away') {
      // Corner spot right at the corner quadrant
      const cornerZ = z >= 0 ? HALF_WIDTH - 0.15 : -HALF_WIDTH + 0.15;
      return {
        kind: 'set-piece',
        setPiece: 'corner',
        restartTeam: 'home',
        spot: [HALF_LENGTH - 0.15, cornerZ],
      };
    } else {
      return {
        kind: 'set-piece',
        setPiece: 'goalkick',
        restartTeam: 'away',
        spot: [HALF_LENGTH - 5.5, 0],
      };
    }
  }

  // 4. -X Goal Line (outside goal frame)
  if (x < -HALF_LENGTH - 0.25 && vx <= 0.35) {
    if (lastTouchTeam === 'home') {
      const cornerZ = z >= 0 ? HALF_WIDTH - 0.15 : -HALF_WIDTH + 0.15;
      return {
        kind: 'set-piece',
        setPiece: 'corner',
        restartTeam: 'away',
        spot: [-HALF_LENGTH + 0.15, cornerZ],
      };
    } else {
      return {
        kind: 'set-piece',
        setPiece: 'goalkick',
        restartTeam: 'home',
        spot: [-HALF_LENGTH + 5.5, 0],
      };
    }
  }

  // 5. Sidelines (Throw-in) — only out if NOT traveling back onto the pitch!
  if (z > HALF_WIDTH + 0.28 && vz >= -0.35) {
    const clampedX = Math.max(-HALF_LENGTH + 2, Math.min(HALF_LENGTH - 2, x));
    return {
      kind: 'set-piece',
      setPiece: 'throwin',
      restartTeam: lastTouchTeam === 'home' ? 'away' : 'home',
      spot: [clampedX, HALF_WIDTH + 0.25], // Realistically placed outside the touchline!
    };
  }
  if (z < -HALF_WIDTH - 0.28 && vz <= 0.35) {
    const clampedX = Math.max(-HALF_LENGTH + 2, Math.min(HALF_LENGTH - 2, x));
    return {
      kind: 'set-piece',
      setPiece: 'throwin',
      restartTeam: lastTouchTeam === 'home' ? 'away' : 'home',
      spot: [clampedX, -HALF_WIDTH - 0.25],
    };
  }

  return { kind: 'in-play' };
}

/**
 * Computes the 2nd-last defender X coordinate for offside line visualization & detection.
 */
export function computeOffsideLines(players: RuntimePlayer[]): {
  offsideLineHome: number;
  offsideLineAway: number;
} {
  const homeXs = players
    .filter((p) => p.team === 'home' && !p.sentOff)
    .map((p) => p.x)
    .sort((a, b) => a - b);

  const awayXs = players
    .filter((p) => p.team === 'away' && !p.sentOff)
    .map((p) => p.x)
    .sort((a, b) => b - a);

  return {
    offsideLineHome: Math.min(0, homeXs[1] ?? -20),
    offsideLineAway: Math.max(0, awayXs[1] ?? 20),
  };
}

/**
 * Checks whether a receiver was in an offside position when a teammate kicked the ball.
 * Note: Throw-ins, goal kicks, and corners are never offside!
 */
export function isPlayerOffside(
  receiver: RuntimePlayer,
  ballXAtKick: number,
  players: RuntimePlayer[]
): boolean {
  const { offsideLineHome, offsideLineAway } = computeOffsideLines(players);
  if (receiver.team === 'home') {
    const refLine = Math.max(0.5, ballXAtKick, offsideLineAway);
    return receiver.x > refLine + 0.9;
  } else {
    const refLine = Math.min(-0.5, ballXAtKick, offsideLineHome);
    return receiver.x < refLine - 0.9;
  }
}
