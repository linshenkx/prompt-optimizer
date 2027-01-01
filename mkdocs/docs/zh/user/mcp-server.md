# MCP 集成

通过 Prompt Optimizer 的新版 **MCP（Model Context Protocol）**，你可以在 Claude Desktop、Codex、Cursor 等 AI 客户端里直接复用已有的**桌面版或网页版资料**（模型配置、收藏、历史记录、模板与变量），无需重复配置 API Key，就能完成「优化提示词 → 同模型 A/B 对照测试 → 评估 → 保存定稿」的完整工作流。

> 你可以这样直接吩咐助手：
>
> “帮我优化这句提示词：‘把工作记录写成周报。’用同一个模型分别测试原版和新版。工作记录是‘周一修复登录超时，周三上线，周五收到两条用户反馈’。把两份周报放在一起给我看，满意后存入历史记录。”

!!! info "版本与运行环境"
    新版 MCP（`@prompt-optimizer/mcp-server`，`v2.18.0` 起与主应用版本同步发布）需要 **Node.js 24、25 或 26**。如果你之前使用的是旧版 Docker `/mcp` 接口，请参阅文末的[旧版 Docker Streamable HTTP（仅保留兼容）](#legacy-docker-mcp)。

## 快速接入（`stdio`）

在支持 MCP 的客户端中添加 `stdio` 服务配置（Claude Desktop、Cursor 等通用 JSON 格式）：

```json
{
  "mcpServers": {
    "prompt-optimizer": {
      "command": "npx",
      "args": ["-y", "@prompt-optimizer/mcp-server"]
    }
  }
}
```

或在命令行 / Codex CLI 中直接使用启动命令：

```bash
npx -y @prompt-optimizer/mcp-server
```

- 如果客户端将命令和参数分开填写：命令填 `npx`（Windows 如遇路径问题可填 `npx.cmd`），参数依次填 `-y` 和 `@prompt-optimizer/mcp-server`。
- 也可在参数末尾追加资料参数（见下文 `--desktop-profile` 与 `--product-url`）。

## 选择数据来源：桌面版或网页版

新版 MCP 不会要求你在环境变量里重新写一遍 API Key，而是直接复用你在 Prompt Optimizer 中已经配好的模型与数据。

### 方式一：使用桌面版资料（默认）

- 无额外参数时，MCP 默认读取本机桌面版已初始化的资料（SQLite）。
- **关闭桌面应用也能正常优化、测试、评估和保存**；仅在读写桌面图片库或导入导出完整 ZIP 备份时，需要保持 Windows 桌面应用打开。
- 如果手上有一份已初始化的桌面资料目录，可在启动参数末尾追加：

```text
--desktop-profile=<绝对目录路径>
```

支持传入多个 `--desktop-profile`。只要目录内包含已初始化的资料，即使未安装桌面应用，也能使用其中的模型、收藏和历史记录。

### 方式二：使用网页版资料（含在线版与自部署）

网页版把模型配置、收藏和历史保存在当前浏览器个人资料的 IndexedDB 中。**即使网址完全相同，Chrome 的「工作」、Chrome 的「个人」和 Edge 也各自独立保存一份资料**；同一浏览器资料内按协议、主机和端口区分站点。

1. 把你常用的 Prompt Optimizer 完整网址告诉 AI 助手（在线版 `https://prompt.always200.com` 或自部署地址均可）；如果想设为默认来源，在启动参数末尾追加：

    ```text
    --product-url=https://prompt.always200.com
    ```

2. 首次连接时，在同一台电脑上，用存有目标资料的**对应浏览器和个人资料**打开助手给出的一次性授权链接。
3. 核对站点与权限，可为该来源取一个易识别的名称（如「Chrome 工作」），然后点击 **允许连接**。
4. 读写和运行模型期间**保持该授权标签页打开**。点击「MCP 已连接 · 断开连接」或关闭标签页即可结束授权；下次需要继续使用时，告诉助手来源名称，在原浏览器资料中打开新授权链接即可重连。

!!! tip "网页连接注意事项"
    - 网页授权会连接本机 MCP 的临时回环地址 `ws://127.0.0.1:<端口>/bridge`。若浏览器弹出“访问本地网络”提示，核对站点无误后允许即可；自部署站点若配置了自定义 CSP，请确认 `connect-src` 放行本地回环地址。
    - Windows 上已实测验证 Chrome、Edge 和 Firefox 的读写与资料隔离；macOS（含 Safari）和 Linux 尚待同等实机验证。

## 通过 MCP 能做什么

| 场景 | 说明 |
| --- | --- |
| **优化与迭代** | 使用已保存的模型与内置/自定义模板，执行系统提示词、用户提示词、多消息上下文优化与按反馈迭代 |
| **同模型 / 多模型对照** | 一次发起 2–4 个候选的批量对照（`test-batch`），支持「同一模型比两版提示词」或「同一提示词比多个模型」，并可运行评估 |
| **复用与沉淀资产** | 按精确版本读取收藏中的提示词，查询或更新收藏夹、模板、变量、多消息上下文；将定稿显式存入历史记录或收藏夹 |
| **多模态任务** | 复用已配置的图像与视频模型，执行文生图、图片理解、视频理解、视频生成及图片库管理 |
| **安全边界** | 查询配置时自动脱敏 API Key 与请求头；只使用资料库里已有的模型配置，不凭空创建收费连接；写操作带版本号并发校验 |

??? info "进阶参考：MCP 工具目录与业务域"
    客户端连接后可先调用 `po_catalog` 获取完整的业务操作目录与运行参数契约（`runContracts`）：

    | 工具 | 用途 |
    | --- | --- |
    | `po_catalog` | 返回所有可用业务域、操作参数位置以及异步运行契约 |
    | `po_sources_list` / `po_sources_open` / `po_sources_close` / `po_sources_authorize` | 列出、打开、关闭桌面或网页来源，以及生成网页授权/重连链接 |
    | `po_query` / `po_mutate` | 查询与写入产品业务域（`favorites`、`assets`、`templates`、`providerConnections`、`models`、`imageModels`、`videoModels`、`providers`、`contexts`、`history`、`variables`、`workspaces`、`settings`、`data`），写操作需携带 `expectedRevision` 与 `requestKey` |
    | `po_runs_start` / `po_runs_get` / `po_runs_list` / `po_runs_cancel` | 启动并轮询异步运行（`optimize`、`iterate`、`optimize-message`、`test`、`test-conversation`、`test-batch`、`evaluate`、`extract-variables`、`generate-variable-values`、`model-list`、`model-test`、`image`、`image-understand`、`video`、`video-understand` 等） |
    | `po_runs_save` / `po_runs_delete` | 将运行结果显式归档到当前资料，或以 `target: "history"` 存入产品历史记录 |
    | `po_resources` / `po_data_export_file` | 读写图片库、导入导出完整资源 ZIP 包或导出应用 JSON |

    更底层的契约细节和开发验证入口可参阅仓库中的 [desktop-mcp.md](https://github.com/linshenkx/prompt-optimizer/blob/develop/docs/user/desktop-mcp.md)。

## 常见问题

- **启动报 Node 版本不兼容**：确认本机 `node -v` 为 **24、25 或 26**。
- **找不到模型配置**：MCP 只复用你在桌面版或已授权网页版中**已启用**的模型，请先在应用内完成[模型连接](../basic/models.md)并测试通过。
- **网页来源显示 `offline`**：说明上次授权的标签页已关闭或 MCP 已重启，让助手重新发起授权并在原浏览器资料中打开链接即可恢复。
- **写设置或工作区时提示 `DESKTOP_STATE_IN_USE`**：检测到桌面应用窗口正处于打开状态，为避免覆盖界面里未保存的编辑，请先关闭桌面应用再执行此类写操作。

---

## 旧版 Docker Streamable HTTP（仅保留兼容） {#legacy-docker-mcp}

!!! note "旧版说明"
    官方 Docker 镜像内置的 `/mcp`（Streamable HTTP）属于早期版本架构，仅提供 3 个基础优化工具且依赖容器环境变量配置 API Key，**目前已停止新增功能，仅保留向后兼容**。新接入请优先使用上方的新版 MCP。

如果已有工作流依赖旧版容器 `/mcp`：

```bash
docker run -d -p 8081:80 \
  -e VITE_OPENAI_API_KEY=your-openai-key \
  -e MCP_DEFAULT_MODEL_PROVIDER=openai \
  --name prompt-optimizer \
  linshen/prompt-optimizer
```

- **MCP 地址**：`http://localhost:8081/mcp`（传输方式选择 **Streamable HTTP**；即使启用了 `ACCESS_PASSWORD`，容器 Nginx 也会放行 `/mcp`）
- **暴露工具**：`optimize-user-prompt`、`optimize-system-prompt`、`iterate-prompt`
- **连接校验**：可用 `npx @modelcontextprotocol/inspector` 选择 Streamable HTTP 连接验证（`curl /mcp` 仅能检查路由连通，不能替代协议握手）

## 相关页面

- [快速开始](quick-start.md)
- [模型连接](../basic/models.md)
- [Docker 基础部署](../deployment/docker-basic.md)
- [连接问题](../help/connection-issues.md)
