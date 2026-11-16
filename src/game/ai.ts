import { COMPOUND_SPECS, computeCompoundWetGripModifier } from './physics';
import { ALL_2026_DRIVERS, F1TeamId } from './teams';
import { RaceTrack, TRACK_HALF_WIDTH } from './track';
import type { TyreCompound, WeatherState } from './types';

export interface AiRival {
  id: string;
  teamId: F1TeamId;
  teamCode: string;
  teamName: string;
  name: string;
  shortName: string;
  carNumber: string;
  teamColor: string;
  accentColor: string;
  helmetColor: string;
  splineT: number;
  lateralOffset: number;
  targetLateral: number;
  speed: number;
  heading: number;
  x: number;
  y: number;
  z: number;
  lap: number;
  totalDistance: number;
  compound: TyreCompound;
  tyreCondition: number;
  paceSkill: number;
  inPit: boolean;
  pitTimer: number;
  pitProgress?: number;
  pitStopSwapped?: boolean;
  pitDone: boolean;
  wheelAngle: number;
  steerVisual: number;
}

export interface PlayerTrackTelemetry {
  x: number;
  z: number;
  speed: number;
  totalDistance: number;
  lateralOffset: number;
}

const AI_COMPOUNDS: TyreCompound[] = [
  'SOFT',
  'MEDIUM',
  'SOFT',
  'MEDIUM',
  'HARD',
  'SOFT',
  'MEDIUM',
  'SOFT',
  'MEDIUM',
  'HARD',
  'SOFT',
];

export function createAiRivals(
  track: RaceTrack,
  playerTeamId: F1TeamId = 'FERRARI',
  playerDriverSlot: 0 | 1 = 1,
): AiRival[] {
  const rivalsEntries = ALL_2026_DRIVERS.filter(
    (entry) => !(entry.teamId === playerTeamId && entry.slotIndex === playerDriverSlot),
  );

  return rivalsEntries.map((entry, idx) => {
    const grid = track.getStartGridTransform(idx);
    const proj = track.projectOntoTrack(grid.x, grid.z);
    return {
      id: entry.driverId,
      teamId: entry.teamId,
      teamCode: entry.teamShortCode,
      teamName: entry.constructorName,
      name: entry.driverName,
      shortName: entry.driverCode,
      carNumber: entry.carNumber,
      teamColor: entry.primaryColor,
      accentColor: entry.accentColor,
      helmetColor: entry.helmetColor,
      splineT: proj.sample.t,
      lateralOffset: proj.lateralOffset,
      targetLateral: proj.lateralOffset,
      speed: 0,
      heading: grid.heading,
      x: grid.x,
      y: grid.y,
      z: grid.z,
      lap: 1,
      totalDistance: -((idx + 1) * 7.2),
      compound: AI_COMPOUNDS[idx % AI_COMPOUNDS.length],
      tyreCondition: 100,
      paceSkill: entry.paceRating,
      inPit: false,
      pitTimer: 0,
      pitProgress: 0,
      pitStopSwapped: false,
      pitDone: false,
      wheelAngle: 0,
      steerVisual: 0,
    };
  });
}

export function stepAiRivals(
  rivals: AiRival[],
  track: RaceTrack,
  dt: number,
  totalLaps: number,
  weather?: WeatherState,
  playerState?: PlayerTrackTelemetry,
): void {
  const clampedDt = Math.min(dt, 0.05);
  const trackWetness = weather ? weather.trackWetness : 0;

  for (let i = 0; i < rivals.length; i++) {
    const ai = rivals[i];
    const spec = COMPOUND_SPECS[ai.compound];

    // Weather & soft-stint pit strategy triggers strictly within the pit-entry approach window
    const nearPitEntry =
      ai.totalDistance > 120 &&
      ai.splineT >= track.def.pitEntryT - 0.018 &&
      ai.splineT <= Math.min(0.996, track.def.pitEntryT + 0.02);
    const needsWetSwap =
      trackWetness > 0.30 &&
      ai.compound !== 'INTERMEDIATE' &&
      ai.compound !== 'WET' &&
      !ai.inPit &&
      nearPitEntry;
    const needsDrySwap =
      trackWetness < 0.08 &&
      (ai.compound === 'INTERMEDIATE' || ai.compound === 'WET') &&
      nearPitEntry &&
      !ai.inPit;
    const needsLap2SoftSwap =
      !ai.pitDone &&
      !ai.inPit &&
      ai.compound === 'SOFT' &&
      ai.lap === 2 &&
      ai.splineT >= track.def.pitEntryT - 0.015 &&
      ai.splineT <= track.def.pitEntryT + 0.02;

    if ((needsWetSwap && nearPitEntry) || needsDrySwap || needsLap2SoftSwap) {
      ai.inPit = true;
      ai.pitProgress = 0.02;
      ai.pitTimer = 2.45;
      ai.pitStopSwapped = false;
    }

    if (ai.inPit) {
      const pitU = ai.pitProgress ?? 0;
      const boxU = 0.54;
      if (!ai.pitStopSwapped && pitU >= boxU - 0.02) {
        ai.speed = 0;
        ai.pitTimer -= clampedDt;
        if (ai.pitTimer <= 0) {
          ai.pitStopSwapped = true;
          ai.compound =
            trackWetness >= 0.52
              ? 'WET'
              : trackWetness >= 0.22
                ? 'INTERMEDIATE'
                : 'MEDIUM';
          ai.tyreCondition = 100;
        }
      } else {
        const targetPitSpeed = 22.0;
        if (ai.speed < targetPitSpeed) {
          ai.speed = Math.min(targetPitSpeed, ai.speed + 26 * clampedDt);
        } else {
          ai.speed = Math.max(targetPitSpeed, ai.speed - 36 * clampedDt);
        }
        const ds = ai.speed * clampedDt;
        const prevPitU = pitU;
        const nextPitU = Math.min(1, pitU + ds / Math.max(40, track.pitLength));
        ai.pitProgress = nextPitU;
        ai.totalDistance += ds;

        if (prevPitU < 0.45 && nextPitU >= 0.45) {
          ai.lap = Math.min(totalLaps + 1, ai.lap + 1);
        }
        if (nextPitU >= 1.0) {
          ai.inPit = false;
          ai.pitDone = true;
          ai.splineT = track.def.pitExitT;
          ai.lateralOffset = -3.5;
          ai.targetLateral = -3.5;
        }
      }

      const pitIdx = Math.min(
        track.pitSamples.length - 1,
        Math.max(0, Math.round((ai.pitProgress ?? 0) * (track.pitSamples.length - 1))),
      );
      const ps = track.pitSamples[pitIdx];
      ai.x = ps.x;
      ai.y = ps.y;
      ai.z = ps.z;
      ai.heading = Math.atan2(ps.tx, ps.tz);
      ai.steerVisual = 0;
      ai.wheelAngle += (ai.speed / 0.35) * clampedDt;
      continue;
    }

    // Look ahead curvature for apex braking & authentic outside-apex-outside racing lines
    const lookT1 = (ai.splineT + 0.018) % 1;
    const lookT2 = (ai.splineT + 0.042) % 1;
    const sNow = track.getSampleAtT(ai.splineT);
    const s1 = track.getSampleAtT(lookT1);
    const s2 = track.getSampleAtT(lookT2);
    const maxCurv = Math.max(Math.abs(sNow.curvature), Math.abs(s1.curvature), Math.abs(s2.curvature));

    const wearMult = 0.88 + (ai.tyreCondition / 100) * 0.12;
    const wetGripMult =
      (weather ? weather.gripMultiplier : 1.0) * computeCompoundWetGripModifier(ai.compound, trackWetness);
    const maxLatAccel = Math.max(0.05, 36 * spec.peakGrip * wearMult * wetGripMult * ai.paceSkill);
    const cornerSpeed = maxCurv > 0.0018 ? Math.sqrt(maxLatAccel / maxCurv) : 96;

    // Slipstream drafting behind AI rivals OR Player
    let slipstreamBonus = 0;
    for (let j = 0; j < rivals.length; j++) {
      if (i === j) continue;
      const other = rivals[j];
      const dist = Math.hypot(other.x - ai.x, other.z - ai.z);
      if (dist < 35 && other.totalDistance > ai.totalDistance && other.totalDistance - ai.totalDistance < 45) {
        slipstreamBonus = 7.5;
        break;
      }
    }
    if (
      playerState &&
      Math.hypot(playerState.x - ai.x, playerState.z - ai.z) < 35 &&
      playerState.totalDistance > ai.totalDistance &&
      playerState.totalDistance - ai.totalDistance < 45
    ) {
      slipstreamBonus = 7.5;
    }

    const rainDisablesDrs = weather ? weather.trackWetness > 0.25 || weather.rainIntensity > 0.2 : false;
    const drsBonus = !rainDisablesDrs && track.isInDrsZone(ai.splineT) ? 5.2 : 0;
    let desiredSpeed = Math.min(91 * ai.paceSkill + drsBonus + slipstreamBonus, cornerSpeed);

    // Multi-car & Player Collision Avoidance: launch cleanly off the grid without accordion freezes or sideways crabbing,
    // brake when closing rapidly on a slower/stopped car ahead, and separate laterally only when actually sharing a lane.
    let avoidLateral = 0;
    for (let j = 0; j < rivals.length; j++) {
      if (i === j) continue;
      const other = rivals[j];
      if (other.inPit) continue;
      const dist = Math.hypot(other.x - ai.x, other.z - ai.z);
      const latGap = Math.abs(ai.lateralOffset - other.lateralOffset);
      if (dist < 22 && other.totalDistance > ai.totalDistance) {
        const closing = ai.speed - other.speed;
        if (latGap < 3.2) {
          if (dist < 6.0) {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0, other.speed * 0.72));
          } else if (dist < 18 && closing > 0.5) {
            desiredSpeed = Math.min(desiredSpeed, other.speed + Math.max(0, (dist - 6.5) * 0.65));
          }
        }
        if (ai.speed > 10 && dist < 16 && latGap < 3.6) {
          avoidLateral += ai.lateralOffset >= other.lateralOffset ? 3.2 : -3.2;
        }
      } else if (ai.speed > 10 && dist < 3.2 && latGap < 2.6) {
        avoidLateral += ai.lateralOffset >= other.lateralOffset ? 4.2 : -4.2;
      }
    }
    if (playerState) {
      const pDist = Math.hypot(playerState.x - ai.x, playerState.z - ai.z);
      const pLatGap = Math.abs(ai.lateralOffset - playerState.lateralOffset);
      if (pDist < 22 && playerState.totalDistance > ai.totalDistance) {
        const closing = ai.speed - playerState.speed;
        if (pLatGap < 3.4) {
          if (pDist < 6.2) {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0, playerState.speed * 0.72));
          } else if (pDist < 18 && closing > 0.5) {
            desiredSpeed = Math.min(desiredSpeed, playerState.speed + Math.max(0, (pDist - 6.5) * 0.65));
          }
        }
        if (ai.speed > 10 && pDist < 16 && pLatGap < 3.8) {
          avoidLateral += ai.lateralOffset >= playerState.lateralOffset ? 3.6 : -3.6;
        }
      } else if (ai.speed > 10 && pDist < 3.5 && pLatGap < 2.8) {
        avoidLateral += ai.lateralOffset >= playerState.lateralOffset ? 4.5 : -4.5;
      }
    }

    if (ai.speed < desiredSpeed) {
      ai.speed = Math.min(desiredSpeed, ai.speed + 24 * clampedDt);
    } else {
      ai.speed = Math.max(desiredSpeed, ai.speed - 48 * clampedDt);
    }

    // Defensive inside-line squeeze & weaves when defending against attacking car behind on straights
    const isStraight = maxCurv < 0.0008;
    let defenseMove = 0;
    if (isStraight && ai.speed > 25) {
      const playerAttacking =
        playerState &&
        ai.totalDistance > playerState.totalDistance &&
        ai.totalDistance - playerState.totalDistance < 24;
      if (playerAttacking && playerState) {
        defenseMove = Math.sign(-s2.curvature || 1) * 2.4;
      } else {
        defenseMove = Math.sin(ai.totalDistance * 0.045 + i * 0.9) * 1.1;
      }
    }

    if (ai.speed <= 9.0) {
      ai.targetLateral = ai.lateralOffset;
    } else {
      const apexBias = ai.speed > 18 ? Math.max(-4.5, Math.min(4.5, -s1.curvature * 210)) : ai.lateralOffset * 0.4;
      ai.targetLateral = Math.max(
        -TRACK_HALF_WIDTH + 1.8,
        Math.min(TRACK_HALF_WIDTH - 1.8, apexBias + defenseMove + avoidLateral),
      );
    }
    const rawLatStep = (ai.targetLateral - ai.lateralOffset) * Math.min(1, 3.6 * clampedDt);
    const maxLatStep = Math.min(Math.max(0.25, ai.speed * 0.30), 7.2) * clampedDt;
    const dLat = Math.max(-maxLatStep, Math.min(maxLatStep, rawLatStep));
    ai.lateralOffset += dLat;

    const deltaDist = ai.speed * clampedDt;
    const prevT = ai.splineT;
    ai.splineT = (ai.splineT + deltaDist / track.totalLength) % 1;
    ai.totalDistance += deltaDist;

    if (prevT > 0.85 && ai.splineT < 0.15 && ai.totalDistance > 400) {
      ai.lap = Math.min(totalLaps + 1, ai.lap + 1);
    }

    ai.tyreCondition = Math.max(15, ai.tyreCondition - 0.55 * spec.wearRate * clampedDt);

    const sNew = track.getSampleAtT(ai.splineT);
    ai.x = sNew.x + sNew.nx * ai.lateralOffset;
    ai.y = track.getInterpolatedYAtT(ai.splineT);
    ai.z = sNew.z + sNew.nz * ai.lateralOffset;

    const latVel = clampedDt > 0 ? dLat / clampedDt : 0;
    const pathSlipYaw = ai.speed > 12 ? Math.max(-0.16, Math.min(0.16, Math.atan2(latVel, Math.max(12, ai.speed)))) : 0;
    const targetHeading = Math.atan2(sNew.tx, sNew.tz) + pathSlipYaw;
    let dh = targetHeading - ai.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    ai.heading += dh * Math.min(1, 10 * clampedDt);
    ai.steerVisual = Math.max(-0.35, Math.min(0.35, dh * 2.5));
    ai.wheelAngle += (ai.speed / 0.35) * clampedDt;
  }
}
