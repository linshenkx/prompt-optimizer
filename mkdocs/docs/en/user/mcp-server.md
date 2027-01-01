# MCP Integration

With Prompt Optimizer's redesigned **MCP (Model Context Protocol)** server, AI clients such as Claude Desktop, Codex, and Cursor can connect directly to your existing **desktop or web workspace**—reusing your configured models, favorites, history, templates, and variables with no duplicate API keys—to optimize prompts, run same-model A/B comparisons, evaluate outputs, and save the final version.

> Example request to your assistant:
>
> "Optimize this prompt: 'Turn my work notes into a weekly report.' Test both the original and optimized prompts on the same model using these notes: 'Fixed login timeout on Monday, shipped Wednesday, got two user reports Friday.' Show both outputs side by side and save the run to history."

!!! info "Version & Runtime"
    The redesigned MCP server (`@prompt-optimizer/mcp-server`, versioned in lockstep with the main app starting at `v2.18.0`) requires **Node.js 24, 25, or 26**. If you still use the legacy Docker `/mcp` endpoint, see [Legacy Docker Streamable HTTP (Compatibility Only)](#legacy-docker-mcp) below.

## Quick Setup (`stdio`)

Add a `stdio` MCP server entry in your AI client (Claude Desktop, Cursor, etc.):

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

Or use the launch command directly in CLI clients such as Codex:

```bash
npx -y @prompt-optimizer/mcp-server
```

- If your client separates command and arguments, set command to `npx` (`npx.cmd` on Windows if needed) and arguments to `-y` and `@prompt-optimizer/mcp-server`.
- You can append optional data source flags (`--desktop-profile` or `--product-url`) at the end of the arguments.

## Choose Your Data Source: Desktop or Web

Instead of re-entering API keys in environment variables, the MCP server reuses the models and data already stored in your Prompt Optimizer app.

### Option 1: Desktop Profile (Default)

- With no extra flags, MCP uses the local desktop app's existing SQLite profile.
- **Optimization, testing, evaluation, and saving work even when the desktop app is closed.** Keep the Windows desktop app open only when reading/writing the desktop image library or importing/exporting full ZIP backups.
- To point to one or more initialized desktop profile directories explicitly, append:

```text
--desktop-profile=<absolute-directory-path>
```

As long as the directory contains an initialized desktop profile, MCP can use its models, favorites, and history even if the desktop app is not installed.

### Option 2: Web Workspace (Online or Self-Hosted)

The web app stores models, favorites, and history in your browser profile's IndexedDB. **Even at the same URL, Chrome "Work", Chrome "Personal", and Edge each keep separate data.** Within a single browser profile, storage is scoped by protocol, host, and port.

1. Give your assistant the full Prompt Optimizer URL you use (`https://prompt.always200.com` or your self-hosted URL), or set it as the default source by appending:

    ```text
    --product-url=https://prompt.always200.com
    ```

2. On first connection, open the one-time authorization link from your assistant on the same machine, using the **exact browser and profile** that holds your data.
3. Verify the site and permissions, optionally assign a friendly label (such as "Chrome Work"), and click **Allow Connection**.
4. **Keep the authorized tab open** while reading, writing, or running models. Click disconnect or close the tab to revoke access; next time, ask the assistant for that source by name and open a fresh authorization link in the same browser profile.

!!! tip "Web bridge notes"
    - Authorization connects the web page to a local loopback bridge (`ws://127.0.0.1:<port>/bridge`). If your browser prompts for local network access, verify the origin and allow it. For self-hosted deployments with a custom CSP, make sure `connect-src` allows local loopback WebSockets.
    - Read/write and profile isolation are verified on Windows with Chrome, Edge, and Firefox; equivalent real-device verification on macOS (including Safari) and Linux is still pending.

## What You Can Do via MCP

| Workflow | Capabilities |
| --- | --- |
| **Optimize & Iterate** | Refine system prompts, user prompts, and multi-message contexts, or iterate with feedback using your saved models and templates |
| **Side-by-Side Comparison** | Run 2–4 candidates in one `test-batch` call—compare prompt versions on the same model or compare multiple models on the same prompt—and run evaluations |
| **Reuse & Save Assets** | Select exact favorite versions, manage templates, variables, and multi-message contexts, and explicitly save results back to History or Favorites |
| **Multimodal Tasks** | Reuse configured image and video models for image generation/understanding, video understanding/generation, and image library management |
| **Safety Boundaries** | API keys and auth headers are masked on config reads; only existing saved model configs can execute; writes enforce optimistic revision checks |

??? info "Advanced Reference: MCP Tool Catalog"
    Clients can call `po_catalog` after connecting to inspect all domains, positional arguments, and `runContracts`:

    | Tool | Purpose |
    | --- | --- |
    | `po_catalog` | Lists all supported product domains, operations, argument positions, and async run contracts |
    | `po_sources_list` / `po_sources_open` / `po_sources_close` / `po_sources_authorize` | Discover, open, close, and authorize desktop or browser data sources |
    | `po_query` / `po_mutate` | Read and write product domains (`favorites`, `assets`, `templates`, `providerConnections`, `models`, `imageModels`, `videoModels`, `providers`, `contexts`, `history`, `variables`, `workspaces`, `settings`, `data`) with `expectedRevision` and `requestKey` |
    | `po_runs_start` / `po_runs_get` / `po_runs_list` / `po_runs_cancel` | Start and poll async runs (`optimize`, `iterate`, `optimize-message`, `test`, `test-conversation`, `test-batch`, `evaluate`, `extract-variables`, `generate-variable-values`, `model-list`, `model-test`, `image`, `image-understand`, `video`, `video-understand`, etc.) |
    | `po_runs_save` / `po_runs_delete` | Archive run results to the active profile or save optimization/iteration runs directly to product History (`target: "history"`) |
    | `po_resources` / `po_data_export_file` | Manage stored images, full ZIP resource packages, and full JSON exports |

## Troubleshooting

- **Node.js version error**: Make sure `node -v` is **24, 25, or 26**.
- **No enabled models found**: MCP only executes models already enabled in your desktop or authorized web profile. Set up and test at least one model in [Model Connections](../basic/models.md) first.
- **Web source shows `offline`**: The authorized browser tab was closed or the MCP process restarted. Ask your assistant to generate a new authorization link and open it in the original browser profile.
- **`DESKTOP_STATE_IN_USE` on workspace/settings writes**: The desktop window is open. Close the desktop app before writing workspace/settings state directly so unsaved UI edits are not overwritten.

---

## Legacy Docker Streamable HTTP (Compatibility Only) {#legacy-docker-mcp}

!!! note "Legacy notice"
    The `/mcp` Streamable HTTP endpoint bundled inside the Docker image is the legacy architecture. It only exposes 3 static optimization tools and requires configuring model API keys via container environment variables. **No new features are added to this endpoint; it is kept for backwards compatibility only.** For new setups, use the redesigned `stdio` MCP server above.

If an existing workflow relies on Docker `/mcp`:

```bash
docker run -d -p 8081:80 \
  -e VITE_OPENAI_API_KEY=your-openai-key \
  -e MCP_DEFAULT_MODEL_PROVIDER=openai \
  --name prompt-optimizer \
  linshen/prompt-optimizer
```

- **MCP Endpoint**: `http://localhost:8081/mcp` (select **Streamable HTTP** in your client; Nginx automatically bypasses `ACCESS_PASSWORD` Basic Auth for `/mcp`)
- **Exposed Tools**: `optimize-user-prompt`, `optimize-system-prompt`, `iterate-prompt`
- **Verification**: Use `npx @modelcontextprotocol/inspector` with **Streamable HTTP** (`curl /mcp` only tests routing, not MCP protocol handshakes)

## Related Pages

- [Quick Start](quick-start.md)
- [Model Connections](../basic/models.md)
- [Basic Docker Deployment](../deployment/docker-basic.md)
- [Connection Issues](../help/connection-issues.md)
