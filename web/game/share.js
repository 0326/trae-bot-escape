/**
 * 分享弹层：展示服务端生成的战报快照与营销文案。
 * 端内只能复制/发到当前对话——真正的传播靠分享页链接，好友在任意浏览器打开即可查看。
 */
export function createShare(ctx) {
  const { $, esc, sym, popup, closePopup, notice, soundClick, charById, setPanel } = ctx;

  let current = null;
  let textIndex = 0;
  let requestSeq = 0;

  const hours = (distance) =>
    (Math.max(0, distance) / 100).toFixed(1).replace(/\.0$/, "");
  const clock = (seconds) => {
    const total = Math.max(0, Math.round(seconds || 0));
    if (total < 60) return total + " 秒";
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return rest ? minutes + " 分 " + rest + " 秒" : minutes + " 分钟";
  };

  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      /* 剪贴板权限被拒时走下面的 execCommand 兜底 */
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      Object.assign(ta.style, {
        position: "fixed",
        top: "-9999px",
        opacity: "0",
      });
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function cardMarkup(snapshot) {
    const night = snapshot.mode === "overtime";
    const lobby = snapshot.kind === "lobby";
    const chart = charById(snapshot.character);
    const badge = lobby
      ? "PLAYER CARD // 双榜档案"
      : night
        ? "NIGHT SHIFT // ∞"
        : snapshot.cleared
          ? "RELEASE // 1000M"
          : "RELEASE // FAILED";
    const value = lobby
      ? Math.round(snapshot.distance)
      : night
        ? hours(snapshot.distance)
        : snapshot.cleared
          ? "1000"
          : Math.round(snapshot.distance);
    const unit = lobby || !night ? "m" : "小时";
    const status = lobby
      ? snapshot.overtimeRank
        ? "加班卷王榜第 " + snapshot.overtimeRank + " 名"
        : "两榜都还在等你上榜"
      : snapshot.mode === "overtime"
        ? snapshot.rank
          ? "加班卷王榜第 " + snapshot.rank + " 名"
          : "加班卷王榜 · 暂未上榜"
        : snapshot.cleared
          ? snapshot.rank
            ? "发布大神榜第 " + snapshot.rank + " 名"
            : "发布大神榜 · 暂未上榜"
          : "距离上线还差 " +
            Math.max(0, 1000 - Math.round(snapshot.distance)) +
            " 米";
    const stats = lobby
      ? [
          ["加班最佳", hours(snapshot.overtimeBest || 0) + " h"],
          ["完美操作", String(snapshot.perfects)],
          ["卷王榜", snapshot.overtimeRank ? "第 " + snapshot.overtimeRank : "未上榜"],
        ]
      : night
        ? [
            ["剩余 T币", String(snapshot.tokens)],
            ["完美操作", String(snapshot.perfects)],
            ["本局时长", clock(snapshot.elapsed)],
          ]
        : [
            ["剩余 T币", String(snapshot.tokens)],
            ["完美操作", String(snapshot.perfects)],
            ["本局用时", clock(snapshot.elapsed)],
          ];
    return (
      '<div class="shareCard' +
      (night ? " night" : "") +
      '">' +
      '<span class="shareBadge">' +
      esc(badge) +
      "</span>" +
      '<div class="shareHero"><b>' +
      esc(String(value)) +
      "</b><span>" +
      esc(unit) +
      "</span></div>" +
      '<p class="shareRank">' +
      esc(status) +
      "</p>" +
      '<div class="shareStats">' +
      stats
        .map(
          ([label, val]) =>
            "<div><b>" +
            esc(val) +
            "</b><span>" +
            esc(label) +
            "</span></div>",
        )
        .join("") +
      "</div>" +
      '<div class="shareWho">' +
      (chart?.art ? '<img src="' + chart.art + '" alt="" />' : "") +
      "<div><strong>" +
      esc(snapshot.nickname) +
      "</strong><span>出战角色 · " +
      esc(snapshot.characterName) +
      "</span></div></div>" +
      "</div>"
    );
  }

  function panelMarkup() {
    const snapshot = current.snapshot;
    const text = current.texts[textIndex] || current.texts[0] || "";
    const hosted = !!window.__traeGame?.chat;
    return (
      cardMarkup(snapshot) +
      '<p class="shareSay" id="shareSay">' +
      esc(text) +
      "</p>" +
      '<div class="shareActions">' +
      '<button class="gold mainBtn" id="shareCopy">' +
      sym("share") +
      "复制文案，去粘贴</button>" +
      '<div class="pair">' +
      '<button id="shareLink">' +
      sym("link") +
      "复制链接</button>" +
      '<button id="shareNext">换一句</button>' +
      "</div>" +
      (hosted
        ? '<button class="plain" id="shareChat">' +
          sym("chat") +
          "发到当前对话</button>"
        : "") +
      '<p class="shareHint">链接里只有你的公开战绩，好友点开不用登录就能看到。粘贴到微信 / 飞书 / 群里最有效。</p>' +
      "</div>"
    );
  }

  function render() {
    const title =
      current.snapshot.kind === "lobby"
        ? "分享我的发布名片"
        : current.snapshot.mode === "overtime"
          ? "分享这次加班"
          : "分享这一版战报";
    popup("share", title, panelMarkup());
    const text = current.texts[textIndex] || "";
    $("shareCopy").onclick = async () => {
      soundClick();
      const ok = await copyText(text);
      notice(ok ? "文案已复制，去粘给同事吧" : "复制失败，请手动长按选择");
    };
    $("shareLink").onclick = async () => {
      soundClick();
      const ok = await copyText(current.url);
      notice(ok ? "分享链接已复制" : "复制失败，请手动长按选择");
    };
    $("shareNext").onclick = () => {
      soundClick();
      textIndex = (textIndex + 1) % current.texts.length;
      render();
    };
    const chat = $("shareChat");
    if (chat)
      chat.onclick = async () => {
        soundClick();
        const ok = await window.__traeGame.sendToChat(text);
        notice(ok ? "已发到当前对话，可以转给同事了" : "当前宿主不支持发送");
      };
  }

  function setShareBtnLoading(kind, busy) {
    const btn = $(kind === "lobby" ? "share" : "shareResult");
    if (!btn) return;
    btn.classList.toggle("is-loading", busy);
    if (busy) {
      btn.setAttribute("aria-busy", "true");
    } else {
      btn.removeAttribute("aria-busy");
    }
  }

  function loadingMarkup(kind) {
    const tip = kind === "lobby" ? "正在生成专属发布名片…" : "正在生成本局战报分享…";
    return (
      '<div class="shareLoading" role="status" aria-live="polite">' +
      '<div class="shareSpinner" aria-hidden="true"></div>' +
      '<p class="shareLoadingText">' + tip + "</p>" +
      '<div class="shareSkeleton" aria-hidden="true">' +
      '<span class="skBadge"></span>' +
      '<span class="skHero"></span>' +
      '<div class="skGrid"><i></i><i></i><i></i></div>' +
      "</div>" +
      "</div>"
    );
  }

  async function openShare(kind, runId) {
    const api = window.__traeGame;
    if (!api || typeof api.share !== "function") {
      notice("分享需要先在 TRAE 端内登录账号");
      return;
    }
    soundClick();
    /* 用户可能中途关掉弹层：这里的序号用于丢弃过期响应，避免把结算页顶掉 */
    const mine = ++requestSeq;
    const alive = () => mine === requestSeq && (ctx.isOpen ? ctx.isOpen() : true);
    const leave = () => {
      if (ctx.restore) ctx.restore();
      else closePopup();
    };
    setShareBtnLoading(kind, true);
    setPanel("share");
    popup(
      "share",
      kind === "lobby" ? "分享我的发布名片" : "分享战报",
      loadingMarkup(kind),
    );
    try {
      const result = await api.share(kind, runId);
      if (!alive()) return;
      if (!result || !result.ok) {
        leave();
        const reason = result?.reason || "";
        notice(
          reason === "run_not_found"
            ? "这一局还没结算完成，稍后再试"
            : reason === "rate_limited"
              ? "分享太频繁，10 分钟后再试"
              : "分享生成失败，稍后再试",
        );
        return;
      }
      if (!result.texts?.length || !result.snapshot) {
        leave();
        notice("分享内容为空，稍后再试");
        return;
      }
      textIndex = 0;
      current = {
        snapshot: result.snapshot,
        texts: result.texts,
        url: result.url || "",
      };
      render();
    } catch (err) {
      if (!alive()) return;
      leave();
      notice("分享生成失败：" + (ctx.shortError ? ctx.shortError(err) : err));
    } finally {
      if (mine === requestSeq) setShareBtnLoading(kind, false);
    }
  }

  return { openShare };
}
