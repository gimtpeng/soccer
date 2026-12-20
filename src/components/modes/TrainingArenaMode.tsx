import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import { ArrowLeft, Crosshair, RotateCcw, Sparkles, Trophy, Zap } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { getClubById, getPlayerName } from '../../data/leagues';
import { Stadium } from '../canvas/Stadium';
import { HumanoidPlayer, HumanoidRenderState } from '../entities/HumanoidPlayer';
import {
  BALL_RADIUS,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  HALF_LENGTH,
  HALF_WIDTH,
} from '../../systems/physics/ballPhysics';
import { footballAudio } from '../../systems/audio/soundEffects';
import { stadiumFx, triggerGoalLedTakeover, triggerTimedFinishRing, triggerTurfBurst } from '../../systems/stadiumFx';
import { AnimationState, ClubData, PlayerData, TimeOfDay } from '../../types/game';

interface ArenaHudState {
  score: number;
  combo: number;
  goals: number;
  ringHits: number;
  lastSpeedKmh: number;
  lastCallout: string;
  charge: number;
  chargeKind: 'shoot' | 'finesse' | 'power' | 'chip';
  timedGrade: '' | 'GREEN PERFECT!' | 'YELLOW GOOD' | 'RED EARLY';
}

interface TargetRingPos {
  y: number;
  z: number;
}

const ARENA_STARS: Array<{ clubId: string; label: string }> = [
  { clubId: 'tottenham', label: '토트넘 에이스' },
  { clubId: 'real-madrid', label: '레알 마드리드' },
  { clubId: 'man-city', label: '맨체스터 시티' },
  { clubId: 'barcelona', label: '바르셀로나' },
  { clubId: 'psg', label: 'PSG' },
  { clubId: 'ulsan-hd', label: '울산 HD' },
];

interface ArenaWorldProps {
  attacker: PlayerData;
  club: ClubData;
  timeOfDay: TimeOfDay;
  gkEnabled: boolean;
  resetSignal: number;
  onEvent: (patch: Partial<ArenaHudState>, bpReward?: number) => void;
}

const ArenaWorld: React.FC<ArenaWorldProps> = ({
  attacker,
  club,
  timeOfDay,
  gkEnabled,
  resetSignal,
  onEvent,
}) => {
  const { camera } = useThree();
  const keysRef = useRef<Set<string>>(new Set());

  const playerStateRef = useRef<HumanoidRenderState>({
    x: HALF_LENGTH - 22,
    y: 0,
    z: 0,
    rotY: Math.PI / 2,
    speed: 0,
    anim: 'idle',
    isControlled: true,
    isActiveCarrier: true,
    sentOff: false,
    powerCharge: 0,
    powerAction: 'none',
    hasYellow: false,
    hasArmband: true,
    dirtLevel: 0,
  });

  const gkStateRef = useRef<HumanoidRenderState>({
    x: HALF_LENGTH - 1.5,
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
    dirtLevel: 0,
  });

  const ballMeshRef = useRef<THREE.Mesh>(null);
  const ringMeshRef = useRef<THREE.Mesh>(null);

  const physRef = useRef({
    px: HALF_LENGTH - 22,
    pz: 0,
    pvx: 0,
    pvz: 0,
    rotY: Math.PI / 2,
    hasBall: true,
    bx: HALF_LENGTH - 21.1,
    by: BALL_RADIUS,
    bz: 0,
    bvx: 0,
    bvy: 0,
    bvz: 0,
    spinY: 0,
    gkZ: 0,
    gkDiveTimer: 0,
    gkDiveAnim: 'idle' as AnimationState,
    animTimer: 0,
    anim: 'idle' as AnimationState,
    slideTimer: 0,
    charging: false,
    charge: 0,
    chargeKind: 'shoot' as 'shoot' | 'finesse' | 'power' | 'chip',
    shotActive: false,
    resetDelay: 0,
    combo: 0,
    score: 0,
    goals: 0,
    ringHits: 0,
    targetRing: { y: 1.85, z: 2.35 } as TargetRingPos,
  });

  const spawnDrillSpot = (randomize = true) => {
    const p = physRef.current;
    const spotX = randomize ? HALF_LENGTH - (16 + Math.random() * 11) : HALF_LENGTH - 21;
    const spotZ = randomize ? (Math.random() - 0.5) * 20 : 0;
    p.px = spotX;
    p.pz = spotZ;
    p.pvx = 0;
    p.pvz = 0;
    const toGoalX = HALF_LENGTH - spotX;
    const toGoalZ = -spotZ;
    p.rotY = Math.atan2(toGoalX, toGoalZ);
    p.hasBall = true;
    p.shotActive = false;
    p.resetDelay = 0;
    p.charging = false;
    p.charge = 0;
    p.bx = spotX + Math.sin(p.rotY) * 0.9;
    p.by = BALL_RADIUS;
    p.bz = spotZ + Math.cos(p.rotY) * 0.9;
    p.bvx = 0;
    p.bvy = 0;
    p.bvz = 0;
    p.spinY = 0;
    p.gkZ = 0;
    p.gkDiveTimer = 0;
    p.gkDiveAnim = 'idle';
    p.targetRing = {
      y: 0.95 + Math.random() * 1.1,
      z: (Math.random() > 0.5 ? 1 : -1) * (1.7 + Math.random() * 1.35),
    };
  };

  useEffect(() => {
    spawnDrillSpot(resetSignal > 0);
  }, [resetSignal]);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.repeat) return;
      keysRef.current.add(k);
      keysRef.current.add(e.code);

      const p = physRef.current;
      if (k === 'r' || e.code === 'Space') {
        spawnDrillSpot(true);
        onEvent({ lastCallout: '⚽ 새 슈팅 포지션 리셋!', charge: 0, timedGrade: '' });
        return;
      }
      if (k === 'd' && p.hasBall && !p.charging) {
        const isPower = keysRef.current.has('c') || keysRef.current.has('shift');
        const isFinesse = keysRef.current.has('z');
        const isChip = keysRef.current.has('q');
        p.charging = true;
        p.charge = 0.14;
        p.chargeKind = isPower ? 'power' : isFinesse ? 'finesse' : isChip ? 'chip' : 'shoot';
      } else if (k === 'f' && p.hasBall) {
        // 5-Star Skill Move Burst!
        p.anim = 'skill';
        p.animTimer = 0.45;
        p.pvx = Math.sin(p.rotY) * 12.5;
        p.pvz = Math.cos(p.rotY) * 12.5;
        footballAudio.playKick('pass');
        onEvent({ lastCallout: '🌀 5성 엘라스티코 돌파!' });
      } else if (k === 'a') {
        // Practice Pro 3D Slide Tackle!
        p.anim = 'slide';
        p.slideTimer = 0.62;
        p.animTimer = 0.62;
        p.pvx = Math.sin(p.rotY) * 13.8;
        p.pvz = Math.cos(p.rotY) * 13.8;
        footballAudio.playTackle();
        triggerTurfBurst(p.px, 0.06, p.pz, 'slide', Math.sin(p.rotY), Math.cos(p.rotY));
        onEvent({ lastCallout: '✂️ 프로 슬라이딩 태클 연습!' });
      }
    };

    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      keysRef.current.delete(e.code);

      const p = physRef.current;
      if (k === 'd' && p.charging && p.hasBall) {
        p.charging = false;
        const ch = p.charge;
        p.charge = 0;

        // Evaluate EA FC Green Timed Finishing!
        const isGreen = ch >= 0.56 && ch <= 0.84;
        const isYellow = !isGreen && ch >= 0.4 && ch <= 0.92;
        const timedBoost = isGreen ? 1.24 : isYellow ? 1.04 : 0.9;
        const timedGrade = isGreen ? 'GREEN PERFECT!' : isYellow ? 'YELLOW GOOD' : 'RED EARLY';

        if (isGreen) {
          triggerTimedFinishRing(p.px, p.pz, 'green');
          footballAudio.playTimedFinishChime();
          useGameStore.getState().advanceDailyMission('green-timed', 1);
        } else if (isYellow) {
          triggerTimedFinishRing(p.px, p.pz, 'yellow');
        } else {
          triggerTimedFinishRing(p.px, p.pz, 'red');
        }

        // Aim toward goal + user vertical/lateral steering!
        let aimZ = (keysRef.current.has('ArrowUp') ? -1 : 0) + (keysRef.current.has('ArrowDown') ? 1 : 0);
        if (aimZ === 0) aimZ = Math.sign(p.targetRing.z) * 0.45;
        const targetGoalZ = THREE.MathUtils.clamp(aimZ * 3.1, -GOAL_HALF_WIDTH + 0.35, GOAL_HALF_WIDTH - 0.35);
        const dx = HALF_LENGTH - p.px;
        const dz = targetGoalZ - p.pz;
        const len = Math.hypot(dx, dz) || 1;

        const baseSpd =
          p.chargeKind === 'power'
            ? 39
            : p.chargeKind === 'chip'
            ? 19
            : p.chargeKind === 'finesse'
            ? 28
            : 31;
        const speed = baseSpd * (0.72 + ch * 0.42) * timedBoost;

        p.hasBall = false;
        p.shotActive = true;
        p.bvx = (dx / len) * speed;
        p.bvz = (dz / len) * speed;
        p.bvy =
          p.chargeKind === 'chip'
            ? 9.2
            : p.chargeKind === 'power'
            ? 3.8 + ch * 2.8
            : 4.4 + ch * 3.2;
        p.spinY = p.chargeKind === 'finesse' ? (targetGoalZ >= 0 ? -4.2 : 4.2) : 0;
        p.rotY = Math.atan2(dx, dz);
        p.anim = 'kick';
        p.animTimer = 0.42;

        const kmh = Math.round(speed * 3.25);
        footballAudio.playKick(p.chargeKind === 'power' ? 'power' : 'shoot');
        triggerTurfBurst(p.px, 0.08, p.pz, p.chargeKind === 'power' ? 'power' : 'kick', dx / len, dz / len);

        onEvent({
          lastSpeedKmh: kmh,
          charge: 0,
          timedGrade,
          lastCallout:
            p.chargeKind === 'power'
              ? `🚀 초강력 파워슛! (${kmh} km/h)`
              : p.chargeKind === 'finesse'
              ? `🌀 예리한 감아차기! (${kmh} km/h)`
              : p.chargeKind === 'chip'
              ? `🎯 환상적인 칩슛!`
              : `⚡ 슈팅! (${kmh} km/h)`,
        });
      }
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [onEvent]);

  const camDesired = useRef(new THREE.Vector3());
  const camLook = useRef(new THREE.Vector3());

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const p = physRef.current;

    if (p.resetDelay > 0) {
      p.resetDelay -= dt;
      if (p.resetDelay <= 0) {
        spawnDrillSpot(true);
      }
    }

    if (p.charging) {
      p.charge = Math.min(1, p.charge + dt * 1.15);
      onEvent({ charge: p.charge, chargeKind: p.chargeKind });
    }

    // Player movement
    const ix = (keysRef.current.has('ArrowRight') ? 1 : 0) - (keysRef.current.has('ArrowLeft') ? 1 : 0);
    const iz = (keysRef.current.has('ArrowDown') ? 1 : 0) - (keysRef.current.has('ArrowUp') ? 1 : 0);
    const sprinting = keysRef.current.has('e');

    if (p.slideTimer > 0) {
      p.slideTimer -= dt;
      p.px += p.pvx * dt;
      p.pz += p.pvz * dt;
      p.pvx *= 1 - dt * 2.5;
      p.pvz *= 1 - dt * 2.5;
      p.anim = 'slide';
    } else {
      const len = Math.hypot(ix, iz);
      const maxSpd = sprinting ? 9.8 : 6.4;
      if (len > 0.1) {
        p.pvx = THREE.MathUtils.lerp(p.pvx, (ix / len) * maxSpd, Math.min(1, dt * 11));
        p.pvz = THREE.MathUtils.lerp(p.pvz, (iz / len) * maxSpd, Math.min(1, dt * 11));
        p.rotY = Math.atan2(p.pvx, p.pvz);
      } else {
        p.pvx *= 1 - dt * 8;
        p.pvz *= 1 - dt * 8;
      }
      p.px = THREE.MathUtils.clamp(p.px + p.pvx * dt, 0, HALF_LENGTH - 3.2);
      p.pz = THREE.MathUtils.clamp(p.pz + p.pvz * dt, -HALF_WIDTH + 3, HALF_WIDTH - 3);
    }

    const pSpd = Math.hypot(p.pvx, p.pvz);
    if (p.animTimer > 0) {
      p.animTimer -= dt;
    } else if (p.slideTimer <= 0) {
      p.anim = pSpd > 7.6 ? 'sprint' : pSpd > 0.7 ? 'jog' : 'idle';
    }

    // Ball physics
    if (p.hasBall) {
      p.bx = p.px + Math.sin(p.rotY) * 0.85;
      p.by = BALL_RADIUS;
      p.bz = p.pz + Math.cos(p.rotY) * 0.85;
    } else {
      // Apply Magnus spin + gravity
      const ax = -p.bvz * p.spinY * 0.15;
      const az = p.bvx * p.spinY * 0.15;
      p.bvx = (p.bvx + ax * dt) * (1 - 0.14 * dt);
      p.bvz = (p.bvz + az * dt) * (1 - 0.14 * dt);
      p.bvy -= 9.81 * dt;
      p.bx += p.bvx * dt;
      p.by += p.bvy * dt;
      p.bz += p.bvz * dt;
      if (p.by < BALL_RADIUS) {
        p.by = BALL_RADIUS;
        p.bvy = Math.abs(p.bvy) > 1.2 ? -p.bvy * 0.52 : 0;
        p.bvx *= 0.94;
        p.bvz *= 0.94;
      }

      // GK AI tracking & diving save check
      if (p.shotActive) {
        const targetGkZ = THREE.MathUtils.clamp(p.bz * 0.85, -GOAL_HALF_WIDTH + 0.5, GOAL_HALF_WIDTH - 0.5);
        p.gkZ = THREE.MathUtils.lerp(p.gkZ, targetGkZ, Math.min(1, dt * 4.4));

        if (gkEnabled && p.bx >= HALF_LENGTH - 2.6 && p.bx <= HALF_LENGTH + 0.2 && p.gkDiveTimer <= 0) {
          const distGk = Math.hypot(p.bz - p.gkZ, p.by - 1.1);
          p.gkDiveAnim = p.bz >= p.gkZ ? 'dive-left' : 'dive-right';
          p.gkDiveTimer = 0.85;
          if (distGk < 1.25 && Math.hypot(p.bvx, p.bvz) < 34) {
            // Keeper Saved!
            p.bvx = -p.bvx * 0.35;
            p.bvz += (Math.random() - 0.5) * 6;
            p.bvy = 3.2;
            p.shotActive = false;
            p.combo = 0;
            p.resetDelay = 1.35;
            footballAudio.playKick('pass');
            onEvent({
              combo: 0,
              lastCallout: '🧤 골키퍼 슈퍼세이브! 다시 도전하세요 (R)',
            });
          }
        }

        // Goal Check!
        if (p.bx > HALF_LENGTH + 0.15) {
          p.shotActive = false;
          p.resetDelay = 1.65;
          if (Math.abs(p.bz) < GOAL_HALF_WIDTH && p.by < GOAL_HEIGHT) {
            const hitRing =
              Math.hypot(p.by - p.targetRing.y, p.bz - p.targetRing.z) < 1.15;
            p.combo += 1;
            p.goals += 1;
            if (hitRing) p.ringHits += 1;
            const pts = (hitRing ? 500 : 200) * p.combo;
            p.score += pts;
            const bpReward = hitRing ? 2500 : 1000;

            stadiumFx.rightNetShake = 1.0;
            stadiumFx.rightNetImpactY = p.by;
            stadiumFx.rightNetImpactZ = p.bz;
            triggerGoalLedTakeover(club.emblemColor, getPlayerName(attacker, true));
            footballAudio.playNetSwish();
            footballAudio.playGoalRoar();
            p.anim = 'celeb-siu';
            p.animTimer = 1.5;

            onEvent(
              {
                score: p.score,
                combo: p.combo,
                goals: p.goals,
                ringHits: p.ringHits,
                lastCallout: hitRing
                  ? `🎯 TOP-BINS 황금 과녁 명중!! +${pts}점 (콤보 x${p.combo} · +2,500 BP!)`
                  : `⚽ GOAL!! +${pts}점 (콤보 x${p.combo} · +1,000 BP!)`,
              },
              bpReward
            );
          } else {
            p.combo = 0;
            onEvent({ combo: 0, lastCallout: '💨 아쉽게 골대를 벗어났습니다! (R 즉시 리셋)' });
          }
        }
      }
    }

    if (p.gkDiveTimer > 0) p.gkDiveTimer -= dt;

    // Sync Ball Mesh
    if (ballMeshRef.current) {
      ballMeshRef.current.position.set(p.bx, p.by, p.bz);
      ballMeshRef.current.rotation.z -= p.bvx * dt * 1.4;
      ballMeshRef.current.rotation.x += p.bvz * dt * 1.4;
    }

    // Sync Target Ring inside Goal
    if (ringMeshRef.current) {
      ringMeshRef.current.position.set(HALF_LENGTH - 0.12, p.targetRing.y, p.targetRing.z);
      const pulse = 1 + Math.sin(clock.elapsedTime * 6) * 0.08;
      ringMeshRef.current.scale.setScalar(pulse);
    }

    // Sync Attacker & GK Render States + Stadium Grass FX
    const pr = playerStateRef.current;
    pr.x = p.px;
    pr.z = p.pz;
    pr.rotY = p.rotY;
    pr.speed = pSpd;
    pr.anim = p.anim;
    pr.powerCharge = p.charge;
    pr.powerAction =
      p.chargeKind === 'power'
        ? 'power-shot'
        : p.chargeKind === 'finesse'
        ? 'finesse'
        : p.chargeKind === 'chip'
        ? 'chip-shot'
        : 'shoot';

    const gkr = gkStateRef.current;
    gkr.z = p.gkZ;
    gkr.anim = p.gkDiveTimer > 0 ? p.gkDiveAnim : 'idle';

    stadiumFx.ballX = p.bx;
    stadiumFx.ballY = p.by;
    stadiumFx.ballZ = p.bz;
    stadiumFx.playerX = p.px;
    stadiumFx.playerZ = p.pz;

    // Pro Behind-the-Shooter Arena Camera
    camDesired.current.set(p.px - 10.5, 4.9, p.pz * 0.72);
    camLook.current.set(HALF_LENGTH, 1.45, p.pz * 0.25);
    camera.position.lerp(camDesired.current, Math.min(1, dt * 6));
    camera.lookAt(camLook.current);
  });

  return (
    <>
      <Stadium
        timeOfDay={timeOfDay}
        weather="clear"
        homeColor={club.emblemColor}
        awayColor="#0284c7"
        homeShort={club.shortName}
        awayShort="TRN"
      />
      <HumanoidPlayer
        kit={club.homeKit}
        skinTone={attacker.skinTone}
        hairColor={attacker.hairColor}
        heightCm={attacker.heightCm}
        number={attacker.number}
        playerName={attacker.name}
        preferredFoot={attacker.foot}
        stateRef={playerStateRef}
      />
      {gkEnabled && (
        <HumanoidPlayer
          kit={club.awayKit}
          skinTone="#e2b494"
          hairColor="#1f2937"
          heightCm={192}
          number={1}
          isGoalkeeper
          stateRef={gkStateRef}
        />
      )}
      {/* Training Match Ball */}
      <mesh ref={ballMeshRef} castShadow>
        <sphereGeometry args={[BALL_RADIUS, 24, 20]} />
        <meshStandardMaterial color="#ffffff" roughness={0.32} metalness={0.05} />
      </mesh>
      {/* Glowing Gold Top-Bins Target Ring inside Goal */}
      <mesh ref={ringMeshRef} rotation={[0, Math.PI / 2, 0]}>
        <torusGeometry args={[0.78, 0.08, 12, 32]} />
        <meshStandardMaterial
          color="#facc15"
          emissive="#f59e0b"
          emissiveIntensity={1.6}
          toneMapped={false}
        />
      </mesh>
    </>
  );
};

const ARENA_TA_BEST_KEY = 'webkick3d_arena_ta_best_v1';

export const TrainingArenaMode: React.FC = () => {
  const { setScreen, useRealNames, addFcCoins, fcCoins } = useGameStore();
  const [clubIdx, setClubIdx] = useState(0);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('evening');
  const [gkEnabled, setGkEnabled] = useState(true);
  const [timeAttackSec, setTimeAttackSec] = useState<number | null>(null);
  const [timeAttackScore, setTimeAttackScore] = useState(0);
  const [timeAttackBest, setTimeAttackBest] = useState<number>(() => {
    try {
      return Number(localStorage.getItem(ARENA_TA_BEST_KEY) || 0);
    } catch {
      return 0;
    }
  });
  const [resetSignal, setResetSignal] = useState(0);
  const [hud, setHud] = useState<ArenaHudState>({
    score: 0,
    combo: 0,
    goals: 0,
    ringHits: 0,
    lastSpeedKmh: 0,
    lastCallout: '방향키로 드리블 → D(슈팅) · Z+D(감아차기) · C+D(파워슛) · A(슬라이딩) · F(개인기)!',
    charge: 0,
    chargeKind: 'shoot',
    timedGrade: '',
  });
  const [drillsDone, setDrillsDone] = useState<Record<string, boolean>>({});
  const [masterClaimed, setMasterClaimed] = useState(false);

  const club = useMemo(() => getClubById(ARENA_STARS[clubIdx].clubId), [clubIdx]);
  const attacker = useMemo(
    () => [...club.roster].sort((a, b) => b.overall - a.overall)[0],
    [club]
  );

  const handleEvent = (patch: Partial<ArenaHudState>, bpReward?: number) => {
    setHud((prev) => {
      if (timeAttackSec !== null && timeAttackSec > 0 && patch.score !== undefined && patch.score > prev.score) {
        const delta = patch.score - prev.score;
        setTimeAttackScore((s) => s + delta);
      }
      return { ...prev, ...patch };
    });
    if (bpReward) addFcCoins(bpReward);

    const callout = patch.lastCallout ?? '';
    const nextDrills: Record<string, boolean> = {};
    if (patch.timedGrade === 'GREEN PERFECT!') nextDrills.green = true;
    if (callout.includes('파워슛')) nextDrills.power = true;
    if (callout.includes('감아차기')) nextDrills.finesse = true;
    if (callout.includes('슬라이딩')) nextDrills.slide = true;
    if (callout.includes('엘라스티코')) nextDrills.skill = true;

    if (Object.keys(nextDrills).length > 0) {
      setDrillsDone((prev) => {
        const merged = { ...prev, ...nextDrills };
        const allDone = ['green', 'power', 'finesse', 'slide', 'skill'].every((k) => merged[k]);
        if (allDone && !masterClaimed) {
          setMasterClaimed(true);
          addFcCoins(50000);
          footballAudio.playUpgradeSuccess();
        }
        return merged;
      });
    }
  };

  useEffect(() => {
    if (timeAttackSec === null || timeAttackSec <= 0) return;
    const t = window.setInterval(() => {
      setTimeAttackSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          footballAudio.playWhistle('long');
          addFcCoins(15000);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [timeAttackSec, addFcCoins]);

  useEffect(() => {
    if (timeAttackSec === 0 && timeAttackScore > timeAttackBest) {
      setTimeAttackBest(timeAttackScore);
      try {
        localStorage.setItem(ARENA_TA_BEST_KEY, String(timeAttackScore));
      } catch {
        // ignore
      }
    }
  }, [timeAttackSec, timeAttackScore, timeAttackBest]);

  const startTimeAttack = () => {
    setTimeAttackScore(0);
    setTimeAttackSec(60);
    setResetSignal((n) => n + 1);
    footballAudio.playWhistle('short');
    setHud((prev) => ({ ...prev, lastCallout: '⏱️ 60초 슈팅 타임어택 시작! 황금 과녁과 콤보로 최고 기록에 도전하세요!' }));
  };

  return (
    <div className="relative h-full w-full bg-[#070b12]">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 46, near: 0.8, far: 350, position: [20, 6, 0] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      >
        <Suspense fallback={null}>
          <Physics gravity={[0, -9.81, 0]}>
            <ArenaWorld
              attacker={attacker}
              club={club}
              timeOfDay={timeOfDay}
              gkEnabled={gkEnabled}
              resetSignal={resetSignal}
              onEvent={handleEvent}
            />
          </Physics>
        </Suspense>
      </Canvas>

      {/* Top HUD */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => setScreen('home')}
            className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#090e1a]/90 px-3 py-2 text-xs font-bold text-white backdrop-blur hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" /> 나가기
          </button>
          <button
            onClick={() => setClubIdx((c) => (c + 1) % ARENA_STARS.length)}
            className="rounded-xl border border-emerald-400/40 bg-[#090e1a]/90 px-3 py-2 text-xs font-black text-emerald-300 backdrop-blur hover:bg-emerald-500/20"
          >
            ⚽ 선수 변경: {getPlayerName(attacker, useRealNames)} (OVR {attacker.overall})
          </button>
          <button
            onClick={() =>
              setTimeOfDay((t) => (t === 'day' ? 'evening' : t === 'evening' ? 'night' : 'day'))
            }
            className="rounded-xl border border-white/15 bg-[#090e1a]/90 px-3 py-2 text-xs font-bold text-amber-200 backdrop-blur"
          >
            {timeOfDay === 'day' ? '☀️ 낮' : timeOfDay === 'evening' ? '🌅 노을' : '🌙 야간'}
          </button>
          <button
            onClick={() => setGkEnabled((v) => !v)}
            className={`rounded-xl border px-3 py-2 text-xs font-black backdrop-blur transition ${
              gkEnabled
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                : 'border-white/15 bg-[#090e1a]/90 text-slate-300'
            }`}
          >
            {gkEnabled ? '🧤 GK ON' : '🥅 GK OFF (빈 골대)'}
          </button>
          <button
            onClick={startTimeAttack}
            className="rounded-xl border border-rose-400/50 bg-rose-500/20 px-3 py-2 text-xs font-black text-rose-200 backdrop-blur hover:bg-rose-500/35"
          >
            {timeAttackSec !== null && timeAttackSec > 0
              ? `⏱️ ${timeAttackSec}s · ${timeAttackScore.toLocaleString()}점`
              : `⏱️ 60초 타임어택 (최고 ${timeAttackBest.toLocaleString()})`}
          </button>
          <button
            onClick={() => setResetSignal((n) => n + 1)}
            className="flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400"
          >
            <RotateCcw className="h-3.5 w-3.5" /> 위치 리셋 (R)
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-[#090e1a]/92 px-4 py-2 backdrop-blur">
          <div className="text-center px-2">
            <div className="text-[9px] font-bold text-slate-400">SCORE</div>
            <div className="font-mono text-xl font-black text-amber-300">{hud.score.toLocaleString()}</div>
          </div>
          <div className="h-7 w-px bg-white/10" />
          <div className="text-center px-2">
            <div className="text-[9px] font-bold text-slate-400">COMBO</div>
            <div className="font-mono text-xl font-black text-emerald-400">x{hud.combo}</div>
          </div>
          <div className="h-7 w-px bg-white/10" />
          <div className="text-center px-2">
            <div className="text-[9px] font-bold text-slate-400">과녁 명중</div>
            <div className="font-mono text-xl font-black text-sky-300">{hud.ringHits}</div>
          </div>
          <div className="h-7 w-px bg-white/10" />
          <div className="text-center px-2">
            <div className="text-[9px] font-bold text-slate-400">보유 BP</div>
            <div className="font-mono text-sm font-black text-yellow-200">
              {fcCoins.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* Left Floating 5-Skill Master Drill Checklist (+50,000 BP Bonus!) */}
      <div className="pointer-events-none fixed left-4 top-20 z-20 w-52 rounded-2xl border border-emerald-400/35 bg-[#090e1a]/88 p-3 text-[11px] backdrop-blur">
        <div className="mb-1.5 font-black text-emerald-300">
          🎯 5대 기술 마스터 (+50K BP)
        </div>
        <div className="space-y-1">
          {[
            ['green', '그린 타임드 피니시 (56~84%)'],
            ['power', '파워슛 (C+D)'],
            ['finesse', '감아차기 (Z+D)'],
            ['skill', '5성 개인기 (F)'],
            ['slide', '프로 슬라이딩 태클 (A)'],
          ].map(([key, label]) => (
            <div
              key={key}
              className={`flex items-center gap-1.5 font-bold ${
                drillsDone[key] ? 'text-amber-300 line-through' : 'text-slate-300'
              }`}
            >
              <span>{drillsDone[key] ? '✅' : '⬜'}</span>
              <span>{label}</span>
            </div>
          ))}
        </div>
        {masterClaimed && (
          <div className="mt-2 rounded-lg bg-amber-400 px-2 py-1 text-center text-[10px] font-black text-slate-950">
            🏆 마스터 완료! +50,000 BP 지급!
          </div>
        )}
      </div>

      {/* Bottom Live Shot Gauge & Instructions */}
      <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex flex-col items-center gap-2 px-4">
        {hud.timedGrade && (
          <div
            className={`rounded-full px-4 py-1 text-xs font-black tracking-widest shadow-lg ${
              hud.timedGrade.includes('GREEN')
                ? 'bg-emerald-400 text-slate-950'
                : hud.timedGrade.includes('YELLOW')
                ? 'bg-amber-400 text-slate-950'
                : 'bg-rose-500 text-white'
            }`}
          >
            <Sparkles className="mr-1 inline h-3.5 w-3.5" />
            {hud.timedGrade}
          </div>
        )}

        {hud.charge > 0.02 && (
          <div className="w-72 rounded-xl border border-white/20 bg-[#090e1a]/95 p-2 shadow-2xl">
            <div className="mb-1 flex justify-between text-[10px] font-black text-slate-300">
              <span>{hud.chargeKind.toUpperCase()} POWER</span>
              <span className="text-emerald-400">56~84% GREEN ZONE</span>
            </div>
            <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-800">
              <div className="absolute inset-y-0 left-[56%] w-[28%] bg-emerald-400/35" />
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-75"
                style={{ width: `${Math.round(hud.charge * 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-[#090e1a]/90 px-5 py-2.5 text-xs font-bold text-white shadow-2xl backdrop-blur">
          <Crosshair className="h-4 w-4 text-amber-300" />
          <span>{hud.lastCallout}</span>
          {hud.lastSpeedKmh > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 font-mono text-[11px] font-black text-rose-300">
              <Zap className="h-3 w-3" /> {hud.lastSpeedKmh} km/h
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-300/90 drop-shadow">
          <span className="inline-flex items-center gap-1">
            <Trophy className="h-3.5 w-3.5 text-amber-400" /> 골 +1,000 BP · 황금 과녁 +2,500 BP
          </span>
          <span>|</span>
          <span>D 슛 · Z+D 감아차기 · C+D 파워슛 · Q+D 칩슛 · F 개인기 · A 슬라이딩 · R 리셋</span>
        </div>
      </div>
    </div>
  );
};
