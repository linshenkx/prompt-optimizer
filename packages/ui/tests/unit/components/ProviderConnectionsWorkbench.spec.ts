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

    // Magpie supports optional image modality alongside text, exposing modality tabs & per-modality override
    expect(wrapper.find('[data-testid="modality-tab-image"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="toggle-override-text"]').exists()).toBe(true)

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

  it('sorts connections by operational status tier and supports modality filtering', async () => {
    const disabledConn: ProviderConnection = {
      id: 'conn_disabled_ds',
      familyId: 'deepseek',
      name: 'DeepSeek Disabled',
      enabled: false,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'sk-ds' },
      capabilities: {
        text: {
          modality: 'text',
          enabled: true,
          adapterId: 'deepseek',
          models: [{ legacyConfigId: 'text_ds_1', modelId: 'deepseek-chat', enabled: true }],
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }

    const unconfiguredConn: ProviderConnection = {
      id: 'conn_unconfigured_openai',
      familyId: 'openai',
      name: 'OpenAI Missing Key',
      enabled: true,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: '' },
      capabilities: {
        text: {
          modality: 'text',
          enabled: true,
          adapterId: 'openai',
          models: [{ legacyConfigId: 'text_oai_1', modelId: 'gpt-4o', enabled: true }],
        },
      },
      createdAt: 2,
      updatedAt: 2,
    }

    const readyConn = makeArkConnection() // enabled + apiKey set, image + video
    const readyOpenAi2: ProviderConnection = {
      id: 'conn_ready_openai_2',
      familyId: 'openai',
      name: 'OpenAI (2)',
      enabled: true,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'sk-oai-2' },
      capabilities: {
        image: {
          modality: 'image',
          enabled: true,
          adapterId: 'openai',
          models: [{ legacyConfigId: 'img_oai_2', modelId: 'gpt-image-1', enabled: true }],
        },
      },
      createdAt: 4,
      updatedAt: 4,
    }
    const readyOpenAi1: ProviderConnection = {
      id: 'conn_ready_openai_1',
      familyId: 'openai',
      name: 'OpenAI',
      enabled: true,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'sk-oai-1' },
      capabilities: {
        text: {
          modality: 'text',
          enabled: true,
          adapterId: 'openai',
          models: [{ legacyConfigId: 'text_oai_ready', modelId: 'gpt-4o', enabled: true }],
        },
      },
      createdAt: 3,
      updatedAt: 3,
    }

    const services = ref({
      providerConnectionManager: {
        ensureInitialized: vi.fn().mockResolvedValue(undefined),
        listConnections: vi.fn().mockResolvedValue([disabledConn, readyOpenAi2, unconfiguredConn, readyConn, readyOpenAi1]),
        saveConnection: vi.fn(async (c: ProviderConnection) => c),
        deleteConnection: vi.fn(),
        setConnectionEnabled: vi.fn(),
        cloneConnection: vi.fn(),
      },
      connectionProbeService: { testConnectionDraft: vi.fn(), testModalityDraft: vi.fn() },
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

    const wrapper = mount(Host, { global: { provide: { services } } })
    await flushPromises()

    // Ready tier grouped by canonical family + natural name (OpenAI, OpenAI (2), Ark),
    // followed by enabled+unconfigured, then disabled.
    const orderedIds = wrapper.findAll('[data-testid^="provider-item-"]').map((el) => el.attributes('data-testid'))
    expect(orderedIds).toEqual([
      `provider-item-${readyOpenAi1.id}`,
      `provider-item-${readyOpenAi2.id}`,
      `provider-item-${readyConn.id}`,
      `provider-item-${unconfiguredConn.id}`,
      `provider-item-${disabledConn.id}`,
    ])

    // Filter by video modality -> only Volcengine Ark matches, and clicking it lands on the Video tab directly
    await wrapper.find('[data-testid="filter-modality-video"]').trigger('click')
    await flushPromises()
    const videoIds = wrapper.findAll('[data-testid^="provider-item-"]').map((el) => el.attributes('data-testid'))
    expect(videoIds).toEqual([`provider-item-${readyConn.id}`])
    await wrapper.find(`[data-testid="provider-item-${readyConn.id}"]`).trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="modality-card-video"]').exists()).toBe(true)

    // Filter by text modality -> OpenAI + DeepSeek (and Ark supports text in catalog)
    await wrapper.find('[data-testid="filter-modality-text"]').trigger('click')
    await flushPromises()
    expect(wrapper.find(`[data-testid="provider-item-${unconfiguredConn.id}"]`).exists()).toBe(true)
    expect(wrapper.find(`[data-testid="provider-item-${disabledConn.id}"]`).exists()).toBe(true)

    // Back to all
    await wrapper.find('[data-testid="filter-modality-all"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid^="provider-item-"]')).toHaveLength(5)
  })

  it('isolates in-flight probes and results per connection and per model row', async () => {
    const connA: ProviderConnection = {
      id: 'conn_a',
      familyId: 'openai',
      name: 'Provider A',
      enabled: true,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'sk-a' },
      capabilities: {
        text: {
          modality: 'text',
          enabled: true,
          adapterId: 'openai',
          defaultModelId: 'model-1',
          models: [
            { legacyConfigId: 'text_a_1', modelId: 'model-1', enabled: true },
            { legacyConfigId: 'text_a_2', modelId: 'model-2', enabled: true },
          ],
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }

    const connB: ProviderConnection = {
      id: 'conn_b',
      familyId: 'deepseek',
      name: 'Provider B',
      enabled: true,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'sk-b' },
      capabilities: {
        text: {
          modality: 'text',
          enabled: true,
          adapterId: 'deepseek',
          models: [{ legacyConfigId: 'text_b_1', modelId: 'deepseek-chat', enabled: true }],
        },
      },
      createdAt: 2,
      updatedAt: 2,
    }

    let resolveConnProbe!: (val: { ok: boolean; probeMode: 'models-endpoint'; latencyMs: number }) => void
    const testConnectionDraft = vi.fn(
      () =>
        new Promise<{ ok: boolean; probeMode: 'models-endpoint'; latencyMs: number }>((resolve) => {
          resolveConnProbe = resolve
        }),
    )

    let resolveModelProbe!: (val: { modality: 'text'; ok: boolean; latencyMs: number }) => void
    const testModalityDraft = vi.fn(
      () =>
        new Promise<{ modality: 'text'; ok: boolean; latencyMs: number }>((resolve) => {
          resolveModelProbe = resolve
        }),
    )

    const services = ref({
      providerConnectionManager: {
        ensureInitialized: vi.fn().mockResolvedValue(undefined),
        listConnections: vi.fn().mockResolvedValue([connA, connB]),
        saveConnection: vi.fn(async (c: ProviderConnection) => c),
        deleteConnection: vi.fn(),
        setConnectionEnabled: vi.fn(),
        cloneConnection: vi.fn(),
      },
      connectionProbeService: { testConnectionDraft, testModalityDraft },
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

    const wrapper = mount(Host, { global: { provide: { services } } })
    await flushPromises()

    // Select A and trigger connection probe (stays pending)
    await wrapper.find('[data-testid="provider-item-conn_a"]').trigger('click')
    await flushPromises()
    await wrapper.find('[data-testid="provider-test-connection"]').trigger('click')
    await flushPromises()

    // Sidebar marks ONLY A as testing
    expect(wrapper.find('[data-testid="provider-item-conn_a"] .provider-status-dot--testing').exists()).toBe(true)
    expect(wrapper.find('[data-testid="provider-item-conn_b"] .provider-status-dot--testing').exists()).toBe(false)

    // Switch to B while A is still testing -> B's test button must NOT spin
    await wrapper.find('[data-testid="provider-item-conn_b"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="provider-test-connection"]').classes()).not.toContain('n-button--loading')

    // Resolve A's probe while viewing B -> B must NOT display A's result
    resolveConnProbe({ ok: true, probeMode: 'models-endpoint', latencyMs: 88 })
    await flushPromises()
    expect(wrapper.find('[data-testid="provider-probe-status"]').exists()).toBe(false)

    // Switch back to A -> A MUST still display its completed probe result (88ms)
    await wrapper.find('[data-testid="provider-item-conn_a"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="provider-probe-status"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="provider-probe-status"]').text()).toContain('88ms')

    // Trigger single-row model probe on model-1 -> ONLY model-1 spins, NOT model-2, NOT test-connection
    await wrapper.find('[data-testid="probe-model-text-model-1"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="probe-model-text-model-1"]').classes()).toContain('n-button--loading')
    expect(wrapper.find('[data-testid="probe-model-text-model-2"]').classes()).not.toContain('n-button--loading')
    expect(wrapper.find('[data-testid="provider-test-connection"]').classes()).not.toContain('n-button--loading')

    resolveModelProbe({ modality: 'text', ok: true, latencyMs: 55 })
    await flushPromises()
    expect(wrapper.find('[data-testid="model-row-text-model-1"]').text()).toContain('55ms')
  })

  it('pins configured-providers header outside scroll area and surfaces discovered local services inside Add Picker', async () => {
    const core = await import('@prompt-optimizer/core')
    vi.mocked(core.discoverLocalServices).mockResolvedValueOnce([
      {
        kind: 'magpie',
        name: 'Magpie',
        baseURL: 'http://127.0.0.1:3425/v1',
        status: 'unauthorized',
        models: [],
      },
    ])

    const conn = makeArkConnection()
    const services = ref({
      providerConnectionManager: {
        ensureInitialized: vi.fn().mockResolvedValue(undefined),
        listConnections: vi.fn().mockResolvedValue([conn]),
        saveConnection: vi.fn(async (c: ProviderConnection) => c),
        deleteConnection: vi.fn(),
        setConnectionEnabled: vi.fn(),
        cloneConnection: vi.fn(),
      },
      connectionProbeService: { testConnectionDraft: vi.fn(), testModalityDraft: vi.fn() },
      textAdapterRegistry: {
        getStaticModels: () => [],
        getAdapter: () => ({ getModels: () => [], buildDefaultModel: (id: string) => ({ id, name: id, parameterDefinitions: [] }) }),
      },
      imageAdapterRegistry: { getStaticModels: () => [] },
      llmService: { fetchModelList: vi.fn().mockResolvedValue([]) },
      imageService: { getDynamicModels: vi.fn().mockResolvedValue([]) },
    })

    const wbRef = ref<InstanceType<typeof ProviderConnectionsWorkbench> | null>(null)
    const Host = defineComponent({
      render: () =>
        h(NMessageProvider, null, {
          default: () =>
            h(NDialogProvider, null, {
              default: () => h(ProviderConnectionsWorkbench, { ref: wbRef, active: true }),
            }),
        }),
    })

    const wrapper = mount(Host, {
      attachTo: document.body,
      global: { provide: { services } },
    })
    await flushPromises()

    // Section header bar is pinned outside .provider-list-scroll
    expect(wrapper.find('.provider-section-bar').exists()).toBe(true)
    expect(wrapper.find('.provider-list-scroll .provider-section-bar').exists()).toBe(false)
    // Sidebar no longer renders a local discovery list at the bottom
    expect(wrapper.find('.provider-local-list').exists()).toBe(false)

    // Open Add Picker -> Magpie card lights up as discovered and pre-fills URL on click
    vi.mocked(core.discoverLocalServices).mockResolvedValueOnce([
      {
        kind: 'magpie',
        name: 'Magpie',
        baseURL: 'http://127.0.0.1:3425/v1',
        status: 'unauthorized',
        models: [],
      },
    ])
    wbRef.value?.openAdd()
    await flushPromises()

    const magpieCard = document.body.querySelector('[data-testid="pick-family-magpie"]') as HTMLButtonElement | null
    expect(magpieCard).not.toBeNull()
    expect(magpieCard?.classList.contains('picker-item--discovered')).toBe(true)
    expect(magpieCard?.textContent).toContain('127.0.0.1:3425')

    magpieCard?.click()
    await flushPromises()

    const baseUrlInput = wrapper.find('[data-testid="provider-base-url"] input').element as HTMLInputElement
    expect(baseUrlInput.value).toBe('http://127.0.0.1:3425/v1')
    wrapper.unmount()
  })
})
