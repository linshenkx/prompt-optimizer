# Tool Calling

Tool Calling lets you test **Function Calling / Tool schemas** inside the [Context Workspace](context.md) so you can verify whether models pick the right tool and produce valid JSON arguments.

> Note: This is a prompt and schema testing environment—it inspects the tool calls returned by the model rather than executing external APIs or databases for you.

## How to Use

1. Open `/#/pro/multi` ([Context Workspace](context.md)).
2. Click **Tools** in the conversation toolbar and add one or more tool definitions (name, description, and JSON Schema parameters).
3. Run the conversation on the right using a tool-calling capable model.
4. Inspect the returned tool name and argument payload in each result column—or compare multiple models side by side.

## Example Tool Definition

```json
{
  "name": "get_weather",
  "description": "Get the current weather for a city",
  "parameters": {
    "type": "object",
    "properties": {
      "city": {
        "type": "string",
        "description": "City name"
      }
    },
    "required": ["city"]
  }
}
```

## Tips for Reliable Tool Calls

- **One job per tool**: Narrow, focused tools reduce wrong tool selection.
- **Document every parameter clearly**: Explicit types, enums, and descriptions prevent missing or hallucinated fields.
- **Use Focus notes during evaluation**: Add a focus hint like "missing required fields" when running right-side evaluation.

## Related Pages

- [Context Workspace](context.md)
- [Variable Workspace](variables.md)
- [Testing & Evaluation](../user/testing-evaluation.md)
