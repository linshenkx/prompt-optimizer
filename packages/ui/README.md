# @prompt-optimizer/ui

Prompt Optimizer 的内部共享 UI 组件库（`"private": true`），为 `web`、`desktop`、`extension` 等客户端提供统一的 Vue 3 + Naive UI 界面组件、组合式函数、主题与国际化能力。

## 目录概览

- `src/components/` — 通用与业务 UI 组件（编辑器、测试与对比工作区、模型/模板/收藏/历史管理、图像与视频工作区等）
- `src/composables/` — 状态与交互逻辑复用层
- `src/services/` — 面向 UI 的适配与辅助服务
- `src/config/`、`src/styles/` — 主题配置（Naive UI 主题与 Precision Studio 设计 Token）
- `src/i18n/`、`src/plugins/` — 多语言与 Vue / Pinia 插件初始化
- `src/index.ts` — 统一导出入口（对外导出组件普遍带 `UI` 后缀）

## 本地开发与验证

本包作为 monorepo 内部工作区包使用（`workspace:*`），需在仓库根目录通过 `pnpm`（Node.js `^24.22.1`）运行：

```bash
# 构建 UI 包（产物 + 类型声明）
pnpm -F @prompt-optimizer/ui build

# 运行单元测试
pnpm -F @prompt-optimizer/ui test

# 类型检查
pnpm -F @prompt-optimizer/ui typecheck

# 代码检查
pnpm -F @prompt-optimizer/ui lint
```

完整联调（监听 UI 包并启动 Web 端）请在仓库根目录执行 `pnpm dev`。

## 相关文档

- [项目总览](../../README.md)
- [技术开发指南](../../docs/developer/technical-development-guide.md)
- [项目结构说明](../../docs/developer/project-structure.md)

## 许可证

GNU Affero General Public License v3.0（AGPL-3.0-only）
