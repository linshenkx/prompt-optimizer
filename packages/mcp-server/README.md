# @prompt-optimizer/mcp-server

Connect Claude Desktop, Codex, Cursor, and other MCP clients directly to your existing **Prompt Optimizer** desktop or web workspace. Reuse your configured models, favorites, history, templates, and variables—optimize prompts, run same-model A/B tests, evaluate results, and save the final prompt without duplicating API keys.

> Example request:
>
> "Optimize this prompt: 'Turn my work notes into a weekly report.' Test both the original and optimized prompts on the same model using these notes: 'Fixed login timeout on Monday, shipped Wednesday, got two user reports Friday.' Show both outputs side by side and save the run to history."

## Quick Setup (`stdio`)

Requires **Node.js 24, 25, or 26** (`v2.18.0`+):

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

Or launch directly from the command line:

```sh
npx -y @prompt-optimizer/mcp-server
```

If your client separates command and arguments, set command to `npx` (or `npx.cmd` on Windows) and arguments to `-y` and `@prompt-optimizer/mcp-server`.

## Data Sources

- **Desktop Profile (default)**: Reuses your local desktop app's existing SQLite profile—optimization, testing, evaluation, and saving work even while the desktop app is closed. Pass `--desktop-profile=<absolute-dir>` to target specific profile directories. Keep the Windows desktop app open for image library operations or full ZIP backup import/export.
- **Web Workspace (online or self-hosted)**: Give your assistant your Prompt Optimizer URL (e.g. `https://prompt.always200.com`, or pass `--product-url=<url>`). Open the one-time authorization link in the exact browser profile holding your data, click **Allow Connection**, and keep that tab open while reading/writing. Storage is isolated per browser profile (e.g. Chrome Work vs Chrome Personal vs Edge).

## Documentation

- **English Guide**: https://docs.always200.com/en/user/mcp-server/
- **中文集成指南**: https://docs.always200.com/user/mcp-server/
- **Technical Reference**: https://github.com/linshenkx/prompt-optimizer/blob/develop/docs/user/desktop-mcp.md
