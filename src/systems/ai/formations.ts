import { DifficultyId, FormationId, Position, TacticId } from '../../types/game';

export interface FormationSlot {
  role: Position;
  // Base normalized position for Home team attacking +X
  // x: -48 (own goal) .. +35 (opponent half), z: -28 (left wing) .. +28 (right wing)
  x: number;
  z: number;
}

export const ALL_FORMATIONS: FormationId[] = [
  '4-3-3',
  '4-4-2',
  '4-2-3-1',
  '3-5-2',
  '5-3-2',
  '3-4-3',
  '4-1-4-1',
];

export const FORMATION_DESCRIPTIONS: Record<FormationId, string> = {
  '4-3-3': '측면 윙어 돌파 · 균형형 공격',
  '4-4-2': '투톱 압박 · 클래식 두 줄 수비',
  '4-2-3-1': '더블 볼란치 · 공미 창의력 극대화',
  '3-5-2': '쓰리백 · 윙백 폭넓은 중원 지배',
  '5-3-2': '파이브백 잠그기 · 날카로운 역습 투톱',
  '3-4-3': '전방 쓰리톱 하이프레싱 · 초공격형',
  '4-1-4-1': '원볼란치 앵커 · 탄탄한 미드필드 밀집',
};

export const FORMATIONS: Record<FormationId, FormationSlot[]> = {
  '4-3-3': [
    { role: 'GK', x: -49.5, z: 0 },
    { role: 'LB', x: -33, z: -22 },
    { role: 'CB', x: -36, z: -8 },
    { role: 'CB', x: -36, z: 8 },
    { role: 'RB', x: -33, z: 22 },
    { role: 'CDM', x: -18, z: 0 },
    { role: 'CM', x: -8, z: -13 },
    { role: 'CM', x: -8, z: 13 },
    { role: 'LW', x: 18, z: -21 },
    { role: 'RW', x: 18, z: 21 },
    { role: 'ST', x: 24, z: 0 },
  ],
  '4-4-2': [
    { role: 'GK', x: -49.5, z: 0 },
    { role: 'LB', x: -34, z: -22 },
    { role: 'CB', x: -37, z: -8 },
    { role: 'CB', x: -37, z: 8 },
    { role: 'RB', x: -34, z: 22 },
    { role: 'LW', x: -8, z: -22 },
    { role: 'CM', x: -13, z: -8 },
    { role: 'CM', x: -13, z: 8 },
    { role: 'RW', x: -8, z: 22 },
    { role: 'ST', x: 20, z: -9 },
    { role: 'ST', x: 20, z: 9 },
  ],
  '4-2-3-1': [
    { role: 'GK', x: -49.5, z: 0 },
    { role: 'LB', x: -34, z: -22 },
    { role: 'CB', x: -37, z: -8 },
    { role: 'CB', x: -37, z: 8 },
    { role: 'RB', x: -34, z: 22 },
    { role: 'CDM', x: -19, z: -9 },
    { role: 'CDM', x: -19, z: 9 },
    { role: 'LW', x: 8, z: -21 },
    { role: 'CAM', x: 9, z: 0 },
    { role: 'RW', x: 8, z: 21 },
    { role: 'ST', x: 24, z: 0 },
  ],
  '3-5-2': [
    { role: 'GK', x: -49.5, z: 0 },
    { role: 'CB', x: -36, z: -14 },
    { role: 'CB', x: -38, z: 0 },
    { role: 'CB', x: -36, z: 14 },
    { role: 'LB', x: -12, z: -24 },
    { role: 'CDM', x: -20, z: 0 },
    { role: 'CM', x: -4, z: -10 },
    { role: 'CM', x: -4, z: 10 },
    { role: 'RB', x: -12, z: 24 },
    { role: 'ST', x: 21, z: -9 },
    { role: 'ST', x: 21, z: 9 },
  ],
  '5-3-2': [
    { role: 'GK', x: -49.5, z: 0 },
    { role: 'LB', x: -30, z: -24 },
    { role: 'CB', x: -37, z: -12 },
    { role: 'CB', x: -39, z: 0 },
    { role: 'CB', x: -37, z: 12 },
    { role: 'RB', x: -30, z: 24 },
    { role: 'CM', x: -12, z: -12 },
    { role: 'CDM', x: -18, z: 0 },
    { role: 'CM', x: -12, z: 12 },
    { role: 'ST', x: 19, z: -9 },
    { role: 'ST', x: 19, z: 9 },
  ],
  '3-4-3': [
    { role: 'GK', x: -49.5, z: 0 },
    { role: 'CB', x: -35, z: -15 },
    { role: 'CB', x: -37, z: 0 },
    { role: 'CB', x: -35, z: 15 },
    { role: 'LB', x: -10, z: -23 },
    { role: 'CM', x: -14, z: -8 },
    { role: 'CM', x: -14, z: 8 },
    { role: 'RB', x: -10, z: 23 },
    { role: 'LW', x: 17, z: -19 },
    { role: 'RW', x: 17, z: 19 },
    { role: 'ST', x: 25, z: 0 },
  ],
  '4-1-4-1': [
    { role: 'GK', x: -49.5, z: 0 },
    { role: 'LB', x: -34, z: -22 },
    { role: 'CB', x: -37, z: -8 },
    { role: 'CB', x: -37, z: 8 },
    { role: 'RB', x: -34, z: 22 },
    { role: 'CDM', x: -22, z: 0 },
    { role: 'LW', x: 4, z: -22 },
    { role: 'CM', x: -2, z: -9 },
    { role: 'CM', x: -2, z: 9 },
    { role: 'RW', x: 4, z: 22 },
    { role: 'ST', x: 24, z: 0 },
  ],
};

export interface TacticModifiers {
  name: string;
  shortLabel: string;
  lineShift: number; // meters forward/back
  pressRadius: number;
  widthScale: number;
  runFrequency: number;
}

export const TACTICS: Record<TacticId, TacticModifiers> = {
  1: {
    name: '전원공격',
    shortLabel: '1: 전원공격',
    lineShift: 12,
    pressRadius: 22,
    widthScale: 1.12,
    runFrequency: 1.5,
  },
  2: {
    name: '밸런스',
    shortLabel: '2: 밸런스',
    lineShift: 0,
    pressRadius: 15,
    widthScale: 1.0,
    runFrequency: 1.0,
  },
  3: {
    name: '역습',
    shortLabel: '3: 역습',
    lineShift: -7,
    pressRadius: 13,
    widthScale: 0.94,
    runFrequency: 1.65,
  },
  4: {
    name: '전원수비',
    shortLabel: '4: 전원수비',
    lineShift: -15,
    pressRadius: 10,
    widthScale: 0.82,
    runFrequency: 0.55,
  },
};

export interface DifficultyProfile {
  label: string;
  aiSpeedMult: number;
  decisionIntervalSec: number;
  passAccuracy: number; // 0..1
  shotAccuracy: number; // 0..1
  tackleChance: number; // 0..1
  gkReflex: number; // 0..1
}

export const DIFFICULTY_PROFILES: Record<DifficultyId, DifficultyProfile> = {
  beginner: {
    label: '입문 (Beginner)',
    aiSpeedMult: 0.78,
    decisionIntervalSec: 0.95,
    passAccuracy: 0.72,
    shotAccuracy: 0.55,
    tackleChance: 0.28,
    gkReflex: 0.52,
  },
  amateur: {
    label: '아마추어 (Amateur)',
    aiSpeedMult: 0.89,
    decisionIntervalSec: 0.65,
    passAccuracy: 0.82,
    shotAccuracy: 0.7,
    tackleChance: 0.45,
    gkReflex: 0.68,
  },
  professional: {
    label: '프로 (Professional)',
    aiSpeedMult: 0.98,
    decisionIntervalSec: 0.42,
    passAccuracy: 0.9,
    shotAccuracy: 0.83,
    tackleChance: 0.65,
    gkReflex: 0.82,
  },
  worldclass: {
    label: '월드클래스 (World Class)',
    aiSpeedMult: 1.06,
    decisionIntervalSec: 0.26,
    passAccuracy: 0.96,
    shotAccuracy: 0.92,
    tackleChance: 0.82,
    gkReflex: 0.93,
  },
};

/**
 * Computes dynamic target position for an outfield AI player given ball location,
 * team possession, formation slot, and live tactic.
 */
export function getDynamicAnchor(
  slot: FormationSlot,
  team: 'home' | 'away',
  ballX: number,
  ballZ: number,
  hasPossession: boolean,
  tacticId: TacticId
): { x: number; z: number } {
  const dir = team === 'home' ? 1 : -1;
  const tac = TACTICS[tacticId];

  // Base mirrored for away team
  let x = slot.x * dir;
  let z = slot.z * dir * tac.widthScale;

  if (slot.role === 'GK') {
    const gkHomeX = -49.5 * dir;
    const advance = Math.max(0, Math.min(8, (ballX * dir + 52.5) * 0.08));
    return {
      x: gkHomeX + advance * dir,
      z: Math.max(-5.2, Math.min(5.2, ballZ * 0.22)),
    };
  }

  // Shift whole team shape horizontally with the ball
  const ballShiftX = ballX * 0.46;
  const possessionBoost = (hasPossession ? 7.5 : -5.5) * dir;
  const tacticShift = tac.lineShift * dir;

  x = x * 0.72 + ballShiftX + possessionBoost + tacticShift;
  z = z * 0.8 + ballZ * 0.28;

  // Keep inside pitch safely
  x = Math.max(-47, Math.min(47, x));
  z = Math.max(-31, Math.min(31, z));

  return { x, z };
}

