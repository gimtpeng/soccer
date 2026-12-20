import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import { ArrowLeft, Camera, Home, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { getClubById, getClubName, getPlayerName } from '../../data/leagues';
import { NATIONAL_FLAG_MAP } from '../../data/nationalTeams';
import { AnimationState, ClubData, PlayerData, TrophyCeremonyData } from '../../types/game';
import { Stadium } from '../canvas/Stadium';
import { BroadcastPostFX } from '../canvas/BroadcastPostFX';
import { HumanoidPlayer, HumanoidRenderState } from '../entities/HumanoidPlayer';
import { PlayerPortrait } from '../ui/PlayerPortrait';
import { footballAudio } from '../../systems/audio/soundEffects';

const LIFT_TIME = 2.35;

/** Sculpted 3D Silver UEFA Champions League "Big Ears" Trophy */
function ChampionsLeagueTrophy({ scale = 1 }: { scale?: number }) {
  return (
    <group scale={[scale, scale, scale]}>
      {/* Dark marble plinth */}
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.24, 0.12, 24]} />
        <meshStandardMaterial color="#111827" roughness={0.35} metalness={0.4} />
      </mesh>
      {/* Silver pedestal collar */}
      <mesh position={[0, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.11, 0.17, 0.1, 24]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.14} metalness={0.95} />
      </mesh>
      {/* Tapered silver stem */}
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.08, 0.11, 0.16, 20]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.12} metalness={0.96} />
      </mesh>
      {/* Grand chalice body */}
      <mesh position={[0, 0.54, 0]} castShadow>
        <cylinderGeometry args={[0.25, 0.11, 0.42, 28]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.12} metalness={0.96} />
      </mesh>
      {/* Flared silver crown rim */}
      <mesh position={[0, 0.76, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.25, 0.025, 14, 32]} />
        <meshStandardMaterial color="#ffffff" roughness={0.1} metalness={0.98} />
      </mesh>
      {/* Left "Big Ear" sweeping handle */}
      <mesh position={[-0.27, 0.56, 0]} rotation={[0, 0, 0.28]}>
        <torusGeometry args={[0.17, 0.026, 12, 24, Math.PI * 1.25]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.14} metalness={0.95} />
      </mesh>
      {/* Right "Big Ear" sweeping handle */}
      <mesh position={[0.27, 0.56, 0]} rotation={[0, Math.PI, 0.28]}>
        <torusGeometry args={[0.17, 0.026, 12, 24, Math.PI * 1.25]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.14} metalness={0.95} />
      </mesh>
      {/* Decorative blue/gold UCL ribbon ring */}
      <mesh position={[0, 0.36, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.13, 0.015, 10, 24]} />
        <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.6} roughness={0.25} metalness={0.7} />
      </mesh>
    </group>
  );
}

/** Sculpted 3D Golden FIFA World Cup Trophy */
function WorldCupTrophy({ scale = 1 }: { scale?: number }) {
  return (
    <group scale={[scale, scale, scale]}>
      {/* Circular base with twin green malachite bands */}
      <mesh position={[0, 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.19, 0.21, 0.09, 24]} />
        <meshStandardMaterial color="#eab308" roughness={0.18} metalness={0.94} />
      </mesh>
      <mesh position={[0, 0.11, 0]}>
        <cylinderGeometry args={[0.185, 0.19, 0.032, 24]} />
        <meshStandardMaterial color="#15803d" roughness={0.25} metalness={0.35} />
      </mesh>
      <mesh position={[0, 0.145, 0]}>
        <cylinderGeometry args={[0.175, 0.18, 0.035, 24]} />
        <meshStandardMaterial color="#facc15" roughness={0.16} metalness={0.95} />
      </mesh>
      <mesh position={[0, 0.175, 0]}>
        <cylinderGeometry args={[0.165, 0.17, 0.026, 24]} />
        <meshStandardMaterial color="#166534" roughness={0.25} metalness={0.35} />
      </mesh>
      {/* Sculpted rising golden figures / spiraling body */}
      <mesh position={[0, 0.37, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.11, 0.36, 20]} />
        <meshStandardMaterial color="#fbbf24" roughness={0.14} metalness={0.96} />
      </mesh>
      <mesh position={[-0.075, 0.44, 0.02]} rotation={[0, 0, -0.22]} castShadow>
        <capsuleGeometry args={[0.045, 0.26, 8, 14]} />
        <meshStandardMaterial color="#fde047" roughness={0.12} metalness={0.96} />
      </mesh>
      <mesh position={[0.075, 0.44, -0.02]} rotation={[0, 0, 0.22]} castShadow>
        <capsuleGeometry args={[0.045, 0.26, 8, 14]} />
        <meshStandardMaterial color="#fde047" roughness={0.12} metalness={0.96} />
      </mesh>
      {/* Iconic Golden Globe */}
      <mesh position={[0, 0.67, 0]} castShadow>
        <sphereGeometry args={[0.19, 28, 28]} />
        <meshStandardMaterial
          color="#facc15"
          emissive="#b45309"
          emissiveIntensity={0.25}
          roughness={0.12}
          metalness={0.96}
        />
      </mesh>
      {/* Subtle golden meridian highlight ring */}
      <mesh position={[0, 0.67, 0]} rotation={[0.45, 0.3, 0]}>
        <torusGeometry args={[0.194, 0.008, 8, 32]} />
        <meshStandardMaterial color="#fef08a" roughness={0.1} metalness={0.98} />
      </mesh>
    </group>
  );
}

/** Illuminated Championship Podium & Backdrop Board */
function ChampionshipPodium({
  ceremony,
  club,
  clubDisplayName,
}: {
  ceremony: TrophyCeremonyData;
  club: ClubData;
  clubDisplayName: string;
}) {
  const isWC = ceremony.tournamentKind === 'world-cup';
  const accent = isWC ? '#facc15' : ceremony.tournamentKind === 'champions-league' ? '#38bdf8' : '#34d399';

  const backdropTex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 384;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 1024, 384);
    if (isWC) {
      grad.addColorStop(0, '#1e1b4b');
      grad.addColorStop(0.5, '#3b0764');
      grad.addColorStop(1, '#1c1917');
    } else {
      grad.addColorStop(0, '#020617');
      grad.addColorStop(0.5, '#0f172a');
      grad.addColorStop(1, '#1e1b4b');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 384);

    // Decorative diagonal sheen lines
    ctx.strokeStyle = isWC ? 'rgba(250,204,21,0.18)' : 'rgba(56,189,248,0.22)';
    ctx.lineWidth = 4;
    for (let i = -200; i < 1200; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 180, 384);
      ctx.stroke();
    }

    // Gold/Blue top & bottom border
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 1024, 12);
    ctx.fillRect(0, 372, 1024, 12);

    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = '800 34px sans-serif';
    ctx.fillText(ceremony.title.toUpperCase(), 512, 92);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 94px sans-serif';
    ctx.fillText('CHAMPIONS', 512, 206);

    ctx.fillStyle = '#fde68a';
    ctx.font = '800 44px sans-serif';
    ctx.fillText(clubDisplayName, 512, 294);

    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '700 24px sans-serif';
    ctx.fillText(`${ceremony.finalScoreText}  •  WEBKICK 3D OFFICIAL CEREMONY`, 512, 344);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [ceremony, clubDisplayName, isWC, accent]);

  return (
    <group position={[0, 0, 0]}>
      {/* Main red/blue ceremonial pitch carpet */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 2.2]} receiveShadow>
        <planeGeometry args={[12.5, 11.5]} />
        <meshStandardMaterial color={isWC ? '#4c0519' : '#0c1e3e'} roughness={0.85} />
      </mesh>
      {/* Carpet gold side trim */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-6.15, 0.02, 2.2]}>
        <planeGeometry args={[0.2, 11.5]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.45} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[6.15, 0.02, 2.2]}>
        <planeGeometry args={[0.2, 11.5]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.45} />
      </mesh>

      {/* Lower podium platform */}
      <mesh position={[0, 0.22, -0.35]} receiveShadow castShadow>
        <boxGeometry args={[10.4, 0.44, 4.4]} />
        <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.5} />
      </mesh>
      {/* Glowing LED trim around lower platform */}
      <mesh position={[0, 0.45, 1.86]}>
        <boxGeometry args={[10.44, 0.07, 0.08]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.6} />
      </mesh>

      {/* Center captain elevated dais */}
      <mesh position={[0, 0.54, 0.35]} receiveShadow castShadow>
        <boxGeometry args={[2.8, 0.22, 2.0]} />
        <meshStandardMaterial color={club.emblemColor} roughness={0.3} metalness={0.45} />
      </mesh>
      <mesh position={[0, 0.66, 1.36]}>
        <boxGeometry args={[2.84, 0.05, 0.06]} />
        <meshStandardMaterial color="#facc15" emissive="#facc15" emissiveIntensity={1.8} />
      </mesh>

      {/* Front ceremonial steps */}
      <mesh position={[0, 0.11, 2.18]} receiveShadow>
        <boxGeometry args={[3.4, 0.22, 0.65]} />
        <meshStandardMaterial color="#1e293b" roughness={0.45} />
      </mesh>

      {/* Grand Illuminated CHAMPIONS Backdrop */}
      <group position={[0, 2.4, -3.2]}>
        <mesh castShadow>
          <boxGeometry args={[11.2, 4.1, 0.35]} />
          <meshStandardMaterial color="#020617" roughness={0.4} metalness={0.6} />
        </mesh>
        <mesh position={[0, 0, 0.2]}>
          <planeGeometry args={[10.6, 3.7]} />
          <meshBasicMaterial map={backdropTex} />
        </mesh>
        {/* Twin golden pillar towers */}
        {[-5.75, 5.75].map((px) => (
          <group key={px} position={[px, 0, 0.25]}>
            <mesh>
              <cylinderGeometry args={[0.24, 0.28, 4.4, 16]} />
              <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.3} />
            </mesh>
            <mesh position={[0, 2.25, 0]}>
              <sphereGeometry args={[0.24, 14, 14]} />
              <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={2.2} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Confetti Cannon Barrels */}
      {[-4.9, 4.9].map((cx) => (
        <mesh key={cx} position={[cx, 0.3, 2.1]} rotation={[0, 0, cx < 0 ? -0.35 : 0.35]}>
          <cylinderGeometry args={[0.14, 0.18, 0.65, 12]} />
          <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
        </mesh>
      ))}
    </group>
  );
}

/** 360 Instanced Fluttering 3D Metallic Confetti Particles */
function ConfettiBurst({ active, clubColor, isWC }: { active: boolean; clubColor: string; isWC: boolean }) {
  const count = 360;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const particles = useMemo(() => {
    const palette = isWC
      ? ['#facc15', '#fde047', '#ffffff', clubColor, '#f97316']
      : ['#38bdf8', '#f8fafc', '#facc15', clubColor, '#e2e8f0'];
    return Array.from({ length: count }, (_, i) => {
      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = side * (4.6 + Math.random() * 0.6);
      return {
        ox: spreadX,
        oy: 0.6,
        oz: 2.0 + (Math.random() - 0.5) * 0.6,
        vx: -side * (2.2 + Math.random() * 6.5) + (Math.random() - 0.5) * 4.5,
        vy: 7.5 + Math.random() * 9.5,
        vz: -1.8 + (Math.random() - 0.5) * 6.0,
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        rz: Math.random() * Math.PI * 2,
        vRx: (Math.random() - 0.5) * 9,
        vRy: (Math.random() - 0.5) * 9,
        vRz: (Math.random() - 0.5) * 9,
        scale: 0.07 + Math.random() * 0.08,
        delay: Math.random() * 0.45,
        color: new THREE.Color(palette[i % palette.length]),
      };
    });
  }, [clubColor, isWC]);

  const timeRef = useRef(0);

  useEffect(() => {
    if (!active) {
      timeRef.current = 0;
    }
    if (meshRef.current) {
      particles.forEach((p, idx) => meshRef.current!.setColorAt(idx, p.color));
      if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
    }
  }, [active, particles]);

  useFrame((_, rawDt) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(0.05, rawDt);
    if (!active) {
      for (let i = 0; i < count; i++) {
        dummy.position.set(0, -10, 0);
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return;
    }

    timeRef.current += dt;
    const tAll = timeRef.current;

    for (let i = 0; i < count; i++) {
      const p = particles[i];
      // Loop confetti waves every 7.5s so celebration keeps sparkling!
      const rawT = tAll - p.delay;
      if (rawT < 0) {
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const t = rawT % 7.5;
      // Air drag + gentle flutter gravity
      const drag = 1 - Math.exp(-t * 1.15);
      const x = p.ox + p.vx * drag * 1.15 + Math.sin(t * 3.5 + i) * 0.35;
      const y = Math.max(0.04, p.oy + p.vy * (1 - Math.exp(-t * 1.5)) - 1.35 * t);
      const z = p.oz + p.vz * drag * 1.15 + Math.cos(t * 2.8 + i) * 0.35;

      dummy.position.set(x, y, z);
      dummy.rotation.set(p.rx + p.vRx * t, p.ry + p.vRy * t, p.rz + p.vRz * t);
      dummy.scale.set(p.scale, p.scale * 1.8, 0.01);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.25} metalness={0.85} emissive="#ffffff" emissiveIntensity={0.18} />
    </instancedMesh>
  );
}

/** Exploding 3D Night-Sky Stadium Fireworks */
function StadiumFireworks({ active }: { active: boolean }) {
  const bursts = useMemo(
    () => [
      { cx: -16, cy: 17, cz: -18, color: '#facc15', offset: 0.0 },
      { cx: 16, cy: 18, cz: -18, color: '#38bdf8', offset: 0.35 },
      { cx: 0, cy: 21, cz: -22, color: '#f43f5e', offset: 0.7 },
      { cx: -24, cy: 15, cz: -12, color: '#34d399', offset: 1.1 },
      { cx: 24, cy: 16, cz: -12, color: '#fb923c', offset: 1.45 },
      { cx: 0, cy: 19, cz: -14, color: '#fef08a', offset: 1.85 },
    ],
    []
  );

  const raysPerBurst = 24;
  const total = bursts.length * raysPerBurst;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const timeRef = useRef(0);

  const dirs = useMemo(() => {
    const out: Array<[number, number, number]> = [];
    for (let i = 0; i < raysPerBurst; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / raysPerBurst);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      out.push([
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta),
      ]);
    }
    return out;
  }, []);

  useEffect(() => {
    if (!active) timeRef.current = 0;
    if (meshRef.current) {
      bursts.forEach((b, bi) => {
        const col = new THREE.Color(b.color);
        for (let r = 0; r < raysPerBurst; r++) {
          meshRef.current!.setColorAt(bi * raysPerBurst + r, col);
        }
      });
      if (meshRef.current.instanceColor) meshRef.current.instanceColor.needsUpdate = true;
    }
  }, [active, bursts]);

  useFrame((_, rawDt) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (!active) {
      for (let i = 0; i < total; i++) {
        dummy.scale.setScalar(0.001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return;
    }
    timeRef.current += Math.min(0.05, rawDt);
    const tAll = timeRef.current;

    bursts.forEach((b, bi) => {
      const local = (tAll - b.offset) % 3.2;
      for (let r = 0; r < raysPerBurst; r++) {
        const idx = bi * raysPerBurst + r;
        if (tAll < b.offset || local > 2.3) {
          dummy.scale.setScalar(0.001);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          continue;
        }
        const u = local / 2.3;
        const radius = 0.5 + u * 6.8;
        const gravityDrop = u * u * 2.8;
        const [dx, dy, dz] = dirs[r];
        dummy.position.set(
          b.cx + dx * radius,
          b.cy + dy * radius - gravityDrop,
          b.cz + dz * radius
        );
        const s = Math.max(0.001, (1 - u) * 0.42);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, total]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

interface CeremonySceneProps {
  ceremony: TrophyCeremonyData;
  club: ClubData;
  clubDisplayName: string;
  captain: PlayerData;
  teammates: PlayerData[];
  replaySeed: number;
  freeOrbit: boolean;
  onPhaseChange: (lifted: boolean) => void;
}

function CeremonySquadMember({
  player,
  club,
  x,
  y,
  z,
  rotY,
  anim,
}: {
  player: PlayerData;
  club: ClubData;
  x: number;
  y: number;
  z: number;
  rotY: number;
  anim: AnimationState;
}) {
  const ref = useRef<HumanoidRenderState>({
    x,
    y,
    z,
    rotY,
    speed: 0,
    anim,
    isControlled: false,
    isActiveCarrier: false,
    sentOff: false,
    powerCharge: 0,
    powerAction: 'none',
    hasYellow: false,
  });

  useEffect(() => {
    ref.current.x = x;
    ref.current.y = y;
    ref.current.z = z;
    ref.current.rotY = rotY;
    ref.current.anim = anim;
  }, [x, y, z, rotY, anim]);

  return (
    <HumanoidPlayer
      kit={club.homeKit}
      skinTone={player.skinTone}
      hairColor={player.hairColor}
      heightCm={player.heightCm}
      number={player.number}
      playerName={player.name}
      isGoalkeeper={player.position === 'GK'}
      stateRef={ref}
    />
  );
}

function TrophyCeremonyScene({
  ceremony,
  club,
  clubDisplayName,
  captain,
  teammates,
  replaySeed,
  freeOrbit,
  onPhaseChange,
}: CeremonySceneProps) {
  const { camera } = useThree();
  const timeRef = useRef(0);
  const trophyGroupRef = useRef<THREE.Group>(null);
  const auraLightRef = useRef<THREE.PointLight>(null);
  const liftedTriggeredRef = useRef(false);
  const [lifted, setLifted] = useState(false);

  const isWC = ceremony.tournamentKind === 'world-cup';

  useEffect(() => {
    timeRef.current = 0;
    liftedTriggeredRef.current = false;
    setLifted(false);
    onPhaseChange(false);
    camera.position.set(0, 2.0, 9.2);
    camera.lookAt(0, 1.8, 0.2);
  }, [replaySeed, camera, onPhaseChange]);

  // Pre-arranged victorious 10-player semicircle around captain
  const squadSlots = useMemo(
    () => [
      { x: -1.85, y: 0.45, z: 0.05, rotY: 0.22, celeb: 'celebrate' as AnimationState },
      { x: 1.85, y: 0.45, z: 0.05, rotY: -0.22, celeb: 'celebrate' as AnimationState },
      { x: -3.15, y: 0.45, z: -0.25, rotY: 0.35, celeb: 'celeb-siu' as AnimationState },
      { x: 3.15, y: 0.45, z: -0.25, rotY: -0.35, celeb: 'celeb-camera' as AnimationState },
      { x: -4.35, y: 0.45, z: -0.55, rotY: 0.45, celeb: 'celebrate' as AnimationState },
      { x: 4.35, y: 0.45, z: -0.55, rotY: -0.45, celeb: 'celeb-backflip' as AnimationState },
      { x: -2.45, y: 0.45, z: -1.25, rotY: 0.12, celeb: 'celebrate' as AnimationState },
      { x: 2.45, y: 0.45, z: -1.25, rotY: -0.12, celeb: 'celebrate' as AnimationState },
      { x: -0.95, y: 0.45, z: -1.35, rotY: 0.05, celeb: 'celebrate' as AnimationState },
      { x: 0.95, y: 0.45, z: -1.35, rotY: -0.05, celeb: 'celebrate' as AnimationState },
    ],
    []
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    timeRef.current += dt;
    const t = timeRef.current;

    if (!liftedTriggeredRef.current && t >= LIFT_TIME) {
      liftedTriggeredRef.current = true;
      setLifted(true);
      onPhaseChange(true);
      footballAudio.playChampionFanfare();
    }

    // Animate 3D Trophy rising smoothly from Captain's chest to high overhead!
    if (trophyGroupRef.current) {
      if (t < LIFT_TIME) {
        const anticip = Math.sin(t * 2.4) * 0.03;
        trophyGroupRef.current.position.set(0, 1.82 + anticip, 0.72);
        trophyGroupRef.current.rotation.y = Math.sin(t * 1.4) * 0.14;
      } else {
        const liftU = Math.min(1, (t - LIFT_TIME) / 0.58);
        const eased = 1 - Math.pow(1 - liftU, 3);
        const pulse = liftU >= 1 ? Math.sin((t - LIFT_TIME - 0.58) * 4.5) * 0.05 : 0;
        const targetY = 1.82 + eased * 1.08 + pulse;
        const targetZ = 0.72 - eased * 0.34;
        trophyGroupRef.current.position.set(0, targetY, targetZ);
        trophyGroupRef.current.rotation.y = (t - LIFT_TIME) * 0.45;
      }
    }

    if (auraLightRef.current) {
      auraLightRef.current.intensity = t >= LIFT_TIME ? 4.5 + Math.sin(t * 6) * 0.8 : 1.8;
    }

    // Heroic Broadcast Camera Choreography (paused when user toggles Free 3D Orbit Camera!)
    if (freeOrbit) return;
    const targetCamPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3(0, 2.05, 0.15);

    if (t < LIFT_TIME) {
      // Dramatic slow dolly push-in on Captain & Trophy
      const u = t / LIFT_TIME;
      const eased = u * u * (3 - 2 * u);
      targetCamPos.set(
        Math.sin(u * 0.7) * 1.1,
        1.95 + eased * 0.25,
        8.6 - eased * 3.9
      );
      targetLook.set(0, 2.05 + eased * 0.25, 0.35);
    } else if (t < LIFT_TIME + 1.4) {
      // Punch-out dramatic reveal as Trophy lifts overhead + confetti erupts!
      const u = (t - LIFT_TIME) / 1.4;
      const eased = 1 - Math.pow(1 - u, 3);
      targetCamPos.set(
        0.7 + eased * 2.4,
        2.2 + eased * 0.65,
        4.7 + eased * 3.8
      );
      targetLook.set(0, 2.45, 0.15);
    } else {
      // Majestic sweeping broadcast orbit around champions & fireworks!
      const orbitT = t - (LIFT_TIME + 1.4);
      const angle = Math.sin(orbitT * 0.38) * 0.85 + 0.32;
      const radius = 8.9 + Math.sin(orbitT * 0.25) * 1.4;
      targetCamPos.set(
        Math.sin(angle) * radius,
        2.95 + Math.sin(orbitT * 0.32) * 0.75,
        Math.cos(angle) * radius
      );
      targetLook.set(0, 2.35, -0.2);
    }

    camera.position.lerp(targetCamPos, Math.min(1, dt * 4.5));
    camera.lookAt(targetLook);
  });

  return (
    <>
      <Physics gravity={[0, -9.81, 0]}>
        <Stadium
          timeOfDay="night"
          homeColor={club.emblemColor}
          awayColor="#facc15"
          homeShort={club.shortName}
          awayShort="WIN"
        />
      </Physics>

      {/* Ceremonial Hero Spotlights */}
      <pointLight
        ref={auraLightRef}
        position={[0, 4.4, 2.4]}
        color={isWC ? '#fde047' : '#bae6fd'}
        intensity={2.2}
        distance={18}
      />
      <pointLight position={[-5.5, 4.8, 3.2]} color={club.emblemColor} intensity={2.6} distance={16} />
      <pointLight position={[5.5, 4.8, 3.2]} color="#facc15" intensity={2.6} distance={16} />

      {/* Center Pitch Championship Podium */}
      <ChampionshipPodium ceremony={ceremony} club={club} clubDisplayName={clubDisplayName} />
      {freeOrbit && (
        <OrbitControls
          makeDefault
          enablePan={false}
          minDistance={2.8}
          maxDistance={16}
          maxPolarAngle={Math.PI * 0.48}
          target={[0, 2.2, 0.2]}
        />
      )}

      {/* Captain standing center dais */}
      <CeremonySquadMember
        player={captain}
        club={club}
        x={0}
        y={0.66}
        z={0.35}
        rotY={0}
        anim={lifted ? 'trophy-lift' : 'idle'}
      />

      {/* Sculpted 3D Trophy (Big Ears Silver Cup or Golden FIFA World Cup) */}
      <group ref={trophyGroupRef} position={[0, 1.82, 0.72]}>
        {isWC ? <WorldCupTrophy scale={1.18} /> : <ChampionsLeagueTrophy scale={1.15} />}
      </group>

      {/* 10 Cheering Teammates flanking the Captain */}
      {teammates.slice(0, 10).map((tm, idx) => {
        const slot = squadSlots[idx];
        return (
          <CeremonySquadMember
            key={tm.id}
            player={tm}
            club={club}
            x={slot.x}
            y={slot.y}
            z={slot.z}
            rotY={slot.rotY}
            anim={lifted ? slot.celeb : idx % 2 === 0 ? 'jog' : 'idle'}
          />
        );
      })}

      {/* 3D Confetti Cannons & Stadium Fireworks */}
      <ConfettiBurst active={lifted} clubColor={club.emblemColor} isWC={isWC} />
      <StadiumFireworks active={lifted} />
    </>
  );
}

export const TrophyCinematic: React.FC = () => {
  const { trophyCeremony, setScreen, useRealNames } = useGameStore();
  const [replaySeed, setReplaySeed] = useState(1);
  const [lifted, setLifted] = useState(false);
  const [freeOrbit, setFreeOrbit] = useState(false);
  const [showParadeEnding, setShowParadeEnding] = useState(false);

  const ceremony: TrophyCeremonyData = trophyCeremony ?? {
    tournamentKind: 'champions-league',
    title: 'UEFA CHAMPIONS LEAGUE',
    subtitle: '유럽 챔피언스리그 우승',
    clubId: 'real-madrid',
    finalScoreText: '2 - 1',
    opponentName: '맨체스터 시티',
  };

  const club = useMemo(() => getClubById(ceremony.clubId), [ceremony.clubId]);
  const clubDisplayName = getClubName(club, useRealNames);
  const flag = NATIONAL_FLAG_MAP[club.id] ?? '';

  // Pick highest OVR outfield star as Captain to lift the trophy!
  const { captain, teammates } = useMemo(() => {
    const outfield = club.roster.filter((p) => p.position !== 'GK');
    const sorted = [...outfield].sort((a, b) => b.overall - a.overall);
    const cap = sorted[0] ?? club.roster[0];
    const others = club.roster.filter((p) => p.id !== cap.id).slice(0, 10);
    return { captain: cap, teammates: others };
  }, [club]);

  const isWC = ceremony.tournamentKind === 'world-cup';

  const handleBackToHub = () => {
    if (ceremony.tournamentKind === 'champions-league') setScreen('champions-league');
    else if (ceremony.tournamentKind === 'world-cup') setScreen('world-cup');
    else setScreen('manager-career-hub');
  };

  const captureTrophyPhoto = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    try {
      footballAudio.playCameraShutter();
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `webkick-champions-${Date.now()}.png`;
      a.click();
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative w-full h-full bg-[#020617] overflow-hidden select-none">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 40, position: [0, 2.0, 9.2], near: 0.8, far: 420 }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.16,
        }}
      >
        <Suspense fallback={null}>
          <TrophyCeremonyScene
            ceremony={ceremony}
            club={club}
            clubDisplayName={clubDisplayName}
            captain={captain}
            teammates={teammates}
            replaySeed={replaySeed}
            freeOrbit={freeOrbit}
            onPhaseChange={setLifted}
          />
          <BroadcastPostFX timeOfDay="night" />
        </Suspense>
      </Canvas>

      {/* Top Broadcast Champions Banner */}
      <div className="pointer-events-none absolute top-0 left-0 right-0 flex flex-col items-center pt-5 px-4">
        <div
          className={`transition-all duration-700 ${
            lifted ? 'scale-105 opacity-100 translate-y-0' : 'scale-95 opacity-85 translate-y-1'
          } flex flex-col items-center`}
        >
          <div
            className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border backdrop-blur-md text-xs font-black tracking-[0.22em] uppercase shadow-lg ${
              isWC
                ? 'bg-amber-500/20 border-amber-300/60 text-amber-200'
                : 'bg-sky-500/20 border-sky-300/60 text-sky-200'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            {ceremony.title}
            <Sparkles className="w-3.5 h-3.5" />
          </div>

          <h1
            className={`mt-2 text-3xl sm:text-5xl font-black tracking-tight drop-shadow-[0_4px_24px_rgba(0,0,0,0.85)] ${
              isWC
                ? 'bg-gradient-to-b from-amber-100 via-yellow-300 to-amber-500 bg-clip-text text-transparent'
                : 'bg-gradient-to-b from-white via-sky-100 to-sky-300 bg-clip-text text-transparent'
            }`}
          >
            {flag ? `${flag} ` : ''}
            {clubDisplayName} 우승!
          </h1>

          <div className="mt-1.5 px-4 py-1 rounded-full bg-slate-950/75 border border-white/15 backdrop-blur-md text-xs sm:text-sm font-bold text-slate-200 flex items-center gap-2.5">
            <span
              className="w-3 h-3 rounded-full inline-block border border-white/40"
              style={{ backgroundColor: club.emblemColor }}
            />
            <span>결승전 스코어 {ceremony.finalScoreText}</span>
            <span className="text-slate-400">vs {ceremony.opponentName}</span>
          </div>
        </div>
      </div>

      {/* Bottom Broadcast Bar: Captain Portrait + Action Buttons */}
      <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent">
        {/* Captain Info Card */}
        <div className="flex items-center gap-3.5 bg-slate-950/80 border border-white/15 backdrop-blur-md rounded-2xl px-4 py-2.5 shadow-2xl">
          <PlayerPortrait player={captain} club={club} size="md" />
          <div>
            <div className="text-[11px] font-black tracking-widest uppercase text-amber-300">
              {lifted ? '🏆 TROPHY LIFTED!' : 'CAPTAIN PREPARING LIFT...'}
            </div>
            <div className="text-base sm:text-lg font-black text-white">
              #{captain.number} {getPlayerName(captain, useRealNames)}
            </div>
            <div className="text-xs text-slate-300 font-medium">
              {ceremony.subtitle} · 주장단 & 선수단 전원 세리머니
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            onClick={() => setFreeOrbit((v) => !v)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-black text-sm shadow-lg transition ${
              freeOrbit
                ? 'bg-sky-400 text-slate-950'
                : 'bg-white/10 hover:bg-white/20 text-sky-200 border border-sky-400/40'
            }`}
          >
            🎥 {freeOrbit ? '자유 3D 회전 ON (드래그)' : '자유 3D 카메라'}
          </button>
          <button
            onClick={() => footballAudio.playChampionFanfare()}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/35 text-amber-200 font-black text-sm transition"
          >
            🎆 팡파르 앙코르
          </button>
          <button
            onClick={captureTrophyPhoto}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm shadow-lg transition"
          >
            <Camera className="w-4 h-4" />
            우승 트로피 PNG 저장
          </button>
          <button
            onClick={() => setShowParadeEnding(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-500 hover:brightness-110 text-white font-black text-sm shadow-lg shadow-sky-500/25 transition"
          >
            🚌 버스 퍼레이드 & 우승 기념사진
          </button>
          <button
            onClick={() => setReplaySeed((s) => s + 1)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/25 transition"
          >
            <RotateCcw className="w-4 h-4" />
            세리머니 다시 보기
          </button>
          <button
            onClick={handleBackToHub}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-white font-bold text-sm transition"
          >
            <ArrowLeft className="w-4 h-4" />
            대진표 / 허브로
          </button>
          <button
            onClick={() => setScreen('home')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/10 text-slate-200 font-bold text-sm transition"
          >
            <Home className="w-4 h-4" />
            메인 메뉴
          </button>
        </div>
      </div>

      {/* Open-Top Championship Bus Parade & Official Team Photo Ending Cutscene */}
      {showParadeEnding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-amber-300/70 bg-gradient-to-b from-[#0b1328] via-[#10182b] to-[#080b14] shadow-[0_0_90px_rgba(250,204,21,0.35)]">
            {/* Open-Top Bus Parade Banner */}
            <div
              className="relative px-6 py-5 text-center"
              style={{
                background: `linear-gradient(135deg, ${club.emblemColor}66, #0f172a 75%)`,
              }}
            >
              <div className="text-[11px] font-black tracking-[0.26em] uppercase text-amber-300">
                🚌 OPEN-TOP BUS PARADE · OFFICIAL CHAMPIONS PHOTO
              </div>
              <h2 className="mt-1 text-2xl sm:text-3xl font-black text-white">
                {flag ? `${flag} ` : ''}
                {clubDisplayName} 도심 오픈탑 버스 퍼레이드!
              </h2>
              <p className="mt-1 text-xs text-slate-200">
                수십만 팬들이 운집한 도심 거리 위로 오픈탑 우승 버스가 행진하며 꽃가루와 환호가 쏟아집니다!
              </p>
            </div>

            {/* Framed Official Champions Squad Photo */}
            <div className="p-6">
              <div className="rounded-2xl border-4 border-amber-300/60 bg-gradient-to-b from-slate-900 to-slate-950 p-5 text-center shadow-inner">
                <div className="mb-3 flex items-center justify-center gap-2 text-xs font-black text-amber-300">
                  <span>🏆 {ceremony.title}</span>
                  <span>·</span>
                  <span>결승 {ceremony.finalScoreText} vs {ceremony.opponentName}</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  {[captain, ...teammates.slice(0, 5)].map((pl, idx) => (
                    <div key={pl.id} className="flex flex-col items-center">
                      <PlayerPortrait player={pl} club={club} size={idx === 0 ? 'md' : 'sm'} />
                      <span className="mt-1 text-[10px] font-black text-slate-200">
                        {idx === 0 ? '©️ ' : ''}
                        {getPlayerName(pl, useRealNames)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 inline-block rounded-full border border-amber-300/40 bg-amber-400/15 px-4 py-1 text-xs font-black text-amber-200">
                  📸 2025/26 OFFICIAL CHAMPIONS SQUAD — {clubDisplayName}
                </div>
              </div>

              <div className="mt-5 flex justify-center gap-3">
                <button
                  onClick={() => setShowParadeEnding(false)}
                  className="rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300"
                >
                  3D 트로피 시상대로 돌아가기
                </button>
                <button
                  onClick={handleBackToHub}
                  className="rounded-xl bg-white/10 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  대진표 / 허브로
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

