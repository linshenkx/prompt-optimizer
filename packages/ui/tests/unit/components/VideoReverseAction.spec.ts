import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import VideoReverseAction from '../../../src/components/video-mode/VideoReverseAction.vue'
import { useVideoCreateSession } from '../../../src/stores/session/useVideoCreateSession'

const {
  toastMock,
  effectiveVideoModel,
  effectiveImageModel,
  initModelsMock,
  refreshModelsMock,
  extractSampledVideoFramesMock,
  fetchReferenceVideoFileMock,
  readOrTrimReferenceVideoMock,
} = vi.hoisted(() => ({
  toastMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
  effectiveVideoModel: { value: 'dashscope::qwen-vl-max' },
  effectiveImageModel: { value: '' },
  initModelsMock: vi.fn(async () => {}),
  refreshModelsMock: vi.fn(async () => {}),
  extractSampledVideoFramesMock: vi.fn(async (_file: File, options?: { range?: { start: number; end: number } | null }) => ({
    frames: [
      { b64: 'frame-1', mimeType: 'image/jpeg', timestamp: options?.range?.start ?? 0 },
      { b64: 'frame-2', mimeType: 'image/jpeg', timestamp: options?.range?.end ?? 5 },
    ],
    effectiveRange: options?.range ?? { start: 0, end: 5 },
  })),
  fetchReferenceVideoFileMock: vi.fn(async () => new File([new Uint8Array(64)], 'remote.mp4', { type: 'video/mp4' })),
  readOrTrimReferenceVideoMock: vi.fn(async (file: File) => ({
    kind: 'inline' as const,
    mimeType: file.type || 'video/mp4',
    data: 'trimmed-or-raw-base64',
  })),
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string, params?: Record<string, unknown>) =>
        typeof params?.model === 'string' ? params.model : key,
    }),
  }
})

vi.mock('../../../src/composables/ui/useToast', () => ({
  useToast: () => toastMock,
}))

vi.mock('../../../src/composables/model/useFunctionModelManager', () => ({
  useFunctionModelManager: () => ({
    initialize: initModelsMock,
    refresh: refreshModelsMock,
    effectiveVideoUnderstandingModel: effectiveVideoModel,
    effectiveImageRecognitionModel: effectiveImageModel,
  }),
}))

vi.mock('../../../src/services/video-prompt-from-reference', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/services/video-prompt-from-reference')>()
  return {
    ...actual,
    extractSampledVideoFrames: extractSampledVideoFramesMock,
    fetchReferenceVideoFile: fetchReferenceVideoFileMock,
    readOrTrimReferenceVideo: readOrTrimReferenceVideoMock,
  }
})

const createDragEvent = (
  type: string,
  { files = [], types = [] }: { files?: File[]; types?: string[] } = {},
) => {
  const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent
  Object.defineProperty(event, 'dataTransfer', {
    value: {
      files,
      types,
      dropEffect: 'none',
      effectAllowed: 'copy',
    },
  })
  return event
}

describe('VideoReverseAction', () => {
  const createObjectURL = vi.fn(() => 'blob:mock-video-preview')
  const revokeObjectURL = vi.fn()

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    effectiveVideoModel.value = 'dashscope::qwen-vl-max'
    effectiveImageModel.value = ''
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  function mountComponent(overrides: {
    sendVideoUnderstanding?: ReturnType<typeof vi.fn>
    understandImages?: ReturnType<typeof vi.fn>
    openModels?: ReturnType<typeof vi.fn>
  } = {}) {
    const sendVideoUnderstanding = overrides.sendVideoUnderstanding ?? vi.fn(async () => ({
      content: JSON.stringify({ prompt: 'A steady close-up of a sailboat.' }),
    }))
    const understandImages = overrides.understandImages ?? vi.fn(async () => ({
      content: JSON.stringify({ prompt: 'A sampled-frame dolly shot along the pier.' }),
    }))
    const openModels = overrides.openModels ?? vi.fn()
    const services = ref({
      modelManager: {
        getModel: vi.fn(async (key: string) => {
          if (key.startsWith('openai')) {
            return {
              id: 'openai',
              name: 'OpenAI',
              modelId: 'gpt-4o',
              modelMeta: { id: 'gpt-4o' },
            }
          }
          return {
            id: 'dashscope',
            name: '阿里云百炼',
            modelId: 'qwen-vl-max',
            modelMeta: { id: 'qwen-vl-max' },
          }
        }),
      },
      templateManager: {
        getTemplate: vi.fn(async () => ({
          id: 'video-prompt-from-reference',
          name: 'video-prompt-from-reference',
          content: [{ role: 'user', content: 'Describe this video.' }],
          metadata: { version: '1.0.0', lastModified: 1, templateType: 'videoPromptComposition' },
        })),
      },
      llmService: { sendVideoUnderstanding },
      imageUnderstandingService: {
        understand: understandImages,
        understandStream: vi.fn(),
      },
    })

    const session = useVideoCreateSession()
    vi.spyOn(session, 'saveSession').mockResolvedValue(true)

    const wrapper = mount(VideoReverseAction, {
      props: { disabled: false },
      global: {
        provide: {
          services,
          openModelManager: openModels,
        },
        stubs: {
          AdaptiveModal: {
            props: ['show'],
            emits: ['update:show'],
            template: '<div v-if="show" data-testid="modal-stub"><slot /><slot name="action" /></div>',
          },
          NSlider: {
            props: ['value', 'min', 'max', 'step', 'disabled'],
            emits: ['update:value'],
            template: '<div data-testid="video-reverse-trim-slider" />',
          },
        },
      },
    })

    return { wrapper, session, sendVideoUnderstanding, understandImages, openModels }
  }

  it('ignores a missing-model check from a dismissed picker and prompts once on the next opening when both slots are empty', async () => {
    effectiveVideoModel.value = ''
    effectiveImageModel.value = ''
    let finishCheck!: () => void
    initModelsMock.mockImplementationOnce(() => new Promise<void>(resolve => { finishCheck = resolve }))
    const { wrapper, openModels } = mountComponent()
    const trigger = wrapper.get('[data-testid="video-reverse-open"]')
    await trigger.trigger('click')
    await wrapper.get('[data-testid="video-reverse-cancel"]').trigger('click')
    finishCheck()
    await flushPromises()
    expect(openModels).not.toHaveBeenCalled()

    await trigger.trigger('click')
    await flushPromises()
    expect(openModels).toHaveBeenCalledWith('function')
    window.dispatchEvent(new Event('video-workspace-refresh-models'))
    await flushPromises()
    expect(openModels).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="video-reverse-choose"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('auto-selects keyframe sampling without jumping to settings when only the image recognition model is configured', async () => {
    effectiveVideoModel.value = ''
    effectiveImageModel.value = 'openai::gpt-4o'
    const { wrapper, session, understandImages, sendVideoUnderstanding, openModels } = mountComponent()

    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()

    expect(openModels).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="video-reverse-model"]').text()).toContain('OpenAI · gpt-4o')
    expect(wrapper.get('[data-testid="video-reverse-mode-hint"]').text()).toBe('video.reverse.modeFramesHint')

    // Switching manually to an unconfigured mode should not hijack focus by opening settings immediately.
    await wrapper.get('[data-testid="video-reverse-native-mode"] input').setValue(true)
    await flushPromises()
    expect(openModels).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="video-reverse-mode-hint"]').text()).toBe('video.reverse.modeNativeHint')

    // Switch back to keyframe sampling and generate from a local clip.
    await wrapper.get('[data-testid="video-reverse-frames-mode"] input').setValue(true)
    await flushPromises()
    const clip = new File([new Uint8Array(1024)], 'dolly.mp4', { type: 'video/mp4' })
    wrapper.get('[data-testid="video-reverse-dropzone"]').element.dispatchEvent(
      createDragEvent('drop', { files: [clip], types: ['Files'] }),
    )
    await flushPromises()

    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()

    expect(extractSampledVideoFramesMock).toHaveBeenCalledTimes(1)
    expect(understandImages).toHaveBeenCalledTimes(1)
    expect(understandImages.mock.calls[0][0].images).toHaveLength(2)
    expect(understandImages.mock.calls[0][0].userPrompt).toContain('Describe this video.')
    expect(sendVideoUnderstanding).not.toHaveBeenCalled()
    expect(session.state.originalPrompt).toBe('A sampled-frame dolly shot along the pier.')

    wrapper.unmount()
  })

  it('filters to video/*, accepts drag-and-drop video upload, shows preview/remove, and rejects non-video drops', async () => {
    const { wrapper } = mountComponent()

    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()

    const fileInput = wrapper.get('[data-testid="video-reverse-file"]')
    expect(fileInput.attributes('accept')).toBe('video/*')
    expect(wrapper.get('[data-testid="video-reverse-model"]').text()).toContain('阿里云百炼 · qwen-vl-max')

    const dropzone = wrapper.get('[data-testid="video-reverse-dropzone"]')
    const textFile = new File(['hello'], 'notes.txt', { type: 'text/plain' })
    dropzone.element.dispatchEvent(createDragEvent('drop', { files: [textFile], types: ['Files'] }))
    await flushPromises()
    expect(wrapper.get('[data-testid="video-reverse-error"]').text()).toBe('video.reverse.invalidFile')
    expect(wrapper.find('[data-testid="video-reverse-preview-card"]').exists()).toBe(false)

    const unknownText = new File(['hello'], 'notes.txt', { type: 'application/octet-stream' })
    dropzone.element.dispatchEvent(createDragEvent('drop', { files: [unknownText], types: ['Files'] }))
    await flushPromises()
    expect(wrapper.get('[data-testid="video-reverse-error"]').text()).toBe('video.reverse.invalidFile')
    expect(wrapper.find('[data-testid="video-reverse-preview-card"]').exists()).toBe(false)

    const genericMp4 = new File([new Uint8Array(1024)], 'generic.mp4', { type: 'application/octet-stream' })
    dropzone.element.dispatchEvent(createDragEvent('drop', { files: [genericMp4], types: ['Files'] }))
    await flushPromises()
    expect(wrapper.get('[data-testid="video-reverse-preview-card"]').text()).toContain('generic.mp4')

    const clip = new File([new Uint8Array(2048)], 'sample.mp4', { type: 'video/mp4' })
    dropzone.element.dispatchEvent(createDragEvent('dragenter', { files: [clip], types: ['Files'] }))
    await flushPromises()
    expect(wrapper.find('.video-drop-overlay').exists()).toBe(true)

    dropzone.element.dispatchEvent(createDragEvent('drop', { files: [clip], types: ['Files'] }))
    await flushPromises()
    expect(wrapper.find('.video-drop-overlay').exists()).toBe(false)
    expect(wrapper.get('[data-testid="video-reverse-preview-card"]').text()).toContain('sample.mp4')
    expect(createObjectURL).toHaveBeenCalledWith(clip)

    await wrapper.get('[data-testid="video-reverse-remove"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="video-reverse-preview-card"]').exists()).toBe(false)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-video-preview')

    wrapper.unmount()
  })

  it('supports clip range trimming in native mode, hides large-file warning once trimmed, and downloads URLs for keyframe sampling', async () => {
    effectiveImageModel.value = 'openai::gpt-4o'
    const { wrapper, session, sendVideoUnderstanding, understandImages } = mountComponent()

    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()

    const bigFile = new File(['x'], 'large-clip.mp4', { type: 'video/mp4' })
    Object.defineProperty(bigFile, 'size', { value: 25 * 1024 * 1024 })
    wrapper.get('[data-testid="video-reverse-dropzone"]').element.dispatchEvent(
      createDragEvent('drop', { files: [bigFile], types: ['Files'] }),
    )
    await flushPromises()

    const videoEl = wrapper.get('video').element as HTMLVideoElement
    Object.defineProperty(videoEl, 'duration', { value: 20, configurable: true })
    videoEl.dispatchEvent(new Event('loadedmetadata'))
    await flushPromises()

    expect(wrapper.get('[data-testid="video-reverse-trim"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="video-reverse-size-warning"]').exists()).toBe(true)

    const slider = wrapper.findComponent('[data-testid="video-reverse-trim-slider"]')
    slider.vm.$emit('update:value', [4, 10])
    await flushPromises()

    expect(videoEl.currentTime).toBe(10)
    expect(wrapper.find('[data-testid="video-reverse-size-warning"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="video-reverse-trim-reset"]').exists()).toBe(true)

    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()

    expect(readOrTrimReferenceVideoMock).toHaveBeenCalledWith(
      bigFile,
      expect.objectContaining({ range: { start: 4, end: 10 }, duration: 20 }),
    )
    expect(sendVideoUnderstanding).toHaveBeenCalledTimes(1)

    // Reopen and verify URL + keyframe sampling downloads the URL and surfaces failure hints only on error.
    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="video-reverse-url-mode"] input').setValue(true)
    await wrapper.get('[data-testid="video-reverse-frames-mode"] input').setValue(true)
    await flushPromises()
    expect(wrapper.get('[data-testid="video-reverse-frames-mode"] input').attributes('disabled')).toBeUndefined()
    expect(wrapper.get('[data-testid="video-reverse-mode-hint"]').text()).toBe('video.reverse.modeFramesHint')

    fetchReferenceVideoFileMock.mockRejectedValueOnce(new Error('video.reverse.urlCorsBlocked'))
    await wrapper.get('[data-testid="video-reverse-url"] input').setValue('https://blocked.example.invalid/clip.mp4')
    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="video-reverse-error"]').text()).toBe('video.reverse.urlCorsBlocked')

    await wrapper.get('[data-testid="video-reverse-url"] input').setValue('https://cdn.example.invalid/clip.mp4')
    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()
    expect(fetchReferenceVideoFileMock).toHaveBeenCalledWith(
      'https://cdn.example.invalid/clip.mp4',
      expect.any(Object),
    )
    expect(extractSampledVideoFramesMock).toHaveBeenCalledTimes(1)
    expect(understandImages).toHaveBeenCalledTimes(1)
    expect(session.state.originalPrompt).toBe('A sampled-frame dolly shot along the pier.')

    wrapper.unmount()
  })

  it('warns on large video files without blocking, validates URLs, and allows cancelling while analyzing', async () => {
    let resolveCall!: (value: { content: string }) => void
    const pendingCall = new Promise<{ content: string }>(resolve => { resolveCall = resolve })
    const sendVideoUnderstanding = vi.fn(() => pendingCall)
    const openModels = vi.fn()
    const { wrapper, session } = mountComponent({ sendVideoUnderstanding, openModels })
    session.state.originalPrompt = 'Existing brief'

    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()

    const bigFile = new File(['x'], 'large.mov', { type: 'video/quicktime' })
    Object.defineProperty(bigFile, 'size', { value: 25 * 1024 * 1024 })
    wrapper.get('[data-testid="video-reverse-dropzone"]').element.dispatchEvent(
      createDragEvent('drop', { files: [bigFile], types: ['Files'] }),
    )
    await flushPromises()
    expect(wrapper.get('[data-testid="video-reverse-size-warning"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="video-reverse-generate"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-testid="video-reverse-url-mode"] input').setValue(true)
    await flushPromises()
    await wrapper.get('[data-testid="video-reverse-url"] input').setValue('not-a-url')
    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="video-reverse-error"]').text()).toBe('video.reverse.invalidUrl')
    expect(sendVideoUnderstanding).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="video-reverse-url"] input').setValue('https://example.invalid/clip.mp4')
    await wrapper.get('[data-testid="video-reverse-url"] input').trigger('keydown.enter')
    await flushPromises()
    expect(sendVideoUnderstanding).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="video-reverse-analyzing"]').exists()).toBe(true)

    await wrapper.get('[data-testid="video-reverse-cancel"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="modal-stub"]').exists()).toBe(false)

    resolveCall({ content: JSON.stringify({ prompt: 'Late result should be ignored' }) })
    await flushPromises()
    expect(session.state.originalPrompt).toBe('Existing brief')

    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="video-reverse-file-mode"] input').setValue(true)
    await flushPromises()
    const clip = new File([new Uint8Array(1024)], 'keep-me.mp4', { type: 'video/mp4' })
    wrapper.get('[data-testid="video-reverse-dropzone"]').element.dispatchEvent(
      createDragEvent('drop', { files: [clip], types: ['Files'] }),
    )
    await flushPromises()
    await wrapper.get('[data-testid="video-reverse-change-model"]').trigger('click')
    expect(openModels).toHaveBeenCalledWith('function')
    expect(wrapper.find('[data-testid="modal-stub"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="video-reverse-preview-card"]').text()).toContain('keep-me.mp4')

    effectiveVideoModel.value = ''
    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()
    expect(openModels).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="modal-stub"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="video-reverse-preview-card"]').text()).toContain('keep-me.mp4')
    expect(wrapper.find('[data-testid="video-reverse-change-model"]').exists()).toBe(true)

    wrapper.unmount()
  })

  it('immediately cancels late-registered trim handlers after close and preserves a newer run cancel handler', async () => {
    let registerLateCancel!: () => void
    let resolveFirstTrim!: (value: { kind: 'inline'; mimeType: string; data: string }) => void
    const lateCancel = vi.fn(async () => {})
    const secondCancel = vi.fn(async () => {})
    const sendVideoUnderstanding = vi.fn(async () => ({
      content: JSON.stringify({ prompt: 'Should not run' }),
    }))

    readOrTrimReferenceVideoMock
      .mockImplementationOnce(async (_file: File, options?: { onCancelRegister?: (cancel: () => Promise<void>) => void }) => {
        await new Promise<void>(resolve => { registerLateCancel = resolve })
        options?.onCancelRegister?.(lateCancel)
        return await new Promise(resolve => { resolveFirstTrim = resolve })
      })
      .mockImplementationOnce(async (_file: File, options?: { onCancelRegister?: (cancel: () => Promise<void>) => void }) => {
        options?.onCancelRegister?.(secondCancel)
        return await new Promise(() => {})
      })

    const { wrapper } = mountComponent({ sendVideoUnderstanding })

    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()
    const firstFile = new File([new Uint8Array(64)], 'first.mp4', { type: 'video/mp4' })
    wrapper.get('[data-testid="video-reverse-dropzone"]').element.dispatchEvent(
      createDragEvent('drop', { files: [firstFile], types: ['Files'] }),
    )
    await flushPromises()
    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()

    // User cancels while trim initialization is still pending (before onCancelRegister).
    await wrapper.get('[data-testid="video-reverse-cancel"]').trigger('click')
    await flushPromises()
    expect(lateCancel).not.toHaveBeenCalled()

    // Late registration must fire immediately instead of leaking background work.
    registerLateCancel()
    await flushPromises()
    expect(lateCancel).toHaveBeenCalledTimes(1)

    // Start a second run, then let the first run finish its finally block.
    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()
    const secondFile = new File([new Uint8Array(64)], 'second.mp4', { type: 'video/mp4' })
    wrapper.get('[data-testid="video-reverse-dropzone"]').element.dispatchEvent(
      createDragEvent('drop', { files: [secondFile], types: ['Files'] }),
    )
    await flushPromises()
    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()

    resolveFirstTrim({ kind: 'inline', mimeType: 'video/mp4', data: 'stale' })
    await flushPromises()

    // Cancelling the second run must still invoke secondCancel (not cleared by the first run's finally).
    await wrapper.get('[data-testid="video-reverse-cancel"]').trigger('click')
    await flushPromises()
    expect(secondCancel).toHaveBeenCalledTimes(1)
    expect(sendVideoUnderstanding).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('routes to migration automatically when optional subject brief is filled and persists extracted variables', async () => {
    const sendVideoUnderstanding = vi.fn(async () => ({
      content: JSON.stringify({
        prompt: 'Slow orbit around {{product}} on {{surface}}, soft golden rim light.',
        defaults: { product: 'frosted glass bottle', surface: 'wet slate', duration: '5' },
      }),
    }))
    const { wrapper, session } = mountComponent({ sendVideoUnderstanding })
    session.state.originalPrompt = 'frosted glass bottle'

    await wrapper.get('[data-testid="video-reverse-open"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="video-reverse-subject-field"]').exists()).toBe(true)
    await wrapper.get('[data-testid="video-reverse-use-current-brief"]').trigger('click')
    await flushPromises()

    const clip = new File([new Uint8Array(64)], 'orbit.mp4', { type: 'video/mp4' })
    wrapper.get('[data-testid="video-reverse-dropzone"]').element.dispatchEvent(
      createDragEvent('drop', { files: [clip], types: ['Files'] }),
    )
    await flushPromises()
    await wrapper.get('[data-testid="video-reverse-generate"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="video-reverse-result-preview"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="video-reverse-var-default-product"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-reverse-var-default-duration"]').exists()).toBe(false)

    await wrapper.get('[data-testid="video-reverse-apply"]').trigger('click')
    await flushPromises()
    expect(session.state.originalPrompt).toBe('Slow orbit around {{product}} on {{surface}}, soft golden rim light.')
    expect(session.state.temporaryVariables).toEqual({
      product: 'frosted glass bottle',
      surface: 'wet slate',
    })
    expect(toastMock.success).toHaveBeenCalledWith('video.reverse.appliedWithVars')

    wrapper.unmount()
  })
})
