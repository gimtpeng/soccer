import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, RapierRigidBody } from '@react-three/rapier';
import { BALL_RADIUS } from '../../systems/physics/ballPhysics';
import { getSoftShadowTexture } from '../../systems/graphics/pbrTextures';
import { BallTrailKind } from '../../types/game';

const cachedBallTextures = new Map<
  boolean,
  { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }
>();

function createSoccerBallTexture(isWinter: boolean): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const existing = cachedBallTextures.get(isWinter);
  if (existing) return existing;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Pearl-white FIFA official match ball OR Hi-Vis Winter Neon Yellow-Orange match ball for snow!
  const bg = ctx.createLinearGradient(0, 0, size, size);
  if (isWinter) {
    bg.addColorStop(0, '#fef08a');
    bg.addColorStop(0.5, '#facc15');
    bg.addColorStop(1, '#fb923c');
  } else {
    bg.addColorStop(0, '#f8fafc');
    bg.addColorStop(0.5, '#ffffff');
    bg.addColorStop(1, '#e2e8f0');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle aerodynamic dimple texture
  for (let y = 8; y < size; y += 16) {
    for (let x = 8; x < size; x += 16) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.035)';
      ctx.beginPath();
      ctx.arc(x + ((y / 16) % 2) * 8, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Geometric modern match-ball interlocking panels + thermal seam grooves
  const drawProPanel = (
    cx: number,
    cy: number,
    r: number,
    fillA: string,
    fillB: string,
    accent: string,
    rot: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, fillA);
    grad.addColorStop(1, fillB);

    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    // Dynamic inner speed chevron / star print for clear spin visibility
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const x = Math.cos(angle) * (r * 0.52);
      const y = Math.sin(angle) * (r * 0.52);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Seam connectors radiating outward
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      ctx.lineTo(Math.cos(angle) * (r * 1.92), Math.sin(angle) * (r * 1.92));
      ctx.stroke();
    }
    ctx.restore();
  };

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) {
      const cx = (col + (row % 2) * 0.5) * (size / 5);
      const cy = (row + 0.5) * (size / 4);
      const isPrimary = (row + col) % 2 === 0;
      drawProPanel(
        cx,
        cy,
        46,
        isWinter
          ? isPrimary
            ? '#1e1b4b'
            : '#be123c'
          : isPrimary
          ? '#0b1120'
          : '#0284c7',
        isWinter
          ? isPrimary
            ? '#312e81'
            : '#e11d48'
          : isPrimary
          ? '#1e293b'
          : '#1d4ed8',
        isWinter ? '#fef08a' : isPrimary ? '#facc15' : '#38bdf8',
        (row + col) * 0.35
      );
    }
  }

  // FIFA-style micro branding ring
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WEBKICK PRO • MATCH BALL', size * 0.5, size * 0.5);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  // Matching seam/dimple bump map
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 512;
  bCanvas.height = 512;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, 512, 512);
  for (let y = 4; y < 512; y += 8) {
    for (let x = 4; x < 512; x += 8) {
      bCtx.fillStyle = '#a0a0a0';
      bCtx.beginPath();
      bCtx.arc(x + ((y / 8) % 2) * 4, y, 1.5, 0, Math.PI * 2);
      bCtx.fill();
    }
  }
  const bump = new THREE.CanvasTexture(bCanvas);
  const res = { map, bump };
  cachedBallTextures.set(isWinter, res);
  return res;
}

const TRAIL_COUNT = 20;

interface SoccerBallProps {
  ballBodyRef: React.MutableRefObject<RapierRigidBody | null>;
  replayModeRef: React.MutableRefObject<boolean>;
  replayBallPosRef: React.MutableRefObject<[number, number, number]>;
  powerTrailRef: React.MutableRefObject<{ timer: number; kind: BallTrailKind }>;
  isWinterBall?: boolean;
}

export const SoccerBall: React.FC<SoccerBallProps> = ({
  ballBodyRef,
  replayModeRef,
  replayBallPosRef,
  powerTrailRef,
  isWinterBall = false,
}) => {
  const { map: ballTex, bump: ballBump } = useMemo(
    () => createSoccerBallTexture(isWinterBall),
    [isWinterBall]
  );
  const softShadowTex = useMemo(() => getSoftShadowTexture(), []);
  const shadowRef = useRef<THREE.Mesh>(null);
  const aerialRingRef = useRef<THREE.Mesh>(null);
  const winterRingRef = useRef<THREE.Mesh>(null);
  const vortexRef = useRef<THREE.Mesh>(null);
  const replayMeshRef = useRef<THREE.Mesh>(null);
  const liveMeshRef = useRef<THREE.Mesh>(null);
  const trailMeshesRef = useRef<Array<THREE.Mesh | null>>([]);
  const trailHistoryRef = useRef<Array<[number, number, number]>>([]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const isReplay = replayModeRef.current;
    if (liveMeshRef.current) liveMeshRef.current.visible = !isReplay;
    if (replayMeshRef.current) {
      replayMeshRef.current.visible = isReplay;
      if (isReplay) {
        const [rx, ry, rz] = replayBallPosRef.current;
        replayMeshRef.current.position.set(rx, ry, rz);
        replayMeshRef.current.rotation.x += dt * 4.5;
        replayMeshRef.current.rotation.z += dt * 3.5;
      }
    }

    let bx = 0;
    let by = BALL_RADIUS;
    let bz = 0;
    if (isReplay) {
      [bx, by, bz] = replayBallPosRef.current;
    } else if (ballBodyRef.current) {
      const t = ballBodyRef.current.translation();
      bx = t.x;
      by = t.y;
      bz = t.z;
    }

    if (shadowRef.current) {
      shadowRef.current.position.set(bx, 0.025, bz);
      const scale = Math.max(0.38, 1 - Math.max(0, by - BALL_RADIUS) * 0.075);
      shadowRef.current.scale.set(scale, scale, 1);
    }
    // Wave 70: Diegetic Airborne Cross/Corner Drop-Zone Timing Ring for Headers & Overhead Kicks!
    if (aerialRingRef.current) {
      const airborne = by > 1.25;
      aerialRingRef.current.visible = airborne;
      if (airborne) {
        aerialRingRef.current.position.set(bx, 0.036, bz);
        const dropFrac = Math.min(1, (by - 1.25) / 5.5);
        const rScale = 0.72 + dropFrac * 1.15;
        aerialRingRef.current.scale.set(rScale, rScale, 1);
        const aMat = aerialRingRef.current.material as THREE.MeshBasicMaterial;
        // Shifts cyan -> emerald-gold as the ball drops into optimal header/bicycle-kick strike height (1.25..2.3m)!
        if (by <= 2.35) {
          aMat.color.set('#00ff88');
          aMat.opacity = 0.78;
        } else {
          aMat.color.set('#38bdf8');
          aMat.opacity = 0.48;
        }
      }
    }
    if (winterRingRef.current) {
      winterRingRef.current.visible = isWinterBall;
      if (isWinterBall) {
        winterRingRef.current.position.set(bx, 0.035, bz);
      }
    }

    const trail = powerTrailRef.current;
    if (vortexRef.current) {
      const showVortex =
        trail.timer > 0.08 &&
        (trail.kind === 'laser' || trail.kind === 'torpedo' || trail.kind === 'power');
      vortexRef.current.visible = showVortex;
      if (showVortex) {
        vortexRef.current.position.set(bx, by, bz);
        vortexRef.current.rotation.y += dt * 16;
        vortexRef.current.rotation.x += dt * 11;
        const vScale = 1.0 + Math.sin(trail.timer * 28) * 0.22;
        vortexRef.current.scale.setScalar(vScale);
        const vMat = vortexRef.current.material as THREE.MeshBasicMaterial;
        vMat.color.set(
          trail.kind === 'laser' ? '#22d3ee' : trail.kind === 'torpedo' ? '#ef4444' : '#facc15'
        );
        vMat.opacity = Math.min(0.65, trail.timer * 0.55);
      }
    }
    if (trail.timer > 0) {
      trail.timer = Math.max(0, trail.timer - dt);
      trailHistoryRef.current.unshift([bx, by, bz]);
      if (trailHistoryRef.current.length > TRAIL_COUNT) {
        trailHistoryRef.current.pop();
      }
    } else if (trailHistoryRef.current.length > 0) {
      trailHistoryRef.current.pop();
    }

    for (let i = 0; i < TRAIL_COUNT; i++) {
      const m = trailMeshesRef.current[i];
      if (!m) continue;
      const pt = trailHistoryRef.current[i];
      if (pt && trail.timer > 0) {
        m.visible = true;
        m.position.set(pt[0], pt[1], pt[2]);
        const frac = 1 - i / TRAIL_COUNT;
        const sizeBoost =
          trail.kind === 'laser'
            ? 1.75
            : trail.kind === 'torpedo'
            ? 1.65
            : trail.kind === 'power'
            ? 1.38
            : 1.0;
        const sc = frac * sizeBoost;
        m.scale.set(sc, sc, sc);
        const mat = m.material as THREE.MeshBasicMaterial;
        if (trail.kind === 'laser') {
          mat.color.set(i < 6 ? '#ffffff' : i < 13 ? '#22d3ee' : '#0284c7');
          mat.opacity = frac * 0.92;
        } else if (trail.kind === 'torpedo') {
          mat.color.set(i < 5 ? '#ffffff' : i < 11 ? '#ef4444' : '#f97316');
          mat.opacity = frac * 0.86;
        } else if (trail.kind === 'power') {
          mat.color.set(i < 6 ? '#fef08a' : '#f97316');
          mat.opacity = frac * 0.76;
        } else if (trail.kind === 'acrobatic') {
          mat.color.set(i < 5 ? '#facc15' : '#c084fc');
          mat.opacity = frac * 0.68;
        } else {
          mat.color.set('#38bdf8');
          mat.opacity = frac * 0.52;
        }
      } else {
        m.visible = false;
      }
    }
  });

  return (
    <group>
      <RigidBody
        ref={ballBodyRef}
        colliders="ball"
        position={[0, BALL_RADIUS + 0.05, 0]}
        restitution={0.62}
        friction={0.72}
        linearDamping={0.38}
        angularDamping={0.45}
        mass={0.45}
        ccd
      >
        <mesh ref={liveMeshRef} castShadow>
          <sphereGeometry args={[BALL_RADIUS, 36, 36]} />
          <meshPhysicalMaterial
            map={ballTex}
            bumpMap={ballBump}
            bumpScale={0.008}
            roughness={0.22}
            metalness={0.06}
            clearcoat={0.48}
            clearcoatRoughness={0.18}
          />
        </mesh>
      </RigidBody>

      <mesh ref={replayMeshRef} visible={false} castShadow>
        <sphereGeometry args={[BALL_RADIUS, 36, 36]} />
        <meshPhysicalMaterial
          map={ballTex}
          bumpMap={ballBump}
          bumpScale={0.008}
          roughness={0.22}
          metalness={0.06}
          clearcoat={0.48}
          clearcoatRoughness={0.18}
        />
      </mesh>

      {Array.from({ length: TRAIL_COUNT }).map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            trailMeshesRef.current[i] = el;
          }}
          visible={false}
        >
          <sphereGeometry args={[BALL_RADIUS * 0.96, 10, 10]} />
          <meshBasicMaterial color="#f97316" transparent opacity={0.5} depthWrite={false} />
        </mesh>
      ))}

      <mesh ref={vortexRef} visible={false}>
        <torusGeometry args={[BALL_RADIUS * 1.65, 0.035, 8, 24]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.55} depthWrite={false} />
      </mesh>

      <mesh ref={aerialRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.036, 0]} visible={false}>
        <ringGeometry args={[0.36, 0.48, 28]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} depthWrite={false} />
      </mesh>

      <mesh ref={winterRingRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]} visible={false}>
        <ringGeometry args={[0.32, 0.44, 24]} />
        <meshBasicMaterial color="#fb923c" transparent opacity={0.72} depthWrite={false} />
      </mesh>

      <mesh ref={shadowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.028, 0]}>
        <planeGeometry args={[0.64, 0.64]} />
        <meshBasicMaterial
          map={softShadowTex}
          transparent
          opacity={0.85}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-4}
        />
      </mesh>
    </group>
  );
};
