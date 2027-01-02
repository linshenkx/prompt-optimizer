import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

const mockResolveReferencePromptPreview = vi.fn()
const mockPrepareInputRefs = vi.fn()
const mockToast = { info: vi.fn(), success: vi.fn(), error: vi.fn(), warning: vi.fn() }
const mockEffectiveImageRecognitionModel = ref('img-rec-1')

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
  }
})

vi.mock('../../../src/composables/ui/useToast', () => ({
  useToast: () => mockToast,
}))

vi.mock('../../../src/composables/image/useImageInputPreparation', () => ({
  useImageInputPreparation: () => ({ prepareInputRefs: mockPrepareInputRefs }),
}))

vi.mock('../../../src/composables/model/useFunctionModelManager', () => ({
  useFunctionModelManager: () => ({
    initialize: vi.fn().mockResolvedValue(undefined),
    effectiveImageRecognitionModel: mockEffectiveImageRecognitionModel,
  }),
}))

vi.mock('../../../src/services/ImageStyleExtractor', () => ({
  resolveReferencePromptPreview: (...args: unknown[]) => mockResolveReferencePromptPreview(...args),
}))

import ImageReferenceDialog from '../../../src/components/image-mode/ImageReferenceDialog.vue'

const AdaptiveModalStub = defineComponent({
  name: 'AdaptiveModal',
  setup(_, { slots }) {
    return () => h('div', { 'data-testid': 'adaptive-modal' }, [slots.default?.(), slots.action?.()])
  },
})

const ReferenceImagePickerStub = defineComponent({
  name: 'ReferenceImagePicker',
  emits: ['select-files', 'remove'],
  setup(_, { emit }) {
    return () =>
      h(
        'button',
        {
          type: 'button',
          'data-testid': 'pick-mock-image',
          onClick: () => emit('select-files', [new File(['x'], 'ref.png', { type: 'image/png' })]),
        },
        'pick',
      )
  },
})

const ReferenceModelSwitchStub = defineComponent({
  name: 'ReferenceModelSwitch',
  setup: () => () => h('div'),
})

function mountDialog(originalPrompt = '') {
  const services = ref({
    modelManager: {
      getModel: vi.fn().mockResolvedValue({ id: 'img-rec-1', name: 'Vision', defaultModel: 'gpt-4o' }),
    },
    templateManager: { getTemplate: vi.fn() },
  })
  return mount(ImageReferenceDialog, {
    props: { originalPrompt },
    global: {
      provide: { services },
      stubs: {
        AdaptiveModal: AdaptiveModalStub,
        ReferenceImagePicker: ReferenceImagePickerStub,
        ReferenceModelSwitch: ReferenceModelSwitchStub,
      },
    },
  })
}

describe('ImageReferenceDialog unified workflow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockPrepareInputRefs.mockResolvedValue([{ b64: 'YWJj', mimeType: 'image/png' }])
  })

  it('defaults extractVariables to true, supports filling current prompt into subject brief, and previews editable defaults before apply', async () => {
    mockResolveReferencePromptPreview.mockResolvedValue({
      prompt: '{\n  "subject": "{{subject}}"\n}',
      variableDefaults: { subject: 'white shiba' },
      rawText: '{}',
    })

    const wrapper = mountDialog('A white shiba wearing sunglasses')
    await wrapper.get('[data-testid="pick-mock-image"]').trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="image-reference-use-current-brief"]').trigger('click')
    await wrapper.get('[data-testid="image-reference-submit"]').trigger('click')
    await flushPromises()

    expect(mockResolveReferencePromptPreview).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'migrate',
        originalPrompt: 'A white shiba wearing sunglasses',
        extractVariables: true,
      }),
    )

    expect(wrapper.find('[data-testid="image-reference-result-preview"]').exists()).toBe(true)
    const defaultInput = wrapper.get('[data-testid="image-reference-var-default-subject"] input')
    await defaultInput.setValue('golden retriever')

    await wrapper.get('[data-testid="image-reference-apply"]').trigger('click')
    const applied = wrapper.emitted('apply')
    expect(applied).toHaveLength(1)
    expect(applied?.[0]?.[0]).toEqual(
      expect.objectContaining({
        variableDefaults: { subject: 'golden retriever' },
      }),
    )
  })

  it('runs replicate mode without variables and applies immediately when extractVariables is unchecked', async () => {
    mockResolveReferencePromptPreview.mockResolvedValue({
      prompt: '{\n  "subject": "ceramic mug"\n}',
      variableDefaults: {},
      rawText: '{}',
    })

    const wrapper = mountDialog('Ignored unless user fills or clicks use-current')
    await wrapper.get('[data-testid="pick-mock-image"]').trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="image-reference-extract-vars"]').trigger('click')
    await wrapper.get('[data-testid="image-reference-submit"]').trigger('click')
    await flushPromises()

    expect(mockResolveReferencePromptPreview).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'replicate',
        originalPrompt: '',
        extractVariables: false,
      }),
    )
    expect(wrapper.emitted('apply')).toHaveLength(1)
  })
})
