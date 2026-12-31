import { describe, expect, it, vi } from 'vitest'
import {
  MemoryStorageProvider,
  PreferenceService,
  type FavoritePrompt,
  type IImageStorageService,
  type VideoRun,
} from '@prompt-optimizer/core'
import { createTestPinia } from '../../utils/pinia-test-helpers'
import { setPiniaServices } from '../../../src/plugins/pinia'
import {
  buildTestResultExampleDraft,
  buildVideoResultExampleEntry,
} from '../../../src/utils/test-result-example-draft'
import { persistFavoriteExampleImages } from '../../../src/utils/favorite-example-images'
import { applyVideoFavoriteToSession } from '../../../src/utils/favorite-video-apply'
import { collectBackupImageReferences } from '../../../src/utils/image-resource-references'
import { useVideoCreateSession } from '../../../src/stores/session/useVideoCreateSession'

function createStore(): IImageStorageService {
  const map = new Map<string, { data: string; metadata: { id: string; mimeType: string; sizeBytes: number; createdAt: number; accessedAt: number; source: 'generated' | 'uploaded' } }>()
  return {
    saveImage: vi.fn(async (record) => {
      map.set(record.metadata.id, { data: record.data, metadata: { ...record.metadata } })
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

const sampleRun: VideoRun = {
  localId: 'run-local-1',
  variantId: 'b',
  source: 'workspace',
  id: 'task-42',
  status: 'succeeded',
  model: 'doubao-seedance-1-0-lite-250428',
  modelId: 'doubao-seedance-1-0-lite-250428',
  providerId: 'ark',
  modelName: 'Seedance',
  capabilityMode: 'frames',
  prompt: 'Pan slowly across neon rooftops.',
  params: { duration: 5, resolution: '720p', audio: true },
  images: [
    { _type: 'image-ref', id: 'img_ws_first', name: 'start.jpg', role: 'first_frame' },
    { _type: 'image-ref', id: 'img_ws_last', name: 'end.jpg', role: 'last_frame' },
  ],
  submittedAt: 1700000000000,
  videoUrl: 'https://cdn.example.invalid/expiring.mp4',
  expiresAt: 1700000003600,
  cost: { amount: 2.5, currency: 'CNY', basis: 'duration' },
}

describe('video favorite reproducible examples', () => {
  it('builds reproducible example metadata without expiring videoUrl and keeps backup references intact', () => {
    const entry = buildVideoResultExampleEntry({
      run: sampleRun,
      coverAssetId: 'img_cover_1',
      modelName: 'Seedance 2.0 Fast',
      specs: '5 s · 720p · Audio On',
      costLabel: '¥2.50',
    })

    expect(entry.example.images).toEqual([])
    expect(entry.example.imageAssetIds).toEqual(['img_cover_1'])
    expect(entry.example.inputImageAssetIds).toEqual(['img_ws_first', 'img_ws_last'])
    expect(entry.example.outputText).toBe('Seedance 2.0 Fast · 5 s · 720p · Audio On · ¥2.50')
    expect(entry.example.parameters).toMatchObject({
      capabilityMode: 'frames',
      duration: '5',
      resolution: '720p',
      audio: 'true',
    })
    expect(entry.example.metadata).toMatchObject({
      coverAssetId: 'img_cover_1',
      modelName: 'Seedance 2.0 Fast',
      taskId: 'task-42',
      videoInputImages: [
        { assetId: 'img_ws_first', name: 'start.jpg', role: 'first_frame' },
        { assetId: 'img_ws_last', name: 'end.jpg', role: 'last_frame' },
      ],
    })

    const draft = buildTestResultExampleDraft([entry], sampleRun.prompt)
    expect(draft.variables).toEqual([])

    const templatedEntry = buildVideoResultExampleEntry({
      run: { ...sampleRun, prompt: 'Pan slowly across {{city}} rooftops.' },
    })
    expect(buildTestResultExampleDraft([templatedEntry]).variables.map((v) => v.name)).toEqual(['city'])

    const favorite: FavoritePrompt = {
      id: 'fav-1',
      title: 'Neon Rooftops',
      content: sampleRun.prompt,
      tags: [],
      functionMode: 'video',
      useCount: 0,
      createdAt: 1,
      updatedAt: 1,
      metadata: {
        media: { coverAssetId: 'img_cover_1', assetIds: ['img_cover_1'] },
        reproducibility: draft,
      },
    }

    const refs = collectBackupImageReferences({}, { favorites: [favorite] })
    expect(Array.from(refs.favoriteImages).sort()).toEqual([
      'img_cover_1',
      'img_ws_first',
      'img_ws_last',
    ])
  })

  it('copies cover and input frame assets to favorite storage, remaps metadata IDs, and replays into video session', async () => {
    const workspaceStorage = createStore()
    const favoriteStorage = createStore()
    const preferenceService = new PreferenceService(new MemoryStorageProvider())
    const ctx = createTestPinia({ preferenceService, imageStorageService: workspaceStorage, favoriteImageStorageService: favoriteStorage })
    setPiniaServices(ctx.services)

    await workspaceStorage.saveImage({
      metadata: { id: 'img_cover_1', mimeType: 'image/jpeg', sizeBytes: 4, createdAt: 1, accessedAt: 1, source: 'generated' },
      data: 'COVER',
    })
    await workspaceStorage.saveImage({
      metadata: { id: 'img_ws_first', mimeType: 'image/jpeg', sizeBytes: 4, createdAt: 2, accessedAt: 2, source: 'uploaded' },
      data: 'FIRST',
    })
    await workspaceStorage.saveImage({
      metadata: { id: 'img_ws_last', mimeType: 'image/jpeg', sizeBytes: 4, createdAt: 3, accessedAt: 3, source: 'uploaded' },
      data: 'LAST',
    })

    const draft = buildTestResultExampleDraft([
      buildVideoResultExampleEntry({ run: sampleRun, coverAssetId: 'img_cover_1' }),
    ])
    const persisted = await persistFavoriteExampleImages(draft, favoriteStorage, workspaceStorage)
    const example = persisted.examples[0]

    expect(example.imageAssetIds).toHaveLength(1)
    expect(example.inputImageAssetIds).toHaveLength(2)
    expect(example.metadata?.coverAssetId).toBe(example.imageAssetIds[0])
    const mappedInputs = example.metadata?.videoInputImages as Array<{ assetId: string; role: string; name: string }>
    expect(mappedInputs.map((item) => item.assetId)).toEqual(example.inputImageAssetIds)
    expect(mappedInputs.map((item) => item.role)).toEqual(['first_frame', 'last_frame'])

    // Replay into a fresh workspace storage so copy-back from favoriteStorage is exercised.
    const freshWorkspaceStorage = createStore()
    const freshCtx = createTestPinia({ preferenceService, imageStorageService: freshWorkspaceStorage, favoriteImageStorageService: favoriteStorage })
    setPiniaServices(freshCtx.services)
    const video = useVideoCreateSession(freshCtx.pinia)

    const result = await applyVideoFavoriteToSession({
      brief: 'Rooftops brief',
      prompt: sampleRun.prompt,
      selectedExample: example,
      favoriteStorage,
    })

    expect(result).toEqual({ saved: true, restoredImages: 2, missingImages: 0 })
    expect(video.state.originalPrompt).toBe('Rooftops brief')
    expect(video.state.optimizedPrompt).toBe(sampleRun.prompt)
    expect(video.state.capabilityMode).toBe('frames')
    expect(video.firstFrame?.name).toBe('start.jpg')
    expect(video.lastFrame?.name).toBe('end.jpg')
  })
})
