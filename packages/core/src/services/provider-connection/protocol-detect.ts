import type {
  ConnectionProbeResult,
  ModalityProbeStatus,
  ModelModality,
  ProviderConnection,
  RequestStyle,
} from './types'

export type CustomProtocolKind =
  | 'openai-chat'
  | 'openai-responses'
  | 'anthropic'
  | 'gemini'

export interface CustomProtocolSpec {
  protocol: CustomProtocolKind
  adapterId: 'openai-compatible' | 'anthropic' | 'gemini'
  requestStyle?: RequestStyle
}

export interface CustomEndpointAnalysis {
  valid: boolean
  rawInput: string
  normalizedBaseURL: string
  urlHintProtocol?: CustomProtocolKind
  strippedSuffix?: string
  schemeAdded?: boolean
  error?: string
}

export interface ProtocolProbeCandidate {
  protocol: CustomProtocolKind
  adapterId: 'openai-compatible' | 'anthropic' | 'gemini'
  requestStyle?: RequestStyle
  baseURL: string
  urlChanged: boolean
}

export interface ProtocolDetectionResult {
  ok: boolean
  protocol?: CustomProtocolKind
  adapterId?: 'openai-compatible' | 'anthropic' | 'gemini'
  requestStyle?: RequestStyle
  normalizedBaseURL?: string
  urlChanged: boolean
  probeMethod?: 'models-list' | 'model-test'
  discoveredModelCount?: number
  latencyMs: number
  authRejected?: boolean
  error?: string
  attempts: Array<{
    protocol: CustomProtocolKind
    baseURL: string
    ok: boolean
    error?: string
  }>
}

export interface ProtocolProbeRunner {
  testConnectionDraft(draft: ProviderConnection): Promise<ConnectionProbeResult>
  testModalityDraft(
    draft: ProviderConnection,
    modality: ModelModality,
    modelId?: string,
  ): Promise<ModalityProbeStatus>
}

export const CUSTOM_PROTOCOL_SPECS: Readonly<Record<CustomProtocolKind, CustomProtocolSpec>> = {
  'openai-chat': {
    protocol: 'openai-chat',
    adapterId: 'openai-compatible',
    requestStyle: 'chat_completions',
  },
  'openai-responses': {
    protocol: 'openai-responses',
    adapterId: 'openai-compatible',
    requestStyle: 'responses',
  },
  anthropic: {
    protocol: 'anthropic',
    adapterId: 'anthropic',
  },
  gemini: {
    protocol: 'gemini',
    adapterId: 'gemini',
  },
}

export function resolveCustomProtocolKind(connection: ProviderConnection): CustomProtocolKind {
  const cap = connection.capabilities.text
  if (!cap) return 'openai-chat'
  if (cap.adapterId === 'anthropic') return 'anthropic'
  if (cap.adapterId === 'gemini') return 'gemini'
  const style = cap.override?.requestStyle ?? cap.meta?.requestStyle
  return style === 'responses' ? 'openai-responses' : 'openai-chat'
}

export function applyCustomProtocolToConnection(
  connection: ProviderConnection,
  protocol: CustomProtocolKind,
  normalizedBaseURL?: string,
): ProviderConnection {
  const spec = CUSTOM_PROTOCOL_SPECS[protocol]
  const next = JSON.parse(JSON.stringify(connection)) as ProviderConnection
  if (normalizedBaseURL) {
    next.baseURL = normalizedBaseURL
  }
  if (!next.capabilities.text) {
    next.capabilities.text = {
      modality: 'text',
      enabled: true,
      adapterId: spec.adapterId,
      models: [],
    }
  }
  const textCap = next.capabilities.text
  textCap.adapterId = spec.adapterId
  if (spec.requestStyle) {
    textCap.meta = { ...(textCap.meta ?? {}), requestStyle: spec.requestStyle }
  } else if (textCap.meta?.requestStyle) {
    const restMeta = { ...textCap.meta }
    delete restMeta.requestStyle
    textCap.meta = Object.keys(restMeta).length > 0 ? restMeta : undefined
  }
  if (textCap.override?.requestStyle) {
    const restOverride = { ...textCap.override }
    delete restOverride.requestStyle
    textCap.override = Object.keys(restOverride).length > 0 ? restOverride : undefined
  }
  return next
}

function extractAuthorityHost(authority: string): string {
  if (authority.startsWith('[')) {
    const end = authority.indexOf(']')
    return end !== -1 ? authority.slice(0, end + 1) : authority
  }
  return authority.split(':')[0] ?? ''
}

function hasExplicitScheme(input: string): boolean {
  // Match explicit URI schemes (ftp://..., ws://..., file:///..., mailto:..., javascript:...)
  // without mistaking host:port (localhost:4000, relay.example.com:8443/v1) for a scheme.
  return /^[a-z][a-z0-9+.-]*:(?!\d+(?:[/?#]|$))/i.test(input)
}

function isLocalOrPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') {
    return true
  }
  if (/^10\./.test(host) || /^192\.168\./.test(host)) return true
  const m = host.match(/^172\.(\d+)\./)
  if (m) {
    const second = Number(m[1])
    if (second >= 16 && second <= 31) return true
  }
  return false
}

function hasVersionSegment(pathname: string): boolean {
  return /\/v\d+(?:beta\d*|alpha\d*)?(?:$|\/)/i.test(pathname)
}

/**
 * Pure URL analyzer: tolerates missing scheme, trailing slashes, and full API endpoint paths
 * copied directly from provider docs (/v1/chat/completions, /v1/responses, /v1/messages,
 * /v1beta/models/...:generateContent, /v1/models, etc.).
 */
export function analyzeCustomBaseURL(rawInput: string): CustomEndpointAnalysis {
  const trimmed = rawInput.trim()
  if (!trimmed) {
    return { valid: false, rawInput, normalizedBaseURL: '', error: 'Base URL is empty' }
  }

  let candidate = trimmed
  let schemeAdded = false
  if (!hasExplicitScheme(candidate)) {
    const authority = candidate.split(/[/?#]/, 1)[0] ?? ''
    const hostPart = extractAuthorityHost(authority)
    const scheme = isLocalOrPrivateHost(hostPart) ? 'http://' : 'https://'
    candidate = `${scheme}${candidate}`
    schemeAdded = true
  }

  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return { valid: false, rawInput, normalizedBaseURL: '', error: 'Invalid URL format' }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, rawInput, normalizedBaseURL: '', error: 'URL must use http:// or https://' }
  }

  let pathname = parsed.pathname.replace(/\/+$/, '')
  let urlHintProtocol: CustomProtocolKind | undefined
  let strippedSuffix: string | undefined

  // 1. Gemini full endpoint: /v1beta/models/xxx:generateContent or /v1/models/xxx:streamGenerateContent or /v1beta
  const geminiMatch = pathname.match(/(\/v1(?:beta)?\/models\/[^/]+(?::[a-zA-Z]+)?|\/v1beta)$/i)
  if (geminiMatch) {
    strippedSuffix = geminiMatch[1]
    pathname = pathname.slice(0, -geminiMatch[1].length).replace(/\/+$/, '')
    urlHintProtocol = 'gemini'
  } else if (/\/chat\/completions$/i.test(pathname)) {
    strippedSuffix = '/chat/completions'
    pathname = pathname.replace(/\/chat\/completions$/i, '')
    urlHintProtocol = 'openai-chat'
  } else if (/\/responses$/i.test(pathname)) {
    strippedSuffix = '/responses'
    pathname = pathname.replace(/\/responses$/i, '')
    urlHintProtocol = 'openai-responses'
  } else if (/\/messages$/i.test(pathname)) {
    strippedSuffix = '/messages'
    pathname = pathname.replace(/\/messages$/i, '')
    if (/\/v1$/i.test(pathname)) {
      strippedSuffix = '/v1/messages'
      pathname = pathname.replace(/\/v1$/i, '')
    }
    urlHintProtocol = 'anthropic'
  } else if (/\/models$/i.test(pathname)) {
    strippedSuffix = '/models'
    pathname = pathname.replace(/\/models$/i, '')
  }

  const normalizedBaseURL = `${parsed.origin}${pathname}`.replace(/\/+$/, '')
  return {
    valid: true,
    rawInput,
    normalizedBaseURL,
    ...(urlHintProtocol ? { urlHintProtocol } : {}),
    ...(strippedSuffix ? { strippedSuffix } : {}),
    ...(schemeAdded ? { schemeAdded } : {}),
  }
}

export function buildProtocolCandidates(
  rawInput: string,
  preferredProtocol?: CustomProtocolKind,
): ProtocolProbeCandidate[] {
  const analysis = analyzeCustomBaseURL(rawInput)
  if (!analysis.valid) return []

  const parsed = new URL(analysis.normalizedBaseURL)
  const cleanRaw = rawInput.trim().replace(/\/+$/, '')
  const basePath = parsed.pathname.replace(/\/+$/, '')
  const baseWithoutTrailingV1 = basePath.replace(/\/v1$/i, '')
  const baseWithoutVersion = basePath.replace(/\/v1(?:beta)?$/i, '')

  const order: CustomProtocolKind[] = []
  const pushUniqueProtocol = (p?: CustomProtocolKind) => {
    if (p && !order.includes(p)) order.push(p)
  }
  pushUniqueProtocol(analysis.urlHintProtocol)
  pushUniqueProtocol(preferredProtocol)
  pushUniqueProtocol('openai-chat')
  pushUniqueProtocol('openai-responses')
  pushUniqueProtocol('anthropic')
  pushUniqueProtocol('gemini')

  const candidates: ProtocolProbeCandidate[] = []
  const seenKey = new Set<string>()
  const addCandidate = (protocol: CustomProtocolKind, url: string) => {
    const cleanUrl = url.replace(/\/+$/, '')
    const key = `${protocol}::${cleanUrl}`
    if (seenKey.has(key)) return
    seenKey.add(key)
    const spec = CUSTOM_PROTOCOL_SPECS[protocol]
    candidates.push({
      protocol,
      adapterId: spec.adapterId,
      ...(spec.requestStyle ? { requestStyle: spec.requestStyle } : {}),
      baseURL: cleanUrl,
      urlChanged: cleanUrl !== cleanRaw,
    })
  }

  for (const protocol of order) {
    if (protocol === 'openai-chat' || protocol === 'openai-responses') {
      if (hasVersionSegment(basePath)) {
        addCandidate(protocol, `${parsed.origin}${basePath}`)
      } else {
        // Missing /v1 is the #1 copy-paste mistake — try /v1 first, then bare root
        addCandidate(protocol, `${parsed.origin}${basePath}/v1`)
        addCandidate(protocol, `${parsed.origin}${basePath}`)
      }
    } else if (protocol === 'anthropic') {
      // Anthropic SDK appends /v1/messages automatically
      addCandidate('anthropic', `${parsed.origin}${baseWithoutTrailingV1}`)
    } else if (protocol === 'gemini') {
      // Gemini SDK appends /v1beta/... automatically
      addCandidate('gemini', `${parsed.origin}${baseWithoutVersion}`)
    }
  }

  return candidates
}

function isAuthRejectedError(error?: string): boolean {
  if (!error) return false
  return /\b(401|403)\b|unauthorized|invalid.?api.?key|authentication.?failed|incorrect api key/i.test(error)
}

/**
 * Auto-detects the working protocol & normalized Base URL for a custom provider draft.
 * Tries smart normalized URL candidates (auto-adding /v1 or stripping full endpoint paths)
 * using zero-token model listing first and optional single-model probe when needed.
 */
export async function detectCustomProtocolDraft(
  draft: ProviderConnection,
  probeRunner: ProtocolProbeRunner,
  options?: {
    probeModelId?: string
  },
): Promise<ProtocolDetectionResult> {
  const started = Date.now()
  const rawBaseURL = draft.baseURL?.trim() || ''
  const analysis = analyzeCustomBaseURL(rawBaseURL)
  if (!analysis.valid) {
    return {
      ok: false,
      urlChanged: false,
      latencyMs: Date.now() - started,
      error: analysis.error || 'Invalid Base URL',
      attempts: [],
    }
  }

  const preferred = resolveCustomProtocolKind(draft)
  const candidates = buildProtocolCandidates(rawBaseURL, preferred)
  const explicitModelId =
    options?.probeModelId?.trim() ||
    draft.capabilities.text?.defaultModelId?.trim() ||
    draft.capabilities.text?.models.find((m) => m.enabled)?.modelId?.trim() ||
    draft.capabilities.text?.models[0]?.modelId?.trim()

  const attempts: ProtocolDetectionResult['attempts'] = []
  let authHit: { candidate: ProtocolProbeCandidate; error: string } | null = null
  const testedModelsList = new Set<string>()

  for (const candidate of candidates) {
    const candidateDraft = applyCustomProtocolToConnection(draft, candidate.protocol, candidate.baseURL)
    const listCacheKey = `${candidate.adapterId}::${candidate.baseURL}`

    // When testing openai-responses explicitly (either hinted by URL /responses or user provided a model),
    // verify with the model test directly since /v1/models does not prove /v1/responses support.
    const shouldVerifyResponsesWithModel =
      candidate.protocol === 'openai-responses' && Boolean(explicitModelId)

    if (!shouldVerifyResponsesWithModel && !testedModelsList.has(listCacheKey)) {
      testedModelsList.add(listCacheKey)
      try {
        const listResult = await probeRunner.testConnectionDraft(candidateDraft)
        if (listResult.ok) {
          attempts.push({ protocol: candidate.protocol, baseURL: candidate.baseURL, ok: true })
          return {
            ok: true,
            protocol: candidate.protocol,
            adapterId: candidate.adapterId,
            requestStyle: candidate.requestStyle,
            normalizedBaseURL: candidate.baseURL,
            urlChanged: candidate.urlChanged,
            probeMethod: 'models-list',
            discoveredModelCount: listResult.discoveredModelCount,
            latencyMs: Date.now() - started,
            attempts,
          }
        }
        const errMsg = listResult.error || listResult.errorCode || 'Connection failed'
        attempts.push({ protocol: candidate.protocol, baseURL: candidate.baseURL, ok: false, error: errMsg })
        if (!authHit && isAuthRejectedError(errMsg)) {
          authHit = { candidate, error: errMsg }
        }
      } catch (err) {
        const errMsg = String((err as Error)?.message || err)
        attempts.push({ protocol: candidate.protocol, baseURL: candidate.baseURL, ok: false, error: errMsg })
        if (!authHit && isAuthRejectedError(errMsg)) {
          authHit = { candidate, error: errMsg }
        }
      }
    }

    // Fallback (or explicit Responses verification): test with the provided/mounted model ID
    // because many third-party relays disable /v1/models while chat/messages/responses works.
    if (explicitModelId) {
      try {
        const modResult = await probeRunner.testModalityDraft(candidateDraft, 'text', explicitModelId)
        if (modResult.ok) {
          attempts.push({ protocol: candidate.protocol, baseURL: candidate.baseURL, ok: true })
          return {
            ok: true,
            protocol: candidate.protocol,
            adapterId: candidate.adapterId,
            requestStyle: candidate.requestStyle,
            normalizedBaseURL: candidate.baseURL,
            urlChanged: candidate.urlChanged,
            probeMethod: 'model-test',
            latencyMs: Date.now() - started,
            attempts,
          }
        }
        const errMsg = modResult.error || modResult.errorCode || 'Model test failed'
        attempts.push({ protocol: candidate.protocol, baseURL: candidate.baseURL, ok: false, error: errMsg })
        if (!authHit && isAuthRejectedError(errMsg)) {
          authHit = { candidate, error: errMsg }
        }
      } catch (err) {
        const errMsg = String((err as Error)?.message || err)
        attempts.push({ protocol: candidate.protocol, baseURL: candidate.baseURL, ok: false, error: errMsg })
        if (!authHit && isAuthRejectedError(errMsg)) {
          authHit = { candidate, error: errMsg }
        }
      }
    }
  }

  // Even when auth failed (401/403), we still confirmed a reachable endpoint & normalized URL!
  if (authHit) {
    return {
      ok: false,
      protocol: authHit.candidate.protocol,
      adapterId: authHit.candidate.adapterId,
      requestStyle: authHit.candidate.requestStyle,
      normalizedBaseURL: authHit.candidate.baseURL,
      urlChanged: authHit.candidate.urlChanged,
      authRejected: true,
      latencyMs: Date.now() - started,
      error: authHit.error,
      attempts,
    }
  }

  return {
    ok: false,
    urlChanged: false,
    latencyMs: Date.now() - started,
    error: attempts[0]?.error || 'No compatible protocol detected',
    attempts,
  }
}
