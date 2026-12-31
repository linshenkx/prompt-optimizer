import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { VideoRun } from '@prompt-optimizer/core'
import { createTestPinia } from '../../utils/pinia-test-helpers'
import { setPiniaServices } from '../../../src/plugins/pinia'
import VideoResultCard from '../../../src/components/video-mode/VideoResultCard.vue'

const toastMock = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}))

const handoffMock = vi.hoisted(() => ({
  sendToVideo: vi.fn(async () => true),
  sendToImage2Image: vi.fn(async () => true),
  sendToMultiImage: vi.fn(async () => true),
}))

const captureMock = vi.hoisted(() => ({
  captureAndPersistVideoFrame: vi.fn(),
  isCorsOrSecurityError: (error: unknown) =>
    error instanceof Error && error.message === 'video.reverse.urlCorsBlocked',
}))

vi.mock('../../../src/composables/ui/useToast', () => ({
  useToast: () => toastMock,
}))

vi.mock('../../../src/composables/media/useMediaHandoff', () => ({
  useMediaHandoff: () => handoffMock,
}))

vi.mock('../../../src/services/video-frame-capture', () => captureMock)

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
      locale: { value: 'zh-CN' },
    }),
  }
})

const createRun = (overrides: Partial<VideoRun> = {}): VideoRun => ({
  localId: 'local-1',
  variantId: 'b',
  source: 'workspace',
  id: 'task-123',
  status: 'succeeded',
  model: 'doubao-seedance-1-0-lite-250428',
  modelId: 'doubao-seedance-1-0-lite-250428',
  providerId: 'ark',
  modelName: 'Seedance',
  capabilityMode: 'frames',
  prompt: 'A red boat glides past the lighthouse.',
  params: { duration: 5, resolution: '720p' },
  images: [],
  submittedAt: 1000,
  videoUrl: 'https://cdn.example.invalid/out.mp4',
  expiresAt: Date.now() + 60_000,
  cost: { amount: 1.2, currency: 'CNY', basis: 'duration' },
  ...overrides,
})

const stubs = {
  Card: { template: '<div><slot name="header" /><slot /></div>' },
  Flex: { template: '<div><slot /></div>' },
  Text: { template: '<span><slot /></span>' },
  Button: {
    template: '<button v-bind="$attrs" @click="$emit(\'click\', $event)"><slot name="icon" /><slot /></button>',
    emits: ['click'],
  },
  // Naive registers components by their unprefixed names (for example Dropdown).
  Dropdown: {
    name: 'NDropdown',
    props: ['options', 'disabled'],
    emits: ['select'],
    template: '<div class="dropdown-stub"><slot /></div>',
  },
  SaveTestResultExampleButton: {
    name: 'SaveTestResultExampleButton',
    props: ['functionMode', 'videoRun', 'testId'],
    template: '<button :data-testid="testId" :data-mode="functionMode" />',
  },
  StudioEmptyState: { template: '<div />' },
  ThemedTooltip: { template: '<span><slot /></span>' },
}

describe('VideoResultCard', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('shows continuation menu and save-example button, and sends last frame with clearLastFrame=true', async () => {
    const ctx = createTestPinia()
    setPiniaServices(ctx.services)
    const release = vi.fn()
    captureMock.captureAndPersistVideoFrame.mockResolvedValueOnce({
      assetId: 'img_last_frame',
      b64: 'AAA=',
      mimeType: 'image/jpeg',
      timestamp: 4.9,
      width: 1280,
      height: 720,
      duration: 5,
      release,
    })

    const wrapper = mount(VideoResultCard, {
      props: {
        group: 'b',
        run: createRun(),
        originalPrompt: 'Boat brief',
        extension: false,
        querying: false,
        sourceLabel: 'workspace',
        specs: '5 s · 720p',
        status: 'succeeded',
        now: Date.now(),
      },
      global: { plugins: [ctx.pinia], stubs },
    })

    expect(wrapper.find('[data-testid="video-save-example-b"]').attributes('data-mode')).toBe('video')
    const dropdown = wrapper.findComponent({ name: 'NDropdown' })
    expect(dropdown.exists()).toBe(true)

    dropdown.vm.$emit('select', 'last-to-first')
    await flushPromises()

    expect(captureMock.captureAndPersistVideoFrame).toHaveBeenCalledWith(
      'https://cdn.example.invalid/out.mp4',
      ctx.services.imageStorageService,
      expect.objectContaining({ target: 'last' }),
    )
    expect(handoffMock.sendToVideo).toHaveBeenCalledWith(
      expect.objectContaining({ assetId: 'img_last_frame', mimeType: 'image/jpeg' }),
      'first_frame',
      expect.objectContaining({ clearLastFrame: true, nextShot: true, skipNavigate: true, releaseLease: release }),
    )
  })

  it('shows a clear warning when CORS blocks frame capture', async () => {
    const ctx = createTestPinia()
    setPiniaServices(ctx.services)
    captureMock.captureAndPersistVideoFrame.mockRejectedValueOnce(new Error('video.reverse.urlCorsBlocked'))

    const wrapper = mount(VideoResultCard, {
      props: {
        group: 'a',
        run: createRun({ variantId: 'a' }),
        extension: false,
        querying: false,
        sourceLabel: 'original',
        specs: '5 s · 720p',
        status: 'succeeded',
        now: Date.now(),
      },
      global: { plugins: [ctx.pinia], stubs },
    })

    wrapper.findComponent({ name: 'NDropdown' }).vm.$emit('select', 'current-to-i2i')
    await flushPromises()

    expect(toastMock.warning).toHaveBeenCalledWith('mediaHandoff.corsBlocked')
    expect(handoffMock.sendToImage2Image).not.toHaveBeenCalled()
  })

  it('hides continuation menu in extension mode and keeps save-example available after URL expiration', () => {
    const ctx = createTestPinia()
    setPiniaServices(ctx.services)
    const wrapper = mount(VideoResultCard, {
      props: {
        group: 'b',
        run: createRun({ expiresAt: 1000 }),
        extension: true,
        querying: false,
        sourceLabel: 'workspace',
        specs: '5 s · 720p',
        status: 'succeeded',
        now: Date.now(),
      },
      global: { plugins: [ctx.pinia], stubs },
    })

    expect(wrapper.findComponent({ name: 'NDropdown' }).exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-save-example-b"]').exists()).toBe(true)
  })
})
