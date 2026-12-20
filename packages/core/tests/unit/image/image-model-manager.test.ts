import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CORE_SERVICE_KEYS } from '../../../src/constants/storage-keys'
import { ImageAdapterRegistry } from '../../../src/services/image/adapters/registry'
import { getDefaultImageModels } from '../../../src/services/image-model/defaults'
import { ImageModelManager } from '../../../src/services/image-model/manager'
import type { ImageModelConfig } from '../../../src/services/image/types'
import { MemoryStorageProvider } from '../../../src/services/storage/memoryStorageProvider'
import type { IStorageProvider } from '../../../src/services/storage/types'

describe('ImageModelManager initialization behavior', () => {
  let storageProvider: IStorageProvider
  let registry: ImageAdapterRegistry
  let modelManager: ImageModelManager

  beforeEach(async () => {
    storageProvider = new MemoryStorageProvider()
    registry = new ImageAdapterRegistry()
    await storageProvider.clearAll()
    modelManager = new ImageModelManager(storageProvider, registry)
  })

  afterEach(async () => {
    await storageProvider.clearAll()
  })

  it('should auto-enable cloudflare when missing required connection fields become available from env', async () => {
    const originalCloudflareToken = process.env.VITE_CF_API_TOKEN
    const originalCloudflareAccountId = process.env.VITE_CF_ACCOUNT_ID
    process.env.VITE_CF_API_TOKEN = 'env_cloudflare_token'
    process.env.VITE_CF_ACCOUNT_ID = 'env_cloudflare_account'

    try {
      await modelManager.ensureInitialized()
      const existing = await modelManager.getConfig('image-cloudflare-flux-klein')
      expect(existing).toBeDefined()

      const storedCloudflare: ImageModelConfig = {
        ...existing!,
        enabled: false,
        connectionConfig: {
          ...existing!.connectionConfig,
          apiKey: '',
          accountId: ''
        }
      }

      await storageProvider.setItem(
        CORE_SERVICE_KEYS.IMAGE_MODELS,
        JSON.stringify({ 'image-cloudflare-flux-klein': storedCloudflare })
      )

      const reloadedManager = new ImageModelManager(storageProvider, new ImageAdapterRegistry())
      await reloadedManager.ensureInitialized()
      const reloaded = await reloadedManager.getConfig('image-cloudflare-flux-klein')

      expect(reloaded?.enabled).toBe(true)
      expect(reloaded?.connectionConfig?.apiKey).toBe('env_cloudflare_token')
      expect(reloaded?.connectionConfig?.accountId).toBe('env_cloudflare_account')
    } finally {
      if (originalCloudflareToken === undefined) {
        delete process.env.VITE_CF_API_TOKEN
      } else {
        process.env.VITE_CF_API_TOKEN = originalCloudflareToken
      }

      if (originalCloudflareAccountId === undefined) {
        delete process.env.VITE_CF_ACCOUNT_ID
      } else {
        process.env.VITE_CF_ACCOUNT_ID = originalCloudflareAccountId
      }
    }
  })

  it('should refresh stored static model metadata to the latest adapter capabilities', async () => {
    await modelManager.ensureInitialized()
    const existing = getDefaultImageModels(registry, () => '')['image-seedream']
    await storageProvider.setItem(CORE_SERVICE_KEYS.IMAGE_MODELS, JSON.stringify({ [existing.id]: existing }))

    const storedSeedream: ImageModelConfig = {
      ...existing!,
      model: {
        ...existing!.model,
        capabilities: {
          ...existing!.model.capabilities,
          multiImage: false
        }
      }
    }

    await storageProvider.setItem(
      CORE_SERVICE_KEYS.IMAGE_MODELS,
      JSON.stringify({ 'image-seedream': storedSeedream })
    )

    const reloadedManager = new ImageModelManager(storageProvider, new ImageAdapterRegistry())
    const reloaded = await reloadedManager.getConfig('image-seedream')

    expect(reloaded?.model.capabilities.multiImage).toBe(true)
  })

  it('should migrate exact legacy builtin image model ids', async () => {
    await modelManager.ensureInitialized()
    const presets = getDefaultImageModels(registry, () => '')
    const defaults = {
      openrouter: presets['image-openrouter-nanobanana'],
      gemini: presets['image-gemini-nanobanana'],
      openai: presets['image-openai-gpt'],
      dashscope: presets['image-dashscope'],
      seedream: presets['image-seedream'],
      grok: presets['image-grok-imagine'],
    }

    await storageProvider.setItem(CORE_SERVICE_KEYS.IMAGE_MODELS, JSON.stringify({
      'image-openrouter-nanobanana': {
        ...defaults.openrouter,
        modelId: 'google/gemini-2.5-flash-image',
        model: { ...defaults.openrouter!.model, id: 'google/gemini-2.5-flash-image' }
      },
      'image-gemini-nanobanana': {
        ...defaults.gemini,
        modelId: 'gemini-2.5-flash-image',
        model: { ...defaults.gemini!.model, id: 'gemini-2.5-flash-image' }
      },
      'image-openai-gpt': {
        ...defaults.openai,
        modelId: 'gpt-image-2',
        model: { ...defaults.openai!.model, id: 'gpt-image-2' }
      },
      'image-dashscope': {
        ...defaults.dashscope,
        modelId: 'qwen-image-2.0',
        model: { ...defaults.dashscope!.model, id: 'qwen-image-2.0' }
      },
      'image-seedream': {
        ...defaults.seedream,
        modelId: 'doubao-seedream-4-0-250828',
        model: { ...defaults.seedream!.model, id: 'doubao-seedream-4-0-250828' },
        paramOverrides: {
          size: '4K',
          sequential_image_generation: 'disabled',
          response_format: 'b64_json',
          watermark: false
        }
      },
      'image-seedream-50-lite': {
        ...defaults.seedream,
        id: 'image-seedream-50-lite',
        name: 'Doubao Seedream 5.0 Lite',
        modelId: 'doubao-seedream-5-0-lite-260128',
        model: { ...defaults.seedream!.model, id: 'doubao-seedream-5-0-lite-260128' },
        paramOverrides: {
          size: '2048x2048',
          output_format: 'webp',
          tools: []
        }
      },
      'image-grok-imagine': {
        ...defaults.grok,
        modelId: 'grok-imagine-image-quality',
        model: { ...defaults.grok!.model, id: 'grok-imagine-image-quality' }
      }
    }))

    const reloadedManager = new ImageModelManager(storageProvider, new ImageAdapterRegistry())
    await reloadedManager.ensureInitialized()

    expect((await reloadedManager.getConfig('image-openrouter-nanobanana'))?.modelId).toBe('google/gemini-3.1-flash-image')
    expect((await reloadedManager.getConfig('image-gemini-nanobanana'))?.modelId).toBe('gemini-3.1-flash-image')
    expect((await reloadedManager.getConfig('image-openai-gpt'))?.modelId).toBe('gpt-image-2.5-flare')
    expect((await reloadedManager.getConfig('image-dashscope'))?.modelId).toBe('qwen-image-3.0-pro')
    const migratedSeedream = await reloadedManager.getConfig('image-seedream')
    expect(migratedSeedream?.modelId).toBe('doubao-seedream-5-5-261028')
    expect(migratedSeedream?.paramOverrides).toEqual({ size: '2K', watermark: false })

    const migratedSeedreamLite = await reloadedManager.getConfig('image-seedream-50-lite')
    expect(migratedSeedreamLite?.modelId).toBe('doubao-seedream-5-0-flash-260915')
    expect(migratedSeedreamLite?.name).toBe('Doubao Seedream 5.0 Flash')
    expect(migratedSeedreamLite?.paramOverrides).toEqual({ size: '2048x2048', watermark: false })
    expect((await reloadedManager.getConfig('image-grok-imagine'))?.modelId).toBe('grok-imagine-image-2.0')
  })

  it('should refresh embedded provider and model metadata when providerId/modelId are updated directly', async () => {
    await modelManager.ensureInitialized()
    const existing = getDefaultImageModels(registry, () => '')['image-seedream']
    await storageProvider.setItem(CORE_SERVICE_KEYS.IMAGE_MODELS, JSON.stringify({ [existing.id]: existing }))
    expect(existing?.providerId).toBe('seedream')

    await modelManager.updateConfig(existing!.id, {
      providerId: 'openai',
      modelId: 'gpt-image-2',
      connectionConfig: {
        apiKey: 'openai-key',
        baseURL: 'https://api.openai.com/v1'
      }
    })

    const updated = await modelManager.getConfig(existing!.id)

    expect(updated?.providerId).toBe('openai')
    expect(updated?.provider.id).toBe('openai')
    expect(updated?.modelId).toBe('gpt-image-2')
    expect(updated?.model.id).toBe('gpt-image-2')
    expect(updated?.model.providerId).toBe('openai')
  })

  it('should add configs from identity fields without UI-provided metadata snapshots', async () => {
    await modelManager.addConfig({
      id: 'image-identity-only',
      name: 'Identity Only',
      providerId: 'openai',
      modelId: 'gpt-image-2',
      enabled: true,
      connectionConfig: {
        apiKey: 'openai-key',
        baseURL: 'https://api.openai.com/v1'
      },
      paramOverrides: {}
    })

    const stored = await modelManager.getConfig('image-identity-only')

    expect(stored?.providerId).toBe('openai')
    expect(stored?.provider.id).toBe('openai')
    expect(stored?.modelId).toBe('gpt-image-2')
    expect(stored?.model.id).toBe('gpt-image-2')
    expect(stored?.model.providerId).toBe('openai')
  })

  it('should import identity-only configs and export resolved snapshots', async () => {
    await modelManager.importData([{
      id: 'image-import-identity-only',
      name: 'Image Import Identity Only',
      providerId: 'openai',
      modelId: 'gpt-image-2',
      enabled: true,
      connectionConfig: {
        apiKey: 'openai-key',
        baseURL: 'https://api.openai.com/v1'
      },
      paramOverrides: {}
    }])

    const exported = await modelManager.exportData()
    const imported = exported.find(config => config.id === 'image-import-identity-only')

    expect(imported?.providerId).toBe('openai')
    expect(imported?.provider.id).toBe('openai')
    expect(imported?.modelId).toBe('gpt-image-2')
    expect(imported?.model.id).toBe('gpt-image-2')
    expect(imported?.model.providerId).toBe('openai')
  })

  it('should reject invalid import entries before changing earlier configs', async () => {
    const valid = {
      id: 'not-written', name: 'Valid', providerId: 'openai', modelId: 'gpt-image-2',
      enabled: false, connectionConfig: {}, paramOverrides: {},
    }
    const before = await modelManager.exportData()
    expect(await modelManager.validateData([valid, { ...valid, id: 'broken', name: '' }])).toBe(false)
    await expect(modelManager.importData([valid, { ...valid, id: 'broken', name: '' }]))
      .rejects.toThrow('Invalid image model configuration at index 1')
    expect(await modelManager.exportData()).toEqual(before)
  })

  it('should propagate image model storage failures', async () => {
    const valid = {
      id: 'write-failed', name: 'Valid', providerId: 'openai', modelId: 'gpt-image-2',
      enabled: false, connectionConfig: {}, paramOverrides: {},
    }
    vi.spyOn(storageProvider, 'updateData').mockRejectedValueOnce(new Error('Storage write failed'))
    await expect(modelManager.importData([valid])).rejects.toThrow('Failed to import 1 image model configurations')
    expect(await modelManager.getConfig(valid.id)).toBeNull()
  })

  it('should infer identity from legacy provider/model snapshots on read', async () => {
    await modelManager.ensureInitialized()
    const existing = getDefaultImageModels(registry, () => '')['image-seedream']
    await storageProvider.setItem(CORE_SERVICE_KEYS.IMAGE_MODELS, JSON.stringify({ [existing.id]: existing }))

    const legacySnapshot = {
      ...existing!,
      providerId: undefined,
      modelId: undefined
    }

    await storageProvider.setItem(
      CORE_SERVICE_KEYS.IMAGE_MODELS,
      JSON.stringify({ 'legacy-image-snapshot': legacySnapshot })
    )

    const restored = await modelManager.getConfig('legacy-image-snapshot')

    expect(restored?.providerId).toBe(existing?.provider.id)
    expect(restored?.modelId).toBe(existing?.model.id)
    expect(restored?.provider.id).toBe(existing?.provider.id)
    expect(restored?.model.providerId).toBe(existing?.provider.id)
  })

  it('should export legacy provider/model snapshots with repaired identity fields', async () => {
    await modelManager.ensureInitialized()
    const existing = getDefaultImageModels(registry, () => '')['image-seedream']
    await storageProvider.setItem(CORE_SERVICE_KEYS.IMAGE_MODELS, JSON.stringify({ [existing.id]: existing }))

    const legacySnapshot = {
      ...existing!,
      providerId: undefined,
      modelId: undefined
    }

    await storageProvider.setItem(
      CORE_SERVICE_KEYS.IMAGE_MODELS,
      JSON.stringify({ 'legacy-image-export': legacySnapshot })
    )

    const exported = await modelManager.exportData()
    const repaired = exported.find(config => config.id === 'legacy-image-export')

    expect(repaired?.providerId).toBe(existing?.provider.id)
    expect(repaired?.modelId).toBe(existing?.model.id)
    expect(repaired?.provider.id).toBe(existing?.provider.id)
    expect(repaired?.model.providerId).toBe(existing?.provider.id)
  })
})
