import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics, RapierRigidBody } from '@react-three/rapier';
import { ArrowLeft, Play, RotateCcw, Sun, Moon, Trophy } from 'lucide-react';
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
  DifficultyId,
  LeagueId,
  PlayerData,
  TimeOfDay,
} from '../../types/game';
import {
  BALL_RADIUS,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  HALF_LENGTH,
  PENALTY_SPOT_DIST,
} from '../../systems/physics/ballPhysics';
import { getPlayerTraits, getSignatureCelebration, TRAIT_MAP } from '../../systems/traits/playerTraits';
import { footballAudio } from '../../systems/audio/soundEffects';
import { broadcastCommentary } from '../../systems/audio/commentaryEngine';
import { stadiumFx, triggerGoalNetBillow, triggerPostVibration } from '../../systems/stadiumFx';

type PkLeagueTab = LeagueId | 'national' | 'icons';
import { Stadium } from '../canvas/Stadium';
import { BroadcastPostFX } from '../canvas/BroadcastPostFX';
import { HumanoidPlayer, HumanoidRenderState } from '../entities/HumanoidPlayer';
import { SoccerBall } from '../entities/SoccerBall';
import { PlayerPortrait } from '../ui/PlayerPortrait';

type TurnPhase = 'aim' | 'flight' | 'result' | 'finished';
type ShotKind = 'normal' | 'finesse' | 'power' | 'panenka';
type DiveDir = -1 | 0 | 1; // -1: Left (-Z), 0: Center, +1: Right (+Z)

const SPOT_X = HALF_LENGTH - PENALTY_SPOT_DIST; // 41.5
const GK_X = HALF_LENGTH - 0.55; // 51.95

interface Penalty3DProps {
  kickerClub: ClubData;
  gkClub: ClubData;
  kicker: PlayerData;
  gk: PlayerData;
  isUserAttacking: boolean;
  phase: TurnPhase;
  aimRef: React.MutableRefObject<{ z: number; y: number }>;
  chargeRef: React.MutableRefObject<{ active: boolean; value: number; kind: ShotKind }>;
  userDiveRef: React.MutableRefObject<DiveDir>;
  timeOfDay: TimeOfDay;
  difficulty: DifficultyId;
  isHighPressure: boolean;
  roundKey: number;
  onOutcome: (scored: boolean, saved: boolean, speedKmh: number) => void;
}

function PenaltyCamera({
  isUserAttacking,
  isHighPressure,
  shakeRef,
}: {
  isUserAttacking: boolean;
  isHighPressure: boolean;
  shakeRef: React.MutableRefObject<number>;
}) {
  const { camera } = useThree();
  const desired = useRef(new THREE.Vector3(31, 4.4, 0));
  const look = useRef(new THREE.Vector3(52.5, 1.3, 0));

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const zoomIn = isHighPressure ? 1.55 : 0;
    if (isUserAttacking) {
      desired.current.set(32.5 + zoomIn, isHighPressure ? 3.45 : 3.8, 0);
      look.current.set(52.5, 1.35, 0);
    } else {
      // Goalkeeper perspective slightly behind kicker/box side so user clearly reads AI run-up & shot!
      desired.current.set(34.5 + zoomIn * 0.7, isHighPressure ? 4.2 : 4.6, 0);
      look.current.set(52.5, 1.2, 0);
    }
    camera.position.lerp(desired.current, Math.min(1, dt * 6));
    if (shakeRef.current > 0.01) {
      shakeRef.current = Math.max(0, shakeRef.current - dt * 3.5);
      camera.position.x += (Math.random() - 0.5) * shakeRef.current * 0.6;
      camera.position.y += (Math.random() - 0.5) * shakeRef.current * 0.6;
    }
    camera.lookAt(look.current);
  });
  return null;
}

const Penalty3DEngine: React.FC<Penalty3DProps> = ({
  kickerClub,
  gkClub,
  kicker,
  gk,
  isUserAttacking,
  phase,
  aimRef,
  chargeRef,
  userDiveRef,
  difficulty,
  isHighPressure,
  roundKey,
  onOutcome,
}) => {
  const ballBodyRef = useRef<RapierRigidBody | null>(null);
  const replayModeRef = useRef(false);
  const replayBallPosRef = useRef<[number, number, number]>([SPOT_X, BALL_RADIUS, 0]);
  const powerTrailRef = useRef<{ timer: number; kind: BallTrailKind }>({ timer: 0, kind: 'none' });
  const shakeRef = useRef(0);
  const reticleRef = useRef<THREE.Group>(null);

  const kickerStateRef = useRef<HumanoidRenderState>({
    x: SPOT_X - 2.6,
    y: 0,
    z: 0,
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
    x: GK_X,
    y: 0,
    z: 0,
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

  const flightRef = useRef<{
    launched: boolean;
    resolved: boolean;
    timer: number;
    gkTargetZ: number;
    aiWaitTimer: number;
    shotSpeedKmh: number;
    curveAccel: number;
    saveChecked: boolean;
  }>({
    launched: false,
    resolved: false,
    timer: 0,
    gkTargetZ: 0,
    aiWaitTimer: 1.45,
    shotSpeedKmh: 0,
    curveAccel: 0,
    saveChecked: false,
  });

  // Reset positions cleanly on every new kick round
  useEffect(() => {
    flightRef.current = {
      launched: false,
      resolved: false,
      timer: 0,
      gkTargetZ: 0,
      aiWaitTimer: 1.35 + Math.random() * 0.45,
      shotSpeedKmh: 0,
      curveAccel: 0,
      saveChecked: false,
    };
    kickerStateRef.current.x = SPOT_X - 2.6;
    kickerStateRef.current.z = 0;
    kickerStateRef.current.rotY = Math.PI / 2;
    kickerStateRef.current.anim = 'idle';
    kickerStateRef.current.isControlled = isUserAttacking;

    gkStateRef.current.x = GK_X;
    gkStateRef.current.z = 0;
    gkStateRef.current.rotY = -Math.PI / 2;
    gkStateRef.current.anim = isUserAttacking ? 'gk-taunt' : 'idle';
    gkStateRef.current.isControlled = !isUserAttacking;

    powerTrailRef.current = { timer: 0, kind: 'none' };
    if (ballBodyRef.current) {
      ballBodyRef.current.setTranslation({ x: SPOT_X, y: BALL_RADIUS + 0.04, z: 0 }, true);
      ballBodyRef.current.setLinvel({ x: 0, y: 0, z: 0 }, true);
      ballBodyRef.current.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }, [roundKey, isUserAttacking]);

  const firePenaltyShot = (targetZ: number, targetY: number, power: number, kind: ShotKind) => {
    const body = ballBodyRef.current;
    if (!body) return;
    const f = flightRef.current;
    f.launched = true;
    f.timer = 0;

    // Slight realistic scatter if overpowered (> 0.92)
    const overPowerJitter = power > 0.92 ? (Math.random() - 0.5) * 1.4 : 0;
    const finalZ = targetZ + overPowerJitter;
    const finalY = Math.max(0.25, Math.min(GOAL_HEIGHT + 0.75, targetY + (power > 0.94 ? 0.5 : 0)));

    const baseSpeed =
      kind === 'power'
        ? 38 + power * 24
        : kind === 'panenka'
        ? 13.5 + power * 3.5
        : kind === 'finesse'
        ? 26 + power * 11
        : 28 + power * 14;

    const dx = HALF_LENGTH - SPOT_X;
    const dz = finalZ;
    const dist = Math.hypot(dx, dz);
    const tFlight = dist / baseSpeed;
    // Exact ballistic vy so ball hits targetY at goal line (accounting for g=9.81)
    const gravity = 9.81;
    const vy =
      kind === 'panenka'
        ? (finalY - BALL_RADIUS + 0.5 * gravity * tFlight * tFlight) / tFlight + 1.1
        : (finalY - BALL_RADIUS + 0.5 * gravity * tFlight * tFlight) / tFlight;

    const vx = (dx / dist) * baseSpeed;
    const vz = (dz / dist) * baseSpeed;

    body.setTranslation({ x: SPOT_X + 0.2, y: BALL_RADIUS + 0.05, z: 0 }, true);
    body.setLinvel({ x: vx, y: vy, z: vz }, true);
    body.setAngvel({ x: vz * 0.5, y: kind === 'finesse' ? -Math.sign(finalZ || 1) * 8 : 0, z: -vx * 0.5 }, true);

    f.curveAccel = kind === 'finesse' ? -Math.sign(finalZ || 1) * 2.6 : 0;
    f.shotSpeedKmh = Math.round(Math.hypot(vx, vy, vz) * 3.6);

    kickerStateRef.current.x = SPOT_X - 0.45;
    kickerStateRef.current.anim = 'kick';

    if (kind === 'power') {
      footballAudio.playKick('power');
      powerTrailRef.current = { timer: 1.5, kind: 'torpedo' };
      shakeRef.current = 1.1;
    } else if (kind === 'finesse') {
      footballAudio.playKick('shoot');
      powerTrailRef.current = { timer: 1.1, kind: 'finesse' };
    } else if (kind === 'panenka') {
      footballAudio.playKick('chip');
    } else {
      footballAudio.playKick('shoot');
    }

    // Decide GK dive target!
    if (isUserAttacking) {
      const smartProb =
        difficulty === 'worldclass'
          ? 0.58
          : difficulty === 'professional'
          ? 0.44
          : difficulty === 'amateur'
          ? 0.34
          : 0.24;
      const guessedRight = Math.random() < smartProb;
      if (guessedRight) {
        f.gkTargetZ = THREE.MathUtils.clamp(finalZ, -GOAL_HALF_WIDTH + 0.45, GOAL_HALF_WIDTH - 0.45);
      } else {
        const dirs = [-2.6, 0, 2.6];
        f.gkTargetZ = dirs[Math.floor(Math.random() * dirs.length)];
      }
    } else {
      // User controls GK dive (-1 left, 0 center, +1 right)!
      f.gkTargetZ = userDiveRef.current * 2.65;
    }
    gkStateRef.current.anim = Math.abs(f.gkTargetZ) > 0.6 ? 'dive' : 'idle';
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(0.04, rawDt);
    const f = flightRef.current;
    const body = ballBodyRef.current;

    // Reticle visible only when User is aiming + GK Mind-Games Taunt swaying on goal line!
    if (reticleRef.current) {
      reticleRef.current.visible = isUserAttacking && phase === 'aim' && !f.launched;
      if (reticleRef.current.visible) {
        reticleRef.current.position.set(HALF_LENGTH - 0.1, aimRef.current.y, aimRef.current.z);
      }
    }
    if (phase === 'aim' && !f.launched) {
      if (isUserAttacking) {
        // AI GK taunts & sways left/right on the goal line to psych out the kicker!
        gkStateRef.current.anim = 'gk-taunt';
        gkStateRef.current.z = Math.sin(performance.now() * 0.0052) * 1.1;
        // Subtle kicker gaze/body shift toward aim direction
        kickerStateRef.current.rotY = Math.PI / 2 - aimRef.current.z * 0.045;
      }
    }

    // Update power charge UI on kicker's feet
    kickerStateRef.current.powerCharge = isUserAttacking && chargeRef.current.active ? chargeRef.current.value : 0;
    kickerStateRef.current.powerAction =
      chargeRef.current.kind === 'power'
        ? 'power-shot'
        : chargeRef.current.kind === 'finesse'
        ? 'finesse'
        : chargeRef.current.kind === 'panenka'
        ? 'chip-shot'
        : 'shoot';

    // When User released shot key (phase transitions to 'flight')
    if (phase === 'flight' && !f.launched && isUserAttacking) {
      firePenaltyShot(
        aimRef.current.z,
        aimRef.current.y,
        chargeRef.current.value,
        chargeRef.current.kind
      );
    }

    // AI Kicker run-up & automatic shot when User is Goalkeeper!
    if (!isUserAttacking && phase === 'aim' && !f.launched) {
      f.aiWaitTimer -= dt;
      if (f.aiWaitTimer < 0.55) {
        kickerStateRef.current.x = THREE.MathUtils.lerp(kickerStateRef.current.x, SPOT_X - 0.5, dt * 6);
        kickerStateRef.current.anim = 'jog';
      }
      if (f.aiWaitTimer <= 0) {
        const aiZ = (Math.random() - 0.5) * (GOAL_HALF_WIDTH * 1.75);
        const aiY = 0.45 + Math.random() * 1.7;
        const aiKind: ShotKind = Math.random() < 0.25 ? 'power' : Math.random() < 0.45 ? 'finesse' : 'normal';
        firePenaltyShot(aiZ, aiY, 0.55 + Math.random() * 0.3, aiKind);
      }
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

    // Animate GK diving toward gkTargetZ & evaluate 100% physical save / goal!
    if (f.launched && !f.resolved && body) {
      f.timer += dt;
      // Subtle finesse curl
      if (Math.abs(f.curveAccel) > 0.1) {
        body.applyImpulse({ x: 0, y: 0, z: f.curveAccel * 0.45 * dt }, true);
      }

      const shortGkBonus = THREE.MathUtils.clamp((194 - gk.heightCm) / 14, 0, 1.2);
      gkStateRef.current.z = THREE.MathUtils.lerp(
        gkStateRef.current.z,
        f.gkTargetZ,
        Math.min(1, dt * (7.8 + shortGkBonus * 1.8))
      );
      if (Math.abs(f.gkTargetZ) > 0.35 && gkStateRef.current.anim !== 'gk-roar') {
        gkStateRef.current.anim = f.gkTargetZ > 0 ? 'dive-left' : 'dive-right';
      }
      const bp = body.translation();
      stadiumFx.ballX = bp.x;
      stadiumFx.ballY = bp.y;
      stadiumFx.ballZ = bp.z;

      // 100% Physical Diving GK Glove Contact Save (Zero RNG + Short GK Dive Reach Boost!)
      if (!f.saveChecked && bp.x >= GK_X - 0.7 && bp.x <= HALF_LENGTH + 0.2) {
        f.saveChecked = true;
        const distZ = Math.abs(bp.z - gkStateRef.current.z);
        const reach = (isUserAttacking ? 1.32 : 1.62) * (1 + shortGkBonus * 0.18);
        const maxSaveY = 2.32 + shortGkBonus * 0.12;
        if (distZ < reach && bp.y >= -0.05 && bp.y <= maxSaveY) {
          // SAVED! Deflect ball away!
          body.setLinvel(
            {
              x: -9 - Math.random() * 4,
              y: 4 + Math.random() * 2,
              z: (bp.z >= 0 ? 1 : -1) * 7,
            },
            true
          );
          footballAudio.playKick('pass');
          footballAudio.playCrowdGoal();
          gkStateRef.current.anim = 'gk-roar'; // GK fist-pump roar after PK save!
          kickerStateRef.current.anim = 'disappointed';
          f.resolved = true;
          onOutcome(false, true, f.shotSpeedKmh);
          return;
        }
      }

      // Goal check
      if (bp.x > HALF_LENGTH + 0.18) {
        f.resolved = true;
        const isGoal = Math.abs(bp.z) < GOAL_HALF_WIDTH - 0.08 && bp.y < GOAL_HEIGHT - 0.05;
        if (isGoal) {
          const vel = body.linvel();
          body.setLinvel({ x: Math.min(6.0, Math.max(2.0, vel.x * 0.3)), y: vel.y * 0.4, z: vel.z * 0.4 }, true);
          footballAudio.playNetSwish();
          footballAudio.playCrowdGoal();
          triggerGoalNetBillow(1, 1.35, bp.y, bp.z);
          gkStateRef.current.anim = 'gk-frustrated';
          const traits = getPlayerTraits(kicker);
          const celeb = getSignatureCelebration(kicker, traits);
          kickerStateRef.current.anim = `celeb-${celeb}`;
        } else {
          if (Math.abs(Math.abs(bp.z) - GOAL_HALF_WIDTH) < 0.55 || Math.abs(bp.y - GOAL_HEIGHT) < 0.45) {
            footballAudio.playPostHit();
            triggerPostVibration(1, 1.25);
          }
          footballAudio.playCrowdOoh();
          footballAudio.playWhistle('short');
          kickerStateRef.current.anim = 'disappointed';
        }
        onOutcome(isGoal, false, f.shotSpeedKmh);
        return;
      }

      if (f.timer > 2.4) {
        f.resolved = true;
        onOutcome(false, false, f.shotSpeedKmh);
      }
    }
  });

  return (
    <>
      <PenaltyCamera
        isUserAttacking={isUserAttacking}
        isHighPressure={isHighPressure}
        shakeRef={shakeRef}
      />
      <SoccerBall
        ballBodyRef={ballBodyRef}
        replayModeRef={replayModeRef}
        replayBallPosRef={replayBallPosRef}
        powerTrailRef={powerTrailRef}
      />

      {/* Glowing 3D Goal Target Reticle */}
      <group ref={reticleRef} position={[HALF_LENGTH - 0.1, 1.3, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh>
          <ringGeometry args={[0.34, 0.46, 24]} />
          <meshBasicMaterial color="#00e5a0" transparent opacity={0.92} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <circleGeometry args={[0.1, 14]} />
          <meshBasicMaterial color="#facc15" side={THREE.DoubleSide} />
        </mesh>
      </group>

      <HumanoidPlayer
        kit={kickerClub.homeKit}
        skinTone={kicker.skinTone}
        hairColor={kicker.hairColor}
        heightCm={kicker.heightCm}
        number={kicker.number}
        playerName={kicker.name}
        preferredFoot={kicker.foot}
        stateRef={kickerStateRef}
      />

      <HumanoidPlayer
        kit={gkClub.awayKit}
        skinTone={gk.skinTone}
        hairColor={gk.hairColor}
        heightCm={gk.heightCm}
        number={gk.number}
        playerName={gk.name}
        isGoalkeeper
        stateRef={gkStateRef}
      />
    </>
  );
};

export const PenaltyShootoutMode: React.FC = () => {
  const { setScreen, useRealNames } = useGameStore();
  const [started, setStarted] = useState(false);

  // Setup state
  const [myLeague, setMyLeague] = useState<PkLeagueTab>('epl');
  const [oppLeague, setOppLeague] = useState<PkLeagueTab>('laliga');
  const [myClubId, setMyClubId] = useState('arsenal');
  const [oppClubId, setOppClubId] = useState('real-madrid');
  const [difficulty, setDifficulty] = useState<DifficultyId>('professional');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('night');

  // Shootout state
  const [isUserAttacking, setIsUserAttacking] = useState(true);
  const [phase, setPhase] = useState<TurnPhase>('aim');
  const [myResults, setMyResults] = useState<Array<'goal' | 'miss'>>([]);
  const [oppResults, setOppResults] = useState<Array<'goal' | 'miss'>>([]);
  const [roundKey, setRoundKey] = useState(1);
  const [banner, setBanner] = useState<string | null>(null);
  const [lastSpeed, setLastSpeed] = useState<number>(0);
  const [userDiveLabel, setUserDiveLabel] = useState<string>('정면 대기 (← / ↑ / → 선택)');
  const [winner, setWinner] = useState<'me' | 'opp' | null>(null);
  const [hudCharge, setHudCharge] = useState(0);
  const [hudKind, setHudKind] = useState<ShotKind>('normal');

  const aimRef = useRef({ z: 0, y: 1.25 });
  const chargeRef = useRef<{ active: boolean; value: number; kind: ShotKind }>({
    active: false,
    value: 0,
    kind: 'normal',
  });
  const userDiveRef = useRef<DiveDir>(0);
  const keysRef = useRef<Set<string>>(new Set());

  const myClub = useMemo(() => getClubById(myClubId), [myClubId]);
  const oppClub = useMemo(() => getClubById(oppClubId), [oppClubId]);

  const myKickers = useMemo(
    () => [...myClub.roster].filter((p) => p.position !== 'GK').sort((a, b) => b.stats.sho - a.stats.sho),
    [myClub]
  );
  const oppKickers = useMemo(
    () => [...oppClub.roster].filter((p) => p.position !== 'GK').sort((a, b) => b.stats.sho - a.stats.sho),
    [oppClub]
  );
  const myGk = useMemo(() => myClub.roster.find((p) => p.position === 'GK') ?? myClub.roster[0], [myClub]);
  const oppGk = useMemo(() => oppClub.roster.find((p) => p.position === 'GK') ?? oppClub.roster[0], [oppClub]);

  const currentKicker = isUserAttacking
    ? myKickers[myResults.length % myKickers.length]
    : oppKickers[oppResults.length % oppKickers.length];
  const currentGk = isUserAttacking ? oppGk : myGk;

  // Aiming + Charging + GK Dive Keyboard Loop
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

      if (phase !== 'aim') return;

      if (!isUserAttacking) {
        // User chooses GK dive direction!
        if (e.code === 'ArrowLeft') {
          userDiveRef.current = -1;
          setUserDiveLabel('⬅️ 왼쪽 다이빙 예약!');
        } else if (e.code === 'ArrowRight') {
          userDiveRef.current = 1;
          setUserDiveLabel('➡️ 오른쪽 다이빙 예약!');
        } else if (e.code === 'ArrowUp' || e.code === 'Space') {
          userDiveRef.current = 0;
          setUserDiveLabel('⬆️ 정면 수비 예약!');
        }
        return;
      }

      if (key === 'd' || e.code === 'Space') {
        const kind: ShotKind =
          keysRef.current.has('c') || keysRef.current.has('shift')
            ? 'power'
            : keysRef.current.has('z')
            ? 'finesse'
            : keysRef.current.has('q')
            ? 'panenka'
            : 'normal';
        chargeRef.current = { active: true, value: 0.18, kind };
        setHudKind(kind);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = norm(e.code, e.key);
      keysRef.current.delete(e.code);
      keysRef.current.delete(key);

      if (isUserAttacking && phase === 'aim' && chargeRef.current.active && (key === 'd' || e.code === 'Space')) {
        chargeRef.current.active = false;
        setPhase('flight');
      }
    };

    const tick = window.setInterval(() => {
      if (phase !== 'aim') return;
      if (isUserAttacking) {
        const k = keysRef.current;
        const speed = 0.095;
        // Looking from +X toward +52.5: Left arrow -> -Z, Right arrow -> +Z
        if (k.has('ArrowLeft')) aimRef.current.z = Math.max(-GOAL_HALF_WIDTH + 0.2, aimRef.current.z - speed);
        if (k.has('ArrowRight')) aimRef.current.z = Math.min(GOAL_HALF_WIDTH - 0.2, aimRef.current.z + speed);
        if (k.has('ArrowUp')) aimRef.current.y = Math.min(GOAL_HEIGHT - 0.18, aimRef.current.y + speed * 0.7);
        if (k.has('ArrowDown')) aimRef.current.y = Math.max(0.28, aimRef.current.y - speed * 0.7);
        if (chargeRef.current.active) {
          chargeRef.current.value = Math.min(1, chargeRef.current.value + 0.032);
          setHudCharge(chargeRef.current.value);
        }
      }
    }, 20);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [started, phase, isUserAttacking]);

  const checkWinner = (nextMy: Array<'goal' | 'miss'>, nextOpp: Array<'goal' | 'miss'>): 'me' | 'opp' | null => {
    const myScore = nextMy.filter((r) => r === 'goal').length;
    const oppScore = nextOpp.filter((r) => r === 'goal').length;
    const myRem = Math.max(0, 5 - nextMy.length);
    const oppRem = Math.max(0, 5 - nextOpp.length);

    if (nextMy.length <= 5 && nextOpp.length <= 5) {
      if (myScore > oppScore + oppRem) return 'me';
      if (oppScore > myScore + myRem) return 'opp';
      if (nextMy.length === 5 && nextOpp.length === 5 && myScore !== oppScore) {
        return myScore > oppScore ? 'me' : 'opp';
      }
      return null;
    }
    // Sudden death (after 5 kicks each, compare when equal kicks taken)
    if (nextMy.length === nextOpp.length && myScore !== oppScore) {
      return myScore > oppScore ? 'me' : 'opp';
    }
    return null;
  };

  const handleOutcome = (scored: boolean, saved: boolean, speedKmh: number) => {
    setLastSpeed(speedKmh);
    setPhase('result');
    if (scored) {
      footballAudio.playGoalRoar();
      broadcastCommentary.trigger('goal', {
        player: getPlayerName(currentKicker, useRealNames),
        speedKmh,
      });
    } else if (saved) {
      broadcastCommentary.trigger('save', {
        player: getPlayerName(currentGk, useRealNames),
      });
    }
    setBanner(
      scored
        ? '⚽ GOAL!!'
        : saved
        ? '🧤 SUPER SAVE!!'
        : '❌ 실축! (MISS)'
    );

    const nextMy = isUserAttacking ? [...myResults, scored ? 'goal' : 'miss'] as Array<'goal' | 'miss'> : myResults;
    const nextOpp = !isUserAttacking ? [...oppResults, scored ? 'goal' : 'miss'] as Array<'goal' | 'miss'> : oppResults;
    if (isUserAttacking) setMyResults(nextMy);
    else setOppResults(nextOpp);

    const win = checkWinner(nextMy, nextOpp);
    window.setTimeout(() => {
      if (win) {
        setWinner(win);
        setPhase('finished');
        if (win === 'me') {
          useGameStore.getState().addFcCoins(20000);
          footballAudio.playUpgradeSuccess();
          setBanner('🏆 승부차기 우승!! (+20,000 BP 획득!)');
        } else {
          useGameStore.getState().addFcCoins(5000);
          setBanner('아쉽게 패배했습니다 (+5,000 BP 참가 보상)');
        }
      } else {
        setIsUserAttacking((prev) => !prev);
        aimRef.current = { z: 0, y: 1.25 };
        chargeRef.current = { active: false, value: 0, kind: 'normal' };
        userDiveRef.current = 0;
        setHudCharge(0);
        setUserDiveLabel('정면 대기 (← / ↑ / → 선택)');
        setBanner(null);
        setPhase('aim');
        setRoundKey((k) => k + 1);
      }
    }, 2200);
  };

  const startNewShootout = () => {
    setMyResults([]);
    setOppResults([]);
    setIsUserAttacking(true);
    setWinner(null);
    setBanner(null);
    setPhase('aim');
    setHudCharge(0);
    aimRef.current = { z: 0, y: 1.25 };
    setRoundKey((k) => k + 1);
    setStarted(true);
  };

  if (!started) {
    return (
      <div className="flex h-full w-full flex-col overflow-y-auto bg-[#070b12] p-6">
        <div className="mx-auto w-full max-w-4xl">
          <div className="flex items-center justify-between">
            <button
              onClick={() => setScreen('home')}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-4 w-4" /> 메인 메뉴
            </button>
            <h2 className="flex items-center gap-2 text-xl font-black text-white">
              <Trophy className="h-5 w-5 text-emerald-400" /> 승부차기 모드 (PENALTY SHOOTOUT)
            </h2>
            <div className="w-24" />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
            {[
              ['내 팀 선택', myLeague, setMyLeague, myClubId, setMyClubId],
              ['상대 AI 팀 선택', oppLeague, setOppLeague, oppClubId, setOppClubId],
            ].map(([title, lgId, setLg, cId, setC]) => {
              const leagueId = lgId as PkLeagueTab;
              const clubId = cId as string;
              const clubs =
                leagueId === 'icons'
                  ? ICON_CLUBS
                  : leagueId === 'national'
                  ? NATIONAL_CLUBS
                  : LEAGUE_MAP[leagueId].clubs;
              return (
                <div key={String(title)} className="rounded-2xl border border-white/10 bg-[#0d1526] p-5">
                  <div className="text-xs font-black text-emerald-400">{String(title)}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {LEAGUES.map((l) => (
                      <button
                        key={l.id}
                        onClick={() => {
                          (setLg as (v: PkLeagueTab) => void)(l.id);
                          (setC as (v: string) => void)(l.clubs[0].id);
                        }}
                        className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                          leagueId === l.id ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300'
                        }`}
                      >
                        {getLeagueName(l, useRealNames).split(' ')[0]}
                      </button>
                    ))}
                    <button
                      onClick={() => {
                        (setLg as (v: PkLeagueTab) => void)('national');
                        (setC as (v: string) => void)(NATIONAL_CLUBS[0].id);
                      }}
                      className={`rounded-lg px-2 py-1 text-[11px] font-bold ${
                        leagueId === 'national' ? 'bg-amber-400 text-slate-950' : 'bg-white/5 text-amber-200'
                      }`}
                    >
                      🌍 국가대표
                    </button>
                    <button
                      onClick={() => {
                        (setLg as (v: PkLeagueTab) => void)('icons');
                        (setC as (v: string) => void)(ICON_CLUBS[0].id);
                      }}
                      className={`rounded-lg px-2 py-1 text-[11px] font-black ${
                        leagueId === 'icons'
                          ? 'bg-gradient-to-r from-amber-300 to-yellow-500 text-slate-950'
                          : 'border border-amber-400/40 bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      👑 아이콘
                    </button>
                  </div>
                  <div className="mt-3 grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                    {clubs.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => (setC as (v: string) => void)(c.id)}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-bold ${
                          clubId === c.id
                            ? 'border-emerald-400 bg-emerald-500/15 text-white'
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
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0d1526] p-4">
            <div className="flex gap-1.5">
              {(['beginner', 'amateur', 'professional', 'worldclass'] as DifficultyId[]).map((d) => (
                <button
                  key={d}
                  onClick={() => setDifficulty(d)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                    difficulty === d ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  {d.toUpperCase()}
                </button>
              ))}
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
              onClick={startNewShootout}
              className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 px-12 py-4 text-base font-black text-slate-950 shadow-xl hover:brightness-110"
            >
              <Play className="h-5 w-5 fill-slate-950" /> 5라운드 승부차기 시작!
            </button>
          </div>
        </div>
      </div>
    );
  }

  const myScore = myResults.filter((r) => r === 'goal').length;
  const oppScore = oppResults.filter((r) => r === 'goal').length;
  const slots = Math.max(5, myResults.length, oppResults.length);
  const isSuddenDeath = myResults.length >= 5 && oppResults.length >= 5;
  const isMatchPoint =
    isSuddenDeath ||
    (myResults.length >= 4 && Math.abs(myScore - oppScore) <= 1);

  return (
    <div className="relative h-full w-full">
      {/* Sudden-Death / Match-Point Dramatic Crimson Vignette Pulse */}
      {isMatchPoint && phase === 'aim' && !winner && (
        <div className="pointer-events-none fixed inset-0 z-10 shadow-[inset_0_0_130px_rgba(244,63,94,0.45)] transition-opacity" />
      )}
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 44, near: 0.3, far: 380, position: [32.5, 3.8, 0] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
      >
        <Suspense fallback={null}>
          <Physics key={roundKey} gravity={[0, -9.81, 0]} timeStep={1 / 60}>
            <Stadium
              timeOfDay={timeOfDay}
              homeColor={myClub.emblemColor}
              awayColor={oppClub.emblemColor}
              homeShort={myClub.shortName}
              awayShort={oppClub.shortName}
            />
            <Penalty3DEngine
              kickerClub={isUserAttacking ? myClub : oppClub}
              gkClub={isUserAttacking ? oppClub : myClub}
              kicker={currentKicker}
              gk={currentGk}
              isUserAttacking={isUserAttacking}
              phase={phase}
              aimRef={aimRef}
              chargeRef={chargeRef}
              userDiveRef={userDiveRef}
              timeOfDay={timeOfDay}
              difficulty={difficulty}
              isHighPressure={isMatchPoint}
              roundKey={roundKey}
              onOutcome={handleOutcome}
            />
          </Physics>
          <BroadcastPostFX timeOfDay={timeOfDay} />
        </Suspense>
      </Canvas>

      {/* BROADCAST SHOOTOUT HUD */}
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5">
        {/* Top Broadcast Penalty Scoreboard */}
        <div className="flex items-start justify-between">
          <div className="pointer-events-auto rounded-2xl border border-white/15 bg-[#090e1a]/92 p-3.5 shadow-2xl backdrop-blur">
            <div className="mb-2 flex items-center justify-between text-[11px] font-black text-emerald-400">
              <span>PENALTY SHOOTOUT</span>
              <span>{slots > 5 ? '서든데스 (SUDDEN DEATH)' : `5라운드 승부차기`}</span>
            </div>
            <div className="space-y-2">
              {[
                { club: myClub, res: myResults, score: myScore, isMine: true },
                { club: oppClub, res: oppResults, score: oppScore, isMine: false },
              ].map((row, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <span className="h-4 w-1.5 rounded-full" style={{ backgroundColor: row.club.emblemColor }} />
                  <span className="w-12 text-xs font-black text-white">{row.club.shortName}</span>
                  <div className="flex gap-1.5">
                    {Array.from({ length: slots }).map((_, i) => (
                      <span
                        key={i}
                        className={`h-4 w-4 rounded-full border ${
                          row.res[i] === 'goal'
                            ? 'border-emerald-300 bg-emerald-400'
                            : row.res[i] === 'miss'
                            ? 'border-rose-300 bg-rose-500'
                            : 'border-white/25 bg-white/10'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="ml-2 font-mono text-base font-black text-amber-300">{row.score}</span>
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={() => setScreen('home')}
            className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#090e1a]/85 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" /> 나가기
          </button>
        </div>

        {/* Center Banner */}
        <div className="flex flex-col items-center gap-3">
          {isMatchPoint && phase === 'aim' && !winner && (
            <div className="animate-pulse rounded-full border border-rose-400/70 bg-rose-950/85 px-5 py-1.5 text-xs font-black tracking-widest text-rose-200 shadow-[0_0_30px_rgba(244,63,94,0.5)]">
              {isSuddenDeath ? '⚡ SUDDEN DEATH · 한 번 실수하면 즉시 탈락!' : '🔥 MATCH POINT · 승부를 가르는 결정적 킥!'}
            </div>
          )}
          {banner && (
            <div className="animate-goal-flash rounded-2xl border border-emerald-400/40 bg-[#070d19]/92 px-10 py-4 text-center shadow-2xl backdrop-blur">
              <div className="text-4xl font-black text-white">{banner}</div>
              {lastSpeed > 0 && phase === 'result' && (
                <div className="mt-1 font-mono text-xs font-bold text-sky-300">
                  슈팅 속도: {lastSpeed} km/h
                </div>
              )}
            </div>
          )}

          {phase === 'finished' && winner && (
            <div className="pointer-events-auto flex gap-3">
              <button
                onClick={startNewShootout}
                className="flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-black text-slate-950 hover:bg-emerald-400"
              >
                <RotateCcw className="h-4 w-4" /> 다시 승부차기
              </button>
              <button
                onClick={() => setScreen('home')}
                className="rounded-xl bg-white/15 px-6 py-3 text-sm font-bold text-white hover:bg-white/25"
              >
                메인 메뉴
              </button>
            </div>
          )}
        </div>

        {/* Bottom Kicker/GK Controls Card */}
        <div className="flex items-end justify-between gap-4">
          <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-[#090e1a]/92 p-3.5 shadow-xl backdrop-blur">
            <PlayerPortrait
              player={isUserAttacking ? currentKicker : myGk}
              club={myClub}
              size="md"
            />
            <div>
              <div className="text-[11px] font-black text-emerald-400">
                {isUserAttacking ? '🎯 내 슈팅 차례 (KICKER)' : '🧤 내 골키퍼 선방 차례 (GOALKEEPER)'}
              </div>
              <div className="text-base font-black text-white">
                {getPlayerName(isUserAttacking ? currentKicker : myGk, useRealNames)}
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {getPlayerTraits(isUserAttacking ? currentKicker : myGk).map((tid) => (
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

          <div className="w-80 rounded-2xl border border-white/15 bg-[#090e1a]/92 p-3.5 text-xs backdrop-blur">
            {isUserAttacking ? (
              <>
                <div className="font-bold text-slate-200">
                  방향키(↑↓←→) 과녁 조준 → <strong>D</strong>(강슛) · <strong>Z+D</strong>(감아차기) ·{' '}
                  <strong>C+D</strong>(파워슛) · <strong>Q+D</strong>(파넨카!)
                </div>
                <div className="mt-2 flex justify-between text-[11px] font-bold text-sky-300">
                  <span>파워 게이지 ({hudKind.toUpperCase()})</span>
                  <span className="font-mono">{Math.round(hudCharge * 100)}%</span>
                </div>
                <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      hudCharge > 0.88 ? 'bg-rose-500' : hudCharge > 0.55 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${Math.round(hudCharge * 100)}%` }}
                  />
                </div>
              </>
            ) : (
              <div>
                <div className="font-bold text-amber-300">상대 키커가 차기 전에 다이빙 방향을 선택하세요!</div>
                <div className="mt-1.5 rounded-lg bg-white/10 px-3 py-2 text-center font-black text-white">
                  {userDiveLabel}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

