import { describe, expect, it, vi } from 'vitest';
import { MemoryStorageProvider } from '../../../src/services/storage/memoryStorageProvider';
import { FavoriteManager } from '../../../src/services/favorite/manager';
import { FavoriteCategoryNotFoundError } from '../../../src/services/favorite/errors';
import { createModelManager } from '../../../src/services/model/manager';
import { createImageModelManager } from '../../../src/services/image-model/manager';
import { createImageAdapterRegistry } from '../../../src/services/image/adapters/registry';
import { createContextRepo } from '../../../src/services/context/repo';
import { CONTEXT_STORE_KEY } from '../../../src/services/context/constants';

describe('atomic storage writes and multi-key rollback', () => {
  describe('FavoriteManager', () => {
    it('deletes a category and clears all referencing favorites without per-favorite write loops', async () => {
      const storage = new MemoryStorageProvider();
      const manager = new FavoriteManager(storage);
      const catId = await manager.addCategory({ name: 'Coding', sortOrder: 0 });
      const otherCatId = await manager.addCategory({ name: 'Writing', sortOrder: 1 });

      const fav1 = await manager.addFavorite({
        title: 'A',
        content: 'prompt A',
        tags: ['t1'],
        category: catId,
        functionMode: 'basic',
        optimizationMode: 'system',
      });
      const fav2 = await manager.addFavorite({
        title: 'B',
        content: 'prompt B',
        tags: ['t1'],
        category: catId,
        functionMode: 'basic',
        optimizationMode: 'system',
      });
      const fav3 = await manager.addFavorite({
        title: 'C',
        content: 'prompt C',
        tags: ['t2'],
        category: otherCatId,
        functionMode: 'basic',
        optimizationMode: 'system',
      });

      const updateSpy = vi.spyOn(storage, 'updateData');
      const setItemSpy = vi.spyOn(storage, 'setItem');

      const affected = await manager.deleteCategory(catId);
      expect(affected).toBe(2);
      // 1 update for CATEGORIES + 1 update for FAVORITES (no per-favorite loop, no STATS write)
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(setItemSpy).toHaveBeenCalledTimes(2);

      expect((await manager.getCategories()).map((c) => c.id)).toEqual([otherCatId]);
      expect((await manager.getFavorite(fav1)).category).toBeUndefined();
      expect((await manager.getFavorite(fav2)).category).toBeUndefined();
      expect((await manager.getFavorite(fav3)).category).toBe(otherCatId);

      // Stats reflect the deleted category immediately without stale cache.
      const stats = await manager.getStats();
      expect(stats.categoryStats.map((c) => c.categoryId)).toEqual([otherCatId]);
      expect(stats.totalFavorites).toBe(3);
    });

    it('rejects deleting a missing category without writing favorites', async () => {
      const storage = new MemoryStorageProvider();
      const manager = new FavoriteManager(storage);
      const catId = await manager.addCategory({ name: 'Keep', sortOrder: 0 });
      const favId = await manager.addFavorite({
        title: 'A',
        content: 'prompt A',
        tags: [],
        category: catId,
        functionMode: 'basic',
        optimizationMode: 'system',
      });

      const updateSpy = vi.spyOn(storage, 'updateData');
      await expect(manager.deleteCategory('missing-category')).rejects.toBeInstanceOf(
        FavoriteCategoryNotFoundError
      );
      expect(updateSpy).not.toHaveBeenCalled();
      expect((await manager.getFavorite(favId)).category).toBe(catId);
    });

    it('rolls back category deletion if the favorites write fails mid-way', async () => {
      const storage = new MemoryStorageProvider();
      const manager = new FavoriteManager(storage);
      const catId = await manager.addCategory({ name: 'RollbackCat', sortOrder: 0 });
      const favId = await manager.addFavorite({
        title: 'A',
        content: 'prompt A',
        tags: [],
        category: catId,
        functionMode: 'basic',
        optimizationMode: 'system',
      });

      const originalUpdate = storage.updateData.bind(storage);
      let calls = 0;
      vi.spyOn(storage, 'updateData').mockImplementation(async (key, modifier) => {
        calls += 1;
        if (calls === 2) {
          throw new Error('simulated second-key failure');
        }
        return originalUpdate(key, modifier);
      });

      await expect(manager.deleteCategory(catId)).rejects.toThrow('simulated second-key failure');

      // Category must be rolled back and favorite must still point to it.
      expect((await manager.getCategories()).map((c) => c.id)).toEqual([catId]);
      expect((await manager.getFavorite(favId)).category).toBe(catId);
    });

    it('rolls back tag rename if the favorites update fails', async () => {
      const storage = new MemoryStorageProvider();
      const manager = new FavoriteManager(storage);
      await manager.addTag('old');
      const favId = await manager.addFavorite({
        title: 'Tagged',
        content: 'prompt',
        tags: ['old'],
        functionMode: 'basic',
        optimizationMode: 'system',
      });

      const originalUpdate = storage.updateData.bind(storage);
      let calls = 0;
      vi.spyOn(storage, 'updateData').mockImplementation(async (key, modifier) => {
        calls += 1;
        if (calls === 2) {
          throw new Error('favorites write failed');
        }
        return originalUpdate(key, modifier);
      });

      await expect(manager.renameTag('old', 'renamed')).rejects.toThrow('favorites write failed');

      expect((await manager.getAllTags()).map((t) => t.tag)).toEqual(['old']);
      expect((await manager.getFavorite(favId)).tags).toEqual(['old']);
    });

    it('initializes all default categories in a single categories write', async () => {
      const storage = new MemoryStorageProvider();
      const manager = new FavoriteManager(storage);
      const updateSpy = vi.spyOn(storage, 'updateData');

      await manager.ensureDefaultCategories([
        { name: 'Cat 1', description: 'd1', color: '#111' },
        { name: 'Cat 2', description: 'd2', color: '#222' },
        { name: 'Cat 3', description: 'd3', color: '#333' },
      ]);

      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect((await manager.getCategories()).map((c) => c.name)).toEqual(['Cat 1', 'Cat 2', 'Cat 3']);
    });

    it('increments useCount in a single updateData call', async () => {
      const storage = new MemoryStorageProvider();
      const manager = new FavoriteManager(storage);
      const favId = await manager.addFavorite({
        title: 'Counter',
        content: 'prompt',
        tags: [],
        functionMode: 'basic',
        optimizationMode: 'system',
      });

      const updateSpy = vi.spyOn(storage, 'updateData');
      const getItemSpy = vi.spyOn(storage, 'getItem');

      await manager.incrementUseCount(favId);

      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(getItemSpy).toHaveBeenCalledTimes(1);
      expect((await manager.getFavorite(favId)).useCount).toBe(1);
    });
  });

  describe('ModelManager.importData & ImageModelManager.importData', () => {
    it('imports multiple text models in a single storage update', async () => {
      const storage = new MemoryStorageProvider();
      const manager = createModelManager(storage);
      await manager.ensureInitialized();

      const existing = await manager.getAllModels();
      const base = existing.find((m) => m.providerMeta && m.modelMeta) ?? existing[0];
      expect(base).toBeDefined();

      const imported = [
        { ...base, id: 'custom-atomic-1', name: 'Atomic 1', enabled: true },
        { ...base, id: 'custom-atomic-2', name: 'Atomic 2', enabled: false },
      ];

      const updateSpy = vi.spyOn(storage, 'updateData');
      await manager.importData(imported);

      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect((await manager.getModel('custom-atomic-1'))?.name).toBe('Atomic 1');
      expect((await manager.getModel('custom-atomic-2'))?.name).toBe('Atomic 2');
    });

    it('imports multiple image model configs in a single storage update', async () => {
      const storage = new MemoryStorageProvider();
      const registry = createImageAdapterRegistry();
      const manager = createImageModelManager(storage, registry);
      await manager.ensureInitialized();

      const existing = await manager.getAllConfigs();
      const base = existing[0];
      expect(base).toBeDefined();

      const imported = [
        { ...base, id: 'img-atomic-1', name: 'Image Atomic 1', enabled: true },
        { ...base, id: 'img-atomic-2', name: 'Image Atomic 2', enabled: false },
      ];

      const updateSpy = vi.spyOn(storage, 'updateData');
      await manager.importData(imported);

      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect((await manager.getConfig('img-atomic-1'))?.name).toBe('Image Atomic 1');
      expect((await manager.getConfig('img-atomic-2'))?.name).toBe('Image Atomic 2');
    });
  });

  describe('ContextRepo atomic initialization and migration', () => {
    it('migrates legacy contexts missing mode via updateData without clobbering concurrent writes', async () => {
      const storage = new MemoryStorageProvider();
      const legacyDoc = {
        version: '1.0.0',
        currentId: 'default',
        contexts: {
          default: {
            id: 'default',
            title: 'Default',
            version: '1.0.0',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
            messages: [],
            variables: {},
            tools: [],
            tags: [],
            description: '',
            meta: {},
          },
        },
      };
      await storage.setItem(CONTEXT_STORE_KEY, JSON.stringify(legacyDoc));

      const repo = createContextRepo(storage);
      const updateSpy = vi.spyOn(storage, 'updateData');
      const migrated = await repo.get('default');

      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(migrated.mode).toBe('system');
    });
  });
});
