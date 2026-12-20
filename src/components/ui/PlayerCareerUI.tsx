import React, { Suspense, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import {
  ArrowLeft,
  Dumbbell,
  Play,
  Mail,
  Trash2,
  UserPlus,
  Target,
  CheckCircle2,
  Smartphone,
  Award,
  Wallet,
  HeartPulse,
  Flag,
} from 'lucide-react';
import { useGameStore } from '../../store/gameStore';
import { LEAGUES, LEAGUE_MAP, getClubById, getClubName, getLeagueName } from '../../data/leagues';
import { AnimationState, CelebrationId, DifficultyId, GrowthCurveId, KitColors, LeagueId, PlayerStats, Position, TraitId } from '../../types/game';
import { TRAIT_LIST, TRAIT_MAP, getPlayerTraits } from '../../systems/traits/playerTraits';
import { footballAudio } from '../../systems/audio/soundEffects';
import { PlayerPortrait } from './PlayerPortrait';
import { FootballPhoneModal } from './FootballPhoneModal';
import { FCPlayerCard } from './FCPlayerCard';
import { HumanoidPlayer, HumanoidRenderState } from '../entities/HumanoidPlayer';

const Rookie3DPreview: React.FC<{
  kit: KitColors;
  skinTone: string;
  hairColor: string;
  heightCm: number;
  name: string;
  foot: 'R' | 'L';
  celeb: CelebrationId;
}> = ({ kit, skinTone, hairColor, heightCm, name, foot, celeb }) => {
  const stateRef = useRef<HumanoidRenderState>({
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
    speed: 0,
    anim: `celeb-${celeb}` as AnimationState,
    isControlled: false,
    isActiveCarrier: false,
    sentOff: false,
    powerCharge: 0,
    powerAction: 'none',
    hasYellow: false,
    dirtLevel: 0,
  });

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    stateRef.current.rotY += dt * 0.45;
    stateRef.current.anim = `celeb-${celeb}` as AnimationState;
  });

  return (
    <>
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#e0f2fe', '#14532d', 0.65]} />
      <directionalLight position={[2.8, 4.8, 3.6]} intensity={2.1} color="#fffdf4" />
      <directionalLight position={[-3, 3.2, -2.5]} intensity={1.0} color="#7dd3fc" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <circleGeometry args={[1.15, 28]} />
        <meshStandardMaterial color="#166534" roughness={0.85} />
      </mesh>
      <HumanoidPlayer
        kit={kit}
        skinTone={skinTone}
        hairColor={hairColor}
        heightCm={heightCm}
        number={99}
        playerName={name || 'ROOKIE'}
        preferredFoot={foot}
        stateRef={stateRef}
      />
      <OrbitControls enablePan={false} enableZoom={false} target={[0, 1.0, 0]} />
    </>
  );
};

const SKIN_OPTIONS = ['#f5d0b5', '#e8b896', '#d49b72', '#b97c52', '#8d5524'];
const HAIR_OPTIONS = ['#1a1410', '#4a3222', '#8b643b', '#c9a45c', '#e2e8f0'];

const SIGNATURE_CELEB_CHOICES: Array<{ id: CelebrationId; icon: string; label: string }> = [
  { id: 'siu', icon: '🦅', label: '점프 회전 (호우!)' },
  { id: 'crown', icon: '👑', label: '왕관 쓰기' },
  { id: 'shush', icon: '🤫', label: '쉿 포즈' },
  { id: 'camera', icon: '📸', label: '카메라 렌즈 닦기' },
  { id: 'slide', icon: '🛷', label: '무릎 슬라이딩' },
  { id: 'backflip', icon: '🤸', label: '백플립' },
  { id: 'cold', icon: '🥶', label: '아이스 콜드' },
  { id: 'zen', icon: '🧘', label: '명상' },
];

export const PlayerCareerCreate: React.FC = () => {
  const { setScreen, createPlayerCareer, useRealNames } = useGameStore();
  const [name, setName] = useState('손에이스');
  const [position, setPosition] = useState<Position>('ST');
  const [foot, setFoot] = useState<'R' | 'L'>('R');
  const [heightCm, setHeightCm] = useState(181);
  const [skinTone, setSkinTone] = useState(SKIN_OPTIONS[0]);
  const [hairColor, setHairColor] = useState(HAIR_OPTIONS[0]);
  const [leagueId, setLeagueId] = useState<LeagueId>('kleague1');
  const [clubId, setClubId] = useState('ulsan-hd');
  const [selectedTraits, setSelectedTraits] = useState<TraitId[]>(['torpedo', 'acrobatic', 'trickster']);
  const [signatureCeleb, setSignatureCeleb] = useState<CelebrationId>('crown');
  const [growthCurve, setGrowthCurve] = useState<GrowthCurveId>('early-bloomer');

  const clubs = LEAGUE_MAP[leagueId].clubs;
  const previewClub = getClubById(clubId);
  const outfieldTraits = TRAIT_LIST.filter(
    (t) => t.id !== 'spider-gk' && t.id !== 'sweeper-keeper' && t.id !== 'gk-far-reach'
  );

  const toggleTrait = (id: TraitId) => {
    setSelectedTraits((prev) => {
      if (prev.includes(id)) return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      if (prev.length >= 3) return [prev[1], prev[2], id];
      return [...prev, id];
    });
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#070b12] p-6">
      <div className="mx-auto w-full max-w-4xl">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setScreen('home')}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" /> 메인 메뉴
          </button>
          <h2 className="flex items-center gap-2 text-xl font-black text-white">
            <UserPlus className="h-5 w-5 text-sky-400" /> 선수 커리어 — 나만의 선수 생성
          </h2>
          <div className="w-24" />
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Player Identity & Physical */}
          <div className="space-y-4 rounded-2xl border border-white/10 bg-[#0d1526] p-5">
            {/* Live EA FC 27 Holographic Rookie Card Preview */}
            <div className="flex flex-col items-center gap-3 rounded-xl border border-sky-400/25 bg-black/35 p-4 sm:flex-row">
              <FCPlayerCard
                player={{
                  id: 'custom-preview',
                  name: name || '선수',
                  fakeName: name || '선수',
                  number: 99,
                  position,
                  overall: 72,
                  age: 19,
                  heightCm,
                  foot,
                  skinTone,
                  hairColor,
                  marketValue: 4.5,
                  wage: 18,
                  traits: selectedTraits,
                  stats: {
                    pac: position === 'LW' || position === 'RW' ? 78 : 74,
                    sho: position === 'ST' ? 76 : 68,
                    pas: position === 'CM' || position === 'CAM' ? 75 : 68,
                    dri: 74,
                    def: position === 'CB' ? 75 : 48,
                    phy: position === 'CB' ? 76 : 66,
                  },
                }}
                club={previewClub}
                useRealNames={useRealNames}
                enhanceLevel={1}
                size="sm"
                badgeLabel="ROOKIE"
              />
              <div>
                <div className="text-lg font-black text-white">{name || '이름 입력'}</div>
                <div className="text-xs font-bold text-sky-300">
                  {position} · {heightCm}cm · {foot === 'R' ? '오른발' : '왼발'}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {getClubName(previewClub, useRealNames)} 입단 예정
                </div>
                <div className="mt-2 text-[10px] font-semibold text-amber-300">
                  ⚡ OVR 성장에 따라 실버 → 골드 → UCL → ICON 카드 자동 진화!
                </div>
              </div>
            </div>

            {/* Live Interactive 3D Sculpted Rookie Preview performing chosen Signature Celebration! */}
            <div className="overflow-hidden rounded-xl border border-emerald-400/25 bg-gradient-to-b from-[#0b1829] to-[#050b14]">
              <div className="h-44 w-full">
                <Canvas
                  camera={{ position: [0, 1.28, 2.95], fov: 36 }}
                  gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
                >
                  <Suspense fallback={null}>
                    <Rookie3DPreview
                      kit={previewClub.homeKit}
                      skinTone={skinTone}
                      hairColor={hairColor}
                      heightCm={heightCm}
                      name={name}
                      foot={foot}
                      celeb={signatureCeleb}
                    />
                  </Suspense>
                </Canvas>
              </div>
              <div className="border-t border-white/10 bg-black/50 px-3 py-1 text-center text-[10px] font-bold text-emerald-300">
                🎭 실시간 3D 선수 미리보기 · 마우스 드래그 회전 · 시그니처 세리머니 적용 중!
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300">선수 이름</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={16}
                className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm font-bold text-white outline-none focus:border-sky-400"
                placeholder="선수 이름 입력"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-300">포지션</label>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {(['ST', 'LW', 'RW', 'CAM', 'CM', 'CB'] as Position[]).map((pos) => (
                  <button
                    key={pos}
                    onClick={() => setPosition(pos)}
                    className={`rounded-lg py-2 text-xs font-black transition ${
                      position === pos
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-300">주발</label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(['R', 'L'] as const).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFoot(f)}
                      className={`rounded-lg py-2 text-xs font-black ${
                        foot === f ? 'bg-emerald-500 text-slate-950' : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      {f === 'R' ? '오른발' : '왼발'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300">신장: {heightCm}cm</label>
                <input
                  type="range"
                  min={168}
                  max={198}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                  className="mt-3 w-full accent-sky-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-300">피부톤</label>
                <div className="mt-1.5 flex gap-2">
                  {SKIN_OPTIONS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setSkinTone(c)}
                      className={`h-7 w-7 rounded-full border-2 ${
                        skinTone === c ? 'border-emerald-400 scale-110' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300">헤어 컬러</label>
                <div className="mt-1.5 flex gap-2">
                  {HAIR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setHairColor(c)}
                      className={`h-7 w-7 rounded-full border-2 ${
                        hairColor === c ? 'border-emerald-400 scale-110' : 'border-white/20'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Signature Traits Picker (Pick up to 3 from 31 Outfield PlayStyles!) */}
            <div>
              <label className="text-xs font-bold text-slate-300">
                고유 특성 (40종 PlayStyles · 최대 3개 선택: {selectedTraits.length}/3)
              </label>
              <div className="mt-1.5 grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
                {outfieldTraits.map((tr) => {
                  const active = selectedTraits.includes(tr.id);
                  return (
                    <button
                      key={tr.id}
                      onClick={() => toggleTrait(tr.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left transition ${
                        active
                          ? tr.bgClass
                          : 'border-white/10 bg-white/5 text-slate-400 hover:bg-white/10'
                      }`}
                    >
                      <div className="text-xs font-black">
                        {tr.icon} {tr.name}
                      </div>
                      <div className="mt-0.5 text-[10px] opacity-80 leading-tight">
                        {tr.shortDesc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Starting Club Picker */}
          <div className="flex flex-col rounded-2xl border border-white/10 bg-[#0d1526] p-5">
            <div className="text-xs font-bold text-slate-300">데뷔 리그 & 소속 구단 선택</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {LEAGUES.map((lg) => (
                <button
                  key={lg.id}
                  onClick={() => {
                    setLeagueId(lg.id);
                    setClubId(lg.clubs[0].id);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    leagueId === lg.id ? 'bg-sky-500 text-slate-950' : 'bg-white/5 text-slate-300'
                  }`}
                >
                  {getLeagueName(lg, useRealNames).split(' ')[0]}
                </button>
              ))}
            </div>
            <div className="mt-3 grid max-h-64 grid-cols-2 gap-2 overflow-y-auto pr-1">
              {clubs.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setClubId(c.id)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold ${
                    clubId === c.id
                      ? 'border-sky-400 bg-sky-500/15 text-white'
                      : 'border-white/5 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span
                    className="h-4 w-1.5 rounded-full"
                    style={{ backgroundColor: c.emblemColor }}
                  />
                  <span className="truncate">{getClubName(c, useRealNames)}</span>
                </button>
              ))}
            </div>

            {/* Signature Celebration Picker */}
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-bold text-amber-300">
                고유 시그니처 세리머니 지정 (득점 시 기본 연출)
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {SIGNATURE_CELEB_CHOICES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSignatureCeleb(c.id)}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold transition ${
                      signatureCeleb === c.id
                        ? 'border-amber-400 bg-amber-400/20 text-amber-200'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {c.icon} {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Growth Curve Selector (Early Bloomer vs Standard vs Late Bloomer) */}
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-bold text-emerald-300">
                선수 성장 곡선 타입 (조기 완성형 vs 대기만성형)
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                {(
                  [
                    ['early-bloomer', '🚀 조기 완성형', '10~20대 초반 폭풍 성장'],
                    ['standard', '⚖️ 표준 균형형', '전 연령 꾸준한 성장'],
                    ['late-bloomer', '🍷 대기만성형', '후반 전성기·노련미 폭발'],
                  ] as const
                ).map(([cid, title, desc]) => (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => setGrowthCurve(cid)}
                    className={`rounded-xl border p-2 text-left transition ${
                      growthCurve === cid
                        ? 'border-emerald-400 bg-emerald-500/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-black">{title}</div>
                    <div className="text-[9px] text-slate-400">{desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={() =>
                createPlayerCareer(
                  name,
                  position,
                  foot,
                  heightCm,
                  skinTone,
                  hairColor,
                  clubId,
                  selectedTraits,
                  signatureCeleb,
                  growthCurve
                )
              }
              className="mt-auto pt-4"
            >
              <span className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-400 to-blue-500 py-3.5 text-sm font-black text-slate-950 shadow-lg hover:brightness-110">
                커리어 데뷔 시작하기
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// Interactive Timing Bar Training Mini-Game
const TrainingDrillModal: React.FC<{
  statKey: keyof PlayerStats;
  statLabel: string;
  onComplete: (gain: number) => void;
  onClose: () => void;
}> = ({ statLabel, onComplete, onClose }) => {
  const [cursor, setCursor] = useState(10);
  const [dir, setDir] = useState(1);
  const [hits, setHits] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  useEffect(() => {
    if (attempts >= 3) return;
    const id = window.setInterval(() => {
      setCursor((prev) => {
        const next = prev + dir * 3.4;
        if (next >= 96) {
          setDir(-1);
          return 96;
        }
        if (next <= 4) {
          setDir(1);
          return 4;
        }
        return next;
      });
    }, 24);
    return () => window.clearInterval(id);
  }, [dir, attempts]);

  const strike = () => {
    if (attempts >= 3) return;
    const isGreen = cursor >= 40 && cursor <= 60;
    const nextHits = hits + (isGreen ? 1 : 0);
    const nextAttempts = attempts + 1;
    setHits(nextHits);
    setAttempts(nextAttempts);
    if (isGreen) footballAudio.playTimedFinishChime();
    else footballAudio.playKick('pass');
    setResultMsg(isGreen ? 'PERFECT HIT! 🎯' : 'MISS! 중앙 그린존을 노리세요');
    if (nextAttempts >= 3) {
      const gain = nextHits === 3 ? 3 : nextHits === 2 ? 2 : 1;
      window.setTimeout(() => onComplete(gain), 750);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        strike();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-sky-400/40 bg-[#0c1424] p-6 text-center shadow-2xl">
        <div className="flex items-center justify-center gap-2 text-sky-400">
          <Target className="h-5 w-5" />
          <span className="text-sm font-black uppercase">훈련 미니게임 · {statLabel}</span>
        </div>
        <p className="mt-2 text-xs text-slate-300">
          게이지가 중앙 녹색 존(40~60%)을 지날 때 타이밍에 맞춰 클릭하세요! (3회 시도)
        </p>

        <div className="relative mt-6 h-8 w-full overflow-hidden rounded-full bg-slate-800">
          <div className="absolute left-[40%] top-0 h-full w-[20%] bg-emerald-500/45" />
          <div
            className="absolute top-0 h-full w-2.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_12px_#ffffff]"
            style={{ left: `${cursor}%` }}
          />
        </div>

        <div className="mt-3 text-xs font-bold text-amber-300">
          성공: {hits} / {attempts} (최대 3회)
        </div>
        {resultMsg && <div className="mt-1 text-sm font-black text-emerald-300">{resultMsg}</div>}

        <div className="mt-5 flex justify-center gap-3">
          <button
            onClick={strike}
            disabled={attempts >= 3}
            className="rounded-xl bg-emerald-500 px-8 py-3 text-sm font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {attempts >= 3 ? '훈련 완료!' : '타이밍 슛 / 패스! (Space)'}
          </button>
          <button
            onClick={onClose}
            className="rounded-xl bg-white/10 px-4 py-3 text-xs font-bold text-slate-200 hover:bg-white/20"
          >
            취소
          </button>
        </div>
      </div>
    </div>
  );
};

export const PlayerCareerHub: React.FC = () => {
  const {
    playerCareer,
    useRealNames,
    setScreen,
    startMatch,
    applyPlayerTraining,
    performPlayerRehab,
    buyPlayerAsset,
    completeNationalCallup,
    retirePlayerLegend,
    acceptTransferOffer,
    rejectTransferOffer,
    resetPlayerCareer,
    setPlayerSignatureCelebration,
  } = useGameStore();

  const [drillTarget, setDrillTarget] = useState<{
    key: keyof PlayerStats;
    label: string;
  } | null>(null);
  const [trainingIntensity, setTrainingIntensity] = useState<'light' | 'standard' | 'intense'>('standard');
  const [matchDifficulty, setMatchDifficulty] = useState<DifficultyId>('amateur');
  const [matchHalfSec, setMatchHalfSec] = useState<number>(120);
  const [showPhone, setShowPhone] = useState(false);
  const [showBriefing, setShowBriefing] = useState(false);
  const [showRehabModal, setShowRehabModal] = useState(false);
  const [showRetirementModal, setShowRetirementModal] = useState(false);

  if (!playerCareer) {
    return <PlayerCareerCreate />;
  }

  const club = getClubById(playerCareer.clubId);
  const league = LEAGUE_MAP[club.leagueId];
  const opponents = league.clubs.filter((c) => c.id !== club.id);
  const nextOpponent = opponents[(playerCareer.week - 1) % opponents.length];

  const statRows: Array<[keyof PlayerStats, string]> = [
    ['pac', 'PAC (스피드)'],
    ['sho', 'SHO (슈팅)'],
    ['pas', 'PAS (패스)'],
    ['dri', 'DRI (드리블)'],
    ['def', 'DEF (수비)'],
    ['phy', 'PHY (피지컬)'],
  ];

  const playNextMatch = () => {
    setShowBriefing(false);
    const times: Array<'day' | 'evening' | 'night'> = ['day', 'evening', 'night'];
    const weathers: Array<'clear' | 'humid' | 'rain'> = ['clear', 'clear', 'humid', 'rain'];
    startMatch({
      mode: 'player-career',
      homeClubId: club.id,
      awayClubId: nextOpponent.id,
      homeFormation: club.defaultFormation,
      awayFormation: nextOpponent.defaultFormation,
      difficulty: matchDifficulty,
      halfDurationSec: matchHalfSec,
      timeOfDay: times[playerCareer.week % times.length],
      weather: weathers[playerCareer.week % weathers.length],
      lockedPlayerId: playerCareer.player.id,
    });
  };

  const playNationalAMatch = () => {
    const rivals = ['nat-jpn', 'nat-fra', 'nat-bra', 'nat-esp', 'nat-ger'];
    const oppNatId = rivals[playerCareer.week % rivals.length];
    completeNationalCallup();
    startMatch({
      mode: 'kickoff',
      homeClubId: 'nat-kor',
      awayClubId: oppNatId,
      userTeam: 'home',
      homeFormation: '4-2-3-1',
      awayFormation: '4-3-3',
      difficulty: 'amateur',
      halfDurationSec: 150,
      timeOfDay: 'night',
      weather: 'clear',
    });
  };

  const isInjured = (playerCareer.injuryWeeks ?? 0) > 0;
  const lockerPos =
    (playerCareer.coachTrust ?? 58) >= 80
      ? 'center'
      : (playerCareer.coachTrust ?? 58) >= 62
      ? 'mid'
      : 'corner';
  const jerseyRank = playerCareer.jerseySalesRank ?? 12;
  const wealth = playerCareer.personalWealth ?? 85;
  const trainerLv = playerCareer.trainerLevel ?? 0;
  const agentTier = playerCareer.agentTier ?? 'local';

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#070b12] p-6">
      <div className="mx-auto w-full max-w-6xl">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setScreen('home')}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" /> 메인 메뉴
          </button>
          <div className="text-center">
            <div className="text-xs font-bold text-sky-400">
              PLAYER CAREER · SEASON {playerCareer.season} · WEEK {playerCareer.week}
              {playerCareer.isClubCaptain ? ' · ©️ 구단 주장' : ''}
              {' · '}
              {playerCareer.growthCurve === 'early-bloomer'
                ? '🚀 조기 완성형'
                : playerCareer.growthCurve === 'late-bloomer'
                ? '🍷 대기만성형'
                : '⚖️ 표준형'}
            </div>
            <h2 className="text-xl font-black text-white">
              {playerCareer.player.name} — {getClubName(club, useRealNames)}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowPhone(true)}
              className="flex items-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-black text-sky-200 hover:bg-sky-500/25"
            >
              <Smartphone className="h-3.5 w-3.5" /> SNS / 발롱도르
            </button>
            <button
              onClick={() => setShowRetirementModal(true)}
              className="flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-black text-amber-200 hover:bg-amber-500/25"
            >
              <Award className="h-3.5 w-3.5" /> 레전드 은퇴식
            </button>
            <button
              onClick={resetPlayerCareer}
              className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" /> 새 커리어
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Left: Evolving EA FC 27 Holographic Career Player Card & Stats */}
          <div className="rounded-2xl border border-sky-400/25 bg-gradient-to-b from-[#0f1d36] to-[#0a101e] p-5">
            <div className="mb-3 flex justify-center">
              <FCPlayerCard
                player={playerCareer.player}
                club={club}
                useRealNames={useRealNames}
                enhanceLevel={Math.min(8, Math.max(1, Math.floor((playerCareer.player.overall - 68) / 4)))}
                size="md"
                badgeLabel={playerCareer.isClubCaptain ? '© CAPTAIN' : `S${playerCareer.season} PRO`}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <PlayerPortrait player={playerCareer.player} club={club} size="sm" />
                <div>
                  <div className="text-xl font-black text-amber-300">
                    OVR {playerCareer.player.overall}
                  </div>
                  <div className="text-xs font-black text-sky-300">
                    {playerCareer.player.position} · #{playerCareer.player.number}
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-black text-white">{playerCareer.player.name}</div>
                <div className="text-[11px] text-slate-400">
                  시장가치 €{playerCareer.player.marketValue}M · 주급 €{playerCareer.player.wage}K
                </div>
              </div>
            </div>

            {/* Player Signature Traits on Career Card */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {getPlayerTraits(playerCareer.player).map((tid) => {
                const meta = TRAIT_MAP[tid];
                return (
                  <span
                    key={tid}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-black ${meta.bgClass}`}
                  >
                    {meta.icon} {meta.name}
                  </span>
                );
              })}
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 rounded-xl bg-black/30 p-3 text-center text-xs">
              <div>
                <div className="font-mono text-base font-black text-white">
                  {playerCareer.matchesPlayed}
                </div>
                <div className="text-[10px] text-slate-400">출전</div>
              </div>
              <div>
                <div className="font-mono text-base font-black text-emerald-400">
                  {playerCareer.goals}
                </div>
                <div className="text-[10px] text-slate-400">득점</div>
              </div>
              <div>
                <div className="font-mono text-base font-black text-sky-400">
                  {playerCareer.assists}
                </div>
                <div className="text-[10px] text-slate-400">도움</div>
              </div>
              <div>
                <div className="font-mono text-base font-black text-amber-300">
                  {playerCareer.avgRating}
                </div>
                <div className="text-[10px] text-slate-400">평균평점</div>
              </div>
            </div>

            {/* Next-OVR Growth XP Progress Bar */}
            {(() => {
              const xpPct = Math.min(
                98,
                Math.round(((playerCareer.trainingPoints * 35 + playerCareer.goals * 18 + playerCareer.matchesPlayed * 12) % 100))
              );
              return (
                <div className="mt-3 rounded-xl border border-sky-400/25 bg-black/35 px-3 py-2">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-bold">
                    <span className="text-sky-300">
                      📈 다음 OVR ({Math.min(99, playerCareer.player.overall + 1)}) 성장 진척도
                    </span>
                    <span className="font-mono text-emerald-300">{xpPct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all"
                      style={{ width: `${Math.max(8, xpPct)}%` }}
                    />
                  </div>
                </div>
              );
            })()}

            {/* Physical Condition & Starting XI Competition Pressure */}
            {(() => {
              const cond = playerCareer.condition ?? 88;
              const trust = playerCareer.coachTrust ?? 68;
              const roleBadge =
                trust >= 80
                  ? { txt: '⭐ 핵심 주전 확고', cls: 'text-emerald-300 bg-emerald-500/15' }
                  : trust >= 55
                  ? { txt: '⚔️ 주전 경쟁 중', cls: 'text-amber-300 bg-amber-500/15' }
                  : { txt: '⚠️ 교체 위기 (분발 필요)', cls: 'text-rose-300 bg-rose-500/15' };
              return (
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>컨디션</span>
                      <span className="font-mono font-bold text-white">{cond}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={cond >= 70 ? 'h-full bg-emerald-400' : cond >= 50 ? 'h-full bg-amber-400' : 'h-full bg-rose-500'}
                        style={{ width: `${cond}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-400">
                      <span>감독 신뢰도</span>
                      <span className="font-mono font-bold text-white">{trust}%</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                      <div className="h-full bg-sky-400" style={{ width: `${trust}%` }} />
                    </div>
                  </div>
                  <div className={`col-span-2 rounded-lg px-2 py-1 text-center text-[11px] font-black ${roleBadge.cls}`}>
                    {roleBadge.txt}
                  </div>
                </div>
              );
            })()}

            {/* Locker Room Seat Hierarchy & Jersey Sales Rank */}
            <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-black text-slate-300">🚪 라커룸 자리 배치</span>
                <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-300">
                  👕 유니폼 판매 팀 #{jerseyRank}위
                </span>
              </div>
              <div className="mt-2 grid grid-cols-5 gap-1 text-center text-[9px] font-bold">
                {(['구석(신입)', '좌측', '중앙(에이스)', '우측', '구석'] as const).map((seat, idx) => {
                  const isMine =
                    (lockerPos === 'corner' && idx === 0) ||
                    (lockerPos === 'mid' && idx === 1) ||
                    (lockerPos === 'center' && idx === 2);
                  return (
                    <div
                      key={seat}
                      className={`rounded-md py-1.5 ${
                        isMine
                          ? 'border border-emerald-400 bg-emerald-500/25 text-emerald-200 font-black'
                          : 'bg-white/5 text-slate-500'
                      }`}
                    >
                      {isMine ? '★ 나' : seat.split('(')[0]}
                    </div>
                  );
                })}
              </div>
              <div className="mt-1.5 text-[10px] text-slate-400">
                {lockerPos === 'center'
                  ? '라커룸 정중앙 에이스 자리! 선발 명단 맨 위에 이름이 오릅니다.'
                  : lockerPos === 'mid'
                  ? '로테이션 자리 확보! 조금만 더 활약하면 중앙 에이스 자리를 꿰찹니다.'
                  : '신입 유망주 구석 자리 · 경기 전 벤치 명단부터 확인하는 서러운 시절!'}
              </div>
            </div>

            {/* 6 Core Attributes */}
            <div className="mt-4 space-y-2.5">
              {statRows.map(([k, lbl]) => {
                const v = playerCareer.player.stats[k];
                return (
                  <div key={k}>
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-300">{lbl}</span>
                      <span className="font-mono text-white">{v}</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
                        style={{ width: `${v}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Career Hall-of-Fame Legend Milestones */}
            <div className="mt-4 rounded-xl border border-amber-400/25 bg-black/35 p-3">
              <div className="mb-2 text-[11px] font-black text-amber-300">
                🏅 커리어 레전드 업적 마일스톤
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                {[
                  ['⚽ 프로 데뷔골', playerCareer.goals >= 1],
                  ['🔥 통산 10골 돌파', playerCareer.goals >= 10],
                  ['⭐ OVR 80 주전 도약', playerCareer.player.overall >= 80],
                  ['👑 OVR 88 월드클래스', playerCareer.player.overall >= 88],
                  ['🇰🇷 국가대표 발탁', (playerCareer.nationalCaps ?? 0) >= 1],
                  ['©️ 구단 주장 임명', Boolean(playerCareer.isClubCaptain)],
                ].map(([label, unlocked]) => (
                  <div
                    key={String(label)}
                    className={`rounded-lg border px-2 py-1 font-bold ${
                      unlocked
                        ? 'border-amber-400/60 bg-amber-400/20 text-amber-200'
                        : 'border-white/5 bg-white/5 text-slate-500'
                    }`}
                  >
                    {unlocked ? '✅ ' : '🔒 '}
                    {label}
                  </div>
                ))}
              </div>
            </div>

            {/* Custom Signature Celebration Switcher */}
            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="mb-1.5 text-[11px] font-black text-amber-300">
                ⭐ 내 시그니처 세리머니
              </div>
              <div className="grid grid-cols-2 gap-1">
                {SIGNATURE_CELEB_CHOICES.map((c) => {
                  const active = (playerCareer.player.signatureCelebration ?? 'siu') === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => setPlayerSignatureCelebration(c.id)}
                      className={`rounded-lg px-2 py-1 text-left text-[10px] font-bold transition ${
                        active
                          ? 'bg-amber-400 text-slate-950 font-black'
                          : 'bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {c.icon} {c.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Center: Next Match / National Callup / Rehab + Training Drills */}
          <div className="flex flex-col gap-5">
            {/* National Team A-Match Callup Alert! */}
            {playerCareer.nationalCallupPending && (
              <div className="rounded-2xl border-2 border-rose-400/70 bg-gradient-to-r from-rose-950/60 via-slate-900 to-blue-950/60 p-4 shadow-xl">
                <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                  <Flag className="h-4 w-4 text-rose-400" /> 🇰🇷 대한민국 국가대표 차출 (A매치 데이)!
                </div>
                <p className="mt-1 text-xs text-slate-200">
                  리그에서의 맹활약으로 대표팀에 전격 발탁되었습니다! 손흥민·이강인·김민재와 함께 태극마크를 달고 뛰세요!
                </p>
                <button
                  onClick={playNationalAMatch}
                  className="mt-3 w-full rounded-xl bg-gradient-to-r from-rose-500 to-blue-600 py-2.5 text-xs font-black text-white shadow-lg hover:brightness-110"
                >
                  🇰🇷 A매치 국가대표 출전하기 (출전 수당 +€90K)
                </button>
              </div>
            )}

            {/* Next Match OR Injury Rehab Card */}
            {isInjured ? (
              <div className="rounded-2xl border-2 border-rose-500/60 bg-rose-950/30 p-5">
                <div className="flex items-center gap-2 text-xs font-black text-rose-300">
                  <HeartPulse className="h-4 w-4 animate-pulse" /> 🚑{' '}
                  {playerCareer.injuryPart === 'ankle'
                    ? '발목 인대 염좌'
                    : playerCareer.injuryPart === 'shoulder'
                    ? '어깨 탈구'
                    : '햄스트링 부상'}{' '}
                  재활 중 (남은 기간: {playerCareer.injuryWeeks}주)
                </div>
                <p className="mt-2 text-xs text-slate-200">
                  무리한 훈련/경기로 부상을 당했습니다. 재활 미니게임을 성공시켜 조기 복귀 후 극적인 복귀포 스토리를 쓰세요!
                </p>
                <button
                  onClick={() => setShowRehabModal(true)}
                  className="mt-4 w-full rounded-xl bg-rose-500 py-3 text-sm font-black text-white hover:bg-rose-400"
                >
                  🏥 재활 집중 훈련 미니게임 시작
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-400/30 bg-[#0d1828] p-5">
                <div className="text-xs font-black tracking-widest text-emerald-400">
                  NEXT FIXTURE {playerCareer.wasJustInjured ? '· 🔥 부상 복귀전!' : '· 터치라인 전술 미션'}
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <div className="font-bold text-white">{getClubName(club, useRealNames)}</div>
                  <span className="text-xs font-black text-slate-400">VS</span>
                  <div className="font-bold text-white">
                    {getClubName(nextOpponent, useRealNames)}
                  </div>
                </div>
                {playerCareer.activeMission && (
                  <div className="mt-3 rounded-xl border border-sky-400/25 bg-sky-950/35 p-2.5 text-xs">
                    <div className="font-black text-sky-300">
                      📋 감독 지시: {playerCareer.activeMission.title}
                    </div>
                    <div className="mt-0.5 text-[11px] italic text-slate-300">
                      {playerCareer.activeMission.coachQuote}
                    </div>
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <div className="flex gap-1">
                    {(['beginner', 'amateur', 'professional', 'worldclass'] as DifficultyId[]).map((d) => (
                      <button
                        key={d}
                        onClick={() => setMatchDifficulty(d)}
                        className={`rounded-md px-2 py-1 font-bold ${
                          matchDifficulty === d
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {d === 'beginner' ? '비기너' : d === 'amateur' ? '아마추어' : d === 'professional' ? '프로' : '월클'}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-1">
                    {[60, 120, 180].map((sec) => (
                      <button
                        key={sec}
                        onClick={() => setMatchHalfSec(sec)}
                        className={`rounded-md px-2 py-1 font-mono font-bold ${
                          matchHalfSec === sec
                            ? 'bg-sky-400 text-slate-950'
                            : 'bg-white/5 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {sec / 60}분
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  onClick={() => setShowBriefing(true)}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-black text-slate-950 hover:bg-emerald-400"
                >
                  <Play className="h-4 w-4 fill-slate-950" /> 터치라인 브리핑 & 경기 출전
                </button>
              </div>
            )}

            {/* Interactive Training Hub */}
            <div className="rounded-2xl border border-white/10 bg-[#0d1526] p-5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-black text-white">
                  <Dumbbell className="h-4 w-4 text-sky-400" /> 주간 훈련 미니게임
                </span>
                <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 text-xs font-bold text-sky-300">
                  남은 훈련권: {playerCareer.trainingPoints}
                </span>
              </div>
              {/* Training Intensity Selector */}
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-[11px]">
                {(
                  [
                    ['light', '회복 (+컨디션)'],
                    ['standard', '표준 훈련'],
                    ['intense', '지옥 훈련 (+1보너스)'],
                  ] as const
                ).map(([lvl, label]) => (
                  <button
                    key={lvl}
                    onClick={() => setTrainingIntensity(lvl)}
                    className={`rounded-lg py-1.5 font-black transition ${
                      trainingIntensity === lvl
                        ? lvl === 'intense'
                          ? 'bg-rose-500 text-white'
                          : lvl === 'light'
                            ? 'bg-emerald-400 text-slate-950'
                            : 'bg-sky-400 text-slate-950'
                        : 'bg-white/5 text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {statRows.map(([k, lbl]) => (
                  <button
                    key={k}
                    disabled={playerCareer.trainingPoints <= 0}
                    onClick={() => setDrillTarget({ key: k, label: lbl })}
                    className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-left text-xs font-bold text-slate-200 transition hover:border-sky-400 hover:bg-sky-500/15 disabled:opacity-40"
                  >
                    <div>{lbl}</div>
                    <div className="text-[10px] text-emerald-400">미니게임으로 +1~3 성장</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Transfer Offers Inbox */}
          <div className="rounded-2xl border border-white/10 bg-[#0d1526] p-5">
            <div className="flex items-center gap-2 text-sm font-black text-white">
              <Mail className="h-4 w-4 text-amber-400" /> 타 구단 이적 오퍼함
            </div>
              <p className="mt-1 text-xs text-slate-400">
              경기 평점이 높을수록 6대 리그 빅클럽에서 영입 제안이 도착합니다.
            </p>

            <div className="mt-4 space-y-3">
              {playerCareer.offers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-500">
                  현재 도착한 이적 오퍼가 없습니다.
                  <br />
                  경기에 출전해 높은 평점을 기록해 보세요!
                </div>
              ) : (
                playerCareer.offers.map((offer) => {
                  const targetClub = getClubById(offer.fromClubId);
                  return (
                    <div
                      key={offer.id}
                      className="rounded-xl border border-amber-400/25 bg-amber-500/5 p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-black text-white">
                          {getClubName(targetClub, useRealNames)}
                        </span>
                        <span className="rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                          {offer.role}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-300">
                        제안 주급: <strong className="text-emerald-400">€{offer.wage}K</strong>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => acceptTransferOffer(offer.id)}
                          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-500 py-1.5 text-xs font-black text-slate-950 hover:bg-emerald-400"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> 이적 수락
                        </button>
                        <button
                          onClick={() => rejectTransferOffer(offer.id)}
                          className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-white/20"
                        >
                          거절
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Personal Wealth & Career Assets Investment Shop */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-black text-emerald-300">
                  <Wallet className="h-3.5 w-3.5" /> 연봉 자산 활용
                </span>
                <span className="font-mono text-xs font-black text-amber-300">
                  보유 자산 €{wealth}K
                </span>
              </div>
              <div className="mt-2.5 space-y-1.5 text-[11px]">
                <button
                  disabled={trainerLv >= 3 || wealth < (trainerLv + 1) * 120}
                  onClick={() => buyPlayerAsset('trainer')}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left hover:border-emerald-400/50 disabled:opacity-40"
                >
                  <div>
                    <div className="font-black text-white">🏋️ 개인 전담 트레이너 (Lv.{trainerLv}/3)</div>
                    <div className="text-[10px] text-slate-400">훈련 스탯 성장 영구 보너스</div>
                  </div>
                  <span className="font-mono font-black text-emerald-300">
                    {trainerLv >= 3 ? 'MAX' : `€${(trainerLv + 1) * 120}K`}
                  </span>
                </button>
                <button
                  disabled={agentTier === 'super' || wealth < (agentTier === 'local' ? 200 : 450)}
                  onClick={() => buyPlayerAsset(agentTier === 'local' ? 'agent-europe' : 'agent-super')}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left hover:border-amber-400/50 disabled:opacity-40"
                >
                  <div>
                    <div className="font-black text-white">
                      💼 {agentTier === 'local' ? '유럽 전문 에이전트 고용' : agentTier === 'europe' ? '슈퍼 에이전트 교체' : '슈퍼 에이전트 보유 중'}
                    </div>
                    <div className="text-[10px] text-slate-400">즉시 빅클럽 오퍼 & 주급 대폭 인상</div>
                  </div>
                  <span className="font-mono font-black text-amber-300">
                    {agentTier === 'super' ? 'VIP' : agentTier === 'local' ? '€200K' : '€450K'}
                  </span>
                </button>
                <button
                  disabled={wealth < 60}
                  onClick={() => buyPlayerAsset('recovery')}
                  className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left hover:border-sky-400/50 disabled:opacity-40"
                >
                  <div>
                    <div className="font-black text-white">✨ 프라이빗 회복 센터</div>
                    <div className="text-[10px] text-slate-400">컨디션 100% 회복 & 부상 -1주</div>
                  </div>
                  <span className="font-mono font-black text-sky-300">€60K</span>
                </button>
              </div>
            </div>

            {/* Media Reactions & Transfer Rumor Ticker */}
            <div className="mt-5 border-t border-white/10 pt-4">
              <div className="text-xs font-black uppercase tracking-wider text-sky-300">
                📰 언론 반응 & 이적 루머
              </div>
              <ul className="mt-2 space-y-2 text-xs text-slate-300">
                {(playerCareer.mediaFeed && playerCareer.mediaFeed.length > 0
                  ? playerCareer.mediaFeed
                  : ['[시즌 프리뷰] 새 시즌 주전 경쟁과 이적 시장의 눈이 당신에게 쏠립니다.']
                )
                  .slice(0, 5)
                  .map((news, idx) => (
                    <li key={idx} className="rounded-lg bg-white/5 px-2.5 py-2 leading-snug">
                      {news}
                    </li>
                  ))}
              </ul>
            </div>
          </div>
        </div>
      </div>

      {drillTarget && (
        <TrainingDrillModal
          statKey={drillTarget.key}
          statLabel={drillTarget.label}
          onComplete={(gain) => {
            applyPlayerTraining(drillTarget.key, gain, trainingIntensity);
            setDrillTarget(null);
          }}
          onClose={() => setDrillTarget(null)}
        />
      )}

      {/* Rehab Mini-Game Modal when Injured */}
      {showRehabModal && (
        <TrainingDrillModal
          statKey="phy"
          statLabel="🏥 부상 재활 집중 치료"
          onComplete={(gain) => {
            performPlayerRehab(gain >= 2 ? 0.85 : 0.4);
            setShowRehabModal(false);
          }}
          onClose={() => setShowRehabModal(false)}
        />
      )}

      {/* Pre-Match Touchline Tactical Briefing Modal */}
      {showBriefing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-emerald-400/40 bg-[#0b1424] p-6 shadow-2xl">
            <div className="text-xs font-black uppercase tracking-widest text-emerald-400">
              📋 TOUCHLINE TACTICAL BRIEFING
            </div>
            <h3 className="mt-1 text-xl font-black text-white">
              {getClubName(club, useRealNames)} vs {getClubName(nextOpponent, useRealNames)}
            </h3>
            <div className="mt-4 rounded-xl border border-sky-400/30 bg-sky-950/35 p-4 text-xs">
              <div className="font-black text-sky-300">
                감독 전술 지시: {playerCareer.activeMission?.title ?? '팀 승리 기여'}
              </div>
              <p className="mt-1.5 text-sm font-bold text-white">
                {playerCareer.activeMission?.coachQuote ?? '"오늘 경기에서 네 가치를 증명해라!"'}
              </p>
              <div className="mt-2.5 flex gap-3 text-[11px] font-bold text-amber-300">
                <span>성공 보상: 신뢰도 +{playerCareer.activeMission?.rewardTrust ?? 8}</span>
                <span>보너스 +€{playerCareer.activeMission?.rewardCash ?? 100}K</span>
              </div>
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                onClick={playNextMatch}
                className="flex-1 rounded-xl bg-emerald-500 py-3 text-sm font-black text-slate-950 hover:bg-emerald-400"
              >
                임무 수락 & 경기장 입장!
              </button>
              <button
                onClick={() => setShowBriefing(false)}
                className="rounded-xl bg-white/10 px-4 py-3 text-xs font-bold text-slate-300 hover:bg-white/20"
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Legend Retirement Guard of Honor Cutscene Modal */}
      {showRetirementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
          <div className="w-full max-w-lg rounded-3xl border-2 border-amber-400/60 bg-gradient-to-b from-[#171206] via-[#0b1220] to-[#080c14] p-7 text-center shadow-[0_0_80px_rgba(251,191,36,0.28)]">
            <div className="text-xs font-black tracking-[0.25em] text-amber-300 uppercase">
              🏆 LEGEND GUARD OF HONOR · RETIREMENT TRIBUTE
            </div>
            <div className="mt-4 flex justify-center">
              <PlayerPortrait player={playerCareer.player} club={club} size="lg" />
            </div>
            <h2 className="mt-3 text-2xl font-black text-white">
              #{playerCareer.player.number} {playerCareer.player.name} — 영원한 전설로
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-amber-100/85">
              후반 88분 교체 사인이 뜨자 양 팀 선수단 전원이 도열해 <strong>가드 오브 아너(Guard of Honor)</strong>를 펼칩니다.
              6만 관중의 기립박수 속에 {getClubName(club, useRealNames)}의 등번호 #{playerCareer.player.number}은 구단 영구 결번으로 헌정되었습니다.
            </p>
            <div className="mt-4 grid grid-cols-4 gap-2 rounded-2xl bg-white/5 p-3 text-xs">
              <div>
                <div className="font-mono text-lg font-black text-white">{playerCareer.matchesPlayed}</div>
                <div className="text-[10px] text-slate-400">통산 출전</div>
              </div>
              <div>
                <div className="font-mono text-lg font-black text-emerald-400">{playerCareer.goals}</div>
                <div className="text-[10px] text-slate-400">통산 득점</div>
              </div>
              <div>
                <div className="font-mono text-lg font-black text-sky-400">{playerCareer.nationalCaps ?? 0}</div>
                <div className="text-[10px] text-slate-400">A매치</div>
              </div>
              <div>
                <div className="font-mono text-lg font-black text-amber-300">€{wealth}K</div>
                <div className="text-[10px] text-slate-400">총 자산</div>
              </div>
            </div>
            <div className="mt-6 flex justify-center gap-3">
              <button
                onClick={() => {
                  retirePlayerLegend();
                  setShowRetirementModal(false);
                }}
                className="rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-black text-slate-950 hover:bg-amber-300"
              >
                명예의 전당 헌액 완료
              </button>
              <button
                onClick={() => setShowRetirementModal(false)}
                className="rounded-xl bg-white/10 px-4 py-2.5 text-xs font-bold text-slate-200 hover:bg-white/20"
              >
                현역 계속 뛰기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Virtual Smartphone SNS & Ballon d'Or Modal */}
      {showPhone && <FootballPhoneModal mode="player" onClose={() => setShowPhone(false)} />}
    </div>
  );
};

