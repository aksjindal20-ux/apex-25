import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPOUND_SPECS,
  computeAeroDownforceMultiplier,
  computePacejkaLateralFactor,
  computeTyreTempGripFactor,
  computeTyreWearGripFactor,
  createInitialCarState,
  createInitialPitState,
  createInitialWeatherState,
  getAverageTyreCondition,
  setWeatherConditionImmediate,
  stepCarPhysics,
  stepPitStopState,
  stepWeatherState,
} from './physics';
import { createAiRivals, stepAiRivals } from './ai';
import { RaceTrack } from './track';

test('tyre compound specs preserve realistic F1 hierarchy (Soft > Medium > Hard peak grip and wear)', () => {
  assert.ok(COMPOUND_SPECS.SOFT.peakGrip > COMPOUND_SPECS.MEDIUM.peakGrip);
  assert.ok(COMPOUND_SPECS.MEDIUM.peakGrip > COMPOUND_SPECS.HARD.peakGrip);
  assert.ok(COMPOUND_SPECS.SOFT.wearRate > COMPOUND_SPECS.MEDIUM.wearRate);
  assert.ok(COMPOUND_SPECS.MEDIUM.wearRate > COMPOUND_SPECS.HARD.wearRate);
});

test('tyre thermal grip peaks inside optimal window and drops when cold or overheated', () => {
  const optimal = computeTyreTempGripFactor(92, 'MEDIUM');
  const cold = computeTyreTempGripFactor(40, 'MEDIUM');
  const hot = computeTyreTempGripFactor(132, 'MEDIUM');
  assert.equal(optimal, 1.0);
  assert.ok(cold < 0.9, `expected cold penalty < 0.9, got ${cold}`);
  assert.ok(hot < 0.85, `expected overheat penalty < 0.85, got ${hot}`);
});

test('tyre wear grip drops gradually then falls sharply past the cliff threshold', () => {
  const fresh = computeTyreWearGripFactor(100, 24);
  const mid = computeTyreWearGripFactor(55, 24);
  const atCliff = computeTyreWearGripFactor(24, 24);
  const wornOut = computeTyreWearGripFactor(5, 24);
  assert.equal(fresh, 1.0);
  assert.ok(mid < fresh && mid > atCliff);
  assert.ok(atCliff - wornOut > 0.2, `expected steep cliff dropoff, got ${atCliff - wornOut}`);
});

test('aero downforce multiplier scales quadratically with speed', () => {
  const staticLoad = computeAeroDownforceMultiplier(0);
  const lowSpeed = computeAeroDownforceMultiplier(25);
  const highSpeed = computeAeroDownforceMultiplier(80);
  assert.equal(staticLoad, 1.0);
  assert.ok(highSpeed > 2.2, `expected >2.2x downforce at 288 km/h, got ${highSpeed}`);
  assert.ok(highSpeed - lowSpeed > lowSpeed - staticLoad);
});

test('Pacejka lateral curve peaks around ~8-12 deg and saturates cleanly', () => {
  const zero = computePacejkaLateralFactor(0);
  const smallSlip = computePacejkaLateralFactor(0.05);
  const peakSlip = computePacejkaLateralFactor(0.16); // ~9 deg
  const hugeSlip = computePacejkaLateralFactor(0.6);
  assert.equal(zero, 0);
  assert.ok(peakSlip > smallSlip);
  assert.ok(peakSlip > hugeSlip);
  assert.ok(Math.abs(computePacejkaLateralFactor(-0.16) + peakSlip) < 1e-9);
});

test('acceleration, steering left (+steer -> +heading), and braking behave physically', () => {
  const track = new RaceTrack();
  const grid = track.getStartGridTransform(0);
  const car = createInitialCarState(grid.x, grid.y, grid.z, grid.heading, 'SOFT');

  const accelInput = {
    throttle: 1,
    brake: 0,
    steer: 0,
    ers: false,
    drsToggleJustPressed: false,
    pitActionJustPressed: false,
  };

  for (let i = 0; i < 60; i++) {
    stepCarPhysics(car, accelInput, track, 1 / 60);
  }
  assert.ok(car.speed > 15, `expected >15 m/s after 1s full throttle, got ${car.speed}`);
  for (let i = 0; i < 72; i++) {
    stepCarPhysics(car, accelInput, track, 1 / 60);
  }
  assert.ok(car.speed > 28, `expected >28 m/s (100+ km/h) after 2.2s, got ${car.speed}`);
  assert.ok(car.gear >= 2, `expected upshift >= 2nd gear, got ${car.gear}`);

  const initialHeading = car.heading;
  const steerLeftInput = { ...accelInput, steer: 1 };
  for (let i = 0; i < 20; i++) {
    stepCarPhysics(car, steerLeftInput, track, 1 / 60);
  }
  assert.ok(car.heading > initialHeading + 0.05, `expected left steer to increase heading, got ${car.heading - initialHeading}`);

  const speedBeforeBrake = car.speed;
  const brakeInput = { ...accelInput, throttle: 0, brake: 1, steer: 0 };
  for (let i = 0; i < 20; i++) {
    stepCarPhysics(car, brakeInput, track, 1 / 60);
  }
  assert.ok(car.speed < speedBeforeBrake - 5, 'expected strong F1 braking deceleration');

  // High-speed cornering test at 60 m/s (216 km/h)
  const hsCar = createInitialCarState(0, 0, 0, 0, 'SOFT');
  hsCar.vz = 60;
  hsCar.speed = 60;
  for (let i = 0; i < 36; i++) {
    stepCarPhysics(hsCar, { ...accelInput, steer: 1 }, track, 1 / 60);
  }
  assert.ok(hsCar.heading > 0.28, `expected crisp high-speed turn-in (>0.28 rad in 0.6s), got ${hsCar.heading}`);
});

test('DRS reduces drag and ERS boosts acceleration', () => {
  const track = new RaceTrack();
  // Place both cars in Main Straight DRS zone (t = 0.01)
  const s = track.getSampleAtT(0.01);
  const heading = Math.atan2(s.tx, s.tz);
  const carBase = createInitialCarState(s.x, s.y, s.z, heading, 'MEDIUM');
  const carBoost = createInitialCarState(s.x, s.y, s.z, heading, 'MEDIUM');

  carBase.vx = Math.sin(heading) * 65;
  carBase.vz = Math.cos(heading) * 65;
  carBoost.vx = carBase.vx;
  carBoost.vz = carBase.vz;

  // Trigger DRS on boost car
  stepCarPhysics(
    carBoost,
    { throttle: 1, brake: 0, steer: 0, ers: true, drsToggleJustPressed: true, pitActionJustPressed: false },
    track,
    1 / 60,
  );
  assert.equal(carBoost.drsOpen, true);
  assert.equal(carBoost.ersDeploying, true);

  for (let i = 0; i < 40; i++) {
    stepCarPhysics(
      carBase,
      { throttle: 1, brake: 0, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
    );
    stepCarPhysics(
      carBoost,
      { throttle: 1, brake: 0, steer: 0, ers: true, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
    );
  }

  assert.ok(carBoost.speed > carBase.speed + 2, 'expected DRS + ERS car to accelerate faster');
});

test('pit limiter caps speed at 80 km/h and pit stop replaces worn tyres with fresh selected compound', () => {
  const track = new RaceTrack();
  const car = createInitialCarState(track.pitBoxPos.x, 0, track.pitBoxPos.z - 25, 0, 'SOFT');
  car.vx = 0;
  car.vz = 40; // entering pit lane hot at 144 km/h
  car.tyres.fl.condition = 22;
  car.tyres.fr.condition = 20;
  car.tyres.rl.condition = 18;
  car.tyres.rr.condition = 19;

  for (let i = 0; i < 60; i++) {
    stepCarPhysics(
      car,
      { throttle: 1, brake: 0, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
    );
  }
  assert.equal(car.inPitLane, true);
  assert.equal(car.pitLimiter, true);
  assert.ok(car.speed <= 22.8, `expected pit limiter <= ~22.2 m/s, got ${car.speed}`);

  // Park in pit box and execute pit stop
  car.x = track.pitBoxPos.x;
  car.z = track.pitBoxPos.z;
  car.vx = 0;
  car.vz = 2;
  car.speed = 2;
  car.inPitBox = true;

  const pit = createInitialPitState('SOFT');
  pit.nextCompound = 'HARD';
  let completed = false;
  for (let i = 0; i < 200; i++) {
    const res = stepPitStopState(pit, car, 1 / 60, i === 45);
    if (res.completedNow) completed = true;
  }

  assert.equal(completed, true);
  assert.equal(pit.stopsCompleted, 1);
  assert.equal(car.tyres.compound, 'HARD');
  assert.equal(getAverageTyreCondition(car.tyres), 100);
  assert.ok(car.tyres.fl.temp >= 84 && car.tyres.fl.temp <= 86);
});

test('high-speed cornering remains planted with low body slip angle (no skidding)', () => {
  const track = new RaceTrack('MONZA');
  const car = createInitialCarState(0, 0, 0, 0, 'SOFT');
  car.vz = 65;
  car.speed = 65;

  let maxSlipDeg = 0;
  for (let i = 0; i < 48; i++) {
    stepCarPhysics(
      car,
      { throttle: 1, brake: 0, steer: 1, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
    );
    maxSlipDeg = Math.max(maxSlipDeg, Math.abs(car.slipAngleDeg));
  }

  assert.ok(car.heading > 0.25, `expected responsive heading rotation (>0.25 rad), got ${car.heading}`);
  assert.ok(maxSlipDeg < 8.5, `expected low planted slip angle (<8.5 deg) without skidding, got ${maxSlipDeg}`);
});

test('dynamic weather system reduces track surface grip and increases tyre cooling in rain/storm', () => {
  const track = new RaceTrack('SPA');
  const weather = createInitialWeatherState('SPA');
  assert.equal(weather.condition, 'DRY');
  assert.equal(weather.gripMultiplier, 1.0);

  // Advance race weather over time on Spa until storm hits
  for (let i = 0; i < 120; i++) {
    stepWeatherState(weather, 0.5, 'SPA', i * 0.5, false);
  }
  assert.ok(weather.rainIntensity > 0.5, `expected dynamic rain progression on Spa, got ${weather.rainIntensity}`);
  assert.ok(weather.trackWetness > 0.5, `expected rising track wetness, got ${weather.trackWetness}`);
  assert.ok(weather.gripMultiplier < 0.88, `expected lower surface grip in rain, got ${weather.gripMultiplier}`);

  // Compare tyre thermodynamics and braking distance on dry vs storm track
  const dryWeather = createInitialWeatherState('SPA');
  const stormWeather = createInitialWeatherState('SPA');
  setWeatherConditionImmediate(stormWeather, 'STORM', 'SPA');

  const dryCar = createInitialCarState(0, 0, 0, 0, 'SOFT');
  const wetCar = createInitialCarState(0, 0, 0, 0, 'SOFT');
  dryCar.vz = 70;
  wetCar.vz = 70;
  dryCar.speed = 70;
  wetCar.speed = 70;
  dryCar.tyres.fl.temp = 98;
  wetCar.tyres.fl.temp = 98;

  for (let i = 0; i < 45; i++) {
    stepCarPhysics(
      dryCar,
      { throttle: 0, brake: 1, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      0,
      dryWeather,
    );
    stepCarPhysics(
      wetCar,
      { throttle: 0, brake: 1, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      0,
      stormWeather,
    );
  }

  assert.ok(wetCar.speed > dryCar.speed + 2, `expected reduced wet braking decel (wet speed ${wetCar.speed} > dry ${dryCar.speed})`);

  // Driving fast straight in storm cools hot tyres faster than dry
  const dryCruise = createInitialCarState(0, 0, 0, 0, 'MEDIUM');
  const wetCruise = createInitialCarState(0, 0, 0, 0, 'MEDIUM');
  dryCruise.vz = 65;
  wetCruise.vz = 65;
  dryCruise.tyres.fl.temp = 105;
  wetCruise.tyres.fl.temp = 105;
  for (let i = 0; i < 180; i++) {
    stepCarPhysics(
      dryCruise,
      { throttle: 0.7, brake: 0, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      0,
      dryWeather,
    );
    stepCarPhysics(
      wetCruise,
      { throttle: 0.7, brake: 0, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      0,
      stormWeather,
    );
  }
  assert.ok(
    wetCruise.tyres.fl.temp < dryCruise.tyres.fl.temp - 4,
    `expected rain/wetness to cool tyres significantly (${wetCruise.tyres.fl.temp} < ${dryCruise.tyres.fl.temp})`,
  );
});

test('steering sensitivity slider scales turn-in responsiveness cleanly across 0.5x..2.0x', () => {
  const track = new RaceTrack('MONZA');
  const lowSensCar = createInitialCarState(0, 0, 0, 0, 'SOFT');
  const highSensCar = createInitialCarState(0, 0, 0, 0, 'SOFT');
  lowSensCar.vz = 55;
  lowSensCar.speed = 55;
  highSensCar.vz = 55;
  highSensCar.speed = 55;

  for (let i = 0; i < 30; i++) {
    stepCarPhysics(
      lowSensCar,
      { throttle: 1, brake: 0, steer: 1, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false, steeringSensitivity: 0.5 },
      track,
      1 / 60,
    );
    stepCarPhysics(
      highSensCar,
      { throttle: 1, brake: 0, steer: 1, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false, steeringSensitivity: 2.0 },
      track,
      1 / 60,
    );
  }

  assert.ok(
    highSensCar.heading > lowSensCar.heading * 1.45,
    `expected 2.0x steering sensitivity to turn notably sharper (${highSensCar.heading} vs ${lowSensCar.heading})`,
  );
});

test('pit stop does not re-trigger infinitely on launch and pit corridor never teleports car onto main track', () => {
  const track = new RaceTrack('SILVERSTONE');
  const car = createInitialCarState(track.pitBoxPos.x, track.pitBoxPos.y, track.pitBoxPos.z, 0, 'SOFT');
  car.inPitBox = true;
  car.inPitLane = true;
  car.speed = 0;

  const pit = createInitialPitState('SOFT');
  pit.nextCompound = 'MEDIUM';

  // Run 220 ticks (well past 2.6s pit stop duration + release) while car remains slowly moving inside pitBox
  let stopCount = 0;
  for (let i = 0; i < 220; i++) {
    const res = stepPitStopState(pit, car, 1 / 60, false);
    if (res.completedNow) stopCount++;
  }
  assert.equal(stopCount, 1, 'expected exactly 1 completed pit stop without infinite re-triggering');
  assert.equal(pit.active, false);
  assert.equal(pit.boxServicedThisVisit, true);

  // Even when nudging left/right edge inside pit lane, car must stay in pit corridor without teleporting to main straight
  const pitMid = track.pitSamples[Math.floor(track.pitSamples.length * 0.5)];
  const edgeCar = createInitialCarState(
    pitMid.x + pitMid.nx * 4.5,
    pitMid.y,
    pitMid.z + pitMid.nz * 4.5,
    Math.atan2(pitMid.tx, pitMid.tz),
    'MEDIUM',
  );
  edgeCar.vx = pitMid.nx * 12 + pitMid.tx * 18;
  edgeCar.vz = pitMid.nz * 12 + pitMid.tz * 18;
  for (let i = 0; i < 15; i++) {
    stepCarPhysics(
      edgeCar,
      { throttle: 1, brake: 0, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
    );
  }
  const distToPitCenter = Math.hypot(edgeCar.x - pitMid.x, edgeCar.z - pitMid.z);
  assert.ok(distToPitCenter < 14, `expected car to remain inside pit corridor rather than warping to track (dist=${distToPitCenter})`);
});

test('AI rival pitting on Lap 2 traverses pitSamples cleanly, swaps to MEDIUM, and rejoins at pitExitT', () => {
  const track = new RaceTrack('MONZA');
  const rivals = createAiRivals(track, 'FERRARI');
  const softAi = rivals.find((r) => r.compound === 'SOFT')!;
  assert.ok(softAi, 'expected at least one AI rival on SOFT tyres');

  softAi.lap = 2;
  softAi.splineT = track.def.pitEntryT;
  softAi.speed = 60;
  softAi.totalDistance = track.totalLength;

  // Step 1 frame -> AI should enter pit lane immediately
  stepAiRivals([softAi], track, 1 / 60, 3);
  assert.equal(softAi.inPit, true);

  let enteredBox = false;
  let swappedInPit = false;
  for (let i = 0; i < 1300; i++) {
    stepAiRivals([softAi], track, 1 / 40, 3);
    if (softAi.inPit && softAi.speed === 0) enteredBox = true;
    if (softAi.pitStopSwapped) swappedInPit = true;
    if (softAi.pitDone) break;
  }

  assert.equal(enteredBox, true, 'expected AI to pause inside pit box during tyre swap');
  assert.equal(swappedInPit, true, 'expected AI to complete tyre swap');
  assert.equal(softAi.pitDone, true, 'expected AI to complete pit lane traversal and rejoin track');
  assert.equal(softAi.inPit, false);
  assert.equal(softAi.compound, 'MEDIUM');
  assert.equal(softAi.tyreCondition, 100);
});

test('2026 grid spawns 21 AI rivals and wet compounds outperform slicks in heavy storm rain', () => {
  const track = new RaceTrack('SPA');
  const rivals = createAiRivals(track, 'MCLAREN', 0);
  assert.equal(rivals.length, 21, 'expected 21 AI rivals + 1 player = 22 cars');

  const storm = createInitialWeatherState('SPA');
  setWeatherConditionImmediate(storm, 'STORM', 'SPA');

  const slickCar = createInitialCarState(0, 0, 0, 0, 'SOFT');
  const wetCar = createInitialCarState(0, 0, 0, 0, 'WET');
  slickCar.vz = 55;
  slickCar.speed = 55;
  wetCar.vz = 55;
  wetCar.speed = 55;

  for (let i = 0; i < 30; i++) {
    stepCarPhysics(
      slickCar,
      { throttle: 0.9, brake: 0, steer: 1, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      0,
      storm,
    );
    stepCarPhysics(
      wetCar,
      { throttle: 0.9, brake: 0, steer: 1, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      0,
      storm,
    );
  }

  assert.ok(
    wetCar.heading > slickCar.heading * 1.15,
    `expected Full Wet tyre to hold tighter line in STORM (${wetCar.heading} vs ${slickCar.heading})`,
  );
});

test('slipstream drafting and Career R&D upgrades boost straight-line acceleration', () => {
  const track = new RaceTrack('MONZA');
  const s = track.getSampleAtT(0.45);
  const heading = Math.atan2(s.tx, s.tz);

  const stockCar = createInitialCarState(s.x, s.y, s.z, heading, 'MEDIUM');
  const upgradedDraftCar = createInitialCarState(s.x, s.y, s.z, heading, 'MEDIUM');
  stockCar.vx = Math.sin(heading) * 65;
  stockCar.vz = Math.cos(heading) * 65;
  upgradedDraftCar.vx = stockCar.vx;
  upgradedDraftCar.vz = stockCar.vz;

  for (let i = 0; i < 60; i++) {
    stepCarPhysics(
      stockCar,
      { throttle: 1, brake: 0, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
    );
    stepCarPhysics(
      upgradedDraftCar,
      {
        throttle: 1,
        brake: 0,
        steer: 0,
        ers: false,
        drsToggleJustPressed: false,
        pitActionJustPressed: false,
        slipstreamDraftFactor: 0.9,
        upgrades: { powerUnit: 5, aero: 5, chassis: 5, tyreManagement: 5 },
      },
      track,
      1 / 60,
    );
  }

  assert.ok(
    upgradedDraftCar.speed > stockCar.speed + 2.5,
    `expected slipstream + level 5 R&D upgrades to produce noticeably higher speed (${upgradedDraftCar.speed} vs ${stockCar.speed})`,
  );
});

test('all 21 AI rivals launch cleanly off the starting grid without accordion stall', () => {
  const track = new RaceTrack('MONZA');
  const rivals = createAiRivals(track, 'MCLAREN', 0);

  for (let i = 0; i < 90; i++) {
    stepAiRivals(rivals, track, 1 / 60, 3);
  }

  const slowestSpeed = Math.min(...rivals.map((r) => r.speed));
  assert.ok(slowestSpeed > 18, `expected every AI car on grid to launch past 18 m/s in 1.5s, slowest=${slowestSpeed}`);
  assert.ok(rivals.every((r) => !r.inPit), 'expected no AI car to enter pits right at race start');
});

test('AI rivals in sudden heavy rain wait until pit entry instead of teleporting mid-lap', () => {
  const track = new RaceTrack('MONZA');
  const rivals = createAiRivals(track, 'FERRARI', 1);
  const storm = createInitialWeatherState('MONZA');
  setWeatherConditionImmediate(storm, 'STORM', 'MONZA');

  const midLapAi = rivals[0];
  const sMid = track.getSampleAtT(0.5);
  midLapAi.splineT = 0.5;
  midLapAi.x = sMid.x;
  midLapAi.y = sMid.y;
  midLapAi.z = sMid.z;
  midLapAi.speed = 65;
  midLapAi.totalDistance = track.totalLength * 0.5;

  for (let i = 0; i < 30; i++) {
    stepAiRivals([midLapAi], track, 1 / 60, 3, storm);
  }
  assert.equal(midLapAi.inPit, false, 'expected AI car at mid-lap (t=0.50) not to teleport into pits');

  // Advance AI car right into pit entry approach after 120m+ distance
  const sEntry = track.getSampleAtT(track.def.pitEntryT);
  midLapAi.splineT = track.def.pitEntryT;
  midLapAi.x = sEntry.x;
  midLapAi.y = sEntry.y;
  midLapAi.z = sEntry.z;
  midLapAi.totalDistance = track.totalLength * 0.96;

  stepAiRivals([midLapAi], track, 1 / 60, 3, storm);
  assert.equal(midLapAi.inPit, true, 'expected AI car on slicks to enter pits for wet tyres when reaching pitEntryT');
});

test('reverse gear speed is capped at a realistic F1 pit/reverse speed instead of accelerating to 260+ km/h', () => {
  const track = new RaceTrack('MONZA');
  const grid = track.getStartGridTransform(0);
  const car = createInitialCarState(grid.x, grid.y, grid.z, grid.heading, 'MEDIUM');

  for (let i = 0; i < 360; i++) {
    stepCarPhysics(
      car,
      { throttle: 0, brake: 1, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
    );
  }

  assert.ok(car.speed > 5 && car.speed <= 19.0, `expected capped reverse speed <= 19 m/s (~68 km/h), got ${car.speed}`);
});

test('AI rival just past start/finish line (t=0.010) in storm does not teleport backwards to pit entry', () => {
  const track = new RaceTrack('MONZA');
  const rivals = createAiRivals(track, 'FERRARI', 1);
  const storm = createInitialWeatherState('MONZA');
  setWeatherConditionImmediate(storm, 'STORM', 'MONZA');

  const pastLineAi = rivals[0];
  const sPast = track.getSampleAtT(0.01);
  pastLineAi.splineT = 0.01;
  pastLineAi.x = sPast.x;
  pastLineAi.y = sPast.y;
  pastLineAi.z = sPast.z;
  pastLineAi.heading = Math.atan2(sPast.tx, sPast.tz);
  pastLineAi.speed = 68;
  pastLineAi.totalDistance = track.totalLength + 50;

  for (let i = 0; i < 15; i++) {
    stepAiRivals([pastLineAi], track, 1 / 60, 3, storm);
  }
  assert.equal(pastLineAi.inPit, false, 'expected AI past start/finish not to teleport backwards to pit entry');
  assert.ok(pastLineAi.splineT < 0.15, `expected AI to continue forward past T1, got t=${pastLineAi.splineT}`);
});

test('all 21 AI rivals launch straight out of grid boxes without lateral crabbing on Monza and Singapore', () => {
  for (const trackId of ['MONZA', 'SINGAPORE'] as const) {
    const track = new RaceTrack(trackId);
    const rivals = createAiRivals(track, 'FERRARI', 1);
    const playerGrid = track.getStartGridTransform(21);
    const playerProj = track.projectOntoTrack(playerGrid.x, playerGrid.z);

    for (let i = 0; i < 36; i++) {
      stepAiRivals(rivals, track, 1 / 60, 3, undefined, {
        x: playerGrid.x,
        z: playerGrid.z,
        speed: i * 0.4,
        totalDistance: -(22 * 7.2) + i * 0.2,
        lateralOffset: playerProj.lateralOffset,
      });
      for (const r of rivals) {
        assert.ok(
          Math.abs(r.lateralOffset) <= 4.2,
          `${trackId} ${r.shortName} drifted too far laterally at start (lat=${r.lateralOffset.toFixed(2)})`,
        );
      }
    }
  }
});

test('racing on left side of main straight never triggers pit limiter while pit box triggers cleanly', () => {
  const track = new RaceTrack('MONZA');
  for (let t = 0.94; t <= 1.06; t += 0.005) {
    const wt = t % 1;
    const s = track.getSampleAtT(wt);
    for (const lat of [-4.5, -5.5, -6.5, -7.5]) {
      const proj = track.projectOntoTrack(s.x + s.nx * lat, s.z + s.nz * lat, wt);
      assert.equal(
        proj.inPitLane,
        false,
        `expected on-track car at t=${wt.toFixed(3)} lat=${lat} not to trigger inPitLane`,
      );
    }
  }
  const boxProj = track.projectOntoTrack(track.pitBoxPos.x, track.pitBoxPos.z);
  assert.equal(boxProj.inPitLane, true);
  assert.equal(boxProj.inPitBox, true);
});

test('track groundY and slopeTy interpolate smoothly without step jumps on Spa Eau Rouge elevation', () => {
  const spa = new RaceTrack('SPA');
  const sBase = spa.getSampleAtT(0.082);
  let prevY = spa.projectOntoTrack(sBase.x, sBase.z, 0.082).groundY;
  let maxDeltaY = 0;
  let changingSamples = 0;

  // Step continuously in small ~0.45m increments along the hill climb
  for (let i = 1; i <= 40; i++) {
    const t = 0.082 + i * 0.0001;
    const pt = spa.curve.getPointAt(t);
    const proj = spa.projectOntoTrack(pt.x, pt.z, t);
    const dy = Math.abs(proj.groundY - prevY);
    if (dy > 0.0005) changingSamples++;
    if (dy > maxDeltaY) maxDeltaY = dy;
    prevY = proj.groundY;
  }

  assert.ok(changingSamples >= 20, `expected smooth continuous groundY across sub-sample steps (${changingSamples})`);
  assert.ok(maxDeltaY < 0.25, `expected zero sudden step jumps on hill climb (maxDeltaY=${maxDeltaY})`);
});

test('high-speed straight-line steering recovery stabilizes yaw rapidly without oscillation', () => {
  const monza = new RaceTrack('MONZA');
  const s = monza.getSampleAtT(0.01);
  const heading = Math.atan2(s.tx, s.tz);
  const car = createInitialCarState(s.x, s.y, s.z, heading, 'MEDIUM');
  car.vx = s.tx * 82;
  car.vz = s.tz * 82;
  car.speed = 82;

  // Brief steering nudge for 0.15s
  for (let i = 0; i < 9; i++) {
    stepCarPhysics(
      car,
      { throttle: 1, brake: 0, steer: 0.65, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      monza,
      1 / 60,
    );
  }
  const headingAfterNudge = car.heading;
  assert.ok(Math.abs(car.yawRate) > 0.05, 'expected steering nudge to initiate yaw rate');

  // Release steering on straight for 0.25s and verify rock-solid straight tracking
  for (let i = 0; i < 15; i++) {
    stepCarPhysics(
      car,
      { throttle: 1, brake: 0, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      monza,
      1 / 60,
    );
  }
  assert.ok(Math.abs(car.yawRate) < 0.06, `expected rapid straight-line yaw settling, got yawRate=${car.yawRate}`);
  assert.ok(Math.abs(car.slipAngleDeg) < 1.2, `expected negligible residual slip angle, got ${car.slipAngleDeg}`);
  assert.ok(Math.abs(car.heading - headingAfterNudge) < 0.06, 'expected heading not to keep drifting/overshooting');
});

test('riding left kerb near pit entry/exit chute never triggers false pit limiter', () => {
  const monza = new RaceTrack('MONZA');
  for (let t = 0.90; t <= 1.08; t += 0.005) {
    const wt = t % 1;
    const s = monza.getSampleAtT(wt);
    for (const lat of [-8.75, -9.2, -9.8]) {
      const proj = monza.projectOntoTrack(s.x + s.nx * lat, s.z + s.nz * lat, wt, s.y);
      assert.equal(
        proj.inPitLane,
        false,
        `expected left kerb ride at t=${wt.toFixed(3)} lat=${lat} not to activate pit limiter`,
      );
    }
  }
});

test('Suzuka figure-8 overpass projection uses hintY to lock onto upper bridge vs lower underpass', () => {
  const suzuka = new RaceTrack('SUZUKA');
  let bestUpper: typeof suzuka.samples[number] | null = null;
  let bestLower: typeof suzuka.samples[number] | null = null;
  let bestDist = Infinity;

  for (const sA of suzuka.samples) {
    if (sA.y < 6.0) continue;
    for (const sB of suzuka.samples) {
      if (sB.y > 2.5) continue;
      const d = Math.hypot(sA.x - sB.x, sA.z - sB.z);
      if (d < bestDist) {
        bestDist = d;
        bestUpper = sA;
        bestLower = sB;
      }
    }
  }

  assert.ok(bestUpper && bestLower && bestDist < 12, `expected Suzuka crossover pair (dist=${bestDist})`);
  const projUpper = suzuka.projectOntoTrack(bestUpper.x, bestUpper.z, undefined, bestUpper.y);
  const projLower = suzuka.projectOntoTrack(bestLower.x, bestLower.z, undefined, bestLower.y);

  assert.ok(projUpper.groundY > 5.5, `expected hintY upper bridge projection to stay above 5.5m (got ${projUpper.groundY})`);
  assert.ok(projLower.groundY < 3.0, `expected hintY lower road projection to stay below 3.0m (got ${projLower.groundY})`);
});

test('AI getInterpolatedYAtT varies smoothly across elevation changes', () => {
  const spa = new RaceTrack('SPA');
  let prev = spa.getInterpolatedYAtT(0.082);
  let maxJump = 0;
  let changes = 0;
  for (let i = 1; i <= 30; i++) {
    const y = spa.getInterpolatedYAtT(0.082 + i * 0.0001);
    const dy = Math.abs(y - prev);
    if (dy > 0.0005) changes++;
    if (dy > maxJump) maxJump = dy;
    prev = y;
  }
  assert.ok(changes >= 20, `expected smooth continuous Y interpolation (${changes})`);
  assert.ok(maxJump < 0.25, `expected zero vertical step jitter (maxJump=${maxJump})`);
});

test('braking smoothly to stop into a slow hairpin avoids premature reverse steering inversion', () => {
  const monaco = new RaceTrack('MONACO');
  const s = monaco.getSampleAtT(0.02);
  const heading = Math.atan2(s.tx, s.tz);
  const car = createInitialCarState(s.x, s.y, s.z, heading, 'SOFT');
  car.vx = s.tx * 8;
  car.vz = s.tz * 8;
  car.speed = 8;

  for (let i = 0; i < 30; i++) {
    stepCarPhysics(
      car,
      { throttle: 0, brake: 1, steer: 0.8, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      monaco,
      1 / 60,
    );
    const fwdSpeed = car.vx * Math.sin(car.heading) + car.vz * Math.cos(car.heading);
    if (fwdSpeed > 0.3) {
      assert.ok(car.gear >= 1, `expected forward gear while still moving forward (${fwdSpeed.toFixed(2)} m/s)`);
    }
  }
});

test('100 km/h hairpin turn-in achieves tight cornering radius without understeer lock', () => {
  const track = new RaceTrack('MONACO');
  const s = track.getSampleAtT(0.05);
  const heading = Math.atan2(s.tx, s.tz);
  const car = createInitialCarState(s.x, s.y, s.z, heading, 'SOFT');
  const speedMs = 27.8; // 100 km/h
  car.vx = Math.sin(heading) * speedMs;
  car.vz = Math.cos(heading) * speedMs;
  car.speed = speedMs;

  const startH = car.heading;
  for (let i = 0; i < 30; i++) {
    stepCarPhysics(
      car,
      { throttle: 0.85, brake: 0, steer: 1, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
    );
  }
  const degPerSec = ((car.heading - startH) * 180) / Math.PI * 2;
  const turnRadiusM = speedMs / Math.max(0.01, (car.heading - startH) * 2);
  assert.ok(degPerSec >= 60, `expected responsive >=60 deg/s turn rate at 100 km/h, got ${degPerSec.toFixed(1)}`);
  assert.ok(turnRadiusM <= 26.5, `expected tight hairpin turning radius <= 26.5m, got ${turnRadiusM.toFixed(1)}m`);
});

test('standing water puddles trigger aquaplaning on slicks while Full Wet retains strong grip and shorter braking', () => {
  const track = new RaceTrack('SPA');
  const storm = createInitialWeatherState('SPA');
  setWeatherConditionImmediate(storm, 'STORM', 'SPA');

  // Verify standing water depth field populates at high wetness & off-crown lines
  let puddleT = 0.05;
  let foundPuddle = false;
  for (let t = 0.01; t < 0.99; t += 0.005) {
    const s = track.getSampleAtT(t);
    const car = createInitialCarState(s.x + s.nx * 4.2, s.y, s.z + s.nz * 4.2, Math.atan2(s.tx, s.tz), 'SOFT');
    car.vx = s.tx * 55;
    car.vz = s.tz * 55;
    car.speed = 55;
    stepCarPhysics(
      car,
      { throttle: 1, brake: 0, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      t,
      storm,
    );
    if (car.inPuddle) {
      foundPuddle = true;
      puddleT = t;
      break;
    }
  }
  assert.equal(foundPuddle, true, 'expected deterministic standing-water puddle detection on wet track');

  // Compare wet braking deceleration: FULL WET vs SOFT slicks in STORM
  const s = track.getSampleAtT(puddleT);
  const h = Math.atan2(s.tx, s.tz);
  const slickBrake = createInitialCarState(s.x, s.y, s.z, h, 'SOFT');
  const wetBrake = createInitialCarState(s.x, s.y, s.z, h, 'WET');
  slickBrake.vx = wetBrake.vx = s.tx * 65;
  slickBrake.vz = wetBrake.vz = s.tz * 65;
  slickBrake.speed = wetBrake.speed = 65;

  for (let i = 0; i < 40; i++) {
    stepCarPhysics(
      slickBrake,
      { throttle: 0, brake: 1, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      puddleT,
      storm,
    );
    stepCarPhysics(
      wetBrake,
      { throttle: 0, brake: 1, steer: 0, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      puddleT,
      storm,
    );
  }
  assert.ok(
    wetBrake.speed < slickBrake.speed - 8,
    `expected FULL WET to brake much harder in STORM (${wetBrake.speed.toFixed(1)} vs slick ${slickBrake.speed.toFixed(1)})`,
  );
});


