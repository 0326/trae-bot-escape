/**
 * 游戏规则常量：客户端玩法与服务端校验共用同一份数值。
 * 任何影响「发布进度 / Token / 角色倍率」的数值改动都应该只改这里，避免两端漂移。
 */

/** 线上 Web 入口 origin：端内 ui:// 对话卡片拼接头像代理等绝对地址时使用 */
export const WEB_ORIGIN = 'https://traebot.traesite.cn';

export const GAME_CONFIG = {
  /** 发布目标距离（m） */
  goalMeters: 1000,
  /** 每个阶段对应的发布进度（m） */
  stageMeters: 100,
  /** 发布阶段总数（索引 0..9） */
  stageCount: 10,
  /** 初始 Token */
  initialTokens: 50,
  comboInterval: 10,
  flightCharge: 35,
  ringsPerFlight: 3,
  ringTokens: 5,
  duplicateShieldTokens: 5,
  perfectTurnTokens: 5,
  perfectDodgeTokens: 2,
  /** 免费复活补给 Token */
  reviveTokens: 50,
  /** 每秒 Token 消耗 */
  tokenDrainPerSec: 3,
  /** 撞击 Bug 扣除 Token */
  bugHitTokenCost: 10,
  /** 基础发布速度（m/s），即 100m / 60s */
  baseProgressSpeed: 100 / 60,
  /** 每阶段发布速度倍率 */
  progressAccel: 1.2,
  /** 每阶段视觉推进倍率 */
  visualAccel: 1.07,
  /** 角色速度倍率上限（开飞机 ×2） */
  maxCharacterSpeedMultiplier: 2,
  /** 角色 Token 消耗倍率上限（开飞机 ×1.5） */
  maxTokenDrainMultiplier: 1.5,
  /** 单局最长时长（秒），超过即视为异常会话 */
  maxRunSeconds: 900,
  /** 单局最短时长（秒），防秒交刷分 */
  minRunSeconds: 1.5,
  /** 客户端自报时长与服务器会话时长的容差（秒） */
  elapsedTolerance: 12,
} as const;

/**
 * Token 经济：钱包是账号级的累计余额（可跨局、可跨天），
 * 与单局内的「剩余 Token」是两套数值，互不覆盖。
 */
export const ECONOMY = {
  /** 新账号初始 Token 余额 */
  initialWallet: 100,
  /** 每局开始从钱包扣除的入场费 */
  runEntryCost: 50,
  /** 花 Token 复活一次的价格 */
  reviveCost: 50,
  /** 每日签到奖励 */
  checkinBase: 50,
  /** 签到记录保留天数（签到日历用） */
  checkinDays: 14,
  /** 完成 1000m 的额外奖励 */
  clearBonus: 50,
} as const;

/** 管理后台可见账号（克劳德申诉看板只对该 uid 显示入口） */
export const ADMIN_UID = '4255565519531212';

/** 使用一次即永久封禁的角色 id */
export const BAN_ONCE_CHARACTER = 'claude';

/** 角色解锁价格（Token），未列出的角色默认免费 */
export const CHARACTER_PRICES: Record<string, number> = {
  trae: 0,
  jet: 200,
  beta: 200,
  doubao: 150,
  seed: 150,
  deepseek: 200,
  gpt: 250,
  claude: 300,
};

/** 角色服务端校验数值：与前端 assets.js 保持一致 */
export type CharacterStats = {
  speedMultiplier: number;
  tokenDrainMultiplier: number;
  revives: number;
  comboBonus: number;
};

export const CHARACTER_STATS: Record<string, CharacterStats> = {
  trae: { speedMultiplier: 1, tokenDrainMultiplier: 1, revives: 0, comboBonus: 3 },
  jet: { speedMultiplier: 2, tokenDrainMultiplier: 1.5, revives: 0, comboBonus: 3 },
  beta: { speedMultiplier: 1, tokenDrainMultiplier: 1, revives: 1, comboBonus: 3 },
  doubao: { speedMultiplier: 1, tokenDrainMultiplier: 1, revives: 0, comboBonus: 10 },
  seed: { speedMultiplier: 1, tokenDrainMultiplier: 1, revives: 0, comboBonus: 3 },
  deepseek: { speedMultiplier: 1, tokenDrainMultiplier: 0.5, revives: 0, comboBonus: 3 },
  gpt: { speedMultiplier: 1.5, tokenDrainMultiplier: 1, revives: 0, comboBonus: 3 },
  claude: { speedMultiplier: 2, tokenDrainMultiplier: 1, revives: 0, comboBonus: 3 },
};

/**
 * 角色展示名与卡片图：分享页、分享文案与结算面板共用。
 * id 与 CHARACTER_STATS / web/assets.js 一致，卡片图对应 /assets/skins/<card>-card.webp。
 */
export const CHARACTER_LOOKS: Record<string, { name: string; card: string }> = {
  trae: { name: 'TRAE宝免费版', card: 'trae-runner' },
  jet: { name: '开飞机的 TRAE 宝', card: 'trae-jet' },
  beta: { name: '开贝塔的 TRAE 宝', card: 'trae-beta' },
  doubao: { name: '豆包姐', card: 'doubao' },
  seed: { name: 'SEED娘', card: 'seed' },
  deepseek: { name: '迪普西克', card: 'deepseek' },
  gpt: { name: '小龙娘', card: 'gpt' },
  claude: { name: '克劳德', card: 'claude' },
};

/** 分享限制：同一账号窗口内最多生成多少次分享快照（防刷分享数） */
export const SHARE_QUOTA = { windowMinutes: 10, max: 20 } as const;

/** 单局结算入账：本局剩余 Token 全额带回钱包，完成发布再加额外奖励 */
export function runReward(tokens: number, cleared: boolean): number {
  return Math.max(0, Math.floor(tokens)) + (cleared ? ECONOMY.clearBonus : 0);
}

/** 上海时区（UTC+8）的日期 key：YYYY-MM-DD，用于签到判定 */
export function dayKey(at: Date = new Date()): string {
  return new Date(at.getTime() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}

/** 某阶段下的发布推进速度（m/s） */
export function progressSpeedAt(stage: number, characterMultiplier = 1): number {
  const index = Math.max(0, Math.min(GAME_CONFIG.stageCount - 1, Math.floor(stage) || 0));
  return GAME_CONFIG.baseProgressSpeed * Math.pow(GAME_CONFIG.progressAccel, index) * characterMultiplier;
}

/** 走完指定发布距离所需的最短时间（秒），默认按最高角色倍率估算 */
export function minElapsedForDistance(
  distance: number,
  characterMultiplier: number = GAME_CONFIG.maxCharacterSpeedMultiplier,
): number {
  let left = Math.max(0, Math.min(GAME_CONFIG.goalMeters, distance));
  let stage = 0;
  let time = 0;
  while (left > 0 && stage < GAME_CONFIG.stageCount) {
    const span = Math.min(left, GAME_CONFIG.stageMeters);
    time += span / progressSpeedAt(stage, characterMultiplier);
    left -= span;
    stage += 1;
  }
  return time;
}

/** 给定服务端时长，理论可以完成的最大发布距离（m） */
export function maxDistanceForElapsed(
  elapsed: number,
  characterMultiplier: number = GAME_CONFIG.maxCharacterSpeedMultiplier,
): number {
  let stage = 0;
  let timeLeft = Math.max(0, elapsed);
  let distance = 0;
  while (stage < GAME_CONFIG.stageCount && distance < GAME_CONFIG.goalMeters) {
    const speed = progressSpeedAt(stage, characterMultiplier);
    const span = Math.min(GAME_CONFIG.stageMeters, GAME_CONFIG.goalMeters - distance);
    const need = span / speed;
    if (timeLeft < need) {
      distance += speed * timeLeft;
      break;
    }
    timeLeft -= need;
    distance += span;
    stage += 1;
  }
  return Math.min(GAME_CONFIG.goalMeters, distance);
}

export type TokenCapOptions = {
  perfects?: number;
  revived?: boolean;
  tokenDrainMultiplier?: number;
  speedMultiplier?: number;
  comboBonus?: number;
};

/** 以发布进度推算赛道投放量。暂停、网络延迟不会增加投放或扣减余额。 */
export function maxTokensForDistance(distance: number, options: TokenCapOptions = {}): number {
  const cfg = GAME_CONFIG;
  const speed = options.speedMultiplier ?? cfg.maxCharacterSpeedMultiplier;
  let activeSeconds = 0;
  let trackSeconds = 0;
  // 成绩按整米下取整。末档在无限模式下继续，以常数时间处理长局。
  for (let stage = 0; stage < cfg.stageCount; stage++) {
    const left = distance + 1 - stage * cfg.stageMeters;
    if (left <= 0) break;
    const span = stage === cfg.stageCount - 1 ? left : Math.min(left, cfg.stageMeters);
    const seconds = span / progressSpeedAt(stage, speed);
    activeSeconds += seconds;
    trackSeconds += seconds * speed * cfg.visualAccel ** stage;
  }

  // Ride.populate 每排 5 枚。最密的四排区段约需 6.48 个标准跑道秒，
  // 单排急弯至少 1.93 秒。计入飞行提速和跨区段的提前拾取余量。
  const travel = trackSeconds * 1.34;
  const pickups = 5 * (Math.ceil(travel * 0.62) + 2);
  const combos = Math.floor(pickups / cfg.comboInterval) * (options.comboBonus ?? 10);
  const rings = Math.floor(pickups / cfg.flightCharge) * cfg.ringsPerFlight * cfg.ringTokens;
  // 每三个区段至多投放一个护盾。完美过弯与普通完美闪避不重复记奖。
  // 每四段包含一次急弯和三段至少两排的普通弯，合计至少 15.26 秒。
  const turns = Math.ceil(travel * 4 / 15.26) + 1;
  const shields = Math.ceil(turns / 3) * cfg.duplicateShieldTokens;
  const perfects = Math.min(options.perfects ?? 0, turns + pickups / 5);
  const perfectTurns = Math.min(turns, perfects);
  const bonuses = perfectTurns * cfg.perfectTurnTokens
    + (perfects - perfectTurns) * cfg.perfectDodgeTokens;
  const base = cfg.initialTokens + ((options.revived ?? true) ? cfg.reviveTokens : 0);
  // 扣除进度必需的最低消耗，退回取整多算的一米及阶段切换误差。
  const drain = Math.max(0, activeSeconds - 1) * cfg.tokenDrainPerSec * (options.tokenDrainMultiplier ?? 0.5);
  return Math.ceil(base + pickups + combos + rings + shields + bonuses - drain);
}
