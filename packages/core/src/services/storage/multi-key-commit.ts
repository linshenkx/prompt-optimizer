import type { IStorageProvider } from './types';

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
 * 以单 key 原子 CAS（updateData）提交多个关联 key，任一步失败时按逆序原子回滚已提交的 key。
 * 这样既保留了存储层的单 key 原子读改写边界（不覆盖并发新写入），又避免了多 key 更新撕裂。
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
