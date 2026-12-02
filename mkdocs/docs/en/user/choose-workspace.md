# Choose Workspace

Start with [Quick Start](quick-start.md) in the **User Prompt Workspace**, then pick a workspace based on your task:

| What you want to do | Workspace | What you need |
| --- | --- | --- |
| Write an email, rewrite copy, or summarize | [User Prompt Workspace](../basic/user-optimization.md) | One task prompt |
| Define an assistant role, rules, and boundaries | [System Prompt Workspace](../basic/system-optimization.md) | A sample user question to test the rules |
| Reuse a prompt with changing inputs (`{{topic}}`, `{{tone}}`) | [Variable Workspace](../advanced/variables.md) | A `{{variable}}` template + sample values |
| Optimize one message inside a multi-turn conversation or with tools | [Context Workspace](../advanced/context.md) | A message list with a target message selected |
| Generate images from text only | [Text-to-Image Workspace](../image/text2image-workspace.md) | Text model + Image model |
| Edit or restyle an existing image | [Image-to-Image Workspace](../image/image2image-workspace.md) | Input image + Text model + Image model |
| Combine 2+ images into a new image | [Multi-Image Workspace](../image/multiimage-workspace.md) | 2+ input images + multi-image capable model |
| Write/reverse-engineer video prompts and compare generated videos | [Video Workspace](../video/video-workspace.md) | Text model + Video model (plus vision/video model for reverse-engineering) |
| Compare models or settings side by side on the same prompt | [Arena](../advanced/arena.md) | One shared input + per-column model settings |

<!-- more -->

- **User vs. System Prompt**: "Draft a follow-up email" is a one-off task → User Prompt Workspace. "You are a support agent who checks order IDs first and never invents policies" is a standing rule → System Prompt Workspace.
- **When to use Variables**: Use when the prompt structure stays fixed and only inputs change repeatedly. For one-off tasks, User Prompt Workspace is faster.
- **When to use Context Workspace**: Use when model output depends on prior conversation turns or tool definitions and you want to tune one `system` or `user` message in place.
- **When to use Arena**: Use when your prompt is already ready and you just want to compare models or parameters side by side. See [Model Selection & Parameters](../basic/model-parameters.md).

Text workspaces need at least one text model; image/video workspaces also need a matching generation model. See [Model Connections](../basic/models.md#model-types) or [Troubleshooting](../help/troubleshooting.md).
