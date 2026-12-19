import { CHARACTERS } from "../assets.js";
import { MONO, SIGN_FONT, CITY_ADS, SIGN_ADS, STAGE_SKY, STAGE_NEON, lerp, lerpHex, measuredWidth, clamp, tau } from "./constants.js";
import { Ride } from "./ride.js";
import { images, skinSprites, makeRadialTex, makeTowerTex, getSkinConfig, loadSkinSprite, drawCyberWings, drawJetPlumes, drawSpriteFrame, drawTraeBot, drawBugChase, drawBugHead } from "./sprites.js";
import { installSceneVfx } from "./vfx.js";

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
    this.glanceT = 0;
    this.glanceDir = 1;
    this.character = CHARACTERS[0];
    this.resize();
    this.reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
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
    const nearCorner = this.r.corner ? this.r.corner.z - this.m : 9999;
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
    const next = r.corner ? r.corner.z - m : 9999,
      L = Ride.arcLength;
    this.lastEnd = r.previous ? r.previous.z + L - m : -20;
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
        if (r.corner && d < next + L && d > next + 1 && d > -0.5)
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


installSceneVfx(Scene);
