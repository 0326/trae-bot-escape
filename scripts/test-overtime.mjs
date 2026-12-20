// Run with node --test scripts/test-overtime.mjs. No external service is contacted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';
import { shift, shiftClock } from '../web/game/overtime.js';

const bundle = buildSync({
  entryPoints: ['server/scores.ts'], bundle: true, write: false, format: 'esm', platform: 'node',
});
const scores = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

test('virtual clock continues through midnight and the last title', () => {
  assert.equal(shiftClock(100), '01:00:00');
  assert.equal(shiftClock(2475), '24:45:00');
  assert.equal(shift(1199).next, 12);
  assert.equal(shift(1200).title, '夜班战神');
  assert.equal(shift(100000).title, '传说级牛马');
});

test('ticket determines mode, limits and leaderboard tie breaks', async t => {
  const original = process.env.TRAE_MANAGED_DATABASES;
  t.after(() => {
    if (original === undefined) delete process.env.TRAE_MANAGED_DATABASES;
    else process.env.TRAE_MANAGED_DATABASES = original;
  });
  process.env.TRAE_MANAGED_DATABASES = JSON.stringify({version: 1, databases: [
    {alias: 'primary', url: 'https://test.invalid', anon_key: 'test', token: 'test'},
  ]});
  const tickets = new Map();
  let best;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const query = url.searchParams;
    if (url.pathname.endsWith('/runs')) {
      if (init.method === 'POST') {
        const ticket = JSON.parse(init.body);
        tickets.set(ticket.run_id, {...ticket, started_at: new Date(Date.now() - 1000000), used: false});
        return new Response();
      }
      const row = tickets.get(query.get('run_id').slice(3));
      if (init.method === 'PATCH') row.used = true;
      return Response.json([row]);
    }
    assert.equal(url.pathname, '/rest/v1/overtime_scores');
    if (init.method === 'HEAD') {
      assert.match(query.get('or'), /perfects.gt./);
      return new Response(null, {headers: {'content-range': '0-1/2'}});
    }
    if (init.method === 'POST') best = JSON.parse(init.body);
    if (query.has('order')) assert.equal(query.get('order'), 'distance.desc,perfects.desc,tokens.desc,updated_at.asc');
    return Response.json(best ? [best] : []);
  });
  const user = {uid: 'runner'};
  const play = async (night, perfects, tokens, elapsed = 1000) => {
    const runId = await scores.openRun(user.uid, night);
    return scores.submitRun(user, {runId, distance: 1500, elapsed, perfects, tokens});
  };
  assert.equal((await play(false, 3, 20)).accepted, false);
  assert.equal((await play(true, 3, 20, 4)).reason, 'speed_impossible');
  assert.equal((await play(true, 3, 20)).rank, 3);
  await play(true, 4, 10);
  await play(true, 3, 99);
  assert.equal(best.tokens, 10);
  await play(true, 4, 22);
  const [row] = await scores.listLeaderboard(100, user.uid, true);
  assert.equal(row.tokens, 22);
  assert.equal(row.me, true);
  assert.equal((await scores.myStanding(user.uid, true)).rank, 3);
});
