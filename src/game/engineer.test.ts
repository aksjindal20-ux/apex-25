import test from 'node:test';
import assert from 'node:assert/strict';
import { F1RaceEngineer } from './engineer';

test('Race Engineer fires context-aware cues on DRS entry, rain shift, and yellow flags without spamming', () => {
  const eng = new F1RaceEngineer();
  eng.setMuted(true);

  const base = {
    simTime: 5,
    lap: 1,
    totalLaps: 3,
    drsAvailable: false,
    drsOpen: false,
    avgTyreCondition: 96,
    pitRequested: false,
    inPitLane: false,
    weatherCondition: 'DRY' as const,
    trackWetness: 0,
    currentCompound: 'SOFT',
    aheadCarName: null,
    aheadGapSec: null,
    behindCarName: null,
    behindGapSec: null,
    activeFlagStatus: null,
  };

  // Start message
  const startMsg = eng.stepTelemetry(base);
  assert.ok(startMsg && startMsg.message.includes('Lights out'));

  // Entering DRS zone triggers edge-triggered DRS cue
  const drsMsg = eng.stepTelemetry({ ...base, simTime: 6, drsAvailable: true });
  assert.ok(drsMsg && drsMsg.category === 'DRS');

  // Holding DRS available does not re-spam immediately
  const repeatDrs = eng.stepTelemetry({ ...base, simTime: 6.2, drsAvailable: true });
  assert.equal(repeatDrs, null);

  // Sudden heavy storm on slicks triggers Full Wet pit alert
  const stormMsg = eng.stepTelemetry({
    ...base,
    simTime: 10,
    drsAvailable: true,
    weatherCondition: 'STORM',
    trackWetness: 0.85,
  });
  assert.ok(stormMsg && stormMsg.category === 'WEATHER' && stormMsg.message.includes('Wets'));

  // Double yellow flag triggers urgent FLAG alert
  const flagMsg = eng.stepTelemetry({
    ...base,
    simTime: 12,
    weatherCondition: 'STORM',
    activeFlagStatus: 'DOUBLE_YELLOW',
  });
  assert.ok(flagMsg && flagMsg.category === 'FLAG');

  // Active transmission is readable via getActiveTransmission()
  const active = eng.getActiveTransmission();
  assert.ok(active && active.category === 'FLAG');

  // Switching off team radio clears and suppresses all transmissions
  eng.setEnabled(false);
  assert.equal(eng.getActiveTransmission(), null);
  assert.equal(eng.speak('Manual override message', 'INFO', true), null);
  assert.equal(eng.stepTelemetry({ ...base, simTime: 14, lap: 3 }), null);
});

