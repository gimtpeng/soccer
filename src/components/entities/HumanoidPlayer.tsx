import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AnimationState, KickActionType, KitColors } from '../../types/game';
import { getSoftShadowTexture } from '../../systems/graphics/pbrTextures';
import {
  attachBootStudsToFootBone,
  attachProAthleteGear,
  createGlbMotionUniforms,
  getBackNumberDecalTexture,
  getBakedHeadLocalHairEntries,
  getClubShirtFabricTexture,
  getClubShortsFabricTexture,
  getCurvedTorsoPatchGeometry,
  getFrontChestDecalTexture,
  getProBootBumpTexture,
  getProBootTexture,
  getSockTrimTexture,
  getWovenFabricNormalTexture,
  GlbMotionUniforms,
  HAIR_GLB_URL,
  patchGlbClothShader,
  patchGlbHairShader,
  PLAYER_GLB_URL,
} from '../../systems/graphics/glbFootballer';
import { useGameStore } from '../../store/gameStore';
import {
  AnatomicalRig,
  createAnatomicalRig,
  updateAnatomicalRig,
} from '../../systems/graphics/anatomicalRig';
import { upgradeSkeletonAndSkinWeights } from '../../systems/graphics/skinWeightRefiner';
import {
  applyAthletePhysiqueSculpt,
  resolveAthletePhysique,
} from '../../systems/graphics/athleteSculptor';
import {
  createFacialRigState,
  FacialRigState,
  patchEyebrowExpressionShader,
  patchEyeGazeShader,
  updateFacialRig,
} from '../../systems/graphics/facialRig';
import {
  createAthleteSkinStyleUniforms,
  getSkinMicroBumpTexture,
  patchAthleteBounceAndRimShader,
  patchAthleteSkinShader,
} from '../../systems/graphics/athleteShaders';

// Preload both real rigged GLB assets immediately so matches open instantaneously!
useGLTF.preload(PLAYER_GLB_URL);
useGLTF.preload(HAIR_GLB_URL);

export interface HumanoidRenderState {
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  anim: AnimationState;
  isControlled: boolean;
  isActiveCarrier: boolean;
  sentOff: boolean;
  powerCharge: number; // 0..1
  powerAction: KickActionType;
  hasYellow: boolean;
  hasArmband?: boolean;
  dirtLevel?: number; // 0..1 mud/grass stains late in match & after slides
  callingForBall?: boolean;
  stamina?: number;
  refCardColor?: 'yellow' | 'red';
}

interface HumanoidPlayerProps {
  kit: KitColors;
  skinTone: string;
  hairColor: string;
  heightCm: number;
  number: number;
  playerName?: string;
  preferredFoot?: 'R' | 'L';
  isGoalkeeper?: boolean;
  isReferee?: boolean;
  stateRef: React.MutableRefObject<HumanoidRenderState>;
}

interface GlbPlayerInstance {
  scene: THREE.Object3D;
  rig: AnatomicalRig;
  facialRig: FacialRigState;
  footLBone: THREE.Bone | null;
  footRBone: THREE.Bone | null;
  breathSprite: THREE.Sprite | null;
  shirtMeshes: THREE.Object3D[];
  shirtMat: THREE.MeshPhysicalMaterial | null;
  shortsMat: THREE.MeshPhysicalMaterial | null;
  socksMat: THREE.MeshPhysicalMaterial | null;
  armbandMesh: THREE.Mesh | null;
  swungShirtMesh: THREE.Mesh | null;
  backNumberMesh: THREE.Mesh | null;
  refCardMesh: THREE.Mesh | null;
  motionUniforms: GlbMotionUniforms;
  disposables: THREE.Material[];
  disposableGeos: THREE.BufferGeometry[];
}

/**
 * AAA Real Rigged GLB 3D Footballer (`wbfg_player_hi.glb` 53-bone MakeHuman Athlete + `clutch_hair.glb` Flowing 3D Hair):
 * - World-Space Anatomical 53-Bone Skeletal Motion Solver (zero twisted knees/elbows, real turf slide tackles, pro dives!)
 * - 30 real articulated 3-joint finger bones curling strictly inward toward each palm & splaying cleanly
 * - Real sculpted 3D hair & beard meshes with GLSL flowing hair-sway vertex shader
 * - Real sculpted cloth-normal jersey & shorts with GLSL outward cloth-flutter vertex shader
 */
export const HumanoidPlayer: React.FC<HumanoidPlayerProps> = ({
  kit,
  skinTone,
  hairColor,
  heightCm,
  number,
  playerName,
  preferredFoot = 'R',
  isGoalkeeper = false,
  isReferee = false,
  stateRef,
}) => {
  const playerGltf = useGLTF(PLAYER_GLB_URL);
  const hairGltf = useGLTF(HAIR_GLB_URL);

  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const bodyShadowRef = useRef<THREE.Mesh>(null);
  const footShadowLRef = useRef<THREE.Mesh>(null);
  const footShadowRRef = useRef<THREE.Mesh>(null);
  const indicatorRef = useRef<THREE.Group>(null);
  const overheadStamRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const powerBarFillRef = useRef<THREE.Mesh>(null);
  const powerBarGroupRef = useRef<THREE.Group>(null);
  const footWorldTmpRef = useRef(new THREE.Vector3());

  const prevRotYRef = useRef(0);
  const prevPosXRef = useRef<number | null>(null);
  const prevPosZRef = useRef<number | null>(null);
  const prevBodyYRef = useRef(0);
  const prevShirtOffRef = useRef(false);

  // wbfg_player_hi.glb raw height is 1.802 * 1.072 = 1.932m -> calibrate to exact 1:1 real-world meters on the 105x68m FIFA pitch!
  const GLB_RAW_HEIGHT_M = 1.932;
  const targetHeightM = Math.max(1.64, Math.min(2.04, heightCm / 100));
  const scaleY = targetHeightM / GLB_RAW_HEIGHT_M;
  const widthScaleFactor = 1.8 / GLB_RAW_HEIGHT_M;
  const physique = useMemo(
    () => resolveAthletePhysique(heightCm, isGoalkeeper, isReferee, number),
    [heightCm, isGoalkeeper, isReferee, number]
  );
  const jerseyColor = isReferee ? '#111827' : isGoalkeeper ? '#84cc16' : kit.primary;
  const trimColor = isReferee ? '#facc15' : isGoalkeeper ? '#111827' : kit.secondary;
  const shortsColor = isReferee ? '#111827' : isGoalkeeper ? '#1f2937' : kit.shorts;
  const socksColor = isReferee ? '#111827' : isGoalkeeper ? '#84cc16' : kit.socks;
  const bootColor = isReferee
    ? '#111827'
    : number % 4 === 0
    ? '#f43f5e'
    : number % 4 === 1
    ? '#0ea5e9'
    : number % 4 === 2
    ? '#facc15'
    : '#f8fafc';

  const whiteCol = useMemo(() => new THREE.Color('#ffffff'), []);
  const baseSocksCol = useMemo(() => new THREE.Color(socksColor), [socksColor]);
  const mudColor = useMemo(() => new THREE.Color('#6b5537'), []);
  const shadowTex = useMemo(() => getSoftShadowTexture(), []);

  // Clone the 53-bone rigged footballer GLB, customize PBR kit materials, mount flowing 3D hair, & init AnatomicalRig!
  const inst = useMemo<GlbPlayerInstance>(() => {
    const cloned = cloneSkinned(playerGltf.scene);
    const masterGeos = new Set<THREE.BufferGeometry>();
    playerGltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry) masterGeos.add(o.geometry);
    });
    hairGltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry) masterGeos.add(o.geometry);
    });
    const disposables: THREE.Material[] = [];
    const disposableGeos: THREE.BufferGeometry[] = [];
    const motionUniforms = createGlbMotionUniforms();
    const facialRig = createFacialRigState(number * 7 + heightCm);
    const hasBeard3D = (number + Math.round(heightCm)) % 3 === 0;
    const hairStyleKeys = [
      'Hair_SimpleParted',
      'Hair_HighFade',
      'Hair_Undercut',
      'Hair_SweptBack',
      'Hair_CurlyTop',
      'Hair_Buzzed',
      'Hair_Long',
    ];
    const chosenHairKey = isReferee
      ? 'Hair_SimpleParted'
      : hairStyleKeys[Math.abs(number * 5 + Math.round(heightCm)) % hairStyleKeys.length];
    const hasLongSleeve = isGoalkeeper || (!isReferee && (number * 3 + Math.round(heightCm)) % 3 === 0);
    const hairFadeAmt =
      chosenHairKey === 'Hair_HighFade' || chosenHairKey === 'Hair_Buzzed'
        ? 0.92
        : chosenHairKey === 'Hair_SimpleParted' || chosenHairKey === 'Hair_SweptBack'
        ? 0.52
        : 0.22;
    const stubbleAmt = !hasBeard3D && (number * 7 + Math.round(heightCm)) % 2 === 0 ? 0.82 : 0.0;
    const skinStyleUniforms = createAthleteSkinStyleUniforms(
      isGoalkeeper ? jerseyColor : jerseyColor,
      hairColor,
      hasLongSleeve,
      hairFadeAmt,
      stubbleAmt
    );
    const shirtTex = getClubShirtFabricTexture(jerseyColor, trimColor, isReferee || isGoalkeeper ? 'pinstripes' : kit.pattern);
    const shortsTex = getClubShortsFabricTexture(shortsColor, trimColor);
    const sockTrimTex = getSockTrimTexture(socksColor, trimColor);
    const bootTex = getProBootTexture(bootColor, trimColor);
    const bootBump = getProBootBumpTexture();
    const wovenNormal = getWovenFabricNormalTexture();
    const frontChestTex = getFrontChestDecalTexture(jerseyColor, trimColor, isReferee);
    const numTex = getBackNumberDecalTexture(number, jerseyColor, playerName);

    // Upgrade 53-bone GLB -> 61-bone rig with Laplacian crease-smoothed weights & 8 Twist/Corrective helper bones!
    upgradeSkeletonAndSkinWeights(cloned);

    // Sculpt anatomical musculature (deltoids, pectorals, waist V-taper, quads, calves) & Taubin surface fairing!
    applyAthletePhysiqueSculpt(cloned, physique);

    // Initialize our world-space anatomical 61-bone rig solver directly from the clean GLB rest pose!
    const rig = createAnatomicalRig(cloned);

    const shirtMeshes: THREE.Object3D[] = [];
    let shirtMat: THREE.MeshPhysicalMaterial | null = null;
    let shortsMat: THREE.MeshPhysicalMaterial | null = null;
    let socksMat: THREE.MeshPhysicalMaterial | null = null;

    let headBone: THREE.Bone | null = null;
    let spine3Bone: THREE.Bone | null = null;
    let upperArmL: THREE.Bone | null = null;
    let footLBone: THREE.Bone | null = null;
    let footRBone: THREE.Bone | null = null;

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Bone) {
        if (obj.name === 'head') headBone = obj;
        else if (obj.name === 'spine_03') spine3Bone = obj;
        else if (obj.name === 'upperarm_l') upperArmL = obj;
        else if (obj.name === 'foot_l') footLBone = obj;
        else if (obj.name === 'foot_r') footRBone = obj;
      }

      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;

      const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const matName = origMat?.name ?? '';
      const origStd = origMat as THREE.MeshStandardMaterial | undefined;
      const origNormal = origStd?.normalMap ?? null;

      if (matName === 'skin') {
        const m = new THREE.MeshPhysicalMaterial({
          color: skinTone,
          normalMap: origNormal,
          normalScale: new THREE.Vector2(0.42, 0.42),
          bumpMap: getSkinMicroBumpTexture(),
          bumpScale: 0.0024,
          roughness: 0.49,
          metalness: 0.0,
          clearcoat: 0.14,
          clearcoatRoughness: 0.42,
          sheen: 0.22,
          sheenColor: new THREE.Color('#ffdcc8'),
          side: THREE.DoubleSide,
        });
        patchAthleteSkinShader(m, facialRig.uniforms, motionUniforms, skinStyleUniforms);
        obj.material = m;
        disposables.push(m);
      } else if (matName === 'kit_shirt') {
        const m = new THREE.MeshPhysicalMaterial({
          map: shirtTex,
          color: '#ffffff',
          normalMap: origNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.68,
          metalness: 0.0,
          sheen: 0.42,
          sheenRoughness: 0.58,
          sheenColor: new THREE.Color('#ffffff'),
          side: THREE.DoubleSide,
        });
        patchGlbClothShader(m, motionUniforms, 'shirt');
        obj.material = m;
        shirtMat = m;
        shirtMeshes.push(obj);
        disposables.push(m);
      } else if (matName === 'kit_shorts') {
        const m = new THREE.MeshPhysicalMaterial({
          map: shortsTex,
          color: '#ffffff',
          normalMap: origNormal,
          normalScale: new THREE.Vector2(0.46, 0.46),
          roughness: 0.72,
          metalness: 0.0,
          sheen: 0.3,
          side: THREE.DoubleSide,
        });
        patchGlbClothShader(m, motionUniforms, 'shorts');
        obj.material = m;
        shortsMat = m;
        disposables.push(m);
      } else if (matName === 'kit_collar' || matName === 'kit_trim') {
        const m = new THREE.MeshStandardMaterial({
          color: trimColor,
          normalMap: wovenNormal,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.64,
          side: THREE.DoubleSide,
        });
        patchAthleteBounceAndRimShader(m, motionUniforms, 'trim', 0.2, 0.14);
        obj.material = m;
        if (obj.name.includes('collar') || obj.name.includes('cuff')) {
          shirtMeshes.push(obj);
        }
        disposables.push(m);
      } else if (matName === 'socks_solid') {
        const isSockTopTrim = obj.name.toLowerCase().includes('sock_trim');
        const m = new THREE.MeshPhysicalMaterial({
          map: isSockTopTrim ? sockTrimTex : null,
          normalMap: wovenNormal,
          normalScale: new THREE.Vector2(0.55, 0.55),
          color: isSockTopTrim ? '#ffffff' : socksColor,
          roughness: isSockTopTrim ? 0.78 : 0.84,
          sheen: 0.25,
          side: THREE.DoubleSide,
        });
        patchAthleteBounceAndRimShader(m, motionUniforms, isSockTopTrim ? 'socktrim' : 'socks', 0.36, 0.12);
        obj.material = m;
        if (!isSockTopTrim) socksMat = m;
        disposables.push(m);
      } else if (matName === 'kit_boots') {
        const m = new THREE.MeshPhysicalMaterial({
          map: bootTex,
          bumpMap: bootBump,
          bumpScale: 0.008,
          color: '#ffffff',
          roughness: 0.24,
          metalness: 0.22,
          clearcoat: 0.68,
          clearcoatRoughness: 0.16,
          side: THREE.DoubleSide,
        });
        patchAthleteBounceAndRimShader(m, motionUniforms, 'boots', 0.42, 0.2);
        obj.material = m;
        disposables.push(m);
      } else if (matName === 'boot_sole') {
        const m = new THREE.MeshPhysicalMaterial({
          color: '#0f172a',
          roughness: 0.24,
          metalness: 0.68,
          clearcoat: 0.45,
          side: THREE.DoubleSide,
        });
        obj.material = m;
        disposables.push(m);
      } else if (matName === 'eyebrow') {
        const m = new THREE.MeshStandardMaterial({
          color: hairColor,
          roughness: 0.78,
          side: THREE.DoubleSide,
        });
        patchEyebrowExpressionShader(m, facialRig.uniforms);
        obj.material = m;
        disposables.push(m);
      } else if (matName === 'eye_decal') {
        const m = new THREE.MeshPhysicalMaterial({
          map: origStd?.map ?? null,
          color: '#ffffff',
          roughness: 0.09,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          side: THREE.DoubleSide,
        });
        patchEyeGazeShader(m, facialRig.uniforms);
        obj.material = m;
        disposables.push(m);
      }
    });

    // Mount real sculpted 3D Flowing Hair (+ optional 3D Beard) directly onto the animated `head` bone!
    const hairCache = getBakedHeadLocalHairEntries(hairGltf.scene, playerGltf.scene);
    const hairEntry = hairCache.get(chosenHairKey) ?? hairCache.get('Hair_SimpleParted');

    if (headBone && hairEntry) {
      const hMat = new THREE.MeshPhysicalMaterial({
        color: hairColor,
        normalMap: hairEntry.normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.52,
        metalness: 0.04,
        sheen: 0.68,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color('#ffffff'),
        side: THREE.DoubleSide,
      });
      patchGlbHairShader(hMat, motionUniforms);
      disposables.push(hMat);

      const hairMesh = new THREE.Mesh(hairEntry.geometry, hMat);
      hairMesh.castShadow = true;
      hairMesh.frustumCulled = false;
      (headBone as THREE.Bone).add(hairMesh);

      // Authentic athletic beard on ~33% of players (others get crisp 5-o'clock jawline stubble or clean shaven!)
      const beardEntry = hairCache.get('Hair_Beard');
      if (beardEntry && hasBeard3D) {
        const bMat = new THREE.MeshStandardMaterial({
          color: hairColor,
          normalMap: beardEntry.normalMap,
          roughness: 0.85,
          side: THREE.DoubleSide,
        });
        disposables.push(bMat);
        const beardMesh = new THREE.Mesh(beardEntry.geometry, bMat);
        beardMesh.frustumCulled = false;
        (headBone as THREE.Bone).add(beardMesh);
      }
    }

    // Mount subtle Cold-Weather / Night Exhaled Breath Vapor Sprite right in front of mouth on `head` bone!
    let breathSprite: THREE.Sprite | null = null;
    if (headBone) {
      cloned.updateMatrixWorld(true);
      const invHead = new THREE.Matrix4().copy((headBone as THREE.Bone).matrixWorld).invert();
      const bMat = new THREE.SpriteMaterial({
        map: shadowTex,
        color: '#e2f1ff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      disposables.push(bMat);
      breathSprite = new THREE.Sprite(bMat);
      breathSprite.position.set(0, 1.73, 0.22).applyMatrix4(invHead);
      breathSprite.scale.set(0.16, 0.12, 1);
      breathSprite.visible = false;
      (headBone as THREE.Bone).add(breathSprite);
    }

    // Mount crisp Curved Torso-Hugging Raised Back Number + Front Chest Embroidered Crest on `spine_03`!
    let backNumberMesh: THREE.Mesh | null = null;
    let swungShirtMesh: THREE.Mesh | null = null;
    if (spine3Bone) {
      if (!isReferee) {
        const numMat = new THREE.MeshPhysicalMaterial({
          map: numTex,
          transparent: true,
          alphaTest: 0.08,
          depthWrite: false,
          roughness: 0.34,
          metalness: 0.08,
          clearcoat: 0.42,
          clearcoatRoughness: 0.26,
          polygonOffset: true,
          polygonOffsetFactor: -4,
          polygonOffsetUnits: -4,
        });
        disposables.push(numMat);
        backNumberMesh = new THREE.Mesh(getCurvedTorsoPatchGeometry(0.24, 0.24, 0.022), numMat);
        backNumberMesh.position.set(0, 0.132, -0.144);
        backNumberMesh.rotation.set(-0.15, Math.PI, 0);
        (spine3Bone as THREE.Bone).add(backNumberMesh);
      }

      const chestMat = new THREE.MeshPhysicalMaterial({
        map: frontChestTex,
        transparent: true,
        alphaTest: 0.08,
        depthWrite: false,
        roughness: 0.32,
        metalness: 0.1,
        clearcoat: 0.48,
        clearcoatRoughness: 0.22,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      disposables.push(chestMat);
      const frontChestMesh = new THREE.Mesh(getCurvedTorsoPatchGeometry(0.26, 0.26, 0.026), chestMat);
      frontChestMesh.position.set(0, 0.156, 0.178);
      frontChestMesh.rotation.set(-0.14, 0, 0);
      (spine3Bone as THREE.Bone).add(frontChestMesh);
      shirtMeshes.push(frontChestMesh);

      const swMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.65 });
      disposables.push(swMat);
      swungShirtMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.06), swMat);
      swungShirtMesh.position.set(0.34, 0.78, 0.08);
      swungShirtMesh.visible = false;
      (spine3Bone as THREE.Bone).add(swungShirtMesh);
    }

    // Mount Real 3D Metallic FG Cleat Studs beneath Left & Right Boot Soleplates!
    if (footLBone && footRBone) {
      cloned.updateMatrixWorld(true);
      const studMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.22,
        metalness: 0.84,
      });
      disposables.push(studMat);
      attachBootStudsToFootBone(footLBone, true, studMat);
      attachBootStudsToFootBone(footRBone, false, studMat);
    }

    // Mount Pro Matchday Accessories (Shorts Squad Number, Wrist Tape, Ankle Sock Tape, Sliding Undershorts, Headband)!
    attachProAthleteGear(
      cloned,
      number,
      heightCm,
      shortsColor,
      trimColor,
      isReferee,
      isGoalkeeper,
      chosenHairKey,
      disposables
    );

    // Mount 3D Neon-Gold Captain's Armband on `upperarm_l` bone!
    let armbandMesh: THREE.Mesh | null = null;
    if (upperArmL) {
      const abMat = new THREE.MeshStandardMaterial({
        color: '#facc15',
        emissive: '#eab308',
        emissiveIntensity: 0.5,
        roughness: 0.35,
      });
      disposables.push(abMat);
      armbandMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.062, 0.055, 16), abMat);
      armbandMesh.position.set(0, 0.14, 0);
      armbandMesh.visible = false;
      (upperArmL as THREE.Bone).add(armbandMesh);
    }

    // Mount Padded White Latex Goalkeeper Gloves + Sculpted Wrist Strap on `hand_l` and `hand_r`!
    if (isGoalkeeper) {
      const gkMat = new THREE.MeshPhysicalMaterial({
        color: '#f8fafc',
        roughness: 0.32,
        clearcoat: 0.32,
        clearcoatRoughness: 0.22,
      });
      const strapMat = new THREE.MeshStandardMaterial({
        color: '#111827',
        roughness: 0.55,
      });
      disposables.push(gkMat, strapMat);
      for (const hName of ['hand_l', 'hand_r']) {
        const hb = cloned.getObjectByName(hName);
        if (hb) {
          const palm = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), gkMat);
          palm.scale.set(0.88, 1.45, 0.65);
          palm.position.set(0, 0.075, 0);
          hb.add(palm);
          const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.034, 12), strapMat);
          strap.position.set(0, 0.015, 0);
          hb.add(strap);
        }
      }
    }

    // Mount 3D Referee Card Mesh onto `hand_r` when isReferee!
    let refCardMesh: THREE.Mesh | null = null;
    if (isReferee) {
      const hr = cloned.getObjectByName('hand_r');
      if (hr) {
        const cMat = new THREE.MeshStandardMaterial({
          color: '#facc15',
          emissive: '#eab308',
          emissiveIntensity: 0.45,
          roughness: 0.3,
        });
        disposables.push(cMat);
        refCardMesh = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.125, 0.008), cMat);
        refCardMesh.position.set(0, 0.11, 0.02);
        refCardMesh.visible = false;
        hr.add(refCardMesh);
      }
    }

    // Track ONLY per-instance cloned SkinnedMesh BufferGeometries (never cached hair/stud/decal geos!)
    const seenGeo = new Set<THREE.BufferGeometry>();
    cloned.traverse((o) => {
      if (
        o instanceof THREE.SkinnedMesh &&
        o.geometry &&
        !masterGeos.has(o.geometry) &&
        !seenGeo.has(o.geometry)
      ) {
        seenGeo.add(o.geometry);
        disposableGeos.push(o.geometry);
      }
    });
    if (armbandMesh) disposableGeos.push(armbandMesh.geometry);
    if (refCardMesh) disposableGeos.push(refCardMesh.geometry);

    return {
      scene: cloned,
      rig,
      facialRig,
      footLBone,
      footRBone,
      breathSprite,
      shirtMeshes,
      shirtMat,
      shortsMat,
      socksMat,
      armbandMesh,
      swungShirtMesh,
      backNumberMesh,
      refCardMesh,
      motionUniforms,
      disposables,
      disposableGeos,
    };
  }, [
    playerGltf,
    hairGltf,
    jerseyColor,
    trimColor,
    kit.pattern,
    shortsColor,
    socksColor,
    skinTone,
    hairColor,
    bootColor,
    number,
    playerName,
    heightCm,
    physique,
    isReferee,
    isGoalkeeper,
  ]);

  useEffect(() => {
    return () => {
      inst.disposables.forEach((m) => m.dispose());
      inst.disposableGeos.forEach((g) => g.dispose());
    };
  }, [inst]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const s = stateRef.current;
    const root = rootRef.current;
    if (!root) return;

    root.visible = !s.sentOff;
    if (s.sentOff) return;

    root.position.set(s.x, s.y, s.z);
    root.rotation.y = s.rotY;

    // Compute live turn angular velocity first so HyperMotion turn banking & hair/cloth inertia stay synced!
    let dRot = s.rotY - prevRotYRef.current;
    while (dRot > Math.PI) dRot -= Math.PI * 2;
    while (dRot < -Math.PI) dRot += Math.PI * 2;
    prevRotYRef.current = s.rotY;
    const turnVel = THREE.MathUtils.clamp(dRot / Math.max(0.008, dt), -6, 6);

    // Compute exact ground displacement & directional velocity vector (eliminates ice-skating foot slip!)
    const prevX = prevPosXRef.current ?? s.x;
    const prevZ = prevPosZRef.current ?? s.z;
    const stepDx = s.x - prevX;
    const stepDz = s.z - prevZ;
    prevPosXRef.current = s.x;
    prevPosZRef.current = s.z;
    // Ignore sudden teleport resets (kickoff / set-piece warp > 2.5m in 1 frame)
    const rawMoveDist = Math.hypot(stepDx, stepDz);
    const moveDist = rawMoveDist < 2.5 ? rawMoveDist : 0;
    const invDt = 1 / Math.max(0.008, dt);
    const fwdX = Math.sin(s.rotY);
    const fwdZ = Math.cos(s.rotY);
    const leftX = Math.cos(s.rotY);
    const leftZ = -Math.sin(s.rotY);
    const forwardSpeed = rawMoveDist < 2.5 ? (stepDx * fwdX + stepDz * fwdZ) * invDt : s.speed;
    const lateralSpeed = rawMoveDist < 2.5 ? (stepDx * leftX + stepDz * leftZ) * invDt : 0;

    // 1. Update live facial expressions (roar/strain/agony), natural blinks & 3D ocular ball gaze tracking!
    const { headGazeYaw, headGazePitch } = updateFacialRig(
      inst.facialRig,
      s.anim,
      s.x,
      s.y,
      s.z,
      s.rotY,
      s.stamina ?? 100,
      dt
    );

    // 2. Evaluate World-Space 61-Bone Anatomical Skeletal Motion Solver + Anti-Slide + 2-Bone IK!
    const bodyPose = updateAnatomicalRig(inst.rig, s.anim, s.speed, clock.elapsedTime, dt, {
      turnVel,
      isGoalkeeper,
      callingForBall: s.callingForBall,
      stamina: s.stamina,
      headGazeYaw,
      headGazePitch,
      moveDist,
      forwardSpeed,
      lateralSpeed,
      playerX: s.x,
      playerY: s.y,
      playerZ: s.z,
      playerRotY: s.rotY,
      scaleY,
      preferredFoot,
    });
    if (bodyRef.current) {
      bodyRef.current.position.set(bodyPose.bodyX, bodyPose.bodyY, bodyPose.bodyZ);
      bodyRef.current.rotation.set(bodyPose.tiltX, bodyPose.tiltY, bodyPose.tiltZ);
    }

    // Dynamic Dual-Layer Ground Contact AO Shadow (responds to jump height, slide elongation & individual boots!)
    if (bodyShadowRef.current) {
      const airH = Math.max(0, bodyPose.bodyY + s.y);
      const isProne =
        s.anim === 'slide' ||
        s.anim === 'dive' ||
        s.anim === 'dive-left' ||
        s.anim === 'dive-right' ||
        s.anim === 'wall-draught' ||
        s.anim === 'celeb-slide' ||
        s.anim === 'celeb-fail' ||
        s.anim === 'celeb-fail-slip';
      const isLateralDive = s.anim === 'dive' || s.anim === 'dive-left' || s.anim === 'dive-right' || s.anim === 'wall-draught';
      const sx = (isLateralDive ? 1.85 : 1.05) + airH * 0.45;
      const sy = (isProne && !isLateralDive ? 1.82 : 1.08) + airH * 0.45;
      bodyShadowRef.current.scale.set(sx, sy, 1);
      bodyShadowRef.current.position.set(0, 0.032 - s.y, isProne && !isLateralDive ? 0.18 : 0);
      const shMat = bodyShadowRef.current.material as THREE.MeshBasicMaterial;
      shMat.opacity = THREE.MathUtils.clamp(0.88 - airH * 0.48, 0.22, 0.92);
    }
    // Per-foot crisp boot contact AO ovals projected directly onto pitch turf!
    const fTmp = footWorldTmpRef.current;
    const cosR = Math.cos(s.rotY);
    const sinR = Math.sin(s.rotY);
    if (footShadowLRef.current && inst.footLBone) {
      inst.footLBone.getWorldPosition(fTmp);
      const dx = fTmp.x - s.x;
      const dz = fTmp.z - s.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const footAir = Math.max(0, fTmp.y - 0.06);
      footShadowLRef.current.position.set(lx, 0.034 - s.y, lz + 0.06);
      const fMat = footShadowLRef.current.material as THREE.MeshBasicMaterial;
      fMat.opacity = THREE.MathUtils.clamp(0.76 - footAir * 1.65, 0.0, 0.78);
    }
    if (footShadowRRef.current && inst.footRBone) {
      inst.footRBone.getWorldPosition(fTmp);
      const dx = fTmp.x - s.x;
      const dz = fTmp.z - s.z;
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      const footAir = Math.max(0, fTmp.y - 0.06);
      footShadowRRef.current.position.set(lx, 0.034 - s.y, lz + 0.06);
      const fMat = footShadowRRef.current.material as THREE.MeshBasicMaterial;
      fMat.opacity = THREE.MathUtils.clamp(0.76 - footAir * 1.65, 0.0, 0.78);
    }

    if (inst.refCardMesh) {
      const showCard = s.anim === 'card';
      inst.refCardMesh.visible = showCard;
      if (showCard) {
        const cMat = inst.refCardMesh.material as THREE.MeshStandardMaterial;
        if (s.refCardColor === 'red') {
          cMat.color.set('#ef4444');
          cMat.emissive.set('#dc2626');
          cMat.emissiveIntensity = 0.65;
        } else {
          cMat.color.set('#facc15');
          cMat.emissive.set('#eab308');
          cMat.emissiveIntensity = 0.5;
        }
      }
    }

    // 2. Feed live motion uniforms to GLSL Flowing Hair & Outward Cloth-Flutter Shaders!
    const curBodyY = bodyPose.bodyY + s.y;
    const bounceVel = THREE.MathUtils.clamp((curBodyY - prevBodyYRef.current) / Math.max(0.01, dt), -4, 4);
    prevBodyYRef.current = curBodyY;

    inst.motionUniforms.uTime.value = clock.elapsedTime;
    inst.motionUniforms.uSpeed.value = THREE.MathUtils.lerp(
      inst.motionUniforms.uSpeed.value,
      s.speed,
      Math.min(1, dt * 10)
    );
    inst.motionUniforms.uBounce.value = THREE.MathUtils.lerp(
      inst.motionUniforms.uBounce.value,
      -bounceVel * 0.38,
      Math.min(1, dt * 12)
    );
    inst.motionUniforms.uTurnInertia.value = THREE.MathUtils.lerp(
      inst.motionUniforms.uTurnInertia.value,
      -turnVel * 0.3,
      Math.min(1, dt * 10)
    );
    inst.motionUniforms.uStridePhase.value = inst.rig.stridePhase;
    inst.motionUniforms.uTorsoTwist.value = THREE.MathUtils.lerp(
      inst.motionUniforms.uTorsoTwist.value,
      Math.sin(inst.rig.stridePhase) * Math.min(1, s.speed / 6.5) + turnVel * 0.14,
      Math.min(1, dt * 10)
    );
    const cfg = useGameStore.getState().matchConfig;
    const weatherNow = cfg.weather ?? 'clear';
    const sweatTarget = THREE.MathUtils.clamp(
      (100 - (s.stamina ?? 100)) / 95 + (weatherNow === 'rain' ? 0.65 : weatherNow === 'humid' ? 0.28 : 0),
      0,
      1
    );
    inst.motionUniforms.uWetness.value = THREE.MathUtils.lerp(
      inst.motionUniforms.uWetness.value,
      sweatTarget,
      Math.min(1, dt * 2.5)
    );
    const flexTarget =
      s.anim === 'kick' ||
      s.anim === 'slide' ||
      s.anim === 'tackle' ||
      s.anim === 'shield' ||
      s.anim === 'header' ||
      s.anim === 'overhead' ||
      s.anim === 'celeb-siu' ||
      s.anim === 'gk-roar'
        ? 1.0
        : s.anim === 'sprint'
        ? 0.72
        : s.anim === 'dribble'
        ? 0.45
        : 0.1;
    inst.motionUniforms.uMuscleFlex.value = THREE.MathUtils.lerp(
      inst.motionUniforms.uMuscleFlex.value,
      flexTarget,
      Math.min(1, dt * 8)
    );
    inst.motionUniforms.uWind.value = weatherNow === 'rain' ? 0.85 : weatherNow === 'snow' ? 0.65 : 0.18;

    // 3. Shirt-Off Celebration, Localized Turf/Mud Splatter Stains, Cold Breath Vapor, Armband & HUD
    const isShirtOff = s.anim === 'celeb-shirt-off';
    const dirt = Math.max(0, Math.min(1, s.dirtLevel ?? 0));
    inst.motionUniforms.uDirt.value = dirt;
    if (isShirtOff !== prevShirtOffRef.current) {
      prevShirtOffRef.current = isShirtOff;
      inst.shirtMeshes.forEach((m) => {
        m.visible = !isShirtOff;
      });
      if (inst.backNumberMesh) inst.backNumberMesh.visible = !isShirtOff;
    }
    if (inst.shirtMat) inst.shirtMat.color.copy(whiteCol).lerp(mudColor, dirt * 0.08);
    if (inst.shortsMat) inst.shortsMat.color.copy(whiteCol).lerp(mudColor, dirt * 0.12);
    if (inst.socksMat) inst.socksMat.color.copy(baseSocksCol).lerp(mudColor, dirt * 0.14);

    // Cold-weather / crisp night match exhaled breath mist puff
    if (inst.breathSprite) {
      const isColdEnv = weatherNow === 'snow' || cfg.timeOfDay === 'night';
      const showBreath = isColdEnv && ((s.stamina ?? 100) < 78 || s.anim === 'tired' || s.anim === 'idle');
      if (showBreath) {
        const cycle = (clock.elapsedTime * 0.55 + number * 0.37) % 1;
        const puff = cycle < 0.42 ? Math.sin((cycle / 0.42) * Math.PI) : 0;
        inst.breathSprite.visible = puff > 0.04;
        if (puff > 0.04) {
          const bMat = inst.breathSprite.material as THREE.SpriteMaterial;
          bMat.opacity = puff * (weatherNow === 'snow' ? 0.34 : 0.19);
          const sc = 0.12 + cycle * 0.32;
          inst.breathSprite.scale.set(sc, sc * 0.78, 1);
        }
      } else {
        inst.breathSprite.visible = false;
      }
    }
    if (inst.armbandMesh) inst.armbandMesh.visible = Boolean(s.hasArmband && !isReferee);
    if (inst.swungShirtMesh) {
      inst.swungShirtMesh.visible = isShirtOff;
      if (isShirtOff) {
        inst.swungShirtMesh.rotation.z += dt * 16;
        inst.swungShirtMesh.rotation.y += dt * 11;
      }
    }

    if (indicatorRef.current) {
      indicatorRef.current.visible = s.isControlled;
      if (s.isControlled) {
        indicatorRef.current.position.y = 2.26 * scaleY + Math.sin(clock.elapsedTime * 5) * 0.06;
        indicatorRef.current.rotation.y = -s.rotY; // Always face main broadcast camera!
        if (overheadStamRef.current) {
          const stFrac = THREE.MathUtils.clamp((s.stamina ?? 100) / 100, 0.04, 1);
          overheadStamRef.current.scale.x = stFrac;
          overheadStamRef.current.position.x = -0.33 * (1 - stFrac);
          const sMat = overheadStamRef.current.material as THREE.MeshBasicMaterial;
          if (stFrac > 0.5) sMat.color.set('#00e5a0');
          else if (stFrac > 0.25) sMat.color.set('#facc15');
          else sMat.color.set('#ef4444');
        }
      }
    }
    if (ringRef.current) {
      ringRef.current.visible = s.isControlled || s.isActiveCarrier;
      const mat = ringRef.current.material as THREE.MeshBasicMaterial;
      mat.color.set(isReferee ? '#facc15' : s.isControlled ? '#00e5a0' : '#f43f5e');
    }

    if (powerBarGroupRef.current && powerBarFillRef.current) {
      const showGauge = s.isControlled && s.powerCharge > 0.02;
      powerBarGroupRef.current.visible = showGauge;
      if (showGauge) {
        const clamped = Math.max(0.06, Math.min(1, s.powerCharge));
        powerBarFillRef.current.scale.x = clamped;
        powerBarFillRef.current.position.x = -0.62 * (1 - clamped);
        const fillMat = powerBarFillRef.current.material as THREE.MeshBasicMaterial;
        if (s.powerAction === 'power-shot') fillMat.color.set('#ef4444');
        else if (s.powerAction === 'acrobatic-kick') fillMat.color.set('#f59e0b');
        else if (s.powerAction === 'finesse') fillMat.color.set('#38bdf8');
        else if (s.powerAction === 'chip-shot') fillMat.color.set('#c084fc');
        else if (s.powerAction === 'low-driven') fillMat.color.set('#22d3ee');
        else if (clamped > 0.82) fillMat.color.set('#ef4444');
        else if (clamped > 0.52) fillMat.color.set('#facc15');
        else fillMat.color.set('#22c55e');
      }
    }
  });

  return (
    <group ref={rootRef}>
      {/* Dynamic Dual-Layer Ground Contact AO Shadow (Torso + Left/Right Grounded Boot Contact Ovals!) */}
      <mesh ref={bodyShadowRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.032, 0]}>
        <planeGeometry args={[0.96, 0.96]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.88} depthWrite={false} polygonOffset polygonOffsetFactor={-4} />
      </mesh>
      <mesh ref={footShadowLRef} rotation={[-Math.PI / 2, 0, 0]} position={[0.14, 0.034, 0.04]}>
        <planeGeometry args={[0.31, 0.4]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.72} depthWrite={false} polygonOffset polygonOffsetFactor={-5} />
      </mesh>
      <mesh ref={footShadowRRef} rotation={[-Math.PI / 2, 0, 0]} position={[-0.14, 0.034, 0.04]}>
        <planeGeometry args={[0.31, 0.4]} />
        <meshBasicMaterial map={shadowTex} transparent opacity={0.72} depthWrite={false} polygonOffset polygonOffsetFactor={-5} />
      </mesh>

      {/* Active Selection Ring */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.048, 0]} visible={false}>
        <ringGeometry args={[0.44, 0.56, 32]} />
        <meshBasicMaterial color="#00e5a0" transparent opacity={0.86} depthWrite={false} />
      </mesh>

      {/* Diegetic Foot Power Gauge Bar */}
      <group ref={powerBarGroupRef} position={[0, 0.065, 0.98]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <mesh>
          <planeGeometry args={[1.36, 0.24]} />
          <meshBasicMaterial color="#090e1a" transparent opacity={0.85} />
        </mesh>
        <mesh ref={powerBarFillRef} position={[0, 0, 0.01]}>
          <planeGeometry args={[1.24, 0.15]} />
          <meshBasicMaterial color="#22c55e" />
        </mesh>
      </group>

      {/* Overhead Cursor Triangle + Diegetic Floating Stamina Bar */}
      <group ref={indicatorRef} position={[0, 2.48 * scaleY, 0]} visible={false}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.21, 0.34, 4]} />
          <meshStandardMaterial
            color={isReferee ? '#facc15' : '#00e5a0'}
            emissive={isReferee ? '#eab308' : '#00e5a0'}
            emissiveIntensity={1.2}
          />
        </mesh>
        {/* Crisp EA FC Overhead Stamina Pill Background + Dynamic Fill */}
        <mesh position={[0, 0.34, 0]}>
          <planeGeometry args={[0.72, 0.095]} />
          <meshBasicMaterial color="#090e1a" transparent opacity={0.85} side={THREE.DoubleSide} />
        </mesh>
        <mesh ref={overheadStamRef} position={[0, 0.34, 0.008]}>
          <planeGeometry args={[0.66, 0.055]} />
          <meshBasicMaterial color="#00e5a0" side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Real 61-Bone Rigged Sculpted Human Athlete GLB + Physique Proportions + Flowing 3D Hair + Cloth Physics */}
      <group ref={bodyRef} scale={[physique.scaleX * widthScaleFactor, scaleY, physique.scaleZ * widthScaleFactor]}>
        <primitive object={inst.scene} />
      </group>
    </group>
  );
};
