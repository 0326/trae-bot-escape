import { z } from "zod";
import { ECONOMY } from "./config.js";

/** 签到状态：last 为最近签到的日期 key（UTC+8），streak 为连续天数，days 为最近签到记录 */
export const checkinSchema = z.object({
  last: z.string().default(""),
  streak: z.number().default(0),
  days: z.array(z.string()).default([]),
});
export type CheckinState = z.infer<typeof checkinSchema>;

/** 旧存档里的脏值（null / NaN / 缺字段）一律回落成可用默认值，避免读取时直接抛错 */
const toWallet = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value)
    ? value
    : ECONOMY.initialWallet;

const toOwned = (value: unknown): string[] => {
  const list = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
  return list.length ? [...new Set(list)] : ["trae"];
};

const toCheckin = (value: unknown): CheckinState => {
  const raw = (
    value && typeof value === "object" ? value : {}
  ) as Partial<CheckinState>;
  return {
    last: typeof raw.last === "string" ? raw.last : "",
    streak:
      typeof raw.streak === "number" && Number.isFinite(raw.streak)
        ? raw.streak
        : 0,
    days: Array.isArray(raw.days)
      ? raw.days.filter((day): day is string => typeof day === "string")
      : [],
  };
};

export const profileSchema = z.object({
  best: z.number().catch(0),
  overtimeBest: z.number().optional(),
  runs: z.number().catch(0),
  tokens: z.number().catch(0),
  perfects: z.number().catch(0),
  lastPlayedAt: z.string().optional(),
  /** 可花费的累计 Token 余额 */
  wallet: z.preprocess(toWallet, z.number()),
  /** 已解锁的角色 id */
  owned: z.preprocess(toOwned, z.array(z.string())),
  checkin: z.preprocess(toCheckin, checkinSchema),
  /** 克劳德使用过一次后被永久封禁 */
  claudeBanned: z.boolean().catch(false),
  /** 管理员通过申诉解封的时间；有值即可正常使用克劳德 */
  claudeUnbannedAt: z.string().optional(),
});
export type PlayerProfile = z.infer<typeof profileSchema>;

/** 账号标记：克劳德封禁状态、解封时间与管理员身份（不落库，按账号实时计算） */
export const flagsSchema = z.object({
  claudeBanned: z.boolean(),
  /** 解封时间（ISO），用于角色展台备注 */
  claudeUnbannedAt: z.string().optional(),
  admin: z.boolean(),
});
export type PlayerFlags = z.infer<typeof flagsSchema>;

/** 个人档案对外输出：去掉内部标记，保持与原档案字段完全一致 */
export const publicProfileSchema = profileSchema.omit({
  claudeBanned: true,
  claudeUnbannedAt: true,
});
export type PublicProfile = z.infer<typeof publicProfileSchema>;

export const stateSchema = z.object({
  message: z.string().max(256).catch("发布大冒险 TRAE Ver."),
  profile: profileSchema,
});
export type AppState = z.infer<typeof stateSchema>;

export const initial: AppState = {
  message: "发布大冒险 TRAE Ver.",
  profile: {
    best: 0,
    runs: 0,
    tokens: 0,
    perfects: 0,
    wallet: ECONOMY.initialWallet,
    owned: ["trae"],
    checkin: { last: "", streak: 0, days: [] },
    claudeBanned: false,
  },
};

export const userSchema = z.object({
  uid: z.string(),
  nickname: z.string().optional(),
  avatar: z.string().optional(),
});

export const scoreEntrySchema = z.object({
  nickname: z.string().optional(),
  avatar: z.string().optional(),
  distance: z.number(),
  perfects: z.number().optional(),
  tokens: z.number().optional(),
  updatedAt: z.string().optional(),
  /** 该行是否属于当前登录账号 */
  me: z.boolean().optional(),
});
export type ScoreEntry = z.infer<typeof scoreEntrySchema>;

/** 当前登录用户的排名与最好成绩（未上榜时为 null） */
export const leaderboardSelfSchema = z.object({
  rank: z.number(),
  distance: z.number(),
  perfects: z.number().optional(),
  tokens: z.number(),
  nickname: z.string().optional(),
  avatar: z.string().optional(),
});
export type LeaderboardSelf = z.infer<typeof leaderboardSelfSchema>;

export const leaderboardSchema = z.object({
  entries: z.array(scoreEntrySchema),
  self: leaderboardSelfSchema.nullable().optional(),
});

export const runTicketSchema = z.object({
  runId: z.string(),
  /** 扣除入场费后的钱包余额 */
  wallet: z.number(),
});

/** 开局入参：角色由服务端校验归属与封禁状态 */
export const startRunSchema = z.object({
  overtime: z.boolean().optional(),
  character: z.string().min(1).max(32).optional(),
});

/** 克劳德封禁申诉 */
export const appealInputSchema = z.object({
  reason: z.string().max(200).optional(),
});
export const appealResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  /** 该账号累计申诉次数 */
  total: z.number().optional(),
});
export type AppealResult = z.infer<typeof appealResultSchema>;

export const appealEntrySchema = z.object({
  id: z.number(),
  uid: z.string(),
  nickname: z.string().optional(),
  reason: z.string().optional(),
  status: z.string(),
  createdAt: z.string(),
  /** 管理员通过申诉并解封的时间 */
  resolvedAt: z.string().optional(),
});
export const appealsSchema = z.object({
  entries: z.array(appealEntrySchema),
});
export type AppealEntry = z.infer<typeof appealEntrySchema>;

/** 管理员解封：按申诉记录 id 处理 */
export const resolveAppealSchema = z.object({
  id: z.number().int().positive(),
});
export const resolveAppealResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  uid: z.string().optional(),
  unbannedAt: z.string().optional(),
});
export type ResolveAppealResult = z.infer<typeof resolveAppealResultSchema>;

/** 管理员看板：是否管理员 + 申诉列表 */
export const adminViewSchema = z.object({
  admin: z.boolean(),
  entries: z.array(appealEntrySchema),
});
export type AdminView = z.infer<typeof adminViewSchema>;

/** 每日签到结果 */
export const claimResultSchema = z.object({
  claimed: z.boolean(),
  reward: z.number(),
  streak: z.number(),
  wallet: z.number(),
  /** 最近签到日期 key，供签到日历展示 */
  days: z.array(z.string()),
});
export type ClaimResult = z.infer<typeof claimResultSchema>;

/** 解锁角色 */
export const buyCharacterSchema = z.object({
  id: z.string().min(1).max(32),
});
export const buyResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  wallet: z.number(),
  owned: z.array(z.string()),
});
export type BuyResult = z.infer<typeof buyResultSchema>;

/** 花 Token 复活当前对局 */
export const reviveInputSchema = z.object({
  runId: z.string().min(8).max(64),
});
export const reviveResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  wallet: z.number(),
});
export type ReviveResult = z.infer<typeof reviveResultSchema>;

export const submitScoreSchema = z.object({
  runId: z.string().min(8).max(64),
  distance: z.number().int().min(0).max(2147483647),
  tokens: z.number().int().min(0).max(2147483647).optional(),
  perfects: z.number().int().min(0).max(2147483647).optional(),
  stages: z.number().int().min(0).max(2000).optional(),
  elapsed: z.number().min(0).max(2147483647).optional(),
});
export type SubmitScoreInput = z.infer<typeof submitScoreSchema>;

export const submitResultSchema = z.object({
  accepted: z.boolean(),
  rank: z.number().int().optional(),
  best: z.number().int().optional(),
  reason: z.string().optional(),
  /** 本局结算入账的 Token */
  reward: z.number().optional(),
  /** 结算后的钱包余额 */
  wallet: z.number().optional(),
});
export type SubmitResult = z.infer<typeof submitResultSchema>;

/** 分享类型：单局战报 / 大厅个人名片 */
export const shareInputSchema = z.object({
  kind: z.enum(['run', 'lobby']),
  /** kind=run 时必传：本局开局拿到的票据 id */
  runId: z.string().min(8).max(64).optional(),
});
export type ShareInput = z.infer<typeof shareInputSchema>;

/** 分享快照：服务端按已校验成绩生成，页面与分享页都只展示这里的数据 */
export const shareSnapshotSchema = z.object({
  kind: z.enum(['run', 'lobby']),
  mode: z.enum(['classic', 'overtime']),
  nickname: z.string(),
  character: z.string(),
  characterName: z.string(),
  /** 本局或最佳发布进度（m） */
  distance: z.number(),
  cleared: z.boolean(),
  tokens: z.number(),
  perfects: z.number(),
  elapsed: z.number(),
  /** 该模式全服名次；未上榜或名次不可信时缺省 */
  rank: z.number().optional(),
  classicRank: z.number().optional(),
  overtimeRank: z.number().optional(),
  overtimeBest: z.number().optional(),
  createdAt: z.string(),
});
export type ShareSnapshot = z.infer<typeof shareSnapshotSchema>;

export const shareResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string().optional(),
  shareId: z.string().optional(),
  url: z.string().optional(),
  snapshot: shareSnapshotSchema.optional(),
  /** 多套营销文案，前端可「换一句」轮换 */
  texts: z.array(z.string()).optional(),
});
export type ShareResult = z.infer<typeof shareResultSchema>;
