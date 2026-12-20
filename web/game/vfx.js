import { MONO, clamp, tau, lerp } from "./constants.js";
import { getSkinConfig, light } from "./sprites.js";

class SceneVfxMethods {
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
      for (let i = 0; i < 22 * this.quality.density; i++) {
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
    const count = Math.ceil(Math.min(n, kind === "catch" ? 6 : n) * this.quality.density);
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
  // 门环从消失点扩展到画面外，角色和 HUD 始终在光效前方。
  finishGate(seconds) {
    const { c, w, h, horizon } = this;
    const u = clamp(seconds / 1.1);
    const scale = Math.min(h, w);
    c.save();
    c.translate(w * 0.5, horizon + h * 0.12 * u);
    c.lineCap = "butt";
    c.globalCompositeOperation = "lighter";
    light(c, 0, 0, w * 0.58, h * 0.4, "#ffc451", 0.25 + 0.17 * (1 - u));
    light(c, 0, 0, w * 0.39, h * 0.036, "#fff7c9", 0.78);
    for (let i = 0; i < 3; i++) {
      const k = clamp(u * 1.4 - i * 0.17);
      if (k <= 0 || k >= 1) continue;
      const radius = scale * (0.08 + 1.18 * k * k);
      c.globalAlpha = 0.76 * clamp(3 * k) * clamp(3 - 3 * k);
      c.strokeStyle = i === 1 ? "#8dfff1" : "#ffde83";
      c.lineWidth = Math.max(1.5, radius * 0.009);
      c.beginPath();
      c.arc(0, 0, radius, 0, tau);
      c.stroke();
      c.setLineDash([radius * 0.046, radius * 0.058]);
      c.lineWidth = radius * 0.019;
      c.beginPath();
      c.arc(0, 0, radius * 1.06, 0, tau);
      c.stroke();
      c.setLineDash([]);
    }
    c.restore();
  }
  /* 飘字置于角色侧方，正前方保留给障碍物。 */
  float(text, col, scale = 1) {
    if (!this.r) return;
    const lift = this.riderSize || this.unit * 2.8;
    const dir = this.rx > this.w * 0.56 ? -1 : 1;
    const offset = Math.min(lift * 0.9, this.w * 0.31);
    const baseY = this.ry - lift * 0.48;
    const x = clamp(this.rx + dir * offset, this.w * 0.2, this.w * 0.8);
    for (const f of this.floats) {
      if (Math.abs(f.x - x) < lift && f.life < 0.65)
        f.y -= Math.max(24, lift * 0.16);
    }
    this.floats.push({
      text,
      col,
      scale,
      x,
      dir,
      y: baseY,
      life: 0,
      duration: 0.78,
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
      for (let j = 0; j < (r.alt > 0.1 ? 55 : 28) * this.quality.density; j++) {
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
    this.bits = this.reduce ? [] : this.bits.filter((b) => b.life < b.duration);
    if (this.floats.length) {
      const base = clamp(this.unit * 0.28, Math.min(this.w * 0.041, 18), 30);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      c.miterLimit = 2;
      for (const f of this.floats) {
        f.life += dt;
        const u = clamp(f.life / f.duration),
          al = clamp((1 - u) * 2.5);
        /* 前 0.12s 轻微放大回弹，强化“砸出来”的冲击感 */
        const pop = this.reduce ? 1 : 1 + Math.max(0, 0.12 - f.life) * 1.6;
        const size = base * (f.scale || 1) * pop;
        c.font = "900 italic " + size.toFixed(1) + "px " + MONO;
        c.globalAlpha = al;
        const y = f.y - (this.reduce ? 0 : u * this.unit * 0.62);
        c.lineWidth = Math.max(2, size * 0.21);
        c.strokeStyle = "#041021ed";
        const offset = Math.min(this.riderSize * 0.77, w * 0.305);
        const x = clamp(
          f.dir > 0
            ? Math.max(f.x, this.rx + offset)
            : Math.min(f.x, this.rx - offset),
          w * 0.2,
          w * 0.8,
        );
        c.strokeText(f.text, x, y, w * 0.39);
        c.fillStyle = f.col;
        c.fillText(f.text, x, y, w * 0.39);
      }
      c.shadowBlur = 0;
      c.globalAlpha = 1;
      c.textAlign = "start";
      c.textBaseline = "alphabetic";
      this.floats = this.floats.filter((f) => f.life < f.duration);
    }
    /* 赛博霓虹斜落雨丝（与湿滑路面倒影呼应，随速度与压弯倾斜） */
    if (!this.reduce && !r.overtime && this.rain.length) {
      const slant = -this.bank * 0.45 - 0.14;
      const spdScale = 1 + clamp((r.speed - 16) / 22) * 1.15;
      const rCols = [
        this.glow || "#2ef5d0",
        this.accent || "#00a8ff",
        "#d9fbff",
      ];
      c.save();
      c.globalCompositeOperation = "lighter";
      c.lineWidth = 1.15;
      for (let i = 0; i < this.rain.length * this.quality.density; i++) {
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
        c.globalAlpha =
          (0.08 + 0.08 * drop.spd) *
          (Math.abs(drop.x - w * 0.5) < w * 0.23 ? 0.26 : 1);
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
    if (!this.reduce && r.bump > 0.29) {
      c.fillStyle = "rgba(255,42,109," + (r.bump - 0.29) * 1.35 + ")";
      c.fillRect(0, 0, w, h);
    }
  }
}

export function installSceneVfx(SceneClass) {
  for (const key of Object.getOwnPropertyNames(SceneVfxMethods.prototype)) {
    if (key === "constructor") continue;
    SceneClass.prototype[key] = SceneVfxMethods.prototype[key];
  }
}
