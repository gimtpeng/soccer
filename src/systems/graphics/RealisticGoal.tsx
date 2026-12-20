import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import {
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  HALF_LENGTH,
} from '../physics/ballPhysics';
import { stadiumFx } from '../stadiumFx';

let cachedHexNetTex: THREE.CanvasTexture | null = null;

/** Authentic European Champions League / Premier League Hexagonal Nylon Goal Net Texture */
function getHexNetTexture(): THREE.CanvasTexture {
  if (cachedHexNetTex) return cachedHexNetTex;
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);

  const r = 18;
  const dx = r * 1.5;
  const dy = r * Math.sqrt(3);

  const drawHex = (cx: number, cy: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i;
      const vx = cx + Math.cos(ang) * r;
      const vy = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    // Subtle dark outer cord shadow + bright twisted nylon inner cord
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  };

  for (let col = -1; col < s / dx + 2; col++) {
    for (let row = -1; row < s / dy + 2; row++) {
      const cx = col * dx;
      const cy = row * dy + (col % 2 !== 0 ? dy * 0.5 : 0);
      drawHex(cx, cy);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 2.2);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedHexNetTex = tex;
  return tex;
}

interface RealisticGoalProps {
  side: -1 | 1;
  accentColor: string;
}

export const RealisticGoal: React.FC<RealisticGoalProps> = ({ side, accentColor }) => {
  const xLine = side * HALF_LENGTH;
  const xBack = xLine + side * GOAL_DEPTH;
  const xMid = (xLine + xBack) / 2;
  const postRadius = 0.064;

  const netTex = useMemo(() => getHexNetTexture(), []);
  const postGroupRef = useRef<THREE.Group>(null);
  const normalFrameRef = useRef(0);

  // High-resolution subdivided goal-net geometries for real per-vertex wave & ball-pocket physics!
  const { backGeo, backBase, topGeo, topBase, leftSideGeo, leftBase, rightSideGeo, rightBase } =
    useMemo(() => {
      const bGeo = new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_HEIGHT, 28, 14);
      const tGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_WIDTH, 10, 24);
      const lGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 10, 14);
      const rGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 10, 14);
      return {
        backGeo: bGeo,
        backBase: new Float32Array(bGeo.attributes.position.array),
        topGeo: tGeo,
        topBase: new Float32Array(tGeo.attributes.position.array),
        leftSideGeo: lGeo,
        leftBase: new Float32Array(lGeo.attributes.position.array),
        rightSideGeo: rGeo,
        rightBase: new Float32Array(rGeo.attributes.position.array),
      };
    }, []);

  useEffect(() => {
    return () => {
      backGeo.dispose();
      topGeo.dispose();
      leftSideGeo.dispose();
      rightSideGeo.dispose();
    };
  }, [backGeo, topGeo, leftSideGeo, rightSideGeo]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime;

    // 1. Metallic Aluminum Frame Vibration on Woodwork Impact ("깡!")
    const postShake = side === -1 ? stadiumFx.leftPostShake : stadiumFx.rightPostShake;
    if (postShake > 0.004) {
      const next = Math.max(0, postShake - dt * 1.65);
      if (side === -1) stadiumFx.leftPostShake = next;
      else stadiumFx.rightPostShake = next;
      if (postGroupRef.current) {
        postGroupRef.current.position.x = Math.sin(t * 78) * postShake * 0.065;
        postGroupRef.current.position.z = Math.cos(t * 68) * postShake * 0.05;
      }
    } else if (postGroupRef.current) {
      postGroupRef.current.position.set(0, 0, 0);
    }

    // 2. Real Per-Vertex Nylon Net Physics (Catenary Gravity Drape + Stadium Wind + Localized Ball Pocket!)
    let netShake = side === -1 ? stadiumFx.leftNetShake : stadiumFx.rightNetShake;
    if (netShake > 0.004) {
      netShake = Math.max(0, netShake - dt * 0.62);
      if (side === -1) stadiumFx.leftNetShake = netShake;
      else stadiumFx.rightNetShake = netShake;
    }

    const impY = (side === -1 ? stadiumFx.leftNetImpactY : stadiumFx.rightNetImpactY) - GOAL_HEIGHT * 0.5;
    const impZ = side === -1 ? stadiumFx.leftNetImpactZ : stadiumFx.rightNetImpactZ;

    // Deform Back Net vertices (local X maps to world Z, local Y maps to world Y, local Z pushes outward!)
    const bPos = backGeo.attributes.position as THREE.BufferAttribute;
    const halfW = GOAL_WIDTH * 0.5;
    const halfH = GOAL_HEIGHT * 0.5;
    for (let i = 0; i < bPos.count; i++) {
      const bx = backBase[i * 3];
      const by = backBase[i * 3 + 1];
      // Edge pinning (0 at frame edges, 1 in free center of net)
      const edgePinX = 1 - Math.pow(Math.abs(bx) / halfW, 3);
      const edgePinY = 1 - Math.pow(Math.abs(by) / halfH, 3);
      const freeFactor = Math.max(0, edgePinX * edgePinY);

      // Natural nylon belly sag + gentle stadium wind breath
      const wind = Math.sin(t * 2.6 + bx * 0.9 + by * 1.4) * 0.032 * freeFactor;
      const drape = 0.09 * freeFactor;

      // Deep localized Gaussian pocket & outward traveling concentric ripple where ball struck!
      let impactDisp = 0;
      if (netShake > 0.004) {
        // Plane is rotated [0, PI/2, 0] so local +X maps to -Z, local +Z maps to +X
        const worldLocalZ = -bx;
        const dImp = Math.hypot(worldLocalZ - impZ, by - impY);
        const pocket = Math.exp(-(dImp * dImp) / 2.35) * netShake * 0.95;
        const ripple = Math.sin(dImp * 3.8 - t * 22) * Math.exp(-dImp * 0.45) * netShake * 0.24;
        impactDisp = (pocket + ripple) * freeFactor;
      }

      bPos.setZ(i, side * (drape + wind + impactDisp));
    }
    bPos.needsUpdate = true;
    normalFrameRef.current = (normalFrameRef.current + 1) % 3;
    if (netShake > 0.004 || normalFrameRef.current === 0) {
      backGeo.computeVertexNormals();
    }

    // Deform Top Roof Net (subtle gravity catenary + ripple on goal)
    const tPos = topGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const tx = topBase[i * 3];
      const ty = topBase[i * 3 + 1];
      const pinX = Math.max(0, 1 - Math.pow(Math.abs(tx) / (GOAL_DEPTH * 0.5), 2));
      const pinY = Math.max(0, 1 - Math.pow(Math.abs(ty) / halfW, 3));
      const free = pinX * pinY;
      // Local +Z points down because rotation is [PI/2, 0, 0]
      const sag = 0.085 * free;
      const wave =
        (Math.sin(t * 2.8 + ty * 1.1) * 0.02 +
          (netShake > 0.004 ? Math.sin(t * 19 + ty * 2.2) * netShake * 0.16 : 0)) *
        free;
      tPos.setZ(i, sag + wave);
    }
    tPos.needsUpdate = true;

    // Deform Side Nets (billow outward slightly when goal is scored!)
    const updateSide = (geo: THREE.PlaneGeometry, base: Float32Array, outSign: number) => {
      const sPos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sPos.count; i++) {
        const sx = base[i * 3];
        const sy = base[i * 3 + 1];
        const free =
          Math.max(0, 1 - Math.pow(Math.abs(sx) / (GOAL_DEPTH * 0.5), 2)) *
          Math.max(0, 1 - Math.pow(Math.abs(sy) / halfH, 3));
        const sway =
          (Math.sin(t * 2.4 + sx * 1.5) * 0.022 +
            (netShake > 0.004 ? (0.28 + Math.sin(t * 21 + sy * 3) * 0.14) * netShake : 0)) *
          free;
        sPos.setZ(i, outSign * sway);
      }
      sPos.needsUpdate = true;
    };
    updateSide(leftSideGeo, leftBase, -1);
    updateSide(rightSideGeo, rightBase, 1);
  });

  const stanchionX = xBack + side * 0.58;

  return (
    <group>
      {/* Welded Powder-Coated Aluminum Goalposts & Crossbar */}
      <group ref={postGroupRef}>
        {/* Left & Right Uprights */}
        <mesh position={[xLine, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH]} castShadow>
          <cylinderGeometry args={[postRadius, postRadius, GOAL_HEIGHT, 20]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.18} metalness={0.25} clearcoat={0.65} />
        </mesh>
        <mesh position={[xLine, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH]} castShadow>
          <cylinderGeometry args={[postRadius, postRadius, GOAL_HEIGHT, 20]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.18} metalness={0.25} clearcoat={0.65} />
        </mesh>
        {/* Crossbar */}
        <mesh position={[xLine, GOAL_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[postRadius, postRadius, GOAL_WIDTH, 20]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.18} metalness={0.25} clearcoat={0.65} />
        </mesh>
        {/* Seamless Welded Elbow Corner Miters */}
        <mesh position={[xLine, GOAL_HEIGHT, -GOAL_HALF_WIDTH]}>
          <sphereGeometry args={[postRadius * 1.04, 14, 14]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.18} metalness={0.25} clearcoat={0.65} />
        </mesh>
        <mesh position={[xLine, GOAL_HEIGHT, GOAL_HALF_WIDTH]}>
          <sphereGeometry args={[postRadius * 1.04, 14, 14]} />
          <meshPhysicalMaterial color="#ffffff" roughness={0.18} metalness={0.25} clearcoat={0.65} />
        </mesh>
        {/* Black Ground Socket Rubber Base Collars */}
        {[-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH].map((pz, idx) => (
          <mesh key={`base-${idx}`} position={[xLine, 0.05, pz]}>
            <cylinderGeometry args={[postRadius * 1.18, postRadius * 1.24, 0.1, 14]} />
            <meshStandardMaterial color="#0f172a" roughness={0.55} />
          </mesh>
        ))}
        {/* Individual Net Attachment Clips along Crossbar */}
        {[-3.2, -2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4, 3.2].map((cz, ci) => (
          <mesh key={`clip-${ci}`} position={[xLine + side * 0.068, GOAL_HEIGHT - 0.01, cz]}>
            <boxGeometry args={[0.032, 0.025, 0.035]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} />
          </mesh>
        ))}
      </group>

      {/* Pro European Rear Club-Colored Tension Stanchions + Diagonal Guy Cables */}
      {[-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH].map((sz, idx) => (
        <group key={`stanch-${idx}`}>
          {/* Tall Rear Tension Pole */}
          <mesh position={[stanchionX, GOAL_HEIGHT * 0.56, sz]} castShadow>
            <cylinderGeometry args={[0.042, 0.048, GOAL_HEIGHT * 1.12, 12]} />
            <meshPhysicalMaterial color={accentColor} roughness={0.28} metalness={0.55} clearcoat={0.35} />
          </mesh>
          {/* Tension Cord connecting Rear Pole Top to Net Back Corner */}
          <mesh
            position={[(xBack + stanchionX) * 0.5, GOAL_HEIGHT + 0.14, sz]}
            rotation={[0, 0, side * 0.42]}
          >
            <cylinderGeometry args={[0.01, 0.01, 0.68, 6]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.5} />
          </mesh>
          {/* Angled Aluminum Side Ground Bar */}
          <mesh position={[xMid, 0.04, sz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.034, 0.034, GOAL_DEPTH, 10]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.55} />
          </mesh>
          {/* Top Side Net Support Rod */}
          <mesh position={[xMid, GOAL_HEIGHT, sz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.026, 0.026, GOAL_DEPTH, 10]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.3} metalness={0.55} />
          </mesh>
        </group>
      ))}
      {/* Rear Top & Ground Cross-Tension Bars */}
      <mesh position={[xBack, GOAL_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.028, 0.028, GOAL_WIDTH, 10]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.32} metalness={0.5} />
      </mesh>
      <mesh position={[xBack, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.036, 0.036, GOAL_WIDTH, 10]} />
        <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Goal-Line Hawk-Eye Mini Camera Housing */}
      <mesh position={[stanchionX + side * 0.2, 0.22, -GOAL_HALF_WIDTH - 0.55]}>
        <boxGeometry args={[0.24, 0.16, 0.18]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
      </mesh>

      {/* Real Per-Vertex Deforming Hexagonal Nylon Goal Nets */}
      <mesh geometry={backGeo} position={[xBack, GOAL_HEIGHT / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <meshStandardMaterial
          map={netTex}
          transparent
          opacity={0.9}
          roughness={0.55}
          side={THREE.DoubleSide}
          alphaTest={0.08}
        />
      </mesh>
      <mesh geometry={topGeo} position={[xMid, GOAL_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <meshStandardMaterial
          map={netTex}
          transparent
          opacity={0.86}
          roughness={0.55}
          side={THREE.DoubleSide}
          alphaTest={0.08}
        />
      </mesh>
      <mesh geometry={leftSideGeo} position={[xMid, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH]}>
        <meshStandardMaterial
          map={netTex}
          transparent
          opacity={0.86}
          roughness={0.55}
          side={THREE.DoubleSide}
          alphaTest={0.08}
        />
      </mesh>
      <mesh geometry={rightSideGeo} position={[xMid, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH]}>
        <meshStandardMaterial
          map={netTex}
          transparent
          opacity={0.86}
          roughness={0.55}
          side={THREE.DoubleSide}
          alphaTest={0.08}
        />
      </mesh>

      {/* Exact Rapier Physics Colliders */}
      <RigidBody type="fixed" restitution={0.82} friction={0.2}>
        <CuboidCollider
          args={[0.08, GOAL_HEIGHT / 2, 0.08]}
          position={[xLine, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH]}
        />
        <CuboidCollider
          args={[0.08, GOAL_HEIGHT / 2, 0.08]}
          position={[xLine, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH]}
        />
        <CuboidCollider args={[0.08, 0.08, GOAL_HALF_WIDTH]} position={[xLine, GOAL_HEIGHT, 0]} />
      </RigidBody>
      <RigidBody type="fixed" restitution={0.12} friction={0.92}>
        <CuboidCollider args={[0.08, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH]} position={[xBack, GOAL_HEIGHT / 2, 0]} />
        <CuboidCollider
          args={[GOAL_DEPTH / 2, 0.08, GOAL_HALF_WIDTH]}
          position={[xMid, GOAL_HEIGHT + 0.04, 0]}
        />
        <CuboidCollider
          args={[GOAL_DEPTH / 2, GOAL_HEIGHT / 2, 0.08]}
          position={[xMid, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH]}
        />
        <CuboidCollider
          args={[GOAL_DEPTH / 2, GOAL_HEIGHT / 2, 0.08]}
          position={[xMid, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH]}
        />
      </RigidBody>
    </group>
  );
};

