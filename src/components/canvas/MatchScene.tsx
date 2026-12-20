import React, { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import { useGameStore } from '../../store/gameStore';
import { getClubById } from '../../data/leagues';
import { Stadium } from './Stadium';
import { BroadcastPostFX } from './BroadcastPostFX';
import { MatchEngine } from '../../systems/ai/MatchEngine';

export const MatchScene: React.FC = () => {
  const matchConfig = useGameStore((s) => s.matchConfig);
  const matchSessionId = useGameStore((s) => s.matchSessionId);
  const photoMode = useGameStore((s) => s.photoMode);
  const homeClub = useMemo(() => getClubById(matchConfig.homeClubId), [matchConfig.homeClubId]);
  const awayClub = useMemo(() => getClubById(matchConfig.awayClubId), [matchConfig.awayClubId]);

  return (
    <div className="w-full h-full relative">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 44, near: 0.8, far: 380, position: [0, 26, 36] }}
        gl={{
          antialias: true,
          preserveDrawingBuffer: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure:
            matchConfig.timeOfDay === 'night'
              ? 1.1
              : matchConfig.timeOfDay === 'evening'
              ? 1.04
              : 1.0,
        }}
      >
        <Suspense fallback={null}>
          <Physics key={matchSessionId} gravity={[0, -9.81, 0]} timeStep={1 / 60}>
            <Stadium
              timeOfDay={matchConfig.timeOfDay}
              weather={matchConfig.weather ?? 'clear'}
              homeColor={homeClub.emblemColor}
              awayColor={awayClub.emblemColor}
              homeShort={homeClub.shortName}
              awayShort={awayClub.shortName}
            />
            <MatchEngine />
          </Physics>
          {photoMode && (
            <OrbitControls
              makeDefault
              enablePan
              enableZoom
              enableRotate
              maxPolarAngle={Math.PI * 0.485}
              minDistance={2.2}
              maxDistance={90}
            />
          )}
          <BroadcastPostFX timeOfDay={matchConfig.timeOfDay} />
        </Suspense>
      </Canvas>
    </div>
  );
};
