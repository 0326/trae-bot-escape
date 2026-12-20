import type { LeaderboardSelf, ScoreEntry, SubmitScoreInput } from '../shared/schema.js';
import { checkRun, RUN_QUOTA, type RunAuditMeta } from './anticheat.js';

type DatabaseBinding = {
  alias: string;
  url: string;
  anon_key: string;
  token: string;
};

const ENV_NAME = 'TRAE_MANAGED_DATABASES';
const ALIAS = 'primary';

export function getDatabase(environmentName = ENV_NAME, alias = ALIAS): DatabaseBinding {
  const raw = process.env[environmentName];
  if (!raw) throw new Error(`${environmentName} is unavailable`);
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    throw new Error(`${environmentName} is invalid JSON`);
  }
  const parsed = payload as { version?: number; databases?: DatabaseBinding[] };
  if (parsed?.version !== 1 || !Array.isArray(parsed.databases)) {
    throw new Error(`Unsupported ${environmentName} payload`);
  }
  const matches = parsed.databases.filter(item => item?.alias === alias);
  if (matches.length !== 1) throw new Error(`Database alias is unavailable: ${alias}`);
  const database = matches[0];
  for (const field of ['url', 'anon_key', 'token'] as const) {
    if (typeof database[field] !== 'string' || database[field].length === 0) {
      throw new Error(`Database binding is missing ${field}`);
    }
  }
  return database;
}

/** 统一的托管数据库 REST 调用（服务端专用，凭据只来自运行时环境变量） */
export async function dbRequest(path: string, init: RequestInit = {}): Promise<unknown> {
  const database = getDatabase();
  const target = new URL(path, database.url);
  const response = await fetch(target, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      apikey: database.anon_key,
      Authorization: `Bearer ${database.token}`,
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) throw new Error(`Database request failed: ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export async function dbCount(path: string): Promise<number | null> {
  const database = getDatabase();
  const target = new URL(path, database.url);
  const response = await fetch(target, {
    method: 'HEAD',
    headers: {
      Accept: 'application/json',
      apikey: database.anon_key,
      Authorization: `Bearer ${database.token}`,
      Prefer: 'count=exact',
    },
  });
  if (!response.ok) return null;
  const contentRange = response.headers.get('content-range');
  if (!contentRange) return null;
  const match = /\/(\d+)$/.exec(contentRange.trim());
  return match ? Number(match[1]) : null;
}

const request = dbRequest;

function scoreTable(overtime: boolean) {
  return overtime ? 'overtime_scores' : 'best_scores';
}

function sortOrder(overtime: boolean) {
  return overtime ? 'distance.desc,perfects.desc,tokens.desc,updated_at.asc' : 'distance.desc,tokens.desc,updated_at.asc';
}

type RunRow = {
  overtime: boolean;
  run_id: string;
  user_id: string;
  started_at: string;
  used: boolean;
  distance?: number | null;
  tokens?: number | null;
  perfects?: number | null;
  stages?: number | null;
  elapsed?: number | null;
  character?: string | null;
  finished_at?: string | null;
};

/** 已结算的单局成绩，分享按局生成快照时只读这里，不接受客户端上报 */
export type RunStats = {
  runId: string;
  userId: string;
  overtime: boolean;
  distance: number;
  tokens: number;
  perfects: number;
  stages: number;
  elapsed: number;
  character?: string;
  finishedAt?: string;
};

/** 开局：签发一次性会话票据，成绩必须凭票据提交。 */
export async function openRun(userId: string, overtime = false): Promise<string> {
  const runId = globalThis.crypto.randomUUID();
  await request('/rest/v1/runs', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ run_id: runId, user_id: userId, ...(overtime ? { overtime } : {}) }),
  });
  return runId;
}

async function loadRun(runId: string): Promise<RunRow | null> {
  const rows = await request(
    `/rest/v1/runs?select=*&run_id=eq.${encodeURIComponent(runId)}&limit=1`,
  );
  return Array.isArray(rows) && rows[0] ? (rows[0] as RunRow) : null;
}

/** 原子消费票据：仅在 used=false 且归属匹配时置为 true，防止并发重复结算 */
async function consumeRun(runId: string, userId: string): Promise<boolean> {
  const rows = await request(
    `/rest/v1/runs?run_id=eq.${encodeURIComponent(runId)}&user_id=eq.${encodeURIComponent(userId)}&used=eq.false`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ used: true }),
    },
  );
  return Array.isArray(rows) && rows.length === 1;
}

/** 复活等中途操作前校验：票据存在、属于当前账号且尚未结算 */
export async function runAvailable(runId: string, userId: string): Promise<boolean> {
  const run = await loadRun(runId);
  return !!run && run.user_id === userId && !run.used;
}

export async function countRecentRuns(userId: string): Promise<number> {
  const since = new Date(Date.now() - RUN_QUOTA.windowMinutes * 60000).toISOString();
  const rows = await request(
    `/rest/v1/runs?select=run_id&user_id=eq.${encodeURIComponent(userId)}&started_at=gte.${encodeURIComponent(since)}`,
  );
  return Array.isArray(rows) ? rows.length : 0;
}

/** 结算后把本局成绩回填到票据行：分享单局战报时以此为唯一可信来源 */
async function recordRunStats(runId: string, stats: Omit<RunStats, 'runId' | 'userId' | 'overtime'>): Promise<void> {
  await request(`/rest/v1/runs?run_id=eq.${encodeURIComponent(runId)}`, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      distance: Math.round(stats.distance),
      tokens: Math.round(stats.tokens),
      perfects: Math.round(stats.perfects),
      stages: Math.round(stats.stages),
      elapsed: Math.round(stats.elapsed),
      character: stats.character ?? null,
      finished_at: stats.finishedAt ?? new Date().toISOString(),
    }),
  });
}

/** 读取已结算的单局成绩；未结算或不属于该账号时返回 null */
export async function loadRunStats(runId: string, userId: string): Promise<RunStats | null> {
  const run = await loadRun(runId);
  if (!run || run.user_id !== userId || !run.finished_at) return null;
  return {
    runId: run.run_id,
    userId: run.user_id,
    overtime: run.overtime === true,
    distance: run.distance ?? 0,
    tokens: run.tokens ?? 0,
    perfects: run.perfects ?? 0,
    stages: run.stages ?? 0,
    elapsed: run.elapsed ?? 0,
    character: run.character ?? undefined,
    finishedAt: run.finished_at ?? undefined,
  };
}

type BestRow = {
  user_id: string;
  nickname: string | null;
  avatar: string | null;
  distance: number;
  perfects: number;
  tokens: number | null;
  updated_at?: string | null;
};

async function readBest(userId: string, overtime = false): Promise<BestRow | null> {
  const rows = await request(
    `/rest/v1/${scoreTable(overtime)}?select=user_id,nickname,avatar,distance,perfects,tokens,updated_at&user_id=eq.${encodeURIComponent(userId)}&limit=1`,
  );
  return Array.isArray(rows) && rows[0] ? (rows[0] as BestRow) : null;
}

export async function listLeaderboard(limit = 100, userId?: string, overtime = false): Promise<ScoreEntry[]> {
  const query = new URLSearchParams({
    select: 'user_id,nickname,avatar,distance,perfects,tokens,updated_at',
    order: sortOrder(overtime),
    limit: String(limit),
  });
  const rows = await request(`/rest/v1/${scoreTable(overtime)}?${query.toString()}`);
  if (!Array.isArray(rows)) return [];
  return (rows as BestRow[]).map(row => ({
    nickname: row.nickname ?? undefined,
    avatar: row.avatar ?? undefined,
    distance: row.distance,
    perfects: row.perfects ?? 0,
    tokens: row.tokens ?? 0,
    updatedAt: row.updated_at ?? undefined,
    me: userId ? row.user_id === userId : undefined,
  }));
}

/** 当前账号的最好成绩与名次；没有上榜记录时返回 null */
export async function myStanding(userId: string, overtime = false): Promise<LeaderboardSelf | null> {
  const row = await readBest(userId, overtime);
  if (!row) return null;
  return {
    rank: await rankOf(userId, row, overtime),
    distance: row.distance,
    perfects: row.perfects ?? 0,
    tokens: row.tokens ?? 0,
    nickname: row.nickname ?? undefined,
    avatar: row.avatar ?? undefined,
  };
}

async function rankOf(userId: string, row: BestRow, overtime: boolean): Promise<number> {
  if (row) {
    const distance = row.distance;
    const tokens = row.tokens ?? 0;
    const tied = 'distance.eq.' + distance + (overtime ? ',perfects.eq.' + row.perfects : '');
    const clauses = [
      `distance.gt.${distance}`,
      ...(overtime ? [`and(distance.eq.${distance},perfects.gt.${row.perfects})`] : []),
      `and(${tied},tokens.gt.${tokens})`,
    ];
    if (row.updated_at) {
      clauses.push(
        `and(${tied},tokens.eq.${tokens},updated_at.lt.${row.updated_at})`,
      );
    }
    const countQuery = new URLSearchParams({
      select: 'user_id',
      or: `(${clauses.join(',')})`,
    });
    try {
      const ahead = await dbCount(`/rest/v1/${scoreTable(overtime)}?${countQuery.toString()}`);
      if (typeof ahead === 'number' && Number.isFinite(ahead)) {
        return ahead + 1;
      }
    } catch {
      // 回退到顺序扫描
    }
  }
  const query = new URLSearchParams({
    select: 'user_id',
    order: sortOrder(overtime),
    limit: '1000',
  });
  const rows = await request(`/rest/v1/${scoreTable(overtime)}?${query.toString()}`);
  if (!Array.isArray(rows)) return 1;
  const idx = (rows as Array<{ user_id: string }>).findIndex(item => item.user_id === userId);
  return idx >= 0 ? idx + 1 : rows.length + 1;
}

export type SubmitOutcome =
  | { accepted: true; overtime: boolean; rank: number; best: number }
  | { accepted: false; reason: string };

/**
 * 结算：先验票据（归属 / 一次性 / 时长），再过物理规则并原子消费票据，
 * 最后按「发布进度降序 → 剩余 Token 降序 → 上榜时间升序」更新最好成绩。
 */
export async function submitRun(
  user: { uid: string; nickname?: string; avatar?: string },
  input: SubmitScoreInput,
  meta?: RunAuditMeta,
): Promise<SubmitOutcome> {
  const run = await loadRun(input.runId);
  if (!run) return { accepted: false, reason: 'run_not_found' };
  if (run.user_id !== user.uid) return { accepted: false, reason: 'run_owner_mismatch' };
  if (run.used) return { accepted: false, reason: 'run_already_used' };

  const elapsed = (Date.now() - new Date(run.started_at).getTime()) / 1000;
  const overtime = run.overtime === true;
  const verdict = checkRun(input, elapsed, { ...meta, overtime });
  const consumed = await consumeRun(input.runId, user.uid);
  if (!consumed) {
    return { accepted: false, reason: 'run_already_used' };
  }
  if (!verdict.ok) {
    return { accepted: false, reason: verdict.reason };
  }

  /* 校验通过即回填本局成绩：成绩没刷新纪录也要留档，分享单局战报依赖这行数据 */
  try {
    await recordRunStats(input.runId, {
      distance: input.distance,
      tokens: input.tokens ?? 0,
      perfects: input.perfects ?? 0,
      stages: input.stages ?? 0,
      elapsed: input.elapsed ?? elapsed,
      character: meta?.character,
    });
  } catch (error) {
    process.stderr.write(`[scores] run_stats_write_failed ${String(error)}\n`);
  }

  const tokens = input.tokens ?? 0;
  const previous = await readBest(user.uid, overtime);
  /* 宿主偶尔不返回昵称/头像，沿用榜上已有值，避免被写成 null */
  const nickname = user.nickname?.slice(0, 40) ?? previous?.nickname ?? null;
  const avatar = user.avatar?.slice(0, 500) ?? previous?.avatar ?? null;
  const perfectDelta = overtime ? (input.perfects ?? 0) - (previous?.perfects ?? 0) : 0;
  const improved =
    !previous ||
    input.distance > previous.distance ||
    (input.distance === previous.distance && (perfectDelta > 0 || (perfectDelta === 0 && tokens > (previous.tokens ?? 0))));
  if (!improved) {
    /* 成绩没提升也同步昵称/头像，避免榜单长期显示旧资料 */
    const identity: Record<string, string> = {};
    if (nickname) identity.nickname = nickname;
    if (avatar) identity.avatar = avatar;
    if (Object.keys(identity).length) {
      await request(`/rest/v1/${scoreTable(overtime)}?user_id=eq.${encodeURIComponent(user.uid)}`, {
        method: 'PATCH',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify(identity),
      });
    }
    return { accepted: true, overtime, rank: await rankOf(user.uid, previous, overtime), best: previous.distance };
  }

  const updatedAt = new Date().toISOString();
  await request(`/rest/v1/${scoreTable(overtime)}?on_conflict=user_id`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({
      user_id: user.uid,
      nickname,
      avatar,
      distance: input.distance,
      tokens,
      perfects: input.perfects ?? 0,
      stages: input.stages ?? 0,
      updated_at: updatedAt,
    }),
  });

  const nextBest: BestRow = {
    user_id: user.uid,
    nickname,
    avatar,
    distance: input.distance,
    tokens,
    perfects: input.perfects ?? 0,
    updated_at: updatedAt,
  };
  return { accepted: true, overtime, rank: await rankOf(user.uid, nextBest, overtime), best: input.distance };
}

export async function myBestDistance(userId: string): Promise<number> {
  const row = await readBest(userId);
  return row?.distance ?? 0;
}
