import {
  NOOP_VIDEO_PRICING,
  videoChooseParam,
} from '../catalog-helpers'
import type { IVideoProviderAdapter, VideoAdapterConfig } from '../adapter'
import {
  encodedTaskId,
  httpsVideoUrl,
  isVideoTaskId,
  parseDataImageUrl,
  playableVideoUrl,
  readTaskId,
  requestVideoJSON,
} from '../http'
import type { VideoGenerationInput, VideoModelSpec, VideoProviderSpec, VideoTaskResult, VideoUsage } from '../types'

export const GEMINI_VIDEO_BASE_URL = 'https://generativelanguage.googleapis.com'
export const GEMINI_OMNI_12_FLASH = 'gemini-omni-1.2-flash'
export const GEMINI_OMNI_11_FLASH = 'gemini-omni-1.1-flash'
export const GEMINI_VEO_31 = 'veo-3.1-generate-preview'
export const GEMINI_VEO_31_FAST = 'veo-3.1-fast-generate-preview'
export const GEMINI_VEO_30 = 'veo-3.0-generate-001'
export const GEMINI_VEO_20 = 'veo-2.0-generate-001'

export const GEMINI_VIDEO_PROVIDER: VideoProviderSpec = {
  id: 'gemini',
  name: 'Google Gemini',
  labelKey: 'video.providers.gemini',
  defaultBaseURL: GEMINI_VIDEO_BASE_URL,
  currency: 'USD',
  apiKeyUrl: 'https://aistudio.google.com/apikey',
  envKeys: ['VITE_GEMINI_API_KEY', 'GEMINI_API_KEY'],
  defaultModelId: GEMINI_OMNI_12_FLASH,
  supportsDynamicModels: true,
  supportsCustomModels: true,
}

const GEMINI_VIDEO_RATIOS = ['16:9', '9:16'] as const
const omniParams = [
  videoChooseParam('duration', [3, 4, 5, 6, 8, 10, 15], 5),
  videoChooseParam('resolution', ['360p', '720p', '1080p'], '720p'),
  videoChooseParam('ratio', GEMINI_VIDEO_RATIOS, '16:9'),
]
const veo3Params = [
  videoChooseParam('duration', [4, 6, 8], 8),
  videoChooseParam('resolution', ['720p', '1080p'], '720p'),
  videoChooseParam('ratio', GEMINI_VIDEO_RATIOS, '16:9'),
]
const veo2Params = [
  videoChooseParam('duration', [5, 6, 7, 8], 5),
  videoChooseParam('ratio', GEMINI_VIDEO_RATIOS, '16:9'),
]

export const GEMINI_VIDEO_MODELS: readonly VideoModelSpec[] = [
  {
    id: GEMINI_OMNI_12_FLASH,
    providerId: 'gemini',
    name: 'Gemini Omni 1.2 Flash',
    capabilities: { text2video: true, firstFrame: true, firstLastFrame: true, maxReferenceImages: 6, supportsCancel: true },
    params: omniParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: GEMINI_OMNI_11_FLASH,
    providerId: 'gemini',
    name: 'Gemini Omni 1.1 Flash',
    capabilities: { text2video: true, firstFrame: true, firstLastFrame: true, maxReferenceImages: 6, supportsCancel: true },
    params: omniParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: GEMINI_VEO_31_FAST,
    providerId: 'gemini',
    name: 'Veo 3.1 Fast',
    capabilities: { text2video: true, firstFrame: true, firstLastFrame: true, maxReferenceImages: 0, supportsCancel: false },
    params: veo3Params,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: GEMINI_VEO_31,
    providerId: 'gemini',
    name: 'Veo 3.1',
    capabilities: { text2video: true, firstFrame: true, firstLastFrame: true, maxReferenceImages: 0, supportsCancel: false },
    params: veo3Params,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: GEMINI_VEO_30,
    providerId: 'gemini',
    name: 'Veo 3.0',
    capabilities: { text2video: true, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: veo3Params,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: GEMINI_VEO_20,
    providerId: 'gemini',
    name: 'Veo 2.0',
    capabilities: { text2video: true, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: veo2Params,
    pricing: NOOP_VIDEO_PRICING,
  },
]

const INTERACTION_STATUS_MAP = new Map<string, VideoTaskResult['status']>([
  ['queued', 'queued'],
  ['pending', 'queued'],
  ['in_progress', 'running'],
  ['running', 'running'],
  ['completed', 'succeeded'],
  ['succeeded', 'succeeded'],
  ['failed', 'failed'],
  ['cancelled', 'cancelled'],
  ['canceled', 'cancelled'],
])

function normalizeGeminiBase(baseURL: string): string {
  return baseURL.trim().replace(/\/+$/, '').replace(/\/v1(?:beta)?$/i, '')
}

function isVeoModel(modelId: string): boolean {
  return /^veo[-_]/i.test(modelId.replace(/^models\//, ''))
}

function safeOperationPath(id: string): string {
  if (!isVideoTaskId(id)) throw new Error('video.error.request')
  return id.split('/').map(encodeURIComponent).join('/')
}

function extractInteractionVideoUrl(data: any): string | undefined {
  const containers: unknown[] = []
  if (Array.isArray(data?.steps)) {
    for (const step of data.steps) {
      if (Array.isArray(step?.content)) containers.push(...step.content)
    }
  }
  if (Array.isArray(data?.outputs)) {
    containers.push(...data.outputs)
  }
  for (const item of containers) {
    if (!item || typeof item !== 'object') continue
    const part = item as Record<string, unknown>
    const isVideo = part.type === 'video' || (typeof part.mime_type === 'string' && part.mime_type.startsWith('video/'))
      || (typeof part.mimeType === 'string' && part.mimeType.startsWith('video/'))
    if (!isVideo) continue
    const uri = httpsVideoUrl(part.uri ?? part.url)
    if (uri) return uri
    const b64 = typeof part.data === 'string' ? part.data.trim() : ''
    if (b64) {
      const mime = typeof part.mime_type === 'string' ? part.mime_type
        : typeof part.mimeType === 'string' ? part.mimeType : 'video/mp4'
      const dataUrl = playableVideoUrl(`data:${mime};base64,${b64}`)
      if (dataUrl) return dataUrl
    }
  }
  return undefined
}

function extractInteractionUsage(raw: unknown): VideoUsage | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const u = raw as Record<string, unknown>
  const usage: VideoUsage = {}
  const out = u.total_output_tokens ?? u.output_tokens
  const total = u.total_tokens
  if (typeof out === 'number' && Number.isSafeInteger(out) && out >= 0) usage.outputTokens = out
  if (typeof total === 'number' && Number.isSafeInteger(total) && total >= 0) usage.totalTokens = total
  return Object.keys(usage).length ? usage : undefined
}

export class GeminiVideoAdapter implements IVideoProviderAdapter {
  constructor(private readonly send: typeof fetch) {}

  getProvider(): VideoProviderSpec {
    return GEMINI_VIDEO_PROVIDER
  }

  getModels(): VideoModelSpec[] {
    return [...GEMINI_VIDEO_MODELS]
  }

  buildDefaultModel(modelId: string): VideoModelSpec {
    const veo = isVeoModel(modelId)
    return {
      id: modelId,
      providerId: 'gemini',
      name: modelId,
      capabilities: veo
        ? { text2video: true, firstFrame: true, firstLastFrame: true, maxReferenceImages: 0, supportsCancel: false }
        : { text2video: true, firstFrame: true, firstLastFrame: true, maxReferenceImages: 6, supportsCancel: true },
      params: veo ? veo3Params : omniParams,
      pricing: NOOP_VIDEO_PRICING,
    }
  }

  private request(config: VideoAdapterConfig, method: string, path: string, body?: unknown) {
    const base = normalizeGeminiBase(config.baseURL || GEMINI_VIDEO_BASE_URL)
    return requestVideoJSON(this.send, config, 'Gemini', method, path, body, {
      providerSpec: GEMINI_VIDEO_PROVIDER,
      authScheme: 'x-goog-api-key',
      fullUrl: base + path,
    })
  }

  async testConnection(config: VideoAdapterConfig): Promise<void> {
    const data = await this.request(config, 'GET', '/v1beta/models?pageSize=1')
    if (!Array.isArray(data?.models)) throw new Error('video.error.connectionResponse')
  }

  async getModelsAsync(config: VideoAdapterConfig): Promise<VideoModelSpec[]> {
    const staticById = new Map(GEMINI_VIDEO_MODELS.map(m => [m.id, m]))
    const discovered: VideoModelSpec[] = []
    const seen = new Set<string>()
    let pageToken = ''
    for (let page = 0; page < 5; page++) {
      const path = `/v1beta/models?pageSize=100${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`
      const data = await this.request(config, 'GET', path)
      const items = Array.isArray(data?.models) ? data.models : []
      for (const item of items) {
        const rawName = typeof item?.name === 'string' ? item.name.trim() : ''
        const id = rawName.replace(/^models\//, '')
        if (!id || seen.has(id)) continue
        const isVideoModel = /^gemini-omni/i.test(id) || /^veo[-_]/i.test(id)
        if (!isVideoModel) continue
        seen.add(id)
        discovered.push(staticById.get(id) ?? this.buildDefaultModel(id))
      }
      if (!data?.nextPageToken || typeof data.nextPageToken !== 'string') break
      pageToken = data.nextPageToken
    }
    return discovered.length > 0 ? discovered : [...GEMINI_VIDEO_MODELS]
  }

  async create(config: VideoAdapterConfig, input: VideoGenerationInput): Promise<string> {
    const modelId = input.model.replace(/^models\//, '')
    if (isVeoModel(modelId)) {
      return this.createVeoOperation(config, modelId, input)
    }
    return this.createOmniInteraction(config, modelId, input)
  }

  private async createOmniInteraction(
    config: VideoAdapterConfig,
    modelId: string,
    input: VideoGenerationInput,
  ): Promise<string> {
    const parts: Array<Record<string, unknown>> = []
    const firstFrame = input.references.find(ref => ref.role === 'first_frame')
    const lastFrame = input.references.find(ref => ref.role === 'last_frame')
    const otherRefs = input.references.filter(ref => ref.role === 'reference_image')
    const orderedRefs = [
      ...(firstFrame ? [firstFrame] : []),
      ...(lastFrame ? [lastFrame] : []),
      ...otherRefs,
    ]
    for (const ref of orderedRefs) {
      const parsed = parseDataImageUrl(ref.url)
      if (!parsed) throw new Error('video.error.references')
      parts.push({ type: 'image', data: parsed.data, mime_type: parsed.mimeType })
    }
    parts.push({ type: 'text', text: input.prompt })

    const responseFormat: Record<string, unknown> = {
      type: 'video',
      ...(typeof input.params.ratio === 'string' ? { aspect_ratio: input.params.ratio } : {}),
      ...(typeof input.params.resolution === 'string' ? { resolution: input.params.resolution } : {}),
      ...(typeof input.params.duration === 'number' ? { duration: `${input.params.duration}s` } : {}),
    }

    const data = await this.request(config, 'POST', '/v1beta/interactions', {
      model: modelId,
      background: true,
      response_format: responseFormat,
      input: parts,
    })
    return readTaskId(data?.id)
  }

  private async createVeoOperation(
    config: VideoAdapterConfig,
    modelId: string,
    input: VideoGenerationInput,
  ): Promise<string> {
    const firstFrame = input.references.find(ref => ref.role === 'first_frame' || ref.role === 'reference_image')
    const lastFrame = input.references.find(ref => ref.role === 'last_frame')
    const instance: Record<string, unknown> = { prompt: input.prompt }

    if (firstFrame) {
      const parsed = parseDataImageUrl(firstFrame.url)
      if (!parsed) throw new Error('video.error.references')
      instance.image = { bytesBase64Encoded: parsed.data, mimeType: parsed.mimeType }
    }
    if (lastFrame) {
      const parsed = parseDataImageUrl(lastFrame.url)
      if (!parsed) throw new Error('video.error.references')
      instance.lastFrame = { bytesBase64Encoded: parsed.data, mimeType: parsed.mimeType }
    }

    const parameters: Record<string, unknown> = {
      sampleCount: 1,
      ...(typeof input.params.ratio === 'string' ? { aspectRatio: input.params.ratio } : {}),
      ...(typeof input.params.resolution === 'string' ? { resolution: input.params.resolution } : {}),
      ...(typeof input.params.duration === 'number' ? { durationSeconds: input.params.duration } : {}),
    }

    const modelPath = encodeURIComponent(modelId)
    const data = await this.request(
      config,
      'POST',
      `/v1beta/models/${modelPath}:predictLongRunning`,
      { instances: [instance], parameters },
    )
    return readTaskId(data?.name)
  }

  async query(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult> {
    if (id.includes('operations/')) {
      return this.queryVeoOperation(config, id)
    }
    return this.queryOmniInteraction(config, id)
  }

  private async queryOmniInteraction(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult> {
    const data = await this.request(config, 'GET', `/v1beta/interactions/${encodedTaskId(id)}`)
    if (typeof data !== 'object' || data === null) throw new Error('video.error.status')
    const rawStatus = typeof data.status === 'string' ? data.status.toLowerCase() : ''
    const status = INTERACTION_STATUS_MAP.get(rawStatus)
    if (!status) throw new Error('video.error.status')
    const usage = extractInteractionUsage(data.usage)
    if (status === 'failed') {
      const message = typeof data.error?.message === 'string'
        ? data.error.message
        : typeof data.error === 'string' ? data.error : 'Gemini video generation failed'
      return { id, status: 'failed', error: message, ...(usage ? { usage } : {}) }
    }
    if (status !== 'succeeded') {
      return { id, status }
    }
    const videoUrl = extractInteractionVideoUrl(data)
    if (!videoUrl) throw new Error('video.error.result')
    return { id, status: 'succeeded', videoUrl, ...(usage ? { usage } : {}) }
  }

  private async queryVeoOperation(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult> {
    const data = await this.request(config, 'GET', '/v1beta/' + safeOperationPath(id))
    if (typeof data !== 'object' || data === null) throw new Error('video.error.status')
    if (!data.done) {
      return { id, status: 'running' }
    }
    if (data.error) {
      const message = typeof data.error?.message === 'string' ? data.error.message : 'Gemini Veo operation failed'
      return { id, status: 'failed', error: message }
    }
    const videoUrl = httpsVideoUrl(
      data.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri
      ?? data.response?.generatedVideos?.[0]?.video?.uri,
    )
    if (!videoUrl) throw new Error('video.error.result')
    return { id, status: 'succeeded', videoUrl }
  }

  async cancel(config: VideoAdapterConfig, id: string): Promise<void> {
    if (id.includes('operations/')) {
      throw new Error('video.error.noCancel')
    }
    await this.request(config, 'POST', `/v1beta/interactions/${encodedTaskId(id)}/cancel`, {})
  }
}
