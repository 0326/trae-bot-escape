// node --test scripts/test-ride.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { CHARACTERS } from '../web/assets.js';

const bundle = buildSync({
  entryPoints: ['web/game/ride.js'], bundle: true, write: false, format: 'esm',
});
const { Ride } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

for (const char of CHARACTERS) {
  for (const overtime of [false, true]) {
    test(char.id + (overtime ? ' overtime 3000m' : ' classic 1000m'), () => {
      let seed = 742, ends = 0;
      const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32);
      const run = new Ride(name => { if (name === 'end') ends++; }, random, { char, overtime });
      const goal = overtime ? 3000 : 1000;
      // 仅测试赛道生命周期，固定补给、防撞并自动过弯。
      run.tokens = 5000;
      for (let n = 0; n < 90000 && run.progressMeters < goal; n++) {
        run.guard = 1;
        run.gap = 9;
        if (run.prompt) run.act(run.corner.dir < 0 ? 'left' : 'right');
        run.tick(1 / 90);
        assert.ok(run.items.length < 250 && run.turns.length < 10);
        assert.ok(Number.isFinite(run.speed) && Number.isFinite(run.meters));
        assert.equal(run.awaiting, 0);
      }
      assert.ok(run.progressMeters >= goal);
      assert.equal(run.victory, !overtime);
      assert.equal(run.finishAnnounced, !overtime);
      assert.equal(ends, overtime ? 0 : 1);
    });
  }
}

function missTurn(dir, revives = 0, shield = false, lane = 0) {
  const events = [];
  const run = new Ride(name => events.push(name), () => 0.42);
  run.revives = revives;
  run.shield = shield;
  run.x = run.lane = lane;
  run.corner.dir = dir;
  run.meters = run.corner.z;
  run.corner.grace = 0.2;
  run.tick(0.01);
  return { run, events };
}

for (const dir of [-1, 1]) {
  for (const lane of [-1, 0, 1]) test('forward fall, direction ' + dir + ', lane ' + lane, () => {
    const { run, events } = missTurn(dir, 0, false, lane);
    const { progressMeters, tokens } = run;
    assert.equal(run.turnFall.railSide, -dir);
    const angle = run.turnFall.railDistance / Ride.radius;
    const radius = Ride.radius + Ride.railLane * Ride.laneWidth;
    assert.ok(Math.abs(dir * (Ride.radius - radius * Math.cos(angle)) - run.x * Ride.laneWidth) < 1e-8);
    assert.ok(run.turnFall.depth > 0);
    run.act(dir < 0 ? 'left' : 'right');
    for (let i = 0; i < 120; i++) run.tick(0.01);
    assert.equal(run.reason, 'turn');
    assert.equal(run.progressMeters, progressMeters);
    assert.equal(run.tokens, tokens);
    assert.deepEqual(events.filter(e => ['rail-impact', 'end'].includes(e)), ['rail-impact', 'end']);
  });
}

test('shield absorbs missed turn without falling', () => {
  const { run } = missTurn(1, 0, true);
  assert.equal(run.turnFall, null);
  assert.equal(run.shield, false);
  assert.equal(run.corner.taken, true);
});

test('revival after falling clears the failed corner without charging the new shield', () => {
  const { run, events } = missTurn(-1, 1);
  for (let i = 0; i < 120; i++) run.tick(0.01);
  assert.equal(run.awaiting, 'turn');
  assert.ok(events.indexOf('rail-impact') < events.indexOf('revive-ask'));
  run.revive();
  run.tick(0.01);
  assert.equal(run.turnFall, null);
  assert.equal(run.corner.started, true);
  assert.equal(run.shield, true);
  assert.equal(run.caught, 0);
});

test('declining revival does not replay the fall', () => {
  const { run, events } = missTurn(1, 1);
  for (let i = 0; i < 120; i++) run.tick(0.01);
  run.decline();
  run.tick(0.01);
  assert.equal(run.stop, true);
  assert.equal(events.filter(e => e === 'rail-impact').length, 1);
});
