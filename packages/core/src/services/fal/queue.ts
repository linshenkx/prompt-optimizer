export const FAL_QUEUE_BASE_URL = 'https://queue.fal.run'
export const FAL_API_BASE_URL = 'https://api.fal.ai'

export interface FalQueueConfig {
  apiKey: string
  baseURL?: string
}

export interface FalQueueSubmitResponse {
  request_id?: string
  status?: string
  status_url?: string
  response_url?: string
  cancel_url?: string
}

export interface FalQueueStatusResponse {
  status?: string
  request_id?: string
  queue_position?: number
  error?: string
  detail?: string
}

export function normalizeFalQueueBase(baseURL?: string): string {
  const trimmed = (baseURL ?? '').trim().replace(/\/+$/, '')
  return trimmed || FAL_QUEUE_BASE_URL
}

export function normalizeFalEndpointId(endpointId: string): string {
  const cleaned = endpointId.trim().replace(/^\/+|\/+$/g, '')
  if (
    !cleaned ||
    !/^[\w.-]+(?:\/[\w.-]+)+$/.test(cleaned) ||
    cleaned.split('/').some(seg => seg === '.' || seg === '..')
  ) {
    throw new Error('video.error.request')
  }
  return cleaned
}

export function encodeFalTaskId(endpointId: string, requestId: string): string {
  const cleanEndpoint = normalizeFalEndpointId(endpointId)
  const cleanReq = requestId.trim()
  if (!/^[\w.-]+$/.test(cleanReq) || cleanReq === '.' || cleanReq === '..') {
    throw new Error('video.error.missingId')
  }
  return `fal:${cleanEndpoint}:${cleanReq}`
}

export function decodeFalTaskId(taskId: string): { endpointId: string; requestId: string } {
  const match = taskId.match(/^fal:([\w./-]+):([\w.-]+)$/)
  if (!match) throw new Error('video.error.request')
  return {
    endpointId: normalizeFalEndpointId(match[1]),
    requestId: match[2],
  }
}

export function isOfficialFalBaseURL(baseURL?: string): boolean {
  const norm = normalizeFalQueueBase(baseURL)
  return norm === FAL_QUEUE_BASE_URL || norm === FAL_API_BASE_URL
}

async function falFetchJSON(
  send: typeof fetch,
  url: string,
  apiKey: string,
  method: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<any> {
  const key = apiKey.trim()
  if (!key) throw new Error('video.error.key')
  const response = await send(url, {
    method,
    redirect: 'error',
    headers: {
      Authorization: 'Key ' + key,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(60_000),
  })
  const raw = await response.text()
  if (!response.ok) {
    let detail: string | undefined
    try {
      const parsed = JSON.parse(raw)
      detail = parsed?.detail ?? parsed?.error?.message ?? parsed?.message
      if (typeof detail !== 'string' && detail) detail = JSON.stringify(detail)
    } catch { /* Non-JSON proxy response */ }
    const message = `fal.ai HTTP ${response.status}${detail ? `: ${detail}` : ''}`
    if (response.status >= 400 && response.status < 500 && response.status !== 408) {
      throw Object.assign(new Error(message), { code: 'VIDEO_REQUEST_REJECTED' })
    }
    throw new Error(message)
  }
  return raw ? JSON.parse(raw) : {}
}

/**
 * Zero-cost read-only connection probe for fal.ai using the Models API.
 */
export async function testFalConnection(
  send: typeof fetch,
  config: FalQueueConfig,
): Promise<{ discoveredModelCount?: number }> {
  const probeUrl = isOfficialFalBaseURL(config.baseURL)
    ? `${FAL_API_BASE_URL}/v1/models?limit=1`
    : `${normalizeFalQueueBase(config.baseURL)}/v1/models?limit=1`
  const data = await falFetchJSON(send, probeUrl, config.apiKey, 'GET')
  const list = Array.isArray(data?.models) ? data.models : Array.isArray(data?.data) ? data.data : null
  if (!list) throw new Error('video.error.connectionResponse')
  return { discoveredModelCount: list.length }
}

export async function submitFalQueueTask(
  send: typeof fetch,
  config: FalQueueConfig,
  endpointId: string,
  payload: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<FalQueueSubmitResponse> {
  const cleanEndpoint = normalizeFalEndpointId(endpointId)
  const url = `${normalizeFalQueueBase(config.baseURL)}/${cleanEndpoint}`
  return falFetchJSON(send, url, config.apiKey, 'POST', payload, signal)
}

export async function queryFalQueueStatus(
  send: typeof fetch,
  config: FalQueueConfig,
  endpointId: string,
  requestId: string,
  signal?: AbortSignal,
): Promise<FalQueueStatusResponse> {
  const cleanEndpoint = normalizeFalEndpointId(endpointId)
  const url = `${normalizeFalQueueBase(config.baseURL)}/${cleanEndpoint}/requests/${encodeURIComponent(requestId)}/status`
  return falFetchJSON(send, url, config.apiKey, 'GET', undefined, signal)
}

export async function fetchFalQueueResult(
  send: typeof fetch,
  config: FalQueueConfig,
  endpointId: string,
  requestId: string,
  signal?: AbortSignal,
): Promise<any> {
  const cleanEndpoint = normalizeFalEndpointId(endpointId)
  const url = `${normalizeFalQueueBase(config.baseURL)}/${cleanEndpoint}/requests/${encodeURIComponent(requestId)}`
  return falFetchJSON(send, url, config.apiKey, 'GET', undefined, signal)
}

export async function cancelFalQueueTask(
  send: typeof fetch,
  config: FalQueueConfig,
  endpointId: string,
  requestId: string,
): Promise<void> {
  const cleanEndpoint = normalizeFalEndpointId(endpointId)
  const url = `${normalizeFalQueueBase(config.baseURL)}/${cleanEndpoint}/requests/${encodeURIComponent(requestId)}/cancel`
  await falFetchJSON(send, url, config.apiKey, 'PUT')
}
