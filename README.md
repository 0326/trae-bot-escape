<p align="center">
  <img src="web/assets/cover/cover.webp" alt="TRAE 宝在雨夜霓虹的数据赛道上奔跑，身后是追逐的 P1 BUG" width="760" />
</p>

<h1 align="center">发布大冒险 TRAE Ver.</h1>

<p align="center">P0 BUG 正在逼近，带 TRAE 宝跑完 1000 米发布赛道，完成上线前的最后一公里。</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg" /></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg" />
  <img alt="TRAE App Kit 0.1.0" src="https://img.shields.io/badge/TRAE%20App%20Kit-0.1.0-00f0ff.svg" />
</p>

<p align="center">
  <a href="#玩法">玩法</a> ·
  <a href="#角色">角色</a> ·
  <a href="#技术架构">技术架构</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#部署">部署</a> ·
  <a href="#mcp-工具">MCP 工具</a> ·
  <a href="#数据与反作弊">数据与反作弊</a> ·
  <a href="#许可证">许可证</a>
</p>

---

## 项目简介

「发布大冒险 TRAE Ver.」是一款跑在 [TRAE App](https://trae.ai) 里的赛博朋克跑酷小游戏：你化身天选程序员，操控 TRAE 宝在加班大道上躲避 P1 BUG、临时需求和俯身杆，一路收集 T 币（Token），冲刺 1000 米完成发布。撞上障碍会被扣 T 币、拉近身后 P0 BUG 的追击距离；到达终点即发布成功，成绩写入云端「大神榜」。

游戏以 TRAE App 的三种形态交付，共用同一套服务端规则与数据：

| 形态 | 入口 | 说明 |
| --- | --- | --- |
| Global 面板 | 宿主 `show_app` / 应用入口 | 全屏 Canvas 游戏 |
| 对话内联卡片 | `get_leaderboard`、`my_profile`、`claim_daily` | 榜单、档案、签到的紧凑结果卡 |
| 托管网页 | <https://traebot.traesite.cn> | 浏览器直接游玩，需 TRAE 账号登录 |

## 特性

- **完整跑酷玩法**：三车道换道、跳跃、俯身、弯道转向、P0 追击，10 个发布阶段逐级加速。
- **服务端权威结算**：开局签票、成绩校验、钱包扣费、角色归属全部在服务端完成，客户端无法自报成绩。
- **可玩的经济系统**：入场费、局内 T 币消耗、每日签到、角色解锁、付费复活与通关奖励闭环。
- **云端大神榜**：前 100 名 + 本人名次，展示真实头像，按「进度 → 剩余 T 币 → 上榜时间」排序。
- **8 位角色（7 位可解锁）**：不同速度、消耗、护盾、磁铁与连击加成；克劳德每用一局即封禁，需申诉解封。
- **双端一致的工具层**：宿主走 MCP `callTool`，网页走同源 `POST /api/tool/:name`，复用同一批工具与身份上下文。
- **反作弊**：票据一次性消费、服务端计时、速度/Token/完美操作/阶段上限校验、开局频控。
- **氛围细节**：漫画开场、实时合成音效、撞击数值飘字、终点直道与庆祝彩带。

## 玩法

### 目标

在 **1000 米** 的发布赛道上推进进度。全程分 **10 个阶段**，每个阶段 100 米，每进入下一阶段基础推进速度提升 20%。进度到达 1000 米即发布成功。

### 操作

| 操作 | 键盘 | 触屏 |
| --- | --- | --- |
| 左右换道 | `←` `→` / `A` `D` | 左右滑动，或轻点对应半屏 |
| 跳跃 | `↑` / `W` | 上滑或轻点 |
| 俯身 | `↓` / `S` | 下滑 |
| 弯道转向 | 转向牌亮起时再按一次同方向键 | 向指定方向滑动 |
| 暂停 / 继续 | `空格`（`P`、`Esc` 亦可） | 右上角暂停键 |

首次点击「开始发布」会弹出一次操作指南，确认后才入局；之后可通过右下角帮助按钮随时查看。

### 障碍与判定

| 障碍 | 应对 | 撞击后果 |
| --- | --- | --- |
| **P0 BUG**（身后追击） | 无法攻击，只能拉开距离 | 追上即发布失败 |
| **P1 BUG** | 跳跃 | −10 T 币，追击距离 −4.3m，连击清零 |
| **临时需求**（箱子 / 堆叠） | 换道绕开 | −10 T 币，追击距离 −4.3m |
| **俯身杆** | 下滑通过 | −10 T 币，追击距离 −4.3m |
| **断连**（缺口） | 跳跃 | −10 T 币，追击距离 −5m |
| **弯道** | 按转向提示操作 | 错过会偏离发布通道 |

护盾可抵挡一次拦截；跳跃滞空期间不会判定地面障碍。若撞击后 T 币归零或追击距离归零，本局立即结束（此时可以花 50 T 币复活）。

### 道具与增益

| 拾取物 | 效果 |
| --- | --- |
| T 币 | +1，并累积连击 |
| 护盾 | 抵挡一次拦截；已有护盾时折算为 +5 T 币 |
| 磁铁 | 5 秒内自动吸附附近 T 币 |
| 加速 | 短时冲刺，并瞬间推进一小段距离 |
| 穿环 | +5 T 币 |
| 完美擦过 | +2 T 币（贴着障碍通过） |
| 连击 | 每次连击按角色加成 +3 T 币（豆包姐为 +10） |

### Token 经济

| 事件 | 数值 |
| --- | --- |
| 新账号初始钱包 | 100 T 币 |
| 每局入场费 | −50 T 币 |
| 局内初始 T 币 | 50 |
| 局内每秒消耗 | −3（受角色消耗倍率影响） |
| 每次撞击 | −10 |
| 付费复活 | −50 |
| 完成 1000m 额外奖励 | +50 |
| 每日签到 | +50（每天一次，保留最近 14 天记录） |
| 结算入账 | 本局剩余 T 币全额回到钱包，通关再叠加奖励 |

暂停期间不消耗 T 币。钱包是账号级余额，与单局剩余 T 币是两套数值。

### 结算与大神榜

服务端按「发布进度降序 → 剩余 T 币降序 → 上榜时间升序」维护每人最好成绩，榜单展示前 100 名，并返回当前账号的名次与最好成绩。成绩必须凭 `start_run` 签发的一次性票据提交，票据绑定账号、只能用一次。

## 角色

| 角色 | id | 解锁价格 | 技能 | 速度 | T 币消耗 |
| --- | --- | ---: | --- | ---: | ---: |
| TRAE宝免费版 | `trae` | 免费 | — | ×1 | ×1 |
| 开飞机的 TRAE 宝 | `jet` | 200 | 双倍推进速度 | ×2 | ×1.5 |
| 开贝塔的 TRAE 宝 | `beta` | 200 | 每局可花 50 T 币复活一次 | ×1 | ×1 |
| 豆包姐 | `doubao` | 150 | 连击奖励 +10 | ×1 | ×1 |
| SEED娘 | `seed` | 150 | 开局自带磁铁吸附 | ×1 | ×1 |
| 迪普西克 | `deepseek` | 200 | T 币消耗减半 | ×1 | ×0.5 |
| 小龙娘 | `gpt` | 250 | 速度 ×1.5，自带护盾 ×1 | ×1.5 | ×1 |
| 克劳德 | `claude` | 300 | 速度 ×2，自带护盾 ×1，无视 P1 BUG 与临时需求 | ×2 | ×1 |

**克劳德的特殊规则**：每使用一局，账号即被封禁；被封禁后可通过「一键申诉」提交记录，只有管理员账号能看到申诉看板并解封。解封后可以再次使用，但**每用一次仍会重新封禁一次**。

## 技术架构

```
TRAE 宿主（Global 面板 / 对话卡片）
        │  MCP callTool
        ▼
defineApp 工具层（server/main.ts）
        │  shared/config 规则 · 托管数据库（PostgREST）
        ▲
        │  POST /api/tool/:name（同源 HTTP）
浏览器 / 托管网页（web/main.ts + game.js）
```

- **一份规则，两端执行**：`shared/config.ts` 是玩法数值的唯一来源，客户端表现与服务端校验共用，避免两边漂移。
- **身份只信任请求上下文**：账号来自 `getTraeContext().user`，不接受前端传入的 uid；网页版未登录时工具返回 `401 login_required`。
- **网页版复用工具层**：`POST /api/tool/:name` 直接调用同一批 `toolMap`，身份仍由服务端会话决定。
- **前端按域拆分**：游戏逻辑拆到 `web/game/`（场景、角色、大厅、音效、特效），样式拆到 `web/styles/*.css`；`gen-assets` 生成样式包后由 `web/main.ts` 注入。
- **静态资源自交付**：`scripts/gen-assets.mjs` 把 `web/assets` 内嵌进 `server/asset-files.ts`，托管函数通过 `/assets/*` 返回并支持 Range；新增图片或修改样式后都要重新生成。

### 目录结构

```
.
├── server/
│   ├── main.ts          # defineApp、12 个业务工具、路由与 MCP 注册
│   ├── scores.ts        # 票据、成绩提交、榜单与名次查询
│   ├── profiles.ts      # 账号档案读写与进程内互斥
│   ├── appeals.ts       # 克劳德封禁申诉
│   ├── anticheat.ts     # 服务端成绩校验规则
│   └── asset-files.ts   # 由脚本生成的静态资源表
├── shared/
│   ├── config.ts        # 玩法数值、经济、角色、校验上限
│   └── schema.ts        # zod schema、初始状态与工具出入参
├── web/
│   ├── game.js          # 游戏启动、状态机与 UI 编排
│   ├── game/            # 跑酷子模块：场景、角色、大厅、音效、特效、常量
│   ├── intro.js         # 漫画开场与「接受召唤」
│   ├── cards.ts         # 对话内联卡片渲染
│   ├── main.ts          # mountApp、宿主/网页桥接与登录探测
│   ├── index.html       # 页面骨架
│   ├── styles/          # 按域拆分的 CSS；bundle.js 由脚本生成
│   └── assets/          # 图片、字体、音频（构建时内嵌）
├── scripts/
│   ├── build.mjs        # 统一构建入口
│   └── gen-assets.mjs   # 资源表与样式包生成
├── skills/              # 给 Agent 的业务路由与话术约束
├── package/             # MCP / 能力包声明（其余文件为生成物）
├── trae-app.json        # 本地应用资料
├── trae-app.structure.json
└── dist/                # 构建输出，请勿手改
```

## 快速开始

### 环境要求

- Node.js **>= 20**，npm >= 10
- TRAE 客户端（运行与本地预览）
- 已注册的 TRAE App 与托管数据库（服务端能力需要）

### 安装与构建

```bash
git clone https://github.com/0326/trae-bot-escape.git
cd trae-bot-escape
npm ci
npm run check   # lint + typecheck + 结构检查
npm run build   # 生成资源表、lint、typecheck、产出 dist/
```

### 在 TRAE 中运行

在 TRAE 客户端里用 App Dev 打开本工程（`npx trae-app dev`）即可预览：

- 对话里问「打开发布大冒险」，宿主调用 `show_app`，在右侧 Global 面板进入游戏。
- 让 Agent 查榜、查档案、签到时，结果以对话内联卡片呈现。
- 游戏仅在 Global 面板与网页入口启动；内联卡片模式不会启动 Canvas。

> 若只是修改后端工具，可用 `npm run build` 后按部署流程发到托管环境验证，无需本地常驻服务。

## 部署

本项目以 hosted（function-web）方式部署，资源与工具由同一个函数进程提供。发布前需要准备：

1. 已登记的 TRAE App（`app_id`）与默认部署目标。
2. 托管数据库绑定：运行时环境变量 `TRAE_MANAGED_DATABASES`（由平台注入，不要写进仓库）。
3. 能力包声明：`package/.mcp.json` 中的 MCP 地址使用 `${traeapp.hostname}` 由平台注入域名。

准备发布产物：

```bash
npm run prepare:release -- /tmp/trae-bot-release --app-id <APP_ID>
```

该命令会重新构建，并产出：

```
/tmp/trae-bot-release/
├── upload/          # 待上传的函数包（package.zip、manifest.json、public/）
├── metadata/        # 私有能力快照，不要放进公开目录
└── source/          # 可读源码副本，便于排查
```

随后通过 TRAE Developer Kit 上传并部署：`sources upload` → `deploy`（`--wait`）→ 回读 `apps get` 确认 `current_release.is_current`、`entry.availability` 与 `deployment.availability` 均为就绪。`prepare:release` 只负责产出，不上传、不发布。

## MCP 工具

宿主与网页共用以下业务工具（网页通过 `/api/tool/:name` 调用）；`show_app` 仅宿主可用，用于打开 Game 面板：

| 工具 | 说明 | 只读 |
| --- | --- | --- |
| `current_user` | 读取当前登录的 TRAE 账号 | ✓ |
| `start_run` | 校验角色与封禁状态、扣 50 T 币入场费、签发一次性票据 | |
| `revive_run` | 花 50 T 币复活当前对局（票据须属于本人且未结算） | |
| `claim_daily` | 每日签到领 50 T 币（内联卡片） | |
| `buy_character` | 用 T 币解锁角色 | |
| `get_leaderboard` | 前 100 名榜单 + 本人名次（内联卡片） | ✓ |
| `submit_score` | 凭票据提交成绩，服务端校验后更新最好成绩 | |
| `my_profile` | 个人档案：最好成绩、场次、T 币、角色、签到（内联卡片） | ✓ |
| `player_flags` | 克劳德封禁 / 解封状态与管理员标记 | ✓ |
| `appeal_claude` | 提交克劳德封禁申诉 | |
| `list_appeals` | 管理员查看申诉列表 | ✓ |
| `resolve_appeal` | 管理员通过申诉并解封 | |
| `create_share` | 生成分享：`kind=run` 按本局票据、`kind=lobby` 用大厅名片 | |
| `show_app` | 打开 Global 全屏游戏面板 | |

工具失败时会返回 `accepted: false` / `ok: false` 并带 `reason`（部分校验直接抛错，错误消息同名）。常见值：`run_not_found`、`run_already_used`、`run_owner_mismatch`、`insufficient_tokens`、`character_locked`、`claude_banned`、`rate_limited`。

## HTTP 接口

| 方法与路径 | 用途 |
| --- | --- |
| `POST /api/tool/:name` | 网页版调用服务端工具，Body 为 `{ "arguments": { ... } }`；仅接受 JSON，未登录返回 401 |
| `GET /api/me` | 当前账号信息 |
| `GET /api/leaderboard` | 榜单与本人名次（未登录时 `self` 为 null） |
| `GET /avatar?url=` | 头像同源代理，仅放行 `byteacctimg.com` 的 `/img/user-avatar/` |
| `GET /assets/*` | 内嵌静态资源，支持 Range 与 1 小时缓存 |
| `GET /share/<share_id>` | 公开分享页（服务端直出 HTML，含 OG 预览信息，未登录可访问） |
| `GET /package/index.json`、`GET /package/<sha256>.zip` | 能力包（交给宿主声明 MCP / Skill） |
| `/__trae_mcp`（平台提供） | MCP 端点，地址在 `package/.mcp.json` 中声明 |

网页登录由平台路由 `/__trae_app_oauth/login?return_to=...` 完成，登录态保存在 `__Host-*` 会话 Cookie 中；应用代码只判断是否需要登录，不处理凭据。

## 数据与反作弊

### 数据表

托管数据库按 alias `primary` 访问，使用 PostgREST 风格 REST 接口。运行时需要以下表：

| 表 | 关键字段 | 用途 |
| --- | --- | --- |
| `profiles` | `user_id`(PK)、`data`(jsonb)、`updated_at` | 账号档案：钱包、角色、签到、封禁状态 |
| `runs` | `run_id`(PK)、`user_id`、`started_at`、`used`、`overtime`、`distance`、`tokens`、`perfects`、`stages`、`elapsed`、`character`、`finished_at` | 开局票据与服务端计时；结算后回填本局成绩，供分享读取 |
| `best_scores` | `user_id`(PK)、`nickname`、`avatar`、`distance`、`tokens`、`perfects`、`stages`、`updated_at` | 大神榜与最好成绩 |
| `overtime_scores` | 同 `best_scores` | 加班卷王榜，距离以整数米存储 |
| `shares` | `share_id`(PK)、`user_id`、`kind`、`mode`、`run_id`、`rank`、`nickname`、`snapshot`(jsonb)、`created_at` | 分享快照：单局战报与大厅名片，链接只暴露快照内容 |
| `claude_appeals` | `id`、`user_id`、`nickname`、`reason`、`status`、`created_at`、`resolved_at` | 克劳德封禁申诉 |

### 无限加班

部署前在托管 PostgreSQL 执行一次 [scripts/overtime.sql](scripts/overtime.sql)，确保服务端数据库角色可读写新表。老票据默认为经典模式。首通 1000 米后，开局传 `overtime: true` 进入无限加班，同样的参数可用于 `get_leaderboard`。每 100 米折算 1 小时，速度在第十阶段封顶。加班卷王榜依次按距离、完美操作、剩余 T 币降序和上榜时间升序排列。运行 `node --test scripts/test-overtime.mjs` 可离线验证。

### 分享

部署前执行一次 [scripts/shares.sql](scripts/shares.sql)。结算面板的「分享这一版战报 / 分享这次加班」与大厅的分享按钮都会调用 `create_share`：单局分享按 `runs` 里已回填的成绩生成快照（同一局重复分享复用同一链接），大厅名片每个账号固定一条、重新分享就地更新。分享链接指向公开页 `/share/<share_id>`，只展示昵称、模式、成绩与角色，不含 uid、钱包与封禁信息，好友无需登录即可查看。每 10 分钟最多生成 20 次分享快照，运行 `node --test scripts/test-share.mjs` 可离线验证。

> `shares` 与 `overtime_scores` 都不要开启 row level security：服务端使用托管数据库运行时 token，它既不是表所有者也没有对应 policy，开 RLS 会让写入直接返回 403。

### 校验规则

`server/anticheat.ts` 只依赖票据签发时间与 `shared/config.ts`，客户端上报的每个数字都必须落在规则区间内：

| reason | 含义 |
| --- | --- |
| `run_too_short` / `run_too_long` | 局时长 < 1.5s 或经典模式 > 900s |
| `elapsed_mismatch` | 客户端上报时长比服务端墙钟还长 12s 以上（暂停、切后台导致更短不算异常） |
| `distance_impossible` | 经典模式距离超过 1000m |
| `speed_impossible` | 距离超出该角色在该时长内的物理上限（或低于下限） |
| `tokens_impossible` | 剩余 T 币超过按赛道投放、连击、穿环、护盾与完美操作推算的上限 |
| `perfects_impossible` / `stages_impossible` | 完美操作或阶段索引超出合理范围 |
| `rate_limited` | 10 分钟内开局超过 40 次 |

票据消费是原子的：只有 `used=false` 且归属匹配时才会置为 `used=true`，避免并发重复结算。

## 配置

玩法与经济的唯一事实来源是 [`shared/config.ts`](shared/config.ts)，修改后客户端与服务端同时生效：

| 配置 | 说明 |
| --- | --- |
| `GAME_CONFIG` | 目标距离、阶段数、初速与加速、单局时长上下限、校验容差 |
| `ECONOMY` | 初始钱包、入场费、复活价、签到奖励、通关奖励 |
| `CHARACTER_PRICES` / `CHARACTER_STATS` | 角色价格与服务端校验数值（须与 `web/assets.js` 一致） |
| `BAN_ONCE_CHARACTER` | 使用即封禁的角色（`claude`） |
| `ADMIN_UID` | 默认管理员 uid，可用环境变量 `ADMIN_UID` 覆盖 |

运行时环境变量：

| 变量 | 说明 |
| --- | --- |
| `TRAE_MANAGED_DATABASES` | 托管数据库绑定，`version: 1`，包含 alias `primary` 的 `url` / `anon_key` / `token`；由平台注入 |
| `ADMIN_UID` | 可选，覆盖申诉看板的管理员账号 |
| `PORT` | 托管启动脚本监听端口，默认 `8000` |

## 质量检查

```bash
npm run lint       # ESLint（js/mjs/cjs/ts/tsx/mts/cts）
npm run typecheck  # tsc --noEmit
npm run check      # lint + typecheck + trae-app check
npm run build      # 完整构建
```

当前以静态检查与端内手工验收为主，尚未引入自动化测试。修改玩法数值、工具出入参或 UI 元数据后，建议回归：开局扣费、撞击扣分与追击、复活、结算上榜、签到、角色解锁、克劳德封禁与申诉。

## 已知限制

- `withProfileLock` 与 `activeRuns` 是进程内状态：多实例或冷启动后会丢失对局上下文，缺失角色/复活信息时按最高倍率与默认连击上限校验，部分作弊校验会比单实例更宽松。
- 名次查询优先用 PostgREST `count=exact` 的 HEAD 请求，失败时回退扫描前 1000 名。
- 旧成绩缺少头像时，榜单回退显示昵称首字。
- 头像代理只允许 `byteacctimg.com` 的固定路径，其他图源会显示占位。

## 贡献

欢迎提交 Issue 与 Pull Request：

1. Fork 仓库并从 `main` 拉出功能分支。
2. 保持改动聚焦，提交前运行 `npm run check`。
3. 玩法数值只改 `shared/config.ts`；角色属性同时更新 `web/assets.js` 与 `CHARACTER_STATS`。
4. 新增图片放到 `web/assets/`、样式改 `web/styles/*.css` 后运行 `npm run assets`；不要手改 `server/asset-files.ts` 与 `web/styles/bundle.js`（都是生成物）。
5. 工具名、`ui://` 资源标识、Global 元数据与 `trae-app.structure.json` v1 字段属于稳定契约，改动需说明兼容性。
6. 若调整工具行为或话术，请同步更新 `skills/trae-bot-escape/SKILL.md`。

**安全**：请勿提交数据库凭据或会话信息；发现安全问题请先通过 Issue 描述影响范围，不要在公开渠道贴出可利用细节。

## 许可证

本项目基于 [Apache License 2.0](LICENSE) 开源。

游戏中的第三方产品名称（TRAE、Claude、GPT、DeepSeek、豆包等）仅用于剧情玩梗与角色命名，相关商标归各自所有者，本项目与上述产品官方无隶属或背书关系。
