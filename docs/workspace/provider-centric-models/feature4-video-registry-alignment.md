# 后续扩展预留：VideoAdapterRegistry 与 Feature 4 多模态三梯队演进

> 本备忘隶属 `feat/provider-centric-models`（Feature 0）架构对齐补充，用于确保当前提供商统一模型设计为后续 Feature 4（视频多厂商扩展与全模态 Arena）预留干净接口，避免重复返工。

## 1. 视频侧统一接入 `VideoAdapterRegistry`

- 现状 `packages/core/src/services/video-model/catalog.ts` 将视频提供商静态硬编码为 `'ark' | 'byteplus' | 'minimax' | 'minimax-intl'`，尚未与 `TextAdapterRegistry` / `ImageAdapterRegistry` 保持同构。
- **架构要求**：
  - 视频提供商统一抽为 `VideoAdapterRegistry`（继承复用 `packages/core/src/services/adapters/abstract-registry.ts`），将现有 `ark`、`byteplus`、`minimax`、`minimax-intl` 收敛为标准视频适配器注册项；
  - `ProviderConnection` 及其 `family-catalog.ts` / `compiler.ts` 在读取三模态元数据时，统一以 `TextAdapterRegistry` + `ImageAdapterRegistry` + `VideoAdapterRegistry` 作为唯一静态/动态能力事实源，避免继续对 `VIDEO_PROVIDERS` 写特判逻辑；
  - 为 `ProviderFamilyId` 及端点解析器 `resolveEffectiveEndpoint(connection, modality)` 预留以下即将接入的视频/多模态厂商扩展位（无需改变存储 Schema）。

## 2. Feature 4 三梯队演进路线（在 Feature 0 合入后顺序推进）

1. **Step 0（前置解耦）**：完成 `VideoAdapterRegistry` 抽象与现有 Ark/BytePlus/MiniMax 适配器迁移。
2. **第一梯队（零新增 Key，点亮存量厂商第三模态）**：
   - **硅基流动（`siliconflow`）**：在已有 Text + Image 连接上挂载 `capabilities.video`（接入 `/v1/video/submit` + 轮询，支持 Wan 2.1 / Wan 2.2 等视频模型）；
   - **阿里云百炼（`dashscope`）**：在已有 Text + Image 连接上挂载 `capabilities.video`（通义万相 Wan 文生视频 / 首尾帧）；
   - **Google Gemini（`gemini`）**：在已有 Text + Image 连接上挂载 `capabilities.video`（Gemini API 原生 Veo 视频生成）；
   - **火山方舟（`volcengine-ark`）**：补齐 `capabilities.text` 官方预设，使火山方舟成为完整的文+图+视三模态提供商；
   - **Magpie / 自定义 OpenAI 兼容网关（`magpie` / `openai-compatible`）**：允许按需勾选启用 `capabilities.image`（兼容 `/v1/images/generations`），配一次网关即可同时使用文本与生图。
3. **第二梯队（接入海外媒体聚合商 `fal.ai`）**：
   - 新增 `ProviderFamilyId: 'fal'`，基于 `fal.ai` 统一的异步 Queue 提交与轮询协议，在一个连接下同时挂载 `capabilities.image` 与 `capabilities.video`，一次性覆盖 Kling（可灵）、Veo、Wan、Hailuo、Seedance、Flux 等海外顶流多模态模型。
4. **第三梯队（Arena 接入视频列，须在 Feature 2 + Feature 4 前两梯队合入后落地）**：
   - 在 `ArenaContestant.kind` 扩展 `'video'`，支持文本 + 图像 + 视频三模态同屏横评，并将视频列（封面帧、耗时、成本）同步接入 Feature 2 的对比长图与 HTML 评测报告导出。
