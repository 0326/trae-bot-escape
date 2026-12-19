import type { AppealEntry } from '../shared/schema.js';
import { dbRequest } from './scores.js';

type AppealRow = {
  id: number | string;
  user_id: string;
  nickname: string | null;
  reason: string | null;
  status: string;
  created_at: string;
  resolved_at: string | null;
};

/** 克劳德封禁申诉：写入托管数据库 claude_appeals，后台按时间倒序读取 */
export async function createAppeal(
  user: { uid: string; nickname?: string },
  reason?: string,
): Promise<number> {
  const uid = encodeURIComponent(user.uid);
  /* 同一账号已有待处理申诉时不重复插入，避免刷记录 */
  const pending = await dbRequest(
    `/rest/v1/claude_appeals?select=id&user_id=eq.${uid}&status=eq.pending&limit=1`,
  );
  if (Array.isArray(pending) && pending.length) {
    const rows = await dbRequest(`/rest/v1/claude_appeals?select=id&user_id=eq.${uid}`);
    return Array.isArray(rows) ? rows.length : 1;
  }
  await dbRequest('/rest/v1/claude_appeals', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      user_id: user.uid,
      nickname: user.nickname?.slice(0, 40) ?? null,
      reason: reason?.trim().slice(0, 200) || null,
    }),
  });
  const rows = await dbRequest(`/rest/v1/claude_appeals?select=id&user_id=eq.${uid}`);
  return Array.isArray(rows) ? rows.length : 1;
}

export async function listAppeals(limit = 100): Promise<AppealEntry[]> {
  const rows = await dbRequest(
    `/rest/v1/claude_appeals?select=id,user_id,nickname,reason,status,created_at,resolved_at&order=created_at.desc&limit=${limit}`,
  );
  if (!Array.isArray(rows)) return [];
  return (rows as AppealRow[]).map(row => ({
    id: Number(row.id),
    uid: row.user_id,
    nickname: row.nickname ?? undefined,
    reason: row.reason ?? undefined,
    status: row.status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at ?? undefined,
  }));
}

/** 按 id 找申诉记录，解封前确认它属于哪个账号 */
export async function findAppeal(id: number): Promise<{ id: number; uid: string } | null> {
  const rows = await dbRequest(
    `/rest/v1/claude_appeals?select=id,user_id&id=eq.${encodeURIComponent(String(id))}&limit=1`,
  );
  if (!Array.isArray(rows) || !rows[0]) return null;
  const row = rows[0] as { id: number | string; user_id: string };
  return { id: Number(row.id), uid: row.user_id };
}

/** 解封时把该账号所有待处理申诉一起标记为已解封 */
export async function resolveAppealsForUser(uid: string, at: string): Promise<void> {
  await dbRequest(
    `/rest/v1/claude_appeals?user_id=eq.${encodeURIComponent(uid)}&status=eq.pending`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'resolved', resolved_at: at }),
    },
  );
}
