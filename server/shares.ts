/**
 * 分享快照：把一局成绩或大厅个人档案固化成可公开访问的分享页。
 *
 * 所有数字都来自服务端已校验的数据（runs 回填行 / 榜单行），
 * create_share 不接受任何成绩入参，分享链接里也只放随机 share_id，不含 uid。
 */
import {
  CHARACTER_LOOKS,
  GAME_CONFIG,
  SHARE_QUOTA,
  WEB_ORIGIN,
} from '../shared/config.js';
import type { ShareInput, ShareResult, ShareSnapshot } from '../shared/schema.js';
import { dbCount, dbRequest, loadRunStats, myStanding } from './scores.js';
import { renderSharePage } from './share-page.js';

type ShareRow = {
  share_id: string;
  user_id: string;
  kind: string;
  mode: string;
  run_id: string | null;
  rank: number | null;
  nickname: string | null;
  snapshot: ShareSnapshot;
  created_at: string;
};

const ANON_NICKNAME = '匿名程序员';

function escapeHTML(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanNickname(value: string | undefined): string {
  const name = (value ?? '').trim().slice(0, 40);
  return name || ANON_NICKNAME;
}

/** 加班时长：每 100 米折算 1 小时，去掉多余的 .0 */
export function shiftHours(distance: number): string {
  const hours = Math.max(0, distance) / 100;
  const text = hours.toFixed(1).replace(/\.0$/, '');
  return text + ' 小时';
}

/** 经典模式的用时：不足 1 分钟按秒显示 */
export function clockText(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return total + ' 秒';
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${minutes} 分 ${rest} 秒` : `${minutes} 分钟`;
}

function rankText(rank: number | undefined): string {
  return rank ? '全服第 ' + rank + ' 名' : '名次还在路上';
}

/** 分享文案：三套营销口吻，前端可「换一句」轮换 */
export function buildShareTexts(snapshot: ShareSnapshot, url: string): string[] {
  const name = snapshot.nickname;
  const character = snapshot.characterName;
  if (snapshot.kind === 'lobby') {
    const classicRank = rankText(snapshot.classicRank);
    const overtimeRank = rankText(snapshot.overtimeRank);
    const overtimeBest = shiftHours(snapshot.overtimeBest ?? 0);
    return [
      `我的发布档案：经典发布 ${snapshot.distance}m（${classicRank}）、加班最佳 ${overtimeBest}（${overtimeRank}）。\n${character}陪我跑完了最后一公里。\n《发布大冒险 TRAE Ver.》——只要跑得够快，BUG 就追不上我：${url}`,
      `别人卷 KPI，我卷发布进度。\n经典 ${snapshot.distance}m · 加班 ${overtimeBest} · 完美操作 ${snapshot.perfects} 次。\n来比比谁的 BUG 跑得更慢：${url}`,
      `${name} 的两个战绩：大神榜${classicRank ? ' ' + classicRank.replace('全服第 ', '第 ') : ''}，卷王榜${overtimeRank ? ' ' + overtimeRank.replace('全服第 ', '第 ') : ''}。\n点开看看我的战报，顺便抢我名次：${url}`,
    ];
  }
  if (snapshot.mode === 'overtime') {
    const hours = shiftHours(snapshot.distance);
    return [
      `今晚连续加班 ${hours}，卷王榜${rankText(snapshot.rank).replace('全服第 ', '第 ')}。\n100 米算 1 小时，跑到最后我人已经麻了。\n今晚不打烊，来接棒：${url}`,
      `别人下班，我上线。\n《发布大冒险 TRAE Ver.》连加 ${hours} · 完美操作 ${snapshot.perfects} 次 · 剩余 ${snapshot.tokens} T币。\n敢来卷吗：${url}`,
      `工位常亮，因为我在跑发布。\n${character}陪我加班 ${hours}，全服加班卷王榜${rankText(snapshot.rank).replace('全服第 ', '第 ')}。\n${url} 你就说，还能卷几小时？`,
    ];
  }
  if (snapshot.cleared) {
    return [
      `1000 米最后一公里，我 ${clockText(snapshot.elapsed)} 干完了，${rankText(snapshot.rank)}。\n只要跑得够快，BUG 就追不上我。\n《发布大冒险 TRAE Ver.》：${url}`,
      `P0 BUG 在后面追，我在前面跑。\n最后一公里 1000m 顺利上线，${rankText(snapshot.rank)}，还剩 ${snapshot.tokens} T币没花完。\n来试试你能撑几米：${url}`,
      `别人跑马拉松，我跑发布。\n1000m 上线成功 · 完美过弯 ${snapshot.perfects} 次 · ${rankText(snapshot.rank)}。\n${url} 敢不敢来抢我名次？`,
    ];
  }
  const gap = Math.max(0, Math.round(GAME_CONFIG.goalMeters - snapshot.distance));
  return [
    `距离上线还差 ${gap} 米，被 P0 BUG 按在地上摩擦。\n本局 ${Math.round(snapshot.distance)}/1000m，${rankText(snapshot.rank)}。\n《发布大冒险 TRAE Ver.》：${url}`,
    `我的发布又双叒失败了：${Math.round(snapshot.distance)}m 被 BUG 截胡。\n都说跑得够快它就追不上，你试试？${url}`,
    `刚被 P0 BUG 追了 ${Math.round(snapshot.distance)} 米，差一点就上线了。\n不服，再来一局：${url}`,
  ];
}

async function countRecentShares(userId: string): Promise<number> {
  const since = new Date(Date.now() - SHARE_QUOTA.windowMinutes * 60000).toISOString();
  const params = new URLSearchParams({
    select: 'share_id',
    user_id: `eq.${userId}`,
    created_at: `gte.${since}`,
  });
  try {
    const count = await dbCount(`/rest/v1/shares?${params.toString()}`);
    return count ?? 0;
  } catch {
    return 0;
  }
}

function looksOf(character: string | undefined) {
  const look = CHARACTER_LOOKS[character ?? ''] ?? CHARACTER_LOOKS.trae;
  return { character: character && CHARACTER_LOOKS[character] ? character : 'trae', ...look };
}

async function findShare(params: Record<string, string>): Promise<ShareRow | null> {
  const query = new URLSearchParams({ select: '*', limit: '1', ...params });
  const rows = await dbRequest(`/rest/v1/shares?${query.toString()}`);
  return Array.isArray(rows) && rows[0] ? (rows[0] as ShareRow) : null;
}

function shareUrl(shareId: string): string {
  return `${WEB_ORIGIN}/share/${shareId}`;
}

/** 单局战报：按 runId 取已结算成绩，同一局重复分享复用同一链接 */
async function runSnapshot(
  userId: string,
  runId: string,
  nickname: string | undefined,
): Promise<{ snapshot: ShareSnapshot; runId: string } | { error: string }> {
  const stats = await loadRunStats(runId, userId);
  if (!stats) return { error: 'run_not_found' };
  const overtime = stats.overtime;
  const standing = await myStanding(userId, overtime).catch(() => null);
  /* 只有本局就是个人最好成绩时，名次才是这一局的真实名次 */
  const rank = standing && stats.distance >= standing.distance ? standing.rank : undefined;
  const look = looksOf(stats.character);
  const snapshot: ShareSnapshot = {
    kind: 'run',
    mode: overtime ? 'overtime' : 'classic',
    nickname: cleanNickname(standing?.nickname ?? nickname),
    character: look.character,
    characterName: look.name,
    distance: Math.round(stats.distance),
    cleared: !overtime && stats.distance >= GAME_CONFIG.goalMeters,
    tokens: Math.round(stats.tokens),
    perfects: Math.round(stats.perfects),
    elapsed: Math.round(stats.elapsed),
    rank,
    createdAt: new Date().toISOString(),
  };
  return { snapshot, runId };
}

/** 大厅个人名片：两种模式各取最好成绩，链接固定，重新分享就地更新内容 */
async function lobbySnapshot(
  userId: string,
  nickname: string | undefined,
): Promise<ShareSnapshot> {
  const [classic, overtime] = await Promise.all([
    myStanding(userId, false).catch(() => null),
    myStanding(userId, true).catch(() => null),
  ]);
  const bestChars = await findShare({ user_id: `eq.${userId}`, kind: 'eq.lobby' });
  const previousCharacter = bestChars?.snapshot?.character;
  const look = looksOf(previousCharacter);
  return {
    kind: 'lobby',
    mode: 'classic',
    nickname: cleanNickname(classic?.nickname ?? overtime?.nickname ?? nickname),
    character: look.character,
    characterName: look.name,
    distance: Math.round(classic?.distance ?? 0),
    cleared: (classic?.distance ?? 0) >= GAME_CONFIG.goalMeters,
    tokens: Math.round(classic?.tokens ?? 0),
    perfects: Math.round(classic?.perfects ?? 0),
    elapsed: 0,
    classicRank: classic?.rank,
    overtimeRank: overtime?.rank,
    overtimeBest: Math.round(overtime?.distance ?? 0),
    createdAt: new Date().toISOString(),
  };
}

export async function createShare(
  user: { uid: string; nickname?: string },
  input: ShareInput,
): Promise<ShareResult> {
  const recent = await countRecentShares(user.uid);
  if (recent >= SHARE_QUOTA.max) return { ok: false, reason: 'rate_limited' };

  if (input.kind === 'run') {
    if (!input.runId) return { ok: false, reason: 'run_required' };
    const result = await runSnapshot(user.uid, input.runId, user.nickname);
    if ('error' in result) return { ok: false, reason: result.error };
    const existing = await findShare({
      user_id: `eq.${user.uid}`,
      kind: 'eq.run',
      run_id: `eq.${result.runId}`,
    });
    if (existing) {
      const url = shareUrl(existing.share_id);
      return {
        ok: true,
        shareId: existing.share_id,
        url,
        snapshot: existing.snapshot,
        texts: buildShareTexts(existing.snapshot, url),
      };
    }
    const shareId = globalThis.crypto.randomUUID();
    const url = shareUrl(shareId);
    await dbRequest('/rest/v1/shares', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        share_id: shareId,
        user_id: user.uid,
        kind: 'run',
        mode: result.snapshot.mode,
        run_id: result.runId,
        rank: result.snapshot.rank ?? null,
        nickname: result.snapshot.nickname,
        snapshot: result.snapshot,
      }),
    });
    return {
      ok: true,
      shareId,
      url,
      snapshot: result.snapshot,
      texts: buildShareTexts(result.snapshot, url),
    };
  }

  const snapshot = await lobbySnapshot(user.uid, user.nickname);
  const existing = await findShare({ user_id: `eq.${user.uid}`, kind: 'eq.lobby' });
  if (existing) {
    const link = shareUrl(existing.share_id);
    await dbRequest(`/rest/v1/shares?share_id=eq.${encodeURIComponent(existing.share_id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        mode: snapshot.mode,
        rank: snapshot.classicRank ?? null,
        nickname: snapshot.nickname,
        snapshot,
      }),
    });
    return { ok: true, shareId: existing.share_id, url: link, snapshot, texts: buildShareTexts(snapshot, link) };
  }
  const shareId = globalThis.crypto.randomUUID();
  const link = shareUrl(shareId);
  await dbRequest('/rest/v1/shares', {
    method: 'POST',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({
      share_id: shareId,
      user_id: user.uid,
      kind: 'lobby',
      mode: snapshot.mode,
      run_id: null,
      rank: snapshot.classicRank ?? null,
      nickname: snapshot.nickname,
      snapshot,
    }),
  });
  return { ok: true, shareId, url: link, snapshot, texts: buildShareTexts(snapshot, link) };
}

/** 公开分享页：按 share_id 读快照并渲染 HTML（不需要登录） */
export async function sharePage(shareId: string): Promise<string | null> {
  const id = shareId.trim();
  if (!/^[0-9a-zA-Z-]{8,64}$/.test(id)) return null;
  const row = await findShare({ share_id: `eq.${id}` });
  if (!row) return null;
  const snapshot = row.snapshot;
  const url = shareUrl(row.share_id);
  return renderSharePage({
    snapshot,
    url,
    texts: buildShareTexts(snapshot, url),
    escape: escapeHTML,
    origin: WEB_ORIGIN,
  });
}
