import { describe, expect, it, vi } from 'vitest'
import { createArenaState, type ArenaState } from '@prompt-optimizer/core'
import {
  ARENA_BENCHMARK_PNG_KEYWORD,
  ARENA_BENCHMARK_SCHEMA_VERSION,
  buildArenaBenchmarkPayload,
  buildArenaExportData,
  buildArenaMarkdownSummary,
  dataUrlToImageInputRef,
  looksLikeArenaBenchmarkPng,
  readArenaBenchmarkFromPng,
  type ArenaExportLabels,
} from '../../../src/utils/arena-export-shared'
import { createArenaHtmlReport } from '../../../src/utils/arena-export-html'
import {
  createArenaComparisonPng,
  extractProseOutsideCodeFence,
  sanitizeSvgForCanvas,
} from '../../../src/utils/arena-export-png'
import { insertPngInternationalTextChunk } from '../../../src/utils/favorite-share-export'

const MINIMAL_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
])

const LABELS: ArenaExportLabels = {
  htmlLang: 'en-US',
  titleSuffix: 'Arena Benchmark Report',
  eyebrow: 'Prompt Optimizer · Arena Benchmark',
  eyebrowBlind: 'Prompt Optimizer · Blind Challenge',
  promptTitle: 'Prompt',
  referenceImagesTitle: 'Reference Images',
  columnsTitle: 'Model Comparison',
  reasoningTitle: 'Reasoning Process',
  outputTitle: 'Output',
  previewTab: 'Live Preview',
  sourceTab: 'Source',
  copyButton: 'Copy',
  copiedButton: 'Copied',
  copyFailedButton: 'Failed',
  gridView: 'Side by side',
  stackView: 'Stacked',
  emptyOutput: 'No output',
  errorPrefix: 'Error',
  truncatedNote: 'Truncated',
  pngImportNote: 'Drop original PNG into Arena',
  htmlArtifactTitle: 'Interactive HTML Artifact',
  htmlArtifactHint: 'Export HTML report for live interactive preview',
  htmlArtifactLines: (count) => `${count} lines of HTML`,
  svgPreviewBadge: 'SVG Rendered',
  statusSuccess: 'Done',
  statusError: 'Error',
  statusCancelled: 'Cancelled',
  statusRunning: 'Running',
  statusPending: 'Idle',
  markdownModel: 'Model',
  markdownParams: 'Parameters',
  markdownStatus: 'Status',
  markdownTtft: 'TTFT',
  markdownDuration: 'Duration',
  markdownSpeed: 'Speed',
  markdownTokens: 'Tokens',
  markdownExcerpt: 'Output Excerpt',
  markdownRefImages: (count) => `Reference images: ${count}`,
  blindModeLabel: 'Blind anonymous mode',
  modelLabel: (letter) => `Model ${letter}`,
}

const createSampleState = (): ArenaState => {
  const state = createArenaState()
  state.prompt = 'Create a responsive pricing card'
  state.images = [{ id: 'ref-1', _type: 'image-ref' }]
  const [a, b] = state.contestants
  a.configKey = 'cfg-secret-a'
  a.modelId = 'gpt-5-preview'
  a.paramOverrides = { reasoning_effort: 'high', temperature: 0.2 }
  b.configKey = 'cfg-secret-b'
  b.modelId = 'claude-opus-4'

  state.results[a.id] = {
    runId: 'run-a',
    fingerprint: 'fp-a',
    prompt: state.prompt,
    inputs: state.images,
    model: a,
    effective: {
      providerId: 'openai',
      modelId: 'gpt-5-preview',
      connection: { apiKey: 'sk-SUPER-SECRET', baseURL: 'https://private.example/v1' },
      parameters: { reasoning_effort: 'high', temperature: 0.2 },
    },
    status: 'success',
    output: {
      result: '```html\n<!doctype html><html><body><h1>Pricing</h1></body></html>\n```',
      reasoning: 'Plan card grid first',
      tokenUsage: { inputTokens: 120, outputTokens: 200, cachedInputTokens: 20, totalTokens: 320 },
    },
    images: [],
    startedAt: 1000,
    firstTokenAt: 1400,
    completedAt: 3400,
  }
  state.results[b.id] = {
    runId: 'run-b',
    fingerprint: 'fp-b',
    prompt: state.prompt,
    inputs: state.images,
    model: b,
    effective: {
      providerId: 'anthropic',
      modelId: 'claude-opus-4',
      connection: { Authorization: 'Bearer SECRET-TOKEN' },
      parameters: { effort: 'medium' },
    },
    status: 'success',
    output: {
      result: '<script>alert("xss")</script> Safe | line\ntwo',
      reasoning: 'Compare tiers',
      tokenUsage: { inputTokens: 100, outputTokens: 100, cachedInputTokens: null, totalTokens: 200 },
    },
    images: [],
    startedAt: 1000,
    firstTokenAt: 1300,
    completedAt: 2300,
  }
  return state
}

const createStorageStub = () => ({
  getImage: vi.fn(async (id: string) =>
    id === 'ref-1'
      ? { data: 'aW1hZ2U=', metadata: { mimeType: 'image/png', id, sizeBytes: 5, createdAt: 0, accessedAt: 0, source: 'uploaded' as const } }
      : null,
  ),
})

const createFakeCanvasFactory = () => () => {
  const ctx = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    measureText: (text: string) => ({ width: text.length * 8 }),
    fillRect: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arcTo: vi.fn(),
    closePath: vi.fn(),
    drawImage: vi.fn(),
  }
  return {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob([MINIMAL_PNG], { type: 'image/png' })),
  } as unknown as HTMLCanvasElement
}

describe('arena benchmark export & import', () => {
  it('masks identity in anonymous mode and excludes credentials from benchmark metadata', async () => {
    const state = createSampleState()
    const anonymousData = await buildArenaExportData({
      state,
      anonymous: true,
      watermark: true,
      imageStorageService: createStorageStub(),
      createdAt: '2026-12-31T08:00:00.000Z',
    })
    expect(anonymousData.columns.map((c) => c.displayName)).toEqual(['Model A', 'Model B'])
    expect(anonymousData.columns.every((c) => c.providerName === '' && c.parameterSummary === '')).toBe(true)

    const payload = buildArenaBenchmarkPayload(anonymousData)
    const serialized = JSON.stringify(payload)
    expect(payload.schemaVersion).toBe(ARENA_BENCHMARK_SCHEMA_VERSION)
    expect(payload.prompt).toBe(state.prompt)
    expect(payload.images).toHaveLength(1)
    expect(serialized).not.toMatch(/sk-SUPER-SECRET|SECRET-TOKEN|private\.example|cfg-secret|Authorization|effective/)
  })

  it('round-trips sanitized Unicode benchmark metadata through PNG iTXt chunks', () => {
    const payload = {
      schemaVersion: ARENA_BENCHMARK_SCHEMA_VERSION,
      format: 'arena-benchmark' as const,
      createdAt: '2026-12-31T08:00:00.000Z',
      prompt: '对比测试提示词：请绘制 SVG 架构图',
      images: [{ dataUrl: 'data:image/png;base64,aW1hZ2U=', mimeType: 'image/png' }],
    }
    const embedded = insertPngInternationalTextChunk(MINIMAL_PNG, ARENA_BENCHMARK_PNG_KEYWORD, JSON.stringify(payload))
    expect(looksLikeArenaBenchmarkPng('test.png', embedded)).toBe(true)
    expect(looksLikeArenaBenchmarkPng('plain.png', MINIMAL_PNG)).toBe(false)

    const restored = readArenaBenchmarkFromPng(embedded)
    expect(restored).toEqual(payload)
    expect(dataUrlToImageInputRef(restored.images[0].dataUrl)).toEqual({ b64: 'aW1hZ2U=', mimeType: 'image/png' })
    expect(() => readArenaBenchmarkFromPng(MINIMAL_PNG)).toThrow('arena.import.invalidPng')
  })

  it('renders a self-contained HTML report with sandboxed HTML previews and escaped text', async () => {
    const state = createSampleState()
    const data = await buildArenaExportData({
      state,
      anonymous: false,
      watermark: true,
      imageStorageService: createStorageStub(),
      createdAt: '2026-12-31T08:00:00.000Z',
    })
    const report = createArenaHtmlReport({ data, labels: LABELS })
    expect(report.html).toContain('sandbox="allow-scripts" referrerpolicy="no-referrer"')
    expect(report.html).toContain('<details class="reasoning">')
    expect(report.html).toContain('prompt.always200.com')
    expect(report.html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;')
    expect(report.html).not.toContain('sk-SUPER-SECRET')
    expect(report.html).not.toContain('<script>alert("xss")</script>')
    expect(report.html).not.toMatch(/https:\/\/(?:cdn|fonts|unpkg|jsdelivr)/i)
  })

  it('builds Markdown summary tables for both named and blind modes', async () => {
    const state = createSampleState()
    const namedData = await buildArenaExportData({ state, anonymous: false, watermark: true, imageStorageService: createStorageStub() })
    const mdNamed = buildArenaMarkdownSummary(namedData, LABELS)
    expect(mdNamed).toContain('gpt-5-preview (openai)')
    expect(mdNamed).toContain('reasoning_effort: high')
    expect(mdNamed).toContain('400ms')
    expect(mdNamed).toContain('100 tok/s')
    expect(mdNamed).toContain('Safe \\| line two')
    expect(mdNamed).toContain('Reference images: 1')
    expect(mdNamed).toContain('prompt.always200.com')

    const blindData = await buildArenaExportData({ state, anonymous: true, watermark: false, imageStorageService: createStorageStub() })
    const mdBlind = buildArenaMarkdownSummary(blindData, LABELS)
    expect(mdBlind).toContain('| Model A |')
    expect(mdBlind).not.toContain('gpt-5-preview')
    expect(mdBlind).not.toContain('reasoning_effort')
    expect(mdBlind).not.toContain('prompt.always200.com')
  })

  it('renders comparison PNG via canvasFactory and embeds recoverable benchmark metadata', async () => {
    vi.stubGlobal('Image', class MockImage {
      naturalWidth = 10
      naturalHeight = 10
      width = 10
      height = 10
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    })
    try {
      const state = createSampleState()
      const data = await buildArenaExportData({ state, anonymous: true, watermark: true, imageStorageService: createStorageStub() })
      const png = await createArenaComparisonPng({ data, labels: LABELS, canvasFactory: createFakeCanvasFactory() })
      const bytes = new Uint8Array(await png.blob.arrayBuffer())
      const restored = readArenaBenchmarkFromPng(bytes)
      expect(restored.prompt).toBe(state.prompt)
      expect(restored.images).toHaveLength(1)
      expect(JSON.stringify(restored)).not.toContain('sk-SUPER-SECRET')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('sanitizes pure SVG for safe canvas rendering and summarizes HTML artifacts cleanly', async () => {
    const safe = sanitizeSvgForCanvas('<svg viewBox="0 0 200 100"><circle cx="50" cy="50" r="40"/></svg>')
    expect(safe).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(safe).toContain('width="200"')
    expect(safe).toContain('height="100"')
    expect(sanitizeSvgForCanvas('<svg><script>alert(1)</script></svg>')).toBeNull()
    expect(sanitizeSvgForCanvas('<svg><image href="https://evil.test/a.png"/></svg>')).toBeNull()
    expect(sanitizeSvgForCanvas('<svg><foreignObject><div/></foreignObject></svg>')).toBeNull()

    expect(extractProseOutsideCodeFence('Design summary:\n```html\n<div>hi</div>\n```\nEnd note.')).toBe('Design summary:\nEnd note.')
    expect(extractProseOutsideCodeFence('```html\n<div>hi</div>\n```')).toBe('')

    const drawImage = vi.fn()
    const fillText = vi.fn()
    vi.stubGlobal('Image', class MockImage {
      naturalWidth = 200
      naturalHeight = 100
      width = 200
      height = 100
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    })
    try {
      const state = createSampleState()
      const [colA, colB] = state.contestants
      state.results[colA.id].output.result = '```svg\n<svg viewBox="0 0 200 100"><rect width="200" height="100" fill="#545bb8"/></svg>\n```'
      state.results[colB.id].output.result = 'Here is the card:\n```html\n<!doctype html><html><head><title>Pricing Card</title></head><body><h1>Hi</h1></body></html>\n```'
      const data = await buildArenaExportData({ state, anonymous: false, watermark: true, imageStorageService: createStorageStub() })
      const ctx = {
        font: '', fillStyle: '', strokeStyle: '', lineWidth: 1,
        measureText: (text: string) => ({ width: text.length * 8 }),
        fillRect: vi.fn(), stroke: vi.fn(), fill: vi.fn(), fillText,
        beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), arcTo: vi.fn(), closePath: vi.fn(),
        drawImage,
      }
      const canvasFactory = () => ({
        width: 0, height: 0, getContext: () => ctx,
        toBlob: (cb: (blob: Blob | null) => void) => cb(new Blob([MINIMAL_PNG], { type: 'image/png' })),
      }) as unknown as HTMLCanvasElement

      await createArenaComparisonPng({ data, labels: LABELS, canvasFactory })
      // Reference image + rendered SVG preview both drawn via drawImage
      expect(drawImage).toHaveBeenCalledTimes(2)
      const drawnTexts = fillText.mock.calls.map((args) => String(args[0]))
      expect(drawnTexts).toContain('SVG Rendered')
      expect(drawnTexts).toContain('Interactive HTML Artifact')
      expect(drawnTexts).toContain('Pricing Card')
      expect(drawnTexts).toContain('Here is the card:')
      expect(drawnTexts.some((line) => line.includes('<!doctype html>'))).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
