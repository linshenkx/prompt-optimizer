# Template Management

The template manager is available from the **Templates** button in the top toolbar.

Its purpose is not to generate final answers directly, but to manage the **optimization and iteration templates** used on the left side when rewriting prompts.

## What templates are best for

If you repeatedly run the same style of prompt improvement, such as:

- refining roles and lasting rules in the System Prompt Workspace
- rewriting standalone task prompts in the User Prompt Workspace
- maintaining structured variable prompts in the Variable Workspace
- applying a consistent revision workflow in the Context Workspace

templates let you reuse that method consistently.

## What the current UI supports

From the template manager modal you can:

- browse built-in optimization and iteration templates
- switch the built-in template language
- create custom templates
- edit and delete custom templates
- copy a built-in template as a starting point for your own version
- switch between simple templates and advanced multi-message templates
- migrate a simple template to the advanced multi-message format

## How template categories are organized

Templates are grouped by workspace and workflow, including:

- Basic mode system prompt optimization templates
- Basic mode user prompt optimization templates
- Basic mode iteration templates
- Context mode multi-message optimization templates
- Context mode variable prompt optimization templates
- Context mode iteration templates
- Image mode text-to-image, image-to-image, and iteration templates
- Video mode prompt generation and revision templates

Each category is bound to its matching workspace rather than acting as one global list.

## Simple templates vs. advanced templates

### Simple template

Best when a single block of text serves directly as the optimization instruction, for example:

```text
Analyze the prompt below for goal clarity, constraints, output structure, and ambiguity, then provide an improved version.
```

### Advanced message template

Best when your optimization strategy needs multiple `system / user / assistant` messages and template variables such as `originalPrompt`, `lastOptimizedPrompt`, or `iterateInput`.

## How to use a template in a workspace

1. Review or create the template in **Templates**
2. Return to your workspace
3. Select that template in the left input panel
4. Run **Optimize** or **Continue Optimize**

The template manager prepares and organizes templates; each workspace executes the selected template.

## Recommended tips

- Start by duplicating a built-in template and adjusting it slightly rather than writing from scratch
- Use a simple template when one instruction block is enough
- Use an advanced template when multi-message role separation or template syntax is needed
- Name custom templates with both purpose and mode so they stay easy to recognize later

## Related pages

- [System Prompt Workspace](system-optimization.md)
- [User Prompt Workspace](user-optimization.md)
- [Choose Workspace](../user/choose-workspace.md)
- [History Management](history.md)
