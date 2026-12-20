import * as THREE from 'three';
import { AnimationState } from '../../types/game';
import { stadiumFx } from '../stadiumFx';

/**
 * Dynamic 3D Facial Expression, Eye Gaze & Blinking Engine (Wave 18)
 *
 * Drives live emotional expressions, natural asynchronous eyelid blinks, and ball-tracking 3D eye gaze
 * across `player-01-body` (jaw/mouth/cheeks), `eye_decal_l/r` (wet cornea catchlights + iris gaze + blink),
 * and `Sphere`/`Sphere.001` (3D articulated eyebrows) via zero-allocation GPU uniforms!
 */

export interface FacialUniforms {
  uExprRoar: { value: number };   // 0..1: celebrations, GK roar, trophy lift
  uExprStrain: { value: number }; // 0..1: power shot, header, slide tackle, dive, confront
  uExprAgony: { value: number };  // 0..1: missed chance, conceded goal, tired, foul pain
  uBlink: { value: number };      // 0..1: 110ms natural asynchronous eye blink
  uGazeX: { value: number };      // -1..+1: horizontal ocular tracking toward ball
  uGazeY: { value: number };      // -1..+1: vertical ocular tracking toward ball
}

export interface FacialRigState {
  uniforms: FacialUniforms;
  blinkTimer: number;
  blinkPhase: number;
  seedOffset: number;
}

export function createFacialRigState(seed: number): FacialRigState {
  return {
    uniforms: {
      uExprRoar: { value: 0 },
      uExprStrain: { value: 0 },
      uExprAgony: { value: 0 },
      uBlink: { value: 0 },
      uGazeX: { value: 0 },
      uGazeY: { value: 0 },
    },
    blinkTimer: 1.4 + ((seed * 1.37) % 3.2),
    blinkPhase: 0,
    seedOffset: seed,
  };
}

/**
 * Updates facial expression blend weights, asynchronous blink cycle, and real-time 3D ball gaze tracking!
 * Returns a subtle head-look yaw bias (radians) that can optionally guide `head` bone gaze naturally.
 */
export function updateFacialRig(
  state: FacialRigState,
  anim: AnimationState,
  playerX: number,
  playerY: number,
  playerZ: number,
  playerRotY: number,
  stamina: number,
  dt: number
): { headGazeYaw: number; headGazePitch: number } {
  const u = state.uniforms;

  // 1) Resolve target emotional expression from live football state
  let targetRoar = 0;
  let targetStrain = 0;
  let targetAgony = 0;

  if (
    anim === 'celebrate' ||
    anim === 'celeb-slide' ||
    anim === 'celeb-siu' ||
    anim === 'celeb-backflip' ||
    anim === 'celeb-hattrick' ||
    anim === 'celeb-crown' ||
    anim === 'celeb-hug-assist' ||
    anim === 'celeb-shirt-off' ||
    anim === 'celeb-ear-cup' ||
    anim === 'celeb-camera' ||
    anim === 'gk-roar' ||
    anim === 'trophy-lift'
  ) {
    targetRoar = 1.0;
  } else if (
    anim === 'kick' ||
    anim === 'header' ||
    anim === 'overhead' ||
    anim === 'slide' ||
    anim === 'tackle' ||
    anim === 'dive' ||
    anim === 'dive-left' ||
    anim === 'dive-right' ||
    anim === 'shield' ||
    anim === 'confront' ||
    anim === 'wall-jump'
  ) {
    targetStrain = 1.0;
  } else if (anim === 'sprint' || anim === 'dribble' || anim === 'pass-kick') {
    targetStrain = 0.36; // Intense match focus!
  } else if (anim === 'wall-guard' || anim === 'gk-taunt') {
    targetStrain = 0.65; // Braced defensive focus / goalkeeper mind-game glare!
  } else if (anim === 'appeal') {
    targetAgony = 0.78;
  } else if (
    anim === 'disappointed' ||
    anim === 'gk-frustrated' ||
    anim === 'tired' ||
    anim === 'celeb-fail' ||
    anim === 'celeb-fail-slip' ||
    anim === 'celeb-respect'
  ) {
    targetAgony = 0.92;
  } else if (stamina < 32) {
    targetAgony = 0.45; // Heavy mouth-breathing fatigue
  }

  const blend = Math.min(1, dt * 8.5);
  u.uExprRoar.value = THREE.MathUtils.lerp(u.uExprRoar.value, targetRoar, blend);
  u.uExprStrain.value = THREE.MathUtils.lerp(u.uExprStrain.value, targetStrain, blend);
  u.uExprAgony.value = THREE.MathUtils.lerp(u.uExprAgony.value, targetAgony, blend);

  // 2) Organic asynchronous blinking (or serene closed eyes during `celeb-zen` meditation!)
  if (anim === 'celeb-zen') {
    u.uBlink.value = THREE.MathUtils.lerp(u.uBlink.value, 0.92, Math.min(1, dt * 6));
  } else {
    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0 && state.blinkPhase <= 0) {
      state.blinkPhase = 0.001;
      state.blinkTimer = 2.7 + Math.abs(Math.sin(state.seedOffset * 13.7 + playerX)) * 2.8;
    }
    if (state.blinkPhase > 0) {
      state.blinkPhase += dt / 0.13;
      if (state.blinkPhase >= 1) {
        state.blinkPhase = 0;
        u.uBlink.value = 0;
      } else {
        u.uBlink.value = Math.sin(state.blinkPhase * Math.PI);
      }
    } else {
      u.uBlink.value = 0;
    }
  }

  // 3) Live 3D Ocular Gaze Tracking toward the Soccer Ball (in player head local space!)
  const dx = stadiumFx.ballX - playerX;
  const dy = stadiumFx.ballY - (playerY + 1.66);
  const dz = stadiumFx.ballZ - playerZ;
  const horizDist = Math.hypot(dx, dz);

  let targetGazeX = 0;
  let targetGazeY = 0;
  let headGazeYaw = 0;
  let headGazePitch = 0;

  if (horizDist > 0.35 && horizDist < 42) {
    // Player forward direction in world XZ is (sin(rotY), cos(rotY)), left is (cos(rotY), -sin(rotY))
    const fwdX = Math.sin(playerRotY);
    const fwdZ = Math.cos(playerRotY);
    const leftX = Math.cos(playerRotY);
    const leftZ = -Math.sin(playerRotY);

    const localFwd = dx * fwdX + dz * fwdZ;
    const localLeft = dx * leftX + dz * leftZ;

    // Only track ball when roughly in front 150-degree visual field
    if (localFwd > -0.25 * horizDist) {
      const relAngle = Math.atan2(localLeft, Math.max(0.4, localFwd));
      const pitchAngle = Math.atan2(dy, Math.max(1.0, horizDist));
      targetGazeX = THREE.MathUtils.clamp(relAngle / 0.65, -1, 1);
      targetGazeY = THREE.MathUtils.clamp(pitchAngle / 0.55, -1, 1);
      headGazeYaw = THREE.MathUtils.clamp(relAngle * 0.42, -0.34, 0.34);
      headGazePitch = THREE.MathUtils.clamp(-pitchAngle * 0.35, -0.22, 0.24);
    }
  }

  const gazeBlend = Math.min(1, dt * 11);
  u.uGazeX.value = THREE.MathUtils.lerp(u.uGazeX.value, targetGazeX, gazeBlend);
  u.uGazeY.value = THREE.MathUtils.lerp(u.uGazeY.value, targetGazeY, gazeBlend);

  return { headGazeYaw, headGazePitch };
}

/**
 * Patches 3D Eyebrow meshes (`Sphere` / `Sphere.001`) so brows visibly furrow during shots/tackles,
 * lift in celebratory roar, and tilt upward medially in agony/disappointment!
 */
export function patchEyebrowExpressionShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: FacialUniforms
): void {
  mat.customProgramCacheKey = () => 'glb-eyebrow-expr-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uExprRoar = uniforms.uExprRoar;
    shader.uniforms.uExprStrain = uniforms.uExprStrain;
    shader.uniforms.uExprAgony = uniforms.uExprAgony;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uExprRoar;
        uniform float uExprStrain;
        uniform float uExprAgony;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Brow medial-to-lateral coordinate (0 near nose bridge -> 1 at outer temple)
        float browLat = clamp((abs(position.x) - 0.014) / 0.040, 0.0, 1.0);
        // Strain/Focus: fierce V-furrow downward toward bridge
        float strainY = -0.0052 * (1.0 - browLat * 0.68) * uExprStrain;
        float strainZ = 0.0022 * (1.0 - browLat) * uExprStrain;
        // Roar/Joy: lifted expressive brows
        float roarY = 0.0056 * (0.45 + 0.55 * sin(browLat * 3.14159)) * uExprRoar;
        // Agony/Tired: sad inner-brow lift & outer droop
        float agonyY = mix(0.0042, -0.0034, browLat) * uExprAgony;
        transformed.y += strainY + roarY + agonyY;
        transformed.z += strainZ;`
      );
  };
}

/**
 * Patches Eye Cornea meshes (`eye_decal_l` / `eye_decal_r`) for real-time ocular ball tracking,
 * natural eyelid blink darkening, and stadium floodlight corneal specular gloss!
 */
export function patchEyeGazeShader(
  mat: THREE.MeshPhysicalMaterial,
  uniforms: FacialUniforms
): void {
  mat.customProgramCacheKey = () => 'glb-eye-gaze-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGazeX = uniforms.uGazeX;
    shader.uniforms.uGazeY = uniforms.uGazeY;
    shader.uniforms.uBlink = uniforms.uBlink;
    shader.uniforms.uExprStrain = uniforms.uExprStrain;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGazeX;
        uniform float uGazeY;
        uniform float uBlink;
        uniform float uExprStrain;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // 3D eyeball tracking + 120ms eyelid blink + fierce exertion squint during shots/tackles!
        float eyeCenterY = 1.6775;
        float lidClose = clamp(uBlink * 0.85 + uExprStrain * 0.22, 0.0, 0.90);
        transformed.y = mix(transformed.y, eyeCenterY, lidClose);
        transformed.x += uGazeX * 0.0026;
        transformed.y += uGazeY * 0.0018;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBlink;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Natural skin-toned eyelid shadow sweep during blink
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.30, 0.24), uBlink * 0.88);`
      )
      .replace(
        '#include <dithering_fragment>',
        `{
          // Crisp stadium floodlight wet corneal catchlight reflection!
          vec3 eView = normalize(vViewPosition);
          vec3 eHalf = normalize(eView + normalize(vec3(0.35, 0.72, 0.58)));
          float catchlight = pow(max(dot(normalize(normal), eHalf), 0.0), 64.0) * (1.0 - uBlink);
          gl_FragColor.rgb += vec3(1.0, 0.99, 0.96) * catchlight * 0.65;
        }
        #include <dithering_fragment>`
      );
  };
}

/**
 * Generates the GLSL vertex snippet injected into `player-01-body` (`skin`) for real-time
 * mouth/jaw/cheek facial expressions (open celebratory roar, clenched exertion, agony grimace)!
 * Evaluated strictly in bind-pose head coordinates (`Y: 1.56..1.72, Z > 0.09`) BEFORE skinning.
 */
export const SKIN_FACIAL_EXPR_VERTEX_SNIPPET = `
  if (position.y > 1.555 && position.z > 0.095) {
    float faceX = abs(position.x);
    // Lower jaw & lower lip mask (Y: 1.56..1.615, centered mouth/chin)
    float lowerJawMask = smoothstep(1.622, 1.588, position.y)
                       * smoothstep(1.545, 1.572, position.y)
                       * smoothstep(0.056, 0.015, faceX)
                       * smoothstep(0.105, 0.145, position.z);
    // Upper lip & mouth corners mask (Y: 1.605..1.635)
    float lipCornerMask = exp(-pow((position.y - 1.614) / 0.016, 2.0))
                        * smoothstep(0.012, 0.032, faceX)
                        * smoothstep(0.052, 0.030, faceX)
                        * smoothstep(0.115, 0.145, position.z);
    // Cheek zygomatic lift mask
    float cheekMask = exp(-pow((position.y - 1.648) / 0.024, 2.0))
                    * smoothstep(0.022, 0.048, faceX)
                    * smoothstep(0.082, 0.055, faceX)
                    * smoothstep(0.105, 0.140, position.z);

    // 1. Ecstatic Roar / Celebration: jaw drops open, mouth widens, cheeks lift!
    transformed.y -= lowerJawMask * 0.0135 * uExprRoar;
    transformed.z -= lowerJawMask * 0.0045 * uExprRoar;
    transformed.x += sign(position.x) * lipCornerMask * 0.0048 * uExprRoar;
    transformed.y += cheekMask * 0.0042 * uExprRoar;
    transformed.z += cheekMask * 0.0032 * uExprRoar;

    // 2. Match Exertion / Strain: clenched grit jaw, subtle snarl!
    transformed.y -= lowerJawMask * 0.0045 * uExprStrain;
    transformed.x += sign(position.x) * lipCornerMask * 0.0036 * uExprStrain;
    transformed.y += cheekMask * 0.0020 * uExprStrain;

    // 3. Agony / Disappointment / Heavy Breathing: mouth corners droop & slight gasp
    transformed.y -= lipCornerMask * 0.0046 * uExprAgony;
    transformed.y -= lowerJawMask * 0.0055 * uExprAgony;
  }
`;

