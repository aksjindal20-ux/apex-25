import { ALL_2026_DRIVERS, F1_TEAMS, F1TeamId } from './teams';
import type { CareerUpgrades, RaceClassificationEntry, TrackId } from './types';

export const F1_POINTS_TABLE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export const CAREER_CALENDAR: TrackId[] = [
  'MELBOURNE',
  'SUZUKA',
  'MONACO',
  'MONTREAL',
  'SILVERSTONE',
  'REDBULLRING',
  'SPA',
  'MONZA',
  'SINGAPORE',
  'AUSTIN',
  'INTERLAGOS',
  'ABUDHABI',
];

export const UPGRADE_COSTS = [120, 220, 340, 500, 720];

export interface CareerDriverStanding {
  driverId: string;
  driverName: string;
  driverCode: string;
  carNumber: string;
  teamId: F1TeamId;
  teamName: string;
  teamShortCode: string;
  teamColor: string;
  points: number;
  wins: number;
  podiums: number;
  isPlayer: boolean;
}

export interface CareerConstructorStanding {
  teamId: F1TeamId;
  teamName: string;
  shortCode: string;
  teamColor: string;
  points: number;
  wins: number;
}

export interface CareerRaceResultRecord {
  round: number;
  trackId: TrackId;
  position: number;
  pointsEarned: number;
  creditsEarned: number;
  podiumTop3: Array<{ position: number; driverCode: string; teamShortCode: string; teamColor: string }>;
}

export interface CareerState {
  active: boolean;
  season: number;
  currentRound: number; // 0 .. CAREER_CALENDAR.length - 1
  seasonCompleted: boolean;
  playerName: string;
  playerTeamId: F1TeamId;
  playerDriverSlot: 0 | 1;
  credits: number;
  upgrades: CareerUpgrades;
  driverStandings: CareerDriverStanding[];
  constructorStandings: CareerConstructorStanding[];
  history: CareerRaceResultRecord[];
}

const STORAGE_KEY = 'apex26_career_save_v1';

export function getPointsForPosition(position: number, hasFastestLap = false): number {
  if (position < 1 || position > F1_POINTS_TABLE.length) return 0;
  return F1_POINTS_TABLE[position - 1] + (hasFastestLap ? 1 : 0);
}

export function createNewCareerState(
  playerTeamId: F1TeamId = 'FERRARI',
  playerDriverSlot: 0 | 1 = 1,
  playerName?: string,
): CareerState {
  const driverStandings: CareerDriverStanding[] = ALL_2026_DRIVERS.map((entry) => {
    const isPlayer = entry.teamId === playerTeamId && entry.slotIndex === playerDriverSlot;
    const teamColor =
      entry.primaryColor === '#09090b' || entry.primaryColor === '#0f172a'
        ? entry.accentColor
        : entry.primaryColor;
    return {
      driverId: isPlayer ? 'player' : entry.driverId,
      driverName: isPlayer && playerName ? playerName.toUpperCase() : entry.driverName,
      driverCode: entry.driverCode,
      carNumber: entry.carNumber,
      teamId: entry.teamId,
      teamName: entry.teamName,
      teamShortCode: entry.teamShortCode,
      teamColor,
      points: 0,
      wins: 0,
      podiums: 0,
      isPlayer,
    };
  });

  const constructorStandings: CareerConstructorStanding[] = F1_TEAMS.map((t) => ({
    teamId: t.id,
    teamName: t.name,
    shortCode: t.shortCode,
    teamColor: t.primaryColor === '#09090b' || t.primaryColor === '#0f172a' ? t.accentColor : t.primaryColor,
    points: 0,
    wins: 0,
  }));

  const resolvedName =
    playerName && playerName.trim().length > 0
      ? playerName.trim().toUpperCase()
      : ALL_2026_DRIVERS.find((d) => d.teamId === playerTeamId && d.slotIndex === playerDriverSlot)?.driverName ??
        'L. HAMILTON';

  return {
    active: true,
    season: 2026,
    currentRound: 0,
    seasonCompleted: false,
    playerName: resolvedName,
    playerTeamId,
    playerDriverSlot,
    credits: 200,
    upgrades: {
      powerUnit: 0,
      aero: 0,
      chassis: 0,
      tyreManagement: 0,
    },
    driverStandings,
    constructorStandings,
    history: [],
  };
}

export function loadCareerState(): CareerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CareerState;
      if (parsed && Array.isArray(parsed.driverStandings) && parsed.driverStandings.length === 22) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage restriction or parse errors
  }
  return createNewCareerState('FERRARI', 1);
}

export function saveCareerState(state: CareerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function purchaseCareerUpgrade(
  state: CareerState,
  key: keyof CareerUpgrades,
): { state: CareerState; purchased: boolean } {
  const currentLvl = state.upgrades[key];
  if (currentLvl >= 5) return { state, purchased: false };
  const cost = UPGRADE_COSTS[currentLvl];
  if (state.credits < cost) return { state, purchased: false };

  const next: CareerState = {
    ...state,
    credits: state.credits - cost,
    upgrades: {
      ...state.upgrades,
      [key]: currentLvl + 1,
    },
  };
  saveCareerState(next);
  return { state: next, purchased: true };
}

export function applyCareerRaceResult(
  state: CareerState,
  trackId: TrackId,
  classification: RaceClassificationEntry[],
  fastestLapIsPlayer: boolean,
): {
  nextState: CareerState;
  pointsEarned: number;
  creditsEarned: number;
} {
  const playerRow = classification.find((c) => c.isPlayer) ?? classification[classification.length - 1];
  const playerPos = playerRow?.position ?? 22;
  const pointsEarned = getPointsForPosition(playerPos, fastestLapIsPlayer && playerPos <= 10);
  const podiumBonus = playerPos === 1 ? 260 : playerPos === 2 ? 190 : playerPos === 3 ? 140 : 0;
  const creditsEarned = Math.max(75, 220 - playerPos * 6 + podiumBonus + (fastestLapIsPlayer ? 60 : 0));

  const driverMap = new Map(state.driverStandings.map((d) => [d.driverId, { ...d }]));
  const teamMap = new Map(state.constructorStandings.map((c) => [c.teamId, { ...c }]));

  for (const entry of classification) {
    const dKey = entry.isPlayer ? 'player' : entry.id;
    const pts = entry.isPlayer ? pointsEarned : getPointsForPosition(entry.position, false);
    const drv = driverMap.get(dKey);
    if (drv) {
      drv.points += pts;
      if (entry.position === 1) drv.wins += 1;
      if (entry.position <= 3) drv.podiums += 1;
      const con = teamMap.get(drv.teamId);
      if (con) {
        con.points += pts;
        if (entry.position === 1) con.wins += 1;
      }
    }
  }

  const sortedDrivers = Array.from(driverMap.values()).sort(
    (a, b) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums,
  );
  const sortedConstructors = Array.from(teamMap.values()).sort(
    (a, b) => b.points - a.points || b.wins - a.wins,
  );

  const nextRound = state.currentRound + 1;
  const seasonCompleted = nextRound >= CAREER_CALENDAR.length;

  const record: CareerRaceResultRecord = {
    round: state.currentRound + 1,
    trackId,
    position: playerPos,
    pointsEarned,
    creditsEarned,
    podiumTop3: classification.slice(0, 3).map((c) => ({
      position: c.position,
      driverCode: c.shortName,
      teamShortCode: c.teamCode,
      teamColor: c.teamColor,
    })),
  };

  const nextState: CareerState = {
    ...state,
    currentRound: seasonCompleted ? CAREER_CALENDAR.length - 1 : nextRound,
    seasonCompleted,
    credits: state.credits + creditsEarned,
    driverStandings: sortedDrivers,
    constructorStandings: sortedConstructors,
    history: [...state.history, record],
  };

  saveCareerState(nextState);
  return { nextState, pointsEarned, creditsEarned };
}
