import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider, CoefficientCombineRule } from '@react-three/rapier';
import {
  BALL_RADIUS,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_HEIGHT,
  GOAL_WIDTH,
  HALF_LENGTH,
} from '../physics/ballPhysics';
import { stadiumFx } from '../stadiumFx';

interface GoalNetTextureSet {
  backMap: THREE.CanvasTexture;
  topMap: THREE.CanvasTexture;
  sideMap: THREE.CanvasTexture;
  backBump: THREE.CanvasTexture;
  topBump: THREE.CanvasTexture;
  sideBump: THREE.CanvasTexture;
}

let cachedNetTextures: GoalNetTextureSet | null = null;

/**
 * Generates high-resolution 512x512 UEFA Champions League / Premier League
 * braided hexagonal nylon twine textures + bump maps with exact aspect-matched UV repeats
 * so every net cell on back, roof, and side panels is a uniform, unstretched ~11cm mesh!
 */
function getRealisticNetTextures(): GoalNetTextureSet {
  if (cachedNetTextures) return cachedNetTextures;

  const s = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = s;
  colorCanvas.height = s;
  const ctx = colorCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, s, s);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = s;
  bumpCanvas.height = s;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#000000';
  bCtx.fillRect(0, 0, s, s);

  // Tileable hexagonal grid geometry (exact periodic tiling in [0, 512])
  const cols = 8;
  const dx = s / cols; // 64px
  const r = dx / 1.5; // 42.667px
  const dy = r * Math.sqrt(3); // ~73.9px
  const rows = Math.round(s / dy); // 7 rows
  const actualDy = s / rows;

  const drawBraidedHex = (cx: number, cy: number) => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const ang = (Math.PI / 3) * i;
      pts.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * (actualDy / Math.sqrt(3))]);
    }

    // 1. Soft dark ambient-occlusion rim under twisted twine (gives real 3D rope depth)
    ctx.beginPath();
    pts.forEach(([vx, vy], i) => (i === 0 ? ctx.moveTo(vx, vy) : ctx.lineTo(vx, vy)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.lineWidth = 7.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 2. Main woven off-white nylon rope body
    ctx.strokeStyle = 'rgba(232, 238, 245, 0.96)';
    ctx.lineWidth = 4.6;
    ctx.stroke();

    // 3. Highlighted braided core filament catching stadium floodlights
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.98)';
    ctx.lineWidth = 2.0;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 4. Braided knot beads at each hexagonal intersection
    for (const [vx, vy] of pts) {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.95)';
      ctx.beginPath();
      ctx.arc(vx, vy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      ctx.beginPath();
      ctx.arc(vx - 0.8, vy - 0.8, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Matching height/bump map for realistic specular rope glint
    bCtx.beginPath();
    pts.forEach(([vx, vy], i) => (i === 0 ? bCtx.moveTo(vx, vy) : bCtx.lineTo(vx, vy)));
    bCtx.closePath();
    bCtx.strokeStyle = '#999999';
    bCtx.lineWidth = 6.2;
    bCtx.lineJoin = 'round';
    bCtx.stroke();
    bCtx.strokeStyle = '#ffffff';
    bCtx.lineWidth = 2.4;
    bCtx.stroke();
  };

  for (let col = -1; col <= cols + 1; col++) {
    for (let row = -1; row <= rows + 1; row++) {
      const cx = col * dx;
      const cy = row * actualDy + (col % 2 !== 0 ? actualDy * 0.5 : 0);
      drawBraidedHex(cx, cy);
    }
  }

  const makeTex = (canvas: HTMLCanvasElement, rx: number, ry: number, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 8;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  // Uniform ~0.92 tiles per meter so back (7.32x2.44), roof (2.4x7.32), and sides (2.4x2.44) have identical mesh size!
  cachedNetTextures = {
    backMap: makeTex(colorCanvas, 6.4, 2.15, true),
    topMap: makeTex(colorCanvas, 2.1, 6.4, true),
    sideMap: makeTex(colorCanvas, 2.1, 2.15, true),
    backBump: makeTex(bumpCanvas, 6.4, 2.15, false),
    topBump: makeTex(bumpCanvas, 2.1, 6.4, false),
    sideBump: makeTex(bumpCanvas, 2.1, 2.15, false),
  };
  return cachedNetTextures;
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

  const netTex = useMemo(() => getRealisticNetTextures(), []);
  const postGroupRef = useRef<THREE.Group>(null);
  const normalFrameRef = useRef(0);
  // Persistent elastic net energy memory so ripples decay organically after live ball contact!
  const localRippleRef = useRef({ energy: 0, impY: GOAL_HEIGHT * 0.5, impZ: 0 });

  // High-resolution subdivided goal-net geometries for real per-vertex catenary drape & ball-pocket wrapping!
  const { backGeo, backBase, topGeo, topBase, leftSideGeo, leftBase, rightSideGeo, rightBase } =
    useMemo(() => {
      const bGeo = new THREE.PlaneGeometry(GOAL_WIDTH, GOAL_HEIGHT, 34, 16);
      const tGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_WIDTH, 12, 28);
      const lGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 14, 16);
      const rGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT, 14, 16);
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

    // 2. Real Per-Vertex Nylon Net Physics (Catenary Gravity Drape + Stadium Wind + Live 3D Ball Pocket Wrapping!)
    let netShake = side === -1 ? stadiumFx.leftNetShake : stadiumFx.rightNetShake;
    if (netShake > 0.004) {
      netShake = Math.max(0, netShake - dt * 0.52);
      if (side === -1) stadiumFx.leftNetShake = netShake;
      else stadiumFx.rightNetShake = netShake;
    }

    // Detect live ball inside or pressing directly against this goal's netting (works in Live Play AND Slow-Mo Replay!)
    const bxBall = stadiumFx.ballX;
    const byBall = stadiumFx.ballY;
    const bzBall = stadiumFx.ballZ;
    const depthIntoGoal = (bxBall - xLine) * side; // > 0 when ball crossed goal line into net!
    const ballInGoal =
      depthIntoGoal > -0.15 &&
      depthIntoGoal < GOAL_DEPTH + 0.9 &&
      Math.abs(bzBall) < GOAL_HALF_WIDTH + 0.65 &&
      byBall < GOAL_HEIGHT + 0.6;

    const rip = localRippleRef.current;
    if (ballInGoal && depthIntoGoal > 0.35) {
      rip.energy = Math.min(1.35, Math.max(rip.energy, 0.85));
      rip.impY = THREE.MathUtils.lerp(rip.impY, THREE.MathUtils.clamp(byBall, 0.2, GOAL_HEIGHT - 0.1), 0.35);
      rip.impZ = THREE.MathUtils.lerp(rip.impZ, THREE.MathUtils.clamp(bzBall, -GOAL_HALF_WIDTH + 0.2, GOAL_HALF_WIDTH - 0.2), 0.35);
    } else {
      rip.energy = Math.max(0, rip.energy - dt * 0.58);
    }

    const activeShake = Math.max(netShake, rip.energy);
    const impY =
      (netShake >= rip.energy
        ? side === -1
          ? stadiumFx.leftNetImpactY
          : stadiumFx.rightNetImpactY
        : rip.impY) -
      GOAL_HEIGHT * 0.5;
    const impZ =
      netShake >= rip.energy
        ? side === -1
          ? stadiumFx.leftNetImpactZ
          : stadiumFx.rightNetImpactZ
        : rip.impZ;

    // Deform Back Net vertices (Plane rotated [0, PI/2, 0]: local +X -> world -Z, local +Y -> world +Y, local +Z -> world +X)
    const bPos = backGeo.attributes.position as THREE.BufferAttribute;
    const halfW = GOAL_WIDTH * 0.5;
    const halfH = GOAL_HEIGHT * 0.5;
    for (let i = 0; i < bPos.count; i++) {
      const bx = backBase[i * 3];
      const by = backBase[i * 3 + 1];
      const worldZ = -bx;
      const worldY = by + halfH;

      // Edge pinning (0 at frame bars, 1 in free center of net)
      const edgePinX = 1 - Math.pow(Math.abs(bx) / halfW, 2.6);
      const edgePinY = 1 - Math.pow(Math.abs(by) / halfH, 2.6);
      const freeFactor = Math.max(0, edgePinX * edgePinY);

      // Authentic slack nylon belly drape (heavier slack near lower half) + breeze
      const lowerWeight = 0.65 + 0.55 * (1 - worldY / GOAL_HEIGHT);
      const drape = 0.14 * lowerWeight * freeFactor;
      const wind = Math.sin(t * 2.5 + bx * 0.85 + by * 1.3) * 0.028 * freeFactor;

      // Damped concentric nylon wave ripple from impact point
      let impactDisp = 0;
      if (activeShake > 0.004) {
        const dImp = Math.hypot(worldZ - impZ, by - impY);
        const pocket = Math.exp(-(dImp * dImp) / 1.9) * activeShake * 0.88;
        const ripple = Math.sin(dImp * 4.4 - t * 21) * Math.exp(-dImp * 0.48) * activeShake * 0.22;
        impactDisp = (pocket + ripple) * freeFactor;
      }

      // Live 3D spherical ball-to-back-net wrapping pocket!
      let ballPush = 0;
      if (ballInGoal && depthIntoGoal > GOAL_DEPTH - 1.05) {
        const distYZ = Math.hypot(worldZ - bzBall, worldY - byBall);
        const pen = Math.max(0, depthIntoGoal - (GOAL_DEPTH - 0.62) + BALL_RADIUS);
        ballPush = Math.exp(-(distYZ * distYZ) / 0.58) * Math.min(1.05, pen * 1.25) * freeFactor;
      }

      bPos.setZ(i, side * (drape + wind + Math.max(impactDisp, ballPush)));
    }
    bPos.needsUpdate = true;
    normalFrameRef.current = (normalFrameRef.current + 1) % 2;
    if (activeShake > 0.004 || ballInGoal || normalFrameRef.current === 0) {
      backGeo.computeVertexNormals();
    }

    // Deform Top Roof Net (gravity catenary sag + upward bulge if ball strikes top roof!)
    const tPos = topGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < tPos.count; i++) {
      const tx = topBase[i * 3];
      const ty = topBase[i * 3 + 1];
      const worldX = xMid + tx;
      const worldZ = ty;
      const pinX = Math.max(0, 1 - Math.pow(Math.abs(tx) / (GOAL_DEPTH * 0.5), 2));
      const pinY = Math.max(0, 1 - Math.pow(Math.abs(ty) / halfW, 2.8));
      const free = pinX * pinY;
      // Local +Z points DOWN because rotation is [PI/2, 0, 0]
      const sag = 0.11 * free;
      const wave =
        (Math.sin(t * 2.7 + ty * 1.1) * 0.02 +
          (activeShake > 0.004 ? Math.sin(t * 19 + ty * 2.4) * activeShake * 0.15 : 0)) *
        free;
      let roofBallUp = 0;
      if (ballInGoal && byBall > GOAL_HEIGHT - 0.72) {
        const dXZ = Math.hypot(worldX - bxBall, worldZ - bzBall);
        roofBallUp = -Math.exp(-(dXZ * dXZ) / 0.65) * 0.45 * free;
      }
      tPos.setZ(i, sag + wave + roofBallUp);
    }
    tPos.needsUpdate = true;

    // Deform Left & Right Side Nets (natural slack + live side-netting pocket wrap on corner shots!)
    const updateSide = (geo: THREE.PlaneGeometry, base: Float32Array, outSign: number, wallZ: number) => {
      const sPos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sPos.count; i++) {
        const sx = base[i * 3];
        const sy = base[i * 3 + 1];
        const worldX = xMid + sx;
        const worldY = sy + halfH;
        const free =
          Math.max(0, 1 - Math.pow(Math.abs(sx) / (GOAL_DEPTH * 0.5), 2)) *
          Math.max(0, 1 - Math.pow(Math.abs(sy) / halfH, 2.6));
        const drape = 0.06 * free;
        const sway =
          (Math.sin(t * 2.4 + sx * 1.5) * 0.018 +
            (activeShake > 0.004 ? (0.24 + Math.sin(t * 20 + sy * 3.1) * 0.13) * activeShake : 0)) *
          free;
        let sideBallPush = 0;
        if (ballInGoal && Math.abs(bzBall - wallZ) < 1.15) {
          const dXY = Math.hypot(worldX - bxBall, worldY - byBall);
          const prox = THREE.MathUtils.clamp(1.15 - Math.abs(bzBall - wallZ), 0, 1.15);
          sideBallPush = Math.exp(-(dXY * dXY) / 0.62) * prox * 0.72 * free;
        }
        sPos.setZ(i, outSign * (drape + sway + sideBallPush));
      }
      sPos.needsUpdate = true;
    };
    updateSide(leftSideGeo, leftBase, -1, -GOAL_HALF_WIDTH);
    updateSide(rightSideGeo, rightBase, 1, GOAL_HALF_WIDTH);
  });

  const stanchionX = xBack + side * 0.62;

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
        {/* Individual Net Attachment Clips along Crossbar & Both Uprights */}
        {[-3.2, -2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4, 3.2].map((cz, ci) => (
          <mesh key={`clip-${ci}`} position={[xLine + side * 0.068, GOAL_HEIGHT - 0.01, cz]}>
            <boxGeometry args={[0.032, 0.025, 0.035]} />
            <meshStandardMaterial color="#0f172a" roughness={0.4} />
          </mesh>
        ))}
        {[0.35, 0.85, 1.35, 1.85, 2.25].map((cy, yi) => (
          <React.Fragment key={`uclip-${yi}`}>
            <mesh position={[xLine + side * 0.068, cy, -GOAL_HALF_WIDTH]}>
              <boxGeometry args={[0.03, 0.032, 0.028]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} />
            </mesh>
            <mesh position={[xLine + side * 0.068, cy, GOAL_HALF_WIDTH]}>
              <boxGeometry args={[0.03, 0.032, 0.028]} />
              <meshStandardMaterial color="#0f172a" roughness={0.4} />
            </mesh>
          </React.Fragment>
        ))}
      </group>

      {/* Pro European Rear Club-Colored Tension Stanchions + Braided Guy Cables & Ground Pegs */}
      {[-GOAL_HALF_WIDTH, GOAL_HALF_WIDTH].map((sz, idx) => (
        <group key={`stanch-${idx}`}>
          {/* Tall Rear Tension Pole */}
          <mesh position={[stanchionX, GOAL_HEIGHT * 0.56, sz]} castShadow>
            <cylinderGeometry args={[0.042, 0.048, GOAL_HEIGHT * 1.12, 12]} />
            <meshPhysicalMaterial color={accentColor} roughness={0.28} metalness={0.55} clearcoat={0.35} />
          </mesh>
          {/* Upper Braided Tension Cord connecting Rear Pole Top to Net Back Corner */}
          <mesh
            position={[(xBack + stanchionX) * 0.5, GOAL_HEIGHT + 0.14, sz]}
            rotation={[0, 0, side * 0.42]}
          >
            <cylinderGeometry args={[0.014, 0.014, 0.72, 6]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.55} />
          </mesh>
          {/* Diagonal Rear Ground Anchor Cord + Steel Turf Peg */}
          <mesh
            position={[stanchionX + side * 0.45, GOAL_HEIGHT * 0.56, sz]}
            rotation={[0, 0, -side * 0.34]}
          >
            <cylinderGeometry args={[0.008, 0.008, GOAL_HEIGHT * 1.18, 6]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.45} />
          </mesh>
          <mesh position={[stanchionX + side * 0.88, 0.04, sz]}>
            <cylinderGeometry args={[0.025, 0.02, 0.09, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.7} roughness={0.35} />
          </mesh>
          {/* Angled Aluminum Side Ground Bar */}
          <mesh position={[xMid, 0.04, sz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.034, 0.034, GOAL_DEPTH, 10]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.35} metalness={0.55} />
          </mesh>
          {/* Top Side Net Support Rod */}
          <mesh position={[xMid, GOAL_HEIGHT, sz]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.024, 0.024, GOAL_DEPTH, 10]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.35} metalness={0.45} />
          </mesh>
          {/* Vertical Braided Rear Corner Lacing Rope */}
          <mesh position={[xBack, GOAL_HEIGHT / 2, sz]}>
            <cylinderGeometry args={[0.018, 0.018, GOAL_HEIGHT, 8]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.65} />
          </mesh>
        </group>
      ))}
      {/* Thick White Braided Rear Top & Ground Net Border Ropes */}
      <mesh position={[xBack, GOAL_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.022, 0.022, GOAL_WIDTH, 10]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.55} />
      </mesh>
      <mesh position={[xBack, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.038, 0.038, GOAL_WIDTH, 10]} />
        <meshStandardMaterial color="#64748b" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Goal-Line Hawk-Eye Mini Camera Housing */}
      <mesh position={[stanchionX + side * 0.2, 0.22, -GOAL_HALF_WIDTH - 0.55]}>
        <boxGeometry args={[0.24, 0.16, 0.18]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
      </mesh>

      {/* Real Per-Vertex Deforming Aspect-Matched Hexagonal Braided Nylon Goal Nets */}
      <mesh geometry={backGeo} position={[xBack, GOAL_HEIGHT / 2, 0]} rotation={[0, Math.PI / 2, 0]}>
        <meshStandardMaterial
          map={netTex.backMap}
          bumpMap={netTex.backBump}
          bumpScale={0.015}
          transparent
          opacity={0.94}
          roughness={0.58}
          metalness={0.05}
          side={THREE.DoubleSide}
          alphaTest={0.12}
        />
      </mesh>
      <mesh geometry={topGeo} position={[xMid, GOAL_HEIGHT, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <meshStandardMaterial
          map={netTex.topMap}
          bumpMap={netTex.topBump}
          bumpScale={0.014}
          transparent
          opacity={0.9}
          roughness={0.58}
          metalness={0.05}
          side={THREE.DoubleSide}
          alphaTest={0.12}
        />
      </mesh>
      <mesh geometry={leftSideGeo} position={[xMid, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH]}>
        <meshStandardMaterial
          map={netTex.sideMap}
          bumpMap={netTex.sideBump}
          bumpScale={0.014}
          transparent
          opacity={0.9}
          roughness={0.58}
          metalness={0.05}
          side={THREE.DoubleSide}
          alphaTest={0.12}
        />
      </mesh>
      <mesh geometry={rightSideGeo} position={[xMid, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH]}>
        <meshStandardMaterial
          map={netTex.sideMap}
          bumpMap={netTex.sideBump}
          bumpScale={0.014}
          transparent
          opacity={0.9}
          roughness={0.58}
          metalness={0.05}
          side={THREE.DoubleSide}
          alphaTest={0.12}
        />
      </mesh>

      {/* Exact Rapier Physics Colliders: Aluminum Posts (high bounce) vs Nylon Netting (ZERO bounce-out!) */}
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
      <RigidBody
        type="fixed"
        restitution={0}
        restitutionCombineRule={CoefficientCombineRule.Min}
        friction={2.5}
        frictionCombineRule={CoefficientCombineRule.Max}
      >
        <CuboidCollider args={[0.12, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH]} position={[xBack + side * 0.04, GOAL_HEIGHT / 2, 0]} />
        <CuboidCollider
          args={[GOAL_DEPTH / 2, 0.1, GOAL_HALF_WIDTH]}
          position={[xMid, GOAL_HEIGHT + 0.06, 0]}
        />
        <CuboidCollider
          args={[GOAL_DEPTH / 2, GOAL_HEIGHT / 2, 0.1]}
          position={[xMid, GOAL_HEIGHT / 2, -GOAL_HALF_WIDTH - 0.02]}
        />
        <CuboidCollider
          args={[GOAL_DEPTH / 2, GOAL_HEIGHT / 2, 0.1]}
          position={[xMid, GOAL_HEIGHT / 2, GOAL_HALF_WIDTH + 0.02]}
        />
      </RigidBody>
    </group>
  );
};
