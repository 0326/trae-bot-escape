import {
  CITY_ADS,
  SIGN_ADS,
  SIGN_FONT,
  STAGE_NEON,
  clamp,
  lerpHex,
} from "./constants.js";
import { images, light, buffer } from "./sprites.js";

// 城市纹理使用独立的确定性坐标，不消耗跑道随机数。
const seed = (i) => {
  const a = Math.sin(i * 12.9898 + 36.618) * 43758.5453;
  return a - Math.floor(a);
};

function texture(w, h, draw) {
  const cv = buffer(w, h);
  draw(cv.getContext("2d"));
  return cv;
}
function gradient(g, x, y, u, v, stops) {
  const fill = g.createLinearGradient(x, y, u, v);
  for (const [s, color] of stops) fill.addColorStop(s, color);
  return fill;
}

// 远处建筑、立交和窗灯只合成一次。首页美术未能加载时仍有完整的城市轮廓。
function skyline(city) {
  return texture(1560, 880, (g) => {
    g.fillStyle = gradient(g, 0, 0, 0, 880, [
      [0, "#020713"],
      [0.34, "#135067"],
      [0.6, "#082031"],
      [1, "#020715"],
    ]);
    g.fillRect(0, 0, 1560, 880);
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 70; i++) {
        const x = seed(31 * i + j) * 1560,
          y = 90 + 110 * j + seed(i + 12 * j) * 220,
          h = 510 + seed(i) * 320,
          w = 15 + j * 12 + seed(9 * i + 13) * 70;
        g.fillStyle = ["#0e3448", "#0a2033", "#020f20"][j];
        g.fillRect(x, y, w, h);
        g.fillRect(x + 4, y - 12, w * 0.7, 14);
        for (let k = 0; k < 25; k++) {
          g.fillStyle = seed(k * i + 5) > 0.85 ? "#e6b5a883" : "#5bdade42";
          if (seed(i * 109 + k) > 0.2)
            g.fillRect(
              x + 4 + seed(i) * w * 0.13,
              y + 8 + k * 13,
              w * seed(i * 121 + k) * 0.7,
              1.8,
            );
        }
      }
    }
    if (city?.naturalWidth)
      for (const s of [-1, 1]) {
        g.save();
        g.translate(780, 0);
        g.scale(-s, 1);
        const layer = texture(780, 820, (z) => {
          z.drawImage(
            city,
            s === 1 ? 580 : 489,
            0,
            s === 1 ? 680 : 742,
            439,
            0,
            0,
            780,
            571,
          );
          z.globalCompositeOperation = "destination-in";
          z.fillStyle = gradient(z, 0, 0, 780, 0, [
            [0, "#ffffff"],
            [0.54, "#ffffff"],
            [0.94, "#ffffff33"],
            [1, "#ffffff00"],
          ]);
          z.fillRect(0, 0, 780, 600);
          z.fillStyle = gradient(z, 0, 0, 0, 571, [
            [0, "#ffffff"],
            [0.47, "#ffffff"],
            [1, "#ffffff00"],
          ]);
          z.fillRect(0, 0, 780, 600);
        });
        g.drawImage(layer, 0, 0);
        g.restore();
      }
    g.fillStyle = gradient(g, 0, 0, 0, 880, [
      [0, "#010718cf"],
      [0.28, "#05162b44"],
      [0.55, "#03112766"],
      [0.9, "#020412ed"],
    ]);
    g.fillRect(0, 0, 1560, 880);
    light(g, 770, 316, 470, 165, "#68eafe", 0.39);
    light(g, 977, 322, 390, 134, "#7987ff", 0.21);
    light(g, 230, 366, 152, 225, "#305fc6", 0.2);
    light(g, 1357, 401, 186, 282, "#67309f", 0.28);
    for (const s of [-1, 1]) {
      g.save();
      g.translate(780, 306);
      g.scale(s, 1);
      for (let k = 1; k <= 2; k++) {
        const y = 110 + k * 106 + 42 * s;
        g.beginPath();
        g.moveTo(147, 70 + k * 20);
        g.quadraticCurveTo(410, 101 + k * 31, 840, y);
        g.strokeStyle = "#05182783";
        g.lineWidth = 12;
        g.stroke();
        g.strokeStyle = "#38cbde68";
        g.lineWidth = 1;
        g.stroke();
      }
      for (let k = 1; k <= 8; k++) {
        const x = 176 + Math.pow(k, 2) * 8.7,
          ww = 31 + k * 10,
          ht = 390 + k * 15;
        const y = 25 + k * 16 + seed(k + 18 * s) * 115;
        g.fillStyle = gradient(g, x, y, x + ww, y, [
          [0, "#11223b"],
          [0.23, "#0c1729"],
          [0.99, "#030e1c"],
        ]);
        g.fillRect(x, y, ww, ht);
        g.fillRect(x + 8, y - 8, ww * 0.61, 16);
        for (let m = 0; m < 30; m++) {
          for (let i = 0; i < 6; i++) {
            const b = seed(6 * m + i + 25 * k * s);
            g.fillStyle =
              b > 0.96 ? "#e4878899" : b > 0.65 ? "#55a8d877" : "#334b6f42";
            g.fillRect(
              x + ww * (0.1 + 0.14 * i),
              y + 8 + m * 12,
              ww * 0.08,
              1.9,
            );
          }
        }
      }
      light(g, 465, 127, 258, 136, "#2e77be", 0.19);
      g.restore();
    }
    for (let i = 0; i < 1150; i++) {
      const x = seed(i + 1) * 1560,
        y = seed(i * 3.5) * 880;
      const s = seed(i * 11.23);
      if (y < 336 && s < 0.8) continue;
      g.fillStyle = i % 21 ? "#78edff54" : "#ff71746b";
      g.fillRect(x, y, s * 2.8, s * 2.8);
    }
  });
}
function wetFilm() {
  return texture(1500, 900, (g) => {
    for (let i = 0; i < 32000; i++) {
      const x = seed(i * 1.3) * 1500,
        y = seed(i * 1.93) * 900;
      const a = seed(i * 10.267);
      g.globalAlpha = 0.12 + a * 0.32;
      g.fillStyle = i % 5 ? "#081126" : "#a3c6e1";
      g.fillRect(x, y, 0.8 + seed(i + 706) * 14, seed(i * 7.1) * 1.9);
    }
  });
}

function tower() {
  return texture(144, 620, (g) => {
    g.fillStyle = "#030c19";
    g.beginPath();
    g.moveTo(0, 42);
    g.lineTo(144, 0);
    g.lineTo(144, 620);
    g.lineTo(0, 620);
    g.fill();
    g.fillStyle = "#3aabc682";
    g.fillRect(0, 42, 2, 580);
    for (let j = 0; j < 26; j++) {
      g.fillStyle = j % 7 === 0 ? "#7387d7" : "#1c587e";
      if (j % 6) g.fillRect(12, 55 + j * 21, 54 + 18 * seed(j), 3);
    }
  });
}


const NIGHT_SIGNS = ["末班车已过", "就改一行", "全员在线", "明早上线", "咖啡续杯", "工位常亮"];
// 牌面从护栏立柱向赛道外侧悬挂。
export function roadSign(scene, anchor, side, slot) {
  const { c, w, h } = scene;
  const index = slot * 2 + (side > 0 ? 1 : 0);
  const tint = side < 0 ? scene.glow : scene.accent;
  const ad = CITY_ADS[slot % CITY_ADS.length];
  const columns = scene.r.overtime ? [NIGHT_SIGNS[index % NIGHT_SIGNS.length]] :
    index % 2
      ? SIGN_ADS[slot % SIGN_ADS.length]
      : [ad[Math.floor(slot / CITY_ADS.length) % ad.length]];
  if (!columns.length) return;
  const longest = Math.max(...columns.map((s) => s.length));
  const width = columns.length * 32 + 16;
  const height = longest * 31 + 26;
  const scale = Math.min(anchor.v / 49, h * 0.39 / (height + 28));
  const post = -side * (width / 2 + 13);
  const x = anchor.x - post * scale;
  const top = anchor.y - anchor.v * 1.1 - height * scale;
  c.save();
  c.globalAlpha *= clamp((side * (anchor.x - w / 2) / w - 0.08) * 12)
    * clamp((top / h - 0.04) * 14);
  c.translate(x, top);
  c.scale(scale, scale);
  c.fillStyle = "#061527";
  c.fillRect(post - 5, -23, 10, height + 24 + anchor.v * 0.3 / scale);
  c.fillRect(-width / 2 - 17, -22, width + 34, 9);
  c.fillStyle = tint;
  c.fillRect(-width / 2 - 17, -22, width + 34, 3);
  for (const dir of [-1, 1])
    c.fillRect(dir * width * 0.3 - 2, -13, 4, 14);
  light(c, 0, height / 2, width * 1.4, height, tint, 0.32);
  c.fillStyle = "#031426";
  c.fillRect(-width / 2, 0, width, height);
  c.strokeStyle = tint;
  c.lineWidth = 3;
  c.strokeRect(-width / 2, 0, width, height);
  c.fillStyle = tint;
  c.fillRect(-width / 2, height - 6, width, 6);
  c.font = "800 26px " + SIGN_FONT;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#f4ffff";
  columns.forEach((text, i) => {
    for (let j = 0; j < text.length; j++)
      c.fillText(text[j], (i - (columns.length - 1) / 2) * 32, 27 + j * 31);
  });
  c.restore();
}

// 加班区采用独立远景，窗格、楼顶和星空只在首次进入时绘制。
function officeSky() {
  return texture(1560, 880, (g) => {
    g.fillStyle = gradient(g, 0, 0, 0, 880, [
      [0, "#100923"], [0.16, "#452076"], [0.27, "#bb377f"],
      [0.36, "#ff8758"], [0.54, "#4d1d6d"], [1, "#090720"],
    ]);
    g.fillRect(0, 0, 1560, 880);
    for (let i = 0; i < 430; i++) {
      const s = 0.5 + seed(i) * 1.6;
      g.fillStyle = i % 5 ? "#e4caff80" : "#fffafe";
      g.fillRect(seed(i * 9) * 1560, seed(i * 7) * 252, s, s);
    }
    // 巨型条纹日轮，天际线遮住下缘。
    light(g, 780, 245, 350, 245, "#ff713c", 0.65);
    g.save();
    g.beginPath();
    g.arc(780, 250, 105, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = gradient(g, 0, 145, 0, 350, [
      [0, "#fff6b2"], [0.35, "#ffb64e"], [0.72, "#ff5260"], [1, "#ff2479"],
    ]);
    g.fillRect(670, 145, 220, 67);
    for (let i = 0; i < 10; i++)
      g.fillRect(670, 214 + i * 14, 220, 11 - i * 0.8);
    g.restore();
    for (const side of [-1, 1]) {
      g.save();
      g.translate(780, 0);
      g.scale(side, 1);
      for (let layer = 0; layer < 3; layer++) {
        const step = [26, 54, 103][layer];
        for (let x = [0, 83, 181][layer]; x < 810; x += step) {
          const k = x + 13 * side + layer;
          const y = 325 - Math.min(x * 0.68, 245) * (0.32 + 0.72 * seed(k))
            - seed(k + 8) * (28 + 21 * layer) + layer * 18;
          const width = step * (0.78 + 0.22 * seed(k + 9));
          g.fillStyle = ["#752458", "#371851", "#140f32"][layer];
          g.fillRect(x, y, width, 900);
          g.fillRect(x + 4, y - 9, width * 0.44, 10);
          g.fillRect(x + 7, y - 28, 2, 28);
          g.fillStyle = "#ff8885";
          g.fillRect(x + 7, y - 28, 2, 3);
          g.fillRect(x, y, 1.5, 85);
          if (!layer) continue;
          const pitch = layer === 1 ? 9 : 17;
          for (let j = 0; j < 38; j++) {
            const row = y + 6 + j * pitch;
            g.fillStyle = "#080923aa";
            g.fillRect(x + 3, row, width - 6, pitch * 0.65);
            for (let col = 5; col < width - pitch; col += pitch) {
              const value = seed(k + j * 17 + col * 3);
              if (value < 0.38) continue;
              g.fillStyle = value > 0.9 ? "#ffbc76" : value > 0.72 ? "#db577f" : "#6443a8";
              g.fillRect(x + col, row, pitch * 0.76, pitch * 0.45);
            }
          }
        }
      }
      g.restore();
    }
    g.fillStyle = gradient(g, 0, 300, 0, 870, [[0, "#120e3100"], [1, "#08061af7"]]);
    g.fillRect(0, 300, 1560, 580);
    light(g, 780, 330, 390, 97, "#ff7266", 0.65);
  });
}

function drawOffice(scene) {
  const { c, w, h, horizon, m } = scene;
  scene.glow = "#ff985d";
  scene.accent = "#ef69ff";
  scene.office ??= officeSky();
  const scale = Math.max(w / 1390, h / 775);
  const sway = scene.reduce ? 0 : Math.sin(scene.view) * 0.023 + Math.sin(m * 0.002) * 0.008;
  scene.cityX = w * (0.5 - sway) - 780 * scale;
  scene.cityWidth = 1560 * scale;
  c.drawImage(scene.office, scene.cityX, horizon - 317 * scale, scene.cityWidth, 880 * scale);
  if (scene.reduce) return;
  // 两侧亮灯的办公楼近景随前进掠过，中心留给路线。
  for (const side of [-1, 1]) {
    c.save();
    c.translate(w * (0.5 - sway * 1.6), horizon);
    c.scale(side, 1);
    for (let i = 0; i < 4; i++) {
      const u = ((i + m * 0.012) % 4) / 4;
      const k = u * u;
      c.globalAlpha = 0.85 * clamp(u * 5);
      c.drawImage(scene.office, 962 + i * 103, 292, 95, 565,
        w * (0.22 + 0.4 * k), -h * (0.02 + 0.34 * k),
        w * (0.04 + 0.21 * k), h * (0.8 + 0.4 * k));
    }
    c.restore();
  }
}

export function drawCity(scene) {
  if (scene.r.overtime) return drawOffice(scene);
  const { c, w, h, horizon, m, curStage, prevStage, stageBlend } = scene;
  const from = STAGE_NEON[prevStage],
    to = STAGE_NEON[curStage];
  scene.glow = lerpHex(from[0], to[0], stageBlend);
  scene.accent = lerpHex(from[1], to[1], stageBlend);
  if (!scene.skyline) {
    scene.skyline = skyline(images.heroBg);
    scene.tower = tower();
    scene.film = wetFilm();
  }
  const width = Math.max(w * 1.16, h * 1.48),
    height = h * 1.14;
  const drift = scene.reduce
    ? 0
    : Math.sin(scene.view) * 0.058 + Math.sin(m * 0.002) * 0.014;
  const left = (w - width) * 0.5 - drift * w;
  scene.cityX = left;
  scene.cityWidth = width;
  c.drawImage(scene.skyline, left, horizon - height * 0.36, width, height);
  c.save();
  c.fillStyle = scene.accent;
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 0.055;
  c.fillRect(0, 0, w, h);
  c.restore();
  if (!scene.reduce) {
    for (const side of [-1, 1]) {
      c.save();
      c.translate(w * 0.5 - drift * w * 1.45, horizon);
      c.scale(side, 1);
      for (let i = 0; i < 7; i++) {
        const u = ((i + m * 0.015) % 7) / 7,
          k = 0.08 + u * u * 1.1;
        const x = w * (0.09 + 0.45 * k),
          y = h * 0.073 * k;
        const ht = h * k * (0.44 + (i % 3) * 0.16);
        c.globalAlpha = 0.38 * k * clamp(10 * u);
        c.drawImage(scene.tower, x, y - ht, w * k * 0.095, ht + h * 0.03 * k);
      }
      c.restore();
    }
  }
  light(c, w * 0.5, horizon + h * 0.035, w * 0.23, h * 0.12, "#62fdeb", 0.15);
  light(c, w * 0.5, horizon + h * 0.03, w * 0.1, h * 0.063, "#bbfafe", 0.26);
}

// 只绘入实际桥面，断桥处能透出下层楼群。
export function wetRoad(scene, mask) {
  const { c, w, h, r, horizon, unit } = scene;
  c.save();
  c.clip(mask);
  if (r.overtime) {
    c.globalAlpha = 0.18;
    c.drawImage(scene.office, scene.cityX, horizon, scene.cityWidth, h);
    c.restore();
    light(c, w / 2, horizon + h * 0.065, w * 0.2, h * 0.14, "#ff835f", 0.48);
    return;
  }
  c.save();
  c.translate(0, horizon + h * 0.045);
  c.scale(1, -1);
  c.globalAlpha = 0.24;
  c.drawImage(scene.skyline, scene.cityX, -h * 0.76, scene.cityWidth, h * 0.82);
  c.restore();
  c.globalCompositeOperation = "lighter";
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const p = scene.point(
        -3 + seed(i * 3.6) * 32,
        side * (0.21 + seed(i * 91 + side) * 1.22),
      );
      light(
        c,
        p.x,
        p.y,
        p.v * (0.24 + seed(i + 39) * 0.47),
        p.v * (0.8 + seed(i) * 1.52),
        side > 0 ? "#148ae3" : "#29c7e7",
        0.068,
      );
    }
  }
  for (const o of r.items) {
    const d = o.z - scene.m;
    if (o.used || o.smashed || d < 0 || d > Math.min(53, scene.clearTo))
      continue;
    const p = scene.point(d, o.lane),
      v = p.v;
    if (p.x < -p.s || p.x > w + p.s) continue;
    if (o.kind === "fish") {
      const fade = 1 - r.alt * 0.85;
      light(c, p.x, p.y + v * 0.36, v * 0.36, v * 1.13, "#ffac2d", 0.41 * fade);
      light(c, p.x, p.y + v * 0.2, v * 0.073, v * 0.82, "#ffdd6e", 0.68 * fade);
    } else if (o.kind === "gate" || o.kind === "arch") {
      const full = o.kind === "gate";
      light(
        c,
        p.x,
        p.y + v * 0.7,
        p.s * (full ? 2.2 : 0.8),
        v * 1.62,
        "#ff325e",
        0.19,
      );
      for (const lane of full ? [-1.45, 0, 1.45] : [o.lane]) {
        const foot = scene.point(d, lane);
        light(
          c,
          foot.x,
          foot.y + v * 0.91,
          v * 0.55,
          v * 1.95,
          "#ff325e",
          0.54,
        );
        light(
          c,
          foot.x,
          foot.y + v * 0.73,
          v * 0.088,
          v * 1.43,
          "#ff9895",
          0.49,
        );
      }
    } else if (o.kind !== "gap") {
      const safe =
        o.kind === "boost" || o.kind === "buoy" || o.kind === "magnet";
      light(
        c,
        p.x,
        p.y + v * 0.24,
        v * 0.91,
        v * 1.03,
        safe ? "#38f9d7" : "#ff325e",
        0.28,
      );
    }
  }
  if (r.danger > 0.12)
    light(
      c,
      scene.rx - unit,
      h,
      unit * 5.6,
      unit * 2.2,
      "#ff325e",
      0.56 * r.danger,
    );
  c.globalCompositeOperation = "source-over";
  c.globalAlpha = 0.42;
  c.drawImage(scene.film, 0, horizon, w, h - horizon);
  c.globalAlpha = 1;
  c.fillStyle = scene.mist;
  c.fillRect(0, horizon, w, h * 0.16);
  c.restore();
  light(c, w * 0.5, horizon + h * 0.023, w * 0.16, h * 0.054, "#b0e9fa", 0.41);
  light(c, w * 0.5, horizon + h * 0.012, w * 0.19, h * 0.004, "#b8f7ff", 0.36);
}
