import * as THREE from 'three';

/**
 * Anatomical Skeleton & Skin-Weight Refinement Engine (Wave 16)
 *
 * Upgrades `wbfg_player_hi.glb` from raw 53-bone MakeHuman skinning to an EA FC 27-style
 * 61-bone pro football rig with:
 *  1) Seam-safe Topological Laplacian Skin Weight Smoothing across high-flexion crease zones
 *     (pelvis/hip socket, waist, shoulder/armpit, knees, elbows, ankles) — eliminates pinching & bowtie collapse.
 *  2) 8 Real Virtual Twist & Corrective Helper Bones injected cleanly into the Three.js Skeleton:
 *     - `hip_corrective_l` / `hip_corrective_r` (child of `pelvis`)
 *     - `thigh_twist_l` / `thigh_twist_r` (child of `thigh_l/r`)
 *     - `upperarm_twist_l` / `upperarm_twist_r` (child of `upperarm_l/r`)
 *     - `lowerarm_twist_l` / `lowerarm_twist_r` (child of `lowerarm_l/r`)
 *  3) Progressive segment-ramp twist weight transfer along thighs, upper arms & forearms so axial
 *     limb rotation never candy-wraps!
 *  4) Global BufferGeometry cache so smoothing & weight-splitting run ONCE across all 23 players!
 */

export const VIRTUAL_HELPER_BONES = [
  { name: 'hip_corrective_l', parent: 'pelvis', worldPos: new THREE.Vector3(0.095, 0.835, -0.018) },
  { name: 'hip_corrective_r', parent: 'pelvis', worldPos: new THREE.Vector3(-0.095, 0.835, -0.018) },
  { name: 'thigh_twist_l', parent: 'thigh_l', worldPos: new THREE.Vector3(0.117, 0.645, 0.011) },
  { name: 'thigh_twist_r', parent: 'thigh_r', worldPos: new THREE.Vector3(-0.117, 0.645, 0.011) },
  { name: 'upperarm_twist_l', parent: 'upperarm_l', worldPos: new THREE.Vector3(0.247, 1.164, 0.016) },
  { name: 'upperarm_twist_r', parent: 'upperarm_r', worldPos: new THREE.Vector3(-0.247, 1.164, 0.016) },
  { name: 'lowerarm_twist_l', parent: 'lowerarm_l', worldPos: new THREE.Vector3(0.381, 1.022, 0.100) },
  { name: 'lowerarm_twist_r', parent: 'lowerarm_r', worldPos: new THREE.Vector3(-0.381, 1.022, 0.100) },
] as const;

const SMOOTH_TARGET_MATS = new Set([
  'skin',
  'kit_shirt',
  'kit_shorts',
  'socks_solid',
  'kit_boots',
  'kit_collar',
  'kit_trim',
]);

// Cache refined geometries keyed by `${origUuid}:${boneCount}` so smoothing executes only once!
const refinedGeoCache = new Map<string, THREE.BufferGeometry>();

interface WeightEntry {
  idx: number;
  w: number;
}

function addWeight(map: Map<number, number>, boneIdx: number, amount: number): void {
  if (amount <= 1e-5) return;
  map.set(boneIdx, (map.get(boneIdx) ?? 0) + amount);
}

function packTop4Weights(
  map: Map<number, number>,
  skinIdxAttr: THREE.BufferAttribute,
  skinWAttr: THREE.BufferAttribute,
  vIdx: number
): void {
  const entries: WeightEntry[] = [];
  map.forEach((w, idx) => {
    if (w > 1e-4) entries.push({ idx, w });
  });
  entries.sort((a, b) => b.w - a.w);
  const top = entries.slice(0, 4);
  let sum = 0;
  for (let k = 0; k < top.length; k++) sum += top[k].w;
  if (sum <= 1e-6) {
    skinIdxAttr.setXYZW(vIdx, 1, 0, 0, 0);
    skinWAttr.setXYZW(vIdx, 1, 0, 0, 0);
    return;
  }
  const inv = 1 / sum;
  const i0 = top[0]?.idx ?? 0;
  const i1 = top[1]?.idx ?? 0;
  const i2 = top[2]?.idx ?? 0;
  const i3 = top[3]?.idx ?? 0;
  const w0 = (top[0]?.w ?? 0) * inv;
  const w1 = (top[1]?.w ?? 0) * inv;
  const w2 = (top[2]?.w ?? 0) * inv;
  const w3 = (top[3]?.w ?? 0) * inv;
  skinIdxAttr.setXYZW(vIdx, i0, i1, i2, i3);
  skinWAttr.setXYZW(vIdx, w0, w1, w2, w3);
}

/**
 * Computes anatomical joint-crease smoothing strength (0..1) from bind-pose vertex position.
 * Keeps rigid zones crisp (head/face/fingers/soles) while richly softening hip, waist, shoulder, knee & elbow transitions!
 */
function getJointCreaseSmoothStrength(x: number, y: number, z: number, meshName: string): number {
  // Never blur head/facial features or hands/fingers
  if (y > 1.46 && Math.abs(x) < 0.14) return 0;
  if (Math.abs(x) > 0.41 && z > 0.12) return 0;

  let s = 0;

  // 1. Pelvis / Hip Socket & Groin Crease (most critical for shorts & thighs!)
  if (y >= 0.67 && y <= 0.96 && Math.abs(x) < 0.26) {
    const band = 1 - Math.abs(y - 0.82) / 0.15;
    s = Math.max(s, THREE.MathUtils.clamp(band, 0, 1) * (meshName === 'kit_shorts' ? 0.82 : 0.72));
  }

  // 2. Waist / Lower-to-Mid Spine (pelvis <-> spine_01 <-> spine_02)
  if (y >= 0.86 && y <= 1.09 && Math.abs(x) < 0.23) {
    const band = 1 - Math.abs(y - 0.97) / 0.12;
    s = Math.max(s, THREE.MathUtils.clamp(band, 0, 1) * 0.62);
  }

  // 3. Shoulder / Deltoid / Armpit Socket (spine_03 <-> clavicle <-> upperarm)
  if (y >= 1.12 && y <= 1.45 && Math.abs(x) >= 0.08 && Math.abs(x) <= 0.31) {
    const dy = 1 - Math.abs(y - 1.27) / 0.17;
    const dx = 1 - Math.abs(Math.abs(x) - 0.18) / 0.12;
    s = Math.max(s, THREE.MathUtils.clamp(dy * dx, 0, 1) * 0.78);
  }

  // 4. Knee Crease (thigh <-> calf)
  if (y >= 0.35 && y <= 0.56) {
    const band = 1 - Math.abs(y - 0.455) / 0.11;
    s = Math.max(s, THREE.MathUtils.clamp(band, 0, 1) * 0.68);
  }

  // 5. Elbow Crease (upperarm <-> lowerarm)
  if (y >= 0.98 && y <= 1.18 && Math.abs(x) >= 0.24 && Math.abs(x) <= 0.40) {
    const band = 1 - Math.abs(y - 1.08) / 0.10;
    s = Math.max(s, THREE.MathUtils.clamp(band, 0, 1) * 0.66);
  }

  // 6. Ankle / Boot Collar (calf <-> foot <-> ball)
  if (y >= 0.02 && y <= 0.15) {
    const band = 1 - Math.abs(y - 0.075) / 0.075;
    s = Math.max(s, THREE.MathUtils.clamp(band, 0, 1) * 0.48);
  }

  // 7. Neck / Collar Base
  if (y >= 1.31 && y <= 1.45 && Math.abs(x) < 0.11) {
    const band = 1 - Math.abs(y - 1.37) / 0.08;
    s = Math.max(s, THREE.MathUtils.clamp(band, 0, 1) * 0.55);
  }

  return s;
}

function buildRefinedGeometry(
  origGeo: THREE.BufferGeometry,
  meshName: string,
  boneNameToIdx: Map<string, number>
): THREE.BufferGeometry {
  const geo = origGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  const idxAttr = geo.attributes.skinIndex as THREE.BufferAttribute | undefined;
  const wAttr = geo.attributes.skinWeight as THREE.BufferAttribute | undefined;
  if (!posAttr || !idxAttr || !wAttr) return geo;

  const vCount = posAttr.count;

  // 1) Weld identical 3D positions so UV-seam duplicate vertices share identical smoothed weights!
  const posKeyToCluster = new Map<string, number>();
  const vertToCluster = new Int32Array(vCount);
  const clusterVerts: number[][] = [];
  for (let i = 0; i < vCount; i++) {
    const key = `${Math.round(posAttr.getX(i) * 2000)},${Math.round(posAttr.getY(i) * 2000)},${Math.round(posAttr.getZ(i) * 2000)}`;
    let cid = posKeyToCluster.get(key);
    if (cid === undefined) {
      cid = clusterVerts.length;
      posKeyToCluster.set(key, cid);
      clusterVerts.push([]);
    }
    vertToCluster[i] = cid;
    clusterVerts[cid].push(i);
  }

  // 2) Build topological triangle adjacency on welded vertex clusters
  const cCount = clusterVerts.length;
  const neighbors: Set<number>[] = Array.from({ length: cCount }, () => new Set<number>());
  const index = geo.index;
  if (index) {
    const arr = index.array;
    for (let t = 0; t + 2 < arr.length; t += 3) {
      const ca = vertToCluster[arr[t]];
      const cb = vertToCluster[arr[t + 1]];
      const cc = vertToCluster[arr[t + 2]];
      if (ca !== cb) {
        neighbors[ca].add(cb);
        neighbors[cb].add(ca);
      }
      if (cb !== cc) {
        neighbors[cb].add(cc);
        neighbors[cc].add(cb);
      }
      if (cc !== ca) {
        neighbors[cc].add(ca);
        neighbors[ca].add(cc);
      }
    }
  } else {
    for (let t = 0; t + 2 < vCount; t += 3) {
      const ca = vertToCluster[t];
      const cb = vertToCluster[t + 1];
      const cc = vertToCluster[t + 2];
      if (ca !== cb) {
        neighbors[ca].add(cb);
        neighbors[cb].add(ca);
      }
      if (cb !== cc) {
        neighbors[cb].add(cc);
        neighbors[cc].add(cb);
      }
      if (cc !== ca) {
        neighbors[cc].add(ca);
        neighbors[ca].add(cc);
      }
    }
  }

  // Initialize per-cluster weight maps (averaged across UV seam duplicates)
  let clusterWeights: Map<number, number>[] = new Array(cCount);
  const clusterSmooth = new Float32Array(cCount);
  for (let c = 0; c < cCount; c++) {
    const verts = clusterVerts[c];
    const wMap = new Map<number, number>();
    const invN = 1 / verts.length;
    const rep = verts[0];
    clusterSmooth[c] = getJointCreaseSmoothStrength(
      posAttr.getX(rep),
      posAttr.getY(rep),
      posAttr.getZ(rep),
      meshName
    );
    for (let k = 0; k < verts.length; k++) {
      const vi = verts[k];
      addWeight(wMap, idxAttr.getX(vi), wAttr.getX(vi) * invN);
      addWeight(wMap, idxAttr.getY(vi), wAttr.getY(vi) * invN);
      addWeight(wMap, idxAttr.getZ(vi), wAttr.getZ(vi) * invN);
      addWeight(wMap, idxAttr.getW(vi), wAttr.getW(vi) * invN);
    }
    clusterWeights[c] = wMap;
  }

  // 3) 3-Pass Topological Laplacian Skin Weight Smoothing in Joint Crease Zones
  const PASSES = 3;
  for (let pass = 0; pass < PASSES; pass++) {
    const nextWeights: Map<number, number>[] = new Array(cCount);
    for (let c = 0; c < cCount; c++) {
      const alpha = clusterSmooth[c] * 0.42;
      const nSet = neighbors[c];
      if (alpha <= 1e-4 || nSet.size === 0) {
        nextWeights[c] = clusterWeights[c];
        continue;
      }
      const blended = new Map<number, number>();
      const selfShare = 1 - alpha;
      clusterWeights[c].forEach((w, bIdx) => addWeight(blended, bIdx, w * selfShare));
      const nbrShare = alpha / nSet.size;
      nSet.forEach((nc) => {
        clusterWeights[nc].forEach((w, bIdx) => addWeight(blended, bIdx, w * nbrShare));
      });
      nextWeights[c] = blended;
    }
    clusterWeights = nextWeights;
  }

  // 4) Progressive Twist & Corrective Helper Bone Weight Distribution
  const pelvisIdx = boneNameToIdx.get('pelvis') ?? -1;
  const thighL = boneNameToIdx.get('thigh_l') ?? -1;
  const thighR = boneNameToIdx.get('thigh_r') ?? -1;
  const upperArmL = boneNameToIdx.get('upperarm_l') ?? -1;
  const upperArmR = boneNameToIdx.get('upperarm_r') ?? -1;
  const lowerArmL = boneNameToIdx.get('lowerarm_l') ?? -1;
  const lowerArmR = boneNameToIdx.get('lowerarm_r') ?? -1;

  const hipCorrL = boneNameToIdx.get('hip_corrective_l') ?? -1;
  const hipCorrR = boneNameToIdx.get('hip_corrective_r') ?? -1;
  const thighTwistL = boneNameToIdx.get('thigh_twist_l') ?? -1;
  const thighTwistR = boneNameToIdx.get('thigh_twist_r') ?? -1;
  const uaTwistL = boneNameToIdx.get('upperarm_twist_l') ?? -1;
  const uaTwistR = boneNameToIdx.get('upperarm_twist_r') ?? -1;
  const laTwistL = boneNameToIdx.get('lowerarm_twist_l') ?? -1;
  const laTwistR = boneNameToIdx.get('lowerarm_twist_r') ?? -1;

  // Bind-pose limb segment vectors for exact segment projection
  const uaStartL = new THREE.Vector3(0.173, 1.249, 0.017);
  const uaEndL = new THREE.Vector3(0.321, 1.079, 0.015);
  const uaVecL = uaEndL.clone().sub(uaStartL);
  const uaLenSqL = uaVecL.lengthSq();

  const laStartL = uaEndL;
  const laEndL = new THREE.Vector3(0.441, 0.965, 0.184);
  const laVecL = laEndL.clone().sub(laStartL);
  const laLenSqL = laVecL.lengthSq();

  const tmpV = new THREE.Vector3();

  for (let c = 0; c < cCount; c++) {
    const rep = clusterVerts[c][0];
    const vx = posAttr.getX(rep);
    const vy = posAttr.getY(rep);
    const vz = posAttr.getZ(rep);
    const wMap = clusterWeights[c];

    // 4a. Hip / Pelvis Corrective Helper Weight (preserves hip/glute & shorts volume during high kicks/slides!)
    if (pelvisIdx >= 0 && vy >= 0.72 && vy <= 0.92 && Math.abs(vx) > 0.025 && Math.abs(vx) < 0.24) {
      const isLeft = vx > 0;
      const tIdx = isLeft ? thighL : thighR;
      const corrIdx = isLeft ? hipCorrL : hipCorrR;
      const wPelvis = wMap.get(pelvisIdx) ?? 0;
      const wThigh = tIdx >= 0 ? (wMap.get(tIdx) ?? 0) : 0;
      if (corrIdx >= 0 && wPelvis > 0.08 && wThigh > 0.08) {
        // Strongest right at the 50/50 hip-crease transition!
        const creaseMask = 1 - Math.abs(vy - 0.825) / 0.11;
        const share = THREE.MathUtils.clamp(creaseMask, 0, 1) * 0.36;
        if (share > 0.02) {
          const takeP = wPelvis * share;
          const takeT = wThigh * share;
          wMap.set(pelvisIdx, wPelvis - takeP);
          wMap.set(tIdx, wThigh - takeT);
          addWeight(wMap, corrIdx, takeP + takeT);
        }
      }
    }

    // 4b. Thigh Twist Ramp (0 near hip socket -> 68% near lower thigh before knee)
    if (thighTwistL >= 0 && thighL >= 0) {
      const wTL = wMap.get(thighL) ?? 0;
      if (wTL > 0.05 && vy < 0.84 && vy > 0.44) {
        const u = THREE.MathUtils.clamp((0.834 - vy) / (0.834 - 0.455), 0, 1);
        const ramp = THREE.MathUtils.smoothstep(u, 0.12, 0.86) * 0.68;
        if (ramp > 0.01) {
          wMap.set(thighL, wTL * (1 - ramp));
          addWeight(wMap, thighTwistL, wTL * ramp);
        }
      }
    }
    if (thighTwistR >= 0 && thighR >= 0) {
      const wTR = wMap.get(thighR) ?? 0;
      if (wTR > 0.05 && vy < 0.84 && vy > 0.44) {
        const u = THREE.MathUtils.clamp((0.834 - vy) / (0.834 - 0.455), 0, 1);
        const ramp = THREE.MathUtils.smoothstep(u, 0.12, 0.86) * 0.68;
        if (ramp > 0.01) {
          wMap.set(thighR, wTR * (1 - ramp));
          addWeight(wMap, thighTwistR, wTR * ramp);
        }
      }
    }

    // 4c. Upperarm Twist Ramp (prevents shoulder deltoid candy-wrapper collapse!)
    if (uaTwistL >= 0 && upperArmL >= 0 && vx > 0.13) {
      const wUAL = wMap.get(upperArmL) ?? 0;
      if (wUAL > 0.05) {
        tmpV.set(vx, vy, vz).sub(uaStartL);
        const u = THREE.MathUtils.clamp(tmpV.dot(uaVecL) / uaLenSqL, 0, 1);
        const ramp = THREE.MathUtils.smoothstep(u, 0.15, 0.85) * 0.64;
        if (ramp > 0.01) {
          wMap.set(upperArmL, wUAL * (1 - ramp));
          addWeight(wMap, uaTwistL, wUAL * ramp);
        }
      }
    }
    if (uaTwistR >= 0 && upperArmR >= 0 && vx < -0.13) {
      const wUAR = wMap.get(upperArmR) ?? 0;
      if (wUAR > 0.05) {
        tmpV.set(-vx, vy, vz).sub(uaStartL);
        const u = THREE.MathUtils.clamp(tmpV.dot(uaVecL) / uaLenSqL, 0, 1);
        const ramp = THREE.MathUtils.smoothstep(u, 0.15, 0.85) * 0.64;
        if (ramp > 0.01) {
          wMap.set(upperArmR, wUAR * (1 - ramp));
          addWeight(wMap, uaTwistR, wUAR * ramp);
        }
      }
    }

    // 4d. Lowerarm / Forearm Pronation-Supination Twist Ramp (elbow -> wrist!)
    if (laTwistL >= 0 && lowerArmL >= 0 && vx > 0.28) {
      const wLAL = wMap.get(lowerArmL) ?? 0;
      if (wLAL > 0.05) {
        tmpV.set(vx, vy, vz).sub(laStartL);
        const u = THREE.MathUtils.clamp(tmpV.dot(laVecL) / laLenSqL, 0, 1);
        const ramp = THREE.MathUtils.smoothstep(u, 0.15, 0.90) * 0.72;
        if (ramp > 0.01) {
          wMap.set(lowerArmL, wLAL * (1 - ramp));
          addWeight(wMap, laTwistL, wLAL * ramp);
        }
      }
    }
    if (laTwistR >= 0 && lowerArmR >= 0 && vx < -0.28) {
      const wLAR = wMap.get(lowerArmR) ?? 0;
      if (wLAR > 0.05) {
        tmpV.set(-vx, vy, vz).sub(laStartL);
        const u = THREE.MathUtils.clamp(tmpV.dot(laVecL) / laLenSqL, 0, 1);
        const ramp = THREE.MathUtils.smoothstep(u, 0.15, 0.90) * 0.72;
        if (ramp > 0.01) {
          wMap.set(lowerArmR, wLAR * (1 - ramp));
          addWeight(wMap, laTwistR, wLAR * ramp);
        }
      }
    }

    // Write final normalized top-4 skin weights to ALL vertices in this welded cluster
    const verts = clusterVerts[c];
    for (let k = 0; k < verts.length; k++) {
      packTop4Weights(wMap, idxAttr, wAttr, verts[k]);
    }
  }

  idxAttr.needsUpdate = true;
  wAttr.needsUpdate = true;
  return geo;
}

/**
 * Upgrades a freshly `cloneSkinned()` footballer scene in-place:
 *  - Injects 8 anatomical Twist & Corrective Helper Bones into the bind hierarchy (53 -> 61 bones)
 *  - Rebinds every `SkinnedMesh` cleanly onto the expanded 61-bone `THREE.Skeleton` with exact bind-pose `boneInverses`
 *  - Swaps in globally cached Laplacian-smoothed & twist-distributed `BufferGeometry`!
 *
 * Must be called BEFORE `createAnatomicalRig(cloned)` while `cloned` is still in its exact bind pose.
 */
export function upgradeSkeletonAndSkinWeights(clonedScene: THREE.Object3D): void {
  clonedScene.updateMatrixWorld(true);

  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  const boneByName = new Map<string, THREE.Bone>();

  clonedScene.traverse((obj) => {
    if (obj instanceof THREE.Bone) {
      boneByName.set(obj.name, obj);
    } else if (obj instanceof THREE.SkinnedMesh) {
      skinnedMeshes.push(obj);
    }
  });

  if (skinnedMeshes.length === 0) return;

  const baseSkeleton = skinnedMeshes[0].skeleton;
  if (!baseSkeleton) return;

  // Avoid double-injection if already upgraded
  if (boneByName.has('hip_corrective_l')) return;

  // 1) Inject 8 Virtual Twist & Corrective Bones in exact bind-pose world positions
  const invParentWorld = new THREE.Matrix4();
  const localPos = new THREE.Vector3();
  const injectedBones: THREE.Bone[] = [];

  for (const spec of VIRTUAL_HELPER_BONES) {
    const parentBone = boneByName.get(spec.parent);
    if (!parentBone) continue;
    const hb = new THREE.Bone();
    hb.name = spec.name;
    invParentWorld.copy(parentBone.matrixWorld).invert();
    localPos.copy(spec.worldPos).applyMatrix4(invParentWorld);
    hb.position.copy(localPos);
    hb.quaternion.identity();
    hb.scale.set(1, 1, 1);
    parentBone.add(hb);
    boneByName.set(spec.name, hb);
    injectedBones.push(hb);
  }

  if (injectedBones.length === 0) return;

  // Recompute world matrices now that the 8 helper bones are attached in bind pose
  clonedScene.updateMatrixWorld(true);

  const expandedBones: THREE.Bone[] = [...baseSkeleton.bones, ...injectedBones];
  const boneNameToIdx = new Map<string, number>();
  expandedBones.forEach((b, i) => boneNameToIdx.set(b.name, i));

  // Build one shared 61-bone skeleton if all SkinnedMeshes share the same bindMatrix (saves GPU bone texture uploads!)
  const firstBindMatrix = skinnedMeshes[0].bindMatrix;
  const sharedInverses: THREE.Matrix4[] = [
    ...baseSkeleton.boneInverses.map((m) => m.clone()),
    ...injectedBones.map((b) => new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(firstBindMatrix)),
  ];
  const sharedSkeleton = new THREE.Skeleton(expandedBones, sharedInverses);

  const oldSkeletons = new Set<THREE.Skeleton>();

  for (const sm of skinnedMeshes) {
    if (sm.skeleton) oldSkeletons.add(sm.skeleton);

    // Check if this mesh shares the exact same bindMatrix as skinnedMeshes[0]
    const sameBind = sm.bindMatrix.equals(firstBindMatrix);
    if (sameBind) {
      sm.bind(sharedSkeleton, sm.bindMatrix);
    } else {
      const customInverses: THREE.Matrix4[] = [
        ...sm.skeleton.boneInverses.map((m) => m.clone()),
        ...injectedBones.map((b) => new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(sm.bindMatrix)),
      ];
      sm.bind(new THREE.Skeleton(expandedBones, customInverses), sm.bindMatrix);
    }

    // Apply cached Laplacian-smoothed & twist-distributed skin weights to body & kit meshes!
    const origMat = Array.isArray(sm.material) ? sm.material[0] : sm.material;
    const matName = origMat?.name ?? '';
    if (SMOOTH_TARGET_MATS.has(matName)) {
      const cacheKey = `${sm.geometry.uuid}:${expandedBones.length}`;
      let refined = refinedGeoCache.get(cacheKey);
      if (!refined) {
        refined = buildRefinedGeometry(sm.geometry, matName, boneNameToIdx);
        refinedGeoCache.set(cacheKey, refined);
      }
      sm.geometry = refined;
    }
  }

  // Cleanly dispose superseded 53-bone GPU textures
  oldSkeletons.forEach((sk) => sk.dispose());
}
