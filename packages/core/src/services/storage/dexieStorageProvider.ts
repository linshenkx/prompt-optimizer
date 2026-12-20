import Dexie, { type Table } from 'dexie';
import { IStorageProvider, type StorageMultiKeyValue } from './types';
import { prepareMultiKeyUpdates } from './multi-key-utils';
import { StorageError } from './errors';
import type { ComparisonTransaction } from '../text-comparison/repository';

class ModifierCallbackError {
  constructor(readonly cause: unknown) {}
}

/**
 * 数据表接口定义
 */
interface StorageRecord {
  key: string;
  value: string;
  timestamp?: number;
}

/**
 * 获取数据库名称
 *
 * 优先级：
 * 1. 测试环境：使用注入的唯一数据库名称 (window.__TEST_DB_NAME__)
 * 2. 生产环境：使用固定名称 'PromptOptimizerDB'
 */
function getDatabaseName(): string {
  // 测试环境：从 window 对象读取测试数据库名称
  if (typeof window !== 'undefined') {
    const testDbName = (window as any).__TEST_DB_NAME__;
    if (testDbName) {
      return testDbName;
    }
  }

  // 生产环境：使用固定名称
  return 'PromptOptimizerDB';
}

/**
 * Dexie 数据库类
 */
class PromptOptimizerDB extends Dexie {
  storage!: Table<StorageRecord, string>;

  constructor() {
    super(getDatabaseName());

    // 定义数据库结构
    this.version(1).stores({
      storage: 'key, value, timestamp'
    });
  }
}

/**
 * 基于 Dexie 的存储提供器实现
 * 
 * 相比 LocalStorageProvider 的优势：
 * - 更大的存储容量（几GB vs 5MB）
 * - 原生事务支持，更好的并发安全
 * - 异步操作，不阻塞UI
 * - 更好的查询性能
 */
export class DexieStorageProvider implements IStorageProvider {
  private db: PromptOptimizerDB;
  private dbOpened: Promise<void>;
  
  // 用于原子操作的锁机制
  private keyLocks = new Map<string, Promise<void>>();

  constructor() {
    this.db = new PromptOptimizerDB();
    this.dbOpened = this.db.open().then(() => undefined).catch((error) => {
      console.error('Failed to open Dexie database:', error);
      // 抛出错误以使所有后续操作失败
      throw error;
    });
  }

  /**
   * 确保数据库已打开
   */
  private async initialize(): Promise<void> {
    await this.dbOpened;
  }

  /**
   * 重置迁移状态（主要用于测试）
   */
  static resetMigrationState(): void {
    // 因为迁移逻辑已移除，此函数不再需要
    // 保留为空函数以避免破坏测试的API
  }

  /**
   * 获取存储项
   */
  async getItem(key: string): Promise<string | null> {
    await this.initialize();
    
    try {
      const record = await this.db.storage.get(key);
      return record?.value ?? null;
    } catch (error) {
      console.error(`Failed to get storage item (${key}):`, error);
      throw new StorageError(`Failed to get item: ${key}`, 'read');
    }
  }

  async compareAndSetItem(key: string, expected: string | null, value: string | null): Promise<boolean> {
    await this.initialize();
    // IndexedDB serializes this transaction across tabs/PWA windows. In contrast
    // to updateData, conflicts/errors must never fall back to an unlocked write.
    return this.db.transaction('rw', this.db.storage, async () => {
      const record = await this.db.storage.get(key);
      if ((record?.value ?? null) !== expected) return false;
      if (value === null) await this.db.storage.delete(key);
      else await this.db.storage.put({ key, value, timestamp: Date.now() });
      return true;
    });
  }

  async getAllEntries(): Promise<Array<[string, string]>> {
    await this.initialize();
    return (await this.db.storage.toArray()).map(record => [record.key, record.value]);
  }

  async getEntriesByPrefix(prefix: string): Promise<Array<[string, string]>> {
    await this.initialize();
    return (await this.db.storage.where('key').startsWith(prefix).toArray()).map(record => [record.key, record.value]);
  }

  async withProductTransaction<Value>(action: () => Promise<Value>): Promise<Value> {
    await this.initialize();
    return this.db.transaction('rw', this.db.storage, action);
  }

  async withWriteTransaction<Value>(modifier: (store: ComparisonTransaction) => Value): Promise<Value> {
    return this.withProductTransaction(async () => {
      const values = new Map(await this.getAllEntries());
      const changed = new Map<string, string | null>();
      const result = modifier({
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => { values.set(key, value); changed.set(key, value); },
        removeItem: key => { values.delete(key); changed.set(key, null); },
      });
      if (result && typeof (result as { then?: unknown }).then === 'function') throw new StorageError('Asynchronous transaction modifier refused', 'write');
      for (const [key, value] of changed) {
        if (value === null) await this.db.storage.delete(key);
        else await this.db.storage.put({ key, value, timestamp: Date.now() });
      }
      return result;
    });
  }

  /**
   * 设置存储项
   */
  async setItem(key: string, value: string): Promise<void> {
    await this.initialize();
    
    try {
      await this.db.storage.put({
        key,
        value,
        timestamp: Date.now()
      });
    } catch (error) {
      console.error(`Failed to set storage item (${key}):`, error);
      throw new StorageError(`Failed to set item: ${key}`, 'write');
    }
  }

  /**
   * 删除存储项
   */
  async removeItem(key: string): Promise<void> {
    await this.initialize();
    
    try {
      await this.db.storage.delete(key);
    } catch (error) {
      console.error(`Failed to remove storage item (${key}):`, error);
      throw new StorageError(`Failed to remove item: ${key}`, 'delete');
    }
  }

  /**
   * 清空所有存储
   */
  async clearAll(): Promise<void> {
    await this.initialize();
    
    try {
      await this.db.storage.clear();
    } catch (error) {
      console.error('Failed to clear storage:', error);
      throw new StorageError('Failed to clear storage', 'clear');
    }
  }

  /**
   * 原子更新操作
   * 使用 Dexie 的事务机制确保原子性，带重试和降级机制
   */
  async atomicUpdate<T>(
    key: string,
    updateFn: (currentValue: T | null) => T
  ): Promise<void> {
    await this.initialize();

    const lockKey = `atomic_${key}`;
    const previous = this.keyLocks.get(lockKey) ?? Promise.resolve();
    const current = previous
      .catch(() => {})
      .then(() => this._performAtomicUpdateWithRetry(key, updateFn));

    const tail = current.catch(() => {});
    this.keyLocks.set(lockKey, tail);

    try {
      await current;
    } finally {
      if (this.keyLocks.get(lockKey) === tail) {
        this.keyLocks.delete(lockKey);
      }
    }
  }

  /**
   * 隐藏式数据更新 - 内部使用原子更新实现
   * 实现 IStorageProvider 接口要求
   */
  async updateData<T>(
    key: string,
    modifier: (currentValue: T | null) => T
  ): Promise<void> {
    // 直接使用内部的原子更新实现
    await this.atomicUpdate(key, modifier);
  }

  /**
   * 多 key 原子读-改-写：按字典序串行锁定所有相关 key，在单次 IndexedDB rw 事务中完成读写。
   */
  async updateMany(
    keys: readonly string[],
    modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>
  ): Promise<void> {
    await this.initialize();

    const uniqueKeys = Array.from(new Set(keys)).sort();
    const lockKeys = uniqueKeys.map((key) => `atomic_${key}`);
    const predecessors = lockKeys.map((lockKey) => this.keyLocks.get(lockKey) ?? Promise.resolve());

    const current = Promise.all(predecessors.map((p) => p.catch(() => {}))).then(() =>
      this._performMultiKeyUpdateWithRetry(uniqueKeys, modifier)
    );
    const tail = current.catch(() => {});
    for (const lockKey of lockKeys) {
      this.keyLocks.set(lockKey, tail);
    }

    try {
      await current;
    } finally {
      for (const lockKey of lockKeys) {
        if (this.keyLocks.get(lockKey) === tail) {
          this.keyLocks.delete(lockKey);
        }
      }
    }
  }

  private async _performMultiKeyUpdateWithRetry(
    keys: string[],
    modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>,
    maxRetries: number = 3
  ): Promise<void> {
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this._performMultiKeyUpdate(keys, modifier);
        return;
      } catch (error) {
        if (error instanceof ModifierCallbackError) {
          throw error.cause;
        }
        lastError = error as Error;
        if (this.isError(error) && error.name === 'PrematureCommitError' && attempt < maxRetries) {
          const delay = Math.min(100 * Math.pow(2, attempt - 1), 1000);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
        if (error instanceof StorageError) throw error;
        throw new StorageError(`Failed to perform multi-key atomic update: ${keys.join(', ')}`, 'write');
      }
    }
    throw lastError ?? new StorageError('Failed to perform multi-key atomic update', 'write');
  }

  private async _performMultiKeyUpdate(
    keys: string[],
    modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>
  ): Promise<void> {
    let hasModifierError = false;
    let modifierError: unknown;

    try {
      await this.db.transaction('rw', this.db.storage, async () => {
        const records = await this.db.storage.bulkGet(keys);
        const currentValues: Record<string, unknown> = {};
        keys.forEach((key, index) => {
          const record = records[index];
          currentValues[key] = record?.value ? JSON.parse(record.value) : null;
        });

        let prepared: ReturnType<typeof prepareMultiKeyUpdates>;
        try {
          prepared = prepareMultiKeyUpdates(keys, modifier(currentValues));
        } catch (err) {
          hasModifierError = true;
          modifierError = err;
          throw err;
        }

        if (prepared.length === 0) return;
        const now = Date.now();
        const toPut: StorageRecord[] = [];
        const toDelete: string[] = [];

        for (const entry of prepared) {
          if (entry.remove) {
            toDelete.push(entry.key);
          } else {
            toPut.push({ key: entry.key, value: entry.serialized!, timestamp: now });
          }
        }

        if (toPut.length > 0) {
          await this.db.storage.bulkPut(toPut);
        }
        if (toDelete.length > 0) {
          await this.db.storage.bulkDelete(toDelete);
        }
      });
    } catch (error) {
      if (hasModifierError) {
        throw new ModifierCallbackError(modifierError);
      }
      // 保留 PrematureCommitError 供外层 _performMultiKeyUpdateWithRetry 识别并退避重试
      if (this.isError(error) && error.name === 'PrematureCommitError') {
        throw error;
      }
      if (error instanceof StorageError) throw error;
      throw new StorageError(`Failed to perform multi-key atomic update: ${keys.join(', ')}`, 'write');
    }
  }

  /**
   * 类型守卫：检查是否为Error对象
   */
  private isError(error: unknown): error is Error {
    return error instanceof Error || (typeof error === 'object' && error !== null && 'name' in error && 'message' in error);
  }

  /**
   * 带重试机制的原子更新
   */
  private async _performAtomicUpdateWithRetry<T>(
    key: string,
    updateFn: (currentValue: T | null) => T,
    maxRetries: number = 3
  ): Promise<void> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this._performAtomicUpdate(key, updateFn);
        return; // 成功，直接返回
      } catch (error) {
        if (error instanceof ModifierCallbackError) {
          throw error.cause;
        }
        lastError = error as Error;
        console.warn(`Atomic update attempt ${attempt}/${maxRetries} failed (${key}):`, error);

        // 如果是事务错误且还有重试机会，等待一段时间后重试
        if (this.isError(error) && error.name === 'PrematureCommitError' && attempt < maxRetries) {
          const delay = Math.min(100 * Math.pow(2, attempt - 1), 1000); // 指数退避，最大1秒
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }

        // 如果是最后一次尝试或非事务错误，尝试降级到简单更新
        if (attempt === maxRetries) {
          console.warn(`All retries failed; falling back to simple update (${key})`);
          try {
            await this._performSimpleUpdate(key, updateFn);
            console.log(`Fallback update succeeded (${key})`);
            return;
          } catch (fallbackError) {
            if (fallbackError instanceof ModifierCallbackError) {
              throw fallbackError.cause;
            }
            console.error(`Fallback update also failed (${key}):`, fallbackError);
            throw lastError; // 抛出原始错误
          }
        }
      }
    }

    if (lastError) {
      throw lastError
    }
    throw new StorageError(`Failed to perform atomic update after ${maxRetries} attempts`, 'write')
  }

  /**
   * 简单更新（降级方案）
   */
  private async _performSimpleUpdate<T>(
    key: string,
    updateFn: (currentValue: T | null) => T
  ): Promise<void> {
    let hasModifierError = false;
    let modifierError: unknown;
    try {
      // 读取当前值
      const currentRecord = await this.db.storage.get(key);
      const currentValue = currentRecord?.value
        ? JSON.parse(currentRecord.value) as T
        : null;

      // 应用更新函数
      let newValue: T;
      try {
        newValue = updateFn(currentValue);
      } catch (err) {
        hasModifierError = true;
        modifierError = err;
        throw err;
      }

      // 直接写入新值（不使用事务）
      await this.db.storage.put({
        key,
        value: JSON.stringify(newValue),
        timestamp: Date.now()
      });
    } catch (error) {
      if (hasModifierError) {
        throw new ModifierCallbackError(modifierError);
      }
      console.error(`Simple update failed (${key}):`, error);
      throw new StorageError(`Failed to perform simple update: ${key}`, 'write');
    }
  }

  /**
   * 执行原子更新
   */
  private async _performAtomicUpdate<T>(
    key: string,
    updateFn: (currentValue: T | null) => T
  ): Promise<void> {
    let hasModifierError = false;
    let modifierError: unknown;
    try {
      // 使用更安全的事务处理方式
      await this.db.transaction('rw', this.db.storage, async (tx) => {
        try {
          // 读取当前值
          const currentRecord = await tx.table('storage').get(key);
          const currentValue = currentRecord?.value
            ? JSON.parse(currentRecord.value) as T
            : null;

          // 应用更新函数 - 确保同步执行
          let newValue: T;
          try {
            newValue = updateFn(currentValue);
          } catch (err) {
            hasModifierError = true;
            modifierError = err;
            throw err;
          }

          // 写入新值
          await tx.table('storage').put({
            key,
            value: JSON.stringify(newValue),
            timestamp: Date.now()
          });
        } catch (innerError) {
          // 事务内部错误，让事务回滚
          if (!hasModifierError) {
            console.error(`Transaction operation failed (${key}):`, innerError);
          }
          throw innerError;
        }
      });
    } catch (error) {
      if (hasModifierError) {
        throw new ModifierCallbackError(modifierError);
      }
      console.error(`Atomic update failed (${key}):`, error);

      // 如果是Dexie事务错误，提供更详细的错误信息
      if (this.isError(error) && error.name === 'PrematureCommitError') {
        throw new StorageError(
          `Database transaction error for key ${key}: ${error.message}. Please try again.`,
          'write',
        );
      }

      throw new StorageError(`Failed to perform atomic update: ${key}`, 'write');
    }
  }

  /**
   * 批量更新操作
   */
  async batchUpdate(operations: Array<{
    key: string;
    operation: 'set' | 'remove';
    value?: string;
  }>): Promise<void> {
    await this.initialize();

    try {
      await this.db.transaction('rw', this.db.storage, async () => {
        const updates: Array<StorageRecord> = [];
        const deletions: string[] = [];

        for (const { key, operation, value } of operations) {
          if (operation === 'set' && value !== undefined) {
            updates.push({
              key,
              value,
              timestamp: Date.now()
            });
          } else if (operation === 'remove') {
            deletions.push(key);
          }
        }

        // 批量写入
        if (updates.length > 0) {
          await this.db.storage.bulkPut(updates);
        }

        // 批量删除
        if (deletions.length > 0) {
          await this.db.storage.bulkDelete(deletions);
        }
      });
    } catch (error) {
      console.error('Batch update failed:', error);
      throw new StorageError('Failed to perform batch update', 'write');
    }
  }

  /**
   * 获取存储统计信息
   */
  async getStorageInfo(): Promise<{
    itemCount: number;
    estimatedSize: number;
    lastUpdated: number | null;
  }> {
    await this.initialize();

    try {
      const itemCount = await this.db.storage.count();
      const lastRecord = await this.db.storage
        .orderBy('timestamp')
        .last();

      // 估算存储大小（粗略计算）
      const allRecords = await this.db.storage.toArray();
      const estimatedSize = allRecords.reduce(
        (total, record) => total + record.value.length,
        0
      );

      return {
        itemCount,
        estimatedSize,
        lastUpdated: lastRecord?.timestamp ?? null
      };
    } catch (error) {
      console.error('Failed to get storage information:', error);
      return {
        itemCount: 0,
        estimatedSize: 0,
        lastUpdated: null
      };
    }
  }

  /**
   * 导出所有数据（用于备份）
   */
  async exportAll(): Promise<Record<string, string>> {
    await this.initialize();

    try {
      const allRecords = await this.db.storage.toArray();
      const result: Record<string, string> = {};

      allRecords.forEach(record => {
        result[record.key] = record.value;
      });

      return result;
    } catch (error) {
      console.error('Failed to export data:', error);
      throw new StorageError('Failed to export data', 'read');
    }
  }

  /**
   * 导入数据（用于恢复）
   */
  async importAll(data: Record<string, string>): Promise<void> {
    await this.initialize();

    try {
      const records: StorageRecord[] = Object.entries(data).map(([key, value]) => ({
        key,
        value,
        timestamp: Date.now()
      }));

      await this.db.storage.bulkPut(records);
    } catch (error) {
      console.error('Failed to import data:', error);
      throw new StorageError('Failed to import data', 'write');
    }
  }

  /**
   * 关闭数据库连接
   */
  async close(): Promise<void> {
    try {
      await this.db.close();
    } catch (error) {
      console.error('Failed to close database:', error);
    }
  }
} 
