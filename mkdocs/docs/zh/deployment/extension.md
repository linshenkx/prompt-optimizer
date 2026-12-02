# Chrome 插件

Chrome 插件提供浏览器内的轻量快捷入口：点击工具栏图标即可在新标签页打开完整的 Prompt Optimizer 工作区，数据独立保存在扩展本地存储中。

> 说明：扩展以独立标签页运行（不含网页注入或右键菜单回填）。视频生成请在 Web 版或桌面应用中进行；需要访问本机 Ollama 或局域网接口时，推荐使用 [桌面应用](desktop.md)。

## 安装方式

### 方式一：Chrome 网上应用店（推荐）

从商店安装，后续可自动更新。

### 方式二：本地构建加载（开发者模式）

```bash
pnpm install
pnpm build:ext
```

打开 `chrome://extensions/` → 开启 **开发者模式** → 点击 **加载已解压的扩展程序** → 选择 `packages/extension/dist`。

## 与 Web 版 / 桌面版怎么选

| 版本 | 最适合什么 | 主要限制 |
| --- | --- | --- |
| **Chrome 插件** | 浏览器工具栏一键打开（需 Chrome 88+） | 受浏览器 CORS 与扩展权限限制 |
| **Web 版** | 零安装、跨设备随时访问 | 受浏览器 CORS / Mixed Content 影响 |
| **桌面应用** | 本地模型、内网接口、代理设置与长期使用 | 需要安装客户端 |

## 排障提示

- 打不开扩展页：在 `chrome://extensions/` 重新加载扩展。
- 连接本地模型受阻：改用 [桌面应用](desktop.md) 或参考 [连接问题](../help/connection-issues.md)。
