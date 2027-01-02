# Changelog

Full release narratives now live in versioned files under `releases/`. This file stays as the index and summary entry point.

## [2.20.0] - 2027-01-02

- EN: Major multimodal creation, Arena, and visual recipe studio release: introduces the provider-centric multi-modal model workbench with lossless legacy migration, cross-workspace media handoff & video frame shot continuation, full-modality Arena (Text + Image + Video) with telemetry, Blind Mode, and PNG/HTML/Markdown report export + PNG replay import, native Chrome Extension Side Panel with context menus and live dual-window sync, pluggable `VideoAdapterRegistry` lighting up SiliconFlow (Wan), DashScope (Wan), Gemini (Veo), and `fal.ai` plus Volcengine Ark text & gateway image support, variableized visual recipe workflows with 2–4 column per-column variable overrides, toolbar variable drawer, and Visual Recipe cards, alongside Windows 1280px desktop header polish and community fixes (#433–#439). [Release notes](releases/v2.20.0.en.md)
- 中文：年度多模态创作、全模态竞技场与视觉配方工作台大版本：推出按提供商统一多模态模型配置与旧配置无损归并、跨工作区媒体接力与视频截帧续拍、含遥测/盲测/报告导出与考题图复现的文本+图像+视频全模态 Arena、零 Host 权限的 Chrome 扩展原生 Side Panel 与双窗口实时同步、可插拔 `VideoAdapterRegistry` 零新增 Key 点亮硅基/百炼/Gemini Veo 并接入 `fal.ai` 与火山方舟文本/网关生图、视频与图像参考复刻变量化、2–4 列单列变量覆写抽卡、工具栏变量抽屉与 Visual Recipe 配方卡，并包含 Windows 桌面端 1280px 顶栏优化与 7 项社区修复（#433–#439）。[版本说明](releases/v2.20.0.zh-CN.md)

## [2.20.0-beta.5] - 2027-01-02

- EN: Fifth `v2.20.0` release-candidate preview carrying the complete F0–F5 multimodal studio stack with Windows 1280px integrated-titlebar header overlap fix, override badge & Default Models i18n polish, zero-warning lint, cross-window hydration sync race fix, and seven community fixes: Gemini parallel tool-call history replay (#433), Ollama/OpenRouter `reasoning` extraction (#434), multi-message tool history preservation (#435), concurrent `VariableManager` write safety (#436), Vercel doc screenshot links (#437), single-pass evaluation HTML entity unescaping (#438), and custom request header validation/normalization hardening (#439). [Release notes](releases/v2.20.0-beta.5.en.md)
- 中文：`v2.20.0` 第五个公开预览版（正式版前候选），在完整搭载 F0–F5 多模态工作台基础上，新增 Windows 桌面端 1280px 顶栏防重叠修复、单列覆写徽章与三语「默认模型」打磨、全仓零 warning 清理、跨窗口初始化同步竞态根治，并集中合入 7 项社区修复：Gemini 并行工具调用历史回放（#433）、Ollama/OpenRouter 思考内容提取（#434）、多消息工具历史保留（#435）、多窗口变量并发写入防覆盖（#436）、Vercel 文档截图断链修复（#437）、评估补丁单遍实体反转义（#438）与自定义请求头安全加固（#439）。[版本说明](releases/v2.20.0-beta.5.zh-CN.md)

## [2.20.0-beta.4] - 2027-01-02

- EN: Fourth `v2.20.0` preview carrying the full six-feature multimodal upgrade (F0–F5: provider-centric multi-modal workbench, media handoff & video frame continuation, full-modality Arena with video columns and report exports, Chrome extension Side Panel with live sync, `VideoAdapterRegistry` + SiliconFlow/DashScope/Gemini/`fal.ai` expansion, and variableized visual recipe workflows), while fixing a Vue runtime directive warning in `WorkspaceGardenMenu.vue` so the full CI E2E gate passes cleanly. [Release notes](releases/v2.20.0-beta.4.en.md)
- 中文：`v2.20.0` 第四个公开预览版，完整承载 F0–F5 六大核心多模态特性（按提供商统一多模态配置、跨工作区媒体接力与视频截帧续拍、含视频列的全模态 Arena 与报告导出、Chrome 扩展 Side Panel 与双窗口实时同步、`VideoAdapterRegistry` 与硅基/百炼/Gemini/`fal.ai` 视频扩展，以及变量化视觉配方与单列抽卡工作流），并修复 `WorkspaceGardenMenu.vue` 的 Vue 运行时指令告警以通过完整 CI E2E 发布门禁。[版本说明](releases/v2.20.0-beta.4.zh-CN.md)

## [2.20.0-beta.3] - 2027-01-02

- EN: Third `v2.20.0` preview completing the full six-feature multimodal upgrade: adds pluggable `VideoAdapterRegistry`, zero-extra-key video generation on SiliconFlow (Wan), DashScope (Wan), and Google Gemini (Veo), Volcengine Ark text preset, Magpie/custom gateway image support, `fal.ai` unified image/video integration, and Arena video columns with report exports; brings video reference variableization/migration, unified image reference dialog, 2–4 column per-column variable overrides, toolbar variable drawer, and Visual Recipe PNG/HTML cards with sanitized Prompt Garden submission; and fixes a dual-window live-sync startup race. [Release notes](releases/v2.20.0-beta.3.en.md)
- 中文：`v2.20.0` 第三个公开预览版，集齐全部六大核心多模态特性：新增可插拔 `VideoAdapterRegistry`、硅基流动/阿里云百炼/Google Gemini Veo 视频零新增 Key 点亮、火山方舟文本预设、网关生图、`fal.ai` 图+视聚合接入与 Arena 视频列及报告导出；上线视频参考复刻变量化与迁移、统一图像参考弹窗、图/视频 2–4 列单列变量抽卡、工具栏变量抽屉及 Visual Recipe 配方卡与 Prompt Garden 脱敏投稿；并根治双窗口实时同步启动竞态。[版本说明](releases/v2.20.0-beta.3.zh-CN.md)

## [2.20.0-beta.2] - 2027-01-01

- EN: Second `v2.20.0` preview release carrying the full provider-centric multi-modal workbench, multimodal handoff & video frame continuation, Arena telemetry/blind mode/benchmark report export, and Chrome extension Side Panel with live dual-window sync, while updating `cross-window-conflict.spec.ts` to validate both clean live-sync propagation and dirty-draft conflict protection in CI. [Release notes](releases/v2.20.0-beta.2.en.md)
- 中文：`v2.20.0` 第二个公开预览版，包含按提供商统一多模态配置、跨工作区多模态接力与视频截帧续拍、Arena 遥测/盲测/对比报告导出及 Chrome 扩展 Side Panel 与双窗口实时同步，并更新 `cross-window-conflict.spec.ts` 同时覆盖干净窗口实时同步与并发脏草稿冲突保护以通过完整 CI 发布门禁。[版本说明](releases/v2.20.0-beta.2.zh-CN.md)

## [2.20.0-beta.1] - 2027-01-01

- EN: Preview release introducing the provider-centric multi-modal model configuration workbench (configure one provider connection for text, image, and video with lossless legacy migration, official logos, protocol auto-detection, local discovery picker, and video draft probing), an in-app multimodal media handoff pipeline with video tail/current-frame shot continuation and reproducible video favorite examples, Arena telemetry (TTFT/latency/tok/s), collapsible System Prompt, Blind Mode, and PNG/HTML/Markdown benchmark report exports with PNG replay import, plus a native Chrome extension Side Panel with context menus and live dual-window sync. [Release notes](releases/v2.20.0-beta.1.en.md)
- 中文：大版本公开预览版，推出按提供商统一配置多模态模型工作台（配一次连接同时点亮文本/图像/视频，支持旧配置无损自动归并、官方图标、协议探测、本地服务选择器与视频草稿测连）、跨工作区多模态图片接力与视频截尾帧/当前帧续拍及视频可复现收藏、Arena 耗时/TTFT/tok/s 遥测与折叠 System Prompt/匿名盲测/PNG 与交互式 HTML 对比报告导出（支持拖图复现考题），以及 Chrome 扩展原生 Side Panel 侧边栏、右键划词菜单与双开窗口实时同步。[版本说明](releases/v2.20.0-beta.1.zh-CN.md)

## [2.19.5] - 2026-12-31

- EN: Harden OpenAI, Anthropic, and Gemini tool-call streaming, parallel tool round-trips, Responses API stream errors, and Gemini reasoning preservation (#415, #417, #419, #421–#423, #431); fix evaluation HTML entity preservation (#430) and active-language default message template resolution (#425); harden MCP run cancellation, idempotent concurrent history saves, slot cleanup, tool-call retention, chained message selection, and user-only test evaluations (#410–#413, #416, #424, #426); and improve variable CSV/TXT import, multi-line table editing, 10,000-character limit parity, brace preservation, OpenAI `developer`/content-part context imports, and video reverse modal cancellation (#409, #418, #420, #427–#429, #432). [Release notes](releases/v2.19.5.en.md)
- 中文：全面加固 OpenAI、Anthropic 与 Gemini 的流式工具调用、并行工具往返、Responses API 流式错误上报与非流式思考内容保留（#415、#417、#419、#421–#423、#431）；修复评估建议应用破坏 HTML 实体（#430）与默认对话消息模板语言解析问题（#425）；加固 MCP 运行取消、并发历史写入幂等、槽位释放、工具调用保留、链式消息优化目标持久化与无系统提示词测试评估（#410–#413、#416、#424、#426）；并完善变量 CSV/TXT 导入回环、多行编辑、10,000 字符上限对齐、花括号保留、OpenAI `developer`/分段文本上下文导入及视频复刻弹窗取消处理（#409、#418、#420、#427–#429、#432）。[版本说明](releases/v2.19.5.zh-CN.md)

## [2.19.4] - 2026-12-22

- EN: Refine data backup reminders into a change-aware 30-day policy backed by asset fingerprinting across favorites, custom templates, and model connections, add last-backup status and a reminder toggle in Data Manager with calmer warning-dot badges in the header, and refresh the Chrome extension's bilingual store summaries and archived store screenshots. [Release notes](releases/v2.19.4.en.md)
- 中文：将数据备份提醒升级为基于资产指纹（收藏夹、自定义模板与模型配置）的变更后 30 天提醒策略，在数据管理中新增上次备份状态与提醒开关并柔和化顶栏提示红点，同时更新 Chrome 扩展的中英文商店摘要文案与归档商店截图。[版本说明](releases/v2.19.4.zh-CN.md)

## [2.19.3] - 2026-12-21

- EN: Soften glare across Light, Classic, and Blue themes (including synced desktop titlebar chrome), streamline desktop header actions with a unified Settings popover and calibrated solid primary CTAs, add desktop search/status filtering and overflow actions to model management, refine template/conversation/test-input layout ergonomics, replace theme icons with two-tone color swatches, align exported favorite HTML/PNG share cards with the softened Studio palette, and enforce deterministic sorting tie-breakers across core and UI lists. [Release notes](releases/v2.19.3.en.md)
- 中文：柔化日间、米杏与蓝色主题的浅色眩光并同步桌面标题栏配色，精简顶栏操作（整合「配置」菜单）并校准 6 套主题的柔和实心主按钮，为桌面端模型管理补齐搜索、启停筛选与开关/折叠操作，优化模板管理、多轮对话行与测试输入折叠体验，主题选择器升级为双色圆形色点，统一收藏导出 HTML/PNG 分享卡片视觉，并在核心与 UI 列表排序中补齐确定性次级排序键。[版本说明](releases/v2.19.3.zh-CN.md)

## [2.19.2] - 2026-12-20

- EN: Integrate native window controls into the desktop app header with live theme sync and fullscreen recovery, disable HTML escaping in Mustache and image reference templates (#393), unify string-aware LLM JSON/Markdown fence parsing (#406), stop Chinese evaluation fallback from misreading prose units like "100 分制" as scores (#408), make prompt history chain deletion atomic (#407), harden Favorite/Model/Context storage consistency and dynamic favorite stats, fix Favorites category dropdown sync and editor category visibility, and patch security dependencies with stronger core guardrails. [Release notes](releases/v2.19.2.en.md)
- 中文：桌面端新增一体化标题栏并支持深浅主题实时同步与全屏恢复，关闭 Mustache 与图像参考模板的多余 HTML 转义（#393），统一并加固含 Markdown 代码块的 LLM JSON 围栏解析（#406），修复中文评估文本降级解析将「100 分制」误当满分的问题（#408），将提示词历史链删除改为单次原子更新（#407），加固收藏/模型/上下文存储一致性与收藏实时统计，修复收藏夹分类下拉同步与编辑弹窗分类显示问题，并同步升级安全依赖与核心代码守卫。[版本说明](releases/v2.19.2.zh-CN.md)

## [2.19.2-beta.1] - 2026-12-20

- EN: Disable HTML escaping in Mustache and image reference templates (#393), unify string-aware LLM JSON/Markdown fence parsing (#406), make prompt history chain deletion atomic (#407), harden Favorite/Model/Context storage consistency and dynamic favorite stats, fix Favorites category dropdown sync and editor category visibility, and patch security dependencies with stronger core lint/guardrails. [Release notes](releases/v2.19.2-beta.1.en.md)
- 中文：关闭 Mustache 与图像参考模板的多余 HTML 转义（#393），统一并加固含 Markdown 代码块的 LLM JSON 围栏解析（#406），将提示词历史链删除改为单次原子更新（#407），加固收藏/模型/上下文存储一致性与收藏实时统计，修复收藏夹分类下拉同步与编辑弹窗分类显示问题，并同步升级安全依赖与核心代码守卫。[版本说明](releases/v2.19.2-beta.1.zh-CN.md)

## [2.19.1] - 2026-12-16

- EN: Harden access control on Vercel (`middleware.js` / `api/auth.js` full-path protection, HMAC-derived cookies, constant-time checks, same-origin & rate limiting) and Docker `/mcp` (Nginx Basic Auth, no wildcard CORS, loopback binding, DNS-rebinding/Origin checks, bounded TTL session map, and sanitized compose defaults/startup logs), while fixing UTF-8 WebDAV Basic Auth (#403), non-base64/parameterized data URL image downloads (#404), and Vercel passwords containing `=` (#399). Thanks to [Qedix by Qohere](https://qedix.qohere.ai) (`@qedix`) for responsible disclosure. [Release notes](releases/v2.19.1.en.md)
- 中文：全面加固 Vercel（`middleware.js` / `api/auth.js` 全路径拦截、HMAC 签名 Cookie、常量时间校验、同源与限流）和 Docker `/mcp`（Nginx Basic 认证、移除通配符 CORS、回环监听、Origin 与 DNS Rebinding 防护、有界带 TTL 会话表及清理默认弱密码/启动日志明文）的访问控制，并修复 WebDAV UTF-8 凭据编码（#403）、非 Base64 与带参数 `data:` URL 图片下载（#404）及含 `=` 访问密码兼容问题（#399）。感谢 [Qedix by Qohere](https://qedix.qohere.ai)（`@qedix`）负责任披露。[版本说明](releases/v2.19.1.zh-CN.md)

## [2.19.0] - 2026-12-08

- EN: Redesign the entire UI around the Precision Studio 6-theme token system, add one-step zero-model DeepSeek quick setup across Basic, Context, Image, and Arena workspaces, unify `Ctrl/⌘ + Enter` submission shortcuts, move all text model connection tests to zero-persistence in-memory drafts with save-time validation, fix Chrome 88+ and password-manager input alignment edge cases, and upgrade `vue-i18n` (`11.4.27`) and `dompurify` (`3.5.1`). [Release notes](releases/v2.19.0.en.md)
- 中文：全面升级 Precision Studio 6 套主题设计体系，新增覆盖基础、上下文、图像与竞技场的零模型一键 DeepSeek 快速配置引导，全站统一 `Ctrl/⌘ + Enter` 提交快捷键，将全部文本模型测连重构为带保存同源校验的纯内存草稿零落盘方案，修复 Chrome 88+ 与密码管理器占位偏移等细节，并升级 `vue-i18n`（`11.4.27`）与 `dompurify`（`3.5.1`）。[版本说明](releases/v2.19.0.zh-CN.md)

## [2.18.1] - 2026-12-07

- EN: Fix Windows NSIS false "cannot be closed" upgrade loops and `/S` silent failures with native Win32 process checks, preserve existing installations with actionable locked-file diagnostics, refresh built-in text and image model presets (including `MiniMax-M3.1-Flash`) with legacy migrations, harden SQLite cold-start concurrency, and add native MCP server instructions. [Release notes](releases/v2.18.1.en.md)
- 中文：修复 Windows NSIS 安装包无进程时误报「无法关闭」与 `/S` 静默升级失败问题，改用原生 Win32 进程检测并在失败时保留旧安装、明确提示占用进程或被锁文件；更新内置文本/生图模型预设（含 `MiniMax-M3.1-Flash`）与旧默认迁移；增强 SQLite 并发冷启动锁重试；为 MCP 服务端补充原生 instructions 说明。[版本说明](releases/v2.18.1.zh-CN.md)

## [2.18.1-beta.1] - 2026-12-04

- EN: Replace fragile shell-based Windows NSIS process checks with native Win32 handle-verified checks, preserve existing installations and surface exact blocking processes or locked files on upgrade failure, refresh built-in text and image model defaults with legacy migrations, and add native MCP server instructions. [Release notes](releases/v2.18.1-beta.1.en.md)
- 中文：重做 Windows NSIS 安装器进程检测与静默升级流程，修复无进程时误报「无法关闭」与 `/S` 静默升级异常并在失败时保留旧安装、明确提示占用进程或被锁文件；更新内置文本/生图模型预设与旧默认迁移；为 MCP 服务端补充原生 instructions 说明。[版本说明](releases/v2.18.1-beta.1.zh-CN.md)

## [2.18.0] - 2026-12-02

- EN: Trim clips, sample keyframes with vision models, and fetch direct URLs in Video Replicate. Default new sessions to User Prompt Optimization, add expandable quick-card help modals backed by slimmed bilingual docs, and ship native Windows ARM64 desktop builds with unified auto-updates. [Release notes](releases/v2.18.0.en.md)
- 中文：参考视频复刻支持片段裁剪、抽帧识图分析与直链拉取；默认入口改为用户提示词工作区，内置帮助升级为同源文档速查卡并精简全站文档，桌面端新增原生 Windows ARM64 安装包与自动更新支持。[版本说明](releases/v2.18.0.zh-CN.md)

## [2.17.3] - 2026-12-01

- EN: Manage video connections, turn reference clips into prompts, and run video generation through MCP (`0.2.0-beta.5`). Improve autonomous MCP tool ergonomics and keep explicit constraints intact in general prompt optimization. [Release notes](releases/v2.17.3.en.md)
- 中文：MCP（`0.2.0-beta.5`）新增视频模型管理、参考视频复刻与视频生成支持，完善 AI 自主调用时的状态、标识与错误提示，并增强默认通用优化模板的约束保留与防重复表现。[版本说明](releases/v2.17.3.zh-CN.md)

## [2.17.2] - 2026-11-28

- EN: Connect a ChatGPT subscription to use eligible text models in the desktop app. Turn a reference video into an editable prompt, manage text, image and video connections from one place, and recover the workspace when storage initialization is slow. [Release notes](releases/v2.17.2.en.md)
- 中文：桌面版可连接 ChatGPT 订阅并使用套餐内的文本模型。视频工作区可从参考视频生成可编辑的提示词。文本、图像和视频连接统一管理，存储初始化较慢时也能恢复工作区。[版本说明](releases/v2.17.2.zh-CN.md)

## [2.17.0] - 2026-11-28

- EN: Write video prompts and compare generated clips side by side. The MCP preview lets an AI assistant test prompts with models you configured in the desktop or web app. Multi-image optimization preserves your reference images, and the desktop app migrates existing data to SQLite on first launch after upgrading. [Release notes](releases/v2.17.0.en.md)
- 中文：视频工作区支持优化提示词和并排对比成片。通过 MCP 预览版，AI 助手可用桌面版或网页版里已配置的模型测试提示词。多图优化保留原始参考图，桌面版升级后首次启动会将已有数据迁移到 SQLite。[版本说明](releases/v2.17.0.zh-CN.md)

## [2.17.0-beta.5] - 2026-11-28
- EN: Compare generated videos side by side, optimize multi-image prompts while keeping the original references, and connect MCP clients through npm. [Release notes](releases/v2.17.0-beta.5.en.md)
- 中文：新增视频工作区，可并排比较不同模型或提示词生成的视频。多图优化保留原始参考图，MCP 客户端改用 npm 包连接。[版本说明](releases/v2.17.0-beta.5.zh-CN.md)

## [2.17.0-beta.4] - 2026-11-24
- EN: Compare configured models or prompt versions in a single MCP run. [Release Notes (EN)](releases/v2.17.0-beta.4.en.md)
- 中文：MCP 对照统一使用产品批量测试，可在顶部运行成果中并排回看新旧结果。[版本说明（中文）](releases/v2.17.0-beta.4.zh-CN.md)

## [2.17.0-beta.3] - 2026-11-24
- EN: Connect an MCP client to desktop SQLite or an authorized browser profile to optimize prompts, test models and reopen saved results. See [Release Notes (EN)](releases/v2.17.0-beta.3.en.md).
- 中文：MCP 默认连接桌面 SQLite，也支持按浏览器资料授权连接网页，使用已有模型优化、测试提示词并重开已保存结果。参见 [版本说明（中文）](releases/v2.17.0-beta.3.zh-CN.md)。

## [2.17.0-beta.2] - 2026-11-24
- EN: Preview desktop shared SQLite storage with automatic first-run migration from legacy JSON, safer quit and startup error handling, and atomic concurrency fixes for history, templates, preferences, and IndexedDB updates. See [Release Notes (EN)](releases/v2.17.0-beta.2.en.md).
- 中文：本预览版将桌面端结构化存储切换为本地 SQLite（WAL 模式），首次启动自动从旧版 JSON 原子迁移并保留历史文件，同时强化退出保存、启动异常提示及历史/模板/偏好/IndexedDB 并发一致性。参见 [版本说明（中文）](releases/v2.17.0-beta.2.zh-CN.md)。

## [2.16.2] - 2026-11-23
- EN: Improve compatibility with OpenAI-compatible image APIs by using provider defaults for optional settings. See [Release Notes (EN)](releases/v2.16.2.en.md).
- 中文：可选生图参数留空时使用服务端默认值，改善 OpenAI 兼容生图接口的参数兼容性。参见 [版本说明（中文）](releases/v2.16.2.zh-CN.md)。

## [2.16.1] - 2026-11-23
- EN: Save workspace drafts across reloads and desktop restarts, keep reported token usage with test results, and save multiple results as examples. See [Release Notes (EN)](releases/v2.16.1.en.md).
- 中文：刷新页面和重开桌面应用后恢复工作区草稿，随测试结果保存模型报告的 token 用量，并支持批量收藏测试示例。参见 [版本说明（中文）](releases/v2.16.1.zh-CN.md)。

## [2.16.0] - 2026-11-18
- EN: Adjust reasoning and other model parameters from the model selector, compare different settings for the same model, and restore reasoning text visibility and wrapping. See [Release Notes (EN)](releases/v2.16.0.en.md).
- 中文：在模型下拉框内调整思考强度和其他参数，支持对比同一模型的不同设置，恢复思考内容显示与自动换行。参见 [版本说明（中文）](releases/v2.16.0.zh-CN.md)。

## [2.15.2] - 2026-11-09
- EN: Restore wrapping and Stop controls for streamed output, update Vue I18n and Hono Node Server security dependencies, improve Garden browsing, and add optional GPT Image 2.6 GIF output. See [Release Notes (EN)](releases/v2.15.2.en.md).
- 中文：恢复流式输出自动换行和停止按钮，升级 Vue I18n 与 Hono Node Server 安全依赖，完善 Garden 浏览，并支持 GPT Image 2.6 可选 GIF 输出。参见 [版本说明（中文）](releases/v2.15.2.zh-CN.md)。

## [2.15.1] - 2026-11-03
- EN: Fix collapsed selectors in Function Models, improve shared HTML/SVG previews and error reporting, and add Prompt Garden evaluation prompts to Arena. See [Release Notes (EN)](releases/v2.15.1.en.md).
- 中文：修复功能模型选择框被挤成竖排的问题，完善共用 HTML/SVG 预览及错误显示，并接入 Prompt Garden 竞技场测评题。参见 [版本说明（中文）](releases/v2.15.1.zh-CN.md)。

## [2.15.0] - 2026-11-03
- EN: Add Arena, a shared-input workspace for comparing multiple text and image models side by side. Support independent test columns, desktop and mobile comparison layouts, and session/backup integration while reusing existing output controls. See [Release Notes (EN)](releases/v2.15.0.en.md).
- 中文：新增竞技场，使用同一份输入并排比较多个文本及图像模型；支持独立测试栏、桌面与移动端对比布局，并接入现有会话与备份机制，沿用已有结果操作。参见 [版本说明（中文）](releases/v2.15.0.zh-CN.md)。

## [2.15.0-beta.1] - 2026-11-03
- EN: Preview Arena, a shared-input workspace for comparing multiple text and image models side by side. Add independent test columns, desktop and mobile comparison layouts, and session/backup integration while reusing existing output controls. See [Release Notes (EN)](releases/v2.15.0-beta.1.en.md).
- 中文：本预览版新增竞技场，使用同一份输入并排比较多个文本及图像模型；支持独立测试栏、桌面与移动端对比布局，并接入现有会话与备份机制，沿用已有结果操作。参见 [版本说明（中文）](releases/v2.15.0-beta.1.zh-CN.md)。

## [2.14.0] - 2026-11-02
- EN: Add local-service discovery and guided model setup, unified workspace controls and prompt-source previews, and reorganized data management and cloud backups. Fix explicit configuration clears and delayed hover previews. See [Release Notes (EN)](releases/v2.14.0.en.md).
- 中文：新增本机服务发现与模型连接引导，统一工作区控件和提示词来源预览，整理数据管理及云备份流程，并修复配置清空与延迟悬浮预览问题。参见 [版本说明（中文）](releases/v2.14.0.zh-CN.md)。

## [2.14.0-beta.1] - 2026-11-02
- EN: Preview local-service discovery and guided model setup, unified workspace controls and prompt-source previews, and reorganized data management and cloud backups. Fix explicit configuration clears and delayed hover previews. See [Release Notes (EN)](releases/v2.14.0-beta.1.en.md).
- 中文：本预览版新增本机服务发现与模型连接引导，统一工作区控件和提示词来源预览，整理数据管理及云备份流程，并修复配置清空与延迟悬浮预览问题。参见 [版本说明（中文）](releases/v2.14.0-beta.1.zh-CN.md)。

## [2.13.0] - 2026-10-28
- EN: Render interactive HTML inside Markdown results across Web, Desktop and the browser extension, with bounded concurrent output rendering. Improve backup integrity and cloud-backup import codes, preserve model selections and saved parameters, and refine image-editing templates. See [Release Notes (EN)](releases/v2.13.0.en.md).
- 中文：Web、桌面和浏览器扩展统一支持 Markdown 内的交互式 HTML 预览，并限制并发输出的渲染开销；增强备份完整性和云备份导入码，保留模型选择与已保存参数，完善图片编辑模板。参见 [版本说明（中文）](releases/v2.13.0.zh-CN.md)。

## [2.13.0-beta.1] - 2026-10-28
- EN: Preview interactive HTML blocks directly inside Markdown output, with unified Preview/Source controls and bounded streaming and rendering. Strengthen backup integrity, add cloud backup import codes, preserve model selections and parameters, and refine image-editing templates. The extension's content security policy blocks interactive HTML scripts; use the Web version for this feature. See [Release Notes (EN)](releases/v2.13.0-beta.1.en.md).
- 中文：本预览版支持 Markdown 中的 HTML 块就地交互，统一预览与原文入口，并重构流式输出与渲染的资源管理；增强备份完整性、新增云备份导入码，修复模型选择与参数保留，完善图片编辑模板。浏览器端的 HTML 交互已验证 Web 版，扩展端脚本受内容安全策略限制。参见 [版本说明（中文）](releases/v2.13.0-beta.1.zh-CN.md)。

## [2.12.0] - 2026-10-25
- EN: Add mobile layouts across seven workspaces and management views, side-by-side testing and an installable Web PWA, with protected updates and workspace recovery. Fix global settings restoration and reconnect automatic variable extraction, including phone verification. See [Release Notes (EN)](releases/v2.12.0.en.md).
- 中文：新增七工作区与管理功能的移动布局、测试结果并排对比和可安装 Web PWA，完善更新保护与工作区恢复；修复全局设置恢复和自动提取变量，并完成手机验证。参见 [版本说明（中文）](releases/v2.12.0.zh-CN.md)。

## [2.12.0-beta.1] - 2026-10-23
- EN: This preview adds mobile layouts across seven workspaces, phone-friendly management views, and an installable Web PWA. It strengthens workspace recovery, cross-window saves and update protection, with preview images isolated from stable latest tags. See [Release Notes (EN)](releases/v2.12.0-beta.1.en.md).
- 中文：本预览版新增七工作区移动布局、适合手机的管理页面和可安装 Web PWA，增强工作区恢复、跨窗口保存与更新保护，并将预览镜像与稳定版 latest 标签隔离。参见 [版本说明（中文）](releases/v2.12.0-beta.1.zh-CN.md)。

## [2.11.13] - 2026-10-22
- EN: This security maintenance release updates build and Docker Node.js to 24.22.1 and resolves known npm dependency advisories. Desktop Electron is upgraded, but its embedded Node.js security update remains pending upstream. See [Release Notes (EN)](releases/v2.11.13.en.md).
- 中文：本次安全维护版本将构建与 Docker 的 Node.js 升级至 24.22.1，并修复已知 npm 依赖漏洞。桌面 Electron 已升级，内置 Node.js 的本次安全补丁仍待上游发布。参见 [版本说明（中文）](releases/v2.11.13.zh-CN.md)。

## [2.11.12] - 2026-10-19
- EN: This patch adds desktop model network settings with system, direct, and manual HTTP proxy modes, domain bypass rules, and connection-route feedback. See [Release Notes (EN)](releases/v2.11.12.en.md).
- 中文：本次补丁新增桌面端模型网络设置，支持跟随系统、直接连接和手动 HTTP 代理，可配置域名绕过规则并查看连接测试的实际路由。参见 [版本说明（中文）](releases/v2.11.12.zh-CN.md)。

## [2.11.11] - 2026-10-09
- EN: This maintenance release fixes evaluation model priority, unavailable model selection, asynchronous refresh and save ordering, and function-model backup restoration. It also includes automatic preparation of oversized image uploads and clearer first-time setup guides. See [Release Notes (EN)](releases/v2.11.11.en.md).
- 中文：本次维护版本修复评估模型优先级、失效模型选择、异步刷新与保存顺序，以及功能模型设置的备份恢复，并包含大图上传自动处理和更清晰的首次使用指南。参见 [版本说明（中文）](releases/v2.11.11.zh-CN.md)。

## [2.11.10] - 2026-09-10
- EN: This patch closes an access-password bypass, restores first-use model configuration and model-category tabs, refreshes model and dependency catalogs, preserves restored history order, and completes the Node.js 24 desktop/CI migration. See [Release Notes (EN)](releases/v2.11.10.en.md).
- 中文：本次补丁修复访问密码绕过问题，恢复首次使用时的模型配置入口与模型分类标签，更新模型和依赖目录，保持历史记录恢复顺序，并完成 Node.js 24 的桌面端与 CI 迁移。参见 [版本说明（中文）](releases/v2.11.10.zh-CN.md)。

## [2.11.9] - 2026-08-26
- EN: This patch makes standard prompt and advanced-template imports lossless and failure-safe, refreshes built-in text/image model metadata, and adds current GPT Image 2 high-resolution sizes. See [Release Notes (EN)](releases/v2.11.9.en.md).
- 中文：本次补丁让标准提示词与高级模板导入更加完整且失败安全，更新内置文本 / 图像模型元数据，并补充 GPT Image 2 当前高分辨率尺寸。参见 [版本说明（中文）](releases/v2.11.9.zh-CN.md)。

## [2.11.8] - 2026-07-25
- EN: This patch adds single-image attachments to Basic/System tests, routes unsigned macOS updates to manual GitHub Release downloads, and includes focused UI correctness and scrolling fixes. See [Release Notes (EN)](releases/v2.11.8.en.md).
- 中文：本次补丁为 Basic/System 测试新增单图附件支持，将未签名 macOS 更新引导至 GitHub Release 手动下载，并包含一组 UI 正确性与滚动性能修复。参见 [版本说明（中文）](releases/v2.11.8.zh-CN.md)。

## [2.11.7] - 2026-06-22
- EN: This patch restores desktop page zoom shortcuts, adds a dedicated `/healthz` endpoint for container probes, and switches Docker MCP startup to `node server.js` to avoid `pnpm verify-deps` crashes. See [Release Notes (EN)](releases/v2.11.7.en.md).
- 中文：本次补丁恢复桌面端页面缩放快捷键，新增容器探活专用 `/healthz` 端点，并将 Docker 中的 MCP 启动切换为 `node server.js` 以规避 `pnpm verify-deps` 崩溃。参见 [版本说明（中文）](releases/v2.11.7.zh-CN.md)。

## [2.11.6] - 2026-06-09
- EN: This patch updates the MiniMax default model to M3, fixes OpenAI large image-model parameter handling, supports Unicode variable names, and improves provider error details. See [Release Notes (EN)](releases/v2.11.6.en.md).
- 中文：本次补丁将 MiniMax 默认模型更新到 M3，修复 OpenAI 大图模型参数兼容，支持 Unicode 变量名，并优化 provider 错误详情。参见 [版本说明（中文）](releases/v2.11.6.zh-CN.md)。

## [2.11.5] - 2026-05-28
- EN: This patch adds Xiaomi MiMo Token Plan provider support, hardens malformed text-model configuration handling, expands deployment guidance, and tidies deployment/project scaffolding. See [Release Notes (EN)](releases/v2.11.5.en.md).
- 中文：本次补丁新增 Xiaomi MiMo Token Plan provider，强化异常文本模型配置处理，扩展部署说明，并整理部署与项目脚手架。参见 [版本说明（中文）](releases/v2.11.5.zh-CN.md)。

## [2.11.4] - 2026-05-16
- EN: This patch adds Grok text/image and Chrome built-in AI provider support, keeps local providers opt-in by default, restores web root env loading while isolating extension release builds, and softens themed tooltip surfaces. See [Release Notes (EN)](releases/v2.11.4.en.md).
- 中文：本次补丁新增 Grok 文本 / 图像和 Chrome built-in AI provider，保持本地 provider 默认显式启用，恢复 Web 根环境变量加载并隔离扩展发布构建，同时优化主题化 tooltip 视觉。参见 [版本说明（中文）](releases/v2.11.4.zh-CN.md)。

## [2.11.3] - 2026-05-14
- EN: This patch improves model provider selection and themed UI polish, enables Prompt Garden inspiration image previews, clarifies built-in template labels, and adds analytics plus support links. See [Release Notes (EN)](releases/v2.11.3.en.md).
- 中文：本次补丁优化模型供应商选择与主题化 UI，启用 Prompt Garden 灵感图片预览，澄清内置模板标签，并接入 analytics 与支持入口。参见 [版本说明（中文）](releases/v2.11.3.zh-CN.md)。

## [2.11.2] - 2026-05-13
- EN: This patch hardens prompt-template variable preservation, adds safer custom-model configuration controls, polishes workspace model switching and source cues, and restores the CI E2E replay gate after the DeepSeek fixture drift. See [Release Notes (EN)](releases/v2.11.2.en.md).
- 中文：本次补丁强化提示词模板变量保留，补充更安全的自定义模型配置能力，优化工作区模型切换和来源提示，并修复 DeepSeek 夹具漂移导致的 CI E2E replay 门禁失败。参见 [版本说明（中文）](releases/v2.11.2.zh-CN.md)。

## [2.11.1] - 2026-05-11
- EN: This patch restores image-workspace analysis actions, adds single-favorite HTML/PNG sharing with import support, and updates the documentation for sharing and backups. See [Release Notes (EN)](releases/v2.11.1.en.md).
- 中文：本次补丁修复图像工作区分析操作，新增单个收藏 HTML/PNG 分享与导入，并补充分享和备份相关文档。参见 [版本说明（中文）](releases/v2.11.1.zh-CN.md)。

## [2.11.0] - 2026-05-10
- EN: This minor release adds deployment-aware remote backups, safer resource-complete restore flows, OpenAI multi-image edit support, and a Prompt Garden image-to-image guide. See [Release Notes (EN)](releases/v2.11.0.en.md).
- 中文：本次小版本发布新增部署感知的远程备份、更安全的资源完整恢复流程、OpenAI 多图编辑支持，以及 Prompt Garden 图生图指南。参见 [版本说明（中文）](releases/v2.11.0.zh-CN.md)。

## [2.10.3] - 2026-05-06
- EN: This patch adds a best-effort LLM image-input compatibility layer so non-standard input formats can be converted to PNG before provider requests without changing stored assets. See [Release Notes (EN)](releases/v2.10.3.en.md).
- 中文：本次补丁新增 LLM 输入图片格式兼容层，在不改变已保存素材的前提下，尽力将非标准输入格式转为 PNG 后再请求模型。参见 [版本说明（中文）](releases/v2.10.3.zh-CN.md)。

## [2.10.2] - 2026-05-06
- EN: This patch clarifies Prompt Optimizer and Prompt Garden positioning, adds a bilingual Prompt Garden image workflow tutorial, and fixes optional prompt-asset variable handling. See [Release Notes (EN)](releases/v2.10.2.en.md).
- 中文：本次补丁澄清 Prompt Optimizer 与 Prompt Garden 的产品定位，新增双语 Prompt Garden 图像工作流教程，并修复可选提示词资产变量处理。参见 [版本说明（中文）](releases/v2.10.2.zh-CN.md)。

## [2.10.1] - 2026-05-04
- EN: This patch adds a comprehensive MkDocs documentation site with bilingual support, fixes Pro workspace actions broken by RouterView refactoring, corrects Prompt Garden nav paths, and updates project landing page copy. See [Release Notes (EN)](releases/v2.10.1.en.md).
- 中文：本次补丁新增完整的 MkDocs 双语文档站，修复 RouterView 重构导致的 Pro 工作区操作失效，修正 Prompt Garden 导航路径，并更新项目落地页文案。参见 [版本说明（中文）](releases/v2.10.1.zh-CN.md)。

## [2.10.0] - 2026-05-03
- EN: This release standardizes prompt model/session structures, turns favorites into resource-aware prompt assets, adds Prompt Garden discovery/import/favorite flows, expands resource-complete backups, and improves desktop IPC reliability. See [Release Notes (EN)](releases/v2.10.0.en.md).
- 中文：本次发布标准化提示词模型与会话结构，将收藏升级为资源感知的提示词资产，加入 Prompt Garden 发现 / 导入 / 收藏流程，扩展资源完整备份，并提升桌面端 IPC 可靠性。参见 [版本说明（中文）](releases/v2.10.0.zh-CN.md)。

## [2.9.6] - 2026-04-27
- EN: This release enhances favorites with reproducibility example editing, media management, and one-click example application to workspace sessions. See [Release Notes (EN)](releases/v2.9.6.en.md).
- 中文：本次发布增强收藏功能，支持可复现性示例编辑、媒体管理，以及一键将示例应用到工作区会话。参见 [版本说明（中文）](releases/v2.9.6.zh-CN.md)。

## [2.9.5] - 2026-04-24
- EN: This patch adds a workspace-wide clear-content tool, makes Prompt Garden imports start from a clean workspace state, restores missing DeepSeek parameter and import-failure localization, and keeps Trellis workspace artifacts ignored. See [Release Notes (EN)](releases/v2.9.5.en.md).
- 中文：本次补丁新增工作区“清理内容”工具，让 Prompt Garden 导入先清场再写入新内容，补齐 DeepSeek 参数与导入失败提示的本地化，并忽略 Trellis 工作区产物。参见 [版本说明（中文）](releases/v2.9.5.zh-CN.md)。

## [2.9.4] - 2026-04-20
- EN: This release improves image workflow reliability with restored image-to-image session persistence, aligns Seedream model metadata and built-in defaults with current capabilities, adds OpenAI Responses request-style support, and makes desktop/local release flows more robust. See [Release Notes (EN)](releases/v2.9.4.en.md).
- 中文：本次发布修复了图生图会话恢复、按最新能力校准了 Seedream 模型元数据与内置默认项，补上 OpenAI Responses 请求风格支持，并让桌面端本地直连与 Release 发布链路更稳。参见 [版本说明（中文）](releases/v2.9.4.zh-CN.md)。

## [2.9.3] - 2026-04-10
- EN: This release establishes an English-first locale baseline, restores localized user feedback across key UI workflows, hardens MCP and repository guardrails, and extracts evaluation prompt assets into maintainable modules. See [Release Notes (EN)](releases/v2.9.3.en.md).
- 中文：本次发布建立了 English-first locale 基线，补回关键 UI 流程的本地化反馈，并加固了 MCP、仓库守护校验与评估模板资产结构。参见 [版本说明（中文）](releases/v2.9.3.zh-CN.md)。

## [2.9.2] - 2026-04-07
- EN: This release fixes the desktop updater path for both stable and prerelease downloads, hardens invalid preference-key handling, and expands the bilingual image workflow documentation. See [Release Notes (EN)](releases/v2.9.2.en.md).
- 中文：本次发布修复了桌面端正式版与预览版下载更新链路，强化了无效偏好键处理，并补充了双语图像工作流文档。参见 [版本说明（中文）](releases/v2.9.2.zh-CN.md)。

## [2.9.1] - 2026-04-06
- EN: This hotfix restores a more visible remove affordance in the multi-image upload area, replacing the footer text action with a clearer top-right icon button. See [Release Notes (EN)](releases/v2.9.1.en.md).
- 中文：本次热修复让多图上传区域的删除入口重新变得更直观，用更明显的右上角图标按钮替代底部文字按钮。参见 [版本说明（中文）](releases/v2.9.1.zh-CN.md)。

## [2.9.0] - 2026-04-06
- EN: End-to-end multi-image generation, stronger storage safety and favorite asset handling, and a clearer data manager storage overview. See [Release Notes (EN)](releases/v2.9.0.en.md).
- 中文：本次发布带来端到端多图生图、更稳健的存储安全与收藏资源治理，以及更清晰的数据管理存储概览。参见 [版本说明（中文）](releases/v2.9.0.zh-CN.md)。

## [2.8.0] - 2026-04-03
- EN: Text-to-image evaluation, smoother reference-image workflows, and stronger Cloudflare-backed model support. See [Release Notes (EN)](releases/v2.8.0.en.md).
- 中文：本次发布聚焦文生图评估、更顺畅的参考图工作流，以及更稳健的 Cloudflare 模型支持。参见 [版本说明（中文）](releases/v2.8.0.zh-CN.md)。

## [2.7.0] - 2026-03-25
- EN: Structured compare evaluation, smoother compare UX, and refreshed docs and website surfaces. See [Release Notes (EN)](releases/v2.7.0.en.md).
- 中文：本次发布聚焦结构化对比评估、更顺畅的对比体验，以及焕新的文档与站点展示。参见 [版本说明（中文）](releases/v2.7.0.zh-CN.md)。

## [2.6.3] - 2026-03-22
- EN: Image prompt extraction, stronger image understanding, and a safer desktop release pipeline. See [Release Notes (EN)](releases/v2.6.3.en.md).
- 中文：本次发布带来图像提示词提取、更强的图像理解能力，以及更稳健的桌面端发布链路。参见 [版本说明（中文）](releases/v2.6.3.zh-CN.md)。

## [2.6.2] - 2026-03-15
- EN: Reworked evaluation architecture, cleaner workspace/result/compare flows, and more stable variable handling. See [Release Notes (EN)](releases/v2.6.2.en.md).
- 中文：本次发布重构了评估架构，梳理了工作区 / 结果 / 对比流程，并让变量处理更稳定。参见 [版本说明（中文）](releases/v2.6.2.zh-CN.md)。

## [2.6.1] - 2026-03-12
- EN: Better model management, richer image generation metadata, and stronger custom model configuration support. See [Release Notes (EN)](releases/v2.6.1.en.md).
- 中文：本次发布改进了模型管理、补充了更丰富的图像生成元数据，并增强了自定义模型配置能力。参见 [版本说明（中文）](releases/v2.6.1.zh-CN.md)。

## [2.6.0] - 2026-03-09
- EN: MiniMax provider support, stronger model management, and more usable temporary-variable and XML inspection workflows. See [Release Notes (EN)](releases/v2.6.0.en.md).
- 中文：本次发布带来 MiniMax provider 支持，进一步强化了模型管理，也让临时变量与 XML 检查体验更顺手。参见 [版本说明（中文）](releases/v2.6.0.zh-CN.md)。

## [2.5.5] - 2026-03-01
- EN: Media-aware favorites, Prompt Garden asset imports, and more durable preview storage. See [Release Notes (EN)](releases/v2.5.5.en.md).
- 中文：本次发布让收藏夹支持媒体内容、Prompt Garden 资源导入，并让预览资源存储更可靠。参见 [版本说明（中文）](releases/v2.5.5.zh-CN.md)。

## [2.5.4] - 2026-02-10
- EN: Feedback-driven evaluation, stronger parsing robustness, and smoother analyze interactions. See [Release Notes (EN)](releases/v2.5.4.en.md).
- 中文：本次发布强化了反馈驱动评估、结果解析鲁棒性，以及分析交互体验。参见 [版本说明（中文）](releases/v2.5.4.zh-CN.md)。

## [2.1.0] - 2025-01-19

### 🎉 Added - 收藏管理重构 (Favorite Management Refactor)

#### 🏗️ 核心架构改进
- **三层分类体系**:
  - `functionMode`: `basic | context | image` (必填)
  - `optimizationMode`: `system | user` (basic模式)
  - `imageSubMode`: `text2image | image2image` (image模式)
  - **Category**: 主题分类 (学习研究、日常助手等)
- **元数据重组**: `originalContent` 和 `sourceHistoryId` 移至 `metadata` 对象
- **TypeMapper 工具类**: 自动从历史记录类型推断功能模式

#### 🏷️ 独立标签库系统
- **标签全生命周期管理**: 重命名、合并、删除、统计
- **智能标签自动完成**: 基于使用频率的建议排序
- **独立标签存储**: 支持零使用次数的标签

#### 📁 分类管理增强
- **分类排序**: 支持上移/下移调整顺序
- **使用统计**: 计算每个分类的收藏数量
- **删除保护**: 有收藏的分类无法删除
- **颜色标识**: 支持自定义分类颜色

#### 🎨 UI 组件重构
- **SaveFavoriteDialog**: 统一的创建/编辑对话框，支持功能模式选择
- **TagManager**: 完整的标签管理界面
- **CategoryManager**: 分类管理界面，支持颜色选择和排序
- **标签自动完成**: `useTagSuggestions` + `NAutoComplete` 集成

#### 🔄 向后兼容性
- **数据迁移**: 自动检测和迁移旧数据
- **渐进式迁移**: 保留现有分类，不强制迁移

### 💔 Breaking Changes
- **移除 `isPublic` 字段**: 单机应用中无意义的公开字段
- **`FavoritePrompt` 接口变更**: `functionMode` 变为必填，`metadata` 结构重组

### 📝 Migration Guide
系统会自动检测旧数据并迁移，所有现有收藏保持不变，向后兼容。

### 🐛 Bug Fixes
- 修复导入导出数据完整性问题
- 修复标签计数不准确问题
- 修复E2E测试中遮罩层拦截点击问题

---

## [2.0.0] - 2025-01-XX

### 🎉 Initial Release
- 基础收藏管理功能
- 优化历史集成
- 标签和分类基础支持
- 导入导出功能
