# Multi-Image Workspace

Route: `/#/image/multiimage`

Combine **2 or more input images** into a new image (e.g., character + outfit + background). For single-image editing, use [Image-to-Image Workspace](image2image-workspace.md).

**5-step workflow**:

1. Configure a **text model** and a **multi-image capable image model** in [Model Connections](../basic/models.md#model-types).
2. Upload at least **2 input images** and drag cards to set their order (`Image 1 / Image 2 / Image 3`).
3. Explicitly reference `Image 1 / Image 2 / Image 3` in your prompt to define each image's role.
4. Click **Optimize** on the left to clarify composition and preservation rules.
5. Keep the image order and model fixed on the right to compare `Original / Workspace / vN`.

<!-- more -->

## Image Order Defines Semantics

- Input cards map directly to `Image 1 / Image 2 / Image 3`. Drag the bottom handle to reorder or click `×` to remove an image.
- **If you reorder cards, update `Image 1 / Image 2` references in your prompt** so roles stay aligned.

## Left vs. Right Side

- **Left (Multi-Image Prompt Editing)**: Uses a **text model** to clarify which elements come from which image and what must be preserved.
- **Right (Ordered Multi-Image Execution)**: Sends the ordered image list and selected prompt version to a multi-image capable **image model**.

## Comparison Rule

First **fix the ordered image set and one image model** to pick the strongest prompt version; then **fix the images and prompt** to compare models.

## Related Pages

- [Text-to-Image Workspace](text2image-workspace.md)
- [Image-to-Image Workspace](image2image-workspace.md)
- [Model Connections](../basic/models.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
