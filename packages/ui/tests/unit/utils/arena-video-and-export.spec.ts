import { describe, expect, it, vi } from 'vitest'
import {
  createArenaContestant,
  createArenaState,
  FAL_KLING_I2V,
  FAL_VEO31_T2V,
  SEEDANCE_FLAGSHIP,
  type ArenaResult,
  type VideoService,
} from '@prompt-optimizer/core'
import {
  cancelArenaVideoTask,
  executeArenaVideoRun,
  isVideoContestantCompatible,
  resolveArenaVideoInputPlan,
} from '../../../src/stores/session/useArenaVideoRunner'
import {
  buildArenaExportData,
  buildArenaMarkdownSummary,
  type ArenaExportLabels,
} from '../../../src/utils/arena-export-shared'
import { createArenaHtmlReport } from '../../../src/utils/arena-export-html'
import { createArenaComparisonPng } from '../../../src/utils/arena-export-png'

const LABELS: ArenaExportLabels = {
  htmlLang: 'en-US',
  titleSuffix: 'Arena Report',
  eyebrow: 'Arena Benchmark',
  eyebrowBlind: 'Blind Benchmark',
  promptTitle: 'Prompt',
  referenceImagesTitle: 'Reference Images',
  columnsTitle: 'Columns',
  reasoningTitle: 'Reasoning',
  outputTitle: 'Output',
  previewTab: 'Preview',
  sourceTab: 'Source',
  copyButton: 'Copy',
  copiedButton: 'Copied',
  copyFailedButton: 'Failed',
  gridView: 'Grid',
  stackView: 'Stack',
  emptyOutput: 'Empty',
  errorPrefix: 'Error',
  truncatedNote: 'Truncated',
  pngImportNote: 'Drop PNG to import',
  htmlArtifactTitle: 'HTML Artifact',
  htmlArtifactHint: 'Export HTML',
  htmlArtifactLines: (n) => `${n} lines`,
  svgPreviewBadge: 'SVG',
  videoPreviewBadge: 'VIDEO',
  videoOpenLink: 'Open video',
  videoExpiredNote: 'Expired',
  statusSuccess: 'Done',
  statusError: 'Error',
  statusCancelled: 'Cancelled',
  statusRunning: 'Running',
  statusPending: 'Idle',
  markdownModel: 'Model',
  markdownParams: 'Params',
  markdownStatus: 'Status',
  markdownTtft: 'TTFT',
  markdownDuration: 'Duration',
  markdownSpeed: 'Speed',
  markdownTokens: 'Tokens',
  markdownExcerpt: 'Excerpt',
  markdownRefImages: (n) => `Refs: ${n}`,
  blindModeLabel: 'Blind mode',
  modelLabel: (letter) => `Model ${letter}`,
}

describe('Arena video input mapping & runner', () => {
  it('maps shared reference images to frames or references based on model capabilities', () => {
    const t2vOnly = { capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false } }
    const flf = { capabilities: { text2video: false, firstFrame: true, firstLastFrame: true, maxReferenceImages: 0, supportsCancel: true } }
    const full = { capabilities: { text2video: true, firstFrame: true, firstLastFrame: true, maxReferenceImages: 4, supportsCancel: true } }

    expect(resolveArenaVideoInputPlan(t2vOnly, 0)).toEqual({ mode: 'text2video', roles: [] })
    expect(isVideoContestantCompatible(t2vOnly, 1)).toBe(false)
    expect(isVideoContestantCompatible(flf, 0)).toBe(false)
    expect(resolveArenaVideoInputPlan(flf, 1)).toEqual({ mode: 'frames', roles: ['first_frame'] })
    expect(resolveArenaVideoInputPlan(flf, 2)).toEqual({ mode: 'frames', roles: ['first_frame', 'last_frame'] })
    expect(resolveArenaVideoInputPlan(full, 2, 'references')).toEqual({ mode: 'references', roles: ['reference_image', 'reference_image'] })
    expect(resolveArenaVideoInputPlan(full, 3)).toEqual({ mode: 'references', roles: ['reference_image', 'reference_image', 'reference_image'] })
  })

  it('submits, polls to success, and cancels video tasks cleanly', async () => {
    const model = createArenaContestant({
      id: 'col-video',
      kind: 'video',
      configKey: 'vid-ark',
      modelId: SEEDANCE_FLAGSHIP,
      paramOverrides: { duration: 5, resolution: '720p', ratio: '16:9', audio: true },
    })
    const live: ArenaResult = {
      runId: 'run-1',
      fingerprint: '',
      prompt: 'Cinematic tracking shot',
      inputs: [],
      model,
      status: 'running',
      output: { result: '', reasoning: '' },
      images: [],
      startedAt: 1000,
    }
    const videoService: Partial<VideoService> = {
      getConfig: vi.fn().mockResolvedValue({
        id: 'vid-ark',
        providerId: 'ark',
        name: 'Ark',
        modelId: SEEDANCE_FLAGSHIP,
        baseURL: 'https://ark.cn-beijing.volces.com/api/v3',
        apiKey: 'secret',
        enabled: true,
      }),
      create: vi.fn().mockResolvedValue('cgt-123'),
      query: vi.fn()
        .mockResolvedValueOnce({ id: 'cgt-123', status: 'running' })
        .mockResolvedValueOnce({
          id: 'cgt-123',
          status: 'succeeded',
          videoUrl: 'https://cdn.example.test/out.mp4',
          usage: { outputTokens: 50000 },
        }),
      cancel: vi.fn().mockResolvedValue(undefined),
    }

    const controller = new AbortController()
    const persistSnapshot = vi.fn().mockResolvedValue(true)

    await executeArenaVideoRun({
      live,
      model,
      inputs: [],
      services: {} as any,
      signal: controller.signal,
      isCurrent: () => !controller.signal.aborted,
      persistSnapshot,
      registerGcLease: vi.fn(),
      videoServiceOverride: videoService as VideoService,
      pollDelaysMs: [0],
    })

    expect(live.status).toBe('success')
    expect(live.video?.taskId).toBe('cgt-123')
    expect(live.video?.videoUrl).toBe('https://cdn.example.test/out.mp4')
    expect(live.video?.cost?.amount).toBeCloseTo(3.5, 2)
    expect(persistSnapshot).toHaveBeenCalledTimes(1)

    const cancelled = await cancelArenaVideoTask(live, videoService as VideoService)
    expect(cancelled).toBe(true)
    expect(videoService.cancel).toHaveBeenCalled()
  })
})

describe('Arena video column exports (Markdown, HTML, PNG)', () => {
  it('includes video cover frame, specs, duration, and cost across Markdown, HTML, and PNG exports', async () => {
    const state = createArenaState()
    const textCol = state.contestants[0]
    textCol.configKey = 'openai'
    textCol.modelId = 'gpt-4o'
    const videoCol = state.contestants[1]
    videoCol.kind = 'video'
    videoCol.configKey = 'fal-video'
    videoCol.modelId = FAL_VEO31_T2V
    videoCol.paramOverrides = { duration: 8, resolution: '1080p', ratio: '16:9', audio: true }

    state.prompt = 'Sunset over misty mountains'
    state.results[textCol.id] = {
      runId: 'r-text', fingerprint: 'fp1', prompt: state.prompt, inputs: [], model: textCol,
      status: 'success', output: { result: 'Poetic description', reasoning: '' }, images: [],
      startedAt: 1000, firstTokenAt: 1200, completedAt: 2200,
    }
    state.results[videoCol.id] = {
      runId: 'r-video', fingerprint: 'fp2', prompt: state.prompt, inputs: [], model: videoCol,
      status: 'success', output: { result: '', reasoning: '' }, images: [],
      video: {
        taskId: `fal:${FAL_KLING_I2V}:req-1`,
        status: 'succeeded',
        providerId: 'fal',
        modelId: FAL_VEO31_T2V,
        params: { duration: 8, resolution: '1080p', ratio: '16:9', audio: true },
        videoUrl: 'https://cdn.fal.test/veo.mp4',
        coverImage: { _type: 'image-ref', id: 'cover-asset-1' },
        cost: { amount: 0.48, currency: 'USD', basis: 'clip', estimated: true },
        submittedAt: 1000,
      },
      startedAt: 1000,
      completedAt: 19500,
    }

    const storageStub = {
      getImage: vi.fn().mockResolvedValue({
        data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z0sQAAAAASUVORK5CYII=',
        metadata: { mimeType: 'image/png' },
      }),
    }

    const data = await buildArenaExportData({
      state,
      anonymous: false,
      watermark: true,
      imageStorageService: storageStub,
      resolveDisplayName: (c) => c.kind === 'video' ? 'Veo 3.1 (fal)' : 'GPT-4o',
      resolveProviderName: (c) => c.kind === 'video' ? 'fal.ai' : 'OpenAI',
    })

    expect(data.columns[1].kind).toBe('video')
    expect(data.columns[1].video?.specsSummary).toBe('1080p · 16:9 · 8s · Audio')
    expect(data.columns[1].video?.costLabel).toBe('~$0.48')
    expect(data.columns[1].video?.coverImage).toMatch(/^data:image\/png;base64,/)

    const md = buildArenaMarkdownSummary(data, LABELS)
    expect(md).toContain('Veo 3.1 (fal) (fal.ai)')
    expect(md).toContain('1080p · 16:9 · 8s · Audio')
    expect(md).toContain('~$0.48')

    const htmlReport = createArenaHtmlReport({ data, labels: LABELS })
    expect(htmlReport.html).toContain('<video class="col-video-player"')
    expect(htmlReport.html).toContain('poster="data:image/png;base64,')
    expect(htmlReport.html).toContain('https://cdn.fal.test/veo.mp4')
    expect(htmlReport.html).toContain('~$0.48')

    // PNG canvas render check with minimal mock canvas
    const fillTextCalls: string[] = []
    const minimalPng = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
      0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ])
    const mockCtx: any = {
      font: '', fillStyle: '', strokeStyle: '', lineWidth: 1,
      measureText: (txt: string) => ({ width: txt.length * 8 }),
      fillRect: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), arcTo: vi.fn(),
      lineTo: vi.fn(), arc: vi.fn(), closePath: vi.fn(), fill: vi.fn(), stroke: vi.fn(),
      drawImage: vi.fn(),
      fillText: (txt: string) => { fillTextCalls.push(txt) },
    }
    const png = await (async () => {
      vi.stubGlobal('Image', class MockImage {
        naturalWidth = 320
        naturalHeight = 180
        width = 320
        height = 180
        onload: (() => void) | null = null
        onerror: (() => void) | null = null
        set src(_value: string) {
          queueMicrotask(() => this.onload?.())
        }
      })
      try {
        return await createArenaComparisonPng({
          data,
          labels: LABELS,
          canvasFactory: () => ({
            width: 0,
            height: 0,
            getContext: () => mockCtx,
            toBlob: (cb: (b: Blob) => void) => cb(new Blob([minimalPng], { type: 'image/png' })),
          } as any),
        })
      } finally {
        vi.unstubAllGlobals()
      }
    })()
    expect(png.blob.type).toBe('image/png')
    expect(mockCtx.drawImage).toHaveBeenCalledTimes(1)
    expect(fillTextCalls.some(t => t.includes('1080p · 16:9 · 8s · Audio'))).toBe(true)
    expect(fillTextCalls.some(t => t.includes('~$0.48'))).toBe(true)
  })
})
