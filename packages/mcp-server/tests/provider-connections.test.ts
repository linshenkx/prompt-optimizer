import { describe, expect, it } from 'vitest'
import { createProductBusiness, productBusinessCatalog } from '@prompt-optimizer/core/bridge-protocol'
import {
  CORE_SERVICE_KEYS,
  MemoryStorageProvider,
  VIDEO_MODEL_PREFERENCE,
  type ProviderConnection,
} from '@prompt-optimizer/core'

class TestBusinessStorage extends MemoryStorageProvider {
  private readonly raw = new Map<string, string>()

  override async getItem(key: string): Promise<string | null> {
    return this.raw.get(key) ?? null
  }
  override async setItem(key: string, value: string): Promise<void> {
    this.raw.set(key, value)
  }
  override async removeItem(key: string): Promise<void> {
    this.raw.delete(key)
  }
  async getAllEntries(): Promise<Array<[string, string]>> {
    return [...this.raw.entries()]
  }
  async withWriteTransaction<T>(modifier: (tx: {
    getItem(key: string): string | null
    setItem(key: string, value: string): void
    removeItem(key: string): void
  }) => T): Promise<T> {
    const backup = new Map(this.raw)
    try {
      return modifier({
        getItem: (k) => this.raw.get(k) ?? null,
        setItem: (k, v) => { this.raw.set(k, v) },
        removeItem: (k) => { this.raw.delete(k) },
      })
    } catch (error) {
      this.raw.clear()
      for (const [k, v] of backup) this.raw.set(k, v)
      throw error
    }
  }
}

describe('MCP providerConnections domain', () => {
  it('exposes providerConnections in po_catalog, redacts secrets on po_query, and syncs legacy projections on po_mutate', async () => {
    const catalog = productBusinessCatalog('providerConnections')
    expect(catalog.operations.map((o) => o.operation)).toEqual(
      expect.arrayContaining(['listConnections', 'getConnection', 'saveConnection', 'setConnectionEnabled', 'deleteConnection', 'cloneConnection']),
    )

    const storage = new TestBusinessStorage()
    await storage.setItem(
      CORE_SERVICE_KEYS.IMAGE_MODELS,
      JSON.stringify({
        'image-seedream': {
          id: 'image-seedream',
          name: 'Seedream',
          providerId: 'seedream',
          modelId: 'doubao-seedream-5-5-261028',
          enabled: true,
          connectionConfig: { apiKey: 'sk-super-secret-ark', baseURL: 'https://ark.cn-beijing.volces.com/api/v3' },
          provider: { id: 'seedream', name: 'Seedream', requiresApiKey: true, defaultBaseURL: 'https://ark.cn-beijing.volces.com/api/v3', supportsDynamicModels: false },
          model: { id: 'doubao-seedream-5-5-261028', name: 'Seedream 5.5', providerId: 'seedream', capabilities: { text2image: true, image2image: true }, parameterDefinitions: [] },
        },
      }),
    )
    await storage.setItem(
      `pref:${VIDEO_MODEL_PREFERENCE}`,
      JSON.stringify([
        {
          id: 'seedance',
          providerId: 'ark',
          name: 'Ark Video',
          modelId: 'doubao-seedance-2-0-fast-260128',
          baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
          apiKey: 'sk-super-secret-ark',
          enabled: true,
        },
      ]),
    )

    const business = createProductBusiness(storage as any, 'test-source', {
      owner: { id: 'owner-1', isGone: () => false },
    })

    // Read-only query merges seedream + ark and redacts secrets
    const queryRes = (await business.call('po_desktop_query', {
      domain: 'providerConnections',
      operation: 'listConnections',
      arguments: [],
    }, true)) as { revision: string; result: Array<Record<string, unknown>> }

    expect(queryRes.result).toHaveLength(1)
    expect(queryRes.result[0].familyId).toBe('volcengine-ark')
    expect(queryRes.result[0].auth).toBe('[REDACTED]')
    expect(JSON.stringify(queryRes.result)).not.toContain('sk-super-secret-ark')

    // Mutate via providerConnections.saveConnection and verify legacy shadow projection updates
    const nextConn: ProviderConnection = {
      id: 'conn_openai_mcp',
      familyId: 'openai',
      name: 'OpenAI MCP',
      enabled: true,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'sk-mcp-openai' },
      capabilities: {
        text: {
          modality: 'text',
          enabled: true,
          adapterId: 'openai',
          defaultModelId: 'gpt-5.6-terra',
          models: [{ legacyConfigId: 'openai', modelId: 'gpt-5.6-terra', displayName: 'OpenAI MCP', enabled: true }],
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }

    const mutateRes = (await business.call('po_desktop_mutate', {
      domain: 'providerConnections',
      operation: 'saveConnection',
      arguments: [nextConn],
      expectedRevision: queryRes.revision,
      requestKey: 'req-save-openai-1',
    })) as { revision: string; result: Record<string, unknown> }

    expect(mutateRes.result.auth).toBe('[REDACTED]')
    expect(JSON.stringify(mutateRes.result)).not.toContain('sk-mcp-openai')

    // Legacy models query immediately sees the projected OpenAI model!
    const legacyText = (await business.call('po_desktop_query', {
      domain: 'models',
      operation: 'getAllModels',
      arguments: [],
    }, true)) as { result: Array<{ id: string; enabled: boolean }> }

    expect(legacyText.result.some((m) => m.id === 'openai' && m.enabled)).toBe(true)
  })
})
