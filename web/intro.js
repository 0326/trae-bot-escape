import { CHARACTERS } from './assets.js';

const INTRO_SEEN_KEY = 'trae.release.intro.v2';
const SUMMON_IMG = './assets/art/intro-summon.webp';
const BATTLE_IMG = './assets/art/intro-team-battle.webp';
const BOSS_IMG = './assets/art/intro-boss.webp';
const TITLE_IMG = './assets/art/title-logo.webp';
const BGM_URL = './assets/audio/intro-bgm.mp3';
const VOICE_URL = './assets/audio/intro-voice.mp3';

const ROLL_CALL = [
  { id: 'doubao', label: 'DOUBAO', accent: '#ff5a5f', glow: '#ff9e64' },
  { id: 'seed', label: 'SEEDANCE', accent: '#7b61ff', glow: '#38f9d7' },
  { id: 'deepseek', label: 'DEEPSEEK', accent: '#3b82f6', glow: '#60a5fa' },
  { id: 'gpt', label: 'GPT', accent: '#74f2ce', glow: '#d8f8ff' },
  { id: 'claude', label: 'CLAUDE', accent: '#e07a3f', glow: '#ffb703' },
  { id: 'jet', label: 'FAST MODE', accent: '#00f0ff', glow: '#67e8ff' },
  { id: 'beta', label: 'BETA VERSION', accent: '#7c5cff', glow: '#a791ff' },
];

const charMap = new Map(CHARACTERS.map((c) => [c.id, c]));

/* 严格对齐 intro-bgm.mp3 (118.9 BPM, 2拍=1.009s) 的关键节拍时间轴（秒） */
const CUE_TIMELINE = [
  { at: 0.0, type: 'alert' },
  { at: 1.5, type: 'summon' },
  { at: 4.0, type: 'roll', index: 0 },
  { at: 5.01, type: 'roll', index: 1 },
  { at: 6.02, type: 'roll', index: 2 },
  { at: 7.03, type: 'roll', index: 3 },
  { at: 8.04, type: 'roll', index: 4 },
  { at: 9.05, type: 'roll', index: 5 },
  { at: 10.06, type: 'roll', index: 6 },
  { at: 12.07, type: 'battle' },
  { at: 16.16, type: 'boss' },
  { at: 19.71, type: 'poster' },
];
const TOTAL_SEC = 22.65;

/** 预加载开场关键帧图片与 7 格漫画墙角色立绘 */
function preloadImages() {
  const urls = [SUMMON_IMG, BATTLE_IMG, BOSS_IMG, TITLE_IMG];
  for (const entry of ROLL_CALL) {
    const ch = charMap.get(entry.id);
    if (ch && ch.art) urls.push(ch.art);
  }
  for (const url of urls) {
    const im = new Image();
    im.decoding = 'async';
    im.src = url;
  }
}

/**
 * 漫画分镜高燃开场控制器（音频节拍精准同步 + 1/7 累积漫画格 + 终极融合海报与大厅 BGM 循环）
 */
export function createComicIntro(options = {}) {
  const root = document.getElementById('comicIntro');
  if (!root) {
    return {
      isPlaying: () => false,
      play: () => {},
      skip: () => {},
      shouldAutoPlay: () => false,
      startLobbyBgm: () => {},
      stopBgm: () => {},
      syncAudio: () => {},
      destroy: () => {},
    };
  }

  preloadImages();

  const isSoundEnabled = () => (typeof options.isSoundEnabled === 'function' ? options.isSoundEnabled() : true);
  const onWhoosh = () => {
    if (typeof options.onWhoosh === 'function') options.onWhoosh();
  };
  const onDoneCallback = () => {
    if (typeof options.onFinish === 'function') options.onFinish();
  };

  const stageEl = root.querySelector('#introStage');
  const flashEl = root.querySelector('#introFlash');
  const progressBar = root.querySelector('#introBar');
  const muteBtn = root.querySelector('#introMute');
  const skipBtn = root.querySelector('#introSkip');
  const unmuteBtn = root.querySelector('#introUnmute');
  const acceptBtn = root.querySelector('#introAccept');

  let playing = false;
  let waitingEnter = false;
  /* 等用户点“接受召唤”后才推进剧情，未点击前停在第一幕 */
  let waitingAccept = false;
  let bgm = null;
  let voice = null;
  let startTs = 0;
  let rafId = 0;
  let nextCueIdx = 0;
  let voiceFired = false;
  let wallMounted = false;
  /* 浏览器禁止无交互自动播放：挂一次性手势监听自动解锁 */
  let gestureCleanup = null;

  function disarmGestureAudio() {
    if (gestureCleanup) {
      gestureCleanup();
      gestureCleanup = null;
    }
  }

  function updateMuteBtn() {
    if (!muteBtn) return;
    const on = isSoundEnabled();
    muteBtn.innerHTML =
      '<svg aria-hidden="true"><use href="#' +
      (on ? 'on' : 'off') +
      '"/></svg><span>' +
      (on ? '关闭音效' : '开启音效') +
      '</span>';
    muteBtn.classList.toggle('muted', !on);
    muteBtn.setAttribute('aria-label', on ? '关闭音效' : '开启音效');
    muteBtn.setAttribute('aria-pressed', String(!on));
  }

  function armGestureAudio() {
    if (gestureCleanup) return;
    /* 常驻监听（非 once）：首次手势没解锁成功时，后续任意点击都能再次尝试 */
    const kick = (e) => {
      const target = e && e.target && typeof e.target.closest === 'function' ? e.target : null;
      /* 点静音/跳过/接受召唤时不抢播，但保留监听，等下一次手势 */
      if (target && target.closest('#introMute, #introSkip, #introUnmute, #introAccept')) return;
      if (!isSoundEnabled()) return;
      if (!playing) {
        if (waitingEnter) return;
        disarmGestureAudio();
        startLobbyBgm();
        return;
      }
      const elapsedSec = Math.max(0, (performance.now() - startTs) / 1000);
      tryPlayBgm(elapsedSec);
      if (elapsedSec >= 1.4 && elapsedSec <= 3.9) {
        voiceFired = false;
        tryPlayVoice();
      }
    };
    window.addEventListener('pointerdown', kick, { capture: true, passive: true });
    window.addEventListener('keydown', kick, { capture: true });
    window.addEventListener('touchstart', kick, { capture: true, passive: true });
    gestureCleanup = () => {
      window.removeEventListener('pointerdown', kick, { capture: true });
      window.removeEventListener('keydown', kick, { capture: true });
      window.removeEventListener('touchstart', kick, { capture: true });
    };
  }

  function handleAudioBlocked() {
    armGestureAudio();
    /* 开场用“接受召唤”作为主要引导，底部解锁条不再抢戏 */
    if (playing && isSoundEnabled() && acceptBtn) acceptBtn.hidden = false;
  }

  function onKeyDown(e) {
    if (!playing || !waitingEnter) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      finish(true);
    }
  }

  function stopVoice() {
    if (voice) {
      try {
        voice.pause();
        voice.currentTime = 0;
      } catch {
        // ignore audio stop error
      }
    }
  }

  function stopBgm() {
    stopVoice();
    if (bgm) {
      try {
        bgm.pause();
        bgm.currentTime = 0;
      } catch {
        // ignore audio stop error
      }
    }
  }

  /** 页面关闭时彻底销毁音频元素，避免多页面重复播放 */
  function destroy() {
    playing = false;
    waitingEnter = false;
    disarmGestureAudio();
    window.removeEventListener('keydown', onKeyDown);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    stopBgm();
    if (bgm) {
      try {
        bgm.src = '';
        bgm.load();
      } catch {
        // ignore
      }
      bgm = null;
    }
    if (voice) {
      try {
        voice.src = '';
        voice.load();
      } catch {
        // ignore
      }
      voice = null;
    }
  }

  function pulseFlash(color = '#ffffff') {
    if (!flashEl) return;
    flashEl.style.background = color;
    flashEl.classList.remove('pop');
    void flashEl.offsetWidth;
    flashEl.classList.add('pop');
  }

  function shakeRoot() {
    root.classList.remove('shake');
    void root.offsetWidth;
    root.classList.add('shake');
  }

  function ensureAudio() {
    if (!bgm) {
      bgm = new Audio(BGM_URL);
      bgm.preload = 'auto';
      bgm.loop = true;
      bgm.volume = 0.78;
    }
    if (!voice) {
      voice = new Audio(VOICE_URL);
      voice.preload = 'auto';
      voice.volume = 1.0;
    }
  }

  function tryPlayBgm(offsetSec) {
    if (!isSoundEnabled()) return;
    ensureAudio();
    bgm.loop = true;
    try {
      if (typeof offsetSec === 'number') {
        bgm.currentTime = Math.max(0, offsetSec);
      }
      const p = bgm.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          disarmGestureAudio();
          if (unmuteBtn) unmuteBtn.hidden = true;
          if (acceptBtn) acceptBtn.hidden = true;
        }).catch(() => {
          handleAudioBlocked();
        });
      }
    } catch {
      handleAudioBlocked();
    }
  }

  function startLobbyBgm() {
    if (!isSoundEnabled()) return;
    ensureAudio();
    if (bgm.paused) {
      tryPlayBgm();
    }
  }

  function syncAudio(enabled, shouldPlayLobby = false) {
    updateMuteBtn();
    if (!enabled) {
      stopVoice();
      if (bgm) {
        try {
          bgm.pause();
        } catch {
          // ignore
        }
      }
      if (unmuteBtn) unmuteBtn.hidden = true;
      if (acceptBtn) acceptBtn.hidden = true;
      return;
    }
    /* 还没点“接受召唤”时不提前出声，等这一下点击再统一启动 */
    if (playing && waitingAccept) return;
    if (playing && !waitingEnter) {
      tryPlayBgm(Math.max(0, (performance.now() - startTs) / 1000));
    } else if (playing || shouldPlayLobby) {
      startLobbyBgm();
    }
  }

  function tryPlayVoice() {
    if (!isSoundEnabled() || voiceFired) return;
    voiceFired = true;
    ensureAudio();
    try {
      voice.currentTime = 0;
      const p = voice.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          handleAudioBlocked();
        });
      }
    } catch {
      handleAudioBlocked();
    }
  }

  /** 以 BGM 真实播放进度为主时钟，静音或自动播放受限时无缝回退到 performance.now() */
  function getElapsedSec() {
    const wallElapsed = Math.max(0, (performance.now() - startTs) / 1000);
    if (bgm && !bgm.paused && !bgm.ended && bgm.currentTime > 0) {
      if (wallElapsed > 20 && bgm.currentTime < 2) return wallElapsed;
      return bgm.currentTime;
    }
    return wallElapsed;
  }

  function renderAlert() {
    wallMounted = false;
    stageEl.innerHTML =
      '<div class="icScene icAlert">' +
      '<div class="icScanlines"></div>' +
      '<div class="icAlertBadge">// DEPLOY_ALERT · 1000M TO LAUNCH</div>' +
      '<div class="icAlertTitle">P0 BUG 正在逼近</div>' +
      '<div class="icAlertSub">被选中的发布者，请求全员支援——</div>' +
      '</div>';
    shakeRoot();
  }

  function renderSummon() {
    wallMounted = false;
    pulseFlash('#00f0ff');
    shakeRoot();
    tryPlayVoice();
    stageEl.innerHTML =
      '<div class="icScene icKey">' +
      '<img class="icKeyImg zoomIn" src="' +
      SUMMON_IMG +
      '" alt="TRAE 宝召唤集结" />' +
      '<div class="icHalftone"></div>' +
      '<div class="icVignette"></div>' +
      '<div class="icSummonCopy">' +
      '<span class="icSummonZh">集结，我的 TRAE 伙伴</span>' +
      '<strong class="icSummonEn">TO ME, MY TRAE FRIENDS!</strong>' +
      '</div>' +
      '</div>';
  }

  function mountStripWall() {
    if (wallMounted) return;
    wallMounted = true;
    const slotsHtml = ROLL_CALL.map((entry, idx) => {
      const ch = charMap.get(entry.id) || CHARACTERS[0];
      return (
        '<div class="icSlot" data-i="' +
        idx +
        '" style="--ic-accent:' +
        entry.accent +
        ';--ic-glow:' +
        entry.glow +
        '">' +
        '<div class="icSlotBg"></div>' +
        '<div class="icSlotLines"></div>' +
        '<div class="icSlotHero"><img src="' +
        ch.art +
        '" alt="' +
        entry.label +
        '" /></div>' +
        '<div class="icSlotBubble">' +
        '<span class="icSlotName">' +
        entry.label +
        ',</span>' +
        '<em class="icSlotReady">Ready!</em>' +
        '</div>' +
        '</div>'
      );
    }).join('');
    stageEl.innerHTML =
      '<div class="icScene icStripScene">' +
      '<div class="icStripWall">' +
      slotsHtml +
      '</div>' +
      '<div id="icCallout" class="icCallout" hidden></div>' +
      '</div>';
  }

  function revealRollSlot(index) {
    mountStripWall();
    const entry = ROLL_CALL[index];
    if (!entry) return;
    pulseFlash(entry.accent);
    shakeRoot();
    onWhoosh();
    const slots = stageEl.querySelectorAll('.icSlot');
    slots.forEach((slot, idx) => {
      slot.classList.toggle('active', idx === index);
      if (idx <= index) slot.classList.add('revealed');
    });
    const callout = stageEl.querySelector('#icCallout');
    if (callout) {
      callout.style.setProperty('--ic-accent', entry.accent);
      callout.style.setProperty('--ic-glow', entry.glow);
      callout.innerHTML =
        '<strong>' + entry.label + ',</strong> <em>Ready!</em>';
      callout.hidden = false;
      callout.classList.remove('pop');
      void callout.offsetWidth;
      callout.classList.add('pop');
    }
  }

  function renderBattle() {
    wallMounted = false;
    pulseFlash('#ffffff');
    shakeRoot();
    onWhoosh();
    stageEl.innerHTML =
      '<div class="icScene icKey icBattle">' +
      '<img class="icKeyImg zoomBattle" src="' +
      BATTLE_IMG +
      '" alt="TRAE 伙伴全员集结战斗状态" />' +
      '<div class="icHalftone"></div>' +
      '<div class="icVignette"></div>' +
      '<div class="icBattleCopy">' +
      '<span class="icBattleTag">TRAE FRIENDS // ASSEMBLED</span>' +
      '<strong>全员战斗就绪 · 冲刺上线最后一公里</strong>' +
      '</div>' +
      '</div>';
  }

  function renderBoss() {
    wallMounted = false;
    pulseFlash('#ff2a6d');
    shakeRoot();
    stageEl.innerHTML =
      '<div class="icScene icKey icBoss">' +
      '<img class="icKeyImg zoomSlow" src="' +
      BOSS_IMG +
      '" alt="P0 BUG 机械巨蛛" />' +
      '<div class="icHalftone red"></div>' +
      '<div class="icVignette red"></div>' +
      '<div class="icBossCopy">' +
      '<span class="icBossTag">// CRITICAL_THREAT · P0_BUG</span>' +
      '<strong>今晚……谁也别想准时上线。</strong>' +
      '</div>' +
      '</div>';
  }

  function renderPosterFusion() {
    wallMounted = false;
    pulseFlash('#ffffff');
    shakeRoot();
    onWhoosh();
    stageEl.innerHTML =
      '<div class="icScene icPoster">' +
      '<img class="icPosterBoss" src="' +
      BOSS_IMG +
      '" alt="" />' +
      '<div class="icPosterHeroesWrap">' +
      '<img class="icPosterHeroes" src="' +
      BATTLE_IMG +
      '" alt="" />' +
      '</div>' +
      '<div class="icPosterGlow"></div>' +
      '<div class="icPosterTitle">' +
      '<img src="' +
      TITLE_IMG +
      '" alt="发布大冒险 TRAE Ver." />' +
      '<span>DEPLOY LAST MILE · 1000M</span>' +
      '</div>' +
      '<button id="icEnterBtn" class="icPosterEnter" type="button" hidden>进入游戏</button>' +
      '</div>';
    const enterBtn = stageEl.querySelector('#icEnterBtn');
    if (enterBtn) {
      enterBtn.onclick = () => finish(true);
    }
  }

  function dispatchCue(cue) {
    switch (cue.type) {
      case 'alert':
        renderAlert();
        break;
      case 'summon':
        renderSummon();
        break;
      case 'roll':
        revealRollSlot(cue.index);
        break;
      case 'battle':
        renderBattle();
        break;
      case 'boss':
        renderBoss();
        break;
      case 'poster':
        renderPosterFusion();
        break;
      default:
        break;
    }
  }

  function enterWaitingState() {
    waitingEnter = true;
    waitingAccept = false;
    if (acceptBtn) acceptBtn.hidden = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (progressBar) {
      progressBar.style.transform = 'scaleX(1)';
    }
    stopVoice();
    if (skipBtn) skipBtn.hidden = true;
    if (unmuteBtn) unmuteBtn.hidden = true;
    if (acceptBtn) acceptBtn.hidden = true;
    const enterBtn = stageEl.querySelector('#icEnterBtn');
    if (enterBtn) {
      enterBtn.hidden = false;
      enterBtn.classList.add('show');
    }
  }

  function tick() {
    if (!playing || waitingEnter || waitingAccept) return;
    const elapsed = getElapsedSec();
    if (progressBar) {
      progressBar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, elapsed / TOTAL_SEC)) + ')';
    }
    while (nextCueIdx < CUE_TIMELINE.length && elapsed >= CUE_TIMELINE[nextCueIdx].at) {
      dispatchCue(CUE_TIMELINE[nextCueIdx]);
      nextCueIdx++;
    }
    if (elapsed >= TOTAL_SEC) {
      enterWaitingState();
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function finish(markSeen = true) {
    if (!playing) return;
    playing = false;
    waitingEnter = false;
    waitingAccept = false;
    window.removeEventListener('keydown', onKeyDown);
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    stopVoice();
    startLobbyBgm();
    disarmGestureAudio();
    if (markSeen) {
      try {
        localStorage.setItem(INTRO_SEEN_KEY, '1');
      } catch {
        // ignore storage failure
      }
    }
    root.classList.add('fadeOut');
    setTimeout(() => {
      root.hidden = true;
      root.classList.remove('fadeOut', 'shake');
      stageEl.innerHTML = '';
      wallMounted = false;
      if (skipBtn) skipBtn.hidden = false;
      if (unmuteBtn) unmuteBtn.hidden = true;
      if (acceptBtn) acceptBtn.hidden = true;
      onDoneCallback();
    }, 320);
  }

  function play() {
    if (playing) return;
    playing = true;
    waitingEnter = false;
    waitingAccept = true;
    voiceFired = false;
    wallMounted = false;
    nextCueIdx = 0;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    root.hidden = false;
    root.classList.remove('fadeOut');
    updateMuteBtn();
    if (skipBtn) skipBtn.hidden = false;
    if (unmuteBtn) unmuteBtn.hidden = true;
    if (acceptBtn) acceptBtn.hidden = false;
    window.addEventListener('keydown', onKeyDown);
    startTs = performance.now();
    if (progressBar) progressBar.style.transform = 'scaleX(0)';

    /* 先停住：只渲染第一幕，等“接受召唤”被点击后再启动整段动画与音频。
       等待期间先把 BGM / 人声缓冲好，点击后立刻出声不等待下载。 */
    ensureAudio();
    dispatchCue(CUE_TIMELINE[0]);
    nextCueIdx = 1;
  }

  /* 点“接受召唤”：这一刻同时满足浏览器的用户手势要求，音画一起启动 */
  function acceptSummon() {
    if (!playing || !waitingAccept) return;
    waitingAccept = false;
    if (acceptBtn) acceptBtn.hidden = true;
    disarmGestureAudio();
    startTs = performance.now();
    tryPlayBgm(0);
    rafId = requestAnimationFrame(tick);
  }

  updateMuteBtn();
  if (muteBtn) {
    muteBtn.onclick = () => {
      if (typeof options.onToggleSound === 'function') options.onToggleSound();
    };
  }
  if (skipBtn) {
    skipBtn.onclick = () => finish(true);
  }
  if (unmuteBtn) {
    unmuteBtn.onclick = () => {
      disarmGestureAudio();
      const elapsedSec = Math.max(0, (performance.now() - startTs) / 1000);
      tryPlayBgm(elapsedSec);
      if (elapsedSec >= 1.4 && elapsedSec <= 3.9) {
        voiceFired = false;
        tryPlayVoice();
      }
    };
  }
  /* 第一幕“接受召唤”：未点击前剧情与配乐都停在原地 */
  if (acceptBtn) {
    acceptBtn.onclick = acceptSummon;
  }

  return {
    isPlaying: () => playing,
    play,
    skip: () => finish(true),
    shouldAutoPlay: () => {
      try {
        return !localStorage.getItem(INTRO_SEEN_KEY);
      } catch {
        return false;
      }
    },
    startLobbyBgm,
    stopBgm,
    destroy,
    syncAudio,
  };
}
