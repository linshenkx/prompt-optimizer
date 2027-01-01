# Video Workspace

Route: `/#/video/create`

Write and optimize video generation prompts, **reverse-engineer camera/motion prompts from reference videos**, and compare generated clips side by side across models or settings.

- **Required models**: **Text model** for left-side rewriting, **Video model** (enabled under **Model Connections → Providers**) for generation, and a **Video Understanding or Vision model** (under **Default Models**) for reference-video reverse engineering. See [Model Connections](../basic/models.md#model-types).
- **Three input modes**: **Text-to-Video** (prompt only), **First/Last Frame** (anchor start/end frames), and **Multi-Image Reference** (drag-ordered reference images for subject/style consistency).

!!! note "Runtime support"
    The Chrome Extension supports writing and optimizing video prompts only. Submitting video generation tasks and tracking job progress requires the **Web app** or **Desktop app**.

<!-- more -->

## Reference Video Reverse Engineering

To learn camera motion, pacing, lighting, or shot composition from an existing clip, open **Replicate from Reference Video** on the left:

1. Upload a local video file or paste a direct video URL.
2. Optionally **trim a clip segment** (start/end timestamps) to focus on the key seconds.
3. Choose **Native Video Analysis** (uses a Video Understanding model to capture full motion timing) or **Frame Extraction Analysis** (uses a Vision model on sampled keyframes).
4. Apply the extracted prompt to the left workspace, swap subjects or style, and iterate with a text model.

## Left vs. Right Side

- **Left (Prompt & Version Chain)**: Uses a text model to analyze, optimize, or iterate video prompts across `Original / Workspace / vN`.
- **Right (Multi-Column Async Generation)**: Set global **duration / aspect ratio / resolution / audio** or override per column, review **estimated cost** before submitting, and track queued/running/completed clips side by side.

## Recommended Workflow

1. Draft a prompt manually or reverse-engineer one from a reference video.
2. Optimize subject motion, camera movement, lighting, and pacing on the left.
3. Fix one video model and settings on the right to compare `Original / Workspace / vN`.
4. Fix the winning prompt to compare different video models or parameters.

## Related Pages

- [Choose Workspace](../user/choose-workspace.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
- [Model Connections](../basic/models.md)
- [Quick Start](../user/quick-start.md)
