import * as fs from 'fs/promises';
import * as path from 'path';
import { IStorageProvider, STORAGE_REMOVE, type StorageMultiKeyValue } from './types';
import { StorageError } from './errors';

/**
 * 基于文件的存储提供器 - 增强版
 * 专为Electron桌面环境设计，使用JSON文件持久化存储数据
 *
 * 特性：
 * - 延迟写入优化性能，减少I/O操作
 * - 内存缓存提供快速读取
 * - 原子写入确保数据完整性
 * - 数据备份和智能恢复机制
 * - 原子性updateData操作
 * - 严格的初始化控制
 */
export class FileStorageProvider implements IStorageProvider {
  private filePath: string;
  private backupPath: string;
  private data: Map<string, string> = new Map();
  private writeTimeout: NodeJS.Timeout | null = null;
  private revision = 0;
  private savedRevision = 0;
  private writeLock: Promise<void> = Promise.resolve();
  private updateLock: Promise<void> = Promise.resolve();
  private initialized: boolean = false;
  private initializationPromise: Promise<void> | null = null;

  // 配置常量
  private readonly WRITE_DELAY = 500; // 500ms延迟写入
  private readonly TEMP_FILE_SUFFIX = '.tmp';
  private readonly BACKUP_FILE_SUFFIX = '.backup';
  private readonly MAX_FLUSH_TIME = 3000; // 最大flush时间：3秒
  
  constructor(userDataPath: string) {
    if (!userDataPath) {
      throw new StorageError('FileStorageProvider requires userDataPath parameter', 'read');
    }

    this.filePath = path.join(userDataPath, 'prompt-optimizer-data.json');
    this.backupPath = path.join(userDataPath, 'prompt-optimizer-data.json' + this.BACKUP_FILE_SUFFIX);
  }
  
  /**
   * 确保存储已初始化 - 增强版
   * 使用单例模式确保初始化只执行一次
   */
  private async ensureInitialized(): Promise<void> {
    if (this.initialized) {
      return;
    }

    if (this.initializationPromise) {
      await this.initializationPromise;
      return;
    }

    this.initializationPromise = this.initialize();
    await this.initializationPromise;
  }

  /**
   * 初始化存储，加载现有数据 - 增强版
   * 包含智能恢复机制
   */
  private async initialize(): Promise<void> {
    try {
      console.log('[FileStorage] Initializing storage...');
      await this.loadFromFileWithRecovery();
      this.initialized = true;
      console.log('[FileStorage] Storage initialized successfully');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error('[FileStorage] Failed to initialize:', errorMessage);
      throw new StorageError(`Failed to initialize file storage: ${errorMessage}`, 'read');
    }
  }
  
  /**
   * 从文件加载数据到内存 - 增强版，包含智能恢复机制
   */
  private async loadFromFileWithRecovery(): Promise<void> {
    // 尝试从主文件加载
    const mainFileResult = await this.tryLoadFromFile(this.filePath, 'main');
    if (mainFileResult.success) {
      this.data = mainFileResult.data!;
      // 成功加载主文件后，创建备份
      await this.createBackup();
      return;
    }

    console.warn('[FileStorage] Main file failed, trying backup...');

    // 尝试从备份文件加载
    const backupFileResult = await this.tryLoadFromFile(this.backupPath, 'backup');
    if (backupFileResult.success) {
      this.data = backupFileResult.data!;
      console.log('[FileStorage] Successfully recovered from backup');

      // 从备份恢复后，重新创建主文件（跳过备份创建以保护现有备份）
      await this.saveToFileWithoutBackup();

      // 主文件恢复成功后，重新创建备份以确保备份是最新的
      try {
        await this.createBackup();
        console.log('[FileStorage] Backup refreshed after recovery');
      } catch (error) {
        console.warn('[FileStorage] Failed to refresh backup after recovery:', error);
        // 备份失败不应该影响恢复流程
      }

      return;
    }

    console.warn('[FileStorage] Both main and backup files failed, checking if files exist...');

    // 检查是否是首次运行（文件不存在）
    const mainExists = await this.fileExists(this.filePath);
    const backupExists = await this.fileExists(this.backupPath);

    if (!mainExists && !backupExists) {
      // 首次运行，创建空存储
      console.log('[FileStorage] First run detected, creating new storage');
      this.data = new Map();
      await this.saveToFile();
      return;
    }

    // 文件存在但都损坏了，这是严重问题
    console.error('[FileStorage] CRITICAL: Both storage files exist but are corrupted!');
    console.error('[FileStorage] Main file error:', mainFileResult.error);
    console.error('[FileStorage] Backup file error:', backupFileResult.error);

    // 在这种情况下，我们不能简单地重置数据，而是抛出错误让上层处理
    throw new StorageError(
      `Storage corruption detected. Main: ${mainFileResult.error}, Backup: ${backupFileResult.error}`,
      'read'
    );
  }

  /**
   * 尝试从指定文件加载数据
   */
  private async tryLoadFromFile(filePath: string, fileType: string): Promise<{
    success: boolean;
    data?: Map<string, string>;
    error?: string;
  }> {
    try {
      // 检查文件是否存在
      await fs.access(filePath);

      // 读取文件内容
      const content = await fs.readFile(filePath, 'utf8');

      // 验证JSON格式
      if (!this.validateJSON(content)) {
        return {
          success: false,
          error: `Invalid JSON format in ${fileType} file`
        };
      }

      // 解析数据
      const parsed = JSON.parse(content);
      const data = new Map<string, string>();

      // 确保所有值都是字符串类型
      for (const [key, value] of Object.entries(parsed || {})) {
        data.set(key, typeof value === 'string' ? value : JSON.stringify(value));
      }

      console.log(`[FileStorage] Successfully loaded ${data.size} items from ${fileType} file`);

      return {
        success: true,
        data
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: `Failed to load ${fileType} file: ${errorMessage}`
      };
    }
  }

  /**
   * 检查文件是否存在
   */
  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 创建备份文件
   */
  private async createBackup(): Promise<void> {
    try {
      if (await this.fileExists(this.filePath)) {
        await fs.copyFile(this.filePath, this.backupPath);
        console.log('[FileStorage] Backup created successfully');
      }
    } catch (error) {
      console.warn('[FileStorage] Failed to create backup:', error);
      // 备份失败不应该影响主要功能
    }
  }
  
  /**
   * 将内存数据保存到文件 - 增强版
   * 包含备份创建和数据验证
   */
  private async saveToFile(): Promise<void> {
    const data = Object.fromEntries(this.data);
    const jsonString = JSON.stringify(data, null, 2);

    // 验证数据完整性
    if (!this.validateJSON(jsonString)) {
      throw new StorageError('Generated JSON is invalid', 'write');
    }

    // 如果主文件存在，先创建备份
    if (await this.fileExists(this.filePath)) {
      await this.createBackup();
    }

    // 原子写入主文件
    await this.atomicWrite(jsonString);

    console.log(`[FileStorage] Saved ${this.data.size} items to storage`);
  }

  /**
   * 将内存数据保存到文件 - 不创建备份版本
   * 用于从备份恢复时，避免覆盖完好的备份文件
   */
  private async saveToFileWithoutBackup(): Promise<void> {
    const data = Object.fromEntries(this.data);
    const jsonString = JSON.stringify(data, null, 2);

    // 验证数据完整性
    if (!this.validateJSON(jsonString)) {
      throw new StorageError('Generated JSON is invalid', 'write');
    }

    console.log('[FileStorage] Saving to main file without creating backup (recovery mode)');

    // 直接原子写入主文件，不创建备份
    await this.atomicWrite(jsonString);

    console.log(`[FileStorage] Recovered and saved ${this.data.size} items to storage`);
  }
  
  /**
   * 原子写入文件
   */
  private async atomicWrite(data: string): Promise<void> {
    const tempPath = this.filePath + this.TEMP_FILE_SUFFIX;
    
    try {
      // 确保目录存在
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      
      // 1. 写入临时文件
      await fs.writeFile(tempPath, data, 'utf8');
      
      // 2. 验证文件格式
      if (!this.validateJSON(data)) {
        throw new StorageError('Invalid JSON format', 'write');
      }
      
      // 3. 原子性重命名
      await fs.rename(tempPath, this.filePath);
      
    } catch (error) {
      // 清理临时文件
      try {
        await fs.unlink(tempPath);
      } catch {}
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      throw new StorageError(`Atomic write failed: ${errorMessage}`, 'write');
    }
  }
  
  /**
   * 验证JSON格式
   */
  private validateJSON(data: string): boolean {
    try {
      JSON.parse(data);
      return true;
    } catch {
      return false;
    }
  }
  
  /**
   * 调度延迟写入
   */
  private scheduleWrite(): void {
    this.revision++;
    if (this.writeTimeout) clearTimeout(this.writeTimeout);
    this.writeTimeout = setTimeout(() => {
      this.writeTimeout = null;
      void this.flush().catch(error => {
        console.error('[FileStorage] Scheduled write failed:', error);
      });
    }, this.WRITE_DELAY);
  }

  async flush(): Promise<void> {
    if (this.writeTimeout) {
      clearTimeout(this.writeTimeout);
      this.writeTimeout = null;
    }

    const requestedRevision = this.revision;
    if (this.savedRevision === requestedRevision) return;

    let timeout: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        this.acquireWriteLock(async () => {
          if (this.savedRevision >= requestedRevision) return;
          // saveToFile serializes synchronously before its first await. A later
          // mutation stays dirty even when this write completes successfully.
          const writingRevision = this.revision;
          await this.saveToFile();
          this.savedRevision = writingRevision;
        }),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new StorageError('Flush timeout', 'write')), this.MAX_FLUSH_TIME);
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * 获取写入锁，确保写入操作串行执行
   */
  private async acquireWriteLock<T>(operation: () => Promise<T>): Promise<T> {
    const currentLock = this.writeLock;
    let resolveLock: () => void;
    
    this.writeLock = new Promise<void>((resolve) => {
      resolveLock = resolve;
    });
    
    try {
      await currentLock;
      const result = await operation();
      return result;
    } finally {
      resolveLock!();
    }
  }
  
  // IStorageProvider接口实现
  
  async getItem(key: string): Promise<string | null> {
    await this.ensureInitialized();
    return this.data.get(key) || null;
  }
  
  async getEntriesByPrefix(prefix: string): Promise<Array<[string, string]>> {
    await this.ensureInitialized();
    return Array.from(this.data).filter(([key]) => key.startsWith(prefix));
  }

  async setItem(key: string, value: string): Promise<void> {
    await this.ensureInitialized();
    if (this.data.get(key) === value && this.revision === this.savedRevision) return;
    this.data.set(key, value);
    this.scheduleWrite(); // 延迟写入
  }
  
  async removeItem(key: string): Promise<void> {
    await this.ensureInitialized();
    this.data.delete(key);
    this.scheduleWrite(); // 延迟写入
  }
  
  async clearAll(): Promise<void> {
    await this.ensureInitialized();
    this.data.clear();
    this.revision++;
    await this.flush();
  }
  
  /**
   * 原子性数据更新 - 增强版
   * 确保读-修改-写操作的原子性，防止并发问题
   */
  async updateData<T>(key: string, modifier: (currentValue: T | null) => T): Promise<void> {
    await this.ensureInitialized();

    // 使用更新锁确保原子性
    const currentLock = this.updateLock;
    let resolveLock: () => void;

    this.updateLock = new Promise<void>((resolve) => {
      resolveLock = resolve;
    });

    try {
      await currentLock;

      // 在锁保护下执行原子操作
      await this.performAtomicUpdate(key, modifier);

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
      throw new StorageError(`Data update failed: ${key}`, 'write');
    } finally {
      resolveLock!();
    }
  }

  /**
   * 多 key 原子更新：在文件更新锁内一次读快照、全量校验后合并写入内存并调度单次落盘。
   */
  async updateMany(
    keys: readonly string[],
    modifier: (currentValues: Record<string, unknown>) => Record<string, StorageMultiKeyValue>
  ): Promise<void> {
    await this.ensureInitialized();

    const currentLock = this.updateLock;
    let resolveLock: () => void;
    this.updateLock = new Promise<void>((resolve) => {
      resolveLock = resolve;
    });

    try {
      await currentLock;

      if (this.revision !== this.savedRevision) {
        await this.flush();
      }

      const uniqueKeys = Array.from(new Set(keys));
      const currentValues: Record<string, unknown> = {};
      for (const key of uniqueKeys) {
        const raw = this.data.get(key);
        if (!raw) {
          currentValues[key] = null;
        } else {
          try {
            currentValues[key] = JSON.parse(raw);
          } catch {
            currentValues[key] = null;
          }
        }
      }

      const updates = modifier(currentValues);
      if (!updates || typeof updates !== 'object') return;

      // 先完成全部序列化与合法性校验，确保任一异常都不会修改内存缓存
      const prepared: Array<{ key: string; remove: boolean; serialized?: string }> = [];
      for (const [key, value] of Object.entries(updates)) {
        if (value === undefined) continue;
        if (value === STORAGE_REMOVE) {
          prepared.push({ key, remove: true });
          continue;
        }
        this.validateValue(value);
        const serialized = JSON.stringify(value);
        if (serialized === undefined) {
          throw new StorageError(`Value for key "${key}" is not serializable`, 'write');
        }
        prepared.push({ key, remove: false, serialized });
      }

      if (prepared.length === 0) return;
      for (const entry of prepared) {
        if (entry.remove) this.data.delete(entry.key);
        else this.data.set(entry.key, entry.serialized!);
      }
      this.scheduleWrite();
    } catch (error) {
      if (error instanceof Error &&
          (error.name.includes('Error') ||
           error.constructor.name !== 'Error' ||
           error.message.includes('Model') ||
           error.message.includes('not found') ||
           error.message.includes('not exist'))) {
        throw error;
      }
      throw new StorageError(`Multi-key data update failed: ${keys.join(', ')}`, 'write');
    } finally {
      resolveLock!();
    }
  }

  /**
   * 执行原子更新操作
   */
  private async performAtomicUpdate<T>(key: string, modifier: (currentValue: T | null) => T): Promise<void> {
    // 重新从存储读取最新数据，确保数据一致性
    const latestData = await this.getLatestData<T>(key);

    // 应用修改
    const newValue = modifier(latestData);

    // 验证新值
    this.validateValue(newValue);

    // 写入新值
    this.data.set(key, JSON.stringify(newValue));
    this.scheduleWrite(); // 延迟写入

    console.log(`[FileStorage] Atomic update completed for key: ${key}`);
  }

  /**
   * 获取最新数据，确保数据一致性
   */
  private async getLatestData<T>(key: string): Promise<T | null> {
    // 如果有待写入的数据，先刷新到文件
    if (this.revision !== this.savedRevision) {
      console.log('[FileStorage] Flushing pending changes before read...');
      await this.flush();
    }

    // 从内存缓存读取
    const currentData = this.data.get(key);
    if (!currentData) {
      return null;
    }

    try {
      return JSON.parse(currentData) as T;
    } catch (error) {
      console.error(`[FileStorage] Failed to parse data for key ${key}:`, error);
      return null;
    }
  }

  /**
   * 验证值的有效性
   */
  private validateValue<T>(value: T): void {
    try {
      JSON.stringify(value);
    } catch (error) {
      throw new StorageError('Value is not serializable', 'write');
    }
  }
  
  async batchUpdate(operations: Array<{
    key: string;
    operation: 'set' | 'remove';
    value?: string;
  }>): Promise<void> {
    await this.ensureInitialized();
    
    try {
      for (const op of operations) {
        if (op.operation === 'set' && op.value !== undefined) {
          this.data.set(op.key, op.value);
        } else if (op.operation === 'remove') {
          this.data.delete(op.key);
        }
      }
      
      if (operations.length) this.revision++;
      await this.flush(); // 批量操作后立即写入
      
    } catch (error) {
      throw new StorageError('Batch update failed', 'write');
    }
  }
  
  getCapabilities() {
    return {
      supportsAtomic: true,
      supportsBatch: true,
      maxStorageSize: undefined // 文件存储无固定大小限制
    };
  }
}
