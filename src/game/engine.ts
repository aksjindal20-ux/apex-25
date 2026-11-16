import * as THREE from 'three';
import { AiRival, createAiRivals, stepAiRivals } from './ai';
import { F1AudioEngine } from './audio';
import { getPointsForPosition } from './career';
import { buildF1CarModel, F1CarVisual, updateF1CarVisual } from './carModel';
import { raceEngineer } from './engineer';
import {
  createTrackEvolutionState,
  depositTrackRubber,
  sampleTrackEvolutionGrip,
  stepTrackEvolution,
  TrackEvolutionState,
  TrackSurfaceZone,
} from './evolution';
import { createInitialFlagState, MarshalRaceEvents, stepFlagState } from './flags';
import { pollGamepad } from './gamepad';
import {
  createInitialCarState,
  createInitialPitState,
  createInitialWeatherState,
  getAverageTyreCondition,
  setWeatherConditionImmediate,
  stepCarPhysics,
  stepPitStopState,
  stepWeatherState,
} from './physics';
import { buildPodiumCeremony, PodiumRig } from './podiumScene';
import { ALL_2026_DRIVERS, F1_TEAM_MAP } from './teams';
import { RaceTrack, TRACK_INSTANCES } from './track';
import type {
  CameraMode,
  CareerUpgrades,
  CarPhysicsState,
  F1TeamId,
  FinalRaceSummary,
  GamePhase,
  HudSnapshot,
  InputTelemetryPoint,
  PitStopState,
  RaceClassificationEntry,
  RaceProgress,
  TrackId,
  TyreCompound,
  TyreTelemetryPoint,
  WeatherCondition,
  WeatherMode,
  WeatherState,
} from './types';
import { buildGrandPrixWorld, WorldHandles } from './worldBuilder';

const CAMERA_MODES: CameraMode[] = ['CHASE', 'TCAM', 'COCKPIT', 'CINEMATIC'];

// Pre-allocated scratch vectors (Zero GC inside render loop)
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camCurrPos = new THREE.Vector3();
const _camCurrLook = new THREE.Vector3();

const DEFAULT_UPGRADES: CareerUpgrades = {
  powerUnit: 0,
  aero: 0,
  chassis: 0,
  tyreManagement: 0,
};

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPhaseChange: (phase: GamePhase, summary?: FinalRaceSummary) => void;
  onTitleEnter?: () => void;
}

export class F1GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private world!: WorldHandles;
  private podiumRig: PodiumRig | null = null;
  private audio = new F1AudioEngine();
  private isSoftwareGl = false;
  private maxAniso = 1;

  private activeTrackId: TrackId = 'MONZA';
  private activeTrack: RaceTrack = TRACK_INSTANCES.MONZA;
  private activeTeamId: F1TeamId = 'FERRARI';
  private activeDriverSlot: 0 | 1 = 1;
  private activeCareerMode = false;
  private activeUpgrades: CareerUpgrades = { ...DEFAULT_UPGRADES };

  private playerCar!: CarPhysicsState;
  private playerVisual!: F1CarVisual;
  private pitState!: PitStopState;
  private raceProgress!: RaceProgress;
  private weather: WeatherState = createInitialWeatherState('MONZA');
  private weatherMode: WeatherMode = 'DYNAMIC';
  private weatherManualOverride = false;
  private flagEvents: MarshalRaceEvents = createInitialFlagState();
  private trackEvolution: TrackEvolutionState = createTrackEvolutionState(this.activeTrack.samples);
  private evoMeshAccum = 0;
  private playerSurfaceZone: TrackSurfaceZone = 'NEUTRAL';
  private playerEvoGripDeltaPct = 0;
  private steeringSensitivity = (() => {
    try {
      const raw = Number(localStorage.getItem('apex25_steer_sens'));
      if (Number.isFinite(raw) && raw >= 0.5 && raw <= 2.0) return raw;
    } catch {
      // Ignore storage access restrictions
    }
    return 1.25;
  })();
  private aiIncidentTimer = 18;
  private rivals: AiRival[] = [];
  private rivalVisuals: F1CarVisual[] = [];
  private slipstreamActive = false;
  private gamepadConnected = false;

  private phase: GamePhase = 'title';
  private startingCompound: TyreCompound = 'SOFT';
  private compoundsUsed: TyreCompound[] = ['SOFT'];
  private fastestStop: number | null = null;
  private cameraMode: CameraMode = 'CHASE';
  private chaseHeading = 0;

  private keysHeld = new Set<string>();
  private justPressed = new Set<string>();
  private wheelSpinAccum = 0;
  private simTime = 0;
  private cameraTrauma = 0;
  private hitstopTimer = 0;
  private lastHudPush = 0;
  private prevLightsLit = 0;
  private prevSplineT = 0.96;
  private stintTimeSeconds = 0;
  private stintSampleTimer = 0;
  private tyreTelemetry: TyreTelemetryPoint[] = [];
  private inputTelemetry: InputTelemetryPoint[] = [];
  private inputSampleTimer = 0;
  private lastSteerInput = 0;
  private shapedKeySteer = 0;
  private camSpeedDist = 5.75;
  private physicsAccum = 0;
  private prevPlayerPose = {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    steerAngle: 0,
    wheelSpin: 0,
  };
  private prevRivalPoses: Array<{
    x: number;
    y: number;
    z: number;
    heading: number;
    wheelSpin: number;
    steerVisual: number;
  }> = [];

  private frameId = 0;
  private lastFrameTs = 0;
  private destroyed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.initThree();
    this.resetSimulation('SOFT', false);
    this.attachInputListeners();
    this.startLoop();
  }

  private getActivePlayerDriver() {
    const team = F1_TEAM_MAP[this.activeTeamId];
    const driver = team.drivers[this.activeDriverSlot] ?? team.drivers[0];
    return { team, driver };
  }

  private initThree(): void {
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x3a526e);
    const envHemi = new THREE.HemisphereLight(0xaed3ff, 0x1e2620, 1.1);
    const envSun = new THREE.DirectionalLight(0xfff1d6, 1.6);
    envSun.position.set(12, 16, 10);
    const envGround = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      new THREE.MeshBasicMaterial({ color: 0x1a2028 }),
    );
    envGround.rotation.x = -Math.PI / 2;
    envGround.position.y = -4;
    const envSunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(2.0, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }),
    );
    envSunDisc.position.set(18, 22, 14);
    envScene.add(envHemi, envSun, envGround, envSunDisc);
    this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.25, 2600);
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildGrandPrixWorld(this.scene, this.activeTrack, this.maxAniso, this.isSoftwareGl);
    this.rebuildCarVisuals();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    if (this.destroyed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private onPointerDown = (): void => {
    this.audio.unlock();
  };

  private attachInputListeners(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.audio.unlock();

    if (!this.keysHeld.has(code)) {
      this.justPressed.add(code);
    }
    this.keysHeld.add(code);

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.setPhase('paused');
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
      }
      return;
    }

    if (this.phase === 'title' && code === 'Enter') {
      const activeTag = document.activeElement?.tagName;
      if (activeTag !== 'BUTTON' && activeTag !== 'INPUT') {
        if (this.callbacks.onTitleEnter) {
          this.callbacks.onTitleEnter();
        } else {
          this.startRace(this.startingCompound, this.activeTrackId, false);
        }
      }
      return;
    }

    if (this.phase === 'playing') {
      if (code === 'KeyC') {
        this.cycleCamera();
      } else if (code === 'KeyG') {
        this.cycleWeather();
      } else if (code === 'KeyM') {
        this.toggleMute();
      } else if (code === 'KeyR') {
        this.restartRace();
      } else if (code === 'KeyB') {
        this.togglePitRequest();
      } else if (code === 'Digit1') {
        this.setNextPitCompound('SOFT');
      } else if (code === 'Digit2') {
        this.setNextPitCompound('MEDIUM');
      } else if (code === 'Digit3') {
        this.setNextPitCompound('HARD');
      } else if (code === 'Digit4') {
        this.setNextPitCompound('INTERMEDIATE');
      } else if (code === 'Digit5') {
        this.setNextPitCompound('WET');
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private onBlur = (): void => {
    this.keysHeld.clear();
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keysHeld.clear();
    }
  };

  private disposeCarVisual(vis: F1CarVisual | undefined): void {
    if (!vis) return;
    vis.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    this.scene.remove(vis.root);
  }

  private rebuildCarVisuals(): void {
    this.disposeCarVisual(this.playerVisual);
    for (const rv of this.rivalVisuals) {
      this.disposeCarVisual(rv);
    }
    const { team, driver } = this.getActivePlayerDriver();
    this.playerVisual = buildF1CarModel({
      primaryColor: team.primaryColor,
      accentColor: team.accentColor,
      compound: this.startingCompound,
      isPlayer: true,
      carNumber: driver.carNumber,
      helmetColor: driver.helmetColor,
      titleSponsor: team.titleSponsor,
      secondarySponsor: team.secondarySponsor,
      rearWingSponsor: team.rearWingSponsor,
      driverCode: driver.driverCode,
      maxAniso: this.maxAniso,
    });
    this.scene.add(this.playerVisual.root);

    this.rivals = createAiRivals(this.activeTrack, this.activeTeamId, this.activeDriverSlot);
    this.rivalVisuals = this.rivals.map((r) => {
      const rTeam = F1_TEAM_MAP[r.teamId];
      const vis = buildF1CarModel({
        primaryColor: r.teamColor,
        accentColor: r.accentColor,
        compound: r.compound,
        isPlayer: false,
        carNumber: r.carNumber,
        helmetColor: r.helmetColor,
        titleSponsor: rTeam?.titleSponsor,
        secondarySponsor: rTeam?.secondarySponsor,
        rearWingSponsor: rTeam?.rearWingSponsor,
        driverCode: r.shortName,
        maxAniso: this.maxAniso,
      });
      this.scene.add(vis.root);
      return vis;
    });
  }

  setTeam(teamId: F1TeamId, driverSlot: 0 | 1 = this.activeDriverSlot): void {
    if (this.activeTeamId === teamId && this.activeDriverSlot === driverSlot) return;
    this.activeTeamId = teamId;
    this.activeDriverSlot = driverSlot;
    this.rebuildCarVisuals();
    this.resetSimulation(this.startingCompound, false);
    this.renderer.render(this.scene, this.camera);
    this.pushHudSnapshot(true);
  }

  setTrack(trackId: TrackId): void {
    if (this.activeTrackId === trackId) return;
    this.activeTrackId = trackId;
    this.activeTrack = TRACK_INSTANCES[trackId];
    this.world.dispose();
    this.world = buildGrandPrixWorld(this.scene, this.activeTrack, this.maxAniso, this.isSoftwareGl);
    this.resetSimulation(this.startingCompound, false);
    this.renderer.render(this.scene, this.camera);
    this.pushHudSnapshot(true);
  }

  setStartingCompound(compound: TyreCompound): void {
    this.startingCompound = compound;
    if (this.phase === 'title') {
      this.resetSimulation(compound, false);
      this.pushHudSnapshot(true);
    }
  }

  setNextPitCompound(compound: TyreCompound): void {
    this.pitState.nextCompound = compound;
    this.pitState.requested = true;
    this.audio.playBeep(680, 0.06, 0.14);
    this.pushHudSnapshot(true);
  }

  togglePitRequest(): void {
    this.pitState.requested = !this.pitState.requested;
    this.audio.playBeep(this.pitState.requested ? 760 : 440, 0.07, 0.15);
    this.pushHudSnapshot(true);
  }

  cycleCamera(): void {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    this.pushHudSnapshot(true);
  }

  cycleWeather(): void {
    const order: WeatherCondition[] = ['DRY', 'DRIZZLE', 'RAIN', 'STORM'];
    const next = order[(order.indexOf(this.weather.condition) + 1) % order.length];
    this.weatherMode = next;
    this.weatherManualOverride = true;
    setWeatherConditionImmediate(this.weather, next, this.activeTrackId);
    this.world.updateWeatherVisuals(this.weather, this.playerCar.x, this.playerCar.y, this.playerCar.z, 0.016);
    this.audio.playBeep(next === 'DRY' ? 760 : 520, 0.06, 0.14);
    this.pushHudSnapshot(true);
  }

  setWeatherMode(mode: WeatherMode): void {
    this.weatherMode = mode;
    if (mode === 'DYNAMIC') {
      this.weatherManualOverride = false;
      this.weather = createInitialWeatherState(this.activeTrackId);
    } else {
      this.weatherManualOverride = true;
      setWeatherConditionImmediate(this.weather, mode, this.activeTrackId);
    }
    if (this.playerCar && this.world) {
      this.world.updateWeatherVisuals(this.weather, this.playerCar.x, this.playerCar.y, this.playerCar.z, 0.016);
      this.renderer.render(this.scene, this.camera);
    }
    this.pushHudSnapshot(true);
  }

  toggleMute(): void {
    this.audio.toggleMute();
    this.pushHudSnapshot(true);
  }

  setSteeringSensitivity(val: number): void {
    const clamped = Math.max(0.5, Math.min(2.0, Number(val) || 1.25));
    this.steeringSensitivity = Number(clamped.toFixed(2));
    try {
      localStorage.setItem('apex25_steer_sens', String(this.steeringSensitivity));
    } catch {
      // Ignore storage access restrictions
    }
    this.pushHudSnapshot(true);
  }

  getSteeringSensitivity(): number {
    return this.steeringSensitivity;
  }

  startRace(
    compound: TyreCompound,
    trackId: TrackId = this.activeTrackId,
    skipCountdown = false,
    options?: {
      careerMode?: boolean;
      upgrades?: CareerUpgrades;
      teamId?: F1TeamId;
      driverSlot?: 0 | 1;
      weatherMode?: WeatherMode;
    },
  ): void {
    this.audio.unlock();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.activeCareerMode = options?.careerMode ?? false;
    this.activeUpgrades = options?.upgrades ? { ...options.upgrades } : { ...DEFAULT_UPGRADES };
    if (options?.weatherMode !== undefined) {
      this.weatherMode = options.weatherMode;
    }
    if (options?.teamId !== undefined) {
      const slot = options.driverSlot ?? this.activeDriverSlot;
      if (options.teamId !== this.activeTeamId || slot !== this.activeDriverSlot) {
        this.activeTeamId = options.teamId;
        this.activeDriverSlot = slot;
        this.rebuildCarVisuals();
      }
    }
    if (trackId !== this.activeTrackId) {
      this.setTrack(trackId);
    }
    this.keysHeld.clear();
    this.justPressed.clear();
    this.phase = 'playing';
    this.resetSimulation(compound, skipCountdown);
    this.setPhase('playing');
  }

  restartRace(): void {
    this.startRace(this.startingCompound, this.activeTrackId, false, {
      careerMode: this.activeCareerMode,
      upgrades: this.activeUpgrades,
      weatherMode: this.weatherMode,
    });
  }

  pauseRace(): void {
    if (this.phase === 'playing') {
      this.keysHeld.clear();
      this.setPhase('paused');
    }
  }

  resumeRace(): void {
    if (this.phase === 'paused') {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      this.keysHeld.clear();
      this.setPhase('playing');
    }
  }

  exitToTitle(): void {
    this.keysHeld.clear();
    this.resetSimulation(this.startingCompound, false);
    this.setPhase('title');
  }

  private setPhase(next: GamePhase, summary?: FinalRaceSummary): void {
    this.phase = next;
    document.body.dataset.state = next;
    if (next !== 'playing') {
      this.audio.updateContinuous(false, 5000, 0, 0, false, 0, false);
    }
    this.callbacks.onPhaseChange(next, summary);
    this.pushHudSnapshot(true);
  }

  private disposePodium(): void {
    if (this.podiumRig) {
      this.podiumRig.dispose();
      this.podiumRig = null;
    }
  }

  private resetSimulation(compound: TyreCompound, skipCountdown: boolean): void {
    this.disposePodium();
    this.startingCompound = compound;
    this.compoundsUsed = [compound];
    this.fastestStop = null;
    this.wheelSpinAccum = 0;
    this.cameraTrauma = 0;
    this.hitstopTimer = 0;
    this.prevLightsLit = 0;
    this.slipstreamActive = false;
    this.lastSteerInput = 0;
    this.shapedKeySteer = 0;
    this.camSpeedDist = 5.75;
    this.physicsAccum = 0;
    this.inputTelemetry = [];
    this.inputSampleTimer = 0;
    this.weather = createInitialWeatherState(this.activeTrackId);
    if (this.weatherMode !== 'DYNAMIC') {
      this.weatherManualOverride = true;
      setWeatherConditionImmediate(this.weather, this.weatherMode, this.activeTrackId);
    } else {
      this.weatherManualOverride = false;
    }
    this.flagEvents = createInitialFlagState();
    this.trackEvolution = createTrackEvolutionState(this.activeTrack.samples);
    this.evoMeshAccum = 0;
    this.playerSurfaceZone = 'NEUTRAL';
    this.playerEvoGripDeltaPct = 0;
    this.aiIncidentTimer = 18;
    raceEngineer.resetSession();
    raceEngineer.setEnabled(false);
    raceEngineer.setMuted(true);

    // 22-car F1 Grid: Rivals occupy P1..P21 (slots 0..20), Player starts P22 (slot 21)
    const playerGrid = this.activeTrack.getStartGridTransform(21);
    this.playerCar = createInitialCarState(
      playerGrid.x,
      playerGrid.y,
      playerGrid.z,
      playerGrid.heading,
      compound,
    );
    this.chaseHeading = playerGrid.heading;
    this.camera.fov = 59;
    this.camera.updateProjectionMatrix();
    this.playerVisual.root.visible = true;
    for (const rv of this.rivalVisuals) {
      rv.root.visible = true;
    }

    this.world.updateWeatherVisuals(this.weather, playerGrid.x, playerGrid.y, playerGrid.z, 0.016);
    this.world.updateMarshals(this.flagEvents, 0);
    this.world.updateTrackEvolution(this.trackEvolution);

    const initProj = this.activeTrack.projectOntoTrack(this.playerCar.x, this.playerCar.z, 0.99, this.playerCar.y);
    this.prevSplineT = initProj.sample.t;

    const urlLaps = Number(new URLSearchParams(window.location.search).get('laps'));
    const totalLaps = Number.isFinite(urlLaps) && urlLaps >= 1 && urlLaps <= 10 ? urlLaps : this.activeTrack.meta.laps;

    this.pitState = createInitialPitState(compound);
    this.raceProgress = {
      lap: 1,
      totalLaps,
      sector: 1,
      checkpointMask: 0,
      splineT: initProj.sample.t,
      totalDistance: -(22 * 7.2),
      currentLapTime: 0,
      bestLapTime: null,
      lastLapTime: null,
      totalRaceTime: 0,
      position: 22,
      totalCars: 22,
      startCountdown: skipCountdown ? 0 : 0.95,
      lightsLit: skipCountdown ? 0 : 1,
      pitPenaltySeconds: 0,
    };
    this.resetStintTelemetry();

    this.rivals = createAiRivals(this.activeTrack, this.activeTeamId, this.activeDriverSlot);

    updateF1CarVisual(this.playerVisual, {
      x: this.playerCar.x,
      y: this.playerCar.y,
      z: this.playerCar.z,
      heading: this.playerCar.heading,
      pitch: 0,
      roll: 0,
      steerAngle: 0,
      speed: 0,
      drsOpen: false,
      pitLimiter: false,
      ersHarvesting: false,
      compound: this.playerCar.tyres.compound,
      wheelSpinAccum: 0,
      time: 0,
    });
    this.rivals.forEach((r, idx) => {
      if (!this.rivalVisuals[idx]) return;
      updateF1CarVisual(this.rivalVisuals[idx], {
        x: r.x,
        y: r.y,
        z: r.z,
        heading: r.heading,
        pitch: 0,
        roll: 0,
        steerAngle: 0,
        speed: 0,
        drsOpen: false,
        pitLimiter: false,
        ersHarvesting: false,
        compound: r.compound,
        wheelSpinAccum: 0,
        time: 0,
      });
    });

    if (this.phase === 'title') {
      const orbitAngle = -0.58;
      const focusX = playerGrid.x;
      const focusY = playerGrid.y + 0.45;
      const focusZ = playerGrid.z + 0.2;
      _camCurrPos.set(
        focusX + Math.sin(orbitAngle) * 5.8,
        playerGrid.y + 1.55,
        focusZ + Math.cos(orbitAngle) * 5.8,
      );
      const dirX = focusX - _camCurrPos.x;
      const dirZ = focusZ - _camCurrPos.z;
      const dirLen = Math.hypot(dirX, dirZ) || 1;
      const rightX = -dirZ / dirLen;
      const rightZ = dirX / dirLen;
      _camCurrLook.set(focusX - rightX * 1.15, focusY, focusZ - rightZ * 1.15);
      this.camera.position.copy(_camCurrPos);
      this.camera.lookAt(_camCurrLook);
    } else {
      this.updateCamera(10, this.playerCar.x, this.playerCar.y, this.playerCar.z, this.playerCar.heading);
    }
    this.snapshotPrevPoses();
  }

  private snapshotPrevPoses(): void {
    if (!this.playerCar) return;
    this.prevPlayerPose.x = this.playerCar.x;
    this.prevPlayerPose.y = this.playerCar.y;
    this.prevPlayerPose.z = this.playerCar.z;
    this.prevPlayerPose.heading = this.playerCar.heading;
    this.prevPlayerPose.pitch = this.playerCar.pitch;
    this.prevPlayerPose.roll = this.playerCar.roll;
    this.prevPlayerPose.steerAngle = this.playerCar.steerAngle;
    this.prevPlayerPose.wheelSpin = this.wheelSpinAccum;

    while (this.prevRivalPoses.length < this.rivals.length) {
      this.prevRivalPoses.push({ x: 0, y: 0, z: 0, heading: 0, wheelSpin: 0, steerVisual: 0 });
    }
    for (let i = 0; i < this.rivals.length; i++) {
      const r = this.rivals[i];
      const p = this.prevRivalPoses[i];
      p.x = r.x;
      p.y = r.y;
      p.z = r.z;
      p.heading = r.heading;
      p.wheelSpin = r.wheelAngle;
      p.steerVisual = r.steerVisual;
    }
  }

  private startLoop(): void {
    const FIXED_DT = 1 / 120;
    this.lastFrameTs = performance.now();
    const tick = (now?: number) => {
      if (this.destroyed) return;
      const current = typeof now === 'number' ? now : performance.now();
      const rawDt = Math.max(0.001, (current - this.lastFrameTs) / 1000);
      this.lastFrameTs = current;
      const frameDt = Math.min(rawDt, 0.05);

      if (this.phase === 'playing' && this.raceProgress.startCountdown <= 0 && this.hitstopTimer <= 0) {
        this.physicsAccum += frameDt;
        let subCount = 0;
        while (this.physicsAccum >= FIXED_DT && subCount < 8) {
          this.snapshotPrevPoses();
          this.stepRaceSimulation(FIXED_DT);
          this.physicsAccum -= FIXED_DT;
          this.justPressed.clear();
          subCount++;
          if (this.phase !== 'playing') {
            this.physicsAccum = 0;
            break;
          }
        }
        if (subCount >= 8 && this.physicsAccum >= FIXED_DT) {
          this.physicsAccum = 0;
        }
        if (this.phase === 'playing') {
          const alpha = Math.max(0, Math.min(1, this.physicsAccum / FIXED_DT));
          this.syncRaceVisualsAndCamera(frameDt, alpha, current);
        } else {
          this.updateNonRaceFrame(frameDt, current, rawDt);
        }
      } else {
        this.physicsAccum = 0;
        this.snapshotPrevPoses();
        this.updateNonRaceFrame(frameDt, current, rawDt);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(() => tick(performance.now()));
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    this.snapshotPrevPoses();
    this.updateNonRaceFrame(0.016, this.lastFrameTs, 0.016);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(() => tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateNonRaceFrame(dt: number, nowMs: number, wallDt = dt): void {
    this.simTime += dt;
    this.cameraTrauma = Math.max(0, this.cameraTrauma - 1.8 * dt);
    this.world.updateEnvironment(
      dt,
      this.playerCar.x,
      this.playerCar.z,
      this.playerCar.y,
      this.playerCar.speed,
      this.playerCar.heading,
    );
    this.world.updateWeatherVisuals(this.weather, this.playerCar.x, this.playerCar.y, this.playerCar.z, dt);
    this.world.updateMarshals(this.flagEvents, this.simTime);

    if (this.phase === 'title') {
      const orbitAngle = -0.58 + Math.sin(this.simTime * 0.25) * 0.14;
      const focusX = this.playerCar.x;
      const focusY = this.playerCar.y + 0.45;
      const focusZ = this.playerCar.z + 0.2;
      _camTargetPos.set(
        focusX + Math.sin(orbitAngle) * 5.8,
        this.playerCar.y + 1.55 + Math.sin(this.simTime * 0.4) * 0.08,
        focusZ + Math.cos(orbitAngle) * 5.8,
      );
      const dirX = focusX - _camTargetPos.x;
      const dirZ = focusZ - _camTargetPos.z;
      const dirLen = Math.hypot(dirX, dirZ) || 1;
      const rightX = -dirZ / dirLen;
      const rightZ = dirX / dirLen;
      _camTargetLook.set(focusX - rightX * 1.15, focusY, focusZ - rightZ * 1.15);

      const damp = 1 - Math.exp(-5.0 * dt);
      _camCurrPos.lerp(_camTargetPos, damp);
      _camCurrLook.lerp(_camTargetLook, damp);
      this.camera.position.copy(_camCurrPos);
      this.camera.lookAt(_camCurrLook);
      this.justPressed.clear();
      return;
    }

    if (this.phase === 'gameover') {
      if (this.podiumRig) {
        this.podiumRig.update(dt, this.simTime);
        const anchor = this.podiumRig.anchorPos;
        const h = this.podiumRig.anchorHeading;
        const orbitYaw = h + Math.sin(this.simTime * 0.32) * 0.42;
        _camTargetPos.set(
          anchor.x + Math.sin(orbitYaw) * 10.8,
          anchor.y + 3.6,
          anchor.z + Math.cos(orbitYaw) * 10.8,
        );
        const dirX = anchor.x - _camTargetPos.x;
        const dirZ = anchor.z - _camTargetPos.z;
        const dirLen = Math.hypot(dirX, dirZ) || 1;
        const rightX = -dirZ / dirLen;
        const rightZ = dirX / dirLen;
        _camTargetLook.set(anchor.x - rightX * 2.4, anchor.y + 2.0, anchor.z - rightZ * 2.4);
        const damp = 1 - Math.exp(-3.5 * dt);
        _camCurrPos.lerp(_camTargetPos, damp);
        _camCurrLook.lerp(_camTargetLook, damp);
        this.camera.position.copy(_camCurrPos);
        this.camera.lookAt(_camCurrLook);
      }
      this.justPressed.clear();
      return;
    }

    if (this.phase === 'paused') {
      this.justPressed.clear();
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.world.updateParticles(dt);
      this.updateCamera(dt, this.playerCar.x, this.playerCar.y, this.playerCar.z, this.playerCar.heading);
      this.justPressed.clear();
      return;
    }

    if (this.raceProgress.startCountdown > 0) {
      this.raceProgress.startCountdown = Math.max(0, this.raceProgress.startCountdown - Math.min(wallDt, 0.35));
      const progress = 1 - this.raceProgress.startCountdown / 0.95;
      const lights = this.raceProgress.startCountdown <= 0 ? 0 : Math.min(5, Math.floor(progress * 5) + 1);
      this.raceProgress.lightsLit = lights;

      if (lights !== this.prevLightsLit) {
        if (lights > 0) {
          this.audio.playBeep(440, 0.09, 0.22);
        } else {
          this.audio.playBeep(880, 0.22, 0.3);
        }
        this.prevLightsLit = lights;
      }

      for (let i = 0; i < 5; i++) {
        const mat = this.world.startLights[i].material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = i < lights ? 3.2 : 0;
      }

      const revThrottle = this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0;
      this.playerCar.throttle = revThrottle;
      this.playerCar.rpm = 5400 + revThrottle * 6200;
      this.audio.updateContinuous(true, this.playerCar.rpm, revThrottle, 0, false, 0, false);
      this.updateCamera(dt, this.playerCar.x, this.playerCar.y, this.playerCar.z, this.playerCar.heading);
      this.justPressed.clear();
      if (nowMs - this.lastHudPush > 65) {
        this.pushHudSnapshot();
        this.lastHudPush = nowMs;
      }
    }
  }

  private stepRaceSimulation(dt: number): void {
    this.simTime += dt;
    this.cameraTrauma = Math.max(0, this.cameraTrauma - 1.8 * dt);
    this.world.updateEnvironment(
      dt,
      this.playerCar.x,
      this.playerCar.z,
      this.playerCar.y,
      this.playerCar.speed,
      this.playerCar.heading,
    );
    stepWeatherState(this.weather, dt, this.activeTrackId, this.raceProgress.totalRaceTime, this.weatherManualOverride);
    this.world.updateWeatherVisuals(this.weather, this.playerCar.x, this.playerCar.y, this.playerCar.z, dt);
    this.world.updateMarshals(this.flagEvents, this.simTime);

    for (let i = 0; i < 5; i++) {
      const mat = this.world.startLights[i].material as THREE.MeshStandardMaterial;
      if (mat.emissiveIntensity !== 0) mat.emissiveIntensity = 0;
    }

    const gp = pollGamepad();
    this.gamepadConnected = gp !== null;

    const keyThrottle = this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp') ? 1 : 0;
    const keyBrake =
      this.keysHeld.has('KeyS') ||
      this.keysHeld.has('ArrowDown') ||
      (this.keysHeld.has('Space') && !this.pitState.active)
        ? 1
        : 0;
    const keyLeft = this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft') ? 1 : 0;
    const keyRight = this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight') ? 1 : 0;
    const keySteer = keyLeft - keyRight;

    const throttle = gp ? Math.max(keyThrottle, gp.throttle) : keyThrottle;
    const brake = gp ? Math.max(keyBrake, gp.brake) : keyBrake;
    if (gp && Math.abs(gp.steer) > 0.05) {
      this.shapedKeySteer = gp.steer;
    } else {
      const spd = this.playerCar.speed;
      const isReleasing = keySteer === 0 || keySteer * this.shapedKeySteer < 0;
      const shapeRate = isReleasing
        ? 26.0
        : spd > 65
          ? 16.0
          : spd > 38
            ? 19.0
            : 24.0;
      this.shapedKeySteer += (keySteer - this.shapedKeySteer) * Math.min(1, shapeRate * dt);
      if (keySteer === 0 && Math.abs(this.shapedKeySteer) < 0.01) {
        this.shapedKeySteer = 0;
      }
    }
    const steer = gp && Math.abs(gp.steer) > 0.05 ? gp.steer : this.shapedKeySteer;
    this.lastSteerInput = steer;
    const ers =
      this.keysHeld.has('ShiftLeft') ||
      this.keysHeld.has('ShiftRight') ||
      this.keysHeld.has('KeyE') ||
      (gp ? gp.ers : false);
    const drsToggleJustPressed =
      this.justPressed.has('KeyQ') || this.justPressed.has('KeyF') || (gp ? gp.drsToggleJustPressed : false);
    const pitActionJustPressed = this.justPressed.has('Space') || (gp ? gp.pitJustPressed : false);

    if (gp?.cameraJustPressed) {
      this.cycleCamera();
    }
    if (gp?.pauseJustPressed) {
      if (this.phase === 'playing') this.setPhase('paused');
      else if (this.phase === 'paused') this.setPhase('playing');
    }

    // Compute player aerodynamic slipstream tow factor behind cars ahead
    let slipstreamDraftFactor = 0;
    for (const r of this.rivals) {
      if (r.inPit) continue;
      const dd = r.totalDistance - this.raceProgress.totalDistance;
      if (dd > 3 && dd < 38 && Math.hypot(r.x - this.playerCar.x, r.z - this.playerCar.z) < 40) {
        const proximity = 1 - dd / 38;
        slipstreamDraftFactor = Math.max(slipstreamDraftFactor, Math.min(1, proximity * 1.25));
      }
    }
    this.slipstreamActive = slipstreamDraftFactor > 0.15 && this.playerCar.speed > 45;

    const { projection, wallImpactSpeed } = stepCarPhysics(
      this.playerCar,
      {
        throttle,
        brake,
        steer,
        ers,
        drsToggleJustPressed,
        pitActionJustPressed,
        steeringSensitivity: this.steeringSensitivity,
        slipstreamDraftFactor,
        upgrades: this.activeUpgrades,
      },
      this.activeTrack,
      dt,
      this.pitState,
      this.prevSplineT,
      this.weather,
      this.trackEvolution,
    );

    if (this.playerCar.surface === 'ASPHALT') {
      depositTrackRubber(
        this.trackEvolution,
        projection.sample.t,
        projection.lateralOffset,
        this.playerCar.speed,
        this.playerCar.lateralG,
        this.playerCar.tyres.compound,
        this.weather.trackWetness,
        dt,
      );
      const evoSample = sampleTrackEvolutionGrip(
        this.trackEvolution,
        projection.sample.t,
        projection.lateralOffset,
        this.weather.trackWetness,
      );
      this.playerSurfaceZone = evoSample.surfaceZone;
      this.playerEvoGripDeltaPct = Math.round((evoSample.gripBonusMultiplier - 1) * 100);
    } else {
      this.playerSurfaceZone = 'NEUTRAL';
      this.playerEvoGripDeltaPct = 0;
    }

    if (wallImpactSpeed > 6) {
      this.cameraTrauma = Math.min(1, this.cameraTrauma + wallImpactSpeed * 0.035);
      this.hitstopTimer = Math.min(0.055, wallImpactSpeed * 0.002);
      this.audio.playImpact(wallImpactSpeed / 18);
      this.world.spawnParticles(this.playerCar.x, this.playerCar.y + 0.4, this.playerCar.z, 0, 2, 0, 0xf97316, 10);
    }

    const pitRes = stepPitStopState(this.pitState, this.playerCar, dt, pitActionJustPressed);
    if (pitRes.wheelCompletedIndex >= 0) {
      this.audio.playWheelGun();
      this.world.spawnParticles(this.playerCar.x, this.playerCar.y + 0.3, this.playerCar.z, 0, 1.5, 0, 0xe2e8f0, 6);
    }
    if (pitRes.completedNow) {
      this.compoundsUsed.push(this.playerCar.tyres.compound);
      this.resetStintTelemetry();
      if (
        this.pitState.lastStopDuration !== null &&
        (this.fastestStop === null || this.pitState.lastStopDuration < this.fastestStop)
      ) {
        this.fastestStop = this.pitState.lastStopDuration;
      }
      this.audio.playBeep(920, 0.16, 0.25);
    }

    this.world.pitBoxHighlightMat.emissiveIntensity =
      this.pitState.requested || this.pitState.active ? 1.8 + Math.sin(this.simTime * 10) * 0.7 : 0.45;
    for (let i = 0; i < this.world.pitCrewArms.length; i++) {
      this.world.pitCrewArms[i].rotation.x = this.pitState.active
        ? Math.sin(this.simTime * 24 + i) * 0.45
        : 0;
    }

    stepAiRivals(this.rivals, this.activeTrack, dt, this.raceProgress.totalLaps, this.weather, {
      x: this.playerCar.x,
      z: this.playerCar.z,
      speed: this.playerCar.speed,
      totalDistance: this.raceProgress.totalDistance,
      lateralOffset: projection.lateralOffset,
    });

    let collisionImpact = wallImpactSpeed;
    let nearbyBlueFlag = false;
    for (const r of this.rivals) {
      if (r.inPit) continue;
      if (r.speed > 6) {
        const sR = this.activeTrack.getSampleAtT(r.splineT);
        const estLatG = (sR.curvature * r.speed * r.speed) / 9.81;
        depositTrackRubber(
          this.trackEvolution,
          r.splineT,
          r.lateralOffset,
          r.speed,
          estLatG,
          r.compound,
          this.weather.trackWetness,
          dt,
        );
      }
      const dx = this.playerCar.x - r.x;
      const dz = this.playerCar.z - r.z;
      const dist = Math.hypot(dx, dz);
      if (
        dist < 22 &&
        r.speed > this.playerCar.speed + 8 &&
        this.raceProgress.position >= 10 &&
        r.totalDistance > this.raceProgress.totalDistance + this.activeTrack.totalLength * 0.5
      ) {
        nearbyBlueFlag = true;
      }
      const dy = Math.abs(this.playerCar.y - r.y);
      const minDist = 2.65;
      if (dy < 2.2 && dist > 0.01 && dist < minDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = minDist - dist;
        this.playerCar.x += nx * overlap * 0.7;
        this.playerCar.z += nz * overlap * 0.7;
        const rVx = Math.sin(r.heading) * r.speed;
        const rVz = Math.cos(r.heading) * r.speed;
        const relVn = (this.playerCar.vx - rVx) * nx + (this.playerCar.vz - rVz) * nz;
        if (relVn < 0) {
          const impulse = Math.min(7.5, -relVn * 0.55 + 1.2);
          this.playerCar.vx += nx * impulse;
          this.playerCar.vz += nz * impulse;
          const impactMag = Math.abs(relVn);
          collisionImpact = Math.max(collisionImpact, impactMag);
          if (impactMag > 3.5) {
            this.cameraTrauma = Math.min(1, this.cameraTrauma + Math.min(0.32, impactMag * 0.025));
            this.audio.playImpact(Math.min(1, impactMag / 16));
            this.world.spawnParticles(
              (this.playerCar.x + r.x) * 0.5,
              this.playerCar.y + 0.4,
              (this.playerCar.z + r.z) * 0.5,
              0,
              2,
              0,
              0xfacc15,
              7,
            );
          }
        }
      }
    }

    this.evoMeshAccum += dt;
    if (this.evoMeshAccum >= 0.12) {
      stepTrackEvolution(this.trackEvolution, this.weather.rainIntensity, this.weather.trackWetness, this.evoMeshAccum);
      this.world.updateTrackEvolution(this.trackEvolution);
      this.evoMeshAccum = 0;
    }

    this.aiIncidentTimer -= dt;
    let aiIncidentT: number | null = null;
    if (this.aiIncidentTimer <= 0) {
      this.aiIncidentTimer = 28 + Math.random() * 16;
      aiIncidentT = (projection.sample.t + 0.28) % 1;
    }

    stepFlagState(this.flagEvents, dt, {
      playerT: projection.sample.t,
      playerOnFinalLap: this.raceProgress.lap >= this.raceProgress.totalLaps,
      playerCompletedSectors: (this.raceProgress.checkpointMask & 6) === 6,
      raceFinished: false,
      playerOffTrackOrSpin:
        (this.playerCar.surface === 'OFFTRACK' && this.playerCar.speed > 4) ||
        (Math.abs(this.playerCar.slipAngleDeg) > 22 && this.playerCar.speed > 8),
      playerCollisionImpact: collisionImpact,
      nearbyBlueFlag,
      aiIncidentT,
    });

    const isWet = this.weather.trackWetness > 0.14 || this.weather.rainIntensity > 0.08;
    if (this.playerCar.speed > 14 && (Math.abs(this.playerCar.slipAngleDeg) > 8.5 || this.playerCar.surface === 'OFFTRACK')) {
      const col = this.playerCar.surface === 'OFFTRACK' ? 0x78716c : 0xe2e8f0;
      this.world.spawnParticles(this.playerCar.x, this.playerCar.y + 0.15, this.playerCar.z, 0, 0.6, 0, col, 2);
    } else if (
      this.playerSurfaceZone === 'MARBLES' &&
      this.playerCar.speed > 26 &&
      !isWet &&
      Math.random() < 0.45
    ) {
      const rx = this.playerCar.x - Math.sin(this.playerCar.heading) * 1.6;
      const rz = this.playerCar.z - Math.cos(this.playerCar.heading) * 1.6;
      this.world.spawnParticles(rx, this.playerCar.y + 0.12, rz, -this.playerCar.vx * 0.1, 0.75, -this.playerCar.vz * 0.1, 0xa8a29e, 2);
    } else if (this.playerCar.speed > 74 && Math.random() < 0.35) {
      const rx = this.playerCar.x - Math.sin(this.playerCar.heading) * 1.8;
      const rz = this.playerCar.z - Math.cos(this.playerCar.heading) * 1.8;
      this.world.spawnParticles(rx, this.playerCar.y + 0.1, rz, -this.playerCar.vx * 0.15, 0.9, -this.playerCar.vz * 0.15, 0xfbbf24, 2);
    }
    if (isWet && this.playerCar.speed > 10) {
      const sFwdX = Math.sin(this.playerCar.heading);
      const sFwdZ = Math.cos(this.playerCar.heading);
      const sRightX = -sFwdZ;
      const sRightZ = sFwdX;
      const puddleBoost = this.playerCar.inPuddle ? 4 : 0;
      const sprayCount = (this.weather.rainIntensity > 0.45 || this.weather.trackWetness > 0.5 ? 3 : 2) + puddleBoost;
      // Dual rear-wheel rooster-tail plumes
      for (const side of [-0.82, 0.82]) {
        const wx = this.playerCar.x - sFwdX * 1.85 + sRightX * side;
        const wz = this.playerCar.z - sFwdZ * 1.85 + sRightZ * side;
        this.world.spawnParticles(
          wx,
          this.playerCar.y + 0.24,
          wz,
          -this.playerCar.vx * 0.16,
          1.9 + (this.playerCar.inPuddle ? 1.3 : 0),
          -this.playerCar.vz * 0.16,
          0xe0f2fe,
          sprayCount,
        );
      }
      for (const r of this.rivals) {
        if (r.speed > 18 && Math.hypot(r.x - this.playerCar.x, r.z - this.playerCar.z) < 110 && Math.random() < 0.72) {
          const rx = r.x - Math.sin(r.heading) * 2.0;
          const rz = r.z - Math.cos(r.heading) * 2.0;
          this.world.spawnParticles(rx, r.y + 0.26, rz, 0, 2.2, 0, 0xdbeafe, 3);
        }
      }
    }
    this.world.updateParticles(dt);

    this.updateRaceProgress(projection.sample.t, dt);
    this.recordStintTelemetry(dt);
    this.recordInputTelemetry(dt);

    this.wheelSpinAccum += (this.playerCar.speed / 0.35) * dt;
  }

  private lerpAngle(a: number, b: number, t: number): number {
    return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  }

  private syncRaceVisualsAndCamera(frameDt: number, alpha: number, nowMs: number): void {
    const isWet = this.weather.trackWetness > 0.14 || this.weather.rainIntensity > 0.08;
    const rx = this.prevPlayerPose.x + (this.playerCar.x - this.prevPlayerPose.x) * alpha;
    const ry = this.prevPlayerPose.y + (this.playerCar.y - this.prevPlayerPose.y) * alpha;
    const rz = this.prevPlayerPose.z + (this.playerCar.z - this.prevPlayerPose.z) * alpha;
    const rHeading = this.lerpAngle(this.prevPlayerPose.heading, this.playerCar.heading, alpha);
    const rPitch = this.prevPlayerPose.pitch + (this.playerCar.pitch - this.prevPlayerPose.pitch) * alpha;
    const rRoll = this.prevPlayerPose.roll + (this.playerCar.roll - this.prevPlayerPose.roll) * alpha;
    const rSteer = this.prevPlayerPose.steerAngle + (this.playerCar.steerAngle - this.prevPlayerPose.steerAngle) * alpha;
    const rSpin = this.prevPlayerPose.wheelSpin + (this.wheelSpinAccum - this.prevPlayerPose.wheelSpin) * alpha;

    updateF1CarVisual(this.playerVisual, {
      x: rx,
      y: ry,
      z: rz,
      heading: rHeading,
      pitch: rPitch,
      roll: rRoll,
      steerAngle: rSteer,
      speed: this.playerCar.speed,
      drsOpen: this.playerCar.drsOpen,
      pitLimiter: this.playerCar.pitLimiter,
      ersHarvesting: this.playerCar.brake > 0.2 && this.playerCar.speed > 15,
      wetWeather: isWet,
      compound: this.playerCar.tyres.compound,
      wheelSpinAccum: rSpin,
      time: this.simTime,
      brakeIntensity: this.playerCar.brake,
    });

    this.rivals.forEach((r, idx) => {
      if (!this.rivalVisuals[idx]) return;
      const p = this.prevRivalPoses[idx];
      const vx = p ? p.x + (r.x - p.x) * alpha : r.x;
      const vy = p ? p.y + (r.y - p.y) * alpha : r.y;
      const vz = p ? p.z + (r.z - p.z) * alpha : r.z;
      const vh = p ? this.lerpAngle(p.heading, r.heading, alpha) : r.heading;
      const vSpin = p ? p.wheelSpin + (r.wheelAngle - p.wheelSpin) * alpha : r.wheelAngle;
      const vSteer = p ? p.steerVisual + (r.steerVisual - p.steerVisual) * alpha : r.steerVisual;
      updateF1CarVisual(this.rivalVisuals[idx], {
        x: vx,
        y: vy,
        z: vz,
        heading: vh,
        pitch: 0,
        roll: 0,
        steerAngle: vSteer,
        speed: r.speed,
        drsOpen:
          !r.inPit &&
          !(this.weather.trackWetness > 0.25 || this.weather.rainIntensity > 0.2) &&
          this.activeTrack.isInDrsZone(r.splineT),
        pitLimiter: r.inPit,
        ersHarvesting: false,
        wetWeather: isWet,
        compound: r.compound,
        wheelSpinAccum: vSpin,
        time: this.simTime,
      });
    });

    this.audio.updateContinuous(
      true,
      this.playerCar.rpm,
      this.playerCar.throttle,
      this.playerCar.slipAngleDeg,
      this.playerCar.surface === 'KERB',
      this.playerCar.speed,
      this.playerCar.ersDeploying,
    );
    this.updateCamera(frameDt, rx, ry, rz, rHeading);

    if (nowMs - this.lastHudPush > 65) {
      this.pushHudSnapshot();
      this.lastHudPush = nowMs;
    }
  }

  private updateRaceProgress(currT: number, dt: number) {
    this.raceProgress.currentLapTime += dt;
    this.raceProgress.totalRaceTime += dt;
    this.raceProgress.splineT = currT;

    if (currT >= 0.08 && currT < 0.35) {
      this.raceProgress.sector = 1;
      this.raceProgress.checkpointMask |= 1;
    } else if (currT >= 0.35 && currT < 0.68) {
      this.raceProgress.sector = 2;
      if (this.raceProgress.checkpointMask & 1) {
        this.raceProgress.checkpointMask |= 2;
      }
    } else if (currT >= 0.68) {
      this.raceProgress.sector = 3;
      if (this.raceProgress.checkpointMask & 2) {
        this.raceProgress.checkpointMask |= 4;
      }
    }

    let dT = currT - this.prevSplineT;
    if (dT < -0.5) dT += 1;
    if (dT > 0.5) dT -= 1;
    this.raceProgress.totalDistance += dT * this.activeTrack.totalLength;

    if (this.prevSplineT > 0.85 && currT < 0.15 && (this.raceProgress.checkpointMask & 7) === 7) {
      const lapTime = this.raceProgress.currentLapTime;
      this.raceProgress.lastLapTime = lapTime;
      if (this.raceProgress.bestLapTime === null || lapTime < this.raceProgress.bestLapTime) {
        this.raceProgress.bestLapTime = lapTime;
      }
      this.raceProgress.currentLapTime = 0;
      this.raceProgress.checkpointMask = 0;
      this.playerCar.tyres.ageLaps += 1;

      if (this.raceProgress.lap >= this.raceProgress.totalLaps) {
        const { team, driver } = this.getActivePlayerDriver();
        this.computeStandings();
        const classification = this.buildFinalClassification();
        const pos = this.raceProgress.position;
        const pointsEarned = this.activeCareerMode ? getPointsForPosition(pos, pos <= 10) : 0;
        const podiumBonus = pos === 1 ? 260 : pos === 2 ? 190 : pos === 3 ? 140 : 0;
        const creditsEarned = this.activeCareerMode ? Math.max(75, 220 - pos * 6 + podiumBonus) : 0;

        // Spawn 3D Podium Ceremony near Start/Finish Straight and hide grid cars cleanly
        this.playerVisual.root.visible = false;
        for (const rv of this.rivalVisuals) {
          rv.root.visible = false;
        }
        this.camera.fov = 62;
        this.camera.updateProjectionMatrix();

        const s0 = this.activeTrack.getSampleAtT(0.008);
        const anchorPos = new THREE.Vector3(s0.x, s0.y + 0.02, s0.z);
        const anchorHeading = Math.atan2(-s0.tx, -s0.tz);
        this.disposePodium();
        this.podiumRig = buildPodiumCeremony(
          this.scene,
          anchorPos,
          anchorHeading,
          this.activeTrack.meta.name,
          classification.slice(0, 3),
        );

        this.audio.playVictoryFanfare();

        this.setPhase('gameover', {
          trackId: this.activeTrackId,
          trackName: this.activeTrack.meta.name,
          teamId: this.activeTeamId,
          teamName: team.constructorName,
          teamColor: team.primaryColor === '#09090b' || team.primaryColor === '#0f172a' ? team.accentColor : team.primaryColor,
          driverName: driver.driverName,
          position: pos,
          totalCars: this.raceProgress.totalCars,
          totalRaceTime: this.raceProgress.totalRaceTime,
          bestLapTime: this.raceProgress.bestLapTime,
          stopsCompleted: this.pitState.stopsCompleted,
          fastestStop: this.fastestStop,
          compoundsUsed: [...this.compoundsUsed],
          classification,
          careerMode: this.activeCareerMode,
          careerPointsEarned: pointsEarned,
          careerCreditsEarned: creditsEarned,
        });
      } else {
        this.raceProgress.lap += 1;
        this.audio.playBeep(820, 0.14, 0.22);
      }
    }

    this.prevSplineT = currT;
    return this.computeStandings();
  }

  private buildFinalClassification(): RaceClassificationEntry[] {
    const standings = this.computeStandings();
    const { team, driver } = this.getActivePlayerDriver();
    const rivalMap = new Map(this.rivals.map((r) => [r.id, r]));

    return standings.map((s) => {
      if (s.isPlayer) {
        return {
          position: s.position,
          id: 'player',
          driverName: driver.driverName,
          shortName: driver.driverCode,
          teamCode: team.shortCode,
          teamName: team.constructorName,
          teamColor: s.teamColor,
          carNumber: driver.carNumber,
          helmetColor: driver.helmetColor,
          compound: s.compound,
          gapSeconds: s.gapSeconds,
          isPlayer: true,
          points: getPointsForPosition(s.position, false),
        };
      }
      const r = rivalMap.get(s.id);
      return {
        position: s.position,
        id: s.id,
        driverName: r?.name ?? s.name,
        shortName: s.shortName,
        teamCode: s.teamCode,
        teamName: r?.teamName ?? s.teamCode,
        teamColor: s.teamColor,
        carNumber: r?.carNumber ?? '0',
        helmetColor: r?.helmetColor ?? s.teamColor,
        compound: s.compound,
        gapSeconds: s.gapSeconds,
        isPlayer: false,
        points: getPointsForPosition(s.position, false),
      };
    });
  }

  private computeStandings(): Array<{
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
  }> {
    const { team, driver } = this.getActivePlayerDriver();
    const entries = [
      {
        id: 'player',
        name: `${driver.driverName} (YOU)`,
        shortName: driver.driverCode,
        teamCode: team.shortCode,
        teamColor: team.primaryColor === '#09090b' || team.primaryColor === '#0f172a' ? team.accentColor : team.primaryColor,
        dist: this.raceProgress.totalDistance,
        compound: this.playerCar.tyres.compound,
        isPlayer: true,
        x: this.playerCar.x,
        z: this.playerCar.z,
      },
      ...this.rivals.map((r) => ({
        id: r.id,
        name: r.name,
        shortName: r.shortName,
        teamCode: r.teamCode,
        teamColor: r.teamColor === '#09090b' || r.teamColor === '#0f172a' ? r.accentColor : r.teamColor,
        dist: r.totalDistance,
        compound: r.compound,
        isPlayer: false,
        x: r.x,
        z: r.z,
      })),
    ];

    entries.sort((a, b) => b.dist - a.dist);
    const leaderDist = entries[0].dist;

    return entries.map((e, idx) => {
      if (e.isPlayer) {
        this.raceProgress.position = idx + 1;
      }
      const gapMeters = Math.max(0, leaderDist - e.dist);
      return {
        id: e.id,
        name: e.name,
        shortName: e.shortName,
        teamCode: e.teamCode,
        teamColor: e.teamColor,
        position: idx + 1,
        compound: e.compound,
        gapSeconds: Number((gapMeters / 68).toFixed(1)),
        isPlayer: e.isPlayer,
        x: e.x,
        z: e.z,
      };
    });
  }

  private updateCamera(
    dt: number,
    px = this.playerCar.x,
    py = this.playerCar.y,
    pz = this.playerCar.z,
    h = this.playerCar.heading,
  ): void {
    const fwdX = Math.sin(h);
    const fwdZ = Math.cos(h);

    const velHeading = this.playerCar.speed > 8 ? Math.atan2(this.playerCar.vx, this.playerCar.vz) : h;
    const blendDiff = Math.atan2(Math.sin(velHeading - h), Math.cos(velHeading - h));
    const desiredChaseHeading = h + blendDiff * 0.36;
    const chaseDelta = Math.atan2(
      Math.sin(desiredChaseHeading - this.chaseHeading),
      Math.cos(desiredChaseHeading - this.chaseHeading),
    );
    this.chaseHeading += chaseDelta * Math.min(1, 7.6 * dt);

    const chX = Math.sin(this.chaseHeading);
    const chZ = Math.cos(this.chaseHeading);

    const desiredDist = 6.45 - Math.min(0.65, (this.playerCar.speed / 95) * 0.65);
    this.camSpeedDist += (desiredDist - this.camSpeedDist) * Math.min(1, 6.2 * dt);

    const speedRatio = Math.min(1, this.playerCar.speed / 92);
    let targetFov = 58 + Math.pow(speedRatio, 1.12) * 23.0;
    if (this.playerCar.drsOpen || this.playerCar.ersDeploying) targetFov += 4.5;
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, 7.2 * dt);
    this.camera.updateProjectionMatrix();

    if (this.cameraMode === 'CHASE') {
      // Bolt directly to interpolated car coordinates framed cleanly above the bottom telemetry bar
      _camCurrPos.set(px - chX * this.camSpeedDist, py + 2.58, pz - chZ * this.camSpeedDist);
      _camCurrLook.set(px + chX * 10.5, py - 0.52, pz + chZ * 10.5);
    } else if (this.cameraMode === 'TCAM') {
      _camCurrPos.set(px - fwdX * 0.40, py + 1.32, pz - fwdZ * 0.40);
      _camCurrLook.set(px + fwdX * 28, py + 0.72, pz + fwdZ * 28);
    } else if (this.cameraMode === 'COCKPIT') {
      _camCurrPos.set(px + fwdX * 0.14, py + 0.86, pz + fwdZ * 0.14);
      _camCurrLook.set(px + fwdX * 28, py + 0.74, pz + fwdZ * 28);
    } else {
      const sideX = -Math.cos(h);
      const sideZ = Math.sin(h);
      _camTargetPos.set(px - chX * 9.5 + sideX * 6.5, py + 4.8, pz - chZ * 9.5 + sideZ * 6.5);
      _camTargetLook.set(px + chX * 6, py + 0.8, pz + chZ * 6);
      _camCurrPos.lerp(_camTargetPos, 1 - Math.exp(-8.5 * dt));
      _camCurrLook.lerp(_camTargetLook, 1 - Math.exp(-10.0 * dt));
    }

    const speedRumble =
      this.playerCar.speed > 48
        ? Math.sin(this.simTime * 74) * 0.008 * Math.min(1, (this.playerCar.speed - 48) / 45)
        : 0;
    const puddleVib = this.playerCar.inPuddle ? Math.sin(this.simTime * 56) * 0.015 : 0;
    const kerbVib = this.playerCar.surface === 'KERB' && this.playerCar.speed > 14 ? Math.sin(this.simTime * 54) * 0.012 : 0;
    const traumaVib =
      this.cameraTrauma > 0.01 ? Math.sin(this.simTime * 46) * (this.cameraTrauma * this.cameraTrauma * 0.16) : 0;

    this.camera.position.set(_camCurrPos.x, _camCurrPos.y + kerbVib + puddleVib + speedRumble + traumaVib, _camCurrPos.z);
    this.camera.lookAt(_camCurrLook);
  }

  private pushHudSnapshot(force = false): void {
    const standings = this.computeStandings();
    const { team, driver } = this.getActivePlayerDriver();
    const snapshot: HudSnapshot = {
      phase: this.phase,
      teamId: this.activeTeamId,
      driverSlot: this.activeDriverSlot,
      driverName: driver.driverName,
      teamName: team.name,
      teamColor: team.primaryColor === '#09090b' || team.primaryColor === '#0f172a' ? team.accentColor : team.primaryColor,
      trackId: this.activeTrackId,
      trackName: this.activeTrack.meta.name,
      speedKmh: Math.round(this.playerCar.speed * 3.6),
      gear: this.playerCar.gear,
      reverseGear: this.playerCar.gear === 0 && !this.pitState.active && this.playerCar.speed > 0.6,
      rpm: Math.round(this.playerCar.rpm),
      throttle: this.playerCar.throttle,
      brake: this.playerCar.brake,
      steerInput: Number(this.lastSteerInput.toFixed(2)),
      lateralG: Number(Math.abs(this.playerCar.lateralG).toFixed(1)),
      ersCharge: Math.round(this.playerCar.ersCharge),
      ersDeploying: this.playerCar.ersDeploying,
      drsAvailable: this.playerCar.drsAvailable,
      drsOpen: this.playerCar.drsOpen,
      slipstreamActive: this.slipstreamActive,
      pitLimiter: this.playerCar.pitLimiter,
      inPitLane: this.playerCar.inPitLane,
      surface: this.playerCar.surface,
      trackEvolutionPct: Math.round(this.trackEvolution.sessionProgress * 100),
      evoSurfaceZone: this.playerSurfaceZone,
      evoGripDeltaPct: this.playerEvoGripDeltaPct,
      steeringSensitivity: Number(this.steeringSensitivity.toFixed(2)),
      gamepadConnected: this.gamepadConnected,
      engineerRadio: null,
      weather: { ...this.weather },
      puddleAquaplane: this.playerCar.inPuddle,
      flags: {
        activeBanner: this.flagEvents.activeBanner ? { ...this.flagEvents.activeBanner } : null,
        sectorFlags: [
          { ...this.flagEvents.sectorFlags[0] },
          { ...this.flagEvents.sectorFlags[1] },
          { ...this.flagEvents.sectorFlags[2] },
        ],
      },
      tyres: {
        compound: this.playerCar.tyres.compound,
        fl: { temp: Math.round(this.playerCar.tyres.fl.temp), condition: Math.round(this.playerCar.tyres.fl.condition) },
        fr: { temp: Math.round(this.playerCar.tyres.fr.temp), condition: Math.round(this.playerCar.tyres.fr.condition) },
        rl: { temp: Math.round(this.playerCar.tyres.rl.temp), condition: Math.round(this.playerCar.tyres.rl.condition) },
        rr: { temp: Math.round(this.playerCar.tyres.rr.temp), condition: Math.round(this.playerCar.tyres.rr.condition) },
        avgCondition: Math.round(getAverageTyreCondition(this.playerCar.tyres)),
      },
      stintTimeSeconds: Number(this.stintTimeSeconds.toFixed(1)),
      tyreTelemetry: this.tyreTelemetry.slice(),
      inputTelemetry: this.inputTelemetry.slice(),
      pit: {
        ...this.pitState,
        wheelsDone: [...this.pitState.wheelsDone] as [boolean, boolean, boolean, boolean],
      },
      race: { ...this.raceProgress },
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      standings,
    };
    if (force || this.phase === 'playing') {
      this.callbacks.onHudUpdate(snapshot);
    }
  }

  private captureTelemetrySample(): TyreTelemetryPoint {
    const t = this.playerCar.tyres;
    return {
      time: Number(this.stintTimeSeconds.toFixed(1)),
      flTemp: Number(t.fl.temp.toFixed(1)),
      frTemp: Number(t.fr.temp.toFixed(1)),
      rlTemp: Number(t.rl.temp.toFixed(1)),
      rrTemp: Number(t.rr.temp.toFixed(1)),
      flCond: Number(t.fl.condition.toFixed(1)),
      frCond: Number(t.fr.condition.toFixed(1)),
      rlCond: Number(t.rl.condition.toFixed(1)),
      rrCond: Number(t.rr.condition.toFixed(1)),
    };
  }

  private captureInputSample(): InputTelemetryPoint {
    return {
      time: Number((this.raceProgress?.totalRaceTime ?? 0).toFixed(2)),
      throttle: Number(this.playerCar.throttle.toFixed(2)),
      brake: Number(this.playerCar.brake.toFixed(2)),
      steer: Number(this.lastSteerInput.toFixed(2)),
      ersDeploying: this.playerCar.ersDeploying,
      drsOpen: this.playerCar.drsOpen,
      ersCharge: Number(this.playerCar.ersCharge.toFixed(1)),
      speedKmh: Math.round(this.playerCar.speed * 3.6),
    };
  }

  private resetStintTelemetry(): void {
    this.stintTimeSeconds = 0;
    this.stintSampleTimer = 0;
    this.tyreTelemetry = [this.captureTelemetrySample()];
    this.inputTelemetry = [this.captureInputSample()];
    this.inputSampleTimer = 0;
  }

  private recordStintTelemetry(dt: number): void {
    this.stintTimeSeconds += dt;
    this.stintSampleTimer += dt;
    if (this.stintSampleTimer >= 0.4) {
      this.stintSampleTimer = 0;
      this.tyreTelemetry.push(this.captureTelemetrySample());
      if (this.tyreTelemetry.length > 120) {
        this.tyreTelemetry.shift();
      }
    }
  }

  private recordInputTelemetry(dt: number): void {
    this.inputSampleTimer += dt;
    if (this.inputSampleTimer >= 0.08) {
      this.inputSampleTimer = 0;
      this.inputTelemetry.push(this.captureInputSample());
      if (this.inputTelemetry.length > 96) {
        this.inputTelemetry.shift();
      }
    }
  }

  dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.resizeObserver?.disconnect();
    this.disposePodium();
    this.audio.dispose();
    this.world.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    this.scene.environment?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
