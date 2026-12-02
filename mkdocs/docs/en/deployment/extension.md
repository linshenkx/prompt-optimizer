# Chrome Extension

The Chrome Extension gives you a lightweight, one-click way to launch Prompt Optimizer directly in a dedicated browser tab without installing the desktop app.

## What It Includes

- Opens the full Prompt Optimizer workspace in an extension tab when you click the toolbar icon.
- Stores your models, history, templates, and favorites in the extension's isolated local storage.
- Works on Chromium browsers (Chrome 88+).

> Note: The extension runs as a standalone tab (no webpage injection or context-menu insertion). Like the Web app, video generation requires the Web or Desktop build, and local/LAN models work best in the [Desktop App](desktop.md).

## Installation

### Chrome Web Store (Recommended)

Install directly from the Chrome Web Store for automatic updates.

### Load Unpacked (Developer Mode)

```bash
pnpm install
pnpm build:ext
```

Then open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select `packages/extension/dist`.

## Choosing Between Extension, Web, and Desktop

| Edition | Best for | Main trade-off |
| --- | --- | --- |
| **Chrome Extension** | Instant launch from your browser toolbar | Subject to browser network/CORS rules |
| **Web App** | Zero-install access across devices | Subject to browser CORS / Mixed Content |
| **Desktop App** | Local models (Ollama, etc.), LAN APIs, proxy settings | Requires local installation |

## Related Pages

- [Desktop App](desktop.md)
- [Web Deployment](web.md)
- [Connection Issues](../help/connection-issues.md)
