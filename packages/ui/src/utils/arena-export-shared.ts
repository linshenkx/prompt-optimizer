import {
  computeArenaResultMetrics,
  type ArenaContestant,
  type ArenaEffectiveConfig,
  type ArenaResult,
  type ArenaResultMetrics,
  type ArenaState,
  type ArenaVideoOutput,
  type IImageStorageService,
  type ImageInputRef,
  type LLMTokenUsage,
} from '@prompt-optimizer/core'

import { readPngTextChunk } from './favorite-share-export'
import { extractHtmlCandidate } from './html-preview'
import { resolveDisplayTotalTokens, sanitizeTokenUsage } from './token-usage'

export const ARENA_BENCHMARK_SCHEMA_VERSION = 'prompt-optimizer/arena-benchmark/v1' as const
export const ARENA_BENCHMARK_PNG_KEYWORD = 'PromptOptimizerArenaBenchmark'
export const ARENA_WATERMARK = {
  projectName: 'Prompt Optimizer',
  projectUrl: 'https://prompt.always200.com/',
  displayUrl: 'prompt.always200.com',
} as const

const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const DATA_URL_IMAGE_RE = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/iu
const SAFE_PARAMETER_KEYS = [
  'reasoning_effort',
  'thinkingLevel',
  'effort',
  'thinking_type',
  'enable_thinking',
  'thinking_budget_tokens',
  'thinkingBudget',
  'thinking_budget',
  'temperature',
  'top_p',
  'max_tokens',
  'max_completion_tokens',
  'output_format',
  'size',
  'aspectRatio',
  'imageSize',
  'quality',
  'duration',
  'resolution',
  'ratio',
  'audio',
] as const
const MAX_BENCHMARK_IMAGES = 24
const MAX_BENCHMARK_TEXT_LENGTH = 200_000

export interface ArenaExportLabels {
  htmlLang: string
  titleSuffix: string
  eyebrow: string
  eyebrowBlind: string
  promptTitle: string
  referenceImagesTitle: string
  columnsTitle: string
  reasoningTitle: string
  outputTitle: string
  previewTab: string
  sourceTab: string
  copyButton: string
  copiedButton: string
  copyFailedButton: string
  gridView: string
  stackView: string
  emptyOutput: string
  errorPrefix: string
  truncatedNote: string
  pngImportNote: string
  htmlArtifactTitle: string
  htmlArtifactHint: string
  htmlArtifactLines: (count: number) => string
  svgPreviewBadge: string
  videoPreviewBadge?: string
  videoOpenLink?: string
  videoExpiredNote?: string
  statusSuccess: string
  statusError: string
  statusCancelled: string
  statusRunning: string
  statusPending: string
  markdownModel: string
  markdownParams: string
  markdownStatus: string
  markdownTtft: string
  markdownDuration: string
  markdownSpeed: string
  markdownTokens: string
  markdownExcerpt: string
  markdownRefImages: (count: number) => string
  blindModeLabel: string
  modelLabel: (letter: string) => string
}

export interface ArenaExportVideoInfo {
  coverImage: string
  videoUrl: string
  specsSummary: string
  costLabel: string
  status: string
  expired: boolean
}

export interface ArenaExportColumn {
  id: string
  letter: string
  displayName: string
  providerName: string
  kind: 'text' | 'image' | 'video'
  parameterSummary: string
  status: 'idle' | ArenaResult['status']
  resultText: string
  reasoningText: string
  errorText: string
  images: string[]
  video?: ArenaExportVideoInfo
  htmlCandidate: string
  metrics: ArenaResultMetrics | null
  tokenUsage: LLMTokenUsage | null
}

export interface ArenaExportData {
  createdAt: string
  prompt: string
  referenceImages: string[]
  anonymous: boolean
  watermark: boolean
  columns: ArenaExportColumn[]
}

/**
 * Strictly sanitized benchmark metadata embedded in PNG iTXt chunks.
 * Intentionally excludes credentials, API keys, endpoints, headers, and provider configs.
 */
export interface ArenaBenchmarkPayload {
  schemaVersion: typeof ARENA_BENCHMARK_SCHEMA_VERSION
  format: 'arena-benchmark'
  createdAt: string
  prompt: string
  images: Array<{ dataUrl: string; mimeType: string }>
}

export interface BuildArenaExportOptions {
  state: ArenaState
  contestants?: ArenaContestant[]
  anonymous?: boolean
  watermark?: boolean
  modelLabel?: (letter: string) => string
  resolveProviderName?: (contestant: ArenaContestant) => string
  resolveDisplayName?: (contestant: ArenaContestant) => string
  imageStorageService?: Pick<IImageStorageService, 'getImage'> | null
  createdAt?: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

export const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

export const anonymousColumnLetter = (index: number): string => {
  let n = Math.max(0, Math.floor(index))
  let result = ''
  do {
    result = String.fromCharCode(65 + (n % 26)) + result
    n = Math.floor(n / 26) - 1
  } while (n >= 0)
  return result
}

export const formatDurationMs = (ms: number | null | undefined): string => {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '-'
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(2)}s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = (ms % 60_000) / 1000
  return `${minutes}m ${seconds.toFixed(1)}s`
}

export const formatTokensPerSecond = (tps: number | null | undefined): string => {
  if (typeof tps !== 'number' || !Number.isFinite(tps) || tps <= 0) return '-'
  return tps >= 100 ? Math.round(tps).toString() : tps.toFixed(1)
}

export const formatTokenSummary = (usage: LLMTokenUsage | null | undefined): string => {
  if (!usage) return '-'
  const displayTotal = resolveDisplayTotalTokens(usage)
  if (displayTotal !== null) return displayTotal.toLocaleString()
  if (usage.outputTokens !== null) return usage.outputTokens.toLocaleString()
  if (usage.inputTokens !== null) return usage.inputTokens.toLocaleString()
  if (usage.cachedInputTokens !== null) return usage.cachedInputTokens.toLocaleString()
  return '-'
}

export const formatVideoSpecsSummary = (video: ArenaVideoOutput | undefined): string => {
  if (!video?.params) return ''
  const parts: string[] = []
  if (video.params.resolution !== undefined) parts.push(String(video.params.resolution))
  if (video.params.ratio !== undefined) parts.push(String(video.params.ratio))
  if (typeof video.params.duration === 'number') parts.push(`${video.params.duration}s`)
  if (video.params.audio === true) parts.push('Audio')
  return parts.join(' · ')
}

export const formatVideoCostSummary = (video: ArenaVideoOutput | undefined): string => {
  const cost = video?.cost
  if (!cost || !Number.isFinite(cost.amount)) return ''
  const symbol = cost.currency === 'USD' ? '$' : '¥'
  const rounded = cost.amount < 0.01 && cost.amount > 0 ? cost.amount.toFixed(4) : cost.amount.toFixed(2)
  return `${cost.estimated ? '~' : ''}${symbol}${rounded}`
}

export const sanitizeParameterSummary = (
  effective?: ArenaEffectiveConfig,
  model?: ArenaContestant,
): string => {
  const source: Record<string, unknown> = {
    ...(effective?.parameters || {}),
    ...(model?.paramOverrides || {}),
  }
  const parts: string[] = []
  for (const key of SAFE_PARAMETER_KEYS) {
    const value = source[key]
    if (value === undefined || value === null || value === '' || value === 'auto') continue
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
      const formatted = typeof value === 'string' && value.length > 32 ? `${value.slice(0, 32)}…` : String(value)
      parts.push(`${key}: ${formatted}`)
    }
    if (parts.length >= 4) break
  }
  return parts.join(' · ')
}

const resolveAssetDataUrl = async (
  assetId: string,
  storage?: Pick<IImageStorageService, 'getImage'> | null,
): Promise<string | null> => {
  if (!storage || !assetId) return null
  try {
    const stored = await storage.getImage(assetId)
    if (!stored?.data) return null
    const mimeType = stored.metadata.mimeType || 'image/png'
    return `data:${mimeType};base64,${stored.data}`
  } catch {
    return null
  }
}

const resolveAssetDataUrls = async (
  refs: Array<{ id: string }>,
  storage?: Pick<IImageStorageService, 'getImage'> | null,
): Promise<string[]> => {
  const urls = await Promise.all(refs.map((ref) => resolveAssetDataUrl(ref.id, storage)))
  return urls.filter((url): url is string => Boolean(url))
}

export const buildArenaExportData = async (
  options: BuildArenaExportOptions,
): Promise<ArenaExportData> => {
  const {
    state,
    contestants = state.contestants,
    anonymous = false,
    watermark = true,
    modelLabel = (letter) => `Model ${letter}`,
    resolveProviderName,
    resolveDisplayName,
    imageStorageService,
    createdAt = new Date().toISOString(),
  } = options

  const referenceImages = await resolveAssetDataUrls(state.images, imageStorageService)
  const columns = await Promise.all(
    contestants.map(async (contestant, index): Promise<ArenaExportColumn> => {
      const letter = anonymousColumnLetter(index)
      const result = state.results[contestant.id]
      const model = result?.model || contestant
      const images = result?.images.length
        ? await resolveAssetDataUrls(result.images, imageStorageService)
        : []
      let videoInfo: ArenaExportVideoInfo | undefined
      if (model.kind === 'video' && result?.video) {
        const coverImage = result.video.coverImage?.id
          ? (await resolveAssetDataUrl(result.video.coverImage.id, imageStorageService)) || ''
          : ''
        const expired = Boolean(result.video.expiresAt && result.video.expiresAt <= Date.now())
        videoInfo = {
          coverImage,
          videoUrl: result.video.videoUrl || '',
          specsSummary: formatVideoSpecsSummary(result.video),
          costLabel: formatVideoCostSummary(result.video),
          status: result.video.status,
          expired,
        }
      }
      const resultText = result?.output.result || ''
      const reasoningText = result?.output.reasoning || ''
      const tokenUsage = sanitizeTokenUsage(result?.output.tokenUsage)
      const metrics = result ? computeArenaResultMetrics({
        ...result,
        output: { ...result.output, tokenUsage: tokenUsage || undefined },
      }) : null
      const defaultDisplay = model.modelId || model.configKey || modelLabel(letter)
      const displayName = anonymous
        ? modelLabel(letter)
        : (resolveDisplayName?.(model) || defaultDisplay)
      const providerName = anonymous
        ? ''
        : (resolveProviderName?.(model) || result?.effective?.providerId || '')
      const parameterSummary = anonymous
        ? ''
        : sanitizeParameterSummary(result?.effective, model)
      const canPreviewHtml = result && result.status !== 'running' && resultText.trim().length > 0
      const htmlCandidate = canPreviewHtml ? extractHtmlCandidate(resultText) : ''

      return {
        id: contestant.id,
        letter,
        displayName,
        providerName,
        kind: model.kind,
        parameterSummary,
        status: result ? result.status : 'idle',
        resultText,
        reasoningText,
        errorText: result?.error || '',
        images,
        ...(videoInfo ? { video: videoInfo } : {}),
        htmlCandidate,
        metrics,
        tokenUsage,
      }
    }),
  )

  return {
    createdAt,
    prompt: state.prompt,
    referenceImages,
    anonymous,
    watermark,
    columns,
  }
}

export const buildArenaBenchmarkPayload = (data: Pick<ArenaExportData, 'createdAt' | 'prompt' | 'referenceImages'>): ArenaBenchmarkPayload => {
  const images = data.referenceImages
    .map((dataUrl) => {
      const match = dataUrl.match(DATA_URL_IMAGE_RE)
      if (!match) return null
      return { dataUrl, mimeType: match[1].toLowerCase() }
    })
    .filter((item): item is { dataUrl: string; mimeType: string } => Boolean(item))
    .slice(0, MAX_BENCHMARK_IMAGES)

  return {
    schemaVersion: ARENA_BENCHMARK_SCHEMA_VERSION,
    format: 'arena-benchmark',
    createdAt: data.createdAt,
    prompt: data.prompt,
    images,
  }
}

export const parseArenaBenchmarkPayload = (raw: string): ArenaBenchmarkPayload => {
  const parsed = JSON.parse(raw) as unknown
  if (
    !isRecord(parsed) ||
    parsed.schemaVersion !== ARENA_BENCHMARK_SCHEMA_VERSION ||
    parsed.format !== 'arena-benchmark' ||
    typeof parsed.prompt !== 'string' ||
    parsed.prompt.length > MAX_BENCHMARK_TEXT_LENGTH ||
    !Array.isArray(parsed.images) ||
    parsed.images.length > MAX_BENCHMARK_IMAGES
  ) {
    throw new Error('Invalid arena benchmark metadata')
  }

  const images: Array<{ dataUrl: string; mimeType: string }> = []
  for (const item of parsed.images) {
    if (!isRecord(item) || typeof item.dataUrl !== 'string' || typeof item.mimeType !== 'string') {
      throw new Error('Invalid arena benchmark image entry')
    }
    const match = item.dataUrl.match(DATA_URL_IMAGE_RE)
    if (!match) throw new Error('Invalid arena benchmark image data URL')
    images.push({ dataUrl: item.dataUrl, mimeType: match[1].toLowerCase() })
  }

  return {
    schemaVersion: ARENA_BENCHMARK_SCHEMA_VERSION,
    format: 'arena-benchmark',
    createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
    prompt: parsed.prompt,
    images,
  }
}

export const isPngBytes = (bytes: Uint8Array): boolean =>
  bytes.length >= PNG_SIGNATURE.length && PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)

export const readArenaBenchmarkFromPng = (input: ArrayBuffer | Uint8Array): ArenaBenchmarkPayload => {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const raw = readPngTextChunk(bytes, ARENA_BENCHMARK_PNG_KEYWORD)
  if (!raw) {
    throw new Error('arena.import.invalidPng')
  }
  return parseArenaBenchmarkPayload(raw)
}

export const looksLikeArenaBenchmarkPng = (
  fileName: string | undefined,
  bytes: Uint8Array,
): boolean => {
  const normalizedName = String(fileName || '').toLowerCase()
  return (normalizedName.endsWith('.png') || isPngBytes(bytes)) && readPngTextChunk(bytes, ARENA_BENCHMARK_PNG_KEYWORD) !== null
}

export const dataUrlToImageInputRef = (dataUrl: string): ImageInputRef | null => {
  const match = dataUrl.match(DATA_URL_IMAGE_RE)
  if (!match) return null
  const b64 = match[2].replace(/\s+/g, '')
  if (!b64) return null
  return { b64, mimeType: match[1].toLowerCase() }
}

const escapeMarkdownCell = (value: string): string =>
  value
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const formatStatusLabel = (status: ArenaExportColumn['status'], labels: ArenaExportLabels): string => {
  switch (status) {
    case 'success': return labels.statusSuccess
    case 'error': return labels.statusError
    case 'cancelled': return labels.statusCancelled
    case 'running': return labels.statusRunning
    default: return labels.statusPending
  }
}

export const buildArenaMarkdownSummary = (
  data: ArenaExportData,
  labels: ArenaExportLabels,
): string => {
  const lines: string[] = []
  const heading = data.anonymous ? `${labels.eyebrowBlind}` : `${labels.eyebrow}`
  lines.push(`### ${heading}`)
  lines.push('')
  if (data.anonymous) {
    lines.push(`> ${labels.blindModeLabel}`)
    lines.push('')
  }
  lines.push(`**${labels.promptTitle}:**`)
  lines.push('```text')
  lines.push(data.prompt)
  lines.push('```')
  if (data.referenceImages.length > 0) {
    lines.push('')
    lines.push(labels.markdownRefImages(data.referenceImages.length))
  }
  lines.push('')

  const headers = data.anonymous
    ? [labels.markdownModel, labels.markdownStatus, labels.markdownTtft, labels.markdownDuration, labels.markdownSpeed, labels.markdownTokens, labels.markdownExcerpt]
    : [labels.markdownModel, labels.markdownParams, labels.markdownStatus, labels.markdownTtft, labels.markdownDuration, labels.markdownSpeed, labels.markdownTokens, labels.markdownExcerpt]

  lines.push(`| ${headers.join(' | ')} |`)
  lines.push(`| ${headers.map(() => '---').join(' | ')} |`)

  for (const col of data.columns) {
    const modelCell = data.anonymous
      ? col.displayName
      : (col.providerName ? `${col.displayName} (${col.providerName})` : col.displayName)
    const ttft = col.metrics?.ttftMs !== null && col.metrics?.ttftMs !== undefined ? formatDurationMs(col.metrics.ttftMs) : '-'
    const duration = col.metrics?.totalDurationMs !== null && col.metrics?.totalDurationMs !== undefined ? formatDurationMs(col.metrics.totalDurationMs) : '-'
    const speed = col.metrics?.tokensPerSecond !== null && col.metrics?.tokensPerSecond !== undefined ? `${formatTokensPerSecond(col.metrics.tokensPerSecond)} tok/s` : '-'
    const tokens = col.kind === 'video' && col.video?.costLabel
      ? col.video.costLabel
      : formatTokenSummary(col.tokenUsage)
    const videoSummary = col.kind === 'video' && col.video
      ? `[Video${col.video.specsSummary ? ` · ${col.video.specsSummary}` : ''}${col.video.costLabel ? ` · ${col.video.costLabel}` : ''}]`
      : ''
    const rawExcerpt = col.errorText
      ? `${labels.errorPrefix}: ${col.errorText}`
      : (col.resultText || videoSummary || (col.images.length ? `[${col.images.length} image(s)]` : '-'))
    const excerpt = rawExcerpt.length > 100 ? `${rawExcerpt.slice(0, 100)}…` : rawExcerpt
    const cells = data.anonymous
      ? [
          escapeMarkdownCell(modelCell),
          escapeMarkdownCell(formatStatusLabel(col.status, labels)),
          ttft,
          duration,
          speed,
          tokens,
          escapeMarkdownCell(excerpt),
        ]
      : [
          escapeMarkdownCell(modelCell),
          escapeMarkdownCell(col.parameterSummary || '-'),
          escapeMarkdownCell(formatStatusLabel(col.status, labels)),
          ttft,
          duration,
          speed,
          tokens,
          escapeMarkdownCell(excerpt),
        ]
    lines.push(`| ${cells.join(' | ')} |`)
  }

  if (data.watermark) {
    lines.push('')
    lines.push(`<sub>${ARENA_WATERMARK.projectName} · ${ARENA_WATERMARK.displayUrl}</sub>`)
  }
  return lines.join('\n')
}
