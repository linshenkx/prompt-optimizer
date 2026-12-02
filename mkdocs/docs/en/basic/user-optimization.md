# User Prompt Workspace

Route: `/#/basic/user`

Best for refining **a specific one-off task prompt** (writing, rewriting, summarizing, translating, structured extraction). For standing assistant rules and roles, use [System Prompt Workspace](system-optimization.md).

**4-step workflow**:

1. Enter your task prompt on the left (connect one text model in [Model Connections](models.md#first-text-model) first).
2. Click **Optimize** to generate a stronger version, then **Iterate** or **Analyze** as needed.
3. Click **Test All** on the right—no extra test text is needed—to compare Original vs. Workspace.
4. Run **Result Evaluation** or **Compare Evaluation**, apply helpful feedback, or copy the final prompt.

<!-- more -->

## Left vs. Right Side

- **Left (Prompt Editing)**: Keeps your original prompt on top and your live workspace + `v1 / v2...` version chain below. **Analyze** reviews only the prompt text itself.
- **Right (Live Testing)**: Sends the selected prompt version straight to your chosen model(s), which is why no separate "Test Text" box is shown. Add columns anytime to compare versions or models.

## Minimal Example

**Original**:

```text
Write a poem
```

**After optimization**:

```text
Write an 8-line poem about autumn longing.
Requirements:
1. Convey emotion through seasonal imagery rather than direct statements.
2. Keep the tone understated and concise.
3. Output only the poem with no commentary.
```

Running Original and Workspace side by side immediately shows whether the rewrite produces cleaner, more consistent output.

## FAQ

- **Why is there no "Test Text" box on the right?** Because the user prompt itself is the complete input being executed.
- **Does applying evaluation feedback overwrite saved versions?** No—it updates only your active left workspace.

## Related Pages

- [Quick Start](../user/quick-start.md)
- [System Prompt Workspace](system-optimization.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
- [User Prompt Examples](../examples/user-prompt-examples.md)
