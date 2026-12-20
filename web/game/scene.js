import { fullQuality } from "./quality.js";
import { CHARACTERS } from "../assets.js";
import { lerp, clamp, tau } from "./constants.js";
import { drawCity, roadSign, wetRoad } from "./city.js";
import { Ride } from "./ride.js";
import {
  images,
  skinSprites,
  makeRadialTex,
  buffer,
  light,
  getSkinConfig,
  loadSkinSprite,
  drawCyberWings,
  drawJetPlumes,
  drawSpriteFrame,
  drawTraeBot,
  drawBugChase,
} from "./sprites.js";
import { installSceneVfx } from "./vfx.js";

function path(c, points, fill, stroke, width) {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

export class Scene {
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
    this.rims = new Map();
    this.glanceT = 0;
    this.glanceDir = 1;
    this.character = CHARACTERS[0];
    this.quality = fullQuality;
    this.reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.resize();
  }
  resize() {
    const w = (this.w = window.innerWidth),
      h = (this.h = window.innerHeight);
    const ratio = Math.min(
      2,
      window.devicePixelRatio || 1,
      Math.sqrt(2650000 / (w * h)),
    ) * this.quality.scale;
    this.cv.width = Math.round(w * ratio);
    this.cv.height = Math.round(h * ratio);
    this.c.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.c.imageSmoothingEnabled = true;
    this.c.lineJoin = "round";
    this.c.lineCap = "round";
    this.asphalt = this.c.createLinearGradient(0, h * 0.31, 0, h);
    this.asphalt.addColorStop(0, "#346c80");
    this.asphalt.addColorStop(0.19, "#102d44");
    this.asphalt.addColorStop(0.48, "#0c1c32");
    this.asphalt.addColorStop(1, "#040b19");
    this.nightDeck = this.c.createLinearGradient(0, h * 0.31, 0, h);
    this.nightDeck.addColorStop(0, "#833665");
    this.nightDeck.addColorStop(0.35, "#311744");
    this.nightDeck.addColorStop(1, "#100922");
    this.mist = this.c.createLinearGradient(0, h * 0.3, 0, h * 0.43);
    this.mist.addColorStop(0, "#8fcce3");
    this.mist.addColorStop(0.35, "#78b8d9ce");
    this.mist.addColorStop(0.64, "#5da1b745");
    this.mist.addColorStop(1, "#529fd500");
    this.radarR = Math.hypot(w, h) * 0.53;
    this.vignette ??= makeRadialTex(256, [
      [0, "rgba(255,46,99,0)"],
      [0.54, "rgba(255,46,99,0)"],
      [1, "rgba(255,46,99,1)"],
    ]);
    /* 赛博霓虹雨滴定长对象池 */
    this.rain.length = 0;
    for (let i = 0; i < clamp(Math.round((w * h) / 11200), 34, 124); i++) {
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
    for (const k of ["shadow", "aura"]) this[k] = images[k];
    this.rims.clear();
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
    let surface = (this.hump - Math.sin((this.m + d) * 0.056)) * 0.012 * this.h;
    return {
      x: this.w * 0.5 + (lateral / 3.36 - this.follow) * s,
      y: this.horizon + (this.deckY - this.horizon + surface) * k,
      s,
      k,
      v: this.unit * k,
    };
  }
  // 同一比例在远、近两条截面上均从左向右插值，弯道上也保持同向。
  stripe(a, b, p, q, lo, hi, color) {
    this.quad(
      color,
      lerp(a.x, b.x, lo),
      lerp(a.y, b.y, lo),
      lerp(a.x, b.x, hi),
      lerp(a.y, b.y, hi),
      lerp(p.x, q.x, hi),
      lerp(p.y, q.y, hi),
      lerp(p.x, q.x, lo),
      lerp(p.y, q.y, lo),
    );
  }
  strip(a, b, c, d, color) {
    this.poly(color, a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
  }
  deck() {
    const { c, w, h, r } = this;
    const mask = new Path2D();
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
    let turnAt = r.corner ? r.corner.z - this.m : 9999;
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
      mask.moveTo(a.x, a.y);
      mask.lineTo(b.x, b.y);
      mask.lineTo(q.x, q.y);
      mask.lineTo(p.x, p.y);
      mask.closePath();
      this.quad(r.overtime ? this.nightDeck : this.asphalt, a.x, a.y, b.x, b.y, q.x, q.y, p.x, p.y);
      const segment = n & 3;
      this.line(
        p.x,
        p.y,
        q.x,
        q.y,
        r.overtime ? (segment === 0 ? "#ff9c7980" : "#df77ff33")
          : segment === 0 ? "#030918cf" : "#12253c60",
        segment === 0 ? Math.max(0.7, p.v * 0.018) : 0.65,
      );
      if (!segment && d < 35)
        this.line(p.x, p.y + 1, q.x, q.y + 1, "#aecff331", 0.9);
      for (const side of [-1, 1]) {
        const edge = side < 0 ? 0 : 1,
          lane = 0.5 + side * 0.153;
        const neon = side < 0 ? this.glow : this.accent;
        this.stripe(a, b, p, q, edge, edge - side * 0.17, neon + "0e");
        this.stripe(a, b, p, q, edge, edge - side * 0.048, "#04111e");
        if (segment !== 0 || span > 1) {
          this.stripe(
            a,
            b,
            p,
            q,
            edge - side * 0.024,
            edge - side * 0.036,
            neon,
          );
          if (d < 42)
            this.stripe(
              a,
              b,
              p,
              q,
              edge - side * 0.031,
              edge - side * 0.034,
              "#deffff",
            );
        }
        if (d < 32) {
          this.stripe(
            a,
            b,
            p,
            q,
            edge - side * 0.085,
            edge - side * 0.088,
            "#9bdde63f",
          );
          this.stripe(a, b, p, q, lane - 0.012, lane - 0.009, "#061528c7");
          this.stripe(a, b, p, q, lane + 0.009, lane + 0.012, "#061528c7");
          if (!segment) {
            const x = side < 0 ? p.x : q.x,
              y = side < 0 ? p.y : q.y;
            light(c, x, y, p.v * 0.84, p.v * 1.04, "#0ddaff", 0.26);
          }
        }
        if (segment < 2 || span > 2) {
          this.stripe(
            a,
            b,
            p,
            q,
            lane - 0.004,
            lane + 0.004,
            span > 2 ? "#97cfe367" : "#a2e6f5be",
          );
        }
      }
      a = p;
      b = q;
    }
    wetRoad(this, mask);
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
    if (!this.reduce && this.r.turnFall?.elapsed >= Ride.impactTime && Math.abs(d - this.r.turnFall.railDistance) < 2.48) return;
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
    if (light && !this.reduce && Math.sin(this.t * 17 + d * 1.2) > 0)
      this.pic(this.aura, p.x, p.y - 1.5 * v, v * 1.65);
  }
  rail(n, d) {
    if (d < -7 || d > this.far) return;
    // 不让栏杆悬在断桥上方。
    for (const gap of this.gapIdx) {
      const start = gap * 1.24 - this.m;
      if (d < start + 2.45 && d + 4.96 > start - 2.45) return;
    }
    const g = this.c;
    for (let side of [-1, 1]) {
      if (!this.reduce && this.r.turnFall?.railSide === side &&
          this.r.turnFall.elapsed >= Ride.impactTime && d <= this.r.turnFall.railDistance && d + 4.96 > this.r.turnFall.railDistance) continue;
      const a = this.point(d, side * Ride.railLane),
        b = this.point(d + 4.96, side * Ride.railLane);
      if (
        Math.max(a.x, b.x) < -a.v ||
        Math.min(a.x, b.x) > this.w + a.v ||
        Math.min(a.y, b.y) > this.h + a.v
      )
        continue;
      if (n >= 4 && (n - 4) % 6 === 0 && !this.r.prompt && !this.r.victory && !this.reduce)
        roadSign(this, a, side, (n - 4) / 6);
      const v = a.v;
      const strip = (top, low, color) =>
        this.quad(
          color,
          a.x,
          a.y - v * top,
          b.x,
          b.y - b.v * top,
          b.x,
          b.y - b.v * low,
          a.x,
          a.y - v * low,
        );
      strip(0.91, 0.72, "#020d20");
      strip(0.92, 0.9, "#6792a9");
      strip(0.78, 0.753, side < 0 ? this.glow : this.accent);
      strip(0.52, 0.488, "#030b1c");
      strip(0.32, 0.29, "#153257");
      strip(0.06, -0.11, "#031325");
      g.save();
      g.translate(a.x, a.y);
      g.scale(-side * v, v);
      path(
        g,
        [
          -0.14, 0, -0.13, -0.98, 0.03, -0.98, 0.16, -0.86, 0.16, -0.32, 0.27,
          -0.16, 0.27, 0.03,
        ],
        "#0b263c",
        "#3e6682",
        0.012,
      );
      path(
        g,
        [-0.14, 0, -0.13, -0.98, -0.01, -0.98, 0.025, -0.18, 0.15, 0.02],
        "#031225",
      );
      g.fillStyle = "#56edfa";
      g.fillRect(0.072, -0.77, 0.032, 0.38);
      g.fillStyle = "#bbffff";
      g.fillRect(0.065, -0.8, 0.042, 0.055);
      if (n % 2 === 1) {
        g.fillStyle = "#ceffff";
        g.fillRect(-0.1, -0.988, 0.145, 0.033);
        light(g, 0.03, -0.92, 0.9, 0.6, "#29e0ff", 0.66);
      }
      g.restore();
    }
  }
  gate(x, y, half, v, all) {
    const g = this.c;
    g.save();
    g.translate(x, y);
    g.scale(v, v);
    const hw = half / v;
    for (let s of [-1, 1]) {
      g.save();
      g.scale(s, 1);
      g.translate(hw, 0);
      path(
        g,
        [
          -0.13, 0, -0.15, -1.58, -0.28, -1.72, -0.28, -2.27, 0.17, -2.27, 0.27,
          -2.15, 0.27, -0.19, 0.15, 0,
        ],
        "#121524",
        "#6d3850",
        0.033,
      );
      g.fillStyle = "#f02b54";
      g.fillRect(-0.1, -1.56, 0.042, 1.31);
      g.fillRect(-0.2, -2.24, 0.31, 0.035);
      g.fillStyle = "#ffc6bf";
      g.fillRect(-0.089, -1.5, 0.013, 0.7);
      light(g, 0, -0.9, 0.28, 1.32, "#da234f", 0.4);
      g.restore();
    }
    light(g, 0, -1.9, hw * 1.42, 0.98, "#ff2450", 0.46);
    const yy = -1.89;
    g.fillStyle = "#400b22";
    g.fillRect(-hw, yy - 0.252, 2 * hw, 0.504);
    g.fillStyle = "#ff325e";
    g.fillRect(-hw, yy - 0.247, 2 * hw, 0.06);
    g.fillRect(-hw, yy + 0.19, 2 * hw, 0.08);
    g.fillStyle = "#ffdfda";
    g.fillRect(-hw, yy + 0.216, 2 * hw, 0.033);
    for (let i = -hw; i < hw - 0.35; i += 0.49) {
      path(
        g,
        [
          i,
          yy + 0.14,
          i + 0.21,
          yy + 0.14,
          i + 0.37,
          yy - 0.14,
          i + 0.16,
          yy - 0.14,
        ],
        "#ea234a",
      );
    }
    for (let i of all ? [-1, 0, 1] : [0]) {
      g.save();
      g.translate(i * hw * 0.658, yy);
      path(
        g,
        [-0.49, -0.325, 0.49, -0.325, 0.49, 0.14, 0, 0.43, -0.49, 0.14],
        "#310d25",
        "#ff4161",
        0.038,
      );
      for (let j of [-0.16, 0.047]) {
        path(
          g,
          [
            -0.25,
            j,
            -0.25,
            j - 0.117,
            0,
            j + 0.035,
            0.25,
            j - 0.117,
            0.25,
            j,
            0,
            j + 0.17,
          ],
          "#edfeff",
        );
      }
      g.restore();
    }
    g.restore();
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
      const size = v * 0.87;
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
        c.globalAlpha = pullF * 0.35;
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
      light(c, x, y, v * 0.92, v * 0.83, "#ffac29", 0.51);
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
      light(c, x, y - v * 0.81, v * 1.27, v * 1.76, "#ff325e", 0.24);
      this.pic(images.box, x, y, 1.78 * v, 1.34 * v, 0.5, 1);
      if (k === "stack")
        this.pic(images.box, x, y - 1.34 * v, 1.78 * v, 1.34 * v, 0.5, 1);
    } else if (k === "crab") {
      const bob = 0.035 * v * Math.sin(t * 12 + o.z);
      light(c, x, y - v * 0.64, v * 1.28, v * 1.36, "#ff452e", 0.29);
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
  // 每个动作帧只制作一次外轮廓，避免在主画布上逐帧模糊整张角色图。
  rim(sprite, cfg, frame, size, anchor, color) {
    const resolution = 192;
    let cv = this.rims.get(frame);
    if (!cv) {
      cv = buffer(resolution, resolution);
      const ctx = cv.getContext("2d");
      ctx.translate(resolution / 2, resolution * anchor);
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
      ctx.shadowOffsetX = -1.5;
      ctx.shadowOffsetY = -1;
      drawSpriteFrame(ctx, sprite, cfg, frame, resolution, resolution, anchor);
      ctx.shadowColor = "transparent";
      ctx.globalCompositeOperation = "destination-out";
      drawSpriteFrame(ctx, sprite, cfg, frame, resolution, resolution, anchor);
      this.rims.set(frame, cv);
    }
    this.pic(cv, 0, 0, size, size, 0.5, anchor);
  }
  wake(motion, glow, sc) {
    const { c, r, t, rx: x, ry: y, unit: v } = this;
    const heat = clamp(r.streak / 20);
    const energy = clamp(
      heat * 0.58 + r.alt * 0.68 + clamp(r.surge) * 0.37 + r.fold * 0.25,
    );
    light(
      c,
      x,
      y - v * (1.15 - 0.48 * r.fold),
      v * 1.96,
      v * 1.99,
      glow,
      0.14 + energy * 0.21,
    );
    if (this.reduce || motion === "aircraft" || r.reason) return;
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const side of [-1, 1]) {
      const xx =
        x + side * (motion === "tank" ? sc * 0.25 : v * (0.28 + r.alt * 0.22));
      const yy = y - v * (0.095 + r.alt * 0.29);
      const len = v * (0.48 + energy * 1.1 + r.fold * 0.83 + r.alt * 0.82);
      const end =
        xx +
        side * v * (0.08 + 0.31 * energy) +
        (xx - this.w / 2) * 0.23 -
        r.lean * v * 1.36;
      const beam = c.createLinearGradient(xx, yy, end, yy + len);
      beam.addColorStop(0, "#d3ffff");
      beam.addColorStop(0.22, glow + "cc");
      beam.addColorStop(0.68, "#0fe8ff55");
      beam.addColorStop(1, "#0bd7ff00");
      c.globalAlpha = (0.55 + 0.32 * energy) * (1 - clamp(r.jump) * 0.78);
      this.quad(
        beam,
        xx - v * 0.052,
        yy,
        xx + v * 0.084,
        yy,
        end + v * 0.24,
        yy + len,
        end - v * 0.15,
        yy + len,
      );
      this.line(
        xx,
        yy,
        end,
        yy + len,
        beam,
        Math.max(1, v * (0.02 + 0.011 * energy)),
      );
      light(c, xx, yy, v * 0.44, v * 0.45, glow, 0.55 + 0.44 * r.fold);
      for (let j = 0; j < 4 + energy * 7; j++) {
        const f = (t * 2.7 + j * 0.618) % 1;
        const dx = xx + (end - xx) * f + side * f * v * (0.15 + (j % 4) * 0.29);
        const dy =
          yy +
          len * f * (0.25 + (j % 3) * 0.26) -
          Math.sin(f * Math.PI) * v * (j % 5) * 0.11;
        this.line(
          dx,
          dy,
          dx + side * v * 0.04,
          dy + v * 0.046,
          j % 3 ? glow : "#edfeff",
          Math.max(0.4, v * 0.022 * (1 - f)),
        );
      }
    }
    c.restore();
  }
  // 保持入弯时的车道，向消失点推进。越过护栏后继续前飞并受重力下落。
  fallingRider() {
    const { c, w, h, r, riderSize: size } = this;
    const { depth, railDistance, railSide, elapsed } = r.turnFall;
    const edge = this.point(railDistance, railSide * Ride.railLane);
    const x = edge.x, y = edge.y - edge.v * 0.85;
    const t = clamp((elapsed - Ride.impactTime) / (Ride.fallTime - Ride.impactTime));
    const approach = clamp(elapsed / Ride.impactTime);
    const scale = this.eye / (this.eye + depth * approach + 27 * t);
    const ox = this.rx, oy = this.ry - size * 0.44;
    const cx = w / 2 + (ox - w / 2) * scale;
    const impactScale = this.eye / (this.eye + depth);
    const cy = t === 0
      ? lerp(oy, y, (1 - scale) / (1 - impactScale))
      : this.horizon + ((y - this.horizon) / impactScale + h * (2.6 * t * t - 1.38 * t)) * scale;
    c.save();
    c.translate(cx, cy);
    c.rotate(0.32 * Math.sin(t * Math.PI * 2));
    c.scale(scale, scale);
    c.translate(-ox, -oy);
    this.rider();
    c.restore();
    if (elapsed < Ride.impactTime) return;
    c.save();
    c.globalCompositeOperation = "lighter";
    const flash = clamp(1 - t * 5);
    light(c, x, y, size * 1.3, size * 0.9, "#ff6628", flash);
    light(c, x, y, size, size * 0.08, "#fff7b6", flash);
    // 碎片按撞击后的时间求位置，画质变化不会改变轨迹。
    const spread = size * Math.min(1, t * 3.6);
    c.globalAlpha = clamp(1 - t * 1.6);
    for (let i = 0; i < 36 * this.quality.density; i++) {
      const a = i * 2.4;
      const dx = Math.cos(a) * (0.45 + (i % 7) / 7);
      const dy = Math.sin(a) * 0.86 - 0.47;
      const px = x + dx * spread;
      const py = y + dy * spread + t * t * size * 3.4;
      this.line(px, py, px + dx * size * 0.14, py + dy * size * 0.14,
        ["#ff733e", "#fff6b0", "#fff", "#ff356e"][i % 4], Math.max(1, size * 0.014));
    }
    c.restore();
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
    const glow = char.glow || cfg.glow || "#38f9d7";

    /* 地面接触影 + 赛博底盘反光 */
    const shadowScale =
      motion === "aircraft" ? 0.68 : motion === "tank" ? 1.06 : 0.78;
    if (!r.turnFall) this.pic(
      this.shadow,
      x + 0.015 * sc,
      y,
      sc * (shadowScale - 0.22 * a),
      sc * (0.18 - 0.055 * a),
    );
    light(
      c,
      x,
      y + v * 0.16,
      v * 0.67,
      v * 1.25,
      glow,
      (0.22 + r.fold * 0.2) * clamp(1 - a),
    );
    if (!r.turnFall) this.wake(motion, glow, sc);
    if (char.id === "claude" && !this.reduce) {
      c.save();
      c.globalCompositeOperation = "lighter";
      c.translate(x, ry - sc * 0.44);
      c.rotate(t * 1.4);
      c.globalAlpha = 0.28 + 0.1 * Math.sin(t * 5);
      c.strokeStyle = "#ffb703";
      c.lineWidth = Math.max(1.4, sc * 0.014);
      c.setLineDash([sc * 0.14, sc * 0.09]);
      c.beginPath();
      c.arc(0, 0, sc * (0.46 + 0.04 * Math.sin(t * 7)), 0, tau);
      c.stroke();
      c.restore();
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
      bobY = r.fold * sc * 0.055 + (flying ? Math.sin(t * 6.5) * sc * 0.02 : 0);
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
    if (!this.reduce && r.guard && r.alt < 0.08 && !r.reason)
      c.globalAlpha = 0.86 + 0.14 * Math.cos(24 * t);
    c.rotate(tilt);
    c.scale(sx, sy);

    /* 超频全息能量翼（Additive 辉光，所有角色超频滑翔时在背后绽放） */
    if (flying) {
      c.save();
      c.globalCompositeOperation = "lighter";
      c.globalAlpha *= clamp(r.alt * 1.2);
      c.scale(Math.min(1, (this.w * 0.28) / drawW), 1);
      drawCyberWings(c, drawW, this.reduce ? 0 : t, glow, r.alt);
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
      if (!this.reduce) this.rim(sprite, cfg, frameIdx, sc, anchorY, glow);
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
        c.drawImage(this.flashCv, -drawW * 0.5, -drawH * anchorY, drawW, drawH);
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
  pursuit() {
    const { r, c, w, h } = this;
    const intro = clamp((2.08 - r.clock) / 1.34);
    const threat = clamp((r.danger - 0.28) / 0.68);
    const intensity = Math.max(intro, threat, r.caught);
    if (intensity <= 0.008) return;
    const t = this.reduce ? 0 : r.clock;
    const v = Math.min(h * (0.3 + 0.12 * intensity), w * 0.56);
    const trackX = clamp(
      this.rx + (r.chaserX - r.x) * this.lane * 0.8 - v * (0.15 + 0.14 * intro),
      0.11 * w,
      0.89 * w,
    );
    // 竖屏时把追兵收向画面中下部，给左右角的距离和速度留出空间。
    const portrait = clamp((1.1 - w / h) * 2);
    const x = lerp(
      trackX,
      w * 0.54 + (trackX - w * 0.5) * 0.34,
      portrait * (1 - r.caught),
    );
    const room = Math.max(0, h - this.deckY - 0.73 * v);
    const y =
      h +
      v * (0.18 - 0.83 * intensity - 0.33 * r.caught - 0.08 * intro) -
      portrait * intensity * Math.min(room, 0.26 * v);
    c.save();
    c.translate(x, y + v * 0.012 * Math.sin(t * 18));
    c.rotate(
      0.086 * (r.x - r.chaserX) + this.bank * 0.18 + 0.023 * Math.sin(t * 5),
    );
    drawBugChase(c, v, t);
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
    const next = r.corner ? r.corner.z - m : 9999,
      L = Ride.arcLength;
    this.far = Math.min(114, next + L + 81);
    this.clearTo = Math.min(
      103,
      next + (r.corner?.started ? L + 101 * Math.pow(clamp(-next / L), 2) : 0),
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
    drawCity(this);
    const falling = r.turnFall && !this.reduce;
    // 越过最高点后由桥面和外侧护栏遮挡，避免落回路面的错觉。
    const behindDeck = falling && r.turnFall.elapsed > Ride.impactTime + 0.45;
    if (behindDeck) this.fallingRider();
    this.deck();
    if (r.victory && !this.reduce) this.finishGate(r.finishTime ?? 0);
    let n = Math.floor(m / 4.96) + 23;
    let i = r.items.length - 1,
      drawn = !!falling;
    while (n * 4.96 > m - 10) {
      let d = n * 4.96 - m;
      while (i >= 0 && r.items[i].z >= m + d) {
        let o = r.items[i--],
          z = o.z - m;
        if (z > this.clearTo || z < -0.48) continue;
        c.globalAlpha = clamp((94 - z) / 66);
        if (
          o.kind === "stack" ||
          o.kind === "gate" ||
          o.kind === "box" ||
          o.kind === "arch"
        )
          c.globalAlpha *= 1 - 0.62 * alt;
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
        if (r.corner && d < next + L && d > next + 1 && d > -0.5)
          this.turnSign(r.corner, d);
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
      if (arch) {
        // 已越过的横杆迅速淡出，保留滑铲动作和下一排障碍的视野。
        if (z <= -3.35) continue;
        c.globalAlpha = 0.82 * clamp((z + 3.35) / 2.87);
      }
      this.object(o, z, this.point(z, o.lane));
      c.globalAlpha = 1;
    }
    if (falling && !behindDeck) this.fallingRider();
    this.effects(dt);
    if (!r.victory && !r.turnFall) this.pursuit();
    c.restore();
    if (!r.victory && (r.danger > 0.09 || r.reason)) {
      const intensity =
        Math.max(r.danger, r.caught) *
        (this.reduce ? 0.42 : 0.53 + 0.12 * Math.sin(this.t * 10));
      const R = this.radarR;
      c.globalAlpha = intensity;
      c.drawImage(this.vignette, w * 0.5 - R, h * 0.48 - R, R * 2, R * 2);
      c.globalAlpha = 1;
    }
  }
}

installSceneVfx(Scene);
