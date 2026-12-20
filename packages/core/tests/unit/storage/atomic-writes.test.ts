import 'fake-indexeddb/auto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorageProvider } from '../../../src/services/storage/memoryStorageProvider';
import { DexieStorageProvider } from '../../../src/services/storage/dexieStorageProvider';
import { FileStorageProvider } from '../../../src/services/storage/fileStorageProvider';
import { LocalStorageProvider } from '../../../src/services/storage/localStorageProvider';
import { StorageAdapter } from '../../../src/services/storage/adapter';
import { STORAGE_REMOVE, type IStorageProvider } from '../../../src/services/storage/types';
import { BusinessStage } from '../../../src/services/mcp-business/services';
import {
  commitMultiKeyWrites,
  runMultiKeyTransaction,
} from '../../../src/services/storage/multi-key-commit';
import { FavoriteManager } from '../../../src/services/favorite/manager';
import { FavoriteCategoryNotFoundError } from '../../../src/services/favorite/errors';
import { createModelManager } from '../../../src/services/model/manager';
import { createImageModelManager } from '../../../src/services/image-model/manager';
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

      const updateManySpy = vi.spyOn(storage, 'updateMany');
      const setItemSpy = vi.spyOn(storage, 'setItem');

      const affected = await manager.deleteCategory(catId);
      expect(affected).toBe(2);
      // 1 native multi-key transaction writing FAVORITES + CATEGORIES (no per-favorite loop, no STATS write)
      expect(updateManySpy).toHaveBeenCalledTimes(1);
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

      const setItemSpy = vi.spyOn(storage, 'setItem');
      await expect(manager.deleteCategory('missing-category')).rejects.toBeInstanceOf(
        FavoriteCategoryNotFoundError
      );
      expect(setItemSpy).not.toHaveBeenCalled();
      expect((await manager.getFavorite(favId)).category).toBe(catId);
    });

    it('rolls back category deletion atomically if the second key write fails mid-way', async () => {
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

      const originalSet = storage.setItem.bind(storage);
      let calls = 0;
      vi.spyOn(storage, 'setItem').mockImplementation(async (key, value) => {
        calls += 1;
        if (calls === 2) {
          throw new Error('simulated second-key failure');
        }
        return originalSet(key, value);
      });

      await expect(manager.deleteCategory(catId)).rejects.toThrow('simulated second-key failure');

      // Category must be rolled back and favorite must still point to it.
      expect((await manager.getCategories()).map((c) => c.id)).toEqual([catId]);
      expect((await manager.getFavorite(favId)).category).toBe(catId);
    });

    it('rolls back tag rename atomically if the favorites write fails', async () => {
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

      const originalSet = storage.setItem.bind(storage);
      let calls = 0;
      vi.spyOn(storage, 'setItem').mockImplementation(async (key, value) => {
        calls += 1;
        if (calls === 2) {
          throw new Error('favorites write failed');
        }
        return originalSet(key, value);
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

    it('initializes all default categories and init flag in a single multi-key transaction', async () => {
      const storage = new MemoryStorageProvider();
      const manager = new FavoriteManager(storage);
      const updateManySpy = vi.spyOn(storage, 'updateMany');

      await manager.ensureDefaultCategories([
        { name: 'Cat 1', description: 'd1', color: '#111' },
        { name: 'Cat 2', description: 'd2', color: '#222' },
        { name: 'Cat 3', description: 'd3', color: '#333' },
      ]);

      expect(updateManySpy).toHaveBeenCalledTimes(1);
      expect(await storage.getItem('favorite_categories_initialized')).toBe('true');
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

    it('awaits in-flight legacy migration before serving immediate public calls and avoids no-op startup writes', async () => {
      // 1) Empty storage should not trigger any spurious startup write
      const emptyStorage = new MemoryStorageProvider();
      const emptySetItemSpy = vi.spyOn(emptyStorage, 'setItem');
      const emptyManager = new FavoriteManager(emptyStorage);
      expect(await emptyManager.getCategories()).toEqual([]);
      expect(emptySetItemSpy).not.toHaveBeenCalled();

      // 2) Legacy favorites without functionMode must finish migrating before an immediate getFavorites() returns
      const storage = new MemoryStorageProvider();
      await storage.setItem(
        'favorites',
        JSON.stringify([
          {
            id: 'legacy-1',
            title: 'Legacy',
            content: 'migrated content',
            tags: [],
            isPublic: true,
            originalContent: 'raw original',
            createdAt: 1000,
            updatedAt: 1000,
            useCount: 0,
          },
        ])
      );
      const origUpdateData = storage.updateData.bind(storage);
      vi.spyOn(storage, 'updateData').mockImplementation(async (key, modifier) => {
        await new Promise((resolve) => setTimeout(resolve, 15));
        return origUpdateData(key, modifier);
      });

      const manager = new FavoriteManager(storage);
      const favorites = await manager.getFavorites();
      expect(favorites).toHaveLength(1);
      expect(favorites[0].functionMode).toBe('basic');
      expect(favorites[0].optimizationMode).toBe('system');
      expect(favorites[0].metadata?.originalContent).toBe('raw original');
      expect((favorites[0] as unknown as Record<string, unknown>).isPublic).toBeUndefined();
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

    it('preserves config id when importing over legacy image configs missing an id field', async () => {
      const storage = new MemoryStorageProvider();
      const registry = createImageAdapterRegistry();
      const manager = createImageModelManager(storage, registry);
      await manager.ensureInitialized();

      const base = (await manager.getAllConfigs())[0];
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

  describe('commitMultiKeyWrites & native updateMany transactions', () => {
    const dexieProviders: DexieStorageProvider[] = [];

    afterEach(async () => {
      for (const provider of dexieProviders.splice(0)) {
        await provider.clearAll();
      }
    });

    function createLegacyStorageWithoutUpdateMany(backing: MemoryStorageProvider): IStorageProvider {
      return {
        getItem: (key) => backing.getItem(key),
        setItem: (key, value) => backing.setItem(key, value),
        removeItem: (key) => backing.removeItem(key),
        clearAll: () => backing.clearAll(),
        updateData: (key, modifier) => backing.updateData(key, modifier),
        batchUpdate: (ops) => backing.batchUpdate(ops),
      };
    }

    it('executes native Dexie multi-key updateMany atomically, supports STORAGE_REMOVE and rolls back on error', async () => {
      const provider = new DexieStorageProvider();
      dexieProviders.push(provider);
      await provider.setItem('k1', JSON.stringify(['a']));
      await provider.setItem('k2', JSON.stringify(['b']));
      await provider.setItem('k3', JSON.stringify(['remove-me']));

      await provider.updateMany(['k1', 'k2', 'k3'], (current) => {
        expect(current).toEqual({ k1: ['a'], k2: ['b'], k3: ['remove-me'] });
        return { k1: ['a2'], k3: STORAGE_REMOVE };
      });

      expect(JSON.parse((await provider.getItem('k1'))!)).toEqual(['a2']);
      expect(JSON.parse((await provider.getItem('k2'))!)).toEqual(['b']);
      expect(await provider.getItem('k3')).toBeNull();

      // Modifier error preserves previous values across all keys without retry wrapping.
      class DomainConflictError extends Error {}
      await expect(
        provider.updateMany(['k1', 'k2'], () => {
          throw new DomainConflictError('domain reject');
        })
      ).rejects.toBeInstanceOf(DomainConflictError);
      expect(JSON.parse((await provider.getItem('k1'))!)).toEqual(['a2']);
    });

    it('detects concurrent change on unchanged dependency keys inside native updateMany commit', async () => {
      const storage = new MemoryStorageProvider();
      await storage.setItem('categories', JSON.stringify([{ id: 'c1' }]));
      await storage.setItem('favorites', JSON.stringify([{ id: 'f1', category: 'c1' }]));

      // Simulate concurrent category deletion after preflight while commit only writes favorites.
      await storage.setItem('categories', JSON.stringify([]));

      await expect(
        commitMultiKeyWrites(storage, [
          { key: 'categories', before: [{ id: 'c1' }], after: [{ id: 'c1' }] },
          {
            key: 'favorites',
            before: [{ id: 'f1', category: 'c1' }],
            after: [{ id: 'f1', category: 'c1' }, { id: 'f2', category: 'c1' }],
          },
        ])
      ).rejects.toThrow('Storage data changed during multi-key commit: categories');

      // Favorites must remain untouched.
      expect(JSON.parse((await storage.getItem('favorites'))!)).toEqual([{ id: 'f1', category: 'c1' }]);
    });

    it('retries Dexie updateMany on PrematureCommitError and succeeds on subsequent attempt', async () => {
      const provider = new DexieStorageProvider();
      dexieProviders.push(provider);
      await provider.setItem('k1', JSON.stringify(['init']));

      const db = (provider as unknown as { db: { transaction: (...args: unknown[]) => unknown } }).db;
      const origTx = db.transaction.bind(db);
      let attempts = 0;
      vi.spyOn(db, 'transaction').mockImplementation((...args: unknown[]) => {
        attempts += 1;
        if (attempts === 1) {
          const err = new Error('premature commit');
          err.name = 'PrematureCommitError';
          return Promise.reject(err);
        }
        return origTx(...args);
      });

      await provider.updateMany(['k1', 'k2'], (cur) => ({
        k1: [...(cur.k1 as string[]), 'retried'],
        k2: ['ok'],
      }));

      expect(attempts).toBe(2);
      expect(JSON.parse((await provider.getItem('k1'))!)).toEqual(['init', 'retried']);
      expect(JSON.parse((await provider.getItem('k2'))!)).toEqual(['ok']);
    });

    it('serializes concurrent MemoryStorageProvider.updateMany calls to prevent dirty reads and lost updates', async () => {
      const storage = new MemoryStorageProvider();
      await storage.setItem('k1', JSON.stringify(0));
      await storage.setItem('k2', JSON.stringify(0));

      const origSet = storage.setItem.bind(storage);
      vi.spyOn(storage, 'setItem').mockImplementation(async (key, value) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return origSet(key, value);
      });

      const observedPairs: Array<[number, number]> = [];
      await Promise.all([
        storage.updateMany(['k1', 'k2'], (cur) => {
          observedPairs.push([cur.k1 as number, cur.k2 as number]);
          return { k1: (cur.k1 as number) + 1, k2: (cur.k2 as number) + 1 };
        }),
        storage.updateMany(['k2', 'k1'], (cur) => {
          observedPairs.push([cur.k1 as number, cur.k2 as number]);
          return { k1: (cur.k1 as number) + 10, k2: (cur.k2 as number) + 10 };
        }),
      ]);

      // Neither transaction may see a torn state (k1 !== k2)
      for (const [a, b] of observedPairs) {
        expect(a).toBe(b);
      }
      expect(JSON.parse((await storage.getItem('k1'))!)).toBe(11);
      expect(JSON.parse((await storage.getItem('k2'))!)).toBe(11);
    });

    it('rejects async modifiers, arrays, and undeclared keys uniformly across updateMany', async () => {
      const storage = new MemoryStorageProvider();
      await storage.setItem('a', JSON.stringify(1));

      await expect(
        storage.updateMany(['a'], (async () => ({ a: 2 })) as unknown as () => Record<string, unknown>)
      ).rejects.toThrow('must be synchronous');

      await expect(
        storage.updateMany(['a'], (() => [1, 2]) as unknown as () => Record<string, unknown>)
      ).rejects.toThrow('plain key-value object');

      await expect(
        storage.updateMany(['a'], () => ({ a: 2, undeclared: 3 }))
      ).rejects.toThrow('undeclared key');

      expect(JSON.parse((await storage.getItem('a'))!)).toBe(1);
    });

    it('supports StorageAdapter updateMany rollback on write failure and serializes 3 concurrent writers', async () => {
      const backing = new MemoryStorageProvider();
      await backing.setItem('a', JSON.stringify(1));
      await backing.setItem('b', JSON.stringify(2));
      const legacy = createLegacyStorageWithoutUpdateMany(backing);
      const adapter = new StorageAdapter(legacy);

      // 1) Genuine rollback verification when the 2nd key write fails
      const origSet = legacy.setItem.bind(legacy);
      let writeCount = 0;
      const setSpy = vi.spyOn(legacy, 'setItem').mockImplementation(async (key, value) => {
        writeCount += 1;
        if (writeCount === 2) throw new Error('adapter write failed');
        return origSet(key, value);
      });

      await expect(
        adapter.updateMany(['a', 'b'], () => ({ a: 99, b: 100 }))
      ).rejects.toThrow('adapter write failed');
      expect(JSON.parse((await backing.getItem('a'))!)).toBe(1);
      expect(JSON.parse((await backing.getItem('b'))!)).toBe(2);
      setSpy.mockRestore();

      // 2) 3 concurrent writers must not penetrate the lock simultaneously
      const origGet = legacy.getItem.bind(legacy);
      vi.spyOn(legacy, 'getItem').mockImplementation(async (key) => {
        await new Promise((resolve) => setTimeout(resolve, 4));
        return origGet(key);
      });
      await Promise.all([
        adapter.updateMany(['a', 'b'], (cur) => ({ a: (cur.a as number) + 1, b: (cur.b as number) + 1 })),
        adapter.updateMany(['a', 'b'], (cur) => ({ a: (cur.a as number) + 1, b: (cur.b as number) + 1 })),
        adapter.updateMany(['a', 'b'], (cur) => ({ a: (cur.a as number) + 1, b: (cur.b as number) + 1 })),
      ]);
      expect(JSON.parse((await backing.getItem('a'))!)).toBe(4);
      expect(JSON.parse((await backing.getItem('b'))!)).toBe(5);
    });

    it('executes FileStorageProvider.updateMany atomically and refuses corrupted JSON overwrite', async () => {
      const dir = await mkdtemp(join(tmpdir(), 'po-file-update-many-'));
      try {
        const provider = new FileStorageProvider(dir);
        await provider.setItem('k1', JSON.stringify(['v1']));
        await provider.setItem('k2', JSON.stringify(['v2']));
        await provider.flush();

        await provider.updateMany(['k1', 'k2'], (cur) => ({
          k1: [...(cur.k1 as string[]), 'next'],
          k2: STORAGE_REMOVE,
        }));
        await provider.flush();

        expect(JSON.parse((await provider.getItem('k1'))!)).toEqual(['v1', 'next']);
        expect(await provider.getItem('k2')).toBeNull();

        // Corrupted JSON must throw instead of silently degrading to null and overwriting data
        await provider.setItem('corrupt', '{not-json');
        await expect(
          provider.updateMany(['corrupt', 'k1'], () => ({ corrupt: ['wiped'], k1: ['changed'] }))
        ).rejects.toThrow('Failed to parse stored JSON');
        expect(await provider.getItem('corrupt')).toBe('{not-json');
        expect(JSON.parse((await provider.getItem('k1'))!)).toEqual(['v1', 'next']);
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });

    it('handles LocalStorageProvider.updateMany rollback and duplicate-key batchUpdate without deadlock', async () => {
      const store = new Map<string, string>();
      const mockLocalStorage = {
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => { store.set(k, v); },
        removeItem: (k: string) => { store.delete(k); },
        clear: () => { store.clear(); },
        get length() { return store.size; },
        key: (i: number) => Array.from(store.keys())[i] ?? null,
      };
      vi.stubGlobal('localStorage', mockLocalStorage);
      try {
        const provider = new LocalStorageProvider();
        await provider.batchUpdate([
          { key: 'b', operation: 'set', value: JSON.stringify(1) },
          { key: 'a', operation: 'set', value: JSON.stringify(2) },
          { key: 'a', operation: 'set', value: JSON.stringify(3) },
        ]);
        expect(JSON.parse(store.get('a')!)).toBe(3);

        const origSet = mockLocalStorage.setItem;
        let writes = 0;
        mockLocalStorage.setItem = (k: string, v: string) => {
          writes += 1;
          if (writes === 2) throw new Error('quota exceeded');
          origSet(k, v);
        };
        await expect(
          provider.updateMany(['a', 'b'], () => ({ a: 30, b: 10 }))
        ).rejects.toThrow('quota exceeded');
        expect(JSON.parse(store.get('a')!)).toBe(3);
        expect(JSON.parse(store.get('b')!)).toBe(1);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it('validates serializability and rolls back BusinessStage.updateMany without silently deleting keys', async () => {
      const stage = new BusinessStage(new Map([['k1', JSON.stringify(['a'])], ['k2', JSON.stringify(['b'])]]));
      await expect(
        stage.updateMany(['k1', 'k2'], () => ({ k1: ['modified'], k2: () => 'fn' }))
      ).rejects.toThrow('not JSON serializable');

      expect(JSON.parse((await stage.getItem('k1'))!)).toEqual(['a']);
      expect(JSON.parse((await stage.getItem('k2'))!)).toEqual(['b']);
    });

    it('enforces unchanged dependency CAS and removes newly created keys on fallback rollback', async () => {
      const backing = new MemoryStorageProvider();
      await backing.setItem('categories', JSON.stringify([{ id: 'c1' }]));
      const legacy = createLegacyStorageWithoutUpdateMany(backing);

      // 1) Dependency key concurrently changed -> fallback commit must reject
      await backing.setItem('categories', JSON.stringify([]));
      await expect(
        commitMultiKeyWrites(legacy, [
          { key: 'categories', before: [{ id: 'c1' }], after: [{ id: 'c1' }] },
          { key: 'favorites', before: [], after: [{ id: 'f1', category: 'c1' }] },
        ])
      ).rejects.toThrow('Storage data changed during multi-key commit: categories');

      // 2) Newly created key rolled back on 2nd write failure -> key must be removed (null), not literal "null"
      const origUpdate = legacy.updateData.bind(legacy);
      let calls = 0;
      vi.spyOn(legacy, 'updateData').mockImplementation(async (key, modifier) => {
        calls += 1;
        if (calls === 2) throw new Error('second write failed');
        return origUpdate(key, modifier);
      });

      await expect(
        runMultiKeyTransaction(legacy, ['brand_new_1', 'brand_new_2'], () => ({
          brand_new_1: ['created'],
          brand_new_2: true,
        }))
      ).rejects.toThrow('second write failed');

      expect(await backing.getItem('brand_new_1')).toBeNull();
      expect(await backing.getItem('brand_new_2')).toBeNull();
    });

    it('falls back to CAS + rollback on custom providers without updateMany and handles lone UTF-16 surrogates', async () => {
      const backing = new MemoryStorageProvider();
      const origSet = backing.setItem.bind(backing);
      vi.spyOn(backing, 'setItem').mockImplementation(async (key, value) => {
        const normalized = (value as string & { toWellFormed?: () => string }).toWellFormed?.() ?? value;
        return origSet(key, normalized);
      });

      const legacyStorage = createLegacyStorageWithoutUpdateMany(backing);
      const originalUpdate = legacyStorage.updateData.bind(legacyStorage);
      let calls = 0;
      vi.spyOn(legacyStorage, 'updateData').mockImplementation(async (key, modifier) => {
        calls += 1;
        if (calls === 2) throw new Error('second write boom');
        return originalUpdate(key, modifier);
      });

      await backing.setItem('k1', JSON.stringify(['before']));
      await backing.setItem('k2', JSON.stringify(['before']));

      await expect(
        runMultiKeyTransaction(legacyStorage, ['k1', 'k2'], () => ({
          k1: ['bad-\uD800-surrogate'],
          k2: ['after'],
        }))
      ).rejects.toThrow('second write boom');

      expect(JSON.parse((await backing.getItem('k1'))!)).toEqual(['before']);
    });

    it('preserves cause when fallback CAS rollback is incomplete', async () => {
      const backing = new MemoryStorageProvider();
      await backing.setItem('k1', JSON.stringify(['a']));
      await backing.setItem('k2', JSON.stringify(['b']));
      const legacyStorage = createLegacyStorageWithoutUpdateMany(backing);

      const originalUpdate = legacyStorage.updateData.bind(legacyStorage);
      let calls = 0;
      vi.spyOn(legacyStorage, 'updateData').mockImplementation(async (key, modifier) => {
        calls += 1;
        if (calls === 2) throw new Error('primary failure');
        if (calls === 3) throw new Error('rollback failure');
        return originalUpdate(key, modifier);
      });

      let caught: unknown;
      try {
        await commitMultiKeyWrites(legacyStorage, [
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
});
