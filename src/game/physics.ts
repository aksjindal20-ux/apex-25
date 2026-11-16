import { sampleTrackEvolutionGrip, TrackEvolutionState } from './evolution';
import { PIT_HALF_WIDTH, RaceTrack, RUNOFF_HALF_WIDTH, TRACK_HALF_WIDTH } from './track';
import type {
  CarPhysicsState,
  CareerUpgrades,
  CompoundSpec,
  CornerTyreState,
  PitStopState,
  TrackId,
  TyreCompound,
  TyreSetState,
  WeatherCondition,
  WeatherState,
} from './types';

export const COMPOUND_SPECS: Record<TyreCompound, CompoundSpec> = {
  SOFT: {
    id: 'SOFT',
    label: 'Soft C5',
    shortCode: 'S',
    colorHex: '#ef4444',
    accentNum: 0xef4444,
    peakGrip: 1.19,
    wearRate: 2.05,
    optimalTempMin: 82,
    optimalTempMax: 106,
    warmupRate: 1.35,
    cliffThreshold: 28,
  },
  MEDIUM: {
    id: 'MEDIUM',
    label: 'Medium C3',
    shortCode: 'M',
    colorHex: '#eab308',
    accentNum: 0xeab308,
    peakGrip: 1.08,
    wearRate: 1.15,
    optimalTempMin: 80,
    optimalTempMax: 104,
    warmupRate: 1.0,
    cliffThreshold: 24,
  },
  HARD: {
    id: 'HARD',
    label: 'Hard C1',
    shortCode: 'H',
    colorHex: '#f1f5f9',
    accentNum: 0xf1f5f9,
    peakGrip: 0.99,
    wearRate: 0.62,
    optimalTempMin: 86,
    optimalTempMax: 112,
    warmupRate: 0.72,
    cliffThreshold: 18,
  },
  INTERMEDIATE: {
    id: 'INTERMEDIATE',
    label: 'Cinturato Intermediate',
    shortCode: 'I',
    colorHex: '#22c55e',
    accentNum: 0x22c55e,
    peakGrip: 1.05,
    wearRate: 1.10,
    optimalTempMin: 70,
    optimalTempMax: 95,
    warmupRate: 1.25,
    cliffThreshold: 20,
  },
  WET: {
    id: 'WET',
    label: 'Cinturato Full Wet',
    shortCode: 'W',
    colorHex: '#3b82f6',
    accentNum: 0x3b82f6,
    peakGrip: 1.02,
    wearRate: 0.85,
    optimalTempMin: 62,
    optimalTempMax: 88,
    warmupRate: 1.40,
    cliffThreshold: 15,
  },
};

export interface DriverInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (right) .. +1 (left)
  ers: boolean;
  drsToggleJustPressed: boolean;
  pitActionJustPressed: boolean;
  steeringSensitivity?: number; // 0.5 .. 2.0 (default 1.25)
  slipstreamDraftFactor?: number; // 0 .. 1 behind lead car
  upgrades?: CareerUpgrades;
}

const DEFAULT_AMBIENT_TEMP = 27; // Celsius
const PIT_LIMIT_SPEED_MS = 22.22; // 80 km/h
const MAX_ENGINE_POWER_W = 760000; // ~1020 hp V6 Hybrid
const CAR_MASS_KG = 798; // 2025 F1 minimum weight
const WHEELBASE_M = 3.6;

// 8-speed F1 gear top speeds (m/s)
const GEAR_MAX_SPEEDS = [0, 24, 34, 45, 57, 69, 80, 90, 102];

const TRACK_BASE_CLIMATE: Record<TrackId, { ambient: number; track: number }> = {
  MONZA: { ambient: 29, track: 39 },
  SILVERSTONE: { ambient: 20, track: 26 },
  SPA: { ambient: 18, track: 23 },
  SUZUKA: { ambient: 24, track: 33 },
  MONACO: { ambient: 26, track: 35 },
  INTERLAGOS: { ambient: 27, track: 36 },
  REDBULLRING: { ambient: 22, track: 30 },
  MELBOURNE: { ambient: 25, track: 34 },
  MONTREAL: { ambient: 21, track: 28 },
  SINGAPORE: { ambient: 31, track: 42 },
  ABUDHABI: { ambient: 32, track: 44 },
  AUSTIN: { ambient: 28, track: 38 },
};

export function weatherConditionFromRain(rainIntensity: number, trackWetness: number): WeatherCondition {
  if (rainIntensity >= 0.72) return 'STORM';
  if (rainIntensity >= 0.34) return 'RAIN';
  if (rainIntensity >= 0.08 || trackWetness >= 0.14) return 'DRIZZLE';
  return 'DRY';
}

export function createInitialWeatherState(trackId: TrackId = 'MONZA'): WeatherState {
  const climate = TRACK_BASE_CLIMATE[trackId];
  return {
    condition: 'DRY',
    rainIntensity: 0,
    targetRainIntensity: 0,
    trackWetness: 0,
    ambientTemp: climate.ambient,
    trackTemp: climate.track,
    gripMultiplier: 1.0,
    forecast: trackId === 'SPA' || trackId === 'SILVERSTONE' ? 'SHOWERS POSSIBLE' : 'CLEAR SKIES',
  };
}

export function setWeatherConditionImmediate(weather: WeatherState, condition: WeatherCondition, trackId: TrackId): void {
  const climate = TRACK_BASE_CLIMATE[trackId];
  const map: Record<WeatherCondition, { rain: number; wet: number; cool: number; forecast: string }> = {
    DRY: { rain: 0, wet: 0, cool: 0, forecast: 'CLEAR SKIES' },
    DRIZZLE: { rain: 0.22, wet: 0.28, cool: 4, forecast: 'LIGHT RAIN CELL' },
    RAIN: { rain: 0.56, wet: 0.65, cool: 8, forecast: 'STEADY RAIN' },
    STORM: { rain: 0.94, wet: 0.96, cool: 11, forecast: 'HEAVY DOWNPOUR' },
  };
  const spec = map[condition];
  weather.condition = condition;
  weather.rainIntensity = spec.rain;
  weather.targetRainIntensity = spec.rain;
  weather.trackWetness = spec.wet;
  weather.ambientTemp = Math.max(10, climate.ambient - spec.cool * 0.45);
  weather.trackTemp = Math.max(12, climate.track - spec.cool);
  weather.gripMultiplier = Number((1 - weather.trackWetness * 0.34).toFixed(3));
  weather.forecast = spec.forecast;
}

export function stepWeatherState(
  weather: WeatherState,
  dt: number,
  trackId: TrackId,
  elapsedRaceSec: number,
  manualOverride: boolean,
): void {
  const climate = TRACK_BASE_CLIMATE[trackId];

  if (!manualOverride) {
    if (trackId === 'SPA') {
      if (elapsedRaceSec > 34) {
        weather.targetRainIntensity = 0.84;
        weather.forecast = 'ARDENNES STORM';
      } else if (elapsedRaceSec > 18) {
        weather.targetRainIntensity = 0.56;
        weather.forecast = 'RAIN AT EAU ROUGE';
      } else if (elapsedRaceSec > 7) {
        weather.targetRainIntensity = 0.24;
        weather.forecast = 'DRIZZLE APPROACHING';
      }
    } else if (trackId === 'SILVERSTONE' || trackId === 'INTERLAGOS' || trackId === 'SUZUKA') {
      if (elapsedRaceSec > 30) {
        weather.targetRainIntensity = 0.62;
        weather.forecast = 'HEAVY RAIN SHOWER';
      } else if (elapsedRaceSec > 14) {
        weather.targetRainIntensity = 0.24;
        weather.forecast = 'DARK CLOUDS INBOUND';
      }
    } else if (elapsedRaceSec > 36) {
      weather.targetRainIntensity = 0.32;
      weather.forecast = 'PASSING SHOWER';
    }
  }

  const rainRate = weather.targetRainIntensity > weather.rainIntensity ? 0.18 : 0.18;
  weather.rainIntensity += (weather.targetRainIntensity - weather.rainIntensity) * Math.min(1, rainRate * dt);
  if (Math.abs(weather.targetRainIntensity - weather.rainIntensity) < 0.005) {
    weather.rainIntensity = weather.targetRainIntensity;
  }

  if (weather.rainIntensity > 0.04) {
    const wetAccumRate = 0.045 * weather.rainIntensity;
    const wetCap = Math.min(1, 0.24 + weather.rainIntensity * 0.82);
    weather.trackWetness = Math.min(1, weather.trackWetness + (wetCap - weather.trackWetness) * wetAccumRate * 6 * dt);
  } else {
    weather.trackWetness = Math.max(0, weather.trackWetness - 0.015 * dt);
  }

  const tempDrop = weather.rainIntensity * 6.5 + weather.trackWetness * 4.5;
  const targetAmb = Math.max(10, climate.ambient - weather.rainIntensity * 4.2);
  const targetTrack = Math.max(12, climate.track - tempDrop);
  weather.ambientTemp += (targetAmb - weather.ambientTemp) * Math.min(1, 0.5 * dt);
  weather.trackTemp += (targetTrack - weather.trackTemp) * Math.min(1, 0.45 * dt);

  weather.gripMultiplier = Number((1 - weather.trackWetness * 0.34).toFixed(3));
  weather.condition = weatherConditionFromRain(weather.rainIntensity, weather.trackWetness);
}

export function createTyreSet(compound: TyreCompound, initialTemp = 76): TyreSetState {
  const mk = (): CornerTyreState => ({ temp: initialTemp, condition: 100, slipRatio: 0 });
  return {
    compound,
    fl: mk(),
    fr: mk(),
    rl: mk(),
    rr: mk(),
    ageLaps: 0,
  };
}

export function createInitialCarState(
  x: number,
  y: number,
  z: number,
  heading: number,
  compound: TyreCompound,
): CarPhysicsState {
  return {
    x,
    y,
    z,
    vx: 0,
    vz: 0,
    heading,
    yawRate: 0,
    speed: 0,
    steerAngle: 0,
    gear: 1,
    rpm: 5200,
    throttle: 0,
    brake: 0,
    pitch: 0,
    roll: 0,
    lateralG: 0,
    longitudinalG: 0,
    ersCharge: 100,
    ersDeploying: false,
    drsAvailable: false,
    drsOpen: false,
    pitLimiter: false,
    inPitLane: false,
    inPitBox: false,
    surface: 'ASPHALT',
    slipAngleDeg: 0,
    inPuddle: false,
    tyres: createTyreSet(compound, 78),
  };
}

export function createInitialPitState(startingCompound: TyreCompound): PitStopState {
  const nextCompound: TyreCompound = startingCompound === 'SOFT' ? 'MEDIUM' : 'SOFT';
  return {
    requested: false,
    nextCompound,
    active: false,
    phase: 'IDLE',
    timer: 0,
    duration: 2.6,
    wheelsDone: [false, false, false, false],
    lastStopDuration: null,
    stopsCompleted: 0,
    timedBonusHit: false,
    boxServicedThisVisit: false,
  };
}

export function computeTyreTempGripFactor(temp: number, compound: TyreCompound): number {
  const spec = COMPOUND_SPECS[compound];
  if (temp < spec.optimalTempMin) {
    const deficit = Math.min(1, (spec.optimalTempMin - temp) / 48);
    return 1 - deficit * 0.19;
  }
  if (temp > spec.optimalTempMax) {
    const excess = Math.min(1, (temp - spec.optimalTempMax) / 34);
    return 1 - excess * 0.24;
  }
  return 1.0;
}

export function computeTyreWearGripFactor(condition: number, cliffThreshold: number): number {
  const c = Math.max(0, Math.min(100, condition));
  if (c >= cliffThreshold) {
    const used = (100 - c) / (100 - cliffThreshold);
    return 1.0 - used * 0.13;
  }
  const cliffProgress = (cliffThreshold - c) / cliffThreshold;
  return 0.87 - Math.pow(cliffProgress, 1.35) * 0.35;
}

export function computeAeroDownforceMultiplier(speedMs: number): number {
  const eff = Math.min(Math.abs(speedMs), 86);
  return 1.0 + 0.00028 * eff * eff;
}

export function computePacejkaLateralFactor(slipAngleRad: number): number {
  const absSlip = Math.min(Math.abs(slipAngleRad), Math.PI * 0.5);
  const B = 13.0;
  const C = 1.3;
  const E = 0.35;
  const x = B * absSlip;
  const factor = Math.sin(C * Math.atan(x - E * (x - Math.atan(x))));
  return Math.sign(slipAngleRad) * factor;
}

export function getAverageTyreCondition(tyres: TyreSetState): number {
  return (tyres.fl.condition + tyres.fr.condition + tyres.rl.condition + tyres.rr.condition) * 0.25;
}

function updateCornerTyre(
  corner: CornerTyreState,
  compound: TyreCompound,
  heatInput: number,
  wearInput: number,
  speedMs: number,
  ambientTemp: number,
  wetCoolingFactor: number,
  wetHeatDamp: number,
  dt: number,
): void {
  const spec = COMPOUND_SPECS[compound];
  const cooling = (0.045 + speedMs * 0.0022) * wetCoolingFactor * (corner.temp - ambientTemp);
  corner.temp = Math.max(
    ambientTemp,
    Math.min(145, corner.temp + (heatInput * wetHeatDamp * spec.warmupRate - cooling) * dt),
  );

  const heatWearMult = corner.temp > spec.optimalTempMax ? 1 + (corner.temp - spec.optimalTempMax) * 0.025 : 1.0;
  const wetWearRelief = Math.max(0.76, 1 - (wetCoolingFactor - 1) * 0.08);
  corner.condition = Math.max(0, corner.condition - wearInput * spec.wearRate * heatWearMult * wetWearRelief * dt);
  corner.slipRatio = Math.max(0, Math.min(1, heatInput / 28));
}

/**
 * Computes weather grip modifier based on tyre compound vs track wetness.
 * Slicks lose massive grip in wet conditions; Intermediates excel in damp/light rain (wetness 0.15..0.50);
 * Full Wets excel in standing water & heavy downpours (wetness >= 0.45).
 */
export function computeCompoundWetGripModifier(compound: TyreCompound, trackWetness: number): number {
  if (compound === 'INTERMEDIATE') {
    // Peak grip when damp/light rain (0.12 - 0.65 wetness), modest drop when bone dry or flooding
    if (trackWetness < 0.08) return 0.89;
    if (trackWetness <= 0.65) return 1.11;
    return Math.max(0.84, 1.11 - (trackWetness - 0.65) * 0.68);
  }
  if (compound === 'WET') {
    // Excels in heavy rain and standing water (wetness >= 0.42)
    if (trackWetness < 0.20) return 0.74;
    if (trackWetness <= 0.46) return 0.99;
    return 1.22;
  }
  // Slicks (Soft, Medium, Hard) — severe wet-weather & aquaplaning grip drop
  if (trackWetness < 0.05) return 1.0;
  return Math.max(0.36, 1.0 - trackWetness * 0.88);
}

/**
 * Deterministic standing-water puddle field along track dips and off-crown edges.
 * Returns normalized puddle water depth 0..1.
 */
export function sampleStandingWaterDepth(
  splineT: number,
  lateralOffset: number,
  trackWetness: number,
): number {
  if (trackWetness < 0.22) return 0;
  const wave =
    Math.sin(splineT * Math.PI * 38) * 0.55 +
    Math.cos(splineT * Math.PI * 86 + 1.1) * 0.45;
  const edgeBias = Math.min(1, Math.abs(lateralOffset) / 6.2);
  const raw = wave * 0.64 + edgeBias * 0.46 - 0.46;
  if (raw <= 0) return 0;
  return Math.min(1, raw * 1.75) * Math.min(1, (trackWetness - 0.22) / 0.52);
}

export function stepCarPhysics(
  car: CarPhysicsState,
  input: DriverInput,
  track: RaceTrack,
  dt: number,
  pitState?: PitStopState,
  hintT?: number,
  weather?: WeatherState,
  evolution?: TrackEvolutionState,
): {
  projection: ReturnType<RaceTrack['projectOntoTrack']>;
  wallImpactSpeed: number;
} {
  const clampedDt = Math.min(dt, 0.05);
  const projection = track.projectOntoTrack(car.x, car.z, hintT, car.y);
  car.inPitLane = projection.inPitLane;
  car.inPitBox = projection.inPitBox;
  car.surface = projection.surface;
  const rainDisablesDrs = weather ? weather.trackWetness > 0.25 || weather.rainIntensity > 0.2 : false;
  car.drsAvailable = !car.inPitLane && !rainDisablesDrs && track.isInDrsZone(projection.sample.t);

  if (pitState && pitState.active && pitState.phase !== 'RELEASING') {
    car.vx = 0;
    car.vz = 0;
    car.speed = 0;
    car.yawRate = 0;
    car.throttle = 0;
    car.brake = 0;
    car.drsOpen = false;
    car.ersDeploying = false;
    car.pitLimiter = true;
    car.gear = 0;
    car.rpm = 5600;
    car.pitch *= 0.85;
    car.roll *= 0.85;
    car.y = projection.groundY;
    return { projection, wallImpactSpeed: 0 };
  }

  car.throttle = input.throttle;
  car.brake = input.brake;

  if (input.drsToggleJustPressed && car.drsAvailable && car.brake < 0.15) {
    car.drsOpen = !car.drsOpen;
  }
  if (!car.drsAvailable || car.brake > 0.15) {
    car.drsOpen = false;
  }

  if (input.ers && car.throttle > 0.25 && car.ersCharge > 1 && !car.inPitLane) {
    car.ersDeploying = true;
    car.ersCharge = Math.max(0, car.ersCharge - 9.5 * clampedDt);
  } else {
    car.ersDeploying = false;
    if (car.brake > 0.2 && car.speed > 15) {
      car.ersCharge = Math.min(100, car.ersCharge + 7.5 * car.brake * clampedDt);
    } else if (car.throttle > 0.5) {
      car.ersCharge = Math.min(100, car.ersCharge + 0.9 * clampedDt);
    }
  }

  car.pitLimiter = car.inPitLane;

  const fwdX = Math.sin(car.heading);
  const fwdZ = Math.cos(car.heading);
  const rightX = -Math.cos(car.heading);
  const rightZ = Math.sin(car.heading);

  const vFwd = car.vx * fwdX + car.vz * fwdZ;
  const vLat = car.vx * rightX + car.vz * rightZ;
  car.speed = Math.hypot(car.vx, car.vz);

  const sens = Math.max(0.5, Math.min(2.0, input.steeringSensitivity ?? 1.25));
  const sensNorm = (sens - 0.5) / 1.5;
  const baseMaxSteer = 0.60 + sensNorm * 0.22;
  const speedRef = 31 + sensNorm * 19;
  const maxSteer = baseMaxSteer / (1 + Math.pow(car.speed / speedRef, 1.52));
  const steerDir = vFwd < -1.0 ? -input.steer : input.steer;
  const targetSteer = steerDir * maxSteer;
  const returningToCenter = Math.abs(targetSteer) < 0.008;
  const steerRate =
    (returningToCenter ? 26.0 : car.speed > 55 ? 16.5 : 21.0) * (0.72 + sensNorm * 0.72);
  car.steerAngle += (targetSteer - car.steerAngle) * Math.min(1, steerRate * clampedDt);

  const spec = COMPOUND_SPECS[car.tyres.compound];
  const flGrip =
    computeTyreTempGripFactor(car.tyres.fl.temp, car.tyres.compound) *
    computeTyreWearGripFactor(car.tyres.fl.condition, spec.cliffThreshold);
  const frGrip =
    computeTyreTempGripFactor(car.tyres.fr.temp, car.tyres.compound) *
    computeTyreWearGripFactor(car.tyres.fr.condition, spec.cliffThreshold);
  const rlGrip =
    computeTyreTempGripFactor(car.tyres.rl.temp, car.tyres.compound) *
    computeTyreWearGripFactor(car.tyres.rl.condition, spec.cliffThreshold);
  const rrGrip =
    computeTyreTempGripFactor(car.tyres.rr.temp, car.tyres.compound) *
    computeTyreWearGripFactor(car.tyres.rr.condition, spec.cliffThreshold);

  const upg = input.upgrades;
  const powerUpgradeMult = 1 + (upg?.powerUnit ?? 0) * 0.024; // up to +12%
  const aeroUpgradeMult = 1 + (upg?.aero ?? 0) * 0.028; // up to +14%
  const chassisMassKg = CAR_MASS_KG * (1 - (upg?.chassis ?? 0) * 0.012); // up to -6% mass
  const wearUpgradeRelief = 1 - (upg?.tyreManagement ?? 0) * 0.044; // up to -22% wear

  const trackWetness = weather ? weather.trackWetness : 0;
  const weatherGrip = weather ? weather.gripMultiplier : 1.0;
  const compoundWetMod = computeCompoundWetGripModifier(car.tyres.compound, trackWetness);

  // Standing water puddles & high-speed aquaplaning instability on slicks in rain
  const isSlick = car.tyres.compound !== 'INTERMEDIATE' && car.tyres.compound !== 'WET';
  const puddleDepth =
    car.surface === 'ASPHALT'
      ? sampleStandingWaterDepth(projection.sample.t, projection.lateralOffset, trackWetness)
      : 0;
  car.inPuddle = puddleDepth > 0.14 && car.speed > 18;

  const aquaplanePenalty =
    isSlick && trackWetness > 0.24 && car.speed > 26
      ? Math.max(
          0.54,
          1.0 -
            puddleDepth * 0.36 -
            Math.max(0, trackWetness - 0.24) * Math.min(1, (car.speed - 26) / 56) * 0.34,
        )
      : car.tyres.compound === 'INTERMEDIATE' && puddleDepth > 0.55 && car.speed > 55
        ? 0.90
        : 1.0;

  const evoSample =
    evolution && car.surface === 'ASPHALT'
      ? sampleTrackEvolutionGrip(evolution, projection.sample.t, projection.lateralOffset, trackWetness)
      : null;
  const evoGrip = evoSample ? evoSample.gripBonusMultiplier : 1.0;
  const evoStability = evoSample ? evoSample.stabilityMultiplier : 1.0;

  const baseSurfaceGrip =
    car.surface === 'ASPHALT' || car.surface === 'PITLANE'
      ? 1.0
      : car.surface === 'KERB'
        ? Math.max(0.68, 0.96 - trackWetness * 0.28)
        : 0.58;
  const surfaceGrip = baseSurfaceGrip * weatherGrip * compoundWetMod * evoGrip * aquaplanePenalty;

  const trailBrakeFrontBoost = 1 + car.brake * 0.18 - car.throttle * 0.03;
  const weightRearBias = 1 + car.throttle * 0.14 - car.brake * 0.06;

  const downforceMult = computeAeroDownforceMultiplier(car.speed) * aeroUpgradeMult;
  const frontGrip = ((flGrip + frGrip) * 0.5) * spec.peakGrip * surfaceGrip * downforceMult * trailBrakeFrontBoost;
  // Loose marbles off the racing groove unsettle the rear axle first, causing realistic controllable sliding
  const rearGrip =
    ((rlGrip + rrGrip) * 0.5) *
    spec.peakGrip *
    surfaceGrip *
    (0.86 + 0.14 * evoStability) *
    downforceMult *
    weightRearBias;

  const effectiveSpeed = Math.max(Math.abs(vFwd), 2.5);
  const halfWb = WHEELBASE_M * 0.5;
  const alphaFront = Math.atan2(vLat - car.yawRate * halfWb, effectiveSpeed) + car.steerAngle;
  const alphaRear = Math.atan2(vLat + car.yawRate * halfWb, effectiveSpeed);

  const bodySlipRad = car.speed > 2 ? Math.atan2(vLat, Math.abs(vFwd)) : 0;
  car.slipAngleDeg = (bodySlipRad * 180) / Math.PI;

  const gAccel = 9.81;
  const frontNormalForce = chassisMassKg * gAccel * 0.48;
  const rearNormalForce = chassisMassKg * gAccel * 0.52;

  const latForceFront = -computePacejkaLateralFactor(alphaFront) * frontGrip * frontNormalForce * 2.48;
  const latForceRear = -computePacejkaLateralFactor(alphaRear) * rearGrip * rearNormalForce * 2.62;

  let engineForce = 0;
  const pitCutoff = car.pitLimiter && vFwd >= PIT_LIMIT_SPEED_MS - 0.3;
  if (car.throttle > 0 && !pitCutoff) {
    const ersMult = car.ersDeploying ? 1.22 : 1.0;
    const powerLimitedForce = (MAX_ENGINE_POWER_W * powerUpgradeMult * ersMult) / Math.max(car.speed, 11.5);
    const wetWheelspinCap = isSlick && trackWetness > 0.16 ? Math.max(0.42, 1.0 - trackWetness * 0.56) : 1.0;
    const maxTractionForce = rearGrip * (chassisMassKg * gAccel * 0.78) * 2.08 * wetWheelspinCap;
    engineForce = Math.min(powerLimitedForce, maxTractionForce) * car.throttle;
  }

  let brakeForce = 0;
  if (car.brake > 0) {
    if (vFwd > 0.15) {
      const wetBrakePenalty = isSlick && trackWetness > 0.12 ? Math.max(0.44, 1.0 - trackWetness * 0.46) : 1.0;
      const maxBrakeDecel = 34.5 * (1 + 0.40 * (downforceMult - 1)) * surfaceGrip * wetBrakePenalty;
      brakeForce = -chassisMassKg * maxBrakeDecel * car.brake;
    } else if (vFwd > -18.0) {
      const reverseFade = Math.max(0, Math.min(1, (vFwd + 18.0) / 4.0));
      brakeForce = -chassisMassKg * 6.5 * car.brake * reverseFade;
    }
  }

  const slipstreamDraft = Math.max(0, Math.min(1, input.slipstreamDraftFactor ?? 0));
  const dragCoeff = (car.drsOpen ? 0.68 : 0.96) * (1 - slipstreamDraft * 0.18);
  const aeroDrag = -dragCoeff * vFwd * Math.abs(vFwd);
  const wetRollingExtra = trackWetness * 0.65 + puddleDepth * (isSlick ? 11.5 : 4.2);
  const rollingDrag = (car.surface === 'OFFTRACK' ? -18.5 : -(1.85 + wetRollingExtra)) * vFwd;

  // Standing-water puddle hydroplane lateral pull (dramatic on slicks, minimal on Full Wet)
  const puddleKickForce =
    puddleDepth > 0.18 && car.speed > 26
      ? Math.sin(projection.sample.t * 210) *
        puddleDepth *
        chassisMassKg *
        (isSlick ? 2.6 : car.tyres.compound === 'INTERMEDIATE' ? 0.6 : 0.25)
      : 0;

  const totalFwdForce = engineForce + brakeForce + aeroDrag + rollingDrag;
  const totalLatForce = latForceFront + latForceRear + puddleKickForce;

  const aFwd = totalFwdForce / chassisMassKg;
  const aLat = totalLatForce / chassisMassKg;

  const inertiaZ = chassisMassKg * 1.26;
  const frontBiteScale = 1.04 + sensNorm * 0.36;
  const neutralStraightStab = Math.abs(input.steer) < 0.06 && car.speed > 12 ? 2.35 : 1.0;
  const autoCatchSign = Math.abs(bodySlipRad) > 0.08 ? Math.sign(bodySlipRad) * (Math.abs(bodySlipRad) - 0.08) : 0;
  const autoCatchTorque = -autoCatchSign * chassisMassKg * rearGrip * 5.2;
  const yawTorque = (-latForceFront * halfWb * frontBiteScale + latForceRear * halfWb) * 1.18 + autoCatchTorque;
  const yawDamping = -car.yawRate * (1.72 + car.speed * 0.026) * neutralStraightStab * inertiaZ;

  let nextVFwd = vFwd + aFwd * clampedDt;
  let nextVLat = vLat + aLat * clampedDt;

  const scrubGrip = Math.max(0.24, Math.min(1.22, surfaceGrip * ((rlGrip + rrGrip) * 0.5) * evoStability));
  const excessSlipRad = Math.max(0, Math.abs(bodySlipRad) - 0.085);
  const straightLateralSettle = Math.abs(input.steer) < 0.06 && Math.abs(vLat) < 8.0 ? 5.2 : 0;
  const lateralScrubDamp =
    car.speed < 3.0
      ? 12.0
      : (1.85 + straightLateralSettle + Math.min(7.5, excessSlipRad * 26.0)) * scrubGrip;
  nextVLat *= Math.exp(-lateralScrubDamp * clampedDt);

  if (car.pitLimiter && nextVFwd > PIT_LIMIT_SPEED_MS) {
    nextVFwd = Math.max(PIT_LIMIT_SPEED_MS, nextVFwd - 30 * clampedDt);
  }

  car.vx = nextVFwd * fwdX + nextVLat * rightX;
  car.vz = nextVFwd * fwdZ + nextVLat * rightZ;
  car.speed = Math.hypot(car.vx, car.vz);

  car.yawRate += ((yawTorque + yawDamping) / inertiaZ) * clampedDt;
  if (car.speed < 1.5) {
    car.yawRate *= Math.exp(-15 * clampedDt);
  }
  car.heading += car.yawRate * clampedDt;
  car.x += car.vx * clampedDt;
  car.z += car.vz * clampedDt;

  let wallImpactSpeed = 0;
  const inPitCorridor =
    projection.pitT >= 0.06 &&
    projection.pitT <= 0.94 &&
    projection.lateralOffset < -TRACK_HALF_WIDTH &&
    Math.abs(projection.pitLateralOffset) <= PIT_HALF_WIDTH + 4.0;
  const nearPitChute =
    projection.lateralOffset < -6 &&
    (projection.pitT < 0.22 || projection.pitT > 0.78);

  if (inPitCorridor || car.inPitLane) {
    const pitHalfBound = PIT_HALF_WIDTH - 0.45;
    if (Math.abs(projection.pitLateralOffset) > pitHalfBound) {
      const pSign = Math.sign(projection.pitLateralOffset) || 1;
      const pen = Math.abs(projection.pitLateralOffset) - pitHalfBound;
      const pSample = track.pitSamples[Math.min(track.pitSamples.length - 1, Math.max(0, Math.round(projection.pitT * (track.pitSamples.length - 1))))];
      car.x -= pSample.nx * pSign * pen;
      car.z -= pSample.nz * pSign * pen;
      const pVn = car.vx * pSample.nx + car.vz * pSample.nz;
      if (pVn * pSign > 0) {
        wallImpactSpeed = Math.abs(pVn);
        car.vx -= pSample.nx * pVn * 1.15;
        car.vz -= pSample.nz * pVn * 1.15;
        car.vx *= 0.94;
        car.vz *= 0.94;
      }
    }
  } else {
    const leftExtraAllowance = nearPitChute ? 11.5 : 0;
    const maxAllowedLeft = -(RUNOFF_HALF_WIDTH + leftExtraAllowance);
    const maxAllowedRight = RUNOFF_HALF_WIDTH;
    if (projection.lateralOffset < maxAllowedLeft || projection.lateralOffset > maxAllowedRight) {
      const sign = projection.lateralOffset < maxAllowedLeft ? -1 : 1;
      const limit = sign < 0 ? Math.abs(maxAllowedLeft) : maxAllowedRight;
      const penetration = Math.abs(projection.lateralOffset) - limit;
      car.x -= projection.sample.nx * sign * penetration;
      car.z -= projection.sample.nz * sign * penetration;
      const vn = car.vx * projection.sample.nx + car.vz * projection.sample.nz;
      if (vn * sign > 0) {
        wallImpactSpeed = Math.abs(vn);
        car.vx -= projection.sample.nx * vn * 1.25;
        car.vz -= projection.sample.nz * vn * 1.25;
        car.vx *= 0.93;
        car.vz *= 0.93;
        car.yawRate *= 0.65;
      }
    }
  }

  const postProj = track.projectOntoTrack(car.x, car.z, projection.sample.t, car.y);
  car.y = postProj.groundY;

  car.longitudinalG = aFwd / gAccel;
  car.lateralG = aLat / gAccel;
  const slopePitch = -Math.asin(Math.max(-0.45, Math.min(0.45, postProj.slopeTy || 0)));
  const targetPitch = slopePitch + Math.max(-0.032, Math.min(0.032, -car.longitudinalG * 0.008));
  const targetRoll = Math.max(-0.014, Math.min(0.014, -car.lateralG * 0.0042));
  car.pitch += (targetPitch - car.pitch) * Math.min(1, 14 * clampedDt);
  car.roll += (targetRoll - car.roll) * Math.min(1, 14 * clampedDt);

  if (nextVFwd < -0.8) {
    car.gear = 0;
    car.rpm = 5500 + Math.min(4000, Math.abs(nextVFwd) * 280);
  } else {
    let g = Math.max(1, car.gear);
    while (g < 8 && car.speed > GEAR_MAX_SPEEDS[g] * 0.94) g++;
    while (g > 1 && car.speed < GEAR_MAX_SPEEDS[g - 1] * 0.78) g--;
    car.gear = g;
    const minG = g === 1 ? 0 : GEAR_MAX_SPEEDS[g - 1] * 0.72;
    const maxG = GEAR_MAX_SPEEDS[g];
    const ratio = Math.max(0, Math.min(1, (car.speed - minG) / Math.max(1, maxG - minG)));
    car.rpm = Math.round(5200 + ratio * 7600 + car.throttle * 350);
  }

  const ambientTemp = weather ? weather.ambientTemp : DEFAULT_AMBIENT_TEMP;
  const rainIntensity = weather ? weather.rainIntensity : 0;
  const wetCoolingFactor = 1 + trackWetness * 1.65 + rainIntensity * 0.9;
  const wetHeatDamp = 1 - trackWetness * 0.22;

  const latLoad = Math.abs(car.lateralG);
  const turningLeft = car.yawRate > 0.02;
  const turningRight = car.yawRate < -0.02;
  const leftCornerLoad = turningRight ? 1.55 : turningLeft ? 0.55 : 1.0;
  const rightCornerLoad = turningLeft ? 1.55 : turningRight ? 0.55 : 1.0;

  const slipHeat = Math.min(14, Math.abs(car.slipAngleDeg) * 0.65);
  const speedFactor = Math.min(1.5, car.speed / 55);
  const cornerWork = (latLoad * 6.8 + slipHeat) * speedFactor;
  const brakeWork = car.brake * (car.speed / 45) * 14.0;
  const tractionWork = car.throttle * (car.ersDeploying ? 1.35 : 1.0) * (car.speed < 45 ? 11.5 : 5.5);
  const offtrackHeat = car.surface === 'OFFTRACK' ? 4.5 : 0;

  const baseWear = (0.32 + latLoad * 0.28 + slipHeat * 0.055) * (car.speed / 60) * wearUpgradeRelief;
  const lockupWear = car.brake > 0.85 && car.speed > 20 ? 0.55 * wearUpgradeRelief : 0;
  const wheelspinWear = car.throttle > 0.9 && car.speed < 28 ? 0.45 * wearUpgradeRelief : 0;

  updateCornerTyre(
    car.tyres.fl,
    car.tyres.compound,
    cornerWork * leftCornerLoad + brakeWork * 1.15 + offtrackHeat,
    baseWear * leftCornerLoad + lockupWear,
    car.speed,
    ambientTemp,
    wetCoolingFactor,
    wetHeatDamp,
    clampedDt,
  );
  updateCornerTyre(
    car.tyres.fr,
    car.tyres.compound,
    cornerWork * rightCornerLoad + brakeWork * 1.15 + offtrackHeat,
    baseWear * rightCornerLoad + lockupWear,
    car.speed,
    ambientTemp,
    wetCoolingFactor,
    wetHeatDamp,
    clampedDt,
  );
  updateCornerTyre(
    car.tyres.rl,
    car.tyres.compound,
    cornerWork * leftCornerLoad * 0.85 + tractionWork + offtrackHeat,
    baseWear * leftCornerLoad * 0.9 + wheelspinWear,
    car.speed,
    ambientTemp,
    wetCoolingFactor,
    wetHeatDamp,
    clampedDt,
  );
  updateCornerTyre(
    car.tyres.rr,
    car.tyres.compound,
    cornerWork * rightCornerLoad * 0.85 + tractionWork + offtrackHeat,
    baseWear * rightCornerLoad * 0.9 + wheelspinWear,
    car.speed,
    ambientTemp,
    wetCoolingFactor,
    wetHeatDamp,
    clampedDt,
  );

  return { projection: postProj, wallImpactSpeed };
}

export function stepPitStopState(
  pit: PitStopState,
  car: CarPhysicsState,
  dt: number,
  actionJustPressed: boolean,
): { completedNow: boolean; wheelCompletedIndex: number } {
  let wheelCompletedIndex = -1;
  let completedNow = false;

  if (!car.inPitLane && !car.inPitBox) {
    pit.boxServicedThisVisit = false;
  }

  if (!pit.active) {
    if (!pit.boxServicedThisVisit && car.inPitBox && car.speed < 13.5) {
      pit.active = true;
      pit.phase = 'JACKING';
      pit.timer = 0;
      pit.duration = 2.6;
      pit.wheelsDone = [false, false, false, false];
      pit.timedBonusHit = false;
    }
    return { completedNow, wheelCompletedIndex };
  }

  pit.timer += dt;

  if (
    pit.phase === 'CHANGING' &&
    !pit.timedBonusHit &&
    actionJustPressed &&
    pit.timer >= 0.45 &&
    pit.timer <= 1.25
  ) {
    pit.timedBonusHit = true;
    pit.duration = 1.85;
  }

  if (pit.phase === 'JACKING' && pit.timer >= 0.32) {
    pit.phase = 'CHANGING';
  }

  if (pit.phase === 'CHANGING') {
    const changeEnd = pit.duration - 0.35;
    const progress = Math.max(0, Math.min(1, (pit.timer - 0.32) / Math.max(0.4, changeEnd - 0.32)));
    for (let i = 0; i < 4; i++) {
      const threshold = (i + 1) * 0.24;
      if (!pit.wheelsDone[i] && progress >= threshold) {
        pit.wheelsDone[i] = true;
        wheelCompletedIndex = i;
      }
    }
    if (pit.timer >= changeEnd) {
      car.tyres = createTyreSet(pit.nextCompound, 85);
      pit.phase = 'RELEASING';
      pit.lastStopDuration = pit.timer + 0.35;
      pit.stopsCompleted += 1;
      pit.requested = false;
      pit.boxServicedThisVisit = true;
      completedNow = true;
    }
  }

  if (pit.phase === 'RELEASING' && pit.timer >= pit.duration) {
    pit.active = false;
    pit.phase = 'IDLE';
    pit.timer = 0;
  }

  return { completedNow, wheelCompletedIndex };
}
