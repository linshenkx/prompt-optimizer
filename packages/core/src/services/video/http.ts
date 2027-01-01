import { getEnvVar } from '../../utils/environment'
import { isOfficialUrlForSpec } from './catalog-helpers'
import type { VideoAdapterConfig } from './adapter'
import type { VideoGenerationInput, VideoProviderSpec, VideoUsage } from './types'

export function videoRequestRejected(message: string) {
  return Object.assign(new Error(message), { code: 'VIDEO_REQUEST_REJECTED' })
}

export const VIDEO_TASK_ID_PATTERN =
  /^(?:[\w.-]+|(?:models\/[\w.-]+\/)?operations\/[\w.-]+|fal:[\w./-]+:[\w.-]+)$/

export function isVideoTaskId(id: unknown): id is string {
  if (typeof id !== 'string' || !VIDEO_TASK_ID_PATTERN.test(id)) return false
  if (id === '.' || id === '..') return false
  return !id.split('/').some(segment => segment === '' || segment === '.' || segment === '..')
}

export function encodedTaskId(id: string) {
  if (!isVideoTaskId(id)) throw new Error('video.error.request')
  return encodeURIComponent(id)
}

export function readTaskId(id: unknown) {
  if (!isVideoTaskId(id)) throw new Error('video.error.missingId')
  return id
}

export function httpsVideoUrl(value: unknown) {
  if (typeof value !== 'string') return undefined
  try { return new URL(value).protocol === 'https:' ? value : undefined } catch { return undefined }
}

export function isInlineDataVideoUrl(value: unknown): value is string {
  return typeof value === 'string' && /^data:video\/(?:mp4|webm|quicktime);base64,[a-z\d+/]+=*$/i.test(value)
}

export function playableVideoUrl(value: unknown): string | undefined {
  return httpsVideoUrl(value) ?? (isInlineDataVideoUrl(value) ? value : undefined)
}

export function multimodalContent(input: VideoGenerationInput) {
  return [{ type: 'text', text: input.prompt }, ...input.references.map(({ role, url }) =>
    ({ type: 'image_url', image_url: { url }, role }))]
}

export function validateVideoImages(input: VideoGenerationInput) {
  if (input.references.some(({ url }) => !/^data:image\/(png|jpeg|webp);base64,[a-z\d+/]+=*$/i.test(url))) {
    throw new Error('video.error.references')
  }
}

export function parseDataImageUrl(url: string): { mimeType: string; data: string } | null {
  const match = url.match(/^data:(image\/(?:png|jpeg|webp));base64,([a-z\d+/]+=*)$/i)
  if (!match) return null
  return { mimeType: match[1].toLowerCase(), data: match[2] }
}

export function readVideoUsage(value?: Record<string, unknown>): VideoUsage | undefined {
  const usage: VideoUsage = {}
  for (const [field, key] of [['completion_tokens', 'outputTokens'], ['total_tokens', 'totalTokens'], ['output_seconds', 'outputSeconds']] as const) {
    const n = value?.[field]
    if (typeof n === 'number' && n >= 0 && (key === 'outputSeconds' ? Number.isFinite(n) : Number.isSafeInteger(n))) usage[key] = n
  }
  return Object.keys(usage).length ? usage : undefined
}

export function resolveVideoApiKeyWithSpec(
  config: Pick<VideoAdapterConfig, 'apiKey' | 'baseURL'>,
  spec?: Pick<VideoProviderSpec, 'defaultBaseURL' | 'acceptedOfficialBaseURLs' | 'envKeys'>,
): string {
  const trimmed = (config.apiKey ?? '').trim()
  if (trimmed) return trimmed
  if (!spec || !isOfficialUrlForSpec(spec, config.baseURL)) return ''
  return spec.envKeys.map(getEnvVar).find(Boolean) ?? ''
}

export interface RequestVideoJSONOptions {
  headers?: Record<string, string>
  authScheme?: 'bearer' | 'key' | 'x-goog-api-key' | 'none'
  providerSpec?: Pick<VideoProviderSpec, 'defaultBaseURL' | 'acceptedOfficialBaseURLs' | 'envKeys'>
  fullUrl?: string
}

export async function requestVideoJSON(
  send: typeof fetch,
  config: VideoAdapterConfig,
  provider: string,
  method: string,
  path: string,
  body?: unknown,
  options?: RequestVideoJSONOptions,
) {
  const key = resolveVideoApiKeyWithSpec(config, options?.providerSpec)
  const authScheme = options?.authScheme ?? 'bearer'
  if (authScheme !== 'none' && !key) throw new Error('video.error.key')
  const authHeaders: Record<string, string> =
    authScheme === 'none' ? {}
      : authScheme === 'key' ? { Authorization: 'Key ' + key }
        : authScheme === 'x-goog-api-key' ? { 'x-goog-api-key': key }
          : { Authorization: 'Bearer ' + key }
  const url = options?.fullUrl ?? (config.baseURL.replace(/\/+$/, '') + path)
  const response = await send(url, {
    method,
    redirect: 'error',
    headers: {
      ...authHeaders,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options?.headers ?? {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  })
  const raw = await response.text()
  if (!response.ok) {
    let detail: string | undefined
    try {
      const parsed = JSON.parse(raw)
      detail = parsed?.error?.message ?? parsed?.base_resp?.status_msg ?? parsed?.message ?? parsed?.detail
    } catch { /* Some proxies return HTML. */ }
    const message = provider + ' HTTP ' + response.status + (detail ? ': ' + detail : '')
    throw response.status >= 400 && response.status < 500 && response.status !== 408
      ? videoRequestRejected(message) : new Error(message)
  }
  return raw ? JSON.parse(raw) : {}
}
