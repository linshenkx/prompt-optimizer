import type { IStorageProvider, StorageMultiKeyValue } from './types';
import { prepareMultiKeyUpdates } from './multi-key-utils';

/**
 * 内存存储提供者
 * 用于 Node.js 环境（如 Electron 主进程）和测试环境
 * 数据仅存储在内存中，应用重启后会丢失
 */
export class MemoryStorageProvider implements IStorageProvider {
  private storage = new Map<string, string>();
  private keyLocks = new Map<string, Promise<void>>();

  private async withKeyLocks<T>(keys: readonly string[], task: () => Promise<T>): Promise<T> {
    const uniqueKeys = Array.from(new Set(keys)).sort();
    const predecessors = uniqueKeys.map((key) => this.keyLocks.get(key) ?? Promise.resolve());
    const current = Promise.all(predecessors.map((p) => p.catch(() => {}))).then(task);
    const tail = current.then(() => {}, () => {});
    for (const key of uniqueKeys) {
      this.keyLocks.set(key, tail);
    }
    try {
      return await current;
    } finally {
      for (const key of uniqueKeys) {
        if (this.keyLocks.get(key) === tail) {
          this.keyLocks.delete(key);
        }
      }
    }
  }

  async getEntriesByPrefix(prefix: string): Promise<Array<[string, string]>> {
    return Array.from(this.storage).filter(([key]) => key.startsWith(prefix));
  }

  async compareAndSetItem(key: string, expected: string | null, value: string | null): Promise<boolean> {
    if ((this.storage.get(key) ?? null) !== expected) return false;
    if (value === null) this.storage.delete(key);
    else this.storage.set(key, value);
    return true;
  }

  /**
   * 获取存储项
   * @param key 存储键
   * @returns 存储值或null
   */
  async getItem(key: string): Promise<string | null> {
    const value = this.storage.get(key);
    return value !== undefined ? value : null;
  }

  /**
   * 设置存储项
   * @param key 存储键
   * @param value 存储值
   */
  async setItem(key: string, value: string): Promise<void> {
    this.storage.set(key, value);
  }

  /**
   * 删除存储项
   * @param key 存储键
   */
  async removeItem(key: string): Promise<void> {
    this.storage.delete(key);
  }

  /**
   * 清空所有存储项
   */
  async clearAll(): Promise<void> {
    this.storage.clear();
  }

  /**
   * 更新数据
   * @param key 存储键
   * @param modifier 修改函数
   */
  async updateData<T>(key: string, modifier: (currentValue: T | null) => T): Promise<void> {
    await this.withKeyLocks([key], async () => {
      const currentValue = await this.getItem(key);
      const parsedValue = currentValue ? JSON.parse(currentValue) : null;
      const newValue = modifier(parsedValue);
      await this.setItem(key, JSON.stringify(newValue));
    });
  }

  /**
   * 原子多 key 读-改-写：按字典序串行锁定相关 key，全量序列化校验后再统一写入，任一步写入失败自动回滚。
   */
  async updateMany(
    keys: readonly string[],
    modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>
  ): Promise<void> {
    const uniqueKeys = Array.from(new Set(keys));
    await this.withKeyLocks(uniqueKeys, async () => {
      const previousRaw = new Map<string, string | null>();
      const currentValues: Record<string, unknown> = {};
      for (const key of uniqueKeys) {
        const raw = this.storage.get(key) ?? null;
        previousRaw.set(key, raw);
        currentValues[key] = raw !== null ? JSON.parse(raw) : null;
      }

      const prepared = prepareMultiKeyUpdates(uniqueKeys, modifier(currentValues));
      if (prepared.length === 0) return;

      const appliedKeys: string[] = [];
      try {
        for (const entry of prepared) {
          if (entry.remove) await this.removeItem(entry.key);
          else await this.setItem(entry.key, entry.serialized!);
          appliedKeys.push(entry.key);
        }
      } catch (error) {
        for (const key of appliedKeys.reverse()) {
          const prev = previousRaw.get(key);
          if (prev === null || prev === undefined) this.storage.delete(key);
          else this.storage.set(key, prev);
        }
        throw error;
      }
    });
  }

  /**
   * 批量更新
   * @param operations 操作数组
   */
  async batchUpdate(operations: Array<{
    key: string;
    operation: 'set' | 'remove';
    value?: string;
  }>): Promise<void> {
    for (const op of operations) {
      if (op.operation === 'set' && op.value !== undefined) {
        await this.setItem(op.key, op.value);
      } else if (op.operation === 'remove') {
        await this.removeItem(op.key);
      }
    }
  }

  /**
   * 获取存储能力
   * @returns 存储能力信息
   */
  getCapabilities() {
    return {
      supportsAtomic: true,
      supportsBatch: true,
      maxStorageSize: undefined // 内存存储没有固定限制
    };
  }

  /**
   * 获取存储项数量
   * @returns 存储项数量
   */
  get size(): number {
    return this.storage.size;
  }

  /**
   * 检查是否包含指定键
   * @param key 存储键
   * @returns 是否包含该键
   */
  has(key: string): boolean {
    return this.storage.has(key);
  }

  /**
   * 获取所有存储键
   * @returns 所有键的数组
   */
  getAllKeys(): string[] {
    return Array.from(this.storage.keys());
  }
}
