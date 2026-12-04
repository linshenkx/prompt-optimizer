# 分析、评估与对比评估

左侧分析面向提示词设计，右侧评估使用执行结果。比较评估需要保留每个候选的来源、输入和运行结果，用户据此决定是否采纳改写。

- 请求证据和改写行为由 [Core 测试](../../../packages/core/tests/unit/evaluation/) 覆盖，CI 入口为 `test:gate:core`。
- UI 单测检查过期状态、重跑限制和直接改写。 [评估面板](../../../packages/ui/tests/unit/components/EvaluationPanel.spec.ts) · [评估处理器](../../../packages/ui/tests/unit/composables/useEvaluationHandler.spec.ts)
- 实际请求和效果记录见 [对比评估实验](./README.md)。
