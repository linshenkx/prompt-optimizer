import type { LLMTokenUsage } from '../llm/types'
import type { ImageRef } from '../image/types'
import { v4 as uuidv4 } from 'uuid'
import { cleanLocalParameterOverrides } from '../model/selection'

export interface ArenaContestant {
  id: string
  kind: 'text' | 'image'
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
export const createArenaContestant = (base?: ArenaContestant): ArenaContestant => ({
  id: uuidv4(), kind: base?.kind || 'text', configKey: base?.configKey || '',
  modelId: base?.modelId || '',
  ...(base?.paramOverrides ? { paramOverrides: cleanLocalParameterOverrides(base.paramOverrides) } : {}),
})
export const createArenaState = (): ArenaState => ({
  schemaVersion: 1, prompt: '', images: [], contestants: [createArenaContestant(), createArenaContestant()],
  results: {}, lastActiveAt: Date.now(),
})
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const optionalTimestamp = (x: unknown): boolean => x === undefined || (typeof x === 'number' && Number.isFinite(x) && x >= 0)
const safeTokenCount = (x: unknown): number | null => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0 ? x : null
const refs = (x: unknown): x is ImageRef[] => Array.isArray(x) && x.every(i => record(i) && i._type === 'image-ref' && typeof i.id === 'string' && !!i.id)
const contestant = (x: unknown): x is ArenaContestant => record(x) && typeof x.id === 'string' && /^[\w-]{1,100}$/.test(x.id) &&
  (x.kind === 'text' || x.kind === 'image') && typeof x.configKey === 'string' && typeof x.modelId === 'string' &&
  (x.paramOverrides === undefined || record(x.paramOverrides))
const effective = (x: unknown) => record(x) && typeof x.providerId === 'string' && typeof x.modelId === 'string' && record(x.connection) && record(x.parameters)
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
    (r.effective === undefined || effective(r.effective)) && refs(r.images) && ['queued', 'running', 'success', 'error', 'cancelled'].includes(String(r.status)) &&
    typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) &&
    optionalTimestamp(r.firstTokenAt) && optionalTimestamp(r.completedAt) &&
    (r.error === undefined || typeof r.error === 'string'))
}
/** Drop retired controls while preserving saved inputs and historical outputs. */
export const normalizeArenaState = (value: ArenaState): ArenaState => {
  const model = ({ id, kind, configKey, modelId, paramOverrides }: ArenaContestant): ArenaContestant => ({ id, kind, configKey, modelId,
    ...(paramOverrides ? { paramOverrides: cleanLocalParameterOverrides(paramOverrides) } : {}) })
  return {
    schemaVersion: 1, prompt: value.prompt, images: value.images, lastActiveAt: value.lastActiveAt,
    contestants: value.contestants.map(model),
    results: Object.fromEntries(Object.entries(value.results).map(([id, result]) => [id, {
      ...result, model: model(result.model),
      ...(['queued', 'running'].includes(result.status) ? { status: 'error' as const, error: 'arena.interrupted' } : {}),
    }])),
  }
}
const stable = (value: unknown): unknown => Array.isArray(value) ? value.map(stable) : record(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value
export const arenaFingerprint = (prompt: string, images: ImageRef[], model: ArenaContestant, effective?: ArenaEffectiveConfig): string =>
  JSON.stringify(stable({ prompt, images, model, effective }))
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
