import { afterEach, describe, expect, it, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import type { FavoritePrompt } from '@prompt-optimizer/core'
import {
  DEFAULT_FAVORITE_SHARE_SECTIONS,
  createFavoriteShareHtml,
  createFavoriteSharePng,
  readFavoriteSharePackage,
} from '../../../src/utils/favorite-share-export'
import { extractVisualRecipeSummary, sanitizePublicModelSummary } from '../../../src/utils/visual-recipe-card'

const createRecipeFavorite = (): FavoritePrompt => ({
  id: 'fav-video-recipe',
  title: 'Orbit Product Recipe',
  description: 'Reusable product orbit lighting & motion recipe',
  content: 'Slow orbit around {{product}} on {{surface}}, soft rim lighting.',
  createdAt: 1700000000000,
  updatedAt: 1700000001000,
  tags: ['video', 'product'],
  useCount: 3,
  functionMode: 'video',
  metadata: {
    media: {
      coverAssetId: 'cover-1',
    },
    reproducibility: {
      variables: [
        {
          name: 'product',
          description: 'Hero product',
          type: 'string',
          required: true,
          defaultValue: 'frosted glass perfume bottle',
          options: ['perfume bottle', 'ceramic vase'],
        },
        {
          name: 'surface',
          required: false,
          defaultValue: 'wet dark slate',
          options: [],
        },
      ],
      examples: [
        {
          id: 'ex-001',
          text: 'Slow orbit around frosted glass perfume bottle on wet dark slate.',
          parameters: {
            duration: '5',
            ratio: '16:9',
            product: 'frosted glass perfume bottle',
          },
          outputText: 'Seedance Pro · 5s · 16:9 · https://internal.example/v1',
          images: ['https://cdn.public.example/cover.png'],
          imageAssetIds: ['cover-1'],
          inputImages: ['https://cdn.public.example/ref.png'],
          inputImageAssetIds: ['ref-1'],
          metadata: {
            modelName: 'Seedance Pro',
            videoParams: { duration: 5, ratio: '16:9', resolution: '1080p' },
          },
        },
      ],
    },
  },
})

const makeImageStorage = () => ({
  getImage: async (id: string) => ({
    metadata: { id, mimeType: 'image/png', sizeBytes: 4, createdAt: 1, source: 'generated' as const },
    data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  }),
})

describe('visual recipe card and round-trip import', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sanitizes model summaries and extracts recipe metadata', () => {
    expect(sanitizePublicModelSummary('Seedance Pro · 5s · https://secret.example/v1 · 16:9')).toBe(
      'Seedance Pro · 5s · 16:9',
    )
    const summary = extractVisualRecipeSummary(createRecipeFavorite())
    expect(summary.isRecipe).toBe(true)
    expect(summary.hasVideoCover).toBe(true)
    expect(summary.variables.map((v) => v.name)).toEqual(['product', 'surface'])
    expect(summary.referenceMediaCount).toBe(2)
    expect(summary.outputMediaCount).toBe(3)
    expect(summary.modelSpecs).toEqual(['Seedance Pro · 5s · 16:9'])
  })

  it('round-trips visual recipe variables, defaults, and examples through HTML and PNG cards', async () => {
    const favorite = createRecipeFavorite()
    const storage = makeImageStorage()

    const htmlExport = await createFavoriteShareHtml({
      favorite,
      sections: { ...DEFAULT_FAVORITE_SHARE_SECTIONS, examples: true },
      imageStorageServices: [storage],
    })
    const htmlText = await htmlExport.blob.text()
    expect(htmlText).toContain('Visual Recipe')
    expect(htmlText).toContain('{{product}}')
    expect(htmlText).toContain('frosted glass perfume bottle')
    expect(htmlText).toContain('Video Cover')
    expect(htmlText).toContain('Reference Input')

    const htmlPkgBytes = readFavoriteSharePackage(htmlText)
    const htmlFavorites = JSON.parse(strFromU8(unzipSync(htmlPkgBytes)['favorites.json'])).favorites
    expect(htmlFavorites[0].metadata.reproducibility.variables).toHaveLength(2)
    expect(htmlFavorites[0].metadata.reproducibility.variables[0].defaultValue).toBe('frosted glass perfume bottle')

    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
      0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ])
    const fakeCtx = {
      font: '',
      fillStyle: '',
      measureText: (text: string) => ({ width: text.length * 10 }),
      fillRect: () => {},
      fillText: () => {},
      drawImage: () => {},
    }
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: () => fakeCtx,
      toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob([pngBytes], { type: 'image/png' })),
    } as unknown as HTMLCanvasElement

    vi.stubGlobal('Image', class MockImage {
      naturalWidth = 100
      naturalHeight = 100
      width = 100
      height = 100
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    })
    const pngExport = await createFavoriteSharePng({
      favorite,
      sections: { ...DEFAULT_FAVORITE_SHARE_SECTIONS, examples: true },
      imageStorageServices: [storage],
      canvasFactory: () => fakeCanvas,
    })
    const exportedBytes = new Uint8Array(await pngExport.blob.arrayBuffer())
    const importedBytes = readFavoriteSharePackage(exportedBytes)
    const pngFavorites = JSON.parse(strFromU8(unzipSync(importedBytes)['favorites.json'])).favorites
    expect(pngFavorites[0].metadata.reproducibility.variables[0].defaultValue).toBe('frosted glass perfume bottle')
    expect(pngFavorites[0].metadata.reproducibility.examples[0].parameters.ratio).toBe('16:9')
  })
})
