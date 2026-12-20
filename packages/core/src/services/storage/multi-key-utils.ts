import { STORAGE_REMOVE, type StorageMultiKeyValue } from './types';
import { StorageError } from './errors';

export interface PreparedMultiKeyEntry {
  key: string;
  remove: boolean;
  serialized?: string;
}

/**
 * 统一的 updateMany 返回值校验与单次预序列化入口（供全部存储实现共享）：
 * 1. 拒绝异步 modifier（防止 Promise 被当普通对象静默丢写或产生 unhandledRejection）
 * 2. 拒绝数组与非普通对象
 * 3. 强校验所有待写 key 必须包含在声明的 keys 中（防止绕过锁或事务快照）
 * 4. 单次 JSON.stringify 预序列化，确保全部合法后才进入写入阶段
 */
export function prepareMultiKeyUpdates(
  declaredKeys: readonly string[],
  rawUpdates: unknown
): PreparedMultiKeyEntry[] {
  if (rawUpdates && typeof (rawUpdates as { then?: unknown }).then === 'function') {
    void Promise.resolve(rawUpdates).catch(() => {});
    throw new StorageError('updateMany modifiers must be synchronous', 'write');
  }
  if (rawUpdates === null || rawUpdates === undefined) {
    return [];
  }
  if (typeof rawUpdates !== 'object' || Array.isArray(rawUpdates)) {
    throw new StorageError('updateMany modifier must return a plain key-value object', 'write');
  }

  const allowedKeys = new Set(declaredKeys);
  const prepared: PreparedMultiKeyEntry[] = [];

  for (const [key, value] of Object.entries(rawUpdates as Record<string, StorageMultiKeyValue>)) {
    if (value === undefined) continue;
    if (!allowedKeys.has(key)) {
      throw new StorageError(
        `updateMany modifier returned undeclared key "${key}" (declare it in keys first)`,
        'write'
      );
    }
    if (value === STORAGE_REMOVE) {
      prepared.push({ key, remove: true });
      continue;
    }
    let serialized: string | undefined;
    try {
      serialized = JSON.stringify(value);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new StorageError(`Value for key "${key}" is not JSON serializable: ${detail}`, 'write');
    }
    if (serialized === undefined) {
      throw new StorageError(`Value for key "${key}" is not JSON serializable`, 'write');
    }
    prepared.push({ key, remove: false, serialized });
  }

  return prepared;
}
