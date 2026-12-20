import { FrameQuality, fullQuality, mobileRenderer } from "./game/quality.js";
import { shift, shiftClock } from "./game/overtime.js";
import { ART, SKIN_REGISTRY, CHARACTERS } from "./assets.js";
import {
  GAME_CONFIG,
  ECONOMY,
  CHARACTER_PRICES,
  runReward,
} from "../shared/config.js";
import { createComicIntro } from "./intro.js";
import { inlineArt, clamp } from "./game/constants.js";
import { Score } from "./game/audio.js";
import { Ride } from "./game/ride.js";
import { images, loadArt, loadSkinSprite, retainSkin } from "./game/sprites.js";
import { Scene } from "./game/scene.js";
import { createLobby } from "./game/lobby.js";
import { createShare } from "./game/share.js";

/**
 * 游戏本体启动入口。
 * 对话内联卡片（ui:// inline 卡片模式）下不启动游戏，由 cards.ts 接管渲染；
 * Global 面板与端外浏览器才调用 bootGame()。
 */
export function bootGame() {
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
  const storageKey = "trae.release.v1";
  let saves = {
    fish: 0,
    chaseBest: 0,
    overtimeBest: 0,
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
  function reportFault(part, error) {
    const info = {
      part, state, distance: Math.floor(run?.progressMeters || 0),
      character: run?.char.id, stage: run?.stage,
      error: String(error?.stack || error).slice(0, 1500),
    };
    console.warn("[game] " + part, info);
    try {
      localStorage.setItem("trae.lastGameFault", JSON.stringify(info));
    } catch { /* 私密浏览可能禁用持久化 */ }
  }
  const score = new Score();
  // 声音由拾取、转弯和结算同步触发，音频设备异常不能打断物理更新。
  for (const method of ["play", "update", "run", "wake"]) {
    const original = score[method].bind(score);
    score[method] = (...args) => {
      try {
        original(...args);
      } catch (error) {
        reportFault("audio." + method, error);
        score.destroy();
      }
    };
  }
  const painter = new Scene($("track"));
  let run = null,
    state = "home",
    panel = "",
    credited = 0,
    before = 0,
    from = 0,
    hitstop = 0,
    victoryView = null,
    loopId,
    runId = null,
    lastTicket = null,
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
    lastStage = -1,
    lastRevive = 0;
  let uiBackup = null,
    toastTimer,
    penaltyTimer = 0,
    pillTimer = 0,
    countdownTimers = [];
  /* 结算面板缓存：从分享弹层返回时要原样恢复（含结算回执与分享按钮状态） */
  let resultView = null,
    resultGain = "",
    resultShareReady = false,
    resultShareLabel = "";
  // 手机上只解码当前角色。首页角色切换用独立的小图。
  const mobile = mobileRenderer(navigator,
    matchMedia("(pointer: coarse)").matches && !matchMedia("(any-pointer: fine)").matches);
  let quality = null;
  const trackArt = ["fish", "box", "crab", "buoy", "magnet", "captain"];
  const artReady = Promise.all([
    ...trackArt.map(loadArt),
    loadArt("heroBg").catch(() => null),
    loadSkinSprite(currentChar().skin).catch(() => null),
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
        ...(mobile ? [] : SKIN_REGISTRY.map((s) => s.sprite).filter(Boolean)),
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
  let overtime = false;
  let unlocked = !window.__traeGame && saves.chaseBest >= Ride.goalMeters;
  const logoTag = document.querySelector(".logoTag");
  const logoSub = document.querySelector(".logoSub");
  const classicTag = logoTag.textContent, classicSub = logoSub.textContent;
  function selectMode(night) {
    if (state !== "home") return;
    if (night && !unlocked) return notice("完成经典发布 1000 米后解锁");
    overtime = night;
    reflectPlay();
  }
  $("classicMode").onclick = () => selectMode(false);
  $("nightMode").onclick = () => selectMode(true);
  function announceShift() {
    if (!unlocked || !saves.shiftPending || state !== "home" || panel) return;
    saves.shiftPending = false;
    save();
    popup("nightIntro", "恭喜解锁「无限加班」",
      '<div class="termTag">// 老板 · 23:59</div>' +
      '<p>发布成功了？正好，还有个小需求，明天早上要上线。</p>' +
      '<p>每 100 米计 1 小时，无限续跑。<br>挑战个人纪录，冲击「加班卷王榜」！</p>' +
      '<button class="gold mainBtn" id="acceptNight">被迫加班</button>' +
      '<button class="plain" id="later">明天再说</button>');
    $("acceptNight").onclick = () => { closePopup(); selectMode(true); };
    $("later").onclick = closePopup;
  }
  function reflectPlay() {
    document.body.classList.toggle("nightMode", overtime);
    $("nightMode").classList.toggle("locked", !unlocked);
    $("nightMode").setAttribute("aria-pressed", String(overtime));
    $("classicMode").setAttribute("aria-pressed", String(!overtime));
    $("play").querySelector("span").textContent = overtime ? "开始加班" : "开始发布";
    document.querySelector(".logoBadge").textContent = overtime ? "NIGHT SHIFT // ∞" : "RELEASE ADVENTURE // 1000M";
    logoTag.textContent = overtime
      ? (saves.overtimeBest ? "个人最佳 · " + saves.overtimeBest / 100 + " 小时" : "OVERTIME // 100 M = 1 H")
      : classicTag;
    logoSub.textContent = overtime ? "今晚不打烊，看看你能连续加班多久！" : classicSub;
    const btn = $("play");
    if (!btn) return;
    const cost = ECONOMY.runEntryCost,
      short = saves.wallet < cost;
    btn.disabled = short;
    btn.classList.toggle("short", short);
    btn.setAttribute(
      "aria-label",
      short ? "T币不足，先签到领 T币" : overtime ? "开始加班" : "开始发布",
    );
    const tag = $("playCost");
    if (tag) tag.textContent = short ? "T币不足" : cost + " T币";
  }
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
      if (Number.isFinite(p.overtimeBest)) saves.overtimeBest = p.overtimeBest;
      if (p.best >= Ride.goalMeters) {
        unlocked = true;
        announceShift();
      }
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
    /* 分享弹层复用了 #dialog：关掉后回到结算面板，别让战绩页凭空消失 */
    if (panel === "share" && state === "result") {
      closePopup();
      renderResult();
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

  const lobby = createLobby({
    $,
    esc,
    sym,
    img,
    touch,
    saves,
    save,
    dayKey,
    charById,
    currentChar,
    reflect,
    reflectPlay,
    notice,
    shortError,
    soundClick,
    popup,
    closePopup,
    dismiss,
    isCloud,
    syncWallet,
    syncFlags,
    score,
    painter,
    getState: () => state,
    isOvertime: () => overtime,
    setPanel: (v) => { panel = v; },
    setUiBackup: (v) => { uiBackup = v; },
    start: () => start(),
    home: () => home(),
  });
  const {
    help,
    firstRunGuide,
    openCheckin,
    renderHeroStage,
    selectHeroByIndex,
    stepHero,
    buyHero,
    openBoard,
    leaveBan,
    claudeBanPanel,
    loginPanel,
    leaveLogin,
    openAdmin,
  } = lobby;

  /* 分享只读服务端已结算的数据：结算成功后才允许分享本局 */
  const { openShare } = createShare({
    $,
    esc,
    sym,
    charById,
    shortError,
    soundClick,
    popup,
    closePopup,
    notice,
    setPanel: (v) => {
      panel = v;
    },
    isOpen: () => panel === "share",
    /* 分享失败或用户中途关闭时：结算页要原样回来，否则会卡在无法操作的游戏结束画面 */
    restore: () => {
      closePopup();
      if (state === "result") renderResult();
    },
  });
  $("share").onclick = () => openShare("lobby");

  /* 大厅创建完成后再刷新首屏：reflect 会调用 lobby 提供的 renderHeroStage，
     提前调用会因暂时性死区报 "Cannot access before initialization"。 */
  reflect();
  announceShift();

  /* 结算面板里的入账回执：先占位，拿到结果后填充 */
  function endGain(text) {
    resultGain = text;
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
    const distance = runDistance();
    const tokens = Math.floor(run.tokens);
    const cleared = !run.overtime && distance >= Ride.goalMeters;
    const local = runReward(tokens, cleared);
    const ticket = runId;
    runId = null;
    lastTicket =
      ticket && !String(ticket).startsWith("local-") ? ticket : null;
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
      cleared,
      overtime: run.overtime,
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
        if (pending.overtime && res.accepted && Number.isFinite(res.best)) {
          saves.overtimeBest = res.best;
          save();
        }
        if (pending.cleared && res.accepted) {
          unlocked = true;
          announceShift();
        }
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
        const shareBtn = $("shareResult");
        if (shareBtn && lastTicket) {
          resultShareReady = true;
          resultShareLabel = pending.overtime
            ? "分享这次加班"
            : "分享这一版战报";
          shareBtn.disabled = false;
          shareBtn.textContent = resultShareLabel;
        }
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
    if (name !== "end") score.play(name === "rail-impact" ? "hit" : name, o);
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
                : "横杆";
        painter.burst(name, 19);
        painter.triggerFlash("#ffffff", 0.14);
        painter.wave("#ff2a6d", 1.7);
        if (!painter.reduce) hitstop = Math.max(hitstop, 0.055);
        $("penalty").firstElementChild.textContent = "撞击 · " + obsLabel;
        penalty(Ride.bugHitTokenCost, kind === "gap" ? 5 : 4.3);
        if (run.gap <= 3.4) banner("P0 BUG 逼近！", 0.9);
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
        painter.wave("#5dfbea", 2.95);
        painter.float(
          (o.kind === "gate" || o.kind === "arch" ? "完美滑铲" : "完美跳跃") + " +2",
          "#71fff0",
        );
        break;
      case "clear":
        painter.burst("clear", 5);
        break;
      case "ring":
        painter.burst("catch", 19);
        painter.float("穿环 +5", "#ffdc75", 0.98);
        break;
      case "launch":
        banner("超频冲刺！", 1.1);
        painter.burst(name, 23);
        painter.wave("#38f9d7", 2.4);
        break;
      case "shield":
        banner("护盾启动", 0.81);
        break;
      case "block":
        painter.float("护盾抵消", "#38f9d7", 0.95);
        painter.burst(name, 22);
        painter.triggerFlash("#38f9d7", 0.12);
        painter.wave("#38f9d7", 2.0);
        if (!painter.reduce) hitstop = Math.max(hitstop, 0.035);
        break;
      case "bonus":
        painter.float("额外 +5 T币", "#ffdc75", 0.92);
        break;
      case "magnet":
        painter.float("磁铁 5s", "#00f0ff", 0.9);
        break;
      case "boost":
        painter.burst("land", 20);
        painter.wave("#00f0ff", 1.9);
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
        if (!unlocked) {
          saves.shiftPending = true;
          if (!window.__traeGame) unlocked = true;
          save();
        }
        lastCue = lastBanner = 0;
        score.run(false);
        break;
      case "rail-impact":
        lastCue = 0;
        banner("撞破护栏！", 0.8);
        painter.triggerFlash("#ffdf80", 0.16);
        if (!painter.reduce) hitstop = Math.max(hitstop, 0.065);
        break;
      case "caught":
        lastCue = lastBanner = 0;
        score.run(false);
        if (o !== "turn") painter.burst("hit", 26);
        break;
      case "end":
        if (run.victory) celebrate();
        else finish(true);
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
          ? "转弯失误，飞出赛道"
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
    quality?.reset();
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
    quality?.reset();
    from = performance.now();
    state = "riding";
    score.run(true);
    loopId = requestAnimationFrame(animate);
  }
  function ui() {
    let t = run.clock,
      d = Math.min(Ride.goalMeters, Math.floor(run.progressMeters));
    if (run.overtime) {
      const seconds = Math.floor(run.progressMeters * 36);
      if (seconds !== lastDist) {
        lastDist = seconds;
        const level = shift(run.progressMeters);
        $("distance").firstElementChild.textContent = shiftClock(run.progressMeters);
        $("meter").firstElementChild.style.transform = "scaleX(" + level.progress + ")";
        $("stage").firstElementChild.textContent = level.title;
        $("stage").lastElementChild.textContent = level.next ? "→ " + level.next + " 小时" : "∞";
      }
    } else if (d !== lastDist) {
      lastDist = d;
      $("distance").firstElementChild.textContent = d;
      $("meter").firstElementChild.style.transform =
        "scaleX(" + clamp(d / Ride.goalMeters) + ")";
    }
    if (!run.overtime && lastStage !== run.stage) {
      lastStage = run.stage;
      const [section, number, ...name] = Ride.stageLabel(lastStage).split(" ");
      $("stage").firstElementChild.textContent = section + " " + number;
      $("stage").lastElementChild.textContent = name.join(" ");
    }
    if (t >= lastBanner) $("banner").hidden = true;
    if (t >= lastCue) $("cue").hidden = true;
    if (lastRevive && t >= lastRevive) {
      $("revive").hidden = true;
      lastRevive = 0;
    }
    let dir = run.corner ? run.corner.dir : 1,
      sign = $("turnPrompt");
    sign.hidden = !run.corner || !run.prompt || !!run.reason;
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
      if (increased && !painter.reduce)
        $("count").animate?.(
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
        lastChain > 3 ? "<small>连击</small> ×" + lastChain : "";
      if (lastChain > 3 && !painter.reduce)
        $("combo").animate?.(
          [
            { transform: "scale(1.12)", color: "#ffdc75" },
            { transform: "scale(1)" },
          ],
          { duration: 180 },
        );
    }
    // 连击会超时，超频只在集满后重置。两者分别取值。
    const charge = run.air
      ? (Math.ceil(run.glide * 10) / 10).toFixed(1) + " s"
      : run.charge + " / " + Ride.goal;
    if ($("chargeValue").textContent !== charge) {
      $("chargeValue").textContent = charge;
      $("energy").classList.toggle("flying", run.air);
      $("energy").querySelector("b").textContent = run.air ? "超频中" : "超频";
      const fraction = run.air ? run.glide / Ride.glide : run.charge / Ride.goal;
      $("chargeBar").firstElementChild.style.transform =
        "scaleX(" + clamp(fraction) + ")";
    }
    const gap = run.gap.toFixed(1) + " m";
    if ($("pursuitGap").textContent !== gap) $("pursuitGap").textContent = gap;
    $("pursuit").classList.toggle("danger", run.gap <= 5.4);
    let ids = [
      run.shield,
      Math.ceil(run.magnet),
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
            : "");
    }
    const teach = (msg, sec) => {
      cue(msg, sec);
      run.note++;
    };
    if (state === "riding") {
      // 教学按跑道中的障碍坐标触发。发布进度与跑道距离不同步。
      const route = run.meters;
      if (run.note === 0)
        teach(
          touch() ? "左右滑动，绕开临时需求" : "← → 换道，绕开临时需求",
          1.94,
        );
      if (run.note === 1 && route > 36)
        teach(touch() ? "上滑跳过 P1 BUG" : "↑ 或 W，跳过 P1 BUG", 1.38);
      if (run.note === 2 && route >= 68)
        teach(touch() ? "按箭头方向滑动" : "按箭头方向转弯", 1.58);
      if (run.note === 3 && route >= 114)
        teach(touch() ? "下滑钻过横杆" : "按 ↓ 钻过横杆", 1.17);
      if (run.note === 4 && route >= 169)
        teach(touch() ? "上滑飞越断连" : "按 ↑ 飞越断连", 1.2);
    }
    if (
      state !== "riding" ||
      run.reason ||
      run.air ||
      run.corner?.taken ||
      run.wrong
    )
      $("cue").hidden = true;
  }
  function runDistance() {
    const meters = Math.floor(run.progressMeters);
    return run.overtime || run.victory ? meters : Math.min(meters, Ride.goalMeters - 1);
  }
  function bank() {
    if (!run) return;
    const dist = runDistance();
    if (run.overtime) {
      saves.overtimeBest = Math.max(saves.overtimeBest, dist);
      save();
      return;
    }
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
  function drawScene(view, dt) {
    try {
      painter.draw(view, dt);
    } catch (error) {
      if (painter.reduce) throw error;
      reportFault("draw", error);
      // 重置可能未配对的 canvas.save()，仅重画，绝不重复推进或扣费。
      painter.reduce = true;
      painter.resetFx();
      painter.resize();
      painter.draw(view, 0);
    }
  }
  // 胜利后只推进镜头和特效，计时、T币与结算对象都停在越线瞬间。
  function celebrate() {
    state = "celebrating";
    hitstop = 0;
    hidePenalty();
    ui();
    $("hud").classList.add("cleared");
    $("finishLight").hidden = false;
    const view = Object.assign(Object.create(run), {
      caught: 0,
      danger: 0,
      reason: "",
      bump: 0,
      shake: 0,
      guard: 0,
      items: [],
      rings: [],
      finishTime: 0,
    });
    victoryView = view;
    drawScene(view, 0);
    if (painter.reduce || document.hidden) {
      finish(true);
      return;
    }
    const startTime = performance.now();
    painter.burst("perfect", 48);
    function frame(ms) {
      if (state !== "celebrating" || view !== victoryView) return;
      const elapsed = Math.max(0, (ms - startTime) / 1000);
      if (elapsed >= 1.35) {
        finish(true);
        return;
      }
      const dt = clamp(elapsed - view.finishTime, 0, 0.074);
      if (view.finishTime < 0.22 && elapsed >= 0.22)
        painter.burst("clear", 36, -1.3);
      if (view.finishTime < 0.46 && elapsed >= 0.46)
        painter.burst("perfect", 36, 1.3);
      view.finishTime = elapsed;
      view.clock = run.clock + elapsed;
      const coast = (1 - Math.exp(-elapsed * 2.6)) / 2.6;
      view.meters = run.meters + run.speed * coast;
      view.step = run.step + run.speed * 0.081 * coast;
      view.jump = run.jump * Math.exp(-elapsed * 8);
      view.fold = run.fold * Math.exp(-elapsed * 8);
      try {
        drawScene(view, dt);
      } catch (error) {
        reportFault("celebrate", error);
        finish(true);
        return;
      }
      loopId = requestAnimationFrame(frame);
    }
    loopId = requestAnimationFrame(frame);
  }
  let frameFailures = 0;
  function animate(ms) {
    if (state !== "riding") return;
    const interval = ms - from;
    const rawDt = clamp(interval * 0.001, 0, 0.074);
    from = ms;
    let part = "tick";
    try {
      let dt = rawDt * (run.recovery > 0 ? 0.56 : 1);
      if (hitstop > 0) {
        hitstop = Math.max(0, hitstop - rawDt);
        dt = rawDt * 0.25;
      } else {
        const steps = Math.max(1, Math.ceil(dt * 90));
        for (let i = 0; i < steps && state === "riding"; i++)
          run.tick(dt / steps);
        if (state !== "riding") return;
      }
      part = "render";
      if (quality && !painter.reduce && !document.hidden) {
        const next = quality.sample(interval);
        if (next) {
          painter.quality = next;
          painter.resize();
        }
      }
      drawScene(run, dt);
      part = "hud";
      ui();
      score.update(run);
      frameFailures = 0;
    } catch (error) {
      reportFault(part, error);
      if (state === "celebrating" || (state === "riding" && run.stop)) {
        finish(true);
      } else if (state === "riding" && ++frameFailures >= 2) {
        pause();
        if (panel === "pause") $("dialogtitle").textContent = "运行异常，已暂停保护本局";
      }
    } finally {
      // 不覆盖胜利演出、复活或结算接管的循环。
      if (state === "riding") loopId = requestAnimationFrame(animate);
    }
  }
  function playOn() {
    cancelAnimationFrame(loopId);
    state = "riding";
    quality?.reset();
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
        sub: overtime ? "// NIGHT SHIFT · 夜班签到" : "// SYNC_ENV · 同步发版环境",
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
        sub: overtime ? "// OVERTIME · 今晚不打烊！" : "// LAUNCH · 冲向 1000M！",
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
        const ticket = await api.startRun(char.id, overtime);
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
      state === "celebrating" ||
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
      await Promise.all([artReady, loadSkinSprite(char.skin).catch(() => null)]);
    } catch {
      try {
        await Promise.all(
          trackArt.filter((key) => !images[key]?.width).map(loadArt),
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
    run = new Ride(eventAt, Math.random, { char, overtime });
    credited = 0;
    before = overtime ? saves.overtimeBest : saves.chaseBest;
    lastBanner = 0;
    lastCue = 0;
    lastCount = -1;
    lastChain = -1;
    lastDist = -1;
    lastItems = "";
    lastStage = -1;
    lastRevive = 0;
    $("revive").hidden = true;
    hidePenalty();
    comicIntro.stopBgm();
    $("home").hidden = true;
    $("track").hidden = false;
    $("hud").hidden = false;
    $("hud").classList.remove("cleared");
    $("finishLight").hidden = true;
    victoryView = null;
    quality = mobile ? new FrameQuality() : null;
    painter.quality = fullQuality;
    if (mobile) retainSkin(char.skin);
    painter.reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    painter.character = char;
    painter.clothes(char.skin);
    hitstop = 0;
    painter.resetFx();
    frameFailures = 0;
    try {
      painter.resize();
      drawScene(run, 0);
      ui();
      startCountdown();
    } catch (error) {
      reportFault("start", error);
      state = "paused";
      pausePanel();
    }
  }
  $("play").onclick = start;
  function pausePanel() {
    popup(
      "pause",
      overtime ? "加班暂停" : "发布暂停",
      '<div class="summary"><strong>' +
        (overtime ? shiftClock(run.progressMeters) : Math.floor(run.progressMeters) + " / " + Ride.goalMeters + " m") +
        '</strong><span class="tokVal">' +
        img("fish") +
        Math.ceil(run.tokens) +
        '</span></div><button id="continue" class="mainBtn gold">' +
        sym("start") +
        (overtime ? "继续加班" : "继续发布") + '</button><div class="pair"><button id="toggle">' +
        sym(saves.sound ? "on" : "off") +
        (saves.sound ? "声音开" : "声音关") +
        '</button><button id="guide">' +
        sym("how") +
        '玩法</button></div><div class="pair"><button id="restart">' + (overtime ? "重新加班" : "重新发布") + '</button><button id="endNow">放弃本次</button></div>',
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
    if (painter.c.isContextLost?.()) {
      $("dialogtitle").textContent = "画面恢复中，请稍候";
      return;
    }
    frameFailures = 0;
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
    $("finishLight").hidden = true;
    bank();
    score.run(false);
    cancelAnimationFrame(loopId);
    $("revive").hidden = true;
    lastRevive = 0;
    hidePenalty();
    const dist = runDistance();
    const remTok = Math.floor(run.tokens);
    const win = run.victory || run.reason === "clear";
    let best = dist > before;
    const text = win
      ? "发布成功！"
      : crash
        ? run.reason === "token"
          ? "T币耗尽！发布中断"
          : run.reason === "turn"
            ? "转弯失误，飞出赛道！"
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
    resultView = {
      name: win ? "result victory" : "result",
      heading: overtime ? "连续加班 " + dist / 100 + " 小时" : text,
      body:
        (win ? confettiHTML() : "") +
        (overtime ? '<div class="termTag">' + shift(dist).title + ' · ' +
          (!crash ? "主动下班" : run.reason === "token" ? "T币耗尽" : run.reason === "turn" ? "错过弯道" : "被 P0 BUG 追上") +
          '</div><div class="endDist">' + shiftClock(run.progressMeters) + '</div>' : tag + heroDist) +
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
        img("trophy", overtime ? "个人最佳" : "发布进度") +
        "<b>" +
        (overtime ? saves.overtimeBest / 100 + " h</b><span>个人最佳" : dist + " m</b><span>发布进度") +
        '</span></div></div><div id="endGain" class="endGain">结算中…</div><button class="gold mainBtn" id="again">' +
        sym("start") +
        (overtime ? "继续加班" : win ? "再发一版" : "重新发布") +
        '</button><button id="shareResult" class="plain shareCta" disabled>结算后可分享</button><button class="plain" id="back">返回主页</button>' +
        (sessionOnly ? "<p>当前浏览器未开启本地存档</p>" : ""),
    };
    resultGain = "结算中…";
    resultShareReady = false;
    resultShareLabel = overtime ? "分享这次加班" : "分享这一版战报";
    renderResult();
    /* 面板先渲染，结算结果回来后再把入账回执填进 #endGain */
    submitScore();
  }
  /* 分享弹层会复用同一个 #dialog：关掉分享后要能回到结算面板 */
  function renderResult() {
    if (!resultView) return;
    popup(resultView.name, resultView.heading, resultView.body);
    $("again").onclick = start;
    $("back").onclick = home;
    $("shareResult").onclick = () => {
      if (!$("shareResult").disabled) openShare("run", lastTicket);
    };
    endGain(resultGain);
    if (resultShareReady) {
      const btn = $("shareResult");
      if (btn) {
        btn.disabled = false;
        btn.textContent = resultShareLabel;
      }
    }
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
    victoryView = null;
    resultView = null;
    resultShareReady = false;
    reflect();
    $("revive").hidden = true;
    lastRevive = 0;
    hidePenalty();
    $("home").hidden = false;
    $("track").hidden = true;
    $("hud").hidden = true;
    comicIntro.startLobbyBgm();
    announceShift();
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
  /* 触屏手势：一次划动只认一个动作。长距离横滑也只换一条赛道，
     要从最左滑到最右必须抬手再划一次；斜滑按主轴占比判定，避免误触发。 */
  let finger = null;
  const swipeFloor = () => Math.max(18, Math.min(34, innerWidth * 0.06));
  function haptic() {
    if (!saves.sound) return;
    try {
      navigator.vibrate?.(8);
    } catch {}
  }
  $("track").addEventListener("pointerdown", (e) => {
    /* 兜底：结算态但弹层不在（例如分享失败关掉了弹层），点画面直接回大厅，避免卡死 */
    if (state === "result" && !$("dialog").open) {
      home();
      return;
    }
    if (state !== "riding" || run.reason || e.button !== 0 || finger) return;
    if (!e.isPrimary) return;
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
    const dx = e.clientX - finger.x,
      dy = e.clientY - finger.y;
    const ax = Math.abs(dx),
      ay = Math.abs(dy);
    if (Math.max(ax, ay) >= swipeFloor()) {
      /* 斜滑且还没抬手时先不判定，等玩家滑得更明确 */
      if (!end && Math.max(ax, ay) < Math.min(ax, ay) * 1.15) return;
      run.act(
        ax > ay
          ? dx < 0
            ? "left"
            : "right"
          : dy < 0
            ? "jump"
            : "duck",
      );
      haptic();
      /* 一次手势只结算一个动作：置空后剩余的滑动距离不再触发，抬手才开启下一次 */
      finger = null;
    } else if (end) {
      /* 轻点：有转弯提示时按左右半屏换道，否则起跳 */
      if (e.timeStamp - finger.stamp < 400) {
        run.act(
          run.prompt ? (e.clientX < innerWidth / 2 ? "left" : "right") : "jump",
        );
        haptic();
      }
      finger = null;
    }
  }
  $("track").onpointerup = (e) => swipe(e, true);
  $("track").onpointermove = (e) => swipe(e, false);
  $("track").onpointercancel = () => {
    finger = null;
  };
  $("track").addEventListener("lostpointercapture", () => {
    finger = null;
  });
  function redraw() {
    quality?.reset();
    try {
      painter.resize();
      if (run && !$("track").hidden) drawScene(victoryView || run, 0);
    } catch (error) {
      reportFault("resize", error);
      pause();
    }
  }
  $("track").addEventListener("contextlost", () => {
    reportFault("contextlost", "Canvas 2D");
    if (state === "celebrating") finish(true);
    else if (state === "countdown") {
      cancelCountdown();
      state = "paused";
      pausePanel();
    } else pause();
  });
  $("track").addEventListener("contextrestored", () => {
    redraw();
    if (panel === "pause") $("dialogtitle").textContent = "画面已恢复，可继续";
  });
  window.addEventListener("resize", redraw);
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
      } else if (state === "celebrating") finish(true);
      else pause();
    } else resumeAllAudio();
  });
  document.addEventListener("freeze", pauseAllAudio);
  window.addEventListener("pagehide", (e) => {
    pauseAllAudio();
    if (state === "celebrating") finish(true);
    if (!e.persisted) destroyAllAudio();
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) resumeAllAudio();
  });
  window.addEventListener("beforeunload", destroyAllAudio);
  window.addEventListener("pagehide", bank);
}
/* bootGame 结束：游戏全部状态与监听均收敛在函数作用域内，由 main.ts 按宿主 surface 决定是否启动 */
