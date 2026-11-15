import { TRACK_HALF_WIDTH, TrackSample } from './track';
import type { TyreCompound } from './types';

export const EVOLUTION_SEGMENTS = 300;
export const EVOLUTION_LANES = 7;

export interface TrackEvolutionState {
  /** Normalized rubber buildup [0..1] per (segment * EVOLUTION_LANES + lane). */
  rubberGrid: Float32Array;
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
    }
  }

  return {
    rubberGrid,
    sessionProgress: 0.05,
    dirtyVersion: 1,
  };
}

/**
 * Deposits tyre rubber onto the track surface under a passing car.
 * Corners, braking zones, soft compounds, and high speeds lay down rubber fastest.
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

  const laneFloat = lateralOffsetToLaneFloat(lateralOffset);
  const loadFactor = 1 + Math.min(2.2, Math.abs(lateralG) * 0.55) + Math.min(0.8, speedMs / 85);
  const rainPenalty = Math.max(0.1, 1 - trackWetness * 0.85);
  const compoundFactor = COMPOUND_RUBBER_FACTOR[compound];

  // Tuned so 10 F1 cars visibly darken & evolve the racing line over 1–3 race laps
  const deposit = 0.095 * loadFactor * compoundFactor * rainPenalty * Math.min(dt, 0.05);

  for (const seg of [seg0, seg1]) {
    const segWeight = seg === seg0 ? 1.0 : 0.45;
    for (let lane = 0; lane < EVOLUTION_LANES; lane++) {
      const dLane = Math.abs(lane - laneFloat);
      if (dLane > 1.65) continue;
      const kernel = Math.exp(-dLane * dLane * 1.65) * segWeight;
      const idx = seg * EVOLUTION_LANES + lane;
      const prev = evo.rubberGrid[idx];
      if (prev < 1.0) {
        evo.rubberGrid[idx] = Math.min(1.0, prev + deposit * kernel);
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
 * Returns the local surface grip multiplier [0.94 .. 1.13] from track evolution
 * at a given spline T and lateral offset.
 * - On dry/damp tarmac: laid-down rubber raises grip up to +12.5% on the racing line!
 * - In heavy wet rain: polished rubber loses its advantage vs green outer tarmac.
 */
export function sampleTrackEvolutionGrip(
  evo: TrackEvolutionState,
  splineT: number,
  lateralOffset: number,
  trackWetness = 0,
): { rubberLevel: number; gripBonusMultiplier: number } {
  const wrappedT = ((splineT % 1) + 1) % 1;
  const segFloat = wrappedT * EVOLUTION_SEGMENTS;
  const seg0 = Math.floor(segFloat) % EVOLUTION_SEGMENTS;
  const seg1 = (seg0 + 1) % EVOLUTION_SEGMENTS;
  const segFrac = segFloat - Math.floor(segFloat);

  const laneFloat = lateralOffsetToLaneFloat(lateralOffset);
  const lane0 = Math.max(0, Math.min(EVOLUTION_LANES - 1, Math.floor(laneFloat)));
  const lane1 = Math.max(0, Math.min(EVOLUTION_LANES - 1, lane0 + 1));
  const laneFrac = laneFloat - lane0;

  const r00 = evo.rubberGrid[seg0 * EVOLUTION_LANES + lane0];
  const r01 = evo.rubberGrid[seg0 * EVOLUTION_LANES + lane1];
  const r10 = evo.rubberGrid[seg1 * EVOLUTION_LANES + lane0];
  const r11 = evo.rubberGrid[seg1 * EVOLUTION_LANES + lane1];

  const r0 = r00 + (r01 - r00) * laneFrac;
  const r1 = r10 + (r11 - r10) * laneFrac;
  const rubberLevel = r0 + (r1 - r0) * segFrac;

  // Dry track: up to +12.5% grip on rubbered-in racing line; heavy rain: slightly slicker (-4%) on rubber
  const dryBonus = rubberLevel * 0.125;
  const wetSlickPenalty = Math.max(0, trackWetness - 0.35) * 0.07 * rubberLevel;
  const gripBonusMultiplier = 1 + dryBonus * Math.max(0, 1 - trackWetness * 1.4) - wetSlickPenalty;

  return {
    rubberLevel,
    gripBonusMultiplier,
  };
}
