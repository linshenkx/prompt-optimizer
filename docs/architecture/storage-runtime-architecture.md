# 存储运行时架构与边界说明

结构化数据与图片资产分开存放，以限制单次快照的读写成本。图片恢复需要同时核对业务引用与实体。备份成功与恢复成功是独立的验收结果。网页、扩展与桌面选用不同的物理提供者，桌面迁移与现场恢复的历史记录见[共享存储验证](shared-storage-20261115.md)。

现行约束可从[存储接口](../../packages/core/src/services/storage/types.ts)、[提供者工厂](../../packages/core/src/services/storage/factory.ts)、[收藏资源检查](../../packages/core/tests/unit/favorite/storage-guards.test.ts)、[备份恢复回归](../../packages/core/tests/unit/preference/backup-integrity.test.ts)和[SQLite 业务回归](../../scripts/sqlite-business-regression.test.mjs)取得。
