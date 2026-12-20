/**
 * 公开分享页：服务端直出 HTML，供好友在任意浏览器/IM 内打开。
 * 页面不含 uid、钱包、封禁等账号信息，只展示快照里的公开战绩。
 */
import type { ShareSnapshot } from '../shared/schema.js';
import { CHARACTER_LOOKS } from '../shared/config.js';

type RenderInput = {
  snapshot: ShareSnapshot;
  url: string;
  texts: string[];
  escape: (value: string) => string;
  origin: string;
};

function hours(distance: number): string {
  const value = Math.max(0, distance) / 100;
  return value.toFixed(1).replace(/\.0$/, '');
}

function clock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return total + ' 秒';
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return rest ? `${minutes} 分 ${rest} 秒` : `${minutes} 分钟`;
}

const STYLE = `
  *{box-sizing:border-box;margin:0;padding:0}
  :root{color-scheme:dark}
  body{min-height:100vh;background:
    radial-gradient(120% 80% at 50% -10%,#3b1a6d 0%,#150a2b 46%,#0a0614 100%);
    color:#f3ecff;font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
    display:flex;justify-content:center;padding:32px 18px 48px}
  .wrap{width:min(520px,100%);display:flex;flex-direction:column;gap:18px}
  .badge{align-self:flex-start;font:600 12px/1 ui-monospace,SFMono-Regular,Menlo,monospace;
    letter-spacing:.18em;color:#b7f7ff;border:1px solid #33e1ff55;background:#0ff3;
    padding:8px 12px;border-radius:999px;text-transform:uppercase}
  .badge.night{color:#ffc4ec;border-color:#ff57bd66;background:#ff57bd1f}
  .card{position:relative;border-radius:26px;padding:26px 24px;
    background:linear-gradient(160deg,#ffffff14,#ffffff05 58%,#ffffff02);
    border:1px solid #ffffff1f;box-shadow:0 24px 60px #00000066,inset 0 1px 0 #ffffff26;
    overflow:hidden}
  .card::after{content:"";position:absolute;inset:auto -30% -60% -30%;height:70%;
    background:radial-gradient(circle at 50% 0%,#7b5cff55,transparent 70%);pointer-events:none}
  .kicker{font:600 12px/1.4 ui-monospace,Menlo,monospace;letter-spacing:.16em;color:#9d8fd6;text-transform:uppercase}
  .hero{display:flex;align-items:flex-end;gap:10px;margin:14px 0 4px}
  .hero b{font-size:clamp(46px,13vw,68px);line-height:.92;letter-spacing:-.02em;
    background:linear-gradient(180deg,#fff,#ffd9f0 60%,#8fe8ff);-webkit-background-clip:text;
    background-clip:text;color:transparent}
  .hero span{font-size:18px;color:#c3b6ee;padding-bottom:8px}
  .clear{display:inline-flex;align-items:center;gap:6px;margin-top:6px;padding:6px 12px;
    border-radius:999px;background:#00f0ff1f;color:#9ef4ff;border:1px solid #00f0ff4d;
    font-size:13px;font-weight:600}
  .fail{background:#ff2a6d1f;color:#ffb4c9;border-color:#ff2a6d5c}
  .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:20px}
  .stats div{padding:12px;border-radius:16px;background:#ffffff0d;border:1px solid #ffffff14;text-align:center}
  .stats b{display:block;font-size:19px;letter-spacing:-.01em}
  .stats span{display:block;margin-top:4px;font-size:11px;color:#9c92c6}
  .who{display:flex;align-items:center;gap:12px;margin-top:20px}
  .who img{width:58px;height:58px;border-radius:16px;object-fit:cover;background:#1b1030;border:1px solid #ffffff1f}
  .who .txt{display:flex;flex-direction:column;gap:3px}
  .who .name{font-weight:700;font-size:16px}
  .who .char{font-size:12px;color:#a99ce0}
  .say{margin-top:20px;padding:16px;border-radius:18px;background:#0d0722cc;border:1px solid #ffffff12;
    font-size:14px;line-height:1.75;color:#ded6ff;white-space:pre-wrap;word-break:break-word}
  .cta{display:flex;flex-direction:column;gap:10px;margin-top:8px}
  .cta a{display:flex;align-items:center;justify-content:center;gap:8px;height:54px;border-radius:18px;
    font-weight:800;font-size:16px;text-decoration:none;color:#160a2b;
    background:linear-gradient(135deg,#fcee0a,#ffb100);box-shadow:0 12px 30px #fcee0a33}
  .cta a.ghost{color:#e7dbff;background:#ffffff0f;border:1px solid #ffffff26;box-shadow:none;font-weight:700}
  .foot{text-align:center;font-size:12px;color:#7d73a8;line-height:1.8}
  .foot b{color:#b9aee6;font-weight:600}
  @media (max-width:420px){.stats b{font-size:17px}}
`;

function numberBlock(snapshot: ShareSnapshot) {
  if (snapshot.kind === 'lobby') {
    return {
      badge: 'PLAYER CARD // 双榜档案',
      night: false,
      kicker: `// RELEASE_ADVENTURE · ${snapshot.nickname}`,
      value: String(snapshot.distance),
      unit: 'm',
      status: snapshot.cleared ? '最后一公里已跑完' : '还没跑完 1000 米',
    };
  }
  if (snapshot.mode === 'overtime') {
    return {
      badge: 'NIGHT SHIFT // ∞',
      night: true,
      kicker: '// OVERTIME_RECORD · 100M = 1H',
      value: hours(snapshot.distance),
      unit: '小时',
      status: snapshot.rank ? `加班卷王榜第 ${snapshot.rank} 名` : '加班卷王榜 · 暂未上榜',
    };
  }
  if (snapshot.cleared) {
    return {
      badge: 'RELEASE // 1000M',
      night: false,
      kicker: '// DEPLOY_COMPLETE · 最后一公里',
      value: '1000',
      unit: 'm',
      status: snapshot.rank ? `发布大神榜第 ${snapshot.rank} 名` : '发布大神榜 · 暂未上榜',
    };
  }
  return {
    badge: 'RELEASE // FAILED',
    night: false,
    kicker: '// DEPLOY_FAILED · BUG_WIN',
    value: String(Math.round(snapshot.distance)),
    unit: '/ 1000 m',
    status: `距离上线还差 ${Math.max(0, 1000 - Math.round(snapshot.distance))} 米`,
  };
}

export function renderSharePage(input: RenderInput): string {
  const { snapshot, texts, escape, origin } = input;
  const head = numberBlock(snapshot);
  const night = head.night || snapshot.mode === 'overtime';
  const mode = snapshot.mode === 'overtime' ? 'overtime' : 'classic';
  const target = `${origin}/?from=share&mode=${mode}`;
  const say = (texts[0] ?? '').replace(input.url, '').trim();
  const statList =
    snapshot.kind === 'lobby'
      ? [
          ['加班最佳', hours(snapshot.overtimeBest ?? 0) + ' h'],
          ['完美操作', String(snapshot.perfects)],
          ['卷王榜', snapshot.overtimeRank ? '第 ' + snapshot.overtimeRank : '未上榜'],
        ]
      : snapshot.mode === 'overtime'
        ? [
            ['剩余 T币', String(snapshot.tokens)],
            ['完美操作', String(snapshot.perfects)],
            ['本局时长', clock(snapshot.elapsed)],
          ]
        : [
            ['剩余 T币', String(snapshot.tokens)],
            ['完美操作', String(snapshot.perfects)],
            ['本局用时', clock(snapshot.elapsed)],
          ];
  const ogTitle = `${snapshot.nickname} · ${head.value}${head.unit} | 发布大冒险 TRAE Ver.`;
  const ogDesc = say.split('\n')[0].slice(0, 120);
  const cardImage = `${origin}/assets/cover/cover.webp`;
  const skin = CHARACTER_LOOKS[snapshot.character]?.card ?? 'trae-runner';
  const characterImage = `${origin}/assets/skins/${escape(skin)}-card.webp`;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${escape(ogTitle)}</title>
<meta name="description" content="${escape(ogDesc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${escape(ogTitle)}">
<meta property="og:description" content="${escape(ogDesc)}">
<meta property="og:url" content="${escape(input.url)}">
<meta property="og:image" content="${escape(cardImage)}">
<meta name="twitter:card" content="summary_large_image">
<style>${STYLE}</style>
</head>
<body>
<main class="wrap">
  <div class="badge${night ? ' night' : ''}">${escape(head.badge)}</div>
  <section class="card">
    <p class="kicker">${escape(head.kicker)}</p>
    <div class="hero"><b>${escape(head.value)}</b><span>${escape(head.unit)}</span></div>
    <div class="clear${snapshot.mode === 'classic' && !snapshot.cleared ? ' fail' : ''}">${escape(head.status)}</div>
    <div class="stats">
      ${statList.map(([label, value]) => `<div><b>${escape(value)}</b><span>${escape(label)}</span></div>`).join('')}
    </div>
    <div class="who">
      <img src="${characterImage}" alt="${escape(snapshot.characterName)}" loading="lazy">
      <div class="txt">
        <span class="name">${escape(snapshot.nickname)}</span>
        <span class="char">出战角色 · ${escape(snapshot.characterName)}</span>
      </div>
    </div>
    <p class="say">${escape(say)}</p>
  </section>
  <div class="cta">
    <a href="${escape(target)}">我也要跑这一版</a>
    <a class="ghost" href="${escape(`${origin}/`)}">先看看这是什么游戏</a>
  </div>
  <p class="foot">《发布大冒险 TRAE Ver.》<br><b>只要跑得够快，BUG 就追不上我。</b></p>
</main>
</body>
</html>`;
}

export function renderMissingPage(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>分享不存在 | 发布大冒险 TRAE Ver.</title>
<style>${STYLE}</style>
</head>
<body>
<main class="wrap">
  <div class="badge">404 // SHARE_NOT_FOUND</div>
  <section class="card">
    <p class="kicker">// SHARE_GONE</p>
    <div class="hero"><b>404</b><span>战报已下线</span></div>
    <p class="say">这条分享可能已过期或被删除了。\n去游戏里跑一版，自己发一条新的战报吧。</p>
  </section>
  <div class="cta"><a href="/">回游戏大厅</a></div>
  <p class="foot">《发布大冒险 TRAE Ver.》<br><b>只要跑得够快，BUG 就追不上我。</b></p>
</main>
</body>
</html>`;
}
