import { IStorageProvider, type StorageMultiKeyValue } from './types';
import { prepareMultiKeyUpdates } from './multi-key-utils';
import { StorageError } from './errors';

/**
 * 简单的异步锁实现
 */
class AsyncLock {
  private locks: Map<string, Promise<void>> = new Map();

  async acquire(key: string): Promise<() => void> {
    // 等待现有锁完成
    while (this.locks.has(key)) {
      try {
        await this.locks.get(key);
      } catch {
        // 忽略锁中的错误，继续尝试获取锁
      }
    }

    // 创建新锁
    let releaseLock: () => void;
    const lockPromise = new Promise<void>((resolve) => {
      releaseLock = () => {
        this.locks.delete(key);
        resolve();
      };
    });

    this.locks.set(key, lockPromise);

    // 返回释放函数
    return releaseLock!;
  }
}

/**
 * 增强的LocalStorageProvider，提供事务性操作
 */
export class LocalStorageProvider implements IStorageProvider {
  private lock = new AsyncLock();

  public async getItem(key: string): Promise<string | null> {
    const release = await this.lock.acquire(key);
    try {
      const item = localStorage.getItem(key);
      return item;
    } catch (error) {
      throw new StorageError(`Failed to get storage item: ${key}`, 'read');
    } finally {
      release();
    }
  }

  public async getEntriesByPrefix(prefix: string): Promise<Array<[string, string]>> {
    const entries: Array<[string, string]> = [];
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) {
        const value = localStorage.getItem(key);
        if (value !== null) entries.push([key, value]);
      }
    }
    return entries;
  }

  public async setItem(key: string, value: string): Promise<void> {
    const release = await this.lock.acquire(key);
    try {
      localStorage.setItem(key, value);
    } catch (error) {
      throw new StorageError(`Failed to set storage item: ${key}`, 'write');
    } finally {
      release();
    }
  }

  public async removeItem(key: string): Promise<void> {
    const release = await this.lock.acquire(key);
    try {
      localStorage.removeItem(key);
    } catch (error) {
      throw new StorageError(`Failed to remove storage item: ${key}`, 'delete');
    } finally {
      release();
    }
  }

  public async clearAll(): Promise<void> {
    const release = await this.lock.acquire('__clear_all__');
    try {
      localStorage.clear();
    } catch (error) {
      throw new StorageError('Failed to clear all storage items', 'clear');
    } finally {
      release();
    }
  }

  /**
   * 隐藏式数据更新 - 内部自动选择最优实现
   * 业务层无需关心是否支持原子操作
   * @param key 存储键
   * @param modifier 修改函数，接收当前值，返回新值
   */
  public async updateData<T>(
    key: string, 
    modifier: (currentValue: T | null) => T
  ): Promise<void> {
    // LocalStorageProvider 内部使用手动原子操作
    const release = await this.lock.acquire(key);
    try {
      // 读取当前值
      const currentData = localStorage.getItem(key);
      const currentValue: T | null = currentData ? JSON.parse(currentData) : null;
      
      // 应用修改 - 允许业务逻辑错误透传
      const newValue = modifier(currentValue);
      
      // 写入新值
      localStorage.setItem(key, JSON.stringify(newValue));
    } catch (error) {
      // 业务逻辑错误直接透传，保持错误类型
      if (error instanceof Error &&
          (error.name.includes('Error') ||
           error.constructor.name !== 'Error' ||
           error.message.includes('Model') ||
           error.message.includes('not found') ||
           error.message.includes('not exist'))) {
        throw error;
      }
      // 只有真正的存储错误才包装为StorageError
      throw new StorageError(`Failed to update data: ${key}`, 'write');
    } finally {
      release();
    }
  }

  /**
   * 原子多 key 读-改-写：按字典序获取所有 key 锁，失败时回滚已写入项。
   */
  public async updateMany(
    keys: readonly string[],
    modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>
  ): Promise<void> {
    const uniqueKeys = Array.from(new Set(keys)).sort();
    const releases: Array<() => void> = [];
    const previousRaw = new Map<string, string | null>();
    const appliedKeys: string[] = [];

    try {
      for (const key of uniqueKeys) {
        releases.push(await this.lock.acquire(key));
      }

      const currentValues: Record<string, unknown> = {};
      for (const key of uniqueKeys) {
        const raw = localStorage.getItem(key);
        previousRaw.set(key, raw);
        currentValues[key] = raw !== null ? JSON.parse(raw) : null;
      }

      const prepared = prepareMultiKeyUpdates(uniqueKeys, modifier(currentValues));
      for (const entry of prepared) {
        if (entry.remove) localStorage.removeItem(entry.key);
        else localStorage.setItem(entry.key, entry.serialized!);
        appliedKeys.push(entry.key);
      }
    } catch (error) {
      const rollbackFailures: string[] = [];
      for (const key of appliedKeys.reverse()) {
        try {
          const prev = previousRaw.get(key);
          if (prev === null || prev === undefined) localStorage.removeItem(key);
          else localStorage.setItem(key, prev);
        } catch {
          rollbackFailures.push(key);
        }
      }
      if (rollbackFailures.length > 0) {
        const rollbackError = new StorageError(
          `Failed to update multiple keys; rollback incomplete for ${rollbackFailures.join(', ')}`,
          'write'
        );
        Object.defineProperty(rollbackError, 'cause', {
          value: error,
          configurable: true,
          writable: true,
        });
        throw rollbackError;
      }
      if (error instanceof Error &&
          (error.name.includes('Error') ||
           error.constructor.name !== 'Error' ||
           error.message.includes('Model') ||
           error.message.includes('not found') ||
           error.message.includes('not exist'))) {
        throw error;
      }
      throw new StorageError(`Failed to update multiple keys: ${uniqueKeys.join(', ')}`, 'write');
    } finally {
      releases.forEach((release) => release());
    }
  }

  /**
   * 获取存储能力信息
   */
  public getCapabilities() {
    return {
      supportsAtomic: true, // 通过手动锁实现
      supportsBatch: true,
      maxStorageSize: 5 * 1024 * 1024 // 约5MB
    };
  }

  /**
   * 批量操作
   * @param operations 批量操作列表
   */
  public async batchUpdate(operations: Array<{
    key: string;
    operation: 'set' | 'remove';
    value?: string;
  }>): Promise<void> {
    // 去重并按字典序加锁，避免同批次重复 key 自死锁以及与 updateMany 并发时的 AB-BA 死锁
    const uniqueKeys = Array.from(new Set(operations.map(op => op.key))).sort();
    const releases: Array<() => void> = [];

    try {
      for (const key of uniqueKeys) {
        releases.push(await this.lock.acquire(key));
      }
      for (const op of operations) {
        if (op.operation === 'set' && op.value !== undefined) {
          localStorage.setItem(op.key, op.value);
        } else if (op.operation === 'remove') {
          localStorage.removeItem(op.key);
        }
      }
    } catch (error) {
      throw new StorageError('Failed to perform batch update', 'write');
    } finally {
      // 释放所有锁
      releases.forEach(release => release());
    }
  }
}
