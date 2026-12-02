# Testing & Evaluation

One rule keeps every button clear: **Left side edits the prompt; right side runs real outputs and evaluates them.**

| Action | Location | What it checks | Edits the left workspace? |
| --- | --- | --- | --- |
| **Analyze** | Left | Clarity, structure, and constraints of the prompt itself (ignores right-side outputs) | Suggests fixes you can apply |
| **Optimize / Iterate** | Left | Rewrites or refines the prompt with an optimization template | Yes |
| **Test / Test All** | Right | Runs real models to compare versions or models side by side | No |
| **Result Evaluation** | Right (single column) | Whether one column's actual output met the goal | Suggests fixes + Smart Rewrite |
| **Compare Evaluation** | Right (multi-column) | Which outputs win, why they differ, and whether to keep iterating | Suggests fixes + Smart Rewrite |

**Recommended loop**: Optimize once on the left → run 2–4 columns on the right (e.g., Original vs. Workspace) → use **Result Evaluation** or **Compare Evaluation** → apply useful suggestions back to the left workspace.

<!-- more -->

## What Each Workspace Tests on the Right

| Workspace | Right-side input | Core evidence used by evaluation |
| --- | --- | --- |
| User Prompt | None needed | Prompt version + real output |
| System Prompt | Test text | System prompt + test text + real output |
| Variable Workspace | Shared variables | Template version + variable values + real output |
| Context Workspace | Full conversation + variables + tools | Full conversation snapshot + real output |
| Image Workspaces | Image model (and input image(s)) | Prompt version + input image(s) + generated image |
| Video Workspace | Video model (and keyframes/refs) | Prompt version + reference media + generated video |

In the right-side version picker, **Workspace** always means your current live edit on the left (even before saving it as `vN`).

## The 4 Column Roles in Compare Evaluation

Assigning roles lets Compare Evaluation judge progress and stability accurately:

- **Target**: The column you are actively trying to improve.
- **Baseline (Previous Version)**: The reference version to beat (defaults to your previous saved version or Original).
- **Reference Benchmark**: A stronger output to learn from (typically a stronger model or proven version).
- **Repeat Check**: Re-runs the same setup to verify consistency instead of one-off luck.

**Common setups**:

- **2 columns (Target + Baseline)**: Quickly judge whether your edit is worth keeping.
- **3 columns (+ Reference Benchmark)**: Measure both progress and the remaining gap to a stronger result.
- **4 columns (+ Repeat Check)**: Guard against edits that only work on one lucky example.

## Reading Recommendations & Focus Notes

- **Next-step verdict**: Shows whether to **Keep Iterating** (clear gap remains), **Good to Stop** (results have stabilized—avoid stacking extra rules), or **Needs Review** (trade-offs or risks detected).
- **Focus note**: Before running evaluation, add a short concern (e.g., "Stop adding explanations" or "Missing tool parameters") so evaluation prioritizes it.
- **Applying suggestions / Smart Rewrite**: Suggestions always target your **current left workspace**. If you later edit the workspace heavily, old evaluations are marked stale so you know to re-run.

## Related Pages

- [Quick Start](quick-start.md)
- [Choose Workspace](choose-workspace.md)
- [Model Testing Strategy](model-testing-strategy.md)
- [Arena](../advanced/arena.md)
