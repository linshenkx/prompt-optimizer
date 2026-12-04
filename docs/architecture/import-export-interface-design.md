# 导入导出接口重构记录

这次重构讨论以协调者减少各服务的数据导入导出耦合。审查时发现，让调用方直接接收新的内部对象会破坏已有备份和 IPC 调用，最终保留面向调用方的字符串入口。此处记录当时的选择。

当前契约见[导入导出类型](../../packages/core/src/services/data/types.ts)和[旧数据恢复测试](../../packages/core/tests/unit/preference/backup-integrity.test.ts)。
