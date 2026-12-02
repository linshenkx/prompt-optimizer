# Template Management

Open **Optimization Templates** in the top toolbar to manage the instruction templates used when you click **Optimize** or **Iterate** on the left side of any workspace.

- **Browse built-in templates**: Organized by workspace type, with switchable built-in template language.
- **Duplicate & customize**: Copy any built-in template to tweak its rules, or create your own simple or multi-message template.
- **Use in workspaces**: Saved templates appear directly in the matching workspace's **Optimization Template** dropdown.

<!-- more -->

## Templates Are Scoped by Workspace

Each workspace has its own template group so instructions match its workflow:

- **Basic**: System prompt optimization, User prompt optimization, Iteration
- **Pro**: Context system message optimization, Variable prompt optimization, Iteration
- **Image**: Text-to-image optimization, Image-to-image optimization, Iteration

## Simple vs. Advanced Message Templates

| Type | Best for | Format |
| --- | --- | --- |
| **Simple Template** | Straightforward single-block instructions | One text body with placeholders |
| **Advanced Message Template** | Role separation or few-shot examples | Structured `system / user / assistant` messages (one-click migration from simple templates) |

## Practical Tips

- **Duplicate before writing from scratch**: Cloning a built-in template and adjusting 2–3 rules is faster and more reliable.
- **Name by purpose**: e.g., `Concise Tech Docs - User Optimize`, so it is easy to spot in dropdowns.
- **Included in full backups**: Custom templates are automatically backed up via [Data Management](data.md).

## Related Pages

- [User Prompt Workspace](user-optimization.md)
- [System Prompt Workspace](system-optimization.md)
- [Choose Workspace](../user/choose-workspace.md)
- [Data Management](data.md)
