import { ART, SKIN_REGISTRY, CHARACTERS } from "./assets.js";
import {
  GAME_CONFIG,
  ECONOMY,
  CHARACTER_PRICES,
  runReward,
} from "../shared/config.js";
import { createComicIntro } from "./intro.js";

/**
 * 游戏本体启动入口。
 * 对话内联卡片（ui:// inline 卡片模式）下不启动游戏，由 cards.ts 接管渲染；
 * Global 面板与端外浏览器才调用 bootGame()。
 */
export function bootGame() {
  const inlineArt = { ...ART };
  const MONO = "'JetBrains Mono','SF Mono',ui-monospace,Menlo,monospace";
  const SIGN_FONT =
    "'PingFang SC','Hiragino Sans GB','Microsoft YaHei',system-ui,sans-serif";
  /* 背景大厦的虚构广告位：名字 / 竖招牌部门 / 底层跑马灯 */
  const CITY_ADS = [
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
  const SIGN_ADS = [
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
  const STAGE_SKY = [
    ["#030811", "#071524", "#0c2b3d"],
    ["#100614", "#220c26", "#3b1636"],
    ["#040714", "#09102a", "#12204a"],
  ];
  const STAGE_NEON = [
    ["#2ef5d0", "#00a8ff"],
    ["#ff2e63", "#ff9e2c"],
    ["#38f9d7", "#9d4edd"],
  ];

  /** 线性插值（模块级，避免热路径创建闭包） */
  const lerp = (a, b, t) => a + (b - a) * t;
  /** RGB Hex 颜色线性插值（输出 6 位 #rrggbb，兼容现有 hex+alpha 拼接） */
  const hexRgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const lerpHex = (a, b, t) => {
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
  function measuredWidth(g, weight, text, size) {
    const key = weight + "|" + text;
    let base = TEXT_WIDTHS.get(key);
    if (base === undefined) {
      g.font = weight + " 100px " + SIGN_FONT;
      base = g.measureText(text).width;
      TEXT_WIDTHS.set(key, base);
    }
    return (base * size) / 100;
  }

  ("use strict");
  // Live cyberpunk synthwave score & procedural arcade SFX engine.
  class Score {
    constructor() {
      this.ctx = null;
      this.active = false;
      this.enabled = true;
      this.beat = 0;
      this.idx = 0;
      this.last = 0;
      this.lastLow = 0;
      this.next = 0;
      this.pulse = 0;
    }
    wake(enable) {
      this.enabled = enable;
      if (!enable) {
        if (this.ctx) this.ctx.suspend().catch(() => {});
        return;
      }
      if (!this.ctx)
        try {
          const Context = window.AudioContext || window.webkitAudioContext;
          const ctx = (this.ctx = new Context());
          /* 主总线：动态压缩防削波 + 赛博空间回声总线 */
          this.comp = ctx.createDynamicsCompressor();
          this.comp.threshold.value = -16;
          this.comp.knee.value = 18;
          this.comp.ratio.value = 6;
          this.comp.attack.value = 0.004;
          this.comp.release.value = 0.14;
          this.mix = ctx.createGain();
          this.mix.gain.value = 0.54;
          this.comp.connect(this.mix);
          this.mix.connect(ctx.destination);

          this.delay = ctx.createDelay(0.5);
          this.delay.delayTime.value = 0.135;
          this.delayFilt = ctx.createBiquadFilter();
          this.delayFilt.type = "lowpass";
          this.delayFilt.frequency.value = 2400;
          this.delayFb = ctx.createGain();
          this.delayFb.gain.value = 0.22;
          this.delayWet = ctx.createGain();
          this.delayWet.gain.value = 0.2;
          this.delay.connect(this.delayFilt);
          this.delayFilt.connect(this.delayFb);
          this.delayFb.connect(this.delay);
          this.delayFilt.connect(this.delayWet);
          this.delayWet.connect(this.comp);

          /* 悬浮引擎声（低通滤波锯齿波，未来感低频嗡鸣） */
          this.engine = ctx.createOscillator();
          this.engine.type = "sawtooth";
          this.engine.frequency.value = 56;
          this.engineFilt = ctx.createBiquadFilter();
          this.engineFilt.type = "lowpass";
          this.engineFilt.frequency.value = 260;
          this.engineFilt.Q.value = 3.2;
          this.motor = ctx.createGain();
          this.motor.gain.value = 0;
          this.engine.connect(this.engineFilt);
          this.engineFilt.connect(this.motor);
          this.motor.connect(this.comp);
          this.engine.start();

          /* 双噪声缓冲：白噪声（军鼓/踩镲/电弧）+ 粉红滤波噪声（风声/气浪/撞击） */
          const sr = ctx.sampleRate;
          this.whiteBuf = ctx.createBuffer(1, Math.floor(sr * 1.5), sr);
          const wd = this.whiteBuf.getChannelData(0);
          for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;

          this.pinkBuf = ctx.createBuffer(1, Math.floor(sr * 2), sr);
          const pd = this.pinkBuf.getChannelData(0);
          let b0 = 0,
            b1 = 0,
            b2 = 0;
          for (let i = 0; i < pd.length; i++) {
            const w = Math.random() * 2 - 1;
            b0 = 0.997 * b0 + w * 0.029;
            b1 = 0.985 * b1 + w * 0.032;
            b2 = 0.95 * b2 + w * 0.048;
            pd[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.06) * 2.4));
          }

          const wave = ctx.createBufferSource();
          wave.buffer = this.pinkBuf;
          wave.loop = true;
          this.breezeFilt = ctx.createBiquadFilter();
          this.breezeFilt.type = "bandpass";
          this.breezeFilt.frequency.value = 640;
          this.breezeFilt.Q.value = 0.9;
          this.breeze = ctx.createGain();
          this.breeze.gain.value = 0;
          wave.connect(this.breezeFilt);
          this.breezeFilt.connect(this.breeze);
          this.breeze.connect(this.comp);
          wave.start();
        } catch {
          this.ctx = null;
          return;
        }
      if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
    }
    /* 通用滤波合成器：支持滤波器包络、失谐与空间回声发送 */
    synth(f, opt = {}) {
      if (!this.enabled || !this.ctx) return;
      const c = this.ctx,
        t = c.currentTime + (opt.when || 0),
        dur = opt.dur || 0.22,
        vol = opt.vol ?? 0.12;
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = opt.type || "triangle";
      o.frequency.setValueAtTime(Math.max(20, f), t);
      if (opt.detune) o.detune.setValueAtTime(opt.detune, t);
      if (opt.bend)
        o.frequency.exponentialRampToValueAtTime(
          Math.max(20, opt.bend),
          t + dur * 0.82,
        );
      const atk = Math.min(opt.attack ?? 0.006, dur * 0.4);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      let node = o;
      if (opt.filter) {
        const fl = c.createBiquadFilter();
        fl.type = opt.filterType || "lowpass";
        fl.frequency.setValueAtTime(opt.filter, t);
        if (opt.filterEnd)
          fl.frequency.exponentialRampToValueAtTime(
            Math.max(40, opt.filterEnd),
            t + dur * 0.85,
          );
        if (opt.q) fl.Q.value = opt.q;
        node.connect(fl);
        node = fl;
      }
      node.connect(g);
      g.connect(this.comp);
      if (opt.wet && this.delay) {
        const send = c.createGain();
        send.gain.value = opt.wet;
        g.connect(send);
        send.connect(this.delay);
      }
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    /* 2-OP FM 金属/晶莹合成器：适合 Token 收集、雷达锁定、倒计时提示 */
    fm(freq, opt = {}) {
      if (!this.enabled || !this.ctx) return;
      const c = this.ctx,
        t = c.currentTime + (opt.when || 0),
        dur = opt.dur || 0.24,
        vol = opt.vol ?? 0.11;
      const car = c.createOscillator(),
        mod = c.createOscillator(),
        mg = c.createGain(),
        g = c.createGain();
      car.type = "sine";
      mod.type = "sine";
      car.frequency.setValueAtTime(Math.max(20, freq), t);
      mod.frequency.setValueAtTime(Math.max(20, freq * (opt.ratio || 2)), t);
      if (opt.bend) {
        car.frequency.exponentialRampToValueAtTime(
          Math.max(20, opt.bend),
          t + dur * 0.8,
        );
        mod.frequency.exponentialRampToValueAtTime(
          Math.max(20, opt.bend * (opt.ratio || 2)),
          t + dur * 0.8,
        );
      }
      const idx = opt.index ?? 180;
      mg.gain.setValueAtTime(idx, t);
      mg.gain.exponentialRampToValueAtTime(0.01, t + dur * 0.72);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + (opt.attack ?? 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      mod.connect(mg);
      mg.connect(car.frequency);
      car.connect(g);
      g.connect(this.comp);
      if (opt.wet && this.delay) {
        const send = c.createGain();
        send.gain.value = opt.wet;
        g.connect(send);
        send.connect(this.delay);
      }
      car.start(t);
      mod.start(t);
      car.stop(t + dur + 0.02);
      mod.stop(t + dur + 0.02);
    }
    /* 滤波噪声爆发：踩镲、军鼓、换道气流、护盾火花、电击故障 */
    noise(opt = {}) {
      if (!this.enabled || !this.ctx) return;
      const c = this.ctx,
        t = c.currentTime + (opt.when || 0),
        dur = opt.dur || 0.16,
        vol = opt.vol ?? 0.12;
      const s = c.createBufferSource();
      s.buffer = opt.white ? this.whiteBuf : this.pinkBuf;
      s.playbackRate.value = opt.rate || 1;
      const fl = c.createBiquadFilter();
      fl.type = opt.type || "bandpass";
      fl.frequency.setValueAtTime(opt.freq || 1200, t);
      if (opt.freqEnd)
        fl.frequency.exponentialRampToValueAtTime(
          Math.max(40, opt.freqEnd),
          t + dur * 0.85,
        );
      fl.Q.value = opt.q ?? 1.1;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(
        vol,
        t + Math.min(opt.attack ?? 0.008, dur * 0.35),
      );
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(fl);
      fl.connect(g);
      g.connect(this.comp);
      if (opt.wet && this.delay) {
        const send = c.createGain();
        send.gain.value = opt.wet;
        g.connect(send);
        send.connect(this.delay);
      }
      s.start(t);
      s.stop(t + dur + 0.02);
    }
    /* 赛博合成波底鼓：低频下潜 + 紧实瞬态敲击 */
    kick(when = 0, vol = 0.28, f0 = 148, f1 = 42, dur = 0.19) {
      this.synth(f0, { dur, vol, when, type: "sine", bend: f1, attack: 0.002 });
      this.synth(520, {
        dur: 0.024,
        vol: vol * 0.24,
        when,
        type: "triangle",
        bend: 72,
        attack: 0.001,
      });
    }
    play(s, o) {
      if (!this.enabled || !this.ctx) return;
      const t = this.ctx.currentTime;
      const arp = (
        notes,
        gap = 0.065,
        vol = 0.12,
        type = "triangle",
        wet = 0.22,
      ) =>
        notes.forEach((n, i) => {
          this.synth(n, {
            dur: 0.32,
            vol,
            when: i * gap,
            type,
            filter: 3200,
            filterEnd: 900,
            wet,
          });
        });
      switch (s) {
        case "countdown": {
          const step = Number(o) || 3;
          const base = step === 3 ? 440 : step === 2 ? 554.37 : 659.25;
          this.kick(0, 0.22, 124, 44, 0.16);
          this.fm(base, {
            ratio: 2,
            index: 240,
            dur: 0.34,
            vol: 0.16,
            wet: 0.3,
          });
          this.synth(base * 0.5, {
            dur: 0.28,
            vol: 0.08,
            type: "sawtooth",
            filter: 1400,
            filterEnd: 420,
          });
          this.noise({
            dur: 0.08,
            vol: 0.06,
            white: true,
            type: "highpass",
            freq: 3600,
          });
          break;
        }
        case "go":
          this.kick(0, 0.32, 165, 42, 0.24);
          this.noise({
            dur: 0.48,
            vol: 0.16,
            type: "bandpass",
            freq: 420,
            freqEnd: 2600,
            q: 1.4,
            wet: 0.25,
          });
          [440, 554.37, 659.25, 880].forEach((n, i) => {
            this.synth(n, {
              dur: 0.52,
              vol: 0.11,
              when: i * 0.028,
              type: "sawtooth",
              filter: 3600,
              filterEnd: 1100,
              detune: i % 2 ? -6 : 6,
              wet: 0.35,
            });
            this.fm(n * 2, {
              ratio: 1.5,
              index: 140,
              dur: 0.38,
              vol: 0.06,
              when: i * 0.028,
              wet: 0.3,
            });
          });
          break;
        case "tap":
          this.fm(880, {
            ratio: 2.5,
            index: 120,
            dur: 0.075,
            vol: 0.09,
            bend: 1180,
          });
          this.noise({
            dur: 0.025,
            vol: 0.035,
            white: true,
            type: "highpass",
            freq: 4200,
          });
          break;
        case "checkin":
          [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
            this.fm(n, {
              ratio: 2,
              index: 160,
              dur: 0.32,
              vol: 0.12,
              when: i * 0.07,
              wet: 0.28,
            });
          });
          break;
        case "unlock":
          this.noise({
            dur: 0.42,
            vol: 0.12,
            type: "bandpass",
            freq: 600,
            freqEnd: 3200,
            q: 1.2,
          });
          arp(
            [392, 493.88, 587.33, 783.99, 987.77, 1174.66],
            0.055,
            0.11,
            "sawtooth",
            0.32,
          );
          this.fm(1567.98, {
            ratio: 2,
            index: 220,
            dur: 0.48,
            vol: 0.1,
            when: 0.28,
            wet: 0.35,
          });
          break;
        case "begin":
          arp([523.25, 659.25, 783.99, 1046.5], 0.06, 0.1, "triangle", 0.25);
          break;
        case "stage":
          this.noise({
            dur: 0.35,
            vol: 0.11,
            type: "bandpass",
            freq: 520,
            freqEnd: 2800,
            q: 1.3,
          });
          [587.33, 739.99, 880, 1174.66].forEach((n, i) => {
            this.fm(n, {
              ratio: 2,
              index: 150,
              dur: 0.36,
              vol: 0.11,
              when: i * 0.06,
              wet: 0.32,
            });
            this.synth(n * 0.5, {
              dur: 0.32,
              vol: 0.06,
              when: i * 0.06,
              type: "sawtooth",
              filter: 2200,
              filterEnd: 700,
            });
          });
          break;
        case "catch": {
          if (t - this.last < 0.055) break;
          if (t - this.last > 0.82) this.idx = 0;
          this.last = t;
          const scale = [
            659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98, 1760,
          ];
          const f = scale[this.idx++ % scale.length];
          this.fm(f, { ratio: 2, index: 130, dur: 0.24, vol: 0.11, wet: 0.22 });
          this.synth(f * 2, {
            dur: 0.12,
            vol: 0.035,
            when: 0.012,
            type: "sine",
          });
          break;
        }
        case "combo":
          [880, 1108.73, 1318.51, 1760].forEach((n, i) =>
            this.fm(n, {
              ratio: 2,
              index: 180,
              dur: 0.28,
              vol: 0.1,
              when: i * 0.045,
              wet: 0.28,
            }),
          );
          break;
        case "swoop":
          this.noise({
            dur: 0.14,
            vol: 0.12,
            type: "bandpass",
            freq: 780,
            freqEnd: 2400,
            q: 1.6,
          });
          this.synth(320, {
            dur: 0.11,
            vol: 0.05,
            type: "triangle",
            bend: 560,
          });
          break;
        case "leap":
          this.synth(230, {
            dur: 0.24,
            vol: 0.14,
            type: "triangle",
            bend: 740,
          });
          this.fm(460, {
            ratio: 1.5,
            index: 90,
            dur: 0.18,
            vol: 0.06,
            bend: 920,
          });
          this.noise({
            dur: 0.18,
            vol: 0.09,
            type: "bandpass",
            freq: 640,
            freqEnd: 2200,
            q: 1.2,
          });
          break;
        case "dip":
          this.noise({
            dur: 0.26,
            vol: 0.14,
            type: "bandpass",
            freq: 1500,
            freqEnd: 260,
            q: 1.5,
          });
          this.synth(270, {
            dur: 0.19,
            vol: 0.08,
            type: "sawtooth",
            bend: 92,
            filter: 950,
            filterEnd: 220,
          });
          break;
        case "land":
          this.kick(0, 0.14, 116, 46, 0.11);
          this.noise({ dur: 0.08, vol: 0.07, type: "lowpass", freq: 420 });
          break;
        case "perfect":
          this.fm(1174.66, {
            ratio: 2,
            index: 160,
            dur: 0.22,
            vol: 0.11,
            wet: 0.26,
          });
          this.fm(1760, {
            ratio: 2,
            index: 190,
            dur: 0.38,
            vol: 0.13,
            when: 0.065,
            wet: 0.34,
          });
          break;
        case "clear":
          this.synth(680, { dur: 0.09, vol: 0.045, type: "sine", bend: 1040 });
          break;
        case "smash":
          /* 克劳德粉碎障碍：低频撞击 + 赛博玻璃脆裂 + 高频数字碎屑 */
          this.synth(150, {
            dur: 0.14,
            vol: 0.14,
            type: "triangle",
            bend: 48,
          });
          this.fm(820, {
            ratio: 2.75,
            index: 340,
            dur: 0.16,
            vol: 0.11,
            wet: 0.22,
          });
          this.noise({ dur: 0.13, vol: 0.09, f: 2400, band: true, q: 1.8 });
          break;
        case "ring":
          this.fm(1046.5, {
            ratio: 1.5,
            index: 200,
            dur: 0.34,
            vol: 0.13,
            wet: 0.35,
          });
          this.fm(1567.98, {
            ratio: 2,
            index: 160,
            dur: 0.42,
            vol: 0.11,
            when: 0.05,
            wet: 0.38,
          });
          break;
        case "shield":
          this.synth(280, {
            dur: 0.36,
            vol: 0.11,
            type: "sawtooth",
            bend: 560,
            filter: 500,
            filterEnd: 3400,
            q: 3.5,
            wet: 0.25,
          });
          this.fm(880, {
            ratio: 1.5,
            index: 150,
            dur: 0.36,
            vol: 0.1,
            when: 0.08,
            wet: 0.3,
          });
          break;
        case "block":
          this.fm(520, {
            ratio: 2.76,
            index: 480,
            dur: 0.24,
            vol: 0.16,
            bend: 260,
            wet: 0.2,
          });
          this.noise({
            dur: 0.16,
            vol: 0.15,
            white: true,
            type: "bandpass",
            freq: 2400,
            freqEnd: 700,
            q: 2,
          });
          break;
        case "magnet":
          this.synth(360, {
            dur: 0.32,
            vol: 0.1,
            type: "sine",
            bend: 720,
            wet: 0.2,
          });
          this.synth(540, {
            dur: 0.32,
            vol: 0.08,
            when: 0.05,
            type: "triangle",
            bend: 1080,
            wet: 0.25,
          });
          break;
        case "bonus":
          this.fm(987.77, {
            ratio: 2,
            index: 150,
            dur: 0.22,
            vol: 0.12,
            wet: 0.25,
          });
          this.fm(1479.98, {
            ratio: 2,
            index: 180,
            dur: 0.34,
            vol: 0.13,
            when: 0.07,
            wet: 0.3,
          });
          break;
        case "boost":
          this.noise({
            dur: 0.52,
            vol: 0.18,
            type: "bandpass",
            freq: 500,
            freqEnd: 3800,
            q: 1.1,
            wet: 0.22,
          });
          this.synth(170, {
            dur: 0.44,
            vol: 0.14,
            type: "sawtooth",
            bend: 880,
            filter: 900,
            filterEnd: 4200,
            q: 2.2,
          });
          break;
        case "launch":
          this.noise({
            dur: 0.95,
            vol: 0.22,
            type: "bandpass",
            freq: 360,
            freqEnd: 4200,
            q: 1.2,
            wet: 0.3,
          });
          arp(
            [440, 554.37, 659.25, 880, 1108.73, 1318.51, 1760],
            0.06,
            0.12,
            "sawtooth",
            0.35,
          );
          break;
        case "warning":
          this.fm(740, { ratio: 1.5, index: 120, dur: 0.12, vol: 0.13 });
          this.fm(987.77, {
            ratio: 1.5,
            index: 140,
            dur: 0.18,
            vol: 0.14,
            when: 0.1,
          });
          break;
        case "lock":
          this.fm(1046.5, { ratio: 2, index: 140, dur: 0.14, vol: 0.12 });
          this.fm(1567.98, {
            ratio: 2,
            index: 160,
            dur: 0.22,
            vol: 0.11,
            when: 0.055,
            wet: 0.25,
          });
          break;
        case "wrong":
          this.synth(210, {
            dur: 0.16,
            vol: 0.14,
            type: "square",
            bend: 104,
            filter: 1100,
            filterEnd: 320,
          });
          this.synth(152, {
            dur: 0.16,
            vol: 0.1,
            when: 0.03,
            type: "sawtooth",
            bend: 84,
            filter: 900,
          });
          break;
        case "turn":
          this.noise({
            dur: 0.46,
            vol: 0.2,
            type: "bandpass",
            freq: 1200,
            freqEnd: 2600,
            q: 1.3,
          });
          this.synth(320, {
            dur: 0.28,
            vol: 0.07,
            type: "sawtooth",
            bend: 165,
            filter: 1200,
            filterEnd: 360,
          });
          if (o && o.perfect)
            arp([880, 1108.73, 1318.51, 1760], 0.055, 0.11, "triangle", 0.32);
          break;
        case "exit":
          this.noise({
            dur: 0.22,
            vol: 0.1,
            type: "bandpass",
            freq: 1400,
            freqEnd: 600,
            q: 1.2,
          });
          break;
        case "hit": {
          const kind = o && o.kind;
          this.kick(0, 0.3, 145, 38, 0.22);
          if (kind === "crab") {
            /* P1 BUG：高频故障电击 + 故障失真下降 */
            this.synth(360, {
              dur: 0.2,
              vol: 0.14,
              type: "square",
              bend: 96,
              filter: 2200,
              filterEnd: 340,
            });
            this.synth(240, {
              dur: 0.18,
              vol: 0.11,
              when: 0.05,
              type: "sawtooth",
              bend: 72,
              filter: 1600,
              filterEnd: 240,
            });
            this.noise({
              dur: 0.2,
              vol: 0.16,
              white: true,
              type: "bandpass",
              freq: 2800,
              freqEnd: 600,
              q: 2.2,
            });
          } else {
            /* 临时需求 / 断连：沉重闷响撞击 + 金属脆响 */
            this.synth(180, {
              dur: 0.3,
              vol: 0.18,
              type: "sawtooth",
              bend: 46,
              filter: 820,
              filterEnd: 160,
            });
            this.fm(260, {
              ratio: 2.3,
              index: 320,
              dur: 0.18,
              vol: 0.12,
              bend: 88,
            });
            this.noise({
              dur: 0.26,
              vol: 0.18,
              type: "lowpass",
              freq: 950,
              freqEnd: 180,
            });
          }
          break;
        }
        case "raid":
          this.synth(68, {
            dur: 0.78,
            vol: 0.18,
            type: "sawtooth",
            bend: 196,
            filter: 320,
            filterEnd: 1400,
            q: 4,
          });
          this.synth(102, {
            dur: 0.68,
            vol: 0.11,
            when: 0.12,
            type: "sawtooth",
            bend: 260,
            filter: 420,
            filterEnd: 1600,
            q: 3.5,
          });
          this.noise({
            dur: 0.58,
            vol: 0.14,
            type: "bandpass",
            freq: 340,
            freqEnd: 1100,
            q: 1.4,
          });
          break;
        case "caught":
          this.kick(0, 0.34, 150, 32, 0.34);
          this.noise({
            dur: 0.52,
            vol: 0.22,
            type: "lowpass",
            freq: 1600,
            freqEnd: 140,
          });
          this.synth(280, {
            dur: 0.56,
            vol: 0.18,
            type: "sawtooth",
            bend: 38,
            filter: 1400,
            filterEnd: 120,
            q: 2.5,
          });
          [493.88, 415.3, 329.63, 220].forEach((n, i) => {
            this.synth(n, {
              dur: 0.38,
              vol: 0.11,
              when: i * 0.11,
              type: "triangle",
              filter: 1800,
              filterEnd: 360,
              wet: 0.25,
            });
          });
          break;
        case "victory":
          this.kick(0, 0.3, 160, 44, 0.22);
          this.kick(0.34, 0.26, 160, 44, 0.22);
          this.noise({
            dur: 0.65,
            vol: 0.14,
            type: "bandpass",
            freq: 500,
            freqEnd: 3600,
            q: 1.1,
            wet: 0.25,
          });
          [440, 554.37, 659.25, 880, 987.77, 1108.73, 1318.51, 1760].forEach(
            (n, i) => {
              this.synth(n, {
                dur: 0.55,
                vol: 0.11,
                when: i * 0.075,
                type: "sawtooth",
                filter: 3400,
                filterEnd: 1200,
                detune: i % 2 ? -5 : 5,
                wet: 0.35,
              });
              this.fm(n, {
                ratio: 2,
                index: 140,
                dur: 0.42,
                vol: 0.07,
                when: i * 0.075,
                wet: 0.32,
              });
            },
          );
          break;
        case "revive-ask":
          this.fm(523.25, {
            ratio: 1.5,
            index: 140,
            dur: 0.2,
            vol: 0.12,
            wet: 0.22,
          });
          this.fm(392, {
            ratio: 1.5,
            index: 140,
            dur: 0.3,
            vol: 0.12,
            when: 0.13,
            wet: 0.25,
          });
          break;
        case "revive":
          this.noise({
            dur: 0.6,
            vol: 0.16,
            type: "bandpass",
            freq: 360,
            freqEnd: 3200,
            q: 1.2,
            wet: 0.25,
          });
          arp(
            [523.25, 659.25, 783.99, 1046.5, 1318.51],
            0.07,
            0.13,
            "sawtooth",
            0.34,
          );
          break;
        case "overclock":
          this.noise({
            dur: 0.52,
            vol: 0.16,
            type: "bandpass",
            freq: 520,
            freqEnd: 3400,
            q: 1.3,
          });
          this.synth(247, {
            dur: 0.36,
            vol: 0.13,
            type: "sawtooth",
            bend: 988,
            filter: 900,
            filterEnd: 3800,
          });
          arp([440, 659.25, 880], 0.06, 0.1, "triangle", 0.26);
          break;
        case "lowToken":
          if (t - this.lastLow < 1.4) break;
          this.lastLow = t;
          this.fm(698.46, { ratio: 1.5, index: 90, dur: 0.09, vol: 0.07 });
          this.fm(587.33, {
            ratio: 1.5,
            index: 90,
            dur: 0.11,
            vol: 0.065,
            when: 0.09,
          });
          break;
        case "end":
          arp([493.88, 440, 329.63, 293.66], 0.13, 0.09, "triangle", 0.28);
          break;
        default:
          arp([659.25, 880, 1318.51], 0.055, 0.1, "triangle", 0.22);
      }
    }
    run(active) {
      this.active = active;
      if (!this.ctx) return;
      if (active) {
        this.next = this.ctx.currentTime + 0.03;
        this.pulse = 0;
        if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      } else this.motor.gain.setTargetAtTime(0, this.ctx.currentTime, 0.043);
      this.breeze.gain.setTargetAtTime(
        active ? 0.052 : 0,
        this.ctx.currentTime,
        0.08,
      );
    }
    /* 页面关闭：停引擎并关闭 AudioContext，避免旧页面继续出声 */
    destroy() {
      this.active = false;
      this.enabled = false;
      try {
        if (this.engine) this.engine.stop();
      } catch {}
      try {
        if (this.ctx && this.ctx.state !== "closed") this.ctx.close();
      } catch {}
      this.ctx = null;
      this.engine = null;
      this.motor = null;
      this.breeze = null;
    }
    // Driving cyberpunk synthwave BGM: punchy drums, resonant saw bass, offbeat stabs, and delayed lead.
    update(r) {
      if (!this.active || !this.enabled || !this.ctx || r.reason) return;
      const now = this.ctx.currentTime;
      const close = Math.max(r.danger, r.threat);
      this.engine.frequency.setTargetAtTime(
        52 +
          r.speed * 1.48 +
          close * 18 +
          12 * r.pursuit +
          3 * Math.sin(r.clock * 8.6),
        now,
        0.07,
      );
      this.engineFilt.frequency.setTargetAtTime(
        220 + r.speed * 7 + close * 260,
        now,
        0.08,
      );
      this.motor.gain.setTargetAtTime(
        0.014 + close * 0.062 + r.pursuit * 0.022,
        now,
        0.084,
      );
      if (close > 0.55 && (!this.pulse || now > this.pulse)) {
        this.pulse = now + 0.68 - close * 0.26;
        this.synth(108, { dur: 0.14, vol: 0.16, type: "sine", bend: 52 });
        this.synth(96, {
          dur: 0.13,
          vol: 0.11,
          when: 0.13,
          type: "sine",
          bend: 42,
        });
      }
      if (this.next < now - 0.17 || !this.next) this.next = now;
      if (this.next > now + 0.093) return;
      const i = this.beat++ % 128,
        k = i % 16;
      const base = [45, 41, 48, 43, 45, 41, 43, 40][i >> 4],
        third = base === 45 ? 3 : 4;
      const shift = [0, 2, -2][r.stage % 3];
      const hz = (n) => 440 * Math.pow(2, (n + shift - 69) / 12);
      const when = Math.max(0, this.next - now),
        accent = r.air || r.surge > 0.15;
      const lead = [
        76, 0, 72, 76, 79, 0, 81, 0, 77, 0, 76, 72, 69, 0, 0, 0, 72, 0, 76, 79,
        84, 0, 83, 81, 79, 0, 74, 0, 71, 74, 0, 0, 81, 0, 79, 76, 72, 0, 76, 0,
        77, 0, 76, 72, 69, 0, 72, 76, 79, 0, 74, 79, 83, 0, 81, 79, 76, 0, 71,
        0, 68, 71, 0, 0,
      ];
      const eighth = k % 2 === 0;
      /* 底鼓（4/4 节拍 + 11 拍切分） */
      if (k % 4 === 0 || k === 11)
        this.kick(when, k % 4 === 0 ? 0.24 : 0.11, 148, 44, 0.17);
      /* 电子军鼓（带高频脆裂噪声 + 鼓腔） */
      if (k === 4 || k === 12) {
        this.noise({
          dur: 0.12,
          vol: 0.12,
          when,
          white: true,
          type: "bandpass",
          freq: 2200,
          q: 0.9,
          wet: 0.15,
        });
        this.synth(196, {
          dur: 0.09,
          vol: 0.09,
          when,
          type: "triangle",
          bend: 118,
        });
      }
      /* 踩镲（高频白噪声，开闭交替） */
      if (eighth || accent) {
        this.noise({
          dur: k % 4 === 2 ? 0.062 : 0.032,
          vol: eighth ? 0.045 : 0.022,
          when,
          white: true,
          type: "highpass",
          freq: 7400,
          q: 0.8,
        });
      }
      /* 赛博锯齿贝斯（滤波包络 + 八度跳跃） */
      if ([0, 2, 3, 6, 8, 10, 12, 14].includes(k)) {
        const f = hz(base + (k === 6 || k === 14 ? 7 : k === 3 ? 12 : 0));
        this.synth(f, {
          dur: 0.21,
          vol: 0.115,
          when,
          type: "sawtooth",
          filter: accent ? 1450 : 960,
          filterEnd: 260,
          q: 2.6,
        });
        this.synth(f * 0.5, { dur: 0.22, vol: 0.095, when, type: "sine" });
      }
      /* 反拍合成器铺底和弦 */
      if (k % 4 === 2 || k === 15) {
        for (const n of [12, 12 + third, 19]) {
          this.synth(hz(base + n), {
            dur: 0.15,
            vol: 0.034,
            when,
            type: "sawtooth",
            filter: 1900,
            filterEnd: 650,
            wet: 0.18,
          });
        }
      }
      /* 霓虹主旋律（双振失谐 + 空间回声） */
      if (eighth && lead[i / 2]) {
        const f = hz(lead[i / 2]);
        this.synth(f, {
          dur: 0.25,
          vol: 0.068,
          when,
          type: "sawtooth",
          detune: -5,
          filter: 2800,
          filterEnd: 920,
          wet: 0.26,
        });
        this.synth(f, {
          dur: 0.23,
          vol: 0.042,
          when,
          type: "triangle",
          detune: 6,
          wet: 0.2,
        });
      }
      this.next += 15 / (136 + Math.max(0, r.speed - 17) * 1.35 + close * 9);
      this.breezeFilt.frequency.setTargetAtTime(
        accent ? 1180 : 640 + r.speed * 12,
        now,
        0.15,
      );
      this.breeze.gain.setTargetAtTime(
        (accent ? 0.115 : 0.055) + 0.018 * Math.sin(r.clock * 0.92),
        now,
        0.15,
      );
    }
  }

  ("use strict");
  // One race along a succession of straights and quarter-circle piers.
  class Ride {
    static goalMeters = GAME_CONFIG.goalMeters;
    static initialTokens = GAME_CONFIG.initialTokens;
    static reviveTokens = GAME_CONFIG.reviveTokens;
    static tokenDrainPerSec = GAME_CONFIG.tokenDrainPerSec;
    static bugHitTokenCost = GAME_CONFIG.bugHitTokenCost;
    static stageMeters = GAME_CONFIG.stageMeters;
    static stageCount = GAME_CONFIG.stageCount;
    static baseProgressSpeed = GAME_CONFIG.baseProgressSpeed;
    static stretch = 334;
    static goal = 28;
    static glide = 2.65;
    static radius = 9.6;
    static arcLength = (Math.PI / 2) * Ride.radius;
    static areas = [
      "代码提交",
      "打包构建",
      "Lint 门禁",
      "测试回归",
      "预发部署",
      "全量压测",
      "灰度放量",
      "流程切换",
      "全量冲刺",
      "线上观测",
    ];
    static stageLabel(idx) {
      const i = Math.max(
        0,
        Math.min(Ride.stageCount - 1, Ride.areas.length - 1, idx | 0),
      );
      return "SEC " + String(i + 1).padStart(2, "0") + " " + Ride.areas[i];
    }
    static cruise(z) {
      return 17.6 + 10.3 * (1 - Math.exp(-z / 680));
    }
    constructor(signal = () => {}, random = Math.random, options = {}) {
      this.emit = signal;
      this.rand = random;
      /* 角色被动：速度倍率、Token 消耗倍率与复活次数在开局时确定 */
      this.char = options.char || CHARACTERS[0];
      this.speedMultiplier = Math.max(0.25, this.char.speedMultiplier || 1);
      this.tokenDrainMultiplier = Math.max(
        0.25,
        this.char.tokenDrainMultiplier || 1,
      );
      this.maxRevives = this.revives = this.char.revives || 0;
      this.revived = 0;
      this.comboBonus = this.char.comboBonus || 3;
      this.autoMagnet = !!this.char.autoMagnet;
      this.ignoreP1Bug = !!this.char.ignoreP1Bug;
      this.ignoreBox = !!this.char.ignoreBox;
      /* 赛道超频：每满 60 秒速度再乘 1.2，难度递增 */
      this.tier = 0;
      this.speedTier = 1;
      this.pace = this.speedMultiplier * this.speedTier;
      Object.assign(this, {
        meters: 0,
        progressMeters: 0,
        clock: 0,
        speed: 17.6 * this.pace,
        step: 0,
        fish: 0,
        tokens: Ride.initialTokens,
        streak: 0,
        record: 0,
        charge: 0,
        shield: !!this.char.startShield,
        magnet: 0,
        lane: 0,
        x: 0,
        lean: 0,
        jump: 0,
        jumpT: 0,
        duck: 0,
        fold: 0,
        bump: 0,
        next: 0,
        glide: 0,
        alt: 0,
        guard: 0,
        slow: 0,
        chainT: 0,
        stage: 0,
        queue: 0,
        stop: false,
        lastLane: 0,
        stunt: 0,
        land: 0,
        note: 0,
        items: [],
        rings: [],
        ringCount: 0,
        turns: [],
        turned: 0,
        perfects: 0,
        gap: 3.4,
        chaserX: -0.82,
        pursuit: 0,
        nextRush: 11.4,
        raids: 0,
        wrong: 0,
        skid: 0,
        surge: 0,
        danger: 0,
        shake: 0,
        caught: 0,
        reason: "",
        victory: false,
        finishAnnounced: false,
        section: 0,
        heading: 0,
        lastPattern: "",
        previous: null,
        recovery: 0,
        awaiting: 0,
      });
      this.intro();
      this.populate();
    }
    get air() {
      return this.glide > 0;
    }
    get corner() {
      return this.turns[0];
    }
    get prompt() {
      const c = this.corner;
      return !!c && !c.started && c.z - this.meters <= c.lead;
    }
    get threat() {
      return Math.max(0, Math.min(1, (7.3 - this.gap) / 5.8));
    }
    get banking() {
      const c = this.corner;
      if (!c?.started) return 0;
      return (
        c.dir *
        Math.sin(Math.PI * Math.min(1, (this.meters - c.z) / Ride.arcLength))
      );
    }
    item(kind, z, lane, y = 0) {
      this.items.push({ kind, z, lane, y, used: false });
    }
    coins(z, lane, n = 5, sep = 3.1) {
      for (let j = 0; j < n; j++) this.item("fish", z + j * sep, lane);
    }
    arc(z, lane) {
      for (let j = -2; j <= 2; j++)
        this.item(
          "fish",
          z + j * 2.83,
          lane,
          1.41 * (1 - Math.pow(j / 2.28, 2)),
        );
    }
    bend(z, dir, lead) {
      /* 弯道提示距离按当前速度倍率放大，保证超频后仍有同样的反应时间 */
      this.turns.push({
        z,
        dir,
        lead: lead * this.pace,
        taken: false,
        started: false,
        grace: 0,
        perfect: false,
        alerted: false,
      });
      this.next = z + Ride.arcLength;
    }
    intro() {
      const lane = this.rand() > 0.5 ? 1 : -1;
      this.coins(6, 0, 3, 3.5);
      this.coins(20, lane, 5, 3.2);
      for (const l of [-1, 0, 1]) if (l !== lane) this.item("stack", 34, l);
      this.arc(60, lane);
      for (const l of [-1, 0, 1]) this.item("crab", 60, l);
      this.coins(73, lane, 4, 3.3);
      this.bend(98, -lane, 30);
      this.item("gate", 138, 0);
      this.coins(131, lane, 4);
      this.item("stack", 167, lane);
      this.item("stack", 167, -lane);
      this.coins(157, 0, 5);
      this.item("buoy", 176, 0);
      this.item("gap", 194, 0);
      this.arc(194, 0);
      this.bend(234, lane, 29);
    }
    pattern(z, difficulty) {
      const rand = this.rand;
      const otherSide = this.lastLane === 0 ? (rand() < 0.5 ? -1 : 1) : 0;
      let lane = rand() < 0.81 ? otherSide : this.lastLane;
      let other = [-1, 0, 1].filter((x) => x !== lane);
      if (rand() < 0.5) other.reverse();
      let options = [
        "slalom",
        "slalom",
        "duck",
        "low",
        "mixed",
        "gap",
        "hop",
        "gate",
        "dash",
      ];
      let k = options[Math.floor(rand() * options.length)];
      if (this.lastPattern === k) k = k === "slalom" ? "low" : "slalom";
      this.lastPattern = k;
      switch (k) {
        case "slalom":
          for (let i of other) this.item("stack", z, i);
          this.coins(z - 9, lane, 5);
          break;
        case "mixed":
          this.item("stack", z, other[0]);
          this.item("arch", z, other[1]);
          this.item("box", z, lane);
          this.arc(z, lane);
          break;
        case "duck":
          this.item("arch", z, lane);
          this.item("stack", z, other[0]);
          this.item(difficulty > 0.4 ? "stack" : "crab", z, other[1]);
          this.coins(z - 6, lane, 5);
          break;
        case "gate":
          this.item("gate", z, 0);
          this.coins(z - 6, lane, 5);
          break;
        case "low":
          for (let l of [-1, 0, 1])
            this.item(rand() < 0.55 ? "box" : "crab", z, l);
          this.arc(z, lane);
          break;
        case "hop":
          this.item("stack", z, lane);
          this.item("box", z, other[1]);
          lane = other[0];
          this.coins(z - 7, lane, 5);
          break;
        case "dash":
          this.item("boost", z, lane);
          this.coins(z - 8, lane, 5);
          this.item("stack", z, other[0]);
          this.item("crab", z, other[1]);
          break;
        case "gap":
          this.item("gap", z, 0);
          this.arc(z, lane);
          break;
      }
      this.lastLane = lane;
    }
    populate() {
      const r = this.rand;
      /* 终点冲刺直道：最后 150m 不再生成障碍与弯道，只铺金币，让 1000m 终点清晰可见 */
      const finishLine = Ride.goalMeters - 150;
      while (this.next < this.meters + 172) {
        if (this.next >= finishLine) {
          this.next += 24;
          if (this.next < Ride.goalMeters - 8) this.coins(this.next, 0, 4, 3.2);
          continue;
        }
        let n = ++this.section,
          speed = Ride.cruise(this.next),
          diff = Math.min(1, this.next / 1200);
        const prev = this.turns[this.turns.length - 1]?.dir || 1;
        let dir = r() < 0.66 ? -prev : prev;
        // A pair of tight opposite corners interleaved with longer obstacle sections.
        if (n % 4 === 2) {
          this.coins(this.next + 6, 0, 5, 3.4);
          this.bend(
            this.next + speed * (1.7 - diff * 0.31),
            -prev,
            speed * (1.12 - diff * 0.19),
          );
          continue;
        }
        let rows = 2 + Math.floor(r() * 3);
        let z = this.next + speed * (1.46 - 0.2 * diff);
        for (let i = 0; i < rows; i++) {
          this.pattern(z, diff);
          if (i === 0 && n % 3 !== 0)
            this.item(n % 3 === 1 ? "magnet" : "buoy", z + 9, this.lastLane);
          if (i + 1 < rows) z += speed * (1.34 - 0.325 * diff + r() * 0.202);
        }
        let lead = speed * (1.37 - 0.32 * diff);
        this.bend(z + lead + speed * 0.59, dir, lead);
      }
      this.items.sort((a, b) => a.z - b.z);
    }
    act(action) {
      if (this.stop || this.reason) return;
      if (action === "left" || action === "right") {
        const sign = action === "left" ? -1 : 1;
        if (this.prompt) {
          let c = this.corner;
          if (c.taken) return;
          if (c.dir === sign) {
            c.taken = true;
            c.perfect = c.z - this.meters <= this.speed * 0.58 && c.grace === 0;
            this.wrong = 0;
            this.emit("lock", c);
          } else {
            this.wrong = 0.24;
            this.emit("wrong");
          }
          return;
        }
        const next = Math.max(-1, Math.min(1, this.lane + sign));
        if (next !== this.lane) {
          this.lane = next;
          this.emit("swoop");
        }
      } else if (action === "jump") {
        if (this.air) {
          this.stunt = 0.52;
          return;
        }
        if (this.jumpT > 0) {
          if (this.jumpT > 0.55) this.queue = 0.2;
          return;
        }
        this.jumpT = 0.001;
        this.duck = 0;
        this.queue = 0;
        this.emit("leap");
      } else if (action === "duck") {
        if (this.air) return;
        if (this.jumpT > 0) this.land = 0.19;
        this.jumpT = 0;
        this.jump = 0;
        this.queue = 0;
        this.duck = 0.79;
        this.emit("dip");
      }
    }
    gainToken(n) {
      this.fish += n;
      this.tokens += n;
    }
    distance(delta) {
      this.gap = Math.min(12, Math.max(0, this.gap + delta));
    }
    collect(o) {
      o.used = true;
      switch (o.kind) {
        case "fish":
          this.gainToken(1);
          this.streak++;
          this.chainT = 3.3;
          this.record = Math.max(this.record, this.streak);
          this.emit("catch", o);
          if (this.streak % 10 === 0) {
            this.gainToken(this.comboBonus);
            this.distance(0.65);
            this.emit("combo", this.streak);
          }
          if (!this.air && ++this.charge >= Ride.goal) {
            this.charge = 0;
            this.glide = Ride.glide;
            this.duck = 0;
            this.jumpT = 0;
            this.jump = 0;
            this.rings = [];
            let lane = this.lane;
            for (let j = 0; j < 3; j++) {
              lane = lane === 0 ? (this.rand() < 0.5 ? -1 : 1) : 0;
              const z =
                this.meters + (0.84 + j * 1.07) * Ride.cruise(this.meters);
              if (
                this.turns.some(
                  (b) => z > b.z - b.lead - 5 && z < b.z + Ride.arcLength + 5,
                )
              )
                continue;
              this.rings.unshift({ z, lane, taken: false });
            }
            this.emit("launch");
          }
          break;
        case "buoy":
          if (this.shield) {
            this.gainToken(5);
            this.emit("bonus");
          } else {
            this.shield = true;
            this.emit("shield");
          }
          break;
        case "magnet":
          this.magnet = 5;
          this.emit("magnet");
          break;
        case "boost":
          this.surge = 1.35;
          this.distance(1.05);
          this.emit("boost");
          break;
      }
    }
    hit(o) {
      if (this.guard > 0 || this.air || this.reason) return;
      if (this.ignoreP1Bug && o.kind === "crab") {
        o.smashed = true;
        this.shake = Math.max(this.shake, 0.16);
        this.emit("smash", o);
        return;
      }
      if (this.ignoreBox && (o.kind === "box" || o.kind === "stack")) {
        o.smashed = true;
        this.shake = Math.max(this.shake, 0.16);
        this.emit("smash", o);
        return;
      }
      if (this.shield) {
        this.shield = false;
        this.guard = 0.66;
        this.shake = 0.12;
        this.emit("block");
        return;
      }
      this.guard = 0.79;
      this.slow = 0.87;
      this.bump = 0.43;
      this.shake = 0.38;
      this.streak = 0;
      this.queue = 0;
      this.surge = 0;
      this.pursuit = 0;
      this.distance(o.kind === "gap" ? -5 : -4.3);
      this.tokens = Math.max(0, this.tokens - Ride.bugHitTokenCost);
      this.emit("hit", o);
      if (this.tokens <= 0) {
        this.lose("token");
        return;
      }
      if (this.gap <= 0.15) this.lose("caught");
    }
    lose(why) {
      if (this.reason || this.awaiting) return;
      /* 复活不再免费：先把对局挂起，由界面确认是否花 Token 复活 */
      if (this.revives > 0) {
        this.revives--;
        this.revived++;
        this.awaiting = why;
        this.emit("revive-ask", why);
        return;
      }
      this.reason = why;
      if (why !== "token") this.gap = 0;
      this.bump = 0.42;
      this.shake = 0.49;
      this.glide = 0;
      this.emit("caught", why);
    }
    /** 付费复活成功：回满追击距离、补给 Token 并给一层护盾 */
    revive() {
      if (!this.awaiting) return;
      this.awaiting = 0;
      this.gap = 6.3;
      this.tokens = Math.max(this.tokens, Ride.reviveTokens);
      this.shield = true;
      this.guard = 1.15;
      this.slow = 0;
      this.bump = 0.4;
      this.shake = 0.44;
      this.danger = 0.3;
      this.glide = 0;
      this.streak = 0;
      this.pursuit = 0;
      this.surge = 0;
      this.emit("revive");
    }
    /** 放弃复活：按原本的阵亡原因结束本局 */
    decline() {
      const why = this.awaiting || "caught";
      this.awaiting = 0;
      this.reason = why;
      if (why !== "token") this.gap = 0;
      this.bump = 0.42;
      this.shake = 0.49;
      this.glide = 0;
      this.emit("caught", why);
    }
    turn(dt) {
      let c = this.corner;
      if (!c) return;
      if (this.prompt && !c.alerted) {
        c.alerted = true;
        this.emit("warning", c);
      }
      if (this.meters < c.z) return;
      if (!c.started) {
        if (!c.taken) {
          this.meters = c.z;
          c.grace += dt;
          if (c.grace < 0.204) return;
          if (!this.shield) {
            this.lose("turn");
            return;
          }
          this.shield = false;
          this.emit("block");
          c.taken = true;
        }
        c.started = true;
        this.skid = 0.55;
        this.turned++;
        if (c.perfect) {
          this.perfects++;
          this.gainToken(5);
          this.distance(1.65);
          this.surge = 1.28;
        } else if (!c.grace) this.distance(0.33);
        this.emit("turn", c);
      }
      if (this.meters >= c.z + Ride.arcLength) {
        this.previous = this.turns.shift();
        this.heading += (c.dir * Math.PI) / 2;
        this.emit("exit", c);
      }
    }
    tick(dt) {
      if (this.stop || this.awaiting || dt <= 0) return;
      this.clock += dt;
      for (const key of [
        "slow",
        "bump",
        "guard",
        "glide",
        "duck",
        "chainT",
        "land",
        "queue",
        "stunt",
        "shake",
        "skid",
        "surge",
        "wrong",
        "recovery",
        "pursuit",
      ])
        this[key] = Math.max(0, this[key] - dt);
      if (this.reason) {
        this.caught = Math.min(1, this.caught + dt * 1.17);
        this.speed *= Math.exp(-dt * 8);
        this.chaserX +=
          (this.x - 0.28 - this.chaserX) * (1 - Math.exp(-dt * 10));
        this.alt *= Math.exp(-dt * 10);
        this.jump *= Math.exp(-dt * 8);
        if (this.caught >= 1) {
          this.stop = true;
          this.emit("end", this.reason);
        }
        return;
      }
      if (!this.air) this.magnet = Math.max(0, this.magnet - dt);
      if (!this.chainT) this.streak = 0;
      /* 双轨速度：发布进度按 10 阶段×100m 推进（初始 100m/60s，每 100m 加快 1.2×），视觉跑道平滑提速 */
      const curStage = Math.min(
        Ride.stageCount - 1,
        Math.floor(this.progressMeters / Ride.stageMeters),
      );
      const progressSpeed =
        Ride.baseProgressSpeed *
        Math.pow(GAME_CONFIG.progressAccel, curStage) *
        this.speedMultiplier;
      this.progressMeters += progressSpeed * dt;
      const nextStage = Math.min(
        Ride.stageCount - 1,
        Math.floor(this.progressMeters / Ride.stageMeters),
      );
      if (nextStage > this.stage) {
        this.stage = nextStage;
        this.tier = nextStage;
        this.speedTier = Math.pow(GAME_CONFIG.visualAccel, nextStage);
        this.pace = this.speedMultiplier * this.speedTier;
        this.emit(
          "stage",
          Ride.stageLabel(nextStage) +
            " · 推进 ×" +
            Math.pow(GAME_CONFIG.progressAccel, nextStage).toFixed(2),
        );
      }
      this.alt +=
        ((this.air ? 1 : 0) - this.alt) *
        (1 - Math.exp(-dt * (this.air ? 6 : 9)));
      this.fold += ((this.duck ? 1 : 0) - this.fold) * (1 - Math.exp(-dt * 26));
      let cruise = Ride.cruise(this.meters) * this.pace;
      let k =
        1 + Math.max(this.alt * 0.34, this.surge * 0.135) - this.slow * 0.53;
      if (this.prompt && !this.corner.taken) k = Math.min(k, 1.07);
      if (this.corner?.started) k = Math.min(k, 0.99);
      this.speed += (cruise * k - this.speed) * (1 - Math.exp(-dt * 10));
      this.meters += this.speed * dt;
      /* TOKEN 消耗模式：每秒固定消耗 Token（飞行员为 1.5 倍） */
      this.tokens = Math.max(
        0,
        this.tokens - dt * Ride.tokenDrainPerSec * this.tokenDrainMultiplier,
      );
      if (this.tokens <= 0) {
        this.lose("token");
        return;
      }
      /* 发布最后一公里：发布进度到达 1000m 视为发布成功 */
      if (this.progressMeters >= Ride.goalMeters) {
        this.progressMeters = Ride.goalMeters;
        this.reason = "clear";
        this.victory = true;
        this.caught = 1;
        this.stop = true;
        this.emit("victory");
        this.emit("end", "clear");
        return;
      }
      this.step += dt * (this.air ? 1.17 : this.speed * 0.081);
      if (this.meters + 126 > this.next) this.populate();
      this.turn(dt);
      if (this.reason) return;
      /* 进入终点冲刺段：清掉前方障碍与弯道，切直线赛道并提示终点站 */
      if (
        !this.finishAnnounced &&
        this.progressMeters >= Ride.goalMeters - 150
      ) {
        this.finishAnnounced = true;
        this.items = this.items.filter(
          (it) =>
            it.used ||
            it.z <= this.meters ||
            it.kind === "fish" ||
            it.kind === "boost",
        );
        this.turns = this.turns.filter(
          (t) => t.taken || t.z <= this.meters || t.z > Ride.goalMeters,
        );
        this.emit("finish-zone");
      }
      // The captain reacts a beat behind the rider and closes hard after a collision.
      this.chaserX += (this.x - this.chaserX) * (1 - Math.exp(-dt * 3.2));
      // A fresh burst from the captain breaks long safe stretches. It cannot end a run by itself.
      if (
        this.clock >= this.nextRush &&
        !this.air &&
        !this.prompt &&
        !this.corner.started &&
        this.gap >= 6.4
      ) {
        this.pursuit = 2.95;
        this.raids++;
        this.nextRush = this.clock + 11.3 + (this.raids % 3) * 1.62;
        this.emit("raid");
      }
      if (this.pursuit > 0) {
        const power = Math.min(1, (2.95 - this.pursuit) * 3.9);
        const gain = Math.min(
          Math.max(0, this.gap - 2.35),
          dt * 3.88 * power * this.pace,
        );
        this.distance(-gain);
      }
      const escape =
        this.clock < 1.81
          ? 2.65
          : this.gap > 7.7
            ? -0.73
            : this.gap < 6.6
              ? 0.29
              : 0;
      /* 追逐距离的增减按速度倍率同步，保证高速角色的相对难度一致 */
      this.distance(
        dt *
          (escape - 3.12 * this.slow + this.alt * 1.55 + this.surge * 0.64) *
          this.pace,
      );
      if (this.gap < 0.16) {
        this.lose("caught");
        return;
      }
      this.danger += (this.threat - this.danger) * (1 - Math.exp(-dt * 9));
      const diff = this.lane - this.x;
      /* 换道横向速度随速度倍率缩放，高速角色依然保持同样的操控手感 */
      const lateral = 10.3 * this.pace;
      let dx =
        Math.sign(diff) *
        Math.min(
          Math.abs(diff) * (1 - Math.exp(-28 * dt * this.pace)),
          dt * lateral,
        );
      this.x += dx;
      this.lean += (dx / dt / lateral - this.lean) * (1 - Math.exp(-dt * 14));
      if (this.jumpT) {
        this.jumpT += dt;
        let u = Math.min(1, this.jumpT / 0.757);
        this.jump = 1.932 * 4 * u * (1 - u);
        if (u === 1) {
          this.jumpT = 0;
          this.land = 0.166;
          this.emit("land");
          if (this.queue) this.act("jump");
        }
      }
      if (this.air) {
        for (const ring of this.rings) {
          if (
            !ring.taken &&
            Math.abs(ring.z - this.meters) < 1.4 &&
            Math.abs(ring.lane - this.x) < 0.55
          ) {
            this.gainToken(5);
            this.ringCount++;
            ring.taken = true;
            this.emit("ring", ring);
          }
        }
      }
      if (!this.air && this.alt > 0.31) this.guard = Math.max(this.guard, 0.51);
      while (this.items.length && this.items[0].z < this.meters - 14)
        this.items.shift();
      for (const o of this.items) {
        if (o.used) continue;
        let dz = o.z - this.meters;
        if (dz > 4) break;
        let same = Math.abs(o.lane - this.x) < 0.5;
        if (o.kind === "fish") {
          if (dz < -0.91) {
            o.used = true;
            continue;
          }
          if (
            ((this.magnet || this.autoMagnet || this.air) && dz < 2.5) ||
            (same && dz < 0.9 && this.jump > o.y - 0.83)
          )
            this.collect(o);
          continue;
        }
        if (["magnet", "buoy", "boost"].includes(o.kind)) {
          if (dz < 0.95 && dz > -0.69 && (same || this.air)) this.collect(o);
          continue;
        }
        if (dz > 0.25 || dz < -1.1) continue;
        o.used = true;
        if (!same && o.kind !== "gate" && o.kind !== "gap") continue;
        if (this.air) continue;
        const bar = o.kind === "arch" || o.kind === "gate";
        const clear = bar
          ? this.duck > 0
          : o.kind !== "stack" && this.jump > (o.kind === "gap" ? 0.71 : 0.49);
        if (clear) {
          const perfect = bar
            ? this.duck >= 0.325 && this.duck <= 0.668
            : this.jumpT > 0.235 && this.jumpT < 0.54;
          if (perfect) {
            this.perfects++;
            this.gainToken(2);
            this.distance(0.87);
            this.emit("perfect", o);
          } else {
            this.distance(0.23);
            this.emit("clear", o);
          }
        } else this.hit(o);
        if (this.reason) break;
      }
    }
  }

  ("use strict");
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const tau = 2 * Math.PI;
  const skyNames = [];

  /* ================= TRAE 宝：程序化像素机器人 ================= */
  const SKINS = [
    {
      shell: "#31353f",
      body: "#23262f",
      dark: "#0c0e13",
      screen: "#15181f",
      eye: "#63f5db",
      trim: "#46e6cb",
    },
    {
      shell: "#573245",
      body: "#3d2433",
      dark: "#170c12",
      screen: "#1d1017",
      eye: "#ffd7e9",
      trim: "#ff8fc0",
    },
    {
      shell: "#453268",
      body: "#2f2247",
      dark: "#120c1d",
      screen: "#171022",
      eye: "#ffe066",
      trim: "#a77bff",
    },
    {
      shell: "#5b4028",
      body: "#3c2a1a",
      dark: "#170f08",
      screen: "#1e1409",
      eye: "#ffc76b",
      trim: "#ff9126",
    },
    {
      shell: "#2a3f57",
      body: "#1c2a3a",
      dark: "#0a1018",
      screen: "#0d141d",
      eye: "#67d9ff",
      trim: "#41b6ff",
    },
    {
      shell: "#2d5440",
      body: "#1f3529",
      dark: "#0a1710",
      screen: "#0d1a13",
      eye: "#9dffb0",
      trim: "#37e07a",
    },
  ];

  /* ===== 商业级 2 头身 TRAE 宝（赛博机甲跑酷渲染器） ===== */
  function rrect(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  function box3d(g, x, y, w, h, r, fillTop, fillMain, rimCol, edge) {
    rrect(g, x, y, w, h, r);
    const gr = g.createLinearGradient(x, y, x, y + h);
    gr.addColorStop(0, fillTop);
    gr.addColorStop(0.45, fillMain);
    gr.addColorStop(1, "#090d14");
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = edge;
    g.strokeStyle = "#05080d";
    g.stroke();
    g.save();
    rrect(
      g,
      x + edge * 0.5,
      y + edge * 0.5,
      w - edge,
      h - edge,
      Math.max(0, r - edge * 0.5),
    );
    g.clip();
    g.fillStyle = "rgba(255,255,255,0.075)";
    g.fillRect(x, y, w, Math.max(1.5, h * 0.11));
    g.strokeStyle = rimCol;
    g.globalAlpha = 0.44;
    g.lineWidth = Math.max(1, edge * 1.05);
    g.beginPath();
    g.moveTo(x + r, y + edge * 0.6);
    g.lineTo(x + w - r, y + edge * 0.6);
    g.stroke();
    g.restore();
  }
  function segBlock(g, x1, y1, x2, y2, t, colTop, colBot, rimCol) {
    const dx = x2 - x1,
      dy = y2 - y1,
      len = Math.hypot(dx, dy) || 1;
    g.save();
    g.translate(x1, y1);
    g.rotate(Math.atan2(dy, dx));
    const rad = t * 0.22;
    const gr = g.createLinearGradient(0, -t / 2, 0, t / 2);
    gr.addColorStop(0, colTop);
    gr.addColorStop(1, colBot);
    rrect(g, -t * 0.18, -t / 2, len + t * 0.36, t, rad);
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = Math.max(0.8, t * 0.09);
    g.strokeStyle = "#050910";
    g.stroke();
    if (rimCol) {
      g.strokeStyle = rimCol;
      g.globalAlpha = 0.34;
      g.lineWidth = Math.max(0.7, t * 0.07);
      g.beginPath();
      g.moveTo(0, -t * 0.38);
      g.lineTo(len, -t * 0.38);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.restore();
  }
  function drawBoot(g, fx, fy, bw, bh, angle, colTop, colBot, glowCol, thrust) {
    g.save();
    g.translate(fx, fy);
    g.rotate(angle);
    if (thrust > 0.05) {
      const fl = bh * (1.25 + thrust * 1.65);
      const tg = g.createLinearGradient(0, bh * 0.2, 0, bh * 0.2 + fl);
      tg.addColorStop(0, "#eafffb");
      tg.addColorStop(0.35, glowCol);
      tg.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = 0.82 * Math.min(1, thrust);
      g.fillStyle = tg;
      g.beginPath();
      g.moveTo(-bw * 0.34, bh * 0.2);
      g.lineTo(bw * 0.34, bh * 0.2);
      g.lineTo(0, bh * 0.2 + fl);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
    }
    const gr = g.createLinearGradient(0, -bh * 0.5, 0, bh * 0.5);
    gr.addColorStop(0, colTop);
    gr.addColorStop(1, colBot);
    rrect(g, -bw * 0.5, -bh * 0.45, bw, bh, bh * 0.24);
    g.fillStyle = gr;
    g.fill();
    g.lineWidth = Math.max(0.8, bh * 0.1);
    g.strokeStyle = "#05080d";
    g.stroke();
    g.fillStyle = glowCol;
    g.globalAlpha = 0.9;
    rrect(g, -bw * 0.42, bh * 0.22, bw * 0.84, bh * 0.2, bh * 0.1);
    g.fill();
    g.globalAlpha = 1;
    g.restore();
  }
  /* 2头身 TRAE 宝：mode = run | jump | tuck | soar；phaseOrFrame 支持连续弧度 */
  function drawTraeBot(g, w, h, phaseOrFrame, mode, skinIdx, surge = 0) {
    const K =
      SKINS[(((skinIdx | 0) % SKINS.length) + SKINS.length) % SKINS.length] ||
      SKINS[0];
    const tuck = mode === "tuck",
      fly = mode === "soar",
      jump = mode === "jump";
    const spin = phaseOrFrame > 6.5 ? (phaseOrFrame / 16) * tau : phaseOrFrame;
    const sw = Math.sin(spin),
      cw = Math.cos(spin);
    const blink = Math.sin(spin * 0.25) > 0.965 && !fly && !jump;
    const edge = Math.max(0.9, h * 0.012);

    /* 2头身比例：大号磨砂方头占 ~48% 视觉高度，紧实方块躯干，灵动块状四肢 */
    const cx = w * 0.5;
    const groundY = h * 0.96;
    const bob = fly
      ? Math.sin(spin * 2) * h * 0.016
      : jump
        ? -h * 0.02
        : tuck
          ? h * 0.075
          : -Math.abs(cw) * h * 0.034;
    const hipY = h * (tuck ? 0.74 : fly ? 0.66 : 0.68) + bob;
    const bodyW = w * (tuck ? 0.285 : 0.275),
      bodyH = h * (tuck ? 0.165 : 0.195);
    const bodyTop = hipY - bodyH * 0.92;
    const headW = w * (tuck ? 0.565 : 0.555),
      headH = h * (tuck ? 0.355 : 0.385);
    const headCy = bodyTop - headH * 0.46 + h * 0.012;
    const limbW = h * 0.074;
    const topCol = "#343e4d",
      midCol = K.body || "#1e242e",
      farCol = "#131820";

    g.save();
    g.lineJoin = "round";
    g.lineCap = "round";

    /* 1. 超频全息能量翼 */
    if (fly) {
      const pulse = 0.84 + 0.16 * Math.sin(spin * 3);
      for (const side of [-1, 1]) {
        g.save();
        g.translate(cx + side * bodyW * 0.35, bodyTop + bodyH * 0.35);
        for (let layer = 0; layer < 2; layer++) {
          const span = w * (0.37 - layer * 0.09) * pulse,
            wingH = h * (0.27 - layer * 0.06);
          const wg = g.createLinearGradient(0, 0, side * span, -wingH * 0.6);
          wg.addColorStop(0, K.eye);
          wg.addColorStop(0.55, K.trim);
          wg.addColorStop(1, "rgba(46,245,208,0)");
          g.globalAlpha = layer === 0 ? 0.58 : 0.85;
          g.fillStyle = wg;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(side * span, -wingH * (0.55 - layer * 0.12));
          g.lineTo(side * span * 0.78, wingH * (0.14 + layer * 0.12));
          g.lineTo(0, bodyH * 0.38);
          g.closePath();
          g.fill();
        }
        g.restore();
      }
      g.globalAlpha = 1;
    }

    /* 2. 腿部跑酷动力学（后 3/4 透视屈膝循环） */
    const hipL = cx - bodyW * 0.27,
      hipR = cx + bodyW * 0.27;
    const drawLeg = (hx, phase, isNear) => {
      const s = Math.sin(phase),
        c = Math.cos(phase);
      const colT = isNear ? topCol : "#232a35",
        colB = isNear ? midCol : farCol;
      const rim = isNear ? K.trim : null;
      let kx,
        ky,
        fx,
        fy,
        bootAng = 0,
        thrust = 0;
      if (fly) {
        const kick = s * h * 0.028;
        kx = hx + (isNear ? 0.03 : -0.03) * w;
        ky = hipY + h * 0.11 + kick;
        fx = hx + (isNear ? 0.06 : -0.06) * w;
        fy = hipY + h * 0.23 + kick * 1.4;
        bootAng = isNear ? -0.22 : 0.22;
        thrust = 1.1;
      } else if (jump) {
        const lift = isNear ? h * 0.18 : h * 0.11;
        kx = hx + (isNear ? w * 0.065 : -w * 0.055);
        ky = hipY + h * 0.065 - lift * 0.35;
        fx = hx + (isNear ? w * 0.04 : -w * 0.075);
        fy = groundY - lift;
        bootAng = isNear ? -0.25 : 0.3;
        thrust = 0.95;
      } else if (tuck) {
        kx = hx + (isNear ? w * 0.095 : -w * 0.085);
        ky = hipY + h * 0.06;
        fx = hx + (isNear ? w * 0.14 : -w * 0.11);
        fy = groundY - h * 0.015;
        bootAng = isNear ? -0.45 : 0.35;
        thrust = 0.55;
      } else {
        const lift = Math.max(0, s) * h * 0.148;
        const strideX = c * w * 0.065;
        const kneeOut = (isNear ? 1 : -1) * w * 0.028 + strideX * 0.45;
        fy = groundY - lift;
        fx = hx + strideX + (isNear ? w * 0.015 : -w * 0.015);
        kx = hx + kneeOut;
        ky =
          hipY + (fy - hipY) * 0.48 - Math.max(0, -s) * h * 0.028 - lift * 0.22;
        bootAng = s > 0.15 ? (isNear ? 0.28 : -0.28) * s : -c * 0.14;
        thrust = s > 0.35 ? (s - 0.35) * 1.1 + surge * 0.5 : surge * 0.35;
      }
      const sc = isNear ? 1.04 : 0.93;
      segBlock(g, hx, hipY, kx, ky, limbW * 0.96 * sc, colT, colB, rim);
      segBlock(g, kx, ky, fx, fy, limbW * 0.88 * sc, colT, colB, rim);
      drawBoot(
        g,
        fx,
        fy,
        limbW * 1.28 * sc,
        limbW * 0.76 * sc,
        bootAng,
        colT,
        colB,
        K.eye,
        thrust,
      );
    };

    /* 3. 双臂摆动 */
    const shL = cx - bodyW * 0.52,
      shR = cx + bodyW * 0.52,
      shY = bodyTop + bodyH * 0.26;
    const drawArm = (sx, sy, phase, isLeft) => {
      const s = Math.sin(phase),
        c = Math.cos(phase);
      const dir = isLeft ? -1 : 1;
      let ex, ey, hx2, hy2;
      if (fly) {
        ex = sx + dir * w * 0.12;
        ey = sy - h * 0.02;
        hx2 = sx + dir * w * 0.21;
        hy2 = sy - h * 0.06 + s * h * 0.02;
      } else if (jump) {
        ex = sx + dir * w * 0.11;
        ey = sy - h * 0.04;
        hx2 = sx + dir * w * 0.17;
        hy2 = sy - h * 0.13;
      } else if (tuck) {
        ex = sx + dir * w * 0.11;
        ey = sy + h * 0.06;
        hx2 = sx + dir * w * 0.15;
        hy2 = sy + h * 0.12;
      } else {
        const swingY = s * h * 0.085;
        ex = sx + dir * w * 0.075;
        ey = sy + h * 0.06 + swingY * 0.45;
        hx2 = ex + dir * w * 0.035 - c * w * 0.02;
        hy2 = ey + h * 0.068 + swingY * 0.55;
      }
      const colT = s < 0 ? topCol : "#252d3a",
        colB = s < 0 ? midCol : farCol;
      segBlock(g, sx, sy, ex, ey, limbW * 0.76, colT, colB, K.trim);
      segBlock(g, ex, ey, hx2, hy2, limbW * 0.7, colT, colB, null);
      box3d(
        g,
        hx2 - limbW * 0.38,
        hy2 - limbW * 0.36,
        limbW * 0.76,
        limbW * 0.72,
        limbW * 0.16,
        colT,
        colB,
        K.trim,
        edge * 0.7,
      );
    };

    const leftNear = sw >= 0;
    if (leftNear) {
      drawLeg(hipR, spin + Math.PI, false);
      drawLeg(hipL, spin, true);
    } else {
      drawLeg(hipL, spin, false);
      drawLeg(hipR, spin + Math.PI, true);
    }
    drawArm(shL, shY, spin + Math.PI, true);
    drawArm(shR, shY, spin, false);

    /* 4. 3D 方块躯干 */
    const swayX = fly ? 0 : sw * w * 0.012;
    const bx = cx - bodyW / 2 + swayX;
    box3d(
      g,
      bx,
      bodyTop,
      bodyW,
      bodyH,
      h * 0.034,
      topCol,
      midCol,
      K.trim,
      edge,
    );
    const ty = bodyTop + bodyH * 0.26;
    g.save();
    g.fillStyle = K.eye;
    g.shadowColor = K.eye;
    g.shadowBlur = h * 0.045;
    rrect(
      g,
      cx + swayX - bodyW * 0.22,
      ty,
      bodyW * 0.44,
      bodyH * 0.13,
      h * 0.008,
    );
    g.fill();
    rrect(
      g,
      cx + swayX - bodyW * 0.065,
      ty,
      bodyW * 0.13,
      bodyH * 0.46,
      h * 0.008,
    );
    g.fill();
    g.restore();

    /* 5. 标志性 2 头身大号磨砂黑曜石方头 */
    g.save();
    const headTilt = fly ? 0 : tuck ? 0.04 : sw * 0.035;
    g.translate(cx + swayX * 0.7, headCy);
    g.rotate(headTilt);

    const topDepth = headH * (tuck ? 0.15 : 0.11);
    g.beginPath();
    g.moveTo(-headW * 0.46, -headH * 0.5);
    g.lineTo(-headW * 0.42, -headH * 0.5 - topDepth);
    g.lineTo(headW * 0.42, -headH * 0.5 - topDepth);
    g.lineTo(headW * 0.46, -headH * 0.5);
    g.closePath();
    const topGr = g.createLinearGradient(
      0,
      -headH * 0.5 - topDepth,
      0,
      -headH * 0.5,
    );
    topGr.addColorStop(0, "#3b4657");
    topGr.addColorStop(1, "#242c38");
    g.fillStyle = topGr;
    g.fill();
    g.lineWidth = edge * 0.9;
    g.strokeStyle = "#05080d";
    g.stroke();
    g.strokeStyle = K.trim;
    g.globalAlpha = 0.45;
    g.lineWidth = Math.max(1, edge * 0.85);
    g.beginPath();
    g.moveTo(-headW * 0.4, -headH * 0.5 - topDepth + edge * 0.6);
    g.lineTo(headW * 0.4, -headH * 0.5 - topDepth + edge * 0.6);
    g.stroke();
    g.globalAlpha = 1;

    box3d(
      g,
      -headW / 2,
      -headH / 2,
      headW,
      headH,
      h * 0.034,
      "#2b3442",
      K.shell || "#1a2029",
      K.trim,
      edge * 1.05,
    );

    const sw2 = headW * 0.82,
      sh2 = headH * 0.72;
    const sx2 = -sw2 / 2,
      sy2 = -sh2 / 2 + headH * 0.02;
    rrect(g, sx2, sy2, sw2, sh2, h * 0.022);
    const scrGr = g.createLinearGradient(sx2, sy2, sx2 + sw2, sy2 + sh2);
    scrGr.addColorStop(0, "#060d15");
    scrGr.addColorStop(0.55, "#091420");
    scrGr.addColorStop(1, "#040910");
    g.fillStyle = scrGr;
    g.fill();
    g.lineWidth = Math.max(0.8, edge * 0.8);
    g.strokeStyle = "rgba(72,255,224,0.22)";
    g.stroke();

    g.save();
    rrect(g, sx2, sy2, sw2, sh2, h * 0.022);
    g.clip();
    g.fillStyle = "rgba(255,255,255,0.05)";
    g.beginPath();
    g.moveTo(sx2 - sw2 * 0.1, sy2);
    g.lineTo(sx2 + sw2 * 0.42, sy2);
    g.lineTo(sx2 + sw2 * 0.12, sy2 + sh2);
    g.lineTo(sx2 - sw2 * 0.2, sy2 + sh2);
    g.closePath();
    g.fill();
    g.restore();

    g.save();
    g.fillStyle = K.eye;
    g.strokeStyle = K.eye;
    g.shadowColor = K.eye;
    g.shadowBlur = h * 0.075;
    const eyeGap = sw2 * 0.21,
      eyeY = sy2 + sh2 * 0.5;
    if (fly) {
      const er = sh2 * 0.24;
      for (const side of [-1, 1]) {
        const ex = side * eyeGap;
        g.beginPath();
        g.moveTo(ex, eyeY - er);
        g.lineTo(ex + er * 0.9, eyeY);
        g.lineTo(ex, eyeY + er);
        g.lineTo(ex - er * 0.9, eyeY);
        g.closePath();
        g.fill();
      }
    } else if (jump) {
      g.lineWidth = Math.max(2.2, h * 0.024);
      for (const side of [-1, 1]) {
        const ex = side * eyeGap,
          ew = sw2 * 0.095,
          eh = sh2 * 0.14;
        g.beginPath();
        g.moveTo(ex - ew, eyeY + eh * 0.5);
        g.lineTo(ex, eyeY - eh * 0.7);
        g.lineTo(ex + ew, eyeY + eh * 0.5);
        g.stroke();
      }
    } else if (tuck) {
      const ew = sw2 * 0.17,
        eh = sh2 * 0.11;
      for (const side of [-1, 1]) {
        rrect(g, side * eyeGap - ew / 2, eyeY - eh / 2, ew, eh, eh * 0.4);
        g.fill();
      }
    } else if (surge > 0.25) {
      const ew = sw2 * 0.13,
        eh = sh2 * 0.18;
      for (const side of [-1, 1]) {
        const ex = side * eyeGap;
        g.beginPath();
        g.moveTo(ex - ew * 0.7, eyeY - eh * 0.8);
        g.lineTo(ex + ew * 0.75, eyeY);
        g.lineTo(ex - ew * 0.7, eyeY + eh * 0.8);
        g.lineTo(ex - ew * 0.25, eyeY);
        g.closePath();
        g.fill();
      }
    } else {
      const eh = sh2 * (blink ? 0.11 : 0.44),
        ew = sw2 * (blink ? 0.16 : 0.085);
      for (const side of [-1, 1]) {
        rrect(g, side * eyeGap - ew / 2, eyeY - eh / 2, ew, eh, ew * 0.36);
        g.fill();
      }
    }
    g.restore();
    g.restore();

    if (fly) {
      const fl = h * 0.34 + Math.sin(spin * 4) * h * 0.05;
      const gr = g.createLinearGradient(0, hipY + h * 0.02, 0, hipY + fl);
      gr.addColorStop(0, "#eafffb");
      gr.addColorStop(0.35, K.eye);
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = 0.8;
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(cx - bodyW * 0.35, hipY + h * 0.02);
      g.lineTo(cx + bodyW * 0.35, hipY + h * 0.02);
      g.lineTo(cx, hipY + fl);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
    }
    g.restore();
  }

  /* 追兵：P0 BUG 机械巨蛛（追到即发布失败） */
  function drawBugChase(g, v, frame) {
    const f = (((frame | 0) % 8) + 8) % 8,
      t = (f / 8) * tau,
      wob = Math.sin(t),
      s = v;
    g.save();
    const rg = g.createRadialGradient(
      0,
      s * 0.46,
      s * 0.04,
      0,
      s * 0.46,
      s * 0.56,
    );
    rg.addColorStop(0, "rgba(255,42,109,0.62)");
    rg.addColorStop(0.55, "rgba(255,42,109,0.2)");
    rg.addColorStop(1, "rgba(255,42,109,0)");
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, s * 0.46, s * 0.56, 0, tau);
    g.fill();
    const pic = images.captain;
    if (pic && pic.naturalWidth) {
      const sz = s * 0.94,
        ox = Math.sin(t * 2) * s * 0.015,
        oy = wob * s * 0.018;
      g.drawImage(pic, -sz / 2 + ox, oy, sz, sz);
      if (f % 3 === 0) {
        g.globalAlpha = 0.42;
        g.fillStyle = "#ff2e63";
        g.fillRect(-sz * 0.42, s * 0.28 + oy, sz * 0.84, s * 0.022);
        g.fillStyle = "#38f9d7";
        g.fillRect(-sz * 0.34, s * 0.52 + oy, sz * 0.68, s * 0.016);
        g.globalAlpha = 1;
      }
      const label = "P0 BUG",
        fs = Math.max(10, Math.round(s * 0.082));
      g.font = "900 " + fs + "px " + MONO;
      const tw = g.measureText(label).width,
        bw = tw + fs * 1.1,
        bh = fs * 1.45,
        by = oy + s * 0.02;
      g.fillStyle = "rgba(26,6,14,0.92)";
      g.strokeStyle = "#ff2a6d";
      g.lineWidth = Math.max(1.2, s * 0.008);
      g.fillRect(-bw / 2, by, bw, bh);
      g.strokeRect(-bw / 2, by, bw, bh);
      g.fillStyle = "#ff5c8a";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(label, 0, by + bh * 0.54);
    }
    g.restore();
  }

  /* 后视镜里的赛博故障虫头像 */
  function drawBugHead(g, s) {
    g.save();
    const rg = g.createRadialGradient(0, 0, s * 0.05, 0, 0, s * 0.55);
    rg.addColorStop(0, "rgba(255,46,99,0.58)");
    rg.addColorStop(1, "rgba(255,46,99,0)");
    g.fillStyle = rg;
    g.beginPath();
    g.arc(0, 0, s * 0.55, 0, tau);
    g.fill();
    const pic = images.captain;
    if (pic && pic.naturalWidth) {
      g.drawImage(pic, -s * 0.48, -s * 0.48, s * 0.96, s * 0.96);
    }
    g.restore();
  }

  const images = {};
  function makeRadialTex(size, stops) {
    const cv = document.createElement("canvas");
    cv.width = cv.height = size;
    const ct = cv.getContext("2d"),
      r = size / 2;
    const gr = ct.createRadialGradient(r, r, 0, r, r, r);
    for (const [off, col] of stops) gr.addColorStop(off, col);
    ct.fillStyle = gr;
    ct.fillRect(0, 0, size, size);
    return cv;
  }
  function makeTowerTex() {
    const cv = document.createElement("canvas");
    cv.width = 1;
    cv.height = 64;
    const ct = cv.getContext("2d");
    const gr = ct.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, "#0b1826");
    gr.addColorStop(1, "#040a12");
    ct.fillStyle = gr;
    ct.fillRect(0, 0, 1, 64);
    return cv;
  }
  function initFxTextures() {
    images.shadow = makeRadialTex(96, [
      [0, "rgba(2,8,16,0.74)"],
      [0.55, "rgba(6,22,34,0.34)"],
      [1, "rgba(0,0,0,0)"],
    ]);
    images.aura = makeRadialTex(128, [
      [0, "rgba(72,255,224,0.62)"],
      [0.4, "rgba(46,245,208,0.22)"],
      [1, "rgba(0,0,0,0)"],
    ]);
    images.foam = makeRadialTex(128, [
      [0, "rgba(56,249,215,0.44)"],
      [0.5, "rgba(0,180,255,0.14)"],
      [1, "rgba(0,0,0,0)"],
    ]);
    images.goldAura = makeRadialTex(128, [
      [0, "rgba(255,214,64,0.78)"],
      [0.42, "rgba(255,170,12,0.28)"],
      [1, "rgba(0,0,0,0)"],
    ]);
  }
  initFxTextures();

  function loadArt(key) {
    if (images[key] && images[key].width) return Promise.resolve(images[key]);
    let picture = new Image();
    images[key] = picture;
    return new Promise((ok, fail) => {
      picture.onload = () => ok(picture);
      picture.onerror = () => fail(new Error(key));
      picture.src = inlineArt[key];
    });
  }

  const skinSprites = {};
  function getSkinConfig(idx) {
    const n =
      (((idx | 0) % SKIN_REGISTRY.length) + SKIN_REGISTRY.length) %
      SKIN_REGISTRY.length;
    return SKIN_REGISTRY[n] || SKIN_REGISTRY[0];
  }
  function loadSkinSprite(skin) {
    const cfg =
      typeof skin === "number" ? getSkinConfig(skin) : skin || SKIN_REGISTRY[0];
    const url = cfg.sprite;
    if (!url) return Promise.resolve(null);
    if (skinSprites[url] && skinSprites[url].naturalWidth)
      return Promise.resolve(skinSprites[url]);
    if (skinSprites[url] && skinSprites[url]._promise)
      return skinSprites[url]._promise;
    const img = new Image();
    img.decoding = "async";
    skinSprites[url] = img;
    img._promise = new Promise((ok, fail) => {
      img.onload = () => ok(img);
      img.onerror = () => fail(new Error("skin:" + url));
      img.src = url;
    });
    return img._promise;
  }
  function drawCyberWings(g, w, h, t, accent, glow) {
    const pulse = 0.84 + 0.16 * Math.sin(t * 14);
    const cx = 0,
      cy = -h * 0.48;
    g.save();
    for (const side of [-1, 1]) {
      g.save();
      g.translate(cx + side * w * 0.16, cy);
      for (let layer = 0; layer < 2; layer++) {
        const span = w * (0.52 - layer * 0.12) * pulse,
          wingH = h * (0.32 - layer * 0.07);
        const wg = g.createLinearGradient(0, 0, side * span, -wingH * 0.5);
        wg.addColorStop(0, glow);
        wg.addColorStop(0.55, accent);
        wg.addColorStop(1, "rgba(46,245,208,0)");
        g.globalAlpha = layer === 0 ? 0.48 : 0.78;
        g.fillStyle = wg;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(side * span, -wingH * (0.58 - layer * 0.12));
        g.lineTo(side * span * 0.76, wingH * (0.18 + layer * 0.12));
        g.lineTo(0, h * 0.14);
        g.closePath();
        g.fill();
      }
      g.restore();
    }
    g.restore();
  }
  function drawJetPlumes(g, w, h, t, thrusters, glow, power) {
    const pts =
      thrusters && thrusters.length
        ? thrusters
        : [
            [-0.16, -0.14],
            [0.16, -0.14],
          ];
    g.save();
    for (const [tx, ty] of pts) {
      const fx = tx * w,
        fy = ty * h;
      const fl = h * (0.18 + power * 0.22 + 0.05 * Math.sin(t * 36 + tx * 12));
      const fw = w * (0.055 + power * 0.025);
      const tg = g.createLinearGradient(fx, fy, fx, fy + fl);
      tg.addColorStop(0, "#eafffb");
      tg.addColorStop(0.38, glow);
      tg.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = 0.85;
      g.fillStyle = tg;
      g.beginPath();
      g.moveTo(fx - fw, fy);
      g.lineTo(fx + fw, fy);
      g.lineTo(fx, fy + fl);
      g.closePath();
      g.fill();
    }
    g.restore();
  }
  function drawSpriteFrame(g, img, cfg, frameIdx, drawW, drawH, anchorY) {
    const cols = cfg.cols || 1,
      rows = cfg.rows || 1;
    const fw = img.naturalWidth / cols,
      fh = img.naturalHeight / rows;
    const idx = Math.max(0, Math.min(cols * rows - 1, frameIdx | 0));
    const col = idx % cols,
      row = (idx / cols) | 0;
    g.drawImage(
      img,
      col * fw,
      row * fh,
      fw,
      fh,
      -drawW * 0.5,
      -drawH * anchorY,
      drawW,
      drawH,
    );
  }

  function buffer(w, h) {
    let canv = document.createElement("canvas");
    canv.width = w;
    canv.height = h;
    return canv;
  }
  function palette(pic) {
    return pic;
  }

  class Scene {
    constructor(cv) {
      this.cv = cv;
      this.c = cv.getContext("2d", { alpha: false, desynchronized: true });
      this.bits = [];
      this.floats = [];
      this.waves = [];
      this.contrails = [[], []];
      this.flashT = 0;
      this.flashDur = 0.14;
      this.flashCol = "#ffffff";
      this.flashCv = null;
      this.rain = [];
      this.curStage = 0;
      this.prevStage = 0;
      this.stageBlend = 1;
      this.stageWave = 0;
      this.selected = -1;
      this.glanceT = 0;
      this.glanceDir = 1;
      this.character = CHARACTERS[0];
      this.resize();
      this.reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
    }
    resetFx() {
      this.bits = [];
      this.floats = [];
      this.waves = [];
      this.contrails = [[], []];
      this.flashT = 0;
      this.curStage = 0;
      this.prevStage = 0;
      this.stageBlend = 1;
      this.stageWave = 0;
    }
    triggerFlash(col = "#ffffff", dur = 0.14) {
      this.flashCol = col;
      this.flashDur = dur;
      this.flashT = dur;
    }
    wave(col, radius = 1.65, x = null, y = null) {
      if (this.reduce || !this.r) return;
      this.waves.push({
        x: x == null ? this.rx : x,
        y: y == null ? this.deckY : y,
        col: col || this.glow || "#2ef5d0",
        r0: this.unit * 0.24,
        r1: this.unit * radius,
        life: 0,
        duration: 0.34,
      });
      if (this.waves.length > 8) this.waves.shift();
    }
    smashBurst(o) {
      if (!this.r) return;
      const v = this.unit;
      const isBug = o && o.kind === "crab";
      const cols = isBug
        ? ["#ff2a6d", "#ffb43c", "#ffffff", "#d97757"]
        : ["#00f0ff", "#38f9d7", "#ffffff", "#d97757"];
      const z = o ? clamp(o.z - this.m, 0.2, 6) : 1.2;
      const p = o ? this.point(z, o.lane) : { x: this.rx, y: this.deckY };
      const cx = p.x,
        cy = p.y - v * 0.55;
      if (!this.reduce) {
        for (let i = 0; i < 22; i++) {
          const a = Math.random() * tau;
          const spd = 1.1 + Math.random() * 2.7;
          this.bits.push({
            x: cx + (Math.random() - 0.5) * v * 0.5,
            y: cy + (Math.random() - 0.5) * v * 0.4,
            vx: Math.cos(a) * spd * v,
            vy: (Math.sin(a) * spd - 1.35) * v,
            size: v * (0.055 + Math.random() * 0.08),
            life: 0,
            duration: 0.32 + Math.random() * 0.26,
            col: cols[i % cols.length],
            shape: i % 3 === 0 ? "wire" : "shard",
            rot: Math.random() * tau,
            vrot: (Math.random() - 0.5) * 16,
          });
        }
        if (this.bits.length > 150) this.bits.splice(0, this.bits.length - 150);
      }
      this.wave(isBug ? "#ffb43c" : "#00f0ff", 2.15, cx, p.y);
      this.float(
        isBug ? "BUG SMASH!" : "需求粉碎!",
        isBug ? "#ffb43c" : "#38f9d7",
        1.08,
      );
    }
    resize() {
      const w = (this.w = window.innerWidth),
        h = (this.h = window.innerHeight);
      const ratio = Math.min(
        2,
        window.devicePixelRatio || 1,
        Math.sqrt(2650000 / (w * h)),
      );
      this.safeTop =
        typeof getComputedStyle === "function"
          ? parseFloat(
              getComputedStyle(document.documentElement).getPropertyValue(
                "--safe-top",
              ),
            ) || 0
          : 0;
      this.cv.width = Math.round(w * ratio);
      this.cv.height = Math.round(h * ratio);
      this.c.setTransform(ratio, 0, 0, ratio, 0, 0);
      this.c.imageSmoothingEnabled = true;
      this.c.lineJoin = "round";
      this.c.lineCap = "round";
      /* 逐帧复用：天空/地平线渐变按尺寸+阶段缓存，红晕与楼体贴图只创建一次 */
      this.skyKey = "";
      this.hzKey = "";
      this.skyGrad = null;
      this.hzGrad = null;
      this.radarR = Math.hypot(w, h) * 0.53;
      this.vignette = makeRadialTex(256, [
        [0, "rgba(255,46,99,0)"],
        [0.54, "rgba(255,46,99,0)"],
        [1, "rgba(255,46,99,1)"],
      ]);
      this.towerTex = this.towerTex || makeTowerTex();
      /* 赛博霓虹雨滴定长对象池 */
      this.rain.length = 0;
      for (let i = 0; i < 36; i++) {
        this.rain.push({
          x: Math.random() * w,
          y: Math.random() * h,
          len: 14 + Math.random() * 26,
          spd: 0.72 + Math.random() * 0.65,
          cIdx: i % 3,
        });
      }
    }
    clothes(n) {
      if (this.selected === n) return;
      for (const k of ["shadow", "foam", "aura", "goldAura"])
        this[k] = images[k];
      this.skin = n;
      this.selected = n;
      loadSkinSprite(n).catch(() => {});
    }
    pic(pic, x, y, w, h = w, ax = 0.5, ay = 0.5) {
      if (!pic || !pic.width) return;
      this.c.drawImage(pic, x - w * ax, y - h * ay, w, h);
    }
    line(x1, y1, x2, y2, color, width = 1) {
      const c = this.c;
      c.beginPath();
      c.strokeStyle = color;
      c.lineWidth = width;
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    }
    oval(x, y, w, h, col) {
      const c = this.c;
      c.beginPath();
      c.fillStyle = col;
      c.ellipse(x, y, Math.abs(w), Math.abs(h), 0, 0, tau);
      c.fill();
    }
    poly(col, ...v) {
      const c = this.c;
      c.beginPath();
      c.fillStyle = col;
      c.moveTo(v[0], v[1]);
      for (let i = 2; i < v.length; i += 2) c.lineTo(v[i], v[i + 1]);
      c.closePath();
      c.fill();
    }
    /* 四点多边形：与 poly 等价但不产生 rest 参数数组，供 deck 热路径使用 */
    quad(col, x1, y1, x2, y2, x3, y3, x4, y4) {
      const c = this.c;
      c.beginPath();
      c.fillStyle = col;
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.lineTo(x3, y3);
      c.lineTo(x4, y4);
      c.closePath();
      c.fill();
    }
    star(x, y, size, col) {
      const c = this.c;
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(x, y - size);
      for (let j = 1; j <= 8; j++) {
        const a = (j * Math.PI) / 4,
          r = j % 2 ? size * 0.274 : size;
        c.lineTo(x + r * Math.sin(a) * 0.77, y - r * Math.cos(a));
      }
      c.fill();
    }
    pose(z) {
      const c = this.r.corner,
        back = this.r.previous,
        R = Ride.radius,
        L = Ride.arcLength;
      if (c && z > c.z) {
        const u = z - c.z,
          a = Math.min(Math.PI / 2, u / R);
        return {
          x: c.dir * (R * (1 - Math.cos(a)) + Math.max(0, u - L)),
          z: c.z + R * Math.sin(a),
          a: c.dir * a,
        };
      }
      if (back && z < back.z + L) {
        const e = back.z + L,
          u = e - z,
          a = Math.min(Math.PI / 2, u / R);
        return {
          x: back.dir * (R * (1 - Math.cos(a)) + Math.max(0, u - L)),
          z: e - R * Math.sin(a),
          a: -back.dir * a,
        };
      }
      return { x: 0, z, a: 0 };
    }
    point(d, lane = 0) {
      let p = this.pose(this.m + d),
        cam = this.camera;
      let dx = p.x - cam.x + lane * 3.36 * Math.cos(p.a),
        dz = p.z - cam.z - lane * 3.36 * Math.sin(p.a);
      let lateral = dx * this.ca - dz * this.sa,
        depth = dx * this.sa + dz * this.ca;
      const k = this.eye / Math.max(this.eye * 0.32, this.eye + depth),
        s = this.lane * k;
      let surface =
        (this.hump - Math.sin((this.m + d) * 0.056)) * 0.012 * this.h;
      return {
        x: this.w * 0.5 + (lateral / 3.36 - this.follow) * s,
        y: this.horizon + (this.deckY - this.horizon + surface) * k,
        s,
        k,
        v: this.unit * k,
      };
    }
    ocean() {
      const { c, w, h, horizon: hz, t } = this;
      const cur = this.curStage;
      const prev = this.prevStage;
      const blend = clamp(this.stageBlend);
      const skyA = STAGE_SKY[prev],
        skyB = STAGE_SKY[cur];
      const neonA = STAGE_NEON[prev],
        neonB = STAGE_NEON[cur];
      const sky = [
        lerpHex(skyA[0], skyB[0], blend),
        lerpHex(skyA[1], skyB[1], blend),
        lerpHex(skyA[2], skyB[2], blend),
      ];
      const neon = [
        lerpHex(neonA[0], neonB[0], blend),
        lerpHex(neonA[1], neonB[1], blend),
      ];
      const qStep = blend >= 1 ? 24 : Math.round(blend * 24);
      /* 深空赛博天穹 + 底部深渊（过渡期按 24 步量化平滑插值，稳态阶段缓存复用） */
      const skyKey =
        (blend >= 1 ? String(cur) : prev + ">" + cur + "@" + qStep) + "|" + h;
      if (this.skyKey !== skyKey) {
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, sky[0]);
        g.addColorStop(0.32, sky[1]);
        g.addColorStop(0.46, sky[2]);
        g.addColorStop(0.52, "#040b14");
        g.addColorStop(1, "#02060c");
        this.skyKey = skyKey;
        this.skyGrad = g;
      }
      c.fillStyle = this.skyGrad;
      c.fillRect(0, 0, w, h);

      /* 地平线体积光晕（1×64 渐变纹理复用，支持阶段配色平滑过渡） */
      const hzKey = blend >= 1 ? String(cur) : prev + ">" + cur + "@" + qStep;
      if (this.hzKey !== hzKey) {
        const cv = this.hzTex || document.createElement("canvas");
        cv.width = 1;
        cv.height = 64;
        const ct = cv.getContext("2d");
        ct.clearRect(0, 0, 1, 64);
        const hg = ct.createLinearGradient(0, 0, 0, 64);
        hg.addColorStop(0, "rgba(0,0,0,0)");
        hg.addColorStop(0.62, neon[0] + "55");
        hg.addColorStop(0.82, neon[1] + "28");
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ct.fillStyle = hg;
        ct.fillRect(0, 0, 1, 64);
        this.hzKey = hzKey;
        this.hzTex = cv;
      }
      c.drawImage(this.hzTex, 0, hz - h * 0.14, w, h * 0.22);

      /* 远景赛博体积探照光柱（Additive 缓慢摆动，增强城市夜景纵深） */
      if (!this.reduce) {
        c.save();
        c.globalCompositeOperation = "lighter";
        for (let b = 0; b < 3; b++) {
          const bx = w * (0.18 + b * 0.32);
          const sway = Math.sin(t * (0.34 + b * 0.11) + b * 2.1) * w * 0.16;
          const topW = w * (0.045 + (b % 2) * 0.025);
          const bg = c.createLinearGradient(bx, hz + h * 0.02, bx + sway, 0);
          bg.addColorStop(0, (b % 2 === 0 ? neon[0] : neon[1]) + "24");
          bg.addColorStop(0.55, (b % 2 === 0 ? neon[0] : neon[1]) + "0c");
          bg.addColorStop(1, "rgba(0,0,0,0)");
          c.fillStyle = bg;
          c.beginPath();
          c.moveTo(bx - w * 0.012, hz + h * 0.02);
          c.lineTo(bx + w * 0.012, hz + h * 0.02);
          c.lineTo(bx + sway + topW, 0);
          c.lineTo(bx + sway - topW, 0);
          c.closePath();
          c.fill();
        }
        c.restore();
      }

      /* 远景星点与数据微粒 */
      for (let j = 0; j < 56; j++) {
        const sx = (((j * 79.31) % 97) / 97) * w,
          sy = (((j * 53.7) % 61) / 61) * hz * 0.86;
        const a = 0.12 + 0.55 * Math.abs(Math.sin(t * 0.75 + j * 1.7));
        c.globalAlpha = a;
        c.fillStyle = j % 5 === 0 ? neon[0] : j % 9 === 0 ? neon[1] : "#cdeeff";
        const sz = Math.max(1, h * 0.0016 * (1 + (j % 2)));
        c.fillRect(sx, sy, sz, sz);
      }
      c.globalAlpha = 1;

      /* 远景赛博巨城天际线剪影 */
      const pan = clamp(
        0.5 + Math.sin(this.view * 0.92 + this.m * 0.003 - 1.65) * 0.4,
        0.06,
        0.94,
      );
      for (let i = 0; i < 18; i++) {
        const bx = ((((i * 97.3 + pan * 180) % 118) - 9) / 100) * w;
        const bw = w * (0.038 + (i % 4) * 0.016),
          bh = hz * (0.22 + ((i * 7) % 5) * 0.11);
        c.fillStyle = "#050d17";
        c.fillRect(bx, hz - bh, bw, bh + h * 0.02);
        c.fillStyle = i % 3 === 0 ? neon[0] + "44" : neon[1] + "33";
        c.fillRect(bx, hz - bh, bw, Math.max(1, h * 0.0025));
      }

      /* 中景服务器摩天塔楼 */
      for (let i = -2; i < 8; i++) {
        const n = Math.floor(this.m / 34) + i,
          d = n * 34 - this.m + 23;
        if (d < -2) continue;
        const s = n % 2 ? 1 : -1,
          k = 18 / (d + 18);
        const x =
          w * 0.5 + s * k * (w * 0.96 + (1.2 + Math.sin(n * 33)) * h * 0.32);
        const bw = h * k * (0.34 + ((n * 7) % 5) * 0.085),
          bh = h * k * (1.18 + ((n * 13) % 7) * 0.18);
        const by = hz + h * k * 0.06;
        if (x < -bw * 2 || x > w + bw * 2) continue;
        const al = clamp(k * 5.2);
        c.globalAlpha = al;
        /* 楼体用缓存贴图代替逐帧 createLinearGradient */
        c.drawImage(this.towerTex, x - bw / 2, by - bh, bw, bh);
        c.strokeStyle = neon[0] + "66";
        c.lineWidth = Math.max(0.7, bw * 0.015);
        c.strokeRect(x - bw / 2, by - bh, bw, bh);
        const rows = Math.max(3, Math.round(bh / (h * k * 0.1)));
        for (let q = 0; q < rows; q++) {
          const ly = by - bh + (bh * (q + 0.5)) / rows;
          c.globalAlpha =
            al * (0.18 + 0.65 * Math.abs(Math.sin(t * 1.8 + q * 1.3 + n)));
          c.fillStyle = (q + n) % 4 === 0 ? neon[1] : neon[0];
          c.fillRect(x - bw * 0.32, ly, bw * 0.64, Math.max(0.9, bh * 0.018));
        }
        this.billboard(n, x, by - bh, bw, bh, al, neon);
        c.globalAlpha = 1;
      }

      /* 透视全息赛博网格 */
      const vy = hz + h * 0.012,
        depth = h - vy;
      c.strokeStyle = neon[0];
      for (let i = 0; i < 20; i++) {
        const u = (((i / 20 + this.m * 0.024) % 1) + 1) % 1;
        const y = vy + depth * u * u;
        c.globalAlpha = 0.04 + u * 0.28;
        c.lineWidth = 0.7 + u * 2.1;
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
      const vx = w * 0.5 + (pan - 0.5) * w * 0.75;
      for (let i = -9; i <= 9; i++) {
        c.globalAlpha = 0.09;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(vx + i * w * 0.012, vy);
        c.lineTo(vx + i * w * 0.2, h);
        c.stroke();
      }
      c.globalAlpha = 1;

      /* 扫描光带 + 细密数据流雨 */
      const scan = (t * 0.34) % 1;
      c.globalAlpha = 0.22 * (1 - scan);
      c.fillStyle = neon[0];
      c.fillRect(
        0,
        vy + depth * scan * scan * 0.38,
        w,
        Math.max(1.2, h * 0.004),
      );
      c.globalAlpha = 1;
      if (!this.reduce) {
        c.font = "700 " + Math.round(h * 0.018) + "px " + MONO;
        c.textAlign = "center";
        c.textBaseline = "middle";
        for (let i = 0; i < 10; i++) {
          const bx = w * ((i * 11.7 + 0.06) % 1),
            sp = 0.18 + ((i * 7) % 5) * 0.05;
          const by = ((t * sp + i * 0.37) % 1) * hz * 0.92;
          c.globalAlpha = 0.09 + 0.14 * Math.abs(Math.sin(t + i));
          c.fillStyle = i % 3 === 0 ? neon[1] : neon[0];
          c.fillText(i % 2 ? "01" : "10", bx, by);
        }
        c.globalAlpha = 1;
      }
      this.night = lerp(prev === 2 ? 1 : 0, cur === 2 ? 1 : 0, blend);
      this.warm = lerp(prev === 1 ? 1 : 0, cur === 1 ? 1 : 0, blend);
      this.glow = neon[0];
      this.accent = neon[1];
    }
    billboard(n, x, top, bw, bh, al, neon) {
      const c = this.c,
        t = this.t,
        ad = CITY_ADS[Math.abs(n * 7 + 3) % CITY_ADS.length];
      const name = ad[0],
        dept = ad[1],
        slogan = ad[2];
      const signH = bh * 0.085,
        signW = bw * 0.94;
      if (signH < 7) return;
      const flick = 0.74 + 0.26 * Math.abs(Math.sin(t * 1.8 + n * 2.1));
      c.textAlign = "center";
      c.textBaseline = "middle";
      /* ① 楼顶横招牌：公司名 */
      if (top > -signH * 0.5) {
        const py = top + bh * 0.03,
          fs = Math.min(signH * 0.62, (signW * 0.86) / name.length);
        c.globalAlpha = al * 0.6;
        c.fillStyle = "#030b13";
        c.fillRect(x - signW / 2, py, signW, signH);
        c.globalAlpha = al * 0.55;
        c.strokeStyle = neon[0];
        c.lineWidth = Math.max(0.7, signH * 0.055);
        c.strokeRect(x - signW / 2, py, signW, signH);
        if (fs >= 6) {
          c.font = "800 " + Math.round(fs) + "px " + SIGN_FONT;
          c.globalAlpha = al * flick;
          c.fillStyle = "#eafffb";
          c.fillText(name, x, py + signH * 0.52, signW * 0.88);
          c.globalAlpha = al * 0.75;
          c.fillStyle = neon[0];
          c.fillRect(
            x - signW / 2 + signH * 0.12,
            py + signH - Math.max(0.8, signH * 0.05),
            signW - signH * 0.24,
            Math.max(0.8, signH * 0.05),
          );
        }
      }
      /* ② 楼体竖招牌：部门黑话 */
      const vw = Math.min(bw * 0.17, bh * 0.075);
      const step = Math.min((bh * 0.3) / dept.length, vw * 1.42);
      const vh = step * dept.length,
        vTop = Math.max(top + bh * 0.46 - vh * 0.5, 4);
      if (vw >= 7 && step >= 8) {
        const vx = x + bw * 0.5 - vw * 1.3,
          cs = Math.min(vw * 0.66, step * 0.8);
        c.globalAlpha = al * 0.6;
        c.fillStyle = "#030b13";
        c.fillRect(vx, vTop, vw, vh);
        c.globalAlpha = al * 0.55;
        c.strokeStyle = neon[1];
        c.lineWidth = Math.max(0.7, vw * 0.05);
        c.strokeRect(vx, vTop, vw, vh);
        c.font = "800 " + Math.round(cs) + "px " + SIGN_FONT;
        c.fillStyle = "#eafffb";
        for (let i = 0; i < dept.length; i++) {
          c.globalAlpha = al * ((i + n) % 5 === 0 ? flick : 1);
          c.fillText(
            dept[i],
            vx + vw * 0.5,
            vTop + step * (i + 0.5),
            vw * 0.86,
          );
        }
      }
      /* ③ 底层跑马灯：slogan 循环 */
      const mh = signH * 0.75,
        mw = bw * 0.9,
        my = top + bh - mh - bh * 0.09,
        fs = mh * 0.6;
      if (mh >= 6 && fs >= 5) {
        c.globalAlpha = al * 0.62;
        c.fillStyle = "#030b13";
        c.fillRect(x - mw / 2, my, mw, mh);
        c.globalAlpha = al * 0.6;
        c.strokeStyle = neon[1];
        c.lineWidth = Math.max(0.6, mh * 0.06);
        c.strokeRect(x - mw / 2, my, mw, mh);
        c.save();
        c.beginPath();
        c.rect(x - mw / 2 + 1, my + 1, mw - 2, mh - 2);
        c.clip();
        const tw = measuredWidth(c, "700", slogan, fs);
        c.font = "700 " + Math.round(fs) + "px " + SIGN_FONT;
        c.textAlign = "left";
        const gap = Math.max(mw * 0.5, mw - tw),
          travel = tw + gap;
        const shift = (((t * 34 + n * 41) % travel) + travel) % travel;
        c.globalAlpha = al * 0.9;
        c.fillStyle = "#d9fbff";
        const sx = x + mw * 0.5 - shift;
        c.fillText(slogan, sx, my + mh * 0.52);
        c.fillText(slogan, sx + travel, my + mh * 0.52);
        c.restore();
      }
      c.globalAlpha = 1;
    }
    adPanel(num, side, bw, bh, glow, visTop, visBot) {
      /* 近景路牌广告位：按 item 内的列数渲染（2 列并排 / 1 列铺满 / 空数组不展示） */
      if (bw < 70) return;
      const pick =
        SIGN_ADS[
          Math.abs(Math.floor(Math.sin(num * 12.9898) * 43758.5453)) %
            SIGN_ADS.length
        ];
      const cols = (Array.isArray(pick) ? pick : [])
        .filter((s) => typeof s === "string" && s.length)
        .slice(0, 2);
      if (!cols.length) return;
      const c = this.c,
        pad = bw * 0.11,
        gap = bw * 0.06;
      const colW = cols.length === 1 ? bw - pad * 2 : (bw - pad * 2 - gap) / 2;
      const adh = Math.min(14, Math.max(9, bw * 0.06)) * 1.6;
      /* 广告牌可能高出屏幕，文字只在可见区域内排 */
      const top = Math.max(-bh + pad, visTop + pad);
      const bottom = Math.min(-pad - adh, visBot - pad);
      const avail = bottom - top;
      if (avail < 20) return;
      const maxLines = Math.max(...cols.map((s) => s.length));
      const step = Math.min(colW * 0.98, avail / Math.max(1, maxLines));
      if (step < 9) return;
      /* 单列更宽，字号可以更大；两列时按列宽收紧，保证竖排文字不越界 */
      const fs = Math.max(7, Math.min(colW * 0.92, step * 0.82)),
        cy = (top + bottom) / 2;
      c.save();
      c.scale(-side, 1);
      c.textAlign = "center";
      c.textBaseline = "middle";
      /* 扫描光带 */
      c.globalAlpha = 0.05;
      c.fillStyle = glow;
      c.fillRect(
        -bw / 2,
        -bh + ((this.t * 0.3 + num * 0.11) % 1) * bh,
        bw,
        Math.max(8, bh * 0.03),
      );
      c.globalAlpha = 1;
      /* 竖排文案：单列居中，两列左右分布 */
      c.font = "600 " + Math.round(fs) + "px " + SIGN_FONT;
      c.fillStyle = "#eafffb";
      const centers =
        cols.length === 1 ? [0] : [-bw / 2 + pad + colW / 2, bw / 2 - pad - colW / 2];
      for (let k = 0; k < cols.length; k++) {
        const s = cols[k],
          cx = centers[k];
        const y0 = cy - ((s.length - 1) * step) / 2;
        c.globalAlpha = 0.92;
        for (let i = 0; i < s.length; i++) c.fillText(s[i], cx, y0 + i * step);
      }
      /* 两列时画中缝分隔线 */
      if (cols.length === 2) {
        c.globalAlpha = 0.35;
        c.strokeStyle = glow;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(0, top);
        c.lineTo(0, bottom);
        c.stroke();
      }
      /* 广告角标 */
      c.globalAlpha = 0.85;
      c.textAlign = "right";
      c.font =
        "800 " +
        Math.round(Math.min(14, Math.max(9, bw * 0.06))) +
        "px " +
        SIGN_FONT;
      c.fillStyle = glow;
      c.fillText("AD", bw / 2 - pad, -pad - adh * 0.5);
      c.restore();
    }
    strip(a, b, c, d, color) {
      this.poly(color, a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
    }
    deck() {
      const { c, w, h, r } = this;
      const glow = this.glow || "#2ef5d0";
      /* 断桥索引每帧只扫一遍并复用缓存，替代 filter/map/some 的逐帧分配 */
      const gapIdx = this.gapIdx || (this.gapIdx = []);
      gapIdx.length = 0;
      for (const o of r.items)
        if (o.kind === "gap") gapIdx.push(Math.round(o.z / 1.24));
      if (gapIdx.length > 1) gapIdx.sort((x, y) => x - y);
      const gapSet = this.gapSet || (this.gapSet = new Set());
      gapSet.clear();
      for (const g of gapIdx) gapSet.add(g);
      const nearGap = (n, span) => {
        let lo = 0,
          hi = gapIdx.length - 1,
          hit = -1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (gapIdx[mid] <= n) {
            hit = mid;
            lo = mid + 1;
          } else hi = mid - 1;
        }
        let best = Infinity;
        if (hit >= 0) best = Math.abs(gapIdx[hit] - n);
        if (hit + 1 < gapIdx.length)
          best = Math.min(best, Math.abs(gapIdx[hit + 1] - n));
        return best <= span;
      };
      let edge = 1.636,
        n0 = Math.floor(this.m / 1.24),
        n = n0 + 96;
      let a, b, p, q;
      let turnAt = r.corner.z - this.m;
      while (n > n0 - 7) {
        const dist = n * 1.24 - this.m;
        const important =
          (dist > turnAt - 5 && dist < turnAt + 21) || nearGap(n, 9);
        const span =
          important || dist < 19 ? 1 : dist < 43 ? 2 : dist < 70 ? 3 : 5;
        n -= span;
        let d = n * 1.24 - this.m;
        if (d > this.far) continue;
        if (!a) {
          a = this.point(dist, -edge);
          b = this.point(dist, edge);
        }
        p = this.point(d, -edge);
        q = this.point(d, edge);
        if (
          gapSet.has(n - 1) ||
          gapSet.has(n) ||
          gapSet.has(n + 1) ||
          gapSet.has(n + 2)
        ) {
          if (gapSet.has(n - 1)) {
            this.poly(
              "#071018",
              a.x,
              a.y,
              b.x,
              b.y,
              b.x,
              b.y + 0.25 * b.v,
              a.x,
              a.y + 0.25 * a.v,
            );
            this.line(a.x, a.y, b.x, b.y, "#ff2e63", a.v * 0.075);
          }
          a = p;
          b = q;
          continue;
        }
        if (
          Math.max(a.x, b.x, p.x, q.x) < -3 ||
          Math.min(a.x, b.x, p.x, q.x) > w + 3 ||
          Math.min(a.y, b.y, p.y, q.y) > h + 5
        ) {
          a = p;
          b = q;
          continue;
        }
        /* 湿滑暗色碳纤数据高速路面 */
        c.fillStyle = n % 2 === 0 ? "#07111a" : "#091520";
        c.strokeStyle = "#102a38";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.lineTo(q.x, q.y);
        c.lineTo(p.x, p.y);
        c.closePath();
        c.fill();
        c.stroke();

        /* 路面中央微弱全息反光带 */
        const ax = a.x,
          ay = a.y,
          bx = b.x,
          by = b.y,
          px = p.x,
          py = p.y,
          qx = q.x,
          qy = q.y;
        this.quad(
          glow + "12",
          lerp(ax, bx, 0.4),
          lerp(ay, by, 0.4),
          lerp(ax, bx, 0.6),
          lerp(ay, by, 0.6),
          lerp(px, qx, 0.6),
          lerp(py, qy, 0.6),
          lerp(px, qx, 0.4),
          lerp(py, qy, 0.4),
        );

        /* 双侧发光霓虹导轨 + 三车道全息虚线 */
        for (let end = 0; end < 2; end++) {
          const Ax = end ? bx : ax,
            Ay = end ? by : ay,
            Bx = end ? ax : bx,
            By = end ? ay : by;
          const Px = end ? px : qx,
            Py = end ? py : qy,
            Qx = end ? qx : px,
            Qy = end ? qy : py;
          this.quad(
            "#0a2230",
            Ax,
            Ay,
            lerp(Ax, Bx, 0.042),
            lerp(Ay, By, 0.042),
            lerp(Px, Qx, 0.042),
            lerp(Py, Qy, 0.042),
            Px,
            Py,
          );
          this.quad(
            glow,
            Ax,
            Ay,
            lerp(Ax, Bx, 0.028),
            lerp(Ay, By, 0.028),
            lerp(Px, Qx, 0.028),
            lerp(Py, Qy, 0.028),
            Px,
            Py,
          );
          this.quad(
            "#e8fffb",
            lerp(Ax, Bx, 0.02),
            lerp(Ay, By, 0.02),
            lerp(Ax, Bx, 0.027),
            lerp(Ay, By, 0.027),
            lerp(Px, Qx, 0.027),
            lerp(Py, Qy, 0.027),
            lerp(Px, Qx, 0.02),
            lerp(Py, Qy, 0.02),
          );
          if (n % 3 === 0 || span > 1) {
            this.line(
              lerp(Ax, Bx, 0.347),
              lerp(Ay, By, 0.347),
              lerp(Px, Qx, 0.347),
              lerp(Py, Qy, 0.347),
              span > 1 ? glow + "55" : glow + "b8",
              Math.max(0.6, 0.024 * p.s),
            );
          }
        }
        if (d > 61)
          this.quad(
            "rgba(4,12,22," + clamp((d - 61) / 140) + ")",
            ax,
            ay,
            bx,
            by,
            qx,
            qy,
            px,
            py,
          );
        a = p;
        b = q;
      }
      if (this.night > 0 || this.warm > 0) {
        c.fillStyle = "rgba(255,46,99," + this.warm * 0.08 + ")";
        c.fillRect(0, this.horizon, w, h - this.horizon);
        c.fillStyle = "rgba(12,18,52," + this.night * 0.22 + ")";
        c.fillRect(0, this.horizon, w, h - this.horizon);
      }
      for (const o of r.items) {
        const z = o.z - this.m;
        if (z > this.clearTo || z < -4) continue;
        if (o.kind === "gap") {
          let at = (Math.round(o.z / 1.24) - 2) * 1.24 - this.m;
          for (let i = -6; i < 6; i++) {
            const x = i * 0.25;
            this.strip(
              this.point(at, x),
              this.point(at, x + 0.25),
              this.point(at - 1.03, x + 0.25),
              this.point(at - 1.03, x),
              i % 2 === 0 ? "#ff2e63" : "#09131d",
            );
          }
          for (let l = -1; l <= 1; l++) this.pads(at - 3.3, l, false);
        }
        if (o.kind === "boost") this.pads(z, o.lane, true);
      }
      /* 湿滑赛博路面霓虹倒影层（Additive 混合，拉长光晕模拟雨夜反光） */
      if (!this.reduce) {
        c.save();
        c.globalCompositeOperation = "lighter";
        /* ① 两侧离子护栏在路面边缘的湿滑拖影 */
        for (const side of [-1, 1]) {
          const p0 = this.point(1.5, side * 1.48),
            p1 = this.point(26, side * 1.48);
          c.globalAlpha = 0.14;
          c.strokeStyle = glow;
          c.lineWidth = Math.max(2, p0.v * 0.22);
          c.beginPath();
          c.moveTo(p0.x, p0.y);
          c.lineTo(p1.x, p1.y);
          c.stroke();
        }
        /* ② 角色底盘湿滑反光 */
        const altFade = clamp(1 - r.alt * 0.85 - r.jump * 0.35);
        if (altFade > 0.05) {
          c.globalAlpha = 0.22 * altFade;
          this.oval(
            this.rx,
            this.deckY + this.unit * 0.14,
            this.unit * 0.62,
            this.unit * 0.3,
            this.accent || glow,
          );
        }
        /* ③ 近景发光道具与障碍的路面霓虹倒影 */
        for (const o of r.items) {
          if (o.used || o.smashed) continue;
          const z = o.z - this.m;
          if (z < 0.6 || z > 28) continue;
          const col =
            o.kind === "fish"
              ? "#fcee0a"
              : o.kind === "boost"
                ? "#00f0ff"
                : o.kind === "crab"
                  ? "#ff2a6d"
                  : o.kind === "box" || o.kind === "stack"
                    ? "#ff9e2c"
                    : o.kind === "magnet" || o.kind === "buoy"
                      ? "#38f9d7"
                      : null;
          if (!col) continue;
          const p = this.point(z, o.lane);
          if (p.x < -p.s || p.x > w + p.s) continue;
          const fade = clamp(1 - z / 28);
          c.globalAlpha = 0.17 * fade;
          this.oval(p.x, p.y + p.v * 0.16, p.v * 0.44, p.v * 0.24, col);
        }
        c.restore();
      }
    }
    pads(d, lane, fast) {
      const { t } = this;
      const point = (dz, l) => this.point(d + dz, lane + l);
      this.strip(
        point(2, 0.44),
        point(2, -0.44),
        point(-2, -0.44),
        point(-2, 0.44),
        fast ? "rgba(0,224,255,0.28)" : "rgba(255,46,99,0.28)",
      );
      for (let i = -1; i <= 1; i++) {
        let s = i * 1.18;
        const a = point(s - 0.18, -0.315),
          b = point(s + 0.43, 0),
          cc = point(s - 0.18, 0.315);
        const col =
          Math.floor(t * 8 + 20) % 3 === 1 + i
            ? "#ffffff"
            : fast
              ? "#38f9d7"
              : "#ff5c8a";
        this.line(a.x, a.y, b.x, b.y, col, 0.082 * b.v);
        this.line(b.x, b.y, cc.x, cc.y, col, 0.082 * b.v);
      }
    }
    turnSign(bend, d) {
      /* 全息赛博转向投影牌（替换原木质黄牌） */
      let { c } = this;
      let p = this.point(d, -bend.dir * 1.664);
      const v = p.v;
      if (p.x < -v || p.x > this.w + v || p.y > this.h + v) return;
      const light = this.r.prompt && this.r.corner === bend;
      const locked = light && bend.taken;
      const col = locked ? "#38f9d7" : light ? "#ffb703" : "#00d8ff";
      this.line(p.x, p.y, p.x, p.y - 1.72 * v, "#162636", v * 0.11);
      this.line(p.x, p.y, p.x, p.y - 1.72 * v, col, v * 0.03);
      c.save();
      c.translate(p.x, p.y - v * 1.48);
      c.scale(bend.dir * v, v);
      const paint = (s, fill) => this.poly(fill, -s, -s, s, -s, s, s, -s, s);
      paint(0.68, "#08131f");
      c.strokeStyle = col;
      c.lineWidth = 0.075;
      c.strokeRect(-0.64, -0.64, 1.28, 1.28);
      this.poly(
        col,
        -0.42,
        -0.46,
        0.02,
        -0.46,
        0.46,
        0,
        0.02,
        0.46,
        -0.42,
        0.46,
        0.04,
        0,
      );
      c.restore();
      if (light && Math.sin(this.t * 17 + d * 1.2) > 0)
        this.pic(this.aura, p.x, p.y - 1.5 * v, v * 1.65);
    }
    rail(n, d) {
      let { c, h, w } = this;
      const glow = this.glow || "#2ef5d0";
      const nearCorner = this.r.corner.z - this.m;
      const exposed = d < nearCorner - 4 && d > this.lastEnd + 3;
      if (
        this.r.items.some(
          (o) => o.kind === "gap" && Math.abs(o.z - this.m - d) < 2.2,
        )
      )
        return;
      for (let side of [-1, 1]) {
        const p = this.point(d, side * 1.602),
          q = this.point(d + 4.96, side * 1.602);
        const { v, y, x } = p,
          xx = q.x;
        if (y > h + v) continue;
        if (
          (side === -1 && x < -v * 3 && xx < 0) ||
          (side === 1 && x > w + v * 3 && xx > w)
        )
          continue;
        /* 全息离子护栏光束（Additive 叠加辉光） */
        let top = y - 0.82 * v,
          far = q.y - q.v * 0.82;
        c.save();
        c.globalCompositeOperation = "lighter";
        c.strokeStyle = glow + "48";
        c.lineWidth = v * 0.13;
        c.beginPath();
        c.moveTo(xx, far);
        c.lineTo(x, top);
        c.stroke();
        c.strokeStyle = glow;
        c.lineWidth = v * 0.038;
        c.beginPath();
        c.moveTo(xx, far);
        c.lineTo(x, top);
        c.stroke();
        c.strokeStyle = "#eafffb";
        c.lineWidth = v * 0.016;
        c.beginPath();
        c.moveTo(xx, far);
        c.lineTo(x, top);
        c.stroke();
        c.restore();
        if (x < -3 * v || x > w + 3 * v) continue;
        let width = 0.28 * v;
        const g = c.createLinearGradient(x - width / 2, 0, x + width / 2, 0);
        g.addColorStop(0, "#081420");
        g.addColorStop(0.3, "#1a3e52");
        g.addColorStop(0.75, "#0e2432");
        g.addColorStop(1, "#050d15");
        c.fillStyle = g;
        c.fillRect(x - width / 2, y - v * 1.08, width, v * 1.08);
        this.oval(x, y - 1.08 * v, width * 0.48, v * 0.045, glow);
        this.oval(x, y - 1.085 * v, width * 0.3, v * 0.028, "#eafffb");
        if (this.night > 0.03) {
          c.globalAlpha = this.night * 0.8;
          this.pic(this.aura, x, y - 1.1 * v, v * 1.35);
          c.globalAlpha = 1;
        }
        const num = n + (side === 1 ? 4 : 0);
        const palm = num % 9 === 0;
        if (
          exposed &&
          (palm || num % 9 === 1) &&
          d > (palm ? 6 : -5) &&
          (!palm || n >= 4) &&
          d < this.clearTo - 2 &&
          Math.abs(this.sa) < 0.1
        ) {
          let size = palm ? 5.23 * v : 1.44 * v;
          let pot = x + side * (palm ? 0.88 : 1.02) * v;
          const fade = palm ? clamp((d - 6) / 9) : 1;
          c.save();
          c.globalAlpha *= fade;
          this.oval(
            pot,
            y + 0.78 * v,
            0.5 * v,
            0.075 * v,
            "rgba(4,20,30,0.45)",
          );
          this.line(x, y - 0.01 * v, pot, y - 0.01 * v, glow + "88", 0.055 * v);
          c.translate(pot, y);
          c.scale(-side, 1);
          if (palm) {
            const bw = size * 0.62,
              bh = size * 1.5;
            c.fillStyle = "#07131e";
            c.strokeStyle = glow + "aa";
            c.lineWidth = Math.max(0.7, v * 0.024);
            c.beginPath();
            c.rect(-bw / 2, -bh, bw, bh);
            c.fill();
            c.stroke();
            const ad = num % 18 === 0;
            for (let q = 0; q < 5; q++) {
              const ly = -bh + (bh * (q + 0.6)) / 5.4;
              c.globalAlpha =
                fade *
                ((ad ? 0.14 : 0.35) +
                  (ad ? 0.18 : 0.55) *
                    Math.abs(Math.sin(this.t * 2.2 + q + num)));
              c.fillStyle = q % 2 ? glow : "#ff2e63";
              c.fillRect(-bw * 0.32, ly, bw * 0.64, Math.max(0.8, bh * 0.035));
              c.globalAlpha = fade;
            }
            if (ad && d > 11)
              this.adPanel(num, side, bw, bh, glow, -y, this.h - y);
            c.fillStyle = glow;
            c.fillRect(-bw * 0.5, -bh - 1, bw, Math.max(1, v * 0.02));
          } else {
            const th = size * 0.92;
            c.strokeStyle = "#7fd9ce";
            c.lineWidth = Math.max(0.7, v * 0.024);
            c.beginPath();
            c.moveTo(0, 0);
            c.lineTo(0, -th);
            c.stroke();
            c.beginPath();
            c.moveTo(-th * 0.24, 0);
            c.lineTo(0, -th * 0.62);
            c.lineTo(th * 0.24, 0);
            c.stroke();
            c.globalAlpha = 0.45 + 0.5 * Math.abs(Math.sin(this.t * 2.6 + num));
            c.fillStyle = glow;
            c.beginPath();
            c.arc(0, -th, v * 0.075, 0, tau);
            c.fill();
          }
          c.restore();
        }
      }
    }
    flags(p, n) {
      /* 高空赛博全息里程碑光拱（纯远景氛围，抬高至不干扰障碍物判断） */
      let { c } = this,
        { s, v, x, y } = p;
      const glow = this.glow || "#00f0ff";
      const ht = v * 4.85;
      for (let i of [-1, 1]) {
        const px = x + i * s * 1.65;
        this.line(px, y, px, y - ht, "#08131f", v * 0.13);
        this.line(
          px - i * v * 0.03,
          y,
          px - i * v * 0.03,
          y - ht,
          glow,
          v * 0.035,
        );
        this.oval(px, y - ht, 0.1 * v, 0.1 * v, "#ff2a6d");
      }
      /* 高空双层细激光横梁 */
      const xL = x - s * 1.65,
        xR = x + s * 1.65,
        ty = y - ht;
      this.line(xL, ty, xR, ty, "#ff2a6d", v * 0.085);
      this.line(xL, ty, xR, ty, "#ffe0ea", v * 0.024);
      this.line(xL, ty + v * 0.22, xR, ty + v * 0.22, glow + "66", v * 0.035);
      /* 中央悬浮赛博阶段编号牌：SEC 01 代码提交 … SEC 10 线上观测 */
      const label = Ride.stageLabel(this.r.stage);
      const fs = Math.max(8, Math.round(v * 0.24));
      c.save();
      c.font = "800 " + fs + "px " + SIGN_FONT;
      const tw = c.measureText(label).width;
      const bw = Math.max(v * 2.8, tw + v * 0.52),
        bh = Math.max(fs * 1.65, v * 0.44);
      c.fillStyle = "rgba(8,14,24,0.9)";
      c.strokeStyle = "#ff2a6d";
      c.lineWidth = Math.max(0.8, v * 0.03);
      c.fillRect(x - bw / 2, ty - bh * 0.5, bw, bh);
      c.strokeRect(x - bw / 2, ty - bh * 0.5, bw, bh);
      c.fillStyle = "#fcee0a";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(label, x, ty + v * 0.01);
      c.restore();
    }
    gate(x, y, half, v, all) {
      /* 猩红激光安全阻断门（需要下蹲滑铲通过） */
      const { c } = this;
      const bar = y - 1.88 * v;
      const lo = x - half,
        hi = x + half;
      for (let i of [-1, 1]) {
        let u = x + half * i;
        this.line(u, y, u, bar - 0.35 * v, "#0a1520", v * 0.12);
        this.line(
          u - v * 0.02,
          y,
          u - v * 0.02,
          bar - 0.35 * v,
          "#2ef5d0",
          v * 0.04,
        );
        this.oval(u, y, 0.13 * v, 0.04 * v, "#061822");
        this.oval(u, bar - 0.32 * v, 0.12 * v, 0.12 * v, "#ff2e63");
      }
      /* 主激光发射横梁 */
      c.fillStyle = "#09131d";
      c.fillRect(lo, bar - v * 0.28, half * 2, v * 0.56);
      c.fillStyle = "rgba(255,46,99,0.22)";
      c.fillRect(lo, bar - v * 0.34, half * 2, v * 0.68);
      /* 高亮双层激光光束 */
      c.fillStyle = "#ff2e63";
      c.fillRect(lo, bar - 0.25 * v, half * 2, 0.07 * v);
      c.fillStyle = "#ff2e63";
      c.fillRect(lo, bar + 0.18 * v, half * 2, 0.07 * v);
      c.fillStyle = "#ffd6e0";
      c.fillRect(lo, bar - 0.23 * v, half * 2, 0.025 * v);
      for (let i = lo; i < hi - 0.44 * v; i += v * 0.48) {
        this.poly(
          "rgba(255,46,99,0.68)",
          i,
          bar + 0.16 * v,
          i + 0.18 * v,
          bar + 0.16 * v,
          i + 0.36 * v,
          bar - 0.16 * v,
          i + 0.18 * v,
          bar - 0.16 * v,
        );
      }
      for (let l of all ? [-1, 0, 1] : [0]) {
        let mid = x + l * half * 0.65;
        this.oval(mid, bar, v * 0.44, v * 0.44, "#071420");
        c.beginPath();
        c.arc(mid, bar, v * 0.43, 0, tau);
        c.strokeStyle = "#38f9d7";
        c.lineWidth = v * 0.055;
        c.stroke();
        this.line(mid, bar - 0.2 * v, mid, bar + 0.18 * v, "#eafffb", 0.09 * v);
        for (let side of [-1, 1])
          this.line(
            mid + side * v * 0.18,
            bar - 0.01 * v,
            mid,
            bar + 0.18 * v,
            "#eafffb",
            v * 0.085,
          );
      }
    }
    object(o, d, p) {
      const { r, t, c } = this;
      const { s, v } = p;
      let x = p.x,
        y = p.y,
        k = o.kind;
      if (o.smashed || k === "gap" || k === "boost") return;
      if (x < -s || x > this.w + s) return;
      if (k === "fish") {
        if (o.used) return;
        let lift = o.y + 0.58 + 0.07 * Math.sin(t * 4.5 + o.z);
        let size = v * 1.12;
        let pullF = 0;
        if (r.air || r.magnet || r.autoMagnet) {
          pullF = clamp((9 - d) / 7);
          lift += r.alt * 2.12 + pullF * 0.67;
          x += (this.rx - x) * pullF * pullF;
        }
        this.pic(this.shadow, x, y, 0.9 * v, 0.2 * v);
        y -= v * lift;
        /* 磁铁电磁牵引光弧（吸取附近 T币时的实时能量连接） */
        if (pullF > 0.08 && !this.reduce) {
          const sx = this.rx,
            sy = this.ry - this.unit * 0.72;
          const mx = (sx + x) * 0.5 + Math.sin(t * 22 + o.z) * v * 0.24;
          const my = (sy + y) * 0.5 - v * 0.22;
          c.save();
          c.globalCompositeOperation = "lighter";
          c.globalAlpha = pullF * 0.55;
          c.strokeStyle = "#00f0ff";
          c.lineWidth = Math.max(1.2, v * 0.065);
          c.beginPath();
          c.moveTo(sx, sy);
          c.quadraticCurveTo(mx, my, x, y);
          c.stroke();
          c.globalAlpha = pullF * 0.72;
          c.strokeStyle = "#eafffb";
          c.lineWidth = Math.max(0.8, v * 0.025);
          c.stroke();
          c.restore();
        }
        c.save();
        c.globalCompositeOperation = "lighter";
        this.pic(this.goldAura || this.aura, x, y, size * 1.72);
        c.restore();
        c.save();
        c.translate(x, y);
        const spinScale = 0.84 + 0.16 * Math.cos(t * 4.2 + o.z * 0.55);
        this.pic(images.fish, 0, 0, size * spinScale, size);
        c.restore();
        this.star(
          x - 0.12 * v,
          y - 0.23 * v,
          v * (0.11 + 0.055 * Math.sin(o.z + t * 5)),
          "#fff4b8",
        );
        return;
      }
      if (o.used && ["magnet", "buoy", "boost"].includes(k)) return;
      if (k === "arch" || k === "gate") {
        let wide = k === "gate",
          hw = wide ? 1.53 * s : 0.49 * s;
        c.fillStyle = "rgba(255,46,99,0.22)";
        c.fillRect(x - hw, y, hw * 2, 0.08 * v);
        this.gate(x, y, hw, v, wide);
        return;
      }
      this.pic(this.shadow, x + 0.08 * v, y, 1.18 * s, 0.44 * v);
      if (k === "box" || k === "stack") {
        let size = 1.98 * v;
        this.oval(
          x,
          y - 0.04 * v,
          0.86 * v,
          0.16 * v,
          "rgba(255,112,166,0.32)",
        );
        this.pic(images.box, x, y, size, size, 0.5, 0.9);
        if (k === "stack")
          this.pic(
            images.box,
            x - 0.03 * v,
            y - 1.32 * v,
            size,
            size,
            0.5,
            0.9,
          );
      } else if (k === "crab") {
        const bob = 0.035 * v * Math.sin(t * 12 + o.z);
        this.oval(x, y - 0.04 * v, 0.82 * v, 0.16 * v, "rgba(255,158,44,0.38)");
        this.pic(
          images.crab,
          x + bob * 0.5,
          y,
          1.82 * v,
          1.82 * v - bob,
          0.5,
          0.9,
        );
      } else {
        y -= (0.95 + Math.sin(t * 4.2 + o.z) * 0.12) * v;
        this.pic(this.aura, x, y, v * 2.15);
        this.oval(x, y, v * 0.68, v * 0.68, "rgba(10,32,46,0.52)");
        c.beginPath();
        c.arc(x, y, v * 0.68, 0, tau);
        c.lineWidth = 0.045 * v;
        c.strokeStyle = "#38f9d7";
        c.stroke();
        this.pic(images[k], x, y, 1.18 * v);
        this.star(x - v * 0.42, y - v * 0.45, 0.19 * v, "#eafffb");
      }
    }
    halos() {
      const { c, r, t } = this;
      for (let o of r.rings) {
        const dz = o.z - r.meters;
        if (o.taken || dz <= 0.4) continue;
        const p = this.point(dz, o.lane),
          v = p.v;
        let x = p.x,
          y = p.y - v * 2.95;
        c.save();
        c.translate(x, y);
        c.globalAlpha = clamp((52 - dz) / 21) * r.alt;
        c.globalCompositeOperation = "lighter";
        let rad = v * 1.18;
        this.pic(this.aura, 0, 0, v * 2.75);
        for (let [col, width] of [
          ["rgba(56,249,215,0.36)", 0.25],
          ["#00c8ff", 0.13],
          ["#38f9d7", 0.075],
          ["#eafffb", 0.035],
        ]) {
          c.beginPath();
          c.arc(0, 0, rad, 0, tau);
          c.strokeStyle = col;
          c.lineWidth = width * v;
          c.stroke();
        }
        for (let j = 0; j < 5; j++) {
          let a = t * 2.1 + (j * tau) / 5;
          this.star(rad * Math.cos(a), rad * Math.sin(a), 0.22 * v, "#eafffb");
        }
        c.globalCompositeOperation = "source-over";
        this.pic(images.fish, 0, 0, v * 1.25);
        c.restore();
      }
    }
    rider() {
      const { c, r, t, rx: x, deckY: y, unit: v, ry } = this;
      const cfg = getSkinConfig(this.skin);
      const char = this.character || CHARACTERS[0];
      const motion = cfg.motionType || "runner";
      const sprite = skinSprites[cfg.sprite];
      const hasSprite = !!(sprite && sprite.naturalWidth);
      const flying = r.alt > 0.24,
        wing = r.air && r.stunt > 0;
      const phase = r.step * tau;
      const sc = this.riderSize * (cfg.scale || 1.08) * (1 - 0.04 * r.alt);
      const a = r.jump / 1.78 + r.alt;
      const accent = char.accent || cfg.accent || "#2ef5d0",
        glow = char.glow || cfg.glow || "#38f9d7";

      /* 地面接触影 + 赛博底盘反光 */
      const shadowScale =
        motion === "aircraft" ? 0.68 : motion === "tank" ? 1.06 : 0.78;
      this.pic(
        this.shadow,
        x + 0.015 * sc,
        y,
        sc * (shadowScale - 0.22 * a),
        sc * (0.18 - 0.055 * a),
      );
      c.globalAlpha = 0.26 * (1 - a);
      this.oval(x, y, v * 0.52, v * 0.095, accent);
      c.globalAlpha = 1;

      /* 角色专属被动光环（克劳德霸体符文环） & 高连击/超频递增能量场 */
      if (!this.reduce) {
        const comboHeat = clamp(((r.combo || 0) - 4) / 10);
        const isClaude = char.id === "claude";
        if (isClaude || comboHeat > 0 || r.air || r.surge > 0.25) {
          const rad = sc * (0.46 + 0.04 * Math.sin(t * 7));
          const cy = ry - sc * 0.44;
          c.save();
          c.globalCompositeOperation = "lighter";
          if (isClaude) {
            /* 克劳德：旋转琥珀金几何霸体环 */
            c.translate(x, cy);
            c.rotate(t * 1.4);
            c.globalAlpha = 0.28 + 0.1 * Math.sin(t * 5);
            c.strokeStyle = "#ffb703";
            c.lineWidth = Math.max(1.4, sc * 0.014);
            c.setLineDash([sc * 0.14, sc * 0.09]);
            c.beginPath();
            c.arc(0, 0, rad * 1.02, 0, tau);
            c.stroke();
            c.setLineDash([]);
          } else {
            const auraAlpha = Math.max(
              comboHeat * 0.34,
              r.air ? 0.32 : clamp(r.surge) * 0.22,
            );
            c.globalAlpha = auraAlpha;
            c.strokeStyle = glow;
            c.lineWidth = Math.max(1.4, sc * (0.012 + comboHeat * 0.014));
            c.beginPath();
            c.arc(
              x,
              cy,
              rad,
              t * 2.2,
              t * 2.2 + tau * (0.45 + comboHeat * 0.45),
            );
            c.stroke();
          }
          c.restore();
        }
      }

      /* 护盾力场（Additive 辉光） */
      if (r.shield) {
        const rad = sc * 0.52;
        c.save();
        c.globalCompositeOperation = "lighter";
        this.oval(x, ry - sc * 0.46, rad, rad, "rgba(56,249,215,0.16)");
        c.beginPath();
        c.arc(x, ry - sc * 0.46, rad, 0, tau);
        c.lineWidth = sc * 0.018;
        c.strokeStyle = glow;
        c.stroke();
        c.beginPath();
        c.arc(x, ry - sc * 0.46, rad * 0.92, t * 2.4, t * 2.4 + 1.2);
        c.strokeStyle = "#eafffb";
        c.lineWidth = sc * 0.024;
        c.stroke();
        c.restore();
      }

      /* 计算不同载具/形态的程序化运动姿态 */
      let bobY = 0,
        tilt = 0,
        sx = 1,
        sy = 1,
        frameIdx = 0;
      const fMap = cfg.frames || {
        run: [0],
        jump: 0,
        soar: 0,
        duck: 0,
        bankLeft: 0,
        bankRight: 0,
      };
      const bankingDir = this.bank + r.lean;

      if (motion === "aircraft") {
        /* 飞行载具：平滑悬空浮沉 + 3D 滚转压弯 + 搞笑表情全套 */
        bobY = -sc * 0.09 + Math.sin(t * 4.8) * sc * 0.024 + r.fold * sc * 0.07;
        tilt =
          this.bank * 0.32 +
          r.lean * 0.26 +
          this.tangent * 0.24 +
          r.bump * 0.38 * Math.sin(t * 30);
        sx = 1 + r.land * 0.08;
        sy = 1 - r.fold * 0.14 - r.land * 0.14;
        const runArr = fMap.run || [0];
        if ((r.bump > 0.06 || !!r.reason) && fMap.hit != null)
          frameIdx = fMap.hit;
        else if (flying && fMap.soar != null) frameIdx = fMap.soar;
        else if (r.fold > 0.28 && fMap.duck != null) frameIdx = fMap.duck;
        else if (r.jump > 0.18 && fMap.jump != null) frameIdx = fMap.jump;
        else if (
          r.danger > 0.42 &&
          this.glanceT > 0 &&
          this.glanceDir < 0 &&
          fMap.panicLeft != null
        )
          frameIdx = fMap.panicLeft;
        else if (
          r.danger > 0.42 &&
          this.glanceT > 0 &&
          this.glanceDir > 0 &&
          fMap.panicRight != null
        )
          frameIdx = fMap.panicRight;
        else if (
          (bankingDir < -0.14 || (this.glanceT > 0 && this.glanceDir < 0)) &&
          fMap.bankLeft != null
        )
          frameIdx = fMap.bankLeft;
        else if (
          (bankingDir > 0.14 || (this.glanceT > 0 && this.glanceDir > 0)) &&
          fMap.bankRight != null
        )
          frameIdx = fMap.bankRight;
        else
          frameIdx =
            runArr[
              ((Math.floor(r.step * 5.5) % runArr.length) + runArr.length) %
                runArr.length
            ];
      } else if (motion === "tank") {
        /* 地面重装载具：高频履带微震 + 稳重低重心 */
        bobY = !flying && r.jump < 0.05 ? Math.sin(t * 44) * sc * 0.006 : 0;
        tilt =
          this.bank * 0.26 +
          r.lean * 0.18 +
          this.tangent * 0.22 +
          r.bump * 0.34 * Math.sin(t * 30);
        sx = 1 + r.land * 0.14;
        sy = 1 - r.fold * 0.16 - r.land * 0.28;
        const runArr = fMap.run || [0];
        frameIdx = runArr[Math.floor(r.step * 8) % runArr.length];
      } else {
        /* 双足跑酷（默认 2 头身 TRAE 宝）：真实双峰步态起伏 + 变道侧身回眸 */
        /* 16 帧 3D 序列已内置真实双峰步态起伏，此处仅叠加超频悬浮与蹲伏微调 */
        bobY =
          r.fold * sc * 0.055 + (flying ? Math.sin(t * 6.5) * sc * 0.02 : 0);
        tilt =
          this.bank * 0.36 +
          r.lean * 0.28 +
          this.tangent * 0.26 +
          r.bump * 0.4 * Math.sin(t * 33);
        /* 落地压缩弹性 + 起跳微拉长 + 蹲伏压缩 */
        const stretch = r.jump > 0.15 ? 0.045 : 0;
        sx = 1 + r.land * 0.15 - stretch * 0.4 + r.fold * 0.08;
        sy = 1 - r.land * 0.28 + stretch - r.fold * 0.22 + r.bump * 0.08;

        const runArr = fMap.run || [
          0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
        ];
        const cadence = runArr.length >= 12 ? 14.5 : 7.5;
        if ((r.bump > 0.06 || !!r.reason) && fMap.hit != null)
          frameIdx = fMap.hit;
        else if (flying && fMap.soar != null) frameIdx = fMap.soar;
        else if (r.fold > 0.28 && fMap.duck != null) frameIdx = fMap.duck;
        else if (r.jump > 0.18 && fMap.jump != null) frameIdx = fMap.jump;
        else if (
          r.danger > 0.42 &&
          this.glanceT > 0 &&
          this.glanceDir < 0 &&
          fMap.panicLeft != null
        )
          frameIdx = fMap.panicLeft;
        else if (
          r.danger > 0.42 &&
          this.glanceT > 0 &&
          this.glanceDir > 0 &&
          fMap.panicRight != null
        )
          frameIdx = fMap.panicRight;
        else if (
          (bankingDir < -0.14 || (this.glanceT > 0 && this.glanceDir < 0)) &&
          fMap.bankLeft != null
        )
          frameIdx = fMap.bankLeft;
        else if (
          (bankingDir > 0.14 || (this.glanceT > 0 && this.glanceDir > 0)) &&
          fMap.bankRight != null
        )
          frameIdx = fMap.bankRight;
        else
          frameIdx =
            runArr[
              ((Math.floor(r.step * cadence) % runArr.length) + runArr.length) %
                runArr.length
            ];
      }
      if (wing) tilt += 0.14 * Math.sin((r.stunt / 0.57) * tau);

      const anchorY = cfg.anchorY || 0.94;
      const drawW = sc,
        drawH = sc;

      /* 飞行角色专属翼尖凝结尾迹（trae-jet / gpt，压弯/超频/加速时高亮） */
      if (motion === "aircraft" && !this.reduce) {
        const wingSpan = sc * 0.42;
        const wingY = ry + bobY - sc * 0.44;
        const cosT = Math.cos(tilt),
          sinT = Math.sin(tilt);
        const boostAlpha =
          0.32 +
          clamp(Math.abs(bankingDir) * 0.7) * 0.35 +
          (r.air ? 0.3 : clamp(r.surge) * 0.28);
        for (let sIdx = 0; sIdx < 2; sIdx++) {
          const side = sIdx === 0 ? -1 : 1;
          const trail = this.contrails[sIdx];
          for (let ti = 0; ti < trail.length; ti++) {
            trail[ti].y += this.unit * 0.18;
          }
          trail.push({
            x: x + side * wingSpan * cosT,
            y: wingY + side * wingSpan * sinT,
          });
          if (trail.length > 13) trail.shift();
          if (trail.length > 2) {
            c.save();
            c.globalCompositeOperation = "lighter";
            c.lineCap = "round";
            for (let ti = 1; ti < trail.length; ti++) {
              const u = ti / trail.length;
              c.globalAlpha = u * u * boostAlpha;
              c.strokeStyle = ti > trail.length - 4 ? "#eafffb" : glow;
              c.lineWidth = Math.max(1.2, sc * 0.026 * u);
              c.beginPath();
              c.moveTo(trail[ti - 1].x, trail[ti - 1].y);
              c.lineTo(trail[ti].x, trail[ti].y);
              c.stroke();
            }
            c.restore();
          }
        }
      } else if (this.contrails[0].length || this.contrails[1].length) {
        this.contrails[0].length = 0;
        this.contrails[1].length = 0;
      }

      /* 超频/加速全息残影（Additive 霓虹拖尾） */
      if (hasSprite && !this.reduce && (r.air || r.surge > 0.18)) {
        const ghostStrength = r.air ? 0.34 : clamp(r.surge) * 0.26;
        for (let gIdx = 2; gIdx >= 1; gIdx--) {
          c.save();
          c.globalCompositeOperation = "lighter";
          c.translate(
            x - r.lean * sc * 0.07 * gIdx,
            ry + bobY + sc * 0.035 * gIdx,
          );
          c.rotate(tilt);
          c.scale(sx * (1 - 0.03 * gIdx), sy * (1 - 0.03 * gIdx));
          c.globalAlpha = ghostStrength / gIdx;
          drawSpriteFrame(c, sprite, cfg, frameIdx, drawW, drawH, anchorY);
          c.restore();
        }
      }

      c.save();
      c.translate(x, ry + bobY);
      if (r.guard && r.alt < 0.08 && !r.reason)
        c.globalAlpha = 0.73 + 0.27 * Math.cos(32 * t);
      c.rotate(tilt);
      c.scale(sx, sy);

      /* 超频全息能量翼（Additive 辉光，所有角色超频滑翔时在背后绽放） */
      if (flying) {
        c.save();
        c.globalCompositeOperation = "lighter";
        if (hasSprite) c.globalAlpha = 0.62;
        drawCyberWings(c, drawW, drawH, t, accent, glow);
        c.restore();
      }

      /* 载具推进尾焰（飞行角色常驻双联 Additive 离子尾焰，随速度/超频动态伸缩） */
      if (
        motion === "aircraft" ||
        (motion === "tank" && (r.jump > 0.1 || flying))
      ) {
        const jetPower = r.air
          ? 1.05
          : r.surge > 0.1
            ? 0.85
            : 0.48 + clamp((r.speed - 18) / 26) * 0.32;
        c.save();
        c.globalCompositeOperation = "lighter";
        drawJetPlumes(c, drawW, drawH, t, cfg.thrusters, glow, jetPower);
        c.restore();
      }

      if (hasSprite) {
        if (cfg.filter) c.filter = cfg.filter;
        drawSpriteFrame(c, sprite, cfg, frameIdx, drawW, drawH, anchorY);
        if (cfg.filter) c.filter = "none";
        /* 受击 / 格挡角色轮廓闪白（复用离屏画布 source-atop，零逐帧分配） */
        if (this.flashT > 0 && !this.reduce) {
          const fs = 160;
          if (!this.flashCv) {
            this.flashCv = document.createElement("canvas");
            this.flashCv.width = fs;
            this.flashCv.height = fs;
          }
          const fc = this.flashCv.getContext("2d");
          fc.clearRect(0, 0, fs, fs);
          fc.save();
          fc.translate(fs * 0.5, fs * anchorY);
          drawSpriteFrame(fc, sprite, cfg, frameIdx, fs, fs, anchorY);
          fc.globalCompositeOperation = "source-atop";
          fc.fillStyle = this.flashCol;
          fc.fillRect(-fs, -fs, fs * 2, fs * 2);
          fc.restore();
          c.save();
          c.globalCompositeOperation = "lighter";
          c.globalAlpha =
            clamp(this.flashT / Math.max(0.01, this.flashDur)) * 0.85;
          c.drawImage(
            this.flashCv,
            -drawW * 0.5,
            -drawH * anchorY,
            drawW,
            drawH,
          );
          c.restore();
        }
      } else {
        /* 图片加载完成前的平滑兜底 */
        let h = sc * 0.94,
          w = (h * 370) / 304;
        c.save();
        c.translate(-w * 0.5, -h * 0.91);
        const mode = flying
          ? "soar"
          : r.fold > 0.45
            ? "tuck"
            : r.jump > 0.24
              ? "jump"
              : "run";
        drawTraeBot(
          c,
          w,
          h,
          phase,
          mode,
          this.skin,
          Math.max(r.surge, clamp((r.speed - 25) / 14)),
        );
        c.restore();
      }
      c.restore();

      /* 磁铁环绕特效 */
      if ((r.magnet > 0 || r.autoMagnet) && !r.air) {
        const ang = t * 3.1,
          x0 = x + Math.sin(ang) * sc * 0.38,
          y0 = ry - sc * 0.42 + Math.cos(ang) * sc * 0.05;
        this.pic(this.aura, x0, y0, sc * 0.32);
        this.pic(images.magnet, x0, y0, sc * 0.2);
      }
    }
    burst(kind, n = 10, where = 0) {
      if (!this.r) return;
      const v = this.unit;
      const cfg = getSkinConfig(this.skin);
      const spark = cfg.sparkColor || "#38f9d7";
      const col =
        kind === "catch"
          ? ["#fcee0a", "#ffd140", "#fff6c2"]
          : kind === "hit"
            ? ["#ff2a6d", "#ff7b54", "#ffffff"]
            : [spark, "#00d8ff", "#eafffb"];
      const baseY =
        this.ry - v * (kind === "land" || kind === "leap" ? 0.06 : 0.52);
      const count = Math.min(n, kind === "catch" ? 6 : n);
      for (let i = 0; i < count; i++) {
        const a =
          kind === "land" || kind === "leap"
            ? Math.PI * 0.15 + Math.random() * Math.PI * 0.7
            : Math.random() * tau;
        const L = Math.random() * 1.45 + 0.55;
        this.bits.push({
          x: this.rx + where * v + (Math.random() - 0.5) * v * 0.25,
          y: baseY,
          vx: L * v * Math.cos(a),
          vy:
            (kind === "land"
              ? Math.abs(Math.sin(a)) * -0.85
              : Math.sin(a) * L - 0.85) * v,
          size: v * (0.028 + Math.random() * 0.042),
          life: 0,
          duration: 0.22 + Math.random() * 0.22,
          col: col[i % 3],
          streak: i % 2 === 0,
        });
      }
      if (this.bits.length > 150) this.bits.splice(0, this.bits.length - 150);
    }
    /* 数值飘字：白描边 + 加粗斜体，撞击扣分与加分都直接在视线焦点弹出 */
    float(text, col, scale = 1) {
      if (!this.r) return;
      const lift = this.riderSize || this.unit * 2.8;
      this.floats.push({
        text,
        col,
        scale,
        x: this.rx,
        y: this.ry - lift * 1.04,
        life: 0,
        duration: 1.05,
      });
      if (this.floats.length > 4) this.floats.shift();
    }
    effects(dt) {
      let { c, r, w, h, t } = this;
      const cfg = getSkinConfig(this.skin);
      const spark = cfg.sparkColor || "#38f9d7";
      const rush = Math.max(
        r.alt,
        r.surge * 0.72,
        Math.abs(this.bank) * 0.82,
        0.1 + clamp((r.speed - 18) / 34),
      );
      /* 地面透视冲击波环（落地 / 格挡 / 加速 / 超频 / 粉碎 / 复活） */
      if (!this.reduce && this.waves.length) {
        c.save();
        c.globalCompositeOperation = "lighter";
        for (const wv of this.waves) {
          wv.life += dt;
          const u = clamp(wv.life / wv.duration);
          const ease = 1 - Math.pow(1 - u, 3);
          const rx = lerp(wv.r0, wv.r1, ease);
          const ry = rx * 0.28;
          const al = (1 - u) * 0.85;
          c.globalAlpha = al;
          c.strokeStyle = wv.col;
          c.lineWidth = Math.max(1.5, this.unit * 0.11 * (1 - u * 0.65));
          c.beginPath();
          c.ellipse(wv.x, wv.y, rx, ry, 0, 0, tau);
          c.stroke();
          c.globalAlpha = al * 0.75;
          c.strokeStyle = "#eafffb";
          c.lineWidth = Math.max(1, this.unit * 0.036 * (1 - u * 0.5));
          c.beginPath();
          c.ellipse(wv.x, wv.y, rx * 0.92, ry * 0.92, 0, 0, tau);
          c.stroke();
        }
        c.restore();
        this.waves = this.waves.filter((wv) => wv.life < wv.duration);
      } else if (this.reduce && this.waves.length) {
        this.waves = [];
      }
      if (!this.reduce) {
        c.save();
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = rush * 0.55;
        for (let j = 0; j < 28; j++) {
          let a = j * 2.4,
            f = (t * 1.68 + j * 0.439) % 1;
          let lx = Math.sin(a) * w * 0.5,
            ly = Math.cos(a) * h * 0.6;
          let x = w / 2 + lx * f,
            y = 0.45 * h + ly * f;
          if (f > 0.61)
            this.line(
              x,
              y,
              x + lx * 0.18,
              y + ly * 0.18,
              j % 3 === 0 ? spark : "#ffffff",
              clamp(f * 2 - 1) * 2.4 + 0.3,
            );
        }
        c.restore();
      }
      if (!this.reduce) {
        /* 压弯 / 滑铲 / 冲刺时从脚底迸出赛博霓虹电火花 */
        if (
          (Math.abs(this.bank) > 0.22 || r.surge > 0.35 || r.fold > 0.4) &&
          !r.jump &&
          r.alt < 0.28
        ) {
          for (let k of [-1, 1]) {
            this.bits.push({
              x: this.rx + k * 0.14 * this.unit,
              y: this.ry - 0.02 * this.unit,
              vx: this.unit * (k * 1.35 - this.bank * 2.3),
              vy: this.unit * (0.35 + Math.random() * 0.4),
              size: this.unit * 0.046,
              life: 0,
              duration: 0.16 + Math.random() * 0.12,
              col: Math.random() > 0.35 ? spark : "#fcee0a",
              streak: true,
            });
          }
        }
        /* 常规奔跑脚底细微推进电弧 */
        if ((r.alt > 0.16 || !r.jump) && Math.random() < dt * 16) {
          const fly = r.alt > 0.16;
          this.bits.push({
            x:
              this.rx +
              this.unit *
                (fly
                  ? (Math.random() - 0.5) * 1.4
                  : (Math.random() - 0.5) * 0.38),
            y: this.ry - this.unit * (fly ? 0.45 : 0.03),
            vx: (Math.random() - 0.5) * this.unit * 0.7,
            vy: this.unit * (fly ? 2.6 : 0.55),
            size: this.unit * (0.024 + Math.random() * 0.028),
            life: 0,
            duration: fly ? 0.3 : 0.18,
            col: fly ? spark : "#b6fff2",
            streak: true,
          });
        }
        c.save();
        c.globalCompositeOperation = "lighter";
        for (let b of this.bits) {
          b.life += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy += this.unit * 4.2 * dt;
          const al = clamp(1 - b.life / b.duration);
          c.globalAlpha = al;
          if (b.shape === "shard" || b.shape === "wire") {
            b.rot = (b.rot || 0) + (b.vrot || 8) * dt;
            const s = b.size * (0.65 + 0.35 * al);
            c.save();
            c.translate(b.x, b.y);
            c.rotate(b.rot);
            if (b.shape === "wire") {
              c.strokeStyle = b.col;
              c.lineWidth = Math.max(1.4, s * 0.22);
              c.strokeRect(-s * 0.5, -s * 0.5, s, s);
            } else {
              c.fillStyle = b.col;
              c.fillRect(-s * 0.5, -s * 0.5, s, s * 0.78);
            }
            c.restore();
          } else if (b.streak) {
            this.line(
              b.x,
              b.y,
              b.x - b.vx * 0.042,
              b.y - b.vy * 0.042,
              b.col,
              Math.max(1.2, b.size * 0.65),
            );
          } else {
            const s = b.size * 0.85;
            c.fillStyle = b.col;
            c.beginPath();
            c.moveTo(b.x, b.y - s);
            c.lineTo(b.x + s * 0.75, b.y);
            c.lineTo(b.x, b.y + s);
            c.lineTo(b.x - s * 0.75, b.y);
            c.closePath();
            c.fill();
          }
        }
        c.restore();
      }
      this.bits = this.reduce
        ? []
        : this.bits.filter((b) => b.life < b.duration);
      if (this.floats.length) {
        const base = Math.max(22, this.unit * 0.26);
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.lineJoin = "round";
        c.miterLimit = 2;
        for (const f of this.floats) {
          f.life += dt;
          const u = clamp(f.life / f.duration),
            al = 1 - u;
          /* 前 0.12s 轻微放大回弹，强化“砸出来”的冲击感 */
          const pop = 1 + Math.max(0, 0.12 - f.life) * 1.6;
          const size = base * (f.scale || 1) * pop;
          c.font = "900 italic " + size.toFixed(1) + "px " + MONO;
          c.globalAlpha = al;
          c.shadowColor = "#000";
          c.shadowBlur = 10 * al;
          c.lineWidth = Math.max(3, size * 0.18);
          c.strokeStyle = "#ffffff";
          c.strokeText(f.text, f.x, f.y - u * this.unit * 0.62);
          c.shadowBlur = 18 * al;
          c.shadowColor = f.col;
          c.fillStyle = f.col;
          c.fillText(f.text, f.x, f.y - u * this.unit * 0.62);
        }
        c.shadowBlur = 0;
        c.globalAlpha = 1;
        c.textAlign = "start";
        c.textBaseline = "alphabetic";
        this.floats = this.floats.filter((f) => f.life < f.duration);
      }
      /* 赛博霓虹斜落雨丝（与湿滑路面倒影呼应，随速度与压弯倾斜） */
      if (!this.reduce && this.rain.length) {
        const slant = -this.bank * 0.45 - 0.14;
        const spdScale = 1 + clamp((r.speed - 16) / 22) * 1.15;
        const rCols = [this.glow || "#2ef5d0", this.accent || "#00a8ff", "#d9fbff"];
        c.save();
        c.globalCompositeOperation = "lighter";
        c.lineWidth = 1.15;
        for (let i = 0; i < this.rain.length; i++) {
          const drop = this.rain[i];
          const vy = h * 1.05 * drop.spd * spdScale * dt;
          drop.y += vy;
          drop.x += vy * slant;
          if (drop.y > h + drop.len) {
            drop.y = -drop.len - Math.random() * h * 0.2;
            drop.x = Math.random() * w;
          } else if (drop.x < -30) {
            drop.x = w + 20;
          } else if (drop.x > w + 30) {
            drop.x = -20;
          }
          c.globalAlpha = 0.09 + 0.08 * drop.spd;
          c.strokeStyle = rCols[drop.cIdx];
          c.beginPath();
          c.moveTo(drop.x, drop.y);
          c.lineTo(drop.x + drop.len * slant, drop.y + drop.len);
          c.stroke();
        }
        c.restore();
      }
      /* 阶段切换全屏赛博扫描波 */
      if (!this.reduce && this.stageWave > 0) {
        const u = 1 - this.stageWave;
        const sy = h * (1 - u * 1.15);
        const bandH = h * 0.14;
        c.save();
        c.globalCompositeOperation = "lighter";
        const sg = c.createLinearGradient(0, sy - bandH, 0, sy + bandH * 0.4);
        sg.addColorStop(0, "rgba(0,0,0,0)");
        sg.addColorStop(0.55, (this.glow || "#2ef5d0") + "55");
        sg.addColorStop(0.85, "#eafffb88");
        sg.addColorStop(1, "rgba(0,0,0,0)");
        c.globalAlpha = this.stageWave * 0.9;
        c.fillStyle = sg;
        c.fillRect(0, sy - bandH, w, bandH * 1.4);
        c.restore();
      }
      if (r.bump > 0.29) {
        c.fillStyle = "rgba(255,42,109," + (r.bump - 0.29) * 1.35 + ")";
        c.fillRect(0, 0, w, h);
      }
    }
    pursuit() {
      const { r, c, w, h, t } = this;
      const near = Math.max(r.danger, r.caught),
        intro = clamp((2.08 - r.clock) / 1.34);
      const a = Math.max(
        near,
        intro,
        clamp((2.95 - r.pursuit) * 0.45) * clamp(r.pursuit) * 0.36,
      );
      if (a < 0.028 && !r.reason) return;
      const k = r.reason ? Math.max(a, r.caught) : a;
      let v = Math.min(h * 0.404, w * 0.59);
      let flank = clamp((-r.chaserX - 0.34) * 4, -1, 1);
      let x =
        this.rx +
        (r.chaserX - r.x) * this.lane * 0.74 +
        v *
          (Math.sin(t * 2.4) * 0.06 + 0.252 * (flank * (1 - intro) - intro)) *
          k;
      let top = h + v * (0.09 - 0.837 * k - 0.23 * r.caught - 0.15 * intro);
      if (r.reason) {
        top =
          h +
          v * (0.09 - 0.837 * Math.max(r.danger, r.caught) - 0.33 * r.caught);
        x += v * 0.12 * r.caught;
      }
      x = clamp(x, 0.086 * w, 0.914 * w);
      let frame = Math.floor(t * 21) % 8;
      c.save();
      c.translate(x, top + v * 0.012 * Math.cos(t * 17));
      c.rotate(
        0.086 * (r.x - r.chaserX) + this.bank * 0.185 + 0.029 * Math.sin(t * 5),
      );
      drawBugChase(c, v, frame);
      c.restore();
    }
    mirror() {
      /* 赛博战术雷达后视镜（彻底替换原海滨沙滩木栈道倒影） */
      const { r, c, w, h, t } = this,
        portrait = w / h < 1.01;
      const wide = portrait
        ? clamp(w * 0.27, 88, 156)
        : clamp(h * 0.25, 112, 236);
      const high = wide * 0.51,
        edge = portrait
          ? Math.max(11, w * 0.038)
          : Math.max(13, Math.min(44, h * 0.0325));
      const x = edge + wide / 2;
      const y = portrait
        ? Math.max(edge, this.safeTop || 0) +
          Math.min(63, w * 0.117) +
          high * 0.5 +
          9
        : h - edge - high * 0.5 - 16;
      const hot = Math.max(
        r.danger,
        r.caught,
        r.threat,
        clamp(r.pursuit) * 0.43,
      );
      const col = hot > 0.59 ? "#ff2e63" : hot > 0.22 ? "#ff9e2c" : "#2ef5d0";
      c.save();
      c.translate(Math.round(x), Math.round(y));
      c.scale(wide, wide);
      const shape = (a, b, width, height, rad) => {
        c.beginPath();
        c.moveTo(a + rad, b);
        c.arcTo(a + width, b, a + width, b + height, rad);
        c.arcTo(a + width, b + height, a, b + height, rad);
        c.arcTo(a, b + height, a, b, rad);
        c.arcTo(a, b, a + width, b, rad);
        c.closePath();
      };
      shape(-0.5, -0.255, 1, 0.51, 0.09);
      c.save();
      c.clip();
      /* 深空赛博倒影背景 */
      const bg = c.createLinearGradient(0, -0.26, 0, 0.26);
      bg.addColorStop(0, "#040a14");
      bg.addColorStop(0.38, "#0a1e2e");
      bg.addColorStop(0.44, "#040b14");
      bg.addColorStop(1, "#02060c");
      c.fillStyle = bg;
      c.fillRect(-0.52, -0.26, 1.04, 0.52);
      /* 后方消逝的霓虹数据高速 */
      this.poly(
        "#081622",
        -0.18,
        -0.085,
        0.18,
        -0.085,
        0.88,
        0.26,
        -0.88,
        0.26,
      );
      this.line(-0.18, -0.085, -0.88, 0.26, col, 0.014);
      this.line(0.18, -0.085, 0.88, 0.26, col, 0.014);
      for (let i = 0; i < 6; i++) {
        let z = ((i + r.meters * 0.63) % 6) / 6;
        let f = z * z,
          dy = -0.085 + 0.345 * f,
          dx = 0.18 + 0.7 * f;
        this.line(-dx, dy, dx, dy, "rgba(46,245,208,0.18)", 0.006);
        for (let sign of [-1, 1])
          this.line(
            sign * dx,
            dy,
            sign * dx,
            dy - 0.04 - f * 0.08,
            col,
            0.012 + f * 0.014,
          );
      }
      /* 故障虫逼近目标 + 战术准星 */
      let scale = 0.44 + 0.26 * hot + 0.07 * clamp(1 - r.gap / 11);
      let pos = (r.chaserX - r.x) * 0.142 + 0.045 * Math.sin(t * 2.53);
      c.translate(pos, 0.018 + 0.008 * Math.sin(t * 12));
      c.rotate((r.chaserX - r.x) * -0.08);
      c.save();
      c.translate(0, -scale * 0.04 - hot * 0.07);
      drawBugHead(c, scale);
      c.restore();
      if (hot > 0.28) {
        c.strokeStyle = "#ff2e63";
        c.lineWidth = 0.012;
        c.globalAlpha = 0.45 + 0.4 * Math.sin(t * 14);
        c.beginPath();
        c.arc(0, -scale * 0.04, scale * 0.34, 0, tau);
        c.stroke();
        c.globalAlpha = 1;
      }
      c.restore();
      /* 玻璃态外框 */
      shape(-0.5, -0.255, 1, 0.51, 0.09);
      c.strokeStyle = "rgba(255,255,255,0.16)";
      c.lineWidth = 0.032;
      c.stroke();
      c.strokeStyle = col;
      c.lineWidth = 0.016;
      c.stroke();
      /* 底部距离读数芯片 */
      shape(-0.27, 0.16, 0.54, 0.195, 0.08);
      c.fillStyle = "#06121d";
      c.fill();
      c.lineWidth = 0.015;
      c.strokeStyle = col;
      c.stroke();
      c.scale(1 / 1000, 1 / 1000);
      c.font = "800 124px " + MONO;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = col;
      c.fillText(r.gap.toFixed(1) + " m", 0, 258);
      c.restore();
    }
    draw(r, dt) {
      const { c, w, h } = this;
      this.r = r;
      this.m = r.meters;
      this.t = r.clock;
      const st = r.stage % 3;
      if (st !== this.curStage) {
        this.prevStage = this.curStage;
        this.curStage = st;
        this.stageBlend = this.reduce ? 1 : 0;
      } else if (this.stageBlend < 1) {
        this.stageBlend = Math.min(1, this.stageBlend + dt / 1.25);
      }
      if (this.stageWave > 0)
        this.stageWave = Math.max(0, this.stageWave - dt * 1.35);
      if (this.flashT > 0) this.flashT = Math.max(0, this.flashT - dt);
      let m = this.m,
        alt = r.alt;
      this.camera = this.pose(m);
      this.ca = Math.cos(this.camera.a);
      this.sa = Math.sin(this.camera.a);
      this.bank = r.banking;
      const bankSig = this.bank + r.lean;
      if (Math.abs(bankSig) > 0.13) {
        this.glanceDir = bankSig < 0 ? -1 : 1;
        this.glanceT = 0.22;
      } else if (
        r.danger > 0.42 &&
        this.glanceT <= 0 &&
        Math.sin(this.t * 2.2) > 0.78
      ) {
        this.glanceDir = r.chaserX < r.x ? -1 : 1;
        this.glanceT = 0.38;
      } else {
        this.glanceT = Math.max(0, this.glanceT - dt);
      }
      this.view = (r.heading || 0) + this.camera.a;
      this.tangent = Math.sin(this.view) * 0.135;
      this.hump = Math.sin(m * 0.056);
      const next = r.corner.z - m,
        L = Ride.arcLength;
      this.lastEnd = r.previous ? r.previous.z + L - m : -20;
      this.far = Math.min(114, next + L + 81);
      this.clearTo = Math.min(
        103,
        next + (r.corner.started ? L + 101 * Math.pow(clamp(-next / L), 2) : 0),
      );
      const hurry = clamp((r.speed - 16) / 18);
      const surge = clamp(r.surge);
      /* 动态 FOV 纵深拉伸：高速与加速冲刺时地平线微压、镜头略微拉远放大速度感 */
      this.eye = 13.8 + alt * 1.3 + hurry * 0.65 + surge * 0.85;
      this.horizon =
        h *
        (0.316 -
          0.032 * alt -
          0.012 * surge +
          0.009 * this.hump -
          0.021 * r.danger);
      this.deckY =
        h *
        (0.816 +
          0.049 * alt -
          0.069 * r.danger -
          0.048 * r.caught -
          0.112 * clamp((1.61 - r.clock) / 1.36));
      this.lane = Math.min(h * 0.289, w * 0.373) * (1 - alt * 0.11);
      this.unit = Math.min(h * 0.117, w * 0.174) * (1 - alt * 0.08);
      this.follow = r.x * (w / h < 1.04 ? 0.438 : 0.207);
      this.rx = w / 2 + (r.x - this.follow) * this.lane;
      this.riderSize = Math.min(h * 0.319, w * 0.422);
      this.ry =
        this.deckY -
        this.unit *
          (r.jump * 0.887 +
            alt * 2.063 +
            0.067 * alt * Math.sin(r.clock * 4) +
            r.stunt * 0.29);
      c.save();
      if (!this.reduce) {
        const shake = r.shake * 8,
          tilt = this.bank * 0.046 + r.lean * 0.007,
          zoom =
            1 +
            Math.abs(tilt) * Math.max(w / h, h / w) +
            r.shake * 0.034 +
            surge * 0.028 +
            hurry * 0.012;
        c.translate(
          w / 2 + shake * Math.sin(this.t * 88),
          h / 2 + shake * Math.cos(this.t * 63),
        );
        c.scale(zoom, zoom);
        c.rotate(tilt);
        c.translate(-w / 2, -h / 2);
      }
      this.ocean();
      this.deck();
      let n = Math.floor(m / 4.96) + 23;
      let i = r.items.length - 1,
        drawn = false;
      while (n * 4.96 > m - 10) {
        let d = n * 4.96 - m;
        while (i >= 0 && r.items[i].z >= m + d) {
          let o = r.items[i--],
            z = o.z - m;
          if (z > this.clearTo || z < -0.48) continue;
          if (z > 66) c.globalAlpha = clamp((103 - z) / 37);
          this.object(o, z, this.point(z, o.lane));
          c.globalAlpha = 1;
        }
        if (d < -1.52 && !drawn) {
          if (r.air) this.halos();
          this.rider();
          drawn = true;
        }
        if (d <= this.far && d > -this.eye * 0.6) {
          if (d > 76) c.globalAlpha = clamp((this.far - d) / 33);
          this.rail(n, d);
          if (d < next + L && d > next + 1 && d > -0.5)
            this.turnSign(r.corner, d);
          if (
            n % 19 === 6 &&
            d > -0.8 &&
            d < next - 15 &&
            d > this.lastEnd + 8 &&
            r.alt < 0.16 &&
            Math.abs(this.sa) < 0.04
          )
            this.flags(this.point(d), n);
          c.globalAlpha = 1;
        }
        n--;
      }
      if (!drawn) {
        if (r.air) this.halos();
        this.rider();
      }
      for (let j = r.items.length - 1; j >= 0; j--) {
        const o = r.items[j],
          z = o.z - m;
        if (z >= -0.48 || z < -6) continue;
        const arch = o.kind === "gate" || o.kind === "arch";
        const inline = Math.abs(o.lane - r.x) < 0.48;
        if (
          o.kind === "fish" ||
          (o.used && ["magnet", "buoy", "boost"].includes(o.kind))
        )
          continue;
        if (arch && r.alt > 0.08) continue;
        if (inline && !arch && !r.jump && r.alt < 0.1 && o.used) continue;
        if (z < -3 && arch) c.globalAlpha = clamp((z + 5) / 2);
        this.object(o, z, this.point(z, o.lane));
        c.globalAlpha = 1;
      }
      this.effects(dt);
      this.pursuit();
      c.restore();
      if (r.danger > 0.09 || r.reason) {
        const intensity =
          Math.max(r.danger, r.caught) * (0.54 + 0.12 * Math.sin(this.t * 10));
        const R = this.radarR;
        c.globalAlpha = intensity;
        c.drawImage(this.vignette, w * 0.5 - R, h * 0.48 - R, R * 2, R * 2);
        c.globalAlpha = 1;
      }
      this.mirror();
    }
  }

  ("use strict");
  const $ = (id) => document.getElementById(id);
  /* 昵称、申诉理由等都是用户可控内容，拼进 HTML 前必须转义 */
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const sym = (name) =>
    '<svg aria-hidden="true"><use href="#' + name + '"/></svg>';
  const img = (name, alt = "") =>
    '<img src="' + inlineArt[name] + '" alt="' + alt + '">';
  const touch = () =>
    matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 1;
  const suits = [
    ["原厂黑曜", 0],
    ["樱花粉晶", 60],
    ["病毒紫电", 120],
    ["警戒橙焰", 200],
    ["深海蓝光", 300],
    ["荧光青柠", 420],
  ];
  const storageKey = "trae.release.v1";
  let saves = {
    fish: 0,
    chaseBest: 0,
    sound: true,
    suit: 0,
    owns: [0],
    character: "trae",
    wallet: ECONOMY.initialWallet,
    ownedChars: ["trae"],
    checkin: { last: "", streak: 0, days: [] },
    claudeBanned: false,
    claudeUnbannedAt: "",
    admin: false,
    guideSeen: false,
  };
  try {
    const cur = localStorage.getItem(storageKey);
    if (cur) Object.assign(saves, JSON.parse(cur));
    else {
      const legacy = JSON.parse(localStorage.getItem("trae.escape.v1") || "{}");
      if (typeof legacy.sound === "boolean") saves.sound = legacy.sound;
      if (typeof legacy.character === "string")
        saves.character = legacy.character;
    }
  } catch {}
  saves.chaseBest = Math.min(
    Ride.goalMeters,
    Math.max(0, Number(saves.chaseBest) || 0),
  );
  if (typeof saves.wallet !== "number" || !Number.isFinite(saves.wallet))
    saves.wallet = ECONOMY.initialWallet;
  if (!Array.isArray(saves.ownedChars) || !saves.ownedChars.length)
    saves.ownedChars = ["trae"];
  if (!saves.checkin || typeof saves.checkin !== "object")
    saves.checkin = { last: "", streak: 0, days: [] };
  if (!Array.isArray(saves.checkin.days)) saves.checkin.days = [];
  saves.claudeBanned = !!saves.claudeBanned;
  if (typeof saves.claudeUnbannedAt !== "string") saves.claudeUnbannedAt = "";
  saves.admin = !!saves.admin;
  saves.guideSeen = !!saves.guideSeen;
  /* 签到日期 key：与服务器一致，统一按 UTC+8 切日 */
  const dayKey = (at = new Date()) =>
    new Date(at.getTime() + 8 * 3600000).toISOString().slice(0, 10);
  const charById = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
  const currentChar = () => charById(saves.character);
  let sessionOnly = false;
  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(saves));
    } catch {
      sessionOnly = true;
    }
  }
  const score = new Score();
  const painter = new Scene($("track"));
  let run = null,
    state = "home",
    panel = "",
    checked = saves.suit,
    credited = 0,
    before = 0,
    from = 0,
    hitstop = 0,
    loopId,
    runId = null,
    chargeError = "";
  /* 网络/接口报错时把原文带出来，便于定位（截断避免刷屏） */
  const shortError = (err) =>
    String((err && err.message) || err || "unknown").slice(0, 90);
  let lastBanner = 0,
    lastCue = 0,
    lastCount = -1,
    lastChain = -1,
    lastItems = "",
    lastDist = -1,
    fill = -1,
    lastRevive = 0;
  let uiBackup = null,
    toastTimer,
    penaltyTimer = 0,
    pillTimer = 0,
    countdownTimers = [];
  const characterSkinIds = [...new Set(CHARACTERS.map((c) => c.skin))];
  /* 预加载三个角色的精灵表与卡片图，避免切换角色/开局瞬间闪回程序化机体 */
  const characterReady = Promise.all(
    characterSkinIds.map((id) => loadSkinSprite(id).catch(() => null)),
  );
  for (const c of CHARACTERS) {
    if (c.art) {
      const im = new Image();
      im.decoding = "async";
      im.src = c.art;
    }
  }
  const artReady = Promise.all([
    ...["fish", "box", "crab", "buoy", "magnet", "captain"].map(loadArt),
    characterReady,
  ]);
  (function hydrateArt() {
    const bg = $("homeBg");
    if (bg) bg.style.backgroundImage = "url(" + ART.heroBg + ")";
    document.querySelectorAll(".coins img").forEach((el) => {
      el.src = ART.fish;
    });
  })();
  artReady.catch(() => {});
  /* 首页空闲预热：开场等待“接受召唤”期间，用浏览器空闲时间把后续关卡与全部角色图下到本地缓存，
     这样点接受召唤入局、换角色或打开大神榜时不会再有图片闪白/卡顿。 */
  (function warmAssets() {
    const urls = [
      ...new Set([
        ...Object.values(ART),
        ...CHARACTERS.map((c) => c.art).filter(Boolean),
        ...SKIN_REGISTRY.map((s) => s.sprite).filter(Boolean),
      ]),
    ];
    let cursor = 0;
    const pump = () => {
      if (cursor >= urls.length) return;
      const im = new Image();
      im.decoding = "async";
      im.onload = im.onerror = pump;
      im.src = urls[cursor++];
    };
    const start = () => {
      /* 两路并发，避免抢占首屏开场动画的带宽 */
      pump();
      pump();
    };
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(start, { timeout: 1600 });
    } else {
      setTimeout(start, 320);
    }
  })();

  for (let j = 0; j < 34; j++) {
    const e = document.createElement("i");
    const size = (j < 5 ? 1.92 : 0.36 + Math.random() * 0.86) + "vmin";
    const list = [
      [5, 32],
      [44, 45],
      [8, 46],
      [38.8, 16],
      [43, 23],
    ];
    const [x, y] =
      j < 5 ? list[j] : [3 + Math.random() * 46, 56 + Math.random() * 18];
    Object.assign(e.style, {
      left: x + "%",
      top: y + "%",
      width: size,
      height: size,
      animationDuration: 2.12 + Math.random() * 4.1 + "s",
      animationDelay: -(Math.random() * 5) + "s",
    });
    $("glints").append(e);
  }
  function reflect() {
    $("wallet").textContent = saves.wallet;
    $("audio").innerHTML = sym(saves.sound ? "on" : "off");
    $("audio").setAttribute(
      "aria-label",
      saves.sound ? "关闭声音" : "开启声音",
    );
    const dot = $("checkinDot");
    if (dot) dot.hidden = saves.checkin.last === dayKey();
    const admin = $("admin");
    if (admin) admin.hidden = !saves.admin;
    reflectPlay();
    renderHeroStage(0);
  }
  /* 入场费提示：余额不足时直接禁用「开始发布」 */
  function reflectPlay() {
    const btn = $("play");
    if (!btn) return;
    const cost = ECONOMY.runEntryCost,
      short = saves.wallet < cost;
    btn.disabled = short;
    btn.classList.toggle("short", short);
    btn.setAttribute(
      "aria-label",
      short ? "T币不足，先签到领 T币" : "开始发布",
    );
    const tag = $("playCost");
    if (tag) tag.textContent = short ? "T币不足" : cost + " T币";
  }
  reflect();
  function notice(s) {
    let el = $("notice");
    el.textContent = s;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2100);
  }
  /* 钱包以服务端为准：登录后拉档案，回填余额、已解锁角色与签到记录 */
  let cloud = null,
    cloudProbe = null;
  /* 只在「确认已连上宿主」时缓存成功；失败不缓存，避免一次超时把整局降级成本地 */
  async function isCloud() {
    const api = window.__traeGame;
    if (!api) return false;
    if (cloud) return true;
    if (!cloudProbe) {
      cloudProbe = (
        typeof api.hosted === "function"
          ? api.hosted().catch(() => false)
          : Promise.resolve(true)
      ).then((ok) => {
        cloud = ok ? true : null;
        cloudProbe = null;
        return !!ok;
      });
    }
    return cloudProbe;
  }
  async function syncWallet() {
    const api = window.__traeGame;
    if (!api || !(await isCloud())) return;
    try {
      const p = await api.profile();
      if (Number.isFinite(p.wallet)) saves.wallet = p.wallet;
      if (Array.isArray(p.owned) && p.owned.length) saves.ownedChars = p.owned;
      /* 账号标记单独取：封禁/解封状态与管理员入口，取不到就保持默认（不阻塞档案同步） */
      if (typeof api.flags === "function") {
        try {
          const f = await api.flags();
          saves.claudeBanned = !!f.claudeBanned;
          saves.claudeUnbannedAt = String(f.claudeUnbannedAt || "");
          saves.admin = !!f.admin;
        } catch {
          saves.admin = false;
        }
      }
      if (p.checkin && typeof p.checkin === "object") {
        saves.checkin = {
          last: String(p.checkin.last || ""),
          streak: Number(p.checkin.streak) || 0,
          days: Array.isArray(p.checkin.days) ? p.checkin.days : [],
        };
      }
      if (!saves.ownedChars.includes(saves.character)) saves.character = "trae";
      save();
      reflect();
      return true;
    } catch {
      return false;
    }
  }
  /* 首拉失败再试两次，避免网络抖动让整局落到本地状态 */
  (function bootWallet(tries) {
    if (window.__traeGame) {
      pullProfile(2);
      return;
    }
    if ((tries || 0) < 40) setTimeout(() => bootWallet((tries || 0) + 1), 100);
  })();
  function pullProfile(retries) {
    syncWallet().then((ok) => {
      if (ok || retries <= 0) return;
      setTimeout(() => pullProfile(retries - 1), 1400);
    });
  }
  /* 只刷新账号标记：管理员解封后回到大厅即可看到最新封禁状态与解封备注 */
  async function syncFlags() {
    const api = window.__traeGame;
    if (!api || typeof api.flags !== "function") return;
    try {
      const f = await api.flags();
      saves.claudeBanned = !!f.claudeBanned;
      saves.claudeUnbannedAt = String(f.claudeUnbannedAt || "");
      saves.admin = !!f.admin;
      save();
      reflect();
    } catch {}
  }
  function audioChange() {
    saves.sound = !saves.sound;
    score.wake(saves.sound);
    score.play("tap");
    reflect();
    save();
    comicIntro.syncAudio(saves.sound, state === "home");
    if (panel === "pause")
      $("toggle").innerHTML =
        sym(saves.sound ? "on" : "off") + (saves.sound ? "声音开" : "声音关");
  }
  function soundClick() {
    score.wake(saves.sound);
    score.play("tap");
  }
  $("audio").onclick = audioChange;
  const comicIntro = createComicIntro({
    isSoundEnabled: () => saves.sound,
    onWhoosh: () => {
      score.wake(saves.sound);
      score.play("swoop");
    },
    onToggleSound: audioChange,
  });
  /* 网页版：没有应用会话时先给登录入口，避免开局才报“未连接服务器” */
  if (window.__traeGame && typeof window.__traeGame.needLogin === "function") {
    window.__traeGame
      .needLogin()
      .then((need) => {
        if (need) loginPanel();
      })
      .catch(() => {});
  }
  const replayIntroBtn = $("replayIntro");
  if (replayIntroBtn) {
    replayIntroBtn.onclick = () => {
      soundClick();
      comicIntro.play();
    };
  }
  if (comicIntro.shouldAutoPlay()) {
    comicIntro.play();
  } else {
    comicIntro.startLobbyBgm();
    const kickLobbyBgm = () => {
      if (state === "home" && !comicIntro.isPlaying())
        comicIntro.startLobbyBgm();
    };
    window.addEventListener("pointerdown", kickLobbyBgm, { once: true });
    window.addEventListener("keydown", kickLobbyBgm, { once: true });
    window.addEventListener("touchstart", kickLobbyBgm, {
      once: true,
      passive: true,
    });
  }
  $("full").hidden = !document.fullscreenEnabled;
  $("full").onclick = async () => {
    soundClick();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      notice("当前浏览器无法全屏");
    }
  };
  document.addEventListener("fullscreenchange", () => {
    $("full").innerHTML = sym(document.fullscreenElement ? "reduce" : "expand");
    $("full").setAttribute(
      "aria-label",
      document.fullscreenElement ? "退出全屏" : "全屏",
    );
  });
  function popup(name, title, body, canClose = true) {
    panel = name;
    $("content").innerHTML = '<h2 id="dialogtitle">' + title + "</h2>" + body;
    $("dismiss").hidden = !canClose;
    $("dialog").className = name;
    if (!$("dialog").open) {
      uiBackup = document.activeElement;
      $("dialog").showModal();
    }
    $("dialog").scrollTop = 0;
    if (document.activeElement?.tagName === "BUTTON")
      document.activeElement.blur();
  }
  function closePopup() {
    panel = "";
    if ($("dialog").open) $("dialog").close();
    uiBackup?.blur();
  }
  function dismiss() {
    if (panel === "pause") {
      resume();
      return;
    }
    if (panel === "revive") {
      cancelRevive();
      return;
    }
    if (panel === "result") {
      home();
      return;
    }
    if (panel === "ban") {
      leaveBan();
      return;
    }
    if (panel === "login") {
      leaveLogin();
      return;
    }
    /* 直接关掉首次指南也算看过，避免每次开局都打断 */
    if (panel === "guide") {
      saves.guideSeen = true;
      save();
      closePopup();
      return;
    }

    if (panel === "tips" && state === "paused") {
      pausePanel();
      return;
    }

    soundClick();
    closePopup();
  }
  $("dismiss").onclick = dismiss;
  $("dialog").addEventListener("cancel", (e) => {
    e.preventDefault();
    dismiss();
  });
  $("dialog").addEventListener("click", (e) => {
    if (e.target !== $("dialog")) return;
    const b = $("dialog").getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      dismiss();
  });
  function help() {
    soundClick();
    popup("tips", "发布操作指南", guideHTML());
  }
  $("help").onclick = help;
  /* 操作指南正文：首次开局强制展示一次，帮助按钮也可随时再看 */
  function guideHTML() {
    const moves = touch()
      ? ["左右滑动", "上滑或轻点", "向下滑动"]
      : ["← →  或  A D", "↑  或  W", "↓  或  S"];
    return (
      '<div class="termTag">// RELEASE_MANUAL · 1000M</div>' +
      '<div class="howgrid">' +
      [
        ["box", "绕开临时需求"],
        ["crab", "跳过 P1 BUG"],
        ["bar", "俯身过杆"],
      ]
        .map(
          ([pic, label], i) =>
            "<div>" +
            (i === 2 ? '<div class="pole"><i>↓</i></div>' : img(pic)) +
            "<b>" +
            label +
            "</b><span>" +
            moves[i] +
            "</span></div>",
        )
        .join("") +
      "</div>" +
      '<div class="tipslist"><p>' +
      img("fish") +
      "<span>每次发布要消耗 <b>50</b> T币费用；局内每秒固定消耗 <b>3</b> T币（部分角色技能会有缩放倍数效果）。归零立即发布中断！</span></p>" +
      "<p>" +
      img("captain") +
      "<span><b>P0 BUG</b> 在身后紧追，一旦追上就会发布失败，游戏结束！</span></p>" +
      "<p>" +
      img("crab") +
      "<span>撞上 <b>P1 BUG</b> 或「<b>临时需求</b>」扣除 <b>10</b> T币并拉近追击距离！护盾可抵挡一次拦截。</span></p>" +
      '<p><span class="turnDemo">↱</span><span>全息转向牌亮起时，' +
      (touch()
        ? "向指定方向滑动，或轻点对应半边屏幕"
        : "再按一次对应的左右方向键") +
      "。错过弯道就会偏离发布通道。</span></p>" +
      '<p><span class="turnDemo">Ⅱ</span><span>' +
      (touch()
        ? "点右上角暂停键"
        : "按 <b>空格</b> 暂停 / 继续（P 或 Esc 同样可用）") +
      "，暂停期间不消耗 T币。</span></p>" +
      '<p><span class="turnDemo">1K</span><span>冲刺上线最后一公里，到达 <b>1000m</b> 即视为发布成功！榜单按进度 → 剩余T币 → 上榜时间排序。</span></p></div>'
    );
  }
  /* 首次点「开始发布」：先看操作指南，确认后才真正入局；看过一次不再弹 */
  function firstRunGuide() {
    soundClick();
    popup(
      "guide",
      "发布操作指南",
      guideHTML() +
        '<button class="gold mainBtn" id="guideGo">知道啦，开始发布</button>',
    );
    $("guideGo").onclick = () => {
      soundClick();
      saves.guideSeen = true;
      save();
      closePopup();
      start();
    };
  }

  /* ===== 每日签到日历 ===== */
  function calendarHTML() {
    const today = dayKey();
    const claimed = saves.checkin.last === today;
    const cells = [];
    for (let i = 6; i >= 0; i--) {
      const key = dayKey(new Date(Date.now() - i * 86400000));
      const done = saves.checkin.days.includes(key);
      cells.push(
        '<li class="calDay' +
          (done ? " done" : "") +
          (key === today ? " today" : "") +
          '">' +
          '<span class="d">' +
          key.slice(5) +
          "</span><b>" +
          (done ? "已签" : key === today ? "今天" : "未签") +
          "</b></li>",
      );
    }
    return (
      '<div class="calWrap">' +
      '<div id="calGain" class="calGain" hidden></div>' +
      '<ul class="calGrid">' +
      cells.join("") +
      "</ul>" +
      "</div>" +
      '<div class="calInfo">连续签到 <b>' +
      saves.checkin.streak +
      "</b> 天 · 每天 <b>" +
      ECONOMY.checkinBase +
      "</b> T币</div>" +
      '<div class="calBal">当前余额 <b>' +
      saves.wallet +
      "</b> T币</div>" +
      '<button class="gold mainBtn" id="checkinBtn"' +
      (claimed ? " disabled" : "") +
      ">" +
      sym("tick") +
      (claimed ? "今日已签到" : "签到领 " + ECONOMY.checkinBase + " T币") +
      "</button>" +
      '<p class="flavor">签到得到的 T币可用于入场（' +
      ECONOMY.runEntryCost +
      "/局）、复活（" +
      ECONOMY.reviveCost +
      "/次）与解锁角色。</p>"
    );
  }
  /* 签到成功后在日历上浮出「+50 T币」 */
  function showCalGain(amount) {
    const el = $("calGain");
    if (!el) return;
    el.textContent = "+" + amount + " T币";
    el.hidden = false;
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
    clearTimeout(showCalGain.timer);
    showCalGain.timer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }
  function renderCheckin() {
    const box = $("calBox");
    if (!box) return;
    box.innerHTML = calendarHTML();
    const btn = $("checkinBtn");
    if (btn) btn.onclick = claimCheckin;
  }
  function openCheckin() {
    soundClick();
    popup(
      "checkin",
      "每日签到",
      '<div class="termTag">// DAILY_CHECKIN · ' +
        ECONOMY.checkinBase +
        ' T币 / DAY</div><div id="calBox"></div>',
    );
    renderCheckin();
  }
  async function claimCheckin() {
    const today = dayKey();
    if (saves.checkin.last === today) return;
    const btn = $("checkinBtn");
    if (btn) btn.disabled = true;
    const api = window.__traeGame;
    if (api) {
      if (!api.claimDaily || !(await isCloud())) {
        notice("暂时连不上服务器，稍后再签到");
        renderCheckin();
        return;
      }
      try {
        const r = await api.claimDaily();
        if (typeof r.wallet === "number") saves.wallet = r.wallet;
        saves.checkin = {
          last: today,
          streak: r.streak,
          days: Array.isArray(r.days) ? r.days : saves.checkin.days,
        };
        save();
        reflect();
        renderCheckin();
        if (r.claimed) {
          score.play("checkin");
          showCalGain(r.reward);
          notice("签到成功 +" + r.reward + " T币");
        } else notice("今天已经签过了");
      } catch (err) {
        notice("签到失败：" + shortError(err));
        renderCheckin();
      }
      return;
    }
    const yesterday = dayKey(new Date(Date.now() - 86400000));
    saves.checkin = {
      last: today,
      streak: saves.checkin.last === yesterday ? saves.checkin.streak + 1 : 1,
      days: [...new Set([...saves.checkin.days, today])].slice(
        -ECONOMY.checkinDays,
      ),
    };
    saves.wallet += ECONOMY.checkinBase;
    save();
    reflect();
    renderCheckin();
    score.play("checkin");
    showCalGain(ECONOMY.checkinBase);
    notice("签到成功 +" + ECONOMY.checkinBase + " T币");
  }
  $("checkin").onclick = openCheckin;

  /* ===== 大厅全息角色展台交互（左右按钮 / 滑动拖拽 / 键盘 ← → / 标签直切） ===== */
  function heroIndex() {
    const i = CHARACTERS.findIndex((c) => c.id === saves.character);
    return i >= 0 ? i : 0;
  }
  function renderHeroStage(dir = 0) {
    const stage = $("heroStage");
    if (!stage) return;
    const idx = heroIndex(),
      ch = CHARACTERS[idx] || CHARACTERS[0];
    const owned = saves.ownedChars.includes(ch.id);
    const price = CHARACTER_PRICES[ch.id] || 0;
    const banned = ch.id === "claude" && saves.claudeBanned;
    stage.style.setProperty("--hero", ch.accent);
    stage.classList.toggle("locked", !owned);
    stage.classList.toggle("banned", banned);
    const fig = $("heroFigure"),
      wrap = $("heroFigureWrap");
    if (fig) {
      fig.src = ch.art;
      fig.alt = ch.name;
    }
    if (wrap && dir !== 0) {
      wrap.classList.remove("enter-left", "enter-right");
      void wrap.offsetWidth;
      wrap.classList.add(dir > 0 ? "enter-right" : "enter-left");
    }
    const setText = (id, val) => {
      const el = $(id);
      if (el) el.textContent = val;
    };
    setText("heroName", ch.name);
    setText("heroTag", banned ? "BANNED" : ch.tag);
    setText("heroSkill", ch.skill);
    setText(
      "heroDesc",
      banned ? "您在不支持的地区使用了克劳德，该账号已被封禁" : ch.desc,
    );
    /* 解封备注：只有管理员通过申诉解封后才出现 */
    const unban = $("heroUnban");
    if (unban) {
      const at =
        ch.id === "claude" && !banned
          ? String(saves.claudeUnbannedAt || "")
          : "";
      unban.hidden = !at;
      unban.textContent = at ? "已于 " + fmtTime(at) + " 解封" : "";
    }
    const buy = $("heroBuy");
    if (buy) {
      buy.hidden = owned;
      if (!owned) {
        buy.disabled = false;
        buy.textContent = "解锁出战 · " + price + " T币";
      }
    }
  }
  function selectHeroByIndex(nextIdx, forcedDir) {
    const len = CHARACTERS.length;
    const cur = heroIndex();
    const target = ((nextIdx % len) + len) % len;
    if (target === cur) return;
    const dir = forcedDir !== undefined ? forcedDir : target > cur ? 1 : -1;
    soundClick();
    saves.character = CHARACTERS[target].id;
    save();
    renderHeroStage(dir);
  }
  function stepHero(delta) {
    selectHeroByIndex(heroIndex() + delta, delta);
  }
  /* 用 Token 解锁角色：有云端时由服务端扣费，离线预览走本地存档 */
  /* 用 Token 解锁角色：端内有服务端时一律由服务端扣费记账，只有纯离线预览才写本地 */
  async function buyHero() {
    const ch = CHARACTERS[heroIndex()],
      price = CHARACTER_PRICES[ch.id] || 0;
    if (saves.ownedChars.includes(ch.id)) return;
    const api = window.__traeGame;
    if (api) {
      if (!api.buyCharacter || !(await isCloud())) {
        score.play("wrong");
        notice("暂时连不上服务器，稍后再试");
        return;
      }
      api
        .buyCharacter(ch.id)
        .then((r) => {
          if (r.ok) {
            score.play("unlock");
            saves.ownedChars = r.owned;
            saves.wallet = r.wallet;
            save();
            reflect();
            notice("已解锁 " + ch.name);
          } else {
            score.play("wrong");
            notice(
              r.reason === "insufficient_tokens"
                ? "T币不足，还差 " +
                    Math.max(0, price - saves.wallet) +
                    " T币，先跑一把或签到"
                : "解锁失败，请稍后重试",
            );
          }
        })
        .catch(() => notice("解锁失败，请稍后重试"));
      return;
    }
    if (saves.wallet < price) {
      score.play("wrong");
      notice(
        "T币不足，还差 " + (price - saves.wallet) + " T币，先跑一把或签到",
      );
      return;
    }
    saves.wallet -= price;
    saves.ownedChars = [...new Set([...saves.ownedChars, ch.id])];
    score.play("unlock");
    save();
    reflect();
    notice("已解锁 " + ch.name);
  }
  (function wireHeroStage() {
    const prev = $("heroPrev"),
      next = $("heroNext"),
      bay = $("heroBay"),
      buy = $("heroBuy");
    if (prev) prev.onclick = () => stepHero(-1);
    if (next) next.onclick = () => stepHero(1);
    if (buy)
      buy.onclick = () => {
        soundClick();
        buyHero();
      };
    if (bay) {
      let drag = null;
      bay.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button") || e.button !== 0) return;
        drag = { id: e.pointerId, x: e.clientX };
        bay.classList.add("dragging");
        bay.setPointerCapture?.(e.pointerId);
      });
      const endDrag = (e) => {
        if (!drag || drag.id !== e.pointerId) return;
        const dx = e.clientX - drag.x;
        drag = null;
        bay.classList.remove("dragging");
        if (Math.abs(dx) >= 32) stepHero(dx < 0 ? 1 : -1);
      };
      bay.addEventListener("pointerup", endDrag);
      bay.addEventListener("pointercancel", () => {
        drag = null;
        bay.classList.remove("dragging");
      });
    }
  })();

  const previews = [];
  function preview(n) {
    checked = n;
    let own = saves.owns.includes(n),
      price = suits[n][1];
    $("look").textContent = suits[n][0];
    $("cost").textContent = saves.fish;
    $("swatches").innerHTML = suits
      .map(
        ([name], i) =>
          '<button class="sw' +
          (i === n ? " selected" : "") +
          '" aria-label="' +
          name +
          '" aria-pressed="' +
          String(i === n) +
          '" title="' +
          name +
          '" style="--h:' +
          ["#00bac0", "#fc557c", "#9265ff", "#ffba25", "#304a79", "#6adc42"][
            i
          ] +
          '" data-suit="' +
          i +
          '">' +
          (saves.owns.includes(i) ? sym("tick") : "") +
          "</button>",
      )
      .join("");
    let action = $("unlock");
    action.disabled = saves.suit === n || (!own && saves.fish < price);
    action.innerHTML = own
      ? saves.suit === n
        ? "已穿戴"
        : "穿戴"
      : saves.fish >= price
        ? img("fish") + price + " T币解锁"
        : "还差 " + (price - saves.fish) + " T币";
    const mc = $("model").getContext("2d");
    mc.clearRect(0, 0, 512, 490);
    const mh = 396,
      mw = (mh * 370) / 304;
    mc.save();
    mc.translate(256 - mw / 2, (490 - mh) / 2);
    drawTraeBot(mc, mw, mh, 3, "run", n);
    mc.restore();
  }
  $("dress").onclick = openBoard;
  $("admin").onclick = openAdmin;

  /* ===== 云端大神榜（替换原装扮系统） ===== */
  function runnerAvatar(it, cls) {
    const name = (it && it.nickname) || "";
    const ch = esc((name || "?").slice(0, 1));
    const raw = it && it.avatar;
    /* 头像统一走同源代理：宿主 CSP 不允许外部 CDN 通配域 */
    const url = raw ? "/avatar?url=" + encodeURIComponent(String(raw)) : "";
    return (
      '<span class="ava ' +
      (cls || "") +
      '">' +
      (url
        ? '<img data-ava src="' +
          url.replace(/"/g, "&quot;") +
          '" alt="" loading="lazy">'
        : "") +
      '<i class="avaCh">' +
      ch +
      "</i></span>"
    );
  }
  /* 头像加载失败时移除图片，露出兜底首字 */
  function bindAvatarFallback(root) {
    if (!root) return;
    root.querySelectorAll("img[data-ava]").forEach((img) => {
      const box = img.parentNode;
      if (img.complete && img.naturalWidth) box.classList.add("hasImg");
      img.onload = () => box.classList.add("hasImg");
      img.onerror = () => img.remove();
    });
  }
  function boardMarkup() {
    return (
      '<div class="lbHead">' +
      '<div class="lbHeadTxt">' +
      '<p class="lbKicker">// RELEASE_LEADERBOARD · TOP 100</p>' +
      '<h2 id="dialogtitle" class="lbTitle">发布大神榜</h2>' +
      '<p class="lbSub">进度优先 · 剩余T币 · 上榜时间</p>' +
      "</div>" +
      '<div class="lbActions"><button class="soft" id="boardRefresh" type="button">刷新榜单</button></div>' +
      "</div>" +
      '<div class="lbSelf" id="boardSelf"><span class="lbTip">正在同步你的战绩…</span></div>' +
      '<div class="lbBoard">' +
      '<div class="lbCols"><span>名次</span><span>玩家</span><span>发布进度</span><span>剩余</span></div>' +
      '<ol class="lbRows" id="boardList"><li class="lbTip">正在读取云端排名…</li></ol>' +
      "</div>"
    );
  }
  async function openBoard() {
    soundClick();
    panel = "board";
    $("content").innerHTML = boardMarkup();
    $("dismiss").hidden = false;
    $("dialog").className = "board";
    if (!$("dialog").open) {
      uiBackup = document.activeElement;
      $("dialog").showModal();
    }
    if (document.activeElement?.tagName === "BUTTON")
      document.activeElement.blur();
    await renderBoard();
  }
  /* 当前账号的排名与最好成绩卡片（替代原来的“已登录”标记） */
  function selfCard(me, self, mine, rows) {
    if (!me && !self)
      return '<div class="lbSelfEmpty"><b>未获取到 TRAE 账号</b><span>当前为离线预览，本次成绩不会上榜</span></div>';
    const name =
      (me && me.nickname) ||
      (mine && mine.nickname) ||
      (self && self.nickname) ||
      "TRAE 用户";
    const who = {
      nickname: name,
      avatar:
        (me && me.avatar) || (mine && mine.avatar) || (self && self.avatar),
    };
    const safeName = esc(name);
    if (!self)
      return (
        '<div class="lbSelfRank"><b>--</b><span>我的排名</span></div>' +
        '<div class="lbSelfInfo">' +
        runnerAvatar(who) +
        "<div><strong>" +
        safeName +
        "</strong><em>我的最佳战绩</em></div></div>" +
        '<div class="lbSelfEmpty"><b>暂未上榜</b><span>完成一局发布即可进入大神榜</span></div>'
      );
    const inTop = rows.some((it) => it.me);
    return (
      '<div class="lbSelfRank"><b>' +
      self.rank +
      "</b><span>我的排名</span></div>" +
      '<div class="lbSelfInfo">' +
      runnerAvatar(who) +
      "<div><strong>" +
      safeName +
      "</strong><em>我的最佳战绩</em></div></div>" +
      '<div class="lbSelfScore">' +
      "<div><span>发布进度</span><b>" +
      Math.floor(self.distance) +
      "<small> m</small></b></div>" +
      "<div><span>剩余T币</span><b>" +
      Math.floor(self.tokens) +
      "<small> T币</small></b></div>" +
      "</div>" +
      '<div class="lbSelfTag' +
      (inTop ? " on" : "") +
      '">' +
      (inTop ? "TOP 100 在榜" : "榜外排名") +
      "</div>"
    );
  }
  function boardRow(it, i) {
    const rank = i + 1;
    return (
      '<li class="lbRow' +
      (rank <= 3 ? " medal" + rank : "") +
      (it.me ? " me" : "") +
      '">' +
      '<span class="lbRk">' +
      rank +
      "</span>" +
      '<span class="lbPlayer">' +
      runnerAvatar(it) +
      '<span class="lbNm">' +
      esc(it.nickname || "匿名工程师") +
      (it.me ? '<i class="lbYou">我</i>' : "") +
      "</span></span>" +
      '<span class="lbDs">' +
      Math.floor(it.distance || 0) +
      "<small> m</small></span>" +
      '<span class="lbTk">' +
      Math.floor(it.tokens || 0) +
      "<small> T币</small></span></li>"
    );
  }
  async function renderBoard() {
    const list = $("boardList"),
      selfBox = $("boardSelf"),
      btn = $("boardRefresh");
    if (!list) return;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "刷新中…";
    }
    const api = window.__traeGame;
    if (!api) {
      if (selfBox)
        selfBox.innerHTML =
          '<span class="lbTip">离线预览：未连接 TRAE 云端</span>';
      list.innerHTML =
        '<li class="lbTip">离线打开：未连接 TRAE 云端，成绩不会上榜</li>';
      if (btn) {
        btn.disabled = false;
        btn.textContent = "刷新榜单";
      }
      return;
    }
    try {
      const me = await api.me().catch(() => null);
      const data = await api.leaderboard();
      const rows = (
        (Array.isArray(data) ? data : data && data.entries) || []
      ).slice(0, 100);
      const self = Array.isArray(data) ? null : (data && data.self) || null;
      const mine = rows.find((it) => it.me) || null;
      if (selfBox) selfBox.innerHTML = selfCard(me, self, mine, rows);
      list.innerHTML = rows.length
        ? rows.map(boardRow).join("")
        : '<li class="lbTip">榜单还是空的，跑一把成为第一位大神！</li>';
      bindAvatarFallback(selfBox);
      bindAvatarFallback(list);
    } catch (err) {
      if (selfBox)
        selfBox.innerHTML = '<span class="lbTip">战绩同步失败</span>';
      list.innerHTML = '<li class="lbTip">榜单读取失败，请稍后重试</li>';
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "刷新榜单";
        btn.onclick = () => {
          soundClick();
          renderBoard();
        };
      }
    }
  }
  /* ===== 克劳德封禁提示与申诉 ===== */
  /* 关闭封禁弹窗时确保回到大厅：弹窗可能盖在结算/暂停界面上，直接关会停在无按钮的残局画面 */
  function leaveBan() {
    soundClick();
    if (state === "home") {
      closePopup();
      return;
    }
    home();
  }
  function claudeBanPanel() {
    soundClick();
    score.play("wrong");
    popup(
      "ban",
      "CLAUDE · 访问受限",
      '<div class="termTag alert">// REGION_BLOCKED · ACCOUNT_BANNED</div>' +
        '<p class="banMsg">您在不支持的地区使用了克劳德，该账号已被封禁</p>' +
        '<p class="banNote">克劳德仅在支持的地区提供。若认为这是误判，可以一键申诉，管理员会在后台复核。</p>' +
        '<button class="gold mainBtn" id="banOk">确认</button>' +
        '<button class="plain" id="banAppeal">一键申诉</button>' +
        '<div id="banState" class="banState" hidden></div>',
    );
    $("banOk").onclick = leaveBan;
    $("banAppeal").onclick = submitAppeal;
  }
  /* 网页版没登录/登录失效：明确提示去登录，而不是报“未连接服务器” */
  function loginPanel() {
    soundClick();
    score.play("wrong");
    popup(
      "login",
      "需要 TRAE 账号登录",
      '<div class="termTag alert">// AUTH_REQUIRED · TRAE ACCOUNT</div>' +
        '<p class="banMsg">网页版需要登录才能开始发布</p>' +
        '<p class="banNote">登录用于保存 Token 钱包、角色解锁与大神榜成绩；登录后回到本页即可继续。</p>' +
        '<button class="gold mainBtn" id="goLogin">去登录 TRAE</button>' +
        '<button class="plain" id="loginRetry">我已登录，重试</button>',
    );
    $("goLogin").onclick = () => {
      soundClick();
      /* 走应用自身的 TRAE OAuth 登录：登录后写入同源会话 Cookie，/api/* 才不再是 401 */
      const back = encodeURIComponent(location.pathname + location.search);
      location.href = "/__trae_app_oauth/login?return_to=" + back;
    };
    $("loginRetry").onclick = () => {
      soundClick();
      location.reload();
    };
  }
  function leaveLogin() {
    closePopup();
  }
  async function submitAppeal() {
    const box = $("banState"),
      btn = $("banAppeal");
    if (!box || !btn) return;
    const api = window.__traeGame;
    if (!api || typeof api.appealClaude !== "function") {
      box.hidden = false;
      box.textContent = "离线预览：申诉需要连接 TRAE 云端";
      return;
    }
    btn.disabled = true;
    box.hidden = false;
    box.textContent = "正在提交申诉…";
    try {
      const r = await api.appealClaude();
      if (r.ok) {
        score.play("checkin");
        box.textContent =
          "申诉已提交（累计 " + (r.total || 1) + " 条记录），管理员会尽快处理";
        btn.hidden = true;
      } else {
        score.play("wrong");
        box.textContent =
          "申诉失败：" +
          (r.reason === "not_banned" ? "当前账号未被封禁" : "请稍后重试");
        btn.disabled = false;
      }
    } catch (err) {
      score.play("wrong");
      box.textContent = "申诉提交失败：" + shortError(err);
      btn.disabled = false;
    }
  }
  /* ===== 管理后台：克劳德封禁申诉看板（仅管理员可见入口） ===== */
  function fmtTime(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso || "");
    const p = (n) => String(n).padStart(2, "0");
    return (
      d.getFullYear() +
      "-" +
      p(d.getMonth() + 1) +
      "-" +
      p(d.getDate()) +
      " " +
      p(d.getHours()) +
      ":" +
      p(d.getMinutes())
    );
  }
  async function openAdmin() {
    if (!saves.admin) return;
    soundClick();
    popup(
      "admin",
      "申诉管理后台",
      '<div class="termTag">// CLAUDE_APPEALS · ADMIN_ONLY</div><div class="appealList" id="appealList"><p class="boardTip">正在读取申诉记录…</p></div>',
    );
    await renderAppeals();
  }
  async function renderAppeals() {
    const box = $("appealList");
    if (!box) return;
    const api = window.__traeGame;
    if (!api || typeof api.listAppeals !== "function") {
      box.innerHTML = '<p class="boardTip">离线打开：无法读取后台数据</p>';
      return;
    }
    try {
      const view = await api.listAppeals();
      if (!view.admin) {
        box.innerHTML = '<p class="boardTip">当前账号没有管理权限</p>';
        return;
      }
      const rows = view.entries || [];
      let html =
        '<div class="appealSum">共 <b>' + rows.length + "</b> 条申诉记录</div>";
      if (!rows.length) html += '<p class="boardTip">还没有用户提交申诉</p>';
      else
        html +=
          '<ul class="appealRows">' +
          rows
            .map((it) => {
              const done = it.status === "resolved";
              const label = done
                ? "已解封"
                : it.status === "pending"
                  ? "待处理"
                  : String(it.status || "");
              const id = Number(it.id) || 0;
              return (
                '<li class="appealRow"><div class="apTop"><b>' +
                esc(it.nickname || "匿名用户") +
                "</b>" +
                '<span class="apStat' +
                (done ? " done" : " pending") +
                '">' +
                esc(label) +
                "</span></div>" +
                '<div class="apMeta">UID ' +
                esc(it.uid) +
                " · 申诉于 " +
                fmtTime(it.createdAt) +
                (done && it.resolvedAt
                  ? " · 解封于 " + fmtTime(it.resolvedAt)
                  : "") +
                "</div>" +
                '<p class="apReason">' +
                esc(it.reason || "（未填写申诉理由）") +
                "</p>" +
                (done
                  ? ""
                  : '<button class="apUnban" type="button" data-unban="' +
                    id +
                    '">解封并恢复克劳德</button>') +
                "</li>"
              );
            })
            .join("") +
          "</ul>";
      html +=
        '<button class="gold mainBtn" id="appealRefresh">刷新记录</button>';
      box.innerHTML = html;
      box.querySelectorAll("[data-unban]").forEach((el) => {
        el.onclick = () => resolveAppeal(Number(el.dataset.unban), el);
      });
      const btn = $("appealRefresh");
      if (btn)
        btn.onclick = () => {
          soundClick();
          box.innerHTML = '<p class="boardTip">正在刷新…</p>';
          renderAppeals();
        };
    } catch (err) {
      box.innerHTML =
        '<p class="boardTip">申诉记录读取失败：' +
        esc(shortError(err)) +
        "</p>";
    }
  }
  /* 通过申诉：解除该账号的克劳德封禁，并把所有待处理申诉标记为已解封 */
  async function resolveAppeal(id, btn) {
    const api = window.__traeGame;
    if (!api || typeof api.resolveAppeal !== "function") {
      notice("离线预览：无法操作后台");
      return;
    }
    if (btn) {
      btn.disabled = true;
      btn.textContent = "解封中…";
    }
    try {
      const r = await api.resolveAppeal(id);
      if (r.ok) {
        score.play("checkin");
        notice("已解封，用户可正常使用克劳德");
        await renderAppeals();
        syncFlags();
      } else {
        score.play("wrong");
        if (btn) {
          btn.disabled = false;
          btn.textContent = "解封并恢复克劳德";
        }
        notice(
          r.reason === "forbidden"
            ? "没有管理权限"
            : r.reason === "not_found"
              ? "申诉记录不存在，请刷新"
              : "解封失败，请稍后重试",
        );
      }
    } catch (err) {
      score.play("wrong");
      if (btn) {
        btn.disabled = false;
        btn.textContent = "解封并恢复克劳德";
      }
      notice("解封失败：" + shortError(err));
    }
  }

  /* 结算面板里的入账回执：先占位，拿到结果后填充 */
  function endGain(text) {
    const el = $("endGain");
    if (!el) return;
    el.textContent = text;
    el.hidden = text === "";
  }
  /* 结算请求重试：失败时保留票据与上报数据，避免本局 Token 白丢 */
  let pendingScore = null,
    scoreSending = false;
  function submitScore() {
    const api = window.__traeGame;
    if (!run) return;
    const distance = Math.min(Ride.goalMeters, Math.floor(run.progressMeters));
    const tokens = Math.floor(run.tokens);
    const cleared = distance >= Ride.goalMeters;
    const local = runReward(tokens, cleared);
    const ticket = runId;
    runId = null;
    /* 纯离线预览才把剩余 Token 记进本地钱包；端内一律等服务器结算 */
    if (!api) {
      saves.wallet += local;
      save();
      reflect();
      endGain("剩余T币入账 +" + local + " · 余额 " + saves.wallet);
      return;
    }
    if (!ticket || ticket.startsWith("local-")) {
      endGain("本局未取得成绩票据，未入账");
      return;
    }
    pendingScore = {
      api,
      ticket,
      distance,
      tokens,
      local,
      perfects: run.perfects,
      stages: run.stage,
      elapsed: run.clock,
    };
    flushScore();
  }
  function flushScore() {
    const pending = pendingScore;
    if (!pending || scoreSending) return;
    scoreSending = true;
    pending.api
      .submit({
        runId: pending.ticket,
        distance: pending.distance,
        tokens: pending.tokens,
        perfects: pending.perfects,
        stages: pending.stages,
        elapsed: pending.elapsed,
      })
      .then((res) => {
        scoreSending = false;
        /* 已被新一局替换：丢弃旧响应并继续结算新的待提交数据 */
        if (pendingScore !== pending) {
          flushScore();
          return;
        }
        if (!res) {
          scoreRetry("结算无响应");
          return;
        }
        pendingScore = null;
        runId = null;
        if (typeof res.wallet === "number") {
          saves.wallet = res.wallet;
          save();
        }
        reflect();
        if (!res.accepted) {
          const reason = res.reason || "unknown";
          /* 票据已被服务器消费（响应丢失后重试）时，直接同步余额而不是报校验失败 */
          if (reason === "run_already_used" || reason === "run_not_found") {
            endGain("本局已结算，正在同步余额…");
            syncWallet()
              .then((ok) => {
                if (ok) endGain("本局已结算 · 余额 " + saves.wallet);
              })
              .catch(() => {});
            return;
          }
          endGain("成绩未通过校验：" + reason);
          notice("成绩未通过校验：" + reason);
          return;
        }
        const gain =
          typeof res.reward === "number" ? res.reward : pending.local;
        endGain("剩余T币入账 +" + gain + " · 余额 " + saves.wallet);
      })
      .catch((err) => {
        scoreSending = false;
        if (pendingScore !== pending) {
          flushScore();
          return;
        }
        scoreRetry("结算失败：" + shortError(err));
      });
  }
  function scoreRetry(text) {
    const el = $("endGain");
    if (!el) return;
    el.hidden = false;
    el.textContent = text + " · ";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "plain scoreRetry";
    btn.textContent = "重试结算";
    btn.onclick = () => {
      btn.disabled = true;
      btn.textContent = "重试中…";
      endGain("结算中…");
      flushScore();
    };
    el.appendChild(btn);
  }
  (function loadIdentity(tries) {
    const api = window.__traeGame;
    if (!api) {
      if ((tries || 0) < 40)
        setTimeout(() => loadIdentity((tries || 0) + 1), 100);
      return;
    }
    api
      .me()
      .then((me) => {
        const el = $("who");
        if (!me || !el) return;
        el.hidden = false;
        const name = me.nickname || "TRAE 用户";
        el.textContent =
          name + " · 最高 " + Math.floor(saves.chaseBest || 0) + " m";
        api
          .leaderboard()
          .then((board) => {
            const self = board && !Array.isArray(board) ? board.self : null;
            if (self)
              el.textContent =
                name +
                " · 第 " +
                self.rank +
                " 名 · " +
                Math.floor(self.distance) +
                " m";
          })
          .catch(() => {});
      })
      .catch(() => {});
  })();

  function banner(s, d = 1.34) {
    let b = $("banner");
    b.textContent = s;
    b.hidden = false;
    lastBanner = run.clock + d;
  }
  function cue(s, d) {
    $("cue").textContent = s;
    $("cue").hidden = false;
    lastCue = run.clock + d;
  }
  /* 撞击惩罚数值提示：Token 扣减 + 追击距离损失 + 连击清零，同时抖动 Token 计数器 */
  function penalty(cost, gapCost) {
    let box = $("penalty"),
      pill = $("tokenPill");
    if (!box) return;
    $("penToken").textContent = "-" + cost;
    $("penGap").textContent = "-" + gapCost.toFixed(1) + "m";
    box.hidden = false;
    box.classList.remove("pop");
    void box.offsetWidth;
    box.classList.add("pop");
    clearTimeout(penaltyTimer);
    penaltyTimer = setTimeout(() => {
      box.hidden = true;
      box.classList.remove("pop");
    }, 2000);
    if (pill) {
      pill.classList.remove("jolt");
      void pill.offsetWidth;
      pill.classList.add("jolt");
      clearTimeout(pillTimer);
      pillTimer = setTimeout(() => pill.classList.remove("jolt"), 420);
    }
  }
  function hidePenalty() {
    clearTimeout(penaltyTimer);
    clearTimeout(pillTimer);
    let box = $("penalty");
    if (box) {
      box.hidden = true;
      box.classList.remove("pop");
    }
    $("tokenPill")?.classList.remove("jolt");
  }
  function eventAt(name, o) {
    if (name !== "end") score.play(name, o);
    switch (name) {
      case "catch":
        painter.burst("catch", 5, clamp((o.lane - run.x) * 0.36, -0.34, 0.34));
        break;
      case "combo":
        painter.burst(name, 10);
        painter.float(
          "连击 +" + (run.comboBonus || 3) + " T币",
          "#fcee0a",
          0.92,
        );
        break;
      case "hit": {
        const kind = o && o.kind;
        const obsLabel =
          kind === "crab"
            ? "P1 BUG"
            : kind === "box" || kind === "stack"
              ? "临时需求"
              : kind === "gap"
                ? "断连"
                : "障碍";
        painter.burst(name, 19);
        painter.triggerFlash("#ffffff", 0.14);
        painter.wave("#ff2a6d", 1.7);
        if (!painter.reduce) hitstop = Math.max(hitstop, 0.055);
        painter.float(
          obsLabel + " -" + Ride.bugHitTokenCost + " T币",
          kind === "crab" ? "#ffb43c" : "#ff2a6d",
          1.12,
        );
        penalty(Ride.bugHitTokenCost, kind === "gap" ? 5 : 4.3);
        banner(
          run.gap <= 3.4
            ? "P0 BUG 逼近！"
            : obsLabel + "！T币 -" + Ride.bugHitTokenCost,
          0.9,
        );
        break;
      }
      case "smash":
        painter.smashBurst(o);
        if (!painter.reduce) hitstop = Math.max(hitstop, 0.022);
        break;
      case "land":
        painter.burst(name, 5);
        painter.wave(painter.glow || "#2ef5d0", 1.15);
        break;
      case "leap":
        painter.burst("land", 4);
        break;
      case "perfect":
        painter.burst("perfect", 12);
        painter.float("+2 T币", "#38f9d7", 0.92);
        banner("漂亮！T币 +2", 0.68);
        break;
      case "clear":
        painter.burst("clear", 5);
        break;
      case "ring":
        painter.burst("catch", 19);
        painter.float("+5 T币", "#fcee0a", 0.92);
        banner("穿环 +5", 0.61);
        break;
      case "launch":
        banner("超频冲刺！", 1.1);
        painter.burst(name, 23);
        painter.wave("#38f9d7", 2.4);
        break;
      case "shield":
        painter.float("护盾 +1", "#38f9d7", 0.9);
        banner("护盾启动", 0.81);
        break;
      case "block":
        painter.float("护盾抵消", "#38f9d7", 0.95);
        banner("挡住了！", 0.62);
        painter.burst(name, 22);
        painter.triggerFlash("#38f9d7", 0.12);
        painter.wave("#38f9d7", 2.0);
        if (!painter.reduce) hitstop = Math.max(hitstop, 0.035);
        break;
      case "bonus":
        painter.float("+5 T币", "#fcee0a", 0.92);
        banner("额外 T币 +5", 0.69);
        break;
      case "magnet":
        painter.float("磁铁 5s", "#00f0ff", 0.9);
        banner("T币磁铁！", 0.75);
        break;
      case "boost":
        painter.burst("land", 20);
        painter.wave("#00f0ff", 1.9);
        painter.float("加速！", "#00f0ff", 0.9);
        banner("加速！", 0.6);
        break;
      case "stage":
        bank();
        banner(o, 1.32);
        painter.stageWave = 1;
        break;
      case "warning":
        lastCue = lastBanner = 0;
        break;
      case "raid":
        banner("P0 BUG 加速追来了！", 1.05);
        break;
      case "revive-ask":
        /* 复活要花 T币：整局挂起，等玩家在弹窗里确认 */
        lastCue = lastBanner = 0;
        cancelAnimationFrame(loopId);
        state = "revive";
        askRevive(o);
        break;
      case "revive":
        lastCue = lastBanner = 0;
        banner("复活成功 · T币 -" + ECONOMY.reviveCost, 2.1);
        painter.float("-" + ECONOMY.reviveCost + " T币", "#ff2a6d", 1.05);
        $("revive").hidden = false;
        lastRevive = run.clock + 2.3;
        painter.burst("perfect", 26);
        painter.wave("#38f9d7", 2.6);
        break;
      case "overclock":
        painter.burst("clear", 14);
        painter.wave(painter.accent || "#38f9d7", 2.5);
        banner("超频 " + o.tier + " 档 · 速度 ×" + o.mul.toFixed(1), 1.42);
        break;
      case "lock":
        painter.burst("clear", 6);
        break;
      case "turn":
        if (o.perfect) {
          banner("极限漂移 +5", 0.94);
          painter.burst("catch", 20);
        } else if (!o.grace) banner("过弯成功", 0.48);
        break;
      case "exit":
        bank();
        break;
      case "finish-zone":
        lastCue = lastBanner = 0;
        banner("终点站就在前方 · 全速冲刺！", 1.9);
        painter.burst("clear", 26);
        break;
      case "victory":
        lastCue = lastBanner = 0;
        score.run(false);
        banner("发布成功！最后一公里完成！", 2.2);
        painter.burst("perfect", 60);
        setTimeout(() => painter.burst("perfect", 40), 220);
        setTimeout(() => painter.burst("clear", 46), 460);
        break;
      case "caught":
        lastCue = lastBanner = 0;
        score.run(false);
        painter.burst("hit", 26);
        break;
      case "end":
        finish(true);
        break;
    }
  }
  /* ===== 付费复活：确认后才扣 Token 并继续本局 ===== */
  function askRevive(why) {
    const cost = ECONOMY.reviveCost,
      enough = saves.wallet >= cost;
    const reason =
      why === "token"
        ? "T币耗尽"
        : why === "turn"
          ? "偏离发布通道"
          : "被 P0 BUG 追上";
    popup(
      "revive",
      "BETA 协议 · 复活确认",
      '<div class="termTag">// REVIVE_PROTOCOL · ' +
        cost +
        " T币</div>" +
        '<p class="flavor">本局检测到' +
        reason +
        "。花 " +
        cost +
        " T币可原地复活：补给 " +
        Ride.reviveTokens +
        " T币、护盾 ×1、追击距离回满。</p>" +
        '<div class="resultStats"><div class="tokTile">' +
        img("fish") +
        '<b class="tokVal">' +
        saves.wallet +
        "</b><span>钱包余额</span></div><div>" +
        img("fish") +
        "<b>" +
        cost +
        "</b><span>复活花费</span></div><div>" +
        img("fish") +
        "<b>" +
        Math.max(0, saves.wallet - cost) +
        "</b><span>复活后余额</span></div></div>" +
        '<button class="gold mainBtn" id="reviveYes"' +
        (enough ? "" : " disabled") +
        ">" +
        sym("start") +
        (enough ? "花 " + cost + " T币复活" : "T币不足") +
        "</button>" +
        '<button class="plain" id="reviveNo">放弃本次</button>',
      false,
    );
    const yes = $("reviveYes"),
      no = $("reviveNo");
    if (yes) yes.onclick = confirmRevive;
    if (no) no.onclick = cancelRevive;
  }
  async function confirmRevive() {
    if (state !== "revive" || !run) return;
    const cost = ECONOMY.reviveCost,
      yes = $("reviveYes");
    if (yes) yes.disabled = true;
    const api = window.__traeGame;
    let ok = saves.wallet >= cost;
    if (api && api.revive && runId && (await isCloud())) {
      try {
        const r = await api.revive(runId);
        ok = !!r.ok;
        if (typeof r.wallet === "number") saves.wallet = r.wallet;
      } catch {
        ok = false;
      }
      save();
    } else if (ok) {
      saves.wallet -= cost;
      save();
    }
    if (!ok) {
      notice("T币不足，无法复活");
      cancelRevive();
      return;
    }
    reflect();
    closePopup();
    panel = "";
    run.revive();
    run.recovery = 0.23;
    from = performance.now();
    state = "riding";
    score.run(true);
    loopId = requestAnimationFrame(animate);
  }
  function cancelRevive() {
    if (state !== "revive" || !run) return;
    closePopup();
    panel = "";
    run.decline();
    from = performance.now();
    state = "riding";
    score.run(true);
    loopId = requestAnimationFrame(animate);
  }
  function ui() {
    let t = run.clock,
      d = Math.min(Ride.goalMeters, Math.floor(run.progressMeters));
    if (d !== lastDist) {
      lastDist = d;
      $("distance").firstChild.textContent = d;
    }
    if (t >= lastBanner) $("banner").hidden = true;
    if (t >= lastCue) $("cue").hidden = true;
    if (lastRevive && t >= lastRevive) {
      $("revive").hidden = true;
      lastRevive = 0;
    }
    let dir = run.corner.dir,
      sign = $("turnPrompt");
    sign.hidden = !run.prompt || !!run.reason;
    if (!sign.hidden) {
      const ready = run.corner.taken;
      const text = ready
        ? "已锁定"
        : run.wrong
          ? "反方向！"
          : dir === 1
            ? "右转"
            : "左转";
      const itemClass =
        (dir === 1 ? "right" : "left") +
        (ready ? " locked" : run.wrong ? " wrong" : "");
      if (sign.className !== itemClass) sign.className = itemClass;
      if ($("direction").textContent !== text)
        $("direction").textContent = text;
      $("turnTime").style.transform =
        "scaleX(" + clamp((run.corner.z - run.meters) / run.corner.lead) + ")";
      $("banner").hidden = true;
    }
    const speed = String(Math.round(run.speed * 3.6));
    if ($("speed").firstElementChild.textContent !== speed)
      $("speed").firstElementChild.textContent = speed;
    $("speed").classList.toggle("fast", run.surge > 0.1 || run.air);
    const remTok = Math.ceil(run.tokens);
    if (remTok !== lastCount) {
      const increased = lastCount >= 0 && remTok > lastCount;
      const dropped = lastCount > remTok;
      $("count").textContent = lastCount = remTok;
      $("tokenPill")?.classList.toggle("low", remTok <= 15);
      if (increased)
        $("count").animate(
          [{ transform: "scale(1.23)" }, { transform: "scale(1)" }],
          { duration: 146 },
        );
      if (
        dropped &&
        state === "riding" &&
        !run.reason &&
        remTok <= 15 &&
        remTok > 0
      )
        score.play("lowToken");
    }
    if (lastChain !== run.streak) {
      lastChain = run.streak;
      $("combo").innerHTML =
        lastChain > 3
          ? "<small>连击 </small>×" +
            lastChain +
            (lastChain % 10 === 0
              ? "<small> +" + run.comboBonus + "</small>"
              : "")
          : "";
      if (lastChain >= 5)
        $("combo").animate(
          [{ transform: "scale(1.1)" }, { transform: "scale(1)" }],
          { duration: 170 },
        );
    }
    let f = clamp(run.progressMeters / Ride.goalMeters);
    if (Math.abs(f - fill) > 0.002) {
      fill = f;
      $("meter").classList.toggle("flying", run.air);
      $("meter").firstElementChild.style.transform = "scaleX(" + f + ")";
    }
    let ids = [
      run.shield,
      Math.ceil(run.magnet),
      Math.ceil(run.glide),
      run.revives,
      run.pace,
      run.tokenDrainMultiplier,
      run.autoMagnet,
      run.ignoreP1Bug,
      run.ignoreBox,
      run.comboBonus,
    ].join(" ");
    if (ids !== lastItems) {
      lastItems = ids;
      $("bonuses").innerHTML =
        (run.pace > 1.01
          ? "<span>" +
            sym("bolt") +
            "速度 ×" +
            Math.round(run.pace * 10) / 10 +
            "</span>"
          : "") +
        (Math.abs(run.tokenDrainMultiplier - 1) > 0.01
          ? "<span>" +
            img("fish", "消耗") +
            "消耗 ×" +
            run.tokenDrainMultiplier +
            "</span>"
          : "") +
        (run.maxRevives > 0
          ? "<span>" + sym("tick") + "复活 ×" + run.revives + "</span>"
          : "") +
        (run.comboBonus > 3
          ? "<span>" +
            img("fish", "连击") +
            "连击 +" +
            run.comboBonus +
            "</span>"
          : "") +
        (run.ignoreP1Bug ? "<span>" + sym("tick") + "免疫P1</span>" : "") +
        (run.ignoreBox ? "<span>" + sym("tick") + "免疫临时需求</span>" : "") +
        (run.shield ? "<span>" + img("buoy", "护盾") + "×1</span>" : "") +
        (run.autoMagnet
          ? "<span>" + img("magnet", "磁铁") + "常驻</span>"
          : run.magnet
            ? "<span>" +
              img("magnet", "磁铁") +
              Math.ceil(run.magnet) +
              "s</span>"
            : "") +
        (run.air
          ? "<span>" + sym("wing") + Math.ceil(run.glide) + "s</span>"
          : "");
    }
    const teach = (msg, sec) => {
      cue(msg, sec);
      run.note++;
    };
    if (state === "riding") {
      if (run.note === 0)
        teach(
          touch() ? "左右滑动，绕开临时需求" : "← → 换道，绕开临时需求",
          1.94,
        );
      if (run.note === 1 && d > 36)
        teach(touch() ? "上滑跳过 P1 BUG" : "↑ 或 W，跳过 P1 BUG", 1.38);
      if (run.note === 2 && d >= 68)
        teach(touch() ? "按箭头方向滑动" : "按箭头方向转弯", 1.58);
      if (run.note === 3 && d >= 114)
        teach(touch() ? "下滑钻过横杆" : "按 ↓ 钻过横杆", 1.17);
      if (run.note === 4 && d >= 169)
        teach(touch() ? "上滑飞越断连" : "按 ↑ 飞越断连", 1.2);
    }
    if (
      state !== "riding" ||
      run.reason ||
      run.air ||
      run.corner.taken ||
      run.wrong
    )
      $("cue").hidden = true;
  }
  function bank() {
    if (!run) return;
    const dist = Math.min(Ride.goalMeters, Math.floor(run.progressMeters));
    const rem = Math.floor(run.tokens);
    if (
      dist > saves.chaseBest ||
      (dist === saves.chaseBest && rem > saves.fish)
    ) {
      saves.chaseBest = dist;
      saves.fish = rem;
    }
    save();
  }
  function animate(ms) {
    if (state !== "riding") return;
    const rawDt = clamp((ms - from) * 0.001, 0, 0.074);
    from = ms;
    if (hitstop > 0) {
      hitstop = Math.max(0, hitstop - rawDt);
      painter.draw(run, rawDt * 0.25);
    } else {
      const dt = rawDt * (run.recovery > 0 ? 0.56 : 1);
      const steps = Math.max(1, Math.ceil(dt * 90));
      for (let i = 0; i < steps; i++) run.tick(dt / steps);
      painter.draw(run, dt);
    }
    ui();
    score.update(run);
    if (state === "riding") loopId = requestAnimationFrame(animate);
  }
  function playOn() {
    cancelAnimationFrame(loopId);
    state = "riding";
    from = performance.now();
    score.run(true);
    const sp = $("speed");
    if (sp) sp.hidden = false;
    const pb = $("pauseBtn");
    if (pb) pb.hidden = false;
    loopId = requestAnimationFrame(animate);
  }
  function cancelCountdown() {
    while (countdownTimers.length) clearTimeout(countdownTimers.pop());
    const el = $("countdown");
    if (el) {
      el.hidden = true;
      el.className = "";
    }
    const pb = $("pauseBtn");
    if (pb) pb.hidden = false;
    const sp = $("speed");
    if (sp) sp.hidden = false;
  }
  function startCountdown() {
    cancelCountdown();
    state = "countdown";
    const el = $("countdown"),
      num = $("cdNum"),
      sub = $("cdSub"),
      pb = $("pauseBtn"),
      sp = $("speed");
    if (pb) pb.hidden = true;
    if (sp) sp.hidden = true;
    $("cue").hidden = true;
    if (!el || !num || !sub) {
      if (pb) pb.hidden = false;
      if (sp) sp.hidden = false;
      playOn();
      return;
    }
    const steps = [
      {
        t: 0,
        cls: "cd-3",
        text: "3",
        sub: "// SYNC_ENV · 同步发版环境",
        sfx: "countdown",
        arg: 3,
      },
      {
        t: 720,
        cls: "cd-2",
        text: "2",
        sub: "// LOAD_TCOIN · 装载 50 T币",
        sfx: "countdown",
        arg: 2,
      },
      {
        t: 1440,
        cls: "cd-1",
        text: "1",
        sub: "// DEPLOY_READY · P0 BUG 逼近",
        sfx: "countdown",
        arg: 1,
      },
      {
        t: 2160,
        cls: "cd-go",
        text: "GO!",
        sub: "// LAUNCH · 冲向 1000M！",
        sfx: "go",
        go: true,
      },
    ];
    for (const st of steps) {
      countdownTimers.push(
        setTimeout(() => {
          if (state !== "countdown") return;
          el.hidden = false;
          el.className = st.cls;
          num.textContent = st.text;
          sub.textContent = st.sub;
          void el.offsetWidth;
          el.className = st.cls + " pop";
          score.play(st.sfx, st.arg);
          if (st.go) {
            if (pb) pb.hidden = false;
            playOn();
            countdownTimers.push(
              setTimeout(() => {
                el.hidden = true;
                el.className = "";
              }, 580),
            );
          }
        }, st.t),
      );
    }
  }
  /* 扣除入场费：端内一律走服务端扣费，只有纯离线预览才用本地钱包 */
  let banPrompt = false,
    loginPrompt = false;
  async function chargeEntry() {
    chargeError = "";
    banPrompt = false;
    loginPrompt = false;
    const api = window.__traeGame,
      char = currentChar();
    if (api) {
      if (!api.startRun || !(await isCloud())) {
        chargeError = "未连接服务器";
        /* 网页版：区分“没登录”与“真离线”，给用户明确的登录入口 */
        if (typeof api.needLogin === "function")
          loginPrompt = await api.needLogin().catch(() => false);
        return null;
      }
      try {
        const ticket = await api.startRun(char.id);
        if (typeof ticket.wallet === "number") {
          saves.wallet = ticket.wallet;
          save();
        }
        /* 克劳德每用一次就被封一次：本次出战立刻标记，需再次申诉解锁 */
        if (char.id === "claude" && !saves.claudeBanned) {
          saves.claudeBanned = true;
          saves.claudeUnbannedAt = "";
          save();
        }
        reflect();
        return ticket;
      } catch (err) {
        const msg = shortError(err);
        if (msg.includes("claude_banned")) {
          banPrompt = true;
          saves.claudeBanned = true;
          save();
          reflect();
          return null;
        }
        chargeError = msg;
        return null;
      }
    }
    if (saves.wallet < ECONOMY.runEntryCost) return null;
    saves.wallet -= ECONOMY.runEntryCost;
    save();
    reflect();
    return {
      runId:
        "local-" +
        Date.now().toString(36) +
        Math.random().toString(36).slice(2, 10),
    };
  }
  async function start() {
    if (
      state === "loading" ||
      state === "countdown" ||
      state === "riding" ||
      state === "revive"
    )
      return;
    if (state === "paused") bank();
    const char = currentChar(),
      entry = ECONOMY.runEntryCost;
    if (!saves.ownedChars.includes(char.id)) {
      score.play("wrong");
      notice("「" + char.name + "」还没解锁，先解锁或切换到已拥有的角色");
      return;
    }
    if (char.id === "claude" && saves.claudeBanned) {
      claudeBanPanel();
      return;
    }
    if (saves.wallet < entry) {
      score.play("wrong");
      notice("T币不足 " + entry + "，先签到或跑一把攒 T币");
      return;
    }
    /* 首次开局先看一遍操作指南，确认后才扣费入局 */
    if (!saves.guideSeen) {
      firstRunGuide();
      return;
    }
    finger = null;
    cancelCountdown();
    closePopup();
    state = "loading";
    score.wake(saves.sound);
    const id = setTimeout(() => {
      $("loading").hidden = false;
    }, 170);
    try {
      await artReady;
    } catch {
      try {
        await Promise.all(
          Object.keys(images)
            .filter((n) => !images[n].naturalWidth)
            .map(loadArt),
        );
      } catch {
        clearTimeout(id);
        $("loading").hidden = true;
        home();
        notice("信号有点慢，请再试一次");
        return;
      }
    }
    clearTimeout(id);
    $("loading").hidden = true;
    /* 入场费：有云端时由服务端扣费并签发本局成绩票据 */
    const ticket = await chargeEntry();
    if (!ticket) {
      home();
      if (banPrompt) {
        claudeBanPanel();
        return;
      }
      if (loginPrompt) {
        loginPanel();
        return;
      }
      notice(chargeError ? "开局失败：" + chargeError : "开局失败，请稍后重试");
      return;
    }
    runId = ticket.runId;
    run = new Ride(eventAt, Math.random, { char });
    credited = 0;
    before = saves.chaseBest;
    lastBanner = 0;
    lastCue = 0;
    lastCount = -1;
    lastChain = -1;
    lastDist = -1;
    lastItems = "";
    fill = -1;
    lastRevive = 0;
    $("revive").hidden = true;
    hidePenalty();
    comicIntro.stopBgm();
    $("home").hidden = true;
    $("track").hidden = false;
    $("hud").hidden = false;
    painter.character = char;
    painter.clothes(char.skin);
    hitstop = 0;
    painter.resetFx();
    painter.resize();
    painter.draw(run, 0);
    ui();
    startCountdown();
  }
  $("play").onclick = start;
  function pausePanel() {
    popup(
      "pause",
      "发布暂停",
      '<div class="summary"><strong>' +
        Math.min(Ride.goalMeters, Math.floor(run.progressMeters)) +
        " / " +
        Ride.goalMeters +
        ' m</strong><span class="tokVal">' +
        img("fish") +
        Math.ceil(run.tokens) +
        '</span></div><button id="continue" class="mainBtn gold">' +
        sym("start") +
        '继续发布</button><div class="pair"><button id="toggle">' +
        sym(saves.sound ? "on" : "off") +
        (saves.sound ? "声音开" : "声音关") +
        '</button><button id="guide">' +
        sym("how") +
        '玩法</button></div><div class="pair"><button id="restart">重新发布</button><button id="endNow">放弃本次</button></div>',
    );
    $("toggle").onclick = audioChange;
    $("guide").onclick = help;
    $("continue").onclick = resume;
    $("endNow").onclick = () => finish(false);
    $("restart").onclick = start;
  }
  function pause() {
    if (state !== "riding") return;
    finger = null;
    if (run.reason) {
      finish(true);
      return;
    }
    state = "paused";
    cancelAnimationFrame(loopId);
    score.run(false);
    bank();
    pausePanel();
  }
  function resume() {
    if (state !== "paused") return;
    closePopup();
    soundClick();
    run.recovery = 0.23;
    playOn();
  }
  $("pauseBtn").onclick = pause;
  /* 成功结算金色彩带：纯 CSS 动画，不额外拉资源 */
  function confettiHTML() {
    const cols = ["#fcee0a", "#00f0ff", "#ff2a6d", "#ffffff"];
    let html = '<div class="victoryConfetti" aria-hidden="true">';
    for (let i = 0; i < 24; i++) {
      html +=
        '<i style="left:' +
        ((4 + i * 4.1) % 96) +
        "%;background:" +
        cols[i % cols.length] +
        ";animation-delay:" +
        ((i % 7) * 0.13).toFixed(2) +
        "s;animation-duration:" +
        (1.6 + (i % 5) * 0.22).toFixed(2) +
        's"></i>';
    }
    return html + "</div>";
  }
  function finish(crash) {
    cancelCountdown();
    state = "result";
    bank();
    score.run(false);
    cancelAnimationFrame(loopId);
    $("revive").hidden = true;
    lastRevive = 0;
    hidePenalty();
    const dist = Math.min(Ride.goalMeters, Math.floor(run.progressMeters));
    const remTok = Math.floor(run.tokens);
    const win = run.victory || run.reason === "clear";
    let best = dist > before;
    const text = win
      ? "发布成功！"
      : crash
        ? run.reason === "token"
          ? "T币耗尽！发布中断"
          : run.reason === "turn"
            ? "偏离发布通道！"
            : "触发 P0 BUG，发布失败"
        : "本次发布";
    const tag = win
      ? '<div class="termTag">// DEPLOY_COMPLETE · 1000M CLEAR</div>'
      : run.reason === "token"
        ? '<div class="termTag alert">// TCOIN_DEPLETED · DEPLOY_ABORTED</div>'
        : run.reason === "caught"
          ? '<div class="termTag alert">// P0_BUG_TRIGGERED · DEPLOY_FAILED</div>'
          : '<div class="termTag alert">// SYSTEM_INTERCEPT · DEPLOY_FAILED</div>';
    const heroDist = win
      ? '<div class="endDist clear">完成发布最后一公里！</div>'
      : '<div class="endDist">' +
        dist +
        " <small>/ " +
        Ride.goalMeters +
        " m</small></div>";
    popup(
      win ? "result victory" : "result",
      text,
      (win ? confettiHTML() : "") +
        tag +
        heroDist +
        '<div class="flavor">' +
        (best ? "新纪录 · " : "") +
        "伙伴 " +
        run.char.name +
        " · 过弯 " +
        run.turned +
        " 次 · 完美操作 " +
        run.perfects +
        " 次" +
        '</div><div class="resultStats"><div class="tokTile">' +
        img("fish") +
        '<b class="tokVal">' +
        remTok +
        "</b><span>剩余T币</span></div><div>" +
        img("bolt", "连击") +
        "<b>" +
        run.record +
        "</b><span>最高连击</span></div><div>" +
        img("trophy", "发布进度") +
        "<b>" +
        dist +
        ' m</b><span>发布进度</span></div></div><div id="endGain" class="endGain">结算中…</div><button class="gold mainBtn" id="again">' +
        sym("start") +
        (win ? "再发一版" : "重新发布") +
        '</button><button class="plain" id="back">返回主页</button>' +
        (sessionOnly ? "<p>当前浏览器未开启本地存档</p>" : ""),
    );
    $("again").onclick = start;
    $("back").onclick = home;
    /* 面板先渲染，结算结果回来后再把入账回执填进 #endGain */
    submitScore();
  }
  function home() {
    finger = null;
    hitstop = 0;
    painter.resetFx();
    cancelCountdown();
    closePopup();
    score.run(false);
    state = "home";
    cancelAnimationFrame(loopId);
    run = null;
    reflect();
    $("revive").hidden = true;
    lastRevive = 0;
    hidePenalty();
    $("home").hidden = false;
    $("track").hidden = true;
    $("hud").hidden = true;
    comicIntro.startLobbyBgm();
    /* 回大厅时刷新账号标记：管理员解封后无需重开应用即可看到解封备注 */
    syncFlags();
  }
  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (comicIntro.isPlaying()) {
      if (e.code === "KeyM") {
        audioChange();
        return;
      }
      if (["Escape", "Space", "Enter"].includes(e.code)) {
        e.preventDefault();
        comicIntro.skip();
      }
      return;
    }
    const a = {
      ArrowUp: "jump",
      KeyW: "jump",
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ArrowDown: "duck",
      KeyS: "duck",
    }[e.code];
    if (e.repeat && (a || ["Escape", "KeyP", "Space"].includes(e.code))) {
      e.preventDefault();
      return;
    }
    if (e.code === "KeyM") {
      audioChange();
      return;
    }
    if (panel) {
      if (
        panel === "result" &&
        ["Space", "Enter"].includes(e.code) &&
        document.activeElement?.tagName !== "BUTTON"
      ) {
        e.preventDefault();
        start();
        return;
      }
      if (
        panel === "pause" &&
        ["KeyP", "Space"].includes(e.code) &&
        document.activeElement?.tagName !== "BUTTON"
      ) {
        e.preventDefault();
        resume();
      }
      return;
    }
    if (state === "riding") {
      /* 空格 = 暂停 / 继续；P 与 Esc 同样可用 */
      if (e.code === "Escape" || e.code === "KeyP" || e.code === "Space") {
        e.preventDefault();
        pause();
      } else if (a) {
        e.preventDefault();
        run.act(a);
      }
    } else if (state === "home") {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        e.preventDefault();
        stepHero(-1);
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        e.preventDefault();
        stepHero(1);
      } else if (
        (e.code === "Enter" || e.code === "Space") &&
        document.activeElement?.tagName !== "BUTTON"
      ) {
        e.preventDefault();
        start();
      }
    }
  });
  let finger = null;
  $("track").addEventListener("pointerdown", (e) => {
    if (state !== "riding" || run.reason || e.button !== 0 || finger) return;
    e.preventDefault();
    $("track").setPointerCapture(e.pointerId);
    finger = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      stamp: e.timeStamp,
    };
  });
  function swipe(e, end) {
    if (!finger || finger.id !== e.pointerId || state !== "riding") return;
    let x = e.clientX - finger.x,
      y = e.clientY - finger.y;
    if (
      Math.max(Math.abs(x), Math.abs(y)) >=
      Math.max(16, Math.min(36, innerWidth * 0.047))
    ) {
      run.act(
        Math.abs(x) > Math.abs(y)
          ? x < 0
            ? "left"
            : "right"
          : y < 0
            ? "jump"
            : "duck",
      );
      finger = null;
    } else if (end) {
      if (e.timeStamp - finger.stamp < 400)
        run.act(
          run.prompt ? (e.clientX < innerWidth / 2 ? "left" : "right") : "jump",
        );
      finger = null;
    }
  }
  $("track").onpointerup = (e) => swipe(e, true);
  $("track").onpointermove = (e) => swipe(e, false);
  $("track").onpointercancel = () => {
    finger = null;
  };
  window.addEventListener("resize", () => {
    painter.resize();
    if (run) painter.draw(run, 0);
  });
  /* 音频生命周期：切走页面时暂停全部声音，页面销毁时释放音频，避免多页面叠加播放 */
  function pauseAllAudio() {
    try {
      comicIntro.syncAudio(false, false);
    } catch {}
    score.run(false);
    if (score.ctx && score.ctx.state === "running")
      score.ctx.suspend().catch(() => {});
  }
  function resumeAllAudio() {
    if (document.hidden || !saves.sound) return;
    if (comicIntro.isPlaying()) comicIntro.syncAudio(true, false);
    else if (state === "home") comicIntro.startLobbyBgm();
  }
  function destroyAllAudio() {
    try {
      comicIntro.destroy();
    } catch {}
    try {
      score.destroy();
    } catch {}
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      finger = null;
      pauseAllAudio();
      if (state === "countdown") {
        cancelCountdown();
        state = "paused";
        pausePanel();
      } else pause();
    } else resumeAllAudio();
  });
  document.addEventListener("freeze", pauseAllAudio);
  window.addEventListener("pagehide", (e) => {
    pauseAllAudio();
    if (!e.persisted) destroyAllAudio();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) resumeAllAudio();
  });
  window.addEventListener("beforeunload", destroyAllAudio);
  window.addEventListener("pagehide", bank);
}
/* bootGame 结束：游戏全部状态与监听均收敛在函数作用域内，由 main.ts 按宿主 surface 决定是否启动 */
