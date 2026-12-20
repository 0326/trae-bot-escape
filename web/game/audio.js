export class Score {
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
    if (!this.enabled || this.ctx?.state !== "running") return;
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
    } catch { /* ignore */ }
    try {
      if (this.ctx && this.ctx.state !== "closed") this.ctx.close();
    } catch { /* ignore */ }
    this.ctx = null;
    this.engine = null;
    this.motor = null;
    this.breeze = null;
  }
  // Driving cyberpunk synthwave BGM: punchy drums, resonant saw bass, offbeat stabs, and delayed lead.
  update(r) {
    if (!this.active || !this.enabled || this.ctx?.state !== "running" || r.reason) return;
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

