import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraMode, MatchPhase, SetPieceType } from '../../types/game';
import { HALF_LENGTH } from '../../systems/physics/ballPhysics';
import { stadiumFx } from '../../systems/stadiumFx';
import { useGameStore } from '../../store/gameStore';

export interface CameraFocusData {
  ballX: number;
  ballY: number;
  ballZ: number;
  ballVx: number;
  ballVz: number;
  targetPlayerX: number;
  targetPlayerZ: number;
  targetPlayerRotY: number;
  scorerX: number;
  scorerZ: number;
  scoringTeam: 'home' | 'away';
  replayProgress: number; // 0..1
  matchPhase: MatchPhase;
  cameraMode: CameraMode;
  isRefereeMode: boolean;
  userAttackDir: 1 | -1;
  shakeIntensity: number;
  celebStyle?: string;
  setPieceType?: SetPieceType;
  takerX?: number;
  takerZ?: number;
  setPieceAimX?: number;
  setPieceAimZ?: number;
  cardCloseup?: {
    active: boolean;
    refX: number;
    refZ: number;
    offX: number;
    offZ: number;
    isVerdict: boolean;
  };
}

interface MatchCameraProps {
  focusRef: React.MutableRefObject<CameraFocusData>;
}

export const MatchCamera: React.FC<MatchCameraProps> = ({ focusRef }) => {
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3(0, 26, 36));
  const desiredLook = useRef(new THREE.Vector3(0, 0, 0));
  const currentLook = useRef(new THREE.Vector3(0, 0, 0));
  const celebAngle = useRef(0);

  useFrame((_, rawDelta) => {
    if (useGameStore.getState().photoMode) return;
    const dt = Math.min(0.05, rawDelta);
    const f = focusRef.current;

    if (f.matchPhase === 'goal-celebration') {
      // FC Online Free-Roam Follow Cam (before pressing celebration key) vs Ground-level Close-Up Cam!
      if (f.celebStyle === 'roam') {
        const camSideZ = f.scorerZ >= 0 ? -6.2 : 6.2;
        desiredPos.current.set(f.scorerX - f.userAttackDir * 5.2, 3.1, f.scorerZ + camSideZ);
        desiredLook.current.set(f.scorerX, 1.35, f.scorerZ);
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.2));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 7.2));
        camera.lookAt(currentLook.current);
        return;
      }
      const isLensCam = f.celebStyle === 'camera';
      const isVarWait = f.celebStyle === 'var-wait';
      celebAngle.current += dt * (isLensCam ? 0.25 : isVarWait ? 0.18 : 0.72);
      const r = isLensCam ? 3.15 : isVarWait ? 5.2 : 4.35;
      const camY = isLensCam ? 1.48 : isVarWait ? 1.85 : 1.42;
      desiredPos.current.set(
        f.scorerX + Math.cos(celebAngle.current) * r,
        camY,
        f.scorerZ + Math.sin(celebAngle.current) * r
      );
      desiredLook.current.set(f.scorerX, isLensCam ? 1.5 : 1.32, f.scorerZ);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.2));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.8));
      camera.lookAt(currentLook.current);
      return;
    }

    // Referee Yellow/Red Card Pitch-Level Broadcast Close-Up Camera!
    if (f.cardCloseup?.active) {
      const { refX, refZ, offX, offZ, isVerdict } = f.cardCloseup;
      const midX = (refX + offX) * 0.5;
      const midZ = (refZ + offZ) * 0.5;
      const dx = offX - refX;
      const dz = offZ - refZ;
      const len = Math.hypot(dx, dz) || 1;
      // Stand beside the referee & offender so BOTH the raised card & offender's face are framed cleanly!
      const perpX = -dz / len;
      const perpZ = dx / len;
      const sideSign = perpZ >= 0 ? 1 : -1;
      const distSide = isVerdict ? 2.45 : 4.0;
      desiredPos.current.set(
        midX + perpX * sideSign * distSide,
        isVerdict ? 1.68 : 1.95,
        midZ + perpZ * sideSign * distSide
      );
      desiredLook.current.set(midX, isVerdict ? 1.66 : 1.4, midZ);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 6.5));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 7.5));
      camera.lookAt(currentLook.current);
      return;
    }

    if (f.matchPhase === 'goal-replay') {
      // 1) Semi-Automated 3D VAR Offside Line Check Camera (perpendicular touchline-aligned sweep across defender & attacker bodies!)
      if (stadiumFx.replayKind === 'offside' && stadiumFx.varOffsideActive) {
        const defX = stadiumFx.varOffsideDefX;
        const attX = stadiumFx.varOffsideAttX;
        const midX = (defX + attX) * 0.5;
        const focusZ = (stadiumFx.varOffsideAttZ + stadiumFx.varOffsideDefZ) * 0.5;
        const camSideZ = focusZ > 12 ? -10.5 : 10.5;
        // Slowly glide along the exact offside plane as the Blue & Red lines sweep past the bodies!
        const sweepZoom = THREE.MathUtils.lerp(1.0, 0.68, THREE.MathUtils.smoothstep(stadiumFx.varOffsideProgress, 0.25, 0.85));
        desiredPos.current.set(
          midX + (stadiumFx.varOffsideProgress - 0.5) * 0.6,
          THREE.MathUtils.lerp(4.4, 2.35, 1 - sweepZoom),
          focusZ + camSideZ * sweepZoom
        );
        desiredLook.current.set(midX, 1.15, focusZ);
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 6.0));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 7.5));
        camera.lookAt(currentLook.current);
        return;
      }

      // 2) Instant Short Super Save Replay Camera (tight dramatic behind-the-GK & goalmouth dive angle!)
      if (stadiumFx.replayKind === 'save') {
        const goalSide = f.scoringTeam === 'home' ? 1 : -1;
        const goalX = goalSide * HALF_LENGTH;
        if (f.replayProgress < 0.52) {
          // Behind-GK diving close-up!
          desiredPos.current.set(goalX + goalSide * 3.4, 1.85, f.ballZ * 0.35 + 1.1);
          desiredLook.current.set(f.ballX, Math.max(0.85, f.ballY), f.ballZ);
        } else {
          // Low-turf goalmouth front-diagonal angle showing outstretched gloves!
          desiredPos.current.set(goalX - goalSide * 8.2, 1.75, f.ballZ >= 0 ? -7.5 : 7.5);
          desiredLook.current.set(goalX - goalSide * 1.4, Math.max(0.95, f.ballY), f.ballZ * 0.6);
        }
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 7.2));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 9.2));
        camera.lookAt(currentLook.current);
        return;
      }

      // 3) Enhanced 3-angle slow-motion broadcast Goal Replay with live manual angle override (`V` key / HUD)!
      const goalSide = f.scoringTeam === 'home' ? 1 : -1;
      const goalX = goalSide * HALF_LENGTH;
      const ov = stadiumFx.replayCamOverride;
      const useTraj = ov === 'trajectory' || (ov === 'auto' && f.replayProgress < 0.36);
      const useBehind = ov === 'behind-gk' || (ov === 'auto' && f.replayProgress >= 0.36 && f.replayProgress < 0.74);
      if (useTraj) {
        desiredPos.current.set(f.ballX * 0.88 - goalSide * 4.5, 6.4, f.ballZ * 0.55 + 16.5);
        desiredLook.current.set(f.ballX, Math.max(0.9, f.ballY), f.ballZ);
      } else if (useBehind) {
        desiredPos.current.set(goalX + goalSide * 3.6, 2.05, f.ballZ * 0.25 + 1.15);
        desiredLook.current.set(f.ballX, Math.max(0.85, f.ballY), f.ballZ);
      } else {
        desiredPos.current.set(goalX - goalSide * 10.5, 2.8, -11.5);
        desiredLook.current.set(goalX - goalSide * 1.2, Math.max(1.0, f.ballY), f.ballZ * 0.5);
      }
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 6.8));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 9.0));
      camera.lookAt(currentLook.current);
      return;
    }

    // Cinematic Pre-Match Broadcast Aerial Stadium Fly-In Sweep (first 4.2s of kickoff!)
    if (
      stadiumFx.introFlyInTimer > 0 &&
      (f.matchPhase === 'playing' || (f.matchPhase === 'set-piece' && Math.hypot(f.ballX, f.ballZ) < 0.5))
    ) {
      const u = THREE.MathUtils.clamp(1 - stadiumFx.introFlyInTimer / 4.2, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      const sweepAngle = THREE.MathUtils.lerp(-0.62, 0, ease);
      const radius = THREE.MathUtils.lerp(56, 34.2, ease);
      const height = THREE.MathUtils.lerp(44, 25.2, ease);
      desiredPos.current.set(
        Math.sin(sweepAngle) * radius,
        height,
        Math.cos(sweepAngle) * radius
      );
      desiredLook.current.set(f.ballX * ease * 0.6, THREE.MathUtils.lerp(3.5, 0.55, ease), f.ballZ * ease * 0.4);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 4.5));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 5.2));
      camera.lookAt(currentLook.current);
      return;
    }

    // Direct Free-Kick Taker Over-the-Shoulder POV Camera (right behind kicker looking past ball & wall toward goal!)
    if (f.matchPhase === 'set-piece' && f.setPieceType === 'freekick') {
      const tx = f.takerX ?? f.ballX;
      const tz = f.takerZ ?? f.ballZ;
      const rawAx = f.setPieceAimX ?? ((f.ballX >= 0 ? HALF_LENGTH : -HALF_LENGTH) - f.ballX);
      const rawAz = f.setPieceAimZ ?? -f.ballZ;
      const aLen = Math.hypot(rawAx, rawAz) || 1;
      const nx = rawAx / aLen;
      const nz = rawAz / aLen;
      // Right-shoulder slight lateral offset so kicker never blocks the ball!
      const sideX = -nz * 0.45;
      const sideZ = nx * 0.45;
      desiredPos.current.set(tx - nx * 4.5 + sideX, 2.08, tz - nz * 4.5 + sideZ);
      desiredLook.current.set(f.ballX + nx * 16, 1.38, f.ballZ + nz * 16);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.8));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.8));
      camera.lookAt(currentLook.current);
      return;
    }

    // EA FC 27 Cinematic Set-Piece Framing (Over-the-shoulder Corner & Penalty Angle!)
    if (f.matchPhase === 'set-piece' && stadiumFx.setPieceArcVisible) {
      const toGoalX = (f.ballX >= 0 ? HALF_LENGTH : -HALF_LENGTH) - f.ballX;
      const toGoalZ = -f.ballZ;
      const dist = Math.hypot(toGoalX, toGoalZ) || 1;
      const nx = toGoalX / dist;
      const nz = toGoalZ / dist;
      // Sit smoothly behind & slightly elevated above the set-piece taker looking toward the goalmouth!
      desiredPos.current.set(f.ballX - nx * 13.5, 6.2, f.ballZ - nz * 13.5);
      desiredLook.current.set(f.ballX + nx * 18, 1.35, f.ballZ + nz * 14);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 4.6));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 5.8));
      camera.lookAt(currentLook.current);
      return;
    }

    if (f.cameraMode === 'pro') {
      // Pro Back-View Camera (behind controlled player looking toward attack goal / ball)
      const px = f.targetPlayerX;
      const pz = f.targetPlayerZ;
      if (f.isRefereeMode) {
        const dx = f.ballX - px;
        const dz = f.ballZ - pz;
        const len = Math.hypot(dx, dz) || 1;
        desiredPos.current.set(px - (dx / len) * 9.5, 5.2, pz - (dz / len) * 9.5);
        desiredLook.current.set(f.ballX, 1.1, f.ballZ);
      } else {
        const dir = f.userAttackDir;
        const backX = px - dir * 12.5;
        const backZ = pz * 0.82;
        desiredPos.current.set(backX, 6.8, backZ);
        desiredLook.current.set(
          px * 0.55 + f.ballX * 0.45 + dir * 10,
          1.2,
          pz * 0.45 + f.ballZ * 0.55
        );
      }
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 6.5));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 7.5));
      camera.lookAt(currentLook.current);
      return;
    }

    if (f.cameraMode === 'end-to-end') {
      // EA FC End-to-End Vertical Broadcast Camera (looking straight downfield toward opponent's goal!)
      const dir = f.userAttackDir;
      const camX = THREE.MathUtils.clamp(f.ballX - dir * 24, -HALF_LENGTH - 14, HALF_LENGTH + 14);
      const camZ = THREE.MathUtils.clamp(f.ballZ * 0.62, -14, 14);
      desiredPos.current.set(camX, 16.2, camZ);
      desiredLook.current.set(f.ballX + dir * 14, 0.8, f.ballZ * 0.55);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.6));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.8));
      camera.lookAt(currentLook.current);
      return;
    }

    // Side Broadcast Cameras: Tele (default), Co-Op Wide, Dynamic Close
    // Cleared South Stand roof + tuned elevation keeps 100% of the bottom touchline visible at all times!
    const isKickoffCenter = f.matchPhase === 'set-piece' && Math.hypot(f.ballX, f.ballZ) < 0.75;
    const leadX = isKickoffCenter ? 0 : THREE.MathUtils.clamp(f.ballX + f.ballVx * 0.25, -42, 42);
    const leadZ = isKickoffCenter ? 0 : THREE.MathUtils.clamp(f.ballZ * 0.45 + f.ballVz * 0.12, -13, 15);
    const inBoxTension = Math.max(0, (Math.abs(f.ballX) - 32) / 20);
    const zoomFactor =
      (isKickoffCenter ? 0.85 : 1) - stadiumFx.powerZoom * 0.19 - inBoxTension * 0.08;

    const baseHeight = f.cameraMode === 'coop' ? 37.5 : f.cameraMode === 'dynamic' ? 16.5 : 27.5;
    const baseDistZ = f.cameraMode === 'coop' ? 46.0 : f.cameraMode === 'dynamic' ? 22.5 : 35.5;
    const trackScaleX = f.cameraMode === 'coop' ? 0.66 : f.cameraMode === 'dynamic' ? 0.96 : 0.86;

    desiredPos.current.set(
      leadX * trackScaleX,
      baseHeight * zoomFactor,
      leadZ + baseDistZ * zoomFactor
    );
    desiredLook.current.set(
      leadX * (f.cameraMode === 'coop' ? 0.78 : 0.94),
      f.cameraMode === 'dynamic' ? 0.95 : 0.55,
      f.ballZ * (f.cameraMode === 'dynamic' ? 0.62 : 0.48)
    );

    camera.position.lerp(desiredPos.current, Math.min(1, dt * (stadiumFx.powerZoom > 0.1 ? 7.5 : 5.2)));
    currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.8));

    // Visceral impact micro-shake on Power Shot / Torpedo Shot / Acrobatic Kick!
    if (f.shakeIntensity > 0.01) {
      f.shakeIntensity = Math.max(0, f.shakeIntensity - dt * 3.4);
      const s = f.shakeIntensity * 0.85;
      camera.position.x += (Math.random() - 0.5) * s;
      camera.position.y += (Math.random() - 0.5) * s;
    }

    camera.lookAt(currentLook.current);
  });

  return null;
};
