# System Prompt Workspace

Route: `/#/basic/system`

Best for defining **assistant roles, standing rules, formatting contracts, and safety boundaries**. For a single task prompt, use [User Prompt Workspace](user-optimization.md).

**4-step workflow**:

1. Enter your system prompt on the left (connect one text model in [Model Connections](models.md#first-text-model) first).
2. Click **Optimize** to tighten structure and constraints, or **Analyze** to spot gaps.
3. Enter a realistic user message in the right-side **Test Text** box.
4. Click **Test All** to see which version follows your rules most reliably, then evaluate and refine.

<!-- more -->

## Left vs. Right Side

- **Left (System Prompt Editing)**: Refines role clarity, constraints, and edge-case rules. **Analyze** evaluates only the system prompt itself and does not read right-side test text.
- **Right (Testing with User Input)**: Runs each system prompt version together with your **Test Text**. Because system prompts govern how user inputs are handled, test text is required to run.

## Minimal Example

**System prompt**:

```text
You are an e-commerce support assistant. Always verify the order status before answering refund questions, and never invent store policies.
```

**Right-side test text**:

```text
My order hasn't shipped after 3 days. Can I get a refund right now?
```

Compare Original vs. Workspace on the same test text—or swap in trickier user questions—to verify your rules hold up.

## FAQ

- **Why is Test Text required here?** System prompts rarely run alone; pairing them with a sample user input proves whether the rules actually work.
- **Need multi-turn history?** Switch to [Context Workspace](../advanced/context.md).

## Related Pages

- [User Prompt Workspace](user-optimization.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
- [Template Management](templates.md)
- [System Prompt Examples](../examples/system-prompt-examples.md)
