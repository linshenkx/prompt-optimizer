# MCP 服务器

Prompt Optimizer 提供 **MCP（Model Context Protocol）** 服务，让 Cursor、Claude Desktop、Windsurf 等 AI 客户端直接调用提示词优化能力。

## 暴露的工具

| 工具名 | 作用 | 主要参数 |
| --- | --- | --- |
| `optimize-user-prompt` | 优化任务型用户提示词 | `prompt`，可选 `template` |
| `optimize-system-prompt` | 优化角色、规则与边界类系统提示词 | `prompt`，可选 `template` |
| `iterate-prompt` | 按具体反馈迭代已有提示词 | `prompt`、`requirements`，可选 `template` |

## 方式一：Docker Streamable HTTP（`/mcp`）

官方 Docker 镜像同时提供 Web 页面与 `/mcp` 端点（见 [Docker 基础部署](../deployment/docker-basic.md)）：

```bash
docker run -d -p 8081:80 \
  -e VITE_OPENAI_API_KEY=your-openai-key \
  -e MCP_DEFAULT_MODEL_PROVIDER=openai \
  --name prompt-optimizer \
  linshen/prompt-optimizer
```

- **Web 地址**：`http://localhost:8081`
- **MCP 地址**：`http://localhost:8081/mcp`（客户端选择 **Streamable HTTP** 接入）

环境变量需至少配置一个可用的文本模型密钥（`VITE_OPENAI_API_KEY`、`VITE_DEEPSEEK_API_KEY`、`VITE_GEMINI_API_KEY` 或 `VITE_CUSTOM_API_*`）。`MCP_DEFAULT_MODEL_PROVIDER` 用于指定优先默认提供商，未命中时自动回退到首个可用模型。即使启用了 `ACCESS_PASSWORD`，容器 Nginx 也会放行 `/mcp` 路由供客户端直连。

## 方式二：浏览器 / 桌面端 MCP Bridge 授权

当外部本地 MCP 客户端通过 Bridge 连接当前浏览器或桌面端会话时，应用内会弹出授权确认，经你同意后客户端才可复用你本地已配置的模型连接。

## 验证连接

推荐使用 MCP Inspector 验证完整握手与工具列表（`curl /mcp` 只能确认路由连通，不能代替协议握手）：

```bash
npx @modelcontextprotocol/inspector
```

选择 **Streamable HTTP**，输入 `http://localhost:8081/mcp` 连接并查看工具列表。

## 常见问题

- **连接失败**：确认容器已运行、端口映射正确且客户端支持 Streamable HTTP。
- **提示默认模型未配置**：检查是否至少配置了一组有效的文本模型环境变量。
- **端口冲突**：将 `-p 8081:80` 改为 `-p 8082:80`，客户端同步改为 `http://localhost:8082/mcp`。

## 相关页面

- [Docker 基础部署](../deployment/docker-basic.md)
- [Docker 故障排除](../deployment/docker-troubleshooting.md)
- [连接问题](../help/connection-issues.md)
