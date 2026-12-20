// 触屏笔记本也有 maxTouchPoints，不能仅凭这个值降低桌面画质。
export function mobileRenderer(nav, coarseOnly) {
  if (/Windows NT|CrOS/.test(nav.userAgent)) return false;
  return !!nav.userAgentData?.mobile || /Android|iPhone|iPad|iPod/.test(nav.userAgent)
    || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1)
    || coarseOnly;
}

export const fullQuality = { scale: 1, density: 1 };
const levels = [
  fullQuality,
  { scale: 0.84, density: 0.7 },
  { scale: 0.68, density: 0.4 },
];

export class FrameQuality {
  constructor() {
    this.level = 0;
    this.reset();
  }
  reset() {
    this.elapsed = this.frames = this.slow = this.fast = 0;
  }
  // 使用未被物理步长截断的 RAF 间隔，同时覆盖 GPU 与合成耗时。
  sample(ms) {
    if (ms <= 0 || !Number.isFinite(ms)) return null;
    this.elapsed += Math.min(ms, 100);
    this.frames++;
    if (this.elapsed < 1000) return null;
    const fps = this.frames * 1000 / this.elapsed;
    this.frames = this.elapsed = 0;
    this.slow = fps < 42 ? this.slow + 1 : 0;
    this.fast = fps > 54 ? this.fast + 1 : 0;
    if (this.slow >= 2 && this.level < levels.length - 1) this.level++;
    else if (this.fast >= 8 && this.level > 0) this.level--;
    else return null;
    this.reset();
    return levels[this.level];
  }
}
