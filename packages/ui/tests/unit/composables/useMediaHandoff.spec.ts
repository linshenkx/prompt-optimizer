import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h } from 'vue'
import { routerKey } from 'vue-router'
import {
  MAX_STORED_VIDEO_REFERENCES,
  MemoryStorageProvider,
  PreferenceService,
  type IImageStorageService,
} from '@prompt-optimizer/core'
import { createTestPinia } from '../../utils/pinia-test-helpers'
import { setPiniaServices } from '../../../src/plugins/pinia'
import { useMediaHandoff } from '../../../src/composables/media/useMediaHandoff'
import { useImageImage2ImageSession } from '../../../src/stores/session/useImageImage2ImageSession'
import { useImageMultiImageSession } from '../../../src/stores/session/useImageMultiImageSession'
import { useArenaSession } from '../../../src/stores/session/useArenaSession'
import { useVideoCreateSession } from '../../../src/stores/session/useVideoCreateSession'
import { MULTIIMAGE_MAX_REQUEST_BYTES } from '../../../src/utils/image-batch-budget'

const toastMock = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}))

const confirmMock = vi.hoisted(() => ({
  warning: vi.fn(async () => true),
}))

vi.mock('../../../src/composables/ui/useToast', () => ({
  useToast: () => toastMock,
}))

vi.mock('../../../src/composables/ui/useConfirmDialog', () => ({
  useConfirmDialog: () => confirmMock,
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string, params?: Record<string, unknown>) =>
        params ? `${key}:${JSON.stringify(params)}` : key,
    }),
  }
})

function createMemoryImageStorage(): IImageStorageService {
  const map = new Map<string, { data: string; metadata: { id: string; mimeType: string; sizeBytes: number; createdAt: number; accessedAt: number; source: 'generated' | 'uploaded' } }>()
  return {
    saveImage: vi.fn(async (record) => {
      map.set(record.metadata.id, {
        data: record.data,
        metadata: {
          id: record.metadata.id,
          mimeType: record.metadata.mimeType,
          sizeBytes: record.metadata.sizeBytes,
          createdAt: record.metadata.createdAt,
          accessedAt: record.metadata.accessedAt,
          source: record.metadata.source,
        },
      })
    }),
    getImage: vi.fn(async (id) => map.get(id) ?? null),
    getMetadata: vi.fn(async (id) => map.get(id)?.metadata ?? null),
    listAllMetadata: vi.fn(async () => Array.from(map.values(), (item) => item.metadata)),
    deleteImage: vi.fn(async (id) => { map.delete(id) }),
    deleteImages: vi.fn(async (ids) => { ids.forEach((id) => map.delete(id)) }),
    getStorageStats: vi.fn(async () => ({ count: map.size, totalBytes: 0 })),
    getConfig: vi.fn(() => ({ maxCacheSize: 50_000_000, maxCount: 500, quotaStrategy: 'evict' })),
    updateConfig: vi.fn(),
    clearAll: vi.fn(async () => { map.clear() }),
  } as unknown as IImageStorageService
}

function setupHandoff(initialPath = '/image/text2image') {
  const storage = new MemoryStorageProvider()
  const preferenceService = new PreferenceService(storage)
  const imageStorageService = createMemoryImageStorage()
  const ctx = createTestPinia({ preferenceService, imageStorageService })
  setPiniaServices(ctx.services)
  const push = vi.fn(async (path: string) => {
    router.currentRoute.value.path = path
  })
  const router = {
    currentRoute: { value: { path: initialPath } },
    push,
  }
  let api!: ReturnType<typeof useMediaHandoff>
  const app = createApp({
    setup() {
      api = useMediaHandoff()
      return () => h('div')
    },
  })
  app.use(ctx.pinia)
  app.provide(routerKey, router as never)
  const host = document.createElement('div')
  app.mount(host)
  return {
    api,
    push,
    preferenceService,
    imageStorageService,
    pinia: ctx.pinia,
    unmount: () => app.unmount(),
  }
}

describe('useMediaHandoff', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    confirmMock.warning.mockResolvedValue(true)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('sends a generated image to I2I, preserves prompt, saves session before routing, and confirms replacement', async () => {
    const env = setupHandoff()
    const i2i = useImageImage2ImageSession(env.pinia)
    i2i.updatePrompt('Keep this editing instruction')
    i2i.updateOptimizedResult({ optimizedPrompt: 'Optimized edit prompt', chainId: 'c1', versionId: 'v1' })

    const order: string[] = []
    const origSave = i2i.saveSession
    vi.spyOn(i2i, 'saveSession').mockImplementation(async () => {
      order.push('save')
      return origSave()
    })
    env.push.mockImplementationOnce(async (path: string) => {
      order.push(`push:${path}`)
    })

    const releaseLease = vi.fn(() => order.push('release'))
    const ok = await env.api.sendToImage2Image({ b64: 'AAA=', mimeType: 'image/png' }, { releaseLease })

    expect(ok).toBe(true)
    expect(i2i.originalPrompt).toBe('Keep this editing instruction')
    expect(i2i.optimizedPrompt).toBe('Optimized edit prompt')
    expect(i2i.inputImageId).toMatch(/^img_/)
    expect(order).toEqual(['save', 'push:/image/image2image', 'release'])

    // Replacing existing image asks confirmation and honors cancellation.
    confirmMock.warning.mockResolvedValueOnce(false)
    const cancelled = await env.api.sendToImage2Image({ b64: 'BBB=', mimeType: 'image/png' })
    expect(cancelled).toBe(false)
    expect(confirmMock.warning).toHaveBeenCalledTimes(1)
    expect(i2i.inputImageB64).toBe('AAA=')
    env.unmount()
  })

  it('appends to MultiImage reusing assetId and warns when total payload exceeds budget', async () => {
    const env = setupHandoff()
    const multi = useImageMultiImageSession(env.pinia)
    await env.imageStorageService.saveImage({
      metadata: {
        id: 'img_existing',
        mimeType: 'image/png',
        sizeBytes: 10,
        createdAt: 1,
        accessedAt: 1,
        source: 'generated',
      },
      data: 'EXISTING',
    })
    await multi.addInputImage({ assetId: 'img_existing', b64: 'EXISTING', mimeType: 'image/png' })

    const bigB64 = 'A'.repeat(MULTIIMAGE_MAX_REQUEST_BYTES + 16)
    await env.imageStorageService.saveImage({
      metadata: {
        id: 'img_big',
        mimeType: 'image/jpeg',
        sizeBytes: bigB64.length,
        createdAt: 2,
        accessedAt: 2,
        source: 'generated',
      },
      data: bigB64,
    })

    const ok = await env.api.sendToMultiImage({ assetId: 'img_big' })
    expect(ok).toBe(true)
    expect(multi.inputImages).toHaveLength(2)
    expect(multi.inputImages[0].assetId).toBe('img_existing')
    expect(multi.inputImages[1].assetId).toBe('img_big')
    expect(toastMock.warning).toHaveBeenCalledWith(expect.stringContaining('mediaHandoff.sentToMultiImageBudgetWarning'))
    expect(env.push).toHaveBeenCalledWith('/image/multiimage')
    env.unmount()
  })

  it('hands off images to Video modes, clears last_frame on next shot, preserves prompts, and guards limits/extension', async () => {
    const env = setupHandoff()
    const video = useVideoCreateSession(env.pinia)
    video.state.originalPrompt = 'Slow tracking shot through mist'
    video.state.optimizedPrompt = 'Dynamic dolly shot in morning fog'

    await env.imageStorageService.saveImage({
      metadata: { id: 'img_first', mimeType: 'image/png', sizeBytes: 4, createdAt: 1, accessedAt: 1, source: 'generated' },
      data: 'AAAA',
    })
    await env.imageStorageService.saveImage({
      metadata: { id: 'img_last', mimeType: 'image/png', sizeBytes: 4, createdAt: 2, accessedAt: 2, source: 'generated' },
      data: 'BBBB',
    })
    await env.imageStorageService.saveImage({
      metadata: { id: 'img_next', mimeType: 'image/jpeg', sizeBytes: 4, createdAt: 3, accessedAt: 3, source: 'generated' },
      data: 'CCCC',
    })

    // Cannot set last_frame without first_frame.
    expect(await env.api.sendToVideo({ assetId: 'img_last' }, 'last_frame')).toBe(false)
    expect(toastMock.warning).toHaveBeenCalledWith('video.addFirstFrame')

    // Set first_frame then last_frame.
    expect(await env.api.sendToVideo({ assetId: 'img_first' }, 'first_frame')).toBe(true)
    expect(await env.api.sendToVideo({ assetId: 'img_last' }, 'last_frame')).toBe(true)
    expect(video.state.capabilityMode).toBe('frames')
    expect(video.firstFrame?.id).toBe('img_first')
    expect(video.lastFrame?.id).toBe('img_last')

    // Next-shot continuation clears old last_frame and keeps dynamic prompts intact.
    expect(await env.api.sendToVideo({ assetId: 'img_next' }, 'first_frame', { clearLastFrame: true, nextShot: true, skipNavigate: true })).toBe(true)
    expect(video.firstFrame?.id).toBe('img_next')
    expect(video.lastFrame).toBeUndefined()
    expect(video.state.originalPrompt).toBe('Slow tracking shot through mist')
    expect(video.state.optimizedPrompt).toBe('Dynamic dolly shot in morning fog')

    // Reference limit enforcement.
    video.state.images = Array.from({ length: MAX_STORED_VIDEO_REFERENCES }, (_, i) => ({
      _type: 'image-ref',
      id: `img_ref_${i}`,
      name: `ref-${i}.png`,
      role: 'reference_image',
    }))
    expect(await env.api.sendToVideo({ assetId: 'img_next' }, 'reference_image')).toBe(false)
    expect(toastMock.warning).toHaveBeenCalledWith(expect.stringContaining('video.error.tooManyReferences'))

    // Chrome extension guard.
    vi.stubGlobal('location', { ...window.location, protocol: 'chrome-extension:' })
    expect(await env.api.sendToVideo({ assetId: 'img_next' }, 'first_frame')).toBe(false)
    expect(toastMock.warning).toHaveBeenCalledWith('mediaHandoff.videoExtensionDisabled')
    env.unmount()
  })

  it('appends image reference to Arena session reusing assetId and rolls back on save failure', async () => {
    const env = setupHandoff()
    const arena = useArenaSession(env.pinia)
    await env.imageStorageService.saveImage({
      metadata: { id: 'img_arena_1', mimeType: 'image/png', sizeBytes: 4, createdAt: 1, accessedAt: 1, source: 'generated' },
      data: 'DDDD',
    })

    const releaseLease = vi.fn()
    expect(await env.api.sendToArena({ assetId: 'img_arena_1' }, { releaseLease })).toBe(true)
    expect(arena.state.images).toEqual([{ id: 'img_arena_1', _type: 'image-ref' }])
    expect(releaseLease).toHaveBeenCalledTimes(1)
    expect(env.push).toHaveBeenCalledWith('/arena')

    // Verify rollback when preference write fails.
    vi.spyOn(env.preferenceService, 'set').mockRejectedValueOnce(new Error('disk full'))
    if (typeof env.preferenceService.compareAndSet === 'function') {
      vi.spyOn(env.preferenceService, 'compareAndSet').mockRejectedValueOnce(new Error('disk full'))
    }
    const releaseOnFail = vi.fn()
    expect(await env.api.sendToArena({ assetId: 'img_arena_1' }, { releaseLease: releaseOnFail })).toBe(false)
    expect(arena.state.images).toHaveLength(1)
    expect(releaseOnFail).toHaveBeenCalledTimes(1)
    env.unmount()
  })
})
