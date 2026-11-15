import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialFlagState,
  getSectorForSplineT,
  MarshalRaceEvents,
  stepFlagState,
  triggerSectorFlag,
} from './flags';

test('sector mapping splits closed track spline cleanly into Sectors 1, 2, 3', () => {
  assert.equal(getSectorForSplineT(0.02), 1);
  assert.equal(getSectorForSplineT(0.34), 1);
  assert.equal(getSectorForSplineT(0.35), 2);
  assert.equal(getSectorForSplineT(0.67), 2);
  assert.equal(getSectorForSplineT(0.68), 3);
  assert.equal(getSectorForSplineT(0.99), 3);
});

test('collisions and off-track incidents trigger sector yellow and double-yellow flags that decay to green', () => {
  const flags: MarshalRaceEvents = createInitialFlagState();
  assert.equal(flags.activeBanner, null);

  stepFlagState(flags, 0.1, {
    playerT: 0.45, // Sector 2
    playerOnFinalLap: false,
    raceFinished: false,
    playerOffTrackOrSpin: false,
    playerCollisionImpact: 14, // Heavy barrier collision
    nearbyBlueFlag: false,
  });

  const banner = (flags as MarshalRaceEvents).activeBanner;
  assert.equal(flags.sectorFlags[1].status, 'DOUBLE_YELLOW');
  assert.equal(banner?.status, 'DOUBLE_YELLOW');
  assert.equal(banner?.sector, 2);

  // Decay over 6 seconds back to GREEN
  for (let i = 0; i < 60; i++) {
    stepFlagState(flags, 0.1, {
      playerT: 0.45,
      playerOnFinalLap: false,
      raceFinished: false,
      playerOffTrackOrSpin: false,
      playerCollisionImpact: 0,
      nearbyBlueFlag: false,
    });
  }

  assert.equal(flags.sectorFlags[1].status, 'GREEN');
  assert.equal(flags.activeBanner, null);
});

test('higher-priority flags override lower flags and checkered flag activates at race finish', () => {
  const flags = createInitialFlagState();
  triggerSectorFlag(flags, 1, 'BLUE', 2.0, 'BLUE');
  assert.equal(flags.sectorFlags[0].status, 'BLUE');

  triggerSectorFlag(flags, 1, 'YELLOW', 3.0, 'ACCIDENT');
  assert.equal(flags.sectorFlags[0].status, 'YELLOW');

  // Grid launch on final lap before clearing S1/S2 must NOT flash CHECKERED banner
  const flags1Lap = createInitialFlagState();
  stepFlagState(flags1Lap, 0.05, {
    playerT: 0.94,
    playerOnFinalLap: true,
    playerCompletedSectors: false,
    raceFinished: false,
    playerOffTrackOrSpin: false,
    playerCollisionImpact: 0,
    nearbyBlueFlag: false,
  });
  assert.equal(flags1Lap.activeBanner, null);

  stepFlagState(flags, 0.05, {
    playerT: 0.94,
    playerOnFinalLap: true,
    playerCompletedSectors: true,
    raceFinished: false,
    playerOffTrackOrSpin: false,
    playerCollisionImpact: 0,
    nearbyBlueFlag: false,
  });
  assert.equal(flags.activeBanner?.status, 'CHECKERED');
});
