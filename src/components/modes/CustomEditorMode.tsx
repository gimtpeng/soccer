import React, { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { ArrowLeft, Palette, Play, Save, Shield, Trophy, Users } from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { ALL_CLUBS, getClubName } from '../../data/leagues';
import { AnimationState, ClubData, FormationId, KitColors, KitPatternId, PlayerData, Position, TraitId } from '../../types/game';
import { PlayerPortrait } from '../ui/PlayerPortrait';
import { HumanoidPlayer, HumanoidRenderState } from '../entities/HumanoidPlayer';
import { ALL_FORMATIONS } from '../../systems/ai/formations';
import { TRAIT_LIST } from '../../systems/traits/playerTraits';

type PreviewCameraFocus = 'full' | 'face' | 'pelvis' | 'boots';

const KitPreviewAthlete: React.FC<{
  kit: KitColors;
  skinTone: string;
  hairColor: string;
  heightCm: number;
  number: number;
  playerName: string;
  preferredFoot: 'R' | 'L';
  isGoalkeeper?: boolean;
  previewAnim: AnimationState;
  cameraFocus: PreviewCameraFocus;
  autoSpin: boolean;
}> = ({
  kit,
  skinTone,
  hairColor,
  heightCm,
  number,
  playerName,
  preferredFoot,
  isGoalkeeper,
  previewAnim,
  cameraFocus,
  autoSpin,
}) => {
  const { camera } = useThree();
  const desiredCamPos = useRef(new THREE.Vector3(0, 1.32, 3.1));
  const camLerpTimer = useRef(0);
  useEffect(() => {
    if (cameraFocus === 'face') desiredCamPos.current.set(0.18, 1.7, 1.02);
    else if (cameraFocus === 'pelvis') desiredCamPos.current.set(0.42, 1.05, 1.75);
    else if (cameraFocus === 'boots') desiredCamPos.current.set(0.35, 0.36, 1.38);
    else desiredCamPos.current.set(0, 1.32, 3.1);
    camLerpTimer.current = 0.65;
  }, [cameraFocus]);
  const stateRef = useRef<HumanoidRenderState>({
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
    speed: previewAnim === 'sprint' ? 8.2 : 0,
    anim: previewAnim,
    isControlled: false,
    isActiveCarrier: false,
    sentOff: false,
    powerCharge: 0,
    powerAction: 'none',
    hasYellow: false,
    hasArmband: true,
    dirtLevel: 0,
  });

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    if (autoSpin) stateRef.current.rotY += dt * 0.55;
    stateRef.current.anim = previewAnim;
    stateRef.current.speed = previewAnim === 'sprint' ? 8.4 : previewAnim === 'slide' ? 10 : 0;

    if (camLerpTimer.current > 0) {
      camLerpTimer.current = Math.max(0, camLerpTimer.current - dt);
      camera.position.lerp(desiredCamPos.current, Math.min(1, dt * 8));
    }
  });

  const targetY = cameraFocus === 'face' ? 1.64 : cameraFocus === 'pelvis' ? 0.92 : cameraFocus === 'boots' ? 0.24 : 0.98;

  return (
    <>
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#e0f2fe', '#14532d', 0.65]} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} color="#fffdf4" />
      <directionalLight position={[-3, 3.5, -3]} intensity={1.0} color="#7dd3fc" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <circleGeometry args={[1.25, 32]} />
        <meshStandardMaterial color="#166534" roughness={0.85} />
      </mesh>
      <HumanoidPlayer
        kit={kit}
        skinTone={skinTone}
        hairColor={hairColor}
        heightCm={heightCm}
        number={number}
        playerName={playerName}
        preferredFoot={preferredFoot}
        isGoalkeeper={isGoalkeeper}
        stateRef={stateRef}
      />
      <OrbitControls
        enablePan={false}
        enableZoom
        minDistance={0.85}
        maxDistance={4.2}
        target={[0, targetY, 0]}
      />
    </>
  );
};

const DEFAULT_ROSTER_TEMPLATE: Array<[string, Position, number, number, TraitId]> = [
  ['김수문', 'GK', 1, 84, 'spider-gk'],
  ['이좌풀', 'LB', 3, 82, 'whipped-pass'],
  ['박통곡', 'CB', 4, 85, 'brick-wall'],
  ['최철벽', 'CB', 5, 84, 'aerial-fortress'],
  ['정우풀', 'RB', 2, 82, 'speedster'],
  ['강앵커', 'CDM', 6, 84, 'interceptor'],
  ['윤지휘', 'CM', 8, 86, 'maestro'],
  ['한천재', 'CAM', 10, 88, 'big-game-hunter'],
  ['오질풍', 'LW', 11, 87, 'trickster'],
  ['서번개', 'RW', 7, 86, 'finesse-plus'],
  ['손에이스', 'ST', 9, 90, 'laser-shooter'],
];

function createDefaultCustomClub(): ClubData {
  const roster: PlayerData[] = DEFAULT_ROSTER_TEMPLATE.map(([name, pos, num, ovr, trait], i) => ({
    id: `custom-p-${i}`,
    name,
    fakeName: name,
    number: num,
    position: pos,
    foot: i % 3 === 0 ? 'L' : 'R',
    heightCm: pos === 'GK' || pos === 'CB' ? 188 : 179,
    age: 23,
    overall: ovr,
    stats: {
      pac: ovr,
      sho: pos === 'ST' || pos === 'LW' || pos === 'RW' ? ovr + 3 : ovr - 5,
      pas: ovr,
      dri: ovr + 1,
      def: pos === 'CB' || pos === 'CDM' || pos === 'LB' || pos === 'RB' ? ovr + 2 : ovr - 12,
      phy: ovr - 1,
    },
    marketValue: Math.round(ovr * 0.7),
    wage: 80,
    skinTone: '#f5d0b5',
    hairColor: '#1a1410',
    traits: [trait],
  }));

  return {
    id: 'custom-club-1',
    leagueId: 'kleague1',
    name: 'FC 드림 유나이티드',
    fakeName: 'FC 드림 유나이티드',
    shortName: 'DRM',
    emblemColor: '#00e5a0',
    homeKit: { primary: '#0f172a', secondary: '#00e5a0', shorts: '#0f172a', socks: '#00e5a0' },
    awayKit: { primary: '#f8fafc', secondary: '#2563eb', shorts: '#1e293b', socks: '#f8fafc' },
    thirdKit: { primary: '#f59e0b', secondary: '#111827', shorts: '#111827', socks: '#f59e0b' },
    defaultFormation: '4-2-3-1',
    rating: 85,
    budget: 150,
    stadium: '드림 아레나',
    roster,
  };
}

export const CustomEditorMode: React.FC = () => {
  const { customClub, saveCustomClub, startMatch, startTournament, setScreen, useRealNames } =
    useGameStore();

  const [club, setClub] = useState<ClubData>(() => customClub ?? createDefaultCustomClub());
  const [kitTab, setKitTab] = useState<'home' | 'away' | 'third'>('home');
  const [previewAnim, setPreviewAnim] = useState<AnimationState>('idle');
  const [previewPlayerIdx, setPreviewPlayerIdx] = useState<number>(10);
  const [cameraFocus, setCameraFocus] = useState<PreviewCameraFocus>('full');
  const [autoSpin, setAutoSpin] = useState(true);
  const [opponentId, setOpponentId] = useState<string>('real-madrid');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const previewPlayer = club.roster[previewPlayerIdx] ?? club.roster[10] ?? club.roster[0];

  const KIT_PRESETS: Array<{ label: string; emblem: string; kit: KitColors }> = [
    { label: '⚡ 네온 블랙', emblem: '#00e5a0', kit: { primary: '#0f172a', secondary: '#00e5a0', shorts: '#0f172a', socks: '#00e5a0', pattern: 'diamond' } },
    { label: '👑 로얄 골드', emblem: '#facc15', kit: { primary: '#f8fafc', secondary: '#ca8a04', shorts: '#f8fafc', socks: '#ca8a04', pattern: 'pinstripes' } },
    { label: '🔥 크림슨', emblem: '#ef4444', kit: { primary: '#b91c1c', secondary: '#111827', shorts: '#111827', socks: '#b91c1c', pattern: 'stripes' } },
    { label: '🌊 아주리', emblem: '#0284c7', kit: { primary: '#0369a1', secondary: '#f8fafc', shorts: '#f8fafc', socks: '#0369a1', pattern: 'hoops' } },
    { label: '🟣 갤럭시', emblem: '#a855f7', kit: { primary: '#3b0764', secondary: '#38bdf8', shorts: '#1e1b4b', socks: '#a855f7', pattern: 'diamond' } },
  ];

  const applyKitPreset = (preset: (typeof KIT_PRESETS)[number]) => {
    if (kitTab === 'home') setClub({ ...club, emblemColor: preset.emblem, homeKit: { ...preset.kit } });
    else if (kitTab === 'away') setClub({ ...club, awayKit: { ...preset.kit } });
    else setClub({ ...club, thirdKit: { ...preset.kit } });
  };

  const avgRating = Math.round(
    club.roster.reduce((sum, p) => sum + p.overall, 0) / Math.max(1, club.roster.length)
  );

  const activeKit =
    kitTab === 'home' ? club.homeKit : kitTab === 'away' ? club.awayKit : club.thirdKit ?? club.homeKit;

  const updateActiveKit = (key: 'primary' | 'secondary' | 'shorts' | 'socks', val: string) => {
    const nextKit = { ...activeKit, [key]: val };
    if (kitTab === 'home') setClub({ ...club, homeKit: nextKit });
    else if (kitTab === 'away') setClub({ ...club, awayKit: nextKit });
    else setClub({ ...club, thirdKit: nextKit });
  };

  const updateActivePattern = (pattern: KitPatternId) => {
    const nextKit = { ...activeKit, pattern };
    if (kitTab === 'home') setClub({ ...club, homeKit: nextKit });
    else if (kitTab === 'away') setClub({ ...club, awayKit: nextKit });
    else setClub({ ...club, thirdKit: nextKit });
  };

  const updatePlayer = (idx: number, patch: Partial<PlayerData>) => {
    const nextRoster = club.roster.map((p, i) =>
      i === idx
        ? {
            ...p,
            ...patch,
            fakeName: patch.name ?? p.fakeName,
            stats: patch.overall
              ? {
                  pac: patch.overall,
                  sho: patch.overall,
                  pas: patch.overall,
                  dri: patch.overall,
                  def: Math.max(45, patch.overall - 8),
                  phy: patch.overall - 2,
                }
              : p.stats,
          }
        : p
    );
    setClub({ ...club, roster: nextRoster, rating: avgRating });
  };

  const handleSave = () => {
    const finalized: ClubData = { ...club, rating: avgRating, fakeName: club.name };
    saveCustomClub(finalized);
    setSavedNotice('✅ 커스텀 구단 저장 완료! 이제 바로 경기에 출전할 수 있습니다.');
    window.setTimeout(() => setSavedNotice(null), 2600);
  };

  const handlePlayFriendly = () => {
    const finalized: ClubData = { ...club, rating: avgRating, fakeName: club.name };
    saveCustomClub(finalized);
    const opp = ALL_CLUBS.find((c) => c.id === opponentId) ?? ALL_CLUBS[0];
    startMatch({
      mode: 'kickoff',
      homeClubId: finalized.id,
      awayClubId: opp.id,
      userTeam: 'home',
      homeFormation: finalized.defaultFormation,
      awayFormation: opp.defaultFormation,
      difficulty: 'amateur',
      halfDurationSec: 180,
      timeOfDay: 'night',
      weather: 'clear',
    });
  };

  const handleEnterCustomChampions = () => {
    const finalized: ClubData = { ...club, rating: avgRating, fakeName: club.name };
    saveCustomClub(finalized);
    startTournament('champions-league', finalized.id, 'amateur');
    setScreen('champions-league');
  };

  return (
    <div className="h-full w-full overflow-y-auto bg-gradient-to-br from-[#060b16] via-[#0c1428] to-[#08151f] p-5 text-white">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setScreen('home')}
              className="rounded-xl border border-white/10 bg-white/5 p-2.5 hover:bg-white/15"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="text-xs font-black tracking-widest text-emerald-400">
                CUSTOM CLUB / PLAYER / TOURNAMENT EDITOR
              </div>
              <h1 className="text-2xl font-black">🎨 나만의 구단 & 선수 에디터</h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
            >
              <Save className="h-4 w-4" /> 구단 저장
            </button>
            <button
              onClick={handleEnterCustomChampions}
              className="flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-sky-400"
            >
              <Trophy className="h-4 w-4" /> 내 구단으로 챔스 토너먼트 출전!
            </button>
          </div>
        </div>

        {savedNotice && (
          <div className="mt-3 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2 text-xs font-black text-emerald-200">
            {savedNotice}
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Left Column: Club Identity & Home/Away/Third Kit Designer */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-slate-950/75 p-5">
            <div className="flex items-center gap-2 text-sm font-black text-white">
              <Shield className="h-4 w-4 text-emerald-400" /> 구단 정보 & 유니폼 (홈/어웨이/서드)
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="text-[11px] font-bold text-slate-400">구단명</label>
                <input
                  value={club.name}
                  onChange={(e) => setClub({ ...club, name: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs font-bold text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-400">약어 (3자)</label>
                <input
                  value={club.shortName}
                  maxLength={3}
                  onChange={(e) => setClub({ ...club, shortName: e.target.value.toUpperCase() })}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs font-black text-white uppercase"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-slate-400">홈 구장 이름</label>
                <input
                  value={club.stadium}
                  onChange={(e) => setClub({ ...club, stadium: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs font-bold text-white"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-400">기본 포메이션</label>
                <select
                  value={club.defaultFormation}
                  onChange={(e) => setClub({ ...club, defaultFormation: e.target.value as FormationId })}
                  className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
                >
                  {ALL_FORMATIONS.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Kit Preview Card */}
            <div className="rounded-2xl border border-white/10 bg-black/40 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-black text-sky-300">
                  <Palette className="h-3.5 w-3.5" /> 유니폼 색상 에디터
                </span>
                <div className="flex gap-1">
                  {(['home', 'away', 'third'] as const).map((kt) => (
                    <button
                      key={kt}
                      onClick={() => setKitTab(kt)}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-black uppercase ${
                        kitTab === kt ? 'bg-amber-400 text-slate-950' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {kt === 'home' ? '홈' : kt === 'away' ? '원정' : '서드'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Interactive 3D Sculpted Athlete Close-Up Studio Showcase! */}
              <div className="mb-3 overflow-hidden rounded-xl border border-emerald-400/25 bg-gradient-to-b from-[#0b1829] to-[#050b14]">
                <div className="h-64 w-full">
                  <Canvas camera={{ position: [0, 1.32, 3.1], fov: 36 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
                    <Suspense fallback={null}>
                      <KitPreviewAthlete
                        kit={activeKit}
                        skinTone={previewPlayer?.skinTone ?? '#f5d0b5'}
                        hairColor={previewPlayer?.hairColor ?? '#1a1410'}
                        heightCm={previewPlayer?.heightCm ?? 182}
                        number={previewPlayer?.number ?? 10}
                        playerName={previewPlayer?.name ?? 'CAPTAIN'}
                        preferredFoot={previewPlayer?.foot ?? 'R'}
                        isGoalkeeper={previewPlayer?.position === 'GK'}
                        previewAnim={previewAnim}
                        cameraFocus={cameraFocus}
                        autoSpin={autoSpin}
                      />
                    </Suspense>
                  </Canvas>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1 border-t border-white/10 bg-black/50 p-1.5 text-[10px]">
                  {(
                    [
                      ['idle', '대기'],
                      ['sprint', '질주'],
                      ['kick', '슛'],
                      ['slide', '슬라이딩'],
                      ['celeb-siu', '호우!'],
                      ['dive-right', '다이빙'],
                    ] as Array<[AnimationState, string]>
                  ).map(([animId, lbl]) => (
                    <button
                      key={animId}
                      onClick={() => setPreviewAnim(animId)}
                      className={`rounded-md px-2 py-0.5 font-bold transition ${
                        previewAnim === animId
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-white/5 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1 border-t border-white/5 bg-black/70 px-1.5 py-1 text-[10px]">
                  {(
                    [
                      ['full', '전신'],
                      ['face', '얼굴·헤어'],
                      ['pelvis', '골반·유니폼'],
                      ['boots', '축구화·스터드'],
                    ] as Array<[PreviewCameraFocus, string]>
                  ).map(([fId, lbl]) => (
                    <button
                      key={fId}
                      onClick={() => setCameraFocus(fId)}
                      className={`rounded px-2 py-0.5 font-bold transition ${
                        cameraFocus === fId
                          ? 'bg-sky-400 text-slate-950'
                          : 'bg-white/5 text-slate-400 hover:bg-white/15'
                      }`}
                    >
                      🔍 {lbl}
                    </button>
                  ))}
                  <button
                    onClick={() => setAutoSpin((v) => !v)}
                    className={`rounded px-2 py-0.5 font-bold transition ${
                      autoSpin ? 'bg-amber-400/25 text-amber-300' : 'bg-white/5 text-slate-400'
                    }`}
                  >
                    {autoSpin ? '🔄 회전ON' : '⏸ 고정'}
                  </button>
                </div>
              </div>

              <div className="mb-3 flex flex-wrap gap-1 text-[10px]">
                {KIT_PRESETS.map((pr) => (
                  <button
                    key={pr.label}
                    onClick={() => applyKitPreset(pr)}
                    className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 font-bold text-slate-200 transition hover:border-emerald-400/50 hover:bg-emerald-500/15"
                  >
                    {pr.label}
                  </button>
                ))}
              </div>

              <div className="mb-3 grid grid-cols-2 gap-2 text-[11px]">
                  {(
                    [
                      ['primary', '상의 메인'],
                      ['secondary', '포인트/등번호'],
                      ['shorts', '하의(쇼츠)'],
                      ['socks', '양말'],
                    ] as const
                  ).map(([field, lbl]) => (
                    <label key={field} className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5">
                      <span className="text-slate-300">{lbl}</span>
                      <input
                        type="color"
                        value={activeKit[field]}
                        onChange={(e) => updateActiveKit(field, e.target.value)}
                        className="h-6 w-10 cursor-pointer rounded border-0 bg-transparent"
                      />
                    </label>
                  ))}
              </div>

              <div className="mb-3 grid grid-cols-4 gap-1 text-[10px]">
                {(
                  [
                    ['stripes', '세로줄'],
                    ['pinstripes', '핀스트라이프'],
                    ['hoops', '가로줄'],
                    ['diamond', '다이아몬드'],
                  ] as Array<[KitPatternId, string]>
                ).map(([pat, lbl]) => (
                  <button
                    key={pat}
                    onClick={() => updateActivePattern(pat)}
                    className={`rounded-lg py-1 font-bold transition ${
                      (activeKit.pattern ?? 'stripes') === pat
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-white/5 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between border-t border-white/10 pt-2.5 text-xs">
                <span className="font-bold text-slate-300">구단 엠블럼 포인트 컬러</span>
                <input
                  type="color"
                  value={club.emblemColor}
                  onChange={(e) => setClub({ ...club, emblemColor: e.target.value })}
                  className="h-6 w-12 cursor-pointer rounded border-0 bg-transparent"
                />
              </label>
            </div>

            {/* Instant Match Launcher */}
            <div className="rounded-2xl border border-emerald-400/30 bg-emerald-950/25 p-4">
              <div className="text-xs font-black text-emerald-300">⚡ 커스텀 구단 즉시 3D 친선전</div>
              <select
                value={opponentId}
                onChange={(e) => setOpponentId(e.target.value)}
                className="mt-2 w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs font-bold text-white"
              >
                {ALL_CLUBS.slice(0, 40).map((c) => (
                  <option key={c.id} value={c.id}>
                    vs {getClubName(c, useRealNames)} (OVR {c.rating})
                  </option>
                ))}
              </select>
              <button
                onClick={handlePlayFriendly}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-black text-slate-950 hover:bg-emerald-400"
              >
                <Play className="h-4 w-4 fill-slate-950" /> 내 커스텀 팀으로 11v11 출격!
              </button>
            </div>
          </div>

          {/* Right 2 Columns: Starting 11 Custom Squad Roster Editor */}
          <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-slate-950/75 p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-black text-white">
                <Users className="h-4 w-4 text-sky-400" /> 선발 11명 커스텀 선수 에디터
              </span>
              <span className="rounded-full bg-amber-400/20 px-3 py-1 font-mono text-xs font-black text-amber-300">
                팀 평균 OVR {avgRating}
              </span>
            </div>

            <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
              {club.roster.map((p, idx) => (
                <div
                  key={p.id}
                  onClick={() => setPreviewPlayerIdx(idx)}
                  className={`grid cursor-pointer grid-cols-12 items-center gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                    previewPlayerIdx === idx
                      ? 'border-emerald-400/75 bg-emerald-500/15'
                      : 'border-white/10 bg-white/5 hover:border-white/25'
                  }`}
                >
                  <div className="col-span-1 flex justify-center">
                    <PlayerPortrait player={p} club={club} size="xs" />
                  </div>
                  <div className="col-span-1">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={p.number}
                      onChange={(e) => updatePlayer(idx, { number: Number(e.target.value) || 1 })}
                      className="w-full rounded bg-black/50 px-1.5 py-1 text-center font-mono font-black text-amber-300"
                    />
                  </div>
                  <div className="col-span-3">
                    <input
                      value={p.name}
                      onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                      className="w-full rounded bg-black/50 px-2 py-1 font-bold text-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <select
                      value={p.position}
                      onChange={(e) => updatePlayer(idx, { position: e.target.value as Position })}
                      className="w-full rounded bg-slate-900 px-1.5 py-1 font-bold text-sky-300"
                    >
                      {(['GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'] as Position[]).map(
                        (pos) => (
                          <option key={pos} value={pos}>
                            {pos}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                  <div className="col-span-2 flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">OVR</span>
                    <input
                      type="number"
                      min={60}
                      max={99}
                      value={p.overall}
                      onChange={(e) =>
                        updatePlayer(idx, {
                          overall: Math.max(60, Math.min(99, Number(e.target.value) || 75)),
                        })
                      }
                      className="w-14 rounded bg-black/50 px-1.5 py-1 text-center font-mono font-black text-emerald-300"
                    />
                  </div>
                  <div className="col-span-3">
                    <select
                      value={p.traits?.[0] ?? 'torpedo'}
                      onChange={(e) => updatePlayer(idx, { traits: [e.target.value as TraitId] })}
                      className="w-full rounded bg-slate-900 px-1.5 py-1 text-[11px] font-bold text-amber-200"
                    >
                      {TRAIT_LIST.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.icon} {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

