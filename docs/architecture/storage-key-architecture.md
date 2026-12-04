# 存储键架构设计

旧备份通过物理键读取偏好，遗漏了由 PreferenceService 添加前缀的数据。因此逻辑键用于备份交换，物理键由存储层处理。旧字段名兼容由导入测试验证。

现行依据为[存储常量](../../packages/core/src/constants/storage-keys.ts)、[偏好导入导出](../../packages/core/tests/unit/preference/import-export.test.ts)和[旧版备份完整性](../../packages/core/tests/unit/preference/backup-integrity.test.ts)。
