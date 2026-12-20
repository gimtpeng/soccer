import * as THREE from 'three';
import { AnimationState } from '../../types/game';
import { stadiumFx } from '../stadiumFx';

/**
 * Analytical 2-Bone Limb Inverse Kinematics & Ball-Contact Sync Solver (Wave 21)
 *
 * Zero-allocation real-time IK for `wbfg_player_hi.glb` (verified bone lengths:
 *   femur/thigh = 0.383m, tibia/shin = 0.394m, hip height = 0.834m):
 *  1) Ball-Contact Foot Sync: aims the striking leg/foot directly toward live ball height & lateral offset
 *     during `kick`, `pass-kick`, `tackle` & `dribble` (ground drive vs half-volley vs airborne volley!).
 *  2) Ground Stance Ankle-Pitch Alignment: keeps planted sole flat against y=0 grass turf during stance & crouch
 *     so boots never stab through the grass or hover awkwardly.
 *  3) Goalkeeper Ball-Height Dive Reach IK: directs stretched gloves & body elevation smoothly toward
 *     incoming shot height (`low bottom corner` vs `top bins`) during `dive-left` / `dive-right` / `dive`.
 */

const THIGH_LEN = 0.383;
const SHIN_LEN = 0.394;
const HIP_BIND_Y = 0.834;
const HIP_R_X = -0.098; // Right hip local X

export interface LegStrikeIKAdjustment {
  dThRx: number;
  dThRy: number;
  dThRz: number;
  dCfRx: number;
  dFtRx: number;
}

export interface GKDiveIKAdjustment {
  dBodyY: number;
  dArmPitch: number;
  dWristPitch: number;
}

/**
 * Analytical 2-Bone Law-of-Cosines Sagittal Leg IK:
 * Given desired foot offset `(dy, dz)` relative to hip in character local space,
 * returns exact `(thighPitchX, kneeFlexX)` honoring strict anatomical knee-backwards constraint!
 */
export function solveSagittalLegIK(
  dyFromHip: number,
  dzFromHip: number
): { thighX: number; kneeX: number } {
  const maxReach = (THIGH_LEN + SHIN_LEN) * 0.985;
  const minReach = Math.abs(THIGH_LEN - SHIN_LEN) + 0.08;
  const dist = THREE.MathUtils.clamp(Math.hypot(dyFromHip, dzFromHip), minReach, maxReach);

  // Interior knee angle via Law of Cosines
  const cosKnee = THREE.MathUtils.clamp(
    (THIGH_LEN * THIGH_LEN + SHIN_LEN * SHIN_LEN - dist * dist) / (2 * THIGH_LEN * SHIN_LEN),
    -1,
    1
  );
  // Knee flexion = PI - interior angle (strictly >= 0.05, bends backward only!)
  const kneeX = THREE.MathUtils.clamp(Math.PI - Math.acos(cosKnee), 0.05, 1.95);

  // Angle from straight down (-Y) toward target (+Z is forward -> negative X rotation)
  const targetAngleFromDown = Math.atan2(dzFromHip, Math.max(0.05, -dyFromHip));
  const cosHipOffset = THREE.MathUtils.clamp(
    (THIGH_LEN * THIGH_LEN + dist * dist - SHIN_LEN * SHIN_LEN) / (2 * THIGH_LEN * dist),
    -1,
    1
  );
  const hipLead = Math.acos(cosHipOffset);
  // Character thigh rx < 0 pitches leg forward (+Z)
  const thighX = THREE.MathUtils.clamp(-(targetAngleFromDown + hipLead), -1.65, 1.05);
  return { thighX, kneeX };
}

/**
 * Computes real-time Ball-Contact Foot IK deltas when striking/passing/tackling/dribbling near the ball!
 * Supports BOTH right-footed and left-footed athletes (`isLeftFooted`)!
 */
export function computeBallContactStrikeIK(
  anim: AnimationState,
  actionTime: number,
  playerX: number,
  playerY: number,
  playerZ: number,
  playerRotY: number,
  scaleY: number,
  isLeftFooted: boolean,
  out: LegStrikeIKAdjustment
): void {
  out.dThRx = 0;
  out.dThRy = 0;
  out.dThRz = 0;
  out.dCfRx = 0;
  out.dFtRx = 0;

  if (anim !== 'kick' && anim !== 'pass-kick' && anim !== 'tackle' && anim !== 'dribble') return;

  // Convert live world ball coordinates into character local space!
  const dx = stadiumFx.ballX - playerX;
  const dz = stadiumFx.ballZ - playerZ;
  const horizDist = Math.hypot(dx, dz);
  if (horizDist > 2.35) return;

  const cosR = Math.cos(playerRotY);
  const sinR = Math.sin(playerRotY);
  const localX = dx * cosR - dz * sinR;
  const localZ = dx * sinR + dz * cosR;
  const localY = THREE.MathUtils.clamp((stadiumFx.ballY - playerY) / Math.max(0.85, scaleY), 0.14, 1.18);

  // Only engage ball-contact sync when ball is in front/side striking arc
  if (localZ < -0.15) return;

  // Compute strike contact phase weight (peaks right at ball impact frame!)
  let contactWeight = 0;
  if (anim === 'kick') {
    const p = THREE.MathUtils.clamp(actionTime / 0.42, 0, 1);
    contactWeight = Math.exp(-Math.pow((p - 0.50) / 0.22, 2));
  } else if (anim === 'pass-kick') {
    const p = THREE.MathUtils.clamp(actionTime / 0.34, 0, 1);
    contactWeight = Math.exp(-Math.pow((p - 0.52) / 0.24, 2));
  } else if (anim === 'tackle') {
    const p = THREE.MathUtils.clamp(actionTime / 0.36, 0, 1);
    contactWeight = Math.sin(p * Math.PI);
  } else if (anim === 'dribble') {
    contactWeight = horizDist < 1.05 ? 0.35 : 0;
  }

  if (contactWeight < 0.04) return;

  // Solve exact 2-bone IK from dominant hip to ball surface!
  const dyFromHip = localY - HIP_BIND_Y;
  const dzFromHip = THREE.MathUtils.clamp(localZ - 0.08, 0.12, 0.72);
  const ik = solveSagittalLegIK(dyFromHip, dzFromHip);

  // Blend gently relative to the baseline swing pose so volley height & lateral reach snap onto the ball!
  const hipX = isLeftFooted ? -HIP_R_X : HIP_R_X;
  const heightBias = THREE.MathUtils.clamp((localY - 0.24) * 1.15, -0.12, 0.78);
  const lateralOffset = THREE.MathUtils.clamp((localX - hipX) * 0.65, -0.32, 0.32);

  out.dThRx = (-heightBias * 0.85 + (ik.thighX + 0.55) * 0.28) * contactWeight;
  out.dThRz = lateralOffset * contactWeight;
  out.dThRy = THREE.MathUtils.clamp(-lateralOffset * 0.45, -0.25, 0.25) * contactWeight;
  out.dCfRx = THREE.MathUtils.clamp((ik.kneeX - 0.35) * 0.38 - heightBias * 0.28, -0.35, 0.45) * contactWeight;
  out.dFtRx = (anim === 'pass-kick' ? -0.06 : 0.22 + heightBias * 0.18) * contactWeight;
}

/**
 * Keeps the stance (planted) foot sole flush against the grass plane (`y = 0`)
 * by compensating ankle pitch (`foot_l/r`) against hip + knee flexion during ground contact!
 */
export function computeStanceAnkleLevel(
  thighX: number,
  calfX: number,
  pelvisX: number,
  isPlantedFactor: number
): number {
  if (isPlantedFactor <= 0.02) return 0;
  // Total tibia pitch from vertical is roughly pelvisX + thighX + calfX; ankle cancels it to stay flat!
  const tibiaPitch = pelvisX + thighX + calfX;
  const flatAnkle = THREE.MathUtils.clamp(-tibiaPitch * 0.72, -0.58, 0.42);
  return flatAnkle * isPlantedFactor;
}

/**
 * Computes exact geometric vertical pelvis drop required so the longer (planted support) leg
 * touches y = 0 flush without hovering above grass or sinking ankles underground!
 */
export function computeExactSupportPelvisY(
  thLx: number,
  cfLx: number,
  thRx: number,
  cfRx: number
): number {
  const fullLen = THIGH_LEN + SHIN_LEN;
  const vertL = THIGH_LEN * Math.cos(thLx) + SHIN_LEN * Math.cos(thLx + cfLx);
  const vertR = THIGH_LEN * Math.cos(thRx) + SHIN_LEN * Math.cos(thRx + cfRx);
  const supportVert = Math.max(vertL, vertR);
  return THREE.MathUtils.clamp(supportVert - fullLen, -0.38, 0.0);
}

/**
 * Goalkeeper Dive Hand-to-Ball Height IK:
 * Aims goalkeeper body height & outstretched gloves directly at the incoming shot elevation!
 */
export function computeGKDiveHandIK(
  anim: AnimationState,
  playerY: number,
  out: GKDiveIKAdjustment
): void {
  out.dBodyY = 0;
  out.dArmPitch = 0;
  out.dWristPitch = 0;

  if (anim !== 'dive' && anim !== 'dive-left' && anim !== 'dive-right') return;

  const ballRelY = THREE.MathUtils.clamp(stadiumFx.ballY - playerY, 0.18, 2.45);
  // Standard mid-dive height is ~1.1m; adjust smoothly for low daisy-cutters vs top-corner rockets!
  const heightNorm = THREE.MathUtils.clamp((ballRelY - 1.1) / 1.15, -0.85, 1.0);
  out.dBodyY = heightNorm * 0.34;
  out.dArmPitch = -heightNorm * 0.26;
  out.dWristPitch = -0.22 - heightNorm * 0.14;
}
