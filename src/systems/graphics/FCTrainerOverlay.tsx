import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { stadiumFx } from '../stadiumFx';

const ARC_DOT_COUNT = 18;
const _arcObj = new THREE.Object3D();
const _arcCol = new THREE.Color();

/**
 * EA FC 27 / FC Online On-Pitch Diegetic Trainer, Timed Finishing Ring & 3D Set-Piece Curved Trajectory Arc:
 * - Shows a sleek ground-level directional aiming arrow & live power fill around the controlled player
 * - Shows a subtle lock-on target reticle under the targeted pass teammate
 * - Bursts a crisp GREEN / YELLOW / RED Timed-Finishing shockwave ring right around the shooter's feet!
 * - Renders a live 18-node 3D ballistic + Magnus-curve preview arc during user Free Kicks, Corners & Penalties!
 */
export const FCTrainerOverlay: React.FC = () => {
  const arrowGroupRef = useRef<THREE.Group>(null);
  const arrowFillRef = useRef<THREE.Mesh>(null);
  const arrowFillMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const receiverRingRef = useRef<THREE.Mesh>(null);
  const passBeamRef = useRef<THREE.Mesh>(null);
  const timedRingRef = useRef<THREE.Mesh>(null);
  const timedMatRef = useRef<THREE.MeshBasicMaterial>(null);

  const arcMeshRef = useRef<THREE.InstancedMesh>(null);
  const arcMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const landingRingRef = useRef<THREE.Mesh>(null);
  const landingMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const offsideLineRef = useRef<THREE.Mesh>(null);

  const dotGeo = useMemo(() => new THREE.SphereGeometry(0.14, 10, 8), []);

  useEffect(() => {
    return () => {
      dotGeo.dispose();
    };
  }, [dotGeo]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);

    // 1. Directional Aiming Arrow & Live Shot/Pass Gauge on Turf
    if (arrowGroupRef.current) {
      arrowGroupRef.current.visible = stadiumFx.trainerVisible;
      if (stadiumFx.trainerVisible) {
        arrowGroupRef.current.position.set(stadiumFx.trainerX, 0.045, stadiumFx.trainerZ);
        const yaw = Math.atan2(stadiumFx.trainerAimX, stadiumFx.trainerAimZ);
        arrowGroupRef.current.rotation.y = yaw;
        if (arrowFillRef.current && arrowFillMatRef.current) {
          const ch = Math.max(0.08, Math.min(1, stadiumFx.trainerCharge));
          arrowFillRef.current.scale.set(1, ch, 1);
          arrowFillRef.current.position.z = 0.72 + ch * 0.92;
          if (stadiumFx.trainerCharge > 0.78) arrowFillMatRef.current.color.set('#ef4444');
          else if (stadiumFx.trainerCharge > 0.45) arrowFillMatRef.current.color.set('#facc15');
          else arrowFillMatRef.current.color.set('#00e5a0');
        }
      }
    }

    // 2. Auto-Targeted Pass Receiver Lock Reticle + Sleek Diegetic Pass Sightline Beam
    if (receiverRingRef.current) {
      const showRec = stadiumFx.trainerVisible && stadiumFx.trainerHasReceiver;
      receiverRingRef.current.visible = showRec;
      if (showRec) {
        receiverRingRef.current.position.set(stadiumFx.trainerRecX, 0.042, stadiumFx.trainerRecZ);
        const pulse = 0.92 + Math.sin(clock.elapsedTime * 7) * 0.1;
        receiverRingRef.current.scale.set(pulse, pulse, 1);
      }
      if (passBeamRef.current) {
        passBeamRef.current.visible = showRec;
        if (showRec) {
          const dx = stadiumFx.trainerRecX - stadiumFx.trainerX;
          const dz = stadiumFx.trainerRecZ - stadiumFx.trainerZ;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.2) {
            passBeamRef.current.position.set(
              (stadiumFx.trainerX + stadiumFx.trainerRecX) * 0.5,
              0.038,
              (stadiumFx.trainerZ + stadiumFx.trainerRecZ) * 0.5
            );
            passBeamRef.current.rotation.y = Math.atan2(dx, dz);
            passBeamRef.current.scale.set(1, 1, Math.max(0.1, dist - 1.2));
          } else {
            passBeamRef.current.visible = false;
          }
        }
      }
    }

    // 3. EA FC TIMED FINISHING Shockwave Ring (Green / Yellow / Red!)
    if (timedRingRef.current && timedMatRef.current) {
      if (stadiumFx.timedRingTimer > 0) {
        stadiumFx.timedRingTimer = Math.max(0, stadiumFx.timedRingTimer - dt);
        const u = 1 - stadiumFx.timedRingTimer / 0.85;
        timedRingRef.current.visible = true;
        timedRingRef.current.position.set(stadiumFx.timedRingX, 0.052, stadiumFx.timedRingZ);
        const sc = 0.8 + u * 2.4;
        timedRingRef.current.scale.set(sc, sc, 1);
        timedMatRef.current.opacity = Math.max(0, (1 - u) * 0.95);
        if (stadiumFx.timedRingKind === 'green') timedMatRef.current.color.set('#00ff88');
        else if (stadiumFx.timedRingKind === 'yellow') timedMatRef.current.color.set('#facc15');
        else timedMatRef.current.color.set('#ef4444');
      } else {
        timedRingRef.current.visible = false;
      }
    }

    // 4. EA FC 27 3D Set-Piece Curved Trajectory Preview Arc (with live Magnus curl & landing reticle!)
    if (arcMeshRef.current && arcMatRef.current && landingRingRef.current && landingMatRef.current) {
      const showArc = stadiumFx.setPieceArcVisible;
      arcMeshRef.current.visible = showArc;
      landingRingRef.current.visible = showArc;
      if (showArc) {
        _arcCol.set(stadiumFx.setPieceArcColor);
        arcMatRef.current.color.copy(_arcCol);
        landingMatRef.current.color.copy(_arcCol);

        let px = stadiumFx.setPieceArcOriginX;
        let py = 0.22;
        let pz = stadiumFx.setPieceArcOriginZ;
        let vx = stadiumFx.setPieceArcVelX;
        let vy = stadiumFx.setPieceArcVelY;
        let vz = stadiumFx.setPieceArcVelZ;
        const curveY = stadiumFx.setPieceArcSpinY;
        const stepDt = 0.06;
        let landX = px;
        let landZ = pz;
        let landed = false;

        // Animated flowing phase along arc dots
        const flowPhase = (clock.elapsedTime * 2.4) % 1;

        for (let i = 0; i < ARC_DOT_COUNT; i++) {
          const tStep = i === 0 ? stepDt * (0.45 + flowPhase * 0.55) : stepDt;
          // Exact same Magnus acceleration + Rapier linearDamping (0.38) as live ballPhysics.ts!
          const hSpd = Math.hypot(vx, vz);
          if (hSpd >= 1.5) {
            const speedScale = Math.min(1.25, hSpd / 22);
            const ax = (vz / hSpd) * curveY * speedScale;
            const az = (-vx / hSpd) * curveY * speedScale;
            vx += ax * tStep;
            vz += az * tStep;
          }
          const damp = Math.max(0, 1 - 0.38 * tStep);
          vx *= damp;
          vz *= damp;
          vy = (vy - 9.81 * tStep) * damp;

          px += vx * tStep;
          py += vy * tStep;
          pz += vz * tStep;

          if (py <= 0.12) {
            if (!landed) {
              landed = true;
              landX = px;
              landZ = pz;
            }
            py = 0.12;
          } else {
            landX = px;
            landZ = pz;
          }

          const sc = landed ? 0.001 : THREE.MathUtils.lerp(1.15, 0.55, i / ARC_DOT_COUNT);
          _arcObj.position.set(px, py, pz);
          _arcObj.scale.setScalar(sc);
          _arcObj.updateMatrix();
          arcMeshRef.current.setMatrixAt(i, _arcObj.matrix);
        }
        arcMeshRef.current.instanceMatrix.needsUpdate = true;

        landingRingRef.current.position.set(landX, 0.055, landZ);
        const ringPulse = 0.92 + Math.sin(clock.elapsedTime * 8) * 0.12;
        landingRingRef.current.scale.set(ringPulse, ringPulse, 1);
      }
    }

    // 5. Live 3D Tactical Offside Line Laser across last opposing defender!
    if (offsideLineRef.current) {
      offsideLineRef.current.visible = stadiumFx.offsideLineVisible;
      if (stadiumFx.offsideLineVisible) {
        offsideLineRef.current.position.set(stadiumFx.offsideLineX, 0.036, 0);
      }
    }
  });

  return (
    <group>
      {/* Sleek Diegetic FC Aiming Arrow */}
      <group ref={arrowGroupRef} visible={false}>
        <mesh position={[0, 0, 1.65]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.24, 1.85]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.18} depthWrite={false} />
        </mesh>
        <mesh ref={arrowFillRef} position={[0, 0.004, 1.15]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.16, 1.8]} />
          <meshBasicMaterial ref={arrowFillMatRef} color="#00e5a0" transparent opacity={0.78} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.005, 2.75]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.22, 0.42, 3]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.72} depthWrite={false} />
        </mesh>
      </group>

      {/* Targeted Teammate Pass-Lock Ring & Sightline Beam */}
      <mesh ref={receiverRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.42, 0.56, 24]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh ref={passBeamRef} visible={false}>
        <boxGeometry args={[0.075, 0.008, 1]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.32} depthWrite={false} />
      </mesh>

      {/* EA FC Timed Finishing Expanding Ring */}
      <mesh ref={timedRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.62, 0.92, 32]} />
        <meshBasicMaterial ref={timedMatRef} color="#00ff88" transparent opacity={0.9} depthWrite={false} />
      </mesh>

      {/* EA FC 27 3D Set-Piece Curved Trajectory Preview Dots + Landing Reticle */}
      <instancedMesh
        ref={arcMeshRef}
        args={[dotGeo, undefined, ARC_DOT_COUNT]}
        visible={false}
        frustumCulled={false}
      >
        <meshBasicMaterial ref={arcMatRef} color="#00e5a0" transparent opacity={0.85} depthWrite={false} />
      </instancedMesh>
      <mesh ref={landingRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.55, 0.85, 28]} />
        <meshBasicMaterial ref={landingMatRef} color="#00e5a0" transparent opacity={0.82} depthWrite={false} />
      </mesh>

      {/* Live 3D Tactical Offside Line Laser (Attacking Half Through-Pass Guide!) */}
      <mesh ref={offsideLineRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.036, 0]} visible={false}>
        <planeGeometry args={[0.14, 68]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.38} depthWrite={false} />
      </mesh>
    </group>
  );
};
