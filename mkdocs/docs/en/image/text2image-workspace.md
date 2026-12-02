# Text-to-Image Workspace

Route: `/#/image/text2image`

Optimize and compare **text-only image generation prompts**. If you already have a base image to edit, use [Image-to-Image Workspace](image2image-workspace.md).

**4-step workflow**:

1. Configure **1 text model** (for left-side rewriting) and **1 image model** (for right-side generation) in [Model Connections](../basic/models.md#model-types).
2. Write your scene description on the left (or use **Replicate / Style Learn** from a reference image).
3. Click **Optimize** to refine composition, lighting, and visual details.
4. Keep one image model fixed on the right to compare `Original / Workspace / vN`, then compare image models side by side.

<!-- more -->

## Left vs. Right Side

- **Left (Prompt Editing)**: Uses a **text model** to analyze, optimize, and iterate your image prompt without spending image quota. Supports `{{variable}}` templates (a variable form appears automatically on the right).
- **Right (Live Image Runs)**: Calls your selected **image model(s)** and displays the generated images, dimensions, latency, and token metadata.

## Reference Image Helpers: Replicate & Style Learn

Both actions appear on the left prompt header and require a vision-capable model under **Model Connections → Function Defaults**:

- **Replicate**: Reverse-engineers a reusable prompt and variables from a reference image. See [Text-to-Image Replicate](../auxiliary/replicate.md).
- **Style Learn**: Keeps your current subject while borrowing lighting, palette, and composition style from a reference image. See [Style Learning](../auxiliary/style-learn.md).

## Recommended Comparison Order

1. **Fix one image model** (and identical variable values) to compare `Original / Workspace / vN`.
2. **Fix the winning prompt version** to compare different image models side by side.

## Related Pages

- [Image-to-Image Workspace](image2image-workspace.md)
- [Multi-Image Workspace](multiimage-workspace.md)
- [Text-to-Image Replicate](../auxiliary/replicate.md)
- [Style Learning](../auxiliary/style-learn.md)
- [Model Connections](../basic/models.md)
