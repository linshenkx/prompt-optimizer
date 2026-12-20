import type { IStorageProvider } from '../storage/types';
import { commitMultiKeyWrites, type MultiKeyWrite } from '../storage/multi-key-commit';
import type {
  FavoritePrompt,
  FavoriteCategory,
  FavoriteStats,
  FavoriteTag,
  IFavoriteManager,
  FavoriteImportOptions
} from './types';
import {
  FavoriteError,
  FavoriteNotFoundError,
  FavoriteCategoryNotFoundError,
  FavoriteValidationError,
  FavoriteStorageError,
  FavoriteMigrationError,
  FavoriteImportExportError
} from './errors';
import { TypeMapper } from './type-mapper';
import { TagTypeConverter } from './type-converter';
import {
  assertFavoriteFitsItemBudget,
  assertFavoriteMetadataHasNoInlineImages,
  assertFavoritesPayloadWithinBudget,
} from './storage-guards';
import {
  deletePromptAssetVersion,
  isPromptAsset,
  refreshPromptAssetFromFavorite,
  switchPromptAssetCurrentVersion,
} from '../prompt-model/favorite';

/**
 * 收藏管理器实现
 */
export class FavoriteManager implements IFavoriteManager {
  private readonly STORAGE_KEYS = {
    FAVORITES: 'favorites',
    CATEGORIES: 'favorite_categories',
    TAGS: 'favorite_tags'
  } as const;

  private initPromise: Promise<void> | null = null;
  private initialized = false;

  constructor(private storageProvider: IStorageProvider) {
    // 立即开始异步初始化
    this.initPromise = this.initialize();
  }

  private shouldRefreshPromptAsset(updates: Partial<FavoritePrompt>): boolean {
    return [
      'title',
      'content',
      'description',
      'category',
      'tags',
      'functionMode',
      'optimizationMode',
      'imageSubMode',
      'metadata',
    ].some((key) => Object.prototype.hasOwnProperty.call(updates, key));
  }

  private attachPromptAssetMetadata(favorite: FavoritePrompt): FavoritePrompt {
    const metadata = favorite.metadata && typeof favorite.metadata === 'object'
      ? { ...favorite.metadata }
      : {};
    const promptAsset = refreshPromptAssetFromFavorite(favorite, {
      stripWorkspaceDraft: true,
    });

    return {
      ...favorite,
      metadata: {
        ...metadata,
        promptAsset,
      },
    };
  }

  /**
   * 统一的收藏单条变异入口：合并更新字段、同步刷新嵌入式 promptAsset 并执行单项体积预算校验。
   * 所有修改收藏属性的路径（updateFavorite / deleteCategory / renameTag / mergeTags / deleteTag）均经由此入口，
   * 避免绕过不变量维护导致顶层字段与 metadata.promptAsset 分裂。
   */
  private applyFavoriteMutation(
    currentFavorite: FavoritePrompt,
    updates: Partial<FavoritePrompt>,
    now: number = Date.now(),
  ): FavoritePrompt {
    const normalizedUpdates = this.mergeInternalPromptAssetMetadata(currentFavorite, updates);
    const nextFavoriteBase: FavoritePrompt = {
      ...currentFavorite,
      ...normalizedUpdates,
      updatedAt: now,
    };
    const nextFavorite = this.shouldRefreshPromptAsset(normalizedUpdates)
      ? this.attachPromptAssetMetadata(nextFavoriteBase)
      : nextFavoriteBase;
    assertFavoriteFitsItemBudget(nextFavorite);
    return nextFavorite;
  }

  private mergeInternalPromptAssetMetadata(
    current: FavoritePrompt,
    updates: Partial<FavoritePrompt>,
  ): Partial<FavoritePrompt> {
    if (!Object.prototype.hasOwnProperty.call(updates, 'metadata')) {
      return updates;
    }

    const nextMetadata = updates.metadata;
    if (!nextMetadata || typeof nextMetadata !== 'object' || Array.isArray(nextMetadata)) {
      return updates;
    }

    const currentMetadata = current.metadata && typeof current.metadata === 'object'
      ? current.metadata
      : undefined;
    const currentPromptAsset = currentMetadata?.promptAsset;
    if (
      currentPromptAsset === undefined ||
      Object.prototype.hasOwnProperty.call(nextMetadata, 'promptAsset')
    ) {
      return updates;
    }

    return {
      ...updates,
      metadata: {
        ...nextMetadata,
        promptAsset: currentPromptAsset,
      },
    };
  }

  /**
   * 显式初始化方法
   * 确保数据迁移完成
   */
  private async initialize(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    try {
      await this.migrateLegacyData();
    } catch (error) {
      console.error('[FavoriteManager] Initialization failed:', error);
    } finally {
      // 即使初始化失败,也标记为已初始化,避免阻塞后续操作
      this.initialized = true;
    }
  }

  /**
   * 确保初始化完成
   * 所有公共方法都应该先调用这个方法
   */
  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    await this.initPromise;
  }

  /**
   * 迁移旧数据
   * 为不包含 functionMode 的旧收藏添加默认值
   */
  private async migrateLegacyData(): Promise<void> {
    try {
      const existingRaw = await this.storageProvider.getItem(this.STORAGE_KEYS.FAVORITES);
      if (!existingRaw) {
        return;
      }

      const parsed = JSON.parse(existingRaw);
      if (!Array.isArray(parsed) || !parsed.some((favorite: any) => favorite && !favorite.functionMode)) {
        return;
      }

      let migrated = false;

      await this.storageProvider.updateData(this.STORAGE_KEYS.FAVORITES, (favorites: any[] | null) => {
        // 如果没有数据，返回空数组
        if (!favorites || favorites.length === 0) return favorites || [];

        const migratedFavorites = favorites.map((favorite: any) => {
          // 检查是否为旧数据 (没有 functionMode 字段)
          if (!favorite.functionMode) {
            migrated = true;

            // 移除已废弃的 isPublic 字段
            const { isPublic, originalContent, ...rest } = favorite;

            // 添加新的必需字段
            return {
              ...rest,
              functionMode: 'basic',  // 默认为基础模式
              optimizationMode: 'system',  // 默认为系统优化模式
              metadata: {
                ...(favorite.metadata || {}),
                // 如果存在 originalContent,迁移到 metadata 中
                ...(originalContent ? { originalContent } : {})
              }
            };
          }

          return favorite;
        });

        return migratedFavorites;
      });

      if (migrated) {
        console.info('[FavoriteManager] Legacy data migration completed; favorite entries updated');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const migrationError = new FavoriteMigrationError(
        `Legacy data migration failed: ${errorMessage}`,
        error instanceof Error ? error : undefined
      );
      console.warn('[FavoriteManager]', migrationError);
      // 迁移失败不应该阻止服务初始化，仅记录警告
    }
  }

  /**
   * 确保默认分类存在(仅首次)
   * 由 UI 层调用,传入国际化后的分类配置
   *
   * @param defaultCategories 默认分类配置数组
   */
  async ensureDefaultCategories(
    defaultCategories: Array<{
      name: string;
      description?: string;
      color: string;
    }>
  ): Promise<void> {
    await this.ensureInitialized();

    try {
      // ✅ 检查是否已初始化过默认分类
      const hasInitialized = await this.storageProvider.getItem('favorite_categories_initialized');
      if (hasInitialized === 'true') {
        return; // 已经初始化过,即使用户删光了也不再自动创建
      }

      // 已有分类（如恢复备份或旧版本升级）时只读快返，避免每次启动空跑写事务
      const existingRaw = await this.storageProvider.getItem(this.STORAGE_KEYS.CATEGORIES);
      if (existingRaw) {
        try {
          const parsedCategories = JSON.parse(existingRaw);
          if (Array.isArray(parsedCategories) && parsedCategories.length > 0) {
            return;
          }
        } catch {
          // 损坏数据交由后续 updateData 路径处理
        }
      }

      // ✅ 单次原子检查并写入全部默认分类，避免循环写入产生不完整或重复分类
      let created = false;
      const now = Date.now();
      await this.storageProvider.updateData(this.STORAGE_KEYS.CATEGORIES, (categories: FavoriteCategory[] | null) => {
        created = false;
        const existingCategories = categories || [];
        if (existingCategories.length > 0) {
          return existingCategories;
        }

        const usedNames = new Set<string>();
        const initialCategories: FavoriteCategory[] = [];
        for (let i = 0; i < defaultCategories.length; i++) {
          const category = defaultCategories[i];
          if (!category.name?.trim()) {
            throw new FavoriteValidationError('Category name cannot be empty');
          }
          if (usedNames.has(category.name)) {
            throw new FavoriteValidationError(`Category already exists: ${category.name}`);
          }
          usedNames.add(category.name);
          initialCategories.push({
            id: `cat_${now}_${i}_${Math.random().toString(36).slice(2, 11)}`,
            name: category.name,
            description: category.description,
            color: category.color,
            createdAt: now,
            sortOrder: i,
          });
        }

        created = true;
        return initialCategories;
      });

      if (created) {
        // ✅ 标记已初始化
        await this.storageProvider.setItem('favorite_categories_initialized', 'true');
      }
    } catch (error) {
      console.warn('[FavoriteManager] Failed to ensure default categories:', error);
    }
  }

  async addFavorite(favorite: Omit<FavoritePrompt, 'id' | 'createdAt' | 'updatedAt' | 'useCount'>): Promise<string> {
    await this.ensureInitialized();

    // 验证输入
    if (!favorite.content?.trim()) {
      throw new FavoriteValidationError('Prompt content cannot be empty');
    }

    // 验证 functionMode 必填
    if (!favorite.functionMode) {
      throw new FavoriteValidationError('Function mode (functionMode) cannot be empty');
    }

    // 验证功能模式分类的完整性
    if (favorite.functionMode === 'basic' || favorite.functionMode === 'context') {
      if (!favorite.optimizationMode) {
        throw new FavoriteValidationError(`${favorite.functionMode} mode must specify optimizationMode`);
      }
    }

    if (favorite.functionMode === 'image') {
      if (!favorite.imageSubMode) {
        throw new FavoriteValidationError('Image mode must specify imageSubMode');
      }
    }

    assertFavoriteMetadataHasNoInlineImages(favorite.metadata);

    const favoriteData = {
      title: favorite.title?.trim() || favorite.content.slice(0, 50) + (favorite.content.length > 50 ? '...' : ''),
      content: favorite.content,
      description: favorite.description,
      category: favorite.category,
      tags: favorite.tags || [],
      functionMode: favorite.functionMode,
      optimizationMode: favorite.optimizationMode,
      imageSubMode: favorite.imageSubMode,
      metadata: favorite.metadata
    };

    const now = Date.now();
    const id = `fav_${now}_${Math.random().toString(36).substr(2, 9)}`;

    const newFavorite = this.attachPromptAssetMetadata({
      ...favoriteData,
      id,
      createdAt: now,
      updatedAt: now,
      useCount: 0
    });
    assertFavoriteFitsItemBudget(newFavorite);

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.FAVORITES, (favorites: FavoritePrompt[] | null) => {
        const favoritesList = favorites || [];
        // 🔧 移除重复内容检查 - 允许收藏相同内容但属性不同的提示词
        // 用户可能需要��同一内容设置不同的标题、分类、标签等
        const nextFavoritesList = [...favoritesList, newFavorite];
        assertFavoritesPayloadWithinBudget(nextFavoritesList, {
          warnOnSoftLimit: true,
        });
        return nextFavoritesList;
      });

      return id;
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to add favorite: ${errorMessage}`);
    }
  }

  async getFavorites(options: {
    categoryId?: string;
    tags?: string[];
    keyword?: string;
    sortBy?: 'createdAt' | 'updatedAt' | 'useCount' | 'title';
    sortOrder?: 'asc' | 'desc';
    limit?: number;
    offset?: number;
  } = {}): Promise<FavoritePrompt[]> {
    await this.ensureInitialized();

    try {
      const favorites = await this.storageProvider.getItem(this.STORAGE_KEYS.FAVORITES);
      let favoritesList: FavoritePrompt[] = favorites ? JSON.parse(favorites) : [];

      // 过滤
      if (options.categoryId) {
        favoritesList = favoritesList.filter(f => f.category === options.categoryId);
      }

      if (options.tags && options.tags.length > 0) {
        favoritesList = favoritesList.filter(f =>
          options.tags!.some(tag => f.tags.includes(tag))
        );
      }

      if (options.keyword) {
        const keyword = options.keyword.toLowerCase();
        favoritesList = favoritesList.filter(f =>
          f.title.toLowerCase().includes(keyword) ||
          f.content.toLowerCase().includes(keyword) ||
          f.description?.toLowerCase().includes(keyword)
        );
      }

      // 排序
      const sortBy = options.sortBy || 'updatedAt';
      const sortOrder = options.sortOrder || 'desc';

      favoritesList.sort((a, b) => {
        const aValue = sortBy === 'title' ? a.title.toLowerCase() : a[sortBy];
        const bValue = sortBy === 'title' ? b.title.toLowerCase() : b[sortBy];
        const primary = aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
        if (primary !== 0) {
          return sortOrder === 'asc' ? primary : -primary;
        }
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      });

      // 分页
      if (options.offset) {
        favoritesList = favoritesList.slice(options.offset);
      }

      if (options.limit) {
        favoritesList = favoritesList.slice(0, options.limit);
      }

      return favoritesList;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to get favorites: ${errorMessage}`);
    }
  }

  async getFavorite(id: string): Promise<FavoritePrompt> {
    try {
      const favorites = await this.getFavorites();
      const favorite = favorites.find(f => f.id === id);

      if (!favorite) {
        throw new FavoriteNotFoundError(id);
      }

      return favorite;
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to get favorite details: ${errorMessage}`);
    }
  }

  async updateFavorite(id: string, updates: Partial<FavoritePrompt>): Promise<void> {
    await this.ensureInitialized();

    try {
      if (Object.prototype.hasOwnProperty.call(updates, 'metadata')) {
        assertFavoriteMetadataHasNoInlineImages(updates.metadata);
      }

      await this.storageProvider.updateData(this.STORAGE_KEYS.FAVORITES, (favorites: FavoritePrompt[] | null) => {
        const favoritesList = favorites || [];
        const index = favoritesList.findIndex(f => f.id === id);
        if (index === -1) {
          throw new FavoriteNotFoundError(id);
        }

        const currentFavorite = favoritesList[index];
        favoritesList[index] = this.applyFavoriteMutation(currentFavorite, updates);
        assertFavoritesPayloadWithinBudget(favoritesList, {
          warnOnSoftLimit: true,
        });

        return favoritesList;
      });
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to update favorite: ${errorMessage}`);
    }
  }

  async setFavoritePromptAssetCurrentVersion(id: string, versionId: string): Promise<void> {
    await this.ensureInitialized();

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.FAVORITES, (favorites: FavoritePrompt[] | null) => {
        const favoritesList = favorites || [];
        const index = favoritesList.findIndex(f => f.id === id);
        if (index === -1) {
          throw new FavoriteNotFoundError(id);
        }

        const currentFavorite = favoritesList[index];
        const metadata = currentFavorite.metadata && typeof currentFavorite.metadata === 'object'
          ? { ...currentFavorite.metadata }
          : {};
        const promptAsset = isPromptAsset(metadata.promptAsset) ? metadata.promptAsset : null;
        if (!promptAsset) {
          throw new FavoriteValidationError('Prompt asset is not available for this favorite');
        }

        const now = Date.now();
        const switched = switchPromptAssetCurrentVersion(promptAsset, versionId, now);
        if (!switched) {
          throw new FavoriteValidationError(`Prompt asset version not found: ${versionId}`);
        }

        const nextFavorite: FavoritePrompt = {
          ...currentFavorite,
          content: switched.content,
          updatedAt: now,
          metadata: {
            ...metadata,
            promptAsset: switched.promptAsset,
          },
        };
        assertFavoriteFitsItemBudget(nextFavorite);

        favoritesList[index] = nextFavorite;
        assertFavoritesPayloadWithinBudget(favoritesList, {
          warnOnSoftLimit: true,
        });

        return favoritesList;
      });
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to set favorite prompt asset current version: ${errorMessage}`);
    }
  }

  async deleteFavoritePromptAssetVersion(id: string, versionId: string): Promise<void> {
    await this.ensureInitialized();

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.FAVORITES, (favorites: FavoritePrompt[] | null) => {
        const favoritesList = favorites || [];
        const index = favoritesList.findIndex(f => f.id === id);
        if (index === -1) {
          throw new FavoriteNotFoundError(id);
        }

        const currentFavorite = favoritesList[index];
        const metadata = currentFavorite.metadata && typeof currentFavorite.metadata === 'object'
          ? { ...currentFavorite.metadata }
          : {};
        const promptAsset = isPromptAsset(metadata.promptAsset) ? metadata.promptAsset : null;
        if (!promptAsset) {
          throw new FavoriteValidationError('Prompt asset is not available for this favorite');
        }
        if (promptAsset.versions.length <= 1) {
          throw new FavoriteValidationError('Cannot delete the last prompt asset version');
        }
        if (promptAsset.currentVersionId === versionId) {
          throw new FavoriteValidationError('Cannot delete the current prompt asset version');
        }

        const now = Date.now();
        const nextPromptAsset = deletePromptAssetVersion(promptAsset, versionId, now);
        if (!nextPromptAsset) {
          throw new FavoriteValidationError(`Prompt asset version not found: ${versionId}`);
        }

        const nextFavorite: FavoritePrompt = {
          ...currentFavorite,
          updatedAt: now,
          metadata: {
            ...metadata,
            promptAsset: nextPromptAsset,
          },
        };
        assertFavoriteFitsItemBudget(nextFavorite);

        favoritesList[index] = nextFavorite;
        assertFavoritesPayloadWithinBudget(favoritesList, {
          warnOnSoftLimit: true,
        });

        return favoritesList;
      });
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to delete favorite prompt asset version: ${errorMessage}`);
    }
  }

  async deleteFavorite(id: string): Promise<void> {
    await this.ensureInitialized();

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.FAVORITES, (favorites: FavoritePrompt[] | null) => {
        const favoritesList = favorites || [];
        const index = favoritesList.findIndex(f => f.id === id);
        if (index === -1) {
          throw new FavoriteNotFoundError(id);
        }

        return favoritesList.filter(f => f.id !== id);
      });
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to delete favorite: ${errorMessage}`);
    }
  }

  async deleteFavorites(ids: string[]): Promise<void> {
    await this.ensureInitialized();

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.FAVORITES, (favorites: FavoritePrompt[] | null) => {
        const favoritesList = favorites || [];
        const deletedCount = favoritesList.filter(f => ids.includes(f.id)).length;
        if (deletedCount === 0) {
          throw new FavoriteNotFoundError('Favorite to delete not found');
        }

        return favoritesList.filter(f => !ids.includes(f.id));
      });
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to batch delete favorites: ${errorMessage}`);
    }
  }

  async incrementUseCount(id: string): Promise<void> {
    try {
      await this.ensureInitialized();
      await this.storageProvider.updateData(this.STORAGE_KEYS.FAVORITES, (favorites: FavoritePrompt[] | null) => {
        const favoritesList = favorites || [];
        const index = favoritesList.findIndex(f => f.id === id);
        if (index === -1) {
          throw new FavoriteNotFoundError(id);
        }

        const currentFavorite = favoritesList[index];
        favoritesList[index] = {
          ...currentFavorite,
          useCount: (currentFavorite.useCount ?? 0) + 1,
          updatedAt: Date.now()
        };
        return favoritesList;
      });
    } catch (error) {
      // 静默处理使用次数增加失败，不影响主要功能
      console.warn('Failed to increment use count:', error);
    }
  }

  async getCategories(): Promise<FavoriteCategory[]> {
    await this.ensureInitialized();

    try {
      const categories = await this.storageProvider.getItem(this.STORAGE_KEYS.CATEGORIES);
      return categories ? JSON.parse(categories) : [];
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to get categories: ${errorMessage}`);
    }
  }

  async addCategory(category: Omit<FavoriteCategory, 'id' | 'createdAt'>): Promise<string> {
    await this.ensureInitialized();

    if (!category.name?.trim()) {
      throw new FavoriteValidationError('Category name cannot be empty');
    }

    const now = Date.now();
    const id = `cat_${now}_${Math.random().toString(36).substr(2, 9)}`;

    const newCategory: FavoriteCategory = {
      ...category,
      id,
      createdAt: now,
      sortOrder: category.sortOrder || 0
    };

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.CATEGORIES, (categories: FavoriteCategory[] | null) => {
        const categoriesList = categories || [];
        // 检查是否已存在同名分类
        const existing = categoriesList.find(c => c.name === category.name);
        if (existing) {
          throw new FavoriteValidationError(`Category already exists: ${category.name}`);
        }
        return [...categoriesList, newCategory];
      });

      return id;
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to add category: ${errorMessage}`);
    }
  }

  async updateCategory(id: string, updates: Partial<FavoriteCategory>): Promise<void> {
    await this.ensureInitialized();

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.CATEGORIES, (categories: FavoriteCategory[] | null) => {
        const categoriesList = categories || [];
        const index = categoriesList.findIndex(c => c.id === id);
        if (index === -1) {
          throw new FavoriteCategoryNotFoundError(id);
        }

        categoriesList[index] = {
          ...categoriesList[index],
          ...updates
        };

        return categoriesList;
      });
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to update category: ${errorMessage}`);
    }
  }

  private async readStoredList<T>(key: string): Promise<T[]> {
    const raw = await this.storageProvider.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  }

  private async commitFavoriteKeyWrites(writes: MultiKeyWrite[], context: string): Promise<void> {
    await commitMultiKeyWrites(this.storageProvider, writes, {
      onConflict: (key) => new FavoriteValidationError(`Favorite data changed during ${context}: ${key}`),
      onRollbackIncomplete: (failedKeys, cause) =>
        new FavoriteStorageError(
          `Favorite ${context} failed; rollback incomplete for ${failedKeys.join(', ')}`,
          cause instanceof Error ? cause : undefined
        ),
    });
  }

  /**
   * 删除分类
   * 会自动清空该分类下所有收藏的分类字段
   *
   * @param id 分类ID
   * @returns 受影响的收藏数量
   */
  async deleteCategory(id: string): Promise<number> {
    await this.ensureInitialized();

    try {
      const previousCategories = await this.readStoredList<FavoriteCategory>(this.STORAGE_KEYS.CATEGORIES);
      if (!previousCategories.some(c => c.id === id)) {
        throw new FavoriteCategoryNotFoundError(id);
      }

      const previousFavorites = await this.readStoredList<FavoritePrompt>(this.STORAGE_KEYS.FAVORITES);
      const now = Date.now();
      let affectedCount = 0;
      const nextFavorites = previousFavorites.map(favorite => {
        if (favorite.category !== id) return favorite;
        affectedCount++;
        return this.applyFavoriteMutation(favorite, { category: undefined }, now);
      });
      if (affectedCount > 0) {
        assertFavoritesPayloadWithinBudget(nextFavorites, { warnOnSoftLimit: true });
      }
      const nextCategories = previousCategories.filter(c => c.id !== id);

      // 先清空收藏上的分类引用，再删除分类本身，避免异常且无法回滚时留下悬空外键。
      await this.commitFavoriteKeyWrites([
        { key: this.STORAGE_KEYS.FAVORITES, before: previousFavorites, after: nextFavorites },
        { key: this.STORAGE_KEYS.CATEGORIES, before: previousCategories, after: nextCategories },
      ], 'category deletion');

      return affectedCount;
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to delete category: ${errorMessage}`);
    }
  }

  async getStats(): Promise<FavoriteStats> {
    try {
      const favorites = await this.getFavorites();
      const categories = await this.getCategories();

      const categoryStats = categories.map(category => ({
        categoryId: category.id,
        categoryName: category.name,
        count: favorites.filter(f => f.category === category.id).length
      }));

      const tagCounts = new Map<string, number>();
      favorites.forEach(favorite => {
        favorite.tags.forEach(tag => {
          tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
        });
      });

      const tagStats = Array.from(tagCounts.entries())
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => (b.count - a.count) || TagTypeConverter.compareTagNames(a.tag, b.tag));

      return {
        totalFavorites: favorites.length,
        categoryStats,
        tagStats,
        lastUsedAt: Math.max(...favorites.map(f => f.updatedAt), 0)
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to get statistics: ${errorMessage}`);
    }
  }

  async searchFavorites(keyword: string, options?: {
    categoryId?: string;
    tags?: string[];
  }): Promise<FavoritePrompt[]> {
    return this.getFavorites({
      keyword,
      categoryId: options?.categoryId,
      tags: options?.tags,
      sortBy: 'updatedAt',
      sortOrder: 'desc'
    });
  }

  /**
   * 获取独立标签库中的所有标签名称
   * @private
   */
  private async getAllIndependentTags(): Promise<string[]> {
    try {
      const storedTags = await this.storageProvider.getItem(this.STORAGE_KEYS.TAGS);
      const independentTags: FavoriteTag[] = storedTags ? JSON.parse(storedTags) : [];
      return independentTags.map(t => t.tag);
    } catch (error) {
      console.warn('Failed to get standalone tags:', error);
      return [];
    }
  }

  async exportFavorites(ids?: string[]): Promise<string> {
    try {
      let favorites: FavoritePrompt[];

      if (ids) {
        favorites = await Promise.all(ids.map(id => this.getFavorite(id)));
      } else {
        favorites = await this.getFavorites();
      }

      const categories = await this.getCategories();
      const tags = await this.getAllIndependentTags();

      const exportData = {
        version: '1.0',
        exportDate: new Date().toISOString(),
        favorites,
        categories,
        tags  // 导出独立标签库（包含所有标签：使用中的 + 预创建的）
      };

      return JSON.stringify(exportData, null, 2);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteImportExportError(
        `Failed to export favorites: ${errorMessage}`,
        error instanceof Error ? error : undefined
      );
    }
  }

  /**
   * 计算标签使用统计
   * @private
   * @returns 包含标签名和使用次数的 Map
   */
  private async computeTagCounts(): Promise<Map<string, number>> {
    // 1. 获取独立标签
    const storedTags = await this.storageProvider.getItem(this.STORAGE_KEYS.TAGS);
    const independentTags: FavoriteTag[] = storedTags ? JSON.parse(storedTags) : [];

    // 2. 统计收藏项中使用的标签
    const favorites = await this.getFavorites();
    const tagCounts = new Map<string, number>();

    favorites.forEach(favorite => {
      favorite.tags.forEach(tag => {
        tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      });
    });

    // 3. 合并独立标签和使用中的标签
    // 独立标签如果未被使用，count 为 0
    independentTags.forEach(({ tag }) => {
      if (!tagCounts.has(tag)) {
        tagCounts.set(tag, 0);
      }
    });

    return tagCounts;
  }

  async getAllTags(): Promise<Array<{ tag: string; count: number }>> {
    await this.ensureInitialized();

    try {
      const tagCounts = await this.computeTagCounts();

      // 返回排序后的结果（使用次数降序，相同次数按标签名升序）
      return Array.from(tagCounts.entries())
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => {
          if (b.count !== a.count) {
            return b.count - a.count; // 按使用次数降序
          }
          return TagTypeConverter.compareTagNames(a.tag, b.tag); // 相同次数按标签名升序
        });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to get tags: ${errorMessage}`);
    }
  }

  async addTag(tag: string): Promise<void> {
    await this.ensureInitialized();

    const trimmedTag = tag.trim();
    if (!trimmedTag) {
      throw new FavoriteValidationError('Tag name cannot be empty');
    }

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.TAGS, (tags: FavoriteTag[] | null) => {
        const tagsList = tags || [];

        // 检查是否已存在
        const existing = tagsList.find(t => t.tag === trimmedTag);
        if (existing) {
          // 标签已存在，保持幂等，不再抛错
          return tagsList;
        }

        const now = Date.now();
        const newTag: FavoriteTag = {
          tag: trimmedTag,
          createdAt: now
        };

        return [...tagsList, newTag];
      });
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(
        `Failed to add tag: ${errorMessage}`,
        error instanceof Error ? error : undefined
      );
    }
  }

  async renameTag(oldTag: string, newTag: string): Promise<number> {
    if (!oldTag || !newTag) {
      throw new FavoriteValidationError('Tag name cannot be empty');
    }

    if (oldTag === newTag) {
      return 0; // 无需操作
    }

    await this.ensureInitialized();

    try {
      const previousTags = await this.readStoredList<FavoriteTag>(this.STORAGE_KEYS.TAGS);
      const previousFavorites = await this.readStoredList<FavoritePrompt>(this.STORAGE_KEYS.FAVORITES);
      const now = Date.now();
      const oldTagExistedInIndependentLib = previousTags.some(t => t.tag === oldTag);

      let affectedCount = 0;
      const nextFavorites = previousFavorites.map(favorite => {
        const oldTagIndex = favorite.tags.indexOf(oldTag);
        if (oldTagIndex === -1) return favorite;
        const nextTags = [...favorite.tags];
        nextTags.splice(oldTagIndex, 1);
        if (!nextTags.includes(newTag)) {
          nextTags.push(newTag);
        }
        affectedCount++;
        return this.applyFavoriteMutation(favorite, { tags: nextTags }, now);
      });
      if (affectedCount > 0) {
        assertFavoritesPayloadWithinBudget(nextFavorites, { warnOnSoftLimit: true });
      }

      const nextTags = previousTags.filter(t => t.tag !== oldTag);
      if ((oldTagExistedInIndependentLib || affectedCount > 0) && !nextTags.some(t => t.tag === newTag)) {
        nextTags.push({
          tag: newTag,
          createdAt: now
        });
      }

      await this.commitFavoriteKeyWrites([
        { key: this.STORAGE_KEYS.TAGS, before: previousTags, after: nextTags },
        { key: this.STORAGE_KEYS.FAVORITES, before: previousFavorites, after: nextFavorites },
      ], 'tag rename');

      return affectedCount;
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to rename tag: ${errorMessage}`);
    }
  }

  async mergeTags(sourceTags: string[], targetTag: string): Promise<number> {
    if (!sourceTags || sourceTags.length === 0) {
      throw new FavoriteValidationError('Source tag list cannot be empty');
    }

    if (!targetTag) {
      throw new FavoriteValidationError('Target tag cannot be empty');
    }

    await this.ensureInitialized();

    try {
      const previousTags = await this.readStoredList<FavoriteTag>(this.STORAGE_KEYS.TAGS);
      const previousFavorites = await this.readStoredList<FavoritePrompt>(this.STORAGE_KEYS.FAVORITES);
      const now = Date.now();

      const nextTags = previousTags.filter(t => !sourceTags.includes(t.tag));
      if (!nextTags.some(t => t.tag === targetTag)) {
        nextTags.push({
          tag: targetTag,
          createdAt: now
        });
      }

      let affectedCount = 0;
      const nextFavorites = previousFavorites.map(favorite => {
        let hasSourceTag = false;
        const updatedTags = favorite.tags.filter(tag => {
          if (sourceTags.includes(tag)) {
            hasSourceTag = true;
            return false;
          }
          return true;
        });

        if (!hasSourceTag) return favorite;
        if (!updatedTags.includes(targetTag)) {
          updatedTags.push(targetTag);
        }
        affectedCount++;
        return this.applyFavoriteMutation(favorite, { tags: updatedTags }, now);
      });
      if (affectedCount > 0) {
        assertFavoritesPayloadWithinBudget(nextFavorites, { warnOnSoftLimit: true });
      }

      await this.commitFavoriteKeyWrites([
        { key: this.STORAGE_KEYS.TAGS, before: previousTags, after: nextTags },
        { key: this.STORAGE_KEYS.FAVORITES, before: previousFavorites, after: nextFavorites },
      ], 'tag merge');

      return affectedCount;
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to merge tags: ${errorMessage}`);
    }
  }

  async deleteTag(tag: string): Promise<number> {
    if (!tag) {
      throw new FavoriteValidationError('Tag name cannot be empty');
    }

    await this.ensureInitialized();

    try {
      const previousTags = await this.readStoredList<FavoriteTag>(this.STORAGE_KEYS.TAGS);
      const previousFavorites = await this.readStoredList<FavoritePrompt>(this.STORAGE_KEYS.FAVORITES);
      const now = Date.now();

      const nextTags = previousTags.filter(t => t.tag !== tag);
      let affectedCount = 0;
      const nextFavorites = previousFavorites.map(favorite => {
        if (!favorite.tags.includes(tag)) return favorite;
        affectedCount++;
        return this.applyFavoriteMutation(
          favorite,
          { tags: favorite.tags.filter(t => t !== tag) },
          now
        );
      });
      if (affectedCount > 0) {
        assertFavoritesPayloadWithinBudget(nextFavorites, { warnOnSoftLimit: true });
      }

      await this.commitFavoriteKeyWrites([
        { key: this.STORAGE_KEYS.TAGS, before: previousTags, after: nextTags },
        { key: this.STORAGE_KEYS.FAVORITES, before: previousFavorites, after: nextFavorites },
      ], 'tag deletion');

      return affectedCount;
    } catch (error) {
      if (error instanceof FavoriteError) {
        throw error;
      }
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to delete tag: ${errorMessage}`);
    }
  }

  async reorderCategories(categoryIds: string[]): Promise<void> {
    await this.ensureInitialized();

    if (!categoryIds || categoryIds.length === 0) {
      throw new FavoriteValidationError('Category ID list cannot be empty');
    }

    try {
      await this.storageProvider.updateData(this.STORAGE_KEYS.CATEGORIES, (categories: FavoriteCategory[] | null) => {
        const categoriesList = categories || [];

        // 创建ID到分类的映射
        const categoryMap = new Map<string, FavoriteCategory>();
        categoriesList.forEach(cat => categoryMap.set(cat.id, cat));

        // 按提供的ID顺序重新排序,并更新sortOrder
        const reorderedCategories: FavoriteCategory[] = [];
        categoryIds.forEach((id, index) => {
          const category = categoryMap.get(id);
          if (category) {
            reorderedCategories.push({
              ...category,
              sortOrder: index
            });
            categoryMap.delete(id);
          }
        });

        // 将未在ID列表中的分类追加到末尾
        categoryMap.forEach(category => {
          reorderedCategories.push({
            ...category,
            sortOrder: reorderedCategories.length
          });
        });

        return reorderedCategories;
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to reorder categories: ${errorMessage}`);
    }
  }

  async getCategoryUsage(categoryId: string): Promise<number> {
    try {
      const favorites = await this.getFavorites({ categoryId });
      return favorites.length;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new FavoriteStorageError(`Failed to get category usage: ${errorMessage}`);
    }
  }

  /** Preflight is shared by resource packages and the actual import. It never writes. */
  async validateImportData(data: string, options?: FavoriteImportOptions): Promise<void> {
    await this.prepareImport(data, options);
  }

  async importFavorites(data: string, options?: FavoriteImportOptions): Promise<{
    imported: number;
    skipped: number;
    errors: string[];
  }> {
    try {
      const plan = await this.prepareImport(data, options);
      await this.commitFavoriteKeyWrites([
        { key: this.STORAGE_KEYS.CATEGORIES, before: plan.previous.categories, after: plan.categories },
        { key: this.STORAGE_KEYS.TAGS, before: plan.previous.tags, after: plan.tags },
        { key: this.STORAGE_KEYS.FAVORITES, before: plan.previous.favorites, after: plan.favorites },
      ], 'import');
      return plan.result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new FavoriteImportExportError(`Failed to import favorites: ${message}`, error instanceof Error ? error : undefined);
    }
  }

  private async prepareImport(data: string, options?: FavoriteImportOptions): Promise<{
    categories: FavoriteCategory[];
    favorites: FavoritePrompt[];
    tags: FavoriteTag[];
    previous: { categories: FavoriteCategory[]; favorites: FavoritePrompt[]; tags: FavoriteTag[] };
    result: { imported: number; skipped: number; errors: string[] };
  }> {
    await this.ensureInitialized();
    const source = JSON.parse(data);
    if (!source || !Array.isArray(source.favorites) ||
      (source.version !== undefined && source.version !== '1.0') ||
      (source.categories !== undefined && !Array.isArray(source.categories)) ||
      (source.tags !== undefined && !Array.isArray(source.tags))) {
      throw new FavoriteValidationError('Invalid or unsupported favorites import format');
    }
    const mergeStrategy = options?.mergeStrategy ?? 'skip';
    const matchBy = options?.matchBy ?? 'content';
    const result = { imported: 0, skipped: 0, errors: [] as string[] };
    const now = Date.now();
    const timestamp = (value: unknown, fallback: number): number => {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
      if (typeof value === 'string' && Number.isFinite(Date.parse(value))) return Date.parse(value);
      return fallback;
    };
    const textId = (value: unknown): string | undefined =>
      typeof value === 'string' && value.trim() ? value : undefined;
    const previousCategories = await this.getCategories();
    const rawFavorites = await this.storageProvider.getItem(this.STORAGE_KEYS.FAVORITES);
    const previousFavorites: FavoritePrompt[] = rawFavorites ? JSON.parse(rawFavorites) : [];
    const rawTags = await this.storageProvider.getItem(this.STORAGE_KEYS.TAGS);
    const previousTags: FavoriteTag[] = rawTags ? JSON.parse(rawTags) : [];
    const categories = previousCategories.map(category => ({ ...category }));
    const favorites = previousFavorites.map(favorite => ({ ...favorite }));
    const tags = previousTags.map(tag => ({ ...tag }));
    const categoryMapping = new Map(Object.entries(options?.categoryMapping ?? {}));
    const importedCategories = new Map<string, FavoriteCategory>();
    const newId = (prefix: string, used: Set<string>): string => {
      let id: string;
      do { id = `${prefix}_${now}_${Math.random().toString(36).slice(2, 11)}`; } while (used.has(id));
      used.add(id);
      return id;
    };
    const categoryIds = new Set(categories.map(category => category.id));
    for (const raw of source.categories ?? []) {
      if (!raw || typeof raw.name !== 'string' || !raw.name.trim() ||
        (raw.parentId !== undefined && typeof raw.parentId !== 'string')) {
        throw new FavoriteValidationError('Invalid imported category');
      }
      const id = textId(raw.id) ?? newId('cat', categoryIds);
      if (importedCategories.has(id)) throw new FavoriteValidationError(`Duplicate category ID: ${id}`);
      importedCategories.set(id, {
        id, name: raw.name.trim(),
        ...(typeof raw.description === 'string' ? { description: raw.description } : {}),
        ...(typeof raw.color === 'string' ? { color: raw.color } : {}),
        ...(textId(raw.parentId) ? { parentId: raw.parentId } : {}),
        createdAt: timestamp(raw.createdAt, now),
        sortOrder: typeof raw.sortOrder === 'number' && Number.isFinite(raw.sortOrder) ? raw.sortOrder : 0,
      });
    }
    const resolving = new Set<string>();
    const resolveCategory = (sourceId: string): string => {
      const mapped = categoryMapping.get(sourceId);
      if (mapped) {
        if (!categories.some(category => category.id === mapped)) {
          throw new FavoriteValidationError(`Mapped category not found: ${mapped}`);
        }
        return mapped;
      }
      const incoming = importedCategories.get(sourceId);
      if (!incoming) {
        if (categoryIds.has(sourceId)) return sourceId;
        throw new FavoriteValidationError(`Category not found: ${sourceId}`);
      }
      if (resolving.has(sourceId)) throw new FavoriteValidationError('Imported categories contain a parent cycle');
      resolving.add(sourceId);
      const parentId = incoming.parentId ? resolveCategory(incoming.parentId) : undefined;
      const existing = categories.find(category => category.id === sourceId) ??
        (matchBy === 'content' ? categories.find(category => category.name === incoming.name && category.parentId === parentId) : undefined);
      const id = existing?.id ?? sourceId;
      const category = { ...incoming, id, parentId };
      if (!existing) {
        categories.push(category);
        categoryIds.add(id);
      } else if (mergeStrategy === 'overwrite') {
        categories[categories.findIndex(item => item.id === id)] = category;
      }
      categoryMapping.set(sourceId, id);
      resolving.delete(sourceId);
      return id;
    };
    for (const id of importedCategories.keys()) resolveCategory(id);
    for (const sourceId of importedCategories.keys()) {
      const seen = new Set<string>();
      let id: string | undefined = categoryMapping.get(sourceId);
      while (id) {
        if (seen.has(id)) throw new FavoriteValidationError('Imported categories contain a parent cycle');
        seen.add(id);
        const category = categories.find(item => item.id === id);
        if (!category) throw new FavoriteValidationError(`Category not found: ${id}`);
        id = category.parentId;
      }
    }

    const favoriteIds = new Set(favorites.map(favorite => favorite.id));
    const importedIds = new Set<string>();
    // Content matching is the existing manual import behavior. Backup restore
    // opts into ID matching so different assets with identical text stay distinct.
    const contentMatches = new Map(favorites.map(favorite => [favorite.content, favorite]));
    const rebaseMetadata = (value: unknown, fromId: string | undefined, toId: string): FavoritePrompt['metadata'] => {
      if (value === undefined || value === null) return undefined;
      if (typeof value !== 'object' || Array.isArray(value)) throw new FavoriteValidationError('Invalid favorite metadata');
      assertFavoriteMetadataHasNoInlineImages(value);
      const oldAssetId = fromId ? `favorite:${fromId}` : '';
      const identityKeys = new Set(['id', 'assetId', 'versionId', 'currentVersionId', 'basedOnVersionId', 'sourceVersionId']);
      const clone = (item: any, key = '', parent?: any): any => {
        if (typeof item === 'string' && fromId && fromId !== toId) {
          if ((key === 'favoriteId' || (key === 'id' && parent?.kind === 'favorite')) && item === fromId) return toId;
          if (identityKeys.has(key) && (item === oldAssetId || item.startsWith(`${oldAssetId}:`))) {
            return `favorite:${toId}${item.slice(oldAssetId.length)}`;
          }
        }
        if (Array.isArray(item)) return item.map(value => clone(value));
        if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([name, value]) => [name, clone(value, name, item)]));
        return item;
      };
      const metadata = clone(value);
      if (metadata.promptAsset !== undefined && !isPromptAsset(metadata.promptAsset)) {
        throw new FavoriteValidationError('Invalid or unsupported prompt asset');
      }
      return metadata;
    };
    for (const [index, raw] of source.favorites.entries()) {
      if (!raw || typeof raw.content !== 'string' || !raw.content.trim()) {
        throw new FavoriteValidationError(`Invalid favorite content at index ${index}`);
      }
      const sourceId = textId(raw.id);
      if (matchBy === 'id' && sourceId) {
        if (importedIds.has(sourceId)) throw new FavoriteValidationError(`Duplicate favorite ID: ${sourceId}`);
        importedIds.add(sourceId);
      }
      const existing = matchBy === 'id' && sourceId
        ? favorites.find(favorite => favorite.id === sourceId)
        : matchBy === 'content' ? contentMatches.get(raw.content) : undefined;
      if (existing && mergeStrategy === 'skip') { result.skipped++; continue; }
      const id = existing && (mergeStrategy === 'overwrite' || matchBy === 'id') ? existing.id :
        sourceId && !favoriteIds.has(sourceId) ? sourceId : newId('fav', favoriteIds);
      const functionMode = raw.functionMode || 'basic';
      const optimizationMode = raw.optimizationMode || (functionMode === 'basic' || functionMode === 'context' ? 'system' : undefined);
      const imageSubMode = raw.imageSubMode || (functionMode === 'image' ? 'text2image' : undefined);
      if (!TypeMapper.validateMapping({ functionMode, optimizationMode, imageSubMode })) {
        throw new FavoriteValidationError(`Invalid function mode at favorite index ${index}`);
      }
      const category = textId(raw.category) ? resolveCategory(raw.category) : undefined;
      const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() :
        raw.content.trim().slice(0, 50) + (raw.content.trim().length > 50 ? '...' : '');
      const next = this.attachPromptAssetMetadata({
        id, title, content: raw.content,
        description: typeof raw.description === 'string' ? raw.description : undefined,
        category,
        tags: Array.isArray(raw.tags) ? [...new Set<string>(raw.tags.filter((tag: unknown): tag is string => typeof tag === 'string' && Boolean(tag.trim())).map((tag: string) => tag.trim()))] : [],
        functionMode, optimizationMode, imageSubMode,
        metadata: rebaseMetadata(raw.metadata, sourceId, id),
        createdAt: timestamp(raw.createdAt, existing?.createdAt ?? now + index),
        updatedAt: timestamp(raw.updatedAt, timestamp(raw.createdAt, existing?.createdAt ?? now + index)),
        useCount: typeof raw.useCount === 'number' && Number.isFinite(raw.useCount) && raw.useCount >= 0 ? raw.useCount : 0,
      });
      assertFavoriteFitsItemBudget(next);
      if (existing && matchBy === 'id' && mergeStrategy === 'merge') {
        // An ID collision cannot be resolved by inventing a new favorite ID:
        // workspace origins and asset/version bindings would still point at it.
        const canonical = (value: unknown): string => JSON.stringify(value, (_key, item) =>
          item && typeof item === 'object' && !Array.isArray(item)
            ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
        const unchanged = canonical(next) === canonical(existing);
        if (!unchanged) throw new FavoriteValidationError(`Favorite ID conflict: ${existing.id}; use overwrite to restore this identity`);
        result.skipped++;
        continue;
      }
      if (existing && mergeStrategy === 'overwrite') {
        favorites[favorites.findIndex(favorite => favorite.id === existing.id)] = next;
        contentMatches.set(next.content, next);
      } else {
        favorites.push(next);
        favoriteIds.add(id);
      }
      result.imported++;
    }
    const assetIds = new Set<string>();
    for (const favorite of favorites) {
      const asset = favorite.metadata?.promptAsset;
      if (!isPromptAsset(asset)) continue;
      if (assetIds.has(asset.id)) throw new FavoriteValidationError(`Duplicate prompt asset ID: ${asset.id}`);
      assetIds.add(asset.id);
    }
    assertFavoritesPayloadWithinBudget(favorites);
    const tagNames = new Set(tags.map(tag => tag.tag));
    for (const tag of source.tags ?? []) {
      if (typeof tag !== 'string' || !tag.trim()) throw new FavoriteValidationError('Invalid imported tag');
      if (!tagNames.has(tag.trim())) { tags.push({ tag: tag.trim(), createdAt: now }); tagNames.add(tag.trim()); }
    }
    return { categories, favorites, tags, previous: { categories: previousCategories, favorites: previousFavorites, tags: previousTags }, result };
  }

}
