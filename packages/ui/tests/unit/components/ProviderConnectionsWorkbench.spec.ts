import { describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import ProviderConnectionsWorkbench from '../../../src/components/provider-models/ProviderConnectionsWorkbench.vue'
import type { ProviderConnection } from '@prompt-optimizer/core'

vi.mock('../../../src/composables/ui/useToast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  }),
}))

vi.mock('../../../src/composables/ui/useWorkspaceLayout', () => ({
  useWorkspaceLayout: () => ({
    isCompact: ref(false),
  }),
}))

vi.mock('../../../src/utils/local-model-discovery', () => ({
  discoverChromeBuiltIn: vi.fn().mockResolvedValue(null),
  normalizeLocalServiceAddress: (url: string) => url.replace(/\/v1\/?$/, ''),
}))

vi.mock('@prompt-optimizer/core', async () => {
  const actual = await vi.importActual<typeof import('@prompt-optimizer/core')>('@prompt-optimizer/core')
  return {
    ...actual,
    discoverLocalServices: vi.fn().mockResolvedValue([]),
  }
})

function makeArkConnection(): ProviderConnection {
  return {
    id: 'conn_volcengine_ark_cn',
    familyId: 'volcengine-ark',
    name: 'Volcengine Ark',
    enabled: true,
    region: 'cn',
    authKind: 'api-key',
    auth: { apiKey: 'sk-ark-test' },
    capabilities: {
      image: {
        modality: 'image',
        enabled: true,
        adapterId: 'seedream',
        defaultModelId: 'doubao-seedream-5-5-261028',
        models: [
          {
            legacyConfigId: 'image-seedream',
            modelId: 'doubao-seedream-5-5-261028',
            displayName: 'Seedream 5.5',
            enabled: true,
          },
        ],
      },
      video: {
        modality: 'video',
        enabled: true,
        adapterId: 'ark',
        defaultModelId: 'doubao-seedance-2-0-fast-260128',
        models: [
          {
            legacyConfigId: 'seedance',
            modelId: 'doubao-seedance-2-0-fast-260128',
            displayName: 'Seedance 2.0 Fast',
            enabled: true,
          },
        ],
      },
    },
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('ProviderConnectionsWorkbench', () => {
  it('renders unified multi-modal connection editor and triggers pure-memory draft probes', async () => {
    const conn = makeArkConnection()
    const saveConnection = vi.fn(async (c: ProviderConnection) => c)
    const testConnectionDraft = vi.fn(async () => ({
      ok: true,
      probeMode: 'modality-fallback' as const,
      latencyMs: 42,
    }))
    const testModalityDraft = vi.fn(async (_draft: ProviderConnection, modality: 'text' | 'image' | 'video') => ({
      modality,
      ok: true,
      latencyMs: 31,
    }))

    const services = ref({
      providerConnectionManager: {
        ensureInitialized: vi.fn().mockResolvedValue(undefined),
        listConnections: vi.fn().mockResolvedValue([conn]),
        saveConnection,
        deleteConnection: vi.fn(),
        setConnectionEnabled: vi.fn(),
        cloneConnection: vi.fn(),
      },
      connectionProbeService: {
        testConnectionDraft,
        testModalityDraft,
      },
      textAdapterRegistry: { getStaticModels: () => [] },
      imageAdapterRegistry: { getStaticModels: () => [] },
      llmService: { fetchModelList: vi.fn().mockResolvedValue([]) },
      imageService: { getDynamicModels: vi.fn().mockResolvedValue([]) },
    })

    const wrapper = mount(ProviderConnectionsWorkbench, {
      props: { active: true },
      global: {
        provide: { services },
      },
    })

    await flushPromises()

    expect(wrapper.find('[data-testid="provider-connection-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="provider-connection-editor"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="modality-card-image"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="modality-card-video"]').exists()).toBe(true)

    await wrapper.find('[data-testid="provider-test-connection"]').trigger('click')
    await flushPromises()
    expect(testConnectionDraft).toHaveBeenCalledTimes(1)

    await wrapper.find('[data-testid="test-modality-video"]').trigger('click')
    await flushPromises()
    expect(testModalityDraft).toHaveBeenCalledWith(expect.objectContaining({ id: conn.id }), 'video', undefined)

    // Edit connection name and save
    const nameInput = wrapper.find('[data-testid="provider-connection-name"] input')
    await nameInput.setValue('Ark Production')
    await flushPromises()
    await wrapper.find('[data-testid="provider-save-connection"]').trigger('click')
    await flushPromises()

    expect(saveConnection).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ark Production' }))
  })
})
