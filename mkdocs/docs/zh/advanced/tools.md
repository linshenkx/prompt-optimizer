# 工具调用

工具调用用于在 [多消息工作区](context.md) 中测试 **Function Calling / Tool Schema**，验证模型能否选对工具并生成符合结构的参数。

> 说明：该能力用于调试提示词与工具 Schema，重点观察模型返回的工具调用名与参数，不会替你真正执行外部 API 或数据库查询。

## 使用步骤

1. 进入 `/#/pro/multi`（[多消息工作区](context.md)）。
2. 在会话工具栏打开 **工具**，添加工具名称、描述与参数 JSON Schema（也可在上下文编辑器中维护，并随上下文 JSON 一并导出）。
3. 在右侧选择支持 Function Calling 的模型运行测试。
4. 在结果列检查模型触发的工具名与参数，或横向对比多个模型的参数准确度。

## 工具定义示例

```json
{
  "name": "get_weather",
  "description": "获取指定城市天气",
  "parameters": {
    "type": "object",
    "properties": {
      "city": {
        "type": "string",
        "description": "城市名称"
      }
    },
    "required": ["city"]
  }
}
```

## 编写建议

- **职责单一**：一个工具只做一件事，模型选错工具的概率最低。
- **参数描述明确**：写清字段含义、类型与枚举值，能显著减少漏字段或乱填值。
- **配合聚焦评估**：在右侧评估时可填入“检查参数是否漏填”等聚焦说明，快速定位问题。

## 相关页面

- [多消息工作区](context.md)
- [变量工作区](variables.md)
- [测试与评估](../user/testing-evaluation.md)
