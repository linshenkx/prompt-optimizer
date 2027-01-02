import {
  NOOP_VIDEO_PRICING,
  videoChooseParam,
} from '../catalog-helpers'
import type { IVideoProviderAdapter, VideoAdapterConfig } from '../adapter'
import { httpsVideoUrl, readTaskId, requestVideoJSON } from '../http'
import type { VideoGenerationInput, VideoModelSpec, VideoProviderSpec, VideoTaskResult, VideoTaskStatus } from '../types'

export const SILICONFLOW_VIDEO_BASE_URL = 'https://api.siliconflow.cn/v1'
export const SILICONFLOW_MINIMAX_H3 = 'MiniMaxAI/MiniMax-H3'
export const SILICONFLOW_WAN22_T2V = 'Wan-AI/Wan2.2-T2V-A14B'
export const SILICONFLOW_WAN22_I2V = 'Wan-AI/Wan2.2-I2V-A14B'
export const SILICONFLOW_WAN21_T2V = 'Wan-AI/Wan2.1-T2V-14B'
export const SILICONFLOW_WAN21_I2V = 'Wan-AI/Wan2.1-I2V-14B-720P'

export const SILICONFLOW_VIDEO_PROVIDER: VideoProviderSpec = {
  id: 'siliconflow',
  name: 'SiliconFlow',
  labelKey: 'video.providers.siliconflow',
  defaultBaseURL: SILICONFLOW_VIDEO_BASE_URL,
  acceptedOfficialBaseURLs: [SILICONFLOW_VIDEO_BASE_URL, 'https://api.siliconflow.com/v1'],
  currency: 'CNY',
  apiKeyUrl: 'https://cloud.siliconflow.cn/account/ak',
  envKeys: ['VITE_SILICONFLOW_API_KEY', 'SILICONFLOW_API_KEY'],
  defaultModelId: SILICONFLOW_MINIMAX_H3,
  supportsDynamicModels: true,
  supportsCustomModels: true,
  corsRestricted: true,
}

const SILICONFLOW_RATIOS = ['16:9', '9:16', '1:1'] as const
const RATIO_TO_IMAGE_SIZE: Readonly<Record<string, string>> = {
  '16:9': '1280x720',
  '9:16': '720x1280',
  '1:1': '960x960',
}

const siliconflowParams = [
  videoChooseParam('ratio', SILICONFLOW_RATIOS, '16:9'),
]

export const SILICONFLOW_VIDEO_MODELS: readonly VideoModelSpec[] = [
  {
    id: SILICONFLOW_MINIMAX_H3,
    providerId: 'siliconflow',
    name: 'MiniMax H3 (SiliconFlow)',
    capabilities: { text2video: true, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: siliconflowParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: SILICONFLOW_WAN22_T2V,
    providerId: 'siliconflow',
    name: 'Wan 2.2 T2V A14B',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: siliconflowParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: SILICONFLOW_WAN22_I2V,
    providerId: 'siliconflow',
    name: 'Wan 2.2 I2V A14B',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: siliconflowParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: SILICONFLOW_WAN21_T2V,
    providerId: 'siliconflow',
    name: 'Wan 2.1 T2V 14B',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: siliconflowParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: SILICONFLOW_WAN21_I2V,
    providerId: 'siliconflow',
    name: 'Wan 2.1 I2V 14B 720P',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: siliconflowParams,
    pricing: NOOP_VIDEO_PRICING,
  },
]

const SILICONFLOW_STATUS_MAP: ReadonlyMap<string, VideoTaskStatus> = new Map([
  ['inqueue', 'queued'],
  ['queued', 'queued'],
  ['pending', 'queued'],
  ['inprogress', 'running'],
  ['running', 'running'],
  ['processing', 'running'],
  ['succeed', 'succeeded'],
  ['succeeded', 'succeeded'],
  ['completed', 'succeeded'],
  ['failed', 'failed'],
  ['cancelled', 'cancelled'],
  ['canceled', 'cancelled'],
])

function normalizeSiliconFlowV1Base(baseURL: string): string {
  const trimmed = baseURL.trim().replace(/\/+$/, '')
  return /\/v1$/i.test(trimmed) ? trimmed : `${trimmed}/v1`
}

export class SiliconFlowVideoAdapter implements IVideoProviderAdapter {
  constructor(private readonly send: typeof fetch) {}

  getProvider(): VideoProviderSpec {
    return SILICONFLOW_VIDEO_PROVIDER
  }

  getModels(): VideoModelSpec[] {
    return [...SILICONFLOW_VIDEO_MODELS]
  }

  async getModelsAsync(config: VideoAdapterConfig): Promise<VideoModelSpec[]> {
    const [t2vResp, i2vResp] = await Promise.all([
      this.request(config, 'GET', '/models?type=video&sub_type=text-to-video'),
      this.request(config, 'GET', '/models?type=video&sub_type=image-to-video'),
    ])
    const t2vIds = new Set<string>(
      (Array.isArray(t2vResp?.data) ? t2vResp.data : [])
        .map((m: { id?: unknown }) => (typeof m?.id === 'string' ? m.id.trim() : ''))
        .filter(Boolean),
    )
    const i2vIds = new Set<string>(
      (Array.isArray(i2vResp?.data) ? i2vResp.data : [])
        .map((m: { id?: unknown }) => (typeof m?.id === 'string' ? m.id.trim() : ''))
        .filter(Boolean),
    )
    const allIds = Array.from(new Set([...t2vIds, ...i2vIds]))
    if (allIds.length === 0) return this.getModels()
    return allIds.map((id) => {
      const staticMatch = SILICONFLOW_VIDEO_MODELS.find(spec => spec.id === id)
      return {
        ...(staticMatch ?? this.buildDefaultModel(id)),
        capabilities: {
          text2video: t2vIds.has(id),
          firstFrame: i2vIds.has(id),
          firstLastFrame: false,
          maxReferenceImages: 0,
          supportsCancel: false,
        },
      }
    })
  }

  buildDefaultModel(modelId: string): VideoModelSpec {
    const isI2V = /\bi2v\b|image-to-video/i.test(modelId)
    return {
      id: modelId,
      providerId: 'siliconflow',
      name: modelId,
      capabilities: {
        text2video: !isI2V,
        firstFrame: isI2V || !/\bt2v\b/i.test(modelId),
        firstLastFrame: false,
        maxReferenceImages: 0,
        supportsCancel: false,
      },
      params: siliconflowParams,
      pricing: NOOP_VIDEO_PRICING,
    }
  }

  private request(config: VideoAdapterConfig, method: string, path: string, body?: unknown) {
    const base = normalizeSiliconFlowV1Base(config.baseURL || SILICONFLOW_VIDEO_BASE_URL)
    return requestVideoJSON(this.send, config, 'SiliconFlow', method, path, body, {
      providerSpec: SILICONFLOW_VIDEO_PROVIDER,
      fullUrl: base + path,
    })
  }

  async testConnection(config: VideoAdapterConfig): Promise<void> {
    const data = await this.request(config, 'GET', '/models?type=text&sub_type=chat')
    if (!Array.isArray(data?.data)) throw new Error('video.error.connectionResponse')
  }

  async create(config: VideoAdapterConfig, input: VideoGenerationInput): Promise<string> {
    const imageSize = RATIO_TO_IMAGE_SIZE[String(input.params.ratio)] ?? '1280x720'
    const firstFrame = input.references.find(ref => ref.role === 'first_frame' || ref.role === 'reference_image')
    const payload: Record<string, unknown> = {
      model: input.model,
      prompt: input.prompt,
      image_size: imageSize,
      ...(firstFrame ? { image: firstFrame.url } : {}),
    }
    const data = await this.request(config, 'POST', '/video/submit', payload)
    return readTaskId(data?.requestId ?? data?.request_id ?? data?.id)
  }

  async query(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult> {
    const data = await this.request(config, 'POST', '/video/status', { requestId: id })
    const status = SILICONFLOW_STATUS_MAP.get(String(data?.status ?? '').toLowerCase())
    if (!status) throw new Error('video.error.status')
    if (status !== 'succeeded') {
      const error = typeof data?.reason === 'string' && data.reason ? data.reason : undefined
      return { id, status, ...(error ? { error } : {}) }
    }
    const videoUrl = httpsVideoUrl(
      data?.results?.videos?.[0]?.url ?? data?.video_url ?? data?.results?.video_url,
    )
    if (!videoUrl) throw new Error('video.error.result')
    return { id, status, videoUrl }
  }
}
