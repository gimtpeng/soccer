import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { HALF_LENGTH, HALF_WIDTH, PITCH_LENGTH, PITCH_WIDTH } from '../physics/ballPhysics';
import { stadiumFx } from '../stadiumFx';
import { TimeOfDay, WeatherCondition } from '../../types/game';

interface RealisticGrassProps {
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
}

const GRASS_BLADE_COUNT = 18000;
let cachedBladeGeometry: THREE.InstancedBufferGeometry | null = null;

function getSharedBladeGeometry(): THREE.InstancedBufferGeometry {
  if (cachedBladeGeometry) return cachedBladeGeometry;
  const geo = createBladeGeometry();
  cachedBladeGeometry = geo;
  return geo;
}

function createBladeGeometry(): THREE.InstancedBufferGeometry {
  const geo = new THREE.InstancedBufferGeometry();

  // 3-segment gracefully tapered curved grass blade (7 vertices, 5 triangles)
  const positions = new Float32Array([
    -0.038, 0.0, 0.0,  // 0: base left
    0.038, 0.0, 0.0,  // 1: base right
    -0.030, 0.040, 0.0,  // 2: seg 1 left
    0.030, 0.040, 0.0,  // 3: seg 1 right
    -0.018, 0.082, 0.0,  // 4: seg 2 left
    0.018, 0.082, 0.0,  // 5: seg 2 right
    0.0, 0.125, 0.0,  // 6: pointed tip
  ]);

  const heights = new Float32Array([0.0, 0.0, 0.32, 0.32, 0.68, 0.68, 1.0]);

  const indices = new Uint16Array([
    0, 1, 2,
    2, 1, 3,
    2, 3, 4,
    4, 3, 5,
    4, 5, 6,
  ]);

  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));

  // Per-instance attributes
  const offsets = new Float32Array(GRASS_BLADE_COUNT * 3);
  const scales = new Float32Array(GRASS_BLADE_COUNT);
  const rots = new Float32Array(GRASS_BLADE_COUNT);
  const seeds = new Float32Array(GRASS_BLADE_COUNT);
  const stripes = new Float32Array(GRASS_BLADE_COUNT);

  // Deterministic Halton-like quasi-random spread across the entire pitch
  let seedState = 133791;
  const rand = () => {
    seedState = (seedState * 1664525 + 1013904223) >>> 0;
    return seedState / 4294967296;
  };

  let idx = 0;
  for (let i = 0; i < GRASS_BLADE_COUNT; i++) {
    const x = (rand() - 0.5) * (PITCH_LENGTH + 4.8);
    const z = (rand() - 0.5) * (PITCH_WIDTH + 3.6);

    // Naturally sparser turf right inside worn 6-yard goalkeeper goalmouths
    const inWornBox =
      (Math.abs(Math.abs(x) - (HALF_LENGTH - 1.5)) < 2.2 && Math.abs(z) < 4.5 && rand() < 0.65);
    const fx = inWornBox ? (rand() - 0.5) * (PITCH_LENGTH - 12) : x;

    // Avoid obscuring crisp white pitch boundary/center chalk lines directly
    const onLine =
      Math.abs(fx) < 0.16 ||
      Math.abs(Math.abs(fx) - HALF_LENGTH) < 0.18 ||
      Math.abs(Math.abs(z) - HALF_WIDTH) < 0.18;

    offsets[idx * 3] = fx;
    offsets[idx * 3 + 1] = 0.022;
    offsets[idx * 3 + 2] = z;

    scales[idx] = onLine ? 0.42 : 0.78 + rand() * 0.68;
    rots[idx] = rand() * Math.PI * 2;
    seeds[idx] = rand();

    const stripeBand = Math.floor(((fx + HALF_LENGTH) / PITCH_LENGTH) * 18);
    stripes[idx] = stripeBand % 2 === 0 ? 1.0 : 0.0;
    idx++;
  }

  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3));
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scales, 1));
  geo.setAttribute('aRot', new THREE.InstancedBufferAttribute(rots, 1));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  geo.setAttribute('aStripe', new THREE.InstancedBufferAttribute(stripes, 1));
  geo.instanceCount = GRASS_BLADE_COUNT;
  return geo;
}

const VERTEX_SHADER = /* glsl */ `
  attribute float aHeight;
  attribute vec3 aOffset;
  attribute float aScale;
  attribute float aRot;
  attribute float aSeed;
  attribute float aStripe;

  uniform float uTime;
  uniform float uWindStrength;
  uniform vec3 uBallPos;
  uniform vec2 uPlayerPos;

  varying float vHeight;
  varying float vStripe;
  varying float vSeed;
  varying float vWindCatch;

  void main() {
    vHeight = aHeight;
    vStripe = aStripe;
    vSeed = aSeed;

    // Local blade scale + yaw orientation
    vec3 localPos = position;
    localPos.x *= (0.85 + aSeed * 0.45);
    localPos.y *= aScale;

    float c = cos(aRot);
    float s = sin(aRot);
    vec3 rotPos = vec3(
      localPos.x * c - localPos.z * s,
      localPos.y,
      localPos.x * s + localPos.z * c
    );

    // Natural quadratic arch + alternating mower-roller directional lay!
    float bendFactor = aHeight * aHeight;
    float mowerDir = mix(-1.0, 1.0, aStripe);
    rotPos.x += bendFactor * (mowerDir * 0.026 + (aSeed - 0.5) * 0.025);
    rotPos.z += bendFactor * (cos(aRot) * 0.022);

    // Rolling dual-octave stadium wind gusts rippling smoothly across the lawn!
    float gustWave = sin(aOffset.x * 0.14 + uTime * 2.15 + aOffset.z * 0.085);
    float microFlutter = sin(aOffset.x * 0.72 - uTime * 4.6 + aSeed * 6.2831);
    float windX = (gustWave * 0.048 + microFlutter * 0.016) * uWindStrength * bendFactor;
    float windZ = (cos(aOffset.z * 0.16 + uTime * 1.85) * 0.032 + microFlutter * 0.012) * uWindStrength * bendFactor;
    rotPos.x += windX;
    rotPos.z += windZ;
    rotPos.y -= (abs(windX) + abs(windZ)) * 0.25;
    vWindCatch = gustWave * 0.5 + 0.5;

    vec3 worldPos = aOffset + rotPos;

    // Real-Time Ball Grass Trampling (blades bend away radially as the ball rolls over them!)
    vec2 toBall = worldPos.xz - uBallPos.xz;
    float distBall = length(toBall);
    if (distBall < 0.85 && uBallPos.y < 0.65) {
      float push = (1.0 - distBall / 0.85) * bendFactor * 0.14;
      vec2 pushDir = distBall > 0.001 ? normalize(toBall) : vec2(1.0, 0.0);
      worldPos.xz += pushDir * push;
      worldPos.y -= push * 0.65;
    }

    // Real-Time Active Player Cleat Grass Trampling!
    vec2 toPlayer = worldPos.xz - uPlayerPos;
    float distPlayer = length(toPlayer);
    if (distPlayer < 1.25) {
      float pushP = (1.0 - distPlayer / 1.25) * bendFactor * 0.16;
      vec2 pushDirP = distPlayer > 0.001 ? normalize(toPlayer) : vec2(0.0, 1.0);
      worldPos.xz += pushDirP * pushP;
      worldPos.y -= pushP * 0.55;
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uBaseColorDark;
  uniform vec3 uMidColorLight;
  uniform vec3 uMidColorDark;
  uniform vec3 uTipHighlight;
  uniform float uWetSheen;
  uniform float uFrost;

  varying float vHeight;
  varying float vStripe;
  varying float vSeed;
  varying float vWindCatch;

  void main() {
    vec3 midCol = mix(uMidColorDark, uMidColorLight, vStripe);
    // Natural per-blade organic chlorophyll tint variation
    midCol *= (0.9 + vSeed * 0.2);

    // Rich vertical root-to-tip gradient with backlit translucency on blade tips
    vec3 col = mix(uBaseColorDark, midCol, smoothstep(0.0, 0.58, vHeight));
    float tipGlow = smoothstep(0.52, 1.0, vHeight) * (0.45 + vWindCatch * 0.55);
    col = mix(col, uTipHighlight, tipGlow * 0.52);

    // Wet/Floodlit specular shimmer on upper blade curves
    col += vec3(0.09, 0.13, 0.1) * uWetSheen * smoothstep(0.6, 1.0, vHeight) * vWindCatch;

    // Winter snow frost dusting on upper blade tips!
    if (uFrost > 0.01) {
      float frostMask = smoothstep(0.42, 1.0, vHeight) * (0.45 + vSeed * 0.55);
      col = mix(col, vec3(0.86, 0.93, 0.98), frostMask * uFrost * 0.65);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const RealisticGrass: React.FC<RealisticGrassProps> = ({ timeOfDay, weather }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const geometry = useMemo(() => getSharedBladeGeometry(), []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uWindStrength: { value: 1.0 },
      uBallPos: { value: new THREE.Vector3(0, 0.22, 0) },
      uPlayerPos: { value: new THREE.Vector2(0, 0) },
      uBaseColorDark: { value: new THREE.Color('#0c3312') },
      uMidColorLight: { value: new THREE.Color('#2c8535') },
      uMidColorDark: { value: new THREE.Color('#1f6926') },
      uTipHighlight: { value: new THREE.Color('#68c44f') },
      uWetSheen: { value: 0.25 },
      uFrost: { value: 0.0 },
    }),
    []
  );

  useFrame(({ clock }) => {
    const mat = matRef.current;
    if (!mat) return;
    mat.uniforms.uTime.value = clock.elapsedTime;
    mat.uniforms.uWindStrength.value =
      weather === 'rain' ? 1.55 : weather === 'snow' ? 1.35 : weather === 'humid' ? 1.15 : 0.95;
    mat.uniforms.uFrost.value = weather === 'snow' ? 1.0 : 0.0;
    mat.uniforms.uBallPos.value.set(stadiumFx.ballX, stadiumFx.ballY, stadiumFx.ballZ);
    mat.uniforms.uPlayerPos.value.set(stadiumFx.playerX, stadiumFx.playerZ);

    // Dynamic lighting tint for Day / Golden Sunset / Night Floodlights
    if (timeOfDay === 'evening') {
      mat.uniforms.uTipHighlight.value.set('#9fd455');
      mat.uniforms.uWetSheen.value = weather === 'rain' ? 0.85 : 0.4;
    } else if (timeOfDay === 'night') {
      mat.uniforms.uTipHighlight.value.set('#5fd46e');
      mat.uniforms.uWetSheen.value = weather === 'rain' ? 1.05 : 0.55;
    } else {
      mat.uniforms.uTipHighlight.value.set('#74cc54');
      mat.uniforms.uWetSheen.value = weather === 'rain' ? 0.8 : 0.2;
    }
  });

  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        ref={matRef}
        vertexShader={VERTEX_SHADER}
        fragmentShader={FRAGMENT_SHADER}
        uniforms={uniforms}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};

