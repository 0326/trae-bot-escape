import type { SubmitScoreInput } from '../shared/schema.js';
import {
  CHARACTER_STATS,
  GAME_CONFIG,
  maxDistanceForElapsed,
  maxTokensForDistance,
  minElapsedForDistance,
  progressSpeedAt,
} from '../shared/config.js';

/** 单局最长时长（秒），超过即视为异常会话 */
export const MAX_RUN_SECONDS = GAME_CONFIG.maxRunSeconds;
/** 单局最短时长（秒），防秒交刷分 */
export const MIN_RUN_SECONDS = GAME_CONFIG.minRunSeconds;
/** 同一账号滑动窗口内的开局次数上限 */
export const RUN_QUOTA = { windowMinutes: 10, max: 40 };

export type RunAuditMeta = {
  character?: string;
  revived?: boolean;
  overtime?: boolean;
};

export type RuleResult =
  | { ok: true }
  | { ok: false; reason: string };

/**
 * 服务端权威校验：只依赖会话签发时间与 shared/config 中的玩法规则，
 * 客户端上报的每个数字都必须落在规则允许的区间内。
 */
export function checkRun(
  input: SubmitScoreInput,
  serverElapsedSeconds: number,
  meta?: RunAuditMeta,
): RuleResult {
  if (!Number.isFinite(serverElapsedSeconds) || serverElapsedSeconds < MIN_RUN_SECONDS) {
    return { ok: false, reason: 'run_too_short' };
  }
  if (!meta?.overtime && serverElapsedSeconds > MAX_RUN_SECONDS + 5) {
    return { ok: false, reason: 'run_too_long' };
  }
  // 加班允许暂停，推进和奖励校验只计算实际游戏时长。
  if (meta?.overtime) {
    if (input.elapsed == null || input.elapsed > serverElapsedSeconds + GAME_CONFIG.elapsedTolerance)
      return { ok: false, reason: 'elapsed_mismatch' };
    serverElapsedSeconds = Math.min(serverElapsedSeconds, input.elapsed);
  }
  if (
    typeof input.elapsed === 'number' &&
    Math.abs(input.elapsed - serverElapsedSeconds) > GAME_CONFIG.elapsedTolerance
  ) {
    return { ok: false, reason: 'elapsed_mismatch' };
  }

  const distance = input.distance;
  if (!Number.isFinite(distance) || distance < 0) {
    return { ok: false, reason: 'distance_invalid' };
  }

  // 发布距离封顶：进度条本身不会超过目标距离
  if (!meta?.overtime && distance > GAME_CONFIG.goalMeters) {
    return { ok: false, reason: 'distance_impossible' };
  }

  const stats = meta?.character ? CHARACTER_STATS[meta.character] : undefined;
  const speedMultiplier = stats?.speedMultiplier ?? GAME_CONFIG.maxCharacterSpeedMultiplier;

  // 时长下限：这段距离不可能比当前出战角色全速推进更短
  const tolerance = GAME_CONFIG.elapsedTolerance;
  const extra = Math.max(0, distance - GAME_CONFIG.goalMeters);
  const minimum = minElapsedForDistance(distance, speedMultiplier)
    + extra / progressSpeedAt(GAME_CONFIG.stageCount - 1, speedMultiplier);
  if (serverElapsedSeconds + tolerance < minimum) {
    return { ok: false, reason: 'speed_impossible' };
  }

  // 距离上限：服务端时长内最多能推进多远
  if (!meta?.overtime && distance > maxDistanceForElapsed(serverElapsedSeconds + tolerance, speedMultiplier) + 1) {
    return { ok: false, reason: 'speed_impossible' };
  }

  // 剩余 Token 上界：按出战角色连击/消耗与是否复活动态收紧
  const tokens = input.tokens ?? 0;
  const tokenCap = maxTokensForDistance(distance, {
    elapsed: serverElapsedSeconds,
    revived: meta?.revived,
    tokenDrainMultiplier: stats?.tokenDrainMultiplier,
    comboBonus: stats?.comboBonus,
  });
  if (!Number.isFinite(tokens) || tokens < 0 || tokens > tokenCap) {
    return { ok: false, reason: 'tokens_impossible' };
  }

  // 完美操作次数与服务端时长挂钩
  const perfects = input.perfects ?? 0;
  if (perfects > serverElapsedSeconds * 2 + 40) {
    return { ok: false, reason: 'perfects_impossible' };
  }

  // 阶段索引 0..stageCount-1，且不能超出当前距离可到达的阶段
  const stages = input.stages ?? 0;
  const stageCeiling = Math.min(
    GAME_CONFIG.stageCount - 1,
    Math.floor(distance / GAME_CONFIG.stageMeters),
  );
  if (!Number.isFinite(stages) || stages < 0 || stages > stageCeiling) {
    return { ok: false, reason: 'stages_impossible' };
  }

  return { ok: true };
}
