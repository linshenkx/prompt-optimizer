import {
  cancelFalQueueTask,
  decodeFalTaskId,
  encodeFalTaskId,
  FAL_QUEUE_BASE_URL,
  fetchFalQueueResult,
  normalizeFalEndpointId,
  queryFalQueueStatus,
  submitFalQueueTask,
  testFalConnection,
} from '../../fal/queue'
import {
  NOOP_VIDEO_PRICING,
  videoChooseParam,
  videoToggleParam,
} from '../catalog-helpers'
import type { IVideoProviderAdapter, VideoAdapterConfig } from '../adapter'
import { httpsVideoUrl, resolveVideoApiKeyWithSpec } from '../http'
import type { VideoGenerationInput, VideoModelSpec, VideoProviderSpec, VideoTaskResult, VideoTaskStatus } from '../types'

export const FAL_VIDEO_BASE_URL = FAL_QUEUE_BASE_URL
export const FAL_VEO31_T2V = 'fal-ai/veo3.1'
export const FAL_VEO31_FAST_I2V = 'fal-ai/veo3.1/fast/image-to-video'
export const FAL_VEO31_FAST_FLF = 'fal-ai/veo3.1/fast/first-last-frame-to-video'
export const FAL_KLING_T2V = 'fal-ai/kling-video/v2.1/master/text-to-video'
export const FAL_KLING_I2V = 'fal-ai/kling-video/v2.1/pro/image-to-video'
export const FAL_WAN22_T2V = 'fal-ai/wan/v2.2-a14b/text-to-video'
export const FAL_WAN22_I2V = 'fal-ai/wan/v2.2-a14b/image-to-video'
export const FAL_HAILUO_T2V = 'fal-ai/minimax/hailuo-2.3/standard/text-to-video'
export const FAL_HAILUO_I2V = 'fal-ai/minimax/hailuo-2.3-fast/standard/image-to-video'
export const FAL_SEEDANCE_T2V = 'bytedance/seedance-2.0/fast/text-to-video'
export const FAL_SEEDANCE_I2V = 'bytedance/seedance-2.0/fast/image-to-video'

export const FAL_VIDEO_PROVIDER: VideoProviderSpec = {
  id: 'fal',
  name: 'fal.ai',
  labelKey: 'video.providers.fal',
  defaultBaseURL: FAL_VIDEO_BASE_URL,
  currency: 'USD',
  apiKeyUrl: 'https://fal.ai/dashboard/keys',
  envKeys: ['VITE_FAL_KEY', 'FAL_KEY'],
  defaultModelId: FAL_VEO31_T2V,
  supportsDynamicModels: false,
  supportsCustomModels: true,
}

const veoParams = [
  videoChooseParam('duration', [4, 6, 8], 8),
  videoChooseParam('resolution', ['720p', '1080p'], '720p'),
  videoChooseParam('ratio', ['16:9', '9:16'], '16:9'),
  videoToggleParam('audio'),
]

const klingParams = [
  videoChooseParam('duration', [5, 10], 5),
  videoChooseParam('ratio', ['16:9', '9:16', '1:1'], '16:9'),
]

const wanParams = [
  videoChooseParam('resolution', ['480p', '720p'], '720p'),
  videoChooseParam('ratio', ['16:9', '9:16', '1:1'], '16:9'),
]

const hailuoParams = [
  videoChooseParam('duration', [6, 10], 6),
  videoToggleParam('promptOptimizer'),
]

const seedanceParams = [
  videoChooseParam('duration', [4, 5, 8, 10], 5),
  videoChooseParam('resolution', ['480p', '720p'], '720p'),
  videoChooseParam('ratio', ['16:9', '9:16', '1:1'], '16:9'),
]

const genericFalParams = [
  videoChooseParam('duration', [4, 5, 6, 8, 10], 5),
  videoChooseParam('resolution', ['480p', '720p', '1080p'], '720p'),
  videoChooseParam('ratio', ['16:9', '9:16', '1:1'], '16:9'),
]

export const FAL_VIDEO_MODELS: readonly VideoModelSpec[] = [
  {
    id: FAL_VEO31_T2V, providerId: 'fal', name: 'Veo 3.1 (fal)',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: veoParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_VEO31_FAST_I2V, providerId: 'fal', name: 'Veo 3.1 Fast I2V (fal)',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: veoParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_VEO31_FAST_FLF, providerId: 'fal', name: 'Veo 3.1 Fast First/Last (fal)',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: true, maxReferenceImages: 0, supportsCancel: true },
    params: veoParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_KLING_T2V, providerId: 'fal', name: 'Kling 2.1 Master T2V (fal)',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: klingParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_KLING_I2V, providerId: 'fal', name: 'Kling 2.1 Pro I2V (fal)',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: true, maxReferenceImages: 0, supportsCancel: true },
    params: klingParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_WAN22_T2V, providerId: 'fal', name: 'Wan 2.2 A14B T2V (fal)',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: wanParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_WAN22_I2V, providerId: 'fal', name: 'Wan 2.2 A14B I2V (fal)',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: wanParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_HAILUO_T2V, providerId: 'fal', name: 'Hailuo 2.3 T2V (fal)',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: hailuoParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_HAILUO_I2V, providerId: 'fal', name: 'Hailuo 2.3 Fast I2V (fal)',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: hailuoParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_SEEDANCE_T2V, providerId: 'fal', name: 'Seedance 2.0 Fast T2V (fal)',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: seedanceParams, pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: FAL_SEEDANCE_I2V, providerId: 'fal', name: 'Seedance 2.0 Fast I2V (fal)',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: true },
    params: seedanceParams, pricing: NOOP_VIDEO_PRICING,
  },
]

const FAL_STATUS_MAP: ReadonlyMap<string, VideoTaskStatus> = new Map([
  ['in_queue', 'queued'],
  ['queued', 'queued'],
  ['in_progress', 'running'],
  ['running', 'running'],
  ['completed', 'succeeded'],
  ['succeeded', 'succeeded'],
  ['failed', 'failed'],
  ['error', 'failed'],
  ['cancelled', 'cancelled'],
  ['canceled', 'cancelled'],
])

export class FalVideoAdapter implements IVideoProviderAdapter {
  constructor(private readonly send: typeof fetch) {}

  getProvider(): VideoProviderSpec {
    return FAL_VIDEO_PROVIDER
  }

  getModels(): VideoModelSpec[] {
    return [...FAL_VIDEO_MODELS]
  }

  buildDefaultModel(modelId: string): VideoModelSpec {
    const lower = modelId.toLowerCase()
    const isFlf = lower.includes('first-last-frame')
    const isI2v = isFlf || lower.includes('image-to-video') || lower.includes('/i2v')
    const isRef = lower.includes('reference-to-video')
    const isT2v = lower.includes('text-to-video') || lower.includes('/t2v')
    return {
      id: modelId,
      providerId: 'fal',
      name: modelId,
      capabilities: {
        text2video: isT2v || (!isI2v && !isRef),
        firstFrame: isI2v || (!isT2v && !isRef),
        firstLastFrame: isFlf || lower.includes('kling'),
        maxReferenceImages: isRef ? 4 : 0,
        supportsCancel: true,
      },
      params: genericFalParams,
      pricing: NOOP_VIDEO_PRICING,
    }
  }

  private queueConfig(config: VideoAdapterConfig) {
    return {
      apiKey: resolveVideoApiKeyWithSpec(config, FAL_VIDEO_PROVIDER),
      baseURL: config.baseURL || FAL_VIDEO_BASE_URL,
    }
  }

  async testConnection(config: VideoAdapterConfig): Promise<void> {
    await testFalConnection(this.send, this.queueConfig(config))
  }

  async create(config: VideoAdapterConfig, input: VideoGenerationInput): Promise<string> {
    const endpointId = normalizeFalEndpointId(input.model)
    const lower = endpointId.toLowerCase()
    const firstFrame = input.references.find(ref => ref.role === 'first_frame' || ref.role === 'reference_image')
    const lastFrame = input.references.find(ref => ref.role === 'last_frame')
    const extraRefs = input.references.filter(ref => ref.role === 'reference_image').map(ref => ref.url)

    const payload: Record<string, unknown> = { prompt: input.prompt }
    if (typeof input.params.ratio === 'string') payload.aspect_ratio = input.params.ratio
    if (typeof input.params.resolution === 'string') payload.resolution = input.params.resolution
    if (typeof input.params.duration === 'number') {
      payload.duration = lower.includes('veo') ? `${input.params.duration}s` : String(input.params.duration)
    }
    if (typeof input.params.audio === 'boolean') payload.generate_audio = input.params.audio
    if (typeof input.params.promptOptimizer === 'boolean') payload.prompt_optimizer = input.params.promptOptimizer

    if (lower.includes('first-last-frame')) {
      if (firstFrame) payload.first_frame_url = firstFrame.url
      if (lastFrame) payload.last_frame_url = lastFrame.url
    } else if (lower.includes('reference-to-video') && extraRefs.length > 0) {
      payload.image_urls = extraRefs
    } else {
      if (firstFrame) payload.image_url = firstFrame.url
      if (lastFrame) payload.tail_image_url = lastFrame.url
    }

    const submitted = await submitFalQueueTask(this.send, this.queueConfig(config), endpointId, payload)
    if (!submitted?.request_id) throw new Error('video.error.missingId')
    return encodeFalTaskId(endpointId, submitted.request_id)
  }

  async query(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult> {
    const { endpointId, requestId } = decodeFalTaskId(id)
    const qCfg = this.queueConfig(config)
    const statusResp = await queryFalQueueStatus(this.send, qCfg, endpointId, requestId)
    const status = FAL_STATUS_MAP.get(String(statusResp?.status ?? '').toLowerCase())
    if (!status) throw new Error('video.error.status')
    if (status !== 'succeeded') {
      const error = typeof statusResp?.error === 'string' ? statusResp.error
        : typeof statusResp?.detail === 'string' ? statusResp.detail : undefined
      return { id, status, ...(error ? { error } : {}) }
    }
    const result = await fetchFalQueueResult(this.send, qCfg, endpointId, requestId)
    const videoUrl = httpsVideoUrl(
      result?.video?.url ?? result?.data?.video?.url ?? result?.videos?.[0]?.url ?? result?.video_url,
    )
    if (!videoUrl) throw new Error('video.error.result')
    return { id, status, videoUrl }
  }

  async cancel(config: VideoAdapterConfig, id: string): Promise<void> {
    const { endpointId, requestId } = decodeFalTaskId(id)
    await cancelFalQueueTask(this.send, this.queueConfig(config), endpointId, requestId)
  }
}
