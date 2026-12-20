import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const { outputFiles } = buildSync({
  stdin: {
    contents: "export { checkRun } from './server/anticheat.ts'; export * from './shared/config.ts';",
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, format: 'esm', platform: 'node',
});
const { checkRun, CHARACTER_STATS, maxTokensForDistance } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);
const result = { runId: 'classic-1000', distance: 1000, tokens: 1384, stages: 9, perfects: 110, elapsed: 302 };
const meta = { character: 'deepseek', revived: false };

test('迪普西克 1000 米，110 次完美，剩余 1384 T 币可结算', () => {
  assert.deepEqual(checkRun(result, 306, meta), { ok: true });
  assert.deepEqual(checkRun(result, 620, meta), { ok: true });
  assert.equal(checkRun({ ...result, tokens: 9999 }, 306, meta).reason, 'tokens_impossible');
  assert.equal(checkRun({ ...result, perfects: 9999 }, 306, meta).reason, 'perfects_impossible');
});

test('角色连击和消耗倍率影响上限，复活仅计一次补给', () => {
  const cap = (id, revived = false) => maxTokensForDistance(1000, {
    ...CHARACTER_STATS[id], perfects: 110, revived,
  });
  assert.ok(cap('deepseek') > cap('trae'));
  assert.ok(cap('doubao') > cap('trae'));
  assert.equal(cap('beta', true) - cap('beta'), 50);
});

test('各阶段、短局和无限加班均有明确上界', () => {
  for (const [character, stats] of Object.entries(CHARACTER_STATS)) {
    for (const distance of [10, 99, 100, 299, 700, 950, 1000, 3000]) {
      const overtime = distance > 1000;
      const limit = maxTokensForDistance(distance, { ...stats, perfects: 0, revived: false });
      const entry = { runId: 'limit-test', distance, tokens: limit, elapsed: 650 };
      const audit = { character, overtime, revived: false };
      assert.deepEqual(checkRun(entry, 650, audit), { ok: true });
      assert.equal(checkRun({ ...entry, tokens: limit + 1 }, 650, audit).reason, 'tokens_impossible');
    }
  }
});
