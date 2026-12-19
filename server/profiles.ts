import { initial, stateSchema, type AppState } from '../shared/schema.js';
import { dbRequest } from './scores.js';

type ProfileRow = { data: unknown };

/** 进程内按账号串行化档案读写，避免并发签到/扣费/结算出现读改写覆盖 */
const profileLocks = new Map<string, Promise<unknown>>();

export async function withProfileLock<T>(
  userId: string,
  task: () => Promise<T>,
): Promise<T> {
  const prev = profileLocks.get(userId) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  const tail = next.then(
    () => undefined,
    () => undefined,
  );
  profileLocks.set(userId, tail);
  try {
    return await next;
  } finally {
    if (profileLocks.get(userId) === tail) {
      profileLocks.delete(userId);
    }
  }
}

/**
 * 账号档案持久化：托管数据库 profiles 表（user_id 主键 + data jsonb）。
 * 托管实例没有本地磁盘，必须走数据库，否则写状态会报 dataDirectory 未配置。
 * 注意：只有「查询成功但没有记录」才回退初始档案；数据库或解析异常必须抛出，
 * 否则上层会把默认档案写回去，覆盖玩家真实的钱包、角色与战绩。
 */
export async function readProfileState(userId: string): Promise<AppState> {
  const rows = await dbRequest(
    `/rest/v1/profiles?select=data&user_id=eq.${encodeURIComponent(userId)}&limit=1`,
  );
  if (!Array.isArray(rows) || !rows[0]) return initial;
  return stateSchema.parse((rows[0] as ProfileRow).data);
}

export async function saveProfileState(userId: string, state: AppState): Promise<AppState> {
  const payload = stateSchema.parse(state);
  await dbRequest('/rest/v1/profiles?on_conflict=user_id', {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ user_id: userId, data: payload, updated_at: new Date().toISOString() }),
  });
  return payload;
}

/**
 * 只改动档案中的指定字段（管理员解封等跨账号操作）。
 * 读不到记录时返回 false，避免把默认档案写回去覆盖玩家真实数据。
 */
export async function patchProfile(
  userId: string,
  patch: Partial<AppState['profile']>,
): Promise<boolean> {
  return withProfileLock(userId, async () => {
    const rows = await dbRequest(
      `/rest/v1/profiles?select=data&user_id=eq.${encodeURIComponent(userId)}&limit=1`,
    );
    if (!Array.isArray(rows) || !rows[0]) return false;
    const current = stateSchema.parse((rows[0] as ProfileRow).data);
    await saveProfileState(userId, { ...current, profile: { ...current.profile, ...patch } });
    return true;
  });
}
