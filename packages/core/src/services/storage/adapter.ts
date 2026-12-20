import { IStorageProvider, type StorageMultiKeyValue } from './types';
import { prepareMultiKeyUpdates } from './multi-key-utils';
import { StorageError } from './errors';

/**
 * 存储适配器 - 为不支持高级方法的存储提供者提供兼容性
 * 隐藏原子操作实现细节，业务层无需关心
 */
export class StorageAdapter implements IStorageProvider {
  private locks: Map<string, Promise<void>> = new Map();

  readonly compareAndSetItem?: IStorageProvider['compareAndSetItem'];
  readonly getEntriesByPrefix?: IStorageProvider['getEntriesByPrefix'];
  readonly deleteByPrefix?: IStorageProvider['deleteByPrefix'];

  constructor(private readonly baseProvider: IStorageProvider) {
    if (baseProvider.compareAndSetItem) {
      this.compareAndSetItem = baseProvider.compareAndSetItem.bind(baseProvider);
    }
    if (baseProvider.getEntriesByPrefix) {
      this.getEntriesByPrefix = baseProvider.getEntriesByPrefix.bind(baseProvider);
    }
    if (baseProvider.deleteByPrefix) {
      this.deleteByPrefix = baseProvider.deleteByPrefix.bind(baseProvider);
    }
  }

  // 基础方法直接代理
  async getItem(key: string): Promise<string | null> {
    return this.baseProvider.getItem(key);
  }

  async setItem(key: string, value: string): Promise<void> {
    return this.baseProvider.setItem(key, value);
  }

  async removeItem(key: string): Promise<void> {
    return this.baseProvider.removeItem(key);
  }

  async clearAll(): Promise<void> {
    return this.baseProvider.clearAll();
  }

  /**
   * 隐藏式数据更新 - 内部实现原子性
   */
  async updateData<T>(
    key: string, 
    modifier: (currentValue: T | null) => T
  ): Promise<void> {
    // 如果基础提供者有updateData方法，直接使用
    if ('updateData' in this.baseProvider && typeof this.baseProvider.updateData === 'function') {
      return (this.baseProvider as any).updateData(key, modifier);
    }

    // 否则使用手动实现的原子操作
    const release = await this.acquireLock(key);
    try {
      // 读取当前值
      const currentData = await this.baseProvider.getItem(key);
      const currentValue: T | null = currentData ? JSON.parse(currentData) : null;
      
      // 应用修改 - 业务逻辑错误直接透传
      const newValue = modifier(currentValue);
      
      // 写入新值
      await this.baseProvider.setItem(key, JSON.stringify(newValue));
    } finally {
      release();
    }
  }

  /**
   * 多 key 原子更新：底层支持时直接透传，否则按字典序加锁并带失败回滚。
   */
  async updateMany(
    keys: readonly string[],
    modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>
  ): Promise<void> {
    if ('updateMany' in this.baseProvider && typeof this.baseProvider.updateMany === 'function') {
      return this.baseProvider.updateMany(keys, modifier);
    }

    const uniqueKeys = Array.from(new Set(keys)).sort();
    const releases: Array<() => void> = [];
    const previousRaw = new Map<string, string | null>();
    const appliedKeys: string[] = [];

    try {
      for (const key of uniqueKeys) {
        releases.push(await this.acquireLock(key));
      }

      const currentValues: Record<string, unknown> = {};
      for (const key of uniqueKeys) {
        const raw = await this.baseProvider.getItem(key);
        previousRaw.set(key, raw);
        currentValues[key] = raw !== null ? JSON.parse(raw) : null;
      }

      const prepared = prepareMultiKeyUpdates(uniqueKeys, modifier(currentValues));
      for (const entry of prepared) {
        if (entry.remove) await this.baseProvider.removeItem(entry.key);
        else await this.baseProvider.setItem(entry.key, entry.serialized!);
        appliedKeys.push(entry.key);
      }
    } catch (error) {
      const rollbackFailures: string[] = [];
      for (const key of appliedKeys.reverse()) {
        try {
          const prev = previousRaw.get(key);
          if (prev === null || prev === undefined) await this.baseProvider.removeItem(key);
          else await this.baseProvider.setItem(key, prev);
        } catch {
          rollbackFailures.push(key);
        }
      }
      if (rollbackFailures.length > 0) {
        const rollbackError = new StorageError(
          `Multi-key update failed; rollback incomplete for ${rollbackFailures.join(', ')}`,
          'write'
        );
        Object.defineProperty(rollbackError, 'cause', {
          value: error,
          configurable: true,
          writable: true,
        });
        throw rollbackError;
      }
      throw error;
    } finally {
      releases.forEach((release) => release());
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
    // 如果基础提供者有batchUpdate方法，直接使用
    if ('batchUpdate' in this.baseProvider && typeof this.baseProvider.batchUpdate === 'function') {
      return (this.baseProvider as any).batchUpdate(operations);
    }

    // 否则顺序执行操作（简化实现）
    for (const op of operations) {
      if (op.operation === 'set' && op.value !== undefined) {
        await this.baseProvider.setItem(op.key, op.value);
      } else if (op.operation === 'remove') {
        await this.baseProvider.removeItem(op.key);
      }
    }
  }

  /**
   * 获取存储能力信息
   */
  getCapabilities() {
    // 基础提供者的能力
    if ('getCapabilities' in this.baseProvider && typeof this.baseProvider.getCapabilities === 'function') {
      return (this.baseProvider as any).getCapabilities();
    }
    
    // 默认能力
    return {
      supportsAtomic: true, // 通过适配器实现
      supportsBatch: false,
      maxStorageSize: undefined
    };
  }

  /**
   * 改进的异步锁实现
   * 使用队列机制避免死锁和锁泄漏
   */
  private async acquireLock(key: string): Promise<() => void> {
    // 持续循环等待直到当前无持有者，防止 3+ 并发同时唤醒并双进临界区
    while (this.locks.has(key)) {
      const existingLock = this.locks.get(key);
      if (!existingLock) break;
      try {
        await existingLock;
      } catch {
        // 忽略前一个操作的超时错误，重新竞争锁
      }
    }

    // 创建新锁
    let releaseLock: () => void;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const lockPromise = new Promise<void>((resolve, reject) => {
      let released = false;

      releaseLock = () => {
        if (!released) {
          released = true;
          if (timeoutId !== undefined) clearTimeout(timeoutId);
          if (this.locks.get(key) === lockPromise) {
            this.locks.delete(key);
          }
          resolve();
        }
      };

      // 设置超时防止死锁，正常释放时必须 clearTimeout 避免句柄泄漏
      timeoutId = setTimeout(() => {
        if (!released) {
          released = true;
          if (this.locks.get(key) === lockPromise) {
            this.locks.delete(key);
          }
          reject(new StorageError(`Lock timeout for key: ${key}`, 'write'));
        }
      }, 30000);
    });

    this.locks.set(key, lockPromise);
    return releaseLock!;
  }
} 
