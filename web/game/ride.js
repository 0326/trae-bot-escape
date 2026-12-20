import { shift } from "./overtime.js";
import { CHARACTERS } from "../assets.js";
import { GAME_CONFIG, ECONOMY } from "../../shared/config.js";
import { clamp } from "./constants.js";

/**
 * 终点冲刺段会清空前方弯道（turns 为空）。
 * 这里给 corner 一个占位对象，保证绘制与更新阶段始终能安全读取 corner.z，
 * 否则跑到最后 50m 时会因 r.corner 为 undefined 抛 "Cannot read ... 'z'" 并卡死。
 */
const STRAIGHT_CORNER = Object.freeze({
  z: 1e9,
  dir: 0,
  lead: 0,
  taken: true,
  started: false,
  grace: 0,
  perfect: false,
  alerted: true,
});

export class Ride {
  static goalMeters = GAME_CONFIG.goalMeters;
  static finishZoneMeters = 50;
  static initialTokens = GAME_CONFIG.initialTokens;
  static reviveTokens = GAME_CONFIG.reviveTokens;
  static tokenDrainPerSec = GAME_CONFIG.tokenDrainPerSec;
  static bugHitTokenCost = GAME_CONFIG.bugHitTokenCost;
  static stageMeters = GAME_CONFIG.stageMeters;
  static stageCount = GAME_CONFIG.stageCount;
  static baseProgressSpeed = GAME_CONFIG.baseProgressSpeed;
  static stretch = 334;
  static goal = GAME_CONFIG.flightCharge;
  static glide = 2.65;
  static impactTime = 0.19;
  static fallTime = 1.04;
  static radius = 9.6;
  static laneWidth = 3.36;
  static railLane = 1.621;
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
    this.overtime = !!options.overtime;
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
      turnFall: null,
    });
    this.intro();
    this.populate();
  }
  get air() {
    return this.glide > 0;
  }
  get corner() {
    return this.turns[0] || STRAIGHT_CORNER;
  }
  get prompt() {
    const c = this.corner;
    return !this.turnFall && !!c && !c.started && c.z - this.meters <= c.lead;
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
    /* 终点冲刺直道：发布进度进入最后 50m 后不再生成障碍与弯道，只铺金币 */
    const inFinishZone =
      !this.overtime && (this.finishAnnounced ||
      this.progressMeters >= Ride.goalMeters - Ride.finishZoneMeters);
    while (this.next < this.meters + 172) {
      if (inFinishZone) {
        this.next += 24;
        if (this.progressMeters < Ride.goalMeters - 8) {
          this.coins(this.next, 0, 4, 3.2);
        }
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
    if (this.stop || this.reason || this.turnFall || this.awaiting) return;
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
        if (this.streak % GAME_CONFIG.comboInterval === 0) {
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
          for (let j = 0; j < GAME_CONFIG.ringsPerFlight; j++) {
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
          this.gainToken(GAME_CONFIG.duplicateShieldTokens);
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
    if (this.awaiting === "turn") {
      this.turnFall = null;
      this.corner.taken = true;
      this.corner.perfect = false;
      this.caught = 0;
    }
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
    if (!c || c === STRAIGHT_CORNER) return;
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
          // 入弯切线与外护栏圆弧的交点。转向只决定撞断哪一侧护栏。
          const radius = Ride.radius + Ride.railLane * Ride.laneWidth;
          const offset = Ride.radius - c.dir * this.x * Ride.laneWidth;
          this.turnFall = {
            railSide: -c.dir,
            railDistance: Ride.radius * Math.acos(offset / radius),
            depth: Math.sqrt(radius * radius - offset * offset),
            elapsed: 0,
          };
          this.glide = 0;
          this.surge = 0;
          this.lean = 0;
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
        this.gainToken(GAME_CONFIG.perfectTurnTokens);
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
    // 失误已经判定，演出期间冻结距离、T币和障碍，撞击只触发一次。
    if (this.turnFall && !this.reason) {
      const fall = this.turnFall;
      const prior = fall.elapsed;
      fall.elapsed += dt;
      if (prior < Ride.impactTime && fall.elapsed >= Ride.impactTime) {
        this.shake = 0.52;
        this.bump = 0.32;
        this.emit("rail-impact");
      }
      if (fall.elapsed < Ride.fallTime) return;
      this.caught = 1;
      this.lose("turn");
      if (this.awaiting) return;
    }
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
    const priorHour = Math.floor(this.progressMeters / 100);
    this.progressMeters += progressSpeed * dt;
    if (this.overtime && Math.floor(this.progressMeters / 100) > priorHour) {
      const { at, title } = shift(this.progressMeters);
      if (at > priorHour) this.emit("stage", at + " 小时 · " + title);
    }
    const nextStage = Math.min(
      Ride.stageCount - 1,
      Math.floor(this.progressMeters / Ride.stageMeters),
    );
    if (nextStage > this.stage) {
      this.stage = nextStage;
      this.tier = nextStage;
      this.speedTier = Math.pow(GAME_CONFIG.visualAccel, nextStage);
      this.pace = this.speedMultiplier * this.speedTier;
      if (!this.overtime) this.emit(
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
    if (this.prompt && this.corner && !this.corner.taken) k = Math.min(k, 1.07);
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
    if (!this.overtime && this.progressMeters >= Ride.goalMeters) {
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
    if (this.reason || this.turnFall) return;
    /* 进入终点冲刺段：清掉前方障碍与弯道，切直线赛道并提示终点站 */
    if (
      !this.overtime && !this.finishAnnounced &&
      this.progressMeters >= Ride.goalMeters - Ride.finishZoneMeters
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
        (t) => t.started || t.taken || t.z <= this.meters,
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
      !this.corner?.started &&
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
          this.gainToken(GAME_CONFIG.ringTokens);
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
          this.gainToken(GAME_CONFIG.perfectDodgeTokens);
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

