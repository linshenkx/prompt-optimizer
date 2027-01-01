# Model Connections

Open **Model Connections** in the top toolbar to manage credentials and multimodal models **by provider**. Configure an API key and endpoint once per provider, then enable **Text / Image / Video** models under that same connection as needed. Start with **one text model**.

| Tab | Purpose |
| --- | --- |
| **Providers** | Manage provider connections centrally, with Text / Image / Video models, per-model tests, and advanced parameters in one view |
| **Default Models** | Assign default text models for built-in helper tasks (Evaluation, Image Recognition / Replicate, Video Understanding) |

**3-step setup**: Open **Model Connections** → click **Add Provider** (running local services automatically light up with a **Detected** badge for one-click prefill) → paste your **API Key**, run **Test Connection**, and click **Save Connection**.

<!-- more -->

## Before you start {#before-you-start}

- **Online API providers**: Create an **API Key** in your provider's console (use the shortcut link next to the API Key field when available). Chat subscriptions and API billing are usually managed separately.
- **Aggregators & custom endpoints**: Built-in support for **OpenRouter, SiliconFlow, ModelScope, and Cloudflare**, plus **OpenAI Compatible (Custom)** with one-click **Detect Protocol** (auto-detects OpenAI Chat / Responses / Anthropic / Gemini and normalizes copied URL paths).
- **Subscriptions & local services**: Connect a **ChatGPT Subscription**, enable **Chrome Built-in AI**, or auto-detect local services such as **Magpie, Ollama, CLIProxyAPI, LiteLLM, and llama.cpp**.
- Never expose real API keys in screenshots or shared backups.

## Connect your first text model {#first-text-model}

Using **DeepSeek** as an example (substitute any provider your account supports):

1. Click **Model Connections** at the top (on the **Providers** tab), then click **Add Provider**.
2. Pick **DeepSeek** from the provider picker (filter by modality or search by name) to open its connection editor:

![Configuring a DeepSeek provider connection in Model Connections](../assets/images/product/2026-11/model-form.jpg)

| Section / Field | What to enter |
| --- | --- |
| Connection Name | Click the borderless title in the header to rename (e.g. "DeepSeek Main") |
| API Key | The key created in your provider's console |
| Base URL | Leave blank on official providers to use the default endpoint; enter a custom URL for relays or proxies |
| Advanced (collapsible) | Optional request style (Chat Completions / Responses) or custom HTTP headers |
| Models (Text / Image / Video) | Toggle models on, click **Fetch Models** when supported, or add multiple IDs separated by commas |
| Per-model Test & Parameters | Click **Test** on any model row (or **Test All**), and expand **Parameters** to tune default overrides |

3. Click **Test Connection** (or **Test** on a model row), wait for confirmation, and click **Save Connection**.
4. Return to the workspace, pick it under **Optimization Model**, and follow [Quick Start](../user/quick-start.md#enter-prompt).

## Fields & layout overview {#fields}

- **Provider sidebar**: Automatically sorted by readiness (**enabled & configured → enabled missing key → disabled**) with same-family instances grouped together. Supports search, modality filtering (**All / Text / Image / Video**, which also syncs the active modality tab when you open a multimodal provider), and inline status filtering.
- **Shared credentials & per-modality override**: Modalities under the same provider share the top API Key and Base URL by default. On multimodal providers, expand **Separate endpoint / key for this modality** at the bottom of a modality section only if that modality requires a different URL or key.
- **Default model badge**: When 2 or more models are enabled under the same modality, you can mark one as **Default**. You can still switch models or tweak per-run parameters directly inside workspace dropdowns—see [Model Selection & Parameters](model-parameters.md).

## How many models do you need? {#model-types}

| Goal | Minimum setup |
| --- | --- |
| Rewrite and test text prompts | 1 text model (shared for optimization and testing) |
| Compare models or settings | Enable multiple models under one provider, or add additional provider connections |
| Image prompt optimization + generation | 1 text model + 1 image model (can live under one multimodal provider connection) |
| Video prompt optimization + generation | 1 text model + 1 video model (e.g. Volcengine Ark / BytePlus / MiniMax) |
| Evaluation, reference-image replicate, or reference-video analysis | Assign matching models under **Default Models** |

## Other connection types {#other-providers}

### Local models & auto-discovery {#local-model}

- **Automatic detection**: Opening **Add Provider** scans for running local services. Detected **Magpie**, **Ollama** (`http://localhost:11434/v1`), **CLIProxyAPI**, **LiteLLM**, **llama.cpp**, or **Chrome Built-in AI** instances are highlighted at the top of **Local & Custom Endpoints** with a green **Detected** badge—click to prefill the address in one step.
- **Custom compatible endpoints**: For LM Studio or other gateways, click **+ Custom Provider**, enter the endpoint URL, click **Detect Protocol** to auto-identify the protocol and normalize the path, then add one or multiple comma-separated model IDs.
- For local or LAN HTTP endpoints, use the [Desktop App](../deployment/desktop.md) (with built-in **Network / Proxy Settings** if needed) to avoid browser CORS blocks.

### Subscriptions & Chrome Built-in AI

- Connect a **ChatGPT Subscription** (Desktop app) or select **Chrome Built-in AI** (supported Chrome builds) directly from **Add Provider** without managing an API key.

## Common setup problems {#setup-problems}

| Symptom | First check |
| --- | --- |
| Model missing from dropdown | Confirm you clicked **Save Connection**, and that the provider switch, modality switch, and model row switch are all enabled |
| `401` / auth failure | Verify the API key matches the provider, has no stray spaces, and has quota |
| `404` / model not found | Check model access in your account; for custom endpoints, click **Detect Protocol** to verify the base URL path |
| Browser network error or CORS | See [Connection Issues](../help/connection-issues.md); use the Desktop app for local services or providers marked `CORS` |
| Test passes, but runs fail | Check runtime quota, context limit, or desktop proxy settings |

Model configs stay local to your device. Use [Data Management](data.md) to back up before switching devices (legacy backups import seamlessly and migrate automatically).
