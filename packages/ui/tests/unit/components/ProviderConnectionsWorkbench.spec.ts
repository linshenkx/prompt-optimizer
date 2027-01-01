import { describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { NDialogProvider, NMessageProvider } from 'naive-ui'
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
    fetchLocalServiceModels: vi.fn().mockResolvedValue([
      { value: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5' },
      { value: 'gpt-5.4', label: 'GPT-5.4' },
    ]),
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
  it('renders unified multi-modal connection editor, supports inline params & image test preview, and triggers draft probes', async () => {
    const conn = makeArkConnection()
    const saveConnection = vi.fn(async (c: ProviderConnection) => c)
    const testConnectionDraft = vi.fn(async () => ({
      ok: true,
      probeMode: 'modality-fallback' as const,
      latencyMs: 42,
    }))
    const testModalityDraft = vi.fn(async (_draft: ProviderConnection, modality: 'text' | 'image' | 'video', modelId?: string) => ({
      modality,
      ok: true,
      latencyMs: 31,
      ...(modality === 'image'
        ? {
            imagePreview: {
              images: [{ b64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', mimeType: 'image/png' }],
              metadata: { providerId: 'seedream', modelId: modelId || 'doubao-seedream-5-5-261028', configId: 'image-seedream' },
            },
          }
        : {}),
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
      textAdapterRegistry: {
        getStaticModels: () => [],
        getAdapter: () => ({ getModels: () => [], buildDefaultModel: (id: string) => ({ id, name: id, parameterDefinitions: [] }) }),
      },
      imageAdapterRegistry: {
        getStaticModels: () => [{
          id: 'doubao-seedream-5-5-261028',
          name: 'Seedream 5.5',
          capabilities: { text2image: true, image2image: true },
          parameterDefinitions: [{ name: 'size', labelKey: 'params.size.label', type: 'string', allowedValues: ['1024x1024'] }],
        }],
        getAdapter: () => ({
          getModels: () => [{
            id: 'doubao-seedream-5-5-261028',
            name: 'Seedream 5.5',
            capabilities: { text2image: true, image2image: true },
            parameterDefinitions: [{ name: 'size', labelKey: 'params.size.label', type: 'string', allowedValues: ['1024x1024'] }],
          }],
          buildDefaultModel: (id: string) => ({ id, name: id, parameterDefinitions: [] }),
        }),
      },
      llmService: { fetchModelList: vi.fn().mockResolvedValue([]) },
      imageService: { getDynamicModels: vi.fn().mockResolvedValue([]) },
    })

    const Host = defineComponent({
      render: () =>
        h(NMessageProvider, null, {
          default: () =>
            h(NDialogProvider, null, {
              default: () => h(ProviderConnectionsWorkbench, { active: true }),
            }),
        }),
    })

    const wrapper = mount(Host, {
      global: {
        provide: { services },
      },
    })

    await flushPromises()

    expect(wrapper.find('[data-testid="provider-connection-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="provider-connection-editor"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="modality-tab-image"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="modality-tab-video"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="modality-card-image"]').exists()).toBe(true)
    // Duplicate family subtitle is hidden when connection name equals family name
    expect(wrapper.find('.editor-family-label').exists()).toBe(false)
    // Single model hides redundant Default tag
    expect(wrapper.find('[data-testid="model-row-image-doubao-seedream-5-5-261028"]').text()).not.toContain('默认')
    // Multi-modal connection exposes quiet per-modality disclosure at bottom
    expect(wrapper.find('[data-testid="toggle-override-image"]').exists()).toBe(true)

    // Connection-level probe
    await wrapper.find('[data-testid="provider-test-connection"]').trigger('click')
    await flushPromises()
    expect(testConnectionDraft).toHaveBeenCalledTimes(1)

    // Per-model image probe renders image test preview thumbnail
    await wrapper.find('[data-testid="probe-model-image-doubao-seedream-5-5-261028"]').trigger('click')
    await flushPromises()
    expect(testModalityDraft).toHaveBeenCalledWith(
      expect.objectContaining({ id: conn.id }),
      'image',
      'doubao-seedream-5-5-261028',
    )
    expect(wrapper.find('.model-test-thumb').exists()).toBe(true)

    // Inline advanced parameters expansion
    await wrapper.find('[data-testid="params-model-image-doubao-seedream-5-5-261028"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="advanced-panel-image-doubao-seedream-5-5-261028"]').exists()).toBe(true)

    // Switch to Video modality segment and probe video model
    await wrapper.find('[data-testid="modality-tab-video"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="modality-card-video"]').exists()).toBe(true)

    await wrapper.find('[data-testid="probe-model-video-doubao-seedance-2-0-fast-260128"]').trigger('click')
    await flushPromises()
    expect(testModalityDraft).toHaveBeenCalledWith(
      expect.objectContaining({ id: conn.id }),
      'video',
      'doubao-seedance-2-0-fast-260128',
    )

    // Edit connection name and save
    const nameInput = wrapper.find('[data-testid="provider-connection-name"] input')
    await nameInput.setValue('Ark Production')
    await flushPromises()
    await wrapper.find('[data-testid="provider-save-connection"]').trigger('click')
    await flushPromises()

    expect(saveConnection).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ark Production' }))
  })

  it('maps Magpie/local service { value, label } models cleanly into add-model options', async () => {
    const magpieConn: ProviderConnection = {
      id: 'conn_magpie_1',
      familyId: 'magpie',
      name: 'Magpie',
      enabled: true,
      region: 'default',
      baseURL: 'http://127.0.0.1:3425/v1',
      authKind: 'api-key',
      auth: { apiKey: 'sk-magpie-key-test' },
      capabilities: {
        text: {
          modality: 'text',
          enabled: true,
          adapterId: 'magpie',
          models: [],
          meta: { localServiceKind: 'magpie' },
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }

    const services = ref({
      providerConnectionManager: {
        ensureInitialized: vi.fn().mockResolvedValue(undefined),
        listConnections: vi.fn().mockResolvedValue([magpieConn]),
        saveConnection: vi.fn(async (c: ProviderConnection) => c),
        deleteConnection: vi.fn(),
        setConnectionEnabled: vi.fn(),
        cloneConnection: vi.fn(),
      },
      connectionProbeService: {
        testConnectionDraft: vi.fn(),
        testModalityDraft: vi.fn(),
      },
      textAdapterRegistry: {
        getStaticModels: () => [],
        getAdapter: () => ({ getModels: () => [], buildDefaultModel: (id: string) => ({ id, name: id, parameterDefinitions: [] }) }),
      },
      imageAdapterRegistry: { getStaticModels: () => [] },
      llmService: { fetchModelList: vi.fn().mockResolvedValue([]) },
      imageService: { getDynamicModels: vi.fn().mockResolvedValue([]) },
    })

    const Host = defineComponent({
      render: () =>
        h(NMessageProvider, null, {
          default: () =>
            h(NDialogProvider, null, {
              default: () => h(ProviderConnectionsWorkbench, { active: true }),
            }),
        }),
    })

    const wrapper = mount(Host, {
      global: { provide: { services } },
    })
    await flushPromises()

    await wrapper.find('[data-testid="fetch-models-text"]').trigger('click')
    await flushPromises()

    // Single-modality Magpie hides redundant per-modality endpoint override
    expect(wrapper.find('[data-testid="toggle-override-text"]').exists()).toBe(false)

    // Count badge appears and NSelect receives valid non-blank options
    expect(wrapper.find('[data-testid="fetch-models-text"]').text()).toContain('(2)')
    const select = wrapper.findComponent({ name: 'Select' })
    expect(select.exists()).toBe(true)
    const opts = select.props('options') as Array<{ value: string; label: string }>
    expect(opts).toEqual([
      { value: 'claude-sonnet-4-5', label: 'claude-sonnet-4-5 (Claude Sonnet 4.5)' },
      { value: 'gpt-5.4', label: 'gpt-5.4 (GPT-5.4)' },
    ])
  })
})
