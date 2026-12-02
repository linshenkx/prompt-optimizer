# Prompt Garden

[Prompt Garden](https://garden.always200.com) is an optional library of curated prompts, examples, and reference media that you can bring directly into Prompt Optimizer using an **import code**.

**Two entry points in the app**:

- **Inspiration button** (top-right of the workspace prompt header): browse ideas or paste an import code directly into the current workspace.
- **Favorites → Import → Prompt Garden** (top toolbar): paste an import code to either **Use Directly** or **Save to Favorites**.

<!-- more -->

## Import Code Formats

| Format | Example | Behavior |
| --- | --- | --- |
| Base code | `NB-001` | Imports the prompt with default variable values |
| With example | `NB-001@ex-2` | Imports the prompt and fills variables/media from that specific example |

## Use Directly vs. Save to Favorites

- **Use Directly**: Loads the prompt, variables, and media into the matching workspace for immediate testing. Existing content and test outputs in that workspace are cleared, while your model selections and layout stay intact.
- **Save to Favorites**: Saves the prompt, variables, media assets, and source link to your favorites library. Re-importing the same code to favorites updates the existing entry automatically.

## Automatic Workspace Matching

| Prompt type | Target workspace |
| --- | --- |
| User / System prompt | User Prompt / System Prompt Workspace |
| Variable template | Variable Workspace |
| Multi-message context | Context Workspace |
| Text-to-image / Image-to-image | Text-to-Image / Image-to-Image Workspace |

## Quick FAQ

- **Invalid import code**: Check for missing characters or typos in the `@example` suffix, and verify access to `garden.always200.com`.
- **Is Prompt Garden required?**: No—it is purely optional. Writing prompts manually or importing local files works identically.

## Related Pages

- [Favorites & Import](favorites.md)
- [Smart Variable Fill](../auxiliary/smart-fill.md)
- [Import from Prompt Library and Compare Models](../examples/image-prompt-garden-nb151.md)
