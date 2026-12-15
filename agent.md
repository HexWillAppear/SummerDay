# SummerDay — Agent Specification & Commercial Architecture (`agent.md`)

> **SummerDay** 是一款面向深度内容消费者的开源、商业化质感 **AI 每日订阅信息流（Feed）与晨报产品**。
> 它聚合 **小宇宙播客** 与 **B站博主** 的最新内容，通过分层字幕/音频转写与大语言模型深度提炼，在 GitHub Pages 上呈现类 B站动态页的精致三栏 Feed 流与「今日 AI 晨报」，并支持网页端在线订阅导入、即时全文搜索与零后端隐私隔离自部署。

---

## 1. 产品定位与核心价值（Commercial Product Vision）

### 1.1 目标痛点
1. **信息过载与时间碎片化**：晨间播客（30~60 分钟）和 B站深度长视频（15~90 分钟）信息密度高，但通勤/工作间隙难以完整听完或看完。
2. **多平台割裂**：小宇宙与 B站分属不同 App，缺少统一的「今日动态总览」与跨源搜索能力。
3. **开源工具隐私与部署门槛**：传统静态抓取项目要么把私人订阅硬编码在开源库里，要么要求维护复杂服务器。

### 1.2 核心差异化设计
- **零后端成本 + 彻底隐私隔离**：采用 `GitHub Template + Private/Personal Repo 自部署` 架构；开源主仓库 `HexWillAppear/SummerDay` 永远保持零密钥、零私人订阅；新用户进入页面看到精致的空状态引导页 + 一键体验内置中性 Demo 数据。
- **贴合作息的错峰调度**：针对「B站博主普遍在凌晨 00:00 附近更新」和「小宇宙早播客在 07:00~08:30 更新」的真实内容供给节奏，采用三档北京时间错峰定时刷新（`01:15`、`08:45`、`20:45` UTC+8），兼顾清晨一次看完与全天补漏。
- **商业级「渐进式阅读」卡片**：Feed 卡片默认只展示最关键的「一句话结论（TL;DR）+ 3~5 条要点 + 话题标签 + 数据源质量徽章（官方字幕 / 全文转录 / 简介解析）」，点击展开精读抽屉可查看「可空降时间戳的章节大纲 + 金句与关键数据 + 原始简介」，顶部聚合生成「今日 AI 晨报」。
- **类 B站动态页的高效浏览体验**：三栏响应式布局 + 顶部圆形博主更新头像栏 + `Ctrl/Cmd + K` 毫秒级中文模糊搜索 + 智能链接解析/批量粘贴/JSON & OPML 导入导出 + 网页端通过 GitHub PAT 直接保存订阅并触发 Actions 同步。

---

## 2. 系统总体架构

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       GitHub Actions (Automated Engine)                 │
│  Cron (UTC+8): 01:15 (B站深夜档) / 08:45 (早播客+晨报档) / 20:45 (晚间补漏) │
│  Trigger: schedule | workflow_dispatch (Web UI 触发) | push             │
├─────────────────────────────────────────────────────────────────────────┤
│  1. Config Loader (Secrets SUBSCRIPTIONS_JSON > config/subscriptions)   │
│  2. Plugin Adapters: XiaoyuzhouAdapter | BilibiliAdapter (+ extensible) │
│  3. Tiered Transcript Extractor:                                        │
│       - B站: WBI + SESSDATA 官方 AI/CC 字幕 -> 降级 Audio ASR -> 简介     │
│       - 小宇宙: __NEXT_DATA__ Shownotes + 可选云端 ASR -> 优雅降级简介    │
│  4. OpenAI-Compatible LLM Summarizer (结构化 JSON 卡片 + 今日 AI 晨报)    │
│  5. Incremental Storage: ID 去重 + 30天热数据 feed.json + 按月归档        │
│  6. Optional Webhook Notifier (飞书 / 钉钉 / 企微 / Bark / Telegram)      │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ Build & Deploy (Static Bundle)
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                   GitHub Pages (React + Vite + Tailwind)                │
│  - 三栏 B站动态式 Feed UI (浅色/深色主题, 移动端自适应)                    │
│  - Fuse.js 全局即时搜索 (Ctrl+K) + 多维筛选 (博主/平台/标签/未读/收藏)     │
│  - 渐进式卡片 + 精读详情抽屉 (支持 B站 ?t=seconds 时间轴空降)              │
│  - 添加/导入订阅弹窗 (智能链接识别 / 多行批量 / JSON / OPML)               │
│  - GitHub PAT 同步面板 (网页端直接更新仓库 subscriptions.json 并触发同步)   │
│  - 空状态引导页 + 「加载体验预览数据」(纯前端内置中性样例)                 │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. 目录结构规范

```text
SummerDay/
├── agent.md                          # 本文档：产品与架构契约
├── README.md                         # 开源项目商业化说明与 3 分钟部署指南
├── .gitignore                        # 严格屏蔽 api.txt / .env / *.local.json
├── .env.example                      # 环境变量与 Secrets 配置模板
├── environment.yml                   # Conda 虚拟环境定义 (summerday, Python 3.11)
├── requirements.txt                  # Python 依赖清单
├── config/
│   ├── subscriptions.json            # 开源仓库默认空列表 {"version": 1, "subscriptions": []}
│   ├── subscriptions.example.json    # 中性字段示例（不含私人订阅）
│   └── subscriptions.local.json      # [GITIGNORED] 仅用于本地联调测试
├── pipeline/                         # Python 抓取、转写、总结与通知引擎
│   ├── __init__.py
│   ├── main.py                       # CLI 入口: sync / validate-url / audit-privacy
│   ├── config.py                     # 环境变量、本地 api.txt 读取与配置解析
│   ├── models.py                     # Pydantic 数据模型定义
│   ├── url_parser.py                 # 智能链接解析（小宇宙播客/单集、B站空间/视频/UID）
│   ├── adapters/
│   │   ├── __init__.py
│   │   ├── base.py                   # SourceAdapter 统一插件接口（预留 RSS / YouTube）
│   │   ├── xiaoyuzhou.py             # 小宇宙抓取适配器（__NEXT_DATA__ 解析）
│   │   └── bilibili.py               # B站抓取适配器（WBI 签名 + 视频列表 + 官方 AI/CC 字幕）
│   ├── asr.py                        # 可选云端 ASR 引擎（SenseVoice / Groq / OpenAI Whisper）
│   ├── summarizer.py                 # OpenAI 兼容协议总结器（单条结构化摘要 + 每日晨报）
│   ├── storage.py                    # 增量去重、30天热 feed.json、按月归档 archive/YYYY-MM.json
│   └── notifier.py                   # 可选 Webhook 晨报推送（飞书/钉钉/企微/Bark/TG/通用）
├── tests/
│   └── test_pipeline.py              # 单元测试（URL 解析、去重、归档、隐私审计、OPML）
├── web/                              # React 19 + TypeScript + Vite + Tailwind 前端
│   ├── package.json
│   ├── vite.config.ts                # 兼容 GitHub Pages 子路径 (base: './')
│   ├── index.html
│   ├── public/data/
│   │   ├── feed.json                 # 开源仓库默认空状态数据
│   │   ├── sync-status.json          # 最近同步日志与健康状态
│   │   └── archive/index.json        # 按月归档索引
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── types/feed.ts             # 与 Python Pydantic 对齐的 TypeScript 类型
│       ├── data/demoFixture.ts       # 内置中性体验预览数据（零私人信息）
│       ├── utils/
│       │   ├── urlParser.ts          # 前端实时智能链接识别
│       │   ├── importExport.ts       # JSON / OPML / 多行链接 / Markdown 导入导出
│       │   ├── githubSync.ts         # GitHub REST API 客户端（读写订阅 + 触发 Actions）
│       │   └── format.ts             # 日期分组、时长、时间戳空降链接格式化
│       └── components/
│           ├── TopNav.tsx            # 导航栏 + Ctrl+K 搜索 + 操作按钮 + 主题切换
│           ├── LeftSidebar.tsx       # 个人状态卡 + 平台/状态筛选 + 博主列表
│           ├── CreatorStrip.tsx      # B站动态风顶部圆形博主更新快捷条
│           ├── DailyBriefingCard.tsx # 置顶可折叠「今日 AI 晨报」卡片
│           ├── FeedCard.tsx          # 渐进式单条总结卡片（含来源质量徽章）
│           ├── DetailDrawer.tsx      # 精读详情抽屉（时间轴空降/金句/原简介）
│           ├── RightSidebar.tsx      # 热门标签云 + 阅读与同步统计 + 快捷导出
│           ├── EmptyOnboarding.tsx   # 新用户空状态引导 + 一键加载体验预览
│           ├── SubscriptionModal.tsx # 添加/批量导入/管理订阅弹窗
│           └── SettingsModal.tsx     # GitHub PAT 同步与偏好设置弹窗
└── .github/workflows/
    ├── sync-and-deploy.yml           # 错峰定时抓取 + 构建 + 部署 GitHub Pages
    └── privacy-guard.yml             # 自动化隐私与密钥防泄漏检查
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
      "bio": "简介",
      "url": "https://www.xiaoyuzhoufm.com/podcast/6021f949a789fca4eff4492c",
      "enabled": true,
      "tags": ["早报", "商业"],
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
      "id": "xiaoyuzhou:...",
      "platform": "xiaoyuzhou",
      "sourceId": "...",
      "name": "...",
      "avatar": "https://...",
      "bio": "...",
      "url": "https://...",
      "latestPublishedAt": "2026-12-15T07:05:00+08:00",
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
        "insight": "商业/认知延伸洞察",
        "tags": ["AI", "商业", "效率"]
      },
      "rawShownotes": "原始简介或时间轴文本（截断保护上限 8000 字）",
      "transcriptExcerpt": "可选字幕/转写片段预览"
    }
  ],
  "archiveMonths": ["2026-11"]
}
```

### 4.3 数据源质量枚举（`sourceQuality`）
| 值 | 中文徽章 | 含义 |
|---|---|---|
| `official_subtitle` | `官方字幕总结` | 通过 B站官方 AI/CC 字幕 API 提取完整字幕后由 LLM 总结 |
| `asr_transcript` | `全文转录总结` | 通过云端 ASR（SenseVoice / Whisper）完整转写音频后由 LLM 总结 |
| `shownotes_only` | `简介解析总结` | 基于小宇宙 Shownotes / 时间轴或 B站视频简介深度解析（优雅降级） |

---

## 5. 抓取、转写与 AI 总结技术规格

### 5.1 平台适配器（Plugin `SourceAdapter`）
- **XiaoyuzhouAdapter（小宇宙）**：
  - 支持直接解析 `https://www.xiaoyuzhoufm.com/podcast/{pid}` 页面内嵌的 `<script id="__NEXT_DATA__">` JSON，稳定获取播客元信息（名称、头像、简介）与最新单集列表（`eid`、标题、封面、音频 URL、发布时间、时长、Shownotes）。
  - 若用户输入的是单集链接 `.../episode/{eid}`，自动解析所属 `podcast.pid` 完成反查。
  - 若 `__NEXT_DATA__` 详情中 Shownotes 截断，按需补充请求单集详情页补全完整 Shownotes 与时间轴。
- **BilibiliAdapter（B站）**：
  - 实现完整 **B站 WBI 签名算法**（自动获取 `img_key` / `sub_key` 计算 `w_rid` & `wts`），调用 `x/space/wbi/arc/search` 拉取 UP 主最新投稿，调用 `x/web-interface/view` 获取 `cid`、封面、时长与简介。
  - 优先在配置了 `BILI_SESSDATA` 时调用 `x/player/wbi/v2` 获取官方 AI 字幕（`ai-zh`）或 CC 字幕 JSON 并格式化为带 `[MM:SS]` 时间戳的全文文本（这正是主流 B站字幕提取浏览器插件的底层原理）。
  - 针对无 Cookie / 无官方字幕 / 触发风控的视频，提供清晰的日志记录、可选 ASR 降级以及基于简介+元数据的优雅降级，并准确标记 `sourceQuality`。
  - 支持将任意空间链接 `space.bilibili.com/{uid}`、视频链接 `bilibili.com/video/BV...`（自动反查 UP 主 UID）或纯数字 UID 规范化。
- **未来扩展**：通过 `adapters/base.py` 的 `SourceAdapter` 抽象基类，未来新增 RSS / YouTube 仅需实现 3 个方法即可接入。

### 5.2 分层 ASR 引擎（`pipeline/asr.py`）
- 通过 `ASR_ENABLED=true` 开启；默认关闭以保证开箱零额外费用。
- 采用 OpenAI 兼容 `/audio/transcriptions` 接口，开箱兼容 **硅基流动 `FunAudioLLM/SenseVoiceSmall`**、**Groq `whisper-large-v3-turbo`**、**OpenAI `whisper-1`**。
- 内置安全保护：时长上限（默认 `ASR_MAX_MINUTES=90`）、文件大小分块保护、失败自动优雅降级为 Shownotes 而不中断整条流水线。

### 5.3 OpenAI 兼容 LLM 总结器（`pipeline/summarizer.py`）
- 统一使用 `openai` Python SDK 连接任意 OpenAI 兼容接口（默认 `https://api.deepseek.com/v1`，模型默认 `deepseek-chat`，本地开发支持从 gitignored 的 `api.txt` 自动读取模型名与密钥）。
- 强制结构化 JSON 输出（带 JSON Schema 提示词 + Markdown 代码块剥离 + 容错重试），确保每张卡片字段完整、语言精炼、杜绝幻觉编造时间戳。
- 每日抓取结束后，如当日有 ≥1 条新内容，自动汇总生成当日「今日 AI 晨报（`DailyBriefing`）」。

### 5.4 调度、幂等去重与数据留存
- **GitHub Actions 定时任务（UTC -> UTC+8 映射）**：
  - `15 17 * * *` -> **北京时间 01:15**（捕获凌晨 12 点附近更新的 B站博主）
  - `45 0 * * *` -> **北京时间 08:45**（核心早报档：覆盖 7-8 点小宇宙早播客 + 凌晨已生成 AI 字幕的 B站视频 + 触发晨报推送）
  - `45 12 * * *` -> **北京时间 20:45**（晚间补漏档）
- **回溯与去重**：首次添加订阅默认仅抓取最新 `INITIAL_BACKFILL_COUNT=3` 期；所有内容以 `{platform}:{sourceId}` 严格幂等去重（若此前仅做了 `shownotes_only` 简介总结，当后续获取到 `official_subtitle` 或 `asr_transcript` 时可智能升级一次）。
- **冷热分层归档**：最近 30 天保留在 `web/public/data/feed.json` 保证首屏秒开；超过 30 天自动按 `YYYY-MM` 归档至 `web/public/data/archive/YYYY-MM.json` 并更新索引供前端按需搜索加载。

---

## 6. 前端 UI/UX 商业化设计规范

- **视觉语言**：现代精致商业风（参考 B站动态页的清晰三栏动线 + 高留白卡片排版 + 柔和阴影与微动效），完整支持 **浅色（暖白晨光） / 深色（静谧夜读）** 双主题切换，移动端自适应为顶部博主头像横滑条 + 单栏 Feed。
- **核心模块**：
  1. **顶部导航栏**：SummerDay 品牌标识 + `Ctrl/Cmd + K` 即时搜索框（Fuse.js 模糊检索标题/博主/TL;DR/要点/标签）+ `+ 添加/导入订阅` 主按钮 + `立即同步` 按钮（已配 PAT 时直接触发 GitHub Actions）+ 主题切换 + 设置按钮。
  2. **左侧订阅栏**：个人统计卡（订阅数/今日新增/收藏数/上次同步）+ 筛选维度（全部/小宇宙/B站/未读/收藏）+ 博主列表（带未读数徽标，点击切换单博主视图）。
  3. **中间核心 Feed 流**：
     - 顶部 B站动态风 **圆形博主更新头像条**（高亮最近 24h 有更新的博主）。
     - 置顶可折叠 **「今日 AI 晨报」** 卡片（带跨源热点条目与一键复制晨报 Markdown）。
     - 按「今天 / 昨天 / 更早」日期分组的总结卡片流，展示数据源质量徽章、封面、TL;DR、要点、标签及快捷操作（精读抽屉、收藏、标已读、复制 Markdown、跳转原站）。
  4. **右侧效率面板**：热门标签云（点击快速筛选）+ 本周摄入与同步健康日志 + 一键导出（今日晨报 Markdown / 订阅 JSON / OPML）。
  5. **空状态引导（Empty State）**：当订阅与内容均为空时（开源新用户默认状态），展示高转化率的新手引导页——「添加你的第一位播客或 B站博主，开启每日 AI 信息流」，并附带 **「加载体验预览数据」** 按钮（加载内置纯前端中性示例数据，不暴露任何作者隐私）。

---

## 7. 隐私安全与开源红线（Non-Negotiable Guardrails）

1. **严禁提交任何敏感信息到 Git 仓库**：
   - `api.txt`、`.env`、`.env.*`（`.env.example` 除外）、`config/subscriptions.local.json`、`web/public/data/feed.local.json` 必须在 `.gitignore` 中永久忽略。
   - 开源仓库 `HexWillAppear/SummerDay` 中的 `config/subscriptions.json` 必须保持 `{"version": 1, "subscriptions": []}`，`web/public/data/feed.json` 必须保持空状态骨架。
2. **双层隐私扫描防线**：
   - 本地与 CI 均运行 `python -m pipeline.main audit-privacy` 与 `.github/workflows/privacy-guard.yml`，扫描所有已追踪文件，若发现 `sk-` 密钥模式、`SESSDATA`、私人配置文件或非空默认订阅立即阻断。
3. **个人自部署隐私选项**：
   - 推荐用户使用 `Use this template` 创建私有仓库，或公开仓库中将个人订阅列表存入 GitHub Secret `SUBSCRIPTIONS_JSON`，实现代码与订阅完全解耦。

---

## 8. 开发者与 Agent 协作规范

- **Python 环境规范**：所有本地 Python 安装、运行与测试必须使用独立 Conda 虚拟环境 `summerday`（Python 3.11），禁止污染系统全局 PATH。
- **Git 提交规范**：遵循 Conventional Commits（`chore:` / `feat:` / `fix:` / `ci:` / `docs:`），每个里程碑完成后及时 `git commit` 便于版本回退。
- **测试与验证清单**：
  - [ ] Conda 环境中 `pytest` 全量通过（URL 解析、OPML、去重、月度归档、隐私审计）。
  - [ ] 本地 `--local` 模式真实验证小宇宙与 B站真实抓取 + LLM 结构化总结 + 每日晨报生成（输出至 gitignored 本地目录，不污染开源追踪文件）。
  - [ ] 前端 `npm run build` 零错误通过，验证空状态、Demo 模式、真实本地数据预览、搜索、订阅导入导出与深浅色主题。
  - [ ] 运行隐私安全审计，确认 `git status` 与所有 commit 历史零密钥、零私人订阅泄露。
