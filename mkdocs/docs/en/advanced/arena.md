# Arena

Route: `/#/arena`

Send **one shared prompt to multiple models or parameter setups side by side**—ideal for model selection, parameter tuning, and consistency checks without rewriting the prompt.

**4-step workflow**:

1. Enable at least one model in [Model Connections](../basic/models.md).
2. Enter a shared task prompt (or pick a preset benchmark / import from Prompt Garden; attach reference images for image models).
3. Choose a model per column and tweak column-specific parameters inside its dropdown (click **Add Column** for more).
4. Click **Test All** to compare outputs side by side—HTML/SVG outputs support live preview.

<!-- more -->

![Outputs from GPT-6.2 Astra, GPT-6.2 Sol, and DeepSeek Flash on the same mechanical whale drawing task](../assets/images/product/2026-11/arena-comparison.jpg)

*One prompt run across three models with live HTML/SVG preview and independent per-column parameters.*

## Change One Variable at a Time

| What you want to compare | Keep constant | Vary |
| --- | --- | --- |
| **Different models** | Prompt, reference images, default settings | Model per column |
| **Model parameters** | Prompt, input, and same model | Thinking level, temperature, or budget |
| **Output consistency** | Prompt, model, and settings | Repeated runs across columns |

## Per-Column Parameters & Multimodal Output

- **Independent overrides**: Each column inherits its connection's defaults and can override parameters locally without affecting other columns. See [Model Selection & Parameters](../basic/model-parameters.md).
- **Text, HTML/SVG, and Images**: Switch HTML/SVG replies into live preview, compare image models with shared reference images, and expand reasoning traces when returned by the provider.
- **Need to rewrite the prompt?**: Arena executes directly without version chains—use [Basic or Pro Workspaces](../user/choose-workspace.md) when optimizing prompts.

## Related Pages

- [Choose Workspace](../user/choose-workspace.md)
- [Model Selection & Parameters](../basic/model-parameters.md)
- [Model Testing Strategy](../user/model-testing-strategy.md)
- [Data Management](../basic/data.md)
