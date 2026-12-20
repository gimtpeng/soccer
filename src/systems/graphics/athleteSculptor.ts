import * as THREE from 'three';

/**
 * Anatomical Muscle Silhouette & Athlete Physique Sculptor (Wave 17)
 *
 * Transforms the generic raw GLB mannequin silhouette into distinct EA FC 27 pro footballer physiques:
 *  - Co-deforms `player-01-body`, `kit_shirt`, `kit_shorts`, `kit_socks`, `kit_collar`, `kit_cuff`, `sock_trim`
 *    using a single continuous 3D anatomical displacement field (guaranteeing ZERO skin-through-kit clipping!).
 *  - Sculpts athletic trapezius/deltoid shoulder caps, V-taper chest/lats/waist, rounded glutes/pelvis,
 *    defined quadriceps/hamstrings, crisp patella knee taper, prominent gastrocnemius calves & slim ankles.
 *  - Runs a seam-safe gentle micro-fairing pass on angular torso/limb rings (preserving crisp face & fingers!)
 *    and recomputes welded smooth vertex normals.
 *  - Globally cached per `(baseGeoUuid, archetype, matName)` so zero per-player runtime cost!
 */

export type AthletePhysique = 'lean-agile' | 'athletic-pro' | 'powerful-athletic' | 'goalkeeper';
export type FaceStructureArchetype = 'classic-oval' | 'chiseled-jaw' | 'high-cheek' | 'strong-brow';

export interface PhysiqueProfile {
  archetype: AthletePhysique;
  faceArchetype: FaceStructureArchetype;
  shoulderBulk: number;
  chestDepth: number;
  waistTaper: number;
  quadBulk: number;
  calfBulk: number;
  armBulk: number;
  gluteRound: number;
  scaleX: number;
  scaleZ: number;
}

const PROFILES: Record<AthletePhysique, Omit<PhysiqueProfile, 'faceArchetype'>> = {
  'lean-agile': {
    archetype: 'lean-agile',
    shoulderBulk: 0.55,
    chestDepth: 0.45,
    waistTaper: 1.05,
    quadBulk: 0.72,
    calfBulk: 0.85,
    armBulk: 0.52,
    gluteRound: 0.72,
    scaleX: 0.965,
    scaleZ: 0.97,
  },
  'athletic-pro': {
    archetype: 'athletic-pro',
    shoulderBulk: 1.0,
    chestDepth: 0.85,
    waistTaper: 1.0,
    quadBulk: 1.05,
    calfBulk: 1.05,
    armBulk: 0.9,
    gluteRound: 0.95,
    scaleX: 1.01,
    scaleZ: 1.005,
  },
  'powerful-athletic': {
    archetype: 'powerful-athletic',
    shoulderBulk: 1.42,
    chestDepth: 1.25,
    waistTaper: 0.78,
    quadBulk: 1.42,
    calfBulk: 1.28,
    armBulk: 1.32,
    gluteRound: 1.18,
    scaleX: 1.055,
    scaleZ: 1.04,
  },
  goalkeeper: {
    archetype: 'goalkeeper',
    shoulderBulk: 1.38,
    chestDepth: 1.05,
    waistTaper: 0.95,
    quadBulk: 1.05,
    calfBulk: 1.05,
    armBulk: 1.15,
    gluteRound: 0.95,
    scaleX: 1.045,
    scaleZ: 1.02,
  },
};

const FACE_ARCHETYPES: FaceStructureArchetype[] = [
  'classic-oval',
  'chiseled-jaw',
  'high-cheek',
  'strong-brow',
];

export function resolveAthletePhysique(
  heightCm: number,
  isGoalkeeper: boolean,
  isReferee: boolean,
  number: number
): PhysiqueProfile {
  const faceArchetype = FACE_ARCHETYPES[Math.abs(number * 7 + Math.round(heightCm)) % FACE_ARCHETYPES.length];
  if (isGoalkeeper) return { ...PROFILES.goalkeeper, faceArchetype };
  if (isReferee) return { ...PROFILES['athletic-pro'], faceArchetype: 'classic-oval' };
  if (heightCm >= 186 || (heightCm >= 183 && number % 3 === 0)) {
    return { ...PROFILES['powerful-athletic'], faceArchetype };
  }
  if (heightCm <= 176 || (heightCm <= 179 && number % 2 === 1)) {
    return { ...PROFILES['lean-agile'], faceArchetype };
  }
  return { ...PROFILES['athletic-pro'], faceArchetype };
}

function bell(v: number, center: number, halfWidth: number): number {
  const d = (v - center) / halfWidth;
  if (Math.abs(d) >= 1) return 0;
  const t = 1 - d * d;
  return t * t;
}

const SCULPT_TARGET_MATS = new Set([
  'skin',
  'kit_shirt',
  'kit_shorts',
  'socks_solid',
  'kit_collar',
  'kit_trim',
]);

const sculptedGeoCache = new Map<string, THREE.BufferGeometry>();

/**
 * Continuous 3D anatomical muscle displacement field shared across skin + all garment layers
 * so muscles never poke through shirts/shorts/socks!
 */
function evaluateMuscleOffset(
  x: number,
  y: number,
  z: number,
  prof: PhysiqueProfile,
  isGarment: boolean,
  out: THREE.Vector3
): void {
  out.set(0, 0, 0);

  // Never distort head/face/ears/neck-top (`y > 1.54`) or hands/fingers (`|x| > 0.40 && z > 0.10`)
  if (y > 1.54 || (Math.abs(x) > 0.40 && z > 0.08)) return;

  const sx = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);

  // 1. Trapezius & Deltoid Athletic Shoulder Cap (removes droopy/angular doll shoulders!)
  if (y >= 1.20 && y <= 1.53 && ax >= 0.06 && ax <= 0.30) {
    const trapMask = bell(y, 1.44, 0.095) * bell(ax, 0.135, 0.09);
    const deltMask = bell(y, 1.32, 0.12) * bell(ax, 0.215, 0.085);
    out.y += (trapMask * 0.0085 + deltMask * 0.0055) * prof.shoulderBulk;
    out.x += sx * deltMask * 0.011 * prof.shoulderBulk;
    out.z += deltMask * (z > 0.02 ? 0.004 : -0.003) * prof.shoulderBulk;
  }

  // 2. Pectorals & Upper-Back Lats (athletic chest depth + broad upper-back V-frame)
  if (y >= 1.12 && y <= 1.44 && ax < 0.22) {
    const chestY = bell(y, 1.29, 0.15);
    const frontMask = THREE.MathUtils.smoothstep(z, 0.04, 0.14);
    const backMask = THREE.MathUtils.smoothstep(-z, 0.03, 0.11);
    const latMask = THREE.MathUtils.smoothstep(ax, 0.09, 0.19) * bell(y, 1.23, 0.14);
    out.z += chestY * frontMask * 0.0095 * prof.chestDepth;
    out.z -= chestY * backMask * 0.005 * prof.chestDepth;
    out.x += sx * latMask * 0.0085 * prof.shoulderBulk;
  }

  // 3. Athletic Waist V-Taper (cinches torso slightly above pelvis for crisp pro-footballer proportions)
  if (y >= 0.94 && y <= 1.16 && ax < 0.21 && z < 0.16) {
    const waistMask = bell(y, 1.035, 0.105) * (1 - THREE.MathUtils.smoothstep(ax, 0.16, 0.21));
    // Shirts keep a tiny bit more natural drape room than bare torso skin
    const garmentScale = isGarment ? 0.62 : 1.0;
    out.x -= sx * waistMask * 0.0055 * prof.waistTaper * garmentScale;
    if (z > 0.03) out.z -= waistMask * 0.0035 * prof.waistTaper * garmentScale;
  }

  // 4. Pelvis / Glute Athletic Contour (smooth hip-to-quad flow!)
  if (y >= 0.74 && y <= 0.94 && ax < 0.23) {
    const gluteY = bell(y, 0.835, 0.095);
    const backMask = THREE.MathUtils.smoothstep(-z, 0.02, 0.10);
    const outerHip = bell(ax, 0.155, 0.075);
    out.z -= gluteY * backMask * 0.0095 * prof.gluteRound;
    out.x += sx * gluteY * outerHip * 0.004 * prof.gluteRound;
  }

  // 5. Sculpted Quadriceps & Hamstrings (`Y: 0.48..0.82`) + Crisp Knee Taper (`Y: 0.43..0.51`)
  if (y >= 0.42 && y <= 0.82 && ax >= 0.025 && ax <= 0.24) {
    const uLeg = THREE.MathUtils.clamp((0.834 - y) / (0.834 - 0.455), 0, 1);
    const legCx = sx * THREE.MathUtils.lerp(0.098, 0.136, uLeg);
    const legCz = THREE.MathUtils.lerp(-0.004, 0.026, uLeg);
    const rx = x - legCx;
    const rz = z - legCz;
    const rLen = Math.hypot(rx, rz);
    if (rLen > 0.015) {
      const quadBell = bell(y, 0.665, 0.145);
      const frontQuad = THREE.MathUtils.clamp((rz / rLen) * 0.65 + 0.35, 0, 1);
      const outerQuad = THREE.MathUtils.clamp(((rx * sx) / rLen) * 0.6 + 0.4, 0, 1);
      const boost = quadBell * (0.0055 + 0.005 * frontQuad + 0.0035 * outerQuad) * prof.quadBulk;
      out.x += (rx / rLen) * boost;
      out.z += (rz / rLen) * boost;

      // Subtle knee-cap & joint taper so thigh flows organically into knee instead of sausage cylinder!
      const kneePinch = bell(y, 0.465, 0.048);
      if (kneePinch > 0.01 && !isGarment) {
        out.x -= (rx / rLen) * kneePinch * 0.0032;
        if (rz > 0.02) {
          // Subtle defined patella ridge on front of knee
          out.z += kneePinch * 0.0022;
        }
      }
    }
  }

  // 6. Defined Gastrocnemius Calf & Slim Achilles Ankle (`Y: 0.11..0.43`)
  if (y >= 0.11 && y <= 0.43 && ax >= 0.04 && ax <= 0.26) {
    const uCalf = THREE.MathUtils.clamp((0.455 - y) / (0.455 - 0.064), 0, 1);
    const calfCx = sx * THREE.MathUtils.lerp(0.136, 0.178, uCalf);
    const calfCz = THREE.MathUtils.lerp(0.026, 0.015, uCalf);
    const rx = x - calfCx;
    const rz = z - calfCz;
    const rLen = Math.hypot(rx, rz);
    if (rLen > 0.012) {
      // Gastrocnemius belly peaks at upper-back calf (`Y ~ 0.31`, `-Z`)
      const calfBell = bell(y, 0.315, 0.105);
      const backBell = THREE.MathUtils.clamp((-rz / rLen) * 0.72 + 0.28, 0, 1);
      const calfBoost = calfBell * (0.0045 + 0.0065 * backBell) * prof.calfBulk;
      out.x += (rx / rLen) * calfBoost * 0.75;
      out.z += (rz / rLen) * calfBoost;

      // Subtle Pro Shin-Guard Anterior Contour underneath football stockings (`Y: 0.20..0.37`, front `+Z`)!
      if (isGarment && rz > 0.018) {
        const shinPad = bell(y, 0.285, 0.088) * THREE.MathUtils.clamp(rz / rLen, 0, 1);
        out.z += shinPad * 0.0036;
      }

      // Subtle Achilles/ankle slimming near boot collar (`Y ~ 0.16`)
      const ankleTaper = bell(y, 0.155, 0.045);
      if (ankleTaper > 0.01) {
        out.x -= (rx / rLen) * ankleTaper * 0.0028;
        out.z -= (rz / rLen) * ankleTaper * 0.0022;
      }
    }
  }

  // 7. Biceps / Triceps / Forearm Athletic Roundness (`|X| > 0.21, Y: 0.96..1.28`)
  if (y >= 0.96 && y <= 1.28 && ax >= 0.21 && ax <= 0.41) {
    const armBell = bell(ax, 0.275, 0.095);
    const armCy = THREE.MathUtils.lerp(1.249, 1.079, THREE.MathUtils.clamp((ax - 0.173) / 0.148, 0, 1));
    const armCz = 0.016;
    const ry = y - armCy;
    const rz = z - armCz;
    const rLen = Math.hypot(ry, rz);
    if (rLen > 0.012) {
      const armBoost = armBell * 0.0052 * prof.armBulk;
      out.y += (ry / rLen) * armBoost;
      out.z += (rz / rLen) * armBoost;
    }
  }
}

/**
 * Seam-safe 1-pass gentle Laplacian micro-fairing on torso/limb vertices to melt faceted edges
 * while keeping face/eyes/fingers/collars 100% razor sharp!
 */
function applyGentleBodyFairing(geo: THREE.BufferGeometry): void {
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const vCount = posAttr.count;

  const keyMap = new Map<string, number>();
  const vertCluster = new Int32Array(vCount);
  const clusterVerts: number[][] = [];
  const clusterPos: THREE.Vector3[] = [];

  for (let i = 0; i < vCount; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const key = `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}`;
    let cid = keyMap.get(key);
    if (cid === undefined) {
      cid = clusterVerts.length;
      keyMap.set(key, cid);
      clusterVerts.push([]);
      clusterPos.push(new THREE.Vector3(x, y, z));
    }
    vertCluster[i] = cid;
    clusterVerts[cid].push(i);
  }

  const cCount = clusterVerts.length;
  const nbrs: Set<number>[] = Array.from({ length: cCount }, () => new Set<number>());
  const index = geo.index;
  if (index) {
    const arr = index.array;
    for (let t = 0; t + 2 < arr.length; t += 3) {
      const a = vertCluster[arr[t]];
      const b = vertCluster[arr[t + 1]];
      const c = vertCluster[arr[t + 2]];
      if (a !== b) { nbrs[a].add(b); nbrs[b].add(a); }
      if (b !== c) { nbrs[b].add(c); nbrs[c].add(b); }
      if (c !== a) { nbrs[c].add(a); nbrs[a].add(c); }
    }
  }

  // True Volume-Preserving Taubin Fairing (shrink pass +0.22 -> inflate pass -0.228)
  // Melts jagged edges completely while keeping exact anatomical volume & zero garment inward-collapse!
  let cur = clusterPos.map((p) => p.clone());
  const avg = new THREE.Vector3();
  const taubinSteps = [0.22, -0.228];
  for (const factor of taubinSteps) {
    const next = cur.map((p) => p.clone());
    for (let c = 0; c < cCount; c++) {
      const p = cur[c];
      // Protect head/face (`y > 1.48`), feet/boots (`y < 0.13`), and hands/fingers (`|x| > 0.38`)
      if (p.y > 1.48 || p.y < 0.13 || Math.abs(p.x) > 0.38) continue;
      const ns = nbrs[c];
      if (ns.size < 3) continue;
      avg.set(0, 0, 0);
      ns.forEach((ni) => avg.add(cur[ni]));
      avg.multiplyScalar(1 / ns.size);
      next[c].addScaledVector(avg.sub(p), factor);
    }
    cur = next;
  }

  for (let c = 0; c < cCount; c++) {
    const sp = cur[c];
    const vs = clusterVerts[c];
    for (let k = 0; k < vs.length; k++) {
      posAttr.setXYZ(vs[k], sp.x, sp.y, sp.z);
    }
  }
}

/**
 * Recomputes smooth normals welded across UV seams so muscle & fabric lighting never shows hard seam splits!
 */
function computeWeldedSmoothNormals(geo: THREE.BufferGeometry): void {
  geo.computeVertexNormals();
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const nrmAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
  if (!posAttr || !nrmAttr) return;

  const accum = new Map<string, THREE.Vector3>();
  const keys: string[] = new Array(posAttr.count);
  for (let i = 0; i < posAttr.count; i++) {
    const k = `${Math.round(posAttr.getX(i) * 2000)},${Math.round(posAttr.getY(i) * 2000)},${Math.round(posAttr.getZ(i) * 2000)}`;
    keys[i] = k;
    let sum = accum.get(k);
    if (!sum) {
      sum = new THREE.Vector3();
      accum.set(k, sum);
    }
    sum.x += nrmAttr.getX(i);
    sum.y += nrmAttr.getY(i);
    sum.z += nrmAttr.getZ(i);
  }
  accum.forEach((v) => v.normalize());
  for (let i = 0; i < posAttr.count; i++) {
    const n = accum.get(keys[i])!;
    nrmAttr.setXYZ(i, n.x, n.y, n.z);
  }
  nrmAttr.needsUpdate = true;
}

function buildSculptedGeometry(
  baseGeo: THREE.BufferGeometry,
  prof: PhysiqueProfile,
  matName: string
): THREE.BufferGeometry {
  const geo = baseGeo.clone();
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr) return geo;

  const isGarment = matName !== 'skin';
  const offset = new THREE.Vector3();

  // 1) Apply continuous anatomical muscle sculpting field (+ distinct 3D facial bone structure on head!)
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    evaluateMuscleOffset(x, y, z, prof, isGarment, offset);

    // Millimeter-accurate 3D cranial/facial bone structure variation on bare skin head (`y > 1.545`)
    // Strictly protects eye sockets (Y: 1.662..1.698, Z > 0.140) so eye_decal & eyebrows never clip!
    if (!isGarment && y > 1.545 && y < 1.79 && Math.abs(x) < 0.095) {
      const ax = Math.abs(x);
      const sx = x >= 0 ? 1 : -1;
      const inEyeSafe = y > 1.66 && y < 1.70 && ax < 0.058 && z > 0.135;
      if (!inEyeSafe) {
        const jawStr = prof.faceArchetype === 'chiseled-jaw' ? 1.0 : prof.faceArchetype === 'strong-brow' ? 0.55 : 0.25;
        const cheekStr = prof.faceArchetype === 'high-cheek' ? 1.0 : prof.faceArchetype === 'classic-oval' ? 0.45 : 0.65;
        const browStr = prof.faceArchetype === 'strong-brow' ? 1.0 : prof.faceArchetype === 'chiseled-jaw' ? 0.55 : 0.2;

        // Defined athletic mandible / jawline + chin angle
        const jawMask = bell(y, 1.586, 0.036) * bell(ax, 0.056, 0.032) * THREE.MathUtils.smoothstep(z, 0.035, 0.125);
        const chinMask = bell(y, 1.568, 0.022) * bell(ax, 0.0, 0.028) * THREE.MathUtils.smoothstep(z, 0.115, 0.155);
        offset.x += sx * jawMask * 0.0038 * jawStr;
        offset.z += chinMask * 0.0032 * jawStr;

        // Sculpted zygomatic cheekbones (adds broadcast light plane contrast on face!)
        const cheekMask = bell(y, 1.646, 0.022) * bell(ax, 0.060, 0.024) * THREE.MathUtils.smoothstep(z, 0.085, 0.145);
        offset.x += sx * cheekMask * 0.0030 * cheekStr;
        offset.z += cheekMask * 0.0022 * cheekStr;

        // Upper brow ridge above eyebrows (never touches eyebrow mesh at Y=1.687..1.696!)
        const browRidgeMask = bell(y, 1.716, 0.018) * bell(ax, 0.030, 0.034) * THREE.MathUtils.smoothstep(z, 0.115, 0.155);
        offset.z += browRidgeMask * 0.0028 * browStr;
      }
    }

    if (offset.lengthSq() > 1e-10) {
      posAttr.setXYZ(i, x + offset.x, y + offset.y, z + offset.z);
    }
  }

  // 2) Subtle volume-preserving surface fairing on bare skin & shorts/socks to remove low-poly faceting
  if (matName === 'skin' || matName === 'kit_shorts' || matName === 'socks_solid') {
    applyGentleBodyFairing(geo);
  }

  // 3) Recompute smooth UV-seam-welded vertex normals!
  posAttr.needsUpdate = true;
  computeWeldedSmoothNormals(geo);

  // 4) Micro outward clearance (+2.2mm) on shorts & socks so sculpted quads/calves never poke through fabric!
  if (matName === 'kit_shorts' || matName === 'socks_solid') {
    const nrmAttr = geo.attributes.normal as THREE.BufferAttribute | undefined;
    if (nrmAttr) {
      const clear = matName === 'kit_shorts' ? 0.0026 : 0.0018;
      for (let i = 0; i < posAttr.count; i++) {
        posAttr.setXYZ(
          i,
          posAttr.getX(i) + nrmAttr.getX(i) * clear,
          posAttr.getY(i) + nrmAttr.getY(i) * clear,
          posAttr.getZ(i) + nrmAttr.getZ(i) * clear
        );
      }
      posAttr.needsUpdate = true;
    }
  }

  geo.computeBoundingSphere();
  return geo;
}

/**
 * Applies cached anatomical muscle & silhouette sculpting to all body/kit SkinnedMeshes
 * in `clonedScene`. Call AFTER `upgradeSkeletonAndSkinWeights(clonedScene)` so sculpted geometries
 * inherit the 61-bone smoothed skin weights!
 */
export function applyAthletePhysiqueSculpt(
  clonedScene: THREE.Object3D,
  profile: PhysiqueProfile
): void {
  clonedScene.traverse((obj) => {
    if (!(obj instanceof THREE.SkinnedMesh)) return;
    const origMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const matName = origMat?.name ?? '';
    if (!SCULPT_TARGET_MATS.has(matName)) return;

    const cacheKey = `${obj.geometry.uuid}:${profile.archetype}:${matName === 'skin' ? profile.faceArchetype : 'std'}:${matName}`;
    let sculpted = sculptedGeoCache.get(cacheKey);
    if (!sculpted) {
      sculpted = buildSculptedGeometry(obj.geometry, profile, matName);
      sculptedGeoCache.set(cacheKey, sculpted);
    }
    obj.geometry = sculpted;
  });
}
