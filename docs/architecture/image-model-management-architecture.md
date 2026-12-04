# 图像模型管理决策记录

图像模型适配器承担各供应商的请求和参数差异，编辑器保持单份草稿。将主要配置集中在一个页面的目的是让用户能看到配置之间的依赖关系，以及错误出在哪个字段。

现行依据为[适配器注册表](../../packages/core/src/services/image/adapters/registry.ts)、[图像模型编辑测试](../../packages/ui/tests/unit/components/ImageModelEditModal.spec.ts)和[模型配置流程](../../tests/e2e/regression/model-configuration-smoke.spec.ts)。
