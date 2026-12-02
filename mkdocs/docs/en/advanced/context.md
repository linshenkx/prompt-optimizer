# Context Workspace

Route: `/#/pro/multi`

Optimize **one targeted `system` or `user` message inside a full multi-turn conversation**, complete with shared variables and optional tool definitions.

**5-step workflow**:

1. Build or import a `system / user / assistant` message list on the left.
2. Select the specific `system` or `user` message you want to optimize.
3. Run **Analyze / Optimize / Iterate** on that target message.
4. Configure shared variables and optional [Tools](tools.md).
5. Click **Test All** on the right to run the full conversation with different versions of the target message.

<!-- more -->

## Left vs. Right Side

- **Left (Target Message Editing)**: Edits only the selected message and tracks its version chain. **Analyze** reviews that message in context without depending on prior right-side runs.
- **Right (Full Conversation Execution)**: Every column executes the entire conversation (plus shared variables and tools), swapping only the target message between `Workspace / Original / vN`.

## When to Use It

- **Use for**: Agent workflows, multi-turn chat tuning, or prompts paired with Function Calling tools.
- **Skip for**: Single standalone prompts—use [User Prompt Workspace](../basic/user-optimization.md) or [Variable Workspace](variables.md) instead.

## FAQ

- **Does the right side run only the selected message?** No—it executes the entire conversation and replaces only the target message per column.
- **How do I test tool calls?** Open **Tools** in the conversation toolbar to add function definitions, then run the right side to inspect emitted tool calls. See [Tool Calling](tools.md).

## Related Pages

- [Tool Calling](tools.md)
- [Variable Workspace](variables.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
- [Quick Start](../user/quick-start.md)
