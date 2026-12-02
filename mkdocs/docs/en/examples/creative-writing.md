# Creative Writing Examples

Most creative writing tasks start in the [User Prompt Workspace](../basic/user-optimization.md). Once you reuse the same structure across topics, move it to the [Variable Workspace](../advanced/variables.md).

## Pattern 1: Short Poem or Micro-Story (`basic/user`)

**Before**:

```text
Write a poem
```

**After**:

```text
Write a modern short poem about light rain on a spring night.
Requirements:
1. Keep it within 12 lines.
2. Use fresh, restrained imagery—avoid clichés.
3. Convey mood through concrete details instead of explaining the theme.
4. Output only the poem.
```

## Pattern 2: Reusable Story Opening Template (`pro/variable`)

```text
Write the opening of a story in {{pov}} point of view.
Theme: {{theme}}
Tone: {{tone}}

Requirements:
1. Introduce conflict or tension in the first paragraph.
2. Start with a concrete scene rather than exposition.
3. Keep it under {{word_limit}} words and end with a hook.
```

## Pattern 3: Consistent Author Voice (`basic/system`)

Put the standing voice in the **System Prompt**:

```text
You are a fiction writer known for restrained prose, vivid sensory details, and subtle subtext. Never explain the moral directly.
```

Then test different story ideas in the right-side **Test Text** box and compare versions side by side.

## Related Pages

- [User Prompt Workspace](../basic/user-optimization.md)
- [Variable Workspace](../advanced/variables.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
