import type { IStorageProvider, StorageMultiKeyValue } from './types';
import { prepareMultiKeyUpdates } from './multi-key-utils';

export interface MultiKeyWrite<T = unknown> {
  key: string;
  before: T;
  after: T;
  /** 当存储中该 key 尚不存在（updateData 传入 null）时用于 CAS 比对的空值，默认 `[]` */
  emptyValue?: T;
  /** 标记写入前该 key 在存储中是否实际存在；为 false 时回滚会删除该 key 而非写入 `"null"` */
  existedBefore?: boolean;
}

export interface CommitMultiKeyOptions {
  /** 当提交阶段检测到 key 在预检后被并发修改时构造错误 */
  onConflict?: (key: string) => Error;
  /** 当失败回滚过程中某个 key 也无法恢复时构造错误 */
  onRollbackIncomplete?: (failedKeys: string[], cause: unknown) => Error;
}

function serializeForCompare(value: unknown): string {
  const json = JSON.stringify(value);
  if (typeof json !== 'string') return '';
  // 对齐 SQLiteStorageProvider 的 UTF-8 规范化行为，避免孤立 UTF-16 代理项在读回时触发回滚 CAS 误判
  const maybeWellFormed = json as string & { toWellFormed?: () => string };
  return typeof maybeWellFormed.toWellFormed === 'function' ? maybeWellFormed.toWellFormed() : json;
}

/**
 * 执行跨多 key 的原子读-改-写事务：
 * - 若存储提供者支持原生 `updateMany`（Dexie / SQLite / File / Memory / Local），直接在单次原生事务中执行，零 TOCTOU 窗口；
 * - 若为未实现 `updateMany` 的自定义提供者，自动降级为全依赖 key 校验 + 单 key CAS + 失败逆序回滚。
 */
export async function runMultiKeyTransaction(
  storage: IStorageProvider,
  keys: readonly string[],
  modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>,
  options: CommitMultiKeyOptions = {}
): Promise<void> {
  if (typeof storage.updateMany === 'function') {
    await storage.updateMany(keys, modifier);
    return;
  }

  const uniqueKeys = Array.from(new Set(keys));
  const currentValues: Record<string, unknown> = {};
  const existed = new Map<string, boolean>();
  for (const key of uniqueKeys) {
    const raw = await storage.getItem(key);
    existed.set(key, raw !== null);
    currentValues[key] = raw !== null ? JSON.parse(raw) : null;
  }

  const prepared = prepareMultiKeyUpdates(uniqueKeys, modifier(currentValues));
  if (prepared.length === 0) return;

  const updatedByKey = new Map<string, unknown>();
  for (const entry of prepared) {
    if (entry.remove) {
      throw new Error(`Storage provider does not support updateMany key removal for "${entry.key}"`);
    }
    updatedByKey.set(entry.key, JSON.parse(entry.serialized!));
  }

  // 把全部声明的 keys（含未变更的依赖 key）纳入提交计划，使降级路径同样校验依赖 key 未被并发修改
  const writes: MultiKeyWrite[] = uniqueKeys.map((key) => {
    const prev = currentValues[key];
    return {
      key,
      before: prev,
      after: updatedByKey.has(key) ? updatedByKey.get(key) : prev,
      emptyValue: null,
      existedBefore: existed.get(key) ?? false,
    };
  });

  await commitMultiKeyWrites(storage, writes, options);
}

/**
 * 提交多 key 预检计划（带 CAS 并发保护）：
 * - 底层支持 `updateMany` 时，在单次原生事务中同时校验所有传入 key（含未变更的依赖 key）并一次性写入变更，避免部分提交与回滚撕裂；
 * - 底层不支持 `updateMany` 时，先校验未变更依赖 key，再逐 key 执行 `updateData` CAS 并在失败时按逆序原子回滚（新建 key 删除而非写 `"null"`）。
 */
export async function commitMultiKeyWrites(
  storage: IStorageProvider,
  writes: MultiKeyWrite[],
  options: CommitMultiKeyOptions = {}
): Promise<void> {
  const pending = writes.filter(
    (write) => serializeForCompare(write.before) !== serializeForCompare(write.after)
  );
  if (pending.length === 0) return;

  if (typeof storage.updateMany === 'function') {
    const allKeys = writes.map((write) => write.key);
    await storage.updateMany(allKeys, (currentValues) => {
      const updates: Record<string, StorageMultiKeyValue> = {};
      for (const write of writes) {
        const emptyValue = write.emptyValue !== undefined ? write.emptyValue : [];
        const current = currentValues[write.key] ?? emptyValue;
        if (serializeForCompare(current) !== serializeForCompare(write.before)) {
          throw (
            options.onConflict?.(write.key) ??
            new Error(`Storage data changed during multi-key commit: ${write.key}`)
          );
        }
        if (serializeForCompare(write.before) !== serializeForCompare(write.after)) {
          updates[write.key] = write.after;
        }
      }
      return updates;
    });
    return;
  }

  // 降级路径：先校验所有未变更的依赖 key 仍与预检快照一致
  const unchanged = writes.filter(
    (write) => serializeForCompare(write.before) === serializeForCompare(write.after)
  );
  for (const write of unchanged) {
    const emptyValue = write.emptyValue !== undefined ? write.emptyValue : [];
    const raw = await storage.getItem(write.key);
    const current = raw !== null ? JSON.parse(raw) : emptyValue;
    if (serializeForCompare(current) !== serializeForCompare(write.before)) {
      throw (
        options.onConflict?.(write.key) ??
        new Error(`Storage data changed during multi-key commit: ${write.key}`)
      );
    }
  }

  const committed: MultiKeyWrite[] = [];
  try {
    for (const write of pending) {
      const emptyValue = write.emptyValue !== undefined ? write.emptyValue : [];
      const expectedBefore = serializeForCompare(write.before);
      await storage.updateData(write.key, (current) => {
        if (serializeForCompare(current ?? emptyValue) !== expectedBefore) {
          throw (
            options.onConflict?.(write.key) ??
            new Error(`Storage data changed during multi-key commit: ${write.key}`)
          );
        }
        return write.after;
      });
      committed.push(write);
    }
  } catch (error) {
    const rollbackFailures: string[] = [];
    for (const write of committed.reverse()) {
      try {
        const expectedAfter = serializeForCompare(write.after);
        if (write.existedBefore === false) {
          const raw = await storage.getItem(write.key);
          const parsed = raw !== null ? JSON.parse(raw) : null;
          if (serializeForCompare(parsed) !== expectedAfter) {
            throw new Error(`Storage data changed after commit; preserve newer edit: ${write.key}`);
          }
          if (typeof storage.compareAndSetItem === 'function') {
            const removed = await storage.compareAndSetItem(write.key, raw, null);
            if (!removed) {
              throw new Error(`Storage data changed after commit; preserve newer edit: ${write.key}`);
            }
          } else {
            await storage.removeItem(write.key);
          }
        } else {
          await storage.updateData(write.key, (current) => {
            if (serializeForCompare(current) !== expectedAfter) {
              throw new Error(`Storage data changed after commit; preserve newer edit: ${write.key}`);
            }
            return write.before;
          });
        }
      } catch {
        rollbackFailures.push(write.key);
      }
    }
    if (rollbackFailures.length > 0) {
      if (options.onRollbackIncomplete) {
        throw options.onRollbackIncomplete(rollbackFailures, error);
      }
      const detail = error instanceof Error ? error.message : String(error);
      const rollbackError = new Error(
        `Multi-key commit failed (${detail}); rollback incomplete for ${rollbackFailures.join(', ')}`
      );
      Object.defineProperty(rollbackError, 'cause', {
        value: error,
        configurable: true,
        writable: true,
      });
      throw rollbackError;
    }
    throw error;
  }
}
