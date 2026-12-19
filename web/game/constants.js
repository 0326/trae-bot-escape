import { ART } from "../assets.js";

export const inlineArt = { ...ART };
export const MONO = "'JetBrains Mono','SF Mono',ui-monospace,Menlo,monospace";
export const SIGN_FONT =
  "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,sans-serif";
/* 背景大厦的虚构广告位：名字 / 竖招牌部门 / 底层跑马灯 */
export const CITY_ADS = [
  ["摸鱼集团", "对齐部", "摸一会儿，需求不会跑"],
  ["拉齐一下", "拉通组", "本周对齐，下周拉通"],
  ["需求变更", "评审会", "改一下，很简单"],
  ["鸽了云", "交付部", "预计下周上线"],
  ["内卷无限", "增长部", "卷不动了，但还在卷"],
  ["炼丹炉", "大模型组", "炼丹一时爽，显存火葬场"],
  ["中间件搬运", "基础架构", "能跑就行"],
  ["重启科技", "运维部", "重启一下试试"],
  ["单测监测局", "质量部", "0.3%，稳定发挥"],
  ["已读不回", "客服部", "消息已送达"],
  ["404大厦", "迷路层", "你要找的楼层不存在"],
  ["面向对象", "不动产", "万物皆对象"],
];
/* 近景路牌广告语：每个 item 是一组列文案（1~2 列），空数组表示该广告位不投放 */
export const SIGN_ADS = [
  ["始终创业", "多元兼容"],
  ["坦诚清晰", "求真务实"],
  ["敢为极致", "共同成长"],
  ["今天的最高分", "是明天的最低要求"],
  ["既要结果", "也要过程"],
  ["我对你的期望", "是很高的"],
  ["拥抱变化", "保持热爱"],
  ["先对齐", "再动手"],
  ["向上生长", "向下扎根"],
  ["把复杂留给自己", "把简单留给用户"],
  ["长期主义", "延迟满足"],
  ["代码会撒谎", "数据不会"],
  [],
];

/* 三个阶段的天穹/霓虹配色：模块级常量，避免逐帧创建数组 */
export const STAGE_SKY = [
  ["#030811", "#071524", "#0c2b3d"],
  ["#100614", "#220c26", "#3b1636"],
  ["#040714", "#09102a", "#12204a"],
];
export const STAGE_NEON = [
  ["#2ef5d0", "#00a8ff"],
  ["#ff2e63", "#ff9e2c"],
  ["#38f9d7", "#9d4edd"],
];

/** 线性插值（模块级，避免热路径创建闭包） */
export const lerp = (a, b, t) => a + (b - a) * t;
/** RGB Hex 颜色线性插值（输出 6 位 #rrggbb，兼容现有 hex+alpha 拼接） */
export const hexRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const lerpHex = (a, b, t) => {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const ca = hexRgb(a),
    cb = hexRgb(b);
  const r = Math.round(lerp(ca[0], cb[0], t));
  const g = Math.round(lerp(ca[1], cb[1], t));
  const bl = Math.round(lerp(ca[2], cb[2], t));
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
};

/** 广告牌文案宽度缓存：按字体+文案只 measureText 一次，实际宽度按字号线性缩放 */
const TEXT_WIDTHS = new Map();
export function measuredWidth(g, weight, text, size) {
  const key = weight + "|" + text;
  let base = TEXT_WIDTHS.get(key);
  if (base === undefined) {
    g.font = weight + " 100px " + SIGN_FONT;
    base = g.measureText(text).width;
    TEXT_WIDTHS.set(key, base);
  }
  return (base * size) / 100;
}


export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const tau = 2 * Math.PI;
