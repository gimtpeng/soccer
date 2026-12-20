import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Environment, Stars, useTexture } from '@react-three/drei';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { TimeOfDay, WeatherCondition } from '../../types/game';
import { stadiumFx } from '../../systems/stadiumFx';
import {
  getPitchMarkingsOverlayTexture,
  getStadiumConcreteTexture,
  getVipSkyboxTexture,
} from '../../systems/graphics/pbrTextures';
import { RealisticGrass } from '../../systems/graphics/RealisticGrass';
import { RealisticGoal } from '../../systems/graphics/RealisticGoal';
import { PitchFXParticles } from '../../systems/graphics/PitchFXParticles';
import { FCTrainerOverlay } from '../../systems/graphics/FCTrainerOverlay';
import {
  HALF_LENGTH,
  HALF_WIDTH,
  PITCH_LENGTH,
  PITCH_WIDTH,
} from '../../systems/physics/ballPhysics';

function createAdBoardTexture(accent: string, label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 2048, 0);
  grad.addColorStop(0, '#070d19');
  grad.addColorStop(0.24, accent);
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(0.76, '#0284c7');
  grad.addColorStop(1, '#070d19');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 2048, 128);

  // Subtle LED pixel horizontal scanlines + accent bars
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 0, 2048, 6);
  ctx.fillRect(0, 122, 2048, 6);

  ctx.font = '900 44px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`★ ${label} FC   •   WEBKICK CHAMPIONS ARENA   •   ULTRA PHYSICS 3D   •   FIFA PRO ★`, 1024, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Animated Premier League / UCL Broadcast Touchline Rail-Cam Dolly tracking the ball live! */
function BroadcastRailCam() {
  const dollyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    if (dollyRef.current) {
      const targetX = THREE.MathUtils.clamp(stadiumFx.ballX * 0.92, -46, 46);
      dollyRef.current.position.x = THREE.MathUtils.lerp(dollyRef.current.position.x, targetX, Math.min(1, dt * 4.5));
      if (headRef.current) {
        const dx = stadiumFx.ballX - dollyRef.current.position.x;
        const dz = stadiumFx.ballZ - 38.4;
        headRef.current.rotation.y = Math.atan2(dx, dz);
      }
    }
  });

  return (
    <group position={[0, 0, 38.4]}>
      {/* Twin Brushed Steel Camera Track Rails */}
      <mesh position={[0, 0.08, -0.18]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.025, 96, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.08, 0.18]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.025, 96, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
      </mesh>
      {/* Motorized Tracking Dolly & Broadcast Camera Head */}
      <group ref={dollyRef} position={[0, 0, 0]}>
        <mesh position={[0, 0.24, 0]} castShadow>
          <boxGeometry args={[0.85, 0.26, 0.56]} />
          <meshStandardMaterial color="#0f172a" metalness={0.65} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.72, 0]}>
          <cylinderGeometry args={[0.06, 0.09, 0.75, 10]} />
          <meshStandardMaterial color="#334155" metalness={0.75} roughness={0.3} />
        </mesh>
        <group ref={headRef} position={[0, 1.15, 0]}>
          <mesh>
            <boxGeometry args={[0.38, 0.28, 0.62]} />
            <meshStandardMaterial color="#0b1120" roughness={0.35} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.38]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.11, 0.24, 12]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.65} />
          </mesh>
          {/* Red Live On-Air Tally Light */}
          <mesh position={[0, 0.18, 0.2]}>
            <sphereGeometry args={[0.035, 8, 8]} />
            <meshBasicMaterial color="#ef4444" />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** Real Vertex-Rippling Cloth Corner Flag on Flexible Spring Pole (bends when ball/player brushes past!) */
function CornerFlag({ x, z }: { x: number; z: number }) {
  const poleRef = useRef<THREE.Group>(null);
  const { clothGeo, baseArr } = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.42, 0.28, 10, 4);
    g.translate(0.21, 0, 0);
    return { clothGeo: g, baseArr: new Float32Array(g.attributes.position.array) };
  }, []);

  useEffect(() => {
    return () => {
      clothGeo.dispose();
    };
  }, [clothGeo]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime;
    const pos = clothGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const bx = baseArr[i * 3];
      const by = baseArr[i * 3 + 1];
      const pin = bx / 0.42; // 0 at pole, 1 at fluttering tip
      const waveZ = Math.sin(t * 7.5 - bx * 14.0 + x) * 0.068 * pin + Math.cos(t * 11.5 + by * 9.0) * 0.018 * pin;
      pos.setZ(i, waveZ);
    }
    pos.needsUpdate = true;
    clothGeo.computeVertexNormals();

    if (poleRef.current) {
      const db = Math.hypot(stadiumFx.ballX - x, stadiumFx.ballZ - z);
      const dp = Math.hypot(stadiumFx.playerX - x, stadiumFx.playerZ - z);
      const nearBall = db < 1.65;
      const nearPlayer = dp < 1.85;
      let targetRx = Math.sin(t * 2.1 + x) * 0.018;
      let targetRz = Math.cos(t * 1.9 + z) * 0.018;
      if (nearBall || nearPlayer) {
        const srcX = nearBall ? stadiumFx.ballX : stadiumFx.playerX;
        const srcZ = nearBall ? stadiumFx.ballZ : stadiumFx.playerZ;
        const dist = Math.max(0.2, nearBall ? db : dp);
        const push = (1 - dist / 1.85) * 0.58;
        targetRz = -((x - srcX) / dist) * push;
        targetRx = ((z - srcZ) / dist) * push;
      }
      poleRef.current.rotation.x = THREE.MathUtils.lerp(poleRef.current.rotation.x, targetRx, Math.min(1, dt * 10));
      poleRef.current.rotation.z = THREE.MathUtils.lerp(poleRef.current.rotation.z, targetRz, Math.min(1, dt * 10));
    }
  });

  return (
    <group ref={poleRef} position={[x, 0, z]}>
      <mesh position={[0, 0.78, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.024, 1.56, 10]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.56, 0]}>
        <sphereGeometry args={[0.028, 8, 8]} />
        <meshStandardMaterial color="#facc15" roughness={0.3} />
      </mesh>
      <mesh geometry={clothGeo} position={[0.01, 1.38, 0]} castShadow>
        <meshStandardMaterial
          color="#facc15"
          emissive="#ca8a04"
          emissiveIntensity={0.22}
          roughness={0.65}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

function TeamDugout({ x, color, team }: { x: number; color: string; team: 'home' | 'away' }) {
  const mgrRef = useRef<THREE.Group>(null);
  const asstRef = useRef<THREE.Group>(null);
  const mgrLArmRef = useRef<THREE.Mesh>(null);
  const mgrRArmRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime;
    const isHome = team === 'home';
    const timer = isHome ? stadiumFx.homeManagerTimer : stadiumFx.awayManagerTimer;
    if (timer > 0) {
      if (isHome) {
        stadiumFx.homeManagerTimer = Math.max(0, timer - dt);
        if (stadiumFx.homeManagerTimer <= 0) stadiumFx.homeManagerAnim = 'direct';
      } else {
        stadiumFx.awayManagerTimer = Math.max(0, timer - dt);
        if (stadiumFx.awayManagerTimer <= 0) stadiumFx.awayManagerAnim = 'direct';
      }
    }
    const anim = isHome ? stadiumFx.homeManagerAnim : stadiumFx.awayManagerAnim;
    if (mgrRef.current) {
      if (anim === 'celebrate') {
        mgrRef.current.position.y = Math.abs(Math.sin(t * 9)) * 0.42;
        mgrRef.current.position.x = 0.6 + Math.sin(t * 4) * 0.25;
        mgrRef.current.rotation.x = 0;
      } else if (anim === 'head-clutch') {
        // Drops to a crouch clutching head in disbelief!
        mgrRef.current.position.y = -0.45;
        mgrRef.current.rotation.x = 0.35;
      } else {
        // Pacing along technical area gesturing
        mgrRef.current.position.y = 0;
        mgrRef.current.position.x = Math.sin(t * 0.7 + x) * 1.4;
        mgrRef.current.rotation.x = 0;
      }
    }
    if (mgrLArmRef.current && mgrRArmRef.current) {
      if (anim === 'celebrate') {
        mgrLArmRef.current.rotation.x = -2.7;
        mgrRArmRef.current.rotation.x = -2.7;
      } else if (anim === 'head-clutch') {
        mgrLArmRef.current.rotation.x = -2.35;
        mgrRArmRef.current.rotation.x = -2.35;
      } else {
        mgrLArmRef.current.rotation.x = -0.5 + Math.sin(t * 2.4) * 0.4;
        mgrRArmRef.current.rotation.x = -0.9 + Math.cos(t * 2.1) * 0.45;
      }
    }
    if (asstRef.current) {
      asstRef.current.position.y = anim === 'celebrate' ? Math.abs(Math.sin(t * 9 + 0.5)) * 0.38 : 0;
    }
  });

  return (
    <group position={[x, 0, -39.4]}>
      {/* Technical Area White Box */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 2.4]}>
        <ringGeometry args={[1.9, 2.02, 4]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.45} />
      </mesh>
      {/* Smoked Polycarbonate Pro Dugout Canopy + Brushed Aluminum Structural Ribs */}
      <mesh position={[0, 1.32, 0]} castShadow>
        <boxGeometry args={[9.2, 2.28, 1.85]} />
        <meshPhysicalMaterial color="#0f172a" transparent opacity={0.34} roughness={0.12} metalness={0.35} />
      </mesh>
      <mesh position={[0, 2.48, 0.08]}>
        <boxGeometry args={[9.4, 0.14, 2.12]} />
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.25} />
      </mesh>
      {[-4.4, -2.2, 0, 2.2, 4.4].map((rx) => (
        <mesh key={`rib-${rx}`} position={[rx, 1.25, -0.88]}>
          <cylinderGeometry args={[0.045, 0.045, 2.45, 8]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.28} />
        </mesh>
      ))}
      {/* 6 Recaro Racing-Style Padded Club Seats + Seated Substitutes in Neon Training Bibs */}
      {[-3.4, -2.05, -0.7, 0.7, 2.05, 3.4].map((bx, idx) => (
        <group key={bx} position={[bx, 0, -0.25]}>
          {/* Seat Cushion & High Racing Backrest */}
          <mesh position={[0, 0.36, 0.08]}>
            <boxGeometry args={[0.68, 0.16, 0.56]} />
            <meshStandardMaterial color="#0f172a" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.82, -0.18]}>
            <boxGeometry args={[0.64, 0.88, 0.16]} />
            <meshStandardMaterial color={color} roughness={0.48} />
          </mesh>
          {/* Seated Substitute Player in Neon Bib on 3 seats */}
          {idx % 2 === 0 && (
            <group position={[0, 0.52, 0.06]}>
              <mesh position={[0, 0.32, 0]}>
                <capsuleGeometry args={[0.16, 0.32, 4, 8]} />
                <meshStandardMaterial color="#a3e635" roughness={0.7} />
              </mesh>
              <mesh position={[0, 0.72, 0.02]}>
                <sphereGeometry args={[0.12, 10, 10]} />
                <meshStandardMaterial color={idx === 2 ? '#8d5524' : '#e0ac69'} roughness={0.6} />
              </mesh>
            </group>
          )}
        </group>
      ))}
      {/* Pitchside Hydration Cooler Box */}
      <mesh position={[-5.1, 0.28, 0.2]}>
        <boxGeometry args={[0.62, 0.48, 0.42]} />
        <meshStandardMaterial color="#0284c7" roughness={0.4} />
      </mesh>
      {/* Touchline Head Manager (Suit + Club Tie) */}
      <group ref={mgrRef} position={[0, 0, 2.1]}>
        <mesh position={[0, 1.65, 0]} castShadow>
          <sphereGeometry args={[0.14, 12, 12]} />
          <meshStandardMaterial color="#e8b896" roughness={0.65} />
        </mesh>
        <mesh position={[0, 1.15, 0]} castShadow>
          <cylinderGeometry args={[0.19, 0.17, 0.65, 10]} />
          <meshStandardMaterial color="#111827" roughness={0.55} />
        </mesh>
        <mesh position={[0, 1.2, 0.17]}>
          <boxGeometry args={[0.06, 0.35, 0.02]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.15, 0.14, 0.78, 10]} />
          <meshStandardMaterial color="#1f2937" roughness={0.6} />
        </mesh>
        <mesh ref={mgrLArmRef} position={[-0.23, 1.28, 0]}>
          <capsuleGeometry args={[0.045, 0.42, 6, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
        <mesh ref={mgrRArmRef} position={[0.23, 1.28, 0]}>
          <capsuleGeometry args={[0.045, 0.42, 6, 8]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
      </group>
      {/* Assistant Coach (Tracksuit) */}
      <group ref={asstRef} position={[1.45, 0, 1.85]}>
        <mesh position={[0, 1.62, 0]}>
          <sphereGeometry args={[0.13, 10, 10]} />
          <meshStandardMaterial color="#e8b896" />
        </mesh>
        <mesh position={[0, 1.12, 0]}>
          <cylinderGeometry args={[0.18, 0.16, 0.62, 10]} />
          <meshStandardMaterial color={color} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.44, 0]}>
          <cylinderGeometry args={[0.14, 0.13, 0.75, 10]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      </group>
    </group>
  );
}

/** Distant Stadium Broadcast Airship Blimp slowly circling high overhead */
function BroadcastSkyBlimp({ accentColor, isNight }: { accentColor: string; isNight: boolean }) {
  const blimpRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = blimpRef.current;
    if (!g) return;
    const ang = clock.elapsedTime * 0.045;
    g.position.set(Math.cos(ang) * 92, 64 + Math.sin(clock.elapsedTime * 0.3) * 1.8, Math.sin(ang) * 72);
    g.rotation.y = -ang;
  });

  return (
    <group ref={blimpRef} position={[92, 64, 0]}>
      <mesh scale={[2.6, 0.9, 0.9]}>
        <sphereGeometry args={[3.4, 16, 12]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.42} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0, 3.08]}>
        <boxGeometry args={[9.5, 1.35, 0.14]} />
        <meshStandardMaterial
          color={accentColor}
          emissive={accentColor}
          emissiveIntensity={isNight ? 1.8 : 0.6}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[0, -3.4, 0]}>
        <boxGeometry args={[3.6, 1.1, 1.4]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} />
      </mesh>
    </group>
  );
}

/** Animated Broadcast TV Jib Boom Crane Sweeping Behind Both Goals */
function BroadcastBoomCrane({ side }: { side: -1 | 1 }) {
  const armRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!armRef.current) return;
    const trackZ = THREE.MathUtils.clamp(stadiumFx.ballZ * 0.014, -0.42, 0.42);
    armRef.current.rotation.y = THREE.MathUtils.lerp(armRef.current.rotation.y, trackZ, 0.05);
    armRef.current.rotation.z =
      side * (0.26 + Math.sin(clock.elapsedTime * 0.6 + side) * 0.06);
  });

  return (
    <group position={[side * (HALF_LENGTH + 7.2), 0, -10.5 * side]}>
      <mesh position={[0, 1.1, 0]}>
        <cylinderGeometry args={[0.22, 0.36, 2.2, 10]} />
        <meshStandardMaterial color="#1e293b" metalness={0.75} roughness={0.3} />
      </mesh>
      <group ref={armRef} position={[0, 2.2, 0]}>
        <mesh position={[-side * 3.2, 0.9, 0]} rotation={[0, 0, side * 0.25]}>
          <boxGeometry args={[7.4, 0.16, 0.16]} />
          <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.28} />
        </mesh>
        {/* Red On-Air Tally Light & Camera Gimbal at Crane Tip */}
        <mesh position={[-side * 6.5, 1.8, 0]}>
          <boxGeometry args={[0.55, 0.35, 0.4]} />
          <meshStandardMaterial color="#111827" roughness={0.3} />
        </mesh>
        <mesh position={[-side * 6.5, 2.06, 0]}>
          <sphereGeometry args={[0.06, 8, 8]} />
          <meshStandardMaterial color="#ef4444" emissive="#ef4444" emissiveIntensity={2.5} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** 2 Live FIFA Assistant Referees (Linesmen) Sprinting Along Both Touchlines with Checkered Flags! */
function TouchlineAssistantReferees() {
  const northRef = useRef<THREE.Group>(null);
  const southRef = useRef<THREE.Group>(null);
  const northFlagRef = useRef<THREE.Group>(null);
  const southFlagRef = useRef<THREE.Group>(null);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime;
    const bx = stadiumFx.ballX;

    if (northRef.current) {
      const targetX = THREE.MathUtils.clamp(bx, -HALF_LENGTH + 2, 0);
      const prevX = northRef.current.position.x;
      const nx = THREE.MathUtils.lerp(prevX, targetX, Math.min(1, dt * 3.8));
      const spd = Math.abs(nx - prevX) / Math.max(0.01, dt);
      northRef.current.position.set(nx, spd > 0.4 ? Math.abs(Math.sin(t * 9)) * 0.07 : 0, -HALF_WIDTH - 1.55);
      if (northFlagRef.current) {
        northFlagRef.current.rotation.x = stadiumFx.offsideTrapTimer > 0 ? -1.4 : 0.25 + Math.sin(t * 4) * 0.08;
      }
    }

    if (southRef.current) {
      const targetX = THREE.MathUtils.clamp(bx, 0, HALF_LENGTH - 2);
      const prevX = southRef.current.position.x;
      const sx = THREE.MathUtils.lerp(prevX, targetX, Math.min(1, dt * 3.8));
      const spd = Math.abs(sx - prevX) / Math.max(0.01, dt);
      southRef.current.position.set(sx, spd > 0.4 ? Math.abs(Math.sin(t * 9 + 1.5)) * 0.07 : 0, HALF_WIDTH + 1.55);
      if (southFlagRef.current) {
        southFlagRef.current.rotation.x = stadiumFx.offsideTrapTimer > 0 ? -1.4 : 0.25 + Math.cos(t * 4) * 0.08;
      }
    }
  });

  const renderLinesman = (
    refObj: React.RefObject<THREE.Group>,
    flagRef: React.RefObject<THREE.Group>,
    initX: number,
    zPos: number,
    faceRotY: number
  ) => (
    <group ref={refObj} position={[initX, 0, zPos]} rotation={[0, faceRotY, 0]}>
      <mesh position={[0, 1.15, 0]} castShadow>
        <capsuleGeometry args={[0.16, 0.44, 4, 8]} />
        <meshStandardMaterial color="#facc15" roughness={0.55} />
      </mesh>
      <mesh position={[0, 1.62, 0]} castShadow>
        <sphereGeometry args={[0.125, 10, 8]} />
        <meshStandardMaterial color="#e8b896" roughness={0.55} />
      </mesh>
      <mesh position={[-0.07, 0.48, 0]} castShadow>
        <capsuleGeometry args={[0.06, 0.54, 4, 6]} />
        <meshStandardMaterial color="#111827" roughness={0.75} />
      </mesh>
      <mesh position={[0.07, 0.48, 0]} castShadow>
        <capsuleGeometry args={[0.06, 0.54, 4, 6]} />
        <meshStandardMaterial color="#111827" roughness={0.75} />
      </mesh>
      {/* Checkered FIFA Assistant Referee Flag */}
      <group ref={flagRef} position={[0.24, 1.15, 0.14]}>
        <mesh position={[0, 0.26, 0]}>
          <cylinderGeometry args={[0.014, 0.014, 0.62, 6]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.44, 0.16]}>
          <boxGeometry args={[0.02, 0.24, 0.32]} />
          <meshStandardMaterial color="#f97316" emissive="#eab308" emissiveIntensity={0.3} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );

  return (
    <group>
      {renderLinesman(northRef, northFlagRef, -18, -HALF_WIDTH - 1.55, 0)}
      {renderLinesman(southRef, southFlagRef, 18, HALF_WIDTH + 1.55, Math.PI)}
    </group>
  );
}

/** Animated Pitchside Substitutes Jogging Warm-Up Drills along North Touchline */
function TouchlineWarmupSubs({ homeColor, awayColor }: { homeColor: string; awayColor: string }) {
  const subsRef = useRef<Array<THREE.Group | null>>([]);
  const configs = useMemo(
    () => [
      { baseX: -28, z: -36.8, color: '#a3e635', shorts: homeColor, phase: 0 },
      { baseX: -24, z: -37.6, color: '#a3e635', shorts: homeColor, phase: 2.1 },
      { baseX: 24, z: -36.8, color: '#f97316', shorts: awayColor, phase: 1.0 },
      { baseX: 28, z: -37.6, color: '#f97316', shorts: awayColor, phase: 3.4 },
    ],
    [homeColor, awayColor]
  );

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    configs.forEach((cfg, i) => {
      const grp = subsRef.current[i];
      if (!grp) return;
      const wave = Math.sin(t * 0.55 + cfg.phase);
      const dir = Math.cos(t * 0.55 + cfg.phase) >= 0 ? Math.PI / 2 : -Math.PI / 2;
      const bounce = Math.abs(Math.sin(t * 7.5 + cfg.phase)) * 0.08;
      grp.position.set(cfg.baseX + wave * 5.2, bounce, cfg.z);
      grp.rotation.y = dir;
    });
  });

  return (
    <group>
      {configs.map((cfg, i) => (
        <group
          key={`warm-sub-${i}`}
          ref={(el) => {
            subsRef.current[i] = el;
          }}
          position={[cfg.baseX, 0, cfg.z]}
        >
          {/* Neon Training Bib Torso */}
          <mesh position={[0, 1.15, 0]} castShadow>
            <capsuleGeometry args={[0.17, 0.44, 4, 8]} />
            <meshStandardMaterial color={cfg.color} roughness={0.6} />
          </mesh>
          {/* Head */}
          <mesh position={[0, 1.62, 0]} castShadow>
            <sphereGeometry args={[0.13, 10, 8]} />
            <meshStandardMaterial color="#e5b797" roughness={0.55} />
          </mesh>
          {/* Shorts & Legs */}
          <mesh position={[-0.08, 0.48, 0]} castShadow>
            <capsuleGeometry args={[0.065, 0.55, 4, 6]} />
            <meshStandardMaterial color={cfg.shorts} roughness={0.7} />
          </mesh>
          <mesh position={[0.08, 0.48, 0]} castShadow>
            <capsuleGeometry args={[0.065, 0.55, 4, 6]} />
            <meshStandardMaterial color={cfg.shorts} roughness={0.7} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** 3D Referee Vanishing Spray Foam Line & Ball Spot Circle */
function VanishingSprayFoam() {
  const groupRef = useRef<THREE.Group>(null);
  const spotMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const wallMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const wallMeshRef = useRef<THREE.Mesh>(null);
  const spotMeshRef = useRef<THREE.Mesh>(null);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    if (!groupRef.current) return;
    if (!stadiumFx.sprayActive || stadiumFx.sprayTimer <= 0) {
      groupRef.current.visible = false;
      return;
    }
    stadiumFx.sprayTimer = Math.max(0, stadiumFx.sprayTimer - dt);
    if (stadiumFx.sprayTimer <= 0) {
      stadiumFx.sprayActive = false;
      groupRef.current.visible = false;
      return;
    }
    groupRef.current.visible = true;
    const opacity = Math.min(0.92, stadiumFx.sprayTimer / 3.0);
    if (spotMatRef.current) spotMatRef.current.opacity = opacity;
    if (wallMatRef.current) wallMatRef.current.opacity = opacity;
    if (spotMeshRef.current) {
      spotMeshRef.current.position.set(stadiumFx.spraySpotX, 0.025, stadiumFx.spraySpotZ);
    }
    if (wallMeshRef.current) {
      wallMeshRef.current.position.set(stadiumFx.sprayWallX, 0.026, stadiumFx.sprayWallZ);
      wallMeshRef.current.rotation.set(-Math.PI / 2, 0, stadiumFx.sprayWallAngle);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh ref={spotMeshRef} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.38, 0.52, 24]} />
        <meshBasicMaterial ref={spotMatRef} color="#ffffff" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <mesh ref={wallMeshRef} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 0.16]} />
        <meshBasicMaterial ref={wallMatRef} color="#ffffff" transparent opacity={0.9} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Derby Match 3D Flares (홍염) & Waving Flags in Stands */
function DerbyAtmosphere({ homeColor, awayColor }: { homeColor: string; awayColor: string }) {
  const groupRef = useRef<THREE.Group>(null);
  const flares = useMemo(
    () => [
      { x: -34, y: 4.5, z: -43, col: '#f97316' },
      { x: -16, y: 5.5, z: -44, col: homeColor },
      { x: 16, y: 5.5, z: -44, col: awayColor },
      { x: 34, y: 4.5, z: -43, col: '#ef4444' },
      { x: -38, y: 4.5, z: 43, col: '#fb923c' },
      { x: 38, y: 4.5, z: 43, col: '#f43f5e' },
    ],
    [homeColor, awayColor]
  );

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    groupRef.current.visible = stadiumFx.isDerby;
    if (!stadiumFx.isDerby) return;
    const t = clock.elapsedTime;
    groupRef.current.children.forEach((child, idx) => {
      const pulse = 0.85 + Math.sin(t * 6.5 + idx * 1.4) * 0.28;
      child.scale.set(pulse, 0.9 + Math.sin(t * 4.2 + idx) * 0.25, pulse);
    });
  });

  return (
    <group ref={groupRef} visible={false}>
      {flares.map((fl, i) => (
        <group key={i} position={[fl.x, fl.y, fl.z]}>
          {/* Glowing flare core */}
          <mesh>
            <sphereGeometry args={[0.55, 10, 10]} />
            <meshBasicMaterial color={fl.col} toneMapped={false} />
          </mesh>
          {/* Rising colored derby smoke plume */}
          <mesh position={[0, 3.2, 0]}>
            <coneGeometry args={[2.2, 6.2, 10]} />
            <meshBasicMaterial color={fl.col} transparent opacity={0.22} depthWrite={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Live-Updating 3D Stadium Jumbotron (Real-time Score, Clock & GOAL Celebration Takeover!) */
function StadiumJumbotron({ x, homeShort, awayShort, homeColor, awayColor }: {
  x: number;
  homeShort: string;
  awayShort: string;
  homeColor: string;
  awayColor: string;
}) {
  const { tex, canvas, ctx } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 192;
    const context = c.getContext('2d')!;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return { tex: t, canvas: c, ctx: context };
  }, []);

  const lastKeyRef = useRef('');

  useFrame(({ clock }) => {
    const isGoal = stadiumFx.goalLedTimer > 0;
    const pulseSlot = isGoal ? Math.floor(clock.elapsedTime * 5) % 2 : 0;
    const key = isGoal
      ? `GOAL-${stadiumFx.goalLedScorer}-${pulseSlot}`
      : `${stadiumFx.liveHomeScore}-${stadiumFx.liveAwayScore}-${stadiumFx.liveMinute}-${homeShort}-${awayShort}`;
    if (key === lastKeyRef.current) return;
    lastKeyRef.current = key;

    const w = canvas.width;
    const h = canvas.height;
    if (isGoal) {
      ctx.fillStyle = pulseSlot === 0 ? stadiumFx.goalLedColor : '#09111f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 66px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('GOOOOOAL!!', w / 2, 74);
      ctx.font = '900 30px sans-serif';
      ctx.fillStyle = '#fde047';
      ctx.fillText(stadiumFx.goalLedScorer || `${homeShort} ${stadiumFx.liveHomeScore} - ${stadiumFx.liveAwayScore} ${awayShort}`, w / 2, 140);
    } else {
      ctx.fillStyle = '#050a14';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = homeColor;
      ctx.fillRect(16, 20, 18, 152);
      ctx.fillStyle = awayColor;
      ctx.fillRect(w - 34, 20, 18, 152);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 56px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${homeShort}  ${stadiumFx.liveHomeScore} - ${stadiumFx.liveAwayScore}  ${awayShort}`, w / 2, 84);
      ctx.font = '800 24px monospace';
      ctx.fillStyle = '#00e5a0';
      ctx.fillText(`LIVE  •  ${stadiumFx.liveMinute}'  •  FC PRO ARENA`, w / 2, 146);
    }
    tex.needsUpdate = true;
  });

  const faceYaw = x > 0 ? -Math.PI / 2 : Math.PI / 2;

  return (
    <group position={[x, 16.5, 0]} rotation={[0, faceYaw, 0]}>
      <mesh>
        <boxGeometry args={[18, 6.8, 0.8]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0, 0.43]}>
        <planeGeometry args={[17, 6.1]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}

/**
 * Photorealistic Two-Part Humanoid Instanced Spectators (Molded Stadium Seats + Rounded Shoulders/Torso + Skin-Tone Heads + Camera Flashbulbs!)
 */
function CrowdInstanced({ accentA, accentB, isNight }: { accentA: string; accentB: string; isNight: boolean }) {
  const seatMeshRef = useRef<THREE.InstancedMesh>(null);
  const torsoMeshRef = useRef<THREE.InstancedMesh>(null);
  const headMeshRef = useRef<THREE.InstancedMesh>(null);
  const flashMeshRef = useRef<THREE.InstancedMesh>(null);
  const count = 2350;

  const { seatMats, torsoMats, headMats, jerseyCols, skinCols, seatCols, flashPositions } = useMemo(() => {
    const sMats: THREE.Matrix4[] = [];
    const tMats: THREE.Matrix4[] = [];
    const hMats: THREE.Matrix4[] = [];
    const jCols: THREE.Color[] = [];
    const skCols: THREE.Color[] = [];
    const stCols: THREE.Color[] = [];
    const flashes: Array<[number, number, number]> = [];

    const jerseyPalette = [
      accentA,
      accentA,
      accentA,
      accentA,
      accentB,
      accentB,
      '#f8fafc',
      '#1e293b',
      '#0f172a',
      '#334155',
      '#facc15',
      '#38bdf8',
      '#dc2626',
    ].map((c) => new THREE.Color(c));

    const skinPalette = ['#f2c9a6', '#e0ac69', '#c68642', '#8d5524', '#f6d5b8', '#b57b4c'].map(
      (c) => new THREE.Color(c)
    );
    const homeSeat = new THREE.Color(accentA).multiplyScalar(0.55);
    const awaySeat = new THREE.Color(accentB).multiplyScalar(0.55);

    const dummy = new THREE.Object3D();
    let idx = 0;

    const addFan = (x: number, y: number, z: number, yaw: number, isAwayEnd: boolean) => {
      if (idx >= count) return;
      const hVar = 0.92 + ((idx % 5) * 0.045);

      // Molded Stadium Seat Back
      dummy.position.set(x, y - 0.14, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.54, 0.56, 0.36);
      dummy.updateMatrix();
      sMats.push(dummy.matrix.clone());
      stCols.push(isAwayEnd ? awaySeat : homeSeat);

      // Rounded Humanoid Torso & Shoulders (Capsule)
      dummy.position.set(x, y + 0.04 * hVar, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.48, 0.54 * hVar, 0.34);
      dummy.updateMatrix();
      tMats.push(dummy.matrix.clone());
      jCols.push(jerseyPalette[(idx + (isAwayEnd ? 4 : 0)) % jerseyPalette.length]);

      // Sculpted Head Sphere atop Shoulders
      dummy.position.set(x, y + 0.44 * hVar, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(0.18, 0.2, 0.18);
      dummy.updateMatrix();
      hMats.push(dummy.matrix.clone());
      skCols.push(skinPalette[(idx * 7) % skinPalette.length]);

      if (idx % 48 === 0 && flashes.length < 40) {
        flashes.push([x, y + 0.55, z]);
      }
      idx++;
    };

    // North & South Lower + Upper Bowl
    for (const side of [-1, 1]) {
      const yaw = side < 0 ? 0 : Math.PI;
      const tierRows = [
        { zOff: 41.2, y: 1.85 },
        { zOff: 43.2, y: 3.1 },
        { zOff: 45.2, y: 4.35 },
        { zOff: 47.2, y: 5.6 },
        { zOff: 51.0, y: 9.15 },
        { zOff: 53.0, y: 10.55 },
        { zOff: 55.0, y: 11.95 },
        { zOff: 57.0, y: 13.35 },
      ];
      for (let t = 0; t < tierRows.length; t++) {
        for (let i = 0; i < 80; i++) {
          if (idx >= count) break;
          const x = -54 + (i / 79) * 108 + (((i * 19 + t * 7) % 5) - 2) * 0.12;
          if (side === -1 && t <= 1 && Math.abs(x) < 4.4) continue;
          // Leave realistic stadium stairway aisles clear!
          if (Math.abs((Math.abs(x) + 6) % 24 - 12) < 1.1) continue;
          addFan(x, tierRows[t].y, side * tierRows[t].zOff, yaw, false);
        }
      }
    }

    // East & West Lower + Upper Goal Ends
    for (const side of [-1, 1]) {
      const yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      const isAwayEnd = side > 0;
      const tierCols = [
        { xOff: 60.2, y: 1.85 },
        { xOff: 62.2, y: 3.1 },
        { xOff: 64.2, y: 4.35 },
        { xOff: 67.8, y: 8.55 },
        { xOff: 69.8, y: 9.95 },
        { xOff: 71.8, y: 11.35 },
      ];
      for (let t = 0; t < tierCols.length; t++) {
        for (let i = 0; i < 44; i++) {
          if (idx >= count) break;
          const z = -33 + (i / 43) * 66;
          if (Math.abs((Math.abs(z) + 5) % 22 - 11) < 1.0) continue;
          addFan(side * tierCols[t].xOff, tierCols[t].y, z, yaw, isAwayEnd);
        }
      }
    }

    // 4 Enclosed Curved Corner Bowl Sections
    const cornerSigns: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [sx, sz] of cornerSigns) {
      for (let ring = 0; ring < 5; ring++) {
        for (let s = 0; s < 10; s++) {
          if (idx >= count) break;
          const frac = (s + 0.5) / 10;
          const ang = frac * (Math.PI * 0.5);
          const rx = 56 + ring * 2.1 + Math.cos(ang) * 6.5;
          const rz = 37 + ring * 2.1 + Math.sin(ang) * 6.5;
          addFan(sx * rx, 2.2 + ring * 1.65, sz * rz, ang, sx > 0);
        }
      }
    }

    return {
      seatMats: sMats,
      torsoMats: tMats,
      headMats: hMats,
      jerseyCols: jCols,
      skinCols: skCols,
      seatCols: stCols,
      flashPositions: flashes,
    };
  }, [accentA, accentB]);

  React.useEffect(() => {
    const seats = seatMeshRef.current;
    const torsos = torsoMeshRef.current;
    const heads = headMeshRef.current;
    if (!seats || !torsos || !heads) return;
    for (let i = 0; i < seatMats.length; i++) {
      seats.setMatrixAt(i, seatMats[i]);
      seats.setColorAt(i, seatCols[i]);
      torsos.setMatrixAt(i, torsoMats[i]);
      torsos.setColorAt(i, jerseyCols[i]);
      heads.setMatrixAt(i, headMats[i]);
      heads.setColorAt(i, skinCols[i]);
    }
    seats.instanceMatrix.needsUpdate = true;
    torsos.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    if (seats.instanceColor) seats.instanceColor.needsUpdate = true;
    if (torsos.instanceColor) torsos.instanceColor.needsUpdate = true;
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  }, [seatMats, torsoMats, headMats, jerseyCols, skinCols, seatCols]);

  const lastLeaveRef = useRef(-1);
  const zeroMat = useMemo(() => new THREE.Matrix4().makeScale(0.0001, 0.0001, 0.0001), []);
  const flashDummy = useMemo(() => new THREE.Object3D(), []);

  useFrame(({ clock }) => {
    const torsos = torsoMeshRef.current;
    const heads = headMeshRef.current;
    if (!torsos || !heads) return;

    const bounceAmp = 0.032 + stadiumFx.crowdExcitement * 0.13;
    const bounceFreq = 2.4 + stadiumFx.crowdExcitement * 4.8;
    const yOff = Math.sin(clock.elapsedTime * bounceFreq) * bounceAmp;
    torsos.position.y = yOff;
    heads.position.y = yOff;

    // Home fans gradually leave early if home team is losing badly late in the match (leaving visible empty seats!)
    const leaveStep = Math.round(stadiumFx.crowdLeaveRatio * 10);
    if (leaveStep !== lastLeaveRef.current) {
      lastLeaveRef.current = leaveStep;
      const threshold = stadiumFx.crowdLeaveRatio;
      for (let i = 0; i < torsoMats.length; i++) {
        const seatHash = ((i * 2654435761) >>> 0) / 4294967295;
        if (seatHash < threshold) {
          torsos.setMatrixAt(i, zeroMat);
          heads.setMatrixAt(i, zeroMat);
        } else {
          torsos.setMatrixAt(i, torsoMats[i]);
          heads.setMatrixAt(i, headMats[i]);
        }
      }
      torsos.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
    }

    // Subtle, non-flickering stadium camera flashes in the stands
    const fm = flashMeshRef.current;
    if (fm && flashPositions.length > 0) {
      const t = clock.elapsedTime;
      for (let i = 0; i < flashPositions.length; i++) {
        const pulse = Math.sin(t * (2.6 + (i % 4) * 0.9) + i * 13.7);
        const active = isNight && pulse > 0.985 - stadiumFx.crowdExcitement * 0.018;
        if (active) {
          const [fx, fy, fz] = flashPositions[i];
          flashDummy.position.set(fx, fy, fz);
          flashDummy.scale.set(0.32, 0.32, 0.32);
        } else {
          flashDummy.position.set(0, -50, 0);
          flashDummy.scale.set(0.001, 0.001, 0.001);
        }
        flashDummy.updateMatrix();
        fm.setMatrixAt(i, flashDummy.matrix);
      }
      fm.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {/* Molded Stadium Seat Backs */}
      <instancedMesh ref={seatMeshRef} args={[undefined, undefined, seatMats.length]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 0.35]} />
        <meshStandardMaterial roughness={0.55} />
      </instancedMesh>
      {/* Humanoid Spectator Shoulders & Jerseys */}
      <instancedMesh ref={torsoMeshRef} args={[undefined, undefined, torsoMats.length]} frustumCulled={false}>
        <capsuleGeometry args={[0.5, 0.48, 4, 8]} />
        <meshStandardMaterial roughness={0.78} />
      </instancedMesh>
      {/* Humanoid Spectator Heads */}
      <instancedMesh ref={headMeshRef} args={[undefined, undefined, headMats.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 8, 8]} />
        <meshStandardMaterial roughness={0.62} />
      </instancedMesh>
      {/* Sparkling Stadium Camera Flashbulbs */}
      <instancedMesh ref={flashMeshRef} args={[undefined, undefined, Math.max(1, flashPositions.length)]} frustumCulled={false}>
        <sphereGeometry args={[0.4, 6, 6]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.95} depthWrite={false} />
      </instancedMesh>
    </group>
  );
}

interface StadiumProps {
  timeOfDay: TimeOfDay;
  weather?: WeatherCondition;
  homeColor: string;
  awayColor: string;
  homeShort?: string;
  awayShort?: string;
}

/** Animated 3D Rainfall Streaks for Rainy Pitch Conditions */
function RainStreaks() {
  const count = 520;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const drops = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 116,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 76,
        speed: 22 + Math.random() * 10,
      })),
    []
  );

  useFrame((_, rawDt) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(0.05, rawDt);
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.y -= d.speed * dt;
      d.x -= 2.4 * dt;
      if (d.y < 0.2) {
        d.y = 26 + Math.random() * 4;
        d.x = (Math.random() - 0.5) * 116;
        d.z = (Math.random() - 0.5) * 76;
      }
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(0, 0, -0.11);
      dummy.scale.set(0.025, 0.85, 0.025);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial color="#cbd5e1" transparent opacity={0.34} depthWrite={false} />
    </instancedMesh>
  );
}

/** Animated 3D Goal Pyrotechnic Fireworks Spark Burst behind both goals when a goal is scored! */
function GoalFireworksPyro() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 48;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const ang = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
        return {
          side: i % 2 === 0 ? 1 : -1,
          vx: Math.cos(ang) * (2.5 + (i % 5) * 1.4),
          vy: 12 + (i % 7) * 2.2,
          vz: Math.sin(ang) * (3.5 + (i % 4) * 1.6),
          delay: (i % 6) * 0.18,
          zBase: ((i % 5) - 2) * 5.2,
        };
      }),
    []
  );
  const col = useMemo(() => new THREE.Color(), []);

  useFrame(() => {
    const m = meshRef.current;
    if (!m) return;
    const tRem = stadiumFx.goalLedTimer;
    if (tRem <= 0.05) {
      m.visible = false;
      return;
    }
    m.visible = true;
    const elapsed = Math.max(0, 6.5 - tRem);
    col.set(stadiumFx.goalLedColor || '#00e5a0');
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.color.copy(col);

    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      const localT = Math.max(0, (elapsed - s.delay) % 2.1);
      const life = localT / 2.1;
      const x = s.side * (HALF_LENGTH + 4.5) + s.vx * localT * 0.45;
      const y = Math.max(0.4, 2.2 + s.vy * localT - 4.9 * localT * localT);
      const z = s.zBase + s.vz * localT * 0.55;
      const sc = Math.max(0.01, (1 - life) * 0.48);
      dummy.position.set(x, y, z);
      dummy.scale.set(sc, sc * 1.8, sc);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} visible={false} frustumCulled={false}>
      <octahedronGeometry args={[0.38, 0]} />
      <meshBasicMaterial color="#00e5a0" transparent opacity={0.92} depthWrite={false} />
    </instancedMesh>
  );
}

/** Animated 3D Winter Snowflakes for Champions League / Bundesliga Snow Night Matches */
function SnowFlakes() {
  const count = 650;
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const flakes = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: (Math.random() - 0.5) * 118,
        y: Math.random() * 28,
        z: (Math.random() - 0.5) * 78,
        speed: 2.2 + Math.random() * 2.4,
        phase: Math.random() * Math.PI * 2,
        size: 0.065 + Math.random() * 0.075,
      })),
    []
  );

  useFrame(({ clock }, rawDt) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const f = flakes[i];
      f.y -= f.speed * dt;
      f.x += Math.sin(t * 1.4 + f.phase) * 1.35 * dt;
      f.z += Math.cos(t * 1.1 + f.phase) * 0.9 * dt;
      if (f.y < 0.15) {
        f.y = 26 + Math.random() * 4;
        f.x = (Math.random() - 0.5) * 118;
        f.z = (Math.random() - 0.5) * 78;
      }
      dummy.position.set(f.x, f.y, f.z);
      dummy.rotation.set(t + f.phase, t * 0.7, 0);
      dummy.scale.setScalar(f.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#f8fafc" transparent opacity={0.82} depthWrite={false} />
    </instancedMesh>
  );
}

export const Stadium: React.FC<StadiumProps> = ({
  timeOfDay,
  weather = 'clear',
  homeColor,
  awayColor,
  homeShort = 'HOM',
  awayShort = 'AWY',
}) => {
  // Real 2K Photoscanned Grass004 PBR Textures (ambientCG CC0: Color + NormalGL + Roughness + AO!)
  const grassPbr = useTexture({
    map: '/assets/textures/grass/Grass004_2K-JPG_Color.jpg',
    normalMap: '/assets/textures/grass/Grass004_2K-JPG_NormalGL.jpg',
    roughnessMap: '/assets/textures/grass/Grass004_2K-JPG_Roughness.jpg',
    aoMap: '/assets/textures/grass/Grass004_2K-JPG_AmbientOcclusion.jpg',
  });
  React.useEffect(() => {
    Object.values(grassPbr).forEach((tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(26, 17);
      tex.anisotropy = 16;
      tex.needsUpdate = true;
    });
    grassPbr.map.colorSpace = THREE.SRGBColorSpace;
  }, [grassPbr]);

  const markingsTex = useMemo(() => getPitchMarkingsOverlayTexture(), []);
  const concreteHome = useMemo(() => getStadiumConcreteTexture(homeColor), [homeColor]);
  const concreteAway = useMemo(() => getStadiumConcreteTexture(awayColor), [awayColor]);
  const adTexHome = useMemo(() => createAdBoardTexture(homeColor, homeShort), [homeColor, homeShort]);
  const adTexAway = useMemo(() => createAdBoardTexture(awayColor, awayShort), [awayColor, awayShort]);

  // Smooth live LED perimeter board scrolling + GOAL Takeover countdown!
  const ledMatRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const goalBoost = stadiumFx.goalLedTimer > 0 ? 2.6 : 1.0;
    adTexHome.offset.x = (adTexHome.offset.x + dt * 0.085 * goalBoost) % 1;
    adTexAway.offset.x = (adTexAway.offset.x - dt * 0.085 * goalBoost + 1) % 1;
    if (stadiumFx.goalLedTimer > 0) {
      stadiumFx.goalLedTimer = Math.max(0, stadiumFx.goalLedTimer - dt);
      const flash = 0.65 + Math.abs(Math.sin(clock.elapsedTime * 10)) * 0.85;
      ledMatRefs.current.forEach((m) => {
        if (m) {
          m.emissive.set(stadiumFx.goalLedColor);
          m.emissiveIntensity = flash;
        }
      });
    } else {
      ledMatRefs.current.forEach((m) => {
        if (m) {
          m.emissive.set('#ffffff');
          m.emissiveIntensity = isNight ? 0.65 : 0.25;
        }
      });
    }
  });
  const isNight = timeOfDay === 'night';
  const isEvening = timeOfDay === 'evening';
  const isRain = weather === 'rain';
  const isHumid = weather === 'humid';
  const isSnow = weather === 'snow';
  const lightsOn = isNight || isEvening || isRain || isSnow;
  const vipTex = useMemo(() => getVipSkyboxTexture(isNight || isEvening), [isNight, isEvening]);
  const hdriFile = isNight
    ? '/assets/hdri/stadium_night.hdr'
    : isEvening
    ? '/assets/hdri/stadium_evening.hdr'
    : '/assets/hdri/stadium_day.hdr';

  const skyColor = isNight
    ? isRain
      ? '#030712'
      : '#040916'
    : isEvening
    ? isRain
      ? '#4b3648'
      : '#c2593f'
    : isRain
    ? '#64748b'
    : '#6cc6f5';

  const fogColor = isNight
    ? '#040916'
    : isEvening
    ? isRain
      ? '#524052'
      : '#d97757'
    : isRain
    ? '#7c8ea3'
    : isHumid
    ? '#b8ddf2'
    : '#c7e9fb';

  const pitchRoughness = isRain ? 0.34 : isHumid ? 0.56 : isNight ? 0.72 : 0.88;
  const pitchMetalness = isRain ? 0.17 : isHumid ? 0.09 : isNight ? 0.07 : 0.02;
  const turfFriction = isRain ? 0.48 : isHumid ? 0.68 : 0.85;

  const floodlightPositions: Array<[number, number]> = [
    [-66, -48],
    [66, -48],
    [-66, 48],
    [66, 48],
  ];

  return (
    <group>
      {/* Real Photographed Poly Haven 360° HDRI Sky & Studio PBR Reflections */}
      <color attach="background" args={[skyColor]} />
      <fog attach="fog" args={[fogColor, isRain ? 92 : isHumid ? 110 : 145, isRain ? 240 : 320]} />
      <Environment
        files={hdriFile}
        background={!isRain}
        backgroundBlurriness={isNight ? 0.04 : 0.06}
        backgroundIntensity={isNight ? 0.72 : isEvening ? 0.95 : 1.0}
        environmentIntensity={isNight ? 0.92 : isEvening ? 0.85 : 0.78}
      />
      {isNight && !isRain && <Stars radius={165} depth={60} count={1800} factor={3.2} saturation={0.2} fade speed={0.4} />}
      {!isRain && <BroadcastSkyBlimp accentColor={homeColor} isNight={isNight || isEvening} />}
      {isEvening && !isRain && (
        <mesh position={[-145, 38, -90]}>
          <sphereGeometry args={[9.5, 20, 16]} />
          <meshBasicMaterial color="#fdba74" fog={false} />
        </mesh>
      )}
      {isNight && !isRain && (
        <mesh position={[135, 78, -110]}>
          <sphereGeometry args={[6.2, 18, 14]} />
          <meshBasicMaterial color="#e0f2fe" fog={false} />
        </mesh>
      )}
      {isRain && <RainStreaks />}
      {isSnow && <SnowFlakes />}
      <GoalFireworksPyro />

      <ambientLight
        intensity={isNight ? 0.58 : isEvening ? 0.68 : isRain ? 0.64 : 0.84}
        color={isNight ? '#c4dcff' : isEvening ? '#ffd8b0' : isRain ? '#cbd5e1' : '#ffffff'}
      />
      <hemisphereLight
        args={[
          isNight ? '#1e3a8a' : isEvening ? '#fb923c' : isRain ? '#94a3b8' : '#e0f2fe',
          '#14532d',
          isNight ? 0.55 : isEvening ? 0.65 : 0.72,
        ]}
      />

      {/* Main Broadcast Key Light (14시 선명한 직사광 / 19시 긴 노을 그림자 / 야간 투광등) */}
      <directionalLight
        position={isNight ? [28, 62, 36] : isEvening ? [-68, 22, 32] : [36, 84, 26]}
        intensity={isNight ? 1.75 : isEvening ? 2.05 : isRain ? 1.55 : 2.3}
        color={isNight ? '#f0f7ff' : isEvening ? '#ffae63' : '#fffdf4'}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-64}
        shadow-camera-right={64}
        shadow-camera-top={46}
        shadow-camera-bottom={-46}
        shadow-camera-near={12}
        shadow-camera-far={185}
        shadow-bias={-0.00045}
        shadow-normalBias={0.042}
      />

      {/* Broadcast 3-Point Character Rim & Cool-Sky Fill Lights (Sculpts muscles, hair & shoulders in ALL times of day!) */}
      <directionalLight
        position={[-36, 52, -36]}
        intensity={isNight ? 0.96 : isEvening ? 0.68 : isRain ? 0.45 : 0.52}
        color={isEvening ? '#fef08a' : '#dbeafe'}
      />
      <directionalLight
        position={[38, 44, -34]}
        intensity={isNight ? 0.58 : isEvening ? 0.42 : 0.28}
        color={isEvening ? '#fed7aa' : '#e0f2fe'}
      />

      {/* Outer Track & Stadium Apron (Cleanly offset at y=-0.18 to eliminate ALL Z-fighting!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.18, 0]} receiveShadow>
        <planeGeometry args={[185, 140]} />
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          color={isSnow ? '#cfdbe6' : isRain ? '#3d6342' : '#4f7a54'}
          roughness={isRain ? 0.48 : isSnow ? 0.85 : 0.92}
        />
      </mesh>

      {/* Main FIFA Pitch: Real 2K Photoscanned Grass004 PBR Base + Mowed Stripes & Chalk Overlay + 18,000 Swaying 3D Blades! */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[PITCH_LENGTH + 6.4, PITCH_WIDTH + 4.8]} />
        <meshStandardMaterial
          map={grassPbr.map}
          normalMap={grassPbr.normalMap}
          normalScale={new THREE.Vector2(isRain ? 0.4 : 0.72, isRain ? 0.4 : 0.72)}
          roughnessMap={grassPbr.roughnessMap}
          aoMap={grassPbr.aoMap}
          aoMapIntensity={0.45}
          color={isSnow ? '#b8d4c8' : '#88bd7e'}
          roughness={pitchRoughness}
          metalness={pitchMetalness}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]} receiveShadow>
        <planeGeometry args={[PITCH_LENGTH + 6.4, PITCH_WIDTH + 4.8]} />
        <meshStandardMaterial
          map={markingsTex}
          transparent
          roughness={isRain ? 0.45 : 0.85}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
          polygonOffsetUnits={-4}
        />
      </mesh>
      <RealisticGrass timeOfDay={timeOfDay} weather={weather} />
      <PitchFXParticles />
      <FCTrainerOverlay />

      {/* Broadcast Spidercam Overhead Suspension Cables */}
      {[
        [
          [-64, 24, -46],
          [64, 24, 46],
        ],
        [
          [-64, 24, 46],
          [64, 24, -46],
        ],
      ].map((pair, idx) => (
        <mesh
          key={`spider-${idx}`}
          position={[0, 23.8, 0]}
          rotation={[0, idx === 0 ? Math.atan2(92, 128) : -Math.atan2(92, 128), Math.PI / 2]}
        >
          <cylinderGeometry args={[0.022, 0.022, 158, 6]} />
          <meshBasicMaterial color="#94a3b8" transparent opacity={0.22} />
        </mesh>
      ))}

      {/* Rapier Ground Collider (Weather-Adjusted Friction) */}
      <RigidBody type="fixed" restitution={isRain ? 0.62 : 0.58} friction={turfFriction}>
        <CuboidCollider args={[95, 0.5, 70]} position={[0, -0.5, 0]} />
      </RigidBody>

      {/* Pro Welded Aluminum Goals with Real Per-Vertex Deforming Hexagonal Nylon Nets */}
      <RealisticGoal side={-1} accentColor={homeColor} />
      <RealisticGoal side={1} accentColor={awayColor} />

      {/* Corner Flags */}
      <CornerFlag x={-HALF_LENGTH} z={-HALF_WIDTH} />
      <CornerFlag x={HALF_LENGTH} z={-HALF_WIDTH} />
      <CornerFlag x={HALF_LENGTH} z={HALF_WIDTH} />
      <CornerFlag x={-HALF_LENGTH} z={HALF_WIDTH} />

      {/* Team Dugouts, Touchline Managers, Vanishing Spray, Derby Flares & Broadcast Rail-Cam */}
      <TeamDugout x={-14} color={homeColor} team="home" />
      <TeamDugout x={14} color={awayColor} team="away" />
      {/* Illuminated Stadium Player Entrance Tunnel Arch & Turf Carpet (Midfield North) */}
      <group position={[0, 0, -40.2]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 2.2]}>
          <planeGeometry args={[5.2, 6.2]} />
          <meshStandardMaterial color="#0f172a" roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.85, -1.6]} castShadow>
          <boxGeometry args={[5.8, 3.7, 4.4]} />
          <meshStandardMaterial color="#090d16" roughness={0.65} metalness={0.3} />
        </mesh>
        {[-0.2, 0.9, 2.0].map((tz, ti) => (
          <mesh key={`arch-${ti}`} position={[0, 3.65, tz]}>
            <boxGeometry args={[5.6, 0.18, 0.24]} />
            <meshStandardMaterial
              color={homeColor}
              emissive={homeColor}
              emissiveIntensity={lightsOn ? 1.4 : 0.4}
              toneMapped={false}
            />
          </mesh>
        ))}
        {/* Side glass walls */}
        <mesh position={[-2.75, 1.8, 0.9]}>
          <boxGeometry args={[0.14, 3.6, 2.8]} />
          <meshStandardMaterial color="#38bdf8" transparent opacity={0.28} roughness={0.2} />
        </mesh>
        <mesh position={[2.75, 1.8, 0.9]}>
          <boxGeometry args={[0.14, 3.6, 2.8]} />
          <meshStandardMaterial color="#38bdf8" transparent opacity={0.28} roughness={0.2} />
        </mesh>
      </group>
      <TouchlineWarmupSubs homeColor={homeColor} awayColor={awayColor} />
      <TouchlineAssistantReferees />
      <BroadcastBoomCrane side={-1} />
      <BroadcastBoomCrane side={1} />
      {/* Pitchside Hi-Vis Orange Match Stewards Facing the Stands */}
      {[-38, -18, 18, 38].map((sx) => (
        <group key={`steward-${sx}`} position={[sx, 0, 38.4]}>
          <mesh position={[0, 0.55, 0]}>
            <boxGeometry args={[0.42, 0.52, 0.34]} />
            <meshStandardMaterial color="#0f172a" roughness={0.8} />
          </mesh>
          <mesh position={[0, 1.05, 0]}>
            <capsuleGeometry args={[0.16, 0.36, 4, 8]} />
            <meshStandardMaterial color="#f97316" roughness={0.55} />
          </mesh>
          <mesh position={[0, 1.44, 0]}>
            <sphereGeometry args={[0.12, 8, 8]} />
            <meshStandardMaterial color="#e8b896" roughness={0.6} />
          </mesh>
        </group>
      ))}
      <VanishingSprayFoam />
      <DerbyAtmosphere homeColor={homeColor} awayColor={awayColor} />
      <BroadcastRailCam />
      {/* Pitchside Broadcast Parabolic Sound Mics & Spare Match-Ball Plinths Behind Both Goals */}
      {([-1, 1] as const).map((side) =>
        [-6.5, 6.5].map((mz, mi) => (
          <group key={`mic-${side}-${mi}`} position={[side * (HALF_LENGTH + 4.4), 0, mz]}>
            <mesh position={[0, 0.42, 0]}>
              <cylinderGeometry args={[0.03, 0.05, 0.84, 8]} />
              <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
            </mesh>
            <mesh position={[-side * 0.08, 0.88, 0]} rotation={[0, 0, side * Math.PI * 0.44]}>
              <cylinderGeometry args={[0.24, 0.05, 0.14, 14, 1, true]} />
              <meshStandardMaterial color="#cbd5e1" transparent opacity={0.62} roughness={0.2} side={THREE.DoubleSide} />
            </mesh>
            {mi === 0 && (
              <group position={[0, 0, 2.8]}>
                <mesh position={[0, 0.34, 0]}>
                  <cylinderGeometry args={[0.09, 0.16, 0.68, 12]} />
                  <meshStandardMaterial color="#0f172a" roughness={0.45} />
                </mesh>
                <mesh position={[0, 0.86, 0]} castShadow>
                  <sphereGeometry args={[0.21, 14, 12]} />
                  <meshStandardMaterial color="#f8fafc" roughness={0.32} />
                </mesh>
              </group>
            )}
          </group>
        ))
      )}
      {[-28, 0, 28].map((cx) => (
        <group key={`cam-${cx}`} position={[cx, 0, 39.2]}>
          <mesh position={[0, 0.85, 0]}>
            <cylinderGeometry args={[0.08, 0.2, 1.7, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 1.8, -0.15]}>
            <boxGeometry args={[0.55, 0.34, 0.72]} />
            <meshStandardMaterial color="#0f172a" roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.8, -0.55]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.1, 0.12, 0.25, 10]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.6} />
          </mesh>
        </group>
      ))}

      {/* Crisp LED Perimeter Advertising Boards (reacts with GOAL Celebration Club-Color Takeover!) */}
      {[-37.4, 37.4].map((zPos, i) => (
        <mesh key={i} position={[0, 0.58, zPos]}>
          <boxGeometry args={[110, 1.1, 0.36]} />
          <meshStandardMaterial
            ref={(el) => {
              ledMatRefs.current[i] = el;
            }}
            map={i === 0 ? adTexHome : adTexAway}
            emissive="#ffffff"
            emissiveMap={i === 0 ? adTexHome : adTexAway}
            emissiveIntensity={isNight ? 0.65 : 0.25}
            roughness={0.3}
          />
        </mesh>
      ))}
      {[-57.6, 57.6].map((xPos, i) => (
        <mesh key={i} position={[xPos, 0.58, 0]}>
          <boxGeometry args={[0.36, 1.1, 74]} />
          <meshStandardMaterial
            ref={(el) => {
              ledMatRefs.current[i + 2] = el;
            }}
            map={i === 0 ? adTexHome : adTexAway}
            emissive="#ffffff"
            emissiveMap={i === 0 ? adTexHome : adTexAway}
            emissiveIntensity={isNight ? 0.65 : 0.25}
            roughness={0.3}
          />
        </mesh>
      ))}

      {/* 4th Official standing beside center touchline with glowing electronic board */}
      <group position={[0, 0, -38.4]}>
        <mesh position={[0, 0.96, 0]}>
          <capsuleGeometry args={[0.16, 0.55, 4, 8]} />
          <meshStandardMaterial color="#111827" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.54, 0]}>
          <sphereGeometry args={[0.13, 10, 10]} />
          <meshStandardMaterial color="#e0ac69" roughness={0.55} />
        </mesh>
        <mesh position={[0.28, 1.25, 0.22]}>
          <boxGeometry args={[0.48, 0.28, 0.05]} />
          <meshStandardMaterial color="#0f172a" emissive="#22c55e" emissiveIntensity={0.45} />
        </mesh>
      </group>

      {/* Architectural Stadium Vomitory Entry Tunnels + Glowing Green EXIT Portals */}
      {[-1, 1].map((side) =>
        [-34, -14, 14, 34].map((vx) => (
          <group key={`vom-${side}-${vx}`} position={[vx, 2.2, side * 42.4]}>
            <mesh>
              <boxGeometry args={[3.4, 2.6, 1.8]} />
              <meshStandardMaterial color="#050811" roughness={0.9} />
            </mesh>
            <mesh position={[0, 1.48, -side * 0.92]}>
              <boxGeometry args={[1.2, 0.26, 0.08]} />
              <meshStandardMaterial color="#22c55e" emissive="#22c55e" emissiveIntensity={1.2} />
            </mesh>
          </group>
        ))
      )}

      {/* Twin Jumbotron Scoreboards */}
      <StadiumJumbotron
        x={69}
        homeShort={homeShort}
        awayShort={awayShort}
        homeColor={homeColor}
        awayColor={awayColor}
      />
      <StadiumJumbotron
        x={-69}
        homeShort={homeShort}
        awayShort={awayShort}
        homeColor={homeColor}
        awayColor={awayColor}
      />

      {/* Illuminated Center Players' Tunnel on Main North Stand */}
      <group position={[0, 0, -40.2]}>
        <mesh position={[0, 2.0, -0.8]}>
          <boxGeometry args={[6.6, 4.0, 2.8]} />
          <meshStandardMaterial color="#0b1120" roughness={0.6} />
        </mesh>
        {/* Glowing Tunnel Archway */}
        <mesh position={[0, 3.85, 0.55]}>
          <boxGeometry args={[6.8, 0.35, 0.4]} />
          <meshStandardMaterial color={homeColor} emissive={homeColor} emissiveIntensity={isNight ? 1.5 : 0.6} />
        </mesh>
        <mesh position={[-3.25, 1.95, 0.55]}>
          <boxGeometry args={[0.32, 3.9, 0.4]} />
          <meshStandardMaterial color={homeColor} emissive={homeColor} emissiveIntensity={isNight ? 1.2 : 0.4} />
        </mesh>
        <mesh position={[3.25, 1.95, 0.55]}>
          <boxGeometry args={[0.32, 3.9, 0.4]} />
          <meshStandardMaterial color={homeColor} emissive={homeColor} emissiveIntensity={isNight ? 1.2 : 0.4} />
        </mesh>
        {/* Tunnel Red Carpet Ramp */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 1.3]}>
          <planeGeometry args={[5.4, 3.6]} />
          <meshStandardMaterial color="#1e293b" roughness={0.75} />
        </mesh>
      </group>

      {/* Pitchside Photographers (behind goal lines) & Hi-Vis Stewards */}
      {[-1, 1].map((gx) => (
        <group key={`photogs-${gx}`}>
          {[-14, -9.5, 9.5, 14].map((pz, idx) => (
            <group key={idx} position={[gx * 56.1, 0, pz]} rotation={[0, gx > 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
              {/* Stool & Seated Photographer */}
              <mesh position={[0, 0.48, 0]}>
                <boxGeometry args={[0.42, 0.56, 0.36]} />
                <meshStandardMaterial color="#1e293b" roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.9, 0]}>
                <sphereGeometry args={[0.14, 10, 10]} />
                <meshStandardMaterial color="#e0ac69" roughness={0.65} />
              </mesh>
              {/* Long White Telephoto Sports Lens */}
              <mesh position={[0, 0.78, 0.36]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.055, 0.045, 0.48, 8]} />
                <meshStandardMaterial color="#f8fafc" metalness={0.35} roughness={0.3} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {/* Hi-Vis Neon Stewards Along Both Touchlines */}
      {[-34, -18, 18, 34].map((sx) =>
        [-38.8, 38.8].map((sz, i) => (
          <group key={`stw-${sx}-${i}`} position={[sx, 0, sz]}>
            <mesh position={[0, 0.92, 0]}>
              <capsuleGeometry args={[0.18, 0.52, 4, 8]} />
              <meshStandardMaterial color="#bef264" emissive="#84cc16" emissiveIntensity={0.25} roughness={0.7} />
            </mesh>
            <mesh position={[0, 1.48, 0]}>
              <sphereGeometry args={[0.13, 8, 8]} />
              <meshStandardMaterial color="#d8a274" roughness={0.7} />
            </mesh>
          </group>
        ))
      )}

      {/* World-Class 2-Tier Stadium Stands + Concrete Terraces + Glass Skyboxes + Translucent Cantilever Roof */}
      {[-1, 1].map((side) => (
        <group key={`ns-${side}`}>
          {/* Front Tempered-Glass Safety Balustrade */}
          <mesh position={[0, 1.55, side * 39.8]}>
            <boxGeometry args={[118, 0.95, 0.1]} />
            <meshPhysicalMaterial
              color="#93c5fd"
              roughness={0.12}
              metalness={0.2}
              transparent
              opacity={0.26}
            />
          </mesh>
          {/* Lower Tier Concrete Terraces with Safety Stair Aisles */}
          {[0, 1, 2, 3].map((tier) => (
            <mesh
              key={`lt-${tier}`}
              position={[0, 0.8 + tier * 1.25, side * (41.2 + tier * 2.0)]}
              receiveShadow
            >
              <boxGeometry args={[120, 1.25, 2.05]} />
              <meshStandardMaterial map={concreteHome} roughness={0.86} />
            </mesh>
          ))}
          {/* Illuminated Architectural VIP Glass Skybox & Hospitality Band */}
          <group position={[0, 6.95, side * 49.0]}>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[118, 2.1, 1.8]} />
              <meshStandardMaterial
                map={vipTex}
                emissive="#ffffff"
                emissiveMap={vipTex}
                emissiveIntensity={isNight ? 0.95 : isEvening ? 0.65 : 0.15}
                roughness={0.22}
                metalness={0.62}
              />
            </mesh>
            {/* Horizontal Mid-Tier LED Ribbon Board */}
            <mesh position={[0, -1.12, -side * 0.95]}>
              <boxGeometry args={[118, 0.44, 0.18]} />
              <meshStandardMaterial
                map={side < 0 ? adTexHome : adTexAway}
                emissive="#ffffff"
                emissiveMap={side < 0 ? adTexHome : adTexAway}
                emissiveIntensity={isNight ? 0.8 : 0.32}
              />
            </mesh>
          </group>
          {/* Upper Tier + Roof Canopy + Cathedral Arch: render ONLY on North Stand (side < 0) so the South broadcast camera (+Z) NEVER gets blocked by roof/walls when viewing the bottom touchline! */}
          {side < 0 && (
            <>
              {/* Upper Tier (4 steep European decks) */}
              {[0, 1, 2, 3].map((tier) => (
                <mesh
                  key={`ut-${tier}`}
                  position={[0, 8.2 + tier * 1.4, side * (51.0 + tier * 2.0)]}
                  receiveShadow
                >
                  <boxGeometry args={[122, 1.4, 2.05]} />
                  <meshStandardMaterial map={concreteHome} roughness={0.86} />
                </mesh>
              ))}
              {/* Exterior Structural Stadium Wall */}
              <mesh position={[0, 9.2, side * 58.6]}>
                <boxGeometry args={[126, 18.6, 1.2]} />
                <meshStandardMaterial color="#0f172a" roughness={0.7} metalness={0.35} />
              </mesh>
              {/* Outer Opaque Acoustic Roof + Inner Translucent Polycarbonate Skylight Edge */}
              <mesh position={[0, 18.2, side * 52.2]}>
                <boxGeometry args={[128, 0.55, 15.2]} />
                <meshStandardMaterial color="#0c1322" roughness={0.48} metalness={0.45} />
              </mesh>
              <mesh position={[0, 18.1, side * 41.9]}>
                <boxGeometry args={[126, 0.2, 5.4]} />
                <meshPhysicalMaterial
                  color="#e0f2fe"
                  roughness={0.2}
                  metalness={0.1}
                  transparent
                  opacity={0.42}
                />
              </mesh>
              {/* White Structural Tubular Steel Roof Girders */}
              {[-52, -35, -18, 0, 18, 35, 52].map((gx) => (
                <mesh key={`truss-ns-${gx}`} position={[gx, 17.75, side * 49.4]}>
                  <boxGeometry args={[0.45, 0.65, 20.6]} />
                  <meshStandardMaterial color="#e2e8f0" metalness={0.62} roughness={0.32} />
                </mesh>
              ))}
              <mesh position={[0, 17.85, side * 39.2]}>
                <boxGeometry args={[126, 0.28, 0.42]} />
                <meshStandardMaterial
                  color="#ffffff"
                  emissive={isNight ? '#e0f2fe' : isEvening ? '#fde68a' : '#cbd5e1'}
                  emissiveIntensity={isNight ? 2.2 : isEvening ? 1.3 : 0.25}
                />
              </mesh>
              {/* Iconic Soaring White Steel Cathedral Roof Arch Truss */}
              <mesh position={[0, 18.6, side * 49.6]} rotation={[0, 0, 0]}>
                <torusGeometry args={[58, 0.55, 10, 40, Math.PI]} />
                <meshStandardMaterial color="#f1f5f9" metalness={0.68} roughness={0.28} />
              </mesh>
            </>
          )}
        </group>
      ))}

      {[-1, 1].map((side) => (
        <group key={`ew-${side}`}>
          {/* Lower Goal End Tier */}
          {[0, 1, 2].map((tier) => (
            <mesh
              key={`ewl-${tier}`}
              position={[side * (60.2 + tier * 2.0), 0.8 + tier * 1.25, 0]}
              receiveShadow
            >
              <boxGeometry args={[2.05, 1.25, 78]} />
              <meshStandardMaterial map={side < 0 ? concreteHome : concreteAway} roughness={0.86} />
            </mesh>
          ))}
          {/* Mid-Tier Hospitality & LED Ribbon Behind Goals */}
          <group position={[side * 65.8, 6.2, 0]}>
            <mesh position={[0, 0, 0]}>
              <boxGeometry args={[1.8, 2.0, 76]} />
              <meshStandardMaterial
                map={vipTex}
                emissive="#ffffff"
                emissiveMap={vipTex}
                emissiveIntensity={isNight ? 0.9 : isEvening ? 0.6 : 0.14}
                roughness={0.22}
                metalness={0.62}
              />
            </mesh>
            <mesh position={[-side * 0.95, -1.04, 0]}>
              <boxGeometry args={[0.18, 0.44, 76]} />
              <meshStandardMaterial
                map={side < 0 ? adTexHome : adTexAway}
                emissive="#ffffff"
                emissiveMap={side < 0 ? adTexHome : adTexAway}
                emissiveIntensity={isNight ? 0.78 : 0.3}
              />
            </mesh>
          </group>
          {/* Upper Goal End Tier */}
          {[0, 1, 2].map((tier) => (
            <mesh
              key={`ewu-${tier}`}
              position={[side * (67.8 + tier * 2.0), 7.6 + tier * 1.4, 0]}
              receiveShadow
            >
              <boxGeometry args={[2.05, 1.4, 80]} />
              <meshStandardMaterial map={side < 0 ? concreteHome : concreteAway} roughness={0.86} />
            </mesh>
          ))}
          <mesh position={[side * 73.2, 8.6, 0]}>
            <boxGeometry args={[1.2, 17.5, 84]} />
            <meshStandardMaterial color="#0f172a" roughness={0.72} metalness={0.35} />
          </mesh>
          {/* Goal-End Roof Canopy + Translucent Rim + Steel Girders */}
          <mesh position={[side * 68.5, 17.2, 0]}>
            <boxGeometry args={[12.5, 0.55, 84]} />
            <meshStandardMaterial color="#0c1322" roughness={0.48} metalness={0.45} />
          </mesh>
          <mesh position={[side * 60.2, 17.1, 0]}>
            <boxGeometry args={[4.4, 0.2, 82]} />
            <meshPhysicalMaterial
              color="#e0f2fe"
              roughness={0.2}
              metalness={0.1}
              transparent
              opacity={0.42}
            />
          </mesh>
          {[-30, -15, 0, 15, 30].map((gz) => (
            <mesh key={`truss-ew-${gz}`} position={[side * 66.4, 16.75, gz]}>
              <boxGeometry args={[16.4, 0.55, 0.42]} />
              <meshStandardMaterial color="#e2e8f0" metalness={0.62} roughness={0.32} />
            </mesh>
          ))}
        </group>
      ))}

      {/* 4 Enclosed Curved Corner Bowl Towers (No Open Gaps!) */}
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz], idx) => (
        <group
          key={`corner-bowl-${idx}`}
          position={[sx * 64, 0, sz * 45.5]}
          rotation={[0, (sx * sz > 0 ? -1 : 1) * (Math.PI / 4), 0]}
        >
          {[0, 1, 2, 3, 4].map((r) => (
            <mesh key={r} position={[0, 1.1 + r * 1.65, r * 1.65 * (sz > 0 ? 1 : -1)]}>
              <boxGeometry args={[20, 1.65, 2.0]} />
              <meshStandardMaterial map={sx < 0 ? concreteHome : concreteAway} roughness={0.86} />
            </mesh>
          ))}
          <mesh position={[0, 16.8, 0]}>
            <boxGeometry args={[22, 0.55, 14]} />
            <meshStandardMaterial color="#0c1322" roughness={0.5} metalness={0.45} />
          </mesh>
        </group>
      ))}

      {/* Instanced Photorealistic Two-Part Spectators + Seats + Camera Flashbulbs */}
      <CrowdInstanced accentA={homeColor} accentB={awayColor} isNight={isNight || isEvening} />

      {/* 4 Iconic Steel Lattice Floodlight Towers + 15-Lamp LED Matrix Banks + Volumetric Light Cones */}
      {floodlightPositions.map(([fx, fz], i) => {
        const yaw = Math.atan2(-fx, -fz);
        return (
          <group key={i} position={[fx, 0, fz]}>
            {/* 4-Pillar Tapered Steel Lattice Pylon */}
            {[
              [-0.7, -0.7],
              [0.7, -0.7],
              [-0.7, 0.7],
              [0.7, 0.7],
            ].map(([lx, lz], li) => (
              <mesh key={li} position={[lx, 15.5, lz]}>
                <cylinderGeometry args={[0.12, 0.22, 31, 8]} />
                <meshStandardMaterial color="#64748b" metalness={0.75} roughness={0.32} />
              </mesh>
            ))}
            {[6, 12, 18, 24, 30].map((hy) => (
              <mesh key={`brace-${hy}`} position={[0, hy, 0]}>
                <boxGeometry args={[1.55, 0.22, 1.55]} />
                <meshStandardMaterial color="#475569" metalness={0.7} roughness={0.35} />
              </mesh>
            ))}
            {/* Multi-Lamp High-Intensity LED Floodlight Housing */}
            <group position={[0, 31.8, 0]} rotation={[0.38, yaw, 0]}>
              <mesh>
                <boxGeometry args={[6.8, 3.6, 0.72]} />
                <meshStandardMaterial color="#1e293b" metalness={0.68} roughness={0.35} />
              </mesh>
              {[-2.2, -1.1, 0, 1.1, 2.2].map((bx, bi) =>
                [-0.95, 0, 0.95].map((by, bj) => (
                  <mesh key={`lamp-${bi}-${bj}`} position={[bx, by, 0.4]}>
                    <boxGeometry args={[0.82, 0.68, 0.12]} />
                    <meshStandardMaterial
                      color="#ffffff"
                      emissive={isEvening ? '#fffbeb' : '#ffffff'}
                      emissiveIntensity={isNight ? 4.2 : isEvening ? 2.8 : isRain ? 2.1 : 0.35}
                      toneMapped={false}
                    />
                  </mesh>
                ))
              )}
            </group>
            {lightsOn && (
              <>
                <mesh position={[0, 31.8, 0]}>
                  <sphereGeometry args={[3.8, 12, 12]} />
                  <meshBasicMaterial
                    color={isEvening ? '#fef08a' : '#e0f2fe'}
                    transparent
                    opacity={isNight ? 0.16 : 0.1}
                    depthWrite={false}
                  />
                </mesh>
                <mesh position={[-fx * 0.16, 19, -fz * 0.16]} rotation={[0.62 * Math.sign(fz), 0, -0.58 * Math.sign(fx)]}>
                  <coneGeometry args={[10.5, 28, 16, 1, true]} />
                  <meshBasicMaterial
                    color={isEvening ? '#fde68a' : '#bae6fd'}
                    transparent
                    opacity={isNight ? 0.052 : 0.032}
                    depthWrite={false}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </>
            )}
          </group>
        );
      })}
    </group>
  );
};
