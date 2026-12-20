import { mountApp } from '@byted-trae/trae-app-kit/web';
import {
  stateSchema,
  userSchema,
  leaderboardSchema,
  runTicketSchema,
  submitResultSchema,
  publicProfileSchema,
  flagsSchema,
  claimResultSchema,
  buyResultSchema,
  reviveResultSchema,
  appealResultSchema,
  adminViewSchema,
  resolveAppealResultSchema,
  shareResultSchema,
  type ScoreEntry,
  type LeaderboardSelf,
  type SubmitResult,
  type PlayerProfile,
  type PublicProfile,
  type PlayerFlags,
  type ClaimResult,
  type BuyResult,
  type ReviveResult,
  type AppealResult,
  type AdminView,
  type ResolveAppealResult,
  type ShareResult,
} from '../shared/schema.js';
import { injectStyles } from './styles/bundle.js';
// 游戏本体为纯 JavaScript 单页实现；仅在完整面板/Web 入口启动，对话卡片不启动 Canvas 游戏
import { bootGame } from './game.js';
import { createCardController, type CardController } from './cards.js';

injectStyles();

let cardController: CardController | null = null;

const app = mountApp({
  name: 'trae-bot-escape',
  state: stateSchema,
  render() {
    /* 游戏自带界面，宿主状态暂不参与渲染 */
  },
  onResult(result) {
    cardController?.handleResult(result);
  },
});

type GameBridge = {
  me: () => Promise<{ uid: string; nickname?: string; avatar?: string } | null>;
  leaderboard: (overtime?: boolean) => Promise<{ entries: ScoreEntry[]; self: LeaderboardSelf | null }>;
  startRun: (character?: string, overtime?: boolean) => Promise<{ runId: string; wallet: number }>;
  submit: (payload: {
    runId: string;
    distance: number;
    tokens?: number;
    perfects?: number;
    stages?: number;
    elapsed?: number;
  }) => Promise<SubmitResult>;
  profile: () => Promise<PublicProfile>;
  /** 克劳德封禁状态与管理员标记 */
  flags: () => Promise<PlayerFlags>;
  claimDaily: () => Promise<ClaimResult>;
  buyCharacter: (id: string) => Promise<BuyResult>;
  revive: (runId: string) => Promise<ReviveResult>;
  /** 克劳德封禁申诉（后台留档） */
  appealClaude: (reason?: string) => Promise<AppealResult>;
  /** 管理后台：查看申诉记录（非管理员返回 admin:false） */
  listAppeals: () => Promise<AdminView>;
  /** 管理后台：通过申诉并解封该账号的克劳德 */
  resolveAppeal: (id: number) => Promise<ResolveAppealResult>;
  /** 生成分享：kind=run 按本局票据，kind=lobby 用大厅名片（成绩由服务端生成） */
  share: (kind: 'run' | 'lobby', runId?: string) => Promise<ShareResult>;
  /** 端内把战报发到当前对话；网页版没有该通道，返回 false */
  sendToChat: (text: string) => Promise<boolean>;
  /** 当前是否在 TRAE 宿主内（决定是否显示「发到当前对话」） */
  chat: boolean;
  /** 是否真的接上了 TRAE 宿主；离线预览时用于回退本地钱包 */
  hosted: () => Promise<boolean>;
  /** 网页版是否处于未登录/登录失效状态（用于提示去登录，而不是报“未连接服务器”） */
  needLogin: () => Promise<boolean>;
};

/** 把宿主返回的工具错误转成带原文的 Error，方便界面上直接看到原因 */
function toolError(name: string, result: unknown): Error {
  const payload = result as { content?: Array<{ text?: string }> };
  const text = (payload.content ?? [])
    .map(item => item.text ?? '')
    .join(' ')
    .trim();
  return new Error(text || `${name} failed`);
}

/** host 模式走宿主 MCP 工具；web 模式走同源 /api/tool，复用同一批服务端工具 */
async function invoke(name: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  if (app.mode === 'host') {
    // callTool 内部会等待 MCP connect；不要依赖包含首屏 state reload 的 app.ready。
    const result = await app.callTool({ name, arguments: args });
    if (result.isError) throw toolError(name, result);
    return (result.structuredContent ?? {}) as Record<string, unknown>;
  }
  const response = await fetch('/api/tool/' + encodeURIComponent(name), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ arguments: args }),
    credentials: 'same-origin',
  });
  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const payload = data as { message?: string; error?: string } | null;
    throw new Error(payload?.message || payload?.error || `${name} failed (${response.status})`);
  }
  return (data ?? {}) as Record<string, unknown>;
}

/** 网页模式探测登录态：401/403/跳转登录都算未登录，其余失败算离线 */
async function probeWeb(): Promise<{ ok: boolean; login: boolean }> {
  try {
    const response = await fetch('/api/tool/current_user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      credentials: 'same-origin',
      redirect: 'manual',
    });
    await response.body?.cancel();
    if (response.ok) return { ok: true, login: false };
    const login =
      response.status === 401 ||
      response.status === 403 ||
      response.status === 0 ||
      response.type === 'opaqueredirect';
    return { ok: false, login };
  } catch {
    return { ok: false, login: false };
  }
}

const bridge: GameBridge = {
  async me() {
    if (app.mode === 'host') await app.ready;
    const value = await app.read({ path: '/api/me', tool: 'current_user' });
    return userSchema.parse(value);
  },
  async leaderboard(overtime = false) {
    const board = leaderboardSchema.parse(await invoke('get_leaderboard', { overtime }));
    return { entries: board.entries, self: board.self ?? null };
  },
  async startRun(character, overtime = false) {
    const ticket = await invoke('start_run', { character, overtime });
    return runTicketSchema.parse(ticket);
  },
  async submit(payload) {
    return submitResultSchema.parse(await invoke('submit_score', payload));
  },
  async profile() {
    return publicProfileSchema.parse(await invoke('my_profile'));
  },
  async flags() {
    return flagsSchema.parse(await invoke('player_flags'));
  },
  async claimDaily() {
    return claimResultSchema.parse(await invoke('claim_daily'));
  },
  async buyCharacter(id) {
    return buyResultSchema.parse(await invoke('buy_character', { id }));
  },
  async revive(runId) {
    return reviveResultSchema.parse(await invoke('revive_run', { runId }));
  },
  async appealClaude(reason) {
    return appealResultSchema.parse(await invoke('appeal_claude', reason ? { reason } : {}));
  },
  async listAppeals() {
    return adminViewSchema.parse(await invoke('list_appeals'));
  },
  async resolveAppeal(id) {
    return resolveAppealResultSchema.parse(await invoke('resolve_appeal', { id }));
  },
  async share(kind, runId) {
    return shareResultSchema.parse(await invoke('create_share', runId ? { kind, runId } : { kind }));
  },
  async sendToChat(text) {
    /* sendMessage 只在端内宿主可用，且必须由用户点击触发，这里不做任何自动调用 */
    if (app.mode !== 'host') return false;
    try {
      await app.sendMessage({ role: 'user', content: [{ type: 'text', text }] });
      return true;
    } catch {
      return false;
    }
  },
  chat: app.mode === 'host',
  async hosted() {
    if (app.mode === 'web') return (await probeWeb()).ok;
    return Promise.race<boolean>([
      app.ready.then(() => true).catch(() => false),
      new Promise<boolean>(resolve => {
        setTimeout(() => resolve(false), 3000);
      }),
    ]);
  },
  async needLogin() {
    if (app.mode !== 'web') return false;
    return probeWeb().then(state => state.login);
  },
};

(window as unknown as { __traeGame?: GameBridge }).__traeGame = bridge;

let gameBooted = false;

function startGame(): void {
  if (gameBooted || document.documentElement.dataset.boot === 'card') return;
  gameBooted = true;
  document.documentElement.dataset.boot = 'game';
  bootGame();
}

async function openApp(): Promise<void> {
  if (app.mode === 'host') {
    await app.callTool({ name: 'show_app', arguments: {} });
    return;
  }
  startGame();
}

cardController = createCardController({
  call: invoke,
  openApp,
});

function beginBySurface(): void {
  // 工具结果可能先于 ready 到达，此时卡片已经接管页面。
  if (document.documentElement.dataset.boot === 'card') return;

  const surface = document.documentElement.dataset.surface;
  if (app.mode === 'host' && surface !== 'panel') {
    document.documentElement.dataset.boot = 'card';
    cardController?.showWaiting();
  } else {
    startGame();
  }
}

void app.ready.then(beginBySurface).catch((error: unknown) => {
  console.error('[trae-bot-escape] 宿主初始化失败，按当前入口降级展示', error);
  if (document.documentElement.dataset.boot === 'card') return;
  if (app.mode === 'host') {
    document.documentElement.dataset.boot = 'card';
    cardController?.showWaiting('云端连接尚未就绪，可以先打开完整游戏。');
  } else {
    startGame();
  }
});
