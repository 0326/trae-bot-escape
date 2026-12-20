import { Ride } from "./ride.js";
import { CHARACTERS } from "../assets.js";
import { ECONOMY, CHARACTER_PRICES } from "../../shared/config.js";

export function createLobby(ctx) {
  const {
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
    getState,
    setPanel,
    setUiBackup,
    start,
    home,
  } = ctx;
  function help() {
    soundClick();
    popup("tips", ctx.isOvertime() ? "无限加班指南" : "发布操作指南", guideHTML());
  }
  $("help").onclick = help;
  /* 操作指南正文：首次开局强制展示一次，帮助按钮也可随时再看 */
  function guideHTML() {
    const moves = touch()
      ? ["左右滑动", "上滑或轻点", "向下滑动"]
      : ["← →  或  A D", "↑  或  W", "↓  或  S"];
    return (
      (ctx.isOvertime() ? '<div class="termTag">// NIGHT SHIFT · ∞</div>' : '<div class="termTag">// RELEASE_MANUAL · 1000M</div>') +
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
      img("bolt") +
      "<span>拾取 <b>" + Ride.goal + "</b> 枚 T币就会自动超频飞行。连击中断时，已积攒的能量会保留。</span></p>" +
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
      (ctx.isOvertime()
        ? '<p><span class="turnDemo">∞</span><span>每 100 米折算为 1 小时，没有终点。加班卷王榜按时长、完美操作、剩余T币、上榜时间排序。</span></p></div>'
        : '<p><span class="turnDemo">1K</span><span>冲刺上线最后一公里，到达 <b>1000m</b> 即视为发布成功！榜单按进度 → 剩余T币 → 上榜时间排序。</span></p></div>')
    );
  }
  /* 首次点「开始发布」：先看操作指南，确认后才真正入局；看过一次不再弹 */
  function firstRunGuide() {
    soundClick();
    popup(
      "guide",
      ctx.isOvertime() ? "无限加班指南" : "发布操作指南",
      guideHTML() +
        '<button class="gold mainBtn" id="guideGo">知道啦，开始' + (ctx.isOvertime() ? "加班" : "发布") + '</button>',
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
    stage.style.setProperty("--rim", ch.glow || ch.accent);
    Array.from($("heroRoster").children).forEach((button, i) => {
      const entry = CHARACTERS[i];
      const locked = !saves.ownedChars.includes(entry.id);
      button.setAttribute("aria-pressed", String(i === idx));
      button.classList.toggle("locked", locked);
      button.title = entry.name + (locked ? " · 未解锁" : "");
      button.setAttribute("aria-label", button.title);
    });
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
    CHARACTERS.forEach((ch, index) => {
      const button = document.createElement("button");
      button.type = "button";
      const portrait = new Image();
      portrait.alt = "";
      portrait.src = ch.art;
      portrait.draggable = false;
      button.append(portrait);
      button.onclick = () => selectHeroByIndex(index);
      $("heroRoster").append(button);
    });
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

  $("dress").onclick = () => openBoard(ctx.isOvertime());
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
  let nightBoard = false;
  function boardMarkup() {
    return (
      '<div class="lbHead">' +
      '<div class="lbHeadTxt">' +
      '<p class="lbKicker">// LEADERBOARD · TOP 100</p>' +
      '<h2 id="dialogtitle" class="lbTitle modeTabs"><button id="releaseBoard" aria-pressed="' + !nightBoard + '">发布大神榜</button><button id="nightBoard" aria-pressed="' + nightBoard + '">加班卷王榜</button></h2>' +
      '<p class="lbSub">' + (nightBoard ? "时长 · 完美操作" : "进度优先") + ' · 剩余T币 · 上榜时间</p>' +
      "</div>" +
      '<div class="lbActions"><button class="soft" id="boardRefresh" type="button">刷新榜单</button></div>' +
      "</div>" +
      '<div class="lbSelf" id="boardSelf"><span class="lbTip">正在同步你的战绩…</span></div>' +
      '<div class="lbBoard">' +
      '<div class="lbCols"><span>名次</span><span>玩家</span><span>' + (nightBoard ? "加班时长" : "发布进度") + '</span><span>剩余</span></div>' +
      '<ol class="lbRows" id="boardList"><li class="lbTip">正在读取云端排名…</li></ol>' +
      "</div>"
    );
  }
  async function openBoard(night = false) {
    nightBoard = night;
    soundClick();
    setPanel("board");
    $("content").innerHTML = boardMarkup();
    $("dismiss").hidden = false;
    $("dialog").className = "board";
    if (!$("dialog").open) {
      setUiBackup(document.activeElement);
      $("dialog").showModal();
    }
    if (document.activeElement?.tagName === "BUTTON")
      document.activeElement.blur();
    $("releaseBoard").onclick = () => openBoard(false);
    $("nightBoard").onclick = () => openBoard(true);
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
        '<div class="lbSelfEmpty"><b>暂未上榜</b><span>' + (nightBoard ? "完成一局无限加班即可上榜" : "完成一局发布即可进入大神榜") + '</span></div>'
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
      '<div><span>' + (nightBoard ? '加班时长' : '发布进度') + '</span><b>' +
      (nightBoard ? (self.distance) / 100 : Math.floor(self.distance)) +
      (nightBoard ? "<small> h</small>" : "<small> m</small>") + "</b></div>" +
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
      (nightBoard ? " · " + (it.perfects || 0) + " 完美" : "") +
      (it.me ? '<i class="lbYou">我</i>' : "") +
      "</span></span>" +
      '<span class="lbDs">' +
      (nightBoard ? (it.distance || 0) / 100 : Math.floor(it.distance || 0)) +
      (nightBoard ? "<small> h</small>" : "<small> m</small>") + "</span>" +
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
      const data = await api.leaderboard(nightBoard);
      if (list !== $("boardList")) return;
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
    if (getState() === "home") {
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

  return {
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
  };
}
