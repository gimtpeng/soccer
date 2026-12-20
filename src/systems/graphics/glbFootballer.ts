import * as THREE from 'three';

/**
 * GLB Skeletal Footballer Asset Engine
 * Powers real 53-bone MakeHuman anatomical footballers (`wbfg_player_hi.glb`)
 * combined with real sculpted 3D hair meshes (`clutch_hair.glb`),
 * real cloth-flutter & flowing-hair GLSL vertex shaders, and dynamic club kit PBR materials!
 */

export const PLAYER_GLB_URL = '/assets/models/wbfg_player_hi.glb';
export const HAIR_GLB_URL = '/assets/models/clutch_hair.glb';

export interface GlbMotionUniforms {
  uTime: { value: number };
  uSpeed: { value: number };
  uBounce: { value: number };
  uTurnInertia: { value: number };
  uStridePhase: { value: number };
  uTorsoTwist: { value: number };
  uWetness: { value: number };
  uDirt: { value: number };
  uMuscleFlex: { value: number };
  uWind: { value: number };
}

export function createGlbMotionUniforms(): GlbMotionUniforms {
  return {
    uTime: { value: 0 },
    uSpeed: { value: 0 },
    uBounce: { value: 0 },
    uTurnInertia: { value: 0 },
    uStridePhase: { value: 0 },
    uTorsoTwist: { value: 0 },
    uWetness: { value: 0 },
    uDirt: { value: 0 },
    uMuscleFlex: { value: 0 },
    uWind: { value: 0 },
  };
}

/**
 * Injects real-time cloth ripple, diagonal dynamic tension wrinkles, slipstream flutter,
 * wet-fabric darkening & outward thigh/pelvis anti-clipping clearance into GLB kit_shirt / kit_shorts!
 */
export function patchGlbClothShader(
  mat: THREE.MeshPhysicalMaterial,
  uniforms: GlbMotionUniforms,
  kind: 'shirt' | 'shorts'
): void {
  mat.customProgramCacheKey = () => `glb-football-cloth-${kind}-v4`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSpeed = uniforms.uSpeed;
    shader.uniforms.uBounce = uniforms.uBounce;
    shader.uniforms.uTurnInertia = uniforms.uTurnInertia;
    shader.uniforms.uStridePhase = uniforms.uStridePhase;
    shader.uniforms.uTorsoTwist = uniforms.uTorsoTwist;
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uDirt = uniforms.uDirt;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vClothWrinkle;
        varying float vClothHeight;
        varying vec3 vClothBindPos;
        varying vec3 vClothWorldN;
        uniform float uTime;
        uniform float uSpeed;
        uniform float uBounce;
        uniform float uTurnInertia;
        uniform float uStridePhase;
        uniform float uTorsoTwist;`
      )
      .replace(
        '#include <begin_vertex>',
        kind === 'shirt'
          ? `#include <begin_vertex>
            vClothHeight = position.y;
            vClothBindPos = position;
            // Strictly OUTWARD cloth ripple, slipstream billow & diagonal torso tension wrinkles (zero skin clipping!)
            float hemMask = smoothstep(1.36, 0.95, position.y);
            float spdF = clamp(uSpeed / 8.5, 0.0, 1.35);
            float w1 = sin(uTime * (8.2 + spdF * 8.4) + position.y * 19.0 + position.x * 15.0) * 0.5 + 0.5;
            float w2 = cos(uTime * (10.8 + spdF * 7.2) - position.z * 15.0) * 0.5 + 0.5;
            float diagCoord = position.y * 28.0 + position.x * 22.0 * (uTorsoTwist >= 0.0 ? 1.0 : -1.0);
            float stressFold = sin(diagCoord + uStridePhase * 1.5) * (0.28 + abs(uTorsoTwist) * 0.95 + spdF * 0.35);
            vClothWrinkle = stressFold * smoothstep(1.50, 1.02, position.y);
            float outward = (0.0045 + (0.0032 + spdF * 0.013) * (w1 * 0.62 + w2 * 0.38)) * hemMask;
            transformed += objectNormal * (outward + max(0.0, vClothWrinkle) * 0.0022);
            transformed.z -= spdF * 0.019 * hemMask * (0.55 + 0.45 * w1);
            transformed.x += uTurnInertia * 0.012 * hemMask;
            transformed.y += uBounce * 0.005 * hemMask;`
          : `#include <begin_vertex>
            vClothHeight = position.y;
            vClothBindPos = position;
            // Strictly OUTWARD shorts cuff flutter + pelvic/quad anti-clipping clearance during explosive strides!
            float cuffMask = smoothstep(0.86, 0.59, position.y);
            float hipGuard = exp(-pow((position.y - 0.78) / 0.11, 2.0));
            float spdS = clamp(uSpeed / 8.5, 0.0, 1.35);
            float legSign = position.x >= 0.0 ? 1.0 : -1.0;
            float ws = sin(uTime * (8.8 + spdS * 7.8) + position.y * 21.0 + position.x * 15.0) * 0.5 + 0.5;
            float strideFold = sin(position.y * 32.0 + legSign * uStridePhase) * (0.3 + spdS * 0.55);
            vClothWrinkle = strideFold * cuffMask;
            float antiClip = (0.0045 + spdS * 0.004) * hipGuard;
            transformed += objectNormal * (antiClip + (0.0042 + (0.0025 + spdS * 0.010) * ws) * cuffMask);
            transformed.z -= spdS * 0.014 * cuffMask;
            transformed.x += uTurnInertia * 0.008 * cuffMask;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vClothWorldN = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vClothWrinkle;
        varying float vClothHeight;
        varying vec3 vClothBindPos;
        varying vec3 vClothWorldN;
        uniform float uWetness;
        uniform float uDirt;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Subtle fabric tension-fold micro-shading + authentic athletic sternum/mid-back sweat pooling!
        float foldShade = 1.0 + clamp(vClothWrinkle, -1.0, 1.0) * 0.075;
        float coreSweatZone = exp(-pow(vClothBindPos.x / 0.135, 2.0)) * exp(-pow((vClothHeight - 1.24) / 0.18, 2.0));
        float sweatPool = clamp(uWetness * (0.45 + 0.85 * coreSweatZone), 0.0, 1.0);
        float wetDarken = mix(1.0, 0.75, sweatPool * smoothstep(0.58, 1.38, vClothHeight));
        diffuseColor.rgb *= foldShade * wetDarken;
        // Localized grass-stain & wet turf mud splatter (strongest along lower flanks, knees & slide hip!)
        if (uDirt > 0.01) {
          float nA = sin(vClothBindPos.x * 34.0 + vClothBindPos.y * 27.0) * cos(vClothBindPos.z * 31.0 - vClothBindPos.y * 19.0);
          float nB = sin(vClothBindPos.x * 63.0 - vClothBindPos.z * 52.0 + vClothBindPos.y * 41.0);
          float blotch = smoothstep(0.08, 0.65, nA * 0.65 + nB * 0.35 + 0.32);
          float heightWeight = smoothstep(1.36, 0.66, vClothHeight) * (0.55 + 0.45 * smoothstep(0.06, 0.19, abs(vClothBindPos.x)));
          float stainAmt = clamp(uDirt * heightWeight * blotch * 0.78, 0.0, 0.68);
          vec3 stainCol = mix(vec3(0.32, 0.24, 0.14), vec3(0.18, 0.36, 0.14), smoothstep(-0.2, 0.5, nB));
          diffuseColor.rgb = mix(diffuseColor.rgb, stainCol, stainAmt);
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `{
          vec3 cView = normalize(vViewPosition);
          float cRim = pow(1.0 - max(dot(normalize(normal), cView), 0.0), 2.7);
          vec3 cWN = normalize(vClothWorldN);
          float cGrassBounce = clamp(-cWN.y * 0.7 + 0.2, 0.0, 1.0) * smoothstep(1.55, 0.55, vClothHeight);
          gl_FragColor.rgb += vec3(0.08, 0.26, 0.10) * diffuseColor.rgb * cGrassBounce * 0.28;
          gl_FragColor.rgb += vec3(0.82, 0.90, 1.0) * cRim * (0.14 + clamp(uWetness, 0.0, 1.0) * 0.09);
        }
        #include <dithering_fragment>`
      );
  };
}

/**
 * Injects real-time flowing hair-strand sway + Frostbite-style anisotropic strand sheen & root-to-tip AO
 * into sculpted 3D hair meshes (`clutch_hair.glb`)!
 * Uses custom vertex attributes `aFlex` (0 at scalp crown -> 1 at hair ends/locks) and `aPhase`.
 */
export function patchGlbHairShader(
  mat: THREE.MeshPhysicalMaterial,
  uniforms: GlbMotionUniforms
): void {
  mat.customProgramCacheKey = () => 'glb-flowing-hair-v5';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSpeed = uniforms.uSpeed;
    shader.uniforms.uBounce = uniforms.uBounce;
    shader.uniforms.uTurnInertia = uniforms.uTurnInertia;
    shader.uniforms.uWind = uniforms.uWind;
    shader.uniforms.uWetness = uniforms.uWetness;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aFlex;
        attribute float aPhase;
        varying float vHairFlex;
        varying float vHairPhase;
        uniform float uTime;
        uniform float uSpeed;
        uniform float uBounce;
        uniform float uTurnInertia;
        uniform float uWind;
        uniform float uWetness;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vHairFlex = aFlex;
        vHairPhase = aPhase;
        float f2 = aFlex * aFlex;
        float hSpd = clamp(uSpeed / 8.5, 0.0, 1.35);
        float windAmt = clamp(uWind, 0.0, 1.0);
        // Rain/sweat dampens loose fluff slightly so wet strands look heavier & sleeker!
        float wetDamp = mix(1.0, 0.72, clamp(uWetness, 0.0, 1.0));
        float swayA = sin(uTime * (4.4 + hSpd * 7.8 + windAmt * 3.5) + aPhase * 6.2831);
        float swayB = cos(uTime * (5.8 + hSpd * 6.8 + windAmt * 2.8) + aPhase * 4.7 + position.y * 18.0);
        float flutter = sin(uTime * 15.0 + aPhase * 19.0) * (0.0022 * hSpd + 0.0018 * windAmt);
        transformed += objectNormal * (f2 * 0.004 * wetDamp);
        transformed.z -= (0.003 + hSpd * 0.046 + windAmt * 0.014) * f2 * (0.65 + 0.35 * swayA) * wetDamp;
        transformed.x += (swayA * (0.0045 + hSpd * 0.021 + windAmt * 0.011) + uTurnInertia * 0.036 + flutter) * f2 * wetDamp;
        transformed.y += (swayB * (0.0025 + hSpd * 0.013) + uBounce * 0.026 + hSpd * 0.012) * f2 * wetDamp;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vHairFlex;
        varying float vHairPhase;
        uniform float uWetness;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Root-to-tip scalp ambient occlusion + multi-strand layering + rain/sweat wet-hair darkening!
        float rootAo = mix(0.72, 1.09, clamp(vHairFlex, 0.0, 1.0));
        float strandTone = 0.92 + 0.16 * sin(vHairPhase * 78.0);
        float wetHairDark = mix(1.0, 0.76, clamp(uWetness, 0.0, 1.0));
        diffuseColor.rgb *= rootAo * strandTone * wetHairDark;`
      )
      .replace(
        '#include <dithering_fragment>',
        `// Kajiya-Kay inspired dual-band anisotropic hair specular sheen (amplified on wet hair!)
        vec3 hViewDir = normalize(vViewPosition);
        float rimBand = pow(1.0 - max(dot(normal, hViewDir), 0.0), 2.4);
        float crownAngle = pow(max(0.0, 1.0 - abs(normal.y - 0.38) * 2.1), 3.0);
        float strandShimmer = 0.72 + 0.28 * sin(vHairPhase * 120.0);
        float wetSheen = 1.0 + clamp(uWetness, 0.0, 1.0) * 0.65;
        gl_FragColor.rgb += (diffuseColor.rgb * 0.45 + vec3(0.28, 0.26, 0.24))
          * (crownAngle * 0.24 * strandShimmer + rimBand * 0.16)
          * (0.45 + 0.55 * vHairFlex) * wetSheen;
        #include <dithering_fragment>`
      );
  };
}

export interface BakedHairEntry {
  name: string;
  geometry: THREE.BufferGeometry;
  normalMap: THREE.Texture | null;
}

let cachedHairEntries: Map<string, BakedHairEntry> | null = null;

/**
 * Extracts real sculpted 3D hair meshes from `clutch_hair.glb`, computes per-vertex flowing flex weights (`aFlex`),
 * aligns them precisely onto `wbfg_player_hi.glb`'s sculpted skull, and bakes them into `head`-bone local space!
 */
export function getBakedHeadLocalHairEntries(
  hairScene: THREE.Object3D,
  playerBindScene: THREE.Object3D
): Map<string, BakedHairEntry> {
  if (cachedHairEntries) return cachedHairEntries;

  playerBindScene.updateMatrixWorld(true);
  const headBone = playerBindScene.getObjectByName('head');

  // CRITICAL: Compute the EXACT skinning transform `toHeadLocal = ibm_head * body.bindMatrix`
  // so every hair vertex sits in the EXACT same head-bone local space as `player-01-body`'s skull!
  // (Using `headBone.matrixWorld.invert()` alone introduces a ~3.4cm Z + 18° pitch offset!)
  const toHeadLocal = new THREE.Matrix4();
  let foundExactIbm = false;
  playerBindScene.traverse((o) => {
    if (foundExactIbm) return;
    if (o instanceof THREE.SkinnedMesh && o.skeleton) {
      const hIdx = o.skeleton.bones.findIndex((b) => b.name === 'head');
      if (hIdx >= 0 && o.skeleton.boneInverses[hIdx]) {
        toHeadLocal.copy(o.skeleton.boneInverses[hIdx]).multiply(o.bindMatrix);
        foundExactIbm = true;
      }
    }
  });
  if (!foundExactIbm && headBone) {
    toHeadLocal.copy(headBone.matrixWorld).invert();
  }
  const fromHeadLocal = toHeadLocal.clone().invert();

  const map = new Map<string, BakedHairEntry>();
  const targetNames = ['Hair_SimpleParted', 'Hair_Long', 'Hair_Buzzed', 'Hair_Buns', 'Hair_Beard'];

  hairScene.updateMatrixWorld(true);
  hairScene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!targetNames.includes(obj.name)) return;

    const geo = obj.geometry.clone();
    // Strip unused skin attributes so it renders cleanly as a static child of the animated head bone
    geo.deleteAttribute('skinIndex');
    geo.deleteAttribute('skinWeight');

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const flexes = new Float32Array(pos.count);
    const phases = new Float32Array(pos.count);

    // Individual precision fit for EACH hair mesh directly in `player-01-body` mesh space!
    // Skull in `player-01-body` mesh space: crown top Y=1.802, back Z=-0.050, forehead Z=+0.163, temples X=±0.077
    const isBeard = obj.name === 'Hair_Beard';
    const isLong = obj.name === 'Hair_Long';
    const isBuns = obj.name === 'Hair_Buns';
    const isBuzzed = obj.name === 'Hair_Buzzed';

    const alignOffset = isBeard
      ? new THREE.Vector3(0, -0.004, 0.074)
      : isLong
      ? new THREE.Vector3(0, 0.042, 0.072)
      : isBuns
      ? new THREE.Vector3(0, 0.038, 0.068)
      : isBuzzed
      ? new THREE.Vector3(0, 0.01, 0.068)
      : new THREE.Vector3(0, -0.006, 0.068); // Hair_SimpleParted

    const scaleVec = isBeard
      ? new THREE.Vector3(1.02, 1.01, 1.06)
      : isLong
      ? new THREE.Vector3(1.02, 1.02, 1.06)
      : isBuns
      ? new THREE.Vector3(1.02, 1.01, 1.06)
      : isBuzzed
      ? new THREE.Vector3(1.13, 1.06, 1.17)
      : new THREE.Vector3(1.03, 1.01, 1.13); // Hair_SimpleParted

    const pivot = isLong
      ? new THREE.Vector3(0, 1.72, -0.026)
      : isBuzzed
      ? new THREE.Vector3(0, 1.72, -0.013)
      : new THREE.Vector3(0, 1.72, -0.015);

    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // Compute organic root-to-tip hair sway weight BEFORE transforming into head-bone local coordinates!
      if (isBeard) {
        flexes[i] = 0.0; // beard stays 100% locked to jaw
      } else if (isLong) {
        const dropFlex = THREE.MathUtils.smoothstep(1.74 - v.y, 0.0, 0.22);
        const outerFlex = THREE.MathUtils.smoothstep(Math.hypot(v.x, v.z), 0.08, 0.14);
        flexes[i] = Math.min(0.9, dropFlex * 0.8 + outerFlex * 0.35);
      } else if (isBuns) {
        const outerFlex = THREE.MathUtils.smoothstep(Math.hypot(v.x, v.z), 0.085, 0.15);
        flexes[i] = outerFlex * 0.55;
      } else {
        // Scalp base stays 0.0 (glued to skull); only upper tips/fringe gently flutter!
        const topFlex = THREE.MathUtils.smoothstep(v.y, 1.75, 1.84);
        const frontFlex = THREE.MathUtils.smoothstep(v.z, 0.03, 0.085);
        flexes[i] = Math.min(0.65, topFlex * 0.45 + frontFlex * 0.3);
      }
      phases[i] = (Math.atan2(v.x, v.z) + Math.PI) / (Math.PI * 2);

      // Fit cleanly onto `player-01-body` skull in bind mesh space, then bake via exact `ibm_head * bindMatrix`!
      v.sub(pivot);
      v.multiply(scaleVec);
      v.add(pivot);
      v.add(alignOffset);
      v.applyMatrix4(toHeadLocal);
      pos.setXYZ(i, v.x, v.y, v.z);
    }

    geo.setAttribute('aFlex', new THREE.BufferAttribute(flexes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();

    const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const normalMap =
      srcMat && 'normalMap' in srcMat ? ((srcMat as THREE.MeshStandardMaterial).normalMap ?? null) : null;

    map.set(obj.name, { name: obj.name, geometry: geo, normalMap });
  });

  // Synthesize modern pro footballer hairstyles individually in exact `player-01-body` mesh space (skull top Y=1.802)!
  const parted = map.get('Hair_SimpleParted');
  if (parted) {
    const wv = new THREE.Vector3();

    // 1) Hair_HighFade: tight faded temples + crisp modest crown lift
    const hfGeo = parted.geometry.clone();
    const hfPos = hfGeo.attributes.position as THREE.BufferAttribute;
    const hfFlex = hfGeo.attributes.aFlex as THREE.BufferAttribute;
    for (let i = 0; i < hfPos.count; i++) {
      wv.fromBufferAttribute(hfPos, i).applyMatrix4(fromHeadLocal);
      const highCrown = THREE.MathUtils.smoothstep(wv.y, 1.755, 1.83);
      wv.x *= THREE.MathUtils.lerp(0.95, 1.01, highCrown);
      wv.y += highCrown * 0.009;
      wv.applyMatrix4(toHeadLocal);
      hfPos.setXYZ(i, wv.x, wv.y, wv.z);
      hfFlex.setX(i, Math.min(1, hfFlex.getX(i) * 0.72));
    }
    hfPos.needsUpdate = true;
    hfFlex.needsUpdate = true;
    hfGeo.computeVertexNormals();
    map.set('Hair_HighFade', { name: 'Hair_HighFade', geometry: hfGeo, normalMap: parted.normalMap });

    // 2) Hair_SweptBack: sleek swept-back athletic flow seated snugly on the crown
    const sbGeo = parted.geometry.clone();
    const sbPos = sbGeo.attributes.position as THREE.BufferAttribute;
    const sbFlex = sbGeo.attributes.aFlex as THREE.BufferAttribute;
    for (let i = 0; i < sbPos.count; i++) {
      wv.fromBufferAttribute(sbPos, i).applyMatrix4(fromHeadLocal);
      const topMask = THREE.MathUtils.smoothstep(wv.y, 1.745, 1.83);
      wv.z -= topMask * 0.01;
      wv.y += topMask * 0.006;
      wv.applyMatrix4(toHeadLocal);
      sbPos.setXYZ(i, wv.x, wv.y, wv.z);
      sbFlex.setX(i, Math.min(1, sbFlex.getX(i) * 1.15));
    }
    sbPos.needsUpdate = true;
    sbFlex.needsUpdate = true;
    sbGeo.computeVertexNormals();
    map.set('Hair_SweptBack', { name: 'Hair_SweptBack', geometry: sbGeo, normalMap: parted.normalMap });

    // 3) Hair_Undercut: tapered sides + subtle front quiff locked to forehead
    const ucGeo = parted.geometry.clone();
    const ucPos = ucGeo.attributes.position as THREE.BufferAttribute;
    const ucFlex = ucGeo.attributes.aFlex as THREE.BufferAttribute;
    for (let i = 0; i < ucPos.count; i++) {
      wv.fromBufferAttribute(ucPos, i).applyMatrix4(fromHeadLocal);
      const topMask = THREE.MathUtils.smoothstep(wv.y, 1.755, 1.83);
      const frontMask = THREE.MathUtils.smoothstep(wv.z, 0.06, 0.15);
      wv.x *= THREE.MathUtils.lerp(0.94, 1.02, topMask);
      wv.y += topMask * 0.007 + topMask * frontMask * 0.008;
      wv.z += topMask * frontMask * 0.006;
      wv.applyMatrix4(toHeadLocal);
      ucPos.setXYZ(i, wv.x, wv.y, wv.z);
      ucFlex.setX(i, Math.min(1, ucFlex.getX(i) * 0.9));
    }
    ucPos.needsUpdate = true;
    ucFlex.needsUpdate = true;
    ucGeo.computeVertexNormals();
    map.set('Hair_Undercut', { name: 'Hair_Undercut', geometry: ucGeo, normalMap: parted.normalMap });

    // 4) Hair_CurlyTop: textured curly/afro-crop crown seated firmly on scalp
    const ctGeo = parted.geometry.clone();
    const ctPos = ctGeo.attributes.position as THREE.BufferAttribute;
    const ctFlex = ctGeo.attributes.aFlex as THREE.BufferAttribute;
    for (let i = 0; i < ctPos.count; i++) {
      wv.fromBufferAttribute(ctPos, i).applyMatrix4(fromHeadLocal);
      const topMask = THREE.MathUtils.smoothstep(wv.y, 1.745, 1.83);
      const ripple = Math.sin(wv.x * 95 + wv.z * 85) * Math.cos(wv.y * 90);
      wv.x *= 1.0 + topMask * 0.05;
      wv.y += topMask * (0.011 + ripple * 0.0035);
      wv.z += topMask * (ripple * 0.0035);
      wv.applyMatrix4(toHeadLocal);
      ctPos.setXYZ(i, wv.x, wv.y, wv.z);
      ctFlex.setX(i, Math.min(1, ctFlex.getX(i) * 0.85));
    }
    ctPos.needsUpdate = true;
    ctFlex.needsUpdate = true;
    ctGeo.computeVertexNormals();
    map.set('Hair_CurlyTop', { name: 'Hair_CurlyTop', geometry: ctGeo, normalMap: parted.normalMap });
  }

  cachedHairEntries = map;
  return map;
}

// ============================================================================
// CUSTOM PROCEDURAL FOOTBALLER EYE TEXTURE (Replaces weird baked GLB eye photo!)
// ============================================================================
const eyeTexCache = new Map<string, THREE.CanvasTexture>();

export function getProEyeTexture(irisColor = '#3b2414'): THREE.CanvasTexture {
  const cached = eyeTexCache.get(irisColor);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size * 0.5;
  const cy = size * 0.5;

  // 1. Natural soft off-white sclera with subtle outer orbital shading
  const scleraGrad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.52);
  scleraGrad.addColorStop(0, '#fbfaf7');
  scleraGrad.addColorStop(0.72, '#f0ece6');
  scleraGrad.addColorStop(1, '#cfc3b8');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle upper-eyelid shadow band across top of sclera
  const lidGrad = ctx.createLinearGradient(0, 0, 0, size * 0.36);
  lidGrad.addColorStop(0, 'rgba(35, 22, 16, 0.34)');
  lidGrad.addColorStop(1, 'rgba(35, 22, 16, 0)');
  ctx.fillStyle = lidGrad;
  ctx.fillRect(0, 0, size, size * 0.36);

  // 2. Crisp dark limbal ring & rich iris
  const irisR = size * 0.21;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR + 3, 0, Math.PI * 2);
  ctx.fillStyle = '#120d0a';
  ctx.fill();

  const irisGrad = ctx.createRadialGradient(cx, cy, irisR * 0.32, cx, cy, irisR);
  irisGrad.addColorStop(0, '#1c120b');
  irisGrad.addColorStop(0.45, irisColor);
  irisGrad.addColorStop(0.88, irisColor);
  irisGrad.addColorStop(1, '#140e0a');
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Radial organic iris fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,240,215,0.14)' : 'rgba(10,6,4,0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (irisR * 0.42), Math.sin(a) * (irisR * 0.42));
    ctx.lineTo(Math.cos(a) * (irisR * 0.92), Math.sin(a) * (irisR * 0.92));
    ctx.stroke();
  }
  ctx.restore();

  // 3. Deep black pupil
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 0.45, 0, Math.PI * 2);
  ctx.fillStyle = '#07080b';
  ctx.fill();

  // 4. Clean subtle natural corneal catchlight
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.28, cy - irisR * 0.28, irisR * 0.17, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.24, cy + irisR * 0.22, irisR * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  eyeTexCache.set(irisColor, tex);
  return tex;
}

// ============================================================================
// SKULL-EXTRUDED SKINNED 3D FOOTBALLER HAIR (100% LOCKED TO EVERY PLAYER'S SKULL!)
// Extruded directly from `player-01-body` scalp triangles & bound to the EXACT same
// skeleton -> ZERO floating, ZERO bald players, 100% synced at all heights & animations!
// ============================================================================
export type ProHairStyleId =
  | 'crop-fade'
  | 'side-part'
  | 'swept-back'
  | 'quiff-fade'
  | 'curly-top'
  | 'spiky-taper'
  | 'buzz-fade'
  | 'long-flow';

const STAR_HAIR_MAP: Record<string, ProHairStyleId> = {
  '손흥민': 'side-part',
  'Son Heung-min': 'side-part',
  '이강인': 'crop-fade',
  '김민재': 'spiky-taper',
  '황희찬': 'crop-fade',
  'Kylian Mbappé': 'buzz-fade',
  'Erling Haaland': 'long-flow',
  'Luka Modrić': 'long-flow',
  'Antoine Griezmann': 'long-flow',
  'Mohamed Salah': 'curly-top',
  'Bukayo Saka': 'curly-top',
  'Cole Palmer': 'crop-fade',
  'Jude Bellingham': 'quiff-fade',
  'Phil Foden': 'quiff-fade',
  'Cristiano Ronaldo': 'swept-back',
  'Jack Grealish': 'swept-back',
  'Lionel Messi': 'crop-fade',
  'Vinícius Júnior': 'curly-top',
  'Lamine Yamal': 'curly-top',
  'Harry Kane': 'side-part',
  'Kevin De Bruyne': 'side-part',
  'Toni Kroos': 'side-part',
  'Neymar': 'quiff-fade',
  'Robert Lewandowski': 'spiky-taper',
  // ICON Legends Signature Hairstyles
  'Pelé': 'buzz-fade',
  'Ronaldo Nazário': 'buzz-fade',
  'Diego Maradona': 'curly-top',
  'Ronaldinho': 'long-flow',
  'Ruud Gullit': 'long-flow',
  'Paolo Maldini': 'long-flow',
  'Andrea Pirlo': 'long-flow',
  'Johan Cruyff': 'long-flow',
  'David Beckham': 'swept-back',
  'Zinedine Zidane': 'buzz-fade',
  'Thierry Henry': 'buzz-fade',
  'Roberto Carlos': 'buzz-fade',
  '박지성': 'crop-fade',
  '차범근': 'side-part',
  '안정환': 'long-flow',
  '홍명보': 'side-part',
  'Lev Yashin': 'side-part',
  'Gianluigi Buffon': 'swept-back',
};

const ALL_PRO_HAIR_STYLES: ProHairStyleId[] = [
  'crop-fade',
  'side-part',
  'swept-back',
  'quiff-fade',
  'curly-top',
  'spiky-taper',
  'buzz-fade',
  'long-flow',
];

export function resolveProHairStyle(
  playerName: string | undefined,
  number: number,
  heightCm: number,
  isReferee: boolean
): ProHairStyleId {
  if (isReferee) return 'side-part';
  if (playerName && STAR_HAIR_MAP[playerName]) return STAR_HAIR_MAP[playerName];
  const hash = Math.abs(
    (playerName ? playerName.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) : 0) +
      number * 13 +
      Math.round(heightCm) * 5
  );
  return ALL_PRO_HAIR_STYLES[hash % ALL_PRO_HAIR_STYLES.length];
}

let cachedHairStrandNormal: THREE.CanvasTexture | null = null;
function getHairStrandNormalTexture(): THREE.CanvasTexture {
  if (cachedHairStrandNormal) return cachedHairStrandNormal;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const strand = Math.sin(x * 0.65 + Math.sin(y * 0.08) * 3.0) * 0.5 + Math.sin(x * 1.45 + y * 0.04) * 0.3;
      const nx = Math.max(-1, Math.min(1, strand * 0.65));
      const ny = Math.sin(y * 0.25) * 0.15;
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = 245;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedHairStrandNormal = tex;
  return tex;
}

const skullHairGeoCache = new Map<string, THREE.BufferGeometry>();

function buildSkullHairGeometry(
  baseBodyGeo: THREE.BufferGeometry,
  style: ProHairStyleId
): THREE.BufferGeometry {
  const cacheKey = `${baseBodyGeo.uuid}:${style}`;
  const cached = skullHairGeoCache.get(cacheKey);
  if (cached) return cached;

  const posAttr = baseBodyGeo.attributes.position as THREE.BufferAttribute;
  const normAttr = baseBodyGeo.attributes.normal as THREE.BufferAttribute;
  const skinIdxAttr = baseBodyGeo.attributes.skinIndex as THREE.BufferAttribute;
  const skinWgtAttr = baseBodyGeo.attributes.skinWeight as THREE.BufferAttribute;
  const indexAttr = baseBodyGeo.index;
  if (!indexAttr || !skinIdxAttr || !skinWgtAttr) {
    return new THREE.BufferGeometry();
  }

  // 1. Collect all scalp triangles cleanly above eyebrows/forehead, ears, and down to the nape!
  const scalpTriIndices: number[] = [];
  const edgeCounts = new Map<string, { a: number; b: number; count: number }>();

  const isScalpTri = (a: number, b: number, c: number): boolean => {
    const cx = (posAttr.getX(a) + posAttr.getX(b) + posAttr.getX(c)) / 3;
    const cy = (posAttr.getY(a) + posAttr.getY(b) + posAttr.getY(c)) / 3;
    const cz = (posAttr.getZ(a) + posAttr.getZ(b) + posAttr.getZ(c)) / 3;
    if (Math.abs(cx) > 0.115) return false;
    // Strictly keep face/eyes/eyebrows/ears clean:
    // Front forehead hairline starts above eyebrows (Y > 1.714 when Z > 0.10)
    if (cz > 0.1 && cy < 1.714) return false;
    // Temple/ear zone: above ears (Y > 1.668 when Z in 0.03..0.10)
    if (cz > 0.03 && cy < 1.668) return false;
    // Back of head / nape: down to Y = 1.612 (longer for long-flow!)
    const napeMinY = style === 'long-flow' ? 1.59 : 1.615;
    if (cy < napeMinY) return false;
    return true;
  };

  for (let i = 0; i < indexAttr.count; i += 3) {
    const a = indexAttr.getX(i);
    const b = indexAttr.getX(i + 1);
    const c = indexAttr.getX(i + 2);
    if (!isScalpTri(a, b, c)) continue;
    scalpTriIndices.push(a, b, c);

    const edges: [number, number][] = [
      [a, b],
      [b, c],
      [c, a],
    ];
    for (const [u, v] of edges) {
      const k = u < v ? `${u}_${v}` : `${v}_${u}`;
      const existing = edgeCounts.get(k);
      if (existing) existing.count += 1;
      else edgeCounts.set(k, { a: u, b: v, count: 1 });
    }
  }

  // Map used original vertex indices -> compact local index [0..N-1]
  const origToLocal = new Map<number, number>();
  const localToOrig: number[] = [];
  for (const vi of scalpTriIndices) {
    if (!origToLocal.has(vi)) {
      origToLocal.set(vi, localToOrig.length);
      localToOrig.push(vi);
    }
  }

  const N = localToOrig.length;
  // Build 2-layer mesh: [0..N-1] = outer sculpted hair shell, [N..2N-1] = inner root anchor on skull!
  const totalVerts = N * 2;
  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);
  const flexes = new Float32Array(totalVerts);
  const phases = new Float32Array(totalVerts);

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let li = 0; li < N; li++) {
    const oi = localToOrig[li];
    const bx = posAttr.getX(oi);
    const by = posAttr.getY(oi);
    const bz = posAttr.getZ(oi);
    const nx = normAttr ? normAttr.getX(oi) : bx;
    const ny = normAttr ? normAttr.getY(oi) : by - 1.7;
    const nz = normAttr ? normAttr.getZ(oi) : bz - 0.05;
    n.set(nx, ny, nz).normalize();

    const crownMask = THREE.MathUtils.smoothstep(by, 1.71, 1.795);
    const frontMask = THREE.MathUtils.smoothstep(bz, 0.07, 0.155);
    const backMask = THREE.MathUtils.smoothstep(0.05, -0.045, bz);
    const sideMask = THREE.MathUtils.smoothstep(Math.abs(bx), 0.045, 0.088);

    // Style-specific 3D sculptural thickness & shape!
    let thick = 0.014;
    let dx = 0;
    let dy = 0;
    let dz = 0;
    let flex = 0.25 * crownMask;

    if (style === 'buzz-fade') {
      thick = THREE.MathUtils.lerp(0.008, 0.015, crownMask);
      flex = 0.05;
    } else if (style === 'crop-fade') {
      thick = THREE.MathUtils.lerp(0.009, 0.025, crownMask) + frontMask * crownMask * 0.007;
      dz += frontMask * crownMask * 0.009;
      dy += crownMask * 0.006;
      flex = 0.28 * crownMask;
    } else if (style === 'side-part') {
      const partBump = Math.sin((bx + 0.025) * 42) * 0.004 * crownMask;
      const rightFuller = THREE.MathUtils.smoothstep(bx, -0.02, 0.05) * 0.008 * crownMask;
      thick = THREE.MathUtils.lerp(0.011, 0.027, crownMask) + rightFuller + partBump;
      dy += crownMask * 0.008;
      flex = 0.38 * crownMask;
    } else if (style === 'swept-back') {
      thick = THREE.MathUtils.lerp(0.012, 0.03, crownMask);
      dz -= crownMask * 0.015 + backMask * 0.008;
      dy += crownMask * 0.012;
      flex = 0.5 * crownMask;
    } else if (style === 'quiff-fade') {
      thick = THREE.MathUtils.lerp(0.008, 0.028, crownMask) + frontMask * crownMask * 0.016;
      dy += crownMask * (0.01 + frontMask * 0.016);
      dz += frontMask * crownMask * 0.012;
      flex = 0.42 * crownMask;
    } else if (style === 'curly-top') {
      const curl =
        Math.sin(bx * 125 + bz * 110) * Math.cos(by * 115) * 0.0065 +
        Math.cos(bx * 80 - bz * 95) * 0.004;
      thick = THREE.MathUtils.lerp(0.012, 0.036, crownMask) + curl * (0.35 + 0.65 * crownMask);
      dy += crownMask * 0.014;
      flex = 0.45 * crownMask;
    } else if (style === 'spiky-taper') {
      const spike = Math.abs(Math.sin(bx * 90 + bz * 85)) * 0.009 * crownMask;
      thick = THREE.MathUtils.lerp(0.008, 0.026, crownMask) + spike;
      dy += crownMask * (0.012 + spike * 0.7);
      flex = 0.3 * crownMask;
    } else if (style === 'long-flow') {
      const napeDrop = backMask * THREE.MathUtils.smoothstep(1.74, 1.61, by);
      thick = THREE.MathUtils.lerp(0.016, 0.029, crownMask) + sideMask * 0.008 + napeDrop * 0.022;
      dy -= napeDrop * 0.055; // Long locks drape down past the nape!
      dz -= napeDrop * 0.028 + backMask * 0.012;
      flex = Math.min(0.85, crownMask * 0.3 + napeDrop * 0.75);
    }

    // Outer hair vertex (li)
    v.set(bx + n.x * thick + dx, by + n.y * thick + dy, bz + n.z * thick + dz);
    positions[li * 3] = v.x;
    positions[li * 3 + 1] = v.y;
    positions[li * 3 + 2] = v.z;

    // Inner root anchor vertex (N + li) — sits 2mm inside skull so skirt seals seamlessly with ZERO gap!
    const ri = N + li;
    positions[ri * 3] = bx + n.x * 0.001;
    positions[ri * 3 + 1] = by + n.y * 0.001;
    positions[ri * 3 + 2] = bz + n.z * 0.001;

    const uCoord = (Math.atan2(bx, bz - 0.05) + Math.PI) / (Math.PI * 2);
    const vCoord = THREE.MathUtils.clamp((by - 1.58) / 0.25, 0, 1);
    uvs[li * 2] = uCoord;
    uvs[li * 2 + 1] = vCoord;
    uvs[ri * 2] = uCoord;
    uvs[ri * 2 + 1] = vCoord;

    for (let k = 0; k < 4; k++) {
      const si = skinIdxAttr.getComponent(oi, k);
      const sw = skinWgtAttr.getComponent(oi, k);
      skinIndices[li * 4 + k] = si;
      skinWeights[li * 4 + k] = sw;
      skinIndices[ri * 4 + k] = si;
      skinWeights[ri * 4 + k] = sw;
    }

    flexes[li] = flex;
    flexes[ri] = 0.0; // Roots never detach from skull!
    phases[li] = uCoord;
    phases[ri] = uCoord;
  }

  // Build outer shell triangles + closed boundary skirt quads connecting outer hair to skull!
  const outIndices: number[] = [];
  for (let i = 0; i < scalpTriIndices.length; i += 3) {
    outIndices.push(
      origToLocal.get(scalpTriIndices[i])!,
      origToLocal.get(scalpTriIndices[i + 1])!,
      origToLocal.get(scalpTriIndices[i + 2])!
    );
  }
  for (const edge of edgeCounts.values()) {
    if (edge.count === 1) {
      const la = origToLocal.get(edge.a)!;
      const lb = origToLocal.get(edge.b)!;
      const ra = N + la;
      const rb = N + lb;
      outIndices.push(la, ra, rb, la, rb, lb);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeights, 4));
  geo.setAttribute('aFlex', new THREE.BufferAttribute(flexes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setIndex(outIndices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  skullHairGeoCache.set(cacheKey, geo);
  return geo;
}

export function attachSkullFittedHair(
  clonedRoot: THREE.Object3D,
  style: ProHairStyleId,
  hairColor: string,
  motionUniforms: GlbMotionUniforms,
  disposables: THREE.Material[]
): THREE.SkinnedMesh | null {
  let bodyMesh: THREE.SkinnedMesh | null = null;
  clonedRoot.traverse((o) => {
    if (bodyMesh) return;
    if (o instanceof THREE.SkinnedMesh && o.name === 'player-01-body') {
      bodyMesh = o;
    }
  });
  if (!bodyMesh) {
    clonedRoot.traverse((o) => {
      if (bodyMesh) return;
      if (o instanceof THREE.SkinnedMesh && o.skeleton) bodyMesh = o;
    });
  }
  if (!bodyMesh) return null;

  const bm = bodyMesh as THREE.SkinnedMesh;
  const hairGeo = buildSkullHairGeometry(bm.geometry, style);
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: hairColor,
    normalMap: getHairStrandNormalTexture(),
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: 0.56,
    metalness: 0.03,
    sheen: 0.65,
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color('#ffffff'),
    side: THREE.DoubleSide,
  });
  patchGlbHairShader(hairMat, motionUniforms);
  disposables.push(hairMat);

  const hairSkinned = new THREE.SkinnedMesh(hairGeo, hairMat);
  hairSkinned.name = `pro_hair_${style}`;
  hairSkinned.castShadow = true;
  hairSkinned.receiveShadow = true;
  hairSkinned.frustumCulled = false;
  hairSkinned.bind(bm.skeleton, bm.bindMatrix);
  (bm.parent ?? clonedRoot).add(hairSkinned);
  return hairSkinned;
}

const badgeCache = new Map<string, THREE.CanvasTexture>();

function extractJerseySurname(playerName?: string): string {
  if (!playerName) return '';
  const cleaned = playerName.trim();
  if (!cleaned) return '';
  // If Latin name with spaces (e.g. "Bukayo Saka" or "Kylian Mbappé"), take surname!
  if (/^[A-Za-zÀ-ÖØ-öø-ÿ'’.\-\s]+$/.test(cleaned)) {
    const parts = cleaned.split(/\s+/).filter(Boolean);
    const last = parts[parts.length - 1] ?? cleaned;
    return last.toUpperCase().slice(0, 12);
  }
  return cleaned.slice(0, 8);
}

/** Crisp Pro-League Back Jersey Nameplate + Squad Number Badge (mounted cleanly on curved spine_03 back) */
export function getBackNumberDecalTexture(
  number: number,
  jerseyColor: string,
  playerName?: string
): THREE.CanvasTexture {
  const col = new THREE.Color(jerseyColor);
  const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
  const ink = luma > 0.6 ? '#0f172a' : '#ffffff';
  const stroke = luma > 0.6 ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.52)';
  const surname = extractJerseySurname(playerName);
  const key = `num-v3-${number}-${ink}-${surname}`;
  const hit = badgeCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // Authentic Pro Surname Nameplate (crisp 512px match-issue vinyl typography!)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (surname) {
    const fontSize = surname.length > 9 ? 46 : surname.length > 6 ? 54 : 62;
    ctx.font = `900 ${fontSize}px sans-serif`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = stroke;
    ctx.strokeText(surname, 256, 76);
    ctx.fillStyle = ink;
    ctx.fillText(surname, 256, 76);
  } else {
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(136, 56, 240, 22);
    ctx.globalAlpha = 1;
  }

  // Crisp bold 512px Premier League / UCL squad number with subtle heat-press inline outline!
  ctx.font = '900 292px sans-serif';
  ctx.lineWidth = 16;
  ctx.strokeStyle = stroke;
  ctx.strokeText(String(number), 256, 304);
  ctx.fillStyle = ink;
  ctx.fillText(String(number), 256, 304);

  // Subtle match-issue micro-vent dot grid inside the printed number
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = luma > 0.6 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.16)';
  for (let y = 160; y < 445; y += 16) {
    for (let x = 90; x < 422; x += 16) {
      ctx.fillRect(x, y, 4, 4);
    }
  }
  ctx.globalCompositeOperation = 'source-over';

  // Official league emblem badge dot at base of number
  ctx.fillStyle = stroke;
  ctx.beginPath();
  ctx.arc(256, 452, 10, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  badgeCache.set(key, tex);
  return tex;
}

/** Small Crisp Front-Right Shorts Squad Number Decal (authentic European & World Cup match kit detail!) */
export function getShortsNumberDecalTexture(number: number, shortsColor: string): THREE.CanvasTexture {
  const col = new THREE.Color(shortsColor);
  const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
  const ink = luma > 0.6 ? '#0f172a' : '#ffffff';
  const stroke = luma > 0.6 ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.45)';
  const key = `snum-${number}-${ink}`;
  const hit = badgeCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.font = '900 84px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = stroke;
  ctx.strokeText(String(number), 64, 66);
  ctx.fillStyle = ink;
  ctx.fillText(String(number), 64, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  badgeCache.set(key, tex);
  return tex;
}

/** Breathable Jacquard Fabric Albedo Texture with Authentic Club Kit Patterns (Stripes / Hoops / Sash / Jacquard) */
const shirtTexCache = new Map<string, THREE.CanvasTexture>();
export function getClubShirtFabricTexture(
  primary: string,
  secondary: string,
  pattern?: 'stripes' | 'pinstripes' | 'hoops' | 'diamond'
): THREE.CanvasTexture {
  const key = `shirt-fab-v2-${primary}-${secondary}-${pattern ?? 'auto'}`;
  const hit = shirtTexCache.get(key);
  if (hit) return hit;

  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const base = new THREE.Color(primary);
  const luma = 0.299 * base.r + 0.587 * base.g + 0.114 * base.b;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, s, s);

  // Pick explicit custom kit pattern OR deterministic European pro pattern by club colors
  let patternKind = 0;
  if (pattern === 'stripes') patternKind = 0;
  else if (pattern === 'pinstripes') patternKind = 1;
  else if (pattern === 'hoops') patternKind = 2;
  else if (pattern === 'diamond') patternKind = 3;
  else {
    let hash = 0;
    for (let i = 0; i < primary.length; i++) hash = (hash * 31 + primary.charCodeAt(i)) | 0;
    patternKind = Math.abs(hash) % 4;
  }

  if (patternKind === 0) {
    // Classic European Bold Vertical Stripes (e.g. Milan / Barca / Inter / Newcastle feel!)
    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.34;
    for (let x = 0; x < s; x += 64) {
      ctx.fillRect(x, 0, 28, s);
    }
    ctx.globalAlpha = 1;
  } else if (patternKind === 1) {
    // Modern Athletic Jacquard Pinstripes
    ctx.fillStyle = luma > 0.55 ? 'rgba(0,0,0,0.065)' : 'rgba(255,255,255,0.065)';
    for (let x = 0; x < s; x += 24) {
      ctx.fillRect(x, 0, 10, s);
    }
    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.24;
    for (let x = 12; x < s; x += 48) {
      ctx.fillRect(x, 0, 3, s);
    }
    ctx.globalAlpha = 1;
  } else if (patternKind === 2) {
    // Bold Horizontal Chest Band / Hoops
    ctx.fillStyle = secondary;
    ctx.globalAlpha = 0.28;
    for (let y = 0; y < s; y += 96) {
      ctx.fillRect(0, y, s, 32);
    }
    ctx.globalAlpha = 1;
  } else {
    // Subtle Geometric Diamond Knit Pattern (World Cup / Champions League Pro Kit!)
    ctx.strokeStyle = luma > 0.55 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 4;
    for (let i = -s; i < s * 2; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + s, s);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, s);
      ctx.lineTo(i + s, 0);
      ctx.stroke();
    }
  }

  // Micro-perforated breathable mesh dot texture across entire kit
  ctx.fillStyle = luma > 0.55 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.038)';
  for (let y = 4; y < s; y += 8) {
    for (let x = 4; x < s; x += 8) {
      ctx.fillRect(x + ((y / 8) % 2) * 4, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 8;
  shirtTexCache.set(key, tex);
  return tex;
}

const frontDecalCache = new Map<string, THREE.CanvasTexture>();

/** Crisp Front Chest Club Crest + Kit Manufacturer Mark + Pro Sponsor Decal */
export function getFrontChestDecalTexture(
  primary: string,
  secondary: string,
  isReferee: boolean
): THREE.CanvasTexture {
  const key = `fchest-v2-${primary}-${secondary}-${isReferee ? 1 : 0}`;
  const hit = frontDecalCache.get(key);
  if (hit) return hit;

  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const col = new THREE.Color(primary);
  const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
  const ink = luma > 0.6 ? '#0f172a' : '#ffffff';

  if (isReferee) {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(84, 72, 116, 136);
    ctx.strokeRect(312, 72, 116, 136);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FIFA', 370, 152);
  } else {
    // Left Chest 512px Multi-Layered Embroidered Club Crest Shield + Championship Star!
    const cx = 356;
    const cy = 128;
    // Gold Championship Star above shield
    ctx.fillStyle = '#facc15';
    ctx.font = '900 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', cx, cy - 58);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy - 44);
    ctx.lineTo(cx + 38, cy - 26);
    ctx.lineTo(cx + 31, cy + 24);
    ctx.lineTo(cx, cy + 48);
    ctx.lineTo(cx - 31, cy + 24);
    ctx.lineTo(cx - 38, cy - 26);
    ctx.closePath();
    ctx.fillStyle = secondary;
    ctx.fill();
    ctx.clip();
    // Quartered/striped embroidered interior detail
    ctx.fillStyle = primary;
    ctx.fillRect(cx, cy - 48, 42, 48);
    ctx.fillRect(cx - 42, cy, 42, 52);
    // Diagonal satin highlight sheen across crest
    const sheenGrad = ctx.createLinearGradient(cx - 36, cy - 42, cx + 36, cy + 42);
    sheenGrad.addColorStop(0, 'rgba(255,255,255,0.28)');
    sheenGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheenGrad.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(cx - 44, cy - 50, 88, 102);
    ctx.restore();

    // Metallic Gold Raised Embroidered Shield Border
    ctx.beginPath();
    ctx.moveTo(cx, cy - 44);
    ctx.lineTo(cx + 38, cy - 26);
    ctx.lineTo(cx + 31, cy + 24);
    ctx.lineTo(cx, cy + 48);
    ctx.lineTo(cx - 31, cy + 24);
    ctx.lineTo(cx - 38, cy - 26);
    ctx.closePath();
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#facc15';
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    // Center Emblem Core
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();

    // Right Chest Geometric Kit Manufacturer Emblem
    ctx.strokeStyle = ink;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(108, 136);
    ctx.quadraticCurveTo(142, 160, 194, 106);
    ctx.stroke();

    // Center Chest High-Contrast Sponsor Wordmark with crisp micro-shadow
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 66px sans-serif';
    ctx.fillStyle = luma > 0.6 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.45)';
    ctx.fillText('FLY PRO', 259, 297);
    ctx.fillStyle = ink;
    ctx.fillText('FLY PRO', 256, 294);
    ctx.font = '800 22px sans-serif';
    ctx.globalAlpha = 0.84;
    ctx.fillText('CHAMPIONS EDITION', 256, 350);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  frontDecalCache.set(key, tex);
  return tex;
}

/**
 * Anatomically Curved Torso-Hugging Patch Geometry for Crest/Sponsor & Back Squad Number
 * Wraps cleanly around the convex chest/back ribcage so badges never show flat floating corners!
 */
const curvedPatchCache = new Map<string, THREE.BufferGeometry>();
export function getCurvedTorsoPatchGeometry(
  width: number,
  height: number,
  curveDepth: number
): THREE.BufferGeometry {
  const key = `curved-patch-${width.toFixed(3)}-${height.toFixed(3)}-${curveDepth.toFixed(3)}`;
  const hit = curvedPatchCache.get(key);
  if (hit) return hit;

  const geo = new THREE.PlaneGeometry(width, height, 10, 6);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / halfW; // -1..+1
    const ny = y / halfH; // -1..+1
    // Gentle wrap-around cylinder curve horizontally + slight chest dome vertically
    const zCurve = -(nx * nx) * curveDepth - (ny * ny) * (curveDepth * 0.22);
    pos.setZ(i, zCurve);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  curvedPatchCache.set(key, geo);
  return geo;
}

const shortsTexCache = new Map<string, THREE.CanvasTexture>();
/** Authentic Athletic Football Shorts Fabric with Side Accent Panel, Waist Stitch & Micro-Mesh */
export function getClubShortsFabricTexture(shortsColor: string, trimColor: string): THREE.CanvasTexture {
  const key = `shorts-fab-${shortsColor}-${trimColor}`;
  const hit = shortsTexCache.get(key);
  if (hit) return hit;

  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = shortsColor;
  ctx.fillRect(0, 0, s, s);

  const col = new THREE.Color(shortsColor);
  const luma = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;

  // Subtle vertical athletic mesh weave + side trim piping
  ctx.fillStyle = luma > 0.55 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.045)';
  for (let x = 0; x < s; x += 6) ctx.fillRect(x, 0, 2, s);
  for (let y = 0; y < s; y += 6) ctx.fillRect(0, y, s, 1);

  // Crisp stitched hem piping & side accent bar
  ctx.fillStyle = trimColor;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(0, s - 14, s, 6);
  ctx.globalAlpha = 0.45;
  ctx.fillRect(s * 0.48, 0, 8, s);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  shortsTexCache.set(key, tex);
  return tex;
}

const sockTrimTexCache = new Map<string, THREE.CanvasTexture>();
/** Premier League Ribbed Fold-Over Sock Cuff Texture (crisp knee-to-stocking transition!) */
export function getSockTrimTexture(socksColor: string, trimColor: string): THREE.CanvasTexture {
  const key = `sock-trim-${socksColor}-${trimColor}`;
  const hit = sockTrimTexCache.get(key);
  if (hit) return hit;

  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 0, s, s);
  // Classic double horizontal athletic cuff stripes
  ctx.fillStyle = socksColor;
  ctx.fillRect(0, 26, s, 20);
  ctx.fillRect(0, 82, s, 22);
  // Elastic vertical knit ribbing
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  for (let x = 0; x < s; x += 4) ctx.fillRect(x, 0, 1, s);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  sockTrimTexCache.set(key, tex);
  return tex;
}

const bootTexCache = new Map<string, THREE.CanvasTexture>();
/** Pro Knit Speed-Boot Albedo Texture with Cross-Lacing, Tongue Stitch & Dynamic Side Graphic */
export function getProBootTexture(bootColor: string, trimColor: string): THREE.CanvasTexture {
  const key = `boot-alb-${bootColor}-${trimColor}`;
  const hit = bootTexCache.get(key);
  if (hit) return hit;

  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const base = new THREE.Color(bootColor);
  const luma = 0.299 * base.r + 0.587 * base.g + 0.114 * base.b;
  const laceCol = luma > 0.65 ? '#0f172a' : '#f8fafc';

  ctx.fillStyle = bootColor;
  ctx.fillRect(0, 0, s, s);

  // Knit micro-grip ridges across boot vamp
  ctx.strokeStyle = luma > 0.65 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  for (let y = 12; y < s; y += 10) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(s, y + 6);
    ctx.stroke();
  }

  // Dynamic diagonal pro-boot side streak
  ctx.fillStyle = trimColor;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.68);
  ctx.lineTo(s, s * 0.42);
  ctx.lineTo(s, s * 0.54);
  ctx.lineTo(0, s * 0.80);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Crisp cross-lacing eyelets & tongue stitch down upper center
  ctx.strokeStyle = laceCol;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const ly = 34 + i * 26;
    ctx.beginPath();
    ctx.moveTo(s * 0.36, ly);
    ctx.lineTo(s * 0.64, ly + 16);
    ctx.moveTo(s * 0.64, ly);
    ctx.lineTo(s * 0.36, ly + 16);
    ctx.stroke();
  }

  // Sculpted Metallic Heel-Counter Stability Cradle Accent at Rear Collar
  ctx.fillStyle = luma > 0.65 ? 'rgba(15,23,42,0.72)' : 'rgba(226,232,240,0.52)';
  ctx.fillRect(0, s - 28, s, 14);
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, s - 32, s, 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  bootTexCache.set(key, tex);
  return tex;
}

let cachedFabricNormal: THREE.CanvasTexture | null = null;
/** Genuine Tangent-Space Woven Jacquard Athletic Fabric Normal Map (for ribbed collars, cuffs & socks!) */
export function getWovenFabricNormalTexture(): THREE.CanvasTexture {
  if (cachedFabricNormal) return cachedFabricNormal;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      // Interlaced warp/weft athletic micro-knit height derivatives
      const wx = Math.sin((x / s) * Math.PI * 32) * 0.5 + Math.cos(((x + y) / s) * Math.PI * 16) * 0.35;
      const wy = Math.sin((y / s) * Math.PI * 32) * 0.5 - Math.cos(((x - y) / s) * Math.PI * 16) * 0.35;
      const nx = Math.round(128 + wx * 34);
      const ny = Math.round(128 + wy * 34);
      const idx = (y * s + x) * 4;
      img.data[idx] = nx;
      img.data[idx + 1] = ny;
      img.data[idx + 2] = 248;
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  cachedFabricNormal = tex;
  return tex;
}

let cachedBootBump: THREE.CanvasTexture | null = null;
export function getProBootBumpTexture(): THREE.CanvasTexture {
  if (cachedBootBump) return cachedBootBump;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = '#d8d8d8';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const ly = 16 + i * 14;
    ctx.beginPath();
    ctx.moveTo(44, ly);
    ctx.lineTo(84, ly + 8);
    ctx.moveTo(84, ly);
    ctx.lineTo(44, ly + 8);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  cachedBootBump = tex;
  return tex;
}

// Shared lightweight conical FG stud geometry (mounted cleanly beneath left/right soleplates!)
let sharedStudGeo: THREE.ConeGeometry | null = null;
function getSharedStudGeo(): THREE.ConeGeometry {
  if (!sharedStudGeo) {
    sharedStudGeo = new THREE.ConeGeometry(0.0085, 0.017, 6);
  }
  return sharedStudGeo;
}

/**
 * Mounts 8 sculpted 3D Firm-Ground (FG) conical cleats (6 forefoot + 2 heel) in exact bind-pose
 * soleplate coordinates converted cleanly into `foot_l` / `foot_r` bone-local space!
 */
export function attachBootStudsToFootBone(
  footBone: THREE.Bone,
  isLeft: boolean,
  studMat: THREE.Material
): void {
  footBone.updateMatrixWorld(true);
  const invFootMat = new THREE.Matrix4().copy(footBone.matrixWorld).invert();
  const sign = isLeft ? 1 : -1;
  // Exact GLB soleplate world footprint: X in ±[0.14..0.26], Z in [0.00..0.28], Y = 0.004
  const studWorldCoords: [number, number, number][] = [
    // 2 Heel studs
    [sign * 0.165, -0.003, 0.018],
    [sign * 0.215, -0.003, 0.018],
    // 6 Forefoot bladed/conical studs
    [sign * 0.155, -0.003, 0.125],
    [sign * 0.228, -0.003, 0.125],
    [sign * 0.156, -0.003, 0.195],
    [sign * 0.226, -0.003, 0.195],
    [sign * 0.172, -0.003, 0.255],
    [sign * 0.210, -0.003, 0.255],
  ];

  const geo = getSharedStudGeo();
  const invRot = new THREE.Quaternion().setFromRotationMatrix(invFootMat);
  const downQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
  const localQuat = invRot.clone().multiply(downQuat);

  const localPos = new THREE.Vector3();
  for (const [wx, wy, wz] of studWorldCoords) {
    localPos.set(wx, wy, wz).applyMatrix4(invFootMat);
    const stud = new THREE.Mesh(geo, studMat);
    stud.position.copy(localPos);
    stud.quaternion.copy(localQuat);
    footBone.add(stud);
  }
}

// Shared lightweight pro football accessory geometries
let sharedTapeGeo: THREE.CylinderGeometry | null = null;
let sharedAnkleTapeGeo: THREE.CylinderGeometry | null = null;
let sharedUnderShortGeo: THREE.CylinderGeometry | null = null;
let sharedHeadbandGeo: THREE.TorusGeometry | null = null;

/**
 * Mounts authentic EA FC 27 pro footballer gear deterministically per player onto exact bind-pose bones:
 *  - Curved front-right shorts squad number decal on `thigh_r`
 *  - Crisp white athletic wrist tape (~38% of outfield players)
 *  - Crisp white ankle sock-tape bands above boots (~48% of players)
 *  - Compression sliding undershorts hem peeking beneath shorts (~52% of players)
 *  - Sculpted athletic hair headband on select long-haired stars!
 */
export function attachProAthleteGear(
  cloned: THREE.Object3D,
  number: number,
  heightCm: number,
  shortsColor: string,
  trimColor: string,
  isReferee: boolean,
  isGoalkeeper: boolean,
  chosenHairKey: string,
  disposables: THREE.Material[]
): void {
  if (isReferee) return;
  cloned.updateMatrixWorld(true);
  const hash = number * 17 + Math.round(heightCm) * 3;

  const invMat = new THREE.Matrix4();
  const invQuat = new THREE.Quaternion();
  const tmpPos = new THREE.Vector3();

  // 1) Front-Right Shorts Squad Number mounted cleanly on `thigh_r`!
  const thighR = cloned.getObjectByName('thigh_r');
  if (thighR instanceof THREE.Bone && number > 0) {
    invMat.copy(thighR.matrixWorld).invert();
    invQuat.setFromRotationMatrix(invMat);
    const sNumTex = getShortsNumberDecalTexture(number, shortsColor);
    const sNumMat = new THREE.MeshPhysicalMaterial({
      map: sNumTex,
      transparent: true,
      alphaTest: 0.08,
      depthWrite: false,
      roughness: 0.36,
      clearcoat: 0.38,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    disposables.push(sNumMat);
    const sNumMesh = new THREE.Mesh(getCurvedTorsoPatchGeometry(0.088, 0.088, 0.012), sNumMat);
    tmpPos.set(-0.145, 0.652, 0.106).applyMatrix4(invMat);
    sNumMesh.position.copy(tmpPos);
    // Align facing slightly forward-outward on right thigh
    const worldRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.05, -0.34, 0));
    sNumMesh.quaternion.copy(invQuat).multiply(worldRot);
    thighR.add(sNumMesh);
  }

  // 2) Crisp White Athletic Wrist Tape (~38% of outfield players — Suarez / Benzema / Vini look!)
  if (!isGoalkeeper && hash % 5 < 2) {
    if (!sharedTapeGeo) sharedTapeGeo = new THREE.CylinderGeometry(0.032, 0.031, 0.048, 12);
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.78 });
    disposables.push(tapeMat);
    const sides = hash % 2 === 0 ? ['hand_r'] : ['hand_l', 'hand_r'];
    for (const side of sides) {
      const hb = cloned.getObjectByName(side);
      if (hb instanceof THREE.Bone) {
        const tape = new THREE.Mesh(sharedTapeGeo, tapeMat);
        tape.position.set(0, -0.012, 0);
        hb.add(tape);
      }
    }
  }

  // 3) Crisp White Pro Ankle Sock Tape Bands (~48% of players — authentic matchday detail!)
  if (hash % 4 < 2) {
    if (!sharedAnkleTapeGeo) sharedAnkleTapeGeo = new THREE.CylinderGeometry(0.049, 0.046, 0.032, 14);
    const ankleMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.74 });
    disposables.push(ankleMat);
    for (const [bName, wx] of [
      ['calf_l', 0.168],
      ['calf_r', -0.168],
    ] as const) {
      const cb = cloned.getObjectByName(bName);
      if (cb instanceof THREE.Bone) {
        invMat.copy(cb.matrixWorld).invert();
        invQuat.setFromRotationMatrix(invMat);
        tmpPos.set(wx, 0.158, 0.016).applyMatrix4(invMat);
        const band = new THREE.Mesh(sharedAnkleTapeGeo, ankleMat);
        band.position.copy(tmpPos);
        band.quaternion.copy(invQuat);
        cb.add(band);
      }
    }
  }

  // 4) Compression Sliding Undershorts Hem (~52% of outfield players — eliminates shorts gap!)
  if (!isGoalkeeper && hash % 3 !== 0) {
    if (!sharedUnderShortGeo) sharedUnderShortGeo = new THREE.CylinderGeometry(0.088, 0.078, 0.085, 16);
    const compCol = new THREE.Color(shortsColor).multiplyScalar(0.82);
    const compMat = new THREE.MeshStandardMaterial({
      color: compCol,
      roughness: 0.42,
      metalness: 0.05,
    });
    disposables.push(compMat);
    for (const [bName, wx] of [
      ['thigh_l', 0.123],
      ['thigh_r', -0.123],
    ] as const) {
      const tb = cloned.getObjectByName(bName);
      if (tb instanceof THREE.Bone) {
        invMat.copy(tb.matrixWorld).invert();
        invQuat.setFromRotationMatrix(invMat);
        tmpPos.set(wx, 0.592, 0.018).applyMatrix4(invMat);
        const under = new THREE.Mesh(sharedUnderShortGeo, compMat);
        under.position.copy(tmpPos);
        under.quaternion.copy(invQuat);
        tb.add(under);
      }
    }
  }

  // 5) Sculpted Athletic Hair Headband on select long-haired midfielders/forwards!
  if ((chosenHairKey === 'Hair_Long' || chosenHairKey === 'Hair_Buns') && hash % 3 === 1) {
    const headBone = cloned.getObjectByName('head');
    if (headBone instanceof THREE.Bone) {
      if (!sharedHeadbandGeo) sharedHeadbandGeo = new THREE.TorusGeometry(0.088, 0.0085, 8, 24);
      const hbMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.65 });
      disposables.push(hbMat);
      invMat.copy(headBone.matrixWorld).invert();
      invQuat.setFromRotationMatrix(invMat);
      tmpPos.set(0, 1.716, 0.058).applyMatrix4(invMat);
      const band = new THREE.Mesh(sharedHeadbandGeo, hbMat);
      band.position.copy(tmpPos);
      const tiltQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.24, 0, 0));
      band.quaternion.copy(invQuat).multiply(tiltQ);
      headBone.add(band);
    }
  }

  // 6) Official League / Champions Sleeve Star Patch mounted on outer `upperarm_r` sleeve!
  const upperArmR = cloned.getObjectByName('upperarm_r');
  if (upperArmR instanceof THREE.Bone) {
    const patchMat = new THREE.MeshPhysicalMaterial({
      color: '#facc15',
      emissive: '#ca8a04',
      emissiveIntensity: 0.18,
      roughness: 0.36,
      metalness: 0.35,
      clearcoat: 0.4,
    });
    disposables.push(patchMat);
    const patch = new THREE.Mesh(new THREE.CircleGeometry(0.022, 12), patchMat);
    invMat.copy(upperArmR.matrixWorld).invert();
    invQuat.setFromRotationMatrix(invMat);
    tmpPos.set(-0.278, 1.242, 0.018).applyMatrix4(invMat);
    patch.position.copy(tmpPos);
    const sideRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));
    patch.quaternion.copy(invQuat).multiply(sideRot);
    upperArmR.add(patch);
  }
}

