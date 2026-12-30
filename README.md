# SummerDay

定时整理多来源的播客/视频总结并用Feed流的形式推送

[打开阅读器](https://hexwillappear.github.io/SummerDay/) · [创建自己的私有副本](https://github.com/new?template_owner=HexWillAppear&template_name=SummerDay) · [部署与隐私](#quick-start)

![SummerDay 海岸晨光](web/src/summer.webp)

点击 **体验示例动态** 即可试用搜索、收藏、主题切换和精读。示例为虚构内容。新用户的订阅列表为空。

- 粘贴小宇宙节目或单集、B 站空间、UID、BV 号、视频或 b23.tv 短链。支持多行、JSON 和含受支持平台链接的 OPML。单集和视频会在首次同步时反查博主。
- 每张卡片注明依据。B 站优先读取可用官方字幕。可选本地或云端语音转写，再退回节目简介。模型不可用时显示原文摘录。
- 对有明确时间标记的新闻合集，速览按播出顺序列出最多四条独立新闻，片尾专题合成一条简讯。深度解读与晨报优先选取前段新闻。纯访谈和单一主题节目保留完整解读。
- 点击晨报要点定位对应卡片。精读按主题整理原文证据、原因、影响、适用范围与后续观察，支持章节、摘录、原始简介、Markdown 复制和 B 站时间点跳转。
- 动态卡片进入屏幕就计为已读。后台标签页和弹窗遮住的内容不计入。手动标回未读后，本次浏览会保留这个选择。当天的晨报生成前，首页保留最近一期并标明日期。
- Ctrl / Cmd + K 搜索标题、作者、标签、摘要、章节与已保存的原文片段。默认显示 30 天，加载月份后可继续搜索历史。

<a id="quick-start"></a>

## 3 分钟自部署指南

**只想试用**　直接打开阅读器。未连接时，网页添加的订阅保存在当前浏览器。要启用自动抓取，请选择下列一种方式。

### 方式一 · 私有 GitHub Actions

1. 使用 [Use this template](https://github.com/new?template_owner=HexWillAppear&template_name=SummerDay) 创建 **Private** 仓库，保持默认分支 `main`。在 Actions 页启用工作流。私有仓库无需开启 Pages。
2. 在私有仓库的 Settings → Secrets and variables → Actions 中设置 `LLM_API_KEY`。默认使用 DeepSeek。确认仓库策略允许 Actions 对内容进行写入，工作流需要保存生成的卡片。
3. 在 [GitHub 设置](https://github.com/settings/personal-access-tokens/new) 创建短期细粒度令牌，仅选择刚建的仓库，授予 Contents 和 Actions 读写权限。打开 [阅读器](https://hexwillappear.github.io/SummerDay/)，进入右上角设置并连接该私有仓库。可选用自己部署的可信前端。
4. 添加订阅，保存会更新私有仓库的 `config/subscriptions.json`。也可直接在仓库编辑该文件，进入 Actions → SummerDay → Run workflow。第一次为每个来源抓取最近 3 条，任务结束后刷新页面。如果在连接前已有浏览器订阅，先在管理页导出，连接后再导入。

**数据流向**　私有工作流把卡片、状态和按月归档写入私有仓库的 `data/generated/`，阅读器通过 GitHub API 获取。仓库协作者及能读取历史的人可以看到这些内容，请保持仓库私有。GitHub 会对私有仓库的 Actions 用量计费或扣除额度，模型及云转写按服务商规则计费。

公开仓库的工作流仅构建空站和审计隐私。需要自己的 Pages 地址时，使用一个没有个人内容的公开模板副本，在 Settings → Pages 选择 GitHub Actions 并运行 SummerDay。即使个人仓库设为私有，也不应假设 Pages 有同样的访问限制，详见 [GitHub Pages 文档](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

#### 可选 · 手机扫码只读

适合电脑关机后仍想阅读个人晨报的用户。需要同一账号下的私有工作仓库和自己的公开 Pages 项目，网址格式为 `https://用户名.github.io/公开项目名/`。手机无需保存 GitHub 令牌或模型密钥。配对后在「设置」中可跳到私有仓库管理订阅，编辑需要 GitHub 登录。

1. 在可信设备上为公开项目单独生成一对 Ed25519 部署密钥。把公钥添加到公开项目的 Settings → Deploy keys 并允许写入。把私钥保存为**私有仓库**的 Actions Secret `MOBILE_PUSH_KEY`。这把密钥有公开仓库写权限，勿复用个人 SSH 密钥。
2. 本地运行以下代码生成独立的阅读密钥。把文件内容保存为**私有仓库**的 Actions Secret `MOBILE_READ_KEY`。再添加 Actions 变量 `MOBILE_TARGET`，值为 `用户名/公开项目名`，运行一次私有仓库的 SummerDay 工作流。

   ```sh
   python -c "import pathlib,secrets; p=pathlib.Path('.private/pair.key'); p.parent.mkdir(mode=0o700,exist_ok=True); p.open('x').write(secrets.token_urlsafe(32))"
   ```

3. 在自己的 Pages 页面打开「设置 → 配对私人阅读设备」，粘贴阅读密钥。也可用离线工具将自己的 Pages 地址与 `#pair=` 和阅读密钥拼接成二维码。用系统相机扫描，在常用浏览器中打开。首次配对后，收藏不带片段的普通网址即可。

私有任务先压缩卡片与状态，按 64 KiB 补齐后用 AES-256-GCM 加密，只向公开项目的独立 `mobile-data` 分支发布密文。外部可见更新时间、文件大小和归档月份。配对页面会清除地址片段，浏览器在 IndexedDB 保存不可导出的解密密钥与加密缓存。请仅使用可信的 Pages 站点，同一来源的其他页面也可能访问浏览器存储。

配对时，阅读器会向浏览器申请持久存储。在「设置 → 私人阅读」可查看申请结果。若本机记录暂时无法读取，可选择「重新读取」。清除站点数据后，请用原配对码或私人入口恢复，云端订阅仍保留在私有仓库。

**二维码和私人入口可重复使用，持有者能读取私人内容。** 不要发送到在线二维码网站或共享收藏夹。更换设备时可在设置中移除本机阅读权限。若二维码泄露，请更换 `MOBILE_READ_KEY`，重新同步并配对。旧密钥仍可解密历史版本，已保存的副本无法远程撤回。

### 方式二 · 本机私人版

在项目根目录使用 Python 3.11 和 Node.js 24。命令适用于 Windows、macOS 和 Linux。

```sh
conda env create -f environment.yml
conda activate summerday
npm ci --prefix web
npm run build --prefix web
python -m pipeline.main serve
```

打开 [本机私人版](http://127.0.0.1:17836/) 并添加订阅。服务只监听本机。配置模型时，将 `.env.example` 复制为 `.env` 并填写密钥。DeepSeek 用户也可以在根目录放置 `api.txt`，第一行模型名，第二行密钥。本地配置与结果已加入 Git 忽略规则。修改环境文件后重启服务。

Windows 上完成一次构建后，可以双击 `SummerDay.cmd` 打开私人版。运行期间保留服务窗口，关闭窗口会停止本机网页服务。

- 手动更新或在系统调度器中运行 `python -m pipeline.main sync --local`。工作目录为项目根目录，使用 summerday 环境中的 Python。
- 本机订阅位于 `config/subscriptions.local.json`，结果写入 `data/local/`。无法常驻服务时，可以在桌面 Chrome 或 Edge 打开线上阅读器，在设置中选择「打开本机信息流」并授权读取 **data/local** 文件夹。页面每分钟检查文件时间，刷新或关闭页面即断开。只选择结果文件夹，请勿选择项目根目录。
- 私人版中的模型服务会接收摘要所需的标题、简介和转写内容。外部封面由原平台提供。收藏、已读和主题保存在浏览器本地。GitHub 令牌默认保存在页面内存中，勾选记住后同源页面可读，共享设备请勿勾选。
- 自选离线转写可在同一环境中执行 `python -m pip install sherpa-onnx numpy imageio-ffmpeg`。从 [Sherpa-ONNX SenseVoice](https://k2-fsa.github.io/sherpa/onnx/sense-voice/pretrained.html) 取得含 `model.int8.onnx` 和 `tokens.txt` 的模型目录，在 `.env` 配置 `LOCAL_ASR_DIR`。离线模式只在本机启用，媒体下载上限为 120 MiB。模型和媒体不随阅读器分发。

## 更新与模型

| 北京时间 | 用途 |
| --- | --- |
| 01:15 | 检查深夜投稿 |
| 08:45 | 抓取早间节目、补查字幕、汇总晨报 |
| 20:45 | 补抓晚间内容，更新当日晨报 |

GitHub 队列可能延迟。定时任务按北京时间划分日期。后续拿到更高质量文本会重做卡片。单个来源不可用时保留已有卡片。平台限流、付费内容、视频没有字幕或缺少授权都可能影响结果。简介摘要不能代表完整节目，重要信息请回原站核对。暂停或取消订阅会在同步后移除对应卡片，Git 历史中的既有副本仍会保留。

### B 站全文与补充字幕

即使播放器显示试看，同步任务也会单独检查单集视频的字幕。只要字幕通过全片时间覆盖检查，就可以生成全文解读。没有完整字幕时，已开启转写的运行器会尝试获取完整音频，不使用试看音轨。每次同步还会轮流补查近期仅有简介的视频。取得全文后，任务会重新生成卡片并更新保留期内对应的晨报。

浏览器的 B 站登录状态不会随配对传到 GitHub。云端任务无法调用本机插件。需要补充字幕时，请使用有权处理的完整字幕，保留起止时间，使用 UTF-8 编码，单个文件不超过 2 MiB。

- 在「视频简介 → 用插件导出的字幕补全分析」打开私有仓库的文件编辑器，粘贴 SRT 内容并提交。
- 也可以将文件放在本机或私有仓库的 `data/subtitles/` 下。支持插件默认的 `视频标题_BV号_字幕.srt` 文件名，也支持按 BV 号命名的 `.srt`、`.vtt` 和 B 站 `.json` 文件。

摘要模型会收到字幕内容。提交到私有仓库的文件会保留在提交历史中，请勿提交到公开仓库。过短或格式错误的文件不会替换已有全文。

### 运行配置

| 配置 | 用途 |
| --- | --- |
| `LLM_API_KEY`、`LLM_BASE_URL`、`LLM_MODEL` | OpenAI 兼容接口。默认 [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) 的 `https://api.deepseek.com/v1` 和 `deepseek-flash` |
| `BILI_SESSDATA` | 可选的个人 B 站会话，仅用于平台请求。请将它视为登录凭据 |
| `RUNNER_ASR=true` | 私有仓库的 Actions 变量。在运行器内用 SenseVoice 转写可获取的完整音频，占用额外运行时间。模型下载或转写失败时使用已有字幕或简介 |
| `ASR_ENABLED=true`、`ASR_API_KEY`、`ASR_BASE_URL`、`ASR_MODEL` | 上传音频至所选转写服务，需兼容 `/audio/transcriptions`。默认关闭，云端限制 24 MiB |
| `ASR_MAX_MINUTES`、`INITIAL_BACKFILL_COUNT`、`HOT_FEED_DAYS` | 默认 90 分钟、3 条、30 天 |
| `SUBSCRIPTIONS_JSON` | 私有 Actions 高级覆盖项。设置后优先于文件，网页编辑不会改变该值 |
| `NOTIFY_WEBHOOK_URL`、`NOTIFY_PROVIDER`、`SITE_URL` | 可选晨报推送。支持 feishu、dingtalk、wecom、bark、telegram、generic。Telegram 另配 `NOTIFY_TELEGRAM_CHAT_ID` |

其他模型可使用 `https://api.openai.com/v1`、`https://api.siliconflow.cn/v1` 或 `https://openrouter.ai/api/v1`，同时选择服务商支持结构化 JSON 的模型和匹配密钥。Webhook 启用后会向指定服务发送晨报，默认每天 08:45 后首次成功推送一次。

## 开发与验证

前端使用 React、TypeScript、Tailwind 和 Fuse.js。Python 引擎独立于前端构建。本机数据目录位于 Vite 静态目录之外。请勿把私有文件放入 `web/public`。

```sh
python -m pytest -q
npm test --prefix web
npm run build --prefix web
python -m pipeline.main audit-privacy --dist
```

浏览器回归测试需要 Chrome。在一个终端执行 `npm run preview --prefix web -- --port 4288`，另一个终端执行 `npm run smoke --prefix web`。发布前运行隐私审计，检查 Git 索引、可达历史和构建产物。审计不能撤销已推送的秘密，若发生意外泄漏应立即吊销并轮换相关凭据。

[MIT 许可](LICENSE) 覆盖项目代码。原平台内容和第三方模型遵循各自条款。
