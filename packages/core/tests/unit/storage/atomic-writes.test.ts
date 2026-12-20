import { describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryStorageProvider } from '../../../src/services/storage/memoryStorageProvider';
import { FileStorageProvider } from '../../../src/services/storage/fileStorageProvider';
import { StorageAdapter } from '../../../src/services/storage/adapter';
import { commitMultiKeyWrites } from '../../../src/services/storage/multi-key-commit';
import type { IStorageProvider } from '../../../src/services/storage/types';
import { FavoriteManager } from '../../../src/services/favorite/manager';
import { FavoriteCategoryNotFoundError } from '../../../src/services/favorite/errors';
import { createModelManager } from '../../../src/services/model/manager';
import type { TextModelConfig } from '../../../src/services/model/types';
import { TextAdapterRegistry } from '../../../src/services/llm/adapters/registry';
import { createImageModelManager } from '../../../src/services/image-model/manager';
import { getDefaultImageModels } from '../../../src/services/image-model/defaults';
import { createImageAdapterRegistry } from '../../../src/services/image/adapters/registry';
import { createContextRepo } from '../../../src/services/context/repo';
import { CONTEXT_STORE_KEY } from '../../../src/services/context/constants';
import { ContextError } from '../../../src/services/context/types';
import { CONTEXT_ERROR_CODES } from '../../../src/constants/error-codes';
import { CORE_SERVICE_KEYS } from '../../../src/constants/storage-keys';
import { promptAssetFromFavorite } from '../../../src/services/prompt-model/favorite';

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
      // 1 update for FAVORITES + 1 update for CATEGORIES (favorites cleared first, no STATS write)
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(updateSpy.mock.calls.map(([key]) => key)).toEqual(['favorites', 'favorite_categories']);
      expect(setItemSpy).toHaveBeenCalledTimes(2);

      expect((await manager.getCategories()).map((c) => c.id)).toEqual([otherCatId]);
      const updatedFav1 = await manager.getFavorite(fav1);
      const updatedFav2 = await manager.getFavorite(fav2);
      const untouchedFav3 = await manager.getFavorite(fav3);
      expect(updatedFav1.category).toBeUndefined();
      expect(updatedFav2.category).toBeUndefined();
      expect(untouchedFav3.category).toBe(otherCatId);
      // Embedded promptAsset metadata stays synchronized with top-level category.
      expect(promptAssetFromFavorite(updatedFav1).category).toBeUndefined();
      expect(promptAssetFromFavorite(updatedFav2).category).toBeUndefined();
      expect(promptAssetFromFavorite(untouchedFav3).category).toBe(otherCatId);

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

    it('synchronizes embedded promptAsset tags on renameTag, mergeTags and deleteTag', async () => {
      const storage = new MemoryStorageProvider();
      const manager = new FavoriteManager(storage);
      const favId = await manager.addFavorite({
        title: 'Tagged',
        content: 'prompt',
        tags: ['alpha', 'beta'],
        functionMode: 'basic',
        optimizationMode: 'system',
      });

      await manager.renameTag('alpha', 'gamma');
      expect(promptAssetFromFavorite(await manager.getFavorite(favId)).tags).toEqual(['beta', 'gamma']);

      await manager.mergeTags(['beta', 'gamma'], 'merged');
      expect(promptAssetFromFavorite(await manager.getFavorite(favId)).tags).toEqual(['merged']);

      await manager.deleteTag('merged');
      expect(promptAssetFromFavorite(await manager.getFavorite(favId)).tags).toEqual([]);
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

    it('skips write transaction in ensureDefaultCategories when categories already exist without init flag', async () => {
      const storage = new MemoryStorageProvider();
      await storage.setItem(
        'favorite_categories',
        JSON.stringify([{ id: 'restored-1', name: 'Restored', sortOrder: 0, createdAt: 1 }])
      );
      const manager = new FavoriteManager(storage);
      const updateSpy = vi.spyOn(storage, 'updateData');

      await manager.ensureDefaultCategories([
        { name: 'Default 1', description: 'd1', color: '#111' },
      ]);

      expect(updateSpy).not.toHaveBeenCalled();
      expect((await manager.getCategories()).map((c) => c.name)).toEqual(['Restored']);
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
      const registry = new TextAdapterRegistry();
      const manager = createModelManager(storage);
      await manager.ensureInitialized();

      const adapter = registry.getAdapter('openai');
      const base: TextModelConfig = {
        id: 'base-atomic',
        name: 'Base Atomic',
        enabled: true,
        providerMeta: adapter.getProvider(),
        modelMeta: adapter.buildDefaultModel('gpt-4o-mini'),
        connectionConfig: {
          apiKey: 'test-key',
          baseURL: 'https://api.example.com/v1',
        },
        paramOverrides: {},
      };

      const imported: TextModelConfig[] = [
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

      const base = getDefaultImageModels(registry, () => '')['image-seedream'];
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

    it('preserves config id when importing over legacy image configs missing an id field', async () => {
      const storage = new MemoryStorageProvider();
      const registry = createImageAdapterRegistry();
      const manager = createImageModelManager(storage, registry);
      await manager.ensureInitialized();

      const base = getDefaultImageModels(registry, () => '')['image-seedream'];
      expect(base).toBeDefined();
      const legacyWithoutId = { ...base, id: undefined } as unknown as typeof base;
      await storage.setItem(
        CORE_SERVICE_KEYS.IMAGE_MODELS,
        JSON.stringify({ 'legacy-no-id': legacyWithoutId })
      );

      await manager.importData([{ ...base, id: 'legacy-no-id', name: 'Repaired Legacy', enabled: true }]);
      const restored = await manager.getConfig('legacy-no-id');
      expect(restored?.id).toBe('legacy-no-id');
      expect(restored?.name).toBe('Repaired Legacy');
    });
  });

  describe('commitMultiKeyWrites', () => {
    it('normalizes lone UTF-16 surrogates when rolling back so SQLite-like normalization does not break CAS', async () => {
      const storage = new MemoryStorageProvider();
      const origSet = storage.setItem.bind(storage);
      vi.spyOn(storage, 'setItem').mockImplementation(async (key, value) => {
        const normalized = (value as string & { toWellFormed?: () => string }).toWellFormed?.() ?? value;
        return origSet(key, normalized);
      });

      const originalUpdate = storage.updateData.bind(storage);
      let calls = 0;
      vi.spyOn(storage, 'updateData').mockImplementation(async (key, modifier) => {
        calls += 1;
        if (calls === 2) throw new Error('second write boom');
        return originalUpdate(key, modifier);
      });

      await storage.setItem('k1', JSON.stringify(['before']));
      await storage.setItem('k2', JSON.stringify(['before']));

      await expect(
        commitMultiKeyWrites(storage, [
          { key: 'k1', before: ['before'], after: ['bad-\uD800-surrogate'] },
          { key: 'k2', before: ['before'], after: ['after'] },
        ])
      ).rejects.toThrow('second write boom');

      expect(JSON.parse((await storage.getItem('k1'))!)).toEqual(['before']);
    });

    it('preserves cause when rollback is incomplete', async () => {
      const storage = new MemoryStorageProvider();
      await storage.setItem('k1', JSON.stringify(['a']));
      await storage.setItem('k2', JSON.stringify(['b']));

      const originalUpdate = storage.updateData.bind(storage);
      let calls = 0;
      vi.spyOn(storage, 'updateData').mockImplementation(async (key, modifier) => {
        calls += 1;
        if (calls === 2) throw new Error('primary failure');
        if (calls === 3) throw new Error('rollback failure');
        return originalUpdate(key, modifier);
      });

      let caught: unknown;
      try {
        await commitMultiKeyWrites(storage, [
          { key: 'k1', before: ['a'], after: ['a2'] },
          { key: 'k2', before: ['b'], after: ['b2'] },
        ]);
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(Error);
      expect((caught as Error).message).toContain('rollback incomplete for k1');
      expect((caught as Error & { cause?: Error }).cause?.message).toBe('primary failure');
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

    it('preserves ContextError INVALID_STORE code instead of rewrapping as STORAGE_ERROR', async () => {
      const storage = new MemoryStorageProvider();
      await storage.setItem(
        CONTEXT_STORE_KEY,
        JSON.stringify({ version: '1.0.0', currentId: 'default', contexts: {} })
      );

      const repo = createContextRepo(storage);
      await expect(repo.list()).rejects.toMatchObject({
        code: CONTEXT_ERROR_CODES.INVALID_STORE,
      });
      await expect(repo.list()).rejects.toBeInstanceOf(ContextError);
    });
  });

  describe('StorageAdapter, FileStorageProvider, and FavoriteManager init hardening', () => {
    it('FileStorageProvider.getItem preserves empty strings instead of coercing them to null', async () => {
      const dir = mkdtempSync(join(tmpdir(), 'po-file-storage-empty-'));
      try {
        const storage = new FileStorageProvider(dir);
        await storage.setItem('empty', '');
        expect(await storage.getItem('empty')).toBe('');
        expect(await storage.getItem('missing')).toBeNull();
        await storage.flush();
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it('StorageAdapter serializes 3+ concurrent updateData calls and avoids unhandled rejection on lock timeout', async () => {
      const backing = new Map<string, string>();
      const base: IStorageProvider = {
        getItem: async (k) => {
          await new Promise((r) => setTimeout(r, 1));
          return backing.get(k) ?? null;
        },
        setItem: async (k, v) => {
          backing.set(k, v);
        },
        removeItem: async (k) => {
          backing.delete(k);
        },
        clearAll: async () => {
          backing.clear();
        },
        updateData: undefined as unknown as IStorageProvider['updateData'],
        batchUpdate: async () => {},
        getCapabilities: () => ({ supportsAtomic: false, supportsBatch: false }),
      };
      const adapter = new StorageAdapter(base);

      await Promise.all([
        adapter.updateData<number[]>('list', (cur) => [...(cur ?? []), 1]),
        adapter.updateData<number[]>('list', (cur) => [...(cur ?? []), 2]),
        adapter.updateData<number[]>('list', (cur) => [...(cur ?? []), 3]),
        adapter.updateData<number[]>('list', (cur) => [...(cur ?? []), 4]),
      ]);
      expect(JSON.parse((await adapter.getItem('list'))!)).toEqual([1, 2, 3, 4]);

      vi.useFakeTimers();
      const unhandled: unknown[] = [];
      const onUnhandled = (reason: unknown) => unhandled.push(reason);
      process.on('unhandledRejection', onUnhandled);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      try {
        let releaseRead!: () => void;
        const slowBase: IStorageProvider = {
          ...base,
          getItem: () => new Promise<string | null>((resolve) => {
            releaseRead = () => resolve(null);
          }),
        };
        const slowAdapter = new StorageAdapter(slowBase);
        const pending = slowAdapter.updateData<string[]>('slow', (cur) => [...(cur ?? []), 'x']);
        await vi.advanceTimersByTimeAsync(31_000);
        releaseRead();
        await pending;
        expect(unhandled).toEqual([]);
        expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Lock timeout for key: slow'));
      } finally {
        process.off('unhandledRejection', onUnhandled);
        warnSpy.mockRestore();
        vi.useRealTimers();
      }
    });

    it('FavoriteManager skips startup write on empty store and awaits slow legacy migration before public methods', async () => {
      const emptyStorage = new MemoryStorageProvider();
      const updateSpy = vi.spyOn(emptyStorage, 'updateData');
      const emptyManager = new FavoriteManager(emptyStorage);
      expect(await emptyManager.getFavorites()).toEqual([]);
      expect(updateSpy).not.toHaveBeenCalled();

      const legacyStorage = new MemoryStorageProvider();
      await legacyStorage.setItem(
        'favorites',
        JSON.stringify([
          {
            id: 'legacy-1',
            title: 'Legacy',
            content: 'hello',
            tags: ['t1'],
            createdAt: 1,
            updatedAt: 1,
            useCount: 0,
          },
        ])
      );
      const origUpdate = legacyStorage.updateData.bind(legacyStorage);
      let releaseMigration!: () => void;
      const migrationGate = new Promise<void>((resolve) => {
        releaseMigration = resolve;
      });
      vi.spyOn(legacyStorage, 'updateData').mockImplementationOnce(async (key, modifier) => {
        await migrationGate;
        return origUpdate(key, modifier);
      });

      const manager = new FavoriteManager(legacyStorage);
      let resolved = false;
      const tagsPromise = manager.getAllTags().then((tags) => {
        resolved = true;
        return tags;
      });
      await new Promise((r) => setTimeout(r, 10));
      expect(resolved).toBe(false);

      releaseMigration();
      const tags = await tagsPromise;
      expect(tags).toEqual([{ tag: 't1', count: 1 }]);
      const migrated = await manager.getFavorites();
      expect(migrated[0]?.functionMode).toBe('basic');
    });
  });
});
