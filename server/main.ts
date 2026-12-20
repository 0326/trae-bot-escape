import { z } from 'zod';
import { defineApp, getTraeContext, type AppTool } from '@byted-trae/trae-app-kit';
import {
  initial,
  stateSchema,
  userSchema,
  leaderboardSchema,
  runTicketSchema,
  submitScoreSchema,
  submitResultSchema,
  publicProfileSchema,
  flagsSchema,
  claimResultSchema,
  buyCharacterSchema,
  buyResultSchema,
  reviveInputSchema,
  reviveResultSchema,
  startRunSchema,
  appealInputSchema,
  appealResultSchema,
  adminViewSchema,
  resolveAppealSchema,
  resolveAppealResultSchema,
  shareInputSchema,
  shareResultSchema,
  type AppState,
} from '../shared/schema.js';
import { listLeaderboard, openRun, submitRun, countRecentRuns, myBestDistance, myStanding, runAvailable } from './scores.js';
import { createShare, sharePage } from './shares.js';
import { renderMissingPage } from './share-page.js';
import { readProfileState, saveProfileState, patchProfile, withProfileLock } from './profiles.js';
import { createAppeal, listAppeals, findAppeal, resolveAppealsForUser } from './appeals.js';
import { RUN_QUOTA, type RunAuditMeta } from './anticheat.js';
import {
  ADMIN_UID,
  BAN_ONCE_CHARACTER,
  CHARACTER_PRICES,
  ECONOMY,
  GAME_CONFIG,
  WEB_ORIGIN,
  dayKey,
  runReward,
} from '../shared/config.js';
import { CAPABILITY_INDEX_JSON, CAPABILITY_ZIP_BASE64, CAPABILITY_ZIP_NAME } from './capability-assets.js';
import { ASSET_FILES } from './asset-files.js';

const currentUser = () => userSchema.parse(getTraeContext().user);
const adminUid = () => process.env.ADMIN_UID || ADMIN_UID;

/** 静态资源解码缓存：避免每次请求重复 Base64 解码产生高 CPU 与 GC 抖动 */
const assetBufferCache = new Map<string, Buffer>();
let capabilityZipBuffer: Buffer | null = null;

function getAssetBuffer(key: string): { type: string; buffer: Buffer } | null {
  const file = ASSET_FILES[key];
  if (!file) return null;
  let buffer = assetBufferCache.get(key);
  if (!buffer) {
    buffer = Buffer.from(file.base64, 'base64');
    assetBufferCache.set(key, buffer);
  }
  return { type: file.type, buffer };
}

/** 进程内对局审计上下文：记录每局出战角色与是否复活，供结算校验（冷启动缺失时优雅降级） */
type ActiveRunRecord = { character: string; revived: boolean; createdAt: number };
const activeRuns = new Map<string, ActiveRunRecord>();
const RUN_META_TTL_MS = (GAME_CONFIG.maxRunSeconds + 120) * 1000;
const RUN_META_MAX = 5000;

function pruneActiveRuns(): void {
  const now = Date.now();
  for (const [id, entry] of activeRuns) {
    if (now - entry.createdAt > RUN_META_TTL_MS) {
      activeRuns.delete(id);
    }
  }
  while (activeRuns.size > RUN_META_MAX) {
    const oldest = activeRuns.keys().next().value;
    if (!oldest) break;
    activeRuns.delete(oldest);
  }
}

/** 工具异常落到运行时日志（只告警，不暴露给客户端） */
function reportToolError(name: string, error: unknown): void {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  process.stderr.write(`[tool:${name}] ${detail}\n`);
}

const CARD_TOOL_NAMES = ['claim_daily', 'get_leaderboard', 'my_profile'] as const;

type RegisteredToolMeta = {
  _meta?: Record<string, unknown>;
  update?(updates: { _meta: Record<string, unknown> }): void;
};

/** Kit 0.1 只开放 ui:true，TRAE 的 inline 槽位需在注册后补到工具 _meta。 */
function attachCardPresentation(server: unknown): void {
  const registry = (server as { _registeredTools?: Record<string, RegisteredToolMeta> })._registeredTools;
  if (!registry) return;

  for (const name of CARD_TOOL_NAMES) {
    const tool = registry[name];
    if (!tool?._meta) continue;
    const currentTraeUi = tool._meta['trae/ui'];
    const traeUi = typeof currentTraeUi === 'object' && currentTraeUi !== null && !Array.isArray(currentTraeUi)
      ? currentTraeUi as Record<string, unknown>
      : {};
    const nextMeta: Record<string, unknown> = {
      ...tool._meta,
      'trae/ui': {
        ...traeUi,
        version: 1,
        resultPresentation: {
          initial: { surface: 'inline' },
          expanded: { surface: 'tool-panel' },
        },
      },
    };
    if (tool.update) tool.update({ _meta: nextMeta });
    else tool._meta = nextMeta;
  }
}

/* 网页版没有宿主 MCP 通道，用这个引用把同一批工具挂到 HTTP 上复用 */
let toolMap: Record<string, AppTool<AppState>> = {};

export default defineApp({
  name: 'trae-bot-escape',
  state: stateSchema,
  initial,
  message: state => state.message,
  /* 托管实例没有本地磁盘：档案存进托管数据库，按已验证账号隔离 */
  storage: context => {
    const userId = context.subject;
    return {
      async read() {
        if (!userId) return initial;
        return readProfileState(userId);
      },
      async save(state) {
        if (!userId) throw new Error('Saving state requires a verified account.');
        return saveProfileState(userId, state);
      },
    };
  },
  tools: (toolMap = {
    current_user: {
      description: '读取当前登录的 TRAE 账号。',
      output: userSchema,
      annotations: { readOnlyHint: true, destructiveHint: false },
      run: currentUser,
    },
    start_run: {
      description: `开始一局新的发布大冒险：校验角色归属与克劳德封禁状态，签发一次性成绩票据，并从钱包扣除 ${ECONOMY.runEntryCost} Token 入场费。上报成绩前必须先取得票据。`,
      input: startRunSchema,
      output: runTicketSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(input, { storage }) {
        try {
          const user = currentUser();
          const { character, overtime } = startRunSchema.parse(input ?? {});
          const target = character ?? 'trae';
          if (CHARACTER_PRICES[target] === undefined) throw new Error('unknown_character');
          return await withProfileLock(user.uid, async () => {
            const recent = await countRecentRuns(user.uid);
            if (recent >= RUN_QUOTA.max) throw new Error('rate_limited');
            const current = stateSchema.parse(await storage.read());
            const profile = current.profile;
            if (!profile.owned.includes(target)) throw new Error('character_locked');
            // 克劳德用过一次即封禁；管理员通过申诉解封后（claudeUnbannedAt 有值）不再重复封禁
            if (target === BAN_ONCE_CHARACTER && profile.claudeBanned) throw new Error('claude_banned');
            if (profile.wallet < ECONOMY.runEntryCost) throw new Error('insufficient_tokens');
            if (overtime && profile.best < GAME_CONFIG.goalMeters && await myBestDistance(user.uid) < GAME_CONFIG.goalMeters) {
              throw new Error('overtime_locked');
            }
            const runId = await openRun(user.uid, overtime);
            const wallet = profile.wallet - ECONOMY.runEntryCost;
            /* 克劳德每使用一次即封禁一次：解封后再次出战会重新进入封禁，需再申诉 */
            const claudeBanned = profile.claudeBanned || target === BAN_ONCE_CHARACTER;
            await storage.save({
              ...current,
              profile: {
                ...profile,
                wallet,
                claudeBanned,
                claudeUnbannedAt: claudeBanned && target === BAN_ONCE_CHARACTER ? '' : profile.claudeUnbannedAt,
              },
            });
            pruneActiveRuns();
            activeRuns.set(runId, { character: target, revived: false, createdAt: Date.now() });
            return { runId, wallet };
          });
        } catch (error) {
          reportToolError('start_run', error);
          throw error;
        }
      },
    },
    revive_run: {
      description: `花 ${ECONOMY.reviveCost} Token 复活当前对局：票据必须属于当前账号且尚未结算。`,
      input: reviveInputSchema,
      output: reviveResultSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(input, { storage }) {
        const user = currentUser();
        const { runId } = reviveInputSchema.parse(input);
        return withProfileLock(user.uid, async () => {
          const current = stateSchema.parse(await storage.read());
          const wallet = current.profile.wallet;
          if (!(await runAvailable(runId, user.uid))) return { ok: false, reason: 'run_unavailable', wallet };
          const meta = activeRuns.get(runId);
          if (meta?.revived) return { ok: false, reason: 'already_revived', wallet };
          if (wallet < ECONOMY.reviveCost) return { ok: false, reason: 'insufficient_tokens', wallet };
          const next = wallet - ECONOMY.reviveCost;
          await storage.save({ ...current, profile: { ...current.profile, wallet: next } });
          if (meta) meta.revived = true;
          return { ok: true, wallet: next };
        });
      },
    },
    claim_daily: {
      description: `每日签到领 Token：每天固定 ${ECONOMY.checkinBase} Token，一天只能领一次。`,
      input: z.object({}),
      output: claimResultSchema,
      ui: true,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(_input, { storage }) {
        try {
          const user = currentUser();
          return await withProfileLock(user.uid, async () => {
            const current = stateSchema.parse(await storage.read());
            const { wallet, checkin } = current.profile;
            const today = dayKey();
            if (checkin.last === today) {
              return { claimed: false, reward: 0, streak: checkin.streak, wallet, days: checkin.days };
            }
            const streak = checkin.last === dayKey(new Date(Date.now() - 86400000)) ? checkin.streak + 1 : 1;
            const reward = ECONOMY.checkinBase;
            const next = wallet + reward;
            const days = [...checkin.days.filter(day => day !== today), today].slice(-ECONOMY.checkinDays);
            await storage.save({
              ...current,
              profile: { ...current.profile, wallet: next, checkin: { last: today, streak, days } },
            });
            return { claimed: true, reward, streak, wallet: next, days };
          });
        } catch (error) {
          reportToolError('claim_daily', error);
          throw error;
        }
      },
    },
    buy_character: {
      description: '用 Token 解锁出战角色（TRAE宝免费版免费，开飞机的 / 开贝塔的各 200）。',
      input: buyCharacterSchema,
      output: buyResultSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(input, { storage }) {
        const user = currentUser();
        const { id } = buyCharacterSchema.parse(input);
        return withProfileLock(user.uid, async () => {
          const current = stateSchema.parse(await storage.read());
          const { wallet, owned } = current.profile;
          const price = CHARACTER_PRICES[id];
          if (price === undefined) return { ok: false, reason: 'unknown_character', wallet, owned };
          if (owned.includes(id)) return { ok: false, reason: 'already_owned', wallet, owned };
          if (wallet < price) return { ok: false, reason: 'insufficient_tokens', wallet, owned };
          const next = wallet - price;
          const nextOwned = [...owned, id];
          await storage.save({
            ...current,
            profile: { ...current.profile, wallet: next, owned: nextOwned },
          });
          return { ok: true, wallet: next, owned: nextOwned };
        });
      },
    },
    get_leaderboard: {
      description:
        '读取发布大神榜或加班卷王榜（overtime=true）。加班每 100 米计 1 小时，同距离先比较完美操作。返回前 100 与个人名次。',
      input: z.object({ overtime: z.boolean().optional() }),
      output: leaderboardSchema,
      ui: true,
      annotations: { readOnlyHint: true, destructiveHint: false },
      async run(input) {
        const overtime = !!input?.overtime;
        let uid: string | undefined;
        try {
          uid = currentUser().uid;
        } catch {
          uid = undefined;
        }
        const entries = await listLeaderboard(100, uid, overtime);
        if (!uid) return { entries, self: null };
        return { entries, self: await myStanding(uid, overtime).catch(() => null) };
      },
    },
    submit_score: {
      description:
        '提交一局成绩（必须携带 start_run 取得的一次性票据）。服务端会校验时长、速度上限、Token 密度等，不合规成绩直接拒绝。',
      input: submitScoreSchema,
      output: submitResultSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(input, { storage }) {
        const user = currentUser();
        const payload = submitScoreSchema.parse(input);
        return withProfileLock(user.uid, async () => {
          const record = activeRuns.get(payload.runId);
          const meta: RunAuditMeta | undefined = record
            ? { character: record.character, revived: record.revived }
            : undefined;
          const outcome = await submitRun(user, payload, meta);
          activeRuns.delete(payload.runId);
          if (!outcome.accepted) {
            return { accepted: false, reason: outcome.reason };
          }
          const current = stateSchema.parse(await storage.read());
          const reward = runReward(payload.tokens ?? 0, !outcome.overtime && payload.distance >= GAME_CONFIG.goalMeters);
          const wallet = current.profile.wallet + reward;
          await storage.save({
            ...current,
            profile: {
              ...current.profile,
              best: outcome.overtime ? current.profile.best : Math.max(current.profile.best, outcome.best),
              overtimeBest: outcome.overtime ? outcome.best : current.profile.overtimeBest ?? 0,
              runs: current.profile.runs + 1,
              tokens: current.profile.tokens + (payload.tokens ?? 0),
              perfects: current.profile.perfects + (payload.perfects ?? 0),
              wallet,
              lastPlayedAt: new Date().toISOString(),
            },
          });
          return { accepted: true, rank: outcome.rank, best: outcome.best, reward, wallet };
        });
      },
    },
    create_share: {
      description:
        '生成分享：kind=run 按已结算的票据生成本局战报（同一局重复分享复用同一链接），kind=lobby 生成大厅个人名片（链接固定，重新分享会更新内容）。成绩只取服务端数据。',
      input: shareInputSchema,
      output: shareResultSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(input) {
        const user = currentUser();
        const parsed = shareInputSchema.parse(input ?? {});
        try {
          return await createShare(user, parsed);
        } catch (error) {
          reportToolError('create_share', error);
          throw error;
        }
      },
    },
    my_profile: {
      description: '读取当前玩家的个人档案（最好成绩、总场次、累计 Token、Token 余额、已解锁角色与签到状态）。',
      input: z.object({}),
      output: publicProfileSchema,
      ui: true,
      annotations: { readOnlyHint: true, destructiveHint: false },
      async run(_input, { storage }) {
        const { profile } = stateSchema.parse(await storage.read());
        return {
          best: Math.max(profile.best, await myBestDistance(currentUser().uid)),
          overtimeBest: profile.overtimeBest ?? 0,
          runs: profile.runs,
          tokens: profile.tokens,
          perfects: profile.perfects,
          wallet: profile.wallet,
          owned: profile.owned,
          checkin: profile.checkin,
          lastPlayedAt: profile.lastPlayedAt,
        };
      },
    },
    player_flags: {
      description: '读取当前账号的克劳德封禁/解封状态与管理员标记（大厅展示封禁标识、解封备注与管理入口用）。',
      input: z.object({}),
      output: flagsSchema,
      annotations: { readOnlyHint: true, destructiveHint: false },
      async run(_input, { storage }) {
        const user = currentUser();
        const { profile } = stateSchema.parse(await storage.read());
        return {
          claudeBanned: profile.claudeBanned,
          claudeUnbannedAt: profile.claudeUnbannedAt,
          admin: user.uid === adminUid(),
        };
      },
    },
    appeal_claude: {
      description:
        '克劳德账号被封禁后提交申诉：向管理后台写入一条申诉记录，返回该账号累计申诉次数。',
      input: appealInputSchema,
      output: appealResultSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(input, { storage }) {
        const user = currentUser();
        const { reason } = appealInputSchema.parse(input ?? {});
        const current = stateSchema.parse(await storage.read());
        if (!current.profile.claudeBanned) return { ok: false, reason: 'not_banned' };
        try {
          const total = await createAppeal(user, reason);
          return { ok: true, total };
        } catch (error) {
          reportToolError('appeal_claude', error);
          throw error;
        }
      },
    },
    list_appeals: {
      description: '管理后台：按时间倒序查看所有克劳德封禁申诉，仅管理员账号可读。',
      input: z.object({}),
      output: adminViewSchema,
      annotations: { readOnlyHint: true, destructiveHint: false },
      async run() {
        const user = currentUser();
        if (user.uid !== adminUid()) return { admin: false, entries: [] };
        return { admin: true, entries: await listAppeals(100) };
      },
    },
    resolve_appeal: {
      description:
        '管理后台：通过某条申诉并解除该账号的克劳德封禁（仅管理员），解封后账号可正常使用克劳德。',
      input: resolveAppealSchema,
      output: resolveAppealResultSchema,
      annotations: { readOnlyHint: false, destructiveHint: false },
      async run(input) {
        const user = currentUser();
        if (user.uid !== adminUid()) return { ok: false, reason: 'forbidden' };
        const { id } = resolveAppealSchema.parse(input ?? {});
        try {
          const appeal = await findAppeal(id);
          if (!appeal) return { ok: false, reason: 'not_found' };
          const unbannedAt = new Date().toISOString();
          const patched = await patchProfile(appeal.uid, {
            claudeBanned: false,
            claudeUnbannedAt: unbannedAt,
          });
          if (!patched) return { ok: false, reason: 'profile_unavailable' };
          await resolveAppealsForUser(appeal.uid, unbannedAt);
          return { ok: true, uid: appeal.uid, unbannedAt };
        } catch (error) {
          reportToolError('resolve_appeal', error);
          throw error;
        }
      },
    },
  }),
  ui: {
    meta: {
      ui: {
        csp: {
          connectDomains: [],
          /* CSP 只允许精确 origin（宿主禁止通配子域）；头像统一走 /avatar 同源代理 */
          resourceDomains: [WEB_ORIGIN],
        },
      },
    },
  },
  mcp(server) {
    attachCardPresentation(server);
  },
  routes(app, context) {
    // 能力包由函数自身交付：静态路由偶发缺失时，端内仍能拿到入口声明
    app.get('/package/index.json', (_request, response) => {
      response.type('application/json').set('Cache-Control', 'no-store').send(CAPABILITY_INDEX_JSON);
    });
    app.get(`/package/${CAPABILITY_ZIP_NAME}`, (_request, response) => {
      if (!capabilityZipBuffer) {
        capabilityZipBuffer = Buffer.from(CAPABILITY_ZIP_BASE64, 'base64');
      }
      response
        .type('application/zip')
        .set('Cache-Control', 'no-store')
        .send(capabilityZipBuffer);
    });
    app.use('/assets', (request, response, next) => {
      const asset = getAssetBuffer(request.path.replace(/^\/+/, ''));
      if (!asset) {
        next();
        return;
      }
      const { type, buffer } = asset;
      const total = buffer.length;
      response
        .type(type)
        .set('Cache-Control', 'public, max-age=3600')
        .set('Accept-Ranges', 'bytes');
      const rangeHeader = request.get('range');
      if (rangeHeader && rangeHeader.startsWith('bytes=')) {
        const [rawStart, rawEnd] = rangeHeader.slice(6).split(',')[0].split('-');
        let start = rawStart ? Number.parseInt(rawStart, 10) : NaN;
        let end = rawEnd ? Number.parseInt(rawEnd, 10) : total - 1;
        if (Number.isNaN(start) && !Number.isNaN(end)) {
          start = Math.max(0, total - end);
          end = total - 1;
        }
        if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= total || end < start) {
          response.status(416).set('Content-Range', `bytes */${total}`).end();
          return;
        }
        end = Math.min(end, total - 1);
        const chunk = buffer.subarray(start, end + 1);
        response
          .status(206)
          .set('Content-Range', `bytes ${start}-${end}/${total}`)
          .set('Content-Length', String(chunk.length))
          .send(chunk);
        return;
      }
      response.set('Content-Length', String(total)).send(buffer);
    });
    app.get('/api/me', (_request, response) => response.json(currentUser()));
    /* 头像代理：宿主 CSP 不允许通配子域，统一走同源接口，只放行 byteacctimg.com */
    app.get('/avatar', async (request, response) => {
      const raw = String((request.query as { url?: string }).url ?? '');
      let target: URL;
      try {
        target = new URL(raw);
      } catch {
        response.status(400).json({ error: 'bad_avatar_url' });
        return;
      }
      const host = target.hostname.toLowerCase();
      const portOk = !target.port || target.port === '443';
      if (
        target.protocol !== 'https:' ||
        !portOk ||
        !(host === 'byteacctimg.com' || host.endsWith('.byteacctimg.com')) ||
        !target.pathname.startsWith('/img/user-avatar/')
      ) {
        response.status(400).json({ error: 'avatar_host_not_allowed' });
        return;
      }
      try {
        /* 不跟随重定向：避免被上游 302 到内网或非白名单地址 */
        const upstream = await fetch(target, {
          signal: AbortSignal.timeout(4000),
          redirect: 'manual',
        });
        if (upstream.status >= 300 && upstream.status < 400) {
          response.status(502).end();
          return;
        }
        if (!upstream.ok) {
          response.status(502).end();
          return;
        }
        const type = upstream.headers.get('content-type') ?? 'image/jpeg';
        if (!type.startsWith('image/')) {
          response.status(415).end();
          return;
        }
        const declared = Number(upstream.headers.get('content-length') ?? 0);
        if (declared > 2 * 1024 * 1024) {
          response.status(413).end();
          return;
        }
        const buffer = Buffer.from(await upstream.arrayBuffer());
        if (buffer.length > 2 * 1024 * 1024) {
          response.status(413).end();
          return;
        }
        response.type(type).set('Cache-Control', 'public, max-age=86400').send(buffer);
      } catch {
        response.status(502).end();
      }
    });
    app.get('/api/leaderboard', async (_request, response) => {
      try {
        let uid: string | undefined;
        try {
          uid = currentUser().uid;
        } catch {
          uid = undefined;
        }
        const entries = await listLeaderboard(100, uid);
        const self = uid ? await myStanding(uid).catch(() => null) : null;
        response.json({ entries, self });
      } catch {
        response.status(503).json({ error: 'leaderboard_unavailable' });
      }
    });
    /* 分享页：公开可读，只展示快照里的公开战绩，任何浏览器/IM 打开都能看到 */
    app.get('/share/:id', async (request, response) => {
      try {
        const html = await sharePage(String(request.params.id ?? ''));
        if (!html) {
          response.status(404).type('html').send(renderMissingPage());
          return;
        }
        response.type('html').set('Cache-Control', 'public, max-age=60').send(html);
      } catch (error) {
        reportToolError('share_page', error);
        response.status(503).type('html').send(renderMissingPage());
      }
    });
    /* 网页版没有宿主 MCP 通道：用同源 POST 复用同一批工具（身份仍由账号上下文决定） */
    app.post('/api/tool/:name', async (request, response) => {
      const name = String(request.params.name ?? '');
      if (!Object.prototype.hasOwnProperty.call(toolMap, name)) {
        response.status(404).json({ error: 'unknown_tool' });
        return;
      }
      /* 只接受 JSON，避免跨站表单直接触发扣费类工具 */
      if (!request.is('application/json')) {
        response.status(415).json({ error: 'json_required' });
        return;
      }
      /* CSRF：要求 JSON（跨站表单无法伪造该 Content-Type），并在浏览器明确标记 cross-site 时拒绝。
         网关/CDN 可能改写 Host，因此不再用 Origin 与 Host 做严格比较。 */
      if (request.get('sec-fetch-site') === 'cross-site') {
        response.status(403).json({ error: 'origin_not_allowed' });
        return;
      }
      const tool = toolMap[name];
      try {
        const body = (request.body ?? {}) as { arguments?: Record<string, unknown> };
        const input = tool.input ? tool.input.parse(body.arguments ?? {}) : {};
        const result = await tool.run(input as Record<string, unknown>, context());
        response.json(result ?? {});
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        reportToolError('http:' + name, error);
        response.status(message === 'login_required' ? 401 : 400).json({ error: 'tool_failed', message });
      }
    });
  },
});
