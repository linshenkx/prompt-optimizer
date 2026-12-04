# Compare 与 Rewrite 协议迁移记录

迁移将证据改为 JSON payload。当时的 Markdown 分段和候选正文都能嵌套标题与围栏，模型可能把候选内容识别为外层协议，或把角色消息包装写进改写正文。

当轮校准记录为 schema drift 4/4、cosmetic regression 3/3、replica instability 3/3、overfit risk 3/4。原始请求和输出收录在 [校准产物](./structured-compare-calibration/) 中。当前可执行合同见 [比较与改写回归](../../../packages/core/tests/unit/evaluation/)。
