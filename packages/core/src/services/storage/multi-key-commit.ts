import { STORAGE_REMOVE, type IStorageProvider, type StorageMultiKeyValue } from './types';

export interface MultiKeyWrite<T = unknown> {
  key: string;
  before: T;
  after: T;
  /** 当存储中该 key 尚不存在（updateData 传入 null）时用于 CAS 比对的空值，默认 `[]` */
  emptyValue?: T;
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
 * - 若为未实现 `updateMany` 的自定义提供者，自动降级为单 key CAS + 失败逆序回滚。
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
  for (const key of uniqueKeys) {
    const raw = await storage.getItem(key);
    currentValues[key] = raw !== null ? JSON.parse(raw) : null;
  }

  const updates = modifier(currentValues);
  if (!updates || typeof updates !== 'object') return;

  const writes: MultiKeyWrite[] = [];
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined) continue;
    if (value === STORAGE_REMOVE) {
      throw new Error(`Storage provider does not support updateMany key removal for "${key}"`);
    }
    const prev = Object.prototype.hasOwnProperty.call(currentValues, key)
      ? currentValues[key]
      : null;
    writes.push({
      key,
      before: prev,
      after: value,
      emptyValue: null,
    });
  }

  await commitMultiKeyWrites(storage, writes, options);
}

/**
 * 提交多 key 预检计划（带 CAS 并发保护）：
 * - 底层支持 `updateMany` 时，在单次原生事务中同时校验所有传入 key（含未变更的依赖 key）并一次性写入变更，避免部分提交与回滚撕裂；
 * - 底层不支持 `updateMany` 时，逐 key 执行 `updateData` CAS 并在失败时按逆序原子回滚已提交 key。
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
        await storage.updateData(write.key, (current) => {
          if (serializeForCompare(current) !== expectedAfter) {
            throw new Error(`Storage data changed after commit; preserve newer edit: ${write.key}`);
          }
          return write.before;
        });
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
