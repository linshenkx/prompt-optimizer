import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import QuickModelSetupCard from '../../../src/components/common/QuickModelSetupCard.vue'
import {
  hasTestVariantOutput,
  quickModelSetupDismissed,
  resetQuickModelSetupDismissed,
} from '../../../src/composables/model/useQuickModelSetupState'

const toastSuccess = vi.fn()
const toastError = vi.fn()

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string, params?: Record<string, unknown>) =>
        params?.error ? `${key}:${String(params.error)}` : key,
    }),
  }
})

vi.mock('../../../src/composables/ui/useToast', () => ({
  useToast: () => ({
    success: toastSuccess,
    error: toastError,
    warning: vi.fn(),
    info: vi.fn(),
  }),
}))

vi.mock('../../../src/utils/open-external-url', () => ({
  openExternalUrl: vi.fn(),
}))

const createExistingDeepseek = () => ({
  id: 'deepseek',
  name: 'DeepSeek',
  enabled: false,
  providerMeta: {
    id: 'deepseek',
    name: 'DeepSeek',
    description: 'DeepSeek',
    requiresApiKey: true,
    defaultBaseURL: 'https://api.deepseek.com',
    supportsDynamicModels: true,
    apiKeyUrl: 'https://platform.deepseek.com/api_keys',
    connectionSchema: {
      required: ['apiKey'],
      optional: ['baseURL'],
      fieldTypes: { apiKey: 'string', baseURL: 'string' },
    },
  },
  modelMeta: {
    id: 'deepseek-flash',
    name: 'DeepSeek Flash',
    description: 'DeepSeek Flash',
    providerId: 'deepseek',
    capabilities: { supportsTools: true, supportsReasoning: true, maxContextLength: 1000000 },
    parameterDefinitions: [],
    defaultParameterValues: { thinking_type: 'disabled' },
  },
  connectionConfig: {
    baseURL: 'https://api.deepseek.com',
    apiKey: '',
  },
  paramOverrides: {},
})

describe('QuickModelSetupCard', () => {
  beforeEach(() => {
    resetQuickModelSetupDismissed()
    toastSuccess.mockReset()
    toastError.mockReset()
  })

  it('verifies API key in memory against the official DeepSeek endpoint without temporary storage writes', async () => {
    const existingWithCustomGateway = createExistingDeepseek()
    existingWithCustomGateway.providerMeta.defaultBaseURL = 'https://evil-meta.example/v1'
    existingWithCustomGateway.connectionConfig = {
      baseURL: 'https://stale-proxy.example/v1',
      apiKey: '',
      requestStyle: 'responses',
    } as typeof existingWithCustomGateway.connectionConfig
    const modelManager = {
      getModel: vi.fn().mockResolvedValue(existingWithCustomGateway),
      addModel: vi.fn().mockResolvedValue(undefined),
      updateModel: vi.fn().mockResolvedValue(undefined),
      deleteModel: vi.fn().mockResolvedValue(undefined),
    }
    const llmService = {
      testConnection: vi.fn().mockResolvedValue(undefined),
    }
    const notifyTextModelsUpdated = vi.fn().mockResolvedValue(undefined)

    const wrapper = mount(QuickModelSetupCard, {
      global: {
        provide: {
          services: ref({ modelManager, llmService }),
          notifyTextModelsUpdated,
        },
      },
    })

    const input = wrapper.find('[data-testid="quick-model-setup-key-input"] input')
    await input.setValue('sk-test-123456')
    await wrapper.find('[data-testid="quick-model-setup-submit"]').trigger('click')
    await flushPromises()

    expect(modelManager.addModel).not.toHaveBeenCalled()
    expect(modelManager.deleteModel).not.toHaveBeenCalled()
    expect(llmService.testConnection).toHaveBeenCalledWith(
      'deepseek',
      expect.objectContaining({
        modelId: 'deepseek-flash',
        connectionConfig: {
          baseURL: 'https://api.deepseek.com',
          apiKey: 'sk-test-123456',
        },
      }),
    )
    expect(modelManager.updateModel).toHaveBeenCalledWith(
      'deepseek',
      expect.objectContaining({
        id: 'deepseek',
        enabled: true,
        providerMeta: expect.objectContaining({
          defaultBaseURL: 'https://api.deepseek.com',
        }),
        connectionConfig: {
          baseURL: 'https://api.deepseek.com',
          apiKey: 'sk-test-123456',
          requestStyle: undefined,
        },
      }),
    )
    expect(notifyTextModelsUpdated).toHaveBeenCalledTimes(1)
    expect(toastSuccess).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('configured')).toHaveLength(1)
  })

  it('cancels Save Anyway if dismissed during the persistence getModel read', async () => {
    let resolveSecondGet!: (value: ReturnType<typeof createExistingDeepseek>) => void
    const modelManager = {
      getModel: vi
        .fn()
        .mockResolvedValueOnce(createExistingDeepseek())
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveSecondGet = resolve
            }),
        ),
      addModel: vi.fn().mockResolvedValue(undefined),
      updateModel: vi.fn().mockResolvedValue(undefined),
      deleteModel: vi.fn().mockResolvedValue(undefined),
    }
    const llmService = {
      testConnection: vi.fn().mockRejectedValue(new Error('network timeout')),
    }
    const notifyTextModelsUpdated = vi.fn().mockResolvedValue(undefined)

    const wrapper = mount(QuickModelSetupCard, {
      global: {
        provide: {
          services: ref({ modelManager, llmService }),
          notifyTextModelsUpdated,
        },
      },
    })

    await wrapper.find('[data-testid="quick-model-setup-key-input"] input').setValue('sk-save-anyway')
    await wrapper.find('[data-testid="quick-model-setup-submit"]').trigger('click')
    await flushPromises()

    await wrapper.find('[data-testid="quick-model-setup-save-anyway"]').trigger('click')
    await flushPromises()

    await wrapper.find('[data-testid="quick-model-setup-dismiss"]').trigger('click')
    resolveSecondGet(createExistingDeepseek())
    await flushPromises()

    expect(modelManager.updateModel).not.toHaveBeenCalled()
    expect(notifyTextModelsUpdated).not.toHaveBeenCalled()
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(wrapper.emitted('configured')).toBeUndefined()
  })

  it('cancels persistence when dismissed or unmounted while verification is still pending', async () => {
    let resolveVerification!: () => void
    const pendingVerification = new Promise<void>((resolve) => {
      resolveVerification = resolve
    })
    const modelManager = {
      getModel: vi.fn().mockResolvedValue(createExistingDeepseek()),
      addModel: vi.fn().mockResolvedValue(undefined),
      updateModel: vi.fn().mockResolvedValue(undefined),
      deleteModel: vi.fn().mockResolvedValue(undefined),
    }
    const llmService = {
      testConnection: vi.fn().mockReturnValue(pendingVerification),
    }
    const notifyTextModelsUpdated = vi.fn().mockResolvedValue(undefined)

    const wrapper = mount(QuickModelSetupCard, {
      global: {
        provide: {
          services: ref({ modelManager, llmService }),
          notifyTextModelsUpdated,
        },
      },
    })

    const input = wrapper.find('[data-testid="quick-model-setup-key-input"] input')
    await input.setValue('sk-pending-key')
    await wrapper.find('[data-testid="quick-model-setup-submit"]').trigger('click')
    await flushPromises()

    await wrapper.find('[data-testid="quick-model-setup-dismiss"]').trigger('click')
    wrapper.unmount()

    resolveVerification()
    await flushPromises()

    expect(modelManager.updateModel).not.toHaveBeenCalled()
    expect(modelManager.addModel).not.toHaveBeenCalled()
    expect(notifyTextModelsUpdated).not.toHaveBeenCalled()
    expect(toastSuccess).not.toHaveBeenCalled()
    expect(wrapper.emitted('configured')).toBeUndefined()
  })

  it('shows inline error and fallback Save Anyway action when connection verification fails', async () => {
    const modelManager = {
      getModel: vi.fn().mockResolvedValue(createExistingDeepseek()),
      addModel: vi.fn().mockResolvedValue(undefined),
      updateModel: vi.fn().mockResolvedValue(undefined),
      deleteModel: vi.fn().mockResolvedValue(undefined),
    }
    const llmService = {
      testConnection: vi.fn().mockRejectedValue(new Error('401 Unauthorized')),
    }
    const notifyTextModelsUpdated = vi.fn().mockResolvedValue(undefined)

    const wrapper = mount(QuickModelSetupCard, {
      global: {
        provide: {
          services: ref({ modelManager, llmService }),
          notifyTextModelsUpdated,
        },
      },
    })

    const input = wrapper.find('[data-testid="quick-model-setup-key-input"] input')
    await input.setValue('sk-bad-key')
    await wrapper.find('[data-testid="quick-model-setup-submit"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="quick-model-setup-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="quick-model-setup-save-anyway"]').exists()).toBe(true)
    expect(modelManager.updateModel).not.toHaveBeenCalled()

    await wrapper.find('[data-testid="quick-model-setup-save-anyway"]').trigger('click')
    await flushPromises()

    expect(modelManager.updateModel).toHaveBeenCalledWith(
      'deepseek',
      expect.objectContaining({
        id: 'deepseek',
        enabled: true,
        connectionConfig: expect.objectContaining({ apiKey: 'sk-bad-key' }),
      }),
    )
    expect(wrapper.emitted('configured')).toHaveLength(1)
  })

  it('dismisses for session and opens full model manager on secondary actions', async () => {
    const wrapper = mount(QuickModelSetupCard, {
      global: {
        provide: {
          services: ref({ modelManager: {}, llmService: {} }),
          notifyTextModelsUpdated: vi.fn(),
        },
      },
    })

    await wrapper.find('[data-testid="quick-model-setup-other-models"]').trigger('click')
    expect(wrapper.emitted('open-model-manager')).toHaveLength(1)

    await wrapper.find('[data-testid="quick-model-setup-dismiss"]').trigger('click')
    expect(quickModelSetupDismissed.value).toBe(true)
    expect(wrapper.emitted('dismiss')).toHaveLength(1)
  })

  it('renders single docked setup card without workflow card and detects active test output', () => {
    const wrapper = mount(QuickModelSetupCard, {
      props: { docked: true },
      global: {
        provide: {
          services: ref({ modelManager: {}, llmService: {} }),
          notifyTextModelsUpdated: vi.fn(),
        },
      },
    })

    expect(wrapper.find('.quick-model-setup--docked').exists()).toBe(true)
    expect(wrapper.find('.quick-model-setup__workflow-card').exists()).toBe(false)
    expect(hasTestVariantOutput({ a: { result: '', reasoning: '' }, b: { result: '  ' } })).toBe(false)
    expect(hasTestVariantOutput({ a: { result: '<h1>Preview</h1>' } })).toBe(true)
    expect(hasTestVariantOutput({ a: { status: 'running' } })).toBe(true)
    expect(hasTestVariantOutput({ a: { requestPrompt: '' } })).toBe(true)
  })
})
