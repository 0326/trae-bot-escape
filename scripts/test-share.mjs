// Run with node --test scripts/test-share.mjs. No external service is contacted.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSync } from 'esbuild';

const bundle = buildSync({
  entryPoints: ['server/shares.ts'], bundle: true, write: false, format: 'esm', platform: 'node',
});
const shares = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));

const DAY = new Date().toISOString();

/** 极简 PostgREST 替身：只实现 shares 相关代码真正用到的查询形态 */
function mockDatabase() {
  const db = { runs: [], shares: [], best: [], overtime: [] };
  const eq = (value) => String(value || '').replace(/^(eq|gte|lt)\./, '');
  const match = (row, query) => {
    for (const key of ['user_id', 'kind', 'run_id', 'share_id']) {
      const wanted = query.get(key);
      if (wanted && eq(wanted) !== String(row[key])) return false;
    }
    const since = query.get('created_at');
    if (since) return new Date(row.created_at).getTime() >= new Date(eq(since)).getTime();
    return true;
  };
  const pick = (query) => db.shares.filter((row) => match(row, query));
  globalThis.fetch = async (url, init = {}) => {
    const target = new URL(url);
    const query = target.searchParams;
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    if (target.pathname === '/rest/v1/runs') {
      const runId = eq(query.get('run_id'));
      if (method === 'PATCH') {
        Object.assign(db.runs.find((row) => row.run_id === runId) || {}, body);
        return new Response(null, { status: 204 });
      }
      return Response.json(db.runs.filter((row) => row.run_id === runId));
    }
    if (target.pathname === '/rest/v1/shares') {
      if (method === 'HEAD') {
        return new Response(null, { headers: { 'content-range': `0-0/${pick(query).length}` } });
      }
      if (method === 'POST') {
        db.shares.push({ ...body, created_at: body.created_at || DAY });
        return new Response(null, { status: 201 });
      }
      if (method === 'PATCH') {
        const id = eq(query.get('share_id'));
        Object.assign(db.shares.find((row) => row.share_id === id) || {}, body);
        return new Response(null, { status: 204 });
      }
      return Response.json(pick(query));
    }
    if (target.pathname === '/rest/v1/best_scores' || target.pathname === '/rest/v1/overtime_scores') {
      const table = target.pathname.endsWith('overtime_scores') ? db.overtime : db.best;
      if (method === 'HEAD') return new Response(null, { headers: { 'content-range': '0-0/1' } });
      return Response.json(table);
    }
    throw new Error('unexpected path ' + target.pathname);
  };
  return db;
}

function setup(t, nickname = '摸鱼大师') {
  const original = process.env.TRAE_MANAGED_DATABASES;
  t.after(() => {
    if (original === undefined) delete process.env.TRAE_MANAGED_DATABASES;
    else process.env.TRAE_MANAGED_DATABASES = original;
  });
  process.env.TRAE_MANAGED_DATABASES = JSON.stringify({ version: 1, databases: [
    { alias: 'primary', url: 'https://test.invalid', anon_key: 'test', token: 'test' },
  ] });
  const db = mockDatabase();
  db.runs.push({
    run_id: 'run-aaaaaaaa-1111', user_id: 'u1', started_at: DAY, used: true, overtime: false,
    distance: 1000, tokens: 438, perfects: 12, stages: 9, elapsed: 62, character: 'trae',
    finished_at: DAY,
  });
  db.runs.push({
    run_id: 'run-bbbbbbbb-2222', user_id: 'u1', started_at: DAY, used: true, overtime: true,
    distance: 847, tokens: 25, perfects: 4, stages: 8, elapsed: 300, character: 'deepseek',
    finished_at: DAY,
  });
  db.best.push({ user_id: 'u1', nickname, avatar: null, distance: 1000, perfects: 0, tokens: 438, updated_at: DAY });
  db.overtime.push({ user_id: 'u1', nickname, avatar: null, distance: 847, perfects: 4, tokens: 25, updated_at: DAY });
  return db;
}

test('分享文案按模式给出可信数字与营销钩子', () => {
  const snapshot = {
    kind: 'run', mode: 'classic', nickname: '摸鱼大师', character: 'trae', characterName: 'TRAE宝免费版',
    distance: 1000, cleared: true, tokens: 438, perfects: 12, elapsed: 62, rank: 2, createdAt: DAY,
  };
  const texts = shares.buildShareTexts(snapshot, 'https://x/share/1');
  assert.equal(texts.length, 3);
  assert.match(texts[0], /1000 米最后一公里/);
  assert.match(texts[0], /1 分 2 秒/);
  assert.match(texts[0], /第 2 名/);
  assert.match(texts[1], /还剩 438 T币/);
  assert.match(texts[2], /来抢我名次|敢不敢来抢我名次/);
  const failed = shares.buildShareTexts(
    { ...snapshot, cleared: false, distance: 738, elapsed: 40 }, 'https://x/share/2',
  );
  assert.match(failed[0], /还差 262 米/);
});

test('单局分享只认已结算成绩，同一局重复分享复用同一链接', async (t) => {
  const db = setup(t);
  const first = await shares.createShare({ uid: 'u1' }, { kind: 'run', runId: 'run-aaaaaaaa-1111' });
  assert.equal(first.ok, true);
  assert.match(first.url, /^https:\/\/traebot\.traesite\.cn\/share\/[0-9a-f-]{36}$/);
  assert.equal(first.snapshot.distance, 1000);
  assert.equal(first.snapshot.rank, 2);
  assert.equal(db.shares.length, 1);
  const again = await shares.createShare({ uid: 'u1' }, { kind: 'run', runId: 'run-aaaaaaaa-1111' });
  assert.equal(again.shareId, first.shareId);
  assert.equal(db.shares.length, 1);
  const missing = await shares.createShare({ uid: 'u2' }, { kind: 'run', runId: 'run-aaaaaaaa-1111' });
  assert.deepEqual(missing, { ok: false, reason: 'run_not_found' });
});

test('大厅名片链接固定，重新分享就地更新快照', async (t) => {
  const db = setup(t, '夜班冠军');
  const first = await shares.createShare({ uid: 'u1' }, { kind: 'lobby' });
  assert.equal(first.ok, true);
  assert.equal(first.snapshot.overtimeBest, 847);
  assert.equal(db.shares.length, 1);
  db.best[0] = { ...db.best[0], distance: 1000, tokens: 520 };
  const second = await shares.createShare({ uid: 'u1' }, { kind: 'lobby' });
  assert.equal(second.shareId, first.shareId);
  assert.equal(db.shares.length, 1);
  assert.equal(db.shares[0].snapshot.tokens, 520);
});

test('公开分享页只暴露公开战绩且转义昵称', async (t) => {
  setup(t, '<img src=x onerror=alert(1)>');
  const share = await shares.createShare({ uid: 'u1' }, { kind: 'run', runId: 'run-bbbbbbbb-2222' });
  const html = await shares.sharePage(share.shareId);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('onerror=alert(1)>'));
  assert.ok(html.includes('加班卷王榜'));
  assert.ok(html.includes('og:title'));
  assert.ok(!html.includes('u1'));
  assert.equal(await shares.sharePage('not-a-real-share'), null);
  assert.equal(await shares.sharePage('../../etc/passwd'), null);
});

test('分享频率超限时拒绝继续生成', async (t) => {
  const db = setup(t);
  for (let i = 0; i < 20; i += 1) {
    db.shares.push({
      share_id: 'seed-' + i, user_id: 'u1', kind: 'run', run_id: 'seed-' + i,
      snapshot: {}, created_at: new Date().toISOString(),
    });
  }
  const result = await shares.createShare({ uid: 'u1' }, { kind: 'run', runId: 'run-aaaaaaaa-1111' });
  assert.deepEqual(result, { ok: false, reason: 'rate_limited' });
});
