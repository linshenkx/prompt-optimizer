# Video Workspace

Route: `/#/video/create`

Use this workspace to write, optimize, and test video generation prompts, then compare real video outputs across prompt versions, video models, or parameter settings side by side on the right.

Before starting, connect a **text model** for left-side prompt writing/optimization and a **video model** under **Model Connections → Video** for right-side generation. If you plan to reverse-engineer prompts from a reference video, also configure a **Video Understanding Model** (for Native Video analysis) or an **Image Recognition Model** (for Keyframe Sampling) under **Model Connections → Function Defaults**. See [Model Management](../basic/models.md#model-types).

!!! note "Environment note"
    The Chrome extension supports editing and optimizing video prompts only. To generate videos and track render tasks, use the **Web app** or **Desktop app**.

## When to use this workspace

This is usually the right workspace when you want to:

1. Write or refine a video prompt from scratch and compare real outputs across prompt versions or video models
2. Drive video generation with a start/end frame or multiple reference images
3. Analyze an existing reference video to extract camera movement, pacing, and prompt structure before adapting it

## Supported input modes

Right-side video generation supports three input modes depending on your assets:

- **Text-to-Video**: generate directly from a text prompt for fast ideation and baseline checks
- **Start / End Frames**: supply a first frame (and optionally an end frame) to anchor the opening and closing composition
- **Multi-Image Reference**: attach multiple reference images (with drag-to-reorder support) to keep subjects, characters, or scenes consistent

## Reference video replication (reverse prompting)

When you already have a reference clip and want to capture its camera motion, lighting, or shot structure:

1. Load a local video file or paste a direct video URL
2. Optionally **trim the clip range** (start and end timestamps) to focus on the exact few seconds you want to study
3. Choose an analysis method:
   - **Native Video**: sends the video directly to the **Video Understanding Model** configured in **Model Connections → Function Defaults**, preserving motion and temporal continuity
   - **Keyframe Sampling**: extracts representative frames and sends them to the **Image Recognition Model** configured in **Model Connections → Function Defaults**, useful when no native video understanding model is set
4. Apply the extracted prompt back to the left workspace and refine or iterate on it with your text model

## Left side vs. right side

- **Left side (prompt authoring & iteration)**: uses a **text model** to analyze, optimize, and iterate on video prompts across `original / workspace / vN`, or draft from a reference video.
- **Right side (multi-column video testing)**: uses **video models** to submit real generation jobs and compare prompt versions, models, or parameter overrides side by side.

## Shared parameters, cost estimates, and task tracking

- **Shared vs. per-column parameters**: configure **duration / aspect ratio / resolution / audio** once across columns, or override parameters on individual columns for controlled comparisons.
- **Estimated cost**: displays an estimated cost based on the selected model and parameters before you launch multi-column runs.
- **Task tracking**: because video rendering is asynchronous, each result column tracks queued, running, completed, or failed states and lets you preview and compare finished clips directly.

## Recommended workflow

1. Draft an initial video prompt on the left, or reverse-engineer one from a reference video
2. Run one left-side analysis or optimization pass to clarify subject motion, camera work, lighting, and pacing
3. Keep one video model and parameter set fixed on the right and compare `original / workspace / vN`
4. Once the prompt is solid, keep the prompt fixed and compare different video models or parameter combinations

## Related pages

- [Choose Workspace](../user/choose-workspace.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
- [Model Management](../basic/models.md)
- [Quick Start](../user/quick-start.md)
