import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACK_INSTANCES, TRACK_HALF_WIDTH, TRACK_LIST } from './track';
import type { TrackId } from './types';

const ALL_TRACKS: TrackId[] = TRACK_LIST.map((t) => t.id);

test('all 12 Grand Prix circuits form smooth closed loops with valid normals and start line at t=0', () => {
  assert.equal(ALL_TRACKS.length, 12, 'expected all 12 real F1 circuits');
  for (const id of ALL_TRACKS) {
    const track = TRACK_INSTANCES[id];
    assert.ok(track.totalLength > 3000, `${id}: expected >3000m realistic F1 circuit, got ${track.totalLength}`);

    const s0 = track.getSampleAtT(0);
    assert.ok(Math.hypot(s0.x, s0.z) < 5, `${id}: expected t=0 near (0,0,0) start/finish line`);
    const normLen = Math.hypot(s0.nx, s0.nz);
    assert.ok(Math.abs(normLen - 1) < 1e-4, `${id}: expected unit horizontal normal`);
  }
});

test('Spa-Francorchamps includes authentic Eau Rouge–Raidillon elevation climb', () => {
  const spa = TRACK_INSTANCES.SPA;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of spa.samples) {
    if (s.y < minY) minY = s.y;
    if (s.y > maxY) maxY = s.y;
  }
  assert.ok(maxY - minY > 12, `expected >12m elevation delta at Spa, got ${(maxY - minY).toFixed(2)}m`);
});

test('Suzuka features a true figure-eight overpass crossover preserving local spline lock', () => {
  const suzuka = TRACK_INSTANCES.SUZUKA;
  const ov = suzuka.def.overpassCrossover;
  assert.ok(ov, 'expected Suzuka overpassCrossover metadata');

  const upperSamples = suzuka.samples.filter((s) => Math.hypot(s.x - ov.x, s.z - ov.z) < 24 && s.y > 5);
  const lowerSamples = suzuka.samples.filter((s) => Math.hypot(s.x - ov.x, s.z - ov.z) < 24 && s.y < 1.5);
  assert.ok(upperSamples.length > 0 && lowerSamples.length > 0, 'expected both overpass and underpass samples');

  const upperProj = suzuka.projectOntoTrack(ov.x, ov.z, upperSamples[0].t);
  const lowerProj = suzuka.projectOntoTrack(ov.x, ov.z, lowerSamples[0].t);
  assert.ok(upperProj.groundY > 5, `expected upper deck elevation >5m, got ${upperProj.groundY}`);
  assert.ok(lowerProj.groundY < 1.5, `expected lower deck elevation <1.5m, got ${lowerProj.groundY}`);
});

test('surface detection accurately distinguishes asphalt, kerb, offtrack, and pitlane across all 12 circuits', () => {
  for (const id of ALL_TRACKS) {
    const track = TRACK_INSTANCES[id];
    const s = track.getSampleAtT(0.25);

    const onCenter = track.projectOntoTrack(s.x, s.z, 0.25);
    assert.equal(onCenter.surface, 'ASPHALT', `${id}: expected center ASPHALT`);

    const onKerb = track.projectOntoTrack(
      s.x + s.nx * (TRACK_HALF_WIDTH + 0.5),
      s.z + s.nz * (TRACK_HALF_WIDTH + 0.5),
      0.25,
    );
    assert.equal(onKerb.surface, 'KERB', `${id}: expected kerb`);

    const offTrack = track.projectOntoTrack(
      s.x + s.nx * (TRACK_HALF_WIDTH + 3.0),
      s.z + s.nz * (TRACK_HALF_WIDTH + 3.0),
      0.25,
    );
    assert.equal(offTrack.surface, 'OFFTRACK', `${id}: expected offtrack`);

    const inPit = track.projectOntoTrack(track.pitBoxPos.x, track.pitBoxPos.z);
    assert.equal(inPit.inPitLane, true, `${id}: expected pitBox inside pitlane`);
    assert.equal(inPit.inPitBox, true, `${id}: expected pitBox active`);
    assert.equal(inPit.surface, 'PITLANE', `${id}: expected PITLANE surface`);
  }
});

test('all 22 start grid slots are positioned cleanly behind the start/finish line on asphalt', () => {
  for (const id of ALL_TRACKS) {
    const track = TRACK_INSTANCES[id];
    for (let i = 0; i < 22; i++) {
      const slot = track.getStartGridTransform(i);
      const proj = track.projectOntoTrack(slot.x, slot.z);
      assert.ok(
        Math.abs(proj.lateralOffset) < TRACK_HALF_WIDTH - 1.0,
        `${id}: grid slot ${i} too close to track edge (lat=${proj.lateralOffset.toFixed(2)})`,
      );
      if (i === 0) {
        assert.ok(slot.z < 0, `${id}: expected pole slot behind z=0, got z=${slot.z}`);
      }
    }
  }
});

test('DRS zones are defined and active in designated zones on each circuit', () => {
  for (const id of ALL_TRACKS) {
    const track = TRACK_INSTANCES[id];
    const minDrsZones = id === 'MONACO' ? 1 : 2;
    assert.ok(track.drsZones.length >= minDrsZones, `${id}: expected >=${minDrsZones} DRS zones`);
    const zone = track.drsZones[0];
    const midT =
      zone.startT > zone.endT
        ? ((zone.startT + zone.endT + 1) * 0.5) % 1
        : (zone.startT + zone.endT) * 0.5;
    assert.equal(track.isInDrsZone(midT), true, `${id}: expected DRS active at midT=${midT}`);
    // Ensure a midpoint well outside any zone locks DRS
    let outsideFound = false;
    for (let k = 0; k < 50; k++) {
      if (!track.isInDrsZone(k / 50)) {
        outsideFound = true;
        break;
      }
    }
    assert.equal(outsideFound, true, `${id}: expected sections outside DRS zones where DRS is locked`);
  }
});

test('all 12 circuits maintain clean centripetal corner radii (>=10.5m) and left-side non-crossing pit lanes', () => {
  for (const id of ALL_TRACKS) {
    const track = TRACK_INSTANCES[id];
    let minRadius = Infinity;
    for (const s of track.samples) {
      if (Math.abs(s.curvature) > 1e-5) {
        const r = 1 / Math.abs(s.curvature);
        if (r < minRadius) minRadius = r;
      }
    }
    assert.ok(minRadius >= 10.5, `${id}: expected clean corner radius >= 10.5m without cusps, got ${minRadius.toFixed(2)}m`);

    // Every pit sample must remain on the LEFT (-nx, negative lateralOffset) side of the track
    for (const ps of track.pitSamples) {
      const proj = track.projectOntoTrack(ps.x, ps.z);
      assert.ok(
        proj.lateralOffset <= 0.5,
        `${id}: pit sample at t=${ps.t.toFixed(2)} crossed right side (lat=${proj.lateralOffset.toFixed(2)}m)`,
      );
    }
  }
});

