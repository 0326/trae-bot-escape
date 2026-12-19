import { WEB_ORIGIN } from '../shared/config.js';
import type {
  ClaimResult,
  LeaderboardSelf,
  PublicProfile,
  ScoreEntry,
} from '../shared/schema.js';

export type CardCall = (
  name: string,
  args?: Record<string, unknown>,
) => Promise<unknown>;

export type CardController = {
  handleResult(result: unknown): void;
  showWaiting(message?: string): void;
};

type CardDeps = {
  call: CardCall;
  openApp: () => void | Promise<void>;
};

type LeaderboardData = {
  entries: ScoreEntry[];
  self?: LeaderboardSelf | null;
};

type CardKind = 'leaderboard' | 'claim' | 'profile';

type LastCard = {
  kind: CardKind;
  data: LeaderboardData | ClaimResult | PublicProfile;
};

type ButtonSpec = {
  action: string;
  label: string;
  variant?: 'primary' | 'ghost';
  disabled?: boolean;
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): UnknownRecord | null {
  return isRecord(value) ? value : null;
}

function numberValue(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function formatNumber(value: unknown): string {
  return Math.round(numberValue(value)).toLocaleString('zh-CN');
}

function initials(name: unknown): string {
  const text = stringValue(name).trim();
  return text ? Array.from(text)[0]?.toUpperCase() ?? '?' : '?';
}

function absoluteAvatar(avatar: string): string {
  return `${WEB_ORIGIN}/avatar?url=${encodeURIComponent(avatar)}`;
}

function extractContentMessage(content: unknown): string {
  if (typeof content === 'string' && content.trim()) {
    return content.trim();
  }
  if (Array.isArray(content)) {
    const text = content
      .map((item) => {
        if (typeof item === 'string') return item;
        if (isRecord(item) && typeof item.text === 'string') return item.text;
        return '';
      })
      .filter(Boolean)
      .join(' ')
      .trim();
    if (text) return text;
  }
  return '云端数据同步失败，请稍后重试。';
}

function unwrapToolResult(result: unknown): {
  isError: boolean;
  data: unknown;
  message: string;
} {
  const record = asRecord(result);
  if (!record) {
    return { isError: false, data: result, message: '' };
  }

  const nested = asRecord(record.result);
  const source = record.structuredContent !== undefined
    ? record
    : nested && nested.structuredContent !== undefined
      ? nested
      : record;

  const structured = source.structuredContent;
  const isError = source.isError === true;
  const data = structured !== undefined ? structured : source;
  const dataRecord = asRecord(data);
  const message = stringValue(dataRecord?.error)
    || stringValue(dataRecord?.message)
    || extractContentMessage(source.content);

  return { isError, data, message };
}

function detectKind(data: unknown): CardKind | null {
  const value = asRecord(data);
  if (!value) return null;
  if (Array.isArray(value.entries)) return 'leaderboard';
  if (typeof value.claimed === 'boolean' && typeof value.streak === 'number') {
    return 'claim';
  }
  if (typeof value.best === 'number' && typeof value.wallet === 'number' && Array.isArray(value.owned)) {
    return 'profile';
  }
  return null;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function card(className = ''): HTMLElement {
  return el('article', `tc-card${className ? ` ${className}` : ''}`);
}

function head(kicker: string, title: string, badge?: string): HTMLElement {
  const node = el('header', 'tc-head');
  const copy = el('div');
  copy.append(el('span', 'tc-kicker', kicker));
  copy.append(el('h2', 'tc-title', title));
  node.append(copy);
  if (badge) node.append(el('span', 'tc-badge', badge));
  return node;
}

function sub(text: string): HTMLElement {
  return el('p', 'tc-sub', text);
}

function stat(value: string, label: string): HTMLElement {
  const node = el('div', 'tc-stat');
  node.append(el('b', undefined, value));
  node.append(el('span', undefined, label));
  return node;
}

function grid(items: Array<[string, string]>): HTMLElement {
  const node = el('div', 'tc-grid');
  for (const [value, label] of items) node.append(stat(value, label));
  return node;
}

function button(spec: ButtonSpec): HTMLButtonElement {
  const node = el('button', `tc-btn${spec.variant ? ` ${spec.variant}` : ''}`, spec.label);
  node.type = 'button';
  node.dataset.action = spec.action;
  if (spec.disabled) node.disabled = true;
  return node;
}

function actions(specs: ButtonSpec[]): HTMLElement {
  const node = el('div', 'tc-actions');
  for (const spec of specs) node.append(button(spec));
  return node;
}

function errorBox(message: string): HTMLElement {
  return el('div', 'tc-error', message);
}

function buildAvatar(entry: { avatar?: string; nickname?: string }): HTMLElement {
  const box = el('span', 'tc-avatar');
  const fallback = el('span', 'tc-avatar-fallback', initials(entry.nickname));
  const raw = stringValue(entry.avatar).trim();

  if (!raw) {
    box.append(fallback);
    return box;
  }

  const img = document.createElement('img');
  img.alt = '';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => {
    img.remove();
    if (!box.querySelector('.tc-avatar-fallback')) box.append(fallback);
  }, { once: true });
  img.src = absoluteAvatar(raw);
  box.append(img);
  return box;
}

function buildScoreRow(entry: ScoreEntry, rank: number): HTMLElement {
  const row = el('div', `tc-row${entry.me ? ' is-me' : ''}`);
  row.append(el('span', 'tc-rank', String(rank)));
  row.append(buildAvatar(entry));

  const person = el('div', 'tc-person');
  person.append(el('div', 'tc-name', stringValue(entry.nickname).trim() || '匿名发布者'));
  const tokenText = entry.tokens === undefined ? '' : ` · ${formatNumber(entry.tokens)} T币`;
  person.append(el('div', 'tc-meta', `${entry.me ? '当前账号' : '云端飞行员'}${tokenText}`));
  row.append(person);

  const score = el('div', 'tc-score', `${formatNumber(entry.distance)}m`);
  score.append(el('small', undefined, entry.me ? 'ME' : 'DISTANCE'));
  row.append(score);
  return row;
}

function buildLeaderboard(data: LeaderboardData, error?: string): HTMLElement {
  const root = card();
  const self = data.self ?? null;
  root.append(head('CLOUD LEADERBOARD', '云端大神榜', self ? `我的 #${self.rank}` : 'TOP 100'));

  const entries = Array.isArray(data.entries) ? data.entries.slice(0, 5) : [];
  if (entries.length === 0) {
    root.append(el('div', 'tc-empty', '榜单还是空的。完成一局发布，成为第一位上榜的 TRAE 飞行员。'));
  } else {
    const list = el('div', 'tc-list');
    entries.forEach((entry, index) => list.append(buildScoreRow(entry, index + 1)));
    root.append(list);
  }

  if (self && !entries.some((entry) => entry.me)) {
    const selfEntry: ScoreEntry = {
      nickname: self.nickname,
      avatar: self.avatar,
      distance: self.distance,
      tokens: self.tokens,
      me: true,
    };
    const list = el('div', 'tc-list');
    list.append(buildScoreRow(selfEntry, self.rank));
    root.append(list);
  }

  root.append(actions([
    { action: 'refresh-board', label: '刷新榜单', variant: 'primary' },
    { action: 'open', label: '开始跑一局', variant: 'ghost' },
  ]));
  if (error) root.append(errorBox(error));
  return root;
}

function buildClaim(data: ClaimResult, error?: string): HTMLElement {
  const root = card();
  const claimed = data.claimed === true;
  root.append(head(
    'DAILY CHECK-IN',
    claimed ? '签到成功' : '今日已签到',
    `+${formatNumber(data.reward)}`,
  ));
  const title = root.querySelector('.tc-title');
  title?.classList.add(claimed ? 'is-good' : 'is-warn');
  root.append(sub(`连续签到 ${formatNumber(data.streak)} 天 · 当前钱包 ${formatNumber(data.wallet)} T币`));
  root.append(grid([
    [`+${formatNumber(data.reward)}`, '本次奖励'],
    [formatNumber(data.streak), '连续天数'],
    [formatNumber(data.wallet), '钱包余额'],
  ]));
  root.append(sub(`近 ${Array.isArray(data.days) ? data.days.length : 0} 天有签到记录，奖励由服务端发放。`));
  root.append(actions([
    { action: 'claim', label: claimed ? '今日已签到' : '领取今日奖励', variant: 'primary', disabled: claimed },
    { action: 'board', label: '大神榜', variant: 'ghost' },
    { action: 'open', label: '开一局', variant: 'ghost' },
  ]));
  if (error) root.append(errorBox(error));
  return root;
}

function buildProfile(data: PublicProfile, error?: string): HTMLElement {
  const root = card();
  const checkin = data.checkin ?? { last: '', streak: 0, days: [] };
  const owned = Array.isArray(data.owned) ? data.owned : [];
  root.append(head('PILOT PROFILE', '我的作战档案', `${owned.length} 角色`));
  root.append(grid([
    [`${formatNumber(data.best)}m`, '最远里程'],
    [formatNumber(data.runs), '总场次'],
    [formatNumber(data.wallet), 'T币钱包'],
    [formatNumber(data.tokens), '累计T币'],
    [formatNumber(data.perfects), '完美操作'],
    [`${formatNumber(checkin.streak)}天`, '连续签到'],
  ]));
  root.append(sub(`已解锁 ${owned.length} 个角色 · 近 ${Array.isArray(checkin.days) ? checkin.days.length : 0} 天有签到记录。`));
  root.append(actions([
    { action: 'claim', label: '每日签到', variant: 'primary' },
    { action: 'board', label: '查看大神榜', variant: 'ghost' },
    { action: 'open', label: '打开游戏', variant: 'ghost' },
  ]));
  if (error) root.append(errorBox(error));
  return root;
}

function buildWaiting(message = '正在读取云端数据…'): HTMLElement {
  const root = card('tc-waiting');
  root.append(head('TRAE BOT ESCAPE', '正在连接云端'));
  root.append(el('p', 'tc-sub', message));
  const skeleton = el('div', 'tc-waiting');
  skeleton.append(el('div', 'tc-skeleton w90'));
  skeleton.append(el('div', 'tc-skeleton w70'));
  skeleton.append(el('div', 'tc-skeleton w45'));
  root.append(skeleton);
  root.append(actions([{ action: 'open', label: '直接开跑', variant: 'primary' }]));
  return root;
}

function buildFatalError(message: string): HTMLElement {
  const root = card();
  root.append(head('CONNECTION ISSUE', '卡片同步失败'));
  root.append(errorBox(message));
  root.append(actions([{ action: 'open', label: '打开游戏', variant: 'primary' }]));
  return root;
}

export function createCardController(deps: CardDeps): CardController {
  const rootElement = document.getElementById('traeCardRoot');
  if (!rootElement) {
    return { handleResult() {}, showWaiting() {} };
  }
  const root: HTMLElement = rootElement;

  let busy = false;
  let last: LastCard | null = null;

  function activate(): void {
    document.documentElement.dataset.boot = 'card';
  }

  function render(node: HTMLElement): void {
    root.replaceChildren(node);
  }

  function syncBusyUi(): void {
    const current = root.querySelector('.tc-card');
    current?.classList.toggle('is-busy', busy);
    root.querySelectorAll('button').forEach((node) => {
      const buttonNode = node as HTMLButtonElement;
      if (buttonNode.dataset.action !== 'open') buttonNode.disabled = busy;
    });
  }

  function renderCurrent(error?: string): void {
    if (!last) {
      render(buildWaiting());
      return;
    }
    if (last.kind === 'leaderboard') {
      render(buildLeaderboard(last.data as LeaderboardData, error));
    } else if (last.kind === 'claim') {
      render(buildClaim(last.data as ClaimResult, error));
    } else {
      render(buildProfile(last.data as PublicProfile, error));
    }
    syncBusyUi();
  }

  function showError(message: string): void {
    activate();
    if (last) renderCurrent(message);
    else render(buildFatalError(message));
  }

  async function runTool(name: string): Promise<void> {
    if (busy) return;
    busy = true;
    syncBusyUi();
    try {
      const data = await deps.call(name);
      const kind = detectKind(data);
      if (!kind) throw new Error('工具返回的数据类型暂不支持展示。');
      last = { kind, data: data as LastCard['data'] };
      renderCurrent();
    } catch (error) {
      const message = error instanceof Error ? error.message : '操作失败，请稍后重试。';
      if (last) renderCurrent(message);
      else render(buildFatalError(message));
    } finally {
      busy = false;
      syncBusyUi();
    }
  }

  root.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest('button[data-action]');
    if (!(target instanceof HTMLButtonElement)) return;
    const action = target.dataset.action;

    if (action === 'open') {
      void Promise.resolve(deps.openApp()).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : '无法打开游戏面板。';
        showError(message);
      });
      return;
    }
    if (busy) return;
    if (action === 'refresh-board' || action === 'board') void runTool('get_leaderboard');
    if (action === 'claim') void runTool('claim_daily');
  });

  return {
    showWaiting(message = '正在读取云端数据…') {
      activate();
      render(buildWaiting(message));
    },
    handleResult(result: unknown) {
      if (document.documentElement.dataset.surface === 'panel') return;
      const parsed = unwrapToolResult(result);
      activate();

      if (parsed.isError) {
        showError(parsed.message);
        return;
      }

      const kind = detectKind(parsed.data);
      if (!kind) {
        render(buildWaiting('正在解析工具结果…'));
        return;
      }

      last = { kind, data: parsed.data as LastCard['data'] };
      renderCurrent();
    },
  };
}
