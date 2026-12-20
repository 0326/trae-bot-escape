const milestones = [
  [0, "加班新人"], [1, "自愿加班"], [3, "弹性下班"], [8, "公司栋梁"],
  [12, "夜班战神"], [24, "通宵达人"], [48, "工位常驻人口"],
  [72, "碳基生产力极限"], [100, "加班卷王"], [168, "公司就是我家"],
  [365, "人形服务器"], [996, "传说级牛马"],
];

export function shift(meters) {
  const hours = meters / 100;
  let i = 0;
  while (i + 1 < milestones.length && milestones[i + 1][0] <= hours) i++;
  const [at, title] = milestones[i];
  const next = milestones[i + 1]?.[0];
  return { at, title, next, progress: next ? (hours - at) / (next - at) : 1 };
}

export function shiftClock(meters) {
  const seconds = Math.floor(meters * 36);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, "0")).join(":");
}
