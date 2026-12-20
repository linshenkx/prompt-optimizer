/**
 * 多 key 原子更新（updateMany）中用于显式删除某个 key 的哨兵值。
 * - 返回 `{ [key]: newValue }` 表示写入 `JSON.stringify(newValue)`
 * - 返回 `{ [key]: STORAGE_REMOVE }` 表示删除该 key
 * - 未返回该 key 或值为 `undefined` 表示该 key 保持不变（仅参与事务读取快照）
 */
export const STORAGE_REMOVE: unique symbol = Symbol('STORAGE_REMOVE');

export type StorageMultiKeyValue = unknown | typeof STORAGE_REMOVE;

export interface IStorageProvider {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  clearAll(): Promise<void>;
  getEntriesByPrefix?(prefix: string): Promise<Array<[string, string]>>;
  deleteByPrefix?(prefix: string): Promise<void>;

  /** Atomic across every connection to the same backing store. Never emulate with get/set. */
  compareAndSetItem?(key: string, expected: string | null, value: string | null): Promise<boolean>;
  
  // 隐藏式高级方法 - 内部自动选择最优实现
  /** Modifier must be synchronous and perform no I/O; atomicity depends on the provider. */
  updateData<T>(key: string, modifier: (currentValue: T | null) => T): Promise<void>;

  /**
   * 跨多个 key 的原子读-改-写原语（modifier 必须同步且无 I/O）。
   * 返回对象中仅显式赋值（非 undefined）的 key 会被写入，值为 STORAGE_REMOVE 时删除该 key。
   */
  updateMany?(
    keys: readonly string[],
    modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>
  ): Promise<void>;

  batchUpdate(operations: Array<{
    key: string;
    operation: 'set' | 'remove';
    value?: string;
  }>): Promise<void>;
  
  // 可选：存储能力查询（用于监控和调试）
  getCapabilities?(): {
    supportsAtomic: boolean;
    supportsBatch: boolean;
    maxStorageSize?: number;
  };
}
