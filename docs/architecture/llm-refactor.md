# LLM 服务重构决策记录

供应商的认证、模型发现、流式调用和 SDK 错误各有差异。引入适配器注册层后，核心业务使用统一的请求入口。旧配置仍有迁移价值，历史输入的兼容性应由测试夹具维护。

现行入口为[适配器基类](../../packages/core/src/services/llm/adapters/abstract-adapter.ts)、[注册表](../../packages/core/src/services/llm/adapters/registry.ts)和[模型发现回归](../../packages/core/tests/unit/llm/local-discovery.test.ts)。
