# SummerDay — Commercial Product Specification & Agent Execution Contract (`agent.md`)

> 上线后的配置以 [README](./README.md) 为准。隐私设计已收紧，公开 Pages 只部署空骨架与示例。个人数据由本机或私有仓库生成，私有仓库通过授权 API 读取，不发布为 Pages。仓库令牌默认只保存在页面内存中。DeepSeek 默认调用名为 `deepseek-flash`。

> **SummerDay** 是一款面向深度内容消费者的开源、商业化质感 **AI 每日订阅信息流（Feed）与晨报产品**。
> 它聚合 **小宇宙播客** 与 **B站博主** 的最新内容，通过分层字幕/音频转写与大语言模型深度提炼，在 GitHub Pages 上呈现类 B站动态页的精致三栏 Feed 流与「今日 AI 晨报」，并支持网页端在线订阅导入、即时全文搜索与零后端隐私隔离自部署。
>
> **开源仓库**：`https://github.com/HexWillAppear/SummerDay.git`

---

## 1. 产品定位与商业化设计原则

### 1.1 目标痛点
1. **长内容消费成本高**：晨间播客（30~60 分钟）和 B站深度长视频（15~90 分钟）信息密度高，通勤与工作间隙难以完整听完或看完。
2. **多平台动态割裂**：小宇宙与 B站分属独立生态，缺少统一的「今日动态 Feed 流」与跨平台全文搜索能力。
3. **开源抓取工具的隐私与运维痛点**：传统开源脚本常把个人订阅和密钥写死在仓库里，或强依赖自建服务器，难以面向普通用户开箱即用。

### 1.2 核心产品亮点
- **零后端成本 + 彻底隐私隔离**：采用 `GitHub Template + Private/Personal Repo 自部署` 架构；开源仓库 `SummerDay` 永远保持零密钥、零私人订阅；新用户首次打开页面即进入清爽引导页（提示添加第一位博主开始使用），并支持一键加载纯前端内置中性 Demo 数据 3 秒体验完整效果。
- **贴合真实供给作息的错峰刷新**：针对「B站博主普遍在凌晨 00:00 附近更新」与「小宇宙早播客在 07:00~08:30 更新」的节奏，配置北京时间三档错峰定时刷新（`01:15`、`08:45`、`20:45` UTC+8），避开 GitHub Actions 整点队列拥堵。
- **商业级「渐进式阅读」与每日 AI 晨报**：Feed 卡片默认只呈现高信噪比的「一句话 TL;DR + 3~5 条核心要点 + 标签 + 数据源质量徽章（官方字幕 / 全文转录 / 简介解析）」，点击展开精读抽屉查看「可空降时间戳的章节大纲 + 金句与关键数据 + 原始简介」；顶部自动聚合当日跨源「今日 AI 晨报」。
- **类 B站动态页的现代体验**：三栏响应式布局 + 顶部圆形博主更新头像栏 + `Ctrl/Cmd + K` 毫秒级中文模糊搜索 + 智能链接解析/多行批量/JSON & OPML 导入导出 + 网页端绑定 GitHub PAT 直接更新订阅并触发 Actions 同步 + 浅色/深色主题切换。
- **可选零负担晨报推送**：每日早报生成后，如配置了 Webhook Secret（支持飞书 / 钉钉 / 企业微信 / Bark / Telegram / 通用 Webhook），自动推送今日提要与页面直达链接；未配置则静默跳过。

---

## 2. 系统总体架构

```text
┌────────────────────────────────────────────────────────────────────────────┐
│                     GitHub Actions (Automated Engine)                      │
│  Cron (UTC+8): 01:15 (B站深夜档) / 08:45 (早播客+晨报档) / 20:45 (晚间补漏)  │
│  Trigger: schedule | workflow_dispatch (Web UI 触发) | push                │
├────────────────────────────────────────────────────────────────────────────┤
│  1. Config Loader (Secrets SUBSCRIPTIONS_JSON > config/subscriptions.json) │
│  2. Plugin Adapters: XiaoyuzhouAdapter | BilibiliAdapter (+ extensible)    │
│  3. Tiered Transcript Extractor:                                           │
│       - B站: WBI + SESSDATA 官方 AI/CC 字幕 -> 可选 Audio ASR -> 简介降级    │
│       - 小宇宙: __NEXT_DATA__ Shownotes + 可选云端 ASR -> 简介优雅降级       │
│  4. OpenAI-Compatible LLM Summarizer (结构化 JSON 卡片 + 今日 AI 晨报)       │
│  5. Incremental Storage: ID 去重 + 30天热 feed.json + 按月归档 archive/     │
│  6. Optional Webhook Notifier (飞书 / 钉钉 / 企微 / Bark / Telegram)        │
└──────────────────────────────────┬─────────────────────────────────────────┘
                                   │ Vite Build & Deploy (Static Bundle)
                                   ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                   GitHub Pages (React + Vite + Tailwind)                   │
│  - 三栏 B站动态式 Feed UI (浅色/深色主题, 移动端自适应)                       │
│  - Fuse.js 全局即时搜索 (Ctrl+K) + 多维筛选 (博主/平台/标签/未读/收藏)        │
│  - 渐进式卡片 + 精读详情抽屉 (支持 B站 ?t=seconds 时间轴空降)                 │
│  - 添加/导入订阅弹窗 (智能链接识别 / 多行批量 / JSON / OPML)                  │
│  - GitHub PAT 同步面板 (网页端直接提交 subscriptions.json 并触发 Actions)     │
│  - 新用户空状态引导页 + 「加载体验预览数据」(纯前端内置中性样例)               │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. 仓库目录结构规范

```text
SummerDay/
├── agent.md                          # 产品与架构契约（本文档）
├── README.md                         # 开源商业化介绍 + 3 分钟自部署指南
├── .gitignore                        # 严格屏蔽 api.txt / .env / *.local.json
├── .env.example                      # 环境变量与 GitHub Secrets 配置模板
├── environment.yml                   # Conda 虚拟环境定义 (summerday, Python 3.11)
├── requirements.txt                  # Python 依赖清单
├── config/
│   ├── subscriptions.json            # 开源仓库默认空列表 {"version": 1, "subscriptions": []}
│   ├── subscriptions.example.json    # 中性字段示例（严禁含私人订阅）
│   └── subscriptions.local.json      # [GITIGNORED] 仅用于本地联调测试
├── pipeline/                         # Python 抓取、转写、总结、存储与通知引擎
│   ├── __init__.py
│   ├── main.py                       # CLI: sync / resolve / audit-privacy
│   ├── config.py                     # 环境变量、本地 api.txt 读取与配置解析
│   ├── models.py                     # Pydantic v2 数据模型
│   ├── url_parser.py                 # 智能链接解析与 OPML 解析
│   ├── adapters/
│   │   ├── __init__.py
│   │   ├── base.py                   # SourceAdapter 统一插件基类（预留 RSS / YouTube）
│   │   ├── xiaoyuzhou.py             # 小宇宙适配器（__NEXT_DATA__ + 可选 ASR）
│   │   └── bilibili.py               # B站适配器（WBI 签名 + 动态降级 + 官方 AI/CC 字幕）
│   ├── asr.py                        # 可选云端 ASR（OpenAI 兼容 /audio/transcriptions）
│   ├── summarizer.py                 # OpenAI 兼容 LLM 总结器（单条卡片 + 今日晨报）
│   ├── storage.py                    # 幂等去重、质量升级、30天热数据与按月归档
│   └── notifier.py                   # 可选 Webhook 晨报推送
├── tests/
│   └── test_pipeline.py              # 核心单元测试（URL/OPML/去重/归档/隐私审计）
├── web/                              # React 19 + TypeScript + Vite + Tailwind 前端
│   ├── package.json
│   ├── vite.config.ts                # base: './' 兼容 GitHub Pages 子路径
│   ├── index.html
│   ├── public/data/
│   │   ├── feed.json                 # 开源仓库默认空骨架
│   │   ├── sync-status.json          # 最近一次同步状态与日志
│   │   └── archive/index.json        # 按月归档索引
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── types/feed.ts             # 与 Python Pydantic 严格对齐的 TS 类型
│       ├── data/demoFixture.ts       # 纯前端内置中性体验预览数据（零私人信息）
│       ├── utils/
│       │   ├── urlParser.ts          # 前端实时智能链接识别
│       │   ├── importExport.ts       # JSON / OPML / 多行批量 / Markdown 导出
│       │   ├── githubSync.ts         # GitHub REST API 客户端（读写订阅 + 触发 Actions）
│       │   └── format.ts             # 日期分组、时长、B站时间戳空降链接格式化
│       └── components/
│           ├── TopNav.tsx            # 顶部栏 + Ctrl+K 搜索 + 主操作 + 主题切换
│           ├── LeftSidebar.tsx       # 个人状态卡 + 平台/状态筛选 + 博主列表
│           ├── CreatorStrip.tsx      # B站动态风顶部圆形博主更新快捷条
│           ├── DailyBriefingCard.tsx # 置顶可折叠「今日 AI 晨报」卡片
│           ├── FeedCard.tsx          # 渐进式单条总结卡片（含来源质量徽章）
│           ├── DetailDrawer.tsx      # 精读抽屉（时间轴空降 / 金句 / 原简介）
│           ├── RightSidebar.tsx      # 热门标签云 + 阅读与同步状态 + 快捷导出
│           ├── EmptyOnboarding.tsx   # 新用户空状态引导 + 一键加载体验预览
│           ├── SubscriptionModal.tsx # 添加/批量导入/管理订阅弹窗
│           └── SettingsModal.tsx     # GitHub PAT 同步与偏好设置弹窗
└── .github/workflows/
    ├── sync-and-deploy.yml           # 错峰定时抓取 + 构建 + 部署 GitHub Pages
    └── privacy-guard.yml             # 自动化隐私与密钥防泄漏守卫
```

---

## 4. 核心数据契约（Data Schemas）

### 4.1 订阅配置（`config/subscriptions.json`）
```json
{
  "version": 1,
  "subscriptions": [
    {
      "id": "xiaoyuzhou:6021f949a789fca4eff4492c",
      "platform": "xiaoyuzhou",
      "sourceId": "6021f949a789fca4eff4492c",
      "name": "播客名称（可留空，抓取时自动补全）",
      "avatar": "https://...",
      "bio": "节目简介",
      "url": "https://www.xiaoyuzhoufm.com/podcast/6021f949a789fca4eff4492c",
      "enabled": true,
      "tags": ["播客", "科技"],
      "addedAt": "2026-12-15T08:00:00+08:00"
    }
  ]
}
```

### 4.2 热数据信息流（`web/public/data/feed.json`）
```json
{
  "schemaVersion": 1,
  "generatedAt": "2026-12-15T08:50:12+08:00",
  "timezone": "Asia/Shanghai",
  "creators": [
    {
      "id": "bilibili:123456",
      "platform": "bilibili",
      "sourceId": "123456",
      "name": "UP主名",
      "avatar": "https://...",
      "bio": "简介",
      "url": "https://space.bilibili.com/123456",
      "latestPublishedAt": "2026-12-15T00:05:00+08:00",
      "itemCount": 3
    }
  ],
  "dailyBriefings": [
    {
      "date": "2026-12-15",
      "headline": "一句话概括今日跨源核心主题",
      "overview": "2~3 句今日整体脉络综述",
      "highlights": [
        {
          "topic": "主题词",
          "summary": "跨源提炼的核心动态",
          "relatedItemIds": ["xiaoyuzhou:ep_1", "bilibili:BV1xxx"]
        }
      ],
      "itemCount": 3,
      "generatedAt": "2026-12-15T08:50:10+08:00"
    }
  ],
  "items": [
    {
      "id": "bilibili:BV1xxxxxxxxx",
      "platform": "bilibili",
      "sourceId": "BV1xxxxxxxxx",
      "creatorId": "bilibili:123456",
      "creatorName": "UP主名",
      "creatorAvatar": "https://...",
      "title": "内容标题",
      "url": "https://www.bilibili.com/video/BV1xxxxxxxxx",
      "cover": "https://...",
      "audioUrl": null,
      "publishedAt": "2026-12-15T00:05:00+08:00",
      "fetchedAt": "2026-12-15T08:46:00+08:00",
      "durationSeconds": 1420,
      "sourceQuality": "official_subtitle",
      "sourceQualityLabel": "官方字幕总结",
      "summary": {
        "tldr": "一句话核心结论（≤ 60 字）",
        "keyTakeaways": ["要点 1", "要点 2", "要点 3"],
        "chapters": [
          {
            "timestamp": "03:15",
            "seconds": 195,
            "title": "章节标题",
            "summary": "该章节核心内容"
          }
        ],
        "quotes": ["金句或关键数据摘录"],
        "insight": "商业/行业/认知层面的延伸洞察",
        "tags": ["AI", "商业", "效率"]
      },
      "rawShownotes": "原始简介或时间轴文本（截断上限 8000 字）",
      "transcriptExcerpt": "可选字幕/转写片段预览（截断上限 1200 字）"
    }
  ],
  "archiveMonths": ["2026-11"]
}
```

### 4.3 数据源质量分级（`sourceQuality`）
| 枚举值 | 中文徽章 | 质量权重 | 说明 |
|---|---|---:|---|
| `official_subtitle` | `官方字幕总结` | 3 | 通过 B站官方 AI/CC 字幕 API 提取带时间戳的完整字幕 |
| `asr_transcript` | `全文转录总结` | 2 | 通过云端 ASR（SenseVoice / Whisper）转写音频流得到全文 |
| `shownotes_only` | `简介解析总结` | 1 | 基于小宇宙 Shownotes/时间轴或 B站视频简介深度解析（优雅降级） |

---

## 5. 抓取、转写、AI 总结与存储流水线规格

### 5.1 平台插件架构（`SourceAdapter`）
定义统一抽象接口：`resolve_subscription(url_or_id)` 与 `fetch_recent(subscription, limit, existing_quality)`。本期实现小宇宙与 B站适配器，预留通用 RSS / YouTube 扩展位。

#### 小宇宙适配器（`XiaoyuzhouAdapter`）
- **抓取方式**：请求 `https://www.xiaoyuzhoufm.com/podcast/{pid}`，解析内嵌 `<script id="__NEXT_DATA__">` JSON 获取播客元信息及最新单集列表；当列表中的 Shownotes 过短或缺少 `enclosure.url` 时，按需请求单集页 `.../episode/{eid}` 补全。
- **链接反查**：粘贴单集链接 `.../episode/{eid}` 时自动反查所属播客 `pid`。
- **转写与降级**：开启 `ASR_ENABLED=true` 且配置 `ASR_API_KEY` 时，对音频 URL 调用云端 ASR 拿到全文（`asr_transcript`）；未开启、超长/超大小或失败时，自动平滑降级为完整 Shownotes + 章节解析（`shownotes_only`），不中断主流程。

#### B站适配器（`BilibiliAdapter`）
- **防风控与 WBI 签名**：会话启动先访问 `https://www.bilibili.com/` 获取 `buvid3`/`b_nut` Cookie，调用 `x/web-interface/nav` 获取 `img_key`/`sub_key` 计算官方 `w_rid` & `wts` 签名，请求间加入礼貌延迟（~0.35s）。
- **主备双路径拉取投稿**：优先调用 `x/space/wbi/arc/search`；若云端 IP 遭遇风控（如 `-352` / `-799`），自动降级走 `x/polymer/web-dynamic/v1/feed/space` 过滤 `DYNAMIC_TYPE_AV` 投稿，提升 GitHub Actions 成功率。
- **官方 AI/CC 字幕提取**：通过 `x/web-interface/view` 获取 `cid` 后，在携带可选 `BILI_SESSDATA` Cookie 的情况下调用 `x/player/wbi/v2` 拉取官方字幕（优先 `zh-CN` / `zh-Hans` / `ai-zh`），格式化为每 30 秒带 `[MM:SS]` 时间戳的全文文本（复刻主流 B站字幕浏览器插件底层原理）。
- **链接反查**：支持 `space.bilibili.com/{uid}`、纯 UID、`bilibili.com/video/BV...`（通过 `view` API 反查 UP 主 UID）以及 `b23.tv/...` 短链重定向解析。

### 5.2 可选云端 ASR 引擎（`pipeline/asr.py`）
- 统一采用 OpenAI 兼容 `POST /audio/transcriptions` 接口，开箱兼容：
  - 硅基流动：`https://api.siliconflow.cn/v1` + `FunAudioLLM/SenseVoiceSmall`
  - Groq：`https://api.groq.com/openai/v1` + `whisper-large-v3-turbo`
  - OpenAI：`https://api.openai.com/v1` + `whisper-1`
- 内置 `ASR_MAX_MINUTES`（默认 90 分钟）与单文件体积上限保护（24 MB 流式校验），超出直接安全跳过并降级 Shownotes。

### 5.3 OpenAI 兼容 LLM 总结器（`pipeline/summarizer.py`）
- **协议与预设**：统一使用 `openai` SDK（`LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`），默认对接官方 DeepSeek 接口 `https://api.deepseek.com/v1`，开源文档提供 DeepSeek / OpenAI / 硅基流动 / OpenRouter 预设。
- **本地开发便捷支持**：当 `LLM_API_KEY` 未通过环境变量设置且本地存在 gitignored 的 `api.txt`（第 1 行模型名，第 2 行密钥）时，仅本地开发模式自动回退读取。
- **Prompt 约束**：
  - 强制结构化 JSON 输出（`response_format: {"type": "json_object"}` + 围栏清洗 + 1 次容错重试 + 确定性降级兜底）。
  - 严禁编造原文中不存在的数据或时间戳；若原文含时间点则提取为 `chapters` 并换算整型 `seconds`。
  - 当日存在 ≥ 1 条新内容时，自动汇总生成当日跨源 `DailyBriefing`（`headline`、`overview`、`highlights` 及关联 `relatedItemIds`）。

### 5.4 调度节奏、幂等去重与冷热分层存储
- **GitHub Actions 定时计划（北京时间 UTC+8 错峰防拥堵）**：
  - `15 17 * * *` -> **01:15 UTC+8**：B站深夜更新档（覆盖凌晨 00:00 附近发布的 B站视频）。
  - `45 0 * * *` -> **08:45 UTC+8**：晨间核心早报档（覆盖 07:00~08:30 上架的小宇宙早播客 + 凌晨已生成官方 AI 字幕的 B站视频 + 触发晨报推送）。
  - `45 12 * * *` -> **20:45 UTC+8**：晚间补漏档。
  - 额外支持 `workflow_dispatch`（供网页端一键「立即同步」触发）。
- **回溯与幂等去重**：
  - 新订阅首次回溯最近 `INITIAL_BACKFILL_COUNT=3` 期，防止 Token 暴涨。
  - 以 `{platform}:{sourceId}` 严格去重；若已有条目为 `shownotes_only`，当后续抓取到 `official_subtitle` 或 `asr_transcript` 时自动触发一次质量升级重总结。
- **冷热分层归档**：
  - 近 `HOT_FEED_DAYS=30` 天内容保留在 `web/public/data/feed.json` 确保首屏秒开。
  - 超过 30 天的内容自动按 `YYYY-MM` 合并归档至 `web/public/data/archive/YYYY-MM.json` 并维护 `archive/index.json`，支持前端按需加载历史搜索。

### 5.5 可选 Webhook 晨报推送（`pipeline/notifier.py`）
- 仅在配置 `NOTIFY_WEBHOOK_URL` 且当日有新晨报时触发；未配置静默跳过。
- 支持 `feishu`（飞书卡片）、`dingtalk`（钉钉 Markdown）、`wecom`（企微 Markdown）、`bark`、`telegram` 及 `generic` JSON Webhook，附带 `SITE_URL` 直达链接。

---

## 6. 前端 UI/UX 与交互规格（React + Vite + Tailwind）

### 6.1 视觉风格与响应式布局
- **风格定位**：精致现代商业风（参考 B站动态页三栏动线 + 高留白卡片排版 + 柔和边界与微动效），支持 **浅色（暖白晨光） / 深色（静谧夜读）** 双主题切换，持久化至 `localStorage`。
- **三栏布局（Desktop ≥ 1024px）**：
  - **顶部导航栏（Sticky TopNav）**：SummerDay Logo + `Ctrl/Cmd + K` 全局模糊搜索框（Fuse.js 检索标题/博主/TL;DR/要点/标签）+ `+ 添加/导入订阅` 主按钮 + `立即同步` 按钮 + 主题切换 + 设置按钮。
  - **左栏（240px）**：个人数据概览卡（订阅数 / 今日更新 / 收藏数 / 最近同步时间）+ 视图筛选（全部 / 小宇宙 / B站 / 未读 / 已收藏）+ 已订阅博主列表（带平台色标与未读角标，点击过滤单博主动态）。
  - **中栏（主 Feed 流）**：
    - 顶部 **B站动态风圆形博主头像快捷条**：横向滚动，最近 24h 有更新的博主亮起光环与圆点提示，一键切换筛选。
    - 置顶可折叠 **「今日 AI 晨报」卡片**：显示今日主题头条、综述、跨源要点（点击关联标签可高亮/定位对应卡片）及「复制晨报 Markdown」按钮。
    - **日期分组卡片流**（`今天` / `昨天` / `更早`）：每张卡片展示博主头像与名称、平台角标、发布时间与时长、**数据源质量徽章**、封面图与原站链接、TL;DR 一句话结论、3~5 条结构化要点、话题标签、底部交互栏（精读展开 / 收藏 / 标记已读 / 复制 Markdown / 原站打开）。
  - **右栏（280px）**：热门话题标签云（点击筛选）+ 本周摄入统计与同步健康日志（读取 `sync-status.json` 展示成功/降级/错误信息）+ 快捷导出区（导出今日晨报 Markdown / 导出订阅 JSON & OPML）。
- **移动端适配（< 1024px）**：自动折叠左右侧栏为抽屉/标签条，保留顶部搜索栏、横向圆形博主头像条与单栏 Feed 卡片。

### 6.2 精读详情抽屉（`DetailDrawer`）
- 点击卡片「深度精读」滑出右侧抽屉（移动端全屏弹窗），展示：
  - 完整 TL;DR 与核心要点
  - **时间轴章节速览**：B站条目支持点击时间戳自动打开 `https://www.bilibili.com/video/{bvid}?t={seconds}` 空降对应秒数；小宇宙条目展示清晰时间点并支持跳转原单集
  - 金句与关键数据摘录卡片
  - 商业/认知延伸洞察
  - 可折叠的原始 Shownotes / 字幕片段预览
  - 一键复制整篇 Markdown 笔记（适配 Obsidian / Notion）

### 6.3 订阅添加、批量导入与 GitHub PAT 同步
- **添加/导入弹窗（`SubscriptionModal`）**：
  - **单条智能识别**：粘贴小宇宙播客/单集链接、B站空间/视频链接或 UID，前端实时识别平台并预览解析结果。
  - **批量导入**：支持多行链接一键粘贴、上传或粘贴 `subscriptions.json`、上传播客 `.opml` 文件。
  - **导出**：一键导出当前订阅为 JSON 或 OPML。
- **持久化与 GitHub 同步（`SettingsModal` + `githubSync.ts`）**：
  - 未配置 GitHub PAT 时，网页端编辑保存在本地 `localStorage` 并支持一键下载 `config/subscriptions.json` 手动提交。
  - 配置了个人仓库信息（`owner/repo`、`branch`）与 Fine-grained GitHub PAT（仅需 `Contents: Read & Write` + `Actions: Read & Write`，仅保存在浏览器本地 `localStorage`，绝不上传）后：
    - 网页端增删/导入订阅可直接通过 GitHub Contents API 提交更新到用户自己仓库的 `config/subscriptions.json`。
    - 点击顶部「立即同步」直接调用 GitHub Actions `workflow_dispatch` 接口，并在页面反馈触发状态。

### 6.4 开源新用户空状态体验（`EmptyOnboarding`）
- 当线上 `feed.json` 与本地订阅均为空时，呈现高完成度的产品欢迎卡：
  - 明确引导：「添加你的第一位小宇宙播客或 B站博主，开启每日 AI 信息流」
  - 提供三大快捷入口：**「+ 添加第一位订阅」**、**「加载体验预览数据」**（加载纯前端内置中性演示样例，随时可一键退出预览）、**「3 分钟 GitHub 自部署指南」**。

---

## 7. GitHub Secrets 与环境变量清单

| 变量名 | 必填 | 默认值 | 说明 |
|---|:---:|---|---|
| `LLM_API_KEY` | 是 | - | OpenAI 兼容接口密钥（如 DeepSeek API Key） |
| `LLM_BASE_URL` | 否 | `https://api.deepseek.com/v1` | OpenAI 兼容接口 Base URL |
| `LLM_MODEL` | 否 | `deepseek-chat` | 总结模型名称 |
| `BILI_SESSDATA` | 推荐 | 空 | B站登录 Cookie 中的 `SESSDATA`，用于提取官方 AI/CC 字幕 |
| `ASR_ENABLED` | 否 | `false` | 是否开启小宇宙/降级音频云端 ASR 转写 |
| `ASR_API_KEY` | 否 | 空 | 云端 ASR 密钥（硅基流动 / Groq / OpenAI） |
| `ASR_BASE_URL` | 否 | `https://api.siliconflow.cn/v1` | 云端 ASR Base URL |
| `ASR_MODEL` | 否 | `FunAudioLLM/SenseVoiceSmall` | 云端 ASR 模型名 |
| `ASR_MAX_MINUTES` | 否 | `90` | 触发 ASR 的单期最长分钟数上限 |
| `SUBSCRIPTIONS_JSON` | 否 | 空 | 公开仓库自部署时可用此 Secret 存放私密订阅 JSON，覆盖仓库文件 |
| `NOTIFY_PROVIDER` | 否 | 空 | `feishu` / `dingtalk` / `wecom` / `bark` / `telegram` / `generic` |
| `NOTIFY_WEBHOOK_URL` | 否 | 空 | 晨报推送 Webhook 地址（留空静默跳过） |
| `NOTIFY_TELEGRAM_CHAT_ID` | 否 | 空 | 仅 Telegram 推送需要 |
| `SITE_URL` | 否 | 空 | 已部署的 GitHub Pages 地址（用于推送卡片直达链接） |
| `INITIAL_BACKFILL_COUNT` | 否 | `3` | 新订阅首次回溯期数 |
| `HOT_FEED_DAYS` | 否 | `30` | 热 Feed 保留天数，超过自动按月归档 |

---

## 8. 隐私安全与开源红线（Non-Negotiable Guardrails）

1. **严格隔离私人密钥与私人订阅**：
   - `api.txt`、`.env`、`.env.*`（`.env.example` 除外）、`config/subscriptions.local.json`、`web/public/data/local/`、`web/public/data/feed.local.json` 必须永久在 `.gitignore` 中忽略。
   - 开源主仓库 `HexWillAppear/SummerDay` 中的 `config/subscriptions.json` 必须恒为 `{"version": 1, "subscriptions": []}`，`web/public/data/feed.json` 必须恒为空状态骨架，任何文档与 Demo Fixture 均不得出现作者的私人订阅信息。
2. **双层自动审计**：
   - CLI 提供 `python -m pipeline.main audit-privacy`，CI 提供 `.github/workflows/privacy-guard.yml`，扫描全部 Git 已追踪文件与提交内容：若检出 `sk-` 密钥、`SESSDATA`、私密文件名或开源主仓非空默认订阅，立即失败阻断。
3. **前端安全边界**：
   - 用户在网页端填写的 GitHub PAT 仅保存在当前浏览器 `localStorage`，严禁写入任何仓库文件或 URL 参数；渲染外部图片与跳转链接使用 `referrerPolicy="no-referrer"`（解决 B站封面图防盗链 403 问题！）与 `rel="noopener noreferrer"`。

---

## 9. Agent 执行规范与分阶段交付清单

### 9.1 环境与版本控制硬性要求
- **Python 环境**：本地所有 Python 依赖安装、运行与测试必须在独立 Conda 虚拟环境 `summerday`（Python 3.11）中执行，严禁安装到系统全局 PATH。
- **Git 提交纪律**：遵循 Conventional Commits，每完成一个独立阶段立即 `git commit`，方便随时审阅与版本回退；推送至 `https://github.com/HexWillAppear/SummerDay.git` 前必须完成全量隐私审计并由用户确认。

### 9.2 分阶段实施路线图（Implementation Roadmap）
- **Phase 1 — 仓库骨架与契约**：初始化 `.gitignore`、`.env.example`、空 `config/subscriptions.json`、中性 `config/subscriptions.example.json`、`agent.md` -> `git commit`。
- **Phase 2 — Python 抓取与总结引擎**：实现 `pipeline/` 全部模块（`models`、`config`、`url_parser`、`XiaoyuzhouAdapter`、`BilibiliAdapter`、`asr`、`summarizer`、`storage`、`notifier`、`main`）与 `tests/test_pipeline.py`；在 Conda `summerday` 环境中运行 `pytest` 全部通过 -> `git commit`。
- **Phase 3 — React + Vite + Tailwind 前端应用**：搭建 `web/` 全部组件、Fuse.js 即时搜索、三栏 B站动态风 UI、深浅色主题、精读抽屉、B站防盗链处理（`no-referrer`）、订阅导入导出、GitHub PAT 同步与空状态 Demo 预览；运行 `npm run build` 零报错 -> `git commit`。
- **Phase 4 — GitHub Actions 与文档**：编写 `.github/workflows/sync-and-deploy.yml`、`.github/workflows/privacy-guard.yml` 与商业化开源 `README.md` -> `git commit`。
- **Phase 5 — 本地端到端真实联调与隐私审计**：
  1. 在 gitignored 的 `config/subscriptions.local.json` 中填入本地测试订阅，搭配 gitignored `api.txt`，运行 `python -m pipeline.main sync --local` 验证真实抓取、总结与晨报生成（输出至 gitignored 本地目录，不污染开源追踪数据）。
  2. 本地启动前端验证空状态、Demo 预览、真实本地 Feed 卡片展示、搜索与导入导出全流程。
  3. 执行 `python -m pipeline.main audit-privacy` 与 `git log` 检查，确认零密钥、零私人订阅泄露后，交由用户复核确认再推送到远端仓库。
