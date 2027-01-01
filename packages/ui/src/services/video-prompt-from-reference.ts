import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  VideoSampleSink,
} from 'mediabunny'
import type { VideoUnderstandingSource } from '@prompt-optimizer/core'
import { parseModelJsonObject } from '../utils/model-response-json'
import { isValidVariableName, VARIABLE_VALIDATION } from '../types/variable'

export const MIN_CLIP_SECONDS = 1
export const DEFAULT_SAMPLE_FPS = 1.5
export const MIN_SAMPLE_FRAMES = 4
export const MAX_SAMPLE_FRAMES = 12
export const MAX_FRAME_DIMENSION = 768
export const MAX_REMOTE_VIDEO_BYTES = 100 * 1024 * 1024
export const MAX_VIDEO_RECIPE_VARIABLES = 3
export const VIDEO_PROMPT_COMPOSITION_TEMPLATE_ID = 'video-prompt-from-reference'
export const VIDEO_PROMPT_MIGRATION_TEMPLATE_ID = 'video-prompt-migration'
const REMOTE_FETCH_TIMEOUT_MS = 45_000

const VIDEO_PARAM_AUTO_VAR_DENYLIST = new Set([
  'duration',
  'ratio',
  'aspectratio',
  'aspect_ratio',
  'resolution',
  'audio',
  'generateaudio',
  'generate_audio',
  'fps',
  'seed',
  'width',
  'height',
  'capabilitymode',
  'capability_mode',
  'video_duration',
  'video_ratio',
  'video_resolution',
])

export type VideoReferenceApplicationMode = 'replicate' | 'migrate'

export interface VideoReferencePromptPreview {
  prompt: string
  variableDefaults: Record<string, string>
  rawText: string
}

export interface VideoClipRange {
  start: number
  end: number
}

export interface SampledVideoFrame {
  b64: string
  mimeType: string
  timestamp: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isBlockedAutoVideoVar(name: string): boolean {
  return VIDEO_PARAM_AUTO_VAR_DENYLIST.has(name.trim().toLowerCase())
}

function normalizeVideoDefaults(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {}
  return Object.entries(raw).reduce<Record<string, string>>((acc, [key, value]) => {
    const name = key.trim()
    if (!isValidVariableName(name) || isBlockedAutoVideoVar(name)) return acc
    if (typeof value !== 'string') return acc
    const trimmed = value.trim()
    if (trimmed) acc[name] = trimmed
    return acc
  }, {})
}

function normalizeVideoPlaceholders(content: string, knownNames: Set<string>): string {
  let normalized = content.replace(
    /(?<!\{)\{([a-zA-Z0-9_\-\u4e00-\u9fa5]+)\}(?!\})/g,
    (match, rawName: string) => {
      const name = rawName.trim()
      return knownNames.has(name) ? `{{${name}}}` : match
    },
  )
  if (knownNames.size === 0) return normalized
  normalized = normalized.replace(
    /\u300c([a-zA-Z0-9_\-\u4e00-\u9fa5]+)\u300d/g,
    (match, rawName: string) => (knownNames.has(rawName.trim()) ? `{{${rawName.trim()}}}` : match),
  )
  normalized = normalized.replace(
    /\u300e([a-zA-Z0-9_\-\u4e00-\u9fa5]+)\u300f/g,
    (match, rawName: string) => (knownNames.has(rawName.trim()) ? `{{${rawName.trim()}}}` : match),
  )
  return normalized
}

function scanPromptVariables(content: string): string[] {
  const found: string[] = []
  VARIABLE_VALIDATION.VARIABLE_SCAN_PATTERN.lastIndex = 0
  for (const match of content.matchAll(VARIABLE_VALIDATION.VARIABLE_SCAN_PATTERN)) {
    const name = match[1]?.trim() || ''
    if (!name || !isValidVariableName(name) || found.includes(name)) continue
    found.push(name)
  }
  return found
}

function constrainVideoVariables(
  prompt: string,
  defaults: Record<string, string>,
  maxVariables: number,
): { prompt: string; variableDefaults: Record<string, string> } {
  const scanned = scanPromptVariables(prompt)
  const kept: string[] = []
  for (const name of scanned) {
    if (isBlockedAutoVideoVar(name)) continue
    if (kept.length >= maxVariables) continue
    kept.push(name)
  }
  const keptSet = new Set(kept)
  VARIABLE_VALIDATION.VARIABLE_SCAN_PATTERN.lastIndex = 0
  const constrainedPrompt = prompt.replace(
    VARIABLE_VALIDATION.VARIABLE_SCAN_PATTERN,
    (match, rawName: string) => {
      const name = rawName.trim()
      if (!isValidVariableName(name)) return match
      if (keptSet.has(name)) return `{{${name}}}`
      return defaults[name] ?? match
    },
  )
  const filteredDefaults: Record<string, string> = {}
  for (const name of scanPromptVariables(constrainedPrompt)) {
    if (!isBlockedAutoVideoVar(name) && keptSet.has(name) && defaults[name]) {
      filteredDefaults[name] = defaults[name]
    }
  }
  return { prompt: constrainedPrompt, variableDefaults: filteredDefaults }
}

export function buildVideoReferencePromptContext(options: {
  mode: VideoReferenceApplicationMode
  originalPrompt?: string
  extractVariables?: boolean
}): Record<string, string> {
  const extract = options.extractVariables !== false
  const originalPrompt = (options.originalPrompt ?? '').trim()
  return {
    ...(options.mode === 'migrate' ? { originalPrompt } : {}),
    ...(extract ? { extractVariables: 'true' } : {}),
  }
}

export function extractVideoPromptPreview(
  content: string,
  options?: { maxVariables?: number; extractVariables?: boolean },
): VideoReferencePromptPreview {
  const rawText = String(content ?? '').trim()
  const body = withoutPromptHeading(rawText)
  // Some video models return the finished prose even when asked for a JSON object.
  const hasJson = /(?:^|[\n\uff1a:])\s*(?:\{|\[\s*[{\]"]|```(?:json)?(?:\s|$))/i.test(body)
  if (!hasJson) {
    return { prompt: body, variableDefaults: {}, rawText }
  }
  try {
    const parsed = parseModelJsonObject(body)
    const rawPrompt = typeof parsed.prompt === 'string' ? withoutPromptHeading(parsed.prompt) : ''
    if (!rawPrompt) {
      return { prompt: '', variableDefaults: {}, rawText }
    }
    const maxVariables = options?.extractVariables === false
      ? 0
      : Math.max(0, options?.maxVariables ?? MAX_VIDEO_RECIPE_VARIABLES)
    const rawDefaults = normalizeVideoDefaults(
      isRecord(parsed.defaults)
        ? parsed.defaults
        : isRecord(parsed.variableDefaults)
          ? parsed.variableDefaults
          : {},
    )
    const normalizedPrompt = normalizeVideoPlaceholders(rawPrompt, new Set(Object.keys(rawDefaults)))
    if (maxVariables === 0) {
      const flattened = constrainVideoVariables(normalizedPrompt, rawDefaults, 0)
      return { prompt: flattened.prompt, variableDefaults: {}, rawText }
    }
    const constrained = constrainVideoVariables(normalizedPrompt, rawDefaults, maxVariables)
    return {
      prompt: constrained.prompt,
      variableDefaults: constrained.variableDefaults,
      rawText,
    }
  } catch {
    return { prompt: '', variableDefaults: {}, rawText }
  }
}

export function extractVideoPrompt(content: string): string {
  return extractVideoPromptPreview(content).prompt
}

function withoutPromptHeading(content: string): string {
  const text = content.trim()
  const heading = /^([^\r\n:：]+)[:：][ \t]*(?:\r?\n|$)/u.exec(text)
  if (!heading) return text
  const label = heading[1].trim()
  const isChineseIntro = /^(?:(?:[这這]是|以下是|下面是).*)?提示[词詞]$/u.test(label)
  const isEnglishIntro = /^(?:(?:here(?:['’]s| is)|below is)\b.*\bprompt\b.*|(?:video )?prompt)$/iu.test(label)
  return isChineseIntro || isEnglishIntro ? text.slice(heading[0].length).trimStart() : text
}

export function readReferenceVideo(file: Blob): Promise<VideoUnderstandingSource> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const dataUrl = String(reader.result)
      resolve({ kind: 'inline', mimeType: file.type || 'application/octet-stream', data: dataUrl.slice(dataUrl.indexOf(',') + 1) })
    }
    reader.readAsDataURL(file)
  })
}

export async function fetchReferenceVideoFile(
  url: string,
  options?: {
    onCancelRegister?: (cancel: () => Promise<void>) => void
  },
): Promise<File> {
  const desktopFetch = typeof window !== 'undefined' ? window.electronAPI?.video?.fetchReference : undefined
  if (typeof desktopFetch === 'function') {
    const fetched = await desktopFetch(url)
    const bytes = new Uint8Array(fetched.bytes)
    if (bytes.byteLength === 0) {
      throw new Error('video.reverse.urlFetchFailed')
    }
    if (bytes.byteLength > MAX_REMOTE_VIDEO_BYTES) {
      throw new Error('video.reverse.urlTooLarge')
    }
    return new File([bytes], 'reference.mp4', { type: fetched.mimeType || 'video/mp4' })
  }

  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REMOTE_FETCH_TIMEOUT_MS)
  options?.onCancelRegister?.(async () => {
    clearTimeout(timer)
    controller.abort()
  })

  try {
    let response: Response
    try {
      response = await fetch(url, { signal: controller.signal, mode: 'cors' })
    } catch (cause) {
      if (timedOut) {
        throw new Error('video.reverse.urlFetchFailed', { cause })
      }
      if (cause instanceof Error && cause.name === 'AbortError') {
        throw cause
      }
      throw new Error('video.reverse.urlCorsBlocked', { cause })
    }

    if (!response.ok) {
      throw new Error('video.reverse.urlFetchFailed')
    }
    const contentType = (response.headers.get('content-type') || '').toLowerCase()
    if (contentType.includes('text/html')) {
      throw new Error('video.reverse.urlNotVideo')
    }
    const declaredLength = Number(response.headers.get('content-length') || 0)
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REMOTE_VIDEO_BYTES) {
      throw new Error('video.reverse.urlTooLarge')
    }

    const blob = await response.blob()
    if (blob.size === 0) {
      throw new Error('video.reverse.urlFetchFailed')
    }
    if (blob.size > MAX_REMOTE_VIDEO_BYTES) {
      throw new Error('video.reverse.urlTooLarge')
    }
    const mimeType = blob.type || contentType.split(';')[0]?.trim() || 'video/mp4'
    return new File([blob], 'reference.mp4', { type: mimeType })
  } finally {
    clearTimeout(timer)
  }
}

export function normalizeClipRange(
  range: VideoClipRange | null | undefined,
  duration: number | null,
): VideoClipRange | null {
  if (!range || !duration || !Number.isFinite(duration) || duration <= MIN_CLIP_SECONDS) {
    return null
  }
  const rawStart = Number.isFinite(range.start) ? range.start : 0
  const rawEnd = Number.isFinite(range.end) ? range.end : duration
  const maxStart = Math.max(0, duration - MIN_CLIP_SECONDS)
  const start = Math.min(Math.max(0, rawStart), maxStart)
  const end = Math.min(duration, Math.max(start + MIN_CLIP_SECONDS, rawEnd))
  if (start <= 0.05 && end >= duration - 0.05) {
    return null
  }
  return {
    start: Number(start.toFixed(3)),
    end: Number(end.toFixed(3)),
  }
}

export function computeSampleTimestamps(
  duration: number,
  range?: VideoClipRange | null,
): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return []
  const normalized = normalizeClipRange(range, duration)
  const start = normalized?.start ?? 0
  const end = normalized?.end ?? duration
  const span = Math.max(0.1, end - start)
  const count = Math.min(
    MAX_SAMPLE_FRAMES,
    Math.max(MIN_SAMPLE_FRAMES, Math.round(span * DEFAULT_SAMPLE_FPS)),
  )
  const safeEnd = Math.max(start, end - Math.min(0.05, span * 0.05))
  const seen = new Set<number>()
  const timestamps: number[] = []
  for (let i = 0; i < count; i++) {
    const raw = count === 1 ? start : start + (i * (safeEnd - start)) / (count - 1)
    const ts = Number(raw.toFixed(3))
    if (!seen.has(ts)) {
      seen.add(ts)
      timestamps.push(ts)
    }
  }
  return timestamps
}

export function estimateSampleFrameCount(
  duration: number | null,
  range?: VideoClipRange | null,
): number {
  if (!duration || !Number.isFinite(duration) || duration <= 0) {
    return 8
  }
  return computeSampleTimestamps(duration, range).length
}

export function buildSampledFramesPrompt(
  templateInstruction: string,
  frames: Array<{ timestamp: number }>,
  range: VideoClipRange,
): string {
  const list = frames.map((frame, index) => `#${index + 1} (${frame.timestamp.toFixed(1)}s)`).join(', ')
  const span = Math.max(0, range.end - range.start)
  return [
    `The reference video clip (${range.start.toFixed(1)}s to ${range.end.toFixed(1)}s, ${span.toFixed(1)}s total) is provided as ${frames.length} chronological frames sampled at: ${list}.`,
    'Observe these ordered frames as one continuous video sequence to infer subject motion, pacing, camera movement, and cuts—do not list them as separate static images.',
    templateInstruction,
  ].join('\n\n')
}

export async function extractSampledVideoFrames(
  file: File,
  options?: {
    range?: VideoClipRange | null
    isCancelled?: () => boolean
    onCancelRegister?: (cancel: () => Promise<void>) => void
  },
): Promise<{ frames: SampledVideoFrame[]; effectiveRange: VideoClipRange }> {
  if (typeof VideoDecoder === 'undefined') {
    throw new Error('video.reverse.webcodecsUnavailable')
  }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  options?.onCancelRegister?.(async () => {
    input.dispose()
  })
  try {
    const videoTrack = await input.getPrimaryVideoTrack()
    if (!videoTrack) {
      throw new Error('video.reverse.noVideoTrack')
    }
    let rawDuration = await videoTrack.computeDuration()
    if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
      rawDuration = await input.computeDuration()
    }
    if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
      throw new Error('video.reverse.noVideoTrack')
    }

    const normalized = normalizeClipRange(options?.range, rawDuration)
    const effectiveRange = normalized ?? { start: 0, end: rawDuration }
    const timestamps = computeSampleTimestamps(rawDuration, normalized)

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('video.reverse.noFramesExtracted')
    }

    const frames: SampledVideoFrame[] = []
    const sink = new VideoSampleSink(videoTrack)
    for await (const sample of sink.samplesAtTimestamps(timestamps)) {
      if (!sample) continue
      try {
        if (options?.isCancelled?.()) break
        const sourceWidth = Math.max(1, sample.displayWidth || sample.codedWidth || 1)
        const sourceHeight = Math.max(1, sample.displayHeight || sample.codedHeight || 1)
        const scale = Math.min(1, MAX_FRAME_DIMENSION / Math.max(sourceWidth, sourceHeight))
        const width = Math.max(1, Math.round(sourceWidth * scale))
        const height = Math.max(1, Math.round(sourceHeight * scale))
        canvas.width = width
        canvas.height = height
        sample.draw(ctx, 0, 0, width, height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84)
        const commaIndex = dataUrl.indexOf(',')
        if (commaIndex >= 0) {
          frames.push({
            b64: dataUrl.slice(commaIndex + 1),
            mimeType: 'image/jpeg',
            timestamp: Number.isFinite(sample.timestamp) ? sample.timestamp : effectiveRange.start,
          })
        }
      } finally {
        sample.close()
      }
    }

    if (!options?.isCancelled?.() && frames.length === 0) {
      throw new Error('video.reverse.noFramesExtracted')
    }
    return { frames, effectiveRange }
  } finally {
    input.dispose()
  }
}

export async function readOrTrimReferenceVideo(
  file: File,
  options?: {
    range?: VideoClipRange | null
    duration?: number | null
    onCancelRegister?: (cancel: () => Promise<void>) => void
  },
): Promise<VideoUnderstandingSource> {
  const normalized = normalizeClipRange(options?.range, options?.duration ?? null)
  if (!normalized) {
    return readReferenceVideo(file)
  }
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  try {
    const target = new BufferTarget()
    const output = new Output({ format: new Mp4OutputFormat(), target })
    const conversion = await Conversion.init({
      input,
      output,
      trim: { start: normalized.start, end: normalized.end },
      showWarnings: false,
    })
    if (!conversion.isValid) {
      throw new Error('video.reverse.trimUnsupported')
    }
    options?.onCancelRegister?.(() => conversion.cancel())
    await conversion.execute()
    if (!target.buffer || target.buffer.byteLength === 0) {
      throw new Error('video.reverse.trimUnsupported')
    }
    return await readReferenceVideo(new Blob([target.buffer], { type: 'video/mp4' }))
  } finally {
    input.dispose()
  }
}
