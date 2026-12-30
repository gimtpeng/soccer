import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { stadiumFx } from '../stadiumFx';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  life: number;
  maxLife: number;
  scale: number;
  aspectY: number;
  rot: number;
  rotSpd: number;
}

const MAX_PARTICLES = 420;

/**
 * EA FC 26 / FC Online 3D Turf Clipping, Dirt Divot, Rain Water Spray, Timed-Finish Burst,
 * Woodwork Sparks, Goal Net Dust & Goal Pyrotechnic Confetti Fountain System!
 * Zero React re-renders per frame — pure GPU InstancedMesh physics!
 */
export const PitchFXParticles: React.FC = () => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colTmp = useMemo(() => new THREE.Color(), []);

  const slots = useMemo<ParticleSlot[]>(
    () =>
      Array.from({ length: MAX_PARTICLES }, () => ({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 9.8,
        drag: 0,
        life: 0,
        maxLife: 0.6,
        scale: 0.05,
        aspectY: 0.55,
        rot: 0,
        rotSpd: 0,
      })),
    []
  );
  const cursorRef = useRef(0);

  // Hide all unused instanced particle slots off-pitch immediately on mount (prevents 1m cube at center spot!)
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    dummy.position.set(0, -50, 0);
    dummy.scale.set(0.0001, 0.0001, 0.0001);
    dummy.updateMatrix();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useFrame((_, rawDt) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(0.05, rawDt);

    // Consume any queued turf/rain/power-shot/woodwork/goal-pyro bursts from MatchEngine!
    while (stadiumFx.turfBursts.length > 0) {
      const ev = stadiumFx.turfBursts.shift()!;
      const count =
        ev.kind === 'goal-pyro'
          ? 56
          : ev.kind === 'power'
          ? 28
          : ev.kind === 'post-spark'
          ? 26
          : ev.kind === 'timed-green'
          ? 24
          : ev.kind === 'slide'
          ? 22
          : ev.kind === 'net-dust'
          ? 18
          : ev.kind === 'rain-splash'
          ? 16
          : 12;

      for (let k = 0; k < count; k++) {
        const idx = cursorRef.current;
        cursorRef.current = (cursorRef.current + 1) % MAX_PARTICLES;
        const p = slots[idx];
        const ang = Math.random() * Math.PI * 2;
        const isPyro = ev.kind === 'goal-pyro';
        const isSpark = ev.kind === 'post-spark';
        const isNetDust = ev.kind === 'net-dust';

        const spread = isPyro
          ? 3.4
          : isSpark
          ? 5.2
          : isNetDust
          ? 1.9
          : ev.kind === 'power'
          ? 3.8
          : ev.kind === 'slide'
          ? 2.8
          : 2.1;
        const spd = (0.35 + Math.random() * 0.95) * spread;

        p.active = true;
        p.x = ev.x + (Math.random() - 0.5) * (isPyro ? 0.55 : 0.25);
        p.y = Math.max(0.05, ev.y);
        p.z = ev.z + (Math.random() - 0.5) * (isPyro ? 0.55 : 0.25);
        p.vx = Math.cos(ang) * spd + ev.dirX * (ev.kind === 'slide' ? 2.6 : isPyro ? 0.8 : 1.4);
        p.vy = isPyro
          ? 6.4 + Math.random() * 5.8
          : isSpark
          ? 1.6 + Math.random() * 4.2
          : isNetDust
          ? 0.6 + Math.random() * 1.4
          : (ev.kind === 'power' ? 2.6 : ev.kind === 'rain-splash' ? 2.2 : 1.8) + Math.random() * 2.4;
        p.vz = Math.sin(ang) * spd + ev.dirZ * (ev.kind === 'slide' ? 2.6 : isPyro ? 0.8 : 1.4);
        p.gravity = isPyro ? 2.8 : isNetDust ? 1.8 : 9.8;
        p.drag = isPyro ? 1.4 : isNetDust ? 2.2 : 0;
        p.maxLife = isPyro
          ? 1.65 + Math.random() * 1.25
          : isSpark
          ? 0.34 + Math.random() * 0.28
          : isNetDust
          ? 0.48 + Math.random() * 0.32
          : 0.38 + Math.random() * 0.36;
        p.life = p.maxLife;
        p.scale = isPyro
          ? 0.135
          : isSpark
          ? 0.055
          : isNetDust
          ? 0.085
          : ev.kind === 'power' || ev.kind === 'timed-green'
          ? 0.075
          : 0.058;
        p.aspectY = isPyro ? 0.18 : isSpark ? 1.0 : 0.55;
        p.rot = Math.random() * Math.PI * 2;
        p.rotSpd = (Math.random() - 0.5) * (isPyro ? 18 : 14);

        if (isPyro) {
          const palette = [ev.color || '#10b981', '#facc15', '#ffffff', '#fb923c', '#38bdf8'];
          colTmp.set(palette[k % palette.length]);
        } else if (isSpark) {
          colTmp.set(k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? '#fef08a' : '#f59e0b');
        } else if (isNetDust) {
          colTmp.set(k % 2 === 0 ? '#f8fafc' : '#cbd5e1');
        } else if (ev.kind === 'rain-splash') {
          colTmp.set('#bae6fd');
        } else if (ev.kind === 'timed-green') {
          colTmp.set(k % 2 === 0 ? '#00ffaa' : '#facc15');
        } else if (ev.kind === 'power') {
          colTmp.set(k % 3 === 0 ? '#facc15' : k % 3 === 1 ? '#3b9c43' : '#5c462b');
        } else {
          colTmp.set(k % 3 === 0 ? '#5c462b' : '#2f8a36');
        }
        mesh.setColorAt(idx, colTmp);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    let anyUpdated = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = slots[i];
      if (!p.active) continue;
      anyUpdated = true;
      p.life -= dt;
      if (p.life <= 0 || p.y < 0.01) {
        p.active = false;
        dummy.position.set(0, -50, 0);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.vy -= p.gravity * dt;
      if (p.drag > 0) {
        const dFac = Math.max(0, 1 - p.drag * dt);
        p.vx *= dFac;
        p.vz *= dFac;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.rot += p.rotSpd * dt;
      const frac = p.life / p.maxLife;
      const sc = p.scale * (0.35 + frac * 0.85);
      dummy.position.set(p.x, Math.max(0.03, p.y), p.z);
      dummy.rotation.set(p.rot, p.rot * 0.7, p.rot * 0.45);
      dummy.scale.set(sc * 1.4, sc * p.aspectY, sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    if (anyUpdated) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MAX_PARTICLES]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.45} metalness={0.2} />
    </instancedMesh>
  );
};
