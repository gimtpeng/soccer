import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { Physics } from '@react-three/rapier';
import { ArrowLeft, Camera, Film, Pause, Play, Trash2 } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { getClubById, getClubName } from '../../data/leagues';
import { ClubData, SavedHighlightClip } from '../../types/game';
import { Stadium } from '../canvas/Stadium';
import { BroadcastPostFX } from '../canvas/BroadcastPostFX';
import { HumanoidPlayer, HumanoidRenderState } from '../entities/HumanoidPlayer';
import { footballAudio } from '../../systems/audio/soundEffects';
import { stadiumFx } from '../../systems/stadiumFx';
import { BALL_RADIUS } from '../../systems/physics/ballPhysics';

type ReplayCamAngle = 'auto' | 'behind-goal' | 'low-turf' | 'free-orbit';

function slerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function HighlightReplayScene({
  clip,
  homeClub,
  awayClub,
  playing,
  playbackRate,
  camAngle,
  progressRef,
  onProgressUi,
}: {
  clip: SavedHighlightClip;
  homeClub: ClubData;
  awayClub: ClubData;
  playing: boolean;
  playbackRate: 0.2 | 0.5 | 1.0;
  camAngle: ReplayCamAngle;
  progressRef: React.MutableRefObject<number>;
  onProgressUi: (pct: number) => void;
}) {
  const { camera } = useThree();
  const ballMeshRef = useRef<THREE.Mesh>(null);
  const uiTickRef = useRef(0);

  const playerRefs = useMemo(
    () =>
      Array.from({ length: 22 }, () =>
        React.createRef<HumanoidRenderState>() as React.MutableRefObject<HumanoidRenderState>
      ),
    []
  );

  // Initialize mutable state objects
  useMemo(() => {
    playerRefs.forEach((r) => {
      if (!r.current) {
        r.current = {
          x: 0,
          y: 0,
          z: 0,
          rotY: 0,
          speed: 0,
          anim: 'idle',
          isControlled: false,
          isActiveCarrier: false,
          sentOff: false,
          powerCharge: 0,
          powerAction: 'none',
          hasYellow: false,
        };
      }
    });
  }, [playerRefs]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const frames = clip.frames;
    if (!frames || frames.length === 0) return;

    if (playing) {
      const rate = playbackRate * 0.32;
      progressRef.current = (progressRef.current + dt * rate) % 1;
    }

    const exactIdx = progressRef.current * Math.max(0, frames.length - 1);
    const idx = Math.min(frames.length - 1, Math.floor(exactIdx));
    const nextIdx = Math.min(frames.length - 1, idx + 1);
    const frac = exactIdx - idx;
    const fr = frames[idx];
    const frNext = frames[nextIdx] ?? fr;
    if (!fr) return;

    const bx = fr.ballPos[0] + (frNext.ballPos[0] - fr.ballPos[0]) * frac;
    const by = fr.ballPos[1] + (frNext.ballPos[1] - fr.ballPos[1]) * frac;
    const bz = fr.ballPos[2] + (frNext.ballPos[2] - fr.ballPos[2]) * frac;

    if (ballMeshRef.current) {
      ballMeshRef.current.position.set(bx, by, bz);
      if (playing) {
        const bdx = frNext.ballPos[0] - fr.ballPos[0];
        const bdz = frNext.ballPos[2] - fr.ballPos[2];
        ballMeshRef.current.rotation.z -= bdx * 0.85;
        ballMeshRef.current.rotation.x += bdz * 0.85;
      }
    }
    fr.players.forEach((fp, i) => {
      const rr = playerRefs[i]?.current;
      const fpNext = frNext.players[i] ?? fp;
      if (rr) {
        rr.x = fp.x + (fpNext.x - fp.x) * frac;
        rr.y = fp.y + (fpNext.y - fp.y) * frac;
        rr.z = fp.z + (fpNext.z - fp.z) * frac;
        rr.rotY = slerpAngle(fp.rotY, fpNext.rotY, frac);
        rr.speed = Math.min(10.5, Math.hypot(fpNext.x - fp.x, fpNext.z - fp.z) * 14);
        rr.anim = fp.anim;
      }
    });

    // Feed live replay ball coordinates to RealisticGoal so the 3D net physically ripples in Highlights Theater!
    stadiumFx.ballX = bx;
    stadiumFx.ballY = by;
    stadiumFx.ballZ = bz;

    // Switchable 4-Angle 3D Broadcast Replay Camera (Auto / Behind Goal / Low Turf / Free Orbit!)
    if (camAngle !== 'free-orbit') {
      const goalSide = bx >= 0 ? 1 : -1;
      let desired: THREE.Vector3;
      if (camAngle === 'behind-goal') {
        desired = new THREE.Vector3(goalSide * 57.3, 2.45, THREE.MathUtils.clamp(bz * 0.3, -3.5, 3.5) + 1.1);
      } else if (camAngle === 'low-turf') {
        desired = new THREE.Vector3(bx - goalSide * 7.5, 1.95, THREE.MathUtils.clamp(bz + 8.5, -26, 26));
      } else {
        desired =
          progressRef.current < 0.55
            ? new THREE.Vector3(bx * 0.85, 8.2, bz * 0.5 + 18)
            : new THREE.Vector3(goalSide * 57.2, 2.45, THREE.MathUtils.clamp(bz * 0.3, -3.5, 3.5) + 1.2);
      }
      camera.position.lerp(desired, Math.min(1, dt * 6));
      camera.lookAt(bx, Math.max(0.8, by), bz);
    }

    uiTickRef.current += dt;
    if (uiTickRef.current >= 0.1) {
      uiTickRef.current = 0;
      onProgressUi(progressRef.current);
    }
  });

  return (
    <>
      <Physics gravity={[0, -9.81, 0]}>
        <Stadium
          timeOfDay="night"
          homeColor={homeClub.emblemColor}
          awayColor={awayClub.emblemColor}
          homeShort={homeClub.shortName}
          awayShort={awayClub.shortName}
        />
      </Physics>

      {/* Replay Ball */}
      <mesh ref={ballMeshRef} position={[0, BALL_RADIUS, 0]} castShadow>
        <sphereGeometry args={[BALL_RADIUS, 24, 24]} />
        <meshStandardMaterial color="#ffffff" roughness={0.25} />
      </mesh>

      {/* 22 Players */}
      {Array.from({ length: 22 }, (_, i) => {
        const isHome = i < 11;
        const c = isHome ? homeClub : awayClub;
        const pData = c.roster[i % c.roster.length];
        return (
          <HumanoidPlayer
            key={`${clip.id}-${i}`}
            kit={isHome ? homeClub.homeKit : awayClub.awayKit}
            skinTone={pData.skinTone}
            hairColor={pData.hairColor}
            heightCm={pData.heightCm}
            number={pData.number}
            playerName={pData.name}
            preferredFoot={pData.foot}
            isGoalkeeper={i % 11 === 0}
            stateRef={playerRefs[i]}
          />
        );
      })}
      {camAngle === 'free-orbit' && (
        <OrbitControls makeDefault enablePan enableZoom enableRotate maxPolarAngle={Math.PI * 0.48} />
      )}
    </>
  );
}

export const HighlightsGallery: React.FC = () => {
  const {
    savedHighlights,
    matchHighlights,
    activeHighlightId,
    addHighlightClip,
    deleteHighlightClip,
    setScreen,
    useRealNames,
  } = useGameStore();
  const [tab, setTab] = useState<'match' | 'saved'>(
    matchHighlights.length > 0 && (!activeHighlightId || matchHighlights.some((c) => c.id === activeHighlightId))
      ? 'match'
      : 'saved'
  );
  const currentList = tab === 'match' ? matchHighlights : savedHighlights;
  const [selectedId, setSelectedId] = useState<string | null>(
    activeHighlightId ?? matchHighlights[0]?.id ?? savedHighlights[0]?.id ?? null
  );
  const [playing, setPlaying] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<0.2 | 0.5 | 1.0>(0.5);
  const [camAngle, setCamAngle] = useState<ReplayCamAngle>('auto');
  const [uiProg, setUiProg] = useState(0);
  const progressRef = useRef(0);

  const captureReplayPng = () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;
    try {
      footballAudio.playCameraShutter();
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `webkick-highlight-${Date.now()}.png`;
      a.click();
    } catch {
      // ignore
    }
  };

  const activeClip =
    currentList.find((c) => c.id === selectedId) ??
    matchHighlights.find((c) => c.id === selectedId) ??
    savedHighlights.find((c) => c.id === selectedId) ??
    currentList[0] ??
    null;

  useEffect(() => {
    progressRef.current = 0;
    setUiProg(0);
  }, [activeClip?.id]);

  const homeClub = activeClip ? getClubById(activeClip.homeClubId) : null;
  const awayClub = activeClip ? getClubById(activeClip.awayClubId) : null;

  return (
    <div className="flex h-full w-full flex-col bg-[#060b14] text-white">
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-white/10 bg-slate-950/90 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setScreen('home')}
            className="rounded-xl border border-white/10 bg-white/5 p-2 hover:bg-white/15"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="text-[10px] font-black tracking-widest text-amber-400">
              3D REPLAY THEATER · SAVED CLIPS
            </div>
            <h1 className="text-lg font-black flex items-center gap-2">
              <Film className="h-4 w-4 text-amber-300" /> 하이라이트 & 명장면 리플레이 갤러리
            </h1>
          </div>
        </div>
        <div className="text-xs text-slate-400">
          경기 중 <strong className="text-amber-300">[P] 키</strong> 또는 상단{' '}
          <strong className="text-amber-300">🎬 클립</strong> 버튼으로 명장면을 저장하세요!
        </div>
      </div>

      {/* Body */}
      <div className="grid flex-1 grid-cols-1 overflow-hidden lg:grid-cols-3">
        {/* Left: Match & Saved Clips List */}
        <div className="overflow-y-auto border-r border-white/10 bg-slate-950/60 p-4 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/5 p-1 text-xs font-black">
            <button
              onClick={() => {
                setTab('match');
                setSelectedId(matchHighlights[0]?.id ?? null);
              }}
              className={`rounded-lg py-1.5 transition ${tab === 'match' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'
                }`}
            >
              🎬 이번 경기 ({matchHighlights.length})
            </button>
            <button
              onClick={() => {
                setTab('saved');
                setSelectedId(savedHighlights[0]?.id ?? null);
              }}
              className={`rounded-lg py-1.5 transition ${tab === 'saved' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'
                }`}
            >
              💾 영구 저장 ({savedHighlights.length}/8)
            </button>
          </div>

          {currentList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
              {tab === 'match'
                ? '이번 경기에서 기록된 골·슈퍼세이브·골대·퇴장 하이라이트가 아직 없습니다.'
                : '영구 저장된 명장면 클립이 없습니다. 경기 중 [P] 키를 눌러 저장해 보세요!'}
            </div>
          ) : (
            currentList.map((c) => {
              const active = c.id === activeClip?.id;
              return (
                <div
                  key={c.id}
                  onClick={() => setSelectedId(c.id)}
                  className={`cursor-pointer rounded-2xl border p-3.5 transition ${active
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                    }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-black text-white">{c.title}</div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-300">
                        <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
                          {c.tag}
                        </span>
                        <span>{c.scoreText}</span>
                        <span>· {c.frames.length}f</span>
                      </div>
                    </div>
                    {tab === 'saved' ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteHighlightClip(c.id);
                        }}
                        className="rounded-lg bg-rose-500/15 p-1.5 text-rose-300 hover:bg-rose-500/30"
                        title="클립 삭제"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          addHighlightClip(c);
                        }}
                        className="rounded-lg bg-emerald-500/20 px-2 py-1 text-[10px] font-black text-emerald-300 hover:bg-emerald-500/35"
                        title="영구 보관함에 저장"
                      >
                        💾 보관
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right: 3D Replay Cinema Viewport */}
        <div className="relative lg:col-span-2 flex flex-col bg-black">
          {activeClip && homeClub && awayClub ? (
            <>
              <div className="relative flex-1">
                <Canvas
                  shadows
                  dpr={[1, 2]}
                  camera={{ fov: 44, position: [0, 12, 24], near: 0.8, far: 350 }}
                  gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping }}
                >
                  <Suspense fallback={null}>
                    <HighlightReplayScene
                      clip={activeClip}
                      homeClub={homeClub}
                      awayClub={awayClub}
                      playing={playing}
                      playbackRate={playbackRate}
                      camAngle={camAngle}
                      progressRef={progressRef}
                      onProgressUi={setUiProg}
                    />
                    <BroadcastPostFX timeOfDay="night" />
                  </Suspense>
                </Canvas>

                <div className="pointer-events-none absolute top-4 left-4 rounded-xl border border-amber-400/40 bg-black/80 px-4 py-2 backdrop-blur">
                  <div className="text-[10px] font-black tracking-widest text-amber-300">
                    🎬 SAVED 3D HIGHLIGHT
                  </div>
                  <div className="text-sm font-black text-white">
                    {getClubName(homeClub, useRealNames)} {activeClip.scoreText}{' '}
                    {getClubName(awayClub, useRealNames)} ({activeClip.minute}&apos;)
                  </div>
                </div>
              </div>

              {/* Playback & Multi-Angle Broadcast Camera Controls */}
              <div className="flex flex-wrap items-center gap-2.5 border-t border-white/10 bg-slate-950 px-5 py-3">
                <button
                  onClick={() => {
                    setPlaying(false);
                    const step = 1 / Math.max(1, (activeClip.frames.length || 2) - 1);
                    const next = Math.max(0, progressRef.current - step);
                    progressRef.current = next;
                    setUiProg(next);
                  }}
                  title="이전 프레임"
                  className="rounded-xl bg-white/10 px-2.5 py-2 text-xs font-black text-white hover:bg-white/20"
                >
                  ◀
                </button>
                <button
                  onClick={() => setPlaying((p) => !p)}
                  className="rounded-xl bg-amber-400 p-2 text-slate-950 hover:bg-amber-300"
                >
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button
                  onClick={() => {
                    setPlaying(false);
                    const step = 1 / Math.max(1, (activeClip.frames.length || 2) - 1);
                    const next = Math.min(1, progressRef.current + step);
                    progressRef.current = next;
                    setUiProg(next);
                  }}
                  title="다음 프레임"
                  className="rounded-xl bg-white/10 px-2.5 py-2 text-xs font-black text-white hover:bg-white/20"
                >
                  ▶
                </button>
                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-[10px]">
                  {([0.2, 0.5, 1.0] as const).map((r) => (
                    <button
                      key={r}
                      onClick={() => setPlaybackRate(r)}
                      className={`rounded-lg px-2 py-1 font-mono font-black transition ${
                        playbackRate === r ? 'bg-rose-500 text-white' : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {r === 0.2 ? '0.2x' : r === 0.5 ? '0.5x' : '1.0x'}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 p-1 text-[10px]">
                  {(
                    [
                      ['auto', '자동 중계'],
                      ['behind-goal', '골대 뒤'],
                      ['low-turf', '로우 앵글'],
                      ['free-orbit', '자유 3D'],
                    ] as Array<[ReplayCamAngle, string]>
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      onClick={() => setCamAngle(id)}
                      className={`rounded-lg px-2 py-1 font-black transition ${
                        camAngle === id ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(uiProg * 100)}
                  onChange={(e) => {
                    const v = Number(e.target.value) / 100;
                    progressRef.current = v;
                    setUiProg(v);
                  }}
                  className="min-w-[120px] flex-1 accent-amber-400"
                />
                <span className="font-mono text-xs text-slate-300">{Math.round(uiProg * 100)}%</span>
                <button
                  onClick={captureReplayPng}
                  className="flex items-center gap-1 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-black text-emerald-200 hover:bg-emerald-500/30"
                >
                  <Camera className="h-3.5 w-3.5" /> PNG 저장
                </button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm font-bold text-slate-500">
              재생할 하이라이트 클립을 선택하세요.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

