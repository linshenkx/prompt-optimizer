# Image-to-Image Workspace

Route: `/#/image/image2image`

Optimize prompts for **editing, restyling, or re-rendering an existing input image**. For text-only generation, use [Text-to-Image Workspace](text2image-workspace.md).

**5-step workflow**:

1. Configure **1 text model** and **1 image-to-image capable model** in [Model Connections](../basic/models.md#model-types).
2. Upload one **input image** (preview or replace anytime).
3. Describe what to keep and what to change (e.g. "Keep the pose, render in soft watercolor style").
4. Click **Optimize** on the left to sharpen the editing instructions.
5. Keep the input image and model fixed on the right to compare `Original / Workspace / vN`.

<!-- more -->

## Left vs. Right Side

- **Left (Edit Prompt Tuning)**: Uses a **text model** to clarify preservation boundaries and edit goals across `Original / Workspace / vN`.
- **Right (Image-to-Image Execution)**: Sends your selected prompt version and input image to the chosen **image model**, showing output images, dimensions, and latency.

## Keep Your Baseline Clean

Avoid changing the input image, prompt version, and image model all at once—otherwise you cannot tell what caused the visual difference:

1. **Fix the input image + image model** to compare prompt versions (keep variable values identical if using templates).
2. **Fix the input image + winning prompt** to compare different image models.

## Related Pages

- [Text-to-Image Workspace](text2image-workspace.md)
- [Multi-Image Workspace](multiimage-workspace.md)
- [Model Connections](../basic/models.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
