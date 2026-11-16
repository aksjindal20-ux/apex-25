import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTrackEvolutionState,
  depositTrackRubber,
  sampleTrackEvolutionGrip,
  stepTrackEvolution,
} from './evolution';
import { RaceTrack } from './track';

test('track evolution accumulates tyre rubber and boosts dry grip on driven racing line', () => {
  const track = new RaceTrack('MONZA');
  const evo = createTrackEvolutionState(track.samples);

  const initialSample = sampleTrackEvolutionGrip(evo, 0.25, 0, 0);
  const initialProgress = evo.sessionProgress;

  // Simulate multiple cars lapping through t = 0.25 on the centerline (offset = 0)
  for (let i = 0; i < 90; i++) {
    depositTrackRubber(evo, 0.25, 0, 72, 2.2, 'SOFT', 0, 0.05);
  }
  stepTrackEvolution(evo, 0, 0, 0.12);

  const evolvedOnLine = sampleTrackEvolutionGrip(evo, 0.25, 0, 0);
  const offLine = sampleTrackEvolutionGrip(evo, 0.25, 7.8, 0);

  assert.ok(
    evolvedOnLine.rubberLevel > initialSample.rubberLevel + 0.35,
    `expected strong rubber buildup on driven line (${evolvedOnLine.rubberLevel} > ${initialSample.rubberLevel})`,
  );
  assert.ok(
    evolvedOnLine.gripBonusMultiplier > initialSample.gripBonusMultiplier + 0.03,
    `expected grip gain on evolved racing line (${evolvedOnLine.gripBonusMultiplier})`,
  );
  assert.ok(
    evolvedOnLine.gripBonusMultiplier > offLine.gripBonusMultiplier,
    'expected driven groove to have more dry grip than offline marbles',
  );
  assert.ok(evo.sessionProgress > initialProgress, 'expected overall session evolution progress to rise');
});

import { createInitialCarState, stepCarPhysics } from './physics';

test('heavy rain washes track evolution down and removes dry rubber grip advantage', () => {
  const track = new RaceTrack('SPA');
  const evo = createTrackEvolutionState(track.samples);

  for (let i = 0; i < 80; i++) {
    depositTrackRubber(evo, 0.4, -1.5, 68, 2.0, 'MEDIUM', 0, 0.05);
  }
  stepTrackEvolution(evo, 0, 0, 0.12);
  const dryGrip = sampleTrackEvolutionGrip(evo, 0.4, -1.5, 0);

  // Heavy rain washes down the groove and makes polished rubber less grippy than off-line wet tarmac
  const wetRubberGrip = sampleTrackEvolutionGrip(evo, 0.4, -1.5, 0.9);
  for (let i = 0; i < 40; i++) {
    stepTrackEvolution(evo, 0.95, 0.9, 0.5);
  }
  const washedRubber = sampleTrackEvolutionGrip(evo, 0.4, -1.5, 0.9);

  assert.ok(dryGrip.gripBonusMultiplier > 1.04);
  assert.ok(wetRubberGrip.gripBonusMultiplier < 1.0, `expected wet rubber to lose grip advantage (${wetRubberGrip.gripBonusMultiplier})`);
  assert.ok(washedRubber.rubberLevel < dryGrip.rubberLevel, 'expected heavy rain to wash down deposited rubber');
  assert.ok(washedRubber.marbleLevel <= 0.05, 'expected heavy rain to flush loose marbles off the circuit');
});

test('high-load cornering sheds loose marbles off-line reducing off-line grip & stability and inducing realistic sliding', () => {
  const track = new RaceTrack('SILVERSTONE');
  const evo = createTrackEvolutionState(track.samples);

  const testT = 0.22;
  // Heavy F1 traffic runs on the inside/left optimal groove (-2.0m) while cornering hard
  for (let i = 0; i < 140; i++) {
    depositTrackRubber(evo, testT, -2.0, 74, 3.6, 'SOFT', 0, 0.05);
  }
  stepTrackEvolution(evo, 0, 0, 0.12);

  const onGroove = sampleTrackEvolutionGrip(evo, testT, -2.0, 0);
  const offLineOuter = sampleTrackEvolutionGrip(evo, testT, 6.2, 0);

  assert.equal(onGroove.surfaceZone, 'GROOVE');
  assert.equal(offLineOuter.surfaceZone, 'MARBLES');
  assert.ok(offLineOuter.marbleLevel > 0.2, `expected loose marbles outside groove (got ${offLineOuter.marbleLevel})`);
  assert.ok(offLineOuter.gripBonusMultiplier < 0.97, `expected reduced off-line grip (${offLineOuter.gripBonusMultiplier})`);
  assert.ok(offLineOuter.stabilityMultiplier < 0.94, `expected reduced off-line lateral stability (${offLineOuter.stabilityMultiplier})`);

  // Compare steady high-speed turn-in on groove vs on outer marbles at identical speed & steer input
  const s = track.getSampleAtT(testT);
  const heading = Math.atan2(s.tx, s.tz);

  const grooveCar = createInitialCarState(s.x - s.nx * 2.0, s.y, s.z - s.nz * 2.0, heading, 'MEDIUM');
  grooveCar.vx = s.tx * 58;
  grooveCar.vz = s.tz * 58;
  grooveCar.speed = 58;

  const marbleCar = createInitialCarState(s.x + s.nx * 6.2, s.y, s.z + s.nz * 6.2, heading, 'MEDIUM');
  marbleCar.vx = s.tx * 58;
  marbleCar.vz = s.tz * 58;
  marbleCar.speed = 58;

  // Keep marbleCar's lateral lane sample aligned with marbles while applying cornering steering
  let maxGrooveSlip = 0;
  let maxMarbleSlip = 0;
  for (let i = 0; i < 20; i++) {
    stepCarPhysics(
      grooveCar,
      { throttle: 0.7, brake: 0, steer: 0.85, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      testT,
      undefined,
      evo,
    );
    stepCarPhysics(
      marbleCar,
      { throttle: 0.7, brake: 0, steer: 0.85, ers: false, drsToggleJustPressed: false, pitActionJustPressed: false },
      track,
      1 / 60,
      undefined,
      testT,
      undefined,
      evo,
    );
    maxGrooveSlip = Math.max(maxGrooveSlip, Math.abs(grooveCar.slipAngleDeg));
    maxMarbleSlip = Math.max(maxMarbleSlip, Math.abs(marbleCar.slipAngleDeg));
  }

  assert.ok(
    maxMarbleSlip > maxGrooveSlip,
    `expected off-line marbles to generate larger slip/slide (${maxMarbleSlip.toFixed(2)}° vs ${maxGrooveSlip.toFixed(2)}°)`,
  );
});

