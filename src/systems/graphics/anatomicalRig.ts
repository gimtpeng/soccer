import * as THREE from 'three';
import { AnimationState } from '../../types/game';
import {
  computeBallContactStrikeIK,
  computeExactSupportPelvisY,
  computeGKDiveHandIK,
  computeStanceAnkleLevel,
  GKDiveIKAdjustment,
  LegStrikeIKAdjustment,
} from './limbIK';

/**
 * World-Space Anatomical 53-Bone Skeletal Motion Solver for `wbfg_player_hi.glb`
 *
 * Why this exists:
 * - The sculpted MakeHuman mesh + 53-bone skeleton in `wbfg_player_hi.glb` is anatomically detailed,
 *   but its embedded GLB animation clips had frozen left knees, quaternion sign-flips in `shoot`,
 *   twisted A-pose arms, and a standing-upright `slide` clip that never dropped to the turf.
 * - By precomputing each bone's exact inverse world bind quaternion (`invWorldQuat`), every joint
 *   rotation is applied strictly around true character-space anatomical axes (+X pitch, +Y yaw, +Z roll):
 *     * Knees (`calf_l/r`) hinge STRICTLY backward (0 .. +122 deg) — zero hyperextension or twist
 *     * Elbows (`lowerarm_l/r`) hinge STRICTLY forward — zero backward bend
 *     * Shoulders (`upperarm_l/r`) relax cleanly out of the stiff A-pose into pro athlete posture
 *     * Slide tackles drop pelvis to turf, roll hip laterally, extend tackling leg & tuck support leg
 *     * All 30 finger bones curl strictly inward toward each palm and spread naturally!
 */

interface BoneRigEntry {
  bone: THREE.Bone;
  bindLocalQuat: THREE.Quaternion;
  fromQuat: THREE.Quaternion; // Cross-fade source pose snapshot on animation state transitions!
  axisX: THREE.Vector3; // Character +X (Left) -> Pitch: legs(-) fwd / (+) back; spine(+) lean fwd; knee(+) bend back
  axisY: THREE.Vector3; // Character +Y (Up)   -> Yaw: torso twist, head look, hip external rotation
  axisZ: THREE.Vector3; // Character +Z (Fwd)  -> Roll: arm adduct/abduct, hip abduction, side lean
  twistAxis?: THREE.Vector3; // Exact anatomical longitudinal bone axis (humerus / forearm / femur) for pure twist!
}

interface FingerRigEntry {
  bone: THREE.Bone;
  bindLocalQuat: THREE.Quaternion;
  curlAxis: THREE.Vector3;
  splayAxis: THREE.Vector3;
  fingerIdx: number; // 0=thumb, 1=index, 2=middle, 3=ring, 4=pinky
  jointIdx: number;  // 0, 1, 2
  isRight: boolean;
}

export interface RootBodyPose {
  bodyX: number;
  bodyY: number;
  bodyZ: number;
  tiltX: number;
  tiltY: number;
  tiltZ: number;
}

export interface AnatomicalRig {
  bones: Map<string, BoneRigEntry>;
  fingers: FingerRigEntry[];
  stridePhase: number;
  actionTime: number;
  lastAnim: AnimationState;
  transitionTime: number;
  transitionDuration: number;
  fingerCurlL: number;
  fingerCurlR: number;
  currentBody: RootBodyPose;
  fromBody: RootBodyPose;
}

const WORLD_X = new THREE.Vector3(1, 0, 0);
const WORLD_Y = new THREE.Vector3(0, 1, 0);
const WORLD_Z = new THREE.Vector3(0, 0, 1);

// Exact bind-pose anatomical longitudinal axes for pure axial twist (zero lateral bend wobble!)
const TWIST_WORLD_AXES: Record<string, THREE.Vector3> = {
  thigh_twist_l: new THREE.Vector3(0.038, -0.379, 0.033).normalize(),
  thigh_twist_r: new THREE.Vector3(-0.038, -0.379, 0.033).normalize(),
  upperarm_twist_l: new THREE.Vector3(0.148, -0.170, -0.002).normalize(),
  upperarm_twist_r: new THREE.Vector3(-0.148, -0.170, -0.002).normalize(),
  lowerarm_twist_l: new THREE.Vector3(0.120, -0.114, 0.169).normalize(),
  lowerarm_twist_r: new THREE.Vector3(-0.120, -0.114, 0.169).normalize(),
};

// Anatomical knuckle hinge axes verified directly on `wbfg_player_hi.glb` bind pose:
// Left palm faces -X, fingers point (0, -0.56, +0.82) -> cross(fingerDir, palmIn) = (0, -0.82, -0.56)
const CURL_AXIS_L = new THREE.Vector3(0, -0.82, -0.56).normalize();
const CURL_AXIS_R = new THREE.Vector3(0, 0.82, 0.56).normalize();
const THUMB_CURL_L = new THREE.Vector3(0.35, -0.85, 0.38).normalize();
const THUMB_CURL_R = new THREE.Vector3(-0.35, 0.85, -0.38).normalize();
const SPLAY_AXIS_L = new THREE.Vector3(-1, 0, 0);
const SPLAY_AXIS_R = new THREE.Vector3(1, 0, 0);

// Shared scratch objects (zero per-frame GC allocations across 23 athletes!)
const _qx = new THREE.Quaternion();
const _qy = new THREE.Quaternion();
const _qz = new THREE.Quaternion();
const _targetQ = new THREE.Quaternion();
const _tmpWq = new THREE.Quaternion();
const _invWq = new THREE.Quaternion();
const _strikeIK: LegStrikeIKAdjustment = { dThRx: 0, dThRy: 0, dThRz: 0, dCfRx: 0, dFtRx: 0 };
const _gkDiveIK: GKDiveIKAdjustment = { dBodyY: 0, dArmPitch: 0, dWristPitch: 0 };

const CONTROLLED_BONES = new Set([
  'pelvis',
  'hip_corrective_l',
  'hip_corrective_r',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'head',
  'clavicle_l',
  'upperarm_l',
  'upperarm_twist_l',
  'lowerarm_l',
  'lowerarm_twist_l',
  'hand_l',
  'clavicle_r',
  'upperarm_r',
  'upperarm_twist_r',
  'lowerarm_r',
  'lowerarm_twist_r',
  'hand_r',
  'thigh_l',
  'thigh_twist_l',
  'calf_l',
  'foot_l',
  'ball_l',
  'thigh_r',
  'thigh_twist_r',
  'calf_r',
  'foot_r',
  'ball_r',
]);

const FINGER_INDEX: Record<string, number> = {
  thumb: 0,
  index: 1,
  middle: 2,
  ring: 3,
  pinky: 4,
};

export function createAnatomicalRig(clonedScene: THREE.Object3D): AnatomicalRig {
  clonedScene.updateMatrixWorld(true);

  const bones = new Map<string, BoneRigEntry>();
  const fingers: FingerRigEntry[] = [];

  clonedScene.traverse((obj) => {
    if (!(obj instanceof THREE.Bone)) return;
    const name = obj.name;

    if (CONTROLLED_BONES.has(name)) {
      obj.getWorldQuaternion(_tmpWq);
      _invWq.copy(_tmpWq).invert();
      const twWorld = TWIST_WORLD_AXES[name];
      bones.set(name, {
        bone: obj,
        bindLocalQuat: obj.quaternion.clone(),
        fromQuat: obj.quaternion.clone(),
        axisX: WORLD_X.clone().applyQuaternion(_invWq).normalize(),
        axisY: WORLD_Y.clone().applyQuaternion(_invWq).normalize(),
        axisZ: WORLD_Z.clone().applyQuaternion(_invWq).normalize(),
        twistAxis: twWorld ? twWorld.clone().applyQuaternion(_invWq).normalize() : undefined,
      });
      return;
    }

    const fMatch = /^(thumb|index|middle|ring|pinky)_0([123])_([lr])$/.exec(name);
    if (fMatch) {
      const fingerIdx = FINGER_INDEX[fMatch[1]];
      const jointIdx = Number(fMatch[2]) - 1;
      const isRight = fMatch[3] === 'r';
      obj.getWorldQuaternion(_tmpWq);
      _invWq.copy(_tmpWq).invert();

      const worldCurl =
        fingerIdx === 0
          ? isRight
            ? THUMB_CURL_R
            : THUMB_CURL_L
          : isRight
            ? CURL_AXIS_R
            : CURL_AXIS_L;
      const worldSplay = isRight ? SPLAY_AXIS_R : SPLAY_AXIS_L;

      fingers.push({
        bone: obj,
        bindLocalQuat: obj.quaternion.clone(),
        curlAxis: worldCurl.clone().applyQuaternion(_invWq).normalize(),
        splayAxis: worldSplay.clone().applyQuaternion(_invWq).normalize(),
        fingerIdx,
        jointIdx,
        isRight,
      });
    }
  });

  return {
    bones,
    fingers,
    stridePhase: Math.random() * Math.PI * 2,
    actionTime: 0,
    lastAnim: 'idle',
    transitionTime: 1,
    transitionDuration: 0.14,
    fingerCurlL: 0.22,
    fingerCurlR: 0.22,
    currentBody: { bodyX: 0, bodyY: 0, bodyZ: 0, tiltX: 0, tiltY: 0, tiltZ: 0 },
    fromBody: { bodyX: 0, bodyY: 0, bodyZ: 0, tiltX: 0, tiltY: 0, tiltZ: 0 },
  };
}

function setBoneTarget(
  rig: AnatomicalRig,
  name: string,
  rx: number,
  ry: number,
  rz: number,
  slerpAlpha: number,
  crossFadeT: number
): void {
  const entry = rig.bones.get(name);
  if (!entry) return;

  _targetQ.copy(entry.bindLocalQuat);
  if (ry !== 0) {
    _qy.setFromAxisAngle(entry.axisY, ry);
    _targetQ.multiply(_qy);
  }
  if (rx !== 0) {
    _qx.setFromAxisAngle(entry.axisX, rx);
    _targetQ.multiply(_qx);
  }
  if (rz !== 0) {
    _qz.setFromAxisAngle(entry.axisZ, rz);
    _targetQ.multiply(_qz);
  }
  if (crossFadeT < 0.999) {
    entry.bone.quaternion.slerpQuaternions(entry.fromQuat, _targetQ, crossFadeT);
  } else {
    entry.bone.quaternion.slerp(_targetQ, slerpAlpha);
  }
}

function setTwistBoneTarget(
  rig: AnatomicalRig,
  name: string,
  angle: number,
  slerpAlpha: number,
  crossFadeT: number
): void {
  const entry = rig.bones.get(name);
  if (!entry) return;
  _targetQ.copy(entry.bindLocalQuat);
  if (angle !== 0 && entry.twistAxis) {
    _qy.setFromAxisAngle(entry.twistAxis, angle);
    _targetQ.multiply(_qy);
  }
  if (crossFadeT < 0.999) {
    entry.bone.quaternion.slerpQuaternions(entry.fromQuat, _targetQ, crossFadeT);
  } else {
    entry.bone.quaternion.slerp(_targetQ, slerpAlpha);
  }
}

export interface RigUpdateOptions {
  turnVel?: number;
  isGoalkeeper?: boolean;
  callingForBall?: boolean;
  stamina?: number;
  headGazeYaw?: number;
  headGazePitch?: number;
  moveDist?: number;      // Actual world horizontal meters moved this frame (anti-ice-skating!)
  forwardSpeed?: number;  // Signed velocity along character forward axis (+fwd / -backpedal)
  lateralSpeed?: number;  // Signed velocity along character left axis (lateral jockey/shuffle)
  playerX?: number;
  playerY?: number;
  playerZ?: number;
  playerRotY?: number;
  scaleY?: number;
  preferredFoot?: 'R' | 'L';
}

/**
 * Evaluates a single frame of anatomically accurate football biomechanics for all 61 bones
 * with Hermite cross-fade transition blending, velocity-coupled anti-skating locomotion & 2-bone limb IK.
 */
export function updateAnatomicalRig(
  rig: AnatomicalRig,
  anim: AnimationState,
  speed: number,
  elapsedTime: number,
  dt: number,
  opts?: RigUpdateOptions
): RootBodyPose {
  const isFastAction =
    anim === 'slide' ||
    anim === 'kick' ||
    anim === 'pass-kick' ||
    anim === 'tackle' ||
    anim === 'dive-left' ||
    anim === 'dive-right' ||
    anim === 'dive' ||
    anim === 'overhead' ||
    anim === 'header' ||
    anim === 'diving-header' ||
    anim === 'skill-ball-roll' ||
    anim === 'skill-stepover' ||
    anim === 'skill-elastico' ||
    anim === 'skill-roulette' ||
    anim === 'skill-heel-flick' ||
    anim === 'skill-rainbow' ||
    anim === 'skill-fake-shot';

  if (anim !== rig.lastAnim) {
    // Snapshot current pose into `fromQuat` & `fromBody` for butter-smooth Hermite cross-fade!
    rig.bones.forEach((entry) => {
      entry.fromQuat.copy(entry.bone.quaternion);
    });
    rig.fromBody.bodyX = rig.currentBody.bodyX;
    rig.fromBody.bodyY = rig.currentBody.bodyY;
    rig.fromBody.bodyZ = rig.currentBody.bodyZ;
    rig.fromBody.tiltX = rig.currentBody.tiltX;
    // Wrap tiltY into [-PI, PI] so completing a 360° Marseille Roulette never un-spins backward on exit!
    rig.fromBody.tiltY = Math.atan2(
      Math.sin(rig.currentBody.tiltY),
      Math.cos(rig.currentBody.tiltY)
    );
    rig.fromBody.tiltZ = rig.currentBody.tiltZ;
    rig.lastAnim = anim;
    rig.actionTime = 0;
    rig.transitionTime = 0;
    rig.transitionDuration = isFastAction ? 0.075 : 0.165;
  } else {
    rig.actionTime += dt;
    rig.transitionTime = Math.min(rig.transitionDuration, rig.transitionTime + dt);
  }

  const rawCross = rig.transitionDuration > 1e-4 ? rig.transitionTime / rig.transitionDuration : 1;
  // Cubic Hermite smoothstep cross-fade curve (0 -> 1)
  const crossFadeT = rawCross >= 1 ? 1 : rawCross * rawCross * (3 - 2 * rawCross);

  const t = rig.actionTime;
  const boneBlend = Math.min(1, dt * (isFastAction ? 20 : 14));
  const bodyBlend = Math.min(1, dt * (isFastAction ? 17 : 12));

  // Default relaxed athletic football posture (pulls stiff GLB A-pose arms smoothly to sides!)
  let pelvisX = 0;
  let pelvisY = 0;
  let pelvisZ = 0;
  let spine1X = 0.04;
  let spine1Y = 0;
  let spine1Z = 0;
  let spine2X = 0.03;
  let spine2Y = 0;
  let spine3X = 0.02;
  let spine3Y = 0;
  let neckX = -0.05;
  let headX = -0.04;
  let headY = 0;

  // Arms: upperarm_l rz = -0.62 pulls left arm naturally down alongside torso; upperarm_r rz = +0.62 pulls right arm down!
  let uaLx = 0.03;
  let uaLy = 0.08;
  let uaLz = -0.62;
  let laLx = -0.18; // elbow natural athletic bend (strictly <= 0!)
  let uaRx = 0.03;
  let uaRy = -0.08;
  let uaRz = 0.62;
  let laRx = -0.18;

  // Legs: thigh rx < 0 = forward, rx > 0 = back; calf rx >= 0 = knee bends BACKWARD strictly!
  let thLx = -0.12;
  let thLy = 0;
  let thLz = 0.03;
  let cfLx = 0.22;
  let ftLx = -0.08;

  let thRx = -0.12;
  let thRy = 0;
  let thRz = -0.03;
  let cfRx = 0.22;
  let ftRx = -0.08;

  // Root group spatial center-of-mass offset & global body roll/pitch (for weight shift, slides, dives, jumps!)
  let bodyX = 0;
  let bodyY = 0;
  let bodyZ = 0;
  let tiltX = 0;
  let tiltY = 0;
  let tiltZ = 0;

  // ============================================================================
  // LOCOMOTION: IDLE / JOG / SPRINT / SHIELD / SKILL
  // ============================================================================
  if (anim === 'sprint' || anim === 'jog') {
    const isSprint = anim === 'sprint';
    const scaleH = opts?.scaleY ?? 1.0;
    const fwdSpd = opts?.forwardSpeed ?? speed;
    const latSpd = opts?.lateralSpeed ?? 0;
    const isBackpedal = fwdSpd < -0.55 && Math.abs(fwdSpd) >= Math.abs(latSpd) * 0.75;
    const isLateralJockey = Math.abs(latSpd) > Math.abs(fwdSpd) * 0.92 && Math.abs(latSpd) > 0.7;

    // Smooth continuous Walk (0.5..2.5m/s) -> Athletic Jog (2.5..5.5m/s) -> Pro Sprint (5.5+m/s) blend!
    const runBlend = isSprint ? 1.0 : THREE.MathUtils.smoothstep(speed, 1.8, 5.2);

    // Velocity-Coupled Anti-Ice-Skating Stride Phase Integration!
    // Longer, calmer footballer stride length eliminates choppy/bouncy "촐랑촐랑" gait!
    const stepLen =
      (isSprint ? 1.72 : isLateralJockey ? 0.96 : THREE.MathUtils.lerp(1.36, 1.48, runBlend)) * scaleH;
    const frameDist =
      opts?.moveDist !== undefined && opts.moveDist > 0.0004
        ? opts.moveDist
        : Math.max(0.45, speed) * dt;
    const phaseDelta = THREE.MathUtils.clamp((frameDist / stepLen) * Math.PI, 0, 0.82);
    rig.stridePhase = (rig.stridePhase + (isBackpedal ? -phaseDelta : phaseDelta) + Math.PI * 2) % (Math.PI * 2);

    const ph = rig.stridePhase;
    const sL = Math.sin(ph);
    const sR = Math.sin(ph + Math.PI);
    const cL = Math.cos(ph);
    const cR = Math.cos(ph + Math.PI);

    const fatigueFactor = opts?.stamina !== undefined && opts.stamina < 38 ? 0.84 : 1.0;
    const ampLeg =
      (isSprint ? 0.88 : isLateralJockey ? 0.3 : THREE.MathUtils.lerp(0.32, 0.56, runBlend)) * fatigueFactor;
    const kneeDrive =
      (isSprint ? 1.38 : THREE.MathUtils.lerp(0.38, 0.88, runBlend)) * fatigueFactor;
    const armAmp =
      (isSprint ? 0.84 : THREE.MathUtils.lerp(0.18, 0.44, runBlend)) * fatigueFactor;

    // Asymmetric human stride: stronger forward hip drive than rear extension!
    thLx = (sL > 0 ? -sL * ampLeg * 1.1 : -sL * ampLeg * 0.78) * fatigueFactor;
    thRx = (sR > 0 ? -sR * ampLeg * 1.1 : -sR * ampLeg * 0.78) * fatigueFactor;
    thLz = isLateralJockey ? 0.16 + Math.max(0, sL) * 0.2 : 0.02;
    thRz = isLateralJockey ? -0.16 - Math.max(0, sR) * 0.2 : -0.02;

    // Knee flexion: relaxed low knee swing while walking, crisp athletic drive when sprinting!
    const swingBendL = Math.max(0, -cL) * kneeDrive + Math.max(0, -sL) * (0.16 + runBlend * 0.18);
    const swingBendR = Math.max(0, -cR) * kneeDrive + Math.max(0, -sR) * (0.16 + runBlend * 0.18);
    cfLx = THREE.MathUtils.clamp((isLateralJockey ? 0.38 : 0.1) + swingBendL, 0.08, 1.78);
    cfRx = THREE.MathUtils.clamp((isLateralJockey ? 0.38 : 0.1) + swingBendR, 0.08, 1.78);

    // Ground-locked Ankle Pitch Alignment: flat sole during stance (`cL > 0.2`), plantarflex push-off (`sL < 0`)!
    const stanceL = THREE.MathUtils.smoothstep(cL, 0.15, 0.75);
    const stanceR = THREE.MathUtils.smoothstep(cR, 0.15, 0.75);
    const swingAnkleL = sL < 0 ? 0.3 * -sL : -0.14 * sL;
    const swingAnkleR = sR < 0 ? 0.3 * -sR : -0.14 * sR;
    ftLx = THREE.MathUtils.lerp(swingAnkleL, computeStanceAnkleLevel(thLx, cfLx, 0, 1), stanceL * 0.85);
    ftRx = THREE.MathUtils.lerp(swingAnkleR, computeStanceAnkleLevel(thRx, cfRx, 0, 1), stanceR * 0.85);

    // Authentic Pro Footballer Arms: relaxed by sides when walking, athletic compact cross-body drive when running!
    uaLx = sR * armAmp + (isSprint ? 0.12 : THREE.MathUtils.lerp(0.02, 0.06, runBlend));
    uaRx = sL * armAmp + (isSprint ? 0.12 : THREE.MathUtils.lerp(0.02, 0.06, runBlend));
    uaLy = THREE.MathUtils.lerp(0.08, 0.18, runBlend) + Math.max(0, -sR) * 0.14 * runBlend;
    uaRy = -THREE.MathUtils.lerp(0.08, 0.18, runBlend) - Math.max(0, -sL) * 0.14 * runBlend;
    uaLz = isLateralJockey ? -0.28 : isSprint ? -0.52 : THREE.MathUtils.lerp(-0.63, -0.56, runBlend);
    uaRz = isLateralJockey ? 0.28 : isSprint ? 0.52 : THREE.MathUtils.lerp(0.63, 0.56, runBlend);
    const baseElbow = isSprint ? -0.96 : THREE.MathUtils.lerp(-0.22, -0.54, runBlend);
    laLx = baseElbow - Math.max(0, -sR) * (isSprint ? 0.28 : 0.14 * runBlend);
    laRx = baseElbow - Math.max(0, -sL) * (isSprint ? 0.28 : 0.14 * runBlend);

    // Grounded Pelvis Bounce + Subtle Natural Hip/Torso Counter-Rotation!
    const bounce = Math.abs(Math.cos(ph));
    const bounceAmp = isSprint ? 0.044 : isLateralJockey ? 0.014 : THREE.MathUtils.lerp(0.01, 0.026, runBlend);
    bodyX = -sL * (isSprint ? 0.022 : THREE.MathUtils.lerp(0.012, 0.018, runBlend));
    bodyY = (isLateralJockey ? -0.09 : -0.025) + bounce * bounceAmp;
    pelvisX = isSprint ? 0.075 : isBackpedal ? -0.03 : THREE.MathUtils.lerp(0.02, 0.045, runBlend);
    pelvisY = sL * (isSprint ? 0.15 : THREE.MathUtils.lerp(0.055, 0.09, runBlend));
    pelvisZ =
      sL * (isSprint ? 0.045 : THREE.MathUtils.lerp(0.016, 0.028, runBlend)) +
      (isLateralJockey ? THREE.MathUtils.clamp(latSpd * 0.025, -0.1, 0.1) : 0);
    const lean = isBackpedal ? 0.02 : isSprint ? 0.2 : isLateralJockey ? 0.15 : THREE.MathUtils.lerp(0.04, 0.1, runBlend);
    spine1X = lean * 0.45;
    spine2X = lean * 0.35;
    spine3X = lean * 0.2;
    // Spine counter-twists opposite to pelvis & flows in a subtle lateral S-wave!
    spine1Y = -pelvisY * 0.55;
    spine2Y = -pelvisY * 0.6;
    spine3Y = -pelvisY * 0.55;
    spine1Z = -pelvisZ * 0.55;
    // Keep head level & looking ahead downfield!
    neckX = -lean * 0.55;
    headX = -lean * 0.45;
    headY = -spine3Y * 0.4;

    // HyperMotion Turn Banking & Sharp-Cut Rotational Anticipation:
    // Pelvis rotates into the new heading ahead of shoulders while dropping center-of-mass!
    const tv = opts?.turnVel ?? 0;
    const spdScale = Math.min(1, speed / 5);
    const bank = THREE.MathUtils.clamp(-tv * 0.058 * spdScale, -0.26, 0.26);
    tiltZ = bank;
    spine1Z = bank * 0.45;
    const cutIntensity = THREE.MathUtils.clamp((Math.abs(tv) - 1.5) / 3.5, 0, 1) * spdScale;
    if (cutIntensity > 0.02) {
      const cutSign = Math.sign(tv);
      pelvisY += cutSign * 0.24 * cutIntensity;
      spine2Y -= cutSign * 0.16 * cutIntensity;
      bodyY -= 0.048 * cutIntensity;
      bodyX += cutSign * 0.035 * cutIntensity;
      // Outside balance arm opens naturally on sharp cut!
      if (cutSign > 0) uaRz = Math.min(0.18, uaRz - 0.28 * cutIntensity);
      else uaLz = Math.max(-0.18, uaLz + 0.28 * cutIntensity);
    }

    // Off-ball Through-Pass Call Gesture: point arm forward into attacking space!
    if (opts?.callingForBall) {
      uaRx = -1.48;
      uaRz = 0.28;
      laRx = -0.18;
    }
  } else if (anim === 'dribble') {
    // EA FC Agile Controlled Dribble: distance-coupled smooth footwork & natural footballer balance arms!
    const scaleH = opts?.scaleY ?? 1.0;
    const dStepLen = 1.18 * scaleH;
    const dDist =
      opts?.moveDist !== undefined && opts.moveDist > 0.0004
        ? opts.moveDist
        : Math.max(0.5, speed) * dt;
    rig.stridePhase = (rig.stridePhase + THREE.MathUtils.clamp((dDist / dStepLen) * Math.PI, 0, 0.85)) % (Math.PI * 2);
    const ph = rig.stridePhase;
    const sL = Math.sin(ph);
    const sR = Math.sin(ph + Math.PI);
    const dSpdBlend = THREE.MathUtils.smoothstep(speed, 1.2, 5.4);
    bodyX = -sL * 0.018;
    bodyY = -0.075 + Math.abs(Math.cos(ph)) * (0.012 + dSpdBlend * 0.012);
    pelvisX = 0.075;
    pelvisY = sL * (0.09 + dSpdBlend * 0.06);
    pelvisZ = sL * 0.024;
    spine1X = 0.12;
    spine2X = 0.08;
    neckX = -0.07;
    headX = 0.1; // Eyes locked onto ball & defenders ahead!
    const dLegAmp = THREE.MathUtils.lerp(0.24, 0.36, dSpdBlend);
    thLx = -0.22 - sL * dLegAmp;
    thLy = Math.max(0, sL) * 0.18;
    thLz = 0.06;
    cfLx = THREE.MathUtils.clamp(0.32 + Math.max(0, -sL) * (0.38 + dSpdBlend * 0.24), 0.2, 1.15);
    ftLx = -0.05 + sL * 0.16;
    thRx = -0.22 - sR * dLegAmp;
    thRy = -Math.max(0, sR) * 0.18;
    thRz = -0.06;
    cfRx = THREE.MathUtils.clamp(0.32 + Math.max(0, -sR) * (0.38 + dSpdBlend * 0.24), 0.2, 1.15);
    ftRx = -0.05 + sR * 0.16;
    const dArmAmp = THREE.MathUtils.lerp(0.2, 0.38, dSpdBlend);
    uaLx = sR * dArmAmp - 0.06;
    uaLy = 0.12;
    uaLz = -0.44; // Natural footballer dribble balance arms!
    laLx = THREE.MathUtils.lerp(-0.34, -0.58, dSpdBlend);
    uaRx = sL * dArmAmp - 0.06;
    uaRy = -0.12;
    uaRz = 0.44;
    laRx = THREE.MathUtils.lerp(-0.34, -0.58, dSpdBlend);
    const tv = opts?.turnVel ?? 0;
    tiltZ = THREE.MathUtils.clamp(-tv * 0.052, -0.22, 0.22);
    spine1Z = tiltZ * 0.45;
  } else if (anim === 'shield') {
    // Low physical ball-shielding stance (wide planted base, arms out fending defender!)
    const sway = Math.sin(elapsedTime * 3.8) * 0.08;
    bodyY = -0.14;
    pelvisY = -0.25 + sway;
    spine1X = 0.24;
    spine2X = 0.18;
    spine3Y = 0.22;
    neckX = -0.2;
    headX = -0.15;
    thLx = -0.42;
    thLz = 0.22;
    cfLx = 0.78;
    ftLx = -0.25;
    thRx = -0.34;
    thRz = -0.22;
    cfRx = 0.72;
    ftRx = -0.22;
    uaLx = -0.28;
    uaLz = -0.05; // arm extended laterally to shield ball!
    laLx = -0.45;
    uaRx = -0.2;
    uaRz = 0.08;
    laRx = -0.5;
  } else if (anim === 'skill-ball-roll') {
    // REAL BALL ROLL: Lift sole onto ball -> sweep laterally across front of body -> side-step into lane!
    const p = THREE.MathUtils.clamp(t / 0.46, 0, 1);
    const sweep = THREE.MathUtils.smoothstep(p, 0.16, 0.82);
    const lift = Math.sin(THREE.MathUtils.clamp(p / 0.86, 0, 1) * Math.PI);
    bodyY = -0.14 + lift * 0.05;
    bodyX = THREE.MathUtils.lerp(-0.08, 0.18, sweep);
    tiltZ = THREE.MathUtils.lerp(0.12, -0.22, sweep);
    pelvisY = THREE.MathUtils.lerp(-0.22, 0.28, sweep);
    spine1X = 0.22;
    spine2X = 0.12;
    spine1Z = THREE.MathUtils.lerp(-0.14, 0.16, sweep);
    // Support left leg planted bent while shifting laterally
    thLx = -0.34;
    thLz = 0.16 + sweep * 0.16;
    cfLx = 0.62;
    ftLx = -0.12;
    // Right sole sweeps laterally across the top of the ball!
    thRx = -0.54 * lift - 0.18;
    thRz = THREE.MathUtils.lerp(-0.34, 0.42, sweep);
    thRy = THREE.MathUtils.lerp(0.15, -0.35, sweep);
    cfRx = 0.68 - sweep * 0.22;
    ftRx = 0.34 * lift; // Sole angled cleanly over ball!
    uaLx = -0.22;
    uaLz = -0.22;
    laLx = -0.58;
    uaRx = -0.15;
    uaRz = 0.26;
    laRx = -0.52;
  } else if (anim === 'skill-stepover') {
    // REAL DOUBLE STEPOVER SCISSOR: Right leg orbits ball -> Left leg orbits ball -> explosive outside cut!
    const p = THREE.MathUtils.clamp(t / 0.58, 0, 1);
    bodyY = -0.16;
    spine1X = 0.26;
    spine2X = 0.16;
    if (p < 0.33) {
      // Orbit 1: Right leg whips circularly OVER the ball (inside -> high front -> wide outside!)
      const a = (p / 0.33) * Math.PI;
      const s = Math.sin(a);
      const c = Math.cos(a);
      tiltZ = 0.24 * s;
      spine1Z = 0.22 * s;
      pelvisY = -0.28 * s;
      thRx = -0.42 - s * 0.58;
      thRz = -0.14 + c * 0.42; // sweeps inside (+0.28) -> outside (-0.56)!
      cfRx = 0.55 + s * 0.62;
      ftRx = 0.22;
      thLx = -0.32;
      thLz = 0.14;
      cfLx = 0.58;
      uaLx = -0.38 * s;
      uaLz = -0.14;
      laLx = -0.72;
      uaRx = 0.22 * s;
      uaRz = 0.22;
      laRx = -0.62;
    } else if (p < 0.66) {
      // Orbit 2: Left leg immediately counters with opposite circular scissor OVER the ball!
      const a = ((p - 0.33) / 0.33) * Math.PI;
      const s = Math.sin(a);
      const c = Math.cos(a);
      tiltZ = -0.24 * s;
      spine1Z = -0.22 * s;
      pelvisY = 0.28 * s;
      thLx = -0.42 - s * 0.58;
      thLz = 0.14 - c * 0.42; // sweeps inside (-0.28) -> outside (+0.56)!
      cfLx = 0.55 + s * 0.62;
      ftLx = 0.22;
      thRx = -0.32;
      thRz = -0.14;
      cfRx = 0.58;
      uaRx = -0.38 * s;
      uaRz = 0.14;
      laRx = -0.72;
      uaLx = 0.22 * s;
      uaLz = -0.22;
      laLx = -0.62;
    } else {
      // Exit burst: outside of right boot pushes ball diagonally & explodes forward!
      const k = (p - 0.66) / 0.34;
      tiltZ = -0.18 * (1 - k);
      spine1X = 0.34;
      pelvisY = 0.25 * (1 - k);
      thRx = THREE.MathUtils.lerp(-0.72, 0.32, k);
      thRz = THREE.MathUtils.lerp(-0.36, -0.05, k);
      cfRx = THREE.MathUtils.lerp(0.28, 0.72, k);
      thLx = THREE.MathUtils.lerp(0.22, -0.76, k);
      cfLx = THREE.MathUtils.lerp(0.65, 0.22, k);
      uaLx = -0.42;
      uaLz = -0.35;
      laLx = -0.82;
      uaRx = 0.35;
      uaRz = 0.35;
      laRx = -0.82;
    }
  } else if (anim === 'skill-elastico') {
    // REAL ELASTICO (FLIP-FLAP): Whip outside boot sharply OUTWARD -> split-second inside-boot snap INWARD!
    const p = THREE.MathUtils.clamp(t / 0.48, 0, 1);
    bodyY = -0.16;
    spine1X = 0.26;
    spine2X = 0.14;
    if (p < 0.46) {
      // Touch 1: Sell outward fake — outside of right boot whips far outward!
      const k = THREE.MathUtils.smoothstep(p, 0.0, 0.44);
      bodyX = -0.14 * k;
      tiltZ = 0.28 * k;
      spine1Z = 0.24 * k;
      pelvisY = -0.34 * k;
      thLx = -0.34;
      thLz = 0.18;
      cfLx = 0.64;
      thRx = -0.44 - k * 0.36;
      thRz = -0.06 - k * 0.52; // whips far outside!
      thRy = 0.45 * k;         // outside of boot pushes ball outward
      cfRx = 0.52 - k * 0.18;
      ftRx = 0.24;
      uaLx = -0.32;
      uaLz = -0.12;
      laLx = -0.68;
      uaRx = 0.24;
      uaRz = 0.18;
      laRx = -0.62;
    } else {
      // Touch 2: Violent inward ankle snap — inside of same right boot whips ball back across!
      const k = THREE.MathUtils.smoothstep(p, 0.46, 0.88);
      bodyX = THREE.MathUtils.lerp(-0.14, 0.22, k);
      tiltZ = THREE.MathUtils.lerp(0.28, -0.3, k);
      spine1Z = THREE.MathUtils.lerp(0.24, -0.22, k);
      pelvisY = THREE.MathUtils.lerp(-0.34, 0.46, k);
      thLx = THREE.MathUtils.lerp(-0.34, 0.18, k);
      thLz = 0.14;
      cfLx = 0.58;
      thRx = THREE.MathUtils.lerp(-0.8, -0.42, k);
      thRz = THREE.MathUtils.lerp(-0.58, 0.46, k);  // whips violently inward!
      thRy = THREE.MathUtils.lerp(0.45, -0.64, k);  // instep snaps inside!
      cfRx = THREE.MathUtils.lerp(0.34, 0.58, k);
      ftRx = -0.16;
      uaLx = 0.26 * k;
      uaLz = -0.24;
      laLx = -0.75;
      uaRx = -0.45 * k;
      uaRz = 0.18;
      laRx = -0.75;
    }
  } else if (anim === 'skill-roulette') {
    // REAL MARSEILLE TURN (360° PIROUETTE): Full 2*PI body spin + right sole pull -> left sole drag around!
    const p = THREE.MathUtils.clamp(t / 0.64, 0, 1);
    const spin = THREE.MathUtils.smoothstep(p, 0.04, 0.92);
    tiltY = spin * Math.PI * 2; // Genuine full 360-degree Zidane roulette spin!
    bodyY = -0.12 + Math.sin(p * Math.PI) * 0.06;
    spine1X = 0.24;
    spine2X = 0.12;
    tiltZ = Math.sin(p * Math.PI * 2) * 0.14;
    if (p < 0.46) {
      // First 180°: Right sole steps on ball and pulls it under pivot
      const k = p / 0.46;
      thRx = -0.58 * Math.sin(k * Math.PI) - 0.18;
      thRz = -0.16;
      cfRx = 0.72;
      ftRx = 0.36;
      thLx = -0.18;
      cfLx = 0.38;
    } else {
      // Second 180°: Switch feet mid-spin — Left sole drags ball cleanly out the exit!
      const k = (p - 0.46) / 0.54;
      thLx = -0.62 * Math.sin(k * Math.PI) - 0.2;
      thLz = 0.22;
      cfLx = 0.66;
      ftLx = 0.34;
      thRx = -0.22;
      cfRx = 0.42;
    }
    // Wide graceful balance arms during the 360° turn
    uaLx = -0.22;
    uaLz = -0.16;
    laLx = -0.55;
    uaRx = -0.22;
    uaRz = 0.16;
    laRx = -0.55;
  } else if (anim === 'skill-heel-flick') {
    // REAL HEEL-TO-HEEL FLICK: Front heel taps ball back -> trailing foot explosively knocks it ahead!
    const p = THREE.MathUtils.clamp(t / 0.48, 0, 1);
    if (p < 0.36) {
      // Contact 1: Quick hop + right front heel kicks backward into trailing foot
      const k = Math.sin((p / 0.36) * Math.PI);
      bodyY = -0.06 + k * 0.15;
      spine1X = 0.22;
      thRx = THREE.MathUtils.lerp(-0.32, 0.56, k);
      cfRx = 0.45 + k * 0.85;
      ftRx = -0.22;
      thLx = -0.28;
      cfLx = 0.46;
      uaLx = -0.35 * k;
      uaLz = -0.28;
      laLx = -0.7;
      uaRx = 0.35 * k;
      uaRz = 0.28;
      laRx = -0.7;
    } else {
      // Contact 2: Left leg whips explosively forward knocking the ball 1.7m ahead -> sprint burst!
      const k = (p - 0.36) / 0.64;
      const kickPulse = Math.sin(Math.min(1, k * 1.45) * Math.PI);
      bodyY = -0.1 + kickPulse * 0.08;
      spine1X = 0.36;
      spine2X = 0.22;
      pelvisY = 0.26 * kickPulse;
      thLx = THREE.MathUtils.lerp(0.24, -0.96, kickPulse);
      cfLx = THREE.MathUtils.lerp(0.62, 0.16, kickPulse);
      ftLx = 0.42 * kickPulse;
      thRx = THREE.MathUtils.lerp(-0.22, 0.48, k);
      cfRx = 0.55;
      uaLx = 0.45 * kickPulse;
      uaLz = -0.34;
      laLx = -0.82;
      uaRx = -0.55 * kickPulse;
      uaRz = 0.34;
      laRx = -0.82;
    }
  } else if (anim === 'skill-rainbow') {
    // REAL RAINBOW FLICK: Crouch & clamp ball between heels -> explosive upward back-heel flick -> sprint looking up!
    const p = THREE.MathUtils.clamp(t / 0.72, 0, 1);
    if (p < 0.28) {
      // Stage 1: Pinch ball tightly behind left heel & right instep
      const k = THREE.MathUtils.smoothstep(p, 0, 0.28);
      bodyY = -0.18 * k;
      spine1X = 0.38 * k;
      spine2X = 0.22 * k;
      thLx = -0.36 * k;
      cfLx = 0.72 * k + 0.15;
      thRx = 0.26 * k;
      cfRx = 1.15 * k + 0.2;
      ftRx = 0.32;
      uaLx = -0.35 * k;
      uaLz = -0.18;
      laLx = -0.55;
      uaRx = -0.35 * k;
      uaRz = 0.18;
      laRx = -0.55;
    } else if (p < 0.58) {
      // Stage 2: Explosive jump + high heel flick launching ball over own head!
      const k = Math.sin(((p - 0.28) / 0.30) * Math.PI);
      bodyY = -0.06 + k * 0.26;
      spine1X = 0.42;
      spine2X = 0.26;
      neckX = -0.25;
      // Right heel whips sharply HIGH behind glutes to launch rainbow arc!
      thRx = 0.68 * k + 0.18;
      cfRx = 1.88 * k + 0.35;
      ftRx = 0.45;
      // Left leg drives off turf
      thLx = -0.45 * k - 0.15;
      cfLx = 0.42;
      uaLx = -0.55 * k;
      uaLz = -0.08;
      laLx = -0.45;
      uaRx = -0.55 * k;
      uaRz = 0.08;
      laRx = -0.45;
    } else {
      // Stage 3: Sprint underneath the rainbow arc looking UP toward the dropping ball!
      const k = (p - 0.58) / 0.42;
      const stride = Math.sin(k * Math.PI * 2.2);
      bodyY = -0.08 + Math.abs(stride) * 0.05;
      spine1X = 0.22;
      neckX = -0.42; // Head tilted UP tracking the rainbow ball overhead!
      headX = -0.36;
      thLx = -0.52 + stride * 0.55;
      cfLx = 0.55 + Math.max(0, -stride) * 0.5;
      thRx = -0.52 - stride * 0.55;
      cfRx = 0.55 + Math.max(0, stride) * 0.5;
      uaLx = -0.35 - stride * 0.45;
      uaLz = -0.38;
      laLx = -0.85;
      uaRx = -0.35 + stride * 0.45;
      uaRz = 0.38;
      laRx = -0.85;
    }
  } else if (anim === 'skill-fake-shot') {
    // REAL FAKE SHOT CHOP: Full convincing power-shot backswing -> sudden abort & sharp 90° inside-boot chop!
    const p = THREE.MathUtils.clamp(t / 0.5, 0, 1);
    if (p < 0.42) {
      // Phase 1: Indistinguishable full power-shot wind-up!
      const k = THREE.MathUtils.smoothstep(p, 0, 0.4);
      bodyX = 0.05 * k;
      bodyY = -0.08 * k;
      pelvisY = -0.34 * k;
      pelvisZ = 0.14 * k;
      spine1X = 0.08;
      spine2Y = 0.4 * k;
      thLx = -0.26;
      cfLx = 0.48;
      thRx = 0.94 * k; // Cocked ALL the way back like a real thunderbolt shot!
      cfRx = 0.22 + 1.46 * k;
      ftRx = 0.28;
      uaLx = -0.48 * k;
      uaLz = 0.08;
      laLx = -0.52;
      uaRx = 0.38 * k;
      uaRz = 0.26;
      laRx = -0.68;
    } else {
      // Phase 2: Sudden abort! Plant & sharply CHOP the ball 90° sideways with inside of boot!
      const k = THREE.MathUtils.smoothstep(p, 0.42, 0.85);
      bodyY = -0.18;
      bodyX = 0.18 * k;
      tiltZ = -0.28 * k;
      pelvisY = THREE.MathUtils.lerp(-0.34, 0.44, k);
      spine1X = 0.28;
      spine2Y = THREE.MathUtils.lerp(0.4, -0.32, k);
      thLx = -0.34;
      cfLx = 0.62;
      thRx = THREE.MathUtils.lerp(0.94, -0.32, k);
      thRz = 0.48 * k;   // Chops sharply across front/behind standing foot!
      thRy = -0.68 * k;  // Inside of boot squarely chops ball 90°!
      cfRx = THREE.MathUtils.lerp(1.68, 0.56, k);
      ftRx = -0.18;
      uaLx = 0.25 * k;
      uaLz = -0.24;
      laLx = -0.72;
      uaRx = -0.38 * k;
      uaRz = 0.22;
      laRx = -0.72;
    }
  } else if (anim === 'skill') {
    // Agile FC Online Stepover / Elastico feint: rapid low knee feints & hip drop (NO rigid statue spin!)
    const p = t * 18.0;
    const s = Math.sin(p);
    bodyY = -0.12 + Math.abs(s) * 0.05;
    pelvisY = s * 0.42;
    pelvisZ = s * 0.14;
    spine1X = 0.18;
    spine2X = 0.14;
    spine1Z = -s * 0.16;
    spine2Y = -s * 0.35;
    thLx = -0.45 + s * 0.45;
    thLz = 0.16 + Math.max(0, s) * 0.22;
    cfLx = 0.65 + Math.max(0, s) * 0.55;
    thRx = -0.45 - s * 0.45;
    thRz = -0.16 - Math.max(0, -s) * 0.22;
    cfRx = 0.65 + Math.max(0, -s) * 0.55;
    uaLx = -0.15 - s * 0.35;
    uaLz = -0.12;
    laLx = -0.75;
    uaRx = -0.15 + s * 0.35;
    uaRz = 0.12;
    laRx = -0.75;

    // ============================================================================
    // TRUE PRO 3D SLIDE TACKLE (Drops smoothly onto grass, legs sweep forward!)
    // ============================================================================
  } else if (anim === 'slide') {
    // Smooth entry (0..0.11s) -> full turf glide (0.11..0.48s) -> agile recovery rise (0.48..0.64s)
    const entry = THREE.MathUtils.smoothstep(t, 0.0, 0.11);
    const recover = 1.0 - THREE.MathUtils.smoothstep(t, 0.48, 0.66);
    const slideAmt = entry * (0.28 + 0.72 * recover);

    bodyY = -0.66 * slideAmt;
    bodyZ = 0.22 * slideAmt;  // Forward turf-glide momentum surge!
    pelvisX = -0.18 * slideAmt;
    tiltX = -1.04 * slideAmt; // Lean back ~60 deg onto grass!
    tiltZ = 0.38 * slideAmt;  // Pro lateral hip slide roll (~22 deg)!

    // Spine curves slightly upright so player watches the ball while sliding!
    spine1X = 0.24 * slideAmt;
    spine2X = 0.22 * slideAmt;
    spine3X = 0.16 * slideAmt;
    neckX = 0.18 * slideAmt;
    headX = 0.16 * slideAmt;
    pelvisY = 0.22 * slideAmt;
    spine2Y = -0.18 * slideAmt;

    // Right tackling leg: sweeps STRAIGHT & LOW forward across the turf toward the ball!
    thRx = -0.42 * slideAmt; // Combined with tiltX (-1.04), points almost horizontally forward (+Z)!
    thRz = -0.12 * slideAmt;
    cfRx = 0.12;             // Nearly straight tackling shin!
    ftRx = 0.35 * slideAmt;  // Boot pointed toward ball

    // Left support leg: tucked neatly bent underneath hip!
    thLx = -0.18 * slideAmt;
    thLz = 0.34 * slideAmt;  // Abducted cleanly so knees never clip!
    cfLx = 1.72 * slideAmt;  // Tight 100 deg tucked knee!
    ftLx = 0.3 * slideAmt;

    // Left arm braces down toward grass behind hip; right arm balances high!
    uaLx = 0.55 * slideAmt;
    uaLz = -0.14;
    laLx = -0.35;
    uaRx = -0.65 * slideAmt;
    uaRz = 0.18;
    laRx = -0.55;

    // ============================================================================
    // STANDING TACKLE (Crisp forward defensive lunge!)
    // ============================================================================
  } else if (anim === 'tackle') {
    const u = Math.sin(THREE.MathUtils.clamp(t / 0.36, 0, 1) * Math.PI);
    bodyY = -0.22 * u;
    spine1X = 0.3 * u;
    spine2X = 0.22 * u;
    pelvisY = -0.24 * u;
    spine2Y = 0.24 * u;
    // Right leg lunges decisively forward to poke the ball
    thRx = -1.18 * u;
    cfRx = 0.32 * u + 0.12;
    ftRx = 0.28 * u;
    // Left rear leg pushes off hard behind
    thLx = 0.65 * u;
    cfLx = 0.55 * u + 0.16;
    // Balance arms wide
    uaLx = -0.55 * u;
    uaLz = -0.12;
    laLx = -0.6;
    uaRx = 0.48 * u;
    uaRz = 0.16;
    laRx = -0.55;

    // ============================================================================
    // SHOOT / POWER SHOT (3-stage whip wind-up -> strike -> follow-through!)
    // ============================================================================
  } else if (anim === 'kick') {
    const p = THREE.MathUtils.clamp(t / 0.42, 0, 1);
    let swing = 0; // + = cocked back, - = whipped forward!
    let kneeR = 0.2;
    if (p < 0.3) {
      const k = p / 0.3;
      swing = 0.92 * k;
      kneeR = 0.2 + 1.48 * k;
    } else if (p < 0.68) {
      const k = (p - 0.3) / 0.38;
      swing = THREE.MathUtils.lerp(0.92, -1.28, k);
      kneeR = THREE.MathUtils.lerp(1.68, 0.1, k);
    } else {
      const k = (p - 0.68) / 0.32;
      swing = THREE.MathUtils.lerp(-1.28, -0.45, k);
      kneeR = THREE.MathUtils.lerp(0.1, 0.45, k);
    }
    bodyX = 0.048; // Authentic striker weight shift onto planted left support leg!
    bodyY = -0.08 + Math.max(0, -swing) * 0.06;
    pelvisX = 0.06 - swing * 0.06;
    pelvisY = -swing * 0.34;
    pelvisZ = 0.14; // Classic striker lean toward plant foot!
    spine1X = 0.12 - swing * 0.1;
    spine2X = 0.08;
    spine2Y = swing * 0.42;
    // Planted left leg solidly bent
    thLx = -0.26;
    cfLx = 0.48;
    // Striking right leg
    thRx = swing;
    cfRx = kneeR;
    ftRx = p >= 0.3 ? 0.52 : 0.2; // Locked instep laces!
    // Dramatic striker counter-balance arms
    uaLx = -0.45 + swing * 0.55;
    uaLz = 0.08; // Left arm raised out for whip balance!
    laLx = -0.52;
    uaRx = 0.35 - swing * 0.55;
    uaRz = 0.28;
    laRx = -0.68;

    // ============================================================================
    // CRISP INSTEP PASS (`pass-kick`)
    // ============================================================================
  } else if (anim === 'pass-kick') {
    const p = THREE.MathUtils.clamp(t / 0.34, 0, 1);
    const swing = p < 0.32 ? (p / 0.32) * 0.52 : THREE.MathUtils.lerp(0.52, -0.78, (p - 0.32) / 0.68);
    bodyY = -0.05;
    pelvisY = -swing * 0.2;
    spine1X = 0.14;
    spine2Y = swing * 0.22;
    thLx = -0.22;
    cfLx = 0.38;
    thRx = swing;
    thRy = -0.58; // Externally rotated side-foot pass!
    cfRx = p < 0.32 ? 0.72 : 0.22;
    ftRx = -0.15;
    uaLx = -0.22;
    uaLz = -0.22;
    laLx = -0.42;
    uaRx = 0.2;
    uaRz = 0.34;
    laRx = -0.45;

    // ============================================================================
    // JUMPING HEADER & FREE-KICK WALL JUMP
    // ============================================================================
  } else if (anim === 'header' || anim === 'wall-jump') {
    const dur = anim === 'wall-jump' ? 0.65 : 0.52;
    const u = THREE.MathUtils.clamp(t / dur, 0, 1);
    const arc = Math.sin(u * Math.PI);
    // Realistic 80kg gravity landing knee-spring impact absorption as feet return to turf (`u > 0.72`)!
    const landingImpact = u > 0.72 ? Math.sin(((u - 0.72) / 0.28) * Math.PI) : 0;
    bodyY = arc * (anim === 'wall-jump' ? 0.72 : 0.6) - landingImpact * 0.13;
    // Arch back on ascent, snap forward violently at apex for header!
    const snap = anim === 'header' ? THREE.MathUtils.lerp(-0.32, 0.36, THREE.MathUtils.smoothstep(u, 0.35, 0.65)) : 0;
    spine1X = snap * 0.6 + landingImpact * 0.18;
    spine2X = snap * 0.5 + landingImpact * 0.12;
    neckX = snap * 0.5;
    headX = snap * 0.5;
    thLx = -0.35 * arc - landingImpact * 0.34;
    cfLx = 1.15 * arc + 0.15 + landingImpact * 0.62;
    thRx = -0.28 * arc - landingImpact * 0.34;
    cfRx = 1.08 * arc + 0.15 + landingImpact * 0.62;
    if (anim === 'wall-jump') {
      // Protect torso / elbows tucked tightly in free-kick wall!
      uaLx = -0.35;
      uaLz = -0.45;
      laLx = -1.25;
      uaRx = -0.35;
      uaRz = 0.45;
      laRx = -1.25;
    } else {
      uaLx = -0.4 * arc;
      uaLz = 0.12 * arc - 0.35;
      laLx = -0.65;
      uaRx = -0.4 * arc;
      uaRz = -0.12 * arc + 0.35;
      laRx = -0.65;
    }

    // ============================================================================
    // 3D HORIZONTAL DIVING HEADER (`diving-header`)
    // Explosive Superman forward launch -> crisp forehead snap -> cushioned turf roll!
    // ============================================================================
  } else if (anim === 'diving-header') {
    const u = THREE.MathUtils.clamp(t / 0.7, 0, 1);
    const launch = THREE.MathUtils.smoothstep(u, 0.0, 0.24);
    const airborne = Math.sin(THREE.MathUtils.clamp(u / 0.72, 0, 1) * Math.PI);
    const land = THREE.MathUtils.smoothstep(u, 0.62, 0.88);
    const recover = THREE.MathUtils.smoothstep(u, 0.86, 1.0);

    // Fly horizontally forward ~0.4m off turf, then drop cleanly onto grass & pop back up!
    bodyY = airborne * 0.38 - land * (1 - recover) * 0.56;
    bodyZ = (0.34 * launch + 0.16 * airborne) * (1 - recover * 0.6);
    tiltX = (1.36 * launch - 0.28 * land) * (1 - recover * 0.82); // Full horizontal Superman forward dive!

    // Neck & upper spine arch back on launch, then SNAP violently forward into the ball at u=0.35!
    const headSnap = THREE.MathUtils.lerp(-0.42, 0.34, THREE.MathUtils.smoothstep(u, 0.24, 0.48));
    spine1X = 0.18 * launch + headSnap * 0.35;
    spine2X = 0.14 * launch + headSnap * 0.35;
    neckX = headSnap * 0.65;
    headX = headSnap * 0.6;

    // Trailing aerodynamic legs stretched behind body during horizontal flight!
    thLx = 0.28 * launch - 0.18 * land;
    cfLx = 0.48 * launch + 0.45 * land;
    ftLx = 0.35 * launch;
    thRx = 0.42 * launch - 0.12 * land;
    cfRx = 0.68 * launch + 0.35 * land;
    ftRx = 0.38 * launch;

    // Arms sweep back aerodynamically in flight, then swing forward to cushion turf landing!
    uaLx = THREE.MathUtils.lerp(0.68 * launch, -0.82, land);
    uaLz = THREE.MathUtils.lerp(-0.22, -0.32, land);
    laLx = THREE.MathUtils.lerp(-0.42, -0.95, land);
    uaRx = THREE.MathUtils.lerp(0.68 * launch, -0.82, land);
    uaRz = THREE.MathUtils.lerp(0.22, 0.32, land);
    laRx = THREE.MathUtils.lerp(-0.42, -0.95, land);

    // ============================================================================
    // 3D ACROBATIC OVERHEAD BICYCLE KICK (`overhead`)
    // ============================================================================
  } else if (anim === 'overhead') {
    const u = THREE.MathUtils.clamp(t / 0.68, 0, 1);
    const arc = Math.sin(u * Math.PI);
    bodyY = 0.92 * arc;
    tiltX = -1.92 * Math.sin(THREE.MathUtils.clamp(u * 1.15, 0, 1) * Math.PI * 0.78);
    tiltZ = 0.2 * arc;
    // Left scissor leg pumps then right striking leg whips overhead!
    const strike = THREE.MathUtils.smoothstep(u, 0.25, 0.58);
    thLx = THREE.MathUtils.lerp(-1.1, 0.25, strike);
    cfLx = 0.55;
    thRx = THREE.MathUtils.lerp(0.35, -1.45, strike);
    cfRx = THREE.MathUtils.lerp(1.1, 0.08, strike);
    ftRx = 0.45;
    uaLx = -0.8;
    uaLz = 0.1;
    laLx = -0.45;
    uaRx = -0.8;
    uaRz = -0.1;
    laRx = -0.45;

    // ============================================================================
    // FULL-STRETCH GOALKEEPER DIVES (`dive-left`, `dive-right`, `dive`)
    // Shorter GKs visually spring further horizontally & higher to compensate height!
    // ============================================================================
  } else if (anim === 'dive-left' || anim === 'dive-right' || anim === 'dive') {
    // Right-hand rule around +Z: negative Z-roll tilts +Y (head & outstretched hands) toward +X (LEFT)!
    const dir = anim === 'dive-left' ? 1 : -1;
    const scaleH = opts?.scaleY ?? 1.0;
    const shortGkLeap = THREE.MathUtils.clamp((1.07 - scaleH) / 0.09, 0, 1.2);
    const diveDur = 0.72 + shortGkLeap * 0.12;
    const u = THREE.MathUtils.clamp(t / diveDur, 0, 1);
    const flight = Math.sin(u * Math.PI);
    bodyX = dir * (0.24 + shortGkLeap * 0.36) * flight;
    bodyY = -0.32 + flight * (0.64 + shortGkLeap * 0.24);
    tiltZ = -dir * 1.42 * Math.min(1, u * 4.2) * (1 - THREE.MathUtils.smoothstep(u, 0.82, 1.0));
    tiltX = 0.12;
    // Both arms stretched fully overhead toward the top corner!
    uaLx = -2.62;
    uaLz = -0.14;
    laLx = -0.08;
    uaRx = -2.62;
    uaRz = 0.14;
    laRx = -0.08;
    // Aerodynamic trailing legs
    thLx = 0.24;
    cfLx = 0.48;
    thRx = -0.12;
    cfRx = 0.32;

    // ============================================================================
    // FREE-KICK CROCODILE DRAUGHT WALL (`wall-draught`)
    // ============================================================================
  } else if (anim === 'wall-draught') {
    bodyY = -0.78;
    tiltZ = Math.PI / 2;
    thLx = -0.1;
    cfLx = 0.25;
    thRx = -0.1;
    cfRx = 0.25;
    uaLx = -0.4;
    laLx = -1.1;
    uaRx = -0.4;
    laRx = -1.1;

    // ============================================================================
    // EXHAUSTED / TIRED STANCE (`tired`)
    // ============================================================================
  } else if (anim === 'tired') {
    const breath = Math.sin(elapsedTime * 5.2);
    bodyY = -0.1;
    spine1X = 0.38 + breath * 0.04;
    spine2X = 0.32 + breath * 0.03;
    neckX = -0.24;
    headX = -0.12;
    thLx = -0.24;
    cfLx = 0.45;
    thRx = -0.2;
    cfRx = 0.4;
    // Hands resting toward knees
    uaLx = -0.45;
    uaLz = -0.42;
    laLx = -0.25;
    uaRx = -0.45;
    uaRz = 0.42;
    laRx = -0.25;

    // ============================================================================
    // CELEBRATIONS & EMOTIONAL REACTIONS
    // ============================================================================
  } else if (anim === 'celeb-slide') {
    // Iconic Premier League / FC 27 Knee Slide Celebration!
    const drop = THREE.MathUtils.smoothstep(t, 0.0, 0.22);
    bodyY = -0.44 * drop;
    tiltX = -0.16 * drop;
    spine1X = -0.18 * drop;
    spine2X = -0.16 * drop;
    headX = -0.22 * drop;
    thLx = -0.24 * drop;
    thLz = 0.14 * drop;
    cfLx = 2.02 * drop; // Both knees tucked underneath sliding on turf!
    ftLx = 0.55 * drop;
    thRx = -0.24 * drop;
    thRz = -0.14 * drop;
    cfRx = 2.02 * drop;
    ftRx = 0.55 * drop;
    // Arms flung wide & fists pumping in ecstasy!
    uaLx = -0.42;
    uaLz = 0.52;
    laLx = -0.45;
    uaRx = -0.42;
    uaRz = -0.52;
    laRx = -0.45;
  } else if (anim === 'celeb-siu') {
    if (t < 0.72) {
      const u = t / 0.72;
      bodyY = Math.sin(u * Math.PI) * 0.96;
      tiltY = u * Math.PI;
      uaLx = -2.2 * Math.sin(u * Math.PI);
      uaRx = -2.2 * Math.sin(u * Math.PI);
      cfLx = 0.75 * Math.sin(u * Math.PI);
      cfRx = 0.75 * Math.sin(u * Math.PI);
    } else {
      // Iconic Siu wide landing stance with realistic knee-spring turf impact absorption!
      const landSpring = t < 0.96 ? Math.sin(((t - 0.72) / 0.24) * Math.PI) : 0;
      tiltY = Math.PI;
      bodyY = -0.06 - landSpring * 0.12;
      spine1X = -0.12 + landSpring * 0.16;
      thLx = -0.16 - landSpring * 0.28;
      thLz = 0.26;
      cfLx = 0.28 + landSpring * 0.54;
      thRx = -0.16 - landSpring * 0.28;
      thRz = -0.26;
      cfRx = 0.28 + landSpring * 0.54;
      uaLx = 0.18;
      uaLz = 0.02; // Arms powerfully thrust down-and-out!
      laLx = -0.1;
      uaRx = 0.18;
      uaRz = -0.02;
      laRx = -0.1;
    }
  } else if (anim === 'celeb-backflip') {
    if (t < 0.85) {
      const u = t / 0.85;
      bodyY = Math.sin(u * Math.PI) * 1.18;
      tiltX = -u * Math.PI * 2;
      thLx = -0.95 * Math.sin(u * Math.PI);
      cfLx = 1.65 * Math.sin(u * Math.PI);
      thRx = -0.95 * Math.sin(u * Math.PI);
      cfRx = 1.65 * Math.sin(u * Math.PI);
      uaLx = -1.2;
      laLx = -0.8;
      uaRx = -1.2;
      laRx = -0.8;
    } else {
      tiltX = -Math.PI * 2;
      uaLx = -2.1;
      uaLz = 0.25;
      uaRx = -2.1;
      uaRz = -0.25;
    }
  } else if (anim === 'celeb-cold') {
    // Iconic Cole Palmer "Ice Cold" Shiver Celebration: arms crossed tightly rubbing shoulders!
    const shiver = Math.sin(elapsedTime * 24) * 0.055;
    spine1X = 0.08;
    pelvisY = shiver;
    uaLx = -0.82;
    uaLy = 0.55;
    uaLz = -0.58;
    laLx = -1.68 + shiver;
    uaRx = -0.82;
    uaRy = -0.55;
    uaRz = 0.58;
    laRx = -1.68 - shiver;
  } else if (anim === 'celeb-ear-cup') {
    // Away Stadium Provocation: both hands cupped behind ears leaning proudly toward crowd!
    spine1X = 0.14;
    headY = Math.sin(elapsedTime * 3.2) * 0.25;
    uaLx = -1.72;
    uaLz = -0.15;
    laLx = -1.85;
    uaRx = -1.72;
    uaRz = 0.15;
    laRx = -1.85;
  } else if (anim === 'celeb-camera') {
    // Broadcast Camera Lens-Wipe Celebration: leaning forward wiping camera lens side-to-side!
    const wipe = Math.sin(elapsedTime * 9.5) * 0.42;
    bodyY = -0.08;
    spine1X = 0.26;
    spine2X = 0.16;
    neckX = -0.22;
    headX = -0.16;
    uaRx = -1.45;
    uaRy = wipe;
    uaRz = 0.15;
    laRx = -0.65;
    uaLx = -0.55;
    uaLz = -0.35;
    laLx = -0.75;
  } else if (anim === 'throwin-fake') {
    // Authentic Overhead Two-Handed Throw-In Cock & Pump Fake!
    const pump = Math.sin(t * 14) * 0.28;
    spine1X = -0.16 + pump * 0.5;
    uaLx = -2.55 + pump;
    uaLz = -0.22;
    laLx = -1.15;
    uaRx = -2.55 + pump;
    uaRz = 0.22;
    laRx = -1.15;
    thLx = -0.24;
    cfLx = 0.35;
    thRx = 0.22;
    cfRx = 0.28;
  } else if (anim === 'celeb-shush') {
    uaRx = -1.15;
    uaRz = 0.58;
    laRx = -1.55; // Index finger held directly to lips!
    uaLx = 0.08;
    uaLz = -0.5;
    laLx = -0.25;
  } else if (anim === 'celeb-crown') {
    // Iconic Royal Crown Celebration: both hands lifted framing temples/crown of head with proud arched chest!
    const bob = Math.sin(elapsedTime * 4.2) * 0.04;
    spine1X = -0.14;
    spine2X = -0.08;
    headX = -0.12 + bob;
    uaLx = -1.92;
    uaLz = 0.42;
    laLx = -1.78;
    uaRx = -1.92;
    uaRz = -0.42;
    laRx = -1.78;
  } else if (anim === 'celeb-hattrick') {
    // Iconic Hat-Trick 3-Finger Salute: right arm proudly displays 3 splayed fingers toward the cameras!
    const wave = Math.sin(elapsedTime * 5.2) * 0.08;
    spine1X = -0.1;
    headX = -0.12;
    uaRx = -1.72 + wave;
    uaRz = -0.16;
    laRx = -0.52;
    uaLx = -0.45;
    uaLz = 0.25;
    laLx = -0.65;
  } else if (anim === 'trophy-lift') {
    const wave = Math.sin(elapsedTime * 5.0) * 0.12;
    uaLx = -2.45 + wave;
    uaLz = 0.18;
    laLx = -0.35;
    uaRx = -2.45 - wave;
    uaRz = -0.18;
    laRx = -0.35;
    spine1X = -0.1;
    headX = -0.18;
  } else if (anim === 'celeb-respect') {
    // Former club No Celebration: both palms held up respectfully!
    spine1X = 0.14;
    headX = 0.08;
    uaLx = -1.05;
    uaLz = -0.2;
    laLx = -0.95;
    uaRx = -1.05;
    uaRz = 0.2;
    laRx = -0.95;
  } else if (anim === 'celeb-fail' || anim === 'celeb-fail-slip') {
    const drop = THREE.MathUtils.smoothstep(t, 0, 0.28);
    bodyY = -0.72 * drop;
    tiltX = 1.38 * drop;
    thLx = 0.3 * drop;
    cfLx = 0.8 * drop;
    thRx = -0.25 * drop;
    cfRx = 0.6 * drop;
    uaLx = -1.4 * drop;
    uaRx = -1.2 * drop;
  } else if (anim === 'celeb-zen') {
    const drop = THREE.MathUtils.smoothstep(t, 0, 0.4);
    bodyY = -0.46 * drop;
    thLx = -1.2 * drop;
    thLz = 0.55 * drop;
    cfLx = 1.9 * drop;
    thRx = -1.2 * drop;
    thRz = -0.55 * drop;
    cfRx = 1.9 * drop;
    uaLx = -0.4;
    uaLz = -0.28;
    laLx = -0.9;
    uaRx = -0.4;
    uaRz = 0.28;
    laRx = -0.9;
  } else if (anim === 'celeb-hug-assist') {
    // Point gratefully at assisting teammate, then open both arms wide for a warm embrace!
    const open = THREE.MathUtils.smoothstep(t, 0.55, 1.05);
    spine1X = -0.06;
    uaRx = THREE.MathUtils.lerp(-1.42, -0.78, open);
    uaRz = THREE.MathUtils.lerp(0.16, -0.45, open);
    laRx = THREE.MathUtils.lerp(-0.14, -0.58, open);
    uaLx = THREE.MathUtils.lerp(-0.25, -0.78, open);
    uaLz = THREE.MathUtils.lerp(-0.35, 0.45, open);
    laLx = -0.52;
  } else if (anim === 'celeb-shirt-off') {
    // Wild late-winner jersey-twirling frenzy overhead!
    const swirl = elapsedTime * 13.5;
    bodyY = Math.max(0, Math.sin(elapsedTime * 8.0)) * 0.1;
    spine1X = -0.14;
    uaRx = -2.42 + Math.sin(swirl) * 0.24;
    uaRy = Math.cos(swirl) * 0.35;
    uaRz = -0.18;
    laRx = -0.28;
    uaLx = -1.65;
    uaLz = 0.32;
    laLx = -0.82;
  } else if (anim === 'gk-roar') {
    // Primal bent-knee double-fist slam roar after a world-class penalty / 1v1 save!
    const thump = Math.sin(elapsedTime * 9.5);
    bodyY = -0.12;
    spine1X = -0.18;
    spine2X = -0.14;
    headX = -0.32;
    thLx = -0.32; thLz = 0.22; cfLx = 0.64;
    thRx = -0.32; thRz = -0.22; cfRx = 0.64;
    uaLx = -0.85 + thump * 0.22;
    uaLz = 0.28;
    laLx = -1.35;
    uaRx = -0.85 + thump * 0.22;
    uaRz = -0.28;
    laRx = -1.35;
  } else if (anim === 'gk-taunt') {
    // Psychological PK mind-game: bouncing laterally along the goal line pointing at corners!
    const bounceSide = Math.sin(elapsedTime * 5.2);
    bodyX = bounceSide * 0.14;
    bodyY = -0.14 + Math.abs(Math.cos(elapsedTime * 5.2)) * 0.06;
    spine1X = 0.18;
    thLx = -0.34; thLz = 0.22; cfLx = 0.65;
    thRx = -0.34; thRz = -0.22; cfRx = 0.65;
    uaLx = -0.95; uaLz = 0.35 + bounceSide * 0.25; laLx = -0.35;
    uaRx = -0.95; uaRz = -0.35 + bounceSide * 0.25; laRx = -0.35;
  } else if (anim === 'appeal') {
    // Dramatic arms-wide palms-up plea toward the referee with shaking head!
    const shake = Math.sin(elapsedTime * 11.0);
    spine1X = 0.12;
    headY = shake * 0.26;
    uaLx = -0.78; uaLz = 0.42; laLx = -0.42;
    uaRx = -0.78; uaRz = -0.42; laRx = -0.42;
  } else if (anim === 'celebrate') {
    const pump = Math.sin(elapsedTime * 7.5);
    bodyY = Math.max(0, pump) * 0.08;
    spine1X = -0.1;
    uaLx = -1.95 + pump * 0.28;
    uaLz = 0.24;
    laLx = -0.65;
    uaRx = -1.95 - pump * 0.28;
    uaRz = -0.24;
    laRx = -0.65;
  } else if (anim === 'disappointed' || anim === 'gk-frustrated') {
    // Classic Football Agony: both hands clutching head after hitting the crossbar or conceding!
    bodyY = -0.05;
    spine1X = 0.14;
    headX = -0.18;
    uaLx = -2.25;
    uaLz = 0.25;
    laLx = -1.75;
    uaRx = -2.25;
    uaRz = -0.25;
    laRx = -1.75;
  } else if (anim === 'confront') {
    // Derby Rivalry Chest-to-Chest Confrontation: puffed chest, arms flung out wide!
    spine1X = -0.1;
    headX = 0.08;
    uaLx = -0.45;
    uaLz = 0.42;
    laLx = -0.35;
    uaRx = -0.45;
    uaRz = -0.42;
    laRx = -0.35;
  } else if (anim === 'line-call' || anim === 'gk-direct') {
    // Defender raising hand for offside / Goalkeeper directing defensive wall!
    uaRx = -2.45;
    uaRz = 0.12;
    laRx = -0.12;
    uaLx = -0.85;
    uaLz = -0.1;
    laLx = -0.35;
  } else if (anim === 'wall-guard') {
    // Authentic Standing Free-Kick Wall Protection: knees slightly braced, both hands crossed guarding groin/torso!
    bodyY = -0.05;
    spine1X = 0.1;
    thLx = -0.14;
    thLz = 0.06;
    cfLx = 0.26;
    thRx = -0.14;
    thRz = -0.06;
    cfRx = 0.26;
    uaLx = -0.28;
    uaLy = 0.36;
    uaLz = -0.54;
    laLx = -0.82;
    uaRx = -0.28;
    uaRy = -0.36;
    uaRz = 0.54;
    laRx = -0.82;
  } else if (anim === 'ref-watch') {
    // Referee Time-Wasting Warning: left wrist held up while right hand taps the watch!
    const tap = Math.sin(elapsedTime * 11.0) * 0.14;
    spine1X = 0.08;
    headX = 0.14;
    uaLx = -0.88;
    uaLy = 0.45;
    uaLz = -0.25;
    laLx = -1.35;
    uaRx = -0.95 + tap;
    uaRy = -0.42;
    uaRz = 0.22;
    laRx = -1.25;
  } else if (anim === 'whistle') {
    // Referee blowing whistle: right hand lifts to lips, left arm points decisively!
    uaRx = -1.25;
    uaRz = 0.58;
    laRx = -1.58;
    uaLx = -1.05;
    uaLz = 0.1;
    laLx = -0.15;
  } else if (anim === 'card') {
    // Referee raising Yellow/Red Card high overhead with authority!
    uaRx = -2.68;
    uaRz = 0.14;
    laRx = -0.08;
    uaLx = 0.06;
    uaLz = -0.6;
    laLx = -0.22;
    spine1X = -0.08;
    headX = -0.12;
  } else if (anim === 'advantage') {
    // Iconic FIFA Referee Advantage Gesture: both arms stretched forward & slightly out at chest height!
    const pulse = Math.sin(elapsedTime * 5.0) * 0.06;
    spine1X = 0.08;
    uaLx = -1.32 + pulse;
    uaLy = -0.14;
    uaLz = -0.24;
    laLx = -0.12;
    uaRx = -1.32 + pulse;
    uaRy = 0.14;
    uaRz = 0.24;
    laRx = -0.12;
  } else if (anim === 'ref-warn') {
    // Referee stern verbal warning: pointing firmly toward offender while lecturing!
    const wag = Math.sin(elapsedTime * 10.5) * 0.16;
    spine1X = 0.06;
    headY = Math.sin(elapsedTime * 5.5) * 0.12;
    uaRx = -1.18 + wag * 0.4;
    uaRy = -0.12;
    uaRz = 0.18;
    laRx = -0.35 + wag;
    uaLx = 0.04;
    uaLz = -0.6;
    laLx = -0.22;
  } else if (opts?.isGoalkeeper) {
    // Authentic Pro Goalkeeper Set-Position Ready Crouch (hands poised forward, springy knees!)
    const hop = Math.sin(elapsedTime * 4.2);
    bodyY = -0.16 + Math.max(0, hop) * 0.025;
    spine1X = 0.22;
    spine2X = 0.16;
    neckX = -0.22;
    headX = -0.14;
    thLx = -0.36;
    thLz = 0.2;
    cfLx = 0.66;
    ftLx = -0.22;
    thRx = -0.36;
    thRz = -0.2;
    cfRx = 0.66;
    ftRx = -0.22;
    uaLx = -0.68;
    uaLz = -0.14;
    laLx = -0.82;
    uaRx = -0.68;
    uaRz = 0.14;
    laRx = -0.82;
  } else {
    // ATHLETIC IDLE / READY STANCE (Natural subtle breathing + weight shift; heavy chest heave when < 35% stamina!)
    const lowStam = opts?.stamina !== undefined && opts.stamina < 35;
    const breath = Math.sin(elapsedTime * (lowStam ? 5.2 : 2.4));
    const sway = Math.sin(elapsedTime * 1.15);
    bodyY = (lowStam ? -0.055 : -0.025) + breath * (lowStam ? 0.016 : 0.008);
    pelvisZ = sway * 0.025;
    spine1X = (lowStam ? 0.2 : 0.05) + breath * (lowStam ? 0.035 : 0.015);
    spine2X = (lowStam ? 0.16 : 0.03) + breath * (lowStam ? 0.03 : 0.015);
    neckX = -0.04;
    headX = -0.03;
    headY = sway * 0.09;
    // Slight athletic knee readiness
    thLx = -0.12;
    thLz = 0.04;
    cfLx = 0.22;
    thRx = -0.1;
    thRz = -0.04;
    cfRx = 0.2;
    // Relaxed natural arms hanging comfortably by torso
    uaLx = 0.04 + breath * 0.015;
    uaLy = 0.08;
    uaLz = -0.63;
    laLx = -0.18;
    uaRx = 0.04 + breath * 0.015;
    uaRy = -0.08;
    uaRz = 0.63;
    laRx = -0.18;
  }

  // ============================================================================
  // TRUE LEFT-FOOT vs RIGHT-FOOT ANATOMICAL STRIKE MIRRORING!
  // Left-footed superstars (Messi, Salah, Haaland, Saka, Foden, Odegaard) genuinely shoot, pass,
  // slide tackle & bicycle-kick with their 3D LEFT leg while planting their RIGHT support foot!
  // ============================================================================
  const isLeftFooted = opts?.preferredFoot === 'L';
  const isMirroredStrike =
    isLeftFooted &&
    (anim === 'kick' || anim === 'pass-kick' || anim === 'tackle' || anim === 'slide' || anim === 'overhead');
  if (isMirroredStrike) {
    // Mirror legs (swap L<->R and negate Y/Z yaw & abduction signs!)
    const oThLx = thLx, oThLy = thLy, oThLz = thLz, oCfLx = cfLx, oFtLx = ftLx;
    thLx = thRx; thLy = -thRy; thLz = -thRz; cfLx = cfRx; ftLx = ftRx;
    thRx = oThLx; thRy = -oThLy; thRz = -oThLz; cfRx = oCfLx; ftRx = oFtLx;

    // Mirror arms (swap L<->R and negate Y/Z signs!)
    const oUaLx = uaLx, oUaLy = uaLy, oUaLz = uaLz, oLaLx = laLx;
    uaLx = uaRx; uaLy = -uaRy; uaLz = -uaRz; laLx = laRx;
    uaRx = oUaLx; uaRy = -oUaLy; uaRz = -oUaLz; laRx = oLaLx;

    // Mirror pelvis, spine & root lateral/yaw asymmetries!
    bodyX = -bodyX;
    tiltZ = -tiltZ;
    pelvisY = -pelvisY;
    pelvisZ = -pelvisZ;
    spine1Y = -spine1Y;
    spine1Z = -spine1Z;
    spine2Y = -spine2Y;
    spine3Y = -spine3Y;
  }

  // ============================================================================
  // ANALYTICAL 2-BONE LIMB IK: BALL-CONTACT STRIKE SYNC, GROUND ANKLE LOCK & GK DIVE REACH!
  // ============================================================================
  if (opts?.playerX !== undefined && opts?.playerZ !== undefined) {
    computeBallContactStrikeIK(
      anim,
      t,
      opts.playerX,
      opts.playerY ?? 0,
      opts.playerZ,
      opts.playerRotY ?? 0,
      opts.scaleY ?? 1.0,
      isLeftFooted,
      _strikeIK
    );
    if (isLeftFooted) {
      thLx = THREE.MathUtils.clamp(thLx + _strikeIK.dThRx, -1.68, 1.15);
      thLy = THREE.MathUtils.clamp(thLy + _strikeIK.dThRy, -0.85, 0.85);
      thLz = THREE.MathUtils.clamp(thLz + _strikeIK.dThRz, -0.35, 0.55);
      cfLx = THREE.MathUtils.clamp(cfLx + _strikeIK.dCfRx, 0.06, 1.92);
      ftLx = THREE.MathUtils.clamp(ftLx + _strikeIK.dFtRx, -0.48, 0.68);
    } else {
      thRx = THREE.MathUtils.clamp(thRx + _strikeIK.dThRx, -1.68, 1.15);
      thRy = THREE.MathUtils.clamp(thRy + _strikeIK.dThRy, -0.85, 0.85);
      thRz = THREE.MathUtils.clamp(thRz + _strikeIK.dThRz, -0.55, 0.35);
      cfRx = THREE.MathUtils.clamp(cfRx + _strikeIK.dCfRx, 0.06, 1.92);
      ftRx = THREE.MathUtils.clamp(ftRx + _strikeIK.dFtRx, -0.48, 0.68);
    }

    // Goalkeeper Dive Hand-to-Ball Height Reach IK!
    computeGKDiveHandIK(anim, opts.playerY ?? 0, _gkDiveIK);
    bodyY += _gkDiveIK.dBodyY;
    uaLx += _gkDiveIK.dArmPitch;
    uaRx += _gkDiveIK.dArmPitch;
  }

  // Flat-Turf Stance Ankle Alignment & Exact Geometric Pelvis Ground-Height Compensation!
  // Keeps planted boots flush on y=0 during crouch, dribble, shield, kick plant & idle without floating/sinking!
  const isGroundedStance =
    anim === 'idle' ||
    anim === 'shield' ||
    anim === 'dribble' ||
    anim === 'tired' ||
    anim === 'kick' ||
    anim === 'pass-kick' ||
    anim === 'tackle' ||
    anim === 'gk-direct' ||
    anim === 'gk-taunt' ||
    anim === 'gk-frustrated' ||
    anim === 'wall-guard';
  if (isGroundedStance) {
    const geoDropY = computeExactSupportPelvisY(thLx, Math.max(0.05, cfLx), thRx, Math.max(0.05, cfRx));
    bodyY = THREE.MathUtils.lerp(bodyY, geoDropY, anim === 'dribble' ? 0.55 : 0.72);
    if (anim !== 'kick' && anim !== 'pass-kick' && anim !== 'tackle' && anim !== 'dribble') {
      ftLx = computeStanceAnkleLevel(thLx, cfLx, pelvisX, 0.9);
      ftRx = computeStanceAnkleLevel(thRx, cfRx, pelvisX, 0.9);
    }
  }

  // ============================================================================
  // AUTOMATIC BIOMECHANICAL COUPLING: CLAVICLES, TWIST BONES, HIP CORRECTIVES, WRISTS & TOE-BOX!
  // Eliminates shoulder armpit pinching, hip bowtie collapse, forearm candy-wrapper twist & stiff boots!
  // ============================================================================
  // 1. Clavicle elevation & protraction coupled smoothly to upperarm raise & forward reach (~26% anatomical ratio!)
  const clavLx = THREE.MathUtils.clamp(uaLx * 0.16, -0.22, 0.16);
  const clavLy = THREE.MathUtils.clamp(-uaLx * 0.14 + uaLy * 0.2, -0.22, 0.24);
  const clavLz = THREE.MathUtils.clamp((uaLz + 0.52) * 0.28 + Math.max(0, -uaLx - 0.6) * 0.16, -0.14, 0.34);

  const clavRx = THREE.MathUtils.clamp(uaRx * 0.16, -0.22, 0.16);
  const clavRy = THREE.MathUtils.clamp(uaRx * 0.14 + uaRy * 0.2, -0.24, 0.22);
  const clavRz = THREE.MathUtils.clamp((uaRz - 0.52) * 0.28 - Math.max(0, -uaRx - 0.6) * 0.16, -0.34, 0.14);

  // 2. Shoulder & Forearm Twist Bones: absorb 55% of longitudinal roll so deltoid & forearm stay full & cylindrical!
  const uaTwistLy = THREE.MathUtils.clamp(uaLy * 0.52, -0.55, 0.55);
  const uaTwistRy = THREE.MathUtils.clamp(uaRy * 0.52, -0.55, 0.55);
  const laTwistLy = THREE.MathUtils.clamp(laLx * -0.18 + uaLy * 0.25, -0.45, 0.45);
  const laTwistRy = THREE.MathUtils.clamp(laRx * 0.18 + uaRy * 0.25, -0.45, 0.45);

  // 3. Natural Wrist Flexion / Extension (slight extension on sprint/dive + GK dive IK wrist angle!)
  const wristLx =
    anim === 'dive' || anim === 'dive-left' || anim === 'dive-right'
      ? -0.26 + _gkDiveIK.dWristPitch
      : laLx * -0.12;
  const wristRx =
    anim === 'dive' || anim === 'dive-left' || anim === 'dive-right'
      ? -0.26 + _gkDiveIK.dWristPitch
      : laRx * -0.12;

  // 4. Thigh Twist Bones: distribute hip axial rotation smoothly down the femur (kills thigh crease candy-wrap!)
  const thTwistLy = THREE.MathUtils.clamp(thLy * 0.55, -0.6, 0.6);
  const thTwistRy = THREE.MathUtils.clamp(thRy * 0.55, -0.6, 0.6);

  // 5. Hip/Pelvis Corrective Helper Bones: pitch halfway with thigh flexion & preserve glute/hip/shorts volume!
  const hipCorrLx = THREE.MathUtils.clamp(thLx * 0.46, -0.65, 0.45);
  const hipCorrLz = THREE.MathUtils.clamp(thLz * 0.48 + Math.max(0, -thLx - 0.35) * 0.12, -0.25, 0.38);
  const hipCorrRx = THREE.MathUtils.clamp(thRx * 0.46, -0.65, 0.45);
  const hipCorrRz = THREE.MathUtils.clamp(thRz * 0.48 - Math.max(0, -thRx - 0.35) * 0.12, -0.38, 0.25);

  // 6. Forefoot / Toe-Box Articulation (`ball_l/r`): authentic push-off toe dorsiflexion during sprints & lunges!
  const ballLx = THREE.MathUtils.clamp(ftLx > 0.05 ? -ftLx * 0.72 : -Math.max(0, cfLx - 0.5) * 0.12, -0.55, 0.22);
  const ballRx = THREE.MathUtils.clamp(ftRx > 0.05 ? -ftRx * 0.72 : -Math.max(0, cfRx - 0.5) * 0.12, -0.55, 0.22);

  // Apply subtle live ocular/head tracking toward the ball during active play!
  const allowBallGaze =
    anim === 'idle' ||
    anim === 'jog' ||
    anim === 'sprint' ||
    anim === 'dribble' ||
    anim === 'shield' ||
    anim === 'line-call' ||
    anim === 'gk-direct';
  const gazeYaw = allowBallGaze ? (opts?.headGazeYaw ?? 0) : 0;
  const gazePitch = allowBallGaze ? (opts?.headGazePitch ?? 0) : 0;

  // Apply all anatomical target quaternions cleanly with Hermite cross-fade across 61-bone rig!
  setBoneTarget(rig, 'pelvis', pelvisX, pelvisY, pelvisZ, boneBlend, crossFadeT);
  setBoneTarget(rig, 'hip_corrective_l', hipCorrLx, thLy * 0.25, hipCorrLz, boneBlend, crossFadeT);
  setBoneTarget(rig, 'hip_corrective_r', hipCorrRx, thRy * 0.25, hipCorrRz, boneBlend, crossFadeT);
  setBoneTarget(rig, 'spine_01', spine1X, spine1Y, spine1Z, boneBlend, crossFadeT);
  setBoneTarget(rig, 'spine_02', spine2X, spine2Y, 0, boneBlend, crossFadeT);
  setBoneTarget(rig, 'spine_03', spine3X, spine3Y, 0, boneBlend, crossFadeT);

  // Subtle Physiological Ribcage Breathing Expansion (heavier chest heave when stamina < 40%!)
  const lowStamBreath = opts?.stamina !== undefined && opts.stamina < 40;
  const breathCycle = Math.sin(elapsedTime * (lowStamBreath ? 5.2 : 2.5));
  const ribExpand = 1.0 + breathCycle * (lowStamBreath ? 0.022 : 0.009);
  const sp2 = rig.bones.get('spine_02')?.bone;
  const sp3 = rig.bones.get('spine_03')?.bone;
  if (sp2) sp2.scale.set(ribExpand, 1, ribExpand);
  if (sp3) sp3.scale.set(1 + (ribExpand - 1) * 0.7, 1, 1 + (ribExpand - 1) * 0.7);
  setBoneTarget(rig, 'neck_01', neckX + gazePitch * 0.35, gazeYaw * 0.35, 0, boneBlend, crossFadeT);
  setBoneTarget(rig, 'head', headX + gazePitch * 0.65, headY + gazeYaw * 0.65, 0, boneBlend, crossFadeT);

  setBoneTarget(rig, 'clavicle_l', clavLx, clavLy, clavLz, boneBlend, crossFadeT);
  setBoneTarget(rig, 'clavicle_r', clavRx, clavRy, clavRz, boneBlend, crossFadeT);
  // Subtract half of axial twist from upperarm/thigh root since twist bone carries the distal half!
  setBoneTarget(rig, 'upperarm_l', uaLx, uaLy - uaTwistLy, uaLz - clavLz * 0.45, boneBlend, crossFadeT);
  setTwistBoneTarget(rig, 'upperarm_twist_l', uaTwistLy, boneBlend, crossFadeT);
  setBoneTarget(rig, 'lowerarm_l', Math.min(0, laLx), 0, 0, boneBlend, crossFadeT);
  setTwistBoneTarget(rig, 'lowerarm_twist_l', laTwistLy, boneBlend, crossFadeT);
  setBoneTarget(rig, 'hand_l', wristLx, 0, 0, boneBlend, crossFadeT);

  setBoneTarget(rig, 'upperarm_r', uaRx, uaRy - uaTwistRy, uaRz - clavRz * 0.45, boneBlend, crossFadeT);
  setTwistBoneTarget(rig, 'upperarm_twist_r', uaTwistRy, boneBlend, crossFadeT);
  setBoneTarget(rig, 'lowerarm_r', Math.min(0, laRx), 0, 0, boneBlend, crossFadeT);
  setTwistBoneTarget(rig, 'lowerarm_twist_r', laTwistRy, boneBlend, crossFadeT);
  setBoneTarget(rig, 'hand_r', wristRx, 0, 0, boneBlend, crossFadeT);

  setBoneTarget(rig, 'thigh_l', thLx, thLy - thTwistLy, thLz, boneBlend, crossFadeT);
  setTwistBoneTarget(rig, 'thigh_twist_l', -thTwistLy, boneBlend, crossFadeT);
  setBoneTarget(rig, 'calf_l', Math.max(0.05, cfLx), 0, 0, boneBlend, crossFadeT); // Strict human knee limit!
  setBoneTarget(rig, 'foot_l', ftLx, 0, 0, boneBlend, crossFadeT);
  setBoneTarget(rig, 'ball_l', ballLx, 0, 0, boneBlend, crossFadeT);

  setBoneTarget(rig, 'thigh_r', thRx, thRy - thTwistRy, thRz, boneBlend, crossFadeT);
  setTwistBoneTarget(rig, 'thigh_twist_r', -thTwistRy, boneBlend, crossFadeT);
  setBoneTarget(rig, 'calf_r', Math.max(0.05, cfRx), 0, 0, boneBlend, crossFadeT); // Strict human knee limit!
  setBoneTarget(rig, 'foot_r', ftRx, 0, 0, boneBlend, crossFadeT);
  setBoneTarget(rig, 'ball_r', ballRx, 0, 0, boneBlend, crossFadeT);

  // ============================================================================
  // REAL 30-BONE ANATOMICAL 5-FINGER ARTICULATION (Strictly palm-inward curl!)
  // ============================================================================
  let targetCurlL = 0.28;
  let targetCurlR = 0.28;
  if (
    anim === 'sprint' ||
    anim === 'dive' ||
    anim === 'dive-left' ||
    anim === 'dive-right' ||
    anim === 'celeb-siu' ||
    anim === 'celeb-respect' ||
    anim === 'appeal' ||
    anim === 'gk-taunt'
  ) {
    // Open, naturally spread athletic fingers!
    targetCurlL = -0.06;
    targetCurlR = -0.06;
  } else if (
    anim === 'gk-roar' ||
    anim === 'kick' ||
    anim === 'slide' ||
    anim === 'celeb-slide' ||
    anim === 'tackle' ||
    anim === 'confront' ||
    anim === 'trophy-lift' ||
    anim === 'celeb-shirt-off'
  ) {
    // Tight clenched athletic fists!
    targetCurlL = 0.96;
    targetCurlR = 0.96;
  } else if (anim === 'celeb-shush' || anim === 'celeb-hug-assist') {
    targetCurlL = 0.32;
    targetCurlR = 0.96;
  } else if (anim === 'celeb-hattrick') {
    targetCurlL = 0.32;
    targetCurlR = -0.06;
  }

  rig.fingerCurlL = THREE.MathUtils.lerp(rig.fingerCurlL, targetCurlL, boneBlend);
  rig.fingerCurlR = THREE.MathUtils.lerp(rig.fingerCurlR, targetCurlR, boneBlend);

  for (const fb of rig.fingers) {
    let curl = fb.isRight ? rig.fingerCurlR : rig.fingerCurlL;
    if ((anim === 'celeb-shush' || anim === 'celeb-hug-assist') && fb.isRight && fb.fingerIdx === 1) curl = -0.08;
    if (anim === 'gk-taunt' && fb.fingerIdx === 1) curl = -0.1;
    if (anim === 'celeb-hattrick' && fb.isRight && (fb.fingerIdx === 0 || fb.fingerIdx === 4)) curl = 0.98;

    const curlAngle = curl * (fb.fingerIdx === 0 ? 0.48 : fb.jointIdx === 0 ? 0.85 : 0.72);
    const splayAngle =
      fb.jointIdx === 0 && curl < 0.12
        ? (fb.fingerIdx - 2) * 0.11 * (fb.isRight ? -1 : 1)
        : 0;

    _targetQ.copy(fb.bindLocalQuat);
    _qx.setFromAxisAngle(fb.curlAxis, curlAngle);
    _targetQ.multiply(_qx);
    if (splayAngle !== 0) {
      _qz.setFromAxisAngle(fb.splayAxis, splayAngle);
      _targetQ.multiply(_qz);
    }
    fb.bone.quaternion.copy(_targetQ);
  }

  // Smooth root spatial & global tilt interpolation (Hermite cross-fade on state switch!)
  if (crossFadeT < 0.999) {
    rig.currentBody.bodyX = THREE.MathUtils.lerp(rig.fromBody.bodyX, bodyX, crossFadeT);
    rig.currentBody.bodyY = THREE.MathUtils.lerp(rig.fromBody.bodyY, bodyY, crossFadeT);
    rig.currentBody.bodyZ = THREE.MathUtils.lerp(rig.fromBody.bodyZ, bodyZ, crossFadeT);
    rig.currentBody.tiltX = THREE.MathUtils.lerp(rig.fromBody.tiltX, tiltX, crossFadeT);
    rig.currentBody.tiltY = THREE.MathUtils.lerp(rig.fromBody.tiltY, tiltY, crossFadeT);
    rig.currentBody.tiltZ = THREE.MathUtils.lerp(rig.fromBody.tiltZ, tiltZ, crossFadeT);
  } else {
    rig.currentBody.bodyX = THREE.MathUtils.lerp(rig.currentBody.bodyX, bodyX, bodyBlend);
    rig.currentBody.bodyY = THREE.MathUtils.lerp(rig.currentBody.bodyY, bodyY, bodyBlend);
    rig.currentBody.bodyZ = THREE.MathUtils.lerp(rig.currentBody.bodyZ, bodyZ, bodyBlend);
    rig.currentBody.tiltX = THREE.MathUtils.lerp(rig.currentBody.tiltX, tiltX, bodyBlend);
    rig.currentBody.tiltY = THREE.MathUtils.lerp(rig.currentBody.tiltY, tiltY, bodyBlend);
    rig.currentBody.tiltZ = THREE.MathUtils.lerp(rig.currentBody.tiltZ, tiltZ, bodyBlend);
  }

  return rig.currentBody;
}

