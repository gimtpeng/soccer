import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { CameraMode, MatchPhase, SetPieceType } from '../../types/game';
import { HALF_LENGTH, HALF_WIDTH } from '../../systems/physics/ballPhysics';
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
  setPieceTeam?: 'home' | 'away';
  isUserSetPiece?: boolean;
  isAttackingFreeKick?: boolean;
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

/** Keeps pitch-level cameras cleanly inside the stadium bowl so stands/ad boards/nets never block the lens! */
function clampInsideStadium(v: THREE.Vector3, maxPadX = 6.2, maxPadZ = 6.2, minY = 1.25): void {
  v.x = THREE.MathUtils.clamp(v.x, -HALF_LENGTH - maxPadX, HALF_LENGTH + maxPadX);
  v.z = THREE.MathUtils.clamp(v.z, -HALF_WIDTH - maxPadZ, HALF_WIDTH + maxPadZ);
  if (v.y < minY) v.y = minY;
}

export const MatchCamera: React.FC<MatchCameraProps> = ({ focusRef }) => {
  const { camera } = useThree();
  const desiredPos = useRef(new THREE.Vector3(0, 26, 36));
  const desiredLook = useRef(new THREE.Vector3(0, 0, 0));
  const currentLook = useRef(new THREE.Vector3(0, 0, 0));
  const celebAngle = useRef(0);

  useFrame(({ clock }, rawDelta) => {
    if (useGameStore.getState().photoMode) return;
    const dt = Math.min(0.05, rawDelta);
    const f = focusRef.current;

    // 0) Halftime / Fulltime / Pre-Kickoff calm elevated stadium overview (never stuck at weird pitch angle!)
    if (f.matchPhase === 'halftime' || f.matchPhase === 'fulltime' || f.matchPhase === 'pre-kickoff') {
      const sweep = Math.sin(clock.elapsedTime * 0.16) * 14;
      desiredPos.current.set(sweep, 29.5, 40.0);
      desiredLook.current.set(0, 1.2, 0);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 2.8));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 3.5));
      camera.lookAt(currentLook.current);
      return;
    }

    // 1) Goal Celebration Camera (always pitch-inward & clamped inside stadium bowl!)
    if (f.matchPhase === 'goal-celebration') {
      if (f.celebStyle === 'roam') {
        // Place camera toward the interior of the pitch so goals near the goal-line/corner never clip behind stands!
        const inwardX = f.scorerX >= 0 ? -5.2 : 5.2;
        const inwardZ = f.scorerZ >= 0 ? -6.2 : 6.2;
        desiredPos.current.set(f.scorerX + inwardX, 3.05, f.scorerZ + inwardZ);
        clampInsideStadium(desiredPos.current, 2.5, 3.0, 1.6);
        desiredLook.current.set(f.scorerX, 1.35, f.scorerZ);
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.2));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 7.2));
        camera.lookAt(currentLook.current);
        return;
      }
      const isLensCam = f.celebStyle === 'camera';
      const isVarWait = f.celebStyle === 'var-wait';
      celebAngle.current += dt * (isLensCam ? 0.25 : isVarWait ? 0.18 : 0.72);
      const r = isLensCam ? 3.25 : isVarWait ? 5.4 : 4.45;
      const camY = isLensCam ? 1.52 : isVarWait ? 2.05 : 1.55;
      desiredPos.current.set(
        f.scorerX + Math.cos(celebAngle.current) * r,
        camY,
        f.scorerZ + Math.sin(celebAngle.current) * r
      );
      clampInsideStadium(desiredPos.current, 1.8, 2.2, 1.35);
      desiredLook.current.set(f.scorerX, isLensCam ? 1.5 : 1.34, f.scorerZ);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.2));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.8));
      camera.lookAt(currentLook.current);
      return;
    }

    // 2) Referee Yellow/Red Card Pitch-Level Broadcast Close-Up Camera (always on pitch-inward side!)
    if (f.cardCloseup?.active) {
      const { refX, refZ, offX, offZ, isVerdict } = f.cardCloseup;
      const midX = (refX + offX) * 0.5;
      const midZ = (refZ + offZ) * 0.5;
      const dx = offX - refX;
      const dz = offZ - refZ;
      const len = Math.hypot(dx, dz) || 1;
      const perpX = -dz / len;
      const perpZ = dx / len;
      // Pick the side closer to the center of the pitch so we never clip into ad boards or goalposts!
      const optA = Math.hypot(midX + perpX * 3, midZ + perpZ * 3);
      const optB = Math.hypot(midX - perpX * 3, midZ - perpZ * 3);
      const sideSign = optA <= optB ? 1 : -1;
      const distSide = isVerdict ? 2.55 : 4.1;
      desiredPos.current.set(
        midX + perpX * sideSign * distSide,
        isVerdict ? 1.68 : 1.98,
        midZ + perpZ * sideSign * distSide
      );
      clampInsideStadium(desiredPos.current, 1.2, 1.5, 1.4);
      desiredLook.current.set(midX, isVerdict ? 1.64 : 1.4, midZ);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 6.5));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 7.5));
      camera.lookAt(currentLook.current);
      return;
    }

    // 3) Replay Cameras: VAR Offside Line Check / Instant Short Super Save / -2s Goal Replay
    if (f.matchPhase === 'goal-replay') {
      // 3A) Semi-Automated 3D VAR Offside Line Check Camera
      if (stadiumFx.replayKind === 'offside' && stadiumFx.varOffsideActive) {
        const defX = stadiumFx.varOffsideDefX;
        const attX = stadiumFx.varOffsideAttX;
        const midX = (defX + attX) * 0.5;
        const focusZ = (stadiumFx.varOffsideAttZ + stadiumFx.varOffsideDefZ) * 0.5;
        // Always view from the roomier side of the touchline so the camera never enters stands!
        const camSideZ = focusZ > 10 ? -11.0 : 11.0;
        const sweepZoom = THREE.MathUtils.lerp(
          1.0,
          0.68,
          THREE.MathUtils.smoothstep(stadiumFx.varOffsideProgress, 0.25, 0.85)
        );
        desiredPos.current.set(
          midX + (stadiumFx.varOffsideProgress - 0.5) * 0.6,
          THREE.MathUtils.lerp(4.6, 2.45, 1 - sweepZoom),
          focusZ + camSideZ * sweepZoom
        );
        clampInsideStadium(desiredPos.current, 4.0, 4.5, 1.8);
        desiredLook.current.set(midX, 1.15, focusZ);
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 6.0));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 7.5));
        camera.lookAt(currentLook.current);
        return;
      }

      // 3B) Instant Short Super Save Replay Camera (clean behind-net & goalmouth angles — ZERO stanchion clipping!)
      if (stadiumFx.replayKind === 'save') {
        const goalSide = f.scoringTeam === 'home' ? 1 : -1;
        const goalX = goalSide * HALF_LENGTH;
        if (f.replayProgress < 0.52) {
          // Behind-GK elevated angle strictly outside the 2.4m net + 0.6m stanchion!
          desiredPos.current.set(goalX + goalSide * 4.6, 2.35, THREE.MathUtils.clamp(f.ballZ * 0.4, -4.5, 4.5) + 1.2);
          desiredLook.current.set(f.ballX, Math.max(0.9, f.ballY), f.ballZ);
        } else {
          // Low-turf goalmouth front-diagonal angle showing full-stretch diving gloves!
          desiredPos.current.set(goalX - goalSide * 9.0, 2.05, f.ballZ >= 0 ? -8.5 : 8.5);
          desiredLook.current.set(goalX - goalSide * 1.4, Math.max(0.95, f.ballY), f.ballZ * 0.55);
        }
        clampInsideStadium(desiredPos.current, 6.2, 5.5, 1.5);
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 7.2));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 9.2));
        camera.lookAt(currentLook.current);
        return;
      }

      // 3C) -2s Slow-Motion Broadcast Goal Replay (3 unobstructed broadcast angles + V-key override)
      const goalSide = f.scoringTeam === 'home' ? 1 : -1;
      const goalX = goalSide * HALF_LENGTH;
      const ov = stadiumFx.replayCamOverride;
      const useTraj = ov === 'trajectory' || (ov === 'auto' && f.replayProgress < 0.42);
      const useBehind = ov === 'behind-gk' || (ov === 'auto' && f.replayProgress >= 0.42 && f.replayProgress < 0.78);
      if (useTraj) {
        // Shooter-side elevated arc camera looking cleanly into the goalmouth!
        const camZ = f.ballZ > 10 ? f.ballZ - 14.5 : f.ballZ + 14.5;
        desiredPos.current.set(f.ballX * 0.86 - goalSide * 6.5, 5.8, THREE.MathUtils.clamp(camZ, -26, 28));
        desiredLook.current.set(
          THREE.MathUtils.lerp(f.ballX, goalX, 0.35),
          Math.max(1.0, f.ballY),
          f.ballZ * 0.75
        );
      } else if (useBehind) {
        // Clear behind-the-net Goal Cam positioned cleanly behind the stanchion looking into the rippling net!
        desiredPos.current.set(goalX + goalSide * 4.8, 2.45, THREE.MathUtils.clamp(f.ballZ * 0.35, -3.5, 3.5) + 1.1);
        desiredLook.current.set(f.ballX, Math.max(0.95, f.ballY), f.ballZ);
      } else {
        // Dramatic goalmouth front-diagonal close-up showing the ball crashing into the back netting!
        desiredPos.current.set(goalX - goalSide * 10.5, 2.65, f.ballZ >= 0 ? -10.5 : 10.5);
        desiredLook.current.set(goalX + goalSide * 0.6, Math.max(1.05, f.ballY), f.ballZ * 0.5);
      }
      clampInsideStadium(desiredPos.current, 6.2, 6.0, 1.5);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 6.8));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 9.0));
      camera.lookAt(currentLook.current);
      return;
    }

    // 4) Pre-Match Opening Broadcast Aerial Stadium Fly-In Sweep (ONLY at 0-0 opening kickoff!)
    if (
      stadiumFx.introFlyInTimer > 0 &&
      f.matchPhase === 'set-piece' &&
      f.setPieceType === 'kickoff' &&
      Math.hypot(f.ballX, f.ballZ) < 0.75
    ) {
      const u = THREE.MathUtils.clamp(1 - stadiumFx.introFlyInTimer / 4.2, 0, 1);
      const ease = 1 - Math.pow(1 - u, 3);
      const sweepAngle = THREE.MathUtils.lerp(-0.58, 0, ease);
      const radius = THREE.MathUtils.lerp(52, 32.5, ease);
      const height = THREE.MathUtils.lerp(42, 24.5, ease);
      desiredPos.current.set(
        Math.sin(sweepAngle) * radius,
        height,
        Math.cos(sweepAngle) * radius
      );
      desiredLook.current.set(0, THREE.MathUtils.lerp(3.2, 0.55, ease), 0);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 4.5));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 5.2));
      camera.lookAt(currentLook.current);
      return;
    }

    // 5) Dedicated Context-Aware Cameras for EVERY Set-Piece Situation!
    if (f.matchPhase === 'set-piece') {
      const spType = f.setPieceType ?? 'none';
      const atkDir = f.setPieceTeam === 'away' ? -1 : 1;
      const targetGoalX = atkDir * HALF_LENGTH;

      // 5A) KICKOFF: Clean centered broadcast kickoff framing
      if (spType === 'kickoff') {
        desiredPos.current.set(0, 24.5, 32.0);
        desiredLook.current.set(0, 0.55, 0);
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.2));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.5));
        camera.lookAt(currentLook.current);
        return;
      }

      // 5B) PENALTY KICK: Crisp centered behind-shooter POV (user taking) or broadcast diagonal (defending)
      if (spType === 'penalty') {
        if (f.isUserSetPiece) {
          desiredPos.current.set(f.ballX - atkDir * 5.6, 2.28, 0.28);
          desiredLook.current.set(targetGoalX, 1.32, 0);
        } else {
          // Defending PK: see both AI run-up AND your goalkeeper clearly!
          desiredPos.current.set(f.ballX - atkDir * 7.2, 3.6, 4.8);
          desiredLook.current.set(targetGoalX - atkDir * 4.2, 1.25, 0);
        }
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.8));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 7.0));
        camera.lookAt(currentLook.current);
        return;
      }

      // 5C) FREE KICK: Over-the-shoulder POV ONLY for direct attacking-range FKs; clean elevated broadcast for midfield/own-half indirect FKs!
      if (spType === 'freekick') {
        const rawAx = f.setPieceAimX ?? (targetGoalX - f.ballX);
        const rawAz = f.setPieceAimZ ?? -f.ballZ;
        const aLen = Math.hypot(rawAx, rawAz) || 1;
        const nx = rawAx / aLen;
        const nz = rawAz / aLen;
        if (f.isAttackingFreeKick) {
          const tx = f.takerX ?? f.ballX;
          const tz = f.takerZ ?? f.ballZ;
          const sideX = -nz * 0.45;
          const sideZ = nx * 0.45;
          desiredPos.current.set(tx - nx * 4.6 + sideX, 2.15, tz - nz * 4.6 + sideZ);
          clampInsideStadium(desiredPos.current, 4.5, 4.5, 1.6);
          desiredLook.current.set(f.ballX + nx * 16, 1.38, f.ballZ + nz * 16);
        } else {
          // Midfield / defensive / offside indirect free kick: unobstructed elevated tactical view!
          const camX = THREE.MathUtils.clamp(f.ballX * 0.85, -40, 40);
          const camZ = THREE.MathUtils.clamp(f.ballZ * 0.4 + 31.5, 10, 43);
          desiredPos.current.set(camX, 23.5, camZ);
          desiredLook.current.set(
            THREE.MathUtils.clamp(f.ballX + nx * 8, -46, 46),
            0.85,
            THREE.MathUtils.clamp(f.ballZ * 0.55 + nz * 4, -24, 24)
          );
        }
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.6));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.8));
        camera.lookAt(currentLook.current);
        return;
      }

      // 5D) CORNER KICK: Elevated behind-the-corner-flag framing strictly INSIDE stadium bowl looking into the box!
      if (spType === 'corner') {
        const cornerSignX = f.ballX >= 0 ? 1 : -1;
        const cornerSignZ = f.ballZ >= 0 ? 1 : -1;
        // Sit just behind/above the corner flag inside the stadium perimeter looking straight across the 6-yard box!
        desiredPos.current.set(
          f.ballX + cornerSignX * 4.2,
          6.4,
          f.ballZ + cornerSignZ * 4.6
        );
        clampInsideStadium(desiredPos.current, 5.2, 5.2, 4.5);
        desiredLook.current.set(
          f.ballX - cornerSignX * 10.5,
          1.45,
          f.ballZ * 0.12
        );
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.2));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.4));
        camera.lookAt(currentLook.current);
        return;
      }

      // 5E) GOAL KICK: High elevated behind-GK overview (well ABOVE the 2.44m crossbar so net NEVER blocks view!)
      if (spType === 'goalkick') {
        const ownGoalSide = f.ballX >= 0 ? 1 : -1;
        const downDir = -ownGoalSide;
        if (f.isUserSetPiece) {
          desiredPos.current.set(
            ownGoalSide * (HALF_LENGTH + 3.2),
            11.8,
            THREE.MathUtils.clamp(f.ballZ * 0.4, -8, 8)
          );
          desiredLook.current.set(f.ballX + downDir * 24, 1.1, 0);
        } else {
          // Watching opponent goal kick -> clear broadcast pitch view
          desiredPos.current.set(ownGoalSide * 26, 25.5, 34.5);
          desiredLook.current.set(ownGoalSide * 20, 0.8, 0);
        }
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.0));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.2));
        camera.lookAt(currentLook.current);
        return;
      }

      // 5F) THROW-IN: Elevated clean sideline framing pulled slightly inward so South/North stands never block view!
      if (spType === 'throwin') {
        const camX = THREE.MathUtils.clamp(f.ballX * 0.88, -42, 42);
        const camZ = f.ballZ >= 0 ? Math.min(44.5, f.ballZ + 17.5) : Math.max(12, f.ballZ + 33.5);
        desiredPos.current.set(camX, 19.5, camZ);
        desiredLook.current.set(f.ballX, 1.0, f.ballZ * 0.72);
        camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.4));
        currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.6));
        camera.lookAt(currentLook.current);
        return;
      }
    }

    // 6) Active Live Play Cameras: Pro / End-to-End / Side Broadcast (Tele, Co-Op, Dynamic)
    if (f.cameraMode === 'pro') {
      const px = f.targetPlayerX;
      const pz = f.targetPlayerZ;
      if (f.isRefereeMode) {
        const dx = f.ballX - px;
        const dz = f.ballZ - pz;
        const len = Math.hypot(dx, dz) || 1;
        desiredPos.current.set(px - (dx / len) * 9.5, 5.2, pz - (dz / len) * 9.5);
        clampInsideStadium(desiredPos.current, 5.0, 5.0, 2.5);
        desiredLook.current.set(f.ballX, 1.1, f.ballZ);
      } else {
        const dir = f.userAttackDir;
        const backX = THREE.MathUtils.clamp(px - dir * 12.5, -HALF_LENGTH - 5.5, HALF_LENGTH + 5.5);
        const backZ = THREE.MathUtils.clamp(pz * 0.82, -HALF_WIDTH - 2, HALF_WIDTH + 2);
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
      const dir = f.userAttackDir;
      const camX = THREE.MathUtils.clamp(f.ballX - dir * 24, -HALF_LENGTH - 12, HALF_LENGTH + 12);
      const camZ = THREE.MathUtils.clamp(f.ballZ * 0.62, -14, 14);
      desiredPos.current.set(camX, 16.5, camZ);
      desiredLook.current.set(f.ballX + dir * 14, 0.8, f.ballZ * 0.55);
      camera.position.lerp(desiredPos.current, Math.min(1, dt * 5.6));
      currentLook.current.lerp(desiredLook.current, Math.min(1, dt * 6.8));
      camera.lookAt(currentLook.current);
      return;
    }

    // Side Broadcast Cameras: Tele (default), Co-Op Wide, Dynamic Close
    // Cleared South Stand roof + tuned elevation keeps 100% of the bottom touchline visible at all times!
    const leadX = THREE.MathUtils.clamp(f.ballX + f.ballVx * 0.25, -42, 42);
    const leadZ = THREE.MathUtils.clamp(f.ballZ * 0.45 + f.ballVz * 0.12, -13, 15);
    const inBoxTension = Math.max(0, (Math.abs(f.ballX) - 32) / 20);
    const zoomFactor = 1 - stadiumFx.powerZoom * 0.19 - inBoxTension * 0.08;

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

    // Visceral impact micro-shake on Power Shot / Torpedo Shot / Acrobatic Kick / Diving Header!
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
