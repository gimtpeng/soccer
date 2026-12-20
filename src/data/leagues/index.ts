import kleague1 from './kleague1.json';
import epl from './epl.json';
import laliga from './laliga.json';
import bundesliga from './bundesliga.json';
import seriea from './seriea.json';
import ligue1 from './ligue1.json';
import { NATIONAL_CLUBS } from '../nationalTeams';
import { ICON_CLUBS } from '../icons';
import type { ClubData, LeagueData, LeagueId, PlayerData } from '../../types/game';

export const LEAGUES: LeagueData[] = [
  kleague1 as unknown as LeagueData,
  epl as unknown as LeagueData,
  laliga as unknown as LeagueData,
  bundesliga as unknown as LeagueData,
  seriea as unknown as LeagueData,
  ligue1 as unknown as LeagueData,
];

export const LEAGUE_MAP: Record<LeagueId, LeagueData> = {
  kleague1: LEAGUES[0],
  epl: LEAGUES[1],
  laliga: LEAGUES[2],
  bundesliga: LEAGUES[3],
  seriea: LEAGUES[4],
  ligue1: LEAGUES[5],
};

export const ALL_CLUBS: ClubData[] = LEAGUES.flatMap((l) => l.clubs);

export const CLUB_MAP: Record<string, ClubData> = Object.fromEntries(
  [...ALL_CLUBS, ...NATIONAL_CLUBS, ...ICON_CLUBS].map((c) => [c.id, c])
);

const CUSTOM_CLUB_STORAGE_KEY = 'webkick3d_custom_club_v1';

// Load user-created custom club on startup if present
try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CUSTOM_CLUB_STORAGE_KEY) : null;
  if (raw) {
    const parsed = JSON.parse(raw) as ClubData;
    if (parsed && parsed.id) {
      CLUB_MAP[parsed.id] = parsed;
    }
  }
} catch {
  // ignore storage errors
}

export function registerCustomClub(club: ClubData): void {
  CLUB_MAP[club.id] = club;
  try {
    localStorage.setItem(CUSTOM_CLUB_STORAGE_KEY, JSON.stringify(club));
  } catch {
    // ignore
  }
}

export function loadSavedCustomClub(): ClubData | null {
  try {
    const raw = localStorage.getItem(CUSTOM_CLUB_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ClubData) : null;
  } catch {
    return null;
  }
}

export function getClubById(clubId: string): ClubData {
  return CLUB_MAP[clubId] ?? ALL_CLUBS[0];
}

export function getLeagueName(league: LeagueData, useRealNames: boolean): string {
  return useRealNames ? league.name : league.fakeName;
}

export function getClubName(club: ClubData, useRealNames: boolean): string {
  return useRealNames ? club.name : club.fakeName;
}

export function getPlayerName(player: PlayerData, useRealNames: boolean): string {
  return useRealNames ? player.name : player.fakeName;
}

export function getAllPlayersWithClub(): Array<{ player: PlayerData; club: ClubData }> {
  const result: Array<{ player: PlayerData; club: ClubData }> = [];
  for (const club of [...ICON_CLUBS, ...ALL_CLUBS]) {
    for (const player of club.roster) {
      result.push({ player, club });
    }
  }
  return result;
}
