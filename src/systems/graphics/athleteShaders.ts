import * as THREE from 'three';
import { FacialUniforms, SKIN_FACIAL_EXPR_VERTEX_SNIPPET } from './facialRig';
import { GlbMotionUniforms } from './glbFootballer';

/**
 * Broadcast AAA Athlete PBR Shader Suite (Wave 20)
 *
 * Implements Frostbite / EA FC 27-inspired real-time material physics cleanly via Three.js `onBeforeCompile`
 * (zero post-processing passes, 100% flicker-free native WebGL2 MSAA):
 *  1) Skin Subsurface Scattering (SSS): warm crimson-orange hemoglobin wrap bleed across shadow terminators
 *     and thin translucent zones (ears, nose, cheeks, fingers).
 *  2) Dynamic Match Sweat & Rain Wetness: smoothly lowers skin roughness & boosts forehead/shoulder/calf
 *     floodlight sweat glint as match fatigue & rain build up.
 *  3) Stadium Floodlight Rim Backlight: crisp grazing-angle silhouette separation against stands & turf.
 *  4) Emerald Grass Bounce Light: physically grounded upward pitch reflection illuminating underside of
 *     chin, jaw, arms, shorts, calves & boots so athletes never look "pasted" onto the field.
 */

let cachedSkinPoreNormal: THREE.CanvasTexture | null = null;

/** Subtle procedural skin micro-pore & facial texture bump map (prevents plastic mannequin smoothness!) */
export function getSkinMicroBumpTexture(): THREE.CanvasTexture {
  if (cachedSkinPoreNormal) return cachedSkinPoreNormal;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  let seed = 0x51a7f319;
  for (let i = 0; i < s * s; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const n = (seed >>> 24) / 255;
    // Fine organic micro-grain centered tightly around mid-grey 128
    const v = Math.round(112 + n * 32);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  cachedSkinPoreNormal = tex;
  return tex;
}

export interface AthleteSkinStyleUniforms {
  uLongSleeve: { value: number };        // 0 = short sleeve, 1 = pro compression long sleeve / GK sleeve
  uSleeveColor: { value: THREE.Color };  // Club primary/thermal sleeve color
  uFadeHairColor: { value: THREE.Color };
  uHairFadeAmt: { value: number };       // 0..1 modern football temple/nape skin-fade taper
  uStubbleAmt: { value: number };        // 0..1 crisp 5-o'clock jawline stubble shading
}

export function createAthleteSkinStyleUniforms(
  sleeveHex: string,
  hairHex: string,
  longSleeve: boolean,
  hairFadeAmt: number,
  stubbleAmt: number
): AthleteSkinStyleUniforms {
  return {
    uLongSleeve: { value: longSleeve ? 1.0 : 0.0 },
    uSleeveColor: { value: new THREE.Color(sleeveHex) },
    uFadeHairColor: { value: new THREE.Color(hairHex) },
    uHairFadeAmt: { value: hairFadeAmt },
    uStubbleAmt: { value: stubbleAmt },
  };
}

/**
 * Unified AAA Footballer Skin Shader:
 *  - Dynamic facial expression vertex morphs (roar / strain / agony)
 *  - Melanin-calibrated Pre-Integrated Subsurface Scattering (SSS) warm wrap light
 *  - Modern football temple/nape skin-fade hairline & jawline 5-o'clock stubble shading
 *  - Zero-clipping 61-bone skinned Long-Sleeve Compression Baselayer / GK full sleeves
 *  - Dynamic sweat/rain roughness & specular micro-sheen
 *  - Stadium floodlight Fresnel rim + upward green grass bounce light
 */
export function patchAthleteSkinShader(
  mat: THREE.MeshPhysicalMaterial,
  facialUniforms: FacialUniforms,
  motionUniforms: GlbMotionUniforms,
  skinStyleUniforms: AthleteSkinStyleUniforms
): void {
  mat.customProgramCacheKey = () => 'glb-athlete-skin-sss-v5';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uExprRoar = facialUniforms.uExprRoar;
    shader.uniforms.uExprStrain = facialUniforms.uExprStrain;
    shader.uniforms.uExprAgony = facialUniforms.uExprAgony;
    shader.uniforms.uWetness = motionUniforms.uWetness;
    shader.uniforms.uMuscleFlex = motionUniforms.uMuscleFlex;
    shader.uniforms.uLongSleeve = skinStyleUniforms.uLongSleeve;
    shader.uniforms.uSleeveColor = skinStyleUniforms.uSleeveColor;
    shader.uniforms.uFadeHairColor = skinStyleUniforms.uFadeHairColor;
    shader.uniforms.uHairFadeAmt = skinStyleUniforms.uHairFadeAmt;
    shader.uniforms.uStubbleAmt = skinStyleUniforms.uStubbleAmt;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vBodyH;
        varying vec3 vBindPosSkin;
        varying vec3 vWorldNormSkin;
        varying float vFlexMask;
        uniform float uExprRoar;
        uniform float uExprStrain;
        uniform float uExprAgony;
        uniform float uMuscleFlex;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBodyH = position.y;
        vBindPosSkin = position;
        // Real-time Dynamic Muscle Flex Tension Bulge on quads, calves & arms during explosive exertion!
        float mFlex = clamp(uMuscleFlex, 0.0, 1.0);
        float quadZone = exp(-pow((position.y - 0.63) / 0.085, 2.0)) * smoothstep(0.03, 0.09, abs(position.x));
        float calfZone = exp(-pow((position.y - 0.31) / 0.075, 2.0)) * smoothstep(0.05, 0.12, abs(position.x));
        float armZone = exp(-pow((abs(position.x) - 0.285) / 0.075, 2.0)) * smoothstep(0.95, 1.12, position.y) * smoothstep(1.36, 1.22, position.y);
        vFlexMask = clamp((quadZone + calfZone + armZone) * mFlex, 0.0, 1.0);
        if (vFlexMask > 0.01) {
          transformed += objectNormal * (vFlexMask * 0.0028);
        }
        ${SKIN_FACIAL_EXPR_VERTEX_SNIPPET}`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWorldNormSkin = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vBodyH;
        varying vec3 vBindPosSkin;
        varying vec3 vWorldNormSkin;
        varying float vFlexMask;
        uniform float uWetness;
        uniform float uExprRoar;
        uniform float uLongSleeve;
        uniform vec3 uSleeveColor;
        uniform vec3 uFadeHairColor;
        uniform float uHairFadeAmt;
        uniform float uStubbleAmt;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // 1. Natural facial capillary warmth (cheeks/nose/ears) + orbital eye-socket AO + lip/mouth realism!
        float faceZone = smoothstep(1.55, 1.62, vBodyH) * smoothstep(1.74, 1.66, vBodyH);
        float cheekFlush = faceZone * smoothstep(0.08, 0.145, vBindPosSkin.z) * smoothstep(0.082, 0.025, abs(vBindPosSkin.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 0.94, 0.92), cheekFlush * 0.42);
        // Subtle recessed orbital eye-socket & brow underside shadow AO (grounds eyes realistically inside skull!)
        float eyeSocketAo = exp(-pow((vBodyH - 1.676) / 0.018, 2.0))
                          * exp(-pow((abs(vBindPosSkin.x) - 0.034) / 0.024, 2.0))
                          * smoothstep(0.115, 0.155, vBindPosSkin.z);
        diffuseColor.rgb *= (1.0 - eyeSocketAo * 0.24);
        // Natural healthy lip coloration + darkened oral cavity when roaring in celebration!
        float lipMask = exp(-pow((vBodyH - 1.613) / 0.011, 2.0))
                      * smoothstep(0.032, 0.012, abs(vBindPosSkin.x))
                      * smoothstep(0.125, 0.152, vBindPosSkin.z);
        vec3 naturalLip = diffuseColor.rgb * vec3(1.04, 0.74, 0.72);
        diffuseColor.rgb = mix(diffuseColor.rgb, naturalLip, lipMask * 0.45);
        if (uExprRoar > 0.25) {
          float mouthCavity = exp(-pow((vBodyH - 1.609) / 0.0085, 2.0))
                            * smoothstep(0.024, 0.007, abs(vBindPosSkin.x))
                            * smoothstep(0.132, 0.154, vBindPosSkin.z);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.09, 0.09), mouthCavity * clamp(uExprRoar, 0.0, 1.0) * 0.78);
        }
        // Subtle under-chin & sternocleidomastoid neck collarbone cavity ambient occlusion
        float neckAo = exp(-pow((vBodyH - 1.545) / 0.042, 2.0)) * smoothstep(0.13, 0.05, vBindPosSkin.z);
        diffuseColor.rgb *= (1.0 - neckAo * 0.22);
        // Subtle flexed muscle striation contour contrast
        diffuseColor.rgb *= (1.0 + vFlexMask * 0.045);

        // 2. Authentic Modern Football Skin-Fade Temple & Nape Taper Shading
        if (uHairFadeAmt > 0.01 && vBodyH > 1.61 && abs(vBindPosSkin.x) < 0.098) {
          float crownFade = smoothstep(1.69, 1.755, vBodyH);
          float napeFade = smoothstep(1.62, 1.71, vBodyH) * smoothstep(0.068, 0.012, vBindPosSkin.z);
          float fadeMask = clamp(max(crownFade, napeFade), 0.0, 1.0) * smoothstep(0.145, 0.105, vBindPosSkin.z);
          float hairGrain = 0.85 + 0.15 * sin(vBindPosSkin.x * 260.0 + vBindPosSkin.y * 240.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uFadeHairColor * hairGrain, fadeMask * uHairFadeAmt * 0.62);
        }

        // 3. Subtle 5-O'Clock Jawline, Chin & Upper-Lip Stubble Shading (photographic close-up realism!)
        if (uStubbleAmt > 0.01 && vBodyH > 1.555 && vBodyH < 1.642 && vBindPosSkin.z > 0.062) {
          float jawLine = smoothstep(1.558, 1.588, vBodyH) * smoothstep(1.638, 1.612, vBodyH);
          float frontFace = smoothstep(0.068, 0.115, vBindPosSkin.z) * smoothstep(0.072, 0.042, abs(vBindPosSkin.x));
          float stubNoise = 0.78 + 0.22 * sin(vBindPosSkin.x * 310.0) * cos(vBindPosSkin.y * 290.0);
          float stubMask = jawLine * frontFace * uStubbleAmt * 0.34 * stubNoise;
          diffuseColor.rgb = mix(diffuseColor.rgb, uFadeHairColor * 0.85, stubMask);
        }

        // 4. Zero-Clipping 61-Bone Skinned Compression Long Sleeve / GK Full-Length Jersey Sleeve!
        float sleeveMask = 0.0;
        if (uLongSleeve > 0.5 && vBodyH > 0.90 && vBodyH < 1.36 && abs(vBindPosSkin.x) > 0.23) {
          float distFromWrist = length(vec2(abs(vBindPosSkin.x) - 0.438, vBindPosSkin.z - 0.175));
          float aboveWrist = smoothstep(0.042, 0.062, distFromWrist);
          float outsideTorso = smoothstep(0.24, 0.285, abs(vBindPosSkin.x));
          sleeveMask = aboveWrist * outsideTorso;
          if (sleeveMask > 0.01) {
            float compWeave = 0.95 + 0.05 * sin(vBindPosSkin.x * 160.0 + vBodyH * 140.0);
            float cuffSeam = exp(-pow((distFromWrist - 0.058) / 0.008, 2.0)) * 0.18;
            vec3 slCol = uSleeveColor * compWeave * (1.0 - cuffSeam) * mix(1.0, 0.84, clamp(uWetness, 0.0, 1.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, slCol, sleeveMask);
          }
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        // Dynamic match sweat + forehead T-zone oil + muscle tension highlight (matte 0.74 on long sleeves!)
        float sweatMask = smoothstep(0.15, 1.72, vBodyH);
        float tZone = smoothstep(1.62, 1.72, vBodyH) * smoothstep(0.05, 0.015, abs(vBindPosSkin.x)) * smoothstep(0.11, 0.16, vBindPosSkin.z);
        float skinRough = clamp(
          roughnessFactor * mix(1.0, 0.44, clamp(uWetness, 0.0, 1.0) * sweatMask) - tZone * 0.09 - vFlexMask * 0.06,
          0.14,
          0.85
        );
        roughnessFactor = mix(skinRough, 0.74, sleeveMask);`
      )
      .replace(
        '#include <dithering_fragment>',
        `{
          vec3 sViewDir = normalize(vViewPosition);
          vec3 sNorm = normalize(normal);
          float ndotv = max(dot(sNorm, sViewDir), 0.0);
          float fresnel = pow(1.0 - ndotv, 2.7);
          float bareSkin = 1.0 - sleeveMask;

          // 1. Melanin-Calibrated Pre-Integrated Skin Subsurface Scattering (only on bare skin!)
          float skinLuma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
          vec3 sssSpectrum = mix(vec3(0.74, 0.23, 0.11), vec3(0.92, 0.31, 0.18), smoothstep(0.12, 0.62, skinLuma));
          float wrapTerm = clamp(1.0 - abs(ndotv - 0.34) * 2.2, 0.0, 1.0);
          float faceBoost = smoothstep(1.38, 1.66, vBodyH) * 0.48 + 0.52;
          gl_FragColor.rgb += (sssSpectrum * diffuseColor.rgb) * (wrapTerm * 0.17 + fresnel * 0.20) * faceBoost * bareSkin;

          // 2. Dynamic Sweat / Rain Stadium Specular Micro-Glint
          float wetAmt = clamp(uWetness, 0.0, 1.0);
          float sweatGlint = pow(max(0.0, sNorm.y * 0.65 + sNorm.z * 0.35), 4.0) * (0.04 + wetAmt * 0.15) * bareSkin;
          gl_FragColor.rgb += vec3(0.95, 0.97, 1.0) * (sweatGlint + fresnel * wetAmt * 0.12);

          // 3. Stadium Floodlight Silhouette Rim + Upward Emerald Grass Bounce Light
          vec3 wN = normalize(vWorldNormSkin);
          float grassBounce = clamp(-wN.y * 0.65 + 0.25, 0.0, 1.0) * smoothstep(1.78, 0.15, vBodyH);
          gl_FragColor.rgb += vec3(0.07, 0.23, 0.09) * diffuseColor.rgb * grassBounce * 0.35;
          gl_FragColor.rgb += vec3(0.78, 0.87, 1.0) * fresnel * 0.12;
        }
        #include <dithering_fragment>`
      );
  };
}

/**
 * Adds subtle stadium floodlight rim backlight + upward emerald turf bounce light to socks, boots & kit trim
 * so the lower athlete body integrates organically with the stadium grass!
 */
export function patchAthleteBounceAndRimShader(
  mat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial,
  motionUniforms: GlbMotionUniforms,
  tag: string,
  bounceStrength = 0.28,
  rimStrength = 0.14
): void {
  mat.customProgramCacheKey = () => `glb-athlete-bounce-rim-${tag}-v2`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = motionUniforms.uWetness;
    shader.uniforms.uDirt = motionUniforms.uDirt;
    shader.uniforms.uBounceStr = { value: bounceStrength };
    shader.uniforms.uRimStr = { value: rimStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldNormGarment;
        varying float vGarmentH;
        varying vec3 vGarmentBindPos;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vGarmentH = position.y;
        vGarmentBindPos = position;
        vWorldNormGarment = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldNormGarment;
        varying float vGarmentH;
        varying vec3 vGarmentBindPos;
        uniform float uWetness;
        uniform float uDirt;
        uniform float uBounceStr;
        uniform float uRimStr;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Localized mud & grass splatter on lower socks & boots during rainy/late matches!
        if (uDirt > 0.01) {
          float gNoise = sin(vGarmentBindPos.x * 48.0 + vGarmentBindPos.y * 36.0) * cos(vGarmentBindPos.z * 44.0);
          float gSplatter = smoothstep(-0.15, 0.55, gNoise + 0.28) * smoothstep(0.56, 0.08, vGarmentH);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.28, 0.21, 0.12), clamp(uDirt * gSplatter * 0.72, 0.0, 0.65));
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `{
          vec3 gView = normalize(vViewPosition);
          float gFresnel = pow(1.0 - max(dot(normalize(normal), gView), 0.0), 2.8);
          vec3 gWN = normalize(vWorldNormGarment);
          float gBounce = clamp(-gWN.y * 0.72 + 0.22, 0.0, 1.0) * smoothstep(1.55, 0.02, vGarmentH);
          gl_FragColor.rgb += vec3(0.08, 0.25, 0.10) * diffuseColor.rgb * gBounce * uBounceStr;
          gl_FragColor.rgb += vec3(0.78, 0.88, 1.0) * gFresnel * (uRimStr + clamp(uWetness, 0.0, 1.0) * 0.08);
        }
        #include <dithering_fragment>`
      );
  };
}
