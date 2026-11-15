export type FlagStatus = 'GREEN' | 'YELLOW' | 'DOUBLE_YELLOW' | 'BLUE' | 'CHECKERED';

export interface SectorFlagInfo {
  sector: 1 | 2 | 3;
  status: FlagStatus;
  timer: number;
  reason: string;
}

export interface FlagBannerState {
  status: FlagStatus;
  sector: 1 | 2 | 3 | null;
  text: string;
}

export interface MarshalRaceEvents {
  sectorFlags: [SectorFlagInfo, SectorFlagInfo, SectorFlagInfo];
  activeBanner: FlagBannerState | null;
}

const FLAG_PRIORITY: Record<FlagStatus, number> = {
  GREEN: 0,
  BLUE: 1,
  YELLOW: 2,
  DOUBLE_YELLOW: 3,
  CHECKERED: 4,
};

export function getSectorForSplineT(t: number): 1 | 2 | 3 {
  const wrapped = ((t % 1) + 1) % 1;
  if (wrapped < 0.35) return 1;
  if (wrapped < 0.68) return 2;
  return 3;
}

export function createInitialFlagState(): MarshalRaceEvents {
  return {
    sectorFlags: [
      { sector: 1, status: 'GREEN', timer: 0, reason: 'TRACK CLEAR' },
      { sector: 2, status: 'GREEN', timer: 0, reason: 'TRACK CLEAR' },
      { sector: 3, status: 'GREEN', timer: 0, reason: 'TRACK CLEAR' },
    ],
    activeBanner: null,
  };
}

export function triggerSectorFlag(
  state: MarshalRaceEvents,
  sector: 1 | 2 | 3,
  status: FlagStatus,
  durationSec: number,
  reason: string,
): void {
  const target = state.sectorFlags[sector - 1];
  if (FLAG_PRIORITY[status] >= FLAG_PRIORITY[target.status]) {
    target.status = status;
    target.timer = Math.max(target.timer, durationSec);
    target.reason = reason;
  }
}

export function stepFlagState(
  state: MarshalRaceEvents,
  dt: number,
  ctx: {
    playerT: number;
    playerOnFinalLap: boolean;
    playerCompletedSectors?: boolean;
    raceFinished: boolean;
    playerOffTrackOrSpin: boolean;
    playerCollisionImpact: number;
    nearbyBlueFlag: boolean;
    aiIncidentT?: number | null;
  },
): void {
  const playerSector = getSectorForSplineT(ctx.playerT);
  const completedSectors = ctx.playerCompletedSectors ?? true;

  // Trigger Checkered flag at Start/Finish (Sector 1 & 3) only after clearing sectors and approaching finish on final lap
  if (ctx.raceFinished || (ctx.playerOnFinalLap && completedSectors && ctx.playerT > 0.88)) {
    triggerSectorFlag(state, 1, 'CHECKERED', 8.0, 'CHECKERED FLAG · FINAL LAP');
    triggerSectorFlag(state, 3, 'CHECKERED', 8.0, 'CHECKERED FLAG · FINAL LAP');
  }

  // Trigger Yellow / Double Yellow on accidents, barrier collisions, or off-track spins
  if (ctx.playerCollisionImpact > 5) {
    triggerSectorFlag(
      state,
      playerSector,
      ctx.playerCollisionImpact > 11 ? 'DOUBLE_YELLOW' : 'YELLOW',
      5.5,
      `ACCIDENT IN SECTOR ${playerSector}`,
    );
  } else if (ctx.playerOffTrackOrSpin) {
    triggerSectorFlag(state, playerSector, 'YELLOW', 3.5, `CAR OFF TRACK · SECTOR ${playerSector}`);
  }

  if (ctx.aiIncidentT !== undefined && ctx.aiIncidentT !== null) {
    const aiSector = getSectorForSplineT(ctx.aiIncidentT);
    triggerSectorFlag(state, aiSector, 'DOUBLE_YELLOW', 5.0, `INCIDENT AHEAD · SECTOR ${aiSector}`);
  }

  if (ctx.nearbyBlueFlag) {
    triggerSectorFlag(state, playerSector, 'BLUE', 1.6, `FASTER CAR APPROACHING · SECTOR ${playerSector}`);
  }

  // Tick down active sector timers back to GREEN
  for (const sf of state.sectorFlags) {
    if (sf.status !== 'GREEN') {
      sf.timer -= dt;
      if (sf.timer <= 0) {
        sf.status = 'GREEN';
        sf.timer = 0;
        sf.reason = 'TRACK CLEAR';
      }
    }
  }

  // Choose highest-priority banner across sectors for FIA Race Control HUD
  let top: SectorFlagInfo | null = null;
  for (const sf of state.sectorFlags) {
    if (sf.status === 'GREEN') continue;
    if (!top || FLAG_PRIORITY[sf.status] > FLAG_PRIORITY[top.status]) {
      top = sf;
    } else if (top && FLAG_PRIORITY[sf.status] === FLAG_PRIORITY[top.status] && sf.sector === playerSector) {
      top = sf;
    }
  }

  state.activeBanner = top
    ? {
        status: top.status,
        sector: top.status === 'CHECKERED' ? null : top.sector,
        text: top.reason,
      }
    : null;
}
