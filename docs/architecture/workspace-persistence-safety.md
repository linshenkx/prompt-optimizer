# 工作区更新与跨窗口保存验证

2026-10-23。工作区采用条件提交，因为另一个页面可以在恢复与保存之间更新持久化数据。失败时保留本地草稿供用户处理。浏览器在缺少 Web Locks 时延后自动孤立图片清理，因为另一窗口可能尚未提交引用。

现行入口为[原子快照回归](../../packages/core/tests/unit/preference/read-snapshot.test.ts)、[会话冲突回归](../../packages/ui/tests/unit/stores/session/session-concurrency.spec.ts)和[Chromium 双窗口回归](../../tests/e2e/session-persistence/cross-window-conflict.spec.ts)。

## 历史验证


验证日志在主工作区 `.codex-run/session-safety-20261023/`，不提交运行产物或用户配置。本轮是存储与更新回归，不重复声明真机安装、真实模型调用或线上部署验收。

此前更新忙碌判定与跨窗口写入修复的结果：Core 全量单元测试 960 项通过、45 项跳过；UI 全量 190 个文件、1232 项通过；Web/PWA 32 项、仓库规则 54 项及 Chromium 双窗口回归 2 项通过。Core/UI/Web/Extension 构建和对应类型检查、修改 UI 源码的 lint 通过。当时的 `18181` 开发预览和 `18182` 私有生产预览未重启或替换。

本次条件清理、延后保存与 CI 接线的回归结果：Core 全量 1265 项通过、157 项按既有配置跳过；UI 全量 199 个文件、1324 项通过；仓库规则 57 项、Core CI 入口 38 项通过。完整浏览器入口 29 项通过（UI smoke 1、工作区 16、VCR replay 12）。Core/UI/Web/Extension 构建、类型检查和修改 UI 源码的 lint 通过，Web 构建生成 PWA 预缓存。

Web/PWA 入口另在 core/UI/web 均没有旧 `dist` 的隔离副本中运行：前置构建和 32 项测试全部通过。该检查复用已安装的第三方依赖，不代表重新执行依赖安装或远端 CI。最新证据位于 `.codex-run/mobile-safety-followup-20261023/`；本次未改页面模板、样式、会话数据格式或现有桌面布尔保存接口。
