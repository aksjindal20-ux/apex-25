import type { F1TeamId } from './teams';
import type { MarshalRaceEvents } from './flags';

export type { F1TeamId };
export type { FlagStatus, MarshalRaceEvents } from './flags';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type TyreCompound = 'SOFT' | 'MEDIUM' | 'HARD' | 'INTERMEDIATE' | 'WET';

export type TrackId =
  | 'MONZA'
  | 'SILVERSTONE'
  | 'SPA'
  | 'SUZUKA'
  | 'MONACO'
  | 'INTERLAGOS'
  | 'REDBULLRING'
  | 'MELBOURNE'
  | 'MONTREAL'
  | 'SINGAPORE'
  | 'ABUDHABI'
  | 'AUSTIN';

export type CameraMode = 'CHASE' | 'TCAM' | 'COCKPIT' | 'CINEMATIC';

export type SurfaceType = 'ASPHALT' | 'KERB' | 'OFFTRACK' | 'PITLANE';

export type WeatherCondition = 'DRY' | 'DRIZZLE' | 'RAIN' | 'STORM';

export type WeatherMode = 'DYNAMIC' | WeatherCondition;

export interface WeatherState {
  condition: WeatherCondition;
  rainIntensity: number; // 0..1
  targetRainIntensity: number; // 0..1
  trackWetness: number; // 0..1
  ambientTemp: number; // Celsius
  trackTemp: number; // Celsius
  gripMultiplier: number; // ~0.72..1.0
  forecast: string;
}

export interface TrackMetadata {
  id: TrackId;
  name: string;
  circuitName: string;
  country: string;
  laps: number;
  corners: number;
  topSpeedKmh: number;
  characteristics: string;
  kerbPrimary: string;
  kerbSecondary: string;
  grassBase: string;
  grassAlt: string;
  skyTurbidity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
}

export interface CompoundSpec {
  id: TyreCompound;
  label: string;
  shortCode: 'S' | 'M' | 'H' | 'I' | 'W';
  colorHex: string;
  accentNum: number;
  peakGrip: number;
  wearRate: number;
  optimalTempMin: number;
  optimalTempMax: number;
  warmupRate: number;
  cliffThreshold: number;
}

export interface CornerTyreState {
  temp: number;
  condition: number;
  slipRatio: number;
}

export interface TyreSetState {
  compound: TyreCompound;
  fl: CornerTyreState;
  fr: CornerTyreState;
  rl: CornerTyreState;
  rr: CornerTyreState;
  ageLaps: number;
}

export interface TyreTelemetryPoint {
  time: number;
  flTemp: number;
  frTemp: number;
  rlTemp: number;
  rrTemp: number;
  flCond: number;
  frCond: number;
  rlCond: number;
  rrCond: number;
}

export interface InputTelemetryPoint {
  time: number;
  throttle: number;
  brake: number;
  steer: number; // -1 (right) .. +1 (left)
  ersDeploying: boolean;
  drsOpen: boolean;
  ersCharge: number;
  speedKmh: number;
}

export interface CarPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  yawRate: number;
  speed: number;
  steerAngle: number;
  gear: number;
  rpm: number;
  throttle: number;
  brake: number;
  pitch: number;
  roll: number;
  lateralG: number;
  longitudinalG: number;
  ersCharge: number;
  ersDeploying: boolean;
  drsAvailable: boolean;
  drsOpen: boolean;
  pitLimiter: boolean;
  inPitLane: boolean;
  inPitBox: boolean;
  surface: SurfaceType;
  slipAngleDeg: number;
  inPuddle: boolean;
  tyres: TyreSetState;
}

export interface PitStopState {
  requested: boolean;
  nextCompound: TyreCompound;
  active: boolean;
  phase: 'IDLE' | 'ENTERING' | 'JACKING' | 'CHANGING' | 'RELEASING';
  timer: number;
  duration: number;
  wheelsDone: [boolean, boolean, boolean, boolean];
  lastStopDuration: number | null;
  stopsCompleted: number;
  timedBonusHit: boolean;
  boxServicedThisVisit?: boolean;
}

export interface RaceProgress {
  lap: number;
  totalLaps: number;
  sector: 1 | 2 | 3;
  checkpointMask: number;
  splineT: number;
  totalDistance: number;
  currentLapTime: number;
  bestLapTime: number | null;
  lastLapTime: number | null;
  totalRaceTime: number;
  position: number;
  totalCars: number;
  startCountdown: number;
  lightsLit: number;
  pitPenaltySeconds: number;
}

export interface CareerUpgrades {
  powerUnit: number; // 0..5
  aero: number; // 0..5
  chassis: number; // 0..5
  tyreManagement: number; // 0..5
}

export interface EngineerTransmission {
  id: number;
  message: string;
  category: 'INFO' | 'DRS' | 'PIT' | 'WEATHER' | 'GAP' | 'FLAG';
  timestamp: number;
}

export interface RaceClassificationEntry {
  position: number;
  id: string;
  driverName: string;
  shortName: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  carNumber: string;
  helmetColor: string;
  compound: TyreCompound;
  gapSeconds: number;
  isPlayer: boolean;
  points: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  teamId: F1TeamId;
  driverSlot: 0 | 1;
  driverName: string;
  teamName: string;
  teamColor: string;
  trackId: TrackId;
  trackName: string;
  speedKmh: number;
  gear: number;
  reverseGear: boolean;
  rpm: number;
  throttle: number;
  brake: number;
  steerInput: number;
  lateralG: number;
  ersCharge: number;
  ersDeploying: boolean;
  drsAvailable: boolean;
  drsOpen: boolean;
  slipstreamActive: boolean;
  pitLimiter: boolean;
  inPitLane: boolean;
  surface: SurfaceType;
  trackEvolutionPct: number;
  evoSurfaceZone: 'GROOVE' | 'NEUTRAL' | 'MARBLES' | 'WET_GROOVE';
  evoGripDeltaPct: number;
  steeringSensitivity: number;
  gamepadConnected: boolean;
  engineerRadio: EngineerTransmission | null;
  weather: WeatherState;
  puddleAquaplane: boolean;
  flags: MarshalRaceEvents;
  tyres: {
    compound: TyreCompound;
    fl: { temp: number; condition: number };
    fr: { temp: number; condition: number };
    rl: { temp: number; condition: number };
    rr: { temp: number; condition: number };
    avgCondition: number;
  };
  stintTimeSeconds: number;
  tyreTelemetry: TyreTelemetryPoint[];
  inputTelemetry: InputTelemetryPoint[];
  pit: PitStopState;
  race: RaceProgress;
  cameraMode: CameraMode;
  muted: boolean;
  standings: Array<{
    id: string;
    name: string;
    shortName: string;
    teamCode: string;
    teamColor: string;
    position: number;
    compound: TyreCompound;
    gapSeconds: number;
    isPlayer: boolean;
    x: number;
    z: number;
  }>;
}

export interface FinalRaceSummary {
  trackId: TrackId;
  trackName: string;
  teamId: F1TeamId;
  teamName: string;
  teamColor: string;
  driverName: string;
  position: number;
  totalCars: number;
  totalRaceTime: number;
  bestLapTime: number | null;
  stopsCompleted: number;
  fastestStop: number | null;
  compoundsUsed: TyreCompound[];
  classification: RaceClassificationEntry[];
  careerMode: boolean;
  careerPointsEarned: number;
  careerCreditsEarned: number;
}
