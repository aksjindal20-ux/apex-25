import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCareerRaceResult,
  CAREER_CALENDAR,
  createNewCareerState,
  getPointsForPosition,
  purchaseCareerUpgrade,
} from './career';
import { ALL_2026_DRIVERS } from './teams';
import type { RaceClassificationEntry } from './types';

test('career initialization builds full 22-driver WDC and 11-team WCC grids', () => {
  const career = createNewCareerState('MCLAREN', 0, 'L. NORRIS');
  assert.equal(career.driverStandings.length, 22);
  assert.equal(career.constructorStandings.length, 11);
  assert.equal(CAREER_CALENDAR.length, 12);
  const playerRow = career.driverStandings.find((d) => d.isPlayer);
  assert.ok(playerRow, 'expected player entry in driverStandings');
  assert.equal(playerRow.teamId, 'MCLAREN');
  assert.equal(playerRow.driverId, 'player');
});

test('career R&D upgrade purchasing deducts credits and respects max level 5 cap', () => {
  let state = createNewCareerState('FERRARI', 1);
  state = { ...state, credits: 2500 };

  for (let i = 0; i < 5; i++) {
    const res = purchaseCareerUpgrade(state, 'powerUnit');
    assert.equal(res.purchased, true);
    state = res.state;
  }
  assert.equal(state.upgrades.powerUnit, 5);
  assert.ok(state.credits < 2500);

  // Attempting to buy level 6 should fail cleanly
  const blocked = purchaseCareerUpgrade(state, 'powerUnit');
  assert.equal(blocked.purchased, false);
  assert.equal(blocked.state.upgrades.powerUnit, 5);
});

test('career race result awards F1 points to top 10, credits to player, and advances round', () => {
  const career = createNewCareerState('FERRARI', 1);
  const classification: RaceClassificationEntry[] = ALL_2026_DRIVERS.map((drv, idx) => {
    const isPlayer = drv.teamId === 'FERRARI' && drv.slotIndex === 1;
    // Put player P1, everyone else ordered
    const pos = isPlayer ? 1 : idx < 3 ? idx + 2 : idx + 1;
    return {
      position: pos,
      id: isPlayer ? 'player' : drv.driverId,
      driverName: drv.driverName,
      shortName: drv.driverCode,
      teamCode: drv.teamShortCode,
      teamName: drv.constructorName,
      teamColor: drv.primaryColor,
      carNumber: drv.carNumber,
      helmetColor: drv.helmetColor,
      compound: 'SOFT' as const,
      gapSeconds: pos === 1 ? 0 : pos * 1.2,
      isPlayer,
      points: getPointsForPosition(pos, false),
    };
  }).sort((a, b) => a.position - b.position);

  // Ensure strictly unique positions 1..22
  classification.forEach((row, i) => {
    row.position = i + 1;
  });

  const { nextState, pointsEarned, creditsEarned } = applyCareerRaceResult(
    career,
    'MELBOURNE',
    classification,
    true,
  );

  assert.equal(pointsEarned, 26); // 25 for P1 + 1 Fastest Lap
  assert.ok(creditsEarned > 200);
  assert.equal(nextState.currentRound, 1);
  assert.equal(nextState.history.length, 1);
  assert.equal(nextState.driverStandings[0].isPlayer, true);
  assert.equal(nextState.driverStandings[0].points, 26);
  const ferrari = nextState.constructorStandings.find((c) => c.teamId === 'FERRARI');
  assert.ok(ferrari && ferrari.points >= 26);
});
