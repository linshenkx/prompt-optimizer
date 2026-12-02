# Variable Workspace

Route: `/#/pro/variable`

Turn prompts with a fixed structure and changing inputs into reusable `{{variable}}` templates, then test them repeatedly with different values on the right.

**4-step workflow**:

1. Write a prompt with `{{variables}}` on the left (or highlight text to extract a variable, or click **AI Extract Variables**).
2. Click **Optimize** to refine the template structure and constraints.
3. Fill shared variable values on the right (or click **Smart Fill** to generate realistic test data automatically).
4. Click **Test All** to compare Original / Workspace / `vN` under identical inputs.

<!-- more -->

## Left vs. Right Side

- **Left (Template Editing)**: Improves prompt structure, variable placement, and rules. **Analyze** checks the template itself without reading right-side test values.
- **Right (Live Variable Runs)**: Substitutes your shared variable values into each selected prompt version and runs real model outputs.

## Variable Scopes

| Scope | Where it applies | Common use |
| --- | --- | --- |
| **Global Variables** | Shared across workspaces | Brand voice, glossaries, reusable snippets |
| **Context Variables** | Current conversation context only | Local parameters in Context Workspace |
| **Temporary Variables** | Active workspace / test panel | Quick test runs (**overrides global variables of the same name**) |

Protected system variables cannot be overwritten by user variables.

## Minimal Example

**Template**:

```text
Act as a {{style}} copywriter and write a 40-word product blurb for {{product}}.
```

**Right-side values**: `style=concise & technical`, `product=noise-canceling earbuds`.

Need realistic test sets quickly? See [Smart Variable Fill](../auxiliary/smart-fill.md).

## Related Pages

- [Smart Variable Fill](../auxiliary/smart-fill.md)
- [Context Workspace](context.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
- [Data Management](../basic/data.md)
