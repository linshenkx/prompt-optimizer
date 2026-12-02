# MCP Server

Prompt Optimizer exposes an **MCP (Model Context Protocol)** server so AI clients (Cursor, Claude Desktop, Windsurf, etc.) can call prompt optimization tools directly.

## Available Tools

| Tool | Purpose | Key inputs |
| --- | --- | --- |
| `optimize-user-prompt` | Refine a direct task prompt | `prompt`, optional `template` |
| `optimize-system-prompt` | Refine assistant roles, rules, and boundaries | `prompt`, optional `template` |
| `iterate-prompt` | Revise an existing prompt for specific feedback | `prompt`, `requirements`, optional `template` |

## Option 1: Docker Streamable HTTP (`/mcp`)

The official Docker image runs both the Web UI and a Streamable HTTP MCP endpoint at `/mcp`:

```bash
docker run -d -p 8081:80 \
  -e VITE_OPENAI_API_KEY=your-openai-key \
  -e MCP_DEFAULT_MODEL_PROVIDER=openai \
  --name prompt-optimizer \
  linshen/prompt-optimizer
```

- **Web UI**: `http://localhost:8081`
- **MCP Endpoint**: `http://localhost:8081/mcp` (add as a **Streamable HTTP** server in your MCP client)

Set at least one provider API key (`VITE_OPENAI_API_KEY`, `VITE_DEEPSEEK_API_KEY`, `VITE_GEMINI_API_KEY`, or `VITE_CUSTOM_API_*`). `MCP_DEFAULT_MODEL_PROVIDER` selects which configured provider becomes the default; otherwise the first available model is used. If you also enable `ACCESS_PASSWORD`, Nginx automatically allows `/mcp` without Web Basic Auth.

## Option 2: Browser / Desktop MCP Bridge

When connecting a local MCP client via the Browser Bridge, Prompt Optimizer prompts you inside the app to approve and authorize the session before external clients can use your configured models.

## Verifying the Connection

Use MCP Inspector to test the full handshake and tool list:

```bash
npx @modelcontextprotocol/inspector
```

Choose **Streamable HTTP**, connect to `http://localhost:8081/mcp`, and list the tools. Note that `curl /mcp` only checks routing reachability, not MCP protocol handshakes.

## Related Pages

- [Basic Docker Deployment](../deployment/docker-basic.md)
- [Docker Troubleshooting](../deployment/docker-troubleshooting.md)
- [Connection Issues](../help/connection-issues.md)
