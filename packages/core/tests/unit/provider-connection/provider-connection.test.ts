import { describe, expect, it, vi } from 'vitest'
import {
  CORE_SERVICE_KEYS,
  MemoryStorageProvider,
  PROVIDER_CONNECTIONS_LEGACY_SNAPSHOT_KEY,
  PROVIDER_CONNECTIONS_STORAGE_KEY,
  PROVIDER_CONNECTIONS_SYNC_STAMP_KEY,
  TextAdapterRegistry,
  VIDEO_CREATE_SESSION_KEY,
  VIDEO_MODEL_PREFERENCE,
  compileStoreProjections,
  createConnectionProbeService,
  createImageAdapterRegistry,
  createPreferenceService,
  createProviderConnectionManager,
  createVideoService,
  mapLegacyProviderToFamily,
  migrateLegacyRecordsToStore,
  ProviderBackedImageModelManager,
  ProviderBackedTextModelManager,
  ProviderBackedVideoModelManager,
  resolveEffectiveEndpoint,
  runStorageStartupSafetyCheck,
  verifyMigrationInvariants,
  type ImageModelConfig,
  type ProviderConnection,
  type StoredTextModelConfig,
  type VideoModelConfig,
} from '../../../src'

function makeTextConfig(overrides: Partial<StoredTextModelConfig> & { id: string; providerId: string; modelId: string }): StoredTextModelConfig {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    enabled: overrides.enabled ?? true,
    providerId: overrides.providerId,
    modelId: overrides.modelId,
    providerMeta: overrides.providerMeta ?? {
      id: overrides.providerId,
      name: overrides.providerId,
      requiresApiKey: true,
      defaultBaseURL: overrides.connectionConfig?.baseURL ?? '',
      supportsDynamicModels: true,
    },
    modelMeta: overrides.modelMeta ?? {
      id: overrides.modelId,
      name: overrides.modelId,
      providerId: overrides.providerId,
      capabilities: { supportsTools: true },
      parameterDefinitions: [],
    },
    connectionConfig: overrides.connectionConfig ?? {},
    ...(overrides.paramOverrides ? { paramOverrides: overrides.paramOverrides } : {}),
    ...(overrides.activationState ? { activationState: overrides.activationState } : {}),
  }
}

function makeImageConfig(overrides: Partial<ImageModelConfig> & { id: string; providerId: string; modelId: string }): ImageModelConfig {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id,
    providerId: overrides.providerId,
    modelId: overrides.modelId,
    enabled: overrides.enabled ?? true,
    connectionConfig: overrides.connectionConfig ?? {},
    ...(overrides.paramOverrides ? { paramOverrides: overrides.paramOverrides } : {}),
    ...(overrides.activationState ? { activationState: overrides.activationState } : {}),
    provider: overrides.provider ?? {
      id: overrides.providerId,
      name: overrides.providerId,
      requiresApiKey: true,
      defaultBaseURL: overrides.connectionConfig?.baseURL ?? '',
      supportsDynamicModels: false,
    },
    model: overrides.model ?? {
      id: overrides.modelId,
      name: overrides.modelId,
      providerId: overrides.providerId,
      capabilities: { text2image: true, image2image: true },
      parameterDefinitions: [],
    },
  }
}

describe('provider-connection family catalog & endpoint resolution', () => {
  it('maps cross-modal provider IDs consistently (seedream/ark/byteplus, minimax cn/intl)', () => {
    expect(mapLegacyProviderToFamily('image', 'seedream')).toEqual({
      familyId: 'volcengine-ark',
      region: 'cn',
      adapterId: 'seedream',
    })
    expect(mapLegacyProviderToFamily('video', 'ark')).toEqual({
      familyId: 'volcengine-ark',
      region: 'cn',
      adapterId: 'ark',
    })
    expect(mapLegacyProviderToFamily('video', 'byteplus')).toEqual({
      familyId: 'byteplus',
      region: 'intl',
      adapterId: 'byteplus',
    })
    expect(mapLegacyProviderToFamily('text', 'minimax', 'https://api.minimax.io/v1')).toEqual({
      familyId: 'minimax',
      region: 'intl',
      adapterId: 'minimax',
    })
    expect(mapLegacyProviderToFamily('text', 'minimax', 'https://api.minimaxi.com/v1')).toEqual({
      familyId: 'minimax',
      region: 'cn',
      adapterId: 'minimax',
    })
    expect(mapLegacyProviderToFamily('video', 'minimax', 'https://api.minimax.cn')).toEqual({
      familyId: 'minimax',
      region: 'cn',
      adapterId: 'minimax',
    })
    expect(mapLegacyProviderToFamily('video', 'minimax-intl', 'https://api.minimax.io')).toEqual({
      familyId: 'minimax',
      region: 'intl',
      adapterId: 'minimax-intl',
    })
  })

  it('derives official per-modality endpoints when baseURL is blank and honors modality overrides', () => {
    const dashConn: ProviderConnection = {
      id: 'conn_dashscope',
      familyId: 'dashscope',
      name: 'DashScope',
      enabled: true,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'sk-dash' },
      capabilities: {
        text: { enabled: true, adapterId: 'dashscope', models: [] },
        image: {
          enabled: true,
          adapterId: 'dashscope',
          override: { baseURL: 'https://relay.example.com/dash-img', apiKey: 'sk-img-override' },
          models: [],
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }
    expect(resolveEffectiveEndpoint(dashConn, 'text')).toMatchObject({
      baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      apiKey: 'sk-dash',
      isOfficialBaseURL: true,
    })
    expect(resolveEffectiveEndpoint(dashConn, 'image')).toMatchObject({
      baseURL: 'https://relay.example.com/dash-img',
      apiKey: 'sk-img-override',
      isOfficialBaseURL: false,
    })
  })
})

describe('provider-connection lossless migration & invariants', () => {
  const textRegistry = new TextAdapterRegistry()
  const imageRegistry = createImageAdapterRegistry()

  it('merges same-key cross-modal providers, splits distinct keys/regions/headers, and merges blank placeholders', () => {
    const textModels: Record<string, StoredTextModelConfig | null> = {
      openai: makeTextConfig({
        id: 'openai',
        providerId: 'openai',
        modelId: 'gpt-5.6-terra',
        connectionConfig: { apiKey: 'sk-personal', baseURL: 'https://api.openai.com/v1' },
      }),
      text_openai_work: makeTextConfig({
        id: 'text_openai_work',
        name: 'OpenAI Work',
        providerId: 'openai',
        modelId: 'gpt-6-astra',
        connectionConfig: { apiKey: 'sk-work', baseURL: 'https://api.openai.com/v1' },
      }),
      minimax: makeTextConfig({
        id: 'minimax',
        providerId: 'minimax',
        modelId: 'MiniMax-M4',
        connectionConfig: { apiKey: 'sk-mm-intl', baseURL: 'https://api.minimax.io/v1' },
      }),
      custom_a: makeTextConfig({
        id: 'custom_a',
        name: 'Relay A',
        providerId: 'openai-compatible',
        modelId: 'm1',
        connectionConfig: {
          apiKey: 'sk-relay',
          baseURL: 'https://relay.example.com/v1',
          customHeaders: { 'X-Tenant': 'alpha' },
        },
      }),
      custom_b: makeTextConfig({
        id: 'custom_b',
        name: 'Relay B',
        providerId: 'openai-compatible',
        modelId: 'm2',
        connectionConfig: {
          apiKey: 'sk-relay',
          baseURL: 'https://relay.example.com/v1',
        },
      }),
      deleted_builtin: null,
    }

    const imageModels: Record<string, ImageModelConfig | null> = {
      'image-openai-gpt': makeImageConfig({
        id: 'image-openai-gpt',
        providerId: 'openai',
        modelId: 'gpt-image-2.5-flare',
        connectionConfig: { apiKey: 'sk-personal', baseURL: 'https://api.openai.com/v1' },
      }),
      'image-seedream': makeImageConfig({
        id: 'image-seedream',
        providerId: 'seedream',
        modelId: 'doubao-seedream-5-5-261028',
        connectionConfig: { apiKey: 'sk-ark-cn', baseURL: 'https://ark.cn-beijing.volces.com/api/v3' },
      }),
      'image-dashscope': makeImageConfig({
        id: 'image-dashscope',
        providerId: 'dashscope',
        modelId: 'qwen-image-3.0-pro',
        enabled: false,
        connectionConfig: { apiKey: '', baseURL: 'https://dashscope.aliyuncs.com' },
      }),
      'image-deleted': null,
    }
    textModels.dashscope = makeTextConfig({
      id: 'dashscope',
      providerId: 'dashscope',
      modelId: 'qwen3.8-flash',
      connectionConfig: { apiKey: 'sk-dash', baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1' },
    })

    const videoModels: VideoModelConfig[] = [
      {
        id: 'seedance',
        providerId: 'ark',
        name: 'Volcengine Ark',
        modelId: 'doubao-seedance-2-0-fast-260128',
        baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
        apiKey: 'sk-ark-cn',
        enabled: true,
      },
      {
        id: 'bp-1',
        providerId: 'byteplus',
        name: 'BytePlus',
        modelId: 'dreamina-seedance-2-0-fast-260128',
        baseURL: 'https://ark.ap-southeast.bytepluses.com/api/v3',
        apiKey: 'sk-bp-usd',
        enabled: true,
      },
      {
        id: 'mm-cn-vid',
        providerId: 'minimax',
        name: 'MiniMax CN Video',
        modelId: 'MiniMax-H3-Lite',
        baseURL: 'https://api.minimax.cn',
        apiKey: 'sk-mm-cn',
        enabled: true,
      },
      {
        id: 'mm-intl-vid',
        providerId: 'minimax-intl',
        name: 'MiniMax Global Video',
        modelId: 'MiniMax-H3-Lite',
        baseURL: 'https://api.minimax.io',
        apiKey: 'sk-mm-intl',
        enabled: true,
      },
    ]

    const { store } = migrateLegacyRecordsToStore({
      textModels,
      imageModels,
      videoModels,
      textRegistry,
      imageRegistry,
      now: 1700000000000,
    })

    const invariant = verifyMigrationInvariants(
      { textModels, imageModels, videoModels },
      store,
      textRegistry,
      imageRegistry,
    )
    expect(invariant.ok).toBe(true)
    expect(invariant.errors).toEqual([])

    const conns = Object.values(store.connections).filter((c): c is ProviderConnection => c !== null)

    // seedream + ark merged into 1 volcengine-ark connection; byteplus stays separate
    const arkConns = conns.filter((c) => c.familyId === 'volcengine-ark')
    expect(arkConns).toHaveLength(1)
    expect(arkConns[0].capabilities.image?.models[0].legacyConfigId).toBe('image-seedream')
    expect(arkConns[0].capabilities.video?.models[0].legacyConfigId).toBe('seedance')
    expect(conns.filter((c) => c.familyId === 'byteplus')).toHaveLength(1)

    // OpenAI personal merged text+image, OpenAI work split into separate connection
    const openaiConns = conns.filter((c) => c.familyId === 'openai')
    expect(openaiConns).toHaveLength(2)
    const personal = openaiConns.find((c) => c.auth.apiKey === 'sk-personal')!
    expect(personal.capabilities.text?.models.map((m) => m.legacyConfigId)).toEqual(['openai'])
    expect(personal.capabilities.image?.models.map((m) => m.legacyConfigId)).toEqual(['image-openai-gpt'])

    // MiniMax intl merged text + video; MiniMax CN video stayed separate
    const mmConns = conns.filter((c) => c.familyId === 'minimax')
    expect(mmConns).toHaveLength(2)
    const mmIntl = mmConns.find((c) => c.region === 'intl')!
    expect(mmIntl.capabilities.text?.models[0].legacyConfigId).toBe('minimax')
    expect(mmIntl.capabilities.video?.models[0].legacyConfigId).toBe('mm-intl-vid')

    // Custom endpoints with differing customHeaders did NOT merge
    const customConns = conns.filter((c) => c.familyId === 'openai-compatible')
    expect(customConns).toHaveLength(2)

    // Blank dashscope image placeholder attached to configured dashscope connection (disabled)
    const dashConns = conns.filter((c) => c.familyId === 'dashscope')
    expect(dashConns).toHaveLength(1)
    expect(dashConns[0].capabilities.image?.models[0].legacyConfigId).toBe('image-dashscope')
    expect(dashConns[0].capabilities.image?.models[0].enabled).toBe(false)

    // Tombstones preserved in compiled projections
    const proj = compileStoreProjections(store, textRegistry, imageRegistry)
    expect(proj.textModels.deleted_builtin).toBeNull()
    expect(proj.imageModels['image-deleted']).toBeNull()
  })
})

describe('ProviderConnectionManager, facades, sync reconciliation, probes & startup safety', () => {
  it('migrates, captures snapshot once, syncs projections, reconciles external legacy writes, and isolates facade overrides', async () => {
    const storage = new MemoryStorageProvider()
    const textRegistry = new TextAdapterRegistry()
    const imageRegistry = createImageAdapterRegistry()

    await storage.setItem(
      CORE_SERVICE_KEYS.MODELS,
      JSON.stringify({
        openai: makeTextConfig({
          id: 'openai',
          providerId: 'openai',
          modelId: 'gpt-5.6-terra',
          connectionConfig: { apiKey: 'sk-shared', baseURL: 'https://api.openai.com/v1' },
        }),
      }),
    )
    await storage.setItem(
      CORE_SERVICE_KEYS.IMAGE_MODELS,
      JSON.stringify({
        'image-openai-gpt': makeImageConfig({
          id: 'image-openai-gpt',
          providerId: 'openai',
          modelId: 'gpt-image-2.5-flare',
          connectionConfig: { apiKey: 'sk-shared', baseURL: 'https://api.openai.com/v1' },
        }),
      }),
    )

    const manager = createProviderConnectionManager(storage, { textRegistry, imageRegistry })
    await manager.ensureInitialized()

    expect(await storage.getItem(PROVIDER_CONNECTIONS_STORAGE_KEY)).toBeTruthy()
    expect(await storage.getItem(PROVIDER_CONNECTIONS_SYNC_STAMP_KEY)).toBeTruthy()
    expect(await storage.getItem(PROVIDER_CONNECTIONS_LEGACY_SNAPSHOT_KEY)).toBeTruthy()

    const list = await manager.listConnections()
    expect(list).toHaveLength(1)
    expect(list[0].familyId).toBe('openai')

    // Facade update on a shared connection isolates text apiKey into modality override without hurting image
    const textFacade = new ProviderBackedTextModelManager(manager, textRegistry)
    const imageFacade = new ProviderBackedImageModelManager(manager, imageRegistry)
    await textFacade.updateModel('openai', {
      connectionConfig: { apiKey: 'sk-text-only', baseURL: 'https://api.openai.com/v1' },
    })
    expect((await textFacade.getModel('openai'))?.connectionConfig.apiKey).toBe('sk-text-only')
    expect((await imageFacade.getConfig('image-openai-gpt'))?.connectionConfig?.apiKey).toBe('sk-shared')

    // External legacy write (simulating old MCP or older app) is auto-reconciled via sync stamp
    await storage.setItem(
      `pref:${VIDEO_MODEL_PREFERENCE}`,
      JSON.stringify([
        {
          id: 'seedance',
          providerId: 'ark',
          name: 'Ark External',
          modelId: 'doubao-seedance-2-0-fast-260128',
          baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
          apiKey: 'sk-ext-ark',
          enabled: true,
        },
      ]),
    )
    const afterExternal = await manager.listConnections()
    expect(afterExternal.some((c) => c.familyId === 'volcengine-ark')).toBe(true)

    // Active video task blocks changing endpoint/key
    await storage.setItem(
      `pref:${VIDEO_CREATE_SESSION_KEY}`,
      JSON.stringify({ runs: [{ configId: 'seedance', status: 'running' }] }),
    )
    const videoFacade = new ProviderBackedVideoModelManager(manager)
    const currentVideo = await videoFacade.getConfig('seedance')
    await expect(
      videoFacade.saveConfig({ ...currentVideo, apiKey: 'sk-changed' }, currentVideo),
    ).rejects.toThrow('video.error.configInUse')

    // Startup safety check removes corrupt provider-connections/v1 so next init rebuilds losslessly
    await storage.setItem(PROVIDER_CONNECTIONS_STORAGE_KEY, '{corrupt-json')
    const repair = await runStorageStartupSafetyCheck(storage)
    expect(repair.actions.some((a) => a.key === PROVIDER_CONNECTIONS_STORAGE_KEY)).toBe(true)
    expect(await storage.getItem(PROVIDER_CONNECTIONS_STORAGE_KEY)).toBeNull()

    const rebuilt = createProviderConnectionManager(storage, { textRegistry, imageRegistry })
    await rebuilt.ensureInitialized()
    expect((await rebuilt.listConnections()).some((c) => c.familyId === 'volcengine-ark')).toBe(true)
  })

  it('probes draft connections purely in memory (models-list + video draft fallback)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ items: [] }),
      text: async () => JSON.stringify({ items: [] }),
    })
    const storage = new MemoryStorageProvider()
    const preferences = createPreferenceService(storage)
    const videoService = createVideoService(preferences, fetchMock as unknown as typeof fetch)
    const llmService = {
      testConnection: vi.fn().mockResolvedValue(undefined),
      fetchModelList: vi.fn().mockResolvedValue([{ value: 'gpt-5.6-terra', label: 'GPT-5.6' }]),
    }

    const probe = createConnectionProbeService({ llmService, videoService })

    // Connection-level probe uses zero-cost dynamic model list when supported
    const openaiDraft: ProviderConnection = {
      id: 'draft_openai',
      familyId: 'openai',
      name: 'OpenAI Draft',
      enabled: false,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'sk-draft' },
      capabilities: {
        text: {
          enabled: true,
          adapterId: 'openai',
          models: [{ legacyConfigId: 'openai', modelId: 'gpt-5.6-terra', enabled: true }],
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }
    const connProbe = await probe.testConnectionDraft(openaiDraft)
    expect(connProbe.ok).toBe(true)
    expect(connProbe.probeMode).toBe('models-list')
    expect(connProbe.discoveredModelCount).toBe(1)
    expect(llmService.testConnection).not.toHaveBeenCalled()

    // Video-only draft falls back to videoService.testConnectionDraft without saving to storage
    const arkDraft: ProviderConnection = {
      id: 'draft_ark',
      familyId: 'volcengine-ark',
      name: 'Ark Draft',
      enabled: false,
      region: 'cn',
      authKind: 'api-key',
      auth: { apiKey: 'sk-ark-draft' },
      capabilities: {
        video: {
          enabled: true,
          adapterId: 'ark',
          models: [{ legacyConfigId: 'seedance', modelId: 'doubao-seedance-2-0-fast-260128', enabled: true }],
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }
    const videoProbe = await probe.testConnectionDraft(arkDraft)
    expect(videoProbe.ok).toBe(true)
    expect(videoProbe.probeMode).toBe('modality-fallback')
    expect(await storage.getItem(`pref:${VIDEO_MODEL_PREFERENCE}`)).toBeNull()

    // Modality probe without explicit modelId prefers defaultModelId over index 0
    const multiTextDraft: ProviderConnection = {
      ...openaiDraft,
      capabilities: {
        text: {
          enabled: true,
          adapterId: 'openai',
          defaultModelId: 'gpt-5.6-luna',
          models: [
            { legacyConfigId: 'oa_1', modelId: 'gpt-5.6-terra', enabled: true },
            { legacyConfigId: 'oa_2', modelId: 'gpt-5.6-luna', enabled: true },
          ],
        },
      },
    }
    const modalityProbe = await probe.testModalityDraft(multiTextDraft, 'text')
    expect(modalityProbe.ok).toBe(true)
    expect(llmService.testConnection).toHaveBeenCalledWith(
      'oa_2',
      expect.objectContaining({ modelId: 'gpt-5.6-luna' }),
    )
  })
})
