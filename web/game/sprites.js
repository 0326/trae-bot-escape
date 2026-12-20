import { SKIN_REGISTRY } from "../assets.js";
import { inlineArt, clamp, tau } from "./constants.js";

/* ================= TRAE 宝：程序化像素机器人 ================= */
export const SKINS = [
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
export function rrect(g, x, y, w, h, r) {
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
export function box3d(g, x, y, w, h, r, fillTop, fillMain, rimCol, edge) {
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
export function segBlock(g, x1, y1, x2, y2, t, colTop, colBot, rimCol) {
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
export function drawBoot(
  g,
  fx,
  fy,
  bw,
  bh,
  angle,
  colTop,
  colBot,
  glowCol,
  thrust,
) {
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
export function drawTraeBot(g, w, h, phaseOrFrame, mode, skinIdx, surge = 0) {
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
  box3d(g, bx, bodyTop, bodyW, bodyH, h * 0.034, topCol, midCol, K.trim, edge);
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
export function drawBugChase(g, size, t) {
  const pic = images.captain;
  if (!pic?.naturalWidth) return;
  g.save();
  g.scale(size, size);
  light(g, 0, 0.41, 0.8, 0.47, "#ff254b", 0.39);
  for (const side of [-1, 1]) {
    const beat = 0.5 + 0.5 * Math.sin(t * 18 + (side * Math.PI) / 2);
    const x = side * (0.49 + beat * 0.075),
      y = 0.075 + 0.18 * beat;
    g.beginPath();
    g.moveTo(side * 0.26, 0.47 + 0.025 * beat);
    g.lineTo(x, y);
    for (const [color, width] of [
      ["#160b1b", 0.043],
      ["#af284b", 0.016],
      ["#ff7895", 0.005],
    ]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.stroke();
    }
    g.beginPath();
    g.moveTo(x - side * 0.027, y + 0.02);
    g.lineTo(x + side * 0.015, y - 0.012);
    g.lineTo(x + side * 0.12, y + 0.18);
    g.lineTo(x + side * 0.04, y + 0.095);
    g.closePath();
    g.fillStyle = "#161929";
    g.fill();
    g.strokeStyle = "#ef2448";
    g.lineWidth = 0.008;
    g.stroke();
    g.beginPath();
    g.arc(x, y, 0.016, 0, tau);
    g.fillStyle = "#fff1de";
    g.fill();
    g.stroke();
    light(g, x, y, 0.15, 0.13, "#ff325e", 0.74);
  }
  g.drawImage(pic, -0.5, 0, 1, 1);
  light(g, 0, 0.145, 0.22, 0.17, "#ff325e", 0.48);
  light(g, 0, 0.145, 0.28, 0.011, "#ff6748", 0.8);
  g.restore();
}

export const images = {};
export function makeRadialTex(size, stops) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  paintRadial(cv, stops);
  return cv;
}
function paintRadial(cv, stops) {
  const size = cv.width;
  const ct = cv.getContext("2d"),
    r = size / 2;
  const gr = ct.createRadialGradient(r, r, 0, r, r, r);
  for (const [off, col] of stops) gr.addColorStop(off, col);
  ct.fillStyle = gr;
  ct.fillRect(0, 0, size, size);
}
// 阶段渐变可产生大量中间色。固定画布池，换色时复用最早的画布。
const MAX_LIGHT_TEXTURES = 48;
const lights = new Map();
export function light(c, x, y, rx, ry, color, alpha) {
  if (alpha <= 0 || rx <= 0 || ry <= 0) return;
  let tex = lights.get(color);
  if (!tex) {
    if (lights.size >= MAX_LIGHT_TEXTURES) {
      const first = lights.keys().next().value;
      tex = lights.get(first);
      lights.delete(first);
      tex.getContext("2d").clearRect(0, 0, 96, 96);
    } else {
      tex = buffer(96, 96);
    }
    paintRadial(tex, [
      [0, color],
      [0.34, color + "88"],
      [0.74, color + "22"],
      [1, color + "00"],
    ]);
    lights.set(color, tex);
  }
  const prev = c.globalAlpha;
  const mode = c.globalCompositeOperation;
  if (mode !== "lighter") c.globalCompositeOperation = "lighter";
  c.globalAlpha = prev * clamp(alpha);
  c.drawImage(tex, x - rx, y - ry, 2 * rx, 2 * ry);
  c.globalAlpha = prev;
  if (mode !== "lighter") c.globalCompositeOperation = mode;
}

export function initFxTextures() {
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
}
initFxTextures();

export function loadArt(key) {
  if (images[key] && images[key].width) return Promise.resolve(images[key]);
  let picture = new Image();
  images[key] = picture;
  return new Promise((ok, fail) => {
    picture.onload = () => {
      // SVG 在 HUD 和教程里可任意缩放，赛道只绘制一次栅格化后的贴图。
      if (inlineArt[key].endsWith(".svg")) {
        const cv = buffer(picture.naturalWidth, picture.naturalHeight);
        cv.getContext("2d").drawImage(picture, 0, 0);
        images[key] = cv;
      }
      ok(images[key]);
    };
    picture.onerror = () => fail(new Error(key));
    picture.src = inlineArt[key];
  });
}

export const skinSprites = {};
export function getSkinConfig(idx) {
  const n =
    (((idx | 0) % SKIN_REGISTRY.length) + SKIN_REGISTRY.length) %
    SKIN_REGISTRY.length;
  return SKIN_REGISTRY[n] || SKIN_REGISTRY[0];
}
export function retainSkin(skin) {
  const current = getSkinConfig(skin).sprite;
  for (const url of Object.keys(skinSprites)) {
    if (url !== current) delete skinSprites[url];
  }
}
export function loadSkinSprite(skin) {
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
    img.onerror = () => {
      if (skinSprites[url] === img) delete skinSprites[url];
      fail(new Error("skin:" + url));
    };
    img.src = url;
  });
  return img._promise;
}
export function drawCyberWings(g, size, t, glow, lift) {
  const spread = (1.22 + 0.04 * Math.sin(t * 8)) * lift;
  for (const side of [-1, 1]) {
    g.save();
    g.translate(0, -size * 0.47);
    g.scale(side * size, size);
    for (let j = 0; j < 4; j++) {
      const x = spread * (0.92 - j * 0.132),
        y = -0.46 + 0.149 * j;
      const blade = g.createLinearGradient(0, 0, x, y);
      blade.addColorStop(0, "#34baf700");
      blade.addColorStop(0.45, glow + "86");
      blade.addColorStop(1, "#a9fff8");
      g.fillStyle = blade;
      g.beginPath();
      g.moveTo(0.21, 0.04 + j * 0.024);
      g.lineTo(x, y);
      g.lineTo(x * 0.71, y + 0.126);
      g.fill();
      g.beginPath();
      g.moveTo(0.24, j * 0.022);
      g.lineTo(x, y);
      g.strokeStyle = "#c6ffffad";
      g.lineWidth = 0.008;
      g.stroke();
      light(g, x, y, 0.14, 0.06, glow, 0.7);
    }
    g.restore();
  }
}
export function drawJetPlumes(g, w, h, t, thrusters, glow, power) {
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
export function drawSpriteFrame(g, img, cfg, frameIdx, drawW, drawH, anchorY) {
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

export function buffer(w, h) {
  let canv = document.createElement("canvas");
  canv.width = w;
  canv.height = h;
  return canv;
}
export function palette(pic) {
  return pic;
}
