import {
  NOOP_VIDEO_PRICING,
  videoChooseParam,
  videoToggleParam,
} from '../catalog-helpers'
import type { IVideoProviderAdapter, VideoAdapterConfig } from '../adapter'
import { encodedTaskId, httpsVideoUrl, readTaskId, requestVideoJSON, videoRequestRejected } from '../http'
import type { VideoGenerationInput, VideoModelSpec, VideoProviderSpec, VideoTaskResult, VideoTaskStatus } from '../types'

export const DASHSCOPE_VIDEO_BASE_URL = 'https://dashscope.aliyuncs.com'
export const DASHSCOPE_WAN22_T2V = 'wan2.2-t2v-plus'
export const DASHSCOPE_WAN22_I2V = 'wan2.2-i2v-plus'
export const DASHSCOPE_WAN22_KF2V = 'wan2.2-kf2v-flash'
export const DASHSCOPE_WAN25_T2V = 'wan2.5-t2v-preview'
export const DASHSCOPE_WAN25_I2V = 'wan2.5-i2v-preview'
export const DASHSCOPE_WAN21_KF2V = 'wanx2.1-kf2v-plus'

export const DASHSCOPE_VIDEO_PROVIDER: VideoProviderSpec = {
  id: 'dashscope',
  name: 'DashScope',
  labelKey: 'video.providers.dashscope',
  defaultBaseURL: DASHSCOPE_VIDEO_BASE_URL,
  acceptedOfficialBaseURLs: [DASHSCOPE_VIDEO_BASE_URL, 'https://dashscope-intl.aliyuncs.com'],
  currency: 'CNY',
  apiKeyUrl: 'https://bailian.console.aliyun.com/#/api-key',
  envKeys: ['VITE_DASHSCOPE_API_KEY', 'DASHSCOPE_API_KEY'],
  defaultModelId: DASHSCOPE_WAN22_T2V,
  supportsDynamicModels: false,
  supportsCustomModels: true,
  corsRestricted: true,
}

const WAN_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4'] as const

const T2V_SIZES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '480P': { '16:9': '832*480', '9:16': '480*832', '1:1': '624*624', '4:3': '720*540', '3:4': '540*720' },
  '720P': { '16:9': '1280*720', '9:16': '720*1280', '1:1': '960*960', '4:3': '1088*832', '3:4': '832*1088' },
  '1080P': { '16:9': '1920*1080', '9:16': '1080*1920', '1:1': '1440*1440', '4:3': '1632*1248', '3:4': '1248*1632' },
}

const wan22T2vParams = [
  videoChooseParam('duration', [5], 5),
  videoChooseParam('resolution', ['480P', '1080P'], '1080P'),
  videoChooseParam('ratio', WAN_RATIOS, '16:9'),
  videoToggleParam('promptOptimizer'),
]

const wan22I2vParams = [
  videoChooseParam('duration', [5], 5),
  videoChooseParam('resolution', ['480P', '1080P'], '1080P'),
  videoToggleParam('promptOptimizer'),
]

const wan22Kf2vParams = [
  videoChooseParam('duration', [5], 5),
  videoChooseParam('resolution', ['480P', '720P', '1080P'], '720P'),
  videoToggleParam('promptOptimizer'),
]

const wan25T2vParams = [
  videoChooseParam('duration', [5, 10], 5),
  videoChooseParam('resolution', ['480P', '720P', '1080P'], '720P'),
  videoChooseParam('ratio', WAN_RATIOS, '16:9'),
  videoToggleParam('audio'),
  videoToggleParam('promptOptimizer'),
]

const wan25I2vParams = [
  videoChooseParam('duration', [5, 10], 5),
  videoChooseParam('resolution', ['480P', '720P', '1080P'], '720P'),
  videoToggleParam('audio'),
  videoToggleParam('promptOptimizer'),
]

const wan21Kf2vParams = [
  videoChooseParam('duration', [5], 5),
  videoChooseParam('resolution', ['720P'], '720P'),
  videoToggleParam('promptOptimizer'),
]

export const DASHSCOPE_VIDEO_MODELS: readonly VideoModelSpec[] = [
  {
    id: DASHSCOPE_WAN22_T2V,
    providerId: 'dashscope',
    name: 'Wan 2.2 T2V Plus',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: wan22T2vParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: DASHSCOPE_WAN22_I2V,
    providerId: 'dashscope',
    name: 'Wan 2.2 I2V Plus',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: wan22I2vParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: DASHSCOPE_WAN22_KF2V,
    providerId: 'dashscope',
    name: 'Wan 2.2 Keyframe Flash',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: true, maxReferenceImages: 0, supportsCancel: false },
    params: wan22Kf2vParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: DASHSCOPE_WAN25_T2V,
    providerId: 'dashscope',
    name: 'Wan 2.5 T2V Preview',
    capabilities: { text2video: true, firstFrame: false, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: wan25T2vParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: DASHSCOPE_WAN25_I2V,
    providerId: 'dashscope',
    name: 'Wan 2.5 I2V Preview',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: false, maxReferenceImages: 0, supportsCancel: false },
    params: wan25I2vParams,
    pricing: NOOP_VIDEO_PRICING,
  },
  {
    id: DASHSCOPE_WAN21_KF2V,
    providerId: 'dashscope',
    name: 'Wan 2.1 Keyframe Plus',
    capabilities: { text2video: false, firstFrame: true, firstLastFrame: true, maxReferenceImages: 0, supportsCancel: false },
    params: wan21Kf2vParams,
    pricing: NOOP_VIDEO_PRICING,
  },
]

const DASHSCOPE_STATUS_MAP: ReadonlyMap<string, VideoTaskStatus> = new Map([
  ['pending', 'queued'],
  ['queued', 'queued'],
  ['pre_processing', 'queued'],
  ['running', 'running'],
  ['succeeded', 'succeeded'],
  ['failed', 'failed'],
  ['canceled', 'cancelled'],
  ['cancelled', 'cancelled'],
  ['unknown', 'expired'],
])

function normalizeDashScopeRoot(baseURL: string): string {
  return baseURL
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/compatible-mode(?:\/v1)?$/i, '')
}

function isKf2vModel(modelId: string): boolean {
  return /kf2v/i.test(modelId)
}

export class DashScopeVideoAdapter implements IVideoProviderAdapter {
  constructor(private readonly send: typeof fetch) {}

  getProvider(): VideoProviderSpec {
    return DASHSCOPE_VIDEO_PROVIDER
  }

  getModels(): VideoModelSpec[] {
    return [...DASHSCOPE_VIDEO_MODELS]
  }

  buildDefaultModel(modelId: string): VideoModelSpec {
    const kf2v = isKf2vModel(modelId)
    const i2v = !kf2v && /i2v/i.test(modelId)
    const t2v = !kf2v && !i2v
    return {
      id: modelId,
      providerId: 'dashscope',
      name: modelId,
      capabilities: {
        text2video: t2v,
        firstFrame: kf2v || i2v || !/t2v/i.test(modelId),
        firstLastFrame: kf2v,
        maxReferenceImages: 0,
        supportsCancel: false,
      },
      params: kf2v ? wan22Kf2vParams : i2v ? wan25I2vParams : wan25T2vParams,
      pricing: NOOP_VIDEO_PRICING,
    }
  }

  private async request(
    config: VideoAdapterConfig,
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
  ) {
    const root = normalizeDashScopeRoot(config.baseURL || DASHSCOPE_VIDEO_BASE_URL)
    const data = await requestVideoJSON(this.send, config, 'DashScope', method, path, body, {
      providerSpec: DASHSCOPE_VIDEO_PROVIDER,
      fullUrl: root + path,
      headers,
    })
    if (data?.code) {
      const code = String(data.code)
      if (/InvalidApiKey|Unauthorized|Authentication/i.test(code)) {
        throw videoRequestRejected('video.error.auth')
      }
      const message = `DashScope ${code}${data.message ? `: ${data.message}` : ''}`
      throw videoRequestRejected(message)
    }
    return data
  }

  async testConnection(config: VideoAdapterConfig): Promise<void> {
    const data = await this.request(config, 'GET', '/compatible-mode/v1/models')
    if (!Array.isArray(data?.data)) throw new Error('video.error.connectionResponse')
  }

  async create(config: VideoAdapterConfig, input: VideoGenerationInput): Promise<string> {
    const firstFrame = input.references.find(ref => ref.role === 'first_frame' || ref.role === 'reference_image')
    const lastFrame = input.references.find(ref => ref.role === 'last_frame')
    const useKf2v = isKf2vModel(input.model) || Boolean(lastFrame)
    const endpoint = useKf2v
      ? '/api/v1/services/aigc/image2video/video-synthesis'
      : '/api/v1/services/aigc/video-generation/video-synthesis'

    const inputBlock: Record<string, unknown> = { prompt: input.prompt }
    if (useKf2v) {
      if (firstFrame) inputBlock.first_frame_url = firstFrame.url
      if (lastFrame) inputBlock.last_frame_url = lastFrame.url
    } else if (firstFrame) {
      inputBlock.img_url = firstFrame.url
    }

    const resolution = String(input.params.resolution || '720P').toUpperCase()
    const ratio = String(input.params.ratio || '16:9')
    const parameters: Record<string, unknown> = {
      watermark: false,
      ...(typeof input.params.duration === 'number' ? { duration: input.params.duration } : {}),
      ...(typeof input.params.promptOptimizer === 'boolean' ? { prompt_extend: input.params.promptOptimizer } : {}),
      ...(typeof input.params.audio === 'boolean' ? { audio: input.params.audio } : {}),
    }

    if (firstFrame || useKf2v) {
      parameters.resolution = resolution
    } else {
      parameters.size = T2V_SIZES[resolution]?.[ratio] ?? T2V_SIZES['720P']?.['16:9']
    }

    const data = await this.request(
      config,
      'POST',
      endpoint,
      { model: input.model, input: inputBlock, parameters },
      { 'X-DashScope-Async': 'enable' },
    )
    return readTaskId(data?.output?.task_id ?? data?.task_id)
  }

  async query(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult> {
    const data = await this.request(config, 'GET', '/api/v1/tasks/' + encodedTaskId(id))
    const output = data?.output ?? data
    const status = DASHSCOPE_STATUS_MAP.get(String(output?.task_status ?? output?.status ?? '').toLowerCase())
    if (!status) throw new Error('video.error.status')
    const durationSec = typeof data?.usage?.video_duration === 'number' && Number.isFinite(data.usage.video_duration)
      ? data.usage.video_duration
      : undefined
    const usage = durationSec !== undefined ? { outputSeconds: durationSec } : undefined
    if (status !== 'succeeded') {
      const error = typeof output?.message === 'string' && output.message ? output.message : undefined
      return { id, status, ...(usage ? { usage } : {}), ...(error ? { error } : {}) }
    }
    const videoUrl = httpsVideoUrl(output?.video_url)
    if (!videoUrl) throw new Error('video.error.result')
    return { id, status, videoUrl, ...(usage ? { usage } : {}) }
  }
}
