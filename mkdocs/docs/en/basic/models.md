# Model Connections

Open **Model Connections** in the top toolbar to configure models for rewriting, testing, and generation. Start with **one text model**.

| Tab | Purpose |
| --- | --- |
| **Text Models** | Prompt rewriting, text testing, and evaluation (required to start) |
| **Image Models** | Generating images in Text-to-Image, Image-to-Image, and Multi-Image workspaces |
| **Video Models** | Generating videos in the Video workspace |
| **Function Defaults** | Default models for helper actions (Smart Variable Fill, Replicate, Style Learning) |

**3-step setup**: Open **Text Models** → click **Add** (or use **Local Discovery / Subscription Connect**) → run **Test Connection** and save.

<!-- more -->

## Before you start {#before-you-start}

- **Online API providers**: Create an **API Key** in your provider's console (use the console shortcut next to the API Key field when available). Chat subscriptions and API billing are usually managed separately.
- **Subscription & local models**: You can also connect a **ChatGPT Subscription**, enable **Chrome Built-in AI**, or auto-discover local services such as **Ollama, Magpie, CLIProxyAPI, LiteLLM, and llama.cpp**.
- Never expose real API keys in screenshots or shared backups.

## Connect your first text model {#first-text-model}

Using **DeepSeek** as an example (substitute any provider your account supports):

1. Click **Model Connections** at the top, stay on **Text Models**, and click **Add**.
2. Fill in the form with **Enabled** checked:

![Text model setup form with DeepSeek selected](../assets/images/product/2026-11/model-form.jpg)

| Field | What to enter |
| --- | --- |
| Display Name | Any recognizable label, e.g. "My Text Model" |
| Provider | Pick an official provider or **OpenAI Compatible (Custom)** |
| API Key | The key created in your provider's console |
| API URL | Keep the default for official providers; enter your endpoint for custom ones |
| Select Model | Pick a model your account can call |
| Advanced Parameters | Leave defaults for your first run |

3. Click **Test Connection**, wait for confirmation, and click **Create**.
4. Return to the workspace, pick it under **Optimization Model**, and follow [Quick Start](../user/quick-start.md#enter-prompt).

## What the fields mean {#fields}

- **Display Name**: Local label only; does not change the remote model ID.
- **Provider**: Selects the API adapter and default endpoint.
- **API Key / API URL**: Stored locally in your current browser, desktop app, or extension.
- **Select Model**: Default model for this connection. You can still switch models or tweak per-run parameters directly inside workspace dropdowns—see [Model Selection & Parameters](model-parameters.md).

## How many models do you need? {#model-types}

| Goal | Minimum setup |
| --- | --- |
| Rewrite and test text prompts | 1 text model (shared for optimization and testing) |
| Compare models or settings | Pick other models under the same connection, or add another provider |
| Image prompt optimization + generation | 1 text model + 1 image model |
| Video prompt optimization + generation | 1 text model + 1 video model |
| Reference image replicate / style learning | Assign a vision-capable model under **Function Defaults** |

## Other connection types {#other-providers}

### Local models & auto-discovery {#local-model}

- **Auto-discovery**: Use local discovery to detect running **Ollama** (`http://localhost:11434/v1`), **Magpie**, **CLIProxyAPI**, **LiteLLM**, or **llama.cpp** instances in one click.
- **Custom OpenAI-compatible endpoints**: For LM Studio or other gateways, choose **OpenAI Compatible (Custom)** and enter the URL and model ID.
- For local or LAN HTTP endpoints, use the [Desktop App](../deployment/desktop.md) (with built-in **Network / Proxy Settings** if needed) to avoid browser CORS blocks.

### Subscriptions & Chrome Built-in AI

- You can connect a **ChatGPT Subscription** or enable **Chrome Built-in AI** (on supported browsers) directly from Model Connections without managing an API key.

## Common setup problems {#setup-problems}

| Symptom | First check |
| --- | --- |
| Model missing from dropdown | Confirm it was created, enabled, and added under the right tab (Text / Image / Video) |
| `401` / auth failure | Verify the API key matches the provider, has no stray spaces, and has quota |
| `404` / model not found | Check model access in your account and verify the API URL |
| Browser network error or CORS | See [Connection Issues](../help/connection-issues.md) or use the Desktop app for local services |
| Test passes, but runs fail | Check runtime quota, context limit, or desktop proxy settings |

Model configs stay local to your device. Use [Data Management](data.md) to back up before switching devices.
