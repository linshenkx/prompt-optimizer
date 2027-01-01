import type { LLMTokenUsage } from '../llm/types'
import type { ImageRef } from '../image/types'
import { v4 as uuidv4 } from 'uuid'
import { cleanLocalParameterOverrides } from '../model/selection'
import { isVideoTaskId } from '../video/http'
import {
  VIDEO_CAPABILITY_MODES,
  VIDEO_PROVIDER_IDS,
  VIDEO_STATUSES,
  type VideoCapabilityMode,
  type VideoCostEstimate,
  type VideoParams,
  type VideoProviderId,
  type VideoTaskStatus,
  type VideoUsage,
} from '../video/types'

export type ArenaContestantKind = 'text' | 'image' | 'video'

export interface ArenaContestant {
  id: string
  kind: ArenaContestantKind
  configKey: string
  modelId: string
  paramOverrides?: Record<string, unknown>
}
/** Persisted provenance deliberately excludes connection credentials. */
export interface ArenaEffectiveConfig {
  providerId: string
  modelId: string
  connection: Record<string, unknown>
  parameters: Record<string, unknown>
}
export interface ArenaVideoOutput {
  taskId?: string
  status: VideoTaskStatus | 'submitting' | 'unknown'
  configId?: string
  providerId?: VideoProviderId
  modelId?: string
  configModelId?: string
  wireModel?: string
  baseURL?: string
  capabilityMode?: VideoCapabilityMode
  params?: VideoParams
  videoUrl?: string
  expiresAt?: number
  coverImage?: ImageRef
  usage?: VideoUsage
  cost?: VideoCostEstimate | null
  submittedAt?: number
}
export interface ArenaResult {
  runId: string
  fingerprint: string
  prompt: string
  inputs: ImageRef[]
  model: ArenaContestant
  effective?: ArenaEffectiveConfig
  status: 'running' | 'success' | 'error' | 'cancelled'
  output: { result: string; reasoning: string; tokenUsage?: LLMTokenUsage; status?: 'streaming' | 'complete' | 'cancelled' | 'capacity' | 'failed' }
  images: ImageRef[]
  video?: ArenaVideoOutput
  error?: string
  startedAt: number
  firstTokenAt?: number
  completedAt?: number
}
export interface ArenaResultMetrics {
  ttftMs: number | null
  totalDurationMs: number | null
  generationDurationMs: number | null
  tokensPerSecond: number | null
  speedBasis: 'generation' | 'total' | null
  outputTokens: number | null
  totalTokens: number | null
}
export interface ArenaState {
  schemaVersion: 1
  prompt: string
  images: ImageRef[]
  contestants: ArenaContestant[]
  results: Record<string, ArenaResult>
  lastActiveAt: number
}

const cleanVideoParamOverrides = (overrides?: Record<string, unknown>): Record<string, unknown> => {
  if (!overrides) return {}
  const cleaned: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(overrides)) {
    if (typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      cleaned[key] = value
    }
  }
  return cleaned
}

const cleanContestantOverrides = (kind: ArenaContestantKind, overrides?: Record<string, unknown>): Record<string, unknown> =>
  kind === 'video' ? cleanVideoParamOverrides(overrides) : cleanLocalParameterOverrides(overrides)

export const createArenaContestant = (base?: ArenaContestant): ArenaContestant => {
  const kind: ArenaContestantKind = base?.kind || 'text'
  return {
    id: uuidv4(),
    kind,
    configKey: base?.configKey || '',
    modelId: base?.modelId || '',
    ...(base?.paramOverrides ? { paramOverrides: cleanContestantOverrides(kind, base.paramOverrides) } : {}),
  }
}
export const createArenaState = (): ArenaState => ({
  schemaVersion: 1, prompt: '', images: [], contestants: [createArenaContestant(), createArenaContestant()],
  results: {}, lastActiveAt: Date.now(),
})

const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const optionalTimestamp = (x: unknown): boolean => x === undefined || (typeof x === 'number' && Number.isFinite(x) && x >= 0)
const safeTokenCount = (x: unknown): number | null => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : null
const isImageRef = (i: unknown): i is ImageRef => record(i) && i._type === 'image-ref' && typeof i.id === 'string' && !!i.id
const refs = (x: unknown): x is ImageRef[] => Array.isArray(x) && x.every(isImageRef)
const contestant = (x: unknown): x is ArenaContestant => record(x) && typeof x.id === 'string' && /^[\w-]{1,100}$/.test(x.id) &&
  (x.kind === 'text' || x.kind === 'image' || x.kind === 'video') && typeof x.configKey === 'string' && typeof x.modelId === 'string' &&
  (x.paramOverrides === undefined || record(x.paramOverrides))
const effective = (x: unknown) => record(x) && typeof x.providerId === 'string' && typeof x.modelId === 'string' && record(x.connection) && record(x.parameters)

const isHttpsUrl = (value: unknown): boolean => {
  if (typeof value !== 'string') return false
  try { return new URL(value).protocol === 'https:' } catch { return false }
}
const isVideoParamsRecord = (value: unknown): boolean =>
  record(value) && Object.values(value).every(v => typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))
const isVideoCost = (value: unknown): boolean =>
  value === null || (
    record(value) &&
    typeof value.amount === 'number' && Number.isFinite(value.amount) && value.amount >= 0 &&
    (value.currency === 'CNY' || value.currency === 'USD') &&
    typeof value.basis === 'string' &&
    (value.estimated === undefined || typeof value.estimated === 'boolean')
  )
const isVideoUsage = (value: unknown): boolean =>
  record(value) &&
  (value.outputTokens === undefined || safeTokenCount(value.outputTokens) !== null) &&
  (value.totalTokens === undefined || safeTokenCount(value.totalTokens) !== null) &&
  (value.outputSeconds === undefined || (typeof value.outputSeconds === 'number' && Number.isFinite(value.outputSeconds) && value.outputSeconds >= 0))

const ARENA_VIDEO_STATUSES = [...VIDEO_STATUSES, 'submitting', 'unknown'] as const
const isArenaVideoOutput = (x: unknown): x is ArenaVideoOutput => {
  if (!record(x)) return false
  if (!ARENA_VIDEO_STATUSES.includes(x.status as typeof ARENA_VIDEO_STATUSES[number])) return false
  if (x.taskId !== undefined && !isVideoTaskId(x.taskId)) return false
  if (x.configId !== undefined && typeof x.configId !== 'string') return false
  if (x.providerId !== undefined && !VIDEO_PROVIDER_IDS.includes(x.providerId as VideoProviderId)) return false
  if (x.modelId !== undefined && typeof x.modelId !== 'string') return false
  if (x.configModelId !== undefined && typeof x.configModelId !== 'string') return false
  if (x.wireModel !== undefined && typeof x.wireModel !== 'string') return false
  if (x.baseURL !== undefined && typeof x.baseURL !== 'string') return false
  if (x.capabilityMode !== undefined && !VIDEO_CAPABILITY_MODES.includes(x.capabilityMode as VideoCapabilityMode)) return false
  if (x.params !== undefined && !isVideoParamsRecord(x.params)) return false
  if (x.videoUrl !== undefined && !isHttpsUrl(x.videoUrl)) return false
  if (!optionalTimestamp(x.expiresAt)) return false
  if (x.coverImage !== undefined && !isImageRef(x.coverImage)) return false
  if (x.usage !== undefined && !isVideoUsage(x.usage)) return false
  if (x.cost !== undefined && !isVideoCost(x.cost)) return false
  if (!optionalTimestamp(x.submittedAt)) return false
  return true
}

export const isArenaState = (x: unknown): x is ArenaState => {
  if (!record(x) || x.schemaVersion !== 1 || typeof x.prompt !== 'string' || !refs(x.images) ||
    !Array.isArray(x.contestants) || x.contestants.length < 1 || !x.contestants.every(contestant) ||
    new Set(x.contestants.map(c => c.id)).size !== x.contestants.length || !record(x.results) ||
    typeof x.lastActiveAt !== 'number' || !Number.isFinite(x.lastActiveAt)) return false
  const contestants = x.contestants
  return Object.entries(x.results).every(([id, r]) => record(r) && contestants.some(c => c.id === id) &&
    typeof r.runId === 'string' && typeof r.fingerprint === 'string' && typeof r.prompt === 'string' && refs(r.inputs) &&
    contestant(r.model) && r.model.id === id && record(r.output) && typeof r.output.result === 'string' && typeof r.output.reasoning === 'string' &&
    (r.output.status === undefined || ['streaming', 'complete', 'cancelled', 'capacity', 'failed'].includes(String(r.output.status))) &&
    // Accept the old queued status only to recover interrupted sessions.
    (r.effective === undefined || effective(r.effective)) && refs(r.images) &&
    (r.video === undefined || isArenaVideoOutput(r.video)) &&
    ['queued', 'running', 'success', 'error', 'cancelled'].includes(String(r.status)) &&
    typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) &&
    optionalTimestamp(r.firstTokenAt) && optionalTimestamp(r.completedAt) &&
    (r.error === undefined || typeof r.error === 'string'))
}
/** Drop retired controls while preserving saved inputs and historical outputs. */
export const normalizeArenaState = (value: ArenaState): ArenaState => {
  const model = ({ id, kind, configKey, modelId, paramOverrides }: ArenaContestant): ArenaContestant => ({
    id, kind, configKey, modelId,
    ...(paramOverrides ? { paramOverrides: cleanContestantOverrides(kind, paramOverrides) } : {}),
  })
  return {
    schemaVersion: 1, prompt: value.prompt, images: value.images, lastActiveAt: value.lastActiveAt,
    contestants: value.contestants.map(model),
    results: Object.fromEntries(Object.entries(value.results).map(([id, result]) => [id, {
      ...result,
      model: model(result.model),
      ...(['queued', 'running'].includes(result.status)
        ? {
            status: 'error' as const,
            error: result.model.kind === 'video' && result.video?.taskId ? 'arena.videoInterrupted' : 'arena.interrupted',
            ...(result.video && result.video.status === 'submitting' ? { video: { ...result.video, status: 'unknown' as const } } : {}),
          }
        : {}),
    }])),
  }
}
const stable = (value: unknown): unknown => Array.isArray(value) ? value.map(stable) : record(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value
export const arenaFingerprint = (prompt: string, images: ImageRef[], model: ArenaContestant, effective?: ArenaEffectiveConfig): string =>
  JSON.stringify(stable({ prompt, images, model, effective }))
export const describeRuntimeVideoModel = (input: {
  providerId: string
  modelId: string
  wireModel?: string
  baseURL?: string
  params?: Record<string, unknown>
}): ArenaEffectiveConfig => {
  let sanitizedBaseURL = ''
  if (input.baseURL) {
    try {
      const parsed = new URL(input.baseURL)
      sanitizedBaseURL = `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`
    } catch {
      sanitizedBaseURL = ''
    }
  }
  return {
    providerId: input.providerId,
    modelId: input.wireModel || input.modelId,
    connection: sanitizedBaseURL ? { baseURL: sanitizedBaseURL } : {},
    parameters: input.params ? cleanVideoParamOverrides(input.params) : {},
  }
}
const MIN_SPEED_WINDOW_MS = 100
export const computeArenaResultMetrics = (result: Pick<ArenaResult, 'model' | 'startedAt' | 'firstTokenAt' | 'completedAt' | 'output'>): ArenaResultMetrics => {
  const startedAt = Number.isFinite(result.startedAt) && result.startedAt >= 0 ? result.startedAt : null
  const completedAt = typeof result.completedAt === 'number' && Number.isFinite(result.completedAt) && result.completedAt >= 0 ? result.completedAt : null
  const firstTokenAt = typeof result.firstTokenAt === 'number' && Number.isFinite(result.firstTokenAt) && result.firstTokenAt >= 0 ? result.firstTokenAt : null
  const totalDurationMs = startedAt !== null && completedAt !== null && completedAt >= startedAt ? completedAt - startedAt : null
  const ttftMs = startedAt !== null && firstTokenAt !== null && firstTokenAt >= startedAt && (completedAt === null || firstTokenAt <= completedAt)
    ? firstTokenAt - startedAt : null
  const generationDurationMs = ttftMs !== null && completedAt !== null && firstTokenAt !== null && completedAt >= firstTokenAt
    ? completedAt - firstTokenAt : null
  const usage = result.output.tokenUsage
  const outputTokens = safeTokenCount(usage?.outputTokens)
  const inputTokens = safeTokenCount(usage?.inputTokens)
  const rawTotal = safeTokenCount(usage?.totalTokens)
  const totalTokens = rawTotal !== null ? rawTotal
    : (inputTokens !== null && outputTokens !== null && Number.isSafeInteger(inputTokens + outputTokens) ? inputTokens + outputTokens : null)
  let tokensPerSecond: number | null = null
  let speedBasis: 'generation' | 'total' | null = null
  if (result.model.kind === 'text' && outputTokens !== null && outputTokens > 0) {
    if (generationDurationMs !== null && generationDurationMs >= MIN_SPEED_WINDOW_MS) {
      tokensPerSecond = outputTokens / (generationDurationMs / 1000)
      speedBasis = 'generation'
    } else if (totalDurationMs !== null && totalDurationMs >= MIN_SPEED_WINDOW_MS) {
      tokensPerSecond = outputTokens / (totalDurationMs / 1000)
      speedBasis = 'total'
    }
  }
  return { ttftMs, totalDurationMs, generationDurationMs, tokensPerSecond, speedBasis, outputTokens, totalTokens }
}
