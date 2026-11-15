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
});
