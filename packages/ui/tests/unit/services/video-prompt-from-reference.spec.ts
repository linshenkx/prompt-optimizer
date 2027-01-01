import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildSampledFramesPrompt,
  buildVideoReferencePromptContext,
  computeSampleTimestamps,
  estimateSampleFrameCount,
  extractVideoPrompt,
  extractVideoPromptPreview,
  fetchReferenceVideoFile,
  MAX_REMOTE_VIDEO_BYTES,
  MAX_SAMPLE_FRAMES,
  MIN_CLIP_SECONDS,
  MIN_SAMPLE_FRAMES,
  normalizeClipRange,
} from '../../../src/services/video-prompt-from-reference'

describe('video-prompt-from-reference helpers', () => {
  it('normalizes clip ranges and returns null for full-clip or invalid durations', () => {
    expect(normalizeClipRange(null, 10)).toBeNull()
    expect(normalizeClipRange({ start: 0, end: 10 }, null)).toBeNull()
    expect(normalizeClipRange({ start: 0, end: 0.8 }, 0.8)).toBeNull()
    expect(normalizeClipRange({ start: 0, end: 10 }, 10)).toBeNull()
    expect(normalizeClipRange({ start: 0.04, end: 9.97 }, 10)).toBeNull()

    expect(normalizeClipRange({ start: 2, end: 8 }, 20)).toEqual({ start: 2, end: 8 })
    expect(normalizeClipRange({ start: -5, end: 5 }, 20)).toEqual({ start: 0, end: 5 })
    expect(normalizeClipRange({ start: 19.5, end: 25 }, 20)).toEqual({
      start: 20 - MIN_CLIP_SECONDS,
      end: 20,
    })
    expect(normalizeClipRange({ start: 5, end: 5.2 }, 20)).toEqual({
      start: 5,
      end: 5 + MIN_CLIP_SECONDS,
    })
  })

  it('computes bounded monotonic timestamps within full or trimmed clips', () => {
    const shortTimestamps = computeSampleTimestamps(2)
    expect(shortTimestamps.length).toBe(MIN_SAMPLE_FRAMES)
    expect(shortTimestamps[0]).toBe(0)
    expect(shortTimestamps.at(-1)!).toBeLessThan(2)

    const longTimestamps = computeSampleTimestamps(60)
    expect(longTimestamps.length).toBe(MAX_SAMPLE_FRAMES)
    for (let i = 1; i < longTimestamps.length; i++) {
      expect(longTimestamps[i]).toBeGreaterThan(longTimestamps[i - 1])
    }

    const trimmed = computeSampleTimestamps(30, { start: 4, end: 10 })
    expect(trimmed.length).toBe(9)
    expect(trimmed[0]).toBe(4)
    expect(trimmed.at(-1)!).toBeGreaterThan(9.5)
    expect(trimmed.at(-1)!).toBeLessThan(10)

    expect(estimateSampleFrameCount(30, { start: 4, end: 10 })).toBe(9)
    expect(estimateSampleFrameCount(null)).toBe(8)
  })

  it('builds a chronological sampled-frames prompt while preserving the base template', () => {
    const prompt = buildSampledFramesPrompt(
      'Return {"prompt":"..."}',
      [{ timestamp: 2 }, { timestamp: 4.5 }, { timestamp: 7 }],
      { start: 2, end: 7 },
    )
    expect(prompt).toContain('2.0s to 7.0s, 5.0s total')
    expect(prompt).toContain('#1 (2.0s), #2 (4.5s), #3 (7.0s)')
    expect(prompt).toContain('continuous video sequence')
    expect(prompt).toContain('Return {"prompt":"..."}')
  })

  it('extracts JSON prompts and falls back cleanly on plain prose with headings', () => {
    expect(extractVideoPrompt('{"prompt":"A slow dolly in on a red sailboat."}')).toBe(
      'A slow dolly in on a red sailboat.',
    )
    expect(extractVideoPrompt('Video prompt:\nA cyclist rides through rain.')).toBe(
      'A cyclist rides through rain.',
    )
  })

  it('extracts up to 3 recipe variables, filters video params, and normalizes single braces', () => {
    const preview = extractVideoPromptPreview(JSON.stringify({
      prompt: 'Slow orbit around {product} in 「scene」 with {{lighting}} and {{extra}} at {{duration}}s.',
      defaults: {
        product: 'glass perfume bottle',
        scene: 'marble studio',
        lighting: 'soft golden rim light',
        extra: 'subtle mist',
        duration: '5',
        orphan: 'never used',
      },
    }))
    expect(preview.variableDefaults).toEqual({
      product: 'glass perfume bottle',
      scene: 'marble studio',
      lighting: 'soft golden rim light',
    })
    expect(preview.prompt).toContain('{{product}}')
    expect(preview.prompt).toContain('{{scene}}')
    expect(preview.prompt).toContain('{{lighting}}')
    expect(preview.prompt).toContain('subtle mist')
    expect(preview.prompt).not.toContain('{{extra}}')
    expect(preview.variableDefaults.duration).toBeUndefined()
    expect(preview.variableDefaults.orphan).toBeUndefined()

    const flattened = extractVideoPromptPreview(
      JSON.stringify({
        prompt: 'Orbit around {{product}} on {{scene}}.',
        defaults: { product: 'watch', scene: 'dark slate' },
      }),
      { extractVariables: false },
    )
    expect(flattened.variableDefaults).toEqual({})
    expect(flattened.prompt).toBe('Orbit around watch on dark slate.')

    expect(buildVideoReferencePromptContext({ mode: 'replicate', extractVariables: true })).toEqual({
      extractVariables: 'true',
    })
    expect(
      buildVideoReferencePromptContext({
        mode: 'migrate',
        originalPrompt: 'frosted bottle',
        extractVariables: true,
      }),
    ).toEqual({
      originalPrompt: 'frosted bottle',
      extractVariables: 'true',
    })
  })
})

describe('fetchReferenceVideoFile', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    delete (window as unknown as Record<string, unknown>).electronAPI
  })

  it('uses Electron desktop IPC when available', async () => {
    const fetchReference = vi.fn(async () => ({
      bytes: new Uint8Array([1, 2, 3, 4]),
      mimeType: 'video/webm',
    }))
    ;(window as unknown as Record<string, unknown>).electronAPI = {
      video: { fetchReference },
    }
    const file = await fetchReferenceVideoFile('https://cdn.example.invalid/clip.webm')
    expect(fetchReference).toHaveBeenCalledWith('https://cdn.example.invalid/clip.webm')
    expect(file.type).toBe('video/webm')
    expect(file.size).toBe(4)
  })

  it('downloads via browser fetch and surfaces clear errors for CORS, HTML pages, and oversized files', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      headers: new Headers({ 'content-type': 'video/mp4', 'content-length': '4' }),
      blob: async () => new Blob([new Uint8Array([9, 8, 7, 6])], { type: 'video/mp4' }),
    })))
    const downloaded = await fetchReferenceVideoFile('https://cdn.example.invalid/ok.mp4')
    expect(downloaded.type).toBe('video/mp4')
    expect(downloaded.size).toBe(4)

    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    await expect(fetchReferenceVideoFile('https://blocked.example.invalid/clip.mp4')).rejects.toThrow(
      'video.reverse.urlCorsBlocked',
    )

    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      blob: async () => new Blob(['<html></html>'], { type: 'text/html' }),
    })))
    await expect(fetchReferenceVideoFile('https://site.example.invalid/watch/123')).rejects.toThrow(
      'video.reverse.urlNotVideo',
    )

    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      headers: new Headers({
        'content-type': 'video/mp4',
        'content-length': String(MAX_REMOTE_VIDEO_BYTES + 1),
      }),
      blob: async () => new Blob([]),
    })))
    await expect(fetchReferenceVideoFile('https://cdn.example.invalid/huge.mp4')).rejects.toThrow(
      'video.reverse.urlTooLarge',
    )
  })
})
