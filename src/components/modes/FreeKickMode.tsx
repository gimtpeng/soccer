import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CuboidCollider, Physics, RapierRigidBody, RigidBody } from '@react-three/rapier';
import { ArrowLeft, Play, RotateCcw, Sun, Moon, Target, Sparkles } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import {
  LEAGUES,
  LEAGUE_MAP,
  getClubById,
  getClubName,
  getLeagueName,
  getPlayerName,
} from '../../data/leagues';
import { NATIONAL_CLUBS, NATIONAL_FLAG_MAP } from '../../data/nationalTeams';
import { ICON_CLUBS } from '../../data/icons';
import {
  BallTrailKind,
  ClubData,
  LeagueId,
  PlayerData,
  TimeOfDay,
  TraitId,
} from '../../types/game';
import {
  BALL_RADIUS,
  BallSpinState,
  computeMagnusForce,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  HALF_LENGTH,
} from '../../systems/physics/ballPhysics';
import { getPlayerTraits, getSignatureCelebration, hasTrait, TRAIT_MAP } from '../../systems/traits/playerTraits';
import { footballAudio } from '../../systems/audio/soundEffects';
import { broadcastCommentary } from '../../systems/audio/commentaryEngine';
import { stadiumFx, triggerGoalNetBillow, triggerVanishingSpray } from '../../systems/stadiumFx';

type FkLeagueTab = LeagueId | 'national' | 'icons';
import { Stadium } from '../canvas/Stadium';
import { BroadcastPostFX } from '../canvas/BroadcastPostFX';
import { HumanoidPlayer, HumanoidRenderState } from '../entities/HumanoidPlayer';
import { SoccerBall } from '../entities/SoccerBall';
import { PlayerPortrait } from '../ui/PlayerPortrait';

const FK_BEST_KEY = 'webkick3d_fk_best_v1';

interface FreeKickSpot {
  label: string;
  x: number; // ball X (goal is at +52.5)
  z: number;
  wallCount: number;
}

const FK_SPOTS: FreeKickSpot[] = [
  { label: '20m 중앙 우측', x: 32.5, z: 4.5, wallCount: 4 },
  { label: '20m 중앙 좌측', x: 32.5, z: -4.5, wallCount: 4 },
  { label: '22m 우측 하프스페이스', x: 30.5, z: 9.5, wallCount: 4 },
  { label: '22m 좌측 하프스페이스', x: 30.5, z: -9.5, wallCount: 4 },
  { label: '24m 정중앙 골든존', x: 28.5, z: 0, wallCount: 5 },
  { label: '26m 좌측 아크 바깥', x: 26.5, z: -7.5, wallCount: 5 },
  { label: '26m 우측 아크 바깥', x: 26.5, z: 7.5, wallCount: 5 },
  { label: '28m 중거리 대포알 존', x: 24.5, z: 3.0, wallCount: 5 },
  { label: '21m 우측 좁은 각도', x: 31.5, z: 13.0, wallCount: 4 },
  { label: '31m 초장거리 로베르투 카를루스 존', x: 21.5, z: -4.0, wallCount: 5 },
];

type FkPhase = 'aim' | 'flight' | 'result' | 'finished';
type FkShotKind = 'direct' | 'finesse' | 'power' | 'chip';

interface Fk3DProps {
  club: ClubData;
  oppClub: ClubData;
  kicker: PlayerData;
  kickerTraits: TraitId[];
  spot: FreeKickSpot;
  phase: FkPhase;
  aimRef: React.MutableRefObject<{ z: number; y: number }>;
  chargeRef: React.MutableRefObject<{ active: boolean; value: number; kind: FkShotKind }>;
  windZ: number;
  roundKey: number;
  onOutcome: (pts: number, label: string, speedKmh: number) => void;
}

function FkCamera({
  spot,
  shakeRef,
}: {
  spot: FreeKickSpot;
  shakeRef: React.MutableRefObject<number>;
}) {
  const { camera } = useThree();
  const desired = useRef(new THREE.Vector3(24, 3.6, 0));
  const look = useRef(new THREE.Vector3(52.5, 1.5, 0));

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const gx = HALF_LENGTH - spot.x;
    const gz = -spot.z;
    const len = Math.hypot(gx, gz) || 1;
    const nx = gx / len;
    const nz = gz / len;

    desired.current.set(spot.x - nx * 8.2, 3.5, spot.z - nz * 8.2);
    look.current.set(HALF_LENGTH, 1.45, 0);

    camera.position.lerp(desired.current, Math.min(1, dt * 6));
    if (shakeRef.current > 0.01) {
      shakeRef.current = Math.max(0, shakeRef.current - dt * 3.5);
      camera.position.x += (Math.random() - 0.5) * shakeRef.current * 0.65;
      camera.position.y += (Math.random() - 0.5) * shakeRef.current * 0.65;
    }
    camera.lookAt(look.current);
  });
  return null;
}

const FreeKick3DEngine: React.FC<Fk3DProps> = ({
  club,
  oppClub,
  kicker,
  kickerTraits,
  spot,
  phase,
  aimRef,
  chargeRef,
  windZ,
  roundKey,
  onOutcome,
}) => {
  const ballBodyRef = useRef<RapierRigidBody | null>(null);
  const spinRef = useRef<BallSpinState>({ curveY: 0, dipY: 0 });
  const replayModeRef = useRef(false);
  const replayBallPosRef = useRef<[number, number, number]>([spot.x, BALL_RADIUS, spot.z]);
  const powerTrailRef = useRef<{ timer: number; kind: BallTrailKind }>({ timer: 0, kind: 'none' });
  const shakeRef = useRef(0);
  const reticleRef = useRef<THREE.Group>(null);
  const arcGroupRef = useRef<THREE.Group>(null);
  const arcDotRefs = useRef<Array<THREE.Mesh | null>>([]);
  const wallJumpRef = useRef(0);

  const gk = useMemo(() => oppClub.roster.find((p) => p.position === 'GK') ?? oppClub.roster[0], [oppClub]);
  const wallPlayers = useMemo(
    () => oppClub.roster.filter((p) => p.position !== 'GK').slice(0, spot.wallCount),
    [oppClub, spot.wallCount]
  );

  // Compute realistic 9.15m wall placement blocking the near post
  const wallPositions = useMemo(() => {
    const gx = HALF_LENGTH - spot.x;
    const gz = -spot.z;
    const dist = Math.hypot(gx, gz) || 1;
    const nx = gx / dist;
    const nz = gz / dist;
    const perpX = -nz;
    const perpZ = nx;
    const nearBias = spot.z >= 0 ? 0.55 : -0.55;
    return wallPlayers.map((_, idx) => {
      const offset = (idx - (wallPlayers.length - 1) / 2) * 0.82 + nearBias;
      return {
        x: spot.x + nx * 9.15 + perpX * offset,
        z: spot.z + nz * 9.15 + perpZ * offset,
        rotY: Math.atan2(-nx, -nz),
      };
    });
  }, [spot, wallPlayers]);

  const kickerStateRef = useRef<HumanoidRenderState>({
    x: spot.x - 2.2,
    y: 0,
    z: spot.z,
    rotY: Math.PI / 2,
    speed: 0,
    anim: 'idle',
    isControlled: true,
    isActiveCarrier: false,
    sentOff: false,
    powerCharge: 0,
    powerAction: 'none',
    hasYellow: false,
  });

  const gkStateRef = useRef<HumanoidRenderState>({
    x: HALF_LENGTH - 0.65,
    y: 0,
    z: spot.z >= 0 ? -1.4 : 1.4,
    rotY: -Math.PI / 2,
    speed: 0,
    anim: 'idle',
    isControlled: false,
    isActiveCarrier: false,
    sentOff: false,
    powerCharge: 0,
    powerAction: 'none',
    hasYellow: false,
  });

  const wallRefs = useRef<Array<React.MutableRefObject<HumanoidRenderState>>>([]);
  useMemo(() => {
    wallRefs.current = wallPositions.map((wp) => ({
      current: {
        x: wp.x,
        y: 0,
        z: wp.z,
        rotY: wp.rotY,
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
  }, [wallPositions, roundKey]);

  const flightRef = useRef({
    launched: false,
    resolved: false,
    timer: 0,
    gkTargetZ: 0,
    shotSpeedKmh: 0,
    saveChecked: false,
  });

  useEffect(() => {
    const gx = HALF_LENGTH - spot.x;
    const gz = -spot.z;
    const dist = Math.hypot(gx, gz) || 1;
    const nx = gx / dist;
    const nz = gz / dist;

    flightRef.current = {
      launched: false,
      resolved: false,
      timer: 0,
      gkTargetZ: spot.z >= 0 ? -1.4 : 1.4,
      shotSpeedKmh: 0,
      saveChecked: false,
    };
    wallJumpRef.current = 0;
    spinRef.current = { curveY: 0, dipY: 0 };
    powerTrailRef.current = { timer: 0, kind: 'none' };

    kickerStateRef.current.x = spot.x - nx * 2.2;
    kickerStateRef.current.z = spot.z - nz * 2.2;
    kickerStateRef.current.rotY = Math.atan2(nx, nz);
    kickerStateRef.current.anim = 'idle';

    gkStateRef.current.x = HALF_LENGTH - 0.65;
    gkStateRef.current.z = spot.z >= 0 ? -1.45 : 1.45;
    gkStateRef.current.anim = 'idle';

    // Paint FIFA vanishing spray foam at the ball spot & 9.15m wall line!
    triggerVanishingSpray(
      spot.x,
      spot.z,
      spot.x + nx * 9.15,
      spot.z + nz * 9.15,
      Math.atan2(nx, nz)
    );

    if (ballBodyRef.current) {
      ballBodyRef.current.setTranslation({ x: spot.x, y: BALL_RADIUS + 0.04, z: spot.z }, true);
      ballBodyRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      ballBodyRef.current.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }, [roundKey, spot]);

  const launchFreeKick = () => {
    const body = ballBodyRef.current;
    if (!body) return;
    const f = flightRef.current;
    f.launched = true;
    f.timer = 0;
    wallJumpRef.current = 0.72; // 3D wall leaps upward!

    const p = Math.max(0.25, Math.min(1, chargeRef.current.value));
    const kind = chargeRef.current.kind;
    const hasDeadBall = hasTrait(kickerTraits, 'dead-ball');
    const hasTorpedo = hasTrait(kickerTraits, 'torpedo') || hasTrait(kickerTraits, 'knuckleball');
    const hasFinessePlus = hasTrait(kickerTraits, 'finesse-plus');
    const inwardSign = spot.z >= 0 ? -1 : 1; // curves inward around the wall

    let curveY = 0;
    let dipY = 3.5;
    let aimCompZ = 0;
    let speed = 26 + p * 12;

    if (kind === 'finesse') {
      const mag = (hasDeadBall ? 4.4 : hasFinessePlus ? 3.8 : 2.9) * (0.8 + p * 0.35);
      // Right-normal Z is -1 for +X shot, so curveY = -inwardSign * mag bends toward inwardSign
      curveY = -inwardSign * mag;
      aimCompZ = -inwardSign * (hasDeadBall ? 1.55 : 1.05);
      dipY = hasDeadBall ? 6.0 : 4.5;
      speed = (25 + p * 10) * (hasDeadBall ? 1.08 : 1.0);
      powerTrailRef.current = { timer: 1.5, kind: hasDeadBall ? 'acrobatic' : 'finesse' };
      footballAudio.playKick('shoot');
    } else if (kind === 'power') {
      speed = (48 + p * 26) * (hasTorpedo ? 1.24 : 1.0);
      dipY = hasTorpedo ? 11.5 : 8.5;
      powerTrailRef.current = { timer: 1.8, kind: hasTorpedo ? 'torpedo' : 'power' };
      shakeRef.current = 1.25;
      footballAudio.playKick('power');
    } else if (kind === 'chip') {
      speed = 18 + p * 6;
      dipY = 4.2;
      footballAudio.playKick('chip');
    } else {
      speed = 29 + p * 14;
      dipY = 5.0;
      footballAudio.playKick('shoot');
    }

    const dx = HALF_LENGTH - spot.x;
    const dz = aimRef.current.z + aimCompZ - spot.z;
    const dLen = Math.hypot(dx, dz) || 1;
    const tFlight = dLen / speed;

    // Account for gravity + downward dipY so ball clears the wall & hits aimed height cleanly!
    const effG = 9.81 + dipY * 0.82;
    const desiredY = aimRef.current.y + (kind === 'chip' ? 0.45 : 0);
    const vy = Math.min(
      14.5,
      Math.max(2.6, (desiredY - BALL_RADIUS + 0.5 * effG * tFlight * tFlight) / tFlight)
    );

    const vx = (dx / dLen) * speed;
    const vz = (dz / dLen) * speed;

    spinRef.current = { curveY, dipY };
    body.setTranslation({ x: spot.x + (dx / dLen) * 0.25, y: BALL_RADIUS + 0.06, z: spot.z + (dz / dLen) * 0.25 }, true);
    body.setLinvel({ x: vx, y: vy, z: vz }, true);
    body.setAngvel({ x: vz * 0.5, y: curveY * 2, z: -vx * 0.5 }, true);

    f.shotSpeedKmh = Math.round(Math.hypot(vx, vy, vz) * 3.6);
    kickerStateRef.current.x = spot.x - (dx / dLen) * 0.5;
    kickerStateRef.current.z = spot.z - (dz / dLen) * 0.5;
    kickerStateRef.current.anim = 'kick';

    // GK reacts to shot with slight human delay
    f.gkTargetZ = THREE.MathUtils.clamp(aimRef.current.z * 0.82, -GOAL_HALF_WIDTH + 0.45, GOAL_HALF_WIDTH - 0.45);
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(0.04, rawDt);
    const f = flightRef.current;
    const body = ballBodyRef.current;

    if (reticleRef.current) {
      reticleRef.current.visible = phase === 'aim' && !f.launched;
      if (reticleRef.current.visible) {
        reticleRef.current.position.set(HALF_LENGTH - 0.12, aimRef.current.y, aimRef.current.z);
      }
    }

    // Exact Physics-Matched 16-Orb 3D Curved Magnus Trajectory Preview Arc over the 9.15m wall!
    if (arcGroupRef.current) {
      const showArc = phase === 'aim' && !f.launched;
      arcGroupRef.current.visible = showArc;
      if (showArc) {
        const kind = chargeRef.current.kind;
        const pVal = Math.max(0.25, Math.min(1, chargeRef.current.active ? chargeRef.current.value : 0.65));
        const hasDeadBall = hasTrait(kickerTraits, 'dead-ball');
        const hasTorpedo = hasTrait(kickerTraits, 'torpedo') || hasTrait(kickerTraits, 'knuckleball');
        const hasFinessePlus = hasTrait(kickerTraits, 'finesse-plus');
        const inwardSign = spot.z >= 0 ? -1 : 1;

        let curveY = 0;
        let dipY = 3.5;
        let aimCompZ = 0;
        let speed = 29 + pVal * 14;
        if (kind === 'finesse') {
          const mag = (hasDeadBall ? 4.4 : hasFinessePlus ? 3.8 : 2.9) * (0.8 + pVal * 0.35);
          curveY = -inwardSign * mag;
          aimCompZ = -inwardSign * (hasDeadBall ? 1.55 : 1.05);
          dipY = hasDeadBall ? 6.0 : 4.5;
          speed = (25 + pVal * 10) * (hasDeadBall ? 1.08 : 1.0);
        } else if (kind === 'power') {
          speed = (48 + pVal * 26) * (hasTorpedo ? 1.24 : 1.0);
          dipY = hasTorpedo ? 11.5 : 8.5;
        } else if (kind === 'chip') {
          speed = 18 + pVal * 6;
          dipY = 4.2;
        } else {
          dipY = 5.0;
        }

        const dx = HALF_LENGTH - spot.x;
        const dz = aimRef.current.z + aimCompZ - spot.z;
        const dLen = Math.hypot(dx, dz) || 1;
        const tFlight = dLen / speed;
        const effG = 9.81 + dipY * 0.82;
        const desiredY = aimRef.current.y + (kind === 'chip' ? 0.45 : 0);
        let svx = (dx / dLen) * speed;
        let svy = Math.min(14.5, Math.max(2.6, (desiredY - BALL_RADIUS + 0.5 * effG * tFlight * tFlight) / tFlight));
        let svz = (dz / dLen) * speed;
        let px = spot.x + (dx / dLen) * 0.25;
        let py = BALL_RADIUS + 0.06;
        let pz = spot.z + (dz / dLen) * 0.25;
        let curCurve = curveY;
        let curDip = dipY;

        const arcHex =
          kind === 'power' ? '#fb923c' : kind === 'chip' ? '#38bdf8' : kind === 'finesse' ? '#e879f9' : '#00e5a0';
        const N = 16;
        const stepDt = Math.max(0.032, Math.min(0.07, tFlight / (N + 1)));
        for (let i = 0; i < N; i++) {
          const [mx, my, mz] = computeMagnusForce(svx, svy, svz, { curveY: curCurve, dipY: curDip });
          const invMass = 1 / 0.45;
          svx = (svx + mx * invMass * stepDt) * Math.max(0, 1 - 0.38 * stepDt);
          svy = (svy + (my * invMass - 9.81) * stepDt) * Math.max(0, 1 - 0.38 * stepDt);
          svz = (svz + (mz + windZ * 0.65) * invMass * stepDt) * Math.max(0, 1 - 0.38 * stepDt);
          curCurve *= 1 - stepDt * 0.45;
          curDip *= 1 - stepDt * 0.45;
          px += svx * stepDt;
          py += svy * stepDt;
          pz += svz * stepDt;

          const m = arcDotRefs.current[i];
          if (!m) continue;
          m.position.set(px, Math.max(0.18, py), pz);
          const mat = m.material as THREE.MeshBasicMaterial;
          if (mat && mat.color) mat.color.set(arcHex);
        }
      }
    }

    kickerStateRef.current.powerCharge = chargeRef.current.active ? chargeRef.current.value : 0;
    kickerStateRef.current.powerAction =
      chargeRef.current.kind === 'power'
        ? 'power-shot'
        : chargeRef.current.kind === 'finesse'
        ? 'finesse'
        : chargeRef.current.kind === 'chip'
        ? 'chip-shot'
        : 'shoot';

    if (phase === 'flight' && !f.launched) {
      launchFreeKick();
    }

    // Animate 3D Wall jumping!
    if (wallJumpRef.current > 0) {
      wallJumpRef.current = Math.max(0, wallJumpRef.current - dt);
      const jumpH = Math.sin((wallJumpRef.current / 0.72) * Math.PI) * 0.55;
      wallRefs.current.forEach((wr) => {
        wr.current.y = jumpH;
      });
    } else {
      wallRefs.current.forEach((wr) => {
        wr.current.y = 0;
      });
    }

      // Soft Zero-Bounce Net Pocket Capture after goal is resolved!
      if (f.resolved && body) {
        const bpPost = body.translation();
        if (bpPost.x > HALF_LENGTH + 0.12 && Math.abs(bpPost.z) < GOAL_HALF_WIDTH && bpPost.y < GOAL_HEIGHT) {
          const bvPost = body.linvel();
          const maxNetX = HALF_LENGTH + GOAL_DEPTH - 0.24;
          const clampedX = THREE.MathUtils.clamp(bpPost.x, HALF_LENGTH + 0.34, maxNetX);
          const clampedZ = THREE.MathUtils.clamp(bpPost.z, -GOAL_HALF_WIDTH + 0.22, GOAL_HALF_WIDTH - 0.22);
          body.setTranslation({ x: clampedX, y: Math.max(BALL_RADIUS, bpPost.y), z: clampedZ }, true);
          body.setLinvel(
            {
              x: bvPost.x < 0 ? 0 : bvPost.x * Math.max(0, 1 - dt * 6),
              y: bpPost.y <= BALL_RADIUS + 0.06 && bvPost.y < 0 ? 0 : bvPost.y * 0.85,
              z: bvPost.z * Math.max(0, 1 - dt * 5),
            },
            true
          );
          stadiumFx.ballX = clampedX;
          stadiumFx.ballY = Math.max(BALL_RADIUS, bpPost.y);
          stadiumFx.ballZ = clampedZ;
        }
      }

      if (f.launched && !f.resolved && body) {
      f.timer += dt;
      const vel = body.linvel();
      const [mx, my, mz] = computeMagnusForce(vel.x, vel.y, vel.z, spinRef.current);
      // Apply Magnus spin + subtle stadium crosswind drift!
      body.applyImpulse({ x: mx * dt, y: my * dt, z: (mz + windZ * 0.65) * dt }, true);
      spinRef.current.curveY *= 1 - dt * 0.45;
      spinRef.current.dipY *= 1 - dt * 0.45;

      // GK dives after brief human reaction time (with short GK leap compensation!)
      const shortGkBonus = THREE.MathUtils.clamp((194 - gk.heightCm) / 14, 0, 1.2);
      if (f.timer > 0.22) {
        gkStateRef.current.z = THREE.MathUtils.lerp(
          gkStateRef.current.z,
          f.gkTargetZ,
          Math.min(1, dt * (4.8 + shortGkBonus * 1.4))
        );
        if (Math.abs(gkStateRef.current.z - f.gkTargetZ) > 0.3) {
          gkStateRef.current.anim = f.gkTargetZ >= gkStateRef.current.z ? 'dive-left' : 'dive-right';
        }
      }

      const bp = body.translation();
      stadiumFx.ballX = bp.x;
      stadiumFx.ballY = bp.y;
      stadiumFx.ballZ = bp.z;

      // 100% Physical Diving GK Glove/Body Contact Save (Zero RNG!)
      if (!f.saveChecked && bp.x >= HALF_LENGTH - 1.2 && bp.x <= HALF_LENGTH + 0.15) {
        f.saveChecked = true;
        const distZ = Math.abs(bp.z - gkStateRef.current.z);
        const reachZ = 1.28 * (1 + shortGkBonus * 0.2);
        const maxSaveY = 2.28 + shortGkBonus * 0.12;
        if (distZ < reachZ && bp.y >= -0.05 && bp.y <= maxSaveY) {
          body.setLinvel({ x: -8, y: 4, z: (bp.z >= 0 ? 1 : -1) * 7 }, true);
          footballAudio.playKick('pass');
          f.resolved = true;
          onOutcome(0, '🧤 골키퍼 슈퍼 세이브!', f.shotSpeedKmh);
          return;
        }
      }

      // Check Goal & Top-Corner Bonus Rings!
      if (bp.x > HALF_LENGTH + 0.18) {
        f.resolved = true;
        const inGoal = Math.abs(bp.z) < GOAL_HALF_WIDTH - 0.08 && bp.y < GOAL_HEIGHT - 0.05;
        if (inGoal) {
          body.setLinvel({ x: Math.min(6.0, Math.max(2.0, vel.x * 0.3)), y: vel.y * 0.4, z: vel.z * 0.4 }, true);
          footballAudio.playNetSwish();
          footballAudio.playCrowdGoal();
          triggerGoalNetBillow(1, 1.35, bp.y, bp.z);
          const celeb = getSignatureCelebration(kicker, kickerTraits);
          kickerStateRef.current.anim = `celeb-${celeb}`;
          // Check Golden Top-Bins Rings (upper corners!)
          const hitTopCorner = Math.abs(bp.z) > 1.85 && bp.y > 1.35;
          if (hitTopCorner) {
            onOutcome(350, '🏆 원더골 TOP BINS!! (+350 PTS)', f.shotSpeedKmh);
          } else {
            onOutcome(150, '⚽ 환상적인 프리킥 골! (+150 PTS)', f.shotSpeedKmh);
          }
        } else {
          footballAudio.playWhistle('short');
          onOutcome(0, '❌ 골대 벗어남 (MISS)', f.shotSpeedKmh);
        }
        return;
      }

      // Blocked by defensive wall or stopped short
      if (f.timer > 2.6 || (f.timer > 0.45 && vel.x < 1.0)) {
        f.resolved = true;
        onOutcome(0, '🧱 수비벽 차단! (BLOCKED)', f.shotSpeedKmh);
      }
    }
  });

  return (
    <>
      <FkCamera spot={spot} shakeRef={shakeRef} />
      <SoccerBall
        ballBodyRef={ballBodyRef}
        replayModeRef={replayModeRef}
        replayBallPosRef={replayBallPosRef}
        powerTrailRef={powerTrailRef}
      />

      {/* Golden Top-Corner Bonus Target Rings inside Goal */}
      {[-2.55, 2.55].map((tz) => (
        <mesh key={tz} position={[HALF_LENGTH - 0.08, 1.85, tz]} rotation={[0, -Math.PI / 2, 0]}>
          <ringGeometry args={[0.52, 0.68, 24]} />
          <meshBasicMaterial color="#facc15" transparent opacity={0.78} side={THREE.DoubleSide} />
        </mesh>
      ))}

      {/* Live 16-Orb 3D Curved Magnus Trajectory Preview Arc */}
      <group ref={arcGroupRef}>
        {Array.from({ length: 16 }).map((_, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              arcDotRefs.current[idx] = el;
            }}
          >
            <sphereGeometry args={[0.11 - idx * 0.0025, 10, 10]} />
            <meshBasicMaterial color="#e879f9" transparent opacity={0.85 - idx * 0.03} />
          </mesh>
        ))}
      </group>

      {/* Aiming Reticle */}
      <group ref={reticleRef} position={[HALF_LENGTH - 0.12, 1.8, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh>
          <ringGeometry args={[0.28, 0.4, 24]} />
          <meshBasicMaterial color="#00e5a0" transparent opacity={0.92} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <circleGeometry args={[0.09, 12]} />
          <meshBasicMaterial color="#f43f5e" side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Kicker */}
      <HumanoidPlayer
        kit={club.homeKit}
        skinTone={kicker.skinTone}
        hairColor={kicker.hairColor}
        heightCm={kicker.heightCm}
        number={kicker.number}
        playerName={kicker.name}
        preferredFoot={kicker.foot}
        stateRef={kickerStateRef}
      />

      {/* Goalkeeper */}
      <HumanoidPlayer
        kit={oppClub.awayKit}
        skinTone={gk.skinTone}
        hairColor={gk.hairColor}
        heightCm={gk.heightCm}
        number={gk.number}
        playerName={gk.name}
        isGoalkeeper
        stateRef={gkStateRef}
      />

      {/* 3D Defensive Wall + Physical Rapier Colliders */}
      {wallPlayers.map((wp, idx) => (
        <React.Fragment key={`${wp.id}-${roundKey}`}>
          <HumanoidPlayer
            kit={oppClub.awayKit}
            skinTone={wp.skinTone}
            hairColor={wp.hairColor}
            heightCm={wp.heightCm}
            number={wp.number}
            playerName={wp.name}
            stateRef={wallRefs.current[idx]}
          />
          <RigidBody type="fixed" restitution={0.45}>
            <CuboidCollider
              args={[0.26, 0.92, 0.34]}
              position={[wallPositions[idx].x, 0.95, wallPositions[idx].z]}
            />
          </RigidBody>
        </React.Fragment>
      ))}
    </>
  );
};

export const FreeKickMode: React.FC = () => {
  const { setScreen, useRealNames } = useGameStore();
  const [started, setStarted] = useState(false);

  const [leagueId, setLeagueId] = useState<FkLeagueTab>('laliga');
  const [clubId, setClubId] = useState('real-madrid');
  const [kickerId, setKickerId] = useState<string>('');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('night');
  const [infiniteMode, setInfiniteMode] = useState(false);

  const [spotIdx, setSpotIdx] = useState(0);
  const [phase, setPhase] = useState<FkPhase>('aim');
  const [score, setScore] = useState(0);
  const [goals, setGoals] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestScore, setBestScore] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(FK_BEST_KEY) || 0);
    } catch {
      return 0;
    }
  });
  const [roundKey, setRoundKey] = useState(1);
  const windZ = useMemo(() => {
    const seed = Math.sin(roundKey * 12.9898 + spotIdx * 78.233) * 43758.5453;
    const frac = seed - Math.floor(seed);
    return Number(((frac - 0.5) * 2.8).toFixed(1));
  }, [roundKey, spotIdx]);
  const [banner, setBanner] = useState<string | null>(null);
  const [lastSpeed, setLastSpeed] = useState(0);
  const [hudCharge, setHudCharge] = useState(0);
  const [hudKind, setHudKind] = useState<FkShotKind>('finesse');

  const aimRef = useRef({ z: 0, y: 1.75 });
  const chargeRef = useRef<{ active: boolean; value: number; kind: FkShotKind }>({
    active: false,
    value: 0,
    kind: 'finesse',
  });
  const keysRef = useRef<Set<string>>(new Set());

  const clubsInTab = useMemo(
    () => (leagueId === 'icons' ? ICON_CLUBS : leagueId === 'national' ? NATIONAL_CLUBS : LEAGUE_MAP[leagueId].clubs),
    [leagueId]
  );
  const club = useMemo(() => getClubById(clubId), [clubId]);
  const oppClub = useMemo(() => {
    const list = clubsInTab.filter((c) => c.id !== club.id);
    return list[0] ?? getClubById('barcelona');
  }, [clubsInTab, club.id]);

  const sortedKickers = useMemo(
    () =>
      [...club.roster]
        .filter((p) => p.position !== 'GK')
        .sort((a, b) => {
          const aScore = (hasTrait(getPlayerTraits(a), 'dead-ball') ? 25 : 0) + a.stats.sho + a.stats.pas * 0.4;
          const bScore = (hasTrait(getPlayerTraits(b), 'dead-ball') ? 25 : 0) + b.stats.sho + b.stats.pas * 0.4;
          return bScore - aScore;
        }),
    [club]
  );

  const kicker = useMemo(
    () => sortedKickers.find((p) => p.id === kickerId) ?? sortedKickers[0],
    [sortedKickers, kickerId]
  );
  const kickerTraits = useMemo(() => getPlayerTraits(kicker), [kicker]);
  const currentSpot = FK_SPOTS[spotIdx % FK_SPOTS.length];

  useEffect(() => {
    if (!started) return;
    const norm = (code: string, raw: string) =>
      code.startsWith('Key') && code.length === 4 ? code[3].toLowerCase() : raw.toLowerCase();

    const onKeyDown = (e: KeyboardEvent) => {
      const key = norm(e.code, e.key);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      keysRef.current.add(e.code);
      keysRef.current.add(key);

      if (key === 'r' && phase !== 'finished') {
        setSpotIdx((s) => (s + 1) % FK_SPOTS.length);
        setPhase('aim');
        setBanner(null);
        setHudCharge(0);
        aimRef.current = { z: 0, y: 1.75 };
        setRoundKey((k) => k + 1);
        return;
      }

      if (phase !== 'aim') return;

      if (key === 'd' || e.code === 'Space') {
        const kind: FkShotKind =
          keysRef.current.has('c') || keysRef.current.has('shift')
            ? 'power'
            : keysRef.current.has('z')
            ? 'finesse'
            : keysRef.current.has('q')
            ? 'chip'
            : 'direct';
        chargeRef.current = { active: true, value: 0.2, kind };
        setHudKind(kind);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = norm(e.code, e.key);
      keysRef.current.delete(e.code);
      keysRef.current.delete(key);

      if (phase === 'aim' && chargeRef.current.active && (key === 'd' || e.code === 'Space')) {
        chargeRef.current.active = false;
        setPhase('flight');
      }
    };

    const tick = window.setInterval(() => {
      if (phase !== 'aim') return;
      const k = keysRef.current;
      const spd = 0.09;
      if (k.has('ArrowLeft')) aimRef.current.z = Math.max(-GOAL_HALF_WIDTH - 0.5, aimRef.current.z - spd);
      if (k.has('ArrowRight')) aimRef.current.z = Math.min(GOAL_HALF_WIDTH + 0.5, aimRef.current.z + spd);
      if (k.has('ArrowUp')) aimRef.current.y = Math.min(GOAL_HEIGHT + 0.4, aimRef.current.y + spd * 0.65);
      if (k.has('ArrowDown')) aimRef.current.y = Math.max(0.35, aimRef.current.y - spd * 0.65);
      if (chargeRef.current.active) {
        chargeRef.current.value = Math.min(1, chargeRef.current.value + 0.032);
        setHudCharge(chargeRef.current.value);
      }
    }, 20);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [started, phase]);

  const handleOutcome = (pts: number, label: string, speedKmh: number) => {
    setLastSpeed(speedKmh);
    setPhase('result');
    const nextStreak = pts > 0 ? streak + 1 : 0;
    const bonusPts = pts > 0 && nextStreak >= 2 ? pts + nextStreak * 50 : pts;
    const nextScore = score + bonusPts;
    setScore(nextScore);
    setStreak(nextStreak);
    if (pts > 0) {
      setGoals((g) => g + 1);
      useGameStore.getState().addFcCoins(pts >= 300 ? 3500 : 1500);
      footballAudio.playGoalRoar();
      broadcastCommentary.trigger('goal', {
        player: getPlayerName(kicker, useRealNames),
        speedKmh,
      });
    } else if (label.includes('세이브')) {
      broadcastCommentary.trigger('save', { player: '골키퍼' });
    }
    if (nextScore > bestScore) {
      setBestScore(nextScore);
      try {
        localStorage.setItem(FK_BEST_KEY, String(nextScore));
      } catch {
        // ignore
      }
    }
    setBanner(nextStreak >= 2 && pts > 0 ? `${label} 🔥 ${nextStreak}연속 콤보!` : label);

    window.setTimeout(() => {
      if (!infiniteMode && spotIdx + 1 >= FK_SPOTS.length) {
        setPhase('finished');
        useGameStore.getState().addFcCoins(15000);
        footballAudio.playUpgradeSuccess();
        setBanner(`🏆 챌린지 완료! 최종 점수 ${nextScore} PTS (+15,000 BP 완주 보너스!)`);
      } else {
        setSpotIdx((s) => (s + 1) % FK_SPOTS.length);
        aimRef.current = { z: 0, y: 1.75 };
        chargeRef.current = { active: false, value: 0, kind: 'finesse' };
        setHudCharge(0);
        setBanner(null);
        setPhase('aim');
        setRoundKey((k) => k + 1);
      }
    }, 2200);
  };

  const startFreeKickChallenge = () => {
    setSpotIdx(0);
    setScore(0);
    setGoals(0);
    setStreak(0);
    setBanner(null);
    setHudCharge(0);
    aimRef.current = { z: 0, y: 1.75 };
    setPhase('aim');
    setRoundKey((k) => k + 1);
    setStarted(true);
  };

  if (!started) {
    return (
      <div className="flex h-full w-full flex-col overflow-y-auto bg-[#070b12] p-6">
        <div className="mx-auto w-full max-w-5xl">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setScreen('home')}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" /> 메인 메뉴
            </button>
            <h2 className="flex items-center gap-2 text-xl font-black text-white">
              <Target className="h-5 w-5 text-fuchsia-400" /> 프리킥 챌린지 모드 (FREE KICK MASTER)
            </h2>
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-xs font-black text-amber-300">
              최고 기록: {bestScore} PTS
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Club Picker */}
            <div className="rounded-2xl border border-white/10 bg-[#0d1526] p-5">
              <div className="text-xs font-black text-fuchsia-400">1. 소속 리그 & 구단 선택</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {LEAGUES.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => {
                      setLeagueId(l.id);
                      setClubId(l.clubs[0].id);
                      setKickerId('');
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      leagueId === l.id ? 'bg-fuchsia-500 text-white' : 'bg-white/5 text-slate-300'
                    }`}
                  >
                    {getLeagueName(l, useRealNames).split(' ')[0]}
                  </button>
                ))}
                <button
                  onClick={() => {
                    setLeagueId('national');
                    setClubId(NATIONAL_CLUBS[0].id);
                    setKickerId('');
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    leagueId === 'national' ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-amber-200'
                  }`}
                >
                  🌍 국가대표
                </button>
                <button
                  onClick={() => {
                    setLeagueId('icons');
                    setClubId(ICON_CLUBS[0].id);
                    setKickerId('');
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-black ${
                    leagueId === 'icons'
                      ? 'bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950'
                      : 'border border-amber-400/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  👑 아이콘
                </button>
              </div>
              <div className="mt-3 grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                {clubsInTab.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setClubId(c.id);
                      setKickerId('');
                    }}
                    className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-bold ${
                      clubId === c.id
                        ? 'border-fuchsia-400 bg-fuchsia-500/15 text-white'
                        : 'border-white/5 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="h-4 w-1.5 rounded-full" style={{ backgroundColor: c.emblemColor }} />
                    <span className="truncate">
                      {NATIONAL_FLAG_MAP[c.id] ? `${NATIONAL_FLAG_MAP[c.id]} ` : ''}
                      {getClubName(c, useRealNames)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Kicker Picker with Portraits & Traits */}
            <div className="rounded-2xl border border-white/10 bg-[#0d1526] p-5">
              <div className="text-xs font-black text-emerald-400">2. 프리킥 전담 키커 선택</div>
              <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {sortedKickers.map((p) => {
                  const active = p.id === kicker.id;
                  const trs = getPlayerTraits(p);
                  return (
                    <button
                      key={p.id}
                      onClick={() => setKickerId(p.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/15'
                          : 'border-white/5 bg-white/5 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <PlayerPortrait player={p} club={club} size="xs" />
                        <div>
                          <div className="text-xs font-black text-white">
                            #{p.number} {getPlayerName(p, useRealNames)}{' '}
                            <span className="text-[10px] text-sky-300">{p.position}</span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            {trs.map((tid) => (
                              <span
                                key={tid}
                                className={`rounded border px-1 py-0.2 text-[9px] font-bold ${TRAIT_MAP[tid].bgClass}`}
                              >
                                {TRAIT_MAP[tid].icon} {TRAIT_MAP[tid].name}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono text-[11px] font-bold text-amber-300">
                        SHO {p.stats.sho}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0d1526] p-4">
            <div className="flex gap-2">
              <button
                onClick={() => setInfiniteMode(false)}
                className={`rounded-lg px-3.5 py-2 text-xs font-black ${
                  !infiniteMode ? 'bg-fuchsia-500 text-white' : 'bg-white/5 text-slate-300'
                }`}
              >
                🏆 10라운드 스코어 챌린지
              </button>
              <button
                onClick={() => setInfiniteMode(true)}
                className={`rounded-lg px-3.5 py-2 text-xs font-black ${
                  infiniteMode ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300'
                }`}
              >
                ♾️ 무한 프리킥 연습
              </button>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setTimeOfDay('day')}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  timeOfDay === 'day' ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-slate-300'
                }`}
              >
                <Sun className="h-3.5 w-3.5" /> 주간
              </button>
              <button
                onClick={() => setTimeOfDay('night')}
                className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  timeOfDay === 'night' ? 'bg-indigo-500 text-white' : 'bg-white/5 text-slate-300'
                }`}
              >
                <Moon className="h-3.5 w-3.5" /> 야간
              </button>
            </div>
          </div>

          <div className="mt-6 flex justify-center">
            <button
              onClick={startFreeKickChallenge}
              className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-500 to-purple-600 px-12 py-4 text-base font-black text-white shadow-xl hover:brightness-110"
            >
              <Play className="h-5 w-5 fill-white" /> 프리킥 챌린지 시작!
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 45, near: 0.3, far: 380, position: [24, 3.6, 0] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
      >
        <Suspense fallback={null}>
          <Physics key={roundKey} gravity={[0, -9.81, 0]} timeStep={1 / 60}>
            <Stadium
              timeOfDay={timeOfDay}
              homeColor={club.emblemColor}
              awayColor={oppClub.emblemColor}
              homeShort={club.shortName}
              awayShort="WALL"
            />
            <FreeKick3DEngine
              club={club}
              oppClub={oppClub}
              kicker={kicker}
              kickerTraits={kickerTraits}
              spot={currentSpot}
              phase={phase}
              aimRef={aimRef}
              chargeRef={chargeRef}
              windZ={windZ}
              roundKey={roundKey}
              onOutcome={handleOutcome}
            />
          </Physics>
          <BroadcastPostFX timeOfDay={timeOfDay} />
        </Suspense>
      </Canvas>

      {/* FREE KICK HUD */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5">
        <div className="flex items-start justify-between">
          <div className="rounded-2xl border border-fuchsia-400/30 bg-[#090e1a]/92 p-3.5 shadow-2xl backdrop-blur">
            <div className="flex items-center gap-2 text-[11px] font-black text-fuchsia-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {infiniteMode
                  ? `무한 프리킥 연습 · ${currentSpot.label}`
                  : `ROUND ${spotIdx + 1} / ${FK_SPOTS.length} · ${currentSpot.label}`}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-5">
              <div>
                <div className="text-[10px] text-slate-400">SCORE</div>
                <div className="font-mono text-2xl font-black text-amber-300">{score}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">GOALS</div>
                <div className="font-mono text-2xl font-black text-emerald-400">{goals}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">BEST</div>
                <div className="font-mono text-xl font-black text-slate-300">{bestScore}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-400">WIND</div>
                <div className="font-mono text-sm font-black text-sky-300">
                  {Math.abs(windZ) < 0.2
                    ? '무풍 0.0'
                    : windZ > 0
                    ? `➡️ ${windZ.toFixed(1)}m/s`
                    : `⬅️ ${Math.abs(windZ).toFixed(1)}m/s`}
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={() => setScreen('home')}
            className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#090e1a]/85 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" /> 나가기
          </button>
        </div>

        <div className="flex flex-col items-center gap-3">
          {banner && (
            <div className="animate-goal-flash rounded-2xl border border-amber-400/40 bg-[#080f1d]/92 px-10 py-4 text-center shadow-2xl backdrop-blur">
              <div className="text-3xl font-black text-white">{banner}</div>
              {lastSpeed > 0 && phase === 'result' && (
                <div className="mt-1 font-mono text-xs font-bold text-sky-300">
                  구속: {lastSpeed} km/h
                </div>
              )}
            </div>
          )}

          {phase === 'finished' && (
            <div className="pointer-events-auto flex gap-3">
              <button
                onClick={startFreeKickChallenge}
                className="flex items-center gap-2 rounded-xl bg-fuchsia-500 px-6 py-3 text-sm font-black text-white hover:bg-fuchsia-400"
              >
                <RotateCcw className="h-4 w-4" /> 다시 도전하기
              </button>
              <button
                onClick={() => setStarted(false)}
                className="rounded-xl bg-white/15 px-5 py-3 text-sm font-bold text-white hover:bg-white/25"
              >
                키커 변경
              </button>
            </div>
          )}
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-[#090e1a]/92 p-3.5 shadow-xl backdrop-blur">
            <PlayerPortrait player={kicker} club={club} size="md" />
            <div>
              <div className="text-[11px] font-black text-fuchsia-300">
                {getClubName(club, useRealNames)} 전담 키커
              </div>
              <div className="text-base font-black text-white">
                {getPlayerName(kicker, useRealNames)}
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {kickerTraits.map((tid) => (
                  <span
                    key={tid}
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-black ${TRAIT_MAP[tid].bgClass}`}
                  >
                    {TRAIT_MAP[tid].icon} {TRAIT_MAP[tid].name}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="w-96 rounded-2xl border border-white/15 bg-[#090e1a]/92 p-3.5 text-xs backdrop-blur">
            <div className="font-bold text-slate-200">
              방향키 과녁 조준 → <strong>Z+D</strong>(감아차기) · <strong>C+D</strong>(어뢰/무회전 파워) ·{' '}
              <strong>D</strong>(직접 슛) · <strong>Q+D</strong>(칩) · <strong>R</strong>(스팟 변경)
            </div>
            <div className="mt-1 text-[11px] text-amber-300">
              🟡 상단 코너 황금 링 명중 시 보너스 <strong>+350 PTS (TOP BINS!)</strong>
            </div>
            <div className="mt-2 flex justify-between text-[11px] font-bold text-sky-300">
              <span>파워 게이지 ({hudKind.toUpperCase()})</span>
              <span className="font-mono">{Math.round(hudCharge * 100)}%</span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all ${
                  hudKind === 'power'
                    ? 'bg-orange-500'
                    : hudKind === 'finesse'
                    ? 'bg-sky-400'
                    : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.round(hudCharge * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

