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
