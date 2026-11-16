import { TRACK_HALF_WIDTH, TrackSample } from './track';
import type { TyreCompound } from './types';

export const EVOLUTION_SEGMENTS = 300;
export const EVOLUTION_LANES = 7;

export type TrackSurfaceZone = 'GROOVE' | 'NEUTRAL' | 'MARBLES' | 'WET_GROOVE';

export interface TrackEvolutionState {
  /** Normalized rubber buildup [0..1] per (segment * EVOLUTION_LANES + lane). */
  rubberGrid: Float32Array;
  /** Loose degraded rubber marbles/dust [0..1] shed outside the optimal racing groove. */
  marbleGrid: Float32Array;
  /** Peak/average racing-line evolution score [0..1] for HUD readout. */
  sessionProgress: number;
  /** Monotonic version counter so Three.js only uploads vertex colors when dirtied. */
  dirtyVersion: number;
}

const COMPOUND_RUBBER_FACTOR: Record<TyreCompound, number> = {
  SOFT: 1.4,
  MEDIUM: 1.0,
  HARD: 0.72,
  INTERMEDIATE: 0.5,
  WET: 0.2,
};

/**
 * Computes lateral offset (-left .. +right) in [-TRACK_HALF_WIDTH, +TRACK_HALF_WIDTH]
 * for a given lane index [0 .. EVOLUTION_LANES - 1].
 */
export function laneIndexToLateralOffset(laneIdx: number): number {
  const norm = laneIdx / (EVOLUTION_LANES - 1); // 0..1
  return -TRACK_HALF_WIDTH + norm * (TRACK_HALF_WIDTH * 2);
}

/**
 * Maps a continuous lateral offset in meters across the asphalt width
 * into continuous floating-point lane space [0 .. EVOLUTION_LANES - 1].
 */
export function lateralOffsetToLaneFloat(lateralOffset: number): number {
  const clamped = Math.max(-TRACK_HALF_WIDTH, Math.min(TRACK_HALF_WIDTH, lateralOffset));
  const norm = (clamped + TRACK_HALF_WIDTH) / (TRACK_HALF_WIDTH * 2);
  return norm * (EVOLUTION_LANES - 1);
}

/**
 * Creates a fresh track evolution grid seeded with subtle light pre-race rubber
 * from installation laps along the natural apex-hugging racing line.
 */
export function createTrackEvolutionState(samples: TrackSample[]): TrackEvolutionState {
  const rubberGrid = new Float32Array(EVOLUTION_SEGMENTS * EVOLUTION_LANES);
  const marbleGrid = new Float32Array(EVOLUTION_SEGMENTS * EVOLUTION_LANES);
  const sampleCount = Math.max(1, samples.length);

  for (let seg = 0; seg < EVOLUTION_SEGMENTS; seg++) {
    const t = seg / EVOLUTION_SEGMENTS;
    const s = samples[Math.floor(t * sampleCount) % sampleCount];
    // Ideal line hugs inside apex based on curvature: +nx = right turn inside, -nx = left turn inside
    const idealOffset = Math.max(-5.2, Math.min(5.2, -s.curvature * 165));
    const idealLane = lateralOffsetToLaneFloat(idealOffset);
    for (let lane = 0; lane < EVOLUTION_LANES; lane++) {
      const dist = Math.abs(lane - idealLane);
      // Light 5% baseline on clean "green" circuit at lights out so evolution builds markedly during race
      rubberGrid[seg * EVOLUTION_LANES + lane] = Math.max(0, 0.055 * Math.exp(-dist * dist * 1.1));
      // Trace pre-race dust/marbles near the outer dirty apron (> 2 lanes off ideal)
      marbleGrid[seg * EVOLUTION_LANES + lane] = dist > 2.2 ? Math.min(0.08, (dist - 2.2) * 0.03) : 0;
    }
  }

  return {
    rubberGrid,
    marbleGrid,
    sessionProgress: 0.05,
    dirtyVersion: 1,
  };
}

/**
 * Deposits tyre rubber onto the driven racing line AND sheds loose rubber marbles
 * into off-line lanes outside the optimal groove as the track evolves.
 */
export function depositTrackRubber(
  evo: TrackEvolutionState,
  splineT: number,
  lateralOffset: number,
  speedMs: number,
  lateralG: number,
  compound: TyreCompound,
  trackWetness: number,
  dt: number,
): void {
  if (speedMs < 5 || Math.abs(lateralOffset) > TRACK_HALF_WIDTH + 0.6) return;

  const wrappedT = ((splineT % 1) + 1) % 1;
  const segFloat = wrappedT * EVOLUTION_SEGMENTS;
  const seg0 = Math.floor(segFloat) % EVOLUTION_SEGMENTS;
  const seg1 = (seg0 + 1) % EVOLUTION_SEGMENTS;
  const segFrac = segFloat - Math.floor(segFloat);

  const laneFloat = lateralOffsetToLaneFloat(lateralOffset);
  const absLatG = Math.abs(lateralG);
  const loadFactor = 1 + Math.min(2.2, absLatG * 0.55) + Math.min(0.8, speedMs / 85);
  const rainPenalty = Math.max(0.1, 1 - trackWetness * 0.85);
  const compoundFactor = COMPOUND_RUBBER_FACTOR[compound];

  const clampedDt = Math.min(dt, 0.05);
  // Tuned so F1 traffic visibly darkens & evolves the racing line over 1–3 race laps
  const deposit = 0.095 * loadFactor * compoundFactor * rainPenalty * clampedDt;
  // Shedding marbles increases under high cornering loads and softer compounds
  const marbleShed =
    0.052 * (0.45 + Math.min(2.0, absLatG * 0.6)) * compoundFactor * Math.max(0, 1 - trackWetness * 1.25) * clampedDt;

  for (const seg of [seg0, seg1]) {
    const segWeight = seg === seg0 ? 1.0 - 0.55 * segFrac : 0.45 + 0.55 * segFrac;
    for (let lane = 0; lane < EVOLUTION_LANES; lane++) {
      const idx = seg * EVOLUTION_LANES + lane;
      const dLane = Math.abs(lane - laneFloat);
      if (dLane <= 1.65) {
        const kernel = Math.exp(-dLane * dLane * 1.65) * segWeight;
        const prev = evo.rubberGrid[idx];
        if (prev < 1.0) {
          evo.rubberGrid[idx] = Math.min(1.0, prev + deposit * kernel);
        }
        // Passing tyres sweep/scatter loose marbles away from the driven groove
        if (dLane < 0.95 && evo.marbleGrid[idx] > 0) {
          evo.marbleGrid[idx] = Math.max(0, evo.marbleGrid[idx] - deposit * 0.35 * segWeight);
        }
      } else if (dLane >= 1.75 && dLane <= 4.8 && marbleShed > 0) {
        // Off-line lanes accumulate loose rubber marbles shed from cornering traffic
        const outerBias = lane === 0 || lane === EVOLUTION_LANES - 1 ? 1.15 : 0.9;
        const shedWeight = Math.exp(-Math.pow(dLane - 2.6, 2) * 0.45) * segWeight * outerBias;
        const prevM = evo.marbleGrid[idx];
        if (prevM < 1.0) {
          evo.marbleGrid[idx] = Math.min(1.0, prevM + marbleShed * shedWeight);
        }
      }
    }
  }
}

/**
 * Advances rain washout (if heavy rain) and updates aggregate sessionProgress + dirtyVersion.
 */
export function stepTrackEvolution(
  evo: TrackEvolutionState,
  rainIntensity: number,
  trackWetness: number,
  dt: number,
): void {
  const clampedDt = Math.min(dt, 0.05);
  if (rainIntensity > 0.15 || trackWetness > 0.35) {
    const washRate = Math.max(0, rainIntensity * 0.025 + Math.max(0, trackWetness - 0.35) * 0.015) * clampedDt;
    if (washRate > 0) {
      for (let i = 0; i < evo.rubberGrid.length; i++) {
        evo.rubberGrid[i] = Math.max(0.02, evo.rubberGrid[i] - washRate);
        evo.marbleGrid[i] = Math.max(0, evo.marbleGrid[i] - washRate * 2.2);
      }
    }
  }

  // Recompute session progress from the peak rubbered lane in each longitudinal segment
  let totalPeak = 0;
  for (let seg = 0; seg < EVOLUTION_SEGMENTS; seg++) {
    let segMax = 0;
    const base = seg * EVOLUTION_LANES;
    for (let lane = 0; lane < EVOLUTION_LANES; lane++) {
      const v = evo.rubberGrid[base + lane];
      if (v > segMax) segMax = v;
    }
    totalPeak += segMax;
  }
  evo.sessionProgress = totalPeak / EVOLUTION_SEGMENTS;
  evo.dirtyVersion += 1;
}

/**
 * Returns local surface grip, stability, and surface zone from track evolution
 * at a given spline T and lateral offset:
 * - On dry/damp rubbered-in racing groove: up to +13% grip & planted stability.
 * - Outside the optimal racing line (off-groove / tyre marbles): up to -15% grip
 *   and reduced lateral stability, causing realistic progressive sliding.
 * - In heavy rain: polished rubber groove turns slicker than washed outer tarmac.
 */
export function sampleTrackEvolutionGrip(
  evo: TrackEvolutionState,
  splineT: number,
  lateralOffset: number,
  trackWetness = 0,
): {
  rubberLevel: number;
  marbleLevel: number;
  gripBonusMultiplier: number;
  stabilityMultiplier: number;
  surfaceZone: TrackSurfaceZone;
} {
  const wrappedT = ((splineT % 1) + 1) % 1;
  const segFloat = wrappedT * EVOLUTION_SEGMENTS;
  const seg0 = Math.floor(segFloat) % EVOLUTION_SEGMENTS;
  const seg1 = (seg0 + 1) % EVOLUTION_SEGMENTS;
  const segFrac = segFloat - Math.floor(segFloat);

  const laneFloat = lateralOffsetToLaneFloat(lateralOffset);
  const lane0 = Math.max(0, Math.min(EVOLUTION_LANES - 1, Math.floor(laneFloat)));
  const lane1 = Math.max(0, Math.min(EVOLUTION_LANES - 1, lane0 + 1));
  const laneFrac = laneFloat - lane0;

  const idx00 = seg0 * EVOLUTION_LANES + lane0;
  const idx01 = seg0 * EVOLUTION_LANES + lane1;
  const idx10 = seg1 * EVOLUTION_LANES + lane0;
  const idx11 = seg1 * EVOLUTION_LANES + lane1;

  const r00 = evo.rubberGrid[idx00];
  const r01 = evo.rubberGrid[idx01];
  const r10 = evo.rubberGrid[idx10];
  const r11 = evo.rubberGrid[idx11];
  const rubberLevel = (r00 + (r01 - r00) * laneFrac) * (1 - segFrac) + (r10 + (r11 - r10) * laneFrac) * segFrac;

  const m00 = evo.marbleGrid[idx00];
  const m01 = evo.marbleGrid[idx01];
  const m10 = evo.marbleGrid[idx10];
  const m11 = evo.marbleGrid[idx11];
  const marbleLevel = (m00 + (m01 - m00) * laneFrac) * (1 - segFrac) + (m10 + (m11 - m10) * laneFrac) * segFrac;

  // Peak rubber in this longitudinal segment determines how evolved the optimal line is here
  let segPeak0 = 0;
  let segPeak1 = 0;
  const base0 = seg0 * EVOLUTION_LANES;
  const base1 = seg1 * EVOLUTION_LANES;
  for (let l = 0; l < EVOLUTION_LANES; l++) {
    if (evo.rubberGrid[base0 + l] > segPeak0) segPeak0 = evo.rubberGrid[base0 + l];
    if (evo.rubberGrid[base1 + l] > segPeak1) segPeak1 = evo.rubberGrid[base1 + l];
  }
  const segPeakRubber = segPeak0 + (segPeak1 - segPeak0) * segFrac;

  const dryWeight = Math.max(0, 1 - trackWetness * 1.4);
  const dryBonus = rubberLevel * 0.13 * dryWeight;
  const wetSlickPenalty = Math.max(0, trackWetness - 0.35) * 0.075 * rubberLevel;

  // Off-line grip loss from loose marbles + dusty uncleaned asphalt outside an evolved groove
  const offGrooveGap = Math.max(0, segPeakRubber - rubberLevel - 0.12);
  const offLineDustPenalty = offGrooveGap * 0.065 * dryWeight;
  const marblePenalty = marbleLevel * 0.145 * Math.max(0.25, 1 - trackWetness * 0.9);

  const gripBonusMultiplier = Math.max(
    0.82,
    1 + dryBonus - wetSlickPenalty - marblePenalty - offLineDustPenalty,
  );
  const stabilityMultiplier = Math.max(
    0.72,
    1 - marbleLevel * 0.24 * Math.max(0.2, 1 - trackWetness * 0.8) - offGrooveGap * 0.08 * dryWeight,
  );

  let surfaceZone: TrackSurfaceZone = 'NEUTRAL';
  if (trackWetness > 0.38 && rubberLevel > 0.25) {
    surfaceZone = 'WET_GROOVE';
  } else if (marbleLevel > 0.14 || (segPeakRubber > 0.28 && rubberLevel < segPeakRubber * 0.42 && gripBonusMultiplier < 0.975)) {
    surfaceZone = 'MARBLES';
  } else if (rubberLevel > 0.18 && gripBonusMultiplier > 1.02) {
    surfaceZone = 'GROOVE';
  }

  return {
    rubberLevel,
    marbleLevel,
    gripBonusMultiplier,
    stabilityMultiplier,
    surfaceZone,
  };
}
